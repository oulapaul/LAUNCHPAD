
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
    ArrowLeft,
    ArrowDownRight,
    ArrowUpRight,
    Wallet,
    PieChart,
    Search,
    TrendingUp,
    Coins,
    RefreshCw,
    BriefcaseBusiness,
    Clock,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Account = {
    id: string;
    balance: number;
    base_currency: string;
};

type Position = {
    id: string;
    asset_id: string;
    side: "long" | "short";
    quantity: number;
    entry_price: number;
    opened_at: string;
};

type Asset = {
    id: string;
    symbol: string;
    name: string;
    asset_type: string;
};

type MarketPrice = {
    asset_id: string;
    price: number;
    change_24h: number;
};

type ClosedPosition = Position & {
    status: string;
};

type Holding = {
    id: string;
    symbol: string;
    name: string;
    side: "long" | "short";
    quantity: number;
    entryPrice: number;
    price: number | null;
    change: number;
    value: number;
    pnl: number | null;
    assetType: string;
};

export default function PortfolioPage() {
    const supabase = useMemo(() => createClient(), []);

    const requestInProgress = useRef(false);

    const [account, setAccount] = useState<Account | null>(null);
    const [holdings, setHoldings] = useState<Holding[]>([]);
    const [closedPositions, setClosedPositions] = useState<ClosedPosition[]>([]);
    const [assets, setAssets] = useState<Asset[]>([]);
    const [prices, setPrices] = useState<MarketPrice[]>([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const loadPortfolio = useCallback(
        async (showRefreshing = false) => {
            if (requestInProgress.current) return;

            requestInProgress.current = true;

            if (showRefreshing) {
                setRefreshing(true);
            }

            try {
                setError("");

                const {
                    data: { user },
                    error: authError,
                } = await supabase.auth.getUser();

                if (authError || !user) {
                    throw new Error("Please log in to view your portfolio.");
                }

                const { data: accountData, error: accountError } =
                    await supabase
                        .from("accounts")
                        .select("id, balance, base_currency")
                        .eq("user_id", user.id)
                        .eq("account_type", "demo")
                        .maybeSingle();

                if (accountError) throw accountError;

                if (!accountData) {
                    throw new Error(
                        "Your demo trading account was not found."
                    );
                }

                const currentAccount: Account = {
                    id: accountData.id,
                    balance: Number(accountData.balance),
                    base_currency: accountData.base_currency || "USD",
                };

                setAccount(currentAccount);

                const { data: positionData, error: positionError } =
                    await supabase
                        .from("positions")
                        .select(
                            "id, asset_id, side, quantity, entry_price, opened_at"
                        )
                        .eq("account_id", currentAccount.id)
                        .eq("status", "open")
                        .order("opened_at", { ascending: false });

                if (positionError) throw positionError;

                const openPositions = (positionData || []) as Position[];

                const assetIds = [
                    ...new Set(
                        openPositions.map((position) => position.asset_id)
                    ),
                ];

                let assetData: Asset[] = [];
                let priceData: MarketPrice[] = [];

                if (assetIds.length > 0) {
                    const [assetResult, priceResult] = await Promise.all([
                        supabase
                            .from("assets")
                            .select("id, symbol, name, asset_type")
                            .in("id", assetIds),

                        supabase
                            .from("market_prices")
                            .select("asset_id, price, change_24h")
                            .in("asset_id", assetIds),
                    ]);

                    if (assetResult.error) throw assetResult.error;
                    if (priceResult.error) throw priceResult.error;

                    assetData = (assetResult.data || []) as Asset[];
                    priceData = (priceResult.data || []) as MarketPrice[];
                }

                setAssets(assetData);
                setPrices(priceData);

                const assetMap = new Map(
                    assetData.map((asset) => [asset.id, asset])
                );

                const priceMap = new Map(
                    priceData.map((marketPrice) => [
                        marketPrice.asset_id,
                        marketPrice,
                    ])
                );

                const nextHoldings: Holding[] = openPositions.map(
                    (position) => {
                        const asset = assetMap.get(position.asset_id);
                        const marketPrice = priceMap.get(position.asset_id);

                        const quantity = Number(position.quantity);
                        const entryPrice = Number(position.entry_price);

                        const rawPrice = Number(marketPrice?.price);
                        const price =
                            marketPrice &&
                                Number.isFinite(rawPrice) &&
                                rawPrice >= 0
                                ? rawPrice
                                : null;

                        const rawChange = Number(marketPrice?.change_24h);
                        const change = Number.isFinite(rawChange)
                            ? rawChange
                            : 0;

                        const validPosition =
                            Number.isFinite(quantity) &&
                            Number.isFinite(entryPrice);

                        const pnl =
                            price !== null && validPosition
                                ? position.side === "short"
                                    ? (entryPrice - price) * quantity
                                    : (price - entryPrice) * quantity
                                : null;

                        return {
                            id: position.id,
                            symbol: asset?.symbol || "UNKNOWN",
                            name: asset?.name || "Unknown asset",
                            side: position.side,
                            quantity,
                            entryPrice,
                            price,
                            change,
                            value:
                                price !== null && Number.isFinite(quantity)
                                    ? price * quantity
                                    : 0,
                            pnl,
                            assetType: asset?.asset_type || "unknown",
                        };
                    }
                );

                setHoldings(nextHoldings);

                const { data: closedData, error: closedError } =
                    await supabase
                        .from("positions")
                        .select(
                            "id, asset_id, side, quantity, entry_price, opened_at, status"
                        )
                        .eq("account_id", currentAccount.id)
                        .eq("status", "closed")
                        .order("opened_at", { ascending: false })
                        .limit(5);

                if (closedError) throw closedError;

                setClosedPositions((closedData || []) as ClosedPosition[]);

                setLastUpdated(new Date());
            } catch (err) {
                console.error("Portfolio loading error:", err);

                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load portfolio."
                );
            } finally {
                requestInProgress.current = false;
                setLoading(false);
                setRefreshing(false);
            }
        },
        [supabase]
    );

    // Initial load, automatic refresh, and browser-tab refresh.
    useEffect(() => {
        void loadPortfolio();

        const interval = window.setInterval(() => {
            if (document.visibilityState === "visible") {
                void loadPortfolio();
            }
        }, 15000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                void loadPortfolio();
            }
        };

        document.addEventListener(
            "visibilitychange",
            handleVisibilityChange
        );

        return () => {
            window.clearInterval(interval);

            document.removeEventListener(
                "visibilitychange",
                handleVisibilityChange
            );
        };
    }, [loadPortfolio]);

    const formatMoney = (value: number) => {
        const currency = account?.base_currency || "USD";

        try {
            return new Intl.NumberFormat("en-US", {
                style: "currency",
                currency,
                maximumFractionDigits: 2,
            }).format(value);
        } catch {
            return `${currency} ${value.toFixed(2)}`;
        }
    };

    const totalHoldingsValue = holdings.reduce(
        (sum, holding) => sum + holding.value,
        0
    );

    const cashBalance = account?.balance || 0;
    const totalValue = cashBalance + totalHoldingsValue;

    const unrealizedPnl = holdings.reduce(
        (sum, holding) => sum + (holding.pnl ?? 0),
        0
    );

    const missingPriceCount = holdings.filter(
        (holding) => holding.price === null
    ).length;

    const dailyChange = holdings.reduce(
        (sum, holding) =>
            holding.price !== null
                ? sum + holding.value * (holding.change / 100)
                : sum,
        0
    );

    const filteredHoldings = holdings.filter(
        (holding) =>
            holding.name.toLowerCase().includes(search.toLowerCase()) ||
            holding.symbol.toLowerCase().includes(search.toLowerCase())
    );

    const largestHolding = [...holdings].sort(
        (a, b) => b.value - a.value
    )[0];

    const totalAssets = new Set(
        holdings.map((holding) => holding.symbol)
    ).size;

    const handleRefresh = () => {
        void loadPortfolio(true);
    };

    const assetNames = (assetId: string) => {
        const asset = assets.find((item) => item.id === assetId);
        return asset?.symbol || "Unknown asset";
    };

    if (loading) {
        return (
            <main className="min-h-screen bg-[#080d1b] p-8 text-white">
                <div className="mx-auto max-w-7xl">
                    <div className="animate-pulse space-y-5">
                        <div className="h-8 w-48 rounded bg-gray-800" />

                        <div className="grid gap-4 md:grid-cols-4">
                            {[1, 2, 3, 4].map((item) => (
                                <div
                                    key={item}
                                    className="h-32 rounded-xl bg-[#111a2d]"
                                />
                            ))}
                        </div>

                        <div className="h-72 rounded-xl bg-[#111a2d]" />
                    </div>

                    <p className="mt-5 text-center text-sm text-gray-400">
                        Loading your portfolio...
                    </p>
                </div>
            </main>
        );
    }

    if (error) {
        return (
            <main className="min-h-screen bg-[#080d1b] p-8 text-white">
                <div className="mx-auto max-w-xl rounded-xl border border-red-500/30 bg-[#111a2d] p-8 text-center">
                    <h1 className="text-xl font-bold">
                        Portfolio unavailable
                    </h1>

                    <p className="mt-3 text-sm text-red-300">
                        {error}
                    </p>

                    <button
                        onClick={handleRefresh}
                        disabled={refreshing}
                        className="mt-6 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold hover:bg-blue-500 disabled:opacity-50"
                    >
                        {refreshing ? "Retrying..." : "Try again"}
                    </button>

                    <Link
                        href="/"
                        className="mt-4 block text-sm text-gray-400 hover:text-white"
                    >
                        Back to dashboard
                    </Link>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-[#080d1b] p-5 text-white md:p-8">
            <div className="mx-auto max-w-7xl">

                {/* Header */}
                <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/"
                            className="mb-3 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
                        >
                            <ArrowLeft size={16} />
                            Back to dashboard
                        </Link>

                        <h1 className="text-3xl font-bold">
                            Portfolio
                        </h1>

                        <p className="mt-2 text-sm text-gray-400">
                            Monitor your actual demo holdings and portfolio performance.
                        </p>

                        {lastUpdated && (
                            <p className="mt-2 text-xs text-gray-500">
                                Last updated: {lastUpdated.toLocaleTimeString()}
                                {" · "}
                                Auto-refresh every 15 seconds
                            </p>
                        )}
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleRefresh}
                            disabled={refreshing}
                            className="flex items-center gap-2 rounded-lg border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-[#172238] disabled:opacity-50"
                        >
                            <RefreshCw
                                size={15}
                                className={
                                    refreshing ? "animate-spin" : ""
                                }
                            />
                            {refreshing ? "Refreshing..." : "Refresh"}
                        </button>

                        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
                            Demo portfolio
                        </div>
                    </div>
                </header>

                {missingPriceCount > 0 && (
                    <div className="mb-5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-300">
                        Market prices are unavailable for {missingPriceCount} open position(s).
                        Their unrealized P/L is excluded until prices are available.
                    </div>
                )}

                {/* Summary cards */}
                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <Wallet className="mb-4 text-blue-400" size={22} />

                        <p className="text-sm text-gray-400">
                            Total portfolio value
                        </p>

                        <h2 className="mt-2 text-2xl font-bold">
                            {formatMoney(totalValue)}
                        </h2>

                        <p className="mt-2 text-xs text-gray-500">
                            Cash + open positions
                        </p>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <TrendingUp className="mb-4 text-green-400" size={22} />

                        <p className="text-sm text-gray-400">
                            Unrealized profit / loss
                        </p>

                        <h2
                            className={`mt-2 text-2xl font-bold ${unrealizedPnl >= 0
                                    ? "text-green-400"
                                    : "text-red-400"
                                }`}
                        >
                            {unrealizedPnl >= 0 ? "+" : ""}
                            {formatMoney(unrealizedPnl)}
                        </h2>

                        <p className="mt-2 text-xs text-gray-500">
                            Based on available current market prices
                        </p>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <Coins className="mb-4 text-purple-400" size={22} />

                        <p className="text-sm text-gray-400">
                            Assets held
                        </p>

                        <h2 className="mt-2 text-2xl font-bold">
                            {totalAssets}
                        </h2>

                        <p className="mt-2 text-xs text-gray-500">
                            Different asset types:{" "}
                            {new Set(assets.map((asset) => asset.asset_type)).size}
                        </p>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <PieChart className="mb-4 text-orange-400" size={22} />

                        <p className="text-sm text-gray-400">
                            Largest holding
                        </p>

                        <h2 className="mt-2 text-2xl font-bold">
                            {largestHolding?.symbol || "None"}
                        </h2>

                        <p className="mt-2 text-xs text-gray-500">
                            {largestHolding
                                ? formatMoney(largestHolding.value)
                                : "No open positions"}
                        </p>
                    </div>

                </section>

                {/* Allocation and account overview */}
                <section className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-6">
                        <h2 className="text-lg font-semibold">
                            Portfolio allocation
                        </h2>

                        <p className="mt-1 text-sm text-gray-400">
                            Distribution of your demo account value.
                        </p>

                        <div className="mt-6 space-y-5">

                            <div>
                                <div className="mb-2 flex justify-between gap-3 text-sm">
                                    <span className="font-medium">
                                        Cash balance
                                    </span>

                                    <span className="text-gray-400">
                                        {totalValue > 0
                                            ? ((cashBalance / totalValue) * 100).toFixed(1)
                                            : "0.0"}%
                                        {" · "}
                                        {formatMoney(cashBalance)}
                                    </span>
                                </div>

                                <div className="h-2 overflow-hidden rounded-full bg-gray-800">
                                    <div
                                        className="h-full rounded-full bg-purple-500"
                                        style={{
                                            width: `${totalValue > 0
                                                    ? (cashBalance / totalValue) * 100
                                                    : 0
                                                }%`,
                                        }}
                                    />
                                </div>
                            </div>

                            {holdings.map((holding) => {
                                const percentage =
                                    totalValue > 0
                                        ? (holding.value / totalValue) * 100
                                        : 0;

                                return (
                                    <div key={holding.id}>
                                        <div className="mb-2 flex justify-between gap-3 text-sm">
                                            <span className="font-medium">
                                                {holding.symbol}
                                                {" · "}
                                                {holding.side.toUpperCase()}
                                            </span>

                                            <span className="text-gray-400">
                                                {percentage.toFixed(1)}%
                                                {" · "}
                                                {formatMoney(holding.value)}
                                            </span>
                                        </div>

                                        <div className="h-2 overflow-hidden rounded-full bg-gray-800">
                                            <div
                                                className="h-full rounded-full bg-blue-500"
                                                style={{
                                                    width: `${Math.min(percentage, 100)}%`,
                                                }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}

                            {holdings.length === 0 && (
                                <p className="py-6 text-center text-sm text-gray-500">
                                    Your portfolio has no open positions yet.
                                </p>
                            )}

                        </div>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-6">
                        <h2 className="text-lg font-semibold">
                            Account overview
                        </h2>

                        <p className="mt-1 text-sm text-gray-400">
                            Your current demo account composition.
                        </p>

                        <div className="mt-6 space-y-4">

                            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
                                <span className="text-sm text-gray-400">
                                    Cash balance
                                </span>

                                <span className="font-semibold">
                                    {formatMoney(cashBalance)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
                                <span className="text-sm text-gray-400">
                                    Open position value
                                </span>

                                <span className="font-semibold">
                                    {formatMoney(totalHoldingsValue)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
                                <span className="text-sm text-gray-400">
                                    Base currency
                                </span>

                                <span className="font-semibold">
                                    {account?.base_currency || "USD"}
                                </span>
                            </div>

                            <div className="flex items-center justify-between border-b border-gray-800 pb-4">
                                <span className="text-sm text-gray-400">
                                    Account type
                                </span>

                                <span className="font-semibold text-amber-300">
                                    Demo
                                </span>
                            </div>

                            <div className="flex items-center justify-between">
                                <span className="text-sm text-gray-400">
                                    Estimated daily change
                                </span>

                                <span
                                    className={`font-semibold ${dailyChange >= 0
                                            ? "text-green-400"
                                            : "text-red-400"
                                        }`}
                                >
                                    {dailyChange >= 0 ? "+" : ""}
                                    {formatMoney(dailyChange)}
                                </span>
                            </div>

                        </div>
                    </div>

                </section>

                {/* Open positions */}
                <section className="mt-6 overflow-hidden rounded-xl border border-gray-800 bg-[#111a2d]">

                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-800 p-5">
                        <div>
                            <h2 className="text-lg font-semibold">
                                Your assets
                            </h2>

                            <p className="mt-1 text-sm text-gray-400">
                                Your actual open trading positions.
                            </p>
                        </div>

                        <div className="flex items-center gap-2 rounded-lg border border-gray-700 px-3">
                            <Search size={17} className="text-gray-400" />

                            <input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search assets..."
                                className="w-40 bg-transparent py-2 text-sm outline-none"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[950px] text-left text-sm">
                            <thead className="bg-[#0d1526] text-gray-400">
                                <tr>
                                    <th className="px-5 py-4">Asset</th>
                                    <th className="px-5 py-4">Side</th>
                                    <th className="px-5 py-4 text-right">Quantity</th>
                                    <th className="px-5 py-4 text-right">Entry price</th>
                                    <th className="px-5 py-4 text-right">Current price</th>
                                    <th className="px-5 py-4 text-right">24h change</th>
                                    <th className="px-5 py-4 text-right">Value</th>
                                    <th className="px-5 py-4 text-right">Unrealized P/L</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredHoldings.map((holding) => (
                                    <tr
                                        key={holding.id}
                                        className="border-t border-gray-800 hover:bg-[#172238]"
                                    >
                                        <td className="px-5 py-4">
                                            <p className="font-semibold">
                                                {holding.symbol}
                                            </p>

                                            <p className="mt-1 text-xs text-gray-400">
                                                {holding.name}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4">
                                            <span
                                                className={`rounded-full px-3 py-1 text-xs font-medium ${holding.side === "long"
                                                        ? "bg-green-500/10 text-green-400"
                                                        : "bg-red-500/10 text-red-400"
                                                    }`}
                                            >
                                                {holding.side.toUpperCase()}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            {holding.quantity.toLocaleString()}
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            {formatMoney(holding.entryPrice)}
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            {holding.price !== null
                                                ? formatMoney(holding.price)
                                                : "Unavailable"}
                                        </td>

                                        <td
                                            className={`px-5 py-4 text-right ${holding.change >= 0
                                                    ? "text-green-400"
                                                    : "text-red-400"
                                                }`}
                                        >
                                            {holding.price !== null ? (
                                                <span className="inline-flex items-center justify-end gap-1">
                                                    {holding.change >= 0 ? (
                                                        <ArrowUpRight size={14} />
                                                    ) : (
                                                        <ArrowDownRight size={14} />
                                                    )}

                                                    {Math.abs(holding.change).toFixed(2)}%
                                                </span>
                                            ) : (
                                                "—"
                                            )}
                                        </td>

                                        <td className="px-5 py-4 text-right font-semibold">
                                            {holding.price !== null
                                                ? formatMoney(holding.value)
                                                : "—"}
                                        </td>

                                        <td
                                            className={`px-5 py-4 text-right font-semibold ${holding.pnl === null
                                                    ? "text-gray-500"
                                                    : holding.pnl >= 0
                                                        ? "text-green-400"
                                                        : "text-red-400"
                                                }`}
                                        >
                                            {holding.pnl === null
                                                ? "Unavailable"
                                                : `${holding.pnl >= 0 ? "+" : ""}${formatMoney(holding.pnl)}`}
                                        </td>
                                    </tr>
                                ))}

                                {filteredHoldings.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={8}
                                            className="px-5 py-12 text-center text-gray-400"
                                        >
                                            {holdings.length === 0
                                                ? "No open positions. Place a demo trade to see your assets here."
                                                : "No matching assets found."}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                {/* Recently closed positions */}
                <section className="mt-6 overflow-hidden rounded-xl border border-gray-800 bg-[#111a2d]">

                    <div className="border-b border-gray-800 p-5">
                        <div className="flex items-center gap-2">
                            <Clock size={18} className="text-blue-400" />

                            <h2 className="text-lg font-semibold">
                                Recently closed positions
                            </h2>
                        </div>

                        <p className="mt-1 text-sm text-gray-400">
                            Your five most recently closed positions.
                        </p>
                    </div>

                    <div className="divide-y divide-gray-800">
                        {closedPositions.map((position) => (
                            <div
                                key={position.id}
                                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                            >
                                <div>
                                    <p className="font-semibold">
                                        {assetNames(position.asset_id)}
                                    </p>

                                    <p className="mt-1 text-xs text-gray-500">
                                        {position.side.toUpperCase()} ·{" "}
                                        {new Date(
                                            position.opened_at
                                        ).toLocaleDateString()}
                                    </p>
                                </div>

                                <div className="text-right">
                                    <p className="font-semibold">
                                        {Number(
                                            position.quantity
                                        ).toLocaleString()}
                                    </p>

                                    <p className="mt-1 text-xs text-gray-500">
                                        Entry:{" "}
                                        {formatMoney(
                                            Number(position.entry_price)
                                        )}
                                    </p>
                                </div>

                                <span className="rounded-full bg-gray-700/50 px-3 py-1 text-xs text-gray-300">
                                    Closed
                                </span>
                            </div>
                        ))}

                        {closedPositions.length === 0 && (
                            <p className="px-5 py-10 text-center text-sm text-gray-500">
                                No closed positions yet.
                            </p>
                        )}
                    </div>
                </section>

                <div className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-gray-500">
                    <BriefcaseBusiness size={14} />
                    Demo account data · Market prices are currently illustrative.
                </div>

            </div>
        </main>
    );
}
