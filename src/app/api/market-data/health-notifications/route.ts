
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const FRESHNESS_THRESHOLD_MS = 2 * 60 * 1000;

const WORKER_MARKETS = [
    "BTC/USDT",
    "ETH/USDT",
    "SOL/USDT",
    "EUR/USD",
    "XAU/USD",
] as const;

type FeedStatus = "fresh" | "stale" | "unavailable";

type MarketFeed = {
    symbol: string;
    status: FeedStatus;
};

type NotificationMetadata = {
    state?: string;
    feeds?: MarketFeed[];
};

export async function POST() {
    try {
        // Verify the authenticated user through their server session.
        const supabase = await createClient();

        const {
            data: { user },
            error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
            return NextResponse.json(
                { error: "Authentication required." },
                { status: 401 }
            );
        }

        // Server-only admin client.
        // The user ID always comes from the verified session.
        const admin = createAdminClient();

        // Retrieve the five worker-managed assets.
        const { data: assets, error: assetsError } = await admin
            .from("assets")
            .select("id, symbol")
            .in("symbol", [...WORKER_MARKETS]);

        if (assetsError) {
            throw assetsError;
        }

        const assetRows = assets ?? [];
        const assetIds = assetRows.map((asset) => asset.id);

        // Retrieve stored price timestamps.
        const { data: prices, error: pricesError } =
            assetIds.length > 0
                ? await admin
                      .from("market_prices")
                      .select("asset_id, updated_at")
                      .in("asset_id", assetIds)
                : { data: [], error: null };

        if (pricesError) {
            throw pricesError;
        }

        // Build a timestamp lookup for each asset.
        const priceMap = new Map(
            (prices ?? []).map((price) => [
                price.asset_id,
                price.updated_at,
            ])
        );

        const now = Date.now();

        // Evaluate the health of each worker-managed market.
        const feeds: MarketFeed[] = WORKER_MARKETS.map(
            (symbol) => {
                const asset = assetRows.find(
                    (item) => item.symbol === symbol
                );

                const updatedAt = asset
                    ? priceMap.get(asset.id)
                    : null;

                const timestamp = updatedAt
                    ? Date.parse(updatedAt)
                    : NaN;

                let status: FeedStatus = "unavailable";

                if (
                    Number.isFinite(timestamp) &&
                    timestamp <= now &&
                    now - timestamp <= FRESHNESS_THRESHOLD_MS
                ) {
                    status = "fresh";
                } else if (
                    Number.isFinite(timestamp) &&
                    timestamp <= now
                ) {
                    status = "stale";
                }

                return {
                    symbol,
                    status,
                };
            }
        );

        const unhealthyFeeds = feeds.filter(
            (feed) => feed.status !== "fresh"
        );

        const healthy = unhealthyFeeds.length === 0;

        // Generate a stable state fingerprint for notification deduplication.
        const state = healthy
            ? "healthy"
            : unhealthyFeeds
                  .map(
                      (feed) =>
                          `${feed.symbol}:${feed.status}`
                  )
                  .join("|");

        // Retrieve the most recent market-feed notification for this user.
        const {
            data: previousNotification,
            error: previousError,
        } = await admin
            .from("notifications")
            .select("id, metadata")
            .eq("user_id", user.id)
            .eq("notification_type", "market_feed")
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle();

        if (previousError) {
            throw previousError;
        }

        const previousMetadata = (
            previousNotification?.metadata ?? {}
        ) as NotificationMetadata;

        const previousState = previousMetadata.state ?? null;

        // Do not create duplicate notifications for an unchanged state.
        if (previousState === state) {
            return NextResponse.json({
                success: true,
                changed: false,
                state: healthy ? "healthy" : "unhealthy",
            });
        }

        // Avoid creating a recovery notification on the first healthy check.
        if (healthy && previousState === null) {
            return NextResponse.json({
                success: true,
                changed: false,
                state: "healthy",
            });
        }

        // Prepare notification title.
        const title = healthy
            ? "Market feeds recovered"
            : feeds.some(
                    (feed) => feed.status === "unavailable"
                )
              ? "Market feed unavailable"
              : "Market feed delayed";

        // Prepare notification message.
        const message = healthy
            ? "All five worker-managed market feeds are fresh again."
            : unhealthyFeeds
                  .map(
                      (feed) =>
                          `${feed.symbol}: ${feed.status}`
                  )
                  .join(", ");

        // Insert the notification using the verified user ID.
        const { error: insertError } = await admin
            .from("notifications")
            .insert({
                user_id: user.id,
                notification_type: "market_feed",
                title,
                message,
                metadata: {
                    source: "market_feed_monitor",
                    state,
                    feeds,
                    checked_at: new Date().toISOString(),
                },
            });

        if (insertError) {
            throw insertError;
        }

        return NextResponse.json({
            success: true,
            changed: true,
            state: healthy ? "healthy" : "unhealthy",
        });
    } catch (error) {
        console.error(
            "Market feed notification error:",
            error
        );

        return NextResponse.json(
            {
                error:
                    "Unable to process market feed notifications.",
            },
            { status: 500 }
        );
    }
}