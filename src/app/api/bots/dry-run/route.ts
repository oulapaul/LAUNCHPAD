
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

function authorized(request: NextRequest): boolean {
    const secret = process.env.BOT_WORKER_SECRET;

    if (!secret) return false;

    const authorization = request.headers.get("authorization") ?? "";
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
            { success: false, error: "Unauthorized." },
            { status: 401 }
        );
    }

    try {
        const body = await request.json().catch(() => ({}));

        const botId =
            typeof body.bot_id === "string"
                ? body.bot_id.trim()
                : "";

        if (!botId) {
            return NextResponse.json(
                { success: false, error: "bot_id is required." },
                { status: 400 }
            );
        }

        const admin = createAdminClient();

        const { data: bot, error: botError } = await admin
            .from("trading_bots")
            .select("id, user_id, name, market, strategy, status")
            .eq("id", botId)
            .maybeSingle();

        if (botError) throw botError;

        if (!bot) {
            return NextResponse.json(
                { success: false, error: "Bot not found." },
                { status: 404 }
            );
        }

        if (bot.status === "Stopped") {
            return NextResponse.json(
                {
                    success: false,
                    error: "Stopped bots cannot be evaluated.",
                },
                { status: 409 }
            );
        }

        // Evaluate the bot without executing a real trade.
        const { data: evaluation, error: evaluationError } =
            await admin.rpc("evaluate_demo_bot_signal", {
                p_bot_id: bot.id,
            });

        if (evaluationError) throw evaluationError;

        if (!evaluation || typeof evaluation !== "object") {
            throw new Error("Bot evaluation returned an invalid result.");
        }

        const evaluatedAt = new Date().toISOString();

        const signal =
            typeof evaluation.signal === "string"
                ? evaluation.signal.toLowerCase()
                : "unknown";

        const reason =
            typeof evaluation.reason === "string"
                ? evaluation.reason
                : "No signal explanation provided.";

        // Save the signal and safety audit records together.
        // If the database insert fails, the API reports the failure.
        const { error: auditError } = await admin
            .from("bot_logs")
            .insert([
                {
                    bot_id: bot.id,
                    user_id: bot.user_id,
                    event_type: "signal",
                    message: `Bot evaluated: ${signal.toUpperCase()}`,
                    metadata: {
                        mode: "DRY_RUN",
                        bot_name: bot.name,
                        bot_status: bot.status,
                        market: bot.market,
                        symbol: bot.market,
                        strategy: bot.strategy,
                        signal,
                        reason,
                        trade_executed: false,
                        evaluated_at: evaluatedAt,
                    },
                },
                {
                    bot_id: bot.id,
                    user_id: bot.user_id,
                    event_type: "risk_check",
                    message:
                        "DRY_RUN safety check passed. No trade was executed.",
                    metadata: {
                        mode: "DRY_RUN",
                        bot_name: bot.name,
                        bot_status: bot.status,
                        market: bot.market,
                        strategy: bot.strategy,
                        signal,
                        trade_executed: false,
                        evaluated_at: evaluatedAt,
                    },
                },
            ]);

        if (auditError) {
            console.error("Bot audit logging failed:", auditError.message);
            throw new Error(
                "Bot evaluation completed, but audit history could not be saved."
            );
        }

        return NextResponse.json({
            success: true,
            mode: "DRY_RUN",
            trade_executed: false,
            audit_saved: true,
            bot: {
                id: bot.id,
                name: bot.name,
                market: bot.market,
                strategy: bot.strategy,
                status: bot.status,
            },
            evaluation,
            evaluated_at: evaluatedAt,
        });
    } catch (error) {
        const message =
            error instanceof Error
                ? error.message
                : "Dry run failed.";

        console.error("Bot dry-run error:", message);

        return NextResponse.json(
            {
                success: false,
                mode: "DRY_RUN",
                trade_executed: false,
                error: message,
            },
            { status: 500 }
        );
    }
}

export async function GET() {
    return NextResponse.json(
        {
            success: false,
            error: "Use POST to evaluate a bot.",
        },
        { status: 405 }
    );
}
