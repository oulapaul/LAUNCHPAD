
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
    ArrowDownLeft,
    ArrowUpRight,
    Download,
    Search,
    Filter,
    ArrowLeftRight,
    Wallet,
    CheckCircle2,
    Clock3,
    XCircle,
    RefreshCw,
    Receipt,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type TransactionType =
    | "Deposit"
    | "Withdrawal"
    | "Trade"
    | "Transfer"
    | "Fee"
    | "Profit"
    | "Loss";

type TransactionStatus =
    | "Completed"
    | "Pending"
    | "Failed"
    | "Cancelled";

type Transaction = {
    id: string;
    reference: string;
    type: TransactionType;
    asset: string;
    amount: number;
    date: string;
    status: TransactionStatus;
    description: string;
};

type Asset = {
    id: string;
    symbol: string;
    name: string;
};

const transactionTypes: TransactionType[] = [
    "Deposit",
    "Withdrawal",
    "Trade",
    "Transfer",
    "Fee",
    "Profit",
    "Loss",
];

function StatusBadge({ status }: { status: TransactionStatus }) {
    const styles: Record<TransactionStatus, string> = {
        Completed:
            "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        Pending:
            "bg-amber-500/10 text-amber-400 border-amber-500/20",
        Failed:
            "bg-rose-500/10 text-rose-400 border-rose-500/20",
        Cancelled:
            "bg-slate-500/10 text-slate-400 border-slate-500/20",
    };

    const icons = {
        Completed: CheckCircle2,
        Pending: Clock3,
        Failed: XCircle,
        Cancelled: XCircle,
    };

    const Icon = icons[status];

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${styles[status]}`}
        >
            <Icon size={13} />
            {status}
        </span>
    );
}

export default function TransactionsPage() {
    const supabase = useMemo(() => createClient(), []);

    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [currency, setCurrency] = useState("USD");

    const loadTransactions = useCallback(async () => {
        try {
            setError("");

            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Please log in to view your transactions.");
            }

            const { data: account, error: accountError } =
                await supabase
                    .from("accounts")
                    .select("id, base_currency")
                    .eq("user_id", user.id)
                    .eq("account_type", "demo")
                    .maybeSingle();

            if (accountError) throw accountError;

            if (!account) {
                throw new Error("Your demo account was not found.");
            }

            setCurrency(account.base_currency || "USD");

            const [transactionResult, tradeResult] = await Promise.all([
                supabase
                    .from("transactions")
                    .select(
                        "id, transaction_type, amount, currency, status, description, created_at"
                    )
                    .eq("account_id", account.id)
                    .order("created_at", { ascending: false }),

                supabase
                    .from("trades")
                    .select(
                        "id, asset_id, side, quantity, execution_price, fee, realized_pnl, executed_at"
                    )
                    .eq("account_id", account.id)
                    .order("executed_at", { ascending: false }),
            ]);

            if (transactionResult.error) throw transactionResult.error;
            if (tradeResult.error) throw tradeResult.error;

            const databaseTransactions = transactionResult.data || [];
            const databaseTrades = tradeResult.data || [];

            const assetIds = [
                ...new Set(databaseTrades.map((trade) => trade.asset_id)),
            ];

            let assets: Asset[] = [];

            if (assetIds.length > 0) {
                const { data, error: assetError } = await supabase
                    .from("assets")
                    .select("id, symbol, name")
                    .in("id", assetIds);

                if (assetError) throw assetError;

                assets = (data || []) as Asset[];
            }

            const mappedTransactions: Transaction[] =
                databaseTransactions.map((item) => {
                    const typeMap: Record<string, TransactionType> = {
                        deposit: "Deposit",
                        withdrawal: "Withdrawal",
                        transfer: "Transfer",
                        fee: "Fee",
                        trade_profit: "Profit",
                        trade_loss: "Loss",
                    };

                    const statusMap: Record<string, TransactionStatus> = {
                        completed: "Completed",
                        pending: "Pending",
                        failed: "Failed",
                        cancelled: "Cancelled",
                    };

                    return {
                        id: item.id,
                        reference: `TXN-${item.id.slice(0, 8).toUpperCase()}`,
                        type: typeMap[item.transaction_type] || "Transfer",
                        asset: item.currency || account.base_currency || "USD",
                        amount: Number(item.amount),
                        date: item.created_at,
                        status:
                            statusMap[item.status] || "Pending",
                        description:
                            item.description || item.transaction_type,
                    };
                });

            const mappedTrades: Transaction[] = databaseTrades.map((trade) => {
                const asset = assets.find(
                    (item) => item.id === trade.asset_id
                );

                const symbol = asset?.symbol || "Unknown asset";
                const quantity = Number(trade.quantity);
                const executionPrice = Number(trade.execution_price);
                const fee = Number(trade.fee || 0);
                const realizedPnl = Number(trade.realized_pnl || 0);

                const pnlDescription =
                    realizedPnl > 0
                        ? ` · Realized profit: ${realizedPnl.toFixed(2)}`
                        : realizedPnl < 0
                            ? ` · Realized loss: ${Math.abs(realizedPnl).toFixed(2)}`
                            : "";

                return {
                    id: trade.id,
                    reference: `TRD-${trade.id.slice(0, 8).toUpperCase()}`,
                    type: "Trade",
                    asset: symbol,
                    amount: quantity,
                    date: trade.executed_at,
                    status: "Completed",
                    description:
                        `${String(trade.side).toUpperCase()} ${symbol}` +
                        ` · Execution price: ${executionPrice}` +
                        ` · Fee: ${fee.toFixed(4)}` +
                        pnlDescription,
                };
            });

            const combined = [
                ...mappedTransactions,
                ...mappedTrades,
            ].sort(
                (a, b) =>
                    new Date(b.date).getTime() -
                    new Date(a.date).getTime()
            );

            setTransactions(combined);
        } catch (err) {
            console.error("Transaction loading error:", err);

            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load transactions."
            );
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [supabase]);

    useEffect(() => {
        loadTransactions();
    }, [loadTransactions]);

    const filteredTransactions = useMemo(() => {
        return transactions.filter((transaction) => {
            const searchMatch = [
                transaction.reference,
                transaction.asset,
                transaction.description,
                transaction.type,
            ]
                .join(" ")
                .toLowerCase()
                .includes(search.toLowerCase());

            const typeMatch =
                typeFilter === "All" ||
                transaction.type === typeFilter;

            const statusMatch =
                statusFilter === "All" ||
                transaction.status === statusFilter;

            return searchMatch && typeMatch && statusMatch;
        });
    }, [transactions, search, typeFilter, statusFilter]);

    const completedCount = transactions.filter(
        (item) => item.status === "Completed"
    ).length;

    const pendingCount = transactions.filter(
        (item) => item.status === "Pending"
    ).length;

    const failedCount = transactions.filter(
        (item) =>
            item.status === "Failed" ||
            item.status === "Cancelled"
    ).length;

    const formatDate = (date: string) =>
        new Date(date).toLocaleString("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
        });

    const formatMoney = (amount: number, asset: string) =>
        `${amount.toLocaleString("en-US", {
            maximumFractionDigits: 8,
        })} ${asset}`;

    const exportCSV = () => {
        const headers = [
            "Reference",
            "Type",
            "Asset",
            "Amount",
            "Date",
            "Status",
            "Description",
        ];

        const escapeCSV = (value: string | number) =>
            `"${String(value).replace(/"/g, '""')}"`;

        const rows = filteredTransactions.map((transaction) => [
            transaction.reference,
            transaction.type,
            transaction.asset,
            transaction.amount,
            transaction.date,
            transaction.status,
            transaction.description,
        ]);

        const csv = [
            headers.map(escapeCSV).join(","),
            ...rows.map((row) =>
                row.map(escapeCSV).join(",")
            ),
        ].join("\n");

        const blob = new Blob(["\uFEFF" + csv], {
            type: "text/csv;charset=utf-8;",
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "launchpad-transactions.csv";
        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    };

    const handleRefresh = () => {
        setRefreshing(true);
        loadTransactions();
    };

    if (loading) {
        return (
            <main className="min-h-screen bg-[#080d18] p-8 text-white">
                <div className="mx-auto max-w-7xl animate-pulse space-y-5">
                    <div className="h-8 w-48 rounded bg-gray-800" />
                    <div className="grid gap-4 md:grid-cols-4">
                        {[1, 2, 3, 4].map((item) => (
                            <div
                                key={item}
                                className="h-32 rounded-2xl bg-[#111a2b]"
                            />
                        ))}
                    </div>
                    <div className="h-72 rounded-2xl bg-[#111a2b]" />
                    <p className="text-center text-sm text-slate-400">
                        Loading your transaction history...
                    </p>
                </div>
            </main>
        );
    }

    if (error) {
        return (
            <main className="min-h-screen bg-[#080d18] p-8 text-white">
                <div className="mx-auto max-w-xl rounded-2xl border border-red-500/20 bg-[#111a2b] p-8 text-center">
                    <h1 className="text-xl font-bold">
                        Transactions unavailable
                    </h1>
                    <p className="mt-3 text-sm text-red-300">{error}</p>
                    <button
                        onClick={handleRefresh}
                        className="mt-6 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-500"
                    >
                        Try again
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-[#080d18] p-4 text-white sm:p-6 lg:p-8">
            <div className="mx-auto max-w-7xl space-y-7">

                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <p className="mb-2 text-sm text-slate-400">
                            Account / Transactions
                        </p>
                        <h1 className="text-3xl font-bold tracking-tight">
                            Transactions
                        </h1>
                        <p className="mt-2 text-sm text-slate-400">
                            Review your actual demo account activity.
                        </p>
                    </div>

                    <div className="flex flex-wrap gap-3">
                        <button
                            onClick={handleRefresh}
                            disabled={refreshing}
                            className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-3 text-sm font-semibold transition hover:bg-white/5 disabled:opacity-50"
                        >
                            <RefreshCw
                                size={16}
                                className={refreshing ? "animate-spin" : ""}
                            />
                            Refresh
                        </button>

                        <button
                            onClick={exportCSV}
                            disabled={filteredTransactions.length === 0}
                            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <Download size={17} />
                            Export CSV
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                    <Receipt
                        className="shrink-0 text-amber-400"
                        size={19}
                    />
                    <p className="text-sm text-amber-200/90">
                        Demo mode: records are retrieved from your LAUNCHPAD
                        database. They do not represent live bank or exchange
                        transactions.
                    </p>
                </div>

                <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Total records
                            </span>
                            <ArrowLeftRight className="text-blue-400" size={20} />
                        </div>
                        <p className="text-3xl font-bold">
                            {transactions.length}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Database transaction and trade records
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Completed
                            </span>
                            <CheckCircle2 className="text-emerald-400" size={20} />
                        </div>
                        <p className="text-3xl font-bold text-emerald-400">
                            {completedCount}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Successfully processed records
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Pending
                            </span>
                            <Clock3 className="text-amber-400" size={20} />
                        </div>
                        <p className="text-3xl font-bold text-amber-400">
                            {pendingCount}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Awaiting processing
                        </p>
                    </div>

                    <div className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                        <div className="mb-4 flex items-center justify-between">
                            <span className="text-sm text-slate-400">
                                Failed / Cancelled
                            </span>
                            <XCircle className="text-rose-400" size={20} />
                        </div>
                        <p className="text-3xl font-bold text-rose-400">
                            {failedCount}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                            Unsuccessful records
                        </p>
                    </div>

                </section>

                <section className="rounded-2xl border border-white/5 bg-[#111a2b] p-5">
                    <div className="mb-5 flex items-center gap-2">
                        <Filter size={18} className="text-blue-400" />
                        <h2 className="font-semibold">
                            Transaction history
                        </h2>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                        <div className="relative">
                            <Search
                                size={17}
                                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                            />
                            <input
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder="Search transactions..."
                                className="w-full rounded-xl border border-white/10 bg-[#080d18] py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500"
                            />
                        </div>

                        <select
                            value={typeFilter}
                            onChange={(event) =>
                                setTypeFilter(event.target.value)
                            }
                            className="rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="All">All transaction types</option>
                            {transactionTypes.map((type) => (
                                <option key={type} value={type}>
                                    {type}
                                </option>
                            ))}
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(event) =>
                                setStatusFilter(event.target.value)
                            }
                            className="rounded-xl border border-white/10 bg-[#080d18] px-4 py-3 text-sm outline-none focus:border-blue-500"
                        >
                            <option value="All">All statuses</option>
                            <option value="Completed">Completed</option>
                            <option value="Pending">Pending</option>
                            <option value="Failed">Failed</option>
                            <option value="Cancelled">Cancelled</option>
                        </select>
                    </div>
                </section>

                <section className="overflow-hidden rounded-2xl border border-white/5 bg-[#111a2b]">
                    <div className="flex flex-col justify-between gap-2 border-b border-white/5 p-5 sm:flex-row sm:items-center">
                        <div>
                            <h2 className="font-semibold">
                                Recent activity
                            </h2>
                            <p className="mt-1 text-xs text-slate-500">
                                Showing {filteredTransactions.length} of{" "}
                                {transactions.length} records
                            </p>
                        </div>

                        <span className="text-xs text-slate-500">
                            Account currency: {currency}
                        </span>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] text-left text-sm">
                            <thead className="bg-[#0c1423] text-xs uppercase text-slate-500">
                                <tr>
                                    <th className="px-5 py-4 font-medium">
                                        Reference
                                    </th>
                                    <th className="px-5 py-4 font-medium">
                                        Type
                                    </th>
                                    <th className="px-5 py-4 font-medium">
                                        Amount
                                    </th>
                                    <th className="px-5 py-4 font-medium">
                                        Date
                                    </th>
                                    <th className="px-5 py-4 font-medium">
                                        Status
                                    </th>
                                    <th className="px-5 py-4 font-medium">
                                        Description
                                    </th>
                                </tr>
                            </thead>

                            <tbody className="divide-y divide-white/5">
                                {filteredTransactions.map((transaction) => (
                                    <tr
                                        key={`${transaction.type}-${transaction.id}`}
                                        className="transition hover:bg-white/[0.025]"
                                    >
                                        <td className="px-5 py-4">
                                            <p className="font-medium text-white">
                                                {transaction.reference}
                                            </p>
                                            <p className="mt-1 text-xs text-slate-500">
                                                {transaction.asset}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4">
                                            <span className="inline-flex items-center gap-2 text-slate-300">
                                                {transaction.type === "Deposit" ? (
                                                    <ArrowDownLeft size={16} className="text-emerald-400" />
                                                ) : transaction.type === "Withdrawal" ? (
                                                    <ArrowUpRight size={16} className="text-rose-400" />
                                                ) : transaction.type === "Trade" ? (
                                                    <ArrowLeftRight size={16} className="text-blue-400" />
                                                ) : transaction.type === "Fee" ? (
                                                    <Wallet size={16} className="text-amber-400" />
                                                ) : (
                                                    <Wallet size={16} className="text-blue-400" />
                                                )}
                                                {transaction.type}
                                            </span>
                                        </td>

                                        <td className="px-5 py-4 font-semibold text-white">
                                            {formatMoney(
                                                transaction.amount,
                                                transaction.asset
                                            )}
                                        </td>

                                        <td className="px-5 py-4 text-slate-400">
                                            {formatDate(transaction.date)}
                                        </td>

                                        <td className="px-5 py-4">
                                            <StatusBadge status={transaction.status} />
                                        </td>

                                        <td className="max-w-sm px-5 py-4 text-slate-400">
                                            <p className="line-clamp-2">
                                                {transaction.description}
                                            </p>
                                        </td>
                                    </tr>
                                ))}

                                {filteredTransactions.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={6}
                                            className="px-5 py-12 text-center text-slate-500"
                                        >
                                            {transactions.length === 0
                                                ? "No transaction records yet. Place a demo trade to see activity here."
                                                : "No transactions match your search or filters."}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </section>

                <p className="text-center text-xs text-slate-500">
                    LAUNCHPAD · Transaction records are retrieved from your
                    authenticated demo account.
                </p>

            </div>
        </main>
    );
}
