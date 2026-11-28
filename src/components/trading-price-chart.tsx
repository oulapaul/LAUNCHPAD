
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Area,
    AreaChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import { RefreshCw, TrendingUp } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type PricePoint = {
    price: number;
    recorded_at: string;
};

type ChartPoint = {
    time: string;
    timestamp: number;
    price: number;
};

type TimeRange = "1h" | "24h" | "7d";

type Props = {
    assetId: string | null;
    symbol: string;
    currentPrice: number;
};

const ranges: { label: string; value: TimeRange }[] = [
    { label: "1H", value: "1h" },
    { label: "24H", value: "24h" },
    { label: "7D", value: "7d" },
];

const rangeMilliseconds: Record<TimeRange, number> = {
    "1h": 60 * 60 * 1000,
    "24h": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
};

export default function TradingPriceChart({
    assetId,
    symbol,
    currentPrice,
}: Props) {
    const supabase = useMemo(() => createClient(), []);

    const [range, setRange] = useState<TimeRange>("24h");
    const [data, setData] = useState<ChartPoint[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const loadHistory = useCallback(async () => {
        if (!assetId) {
            setData([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }

        setRefreshing(true);

        try {
            const from = new Date(
                Date.now() - rangeMilliseconds[range]
            ).toISOString();

            const { data: history, error: historyError } =
                await supabase
                    .from("market_price_history")
                    .select("price,recorded_at")
                    .eq("asset_id", assetId)
                    .gte("recorded_at", from)
                    .order("recorded_at", { ascending: true })
                    .limit(500);

            if (historyError) throw historyError;

            const points: ChartPoint[] = (
                (history || []) as PricePoint[]
            )
                .map((item) => {
                    const timestamp = new Date(
                        item.recorded_at
                    ).getTime();

                    return {
                        timestamp,
                        time: new Date(
                            item.recorded_at
                        ).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                        }),
                        price: Number(item.price),
                    };
                })
                .filter(
                    (item) =>
                        Number.isFinite(item.price) &&
                        item.price > 0 &&
                        Number.isFinite(item.timestamp)
                );

            setData(points);
            setError("");
        } catch (err) {
            console.error("Trading chart history error:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load historical prices."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [assetId, range, supabase]);

    useEffect(() => {
        setLoading(true);
        void loadHistory();

        const interval = setInterval(() => {
            void loadHistory();
        }, 15000);

        return () => clearInterval(interval);
    }, [loadHistory]);

    const firstPrice = data[0]?.price ?? 0;
    const lastPrice = data[data.length - 1]?.price ?? currentPrice;

    const movement =
        firstPrice > 0
            ? ((lastPrice - firstPrice) / firstPrice) * 100
            : 0;

    const positive = movement >= 0;

    const chartColor = positive ? "#22c55e" : "#ef4444";

    const formatPrice = (value: number) =>
        value.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 6,
        });

    return (
        <section className="mb-6 rounded-xl border border-gray-800 bg-[#111a2d] p-5 md:p-6">

            {/* Chart header */}
            <div className="mb-5 flex flex-wrap items-center justify-between gap-4">

                <div>
                    <div className="flex items-center gap-2">
                        <TrendingUp
                            size={20}
                            className="text-blue-400"
                        />

                        <h2 className="text-xl font-semibold">
                            Price history
                        </h2>
                    </div>

                    <p className="mt-1 text-sm text-gray-400">
                        {symbol} · Historical simulated market prices
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">

                    {ranges.map((item) => (
                        <button
                            key={item.value}
                            type="button"
                            onClick={() => setRange(item.value)}
                            className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                                range === item.value
                                    ? "bg-blue-600 text-white shadow-lg shadow-blue-600/20"
                                    : "border border-gray-700 text-gray-400 hover:bg-gray-800 hover:text-white"
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}

                    <button
                        type="button"
                        onClick={() => void loadHistory()}
                        disabled={refreshing}
                        title="Refresh chart"
                        className="rounded-lg border border-gray-700 p-2 text-gray-400 transition hover:bg-gray-800 hover:text-white disabled:opacity-50"
                    >
                        <RefreshCw
                            size={16}
                            className={
                                refreshing ? "animate-spin" : ""
                            }
                        />
                    </button>

                </div>
            </div>

            {/* Price information */}
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">

                <div>
                    <p className="text-xs text-gray-500">
                        Latest recorded price
                    </p>

                    <p className="mt-1 text-2xl font-bold tracking-tight">
                        {formatPrice(lastPrice || currentPrice)}
                    </p>
                </div>

                {data.length > 1 && (
                    <div
                        className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                            positive
                                ? "bg-green-500/10 text-green-400"
                                : "bg-red-500/10 text-red-400"
                        }`}
                    >
                        {positive ? "+" : ""}
                        {movement.toFixed(3)}%

                        <span className="ml-2 font-normal text-gray-400">
                            selected period
                        </span>
                    </div>
                )}

            </div>

            {/* Historical chart */}
            <div className="h-[300px] w-full">

                {loading ? (
                    <div className="flex h-full items-center justify-center text-sm text-gray-400">
                        Loading historical prices...
                    </div>
                ) : error ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">

                        <p className="text-sm text-red-300">
                            Could not load price history.
                        </p>

                        <p className="max-w-lg text-xs text-gray-500">
                            {error}
                        </p>

                        <button
                            type="button"
                            onClick={() => void loadHistory()}
                            className="rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-gray-800"
                        >
                            Try again
                        </button>

                    </div>
                ) : data.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-center text-sm text-gray-400">
                        No historical prices are available for this period.
                    </div>
                ) : (
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart
                            data={data}
                            margin={{
                                top: 10,
                                right: 12,
                                left: 8,
                                bottom: 5,
                            }}
                        >

                            <defs>
                                <linearGradient
                                    id="tradingPriceGradient"
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1"
                                >
                                    <stop
                                        offset="0%"
                                        stopColor={chartColor}
                                        stopOpacity={0.32}
                                    />

                                    <stop
                                        offset="90%"
                                        stopColor={chartColor}
                                        stopOpacity={0.02}
                                    />
                                </linearGradient>
                            </defs>

                            <CartesianGrid
                                stroke="#263247"
                                strokeDasharray="4 4"
                                vertical={false}
                            />

                            <XAxis
                                dataKey="time"
                                tick={{
                                    fill: "#94a3b8",
                                    fontSize: 11,
                                }}
                                axisLine={{
                                    stroke: "#334155",
                                }}
                                tickLine={false}
                                minTickGap={40}
                            />

                            <YAxis
                                domain={["auto", "auto"]}
                                tick={{
                                    fill: "#94a3b8",
                                    fontSize: 11,
                                }}
                                axisLine={false}
                                tickLine={false}
                                tickFormatter={(value: number) =>
                                    Number(value).toLocaleString(
                                        "en-US",
                                        {
                                            notation: "compact",
                                            maximumFractionDigits: 2,
                                        }
                                    )
                                }
                                width={65}
                            />

                            <Tooltip
                                contentStyle={{
                                    backgroundColor: "#080d1b",
                                    border: "1px solid #334155",
                                    borderRadius: "10px",
                                    color: "#fff",
                                    padding: "12px",
                                }}
                                labelStyle={{
                                    color: "#94a3b8",
                                    marginBottom: "5px",
                                }}
                                labelFormatter={(label) =>
                                    `Recorded: ${label}`
                                }
                                formatter={(value) => [
                                    formatPrice(Number(value)),
                                    "Market price",
                                ]}
                            />

                            <Area
                                type="monotone"
                                dataKey="price"
                                stroke={chartColor}
                                strokeWidth={2.5}
                                fill="url(#tradingPriceGradient)"
                                fillOpacity={1}
                                dot={false}
                                activeDot={{
                                    r: 5,
                                    stroke: chartColor,
                                    strokeWidth: 2,
                                    fill: "#ffffff",
                                }}
                                animationDuration={500}
                            />

                        </AreaChart>
                    </ResponsiveContainer>
                )}

            </div>

            {/* Chart footer */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-gray-800 pt-3">

                <p className="text-xs text-gray-500">
                    Source: market_price_history
                </p>

                <div className="flex items-center gap-2 text-xs text-gray-500">

                    <span
                        className={`h-2 w-2 rounded-full ${
                            positive ? "bg-green-400" : "bg-red-400"
                        }`}
                    />

                    {positive ? "Upward movement" : "Downward movement"}

                    <span className="mx-1">·</span>

                    {refreshing
                        ? "Refreshing..."
                        : "Refreshes every 15 seconds"}

                </div>

            </div>

            <p className="mt-2 text-xs text-gray-600">
                Historical simulated prices. These are not live exchange quotes.
            </p>

        </section>
    );
}
