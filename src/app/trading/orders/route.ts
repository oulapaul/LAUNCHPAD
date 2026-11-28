
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
    try {
        const supabase = await createClient();

        // Verify the logged-in user.
        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: "You must be logged in to trade." },
                { status: 401 }
            );
        }

        const body = await request.json();

        const symbol =
            typeof body.symbol === "string" ? body.symbol.trim() : "";

        const side =
            typeof body.side === "string" ? body.side.toLowerCase() : "";

        const quantity = Number(body.quantity);

        if (!symbol || !["buy", "sell"].includes(side)) {
            return NextResponse.json(
                { error: "Invalid market or order direction." },
                { status: 400 }
            );
        }

        if (
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            quantity > 1_000_000_000
        ) {
            return NextResponse.json(
                { error: "Enter a valid quantity." },
                { status: 400 }
            );
        }

        // Execute through the authenticated database function.
        const { data, error } = await supabase.rpc(
            "execute_demo_market_order",
            {
                p_symbol: symbol,
                p_side: side,
                p_quantity: quantity,
            }
        );

        if (error) {
            console.error("Demo trading error:", error.message);

            return NextResponse.json(
                { error: error.message || "Unable to execute order." },
                { status: 400 }
            );
        }

        return NextResponse.json({
            success: true,
            order: data,
        });
    } catch (error) {
        console.error("Trading API error:", error);

        return NextResponse.json(
            { error: "An unexpected error occurred while processing your order." },
            { status: 500 }
        );
    }
}
