
$ErrorActionPreference = "Stop"

# ============================================================
# LAUNCHPAD AUTOMATION WORKER
# SAFE MODE: DRY_RUN ONLY
# ============================================================

$ProjectPath = "C:\Users\Oula Junior\LAUNCHPAD"
$LogDirectory = Join-Path $ProjectPath "logs"
$LogPath = Join-Path $LogDirectory "bot-worker.log"
$StatusPath = Join-Path $LogDirectory "bot-worker-status.json"

$BotId = "253e2494-ab07-40ee-94b9-38da966d5d61"

$BaseUrl = "http://localhost:3000"

$MarketRefreshTimeout = 60
$DryRunTimeout = 60
$AuditTimeout = 20

$ExpectedMarkets = @(
    "BTC/USDT",
    "ETH/USDT",
    "SOL/USDT",
    "BNB/USDT",
    "XRP/USDT",
    "EUR/USD",
    "GBP/USD",
    "USD/JPY"
)

# ============================================================
# INITIALIZATION
# ============================================================

Set-Location $ProjectPath

if (-not (Test-Path $LogDirectory)) {
    New-Item -ItemType Directory `
        -Path $LogDirectory `
        -Force | Out-Null
}

$startedAt = Get-Date
$headers = $null
$transcriptStarted = $false

$marketsUpdated = 0
$botName = "Test Bitcoin Bot"
$botStatus = "Unknown"
$signal = "Unknown"
$reason = ""
$tradeExecuted = $false

$previousStatus = $null
$lastSuccessfulRunAt = $null
$previousSuccessfulRunAt = $null

# ============================================================
# READ PREVIOUS WORKER STATUS
# ============================================================

if (Test-Path $StatusPath) {
    try {
        $previousStatus = Get-Content $StatusPath -Raw |
            ConvertFrom-Json
    }
    catch {
        Write-Warning "Previous worker status could not be read."
    }
}

if (
    $previousStatus -and
    $previousStatus.lastSuccessfulRunAt
) {
    $lastSuccessfulRunAt = [string]$previousStatus.lastSuccessfulRunAt
}

$previousSuccessfulRunAt = $lastSuccessfulRunAt

$recoveringFromFailure = (
    $null -ne $previousStatus -and
    $previousStatus.status -eq "Failed"
)

# ============================================================
# HELPER: GET HTTP ERROR DETAILS
# ============================================================

function Get-HttpErrorDetails {
    param(
        [Parameter(Mandatory = $true)]
        [System.Management.Automation.ErrorRecord]$ErrorRecord
    )

    $message = $ErrorRecord.Exception.Message
    $statusCode = ""
    $responseBody = ""

    try {
        $response = $ErrorRecord.Exception.Response

        if ($null -ne $response) {
            try {
                $statusCode = [string][int]$response.StatusCode
            }
            catch {
                $statusCode = ""
            }

            $responseStream = $null
            $reader = $null

            try {
                $responseStream = $response.GetResponseStream()

                if ($null -ne $responseStream) {
                    $reader = New-Object System.IO.StreamReader(
                        $responseStream
                    )

                    $responseBody = $reader.ReadToEnd()
                }
            }
            catch {
                $responseBody = "Could not read server response body."
            }
            finally {
                if ($null -ne $reader) {
                    $reader.Dispose()
                }
                elseif ($null -ne $responseStream) {
                    $responseStream.Dispose()
                }
            }
        }
    }
    catch {
        # Keep the original error if response inspection fails.
    }

    $parts = @()
    $parts += $message

    if ($statusCode) {
        $parts += "HTTP Status: $statusCode"
    }

    if ($responseBody) {
        $parts += "Server Response: $responseBody"
    }

    return ($parts -join " | ")
}

# ============================================================
# HELPER: SAVE WORKER STATUS
# ============================================================

function Save-AutomationStatus {
    param(
        [string]$Status,
        [string]$StartedAt,
        [string]$CompletedAt,
        [string]$LastSuccessfulRunAt,
        [int]$MarketsUpdated,
        [string]$BotName,
        [string]$BotStatus,
        [string]$Signal,
        [string]$Reason,
        [bool]$TradeExecuted,
        [string]$ErrorMessage
    )

    $taskInfo = $null

    try {
        $taskInfo = Get-ScheduledTaskInfo `
            -TaskName "LAUNCHPAD Bot Cycle"
    }
    catch {
        # Manual execution is also supported.
    }

    $nextRun = $null

    if ($taskInfo -and $taskInfo.NextRunTime) {
        $nextRun = $taskInfo.NextRunTime.ToString("o")
    }

    $data = [PSCustomObject]@{
        status              = $Status
        mode                = "DRY_RUN"
        startedAt           = $StartedAt
        completedAt         = $CompletedAt
        lastSuccessfulRunAt = $LastSuccessfulRunAt
        nextScheduledRunAt  = $nextRun
        marketsUpdated      = $MarketsUpdated
        expectedMarkets     = $ExpectedMarkets.Count
        botName             = $BotName
        botStatus           = $BotStatus
        signal              = $Signal
        reason              = $Reason
        tradeExecuted       = $false
        error               = $ErrorMessage
    }

    $temporaryPath = "$StatusPath.tmp"

    $data |
        ConvertTo-Json -Depth 6 |
        Set-Content -Path $temporaryPath -Encoding UTF8

    Move-Item `
        -Path $temporaryPath `
        -Destination $StatusPath `
        -Force
}

# ============================================================
# HELPER: RECORD AUTOMATION AUDIT EVENT
# ============================================================

function Record-WorkerEvent {
    param(
        [string]$EventType,
        [string]$EventKind,
        [string]$Message,
        [string]$ErrorMessage,
        [string]$PreviousSuccessfulRunAt
    )

    if (-not $headers) {
        Write-Warning "Audit event skipped: authentication unavailable."
        return
    }

    $body = @{
        bot_id     = $BotId
        event_type = $EventType
        event_kind = $EventKind
        message    = $Message

        metadata = @{
            mode                       = "DRY_RUN"
            worker_started_at          = $startedAt.ToString("o")
            worker_error               = $ErrorMessage
            previous_successful_run_at = $PreviousSuccessfulRunAt
            trade_executed             = $false
        }
    } | ConvertTo-Json -Depth 6

    try {
        $result = Invoke-RestMethod `
            -Uri "$BaseUrl/api/automation-events" `
            -Method POST `
            -Headers $headers `
            -ContentType "application/json" `
            -Body $body `
            -TimeoutSec $AuditTimeout

        if (-not $result.success) {
            Write-Warning "Audit event was not confirmed."
        }
        else {
            Write-Host "Audit event recorded: $EventKind"
        }
    }
    catch {
        $details = Get-HttpErrorDetails -ErrorRecord $_
        Write-Warning "Unable to record audit event: $details"
    }
}

# ============================================================
# START TRANSCRIPT
# ============================================================

try {
    Start-Transcript -Path $LogPath -Append |
        Out-Null

    $transcriptStarted = $true

    Write-Host ""
    Write-Host "=========================================="
    Write-Host "LAUNCHPAD SAFE BOT AUTOMATION"
    Write-Host "=========================================="
    Write-Host "Mode: DRY_RUN"
    Write-Host "Started: $($startedAt.ToString('o'))"
    Write-Host "Expected markets: $($ExpectedMarkets.Count)"
    Write-Host "=========================================="

    # ========================================================
    # SAVE RUNNING STATUS
    # ========================================================

    Save-AutomationStatus `
        -Status "Running" `
        -StartedAt $startedAt.ToString("o") `
        -CompletedAt "" `
        -LastSuccessfulRunAt $lastSuccessfulRunAt `
        -MarketsUpdated 0 `
        -BotName $botName `
        -BotStatus $botStatus `
        -Signal $signal `
        -Reason "" `
        -TradeExecuted $false `
        -ErrorMessage ""

    # ========================================================
    # LOAD WORKER SECRET
    # ========================================================

    $envFile = Join-Path $ProjectPath ".env.local"

    if (-not (Test-Path $envFile)) {
        throw ".env.local file was not found."
    }

    $secretLine = Get-Content $envFile |
        Where-Object {
            $_ -match '^\s*BOT_WORKER_SECRET='
        } |
        Select-Object -First 1

    if (-not $secretLine) {
        throw "BOT_WORKER_SECRET is missing."
    }

    $workerSecret = (
        $secretLine -split '=', 2
    )[1].Trim().Trim('"').Trim("'")

    if ([string]::IsNullOrWhiteSpace($workerSecret)) {
        throw "BOT_WORKER_SECRET is empty."
    }

    $headers = @{
        Authorization = "Bearer $workerSecret"
    }

    # ========================================================
    # STEP 1: AUTHENTICATED LIVE MARKET REFRESH
    # ========================================================

    Write-Host ""
    Write-Host "[1/2] Refreshing live market prices..."

    try {
        $refresh = Invoke-RestMethod `
            -Uri "$BaseUrl/api/market-data/live" `
            -Method POST `
            -Headers $headers `
            -TimeoutSec $MarketRefreshTimeout
    }
    catch {
        $details = Get-HttpErrorDetails -ErrorRecord $_
        throw "Live market refresh failed: $details"
    }

    if ($refresh.success -ne $true) {
        throw "Live market refresh reported failure: $($refresh.error)"
    }

    if ($refresh.mode -ne "AUTHENTICATED_REFRESH") {
        throw "Market refresh did not confirm authenticated refresh mode."
    }

    if ($refresh.trade_executed -ne $false) {
        throw "Safety violation: market refresh did not confirm no trade execution."
    }

    if ($null -eq $refresh.persistence) {
        throw "Market refresh response is missing persistence details."
    }

    $persistedMarkets = @($refresh.persistence.persisted)

    $marketsUpdated = [int]$refresh.persistence.totalPersisted

    if ($marketsUpdated -lt 1) {
        throw "No live market prices were persisted."
    }

    if ($persistedMarkets -notcontains "BTC/USDT") {
        throw "BTC/USDT was not persisted. Bot evaluation cannot safely continue."
    }

    Write-Host "Authenticated live market refresh successful."
    Write-Host "Markets persisted: $marketsUpdated"
    Write-Host "Provider quotes received: $($refresh.totalQuotes)"

    foreach ($symbol in $ExpectedMarkets) {
        if ($persistedMarkets -contains $symbol) {
            Write-Host "  OK: $symbol"
        }
        else {
            Write-Warning "  NOT UPDATED: $symbol"
        }
    }

    foreach ($item in @($refresh.persistence.skipped)) {
        Write-Warning "Market skipped: $item"
    }

    foreach ($item in @($refresh.persistence.errors)) {
        Write-Warning "Persistence error: $item"
    }

    if (@($refresh.unavailable).Count -gt 0) {
        Write-Warning "Unavailable providers or markets: $($refresh.unavailable -join ', ')"
    }

    Write-Host "Real trades executed: False"

    # ========================================================
    # STEP 2: EVALUATE BOT IN DRY-RUN MODE
    # ========================================================

    Write-Host ""
    Write-Host "[2/2] Evaluating bot in DRY_RUN mode..."

    $body = @{
        bot_id = $BotId
    } | ConvertTo-Json -Depth 4

    try {
        $dryRun = Invoke-RestMethod `
            -Uri "$BaseUrl/api/bots/dry-run" `
            -Method POST `
            -Headers $headers `
            -ContentType "application/json" `
            -Body $body `
            -TimeoutSec $DryRunTimeout
    }
    catch {
        $details = Get-HttpErrorDetails -ErrorRecord $_
        throw "Bot dry-run request failed: $details"
    }

    if (-not $dryRun.success) {
        throw "Bot dry-run endpoint reported an unsuccessful evaluation."
    }

    if ($dryRun.audit_saved -ne $true) {
        throw "Audit logging was not confirmed by the dry-run API."
    }

    Write-Host "Audit logging successful."
    Write-Host "Signal event: Saved"
    Write-Host "Risk check event: Saved"

    if (
        $null -eq $dryRun.bot -or
        $null -eq $dryRun.evaluation
    ) {
        throw "Bot evaluation response is missing required information."
    }

    if ($dryRun.trade_executed -ne $false) {
        throw "Safety violation: dry-run did not confirm that no trade was executed."
    }

    $botName = [string]$dryRun.bot.name
    $botStatus = [string]$dryRun.bot.status
    $signal = [string]$dryRun.evaluation.signal
    $reason = [string]$dryRun.evaluation.reason

    $tradeExecuted = $false

    Write-Host ""
    Write-Host "BOT EVALUATION RESULTS"
    Write-Host "----------------------"
    Write-Host "Mode: DRY_RUN"
    Write-Host "Bot: $botName"
    Write-Host "Status: $botStatus"
    Write-Host "Signal: $signal"
    Write-Host "Reason: $reason"
    Write-Host "Trade executed: False"

    # ========================================================
    # SAVE SUCCESSFUL STATUS
    # ========================================================

    $completedAt = Get-Date
    $lastSuccessfulRunAt = $completedAt.ToString("o")

    Save-AutomationStatus `
        -Status "Success" `
        -StartedAt $startedAt.ToString("o") `
        -CompletedAt $lastSuccessfulRunAt `
        -LastSuccessfulRunAt $lastSuccessfulRunAt `
        -MarketsUpdated $marketsUpdated `
        -BotName $botName `
        -BotStatus $botStatus `
        -Signal $signal `
        -Reason $reason `
        -TradeExecuted $false `
        -ErrorMessage ""

    Write-Host ""
    Write-Host "=========================================="
    Write-Host "AUTOMATION CYCLE COMPLETED SUCCESSFULLY"
    Write-Host "Markets persisted: $marketsUpdated"
    Write-Host "Mode: DRY_RUN"
    Write-Host "Real trades executed: False"
    Write-Host "=========================================="

    # ========================================================
    # RECOVERY AUDIT
    # ========================================================

    if ($recoveringFromFailure) {
        Record-WorkerEvent `
            -EventType "warning" `
            -EventKind "worker_recovered" `
            -Message "Automation worker recovered after a previous failure. A successful DRY_RUN cycle completed." `
            -ErrorMessage "" `
            -PreviousSuccessfulRunAt $previousSuccessfulRunAt
    }
}
catch {
    # ========================================================
    # FAILURE HANDLING
    # ========================================================

    $errorMessage = $_.Exception.Message
    $completedAt = Get-Date

    Write-Host ""
    Write-Host "=========================================="
    Write-Host "BOT AUTOMATION FAILED"
    Write-Host "=========================================="
    Write-Host $errorMessage
    Write-Host "=========================================="

    try {
        Save-AutomationStatus `
            -Status "Failed" `
            -StartedAt $startedAt.ToString("o") `
            -CompletedAt $completedAt.ToString("o") `
            -LastSuccessfulRunAt $lastSuccessfulRunAt `
            -MarketsUpdated $marketsUpdated `
            -BotName $botName `
            -BotStatus $botStatus `
            -Signal $signal `
            -Reason $reason `
            -TradeExecuted $false `
            -ErrorMessage $errorMessage
    }
    catch {
        Write-Warning "Could not save failure status: $($_.Exception.Message)"
    }

    Record-WorkerEvent `
        -EventType "error" `
        -EventKind "worker_failed" `
        -Message "Automation worker cycle failed: $errorMessage" `
        -ErrorMessage $errorMessage `
        -PreviousSuccessfulRunAt $lastSuccessfulRunAt

    throw
}
finally {
    # ========================================================
    # CLEANUP
    # ========================================================

    if ($transcriptStarted) {
        try {
            Stop-Transcript | Out-Null
        }
        catch {
            Write-Warning "Unable to stop worker transcript."
        }
    }
}
