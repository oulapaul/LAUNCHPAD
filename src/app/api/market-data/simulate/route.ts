
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

const BOT_ID = "253e2494-ab07-40ee-94b9-38da966d5d61";

function isAuthorized(request: NextRequest): boolean {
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
  if (!isAuthorized(request)) {
    return NextResponse.json(
      { success: false, error: "Unauthorized." },
      { status: 401 }
    );
  }

  try {
    const admin = createAdminClient();

    const { data: bot, error: botError } = await admin
      .from("trading_bots")
      .select("id, user_id, name")
      .eq("id", BOT_ID)
      .maybeSingle();

    if (botError) throw botError;

    if (!bot) {
      return NextResponse.json(
        {
          success: false,
          error: "Automation audit bot was not found.",
        },
        { status: 404 }
      );
    }

    const recordedAt = new Date().toISOString();

    const { error: auditError } = await admin
      .from("bot_logs")
      .insert({
        bot_id: bot.id,
        user_id: bot.user_id,
        event_type: "warning",
        message:
          "Synthetic market simulation was blocked to protect live market data.",
        metadata: {
          event_kind: "simulation_blocked",
          mode: "DRY_RUN",
          bot_name: bot.name,
          trade_executed: false,
          market_prices_modified: false,
          market_history_modified: false,
          recorded_at: recordedAt,
        },
      });

    if (auditError) {
      console.error(
        "[Market Simulation] Audit logging failed:",
        auditError.message
      );
    }

    return NextResponse.json(
      {
        success: true,
        mode: "DRY_RUN",
        message:
          "Simulation is disabled. Live market data was not modified.",
        simulation_enabled: false,
        market_prices_modified: false,
        market_history_modified: false,
        trade_executed: false,
        audit_recorded: !auditError,
        recorded_at: recordedAt,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("[Market Simulation] Failed:", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to record simulation-blocked event.",
        trade_executed: false,
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json(
    {
      success: false,
      mode: "DRY_RUN",
      simulation_enabled: false,
      error: "Synthetic market simulation is disabled.",
      trade_executed: false,
    },
    { status: 403 }
  );
}
