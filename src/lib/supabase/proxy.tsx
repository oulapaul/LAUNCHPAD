
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
    const pathname = request.nextUrl.pathname;

    // API endpoints that authenticate themselves.
    const workerApiPaths = [
        "/api/market-data/simulate",
        "/api/bots/dry-run",
    ];

    if (
        pathname === "/api/market-data/live" ||
        workerApiPaths.includes(pathname)
    ) {
        return NextResponse.next();
    }

    let supabaseResponse = NextResponse.next({
        request,
    });

    const supabase = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
        {
            cookies: {
                getAll() {
                    return request.cookies.getAll();
                },

                setAll(cookiesToSet) {
                    cookiesToSet.forEach(({ name, value }) => {
                        request.cookies.set(name, value);
                    });

                    supabaseResponse = NextResponse.next({
                        request,
                    });

                    cookiesToSet.forEach(({ name, value, options }) => {
                        supabaseResponse.cookies.set(
                            name,
                            value,
                            options
                        );
                    });
                },
            },
        }
    );

    const { data, error } = await supabase.auth.getClaims();

    const claims = data?.claims;

    const userId =
        typeof claims?.sub === "string"
            ? claims.sub
            : null;

    const publicPaths = [
        "/login",
        "/register",
        "/forgot-password",
        "/reset-password",
        "/auth/confirm",
    ];

    const isPublicPath = publicPaths.some(
        (path) =>
            pathname === path ||
            pathname.startsWith(`${path}/`)
    );

    const isAdminPath =
        pathname === "/admin" ||
        pathname.startsWith("/admin/");

    const isAuthenticated =
        !error && !!claims && !!userId;

    // Redirect unauthenticated users to login
    // unless they are visiting a public page.
    if (!isAuthenticated && !isPublicPath) {
        const redirectResponse = NextResponse.redirect(
            new URL("/login", request.url)
        );

        supabaseResponse.cookies.getAll().forEach((cookie) => {
            redirectResponse.cookies.set(cookie);
        });

        return redirectResponse;
    }

    // Verify the authenticated user's role.
    if (isAuthenticated && userId) {
        const { data: roleRecord, error: roleError } =
            await supabase
                .from("user_roles")
                .select("role")
                .eq("user_id", userId)
                .maybeSingle();

        const isAdmin =
            !roleError && roleRecord?.role === "admin";

        // Block ordinary users from admin pages.
        if (isAdminPath && !isAdmin) {
            const redirectResponse = NextResponse.redirect(
                new URL("/", request.url)
            );

            supabaseResponse.cookies.getAll().forEach((cookie) => {
                redirectResponse.cookies.set(cookie);
            });

            return redirectResponse;
        }

        // Redirect administrators from the normal dashboard.
        // Do not redirect them away from /login.
        if (isAdmin && pathname === "/") {
            const redirectResponse = NextResponse.redirect(
                new URL("/admin", request.url)
            );

            supabaseResponse.cookies.getAll().forEach((cookie) => {
                redirectResponse.cookies.set(cookie);
            });

            return redirectResponse;
        }
    }

    return supabaseResponse;
}
