
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Download,
  RefreshCw,
  Search,
  TrendingUp,
  Receipt,
  X,
  ChevronDown,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";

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

type HistoryTrade = Trade & {
  asset_name: string;
  symbol: string;
};

export default function TradeHistoryPage() {
  const [trades, setTrades] = useState<HistoryTrade[]>([]);
  const [currency, setCurrency] = useState("USD");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [sideFilter, setSideFilter] = useState("all");
  const [assetFilter, setAssetFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  // Custom Buy/Sell dropdown state
  const [sideDropdownOpen, setSideDropdownOpen] = useState(false);
  const sideDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sideDropdownOpen) return;

    function handleOutsideClick(event: PointerEvent) {
      if (
        sideDropdownRef.current &&
        event.target instanceof Node &&
        !sideDropdownRef.current.contains(event.target)
      ) {
        setSideDropdownOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSideDropdownOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [sideDropdownOpen]);

  const loadTrades = useCallback(async (manualRefresh = false) => {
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
        setTrades([]);
        setError("No demo trading account was found.");
        return;
      }

      setCurrency(account.base_currency || "USD");

      const { data: tradeRows, error: tradesError } = await supabase
        .from("trades")
        .select(
          "id, asset_id, side, quantity, execution_price, fee, realized_pnl, executed_at"
        )
        .eq("account_id", account.id)
        .order("executed_at", { ascending: false });

      if (tradesError) {
        throw new Error(tradesError.message);
      }

      const rows = (tradeRows || []) as Trade[];
      const assetIds = [...new Set(rows.map((trade) => trade.asset_id))];

      let assetMap: Record<string, { name: string; symbol: string }> = {};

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

      const mappedTrades: HistoryTrade[] = rows.map((trade) => ({
        ...trade,
        quantity: Number(trade.quantity || 0),
        execution_price: Number(trade.execution_price || 0),
        fee: Number(trade.fee || 0),
        realized_pnl: Number(trade.realized_pnl || 0),
        asset_name: assetMap[trade.asset_id]?.name || "Unknown asset",
        symbol: assetMap[trade.asset_id]?.symbol || "N/A",
      }));

      setTrades(mappedTrades);
    } catch (err) {
      console.error("Trade history loading error:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load trade history."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTrades();
  }, [loadTrades]);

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

  const filteredTrades = useMemo(() => {
    const query = search.trim().toLowerCase();

    return trades.filter((trade) => {
      const matchesSearch =
        !query ||
        trade.asset_name.toLowerCase().includes(query) ||
        trade.symbol.toLowerCase().includes(query) ||
        trade.side.toLowerCase().includes(query) ||
        trade.id.toLowerCase().includes(query);

      const matchesSide =
        sideFilter === "all" ||
        trade.side.toLowerCase() === sideFilter;

      const matchesAsset =
        assetFilter === "all" || trade.asset_id === assetFilter;

      const tradeDate = new Date(trade.executed_at);

      const matchesStart =
        !startDate ||
        tradeDate >= new Date(`${startDate}T00:00:00`);

      const matchesEnd =
        !endDate ||
        tradeDate <= new Date(`${endDate}T23:59:59.999`);

      return (
        matchesSearch &&
        matchesSide &&
        matchesAsset &&
        matchesStart &&
        matchesEnd
      );
    });
  }, [trades, search, sideFilter, assetFilter, startDate, endDate]);

  const totalRealizedPnl = filteredTrades.reduce(
    (total, trade) => total + trade.realized_pnl,
    0
  );

  const totalFees = filteredTrades.reduce(
    (total, trade) => total + trade.fee,
    0
  );

  const buyCount = filteredTrades.filter(
    (trade) => trade.side.toLowerCase() === "buy"
  ).length;

  const sellCount = filteredTrades.filter(
    (trade) => trade.side.toLowerCase() === "sell"
  ).length;

  const uniqueAssets = useMemo(() => {
    const map = new Map<string, string>();

    trades.forEach((trade) => {
      map.set(trade.asset_id, trade.symbol);
    });

    return Array.from(map.entries());
  }, [trades]);

  function exportCsv() {
    if (filteredTrades.length === 0) return;

    const headers = [
      "Trade ID",
      "Asset",
      "Symbol",
      "Side",
      "Quantity",
      "Execution Price",
      "Fee",
      "Realized P/L",
      "Executed At",
    ];

    const escapeCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const rows = filteredTrades.map((trade) => [
      trade.id,
      trade.asset_name,
      trade.symbol,
      trade.side,
      trade.quantity,
      trade.execution_price,
      trade.fee,
      trade.realized_pnl,
      trade.executed_at,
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
    link.download = "launchpad-trade-history.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  function clearFilters() {
    setSearch("");
    setSideFilter("all");
    setAssetFilter("all");
    setStartDate("");
    setEndDate("");
    setSideDropdownOpen(false);
  }

  const hasFilters =
    search !== "" ||
    sideFilter !== "all" ||
    assetFilter !== "all" ||
    startDate !== "" ||
    endDate !== "";

  const sideLabel =
    sideFilter === "buy"
      ? "Buy"
      : sideFilter === "sell"
        ? "Sell"
        : "All sides";

  const sideButtonStyle =
    sideFilter === "buy"
      ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25"
      : sideFilter === "sell"
        ? "border-red-500/50 bg-red-500/15 text-red-400 hover:bg-red-500/25"
        : "border-slate-700 bg-[#0b1726] text-slate-200 hover:border-blue-500 hover:bg-slate-800";

  return (
    <main className="min-h-screen bg-[#081321] px-4 py-6 text-white sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-emerald-400">
              <Receipt size={15} />
              Trading records
            </div>

            <h1 className="text-3xl font-bold tracking-tight">
              Trade History
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Review your executed demo trades, fees and realized profit or loss.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              onClick={() => loadTrades(true)}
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
              disabled={filteredTrades.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </header>

        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-sm text-emerald-300">
          Demo trading history. These records do not represent live-market orders.
        </div>

        {error && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Executed trades
              <Receipt size={18} className="text-slate-400" />
            </div>
            <div className="mt-3 text-3xl font-bold">
              {loading ? "—" : filteredTrades.length}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Trades matching current filters
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Realized P/L
              <TrendingUp size={18} className="text-emerald-400" />
            </div>
            <div
              className={`mt-3 text-3xl font-bold ${
                totalRealizedPnl >= 0
                  ? "text-emerald-400"
                  : "text-red-400"
              }`}
            >
              {loading ? "—" : money(totalRealizedPnl)}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Sum of recorded realized P/L
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Trading fees
              <Receipt size={18} className="text-amber-400" />
            </div>
            <div className="mt-3 text-3xl font-bold">
              {loading ? "—" : money(totalFees)}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Fees on matching trades
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
            <div className="flex items-center justify-between text-sm text-slate-400">
              Buy / Sell
              <ArrowUpRight size={18} className="text-blue-400" />
            </div>
            <div className="mt-3 text-3xl font-bold">
              {loading ? "—" : `${buyCount} / ${sellCount}`}
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Buy trades / Sell trades
            </p>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-[#101e30] p-5">
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">Filter trade records</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search by asset, symbol, side or trade ID.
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

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            <div className="relative xl:col-span-2">
              <Search
                size={17}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search trades..."
                className="w-full rounded-xl border border-slate-700 bg-[#0b1726] py-3 pl-10 pr-3 text-sm outline-none focus:border-emerald-500"
              />
            </div>

            {/* Custom Buy / Sell dropdown */}
            <div className="relative min-w-0" ref={sideDropdownRef}>
              <button
                type="button"
                onClick={() => setSideDropdownOpen((open) => !open)}
                aria-haspopup="listbox"
                aria-expanded={sideDropdownOpen}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold outline-none transition-all duration-200 focus:ring-2 focus:ring-blue-500/30 ${sideButtonStyle}`}
              >
                <span className="flex items-center gap-2">
                  {sideFilter === "buy" && (
                    <ArrowDownRight size={16} />
                  )}
                  {sideFilter === "sell" && (
                    <ArrowUpRight size={16} />
                  )}
                  {sideLabel}
                </span>

                <ChevronDown
                  size={16}
                  className={`shrink-0 transition-transform duration-200 ${
                    sideDropdownOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {sideDropdownOpen && (
                <div
                  role="listbox"
                  aria-label="Filter by trade side"
                  className="absolute left-0 top-full z-50 mt-2 w-full min-w-[160px] overflow-hidden rounded-xl border border-slate-700 bg-[#101e30] p-1.5 shadow-2xl shadow-black/40"
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected={sideFilter === "all"}
                    onClick={() => {
                      setSideFilter("all");
                      setSideDropdownOpen(false);
                    }}
                    className={`flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                      sideFilter === "all"
                        ? "bg-slate-700 text-white"
                        : "text-slate-300 hover:bg-slate-800 hover:text-white"
                    }`}
                  >
                    All sides
                    {sideFilter === "all" && (
                      <span className="ml-auto text-xs">✓</span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="option"
                    aria-selected={sideFilter === "buy"}
                    onClick={() => {
                      setSideFilter("buy");
                      setSideDropdownOpen(false);
                    }}
                    className={`mt-1 flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-all duration-150 ${
                      sideFilter === "buy"
                        ? "border-emerald-500/40 bg-emerald-500/20 text-emerald-300"
                        : "border-transparent bg-emerald-500/5 text-emerald-400 hover:border-emerald-500/30 hover:bg-emerald-500/20 hover:text-emerald-300"
                    }`}
                  >
                    <ArrowDownRight size={16} />
                    Buy
                    {sideFilter === "buy" && (
                      <span className="ml-auto text-xs">✓</span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="option"
                    aria-selected={sideFilter === "sell"}
                    onClick={() => {
                      setSideFilter("sell");
                      setSideDropdownOpen(false);
                    }}
                    className={`mt-1 flex w-full items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-sm font-semibold transition-all duration-150 ${
                      sideFilter === "sell"
                        ? "border-red-500/40 bg-red-500/20 text-red-300"
                        : "border-transparent bg-red-500/5 text-red-400 hover:border-red-500/30 hover:bg-red-500/20 hover:text-red-300"
                    }`}
                  >
                    <ArrowUpRight size={16} />
                    Sell
                    {sideFilter === "sell" && (
                      <span className="ml-auto text-xs">✓</span>
                    )}
                  </button>
                </div>
              )}
            </div>

            <select
              value={assetFilter}
              onChange={(event) => setAssetFilter(event.target.value)}
              className="rounded-xl border border-slate-700 bg-[#0b1726] px-3 py-3 text-sm text-slate-200 outline-none transition hover:border-slate-500 focus:border-emerald-500"
            >
              <option value="all">All assets</option>
              {uniqueAssets.map(([id, symbol]) => (
                <option key={id} value={id}>
                  {symbol}
                </option>
              ))}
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

        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#101e30]">
          <div className="flex flex-col justify-between gap-2 border-b border-slate-800 p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-semibold">Executed trades</h2>
              <p className="mt-1 text-xs text-slate-500">
                Most recent trades appear first.
              </p>
            </div>
            <span className="text-xs text-slate-400">
              {filteredTrades.length} records
            </span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-sm text-slate-400">
              Loading trade history...
            </div>
          ) : filteredTrades.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt size={32} className="mx-auto text-slate-600" />
              <h3 className="mt-4 font-semibold">No trades found</h3>
              <p className="mt-2 text-sm text-slate-500">
                No executed trades match the selected filters.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px] text-left text-sm">
                <thead className="bg-[#0b1726] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4">Asset</th>
                    <th className="px-5 py-4">Side</th>
                    <th className="px-5 py-4 text-right">Quantity</th>
                    <th className="px-5 py-4 text-right">Execution price</th>
                    <th className="px-5 py-4 text-right">Fee</th>
                    <th className="px-5 py-4 text-right">Realized P/L</th>
                    <th className="px-5 py-4">Executed at</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-800">
                  {filteredTrades.map((trade) => {
                    const isBuy = trade.side.toLowerCase() === "buy";

                    return (
                      <tr
                        key={trade.id}
                        className="transition hover:bg-slate-800/30"
                      >
                        <td className="px-5 py-4">
                          <div className="font-semibold">
                            {trade.asset_name}
                          </div>
                          <div className="mt-1 text-xs text-slate-500">
                            {trade.symbol}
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
                            {trade.side.toUpperCase()}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums">
                          {trade.quantity.toLocaleString("en-US", {
                            maximumFractionDigits: 8,
                          })}
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums">
                          {money(trade.execution_price)}
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums text-slate-400">
                          {money(trade.fee)}
                        </td>

                        <td
                          className={`px-5 py-4 text-right font-semibold tabular-nums ${
                            trade.realized_pnl >= 0
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {trade.realized_pnl > 0 ? "+" : ""}
                          {money(trade.realized_pnl)}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {new Date(trade.executed_at).toLocaleString()}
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
          LAUNCHPAD · Demo trading records · No live orders are placed from this page
        </footer>
      </div>
    </main>
  );
}