
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
    ArrowLeft,
    Bot,
    Play,
    Pause,
    Square,
    Plus,
    Activity,
    ShieldCheck,
    Settings2,
    Trash2,
    X,
    RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type BotStatus = "Running" | "Paused" | "Stopped";

type TradingBot = {
    id: string;
    user_id: string;
    account_id: string;
    name: string;
    market: string;
    strategy: string;
    investment: number;
    risk_level: number;
    stop_loss: number | null;
    take_profit: number | null;
    status: BotStatus;
    created_at: string;
};

const supabase = createClient();

const formatMoney = (value: number) =>
    value.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 2,
    });

export default function BotsPage() {
    const [bots, setBots] = useState<TradingBot[]>([]);
    const [accountId, setAccountId] = useState<string | null>(null);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [showForm, setShowForm] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const [name, setName] = useState("");
    const [market, setMarket] = useState("BTC/USDT");
    const [strategy, setStrategy] = useState("Trend Following");
    const [investment, setInvestment] = useState("500");
    const [risk, setRisk] = useState("2");
    const [stopLoss, setStopLoss] = useState("");
    const [takeProfit, setTakeProfit] = useState("");

    const loadBots = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Please sign in to manage your trading bots.");
            }

            const { data: account, error: accountError } = await supabase
                .from("accounts")
                .select("id")
                .eq("user_id", user.id)
                .eq("account_type", "demo")
                .maybeSingle();

            if (accountError) throw accountError;

            if (!account) {
                setAccountId(null);
                setBots([]);
                setError("No demo account was found for this user.");
                return;
            }

            setAccountId(account.id);

            const { data, error: botsError } = await supabase
                .from("trading_bots")
                .select(
                    "id, user_id, account_id, name, market, strategy, investment, risk_level, stop_loss, take_profit, status, created_at"
                )
                .eq("account_id", account.id)
                .order("created_at", { ascending: false });

            if (botsError) throw botsError;

            setBots((data ?? []) as TradingBot[]);
        } catch (err) {
            console.error("Load bots error:", err);
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to load your trading bots."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadBots();
    }, [loadBots]);

    const runningCount = bots.filter(
        (bot) => bot.status === "Running"
    ).length;

    const totalInvestment = bots.reduce(
        (sum, bot) => sum + Number(bot.investment),
        0
    );

    const averageRisk = bots.length
        ? bots.reduce((sum, bot) => sum + Number(bot.risk_level), 0) /
        bots.length
        : 0;

    async function updateBot(id: string, status: BotStatus) {
        setMessage("");
        setError("");

        const { data, error: updateError } = await supabase
            .from("trading_bots")
            .update({ status })
            .eq("id", id)
            .select("id, status")
            .single();

        if (updateError) {
            console.error("Update bot error:", updateError);
            setError(updateError.message);
            return;
        }

        setBots((previous) =>
            previous.map((bot) =>
                bot.id === id ? { ...bot, status: data.status } : bot
            )
        );

        setMessage(`Bot status saved as ${status}.`);
    }

    async function deleteBot(id: string) {
        const confirmed = window.confirm(
            "Are you sure you want to permanently remove this bot?"
        );

        if (!confirmed) return;

        setMessage("");
        setError("");

        const { error: deleteError } = await supabase
            .from("trading_bots")
            .delete()
            .eq("id", id);

        if (deleteError) {
            console.error("Delete bot error:", deleteError);
            setError(deleteError.message);
            return;
        }

        setBots((previous) => previous.filter((bot) => bot.id !== id));
        setMessage("Bot successfully removed.");
    }

    async function createBot(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!accountId) {
            setError("Your demo account could not be found.");
            return;
        }

        const amount = Number(investment);
        const riskLevel = Number(risk);
        const stopLossValue = stopLoss.trim() ? Number(stopLoss) : null;
        const takeProfitValue = takeProfit.trim()
            ? Number(takeProfit)
            : null;

        if (!name.trim()) {
            setError("Please enter a bot name.");
            return;
        }

        if (!Number.isFinite(amount) || amount <= 0) {
            setError("Enter a valid investment amount.");
            return;
        }

        if (
            !Number.isInteger(riskLevel) ||
            riskLevel < 1 ||
            riskLevel > 10
        ) {
            setError("Risk level must be a whole number between 1 and 10.");
            return;
        }

        if (
            stopLossValue !== null &&
            (!Number.isFinite(stopLossValue) || stopLossValue <= 0)
        ) {
            setError("Stop-loss must be a positive percentage.");
            return;
        }

        if (
            takeProfitValue !== null &&
            (!Number.isFinite(takeProfitValue) || takeProfitValue <= 0)
        ) {
            setError("Take-profit must be a positive percentage.");
            return;
        }

        setSaving(true);
        setError("");
        setMessage("");

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError || !user) {
                throw new Error("Your session has expired. Please sign in again.");
            }

            const { data, error: insertError } = await supabase
                .from("trading_bots")
                .insert({
                    user_id: user.id,
                    account_id: accountId,
                    name: name.trim(),
                    market,
                    strategy,
                    investment: amount,
                    risk_level: riskLevel,
                    stop_loss: stopLossValue,
                    take_profit: takeProfitValue,
                    status: "Stopped",
                })
                .select(
                    "id, user_id, account_id, name, market, strategy, investment, risk_level, stop_loss, take_profit, status, created_at"
                )
                .single();

            if (insertError) throw insertError;

            setBots((previous) => [data as TradingBot, ...previous]);

            setName("");
            setInvestment("500");
            setRisk("2");
            setStopLoss("");
            setTakeProfit("");
            setMarket("BTC/USDT");
            setStrategy("Trend Following");
            setShowForm(false);

            setMessage("Your new demo bot was saved successfully.");
        } catch (err) {
            console.error("Create bot error:", err);
            setError(
                err instanceof Error
                    ? err.message
                    : "Unable to create your bot."
            );
        } finally {
            setSaving(false);
        }
    }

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

                        <h1 className="text-3xl font-bold">Automated Bots</h1>
                        <p className="mt-2 text-sm text-gray-400">
                            Configure and manage your demo trading strategies.
                        </p>
                    </div>

                    <div className="flex gap-2">
                        <button
                            onClick={() => void loadBots()}
                            disabled={loading}
                            className="flex items-center gap-2 rounded-lg border border-gray-700 px-4 py-3 text-sm hover:bg-gray-800 disabled:opacity-50"
                        >
                            <RefreshCw
                                size={16}
                                className={loading ? "animate-spin" : ""}
                            />
                            Refresh
                        </button>

                        <button
                            onClick={() => {
                                setError("");
                                setMessage("");
                                setShowForm(true);
                            }}
                            disabled={!accountId || loading}
                            className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-3 font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Plus size={18} />
                            Create bot
                        </button>
                    </div>
                </header>

                <div className="mb-6 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-300">
                    <ShieldCheck size={18} className="mt-0.5 shrink-0" />
                    <p>
                        Demo mode: bot configurations and statuses are saved in
                        Supabase. Starting a bot does not execute trades until a
                        secure backend trading worker is connected.
                    </p>
                </div>

                {error && (
                    <div
                        role="alert"
                        className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300"
                    >
                        {error}
                    </div>
                )}

                {message && (
                    <div
                        role="status"
                        className="mb-5 rounded-lg border border-green-500/30 bg-green-500/10 p-3 text-sm text-green-300"
                    >
                        {message}
                    </div>
                )}

                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        {
                            label: "Total bots",
                            value: bots.length.toString(),
                            icon: Bot,
                        },
                        {
                            label: "Running bots",
                            value: runningCount.toString(),
                            icon: Activity,
                        },
                        {
                            label: "Allocated demo capital",
                            value: formatMoney(totalInvestment),
                            icon: Settings2,
                        },
                        {
                            label: "Average risk level",
                            value: `${averageRisk.toFixed(1)}/10`,
                            icon: ShieldCheck,
                        },
                    ].map((item) => {
                        const Icon = item.icon;

                        return (
                            <div
                                key={item.label}
                                className="rounded-xl border border-gray-800 bg-[#111a2d] p-5"
                            >
                                <Icon
                                    size={22}
                                    className="mb-4 text-blue-400"
                                />
                                <p className="text-sm text-gray-400">
                                    {item.label}
                                </p>
                                <p className="mt-2 text-2xl font-bold">
                                    {item.value}
                                </p>
                            </div>
                        );
                    })}
                </section>

                <section className="mt-8">
                    <div className="mb-5">
                        <h2 className="text-xl font-semibold">
                            Your trading bots
                        </h2>
                        <p className="mt-1 text-sm text-gray-400">
                            Your saved demo bot configurations.
                        </p>
                    </div>

                    {loading ? (
                        <div className="rounded-xl border border-gray-800 bg-[#111a2d] p-12 text-center text-gray-400">
                            <RefreshCw
                                size={28}
                                className="mx-auto mb-3 animate-spin"
                            />
                            Loading your bots...
                        </div>
                    ) : bots.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-gray-700 p-12 text-center">
                            <Bot
                                size={40}
                                className="mx-auto mb-3 text-gray-500"
                            />
                            <h3 className="font-semibold">No bots created</h3>
                            <p className="mt-2 text-sm text-gray-400">
                                Create your first demo trading bot to get started.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-5 lg:grid-cols-2">
                            {bots.map((bot) => (
                                <article
                                    key={bot.id}
                                    className="rounded-xl border border-gray-800 bg-[#111a2d] p-6"
                                >
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                            <div className="rounded-lg bg-blue-500/10 p-3 text-blue-400">
                                                <Bot size={24} />
                                            </div>

                                            <div>
                                                <h3 className="font-semibold">
                                                    {bot.name}
                                                </h3>
                                                <p className="mt-1 text-xs text-gray-400">
                                                    {bot.market} · {bot.strategy}
                                                </p>
                                            </div>
                                        </div>

                                        <span
                                            className={`rounded-full px-3 py-1 text-xs font-medium ${bot.status === "Running"
                                                    ? "bg-green-500/10 text-green-400"
                                                    : bot.status === "Paused"
                                                        ? "bg-amber-500/10 text-amber-400"
                                                        : "bg-gray-700 text-gray-300"
                                                }`}
                                        >
                                            {bot.status}
                                        </span>
                                    </div>

                                    <div className="my-6 grid grid-cols-2 gap-4">
                                        <div className="rounded-lg bg-[#080d1b] p-4">
                                            <p className="text-xs text-gray-400">
                                                Demo capital
                                            </p>
                                            <p className="mt-2 font-semibold">
                                                {formatMoney(Number(bot.investment))}
                                            </p>
                                        </div>

                                        <div className="rounded-lg bg-[#080d1b] p-4">
                                            <p className="text-xs text-gray-400">
                                                Risk level
                                            </p>
                                            <p className="mt-2 font-semibold">
                                                {bot.risk_level}/10
                                            </p>
                                        </div>

                                        <div className="rounded-lg bg-[#080d1b] p-4">
                                            <p className="text-xs text-gray-400">
                                                Stop-loss
                                            </p>
                                            <p className="mt-2 font-semibold">
                                                {bot.stop_loss !== null
                                                    ? `${bot.stop_loss}%`
                                                    : "Not set"}
                                            </p>
                                        </div>

                                        <div className="rounded-lg bg-[#080d1b] p-4">
                                            <p className="text-xs text-gray-400">
                                                Take-profit
                                            </p>
                                            <p className="mt-2 font-semibold">
                                                {bot.take_profit !== null
                                                    ? `${bot.take_profit}%`
                                                    : "Not set"}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {bot.status === "Running" ? (
                                            <button
                                                onClick={() =>
                                                    void updateBot(bot.id, "Paused")
                                                }
                                                className="flex items-center gap-2 rounded-lg border border-amber-500/30 px-3 py-2 text-sm text-amber-400 hover:bg-amber-500/10"
                                            >
                                                <Pause size={15} />
                                                Pause
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() =>
                                                    void updateBot(bot.id, "Running")
                                                }
                                                className="flex items-center gap-2 rounded-lg border border-green-500/30 px-3 py-2 text-sm text-green-400 hover:bg-green-500/10"
                                            >
                                                <Play size={15} />
                                                Start
                                            </button>
                                        )}

                                        {bot.status !== "Stopped" && (
                                            <button
                                                onClick={() =>
                                                    void updateBot(bot.id, "Stopped")
                                                }
                                                className="flex items-center gap-2 rounded-lg border border-gray-700 px-3 py-2 text-sm text-gray-300 hover:bg-gray-800"
                                            >
                                                <Square size={14} />
                                                Stop
                                            </button>
                                        )}

                                        <button
                                            onClick={() => void deleteBot(bot.id)}
                                            className="ml-auto flex items-center gap-2 rounded-lg border border-red-500/30 px-3 py-2 text-sm text-red-400 hover:bg-red-500/10"
                                        >
                                            <Trash2 size={15} />
                                            Remove
                                        </button>
                                    </div>

                                    <p className="mt-4 text-xs text-gray-500">
                                        Created{" "}
                                        {new Date(bot.created_at).toLocaleDateString()}
                                    </p>
                                </article>
                            ))}
                        </div>
                    )}
                </section>

                {showForm && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-4">
                        <div className="my-8 w-full max-w-lg rounded-xl border border-gray-700 bg-[#111a2d] p-6 shadow-2xl">
                            <div className="mb-6 flex items-center justify-between">
                                <div>
                                    <h2 className="text-xl font-bold">
                                        Create trading bot
                                    </h2>
                                    <p className="mt-1 text-sm text-gray-400">
                                        Configure a new demo strategy.
                                    </p>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setShowForm(false)}
                                    aria-label="Close form"
                                    className="rounded-lg p-2 text-gray-400 hover:bg-gray-800 hover:text-white"
                                >
                                    <X size={20} />
                                </button>
                            </div>

                            <form onSubmit={createBot} className="space-y-4">
                                <div>
                                    <label className="mb-2 block text-sm text-gray-400">
                                        Bot name
                                    </label>
                                    <input
                                        value={name}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                        placeholder="e.g. Bitcoin strategy bot"
                                        className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none focus:border-blue-500"
                                        required
                                    />
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm text-gray-400">
                                        Trading market
                                    </label>
                                    <select
                                        value={market}
                                        onChange={(event) =>
                                            setMarket(event.target.value)
                                        }
                                        className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                    >
                                        <option>BTC/USDT</option>
                                        <option>ETH/USDT</option>
                                        <option>SOL/USDT</option>
                                        <option>EUR/USD</option>
                                        <option>GBP/USD</option>
                                        <option>XAU/USD</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm text-gray-400">
                                        Strategy
                                    </label>
                                    <select
                                        value={strategy}
                                        onChange={(event) =>
                                            setStrategy(event.target.value)
                                        }
                                        className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                    >
                                        <option>Trend Following</option>
                                        <option>Grid Trading</option>
                                        <option>Momentum</option>
                                        <option>Moving Average Crossover</option>
                                        <option>Mean Reversion</option>
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-2 block text-sm text-gray-400">
                                            Demo capital (USD)
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            step="any"
                                            value={investment}
                                            onChange={(event) =>
                                                setInvestment(event.target.value)
                                            }
                                            className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm text-gray-400">
                                            Risk level (1–10)
                                        </label>
                                        <input
                                            type="number"
                                            min="1"
                                            max="10"
                                            step="1"
                                            value={risk}
                                            onChange={(event) =>
                                                setRisk(event.target.value)
                                            }
                                            className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-2 block text-sm text-gray-400">
                                            Stop-loss (%)
                                        </label>
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="any"
                                            value={stopLoss}
                                            onChange={(event) =>
                                                setStopLoss(event.target.value)
                                            }
                                            placeholder="Optional"
                                            className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-2 block text-sm text-gray-400">
                                            Take-profit (%)
                                        </label>
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="any"
                                            value={takeProfit}
                                            onChange={(event) =>
                                                setTakeProfit(event.target.value)
                                            }
                                            placeholder="Optional"
                                            className="w-full rounded-lg border border-gray-700 bg-[#080d1b] p-3 outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300">
                                    New bots are saved as Stopped. Starting a bot
                                    changes its saved status only. No trading
                                    engine is connected yet.
                                </div>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="w-full rounded-lg bg-blue-600 p-3 font-semibold hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {saving ? "Saving bot..." : "Create demo bot"}
                                </button>
                            </form>
                        </div>
                    </div>
                )}

                <p className="mt-8 text-center text-xs text-gray-500">
                    Demo environment only. Bot configurations and statuses are
                    stored in Supabase. No live exchange or automatic execution
                    is connected.
                </p>
            </div>
        </main>
    );
}
