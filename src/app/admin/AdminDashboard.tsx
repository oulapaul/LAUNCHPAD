
"use client";

import { useEffect, useMemo, useState } from "react";
import {
    Activity,
    AlertTriangle,
    ArrowDownRight,
    ArrowUpRight,
    Bot,
    Clock3,
    Download,
    Eye,
    LayoutDashboard,
    LogOut,
    Menu,
    Search,
    ShieldCheck,
    Users,
    X,
    Server,
    FileText,
    RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AdminTab = "Overview" | "Users" | "Trading" | "Bots" | "Audit Logs";

const users = [
    { id: "USR-001", name: "Alex Morgan", email: "alex@example.com", plan: "Premium", balance: 12450.8, status: "Active", joined: "Nov 02, 2026" },
    { id: "USR-002", name: "Sarah Johnson", email: "sarah@example.com", plan: "Basic", balance: 3240.5, status: "Active", joined: "Nov 03, 2026" },
    { id: "USR-003", name: "Daniel Kim", email: "daniel@example.com", plan: "Pro", balance: 28750.0, status: "Pending", joined: "Nov 04, 2026" },
    { id: "USR-004", name: "Emma Wilson", email: "emma@example.com", plan: "Premium", balance: 8920.25, status: "Active", joined: "Nov 05, 2026" },
    { id: "USR-005", name: "Michael Brown", email: "michael@example.com", plan: "Basic", balance: 1200.0, status: "Suspended", joined: "Nov 06, 2026" },
    { id: "USR-006", name: "Olivia Davis", email: "olivia@example.com", plan: "Pro", balance: 17650.75, status: "Active", joined: "Nov 07, 2026" },
];

const trades = [
    { id: "TRD-8401", user: "Alex Morgan", market: "BTC/USDT", side: "Buy", amount: 1250, status: "Completed", time: "10:42:18" },
    { id: "TRD-8402", user: "Sarah Johnson", market: "ETH/USDT", side: "Sell", amount: 850, status: "Completed", time: "10:38:04" },
    { id: "TRD-8403", user: "Daniel Kim", market: "EUR/USD", side: "Buy", amount: 2100, status: "Pending", time: "10:31:45" },
    { id: "TRD-8404", user: "Emma Wilson", market: "SOL/USDT", side: "Sell", amount: 640, status: "Failed", time: "10:24:12" },
    { id: "TRD-8405", user: "Olivia Davis", market: "BTC/USDT", side: "Buy", amount: 3200, status: "Completed", time: "10:16:51" },
];

const bots = [
    { name: "BTC Momentum", owner: "Alex Morgan", market: "BTC/USDT", strategy: "Momentum", status: "Running", profit: 245.8 },
    { name: "ETH Grid Master", owner: "Sarah Johnson", market: "ETH/USDT", strategy: "Grid", status: "Running", profit: 118.4 },
    { name: "Forex Scalper", owner: "Daniel Kim", market: "EUR/USD", strategy: "Scalping", status: "Paused", profit: -32.5 },
    { name: "SOL Trend Bot", owner: "Olivia Davis", market: "SOL/USDT", strategy: "Trend", status: "Running", profit: 87.2 },
];

const auditLogs = [
    { action: "User registered", actor: "Alex Morgan", detail: "New account created", time: "10:42 AM", type: "User" },
    { action: "Trading order completed", actor: "Sarah Johnson", detail: "ETH/USDT sell order", time: "10:38 AM", type: "Trading" },
    { action: "Bot started", actor: "Olivia Davis", detail: "SOL Trend Bot started", time: "10:16 AM", type: "Bot" },
    { action: "Withdrawal request", actor: "Daniel Kim", detail: "Request submitted for review", time: "09:54 AM", type: "Wallet" },
    { action: "Login successful", actor: "Emma Wilson", detail: "Account login", time: "09:30 AM", type: "Security" },
];

const navigation: { label: AdminTab; icon: typeof LayoutDashboard }[] = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "Users", icon: Users },
    { label: "Trading", icon: Activity },
    { label: "Bots", icon: Bot },
    { label: "Audit Logs", icon: FileText },
];

function StatusBadge({ status }: { status: string }) {
    const styles: Record<string, string> = {
        Active: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        Completed: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        Running: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
        Pending: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        Paused: "bg-amber-500/10 text-amber-400 border-amber-500/20",
        Suspended: "bg-red-500/10 text-red-400 border-red-500/20",
        Failed: "bg-red-500/10 text-red-400 border-red-500/20",
    };

    return (
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium ${styles[status] ?? "border-slate-700 bg-slate-800 text-slate-300"}`}>
            {status}
        </span>
    );
}

function StatCard({
    title,
    value,
    change,
    icon: Icon,
    positive = true,
}: {
    title: string;
    value: string;
    change: string;
    icon: typeof Users;
    positive?: boolean;
}) {
    return (
        <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
            <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{title}</p>
                <div className="rounded-xl bg-blue-500/10 p-2.5 text-blue-400">
                    <Icon size={20} />
                </div>
            </div>
            <h3 className="mt-4 text-2xl font-bold text-white">{value}</h3>
            <div className="mt-2 flex items-center gap-1.5 text-xs">
                {positive ? (
                    <ArrowUpRight size={14} className="text-emerald-400" />
                ) : (
                    <ArrowDownRight size={14} className="text-red-400" />
                )}
                <span className={positive ? "text-emerald-400" : "text-red-400"}>{change}</span>
                <span className="text-slate-500">vs last month</span>
            </div>
        </div>
    );
}

export default function AdminPage() {
    const [activeTab, setActiveTab] = useState<AdminTab>("Overview");
    const [search, setSearch] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [selectedUser, setSelectedUser] = useState<(typeof users)[number] | null>(null);
    const [loggingOut, setLoggingOut] = useState(false);
    const [adminEmail, setAdminEmail] = useState("Loading administrator...");
    const [authError, setAuthError] = useState("");

    useEffect(() => {
        const supabase = createClient();
        let active = true;

        async function loadAdmin() {
            const { data, error } = await supabase.auth.getUser();

            if (!active) return;

            if (error || !data.user) {
                window.location.replace("/login");
                return;
            }

            setAdminEmail(data.user.email ?? "Administrator");
        }

        void loadAdmin();

        return () => {
            active = false;
        };
    }, []);

    const filteredUsers = useMemo(() => {
        const query = search.toLowerCase();

        return users.filter(
            (user) =>
                user.name.toLowerCase().includes(query) ||
                user.email.toLowerCase().includes(query) ||
                user.id.toLowerCase().includes(query)
        );
    }, [search]);

    async function handleLogout() {
        if (loggingOut) return;

        setLoggingOut(true);
        setAuthError("");

        try {
            const supabase = createClient();
            const { error } = await supabase.auth.signOut();

            if (error) {
                console.error("Admin logout error:", error.message);
                setAuthError("Logout failed. Please try again.");
                setLoggingOut(false);
                return;
            }

            window.location.replace("/login");
        } catch (error) {
            console.error("Admin logout error:", error);
            setAuthError("Unable to log out. Please try again.");
            setLoggingOut(false);
        }
    }

    function exportUsers() {
        const headers = ["ID", "Name", "Email", "Plan", "Balance", "Status", "Joined"];

        const rows = users.map((user) => [
            user.id,
            user.name,
            user.email,
            user.plan,
            user.balance,
            user.status,
            user.joined,
        ]);

        const csv = [headers, ...rows]
            .map((row) =>
                row
                    .map((value) => `"${String(value).replace(/"/g, '""')}"`)
                    .join(",")
            )
            .join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "launchpad-demo-users.csv";
        link.click();

        URL.revokeObjectURL(url);
    }

    const showUsers = activeTab === "Users" || activeTab === "Overview";

    return (
        <div className="min-h-screen bg-[#080d18] text-slate-100">
            <div className="flex min-h-screen">
                {mobileMenuOpen && (
                    <button
                        aria-label="Close menu overlay"
                        onClick={() => setMobileMenuOpen(false)}
                        className="fixed inset-0 z-40 bg-black/60 lg:hidden"
                    />
                )}

                <aside
                    className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-800 bg-[#0d1422] transition-transform lg:static lg:translate-x-0 ${
                        mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
                    }`}
                >
                    <div className="flex h-20 items-center justify-between border-b border-slate-800 px-6">
                        <div>
                            <h1 className="text-xl font-bold tracking-wide text-white">
                                LAUNCH<span className="text-blue-500">PAD</span>
                            </h1>
                            <p className="mt-1 text-[10px] uppercase tracking-[0.25em] text-slate-500">
                                Administration
                            </p>
                        </div>

                        <button
                            onClick={() => setMobileMenuOpen(false)}
                            className="text-slate-400 lg:hidden"
                            aria-label="Close navigation"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <div className="px-4 py-6">
                        <p className="mb-3 px-3 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
                            Management
                        </p>

                        <nav className="space-y-1">
                            {navigation.map(({ label, icon: Icon }) => (
                                <button
                                    key={label}
                                    onClick={() => {
                                        setActiveTab(label);
                                        setMobileMenuOpen(false);
                                    }}
                                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${
                                        activeTab === label
                                            ? "bg-blue-600 text-white shadow-lg shadow-blue-950/30"
                                            : "text-slate-400 hover:bg-slate-800/70 hover:text-white"
                                    }`}
                                >
                                    <Icon size={18} />
                                    {label}
                                </button>
                            ))}
                        </nav>
                    </div>

                    <div className="mt-auto border-t border-slate-800 p-4">
                        <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4">
                            <div className="flex items-center gap-2 text-blue-400">
                                <ShieldCheck size={18} />
                                <span className="text-sm font-semibold">Admin Preview</span>
                            </div>
                            <p className="mt-2 text-xs leading-5 text-slate-400">
                                Demonstration interface. Administrative actions are not connected.
                            </p>
                        </div>

                        <div className="mt-4 flex items-center gap-3 px-2">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 font-bold">
                                {adminEmail.charAt(0).toUpperCase()}
                            </div>

                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-white">
                                    Administrator
                                </p>
                                <p className="truncate text-xs text-slate-500">
                                    {adminEmail}
                                </p>
                            </div>
                        </div>

                        {authError && (
                            <p role="alert" className="mt-3 text-xs text-red-400">
                                {authError}
                            </p>
                        )}

                        <button
                            type="button"
                            onClick={handleLogout}
                            disabled={loggingOut}
                            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <LogOut size={17} />
                            {loggingOut ? "Signing out..." : "Sign out"}
                        </button>
                    </div>
                </aside>

                <main className="min-w-0 flex-1">
                    <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-slate-800 bg-[#080d18]/95 px-4 backdrop-blur-xl sm:px-8">
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => setMobileMenuOpen(true)}
                                className="text-slate-400 lg:hidden"
                                aria-label="Open navigation"
                            >
                                <Menu size={22} />
                            </button>

                            <div>
                                <h2 className="text-lg font-semibold text-white">
                                    {activeTab}
                                </h2>
                                <p className="hidden text-xs text-slate-500 sm:block">
                                    LAUNCHPAD administration center
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-3">
                            <span className="hidden rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-400 sm:inline-flex">
                                DEMO ENVIRONMENT
                            </span>

                            <button
                                onClick={() => {
                                    setSearch("");
                                    setActiveTab("Overview");
                                }}
                                className="rounded-xl border border-slate-700 p-2.5 text-slate-400 hover:bg-slate-800"
                                aria-label="Reset dashboard view"
                                title="Reset dashboard view"
                            >
                                <RefreshCw size={17} />
                            </button>
                        </div>
                    </header>

                    <div className="mx-auto max-w-[1500px] space-y-7 p-4 sm:p-8">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                            <div>
                                <h1 className="text-2xl font-bold text-white">
                                    Platform Overview
                                </h1>
                                <p className="mt-1 text-sm text-slate-400">
                                    Monitor users, trading activity, bots and platform operations.
                                </p>
                            </div>

                            <button
                                onClick={exportUsers}
                                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-[#111827] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-800"
                            >
                                <Download size={16} />
                                Export demo users
                            </button>
                        </div>

                        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm text-amber-300">
                            <div className="flex items-start gap-2">
                                <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                                <p>
                                    Demo data only. Figures, users, trades and system indicators below are illustrative and are not connected to a live trading platform.
                                </p>
                            </div>
                        </div>

                        {activeTab === "Overview" && (
                            <>
                                <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                                    <StatCard title="Total Users" value="2,845" change="+12.8%" icon={Users} />
                                    <StatCard title="Trading Volume" value="$1.28M" change="+8.4%" icon={Activity} />
                                    <StatCard title="Active Bots" value="186" change="+5.2%" icon={Bot} />
                                    <StatCard title="Pending Requests" value="24" change="-3.1%" icon={Clock3} positive={false} />
                                </section>

                                <section className="grid gap-5 xl:grid-cols-3">
                                    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5 xl:col-span-2">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <h3 className="font-semibold text-white">Platform Activity</h3>
                                                <p className="mt-1 text-xs text-slate-500">Illustrative daily activity</p>
                                            </div>
                                            <span className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300">
                                                Last 7 days
                                            </span>
                                        </div>

                                        <div className="mt-7 grid h-48 grid-cols-7 items-end gap-3">
                                            {[48, 72, 58, 88, 65, 95, 78].map((height, index) => (
                                                <div key={index} className="flex h-full flex-col justify-end gap-2">
                                                    <div
                                                        className="w-full rounded-t-lg bg-gradient-to-t from-blue-700 to-cyan-400"
                                                        style={{ height: `${height}%` }}
                                                    />
                                                    <span className="text-center text-xs text-slate-500">
                                                        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index]}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
                                        <h3 className="font-semibold text-white">System Status</h3>
                                        <p className="mt-1 text-xs text-slate-500">Static preview indicators</p>

                                        <div className="mt-5 space-y-4">
                                            {[
                                                ["Web Application", "Operational"],
                                                ["Database", "Operational"],
                                                ["Market Data Feed", "Demo mode"],
                                                ["Trading Engine", "Demo mode"],
                                            ].map(([name, status]) => (
                                                <div key={name} className="flex items-center justify-between gap-3">
                                                    <div className="flex items-center gap-2 text-sm text-slate-300">
                                                        <Server size={16} className="text-slate-500" />
                                                        {name}
                                                    </div>
                                                    <span className={`text-xs ${status === "Operational" ? "text-emerald-400" : "text-amber-400"}`}>
                                                        {status}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>

                                        <div className="mt-6 rounded-xl bg-slate-800/60 p-3 text-xs leading-5 text-slate-400">
                                            These are example labels, not actual server health checks.
                                        </div>
                                    </div>
                                </section>

                                <section className="grid gap-5 xl:grid-cols-2">
                                    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
                                        <div className="mb-5 flex items-center justify-between">
                                            <h3 className="font-semibold text-white">Recent Users</h3>
                                            <button onClick={() => setActiveTab("Users")} className="text-xs text-blue-400 hover:text-blue-300">
                                                View all
                                            </button>
                                        </div>

                                        <div className="space-y-4">
                                            {users.slice(0, 4).map((user) => (
                                                <div key={user.id} className="flex items-center justify-between gap-3">
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-800 text-sm font-semibold text-blue-400">
                                                            {user.name.charAt(0)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="truncate text-sm font-medium text-white">{user.name}</p>
                                                            <p className="truncate text-xs text-slate-500">{user.email}</p>
                                                        </div>
                                                    </div>
                                                    <StatusBadge status={user.status} />
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    <div className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
                                        <div className="mb-5 flex items-center justify-between">
                                            <h3 className="font-semibold text-white">Recent Audit Activity</h3>
                                            <button onClick={() => setActiveTab("Audit Logs")} className="text-xs text-blue-400 hover:text-blue-300">
                                                View logs
                                            </button>
                                        </div>

                                        <div className="space-y-4">
                                            {auditLogs.slice(0, 4).map((log, index) => (
                                                <div key={index} className="flex items-start justify-between gap-3">
                                                    <div className="flex items-start gap-3">
                                                        <div className="mt-0.5 rounded-lg bg-slate-800 p-2 text-blue-400">
                                                            <Activity size={15} />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm font-medium text-white">{log.action}</p>
                                                            <p className="mt-1 text-xs text-slate-500">{log.actor} · {log.detail}</p>
                                                        </div>
                                                    </div>
                                                    <span className="shrink-0 text-xs text-slate-500">{log.time}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </section>
                            </>
                        )}

                        {showUsers && activeTab === "Users" && (
                            <section className="rounded-2xl border border-slate-800 bg-[#111827]">
                                <div className="flex flex-col gap-4 border-b border-slate-800 p-5 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <h3 className="font-semibold text-white">User Management Preview</h3>
                                        <p className="mt-1 text-xs text-slate-500">{filteredUsers.length} demo users displayed</p>
                                    </div>

                                    <div className="relative w-full sm:max-w-xs">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
                                        <input
                                            value={search}
                                            onChange={(event) => setSearch(event.target.value)}
                                            placeholder="Search users..."
                                            className="w-full rounded-xl border border-slate-700 bg-[#0b1220] py-2.5 pl-10 pr-4 text-sm text-white outline-none focus:border-blue-500"
                                        />
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[760px] text-left text-sm">
                                        <thead className="bg-slate-800/40 text-xs uppercase text-slate-500">
                                            <tr>
                                                <th className="px-5 py-4">User</th>
                                                <th className="px-5 py-4">Account ID</th>
                                                <th className="px-5 py-4">Plan</th>
                                                <th className="px-5 py-4">Demo Balance</th>
                                                <th className="px-5 py-4">Status</th>
                                                <th className="px-5 py-4">Action</th>
                                            </tr>
                                        </thead>

                                        <tbody className="divide-y divide-slate-800">
                                            {filteredUsers.map((user) => (
                                                <tr key={user.id} className="hover:bg-slate-800/20">
                                                    <td className="px-5 py-4">
                                                        <p className="font-medium text-white">{user.name}</p>
                                                        <p className="mt-1 text-xs text-slate-500">{user.email}</p>
                                                    </td>
                                                    <td className="px-5 py-4 text-slate-400">{user.id}</td>
                                                    <td className="px-5 py-4 text-slate-300">{user.plan}</td>
                                                    <td className="px-5 py-4 text-slate-300">${user.balance.toLocaleString()}</td>
                                                    <td className="px-5 py-4"><StatusBadge status={user.status} /></td>
                                                    <td className="px-5 py-4">
                                                        <button
                                                            onClick={() => setSelectedUser(user)}
                                                            className="inline-flex items-center gap-1.5 text-blue-400 hover:text-blue-300"
                                                        >
                                                            <Eye size={15} /> View
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}

                                            {filteredUsers.length === 0 && (
                                                <tr>
                                                    <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                                                        No matching demo users found.
                                                    </td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}

                        {activeTab === "Trading" && (
                            <section className="rounded-2xl border border-slate-800 bg-[#111827]">
                                <div className="border-b border-slate-800 p-5">
                                    <h3 className="font-semibold text-white">Trading Activity Monitor</h3>
                                    <p className="mt-1 text-xs text-slate-500">Illustrative trading records</p>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[720px] text-left text-sm">
                                        <thead className="bg-slate-800/40 text-xs uppercase text-slate-500">
                                            <tr>
                                                <th className="px-5 py-4">Trade ID</th>
                                                <th className="px-5 py-4">User</th>
                                                <th className="px-5 py-4">Market</th>
                                                <th className="px-5 py-4">Side</th>
                                                <th className="px-5 py-4">Amount</th>
                                                <th className="px-5 py-4">Status</th>
                                                <th className="px-5 py-4">Time</th>
                                            </tr>
                                        </thead>

                                        <tbody className="divide-y divide-slate-800">
                                            {trades.map((trade) => (
                                                <tr key={trade.id}>
                                                    <td className="px-5 py-4 text-slate-400">{trade.id}</td>
                                                    <td className="px-5 py-4 text-white">{trade.user}</td>
                                                    <td className="px-5 py-4 text-slate-300">{trade.market}</td>
                                                    <td className={`px-5 py-4 ${trade.side === "Buy" ? "text-emerald-400" : "text-red-400"}`}>{trade.side}</td>
                                                    <td className="px-5 py-4 text-white">${trade.amount.toLocaleString()}</td>
                                                    <td className="px-5 py-4"><StatusBadge status={trade.status} /></td>
                                                    <td className="px-5 py-4 text-slate-500">{trade.time}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}

                        {activeTab === "Bots" && (
                            <section className="rounded-2xl border border-slate-800 bg-[#111827]">
                                <div className="border-b border-slate-800 p-5">
                                    <h3 className="font-semibold text-white">Automated Bot Monitor</h3>
                                    <p className="mt-1 text-xs text-slate-500">Sample bot activity and performance</p>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full min-w-[700px] text-left text-sm">
                                        <thead className="bg-slate-800/40 text-xs uppercase text-slate-500">
                                            <tr>
                                                <th className="px-5 py-4">Bot</th>
                                                <th className="px-5 py-4">Owner</th>
                                                <th className="px-5 py-4">Market</th>
                                                <th className="px-5 py-4">Strategy</th>
                                                <th className="px-5 py-4">Demo P/L</th>
                                                <th className="px-5 py-4">Status</th>
                                            </tr>
                                        </thead>

                                        <tbody className="divide-y divide-slate-800">
                                            {bots.map((bot) => (
                                                <tr key={bot.name}>
                                                    <td className="px-5 py-4 font-medium text-white">{bot.name}</td>
                                                    <td className="px-5 py-4 text-slate-400">{bot.owner}</td>
                                                    <td className="px-5 py-4 text-slate-300">{bot.market}</td>
                                                    <td className="px-5 py-4 text-slate-400">{bot.strategy}</td>
                                                    <td className={`px-5 py-4 ${bot.profit >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                                                        {bot.profit >= 0 ? "+" : ""}${bot.profit.toFixed(2)}
                                                    </td>
                                                    <td className="px-5 py-4"><StatusBadge status={bot.status} /></td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )}

                        {activeTab === "Audit Logs" && (
                            <section className="rounded-2xl border border-slate-800 bg-[#111827] p-5">
                                <h3 className="font-semibold text-white">Audit Log</h3>
                                <p className="mt-1 text-xs text-slate-500">Illustrative platform event history</p>

                                <div className="mt-6 space-y-5">
                                    {auditLogs.map((log, index) => (
                                        <div key={index} className="flex gap-4 border-b border-slate-800 pb-5 last:border-0 last:pb-0">
                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                                                <FileText size={18} />
                                            </div>

                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <p className="font-medium text-white">{log.action}</p>
                                                    <span className="text-xs text-slate-500">{log.time}</span>
                                                </div>
                                                <p className="mt-1 text-sm text-slate-400">{log.detail}</p>
                                                <p className="mt-1 text-xs text-slate-500">Actor: {log.actor} · Category: {log.type}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}

                        <footer className="flex flex-col justify-between gap-2 border-t border-slate-800 pt-5 text-xs text-slate-500 sm:flex-row">
                            <span>LAUNCHPAD Admin Panel · Demo build</span>
                            <span>Administrative controls are not connected to a backend.</span>
                        </footer>
                    </div>
                </main>
            </div>

            {selectedUser && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
                    <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#111827] p-6 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-semibold text-white">Demo User Details</h3>
                            <button
                                onClick={() => setSelectedUser(null)}
                                className="text-slate-400 hover:text-white"
                                aria-label="Close user details"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="mt-5 space-y-4">
                            <div>
                                <p className="text-xs text-slate-500">Full name</p>
                                <p className="mt-1 text-sm text-white">{selectedUser.name}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Email</p>
                                <p className="mt-1 text-sm text-white">{selectedUser.email}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Account ID</p>
                                <p className="mt-1 text-sm text-white">{selectedUser.id}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Plan</p>
                                <p className="mt-1 text-sm text-white">{selectedUser.plan}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Illustrative balance</p>
                                <p className="mt-1 text-lg font-bold text-white">${selectedUser.balance.toLocaleString()}</p>
                            </div>
                            <div>
                                <p className="text-xs text-slate-500">Status</p>
                                <div className="mt-2">
                                    <StatusBadge status={selectedUser.status} />
                                </div>
                            </div>
                            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3 text-xs leading-5 text-amber-300">
                                Preview only. This view does not access or change a real user account.
                            </div>
                        </div>

                        <button
                            onClick={() => setSelectedUser(null)}
                            className="mt-6 w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white hover:bg-blue-500"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
