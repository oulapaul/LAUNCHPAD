
import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

type Bot = {
  id: string;
  user_id: string;
  market: string;
  strategy: string;
  status: string;
};

type Evaluation = {
  success: boolean;
  signal: "buy" | "sell" | "hold";
  reason?: string;
  price?: number;
  samples?: number;
  trade_executed?: boolean;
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
        mode: "DRY_RUN",
        error: "Unauthorized.",
        trade_executed: false,
      },
      { status: 401 }
    );
  }

  try {
    const admin = createAdminClient();

    const { data: bots, error: botsError } = await admin
      .from("trading_bots")
      .select("id, user_id, market, strategy, status")
      .eq("status", "Running");

    if (botsError) throw botsError;

    const results: Array<Record<string, unknown>> = [];

    for (const bot of (bots ?? []) as Bot[]) {
      const evaluatedAt = new Date().toISOString();

      try {
        // Evaluate strategy only. Never execute an order.
        const { data, error } = await admin.rpc(
          "evaluate_demo_bot_signal",
          { p_bot_id: bot.id }
        );

        if (error) throw error;

        const evaluation = data as Evaluation;

        if (!evaluation || !evaluation.success) {
          throw new Error("Strategy evaluation failed.");
        }

        const signal = ["buy", "sell", "hold"].includes(
          evaluation.signal
        )
          ? evaluation.signal
          : "hold";

        const reason =
          evaluation.reason ?? "No signal explanation provided.";

        // Save the signal and risk audit records.
        const { error: auditError } = await admin
          .from("bot_logs")
          .insert([
            {
              bot_id: bot.id,
              user_id: bot.user_id,
              event_type: "signal",
              message: `DRY_RUN signal: ${signal.toUpperCase()}`,
              metadata: {
                mode: "DRY_RUN",
                market: bot.market,
                strategy: bot.strategy,
                signal,
                reason,
                price: evaluation.price ?? null,
                samples: evaluation.samples ?? null,
                trade_executed: false,
                evaluated_at: evaluatedAt,
              },
            },
            {
              bot_id: bot.id,
              user_id: bot.user_id,
              event_type: "risk_check",
              message: "DRY_RUN safety check passed. No order submitted.",
              metadata: {
                mode: "DRY_RUN",
                market: bot.market,
                strategy: bot.strategy,
                signal,
                trade_executed: false,
                evaluated_at: evaluatedAt,
              },
            },
          ]);

        if (auditError) throw auditError;

        results.push({
          bot_id: bot.id,
          market: bot.market,
          strategy: bot.strategy,
          signal,
          reason,
          price: evaluation.price ?? null,
          samples: evaluation.samples ?? null,
          mode: "DRY_RUN",
          audit_saved: true,
          trade_executed: false,
        });
      } catch (botError) {
        const message =
          botError instanceof Error
            ? botError.message
            : "Unknown evaluation error.";

        await admin.from("bot_logs").insert({
          bot_id: bot.id,
          user_id: bot.user_id,
          event_type: "error",
          message,
          metadata: {
            mode: "DRY_RUN",
            market: bot.market,
            strategy: bot.strategy,
            trade_executed: false,
            evaluated_at: evaluatedAt,
          },
        });

        results.push({
          bot_id: bot.id,
          market: bot.market,
          signal: "error",
          error: message,
          mode: "DRY_RUN",
          trade_executed: false,
        });
      }
    }

    return NextResponse.json({
      success: true,
      mode: "DRY_RUN",
      processed: results.length,
      results,
      trade_executed: false,
      executed_at: new Date().toISOString(),
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Worker failed.";

    console.error("DRY_RUN worker error:", message);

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

export async function GET() {
  return NextResponse.json(
    {
      success: false,
      mode: "DRY_RUN",
      error: "Use POST to run the worker.",
      trade_executed: false,
    },
    { status: 405 }
  );
}