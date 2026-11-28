
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Wallet,
    ArrowDownLeft,
    ArrowUpRight,
    Search,
    Plus,
    Minus,
    Eye,
    EyeOff,
    Bitcoin,
    Coins,
    CircleDollarSign,
    Clock3,
    RefreshCw,
    ArrowLeftRight,
    AlertCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Asset = {
    id: string;
    symbol: string;
    name: string;
    balance: number;
    price: number;
    change: number;
    color: string;
};

type Activity = {
    id: string;
    type: string;
    asset: string;
    amount: number;
    date: string;
    status: string;
    description: string;
};

const money = (value: number) =>
    new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    }).format(value);

const quantity = (value: number) =>
    value.toLocaleString("en-US", {
        maximumFractionDigits: 8,
    });

const assetColor = (symbol: string) => {
    if (symbol.includes("BTC")) return "text-orange-400";
    if (symbol.includes("ETH")) return "text-blue-400";
    if (symbol.includes("SOL")) return "text-purple-400";
    if (symbol.includes("XAU")) return "text-yellow-400";
    if (symbol.includes("EUR")) return "text-sky-400";
    return "text-emerald-400";
};

export default function WalletPage() {
    const supabase = useMemo(() => createClient(), []);

    const [assets, setAssets] = useState<Asset[]>([]);
    const [activity, setActivity] = useState<Activity[]>([]);
    const [cashBalance, setCashBalance] = useState(0);
    const [baseCurrency, setBaseCurrency] = useState("USD");

    const [search, setSearch] = useState("");
    const [hideBalance, setHideBalance] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    const [modal, setModal] = useState<"Deposit" | "Withdrawal" | null>(
        null
    );

    const fetchWalletData = useCallback(async () => {
        setError("");

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Please log in to view your wallet.");
            }

            const { data: account, error: accountError } = await supabase
                .from("accounts")
                .select("id, balance, base_currency")
                .eq("user_id", user.id)
                .eq("account_type", "demo")
                .single();

            if (accountError || !account) {
                throw new Error("Could not load your demo trading account.");
            }

            setCashBalance(Number(account.balance ?? 0));
            setBaseCurrency(account.base_currency || "USD");

            const [
                { data: assetRows, error: assetsError },
                { data: positionRows, error: positionsError },
                { data: priceRows, error: pricesError },
                { data: transactionRows, error: transactionsError },
                { data: tradeRows, error: tradesError },
            ] = await Promise.all([
                supabase
                    .from("assets")
                    .select("id, symbol, name")
                    .eq("is_active", true)
                    .order("symbol"),

                supabase
                    .from("positions")
                    .select(
                        "id, asset_id, side, quantity, entry_price, status, opened_at"
                    )
                    .eq("account_id", account.id)
                    .eq("status", "open"),

                supabase
                    .from("market_prices")
                    .select("asset_id, price, change_24h"),

                supabase
                    .from("transactions")
                    .select(
                        "id, transaction_type, amount, currency, status, description, created_at"
                    )
                    .eq("account_id", account.id)
                    .order("created_at", { ascending: false })
                    .limit(15),

                supabase
                    .from("trades")
                    .select(
                        "id, asset_id, side, quantity, execution_price, fee, realized_pnl, executed_at"
                    )
                    .eq("account_id", account.id)
                    .order("executed_at", { ascending: false })
                    .limit(15),
            ]);

            if (assetsError) throw assetsError;
            if (positionsError) throw positionsError;
            if (pricesError) throw pricesError;
            if (transactionsError) throw transactionsError;
            if (tradesError) throw tradesError;

            const priceMap = new Map(
                (priceRows ?? []).map((item) => [
                    item.asset_id,
                    {
                        price: Number(item.price ?? 0),
                        change: Number(item.change_24h ?? 0),
                    },
                ])
            );

            const positionMap = new Map<string, number>();

            (positionRows ?? []).forEach((position) => {
                const current = positionMap.get(position.asset_id) ?? 0;
                const positionQuantity = Number(position.quantity ?? 0);

                positionMap.set(
                    position.asset_id,
                    current + positionQuantity
                );
            });

            const assetMap = new Map<string, string>();

            const walletAssets: Asset[] = (assetRows ?? []).map((asset) => {
                assetMap.set(asset.id, asset.symbol);

                const market = priceMap.get(asset.id);

                return {
                    id: asset.id,
                    symbol: asset.symbol,
                    name: asset.name,
                    balance: positionMap.get(asset.id) ?? 0,
                    price: market?.price ?? 0,
                    change: market?.change ?? 0,
                    color: assetColor(asset.symbol),
                };
            });

            setAssets(walletAssets);

            const transactionActivity: Activity[] = (
                transactionRows ?? []
            ).map((transaction) => {
                const typeMap: Record<string, string> = {
                    deposit: "Deposit",
                    withdrawal: "Withdrawal",
                    trade_profit: "Profit",
                    trade_loss: "Loss",
                    fee: "Fee",
                    transfer: "Transfer",
                };

                const statusMap: Record<string, string> = {
                    completed: "Completed",
                    pending: "Pending",
                    failed: "Failed",
                    cancelled: "Cancelled",
                };

                return {
                    id: `transaction-${transaction.id}`,
                    type:
                        typeMap[transaction.transaction_type] ??
                        transaction.transaction_type,
                    asset: transaction.currency || baseCurrency,
                    amount: Number(transaction.amount ?? 0),
                    date: transaction.created_at,
                    status:
                        statusMap[transaction.status] ??
                        transaction.status,
                    description: transaction.description || "Wallet transaction",
                };
            });

            const tradeActivity: Activity[] = (tradeRows ?? []).map(
                (trade) => ({
                    id: `trade-${trade.id}`,
                    type: `Trade ${String(trade.side).toUpperCase()}`,
                    asset: assetMap.get(trade.asset_id) ?? "Unknown",
                    amount: Number(trade.quantity ?? 0),
                    date: trade.executed_at,
                    status: "Completed",
                    description:
                        `Execution price: ${money(Number(trade.execution_price ?? 0))} | ` +
                        `Fee: ${money(Number(trade.fee ?? 0))} | ` +
                        `Realized P/L: ${money(Number(trade.realized_pnl ?? 0))}`,
                })
            );

            const combinedActivity = [
                ...transactionActivity,
                ...tradeActivity,
            ].sort(
                (a, b) =>
                    new Date(b.date).getTime() -
                    new Date(a.date).getTime()
            );

            setActivity(combinedActivity.slice(0, 20));
        } catch (err) {
            console.error("Wallet loading error:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load wallet information."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [supabase, baseCurrency]);

    useEffect(() => {
        fetchWalletData();
    }, [fetchWalletData]);

    const refreshWallet = async () => {
        setRefreshing(true);
        await fetchWalletData();
    };

    const filteredAssets = useMemo(
        () =>
            assets.filter(
                (asset) =>
                    asset.name.toLowerCase().includes(search.toLowerCase()) ||
                    asset.symbol.toLowerCase().includes(search.toLowerCase())
            ),
        [assets, search]
    );

    const holdingsValue = assets.reduce(
        (total, asset) => total + asset.balance * asset.price,
        0
    );

    const totalBalance = cashBalance + holdingsValue;

    const usdtBalance =
        assets.find((asset) => asset.symbol === "USDT")?.balance ?? 0;

    const formatBalance = (value: number) =>
        hideBalance ? "••••••" : money(value);

    const openModal = (type: "Deposit" | "Withdrawal") => {
        setModal(type);
    };

    const formatDate = (date: string) => {
        const parsed = new Date(date);

        if (Number.isNaN(parsed.getTime())) return date;

        return parsed.toLocaleString();
    };

    return (
        <main className="min-h-screen bg-[#080d18] p-4 text-white sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl space-y-7">

                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <p className="mb-2 text-sm text-slate-400">
                            Account / Wallet
                        </p>

                        <h1 className="text-3xl font-bold tracking-tight">
                            My Wallet
                        </h1>

                        <p className="mt-2 text-sm text-slate-400">
                            Manage your demo assets and wallet activity.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            onClick={() => setHideBalance(!hideBalance)}
                            className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-sm text-slate-300 hover:bg-white/10"
                        >
                            {hideBalance ? (
                                <Eye size={17} />
                            ) : (
                                <EyeOff size={17} />
                            )}
                            {hideBalance ? "Show balances" : "Hide balances"}
                        </button>

                        <button
                            onClick={refreshWallet}
                            disabled={refreshing}
                            className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111a2b] px-4 py-3 text-sm text-slate-300 hover:bg-white/10 disabled:opacity-50"
                        >
                            <RefreshCw
                                size={17}
                                className={refreshing ? "animate-spin" : ""}
                            />
                            Refresh
                        </button>
                    </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <AlertCircle
                        size={19}
                        className="mt-0.5 shrink-0 text-amber-400"
                    />

                    <div>
                        <p className="text-sm font-semibold text-amber-300">
                            Demo wallet mode
                        </p>

                        <p className="mt-1 text-sm text-amber-200/80">
                            This wallet displays your demo trading account.
                            Deposits and withdrawals are not enabled and no
                            real funds or blockchain transactions are involved.
                        </p>
                    </div>
                </div>

                {error && (
                    <div className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-4 text-sm text-rose-300">
                        {error}
                    </div>
                )}

                <section className="relative overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#142d55] via-[#102344] to-[#111a2b] p-6 sm:p-8">
                    <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-500/10 blur-3xl" />

                    <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
                        <div>
                            <div className="flex items-center gap-2 text-sm text-blue-200/80">
                                <Wallet size={18} />
                                Total demo account value
                            </div>

                            <div className="mt-4 flex flex-wrap items-center gap-3">
                                <h2 className="text-4xl font-bold tracking-tight sm:text-5xl">
                                    {loading
                                        ? "Loading..."
                                        : formatBalance(totalBalance)}
                                </h2>

                                <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-300">
                                    Demo account
                                </span>
                            </div>

                            <p className="mt-3 text-sm text-blue-100/60">
                                Cash balance plus estimated value of open positions
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-3">
                            <button
                                onClick={() => openModal("Deposit")}
                                className="flex cursor-not-allowed items-center gap-2 rounded-xl bg-blue-500/50 px-5 py-3 text-sm font-semibold opacity-60"
                                disabled
                            >
                                <Plus size={17} />
                                Deposit unavailable
                            </button>

                            <button
                                onClick={() => openModal("Withdrawal")}
                                className="flex cursor-not-allowed items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold opacity-60"
                                disabled
                            >
                                <Minus size={17} />
                                Withdraw unavailable
                            </button>
                        </div>
                    </div>
                </section>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Available cash
                            </span>
                            <CircleDollarSign
                                className="text-emerald-400"
                                size={20}
                            />
                        </div>

                        <p className="text-2xl font-bold">
                            {loading
                                ? "..."
                                : hideBalance
                                    ? "••••••"
                                    : money(cashBalance)}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Demo account balance ({baseCurrency})
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Open asset positions
                            </span>
                            <Coins className="text-blue-400" size={20} />
                        </div>

                        <p className="text-2xl font-bold">
                            {loading
                                ? "..."
                                : assets.filter((asset) => asset.balance > 0).length}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Assets with open holdings
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Recent activity
                            </span>
                            <Clock3 className="text-amber-400" size={20} />
                        </div>

                        <p className="text-2xl font-bold">
                            {activity.length}
                        </p>

                        <p className="mt-2 text-xs text-slate-500">
                            Database activity records
                        </p>
                    </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-white/5 bg-[#111a2b]">
                    <div className="flex flex-col justify-between gap-4 border-b border-white/5 p-5 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="font-semibold">Your assets</h2>
                            <p className="mt-1 text-xs text-slate-500">
                                Open position quantities and estimated market values
                            </p>
                        </div>

                        <div className="relative w-full sm:max-w-xs">
                            <Search
                                size={17}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                            />

                            <input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search assets..."
                                className="w-full rounded-xl border border-white/10 bg-[#080d18] py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
                            />
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[700px] text-left text-sm">
                            <thead className="bg-[#0c1423] text-xs uppercase text-slate-500">
                                <tr>
                                    <th className="px-5 py-4 font-medium">Asset</th>
                                    <th className="px-5 py-4 font-medium">Price</th>
                                    <th className="px-5 py-4 font-medium">24h change</th>
                                    <th className="px-5 py-4 font-medium">Balance</th>
                                    <th className="px-5 py-4 font-medium">Value</th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-white/5">
                                {loading ? (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-slate-400"
                                        >
                                            Loading wallet assets...
                                        </td>
                                    </tr>
                                ) : (
                                    filteredAssets.map((asset) => {
                                        const value =
                                            asset.balance * asset.price;

                                        return (
                                            <tr
                                                key={asset.id}
                                                className="hover:bg-white/[0.025]"
                                            >
                                                <td className="px-5 py-4">
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className={`rounded-xl bg-white/5 p-2 ${asset.color}`}
                                                        >
                                                            {asset.symbol.includes("BTC") ? (
                                                                <Bitcoin size={21} />
                                                            ) : asset.symbol === "USDT" ? (
                                                                <CircleDollarSign size={21} />
                                                            ) : (
                                                                <Coins size={21} />
                                                            )}
                                                        </div>

                                                        <div>
                                                            <p className="font-semibold">
                                                                {asset.symbol}
                                                            </p>
                                                            <p className="text-xs text-slate-500">
                                                                {asset.name}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td className="px-5 py-4 text-slate-300">
                                                    {money(asset.price)}
                                                </td>

                                                <td
                                                    className={`px-5 py-4 font-medium ${asset.change >= 0
                                                            ? "text-emerald-400"
                                                            : "text-rose-400"
                                                        }`}
                                                >
                                                    {asset.change > 0 ? "+" : ""}
                                                    {asset.change.toFixed(2)}%
                                                </td>

                                                <td className="px-5 py-4 text-slate-300">
                                                    {hideBalance
                                                        ? "••••••"
                                                        : quantity(asset.balance)}
                                                </td>

                                                <td className="px-5 py-4 font-semibold">
                                                    {formatBalance(value)}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}

                                {!loading && filteredAssets.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={5}
                                            className="px-5 py-10 text-center text-slate-500"
                                        >
                                            No matching assets found.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="border-t border-white/5 p-4 text-xs text-slate-500">
                        Asset quantities come from open trading positions.
                        Values are estimates based on your stored market prices.
                    </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-white/5 bg-[#111a2b]">
                    <div className="border-b border-white/5 p-5">
                        <h2 className="font-semibold">Recent wallet activity</h2>
                        <p className="mt-1 text-xs text-slate-500">
                            Recent trade executions and transaction records
                        </p>
                    </div>

                    <div className="divide-y divide-white/5">
                        {activity.map((item) => (
                            <div
                                key={item.id}
                                className="flex flex-col justify-between gap-3 p-5 sm:flex-row sm:items-center"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="rounded-xl bg-white/5 p-3">
                                        {item.type === "Deposit" ? (
                                            <ArrowDownLeft
                                                size={19}
                                                className="text-emerald-400"
                                            />
                                        ) : item.type === "Withdrawal" ? (
                                            <ArrowUpRight
                                                size={19}
                                                className="text-rose-400"
                                            />
                                        ) : (
                                            <ArrowLeftRight
                                                size={19}
                                                className="text-blue-400"
                                            />
                                        )}
                                    </div>

                                    <div>
                                        <p className="font-medium">
                                            {item.type}
                                        </p>

                                        <p className="mt-1 text-xs text-slate-500">
                                            {formatDate(item.date)}
                                        </p>

                                        <p className="mt-1 text-xs text-slate-500">
                                            {item.description}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between gap-5 sm:justify-end">
                                    <div className="text-right">
                                        <p className="font-semibold">
                                            {hideBalance
                                                ? "••••••"
                                                : `${quantity(item.amount)} ${item.asset}`}
                                        </p>

                                        <p className="mt-1 text-xs text-slate-500">
                                            Database record
                                        </p>
                                    </div>

                                    <span
                                        className={`rounded-full border px-3 py-1 text-xs ${item.status === "Completed"
                                                ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                                                : item.status === "Pending"
                                                    ? "border-amber-500/20 bg-amber-500/10 text-amber-400"
                                                    : "border-rose-500/20 bg-rose-500/10 text-rose-400"
                                            }`}
                                    >
                                        {item.status}
                                    </span>
                                </div>
                            </div>
                        ))}

                        {!loading && activity.length === 0 && (
                            <div className="p-10 text-center text-sm text-slate-500">
                                No wallet activity has been recorded yet.
                            </div>
                        )}

                        {loading && (
                            <div className="p-10 text-center text-sm text-slate-400">
                                Loading activity...
                            </div>
                        )}
                    </div>
                </section>
            </div>
        </main>
    );
}
