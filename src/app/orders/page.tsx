
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  RefreshCw,
  Search,
  Download,
  ClipboardList,
  Filter,
  X,
  CalendarDays,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Order = {
  id: string;
  asset_id: string;
  side: string;
  order_type: string;
  quantity: number;
  limit_price: number | null;
  status: string;
  created_at: string;
  bot_id: string | null;
};

type DisplayOrder = Order & {
  asset_name: string;
  symbol: string;
};

export default function OrdersPage() {
  const [orders, setOrders] = useState<DisplayOrder[]>([]);
  const [currency, setCurrency] = useState("USD");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [sideFilter, setSideFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const loadOrders = useCallback(async (manualRefresh = false) => {
    if (manualRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const supabase = createClient();

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        window.location.replace("/login");
        return;
      }

      const { data: account, error: accountError } = await supabase
        .from("accounts")
        .select("id, base_currency")
        .eq("user_id", user.id)
        .eq("account_type", "demo")
        .maybeSingle();

      if (accountError) {
        throw new Error(accountError.message);
      }

      if (!account) {
        setOrders([]);
        setError("No demo trading account was found.");
        return;
      }

      setCurrency(account.base_currency || "USD");

      const { data: orderRows, error: ordersError } = await supabase
        .from("orders")
        .select(
          "id, asset_id, side, order_type, quantity, limit_price, status, created_at, bot_id"
        )
        .eq("account_id", account.id)
        .order("created_at", { ascending: false });

      if (ordersError) {
        throw new Error(ordersError.message);
      }

      const rows = (orderRows || []) as Order[];

      const assetIds = [
        ...new Set(rows.map((order) => order.asset_id)),
      ];

      let assetMap: Record<
        string,
        { name: string; symbol: string }
      > = {};

      if (assetIds.length > 0) {
        const { data: assets, error: assetsError } = await supabase
          .from("assets")
          .select("id, name, symbol")
          .in("id", assetIds);

        if (assetsError) {
          throw new Error(assetsError.message);
        }

        (assets || []).forEach((asset) => {
          assetMap[asset.id] = {
            name: asset.name || "Unknown asset",
            symbol: asset.symbol || "N/A",
          };
        });
      }

      const mappedOrders: DisplayOrder[] = rows.map((order) => ({
        ...order,
        quantity: Number(order.quantity || 0),
        limit_price:
          order.limit_price === null
            ? null
            : Number(order.limit_price),
        asset_name:
          assetMap[order.asset_id]?.name || "Unknown asset",
        symbol:
          assetMap[order.asset_id]?.symbol || "N/A",
      }));

      setOrders(mappedOrders);
    } catch (err) {
      console.error("Orders loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load orders."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const money = (value: number) => {
    try {
      return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return `${currency} ${value.toFixed(2)}`;
    }
  };

  const filteredOrders = useMemo(() => {
    const query = search.trim().toLowerCase();

    return orders.filter((order) => {
      const matchesSearch =
        !query ||
        order.asset_name.toLowerCase().includes(query) ||
        order.symbol.toLowerCase().includes(query) ||
        order.side.toLowerCase().includes(query) ||
        order.order_type.toLowerCase().includes(query) ||
        order.status.toLowerCase().includes(query) ||
        order.id.toLowerCase().includes(query);

      const matchesSide =
        sideFilter === "all" ||
        order.side.toLowerCase() === sideFilter;

      const matchesStatus =
        statusFilter === "all" ||
        order.status.toLowerCase() === statusFilter;

      const matchesType =
        typeFilter === "all" ||
        order.order_type.toLowerCase() === typeFilter;

      const orderDate = new Date(order.created_at);

      const matchesStart =
        !startDate ||
        orderDate >= new Date(`${startDate}T00:00:00`);

      const matchesEnd =
        !endDate ||
        orderDate <= new Date(`${endDate}T23:59:59.999`);

      return (
        matchesSearch &&
        matchesSide &&
        matchesStatus &&
        matchesType &&
        matchesStart &&
        matchesEnd
      );
    });
  }, [
    orders,
    search,
    sideFilter,
    statusFilter,
    typeFilter,
    startDate,
    endDate,
  ]);

  const totalOrders = filteredOrders.length;

  const buyCount = filteredOrders.filter(
    (order) => order.side.toLowerCase() === "buy"
  ).length;

  const sellCount = filteredOrders.filter(
    (order) => order.side.toLowerCase() === "sell"
  ).length;

  const pendingCount = filteredOrders.filter(
    (order) => order.status.toLowerCase() === "pending"
  ).length;

  const filledCount = filteredOrders.filter(
    (order) => order.status.toLowerCase() === "filled"
  ).length;

  const cancelledCount = filteredOrders.filter(
    (order) => order.status.toLowerCase() === "cancelled"
  ).length;

  function clearFilters() {
    setSearch("");
    setSideFilter("all");
    setStatusFilter("all");
    setTypeFilter("all");
    setStartDate("");
    setEndDate("");
  }

  const hasFilters =
    search !== "" ||
    sideFilter !== "all" ||
    statusFilter !== "all" ||
    typeFilter !== "all" ||
    startDate !== "" ||
    endDate !== "";

  function exportCsv() {
    if (filteredOrders.length === 0) return;

    const headers = [
      "Order ID",
      "Asset",
      "Symbol",
      "Side",
      "Order Type",
      "Quantity",
      "Limit Price",
      "Status",
      "Bot ID",
      "Created At",
    ];

    const escapeCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const rows = filteredOrders.map((order) => [
      order.id,
      order.asset_name,
      order.symbol,
      order.side,
      order.order_type,
      order.quantity,
      order.limit_price ?? "",
      order.status,
      order.bot_id || "",
      order.created_at,
    ]);

    const csv = [
      headers.map(escapeCsv).join(","),
      ...rows.map((row) => row.map(escapeCsv).join(",")),
    ].join("\n");

    const blob = new Blob([csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "launchpad-orders.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  function statusStyle(status: string) {
    switch (status.toLowerCase()) {
      case "filled":
        return "bg-emerald-500/10 text-emerald-400 border-emerald-500/20";

      case "pending":
        return "bg-amber-500/10 text-amber-400 border-amber-500/20";

      case "cancelled":
        return "bg-red-500/10 text-red-400 border-red-500/20";

      case "rejected":
        return "bg-red-500/10 text-red-400 border-red-500/20";

      case "open":
        return "bg-blue-500/10 text-blue-400 border-blue-500/20";

      default:
        return "bg-slate-500/10 text-slate-400 border-slate-500/20";
    }
  }

  return (
    <main className="min-h-screen bg-[#081321] px-4 py-6 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">

        {/* Header */}
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
              <ClipboardList size={15} />
              Trading management
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              Orders
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Review and monitor your demo trading orders.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => loadOrders(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm font-medium transition hover:border-slate-500 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? "animate-spin" : ""}
              />
              Refresh
            </button>

            <button
              onClick={exportCsv}
              disabled={filteredOrders.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </header>

        {/* Demo notice */}
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-300">
          Demo account orders only. This page is read-only and does not execute live orders.
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        {/* Summary cards */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Total orders
              <ClipboardList size={18} />
            </div>
            <div className="mt-3 text-3xl font-bold">
              {loading ? "—" : totalOrders}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Matching current filters
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Buy orders
              <ArrowDownRight size={18} className="text-emerald-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-emerald-400">
              {loading ? "—" : buyCount}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Buy-side orders
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Sell orders
              <ArrowUpRight size={18} className="text-red-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-red-400">
              {loading ? "—" : sellCount}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Sell-side orders
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Pending
              <CalendarDays size={18} className="text-amber-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-amber-400">
              {loading ? "—" : pendingCount}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Awaiting execution
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Filled
              <ClipboardList size={18} className="text-blue-400" />
            </div>
            <div className="mt-3 text-3xl font-bold text-blue-400">
              {loading ? "—" : filledCount}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Successfully filled
            </p>
          </div>

        </section>

        {/* Additional status summary */}
        <div className="flex flex-wrap gap-3 text-xs">
          <span className="rounded-lg border border-red-500/20 bg-red-500/5 px-3 py-2 text-red-400">
            Cancelled: {loading ? "—" : cancelledCount}
          </span>
        </div>

        {/* Filters */}
        <section className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">

          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <div className="flex items-center gap-2">
                <Filter size={17} className="text-emerald-400" />
                <h2 className="font-semibold">
                  Filter orders
                </h2>
              </div>

              <p className="mt-1 text-xs text-slate-500">
                Search and filter your order records.
              </p>
            </div>

            {hasFilters && (
              <button
                onClick={clearFilters}
                className="inline-flex items-center gap-2 self-start text-sm text-slate-400 hover:text-white"
              >
                <X size={15} />
                Clear filters
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-6">

            <div className="relative xl:col-span-2">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders..."
                className="w-full rounded-xl border border-slate-700 bg-[#0b1726] py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={sideFilter}
              onChange={(event) => setSideFilter(event.target.value)}
              className="rounded-xl border border-slate-700 bg-[#0b1726] px-3 py-3 text-sm text-slate-200 outline-none focus:border-emerald-500"
            >
              <option value="all">All sides</option>
              <option value="buy">Buy</option>
              <option value="sell">Sell</option>
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-xl border border-slate-700 bg-[#0b1726] px-3 py-3 text-sm text-slate-200 outline-none focus:border-emerald-500"
            >
              <option value="all">All statuses</option>
              <option value="pending">Pending</option>
              <option value="filled">Filled</option>
              <option value="cancelled">Cancelled</option>
              <option value="rejected">Rejected</option>
              <option value="open">Open</option>
            </select>

            <select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              className="rounded-xl border border-slate-700 bg-[#0b1726] px-3 py-3 text-sm text-slate-200 outline-none focus:border-emerald-500"
            >
              <option value="all">All types</option>
              <option value="market">Market</option>
              <option value="limit">Limit</option>
            </select>

            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0b1726] px-3">
              <CalendarDays size={16} className="shrink-0 text-slate-500" />
              <input
                type="date"
                value={startDate}
                onChange={(event) => setStartDate(event.target.value)}
                aria-label="Start date"
                className="min-w-0 w-full bg-transparent py-3 text-xs text-slate-300 outline-none"
              />
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-slate-700 bg-[#0b1726] px-3">
              <CalendarDays size={16} className="shrink-0 text-slate-500" />
              <input
                type="date"
                value={endDate}
                onChange={(event) => setEndDate(event.target.value)}
                aria-label="End date"
                className="min-w-0 w-full bg-transparent py-3 text-xs text-slate-300 outline-none"
              />
            </div>

          </div>
        </section>

        {/* Orders table */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#101e30]">

          <div className="flex flex-col justify-between gap-2 border-b border-slate-800 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">
                Order records
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Most recent orders appear first.
              </p>
            </div>

            <span className="text-xs text-slate-400">
              {filteredOrders.length} records
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">
              Loading orders...
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="p-12 text-center">
              <ClipboardList
                size={32}
                className="mx-auto text-slate-600"
              />

              <h3 className="mt-4 font-semibold">
                No orders found
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                No orders match the selected filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left text-sm">

                <thead className="bg-[#0b1726] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Side</th>
                    <th className="px-5 py-4">Order type</th>
                    <th className="px-5 py-4 text-right">Quantity</th>
                    <th className="px-5 py-4 text-right">Limit price</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4">Source</th>
                    <th className="px-5 py-4">Created at</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {filteredOrders.map((order) => {
                    const isBuy =
                      order.side.toLowerCase() === "buy";

                    return (
                      <tr
                        key={order.id}
                        className="transition hover:bg-slate-800/30"
                      >

                        <td className="px-5 py-4">
                          <div className="font-semibold">
                            {order.asset_name}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {order.symbol}
                          </div>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                              isBuy
                                ? "bg-emerald-500/10 text-emerald-400"
                                : "bg-red-500/10 text-red-400"
                            }`}
                          >
                            {isBuy ? (
                              <ArrowDownRight size={13} />
                            ) : (
                              <ArrowUpRight size={13} />
                            )}

                            {order.side.toUpperCase()}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          <span className="rounded-lg border border-slate-700 bg-slate-800/60 px-2.5 py-1 text-xs font-medium text-slate-300">
                            {order.order_type.toUpperCase()}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums">
                          {order.quantity.toLocaleString("en-US", {
                            maximumFractionDigits: 8,
                          })}
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums">
                          {order.limit_price === null
                            ? "—"
                            : money(order.limit_price)}
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-semibold ${statusStyle(
                              order.status
                            )}`}
                          >
                            {order.status.toUpperCase()}
                          </span>
                        </td>

                        <td className="px-5 py-4">
                          {order.bot_id ? (
                            <span className="text-xs text-blue-400">
                              Automated bot
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">
                              Manual
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {new Date(order.created_at).toLocaleString()}
                        </td>

                      </tr>
                    );
                  })}
                </tbody>

              </table>
            </div>
          )}
        </section>

        <footer className="pb-4 text-center text-xs text-slate-600">
          LAUNCHPAD · Demo order records · Read-only order monitoring
        </footer>

      </div>
    </main>
  );
}
