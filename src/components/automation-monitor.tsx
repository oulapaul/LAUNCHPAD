
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Clock3,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

type AutomationStatus = {
  status: string;
  mode: string;
  startedAt?: string;
  completedAt?: string;
  lastSuccessfulRunAt?: string;
  nextScheduledRunAt?: string;
  marketsUpdated?: number;
  expectedMarkets?: number;
  botName?: string;
  botStatus?: string;
  signal?: string;
  reason?: string;
  tradeExecuted?: boolean;
  error?: string;
};

const STALE_THRESHOLD_MS = 10 * 60 * 1000;
const REFRESH_INTERVAL_MS = 15 * 1000;

function parseDate(value?: string): number | null {
  if (!value) return null;
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? null : timestamp;
}

function formatDate(value?: string) {
  if (!value) return "Not available";
  const timestamp = parseDate(value);
  if (timestamp === null) return "Invalid date";

  return new Date(timestamp).toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
  });
}

function formatCountdown(value?: string, now = 0) {
  if (!value) return "Not scheduled";
  if (now === 0) return "Calculating...";

  const target = parseDate(value);
  if (target === null) return "Not available";

  const difference = target - now;
  if (difference <= 0) return "Due now";

  const totalSeconds = Math.floor(difference / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;

  return `${seconds}s`;
}

function getWorkerState(
  status?: string,
  isStale = false,
  error?: string
) {
  const normalized = status?.trim().toLowerCase();

  if (error?.trim() || normalized === "failed") {
    return {
      label: "Worker needs attention",
      detail: "The latest worker cycle reported a problem.",
      className: "is-warning",
    };
  }

  if (isStale) {
    return {
      label: "Worker report is stale",
      detail: "The worker has not reported within the expected time.",
      className: "is-warning",
    };
  }

  if (normalized === "running") {
    return {
      label: "Worker cycle in progress",
      detail: "The automation worker is currently running.",
      className: "is-healthy",
    };
  }

  if (normalized === "success") {
    return {
      label: "Worker reporting successfully",
      detail: "The latest worker cycle completed successfully.",
      className: "is-healthy",
    };
  }

  return {
    label: "Worker status unavailable",
    detail: "Waiting for a valid worker status.",
    className: "is-warning",
  };
}

function getBotState(status?: string) {
  const normalized = status?.trim().toLowerCase();

  if (normalized === "running") {
    return { label: "RUNNING", className: "status-running" };
  }

  if (normalized === "paused") {
    return { label: "PAUSED", className: "status-paused" };
  }

  if (normalized === "stopped") {
    return { label: "STOPPED", className: "status-stopped" };
  }

  return { label: "UNKNOWN", className: "status-unknown" };
}

function getSignalState(signal?: string) {
  const normalized = signal?.trim().toUpperCase() || "UNKNOWN";

  if (normalized === "BUY") {
    return { label: "BUY", className: "signal-buy" };
  }

  if (normalized === "SELL") {
    return { label: "SELL", className: "signal-sell" };
  }

  if (normalized === "HOLD") {
    return { label: "HOLD", className: "signal-hold" };
  }

  return { label: normalized, className: "signal-unknown" };
}

export default function AutomationMonitor() {
  const [data, setData] = useState<AutomationStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(0);
  const [testFailure, setTestFailure] = useState(false);

  const loadStatus = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);

    try {
      const response = await fetch("/api/automation-status", {
        cache: "no-store",
      });

      const result: unknown = await response.json();

      if (!result || typeof result !== "object") {
        throw new Error("Invalid automation status response.");
      }

      const payload = result as AutomationStatus;

      if (!response.ok) {
        throw new Error(
          payload.error || "Unable to retrieve automation status."
        );
      }

      setData(payload);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to retrieve automation status."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();

    const interval = window.setInterval(() => {
      void loadStatus();
    }, REFRESH_INTERVAL_MS);

    return () => window.clearInterval(interval);
  }, [loadStatus]);

  useEffect(() => {
    setNow(Date.now());

    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, []);

  const workerStatus = data?.status?.trim().toLowerCase();
  const startedAt = parseDate(data?.startedAt);
  const lastSuccessfulRun = parseDate(data?.lastSuccessfulRunAt);

  const staleReference =
    workerStatus === "running" && startedAt !== null
      ? startedAt
      : lastSuccessfulRun;

  const isStale =
    now > 0 &&
    staleReference !== null &&
    now - staleReference > STALE_THRESHOLD_MS;

  const workerFailed =
    workerStatus === "failed" || Boolean(data?.error?.trim());

  const workerStale = data !== null && !workerFailed && isStale;

  const showFailureAlert =
    workerFailed ||
    workerStale ||
    Boolean(error) ||
    testFailure;

  const worker = getWorkerState(
    data?.status,
    workerStale,
    data?.error
  );

  const bot = getBotState(data?.botStatus);
  const signal = getSignalState(data?.signal);

  const mode = data?.mode?.trim().toUpperCase() || "UNKNOWN";
  const isDryRun = mode === "DRY_RUN";

  const marketsUpdated = data?.marketsUpdated;
  const expectedMarkets = data?.expectedMarkets;

  const marketCount =
    marketsUpdated !== undefined && expectedMarkets !== undefined
      ? `${marketsUpdated}/${expectedMarkets}`
      : marketsUpdated !== undefined
        ? `${marketsUpdated}`
        : "Unavailable";

  const countdown = formatCountdown(data?.nextScheduledRunAt, now);

  const failureHeading = testFailure
    ? "Simulated automation failure"
    : workerFailed
      ? "Automation worker failure"
      : workerStale
        ? "Worker reporting has stopped"
        : "Automation status refresh failed";

  const failureDescription = testFailure
    ? "This is a simulated failure. Your real worker has not been changed."
    : workerFailed
      ? "The latest worker cycle failed. Check the worker logs."
      : workerStale
        ? "The worker has not reported within 10 minutes. Check Task Scheduler."
        : "The dashboard could not retrieve the latest worker status.";

  const failureDetails = testFailure
    ? "TEST_WORKER_FAILURE: Simulated dashboard alert."
    : workerFailed
      ? data?.error || "No error details were provided."
      : workerStale
        ? "WORKER_STALE: No recent worker activity was recorded."
        : error;

  const safetyWarning = !isDryRun || data?.tradeExecuted === true;

  return (
    <section className="panel automation-panel">
      <div className="panel-heading automation-heading">
        <div>
          <div className="panel-title">Automation Monitor</div>
          <div className="panel-description">
            Worker health, bot activity and execution safety
          </div>
        </div>

        <div className="automation-heading-actions">
          <button
            type="button"
            className="automation-refresh"
            onClick={() => void loadStatus(true)}
            disabled={refreshing}
            title="Refresh status only"
          >
            <RefreshCw
              size={15}
              className={refreshing ? "automation-spinning" : ""}
            />
            {refreshing ? "Refreshing" : "Refresh"}
          </button>

          {process.env.NODE_ENV !== "production" && (
            <button
              type="button"
              className="automation-test-button"
              onClick={() => setTestFailure((current) => !current)}
            >
              {testFailure ? "Clear test alert" : "Test failure alert"}
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="automation-message">
          Loading automation telemetry...
        </div>
      ) : error && !data ? (
        <div className="automation-message automation-error">
          {error}
        </div>
      ) : (
        <>
          <div className="automation-status-row">
            <div className="automation-status-main">
              <span
                className={`automation-status-dot ${worker.className}`}
              />
              <div>
                <strong>{worker.label}</strong>
                <span>{worker.detail}</span>
              </div>
            </div>

            <span
              className={`automation-mode ${
                isDryRun ? "mode-dry-run" : "mode-warning"
              }`}
            >
              {mode}
            </span>
          </div>

          <div className="automation-health-grid">
            <div className="automation-health-item">
              <span>WORKER HEALTH</span>
              <strong className={worker.className}>
                {worker.label}
              </strong>
            </div>

            <div className="automation-health-item">
              <span>BOT ACTIVITY</span>
              <strong className={bot.className}>{bot.label}</strong>
            </div>

            <div className="automation-health-item">
              <span>TRADING SIGNAL</span>
              <strong className={signal.className}>
                {signal.label}
              </strong>
            </div>

            <div className="automation-health-item">
              <span>EXECUTION MODE</span>
              <strong
                className={
                  isDryRun ? "mode-dry-run" : "mode-warning"
                }
              >
                {mode}
              </strong>
            </div>
          </div>

          {showFailureAlert && (
            <div className="automation-failure-alert" role="alert">
              <div className="automation-failure-heading">
                <ShieldCheck size={20} />
                <strong>{failureHeading}</strong>
              </div>

              <p>{failureDescription}</p>

              <div className="automation-failure-details">
                <span>
                  Failure time:{" "}
                  {testFailure
                    ? "SIMULATED TEST"
                    : formatDate(data?.completedAt || data?.startedAt)}
                </span>
                <span>Error: {failureDetails}</span>
              </div>
            </div>
          )}

          <div className="automation-grid">
            <div className="automation-metric">
              <div className="automation-metric-label">
                <Clock3 size={15} />
                Last successful run
              </div>
              <strong>
                {formatDate(data?.lastSuccessfulRunAt)}
              </strong>
            </div>

            <div className="automation-metric">
              <div className="automation-metric-label">
                <Activity size={15} />
                Next scheduled run
              </div>
              <strong>
                {formatDate(data?.nextScheduledRunAt)}
              </strong>
              <span className="automation-secondary automation-countdown">
                {workerStatus === "running"
                  ? `Worker running - ${countdown} until scheduled time`
                  : `Starts in ${countdown}`}
              </span>
            </div>

            <div className="automation-metric">
              <div className="automation-metric-label">
                <TrendingUp size={15} />
                Markets refreshed
              </div>
              <strong>
                {marketCount}
                <span className="automation-unit"> markets</span>
              </strong>
            </div>

            <div className="automation-metric">
              <div className="automation-metric-label">
                <Bot size={15} />
                Bot
              </div>
              <strong>{data?.botName || "Unknown"}</strong>
              <span className="automation-secondary">{bot.label}</span>
            </div>
          </div>

          <div className="automation-signal">
            <div>
              <span className="automation-section-label">
                Latest evaluated signal
              </span>
              <strong className="automation-signal-value">
                {signal.label}
              </strong>
              <p>
                {data?.reason || "No signal explanation available."}
              </p>
            </div>

            <div className="automation-signal-icon">
              <Activity size={21} />
            </div>
          </div>

          <div
            className={`automation-safety ${
              safetyWarning
                ? "safety-warning"
                : data?.tradeExecuted === false
                  ? "safety-secure"
                  : "safety-unknown"
            }`}
          >
            <ShieldCheck size={18} />
            <div>
              <strong>
                {data?.tradeExecuted === true
                  ? "Trade execution reported"
                  : data?.tradeExecuted === false
                    ? "No trade executed"
                    : "Execution status unavailable"}
              </strong>
              <span>
                {data?.tradeExecuted === true
                  ? "The worker reports a trade execution. Review the execution record and safeguards."
                  : data?.tradeExecuted === false
                    ? isDryRun
                      ? "This cycle completed without executing a trade. DRY_RUN safeguards remain in place."
                      : "No trade was reported, but the execution mode is not DRY_RUN."
                    : "No confirmed trade execution result is available."}
              </span>
            </div>
          </div>

          {!isDryRun && (
            <div className="automation-inline-error">
              Warning: The reported execution mode is not DRY_RUN.
              Verify your environment and execution safeguards.
            </div>
          )}

          {error && data && (
            <div className="automation-inline-error">
              Latest refresh failed: {error}
            </div>
          )}

          {data?.error?.trim() && !workerFailed && (
            <div className="automation-inline-error">
              Worker reported: {data.error}
            </div>
          )}

          <div className="automation-footer">
            <span>
              Last cycle completed: {formatDate(data?.completedAt)}
            </span>
            <span>Automatic status refresh: 15 seconds</span>
          </div>
        </>
      )}
    </section>
  );
}
