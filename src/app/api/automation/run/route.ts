
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";

export const maxDuration = 60;

const BOT_ID = "253e2494-ab07-40ee-94b9-38da966d5d61";

type RefreshResult = {
    success?: boolean;
    mode?: string;
    trade_executed?: boolean;
    error?: string;
    persistence?: {
        persisted?: string[];
        totalPersisted?: number;
    };
};

type DryRunResult = {
    success?: boolean;
    mode?: string;
    audit_saved?: boolean;
    trade_executed?: boolean;
    error?: string;
    bot?: {
        name?: string;
        status?: string;
    };
    evaluation?: {
        signal?: string;
        reason?: string;
    };
};

function authorized(request: NextRequest): boolean {
    const secret = process.env.BOT_WORKER_SECRET;

    if (!secret) return false;

    const authorization =
        request.headers.get("authorization") ?? "";

    const supplied = authorization.startsWith("Bearer ")
        ? authorization.slice(7)
        : "";

    if (!supplied) return false;

    const expectedBuffer = Buffer.from(secret);
    const suppliedBuffer = Buffer.from(supplied);

    if (expectedBuffer.length !== suppliedBuffer.length) {
        return false;
    }

    return timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export async function POST(request: NextRequest) {
    if (!authorized(request)) {
        return NextResponse.json(
            {
                success: false,
                error: "Unauthorized.",
                trade_executed: false,
            },
            { status: 401 }
        );
    }

    const baseUrl = new URL(request.url).origin;

    const headers = {
        Authorization: request.headers.get("authorization")!,
        Accept: "application/json",
        "Content-Type": "application/json",
    };

    try {
        // STEP 1: Refresh and persist live market prices.

        const refreshResponse = await fetch(
            `${baseUrl}/api/market-data/live`,
            {
                method: "POST",
                headers,
                cache: "no-store",
                signal: AbortSignal.timeout(40000),
            }
        );

        const refresh =
            await refreshResponse.json() as RefreshResult;

        const persisted = refresh.persistence?.persisted ?? [];

        if (
            !refreshResponse.ok ||
            refresh.success !== true ||
            refresh.mode !== "AUTHENTICATED_REFRESH" ||
            refresh.trade_executed !== false ||
            !persisted.includes("BTC/USDT")
        ) {
            throw new Error(
                refresh.error ||
                "Live market refresh or BTC persistence failed."
            );
        }

        // STEP 2: Evaluate the demo bot without executing trades.

        const dryRunResponse = await fetch(
            `${baseUrl}/api/bots/dry-run`,
            {
                method: "POST",
                headers,
                body: JSON.stringify({
                    bot_id: BOT_ID,
                }),
                cache: "no-store",
                signal: AbortSignal.timeout(10000),
            }
        );

        const dryRun =
            await dryRunResponse.json() as DryRunResult;

        if (
            !dryRunResponse.ok ||
            dryRun.success !== true ||
            dryRun.mode !== "DRY_RUN" ||
            dryRun.audit_saved !== true ||
            dryRun.trade_executed !== false
        ) {
            throw new Error(
                dryRun.error ||
                "Bot evaluation or audit verification failed."
            );
        }

        return NextResponse.json({
            success: true,
            mode: "DRY_RUN",
            source: "SUPABASE_CRON",
            marketsUpdated: refresh.persistence?.totalPersisted ?? 0,
            bot: dryRun.bot,
            evaluation: dryRun.evaluation,
            audit_saved: true,
            trade_executed: false,
            completed_at: new Date().toISOString(),
        });
    } catch (error) {
        const message = error instanceof Error
            ? error.message
            : "Cloud automation failed.";

        console.error("[LAUNCHPAD Cloud Automation]", message);

        // Record failure in Supabase through the existing API.

        try {
            await fetch(
                `${baseUrl}/api/automation-events`,
                {
                    method: "POST",
                    headers,
                    body: JSON.stringify({
                        bot_id: BOT_ID,
                        event_type: "error",
                        event_kind: "worker_failed",
                        message: `Cloud automation failed: ${message}`,
                        metadata: {
                            mode: "DRY_RUN",
                            source: "SUPABASE_CRON",
                            trade_executed: false,
                        },
                    }),
                    cache: "no-store",
                    signal: AbortSignal.timeout(8000),
                }
            );
        } catch (auditError) {
            console.error(
                "[LAUNCHPAD Cloud Automation] Failure audit could not be sent:",
                auditError
            );
        }

        return NextResponse.json(
            {
                success: false,
                mode: "DRY_RUN",
                error: message,
                trade_executed: false,
            },
            { status: 500 }
        );
    }
}
