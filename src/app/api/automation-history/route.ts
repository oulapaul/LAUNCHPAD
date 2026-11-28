
import { NextResponse, connection } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Keep this outside the try/catch.
// Next.js must be allowed to handle the prerendering signal.
export async function GET() {
    await connection();

    try {
        const supabase = await createClient();

        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                {
                    success: false,
                    error: "Authentication required.",
                },
                { status: 401 }
            );
        }

        const { data, error } = await supabase
            .from("bot_logs")
            .select(
                "id, bot_id, event_type, message, metadata, created_at"
            )
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) {
            console.error(
                "Automation history error:",
                error.message
            );

            return NextResponse.json(
                {
                    success: false,
                    error: "Unable to load automation history.",
                },
                { status: 500 }
            );
        }

        const events = data ?? [];

        return NextResponse.json(
            {
                success: true,
                count: events.length,
                events,
            },
            {
                headers: {
                    "Cache-Control":
                        "no-store, no-cache, must-revalidate",
                },
            }
        );
    } catch (error) {
        console.error(
            "Automation history API error:",
            error
        );

        return NextResponse.json(
            {
                success: false,
                error: "Unexpected history error.",
            },
            { status: 500 }
        );
    }
}