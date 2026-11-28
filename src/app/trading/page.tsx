
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    ArrowUpRight,
    ArrowDownRight,
    TrendingUp,
    Wallet,
    ShieldCheck,
    RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import TradingPriceChart from "@/components/trading-price-chart";

type Market = {
    id: string;
    symbol: string;
    name: string;
    asset_type: string;
    price: number;
    change_24h: number;
};

type Order = {
    id: string;
    asset_id: string;
    side: "buy" | "sell";
    quantity: number;
    status: string;
    created_at: string;
};

type Account = {
    id: string;
    balance: number;
    base_currency: string;
};

export default function TradingPage() {
    const supabase = useMemo(() => createClient(), []);

    const [market, setMarket] = useState("BTC/USDT");
    const [side, setSide] = useState<"buy" | "sell">("buy");
    const [amount, setAmount] = useState("0.01");

    const [markets, setMarkets] = useState<Market[]>([]);
    const [orders, setOrders] = useState<Order[]>([]);
    const [account, setAccount] = useState<Account | null>(null);

    const [loading, setLoading] = useState(true);
    const [marketRefreshing, setMarketRefreshing] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [message, setMessage] = useState("");
    const [messageError, setMessageError] = useState(false);

    const selectedMarket = markets.find(
        (item) => item.symbol === market
    );

    const price = selectedMarket?.price ?? 0;
    const quantity = Number(amount);

    const total =
        quantity > 0 && price > 0
            ? quantity * price
            : 0;

    const currency = account?.base_currency || "USD";

    const formatMoney = (value: number) => {
        return new Intl.NumberFormat("en-US", {
            style: "currency",
            currency,
            maximumFractionDigits: 2,
        }).format(value);
    };

    const formatPrice = (value: number) => {
        return value.toLocaleString("en-US", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 6,
        });
    };

    // Load only active markets and their database prices.
    const loadMarkets = useCallback(async () => {
        setMarketRefreshing(true);

        try {
            const [
                { data: assetData, error: assetError },
                { data: priceData, error: priceError },
            ] = await Promise.all([
                supabase
                    .from("assets")
                    .select("id,symbol,name,asset_type")
                    .eq("is_active", true),

                supabase
                    .from("market_prices")
                    .select("asset_id,price,change_24h"),
            ]);

            if (assetError) throw assetError;
            if (priceError) throw priceError;

            const prices = new Map(
                (priceData || []).map((item) => [
                    item.asset_id,
                    {
                        price: Number(item.price),
                        change: Number(item.change_24h || 0),
                    },
                ])
            );

            const marketList: Market[] = (assetData || [])
                .filter((asset) => {
                    const marketPrice = prices.get(asset.id);

                    return (
                        marketPrice !== undefined &&
                        Number.isFinite(marketPrice.price) &&
                        marketPrice.price > 0
                    );
                })
                .map((asset) => {
                    const marketPrice = prices.get(asset.id)!;

                    return {
                        id: asset.id,
                        symbol: asset.symbol,
                        name: asset.name,
                        asset_type: asset.asset_type,
                        price: marketPrice.price,
                        change_24h: marketPrice.change,
                    };
                });

            setMarkets(marketList);

            setMarket((currentMarket) => {
                if (
                    marketList.some(
                        (item) => item.symbol === currentMarket
                    )
                ) {
                    return currentMarket;
                }

                return marketList[0]?.symbol || currentMarket;
            });
        } catch (error) {
            console.error("Market refresh error:", error);

            setMessage(
                error instanceof Error
                    ? `Market refresh failed: ${error.message}`
                    : "Unable to refresh market prices."
            );

            setMessageError(true);
        } finally {
            setMarketRefreshing(false);
        }
    }, [supabase]);

    // Load the authenticated user's demo account and recent orders.
    const loadAccountAndOrders = useCallback(async () => {
        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Please log in to access trading.");
            }

            const { data: accountData, error: accountError } =
                await supabase
                    .from("accounts")
                    .select("id,balance,base_currency")
                    .eq("user_id", user.id)
                    .eq("account_type", "demo")
                    .maybeSingle();

            if (accountError) throw accountError;

            if (!accountData) {
                throw new Error("Your demo account could not be found.");
            }

            setAccount({
                id: accountData.id,
                balance: Number(accountData.balance),
                base_currency: accountData.base_currency || "USD",
            });

            const { data: orderData, error: orderError } =
                await supabase
                    .from("orders")
                    .select("id,asset_id,side,quantity,status,created_at")
                    .eq("account_id", accountData.id)
                    .order("created_at", { ascending: false })
                    .limit(10);

            if (orderError) throw orderError;

            setOrders((orderData || []) as Order[]);
        } catch (error) {
            console.error("Account and order loading error:", error);

            setMessage(
                error instanceof Error
                    ? error.message
                    : "Unable to load account and order information."
            );

            setMessageError(true);
        }
    }, [supabase]);

    // Initial loading and manual refresh of all trading information.
    const refreshTradingData = useCallback(async () => {
        setLoading(true);

        await Promise.all([
            loadMarkets(),
            loadAccountAndOrders(),
        ]);

        setLoading(false);
    }, [loadMarkets, loadAccountAndOrders]);

    // Load everything once, then refresh market prices every 15 seconds.
    useEffect(() => {
        void refreshTradingData();

        const interval = setInterval(() => {
            void loadMarkets();
        }, 15000);

        return () => clearInterval(interval);
    }, [refreshTradingData, loadMarkets]);

    async function submitOrder(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setMessage("");
        setMessageError(false);

        if (!account) {
            setMessage("Your demo account is not available.");
            setMessageError(true);
            return;
        }

        if (!selectedMarket || price <= 0) {
            setMessage("The selected market has no valid price.");
            setMessageError(true);
            return;
        }

        if (!Number.isFinite(quantity) || quantity <= 0) {
            setMessage("Enter a valid quantity greater than zero.");
            setMessageError(true);
            return;
        }

        setSubmitting(true);

        try {
            const response = await fetch("/api/trading/orders", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    symbol: market,
                    side,
                    quantity,
                }),
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(
                    result.error || "Your order could not be executed."
                );
            }

            const executedOrder = result.order;

            setMessage(
                `${side.toUpperCase()} executed successfully. ` +
                `Quantity: ${executedOrder.quantity}. ` +
                `Execution price: ${formatPrice(
                    Number(executedOrder.execution_price)
                )}. ` +
                `Fee: ${formatPrice(Number(executedOrder.fee))}.`
            );

            setMessageError(false);
            setAmount("0.01");

            // Refresh account, order history and market prices after execution.
            await Promise.all([
                loadAccountAndOrders(),
                loadMarkets(),
            ]);
        } catch (error) {
            setMessage(
                error instanceof Error
                    ? error.message
                    : "An unexpected trading error occurred."
            );

            setMessageError(true);
        } finally {
            setSubmitting(false);
        }
    }

    const assetNames = new Map(
        markets.map((item) => [item.id, item.symbol])
    );

    return (
        <main className="min-h-screen bg-[#080d1b] p-5 text-white md:p-8">
            <div className="mx-auto max-w-7xl">

                <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <Link
                            href="/"
                            className="mb-3 inline-flex items-center gap-2 text-sm text-gray-400 hover:text-white"
                        >
                            <ArrowLeft size={16} />
                            Back to dashboard
                        </Link>

                        <h1 className="text-3xl font-bold">Trading</h1>

                        <p className="mt-2 text-sm text-gray-400">
                            Place and manage simulated trading orders.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-sm text-amber-300">
                        <ShieldCheck size={17} />
                        Demo mode
                    </div>
                </header>

                {/* Market summary */}
                <section className="mb-6 grid gap-4 md:grid-cols-3">

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <div className="flex items-center justify-between text-gray-400">
                            <span className="text-sm">Selected market</span>
                            <TrendingUp size={18} />
                        </div>

                        <p className="mt-3 text-2xl font-bold">
                            {market}
                        </p>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <div className="flex items-center justify-between text-gray-400">
                            <span className="text-sm">Database market price</span>
                            <ArrowUpRight size={18} />
                        </div>

                        <p className="mt-3 text-2xl font-bold">
                            {loading ? "Loading..." : formatPrice(price)}
                        </p>

                        {selectedMarket && (
                            <p
                                className={`mt-1 text-xs ${
                                    selectedMarket.change_24h >= 0
                                        ? "text-green-400"
                                        : "text-red-400"
                                }`}
                            >
                                {selectedMarket.change_24h >= 0 ? "+" : ""}
                                {selectedMarket.change_24h}% (24h)
                            </p>
                        )}

                        <p className="mt-2 text-xs text-gray-500">
                            {marketRefreshing
                                ? "Updating simulated prices..."
                                : "Automatic refresh: 15 seconds"}
                        </p>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-5">
                        <div className="flex items-center justify-between text-gray-400">
                            <span className="text-sm">Demo balance</span>
                            <Wallet size={18} />
                        </div>

                        <p className="mt-3 text-2xl font-bold">
                            {loading
                                ? "Loading..."
                                : formatMoney(account?.balance ?? 0)}
                        </p>
                    </div>

                </section>

                {/* Historical price chart */}
                <TradingPriceChart
                    assetId={selectedMarket?.id ?? null}
                    symbol={market}
                    currentPrice={price}
                />

                {/* Order form and recent orders */}
                <section className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-6">

                        <h2 className="mb-6 text-xl font-semibold">
                            Place an order
                        </h2>

                        <form onSubmit={submitOrder} className="space-y-5">

                            <div>
                                <label className="mb-2 block text-sm text-gray-400">
                                    Select market
                                </label>

                                <select
                                    value={market}
                                    onChange={(event) => setMarket(event.target.value)}
                                    disabled={loading || markets.length === 0}
                                    className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 text-white outline-none focus:border-blue-500 disabled:opacity-50"
                                >
                                    {markets.map((item) => (
                                        <option key={item.id} value={item.symbol}>
                                            {item.symbol}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm text-gray-400">
                                    Order direction
                                </label>

                                <div className="grid grid-cols-2 gap-3">

                                    <button
                                        type="button"
                                        onClick={() => setSide("buy")}
                                        className={`flex items-center justify-center gap-2 rounded-lg p-3 font-semibold transition ${
                                            side === "buy"
                                                ? "bg-green-600 text-white"
                                                : "border border-gray-700 text-gray-400 hover:bg-gray-800"
                                        }`}
                                    >
                                        <ArrowUpRight size={18} />
                                        Buy
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setSide("sell")}
                                        className={`flex items-center justify-center gap-2 rounded-lg p-3 font-semibold transition ${
                                            side === "sell"
                                                ? "bg-red-600 text-white"
                                                : "border border-gray-700 text-gray-400 hover:bg-gray-800"
                                        }`}
                                    >
                                        <ArrowDownRight size={18} />
                                        Sell
                                    </button>

                                </div>
                            </div>

                            <div>
                                <label className="mb-2 block text-sm text-gray-400">
                                    Quantity
                                </label>

                                <input
                                    type="number"
                                    min="0"
                                    step="any"
                                    value={amount}
                                    onChange={(event) => setAmount(event.target.value)}
                                    disabled={submitting}
                                    className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 text-white outline-none focus:border-blue-500"
                                    placeholder="Enter quantity"
                                />
                            </div>

                            <div className="rounded-lg bg-[#080d1b] p-4">

                                <div className="flex justify-between text-sm text-gray-400">
                                    <span>Estimated order value</span>

                                    <span className="font-semibold text-white">
                                        {formatMoney(total)}
                                    </span>
                                </div>

                                <div className="mt-2 flex justify-between text-sm text-gray-400">
                                    <span>Estimated fee (0.1%)</span>

                                    <span className="text-white">
                                        {formatMoney(total * 0.001)}
                                    </span>
                                </div>

                                <p className="mt-2 text-xs text-gray-500">
                                    Final execution price and fee are calculated
                                    securely by the database.
                                </p>
                            </div>

                            <button
                                type="submit"
                                disabled={
                                    submitting ||
                                    loading ||
                                    !selectedMarket ||
                                    price <= 0
                                }
                                className={`flex w-full items-center justify-center gap-2 rounded-lg p-3 font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                                    side === "buy"
                                        ? "bg-green-600 hover:bg-green-500"
                                        : "bg-red-600 hover:bg-red-500"
                                }`}
                            >
                                {submitting && (
                                    <RefreshCw size={17} className="animate-spin" />
                                )}

                                {submitting
                                    ? "Processing order..."
                                    : `Submit demo ${side} order`}
                            </button>

                            {message && (
                                <p
                                    role="status"
                                    className={`rounded-lg border p-3 text-sm ${
                                        messageError
                                            ? "border-red-500/30 bg-red-500/10 text-red-300"
                                            : "border-green-500/30 bg-green-500/10 text-green-300"
                                    }`}
                                >
                                    {message}
                                </p>
                            )}

                        </form>
                    </div>

                    <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-6">

                        <div className="mb-6 flex items-center justify-between">
                            <div>
                                <h2 className="text-xl font-semibold">
                                    Recent orders
                                </h2>

                                <p className="mt-1 text-sm text-gray-400">
                                    Your latest saved database orders.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={refreshTradingData}
                                disabled={loading}
                                title="Refresh trading data"
                                className="rounded-lg border border-gray-700 p-2 text-gray-400 hover:bg-gray-800 hover:text-white disabled:opacity-50"
                            >
                                <RefreshCw
                                    size={18}
                                    className={loading ? "animate-spin" : ""}
                                />
                            </button>
                        </div>

                        {loading ? (
                            <div className="py-16 text-center text-gray-400">
                                Loading trading history...
                            </div>
                        ) : orders.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-gray-700 py-16 text-center">

                                <TrendingUp
                                    size={35}
                                    className="mx-auto mb-3 text-gray-600"
                                />

                                <p className="font-medium text-gray-300">
                                    No orders yet
                                </p>

                                <p className="mt-2 text-sm text-gray-500">
                                    Your completed demo orders will appear here.
                                </p>

                            </div>
                        ) : (
                            <div className="space-y-3">

                                {orders.map((order) => (
                                    <div
                                        key={order.id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-gray-800 bg-[#080d1b] p-4"
                                    >
                                        <div>
                                            <p className="font-semibold">
                                                {assetNames.get(order.asset_id) || "Unknown market"}
                                            </p>

                                            <p className="mt-1 text-xs text-gray-400">
                                                {Number(order.quantity)} units ·{" "}
                                                {new Date(order.created_at).toLocaleString()}
                                            </p>
                                        </div>

                                        <div className="text-right">

                                            <p
                                                className={`font-semibold ${
                                                    order.side === "buy"
                                                        ? "text-green-400"
                                                        : "text-red-400"
                                                }`}
                                            >
                                                {order.side.toUpperCase()}
                                            </p>

                                            <p className="mt-1 text-xs text-gray-400">
                                                {order.status.toUpperCase()}
                                            </p>

                                        </div>
                                    </div>
                                ))}

                            </div>
                        )}

                    </div>

                </section>

                <p className="mt-6 text-center text-xs text-gray-500">
                    Demo environment only. No real trades are executed.
                    Market prices are illustrative database values, not live quotes.
                </p>

            </div>
        </main>
    );
}
