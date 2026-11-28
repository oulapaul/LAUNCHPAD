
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
            typeof body.bot_id === "string" ? body.bot_id.trim() : "";

        const eventType =
            typeof body.event_type === "string"
                ? body.event_type.trim()
                : "";

        const message =
            typeof body.message === "string"
                ? body.message.trim().slice(0, 1000)
                : "";

        const eventKind =
            typeof body.event_kind === "string"
                ? body.event_kind.trim()
                : "";

        if (!botId || !message) {
            return NextResponse.json(
                {
                    success: false,
                    error: "bot_id and message are required.",
                },
                { status: 400 }
            );
        }

        if (!["error", "warning"].includes(eventType)) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Only error and warning events are accepted.",
                },
                { status: 400 }
            );
        }

        if (
            !["worker_failed", "worker_recovered"].includes(eventKind)
        ) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Invalid automation event kind.",
                },
                { status: 400 }
            );
        }

        const admin = createAdminClient();

        const { data: bot, error: botError } = await admin
            .from("trading_bots")
            .select("id, user_id, name")
            .eq("id", botId)
            .maybeSingle();

        if (botError) throw botError;

        if (!bot) {
            return NextResponse.json(
                { success: false, error: "Bot not found." },
                { status: 404 }
            );
        }

        const metadata =
            body.metadata &&
            typeof body.metadata === "object" &&
            !Array.isArray(body.metadata)
                ? body.metadata
                : {};

        const { error: insertError } = await admin
            .from("bot_logs")
            .insert({
                bot_id: bot.id,
                user_id: bot.user_id,
                event_type: eventType,
                message,
                metadata: {
                    ...metadata,
                    mode: "DRY_RUN",
                    bot_name: bot.name,
                    event_kind: eventKind,
                    trade_executed: false,
                    recorded_at: new Date().toISOString(),
                },
            });

        if (insertError) throw insertError;

        return NextResponse.json({
            success: true,
            event_kind: eventKind,
        });
    } catch (error) {
        console.error("Automation event API error:", error);

        return NextResponse.json(
            {
                success: false,
                error: "Unable to record automation event.",
            },
            { status: 500 }
        );
    }
}

export async function GET() {
    return NextResponse.json(
        {
            success: false,
            error: "Use POST to record an automation event.",
        },
        { status: 405 }
    );
}
