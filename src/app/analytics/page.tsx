
"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import type { ReactNode } from "react";
import {
    Area,
    AreaChart,
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    Pie,
    PieChart,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from "recharts";
import {
    Activity,
    ArrowDownRight,
    ArrowUpRight,
    BarChart3,
    CalendarDays,
    CircleDollarSign,
    Download,
    Percent,
    RefreshCw,
    Target,
    TrendingUp,
    Wallet,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Period = "7D" | "1M" | "3M" | "1Y";

type Asset = {
    id: string;
    symbol: string;
    name: string;
    price: number;
    change: number;
};

type Position = {
    id: string;
    asset_id: string;
    side: string;
    quantity: number;
    entry_price: number;
};

type Trade = {
    id: string;
    asset_id: string;
    side: string;
    quantity: number;
    execution_price: number;
    fee: number;
    realized_pnl: number;
    executed_at: string;
};

type Allocation = {
    name: string;
    symbol: string;
    value: number;
    color: string;
};

type ChartPoint = {
    date: string;
    pnl: number;
    volume: number;
    wins: number;
    losses: number;
};

const tooltipStyle = {
    backgroundColor: "#111a2b",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "12px",
    color: "#fff",
};

const assetColor = (symbol: string) => {
    if (symbol.includes("BTC")) return "#f59e0b";
    if (symbol.includes("ETH")) return "#818cf8";
    if (symbol.includes("SOL")) return "#c084fc";
    if (symbol.includes("XAU")) return "#facc15";
    if (symbol.includes("EUR")) return "#38bdf8";
    return "#34d399";
};

const money = (value: number, currency = "USD") => {
    try {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency,
            maximumFractionDigits: 2,
        }).format(value);
    } catch {
        return `${currency} ${value.toLocaleString("en-US", {
            maximumFractionDigits: 2,
        })}`;
    }
};

function MetricCard({
    title,
    value,
    change,
    positive,
    icon,
    subtitle,
}: {
    title: string;
    value: string;
    change?: string;
    positive?: boolean;
    icon: ReactNode;
    subtitle: string;
}) {
    return (
        <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
            <div className="mb-5 flex items-center justify-between">
                <p className="text-sm text-slate-400">{title}</p>

                <div className="rounded-xl bg-white/5 p-2.5 text-blue-400">
                    {icon}
                </div>
            </div>

            <p className="text-2xl font-bold tracking-tight">{value}</p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
                {change && (
                    <span
                        className={`flex items-center gap-1 text-xs font-semibold ${
                            positive
                                ? "text-emerald-400"
                                : "text-rose-400"
                        }`}
                    >
                        {positive ? (
                            <ArrowUpRight size={14} />
                        ) : (
                            <ArrowDownRight size={14} />
                        )}
                        {change}
                    </span>
                )}

                <span className="text-xs text-slate-500">
                    {subtitle}
                </span>
            </div>
        </div>
    );
}

export default function AnalyticsPage() {
    const supabase = useMemo(() => createClient(), []);

    const isFetching = useRef(false);

    const [period, setPeriod] = useState<Period>("7D");

    const [referenceDate, setReferenceDate] =
        useState<Date | null>(null);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const [cashBalance, setCashBalance] = useState(0);
    const [baseCurrency, setBaseCurrency] = useState("USD");

    const [assets, setAssets] = useState<Asset[]>([]);
    const [positions, setPositions] = useState<Position[]>([]);
    const [trades, setTrades] = useState<Trade[]>([]);

    useEffect(() => {
        setReferenceDate(new Date());
    }, []);

    const fetchAnalytics = useCallback(async () => {
        if (isFetching.current) return;

        isFetching.current = true;
        setError("");

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error(
                    "Please log in to view analytics."
                );
            }

            const {
                data: account,
                error: accountError,
            } = await supabase
                .from("accounts")
                .select("id, balance, base_currency")
                .eq("user_id", user.id)
                .eq("account_type", "demo")
                .single();

            if (accountError || !account) {
                throw new Error(
                    "Could not load your demo account."
                );
            }

            const [
                { data: assetRows, error: assetsError },
                { data: positionRows, error: positionsError },
                { data: tradeRows, error: tradesError },
                { data: priceRows, error: pricesError },
            ] = await Promise.all([
                supabase
                    .from("assets")
                    .select("id, symbol, name")
                    .eq("is_active", true),

                supabase
                    .from("positions")
                    .select(
                        "id, asset_id, side, quantity, entry_price"
                    )
                    .eq("account_id", account.id)
                    .eq("status", "open"),

                supabase
                    .from("trades")
                    .select(
                        "id, asset_id, side, quantity, execution_price, fee, realized_pnl, executed_at"
                    )
                    .eq("account_id", account.id)
                    .order("executed_at", {
                        ascending: true,
                    })
                    .limit(5000),

                supabase
                    .from("market_prices")
                    .select("asset_id, price, change_24h"),
            ]);

            if (assetsError) throw assetsError;
            if (positionsError) throw positionsError;
            if (tradesError) throw tradesError;
            if (pricesError) throw pricesError;

            const priceMap = new Map(
                (priceRows ?? []).map((item) => [
                    item.asset_id,
                    {
                        price: Number(item.price ?? 0),
                        change: Number(item.change_24h ?? 0),
                    },
                ])
            );

            const loadedAssets: Asset[] = (
                assetRows ?? []
            ).map((asset) => {
                const market = priceMap.get(asset.id);

                return {
                    id: asset.id,
                    symbol: asset.symbol,
                    name: asset.name,
                    price: market?.price ?? 0,
                    change: market?.change ?? 0,
                };
            });

            const loadedPositions: Position[] = (
                positionRows ?? []
            ).map((position) => ({
                id: position.id,
                asset_id: position.asset_id,
                side: position.side,
                quantity: Number(position.quantity ?? 0),
                entry_price: Number(
                    position.entry_price ?? 0
                ),
            }));

            const loadedTrades: Trade[] = (
                tradeRows ?? []
            ).map((trade) => ({
                id: trade.id,
                asset_id: trade.asset_id,
                side: trade.side,
                quantity: Number(trade.quantity ?? 0),
                execution_price: Number(
                    trade.execution_price ?? 0
                ),
                fee: Number(trade.fee ?? 0),
                realized_pnl: Number(
                    trade.realized_pnl ?? 0
                ),
                executed_at: trade.executed_at,
            }));

            setCashBalance(
                Number(account.balance ?? 0)
            );

            setBaseCurrency(
                account.base_currency || "USD"
            );

            setAssets(loadedAssets);
            setPositions(loadedPositions);
            setTrades(loadedTrades);
        } catch (err) {
            console.error(
                "Analytics loading error:",
                err
            );

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load analytics."
            );
        } finally {
            setLoading(false);
            isFetching.current = false;
        }
    }, [supabase]);

    // Initial load and automatic refresh every 15 seconds.
    useEffect(() => {
        fetchAnalytics();

        const interval = window.setInterval(() => {
            if (
                document.visibilityState === "visible"
            ) {
                fetchAnalytics();
            }
        }, 15000);

        return () => {
            window.clearInterval(interval);
        };
    }, [fetchAnalytics]);

    const refreshAnalytics = async () => {
        if (isFetching.current) return;

        setRefreshing(true);

        try {
            await fetchAnalytics();
        } finally {
            setRefreshing(false);
        }
    };

    const assetMap = useMemo(
        () =>
            new Map(
                assets.map((asset) => [
                    asset.id,
                    asset,
                ])
            ),
        [assets]
    );

    const periodStart = useMemo(() => {
        if (!referenceDate) return null;

        const days: Record<Period, number> = {
            "7D": 7,
            "1M": 30,
            "3M": 90,
            "1Y": 365,
        };

        const date = new Date(
            referenceDate.getTime()
        );

        date.setDate(
            date.getDate() - days[period]
        );

        date.setHours(0, 0, 0, 0);

        return date;
    }, [period, referenceDate]);

    const periodTrades = useMemo(
        () =>
            periodStart
                ? trades.filter(
                    (trade) =>
                        new Date(trade.executed_at) >=
                        periodStart
                )
                : [],
        [trades, periodStart]
    );

    const wins = periodTrades.filter(
        (trade) => trade.realized_pnl > 0
    ).length;

    const losses = periodTrades.filter(
        (trade) => trade.realized_pnl < 0
    ).length;

    const resolvedTrades = wins + losses;

    const winRate =
        resolvedTrades > 0
            ? (wins / resolvedTrades) * 100
            : 0;

    const realizedPnl = periodTrades.reduce(
        (total, trade) =>
            total + trade.realized_pnl,
        0
    );

    const tradingVolume = periodTrades.reduce(
        (total, trade) =>
            total +
            trade.quantity * trade.execution_price,
        0
    );

    const tradingFees = periodTrades.reduce(
        (total, trade) =>
            total + trade.fee,
        0
    );

    const holdings = useMemo(() => {
        const map = new Map<string, number>();

        positions.forEach((position) => {
            const current =
                map.get(position.asset_id) ?? 0;

            map.set(
                position.asset_id,
                current + position.quantity
            );
        });

        return map;
    }, [positions]);

    const holdingsValue = positions.reduce(
        (total, position) => {
            const asset = assetMap.get(
                position.asset_id
            );

            if (!asset) return total;

            return (
                total +
                position.quantity * asset.price
            );
        },
        0
    );

    const portfolioValue =
        cashBalance + holdingsValue;

    // Unrealized P/L for all open positions.
    const unrealizedPnl = positions.reduce(
        (total, position) => {
            const asset = assetMap.get(
                position.asset_id
            );

            if (!asset) return total;

            const difference =
                position.side === "short"
                    ? position.entry_price -
                      asset.price
                    : asset.price -
                      position.entry_price;

            return (
                total +
                difference * position.quantity
            );
        },
        0
    );

    const allocationData = useMemo(() => {
        const result: Allocation[] = [];

        if (cashBalance > 0) {
            result.push({
                name: "Cash balance",
                symbol: baseCurrency,
                value: cashBalance,
                color: "#34d399",
            });
        }

        assets.forEach((asset) => {
            const quantity =
                holdings.get(asset.id) ?? 0;

            const value =
                quantity * asset.price;

            if (value > 0) {
                result.push({
                    name: asset.name,
                    symbol: asset.symbol,
                    value,
                    color: assetColor(asset.symbol),
                });
            }
        });

        return result.sort(
            (a, b) => b.value - a.value
        );
    }, [
        assets,
        holdings,
        cashBalance,
        baseCurrency,
    ]);

    const chartData = useMemo(() => {
        if (!referenceDate || !periodStart) {
            return [];
        }

        const points: ChartPoint[] = [];

        const daily = new Map<
            string,
            {
                pnl: number;
                volume: number;
                wins: number;
                losses: number;
            }
        >();

        const cursor = new Date(
            periodStart.getTime()
        );

        cursor.setHours(0, 0, 0, 0);

        const today = new Date(
            referenceDate.getTime()
        );

        today.setHours(0, 0, 0, 0);

        while (cursor <= today) {
            const key = [
                cursor.getFullYear(),
                String(
                    cursor.getMonth() + 1
                ).padStart(2, "0"),
                String(
                    cursor.getDate()
                ).padStart(2, "0"),
            ].join("-");

            daily.set(key, {
                pnl: 0,
                volume: 0,
                wins: 0,
                losses: 0,
            });

            cursor.setDate(
                cursor.getDate() + 1
            );
        }

        periodTrades.forEach((trade) => {
            const date = new Date(
                trade.executed_at
            );

            const key = [
                date.getFullYear(),
                String(
                    date.getMonth() + 1
                ).padStart(2, "0"),
                String(
                    date.getDate()
                ).padStart(2, "0"),
            ].join("-");

            const existing = daily.get(key);

            if (!existing) return;

            existing.pnl += trade.realized_pnl;

            existing.volume +=
                trade.quantity *
                trade.execution_price;

            if (trade.realized_pnl > 0) {
                existing.wins += 1;
            }

            if (trade.realized_pnl < 0) {
                existing.losses += 1;
            }
        });

        let cumulativePnl = 0;

        daily.forEach((value, key) => {
            cumulativePnl += value.pnl;

            const date = new Date(
                `${key}T12:00:00`
            );

            points.push({
                date: date.toLocaleDateString(
                    "en-US",
                    {
                        month: "short",
                        day: "numeric",
                    }
                ),
                pnl: Number(
                    cumulativePnl.toFixed(2)
                ),
                volume: Number(
                    value.volume.toFixed(2)
                ),
                wins: value.wins,
                losses: value.losses,
            });
        });

        return points;
    }, [
        periodTrades,
        periodStart,
        referenceDate,
    ]);

    const totalAllocation = allocationData.reduce(
        (total, item) =>
            total + item.value,
        0
    );

    const exportReport = () => {
        const rows: (string | number)[][] = [
            ["LAUNCHPAD ANALYTICS REPORT"],
            ["Report period", period],
            ["Base currency", baseCurrency],
            [
                "Portfolio value",
                portfolioValue.toFixed(2),
            ],
            [
                "Cash balance",
                cashBalance.toFixed(2),
            ],
            [
                "Open holdings value",
                holdingsValue.toFixed(2),
            ],
            [
                "Realized profit/loss",
                realizedPnl.toFixed(2),
            ],
            [
                "Unrealized profit/loss",
                unrealizedPnl.toFixed(2),
            ],
            ["Win rate", `${winRate.toFixed(2)}%`],
            ["Total trades", periodTrades.length],
            ["Winning trades", wins],
            ["Losing trades", losses],
            [
                "Trading volume",
                tradingVolume.toFixed(2),
            ],
            [
                "Trading fees",
                tradingFees.toFixed(2),
            ],
            [],
            ["ASSET ALLOCATION"],
            ["Asset", "Symbol", "Value"],
            ...allocationData.map((item) => [
                item.name,
                item.symbol,
                item.value.toFixed(2),
            ]),
            [],
            ["TRADES"],
            [
                "Date",
                "Asset",
                "Side",
                "Quantity",
                "Execution Price",
                "Fee",
                "Realized P/L",
            ],
            ...periodTrades.map((trade) => [
                trade.executed_at,
                assetMap.get(
                    trade.asset_id
                )?.symbol ?? "Unknown",
                trade.side,
                trade.quantity,
                trade.execution_price,
                trade.fee,
                trade.realized_pnl,
            ]),
        ];

        const escapeCSV = (
            value: string | number
        ) =>
            `"${String(value).replace(/"/g, '""')}"`;

        const csv = rows
            .map((row) =>
                row.map(escapeCSV).join(",")
            )
            .join("\n");

        const blob = new Blob(
            ["\uFEFF" + csv],
            {
                type: "text/csv;charset=utf-8;",
            }
        );

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;

        link.download =
            `launchpad-analytics-${period.toLowerCase()}.csv`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    };

    return (
        <main className="min-h-screen bg-[#080d18] p-4 text-white sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl space-y-7">

                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <p className="mb-2 text-sm text-slate-400">
                            Account / Analytics
                        </p>

                        <h1 className="text-3xl font-bold tracking-tight">
                            Analytics
                        </h1>

                        <p className="mt-2 text-sm text-slate-400">
                            Monitor your real demo trading performance and activity.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            onClick={refreshAnalytics}
                            disabled={refreshing}
                            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"
                        >
                            <RefreshCw
                                size={17}
                                className={
                                    refreshing
                                        ? "animate-spin"
                                        : ""
                                }
                            />
                            Refresh
                        </button>

                        <button
                            onClick={exportReport}
                            disabled={loading || !!error}
                            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold transition hover:bg-blue-500 disabled:opacity-50"
                        >
                            <Download size={17} />
                            Export report
                        </button>
                    </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <Activity
                        size={19}
                        className="mt-0.5 shrink-0 text-amber-400"
                    />

                    <p className="text-sm text-amber-200/90">
                        Demo analytics: figures are calculated from your
                        recorded demo account, trades and open positions.
                        Market prices may be illustrative rather than live.
                    </p>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300">
                        {error}
                    </div>
                )}

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <MetricCard
                        title="Portfolio value"
                        value={
                            loading
                                ? "Loading..."
                                : money(portfolioValue, baseCurrency)
                        }
                        icon={<Wallet size={20} />}
                        subtitle="Cash plus estimated open holdings"
                    />

                    <MetricCard
                        title="Realized profit / loss"
                        value={
                            loading
                                ? "Loading..."
                                : money(realizedPnl, baseCurrency)
                        }
                        positive={realizedPnl >= 0}
                        change={
                            loading
                                ? undefined
                                : `${realizedPnl >= 0 ? "+" : ""}${money(realizedPnl, baseCurrency)}`
                        }
                        icon={<TrendingUp size={20} />}
                        subtitle={`Selected period: ${period}`}
                    />

                    <MetricCard
                        title="Win rate"
                        value={
                            loading
                                ? "Loading..."
                                : `${winRate.toFixed(1)}%`
                        }
                        icon={<Target size={20} />}
                        subtitle={`${wins} wins / ${losses} losses`}
                    />

                    <MetricCard
                        title="Trading volume"
                        value={
                            loading
                                ? "Loading..."
                                : money(tradingVolume, baseCurrency)
                        }
                        icon={<BarChart3 size={20} />}
                        subtitle={`${periodTrades.length} recorded trades`}
                    />
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Unrealized P/L
                            </span>
                            <TrendingUp size={20} className="text-blue-400" />
                        </div>

                        <p
                            className={`text-2xl font-bold ${
                                unrealizedPnl >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                            }`}
                        >
                            {loading
                                ? "..."
                                : money(unrealizedPnl, baseCurrency)}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Estimated open-position performance
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Trading fees
                            </span>
                            <CircleDollarSign size={20} className="text-amber-400" />
                        </div>

                        <p className="text-2xl font-bold">
                            {loading
                                ? "..."
                                : money(tradingFees, baseCurrency)}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Fees in the selected period
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Resolved trades
                            </span>
                            <Percent size={20} className="text-purple-400" />
                        </div>

                        <p className="text-2xl font-bold">
                            {loading ? "..." : resolvedTrades}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Trades with realized profit or loss
                        </p>
                    </div>
                </section>

                <section className="rounded-2xl border border-white/5 bg-[#111a2b] p-5 sm:p-6">
                    <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="font-semibold">
                                Realized P/L performance
                            </h2>

                            <p className="mt-1 text-xs text-slate-500">
                                Cumulative realized profit and loss from recorded trades
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            {(["7D", "1M", "3M", "1Y"] as Period[]).map(
                                (item) => (
                                    <button
                                        key={item}
                                        onClick={() => setPeriod(item)}
                                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                                            period === item
                                                ? "bg-blue-600 text-white"
                                                : "bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white"
                                        }`}
                                    >
                                        {item}
                                    </button>
                                )
                            )}
                        </div>
                    </div>

                    <div className="mb-5">
                        <p className="text-xs text-slate-500">
                            Realized P/L for selected period
                        </p>

                        <p
                            className={`mt-1 text-3xl font-bold ${
                                realizedPnl >= 0
                                    ? "text-emerald-400"
                                    : "text-rose-400"
                            }`}
                        >
                            {loading
                                ? "Loading..."
                                : money(realizedPnl, baseCurrency)}
                        </p>

                        <p className="mt-2 text-sm text-slate-400">
                            Unrealized P/L: {money(unrealizedPnl, baseCurrency)}
                        </p>
                    </div>

                    <div className="h-[300px] w-full">
                        {loading || !referenceDate ? (
                            <div className="flex h-full items-center justify-center text-sm text-slate-400">
                                Loading performance...
                            </div>
                        ) : chartData.length === 0 ? (
                            <div className="flex h-full items-center justify-center text-sm text-slate-500">
                                No performance data available.
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart
                                    data={chartData}
                                    margin={{
                                        top: 10,
                                        right: 10,
                                        left: 0,
                                        bottom: 0,
                                    }}
                                >
                                    <defs>
                                        <linearGradient
                                            id="realizedPnlGradient"
                                            x1="0"
                                            y1="0"
                                            x2="0"
                                            y2="1"
                                        >
                                            <stop
                                                offset="0%"
                                                stopColor="#3b82f6"
                                                stopOpacity={0.35}
                                            />
                                            <stop
                                                offset="100%"
                                                stopColor="#3b82f6"
                                                stopOpacity={0}
                                            />
                                        </linearGradient>
                                    </defs>

                                    <CartesianGrid
                                        stroke="rgba(255,255,255,0.06)"
                                        vertical={false}
                                    />

                                    <XAxis
                                        dataKey="date"
                                        stroke="#64748b"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 12 }}
                                    />

                                    <YAxis
                                        stroke="#64748b"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 12 }}
                                        tickFormatter={(value: number) =>
                                            money(value, baseCurrency)
                                        }
                                        width={85}
                                    />

                                    <Tooltip
                                        contentStyle={tooltipStyle}
                                        formatter={(value) => [
                                            money(Number(value), baseCurrency),
                                            "Cumulative realized P/L",
                                        ]}
                                    />

                                    <Area
                                        type="monotone"
                                        dataKey="pnl"
                                        stroke="#3b82f6"
                                        strokeWidth={3}
                                        fill="url(#realizedPnlGradient)"
                                        activeDot={{
                                            r: 5,
                                            fill: "#60a5fa",
                                        }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        )}
                    </div>
                </section>

                <section className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5 sm:p-6">
                        <div className="mb-5">
                            <h2 className="font-semibold">Asset allocation</h2>

                            <p className="mt-1 text-xs text-slate-500">
                                Distribution of cash and current open holdings
                            </p>
                        </div>

                        <div className="relative h-[260px]">
                            {loading ? (
                                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                                    Loading allocation...
                                </div>
                            ) : allocationData.length === 0 ? (
                                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                                    No allocation data available.
                                </div>
                            ) : (
                                <>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={allocationData}
                                                dataKey="value"
                                                nameKey="name"
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={72}
                                                outerRadius={105}
                                                paddingAngle={4}
                                                stroke="none"
                                            >
                                                {allocationData.map((item) => (
                                                    <Cell
                                                        key={item.symbol}
                                                        fill={item.color}
                                                    />
                                                ))}
                                            </Pie>

                                            <Tooltip
                                                contentStyle={tooltipStyle}
                                                formatter={(value) => [
                                                    money(Number(value), baseCurrency),
                                                    "Value",
                                                ]}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>

                                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                                        <span className="text-xs text-slate-500">
                                            Portfolio
                                        </span>

                                        <span className="mt-1 text-xl font-bold">
                                            {money(totalAllocation, baseCurrency)}
                                        </span>
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="mt-4 space-y-4">
                            {allocationData.map((item) => {
                                const percentage =
                                    totalAllocation > 0
                                        ? (item.value / totalAllocation) * 100
                                        : 0;

                                return (
                                    <div
                                        key={item.symbol}
                                        className="flex items-center justify-between gap-4"
                                    >
                                        <div className="flex items-center gap-3">
                                            <span
                                                className="h-3 w-3 rounded-full"
                                                style={{
                                                    backgroundColor: item.color,
                                                }}
                                            />

                                            <div>
                                                <p className="text-sm font-medium">
                                                    {item.name}
                                                </p>

                                                <p className="text-xs text-slate-500">
                                                    {item.symbol}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="text-right">
                                            <p className="text-sm font-semibold">
                                                {percentage.toFixed(1)}%
                                            </p>

                                            <p className="mt-1 text-xs text-slate-500">
                                                {money(item.value, baseCurrency)}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5 sm:p-6">
                        <div className="mb-5">
                            <h2 className="font-semibold">Trading volume</h2>

                            <p className="mt-1 text-xs text-slate-500">
                                Daily executed trade value in the selected period
                            </p>
                        </div>

                        <div className="mb-5">
                            <p className="text-3xl font-bold">
                                {loading
                                    ? "..."
                                    : money(tradingVolume, baseCurrency)}
                            </p>

                            <p className="mt-2 text-xs text-slate-500">
                                Total execution value
                            </p>
                        </div>

                        <div className="h-[280px] w-full">
                            {loading || !referenceDate ? (
                                <div className="flex h-full items-center justify-center text-sm text-slate-400">
                                    Loading trading volume...
                                </div>
                            ) : chartData.length === 0 ? (
                                <div className="flex h-full items-center justify-center text-sm text-slate-500">
                                    No trading volume data available.
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={chartData}>
                                        <CartesianGrid
                                            stroke="rgba(255,255,255,0.06)"
                                            vertical={false}
                                        />

                                        <XAxis
                                            dataKey="date"
                                            stroke="#64748b"
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 12 }}
                                        />

                                        <YAxis
                                            stroke="#64748b"
                                            tickLine={false}
                                            axisLine={false}
                                            tick={{ fontSize: 12 }}
                                            tickFormatter={(value: number) =>
                                                `${Math.round(value / 1000)}k`
                                            }
                                        />

                                        <Tooltip
                                            contentStyle={tooltipStyle}
                                            formatter={(value) => [
                                                money(Number(value), baseCurrency),
                                                "Trading volume",
                                            ]}
                                        />

                                        <Bar
                                            dataKey="volume"
                                            fill="#3b82f6"
                                            radius={[6, 6, 0, 0]}
                                            maxBarSize={38}
                                        />
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </div>
                    </div>
                </section>

                <section className="rounded-2xl border border-white/5 bg-[#111a2b] p-5 sm:p-6">
                    <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="font-semibold">Trade statistics</h2>

                            <p className="mt-1 text-xs text-slate-500">
                                Winning and losing trades based on realized P/L
                            </p>
                        </div>

                        <span className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-400">
                            <CalendarDays className="mr-2 inline" size={14} />
                            {period} report
                        </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div className="rounded-xl bg-[#0c1423] p-4">
                            <p className="text-xs text-slate-500">
                                Total executions
                            </p>

                            <p className="mt-2 text-2xl font-bold">
                                {loading ? "..." : periodTrades.length}
                            </p>
                        </div>

                        <div className="rounded-xl bg-[#0c1423] p-4">
                            <p className="text-xs text-slate-500">
                                Winning trades
                            </p>

                            <p className="mt-2 text-2xl font-bold text-emerald-400">
                                {loading ? "..." : wins}
                            </p>
                        </div>

                        <div className="rounded-xl bg-[#0c1423] p-4">
                            <p className="text-xs text-slate-500">
                                Losing trades
                            </p>

                            <p className="mt-2 text-2xl font-bold text-rose-400">
                                {loading ? "..." : losses}
                            </p>
                        </div>
                    </div>

                    <div className="mt-7 h-[280px] w-full">
                        {loading || !referenceDate ? (
                            <div className="flex h-full items-center justify-center text-sm text-slate-400">
                                Loading trade statistics...
                            </div>
                        ) : chartData.length === 0 ? (
                            <div className="flex h-full items-center justify-center text-sm text-slate-500">
                                No trade statistics available.
                            </div>
                        ) : (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={chartData}>
                                    <CartesianGrid
                                        stroke="rgba(255,255,255,0.06)"
                                        vertical={false}
                                    />

                                    <XAxis
                                        dataKey="date"
                                        stroke="#64748b"
                                        tickLine={false}
                                        axisLine={false}
                                    />

                                    <YAxis
                                        stroke="#64748b"
                                        tickLine={false}
                                        axisLine={false}
                                    />

                                    <Tooltip contentStyle={tooltipStyle} />

                                    <Bar
                                        dataKey="wins"
                                        name="Winning trades"
                                        fill="#34d399"
                                        radius={[5, 5, 0, 0]}
                                    />

                                    <Bar
                                        dataKey="losses"
                                        name="Losing trades"
                                        fill="#f87171"
                                        radius={[5, 5, 0, 0]}
                                    />
                                </BarChart>
                            </ResponsiveContainer>
                        )}
                    </div>

                    <div className="mt-4 flex flex-wrap gap-5 text-xs text-slate-400">
                        <span>
                            <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-emerald-400" />
                            Winning trades
                        </span>

                        <span>
                            <span className="mr-2 inline-block h-2.5 w-2.5 rounded-full bg-rose-400" />
                            Losing trades
                        </span>
                    </div>

                    <p className="mt-5 text-xs text-slate-500">
                        Trades with zero realized P/L are excluded from the
                        win-rate calculation. They remain included in total
                        executions and trading volume.
                    </p>
                </section>

                <div className="flex items-center gap-2 pb-4 text-xs text-slate-500">
                    <Activity size={15} />
                    Analytics are calculated from your Supabase demo account.
                    Historical account snapshots are not currently stored.
                </div>
            </div>
        </main>
    );
}
