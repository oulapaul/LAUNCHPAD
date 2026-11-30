
import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

const ALLOWED_OTP_TYPES: EmailOtpType[] = [
    "signup",
    "email",
    "recovery",
    "invite",
    "magiclink",
    "email_change",
];

export async function GET(request: NextRequest) {
    const requestUrl = new URL(request.url);

    const code = requestUrl.searchParams.get("code");
    const tokenHash = requestUrl.searchParams.get("token_hash");
    const rawType = requestUrl.searchParams.get("type");
    const rawNext = requestUrl.searchParams.get("next") ?? "/";

    const safeNext =
        rawNext.startsWith("/") && !rawNext.startsWith("//")
            ? rawNext
            : "/";

    const supabase = await createClient();

    let verificationError: string | null = null;

    if (code) {
        const { error } =
            await supabase.auth.exchangeCodeForSession(code);

        verificationError = error?.message ?? null;
    } else if (
        tokenHash &&
        rawType &&
        ALLOWED_OTP_TYPES.includes(rawType as EmailOtpType)
    ) {
        const { error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: rawType as EmailOtpType,
        });

        verificationError = error?.message ?? null;
    } else {
        verificationError = "Missing or invalid confirmation parameters.";
    }

    if (verificationError) {
        console.error("Supabase authentication confirmation failed:", verificationError);

        return NextResponse.redirect(
            new URL(
                "/login?error=verification",
                requestUrl.origin
            )
        );
    }

    return NextResponse.redirect(
        new URL(safeNext, requestUrl.origin)
    );
}
