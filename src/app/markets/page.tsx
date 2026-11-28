
"use client";

import {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";

import Link from "next/link";

import {
    ArrowDownRight,
    ArrowUpRight,
    Search,
    TrendingUp,
    Globe2,
    Bitcoin,
    RefreshCw,
    ChevronRight,
    LayoutDashboard,
    Activity,
} from "lucide-react";

type Category = "All" | "Crypto" | "Forex";

type Instrument = {
    name: string;
    symbol: string;
    category: Exclude<Category, "All">;
};

type MarketQuote = {
    price: number;
    change: number | null;
    high: number | null;
    low: number | null;
    volume: string | null;
    source: "Binance" | "Frankfurter" | "TickBase";
    updatedAt: string;
};

type MarketInstrument = Instrument & MarketQuote & {
    isStale: boolean;
    ageMinutes: number;
};

const marketCatalog: Instrument[] = [
    {
        name: "Bitcoin",
        symbol: "BTC/USDT",
        category: "Crypto",
    },
    {
        name: "Ethereum",
        symbol: "ETH/USDT",
        category: "Crypto",
    },
    {
        name: "Solana",
        symbol: "SOL/USDT",
        category: "Crypto",
    },
    {
        name: "BNB",
        symbol: "BNB/USDT",
        category: "Crypto",
    },
    {
        name: "XRP",
        symbol: "XRP/USDT",
        category: "Crypto",
    },
    {
        name: "Euro / US Dollar",
        symbol: "EUR/USD",
        category: "Forex",
    },
    {
        name: "Pound / US Dollar",
        symbol: "GBP/USD",
        category: "Forex",
    },
    {
        name: "US Dollar / Yen",
        symbol: "USD/JPY",
        category: "Forex",
    },
    {
        name: "Gold",
        symbol: "XAU/USD",
        category: "Forex",
    },
];

// Maximum age allowed before a quote is labelled stale.
const STALE_LIMIT_MINUTES: Record<MarketQuote["source"], number> = {
    Binance: 2,
    TickBase: 15,
    Frankfurter: 48 * 60,
};

function getQuoteAge(updatedAt: string): number {
    const timestamp = new Date(updatedAt).getTime();

    if (!Number.isFinite(timestamp)) {
        return Infinity;
    }

    return Math.max(0, (Date.now() - timestamp) / 60000);
}

function isQuoteStale(quote: MarketQuote): boolean {
    const ageMinutes = getQuoteAge(quote.updatedAt);

    return (
        ageMinutes >
        STALE_LIMIT_MINUTES[quote.source]
    );
}

function formatQuoteAge(ageMinutes: number): string {
    if (!Number.isFinite(ageMinutes)) {
        return "Unknown timestamp";
    }

    if (ageMinutes < 1) {
        return "Updated less than a minute ago";
    }

    if (ageMinutes < 60) {
        return `Updated ${Math.floor(ageMinutes)} min ago`;
    }

    const hours = Math.floor(ageMinutes / 60);

    if (hours < 48) {
        return `Updated ${hours} hr ago`;
    }

    return `Updated ${Math.floor(hours / 24)} days ago`;
}

function formatPrice(symbol: string, price: number) {
    const decimals: Record<string, number> = {
        "BTC/USDT": 2,
        "ETH/USDT": 2,
        "SOL/USDT": 2,
        "BNB/USDT": 2,
        "XRP/USDT": 4,
        "EUR/USD": 5,
        "GBP/USD": 5,
        "USD/JPY": 3,
        "XAU/USD": 2,
    };

    return price.toLocaleString("en-US", {
        minimumFractionDigits: decimals[symbol] ?? 2,
        maximumFractionDigits: decimals[symbol] ?? 2,
    });
}

function formatMarketValue(symbol: string, price: number) {
    const formatted = formatPrice(symbol, price);

    if (symbol === "USD/JPY") {
        return `¥${formatted}`;
    }

    return `$${formatted}`;
}

function getProviderLabel(source: MarketQuote["source"]) {
    switch (source) {
        case "Binance":
            return "Binance";
        case "TickBase":
            return "TickBase";
        case "Frankfurter":
            return "Frankfurter";
    }
}

export default function MarketsPage() {
    const isFetchingRef = useRef(false);

    const [category, setCategory] = useState<Category>("All");
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState("name");

    const [marketData, setMarketData] = useState<
        Record<string, MarketQuote>
    >({});

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [lastChecked, setLastChecked] = useState<Date | null>(null);

    // Fetch provider quotes from the server-side API.
    const fetchMarketData = useCallback(
        async (initialLoad = false) => {
            if (isFetchingRef.current) {
                return;
            }

            isFetchingRef.current = true;

            if (initialLoad) {
                setLoading(true);
            } else {
                setRefreshing(true);
            }

            setError("");

            try {
                const response = await fetch(
                    "/api/market-data/live",
                    {
                        cache: "no-store",
                    }
                );

                const result = await response
                    .json()
                    .catch(() => null);

                if (!response.ok) {
                    throw new Error(
                        result?.error ||
                        "Unable to load market data."
                    );
                }

                setMarketData(result.quotes ?? {});

                setLastChecked(new Date());

                setError(result.warning ?? "");
            } catch (err) {
                console.error(
                    "Markets data error:",
                    err
                );

                setError(
                    err instanceof Error
                        ? err.message
                        : "Unable to load market data."
                );
            } finally {
                isFetchingRef.current = false;
                setLoading(false);
                setRefreshing(false);
            }
        },
        []
    );

    // Initial load and automatic refresh every 15 seconds.
    useEffect(() => {
        void fetchMarketData(true);

        const interval = window.setInterval(() => {
            void fetchMarketData(false);
        }, 15000);

        return () => {
            window.clearInterval(interval);
        };
    }, [fetchMarketData]);

    // Attach freshness information to every quote.
    const instruments = useMemo<MarketInstrument[]>(() => {
        return marketCatalog.flatMap((instrument) => {
            const quote = marketData[instrument.symbol];

            if (!quote) {
                return [];
            }

            const ageMinutes = getQuoteAge(
                quote.updatedAt
            );

            return [
                {
                    ...instrument,
                    ...quote,
                    ageMinutes,
                    isStale: isQuoteStale(quote),
                },
            ];
        });
    }, [marketData]);

    const freshInstruments = useMemo(() => {
        return instruments.filter(
            (item) => !item.isStale
        );
    }, [instruments]);

    const freshCryptoCount = useMemo(() => {
        return freshInstruments.filter(
            (item) =>
                item.category === "Crypto" &&
                item.source === "Binance"
        ).length;
    }, [freshInstruments]);

    const staleCount = useMemo(() => {
        return instruments.filter(
            (item) => item.isStale
        ).length;
    }, [instruments]);

    const filtered = useMemo(() => {
        const result = instruments.filter((item) => {
            const matchesCategory =
                category === "All" ||
                item.category === category;

            const matchesSearch =
                `${item.name} ${item.symbol}`
                    .toLowerCase()
                    .includes(search.toLowerCase());

            return matchesCategory && matchesSearch;
        });

        if (sort === "change") {
            result.sort(
                (a, b) =>
                    (b.change ?? -Infinity) -
                    (a.change ?? -Infinity)
            );
        }

        if (sort === "price") {
            result.sort(
                (a, b) => b.price - a.price
            );
        }

        if (sort === "name") {
            result.sort((a, b) =>
                a.name.localeCompare(b.name)
            );
        }

        return result;
    }, [instruments, category, search, sort]);

    return (
        <main className="markets-page">
            <header className="markets-topbar">
                <Link
                    href="/"
                    className="markets-brand"
                >
                    <span className="markets-brand-icon">
                        <Activity size={20} />
                    </span>

                    <span>
                        LAUNCH<span>PAD</span>
                    </span>
                </Link>

                <div className="markets-top-links">
                    <Link
                        href="/"
                        className="markets-home-link"
                    >
                        <LayoutDashboard size={16} />
                        Dashboard
                    </Link>

                    <span className="markets-demo-status">
                        <i />
                        MARKET DATA
                    </span>
                </div>
            </header>

            <div className="markets-content">
                <div className="markets-breadcrumb">
                    <Link href="/">Dashboard</Link>
                    <ChevronRight size={14} />
                    <strong>Markets</strong>
                </div>

                <section className="markets-intro">
                    <div>
                        <div className="markets-eyebrow">
                            <span />
                            MARKET OVERVIEW
                        </div>

                        <h1>Explore markets</h1>

                        <p>
                            Discover crypto, forex and gold
                            instruments in your trading workspace.
                        </p>
                    </div>

                    <div className="markets-intro-badge">
                        <Globe2 size={17} />
                        Global markets
                    </div>
                </section>

                <div className="markets-notice">
                    <RefreshCw
                        size={17}
                        className={
                            refreshing ? "animate-spin" : ""
                        }
                    />

                    <div>
                        <strong>Market data feed</strong>

                        <span>
                            {instruments.length} of{" "}
                            {marketCatalog.length} instruments
                            have provider quotes. Binance supplies
                            cryptocurrency data. TickBase supplies
                            Forex and Gold data.
                        </span>

                        <span>
                            Fresh quotes: {freshInstruments.length} ·
                            Stale quotes: {staleCount}
                        </span>

                        {lastChecked && (
                            <span>
                                Last checked:{" "}
                                {lastChecked.toLocaleTimeString()}
                            </span>
                        )}

                        {loading && (
                            <span>
                                Loading market prices...
                            </span>
                        )}

                        {error && (
                            <span role="alert">
                                Market data notice: {error}
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() =>
                            void fetchMarketData(false)
                        }
                        disabled={refreshing || loading}
                        aria-label="Refresh market prices"
                        style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "8px",
                            padding: "10px 14px",
                            borderRadius: "8px",
                            border: "1px solid rgba(255,255,255,0.15)",
                            background: "rgba(255,255,255,0.06)",
                            color: "inherit",
                            cursor:
                                refreshing || loading
                                    ? "not-allowed"
                                    : "pointer",
                            opacity:
                                refreshing || loading
                                    ? 0.6
                                    : 1,
                            whiteSpace: "nowrap",
                        }}
                    >
                        <RefreshCw
                            size={15}
                            className={
                                refreshing ? "animate-spin" : ""
                            }
                        />

                        {refreshing
                            ? "Refreshing..."
                            : "Refresh prices"}
                    </button>
                </div>

                <section className="markets-summary">
                    <div className="markets-summary-card">
                        <span>Available instruments</span>

                        <strong>
                            {instruments.length
                                .toString()
                                .padStart(2, "0")}
                        </strong>

                        <small>
                            Provider quotes received
                        </small>
                    </div>

                    <div className="markets-summary-card">
                        <span>Fresh quotes</span>

                        <strong>
                            {freshInstruments.length
                                .toString()
                                .padStart(2, "0")}
                        </strong>

                        <small>
                            Within freshness limits
                        </small>
                    </div>

                    <div className="markets-summary-card">
                        <span>Stale quotes</span>

                        <strong>
                            {staleCount
                                .toString()
                                .padStart(2, "0")}
                        </strong>

                        <small>
                            Require provider updates
                        </small>
                    </div>

                    <div className="markets-summary-card">
                        <span>Fresh crypto feeds</span>

                        <strong>
                            {freshCryptoCount
                                .toString()
                                .padStart(2, "0")}
                        </strong>

                        <small>
                            Binance market quotes
                        </small>
                    </div>
                </section>

                <section className="markets-table-panel">
                    <div className="markets-panel-heading">
                        <div>
                            <h2>Market watchlist</h2>

                            <p>
                                Browse instruments and compare
                                provider prices and quote freshness.
                            </p>
                        </div>

                        <div className="markets-table-tools">
                            <label className="markets-search">
                                <Search size={16} />

                                <input
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder="Search asset or symbol"
                                />
                            </label>

                            <select
                                value={sort}
                                onChange={(event) =>
                                    setSort(event.target.value)
                                }
                                aria-label="Sort markets"
                            >
                                <option value="name">
                                    Sort: Name
                                </option>

                                <option value="change">
                                    Sort: 24h change
                                </option>

                                <option value="price">
                                    Sort: Price
                                </option>
                            </select>
                        </div>
                    </div>

                    <div className="markets-tabs">
                        {(
                            ["All", "Crypto", "Forex"] as Category[]
                        ).map((item) => (
                            <button
                                key={item}
                                onClick={() =>
                                    setCategory(item)
                                }
                                className={
                                    category === item
                                        ? "markets-tab active"
                                        : "markets-tab"
                                }
                            >
                                {item === "Crypto" ? (
                                    <Bitcoin size={15} />
                                ) : item === "Forex" ? (
                                    <Globe2 size={15} />
                                ) : (
                                    <Activity size={15} />
                                )}

                                {item}

                                <span>
                                    {item === "All"
                                        ? instruments.length
                                        : instruments.filter(
                                            (market) =>
                                                market.category === item
                                        ).length}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="markets-table-scroll">
                        <table className="markets-data-table">
                            <thead>
                                <tr>
                                    <th>INSTRUMENT</th>
                                    <th>PRICE</th>
                                    <th>24H CHANGE</th>
                                    <th>24H HIGH</th>
                                    <th>24H LOW</th>
                                    <th>VOLUME</th>
                                    <th>TYPE</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filtered.map((item) => (
                                    <tr key={item.symbol}>
                                        <td>
                                            <div className="markets-instrument">
                                                <span
                                                    className={
                                                        item.category === "Crypto"
                                                            ? "instrument-icon crypto-icon"
                                                            : "instrument-icon forex-icon"
                                                    }
                                                >
                                                    {item.category === "Crypto" ? (
                                                        <Bitcoin size={18} />
                                                    ) : (
                                                        <Globe2 size={17} />
                                                    )}
                                                </span>

                                                <span>
                                                    <strong>
                                                        {item.name}
                                                    </strong>

                                                    <small>
                                                        {item.symbol} ·{" "}
                                                        {getProviderLabel(item.source)}
                                                    </small>

                                                    <small
                                                        style={{
                                                            color: item.isStale
                                                                ? "#f59e0b"
                                                                : "#22c55e",
                                                            display: "block",
                                                        }}
                                                    >
                                                        {item.isStale
                                                            ? "STALE · "
                                                            : "FRESH · "}
                                                        {formatQuoteAge(
                                                            item.ageMinutes
                                                        )}
                                                    </small>
                                                </span>
                                            </div>
                                        </td>

                                        <td
                                            className="markets-price"
                                            style={{
                                                opacity: item.isStale
                                                    ? 0.55
                                                    : 1,
                                            }}
                                        >
                                            {formatMarketValue(
                                                item.symbol,
                                                item.price
                                            )}
                                        </td>

                                        <td>
                                            <span
                                                className={
                                                    item.change === null
                                                        ? "markets-change"
                                                        : item.change >= 0
                                                            ? "markets-change up"
                                                            : "markets-change down"
                                                }
                                            >
                                                {item.change === null
                                                    ? "—"
                                                    : (
                                                        item.change >= 0 ? (
                                                            <ArrowUpRight size={14} />
                                                        ) : (
                                                            <ArrowDownRight size={14} />
                                                        )
                                                    )}

                                                {item.change === null
                                                    ? "—"
                                                    : `${item.change > 0 ? "+" : ""}${item.change.toFixed(2)}%`}
                                            </span>
                                        </td>

                                        <td>
                                            {item.high === null
                                                ? "—"
                                                : formatMarketValue(
                                                    item.symbol,
                                                    item.high
                                                )}
                                        </td>

                                        <td>
                                            {item.low === null
                                                ? "—"
                                                : formatMarketValue(
                                                    item.symbol,
                                                    item.low
                                                )}
                                        </td>

                                        <td>
                                            {item.volume === null
                                                ? "—"
                                                : Number(
                                                    item.volume
                                                ).toLocaleString(
                                                    "en-US",
                                                    {
                                                        maximumFractionDigits: 0,
                                                    }
                                                )}
                                        </td>

                                        <td>
                                            <span className="markets-type">
                                                {item.category}
                                            </span>
                                        </td>
                                    </tr>
                                ))}

                                {filtered.length === 0 && (
                                    <tr>
                                        <td
                                            colSpan={7}
                                            className="markets-empty"
                                        >
                                            No instruments match your search.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>

                    <div className="markets-table-footer">
                        <span>
                            Showing {filtered.length} of{" "}
                            {instruments.length} instruments
                        </span>

                        <span>
                            Auto-refresh: 15 seconds · DRY RUN
                        </span>
                    </div>
                </section>

                <section className="markets-info-card">
                    <div className="markets-info-icon">
                        <TrendingUp size={20} />
                    </div>

                    <div>
                        <strong>Market data information</strong>

                        <p>
                            Cryptocurrency quotes come from Binance.
                            Forex and Gold quotes come from TickBase.
                            Quote freshness is calculated from each
                            provider timestamp, not the page refresh
                            interval. TickBase may return delayed or
                            outdated prices. Stale quotes are marked
                            and must not be used for live trading
                            decisions. Missing prices are never
                            replaced with simulated market data.
                        </p>
                    </div>

                    <Link
                        href="/"
                        className="markets-back-link"
                    >
                        Back to dashboard
                        <ChevronRight size={15} />
                    </Link>
                </section>

                <footer className="markets-footer">
                    © 2026 LAUNCHPAD · Market data · Trading involves risk.
                </footer>
            </div>
        </main>
    );
}
