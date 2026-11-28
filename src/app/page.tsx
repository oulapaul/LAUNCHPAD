
"use client";

import { useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AutomationMonitor from "@/components/automation-monitor";
import AutomationHistory from "@/components/automation-history";

import {
  LayoutDashboard,
  Wallet,
  Bot,
  ChartNoAxesCombined,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Settings,
  Bell,
  Search,
  Menu,
  X,
  ShieldCheck,
  TrendingUp,
  ChevronDown,
  Clock3,
  MoreHorizontal,
  Globe2,
  Zap,
  ArrowRightLeft,
  LogOut,
  ClipboardList,
  Receipt,
} from "lucide-react";

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";

type Market = {
  id: string;
  name: string;
  symbol: string;
  price: number;
  change: number;
  category: string;
  initials: string;
  color: string;
};

type Trade = {
  id: string;
  asset_id: string;
  side: string;
  quantity: number;
  execution_price: number;
  realized_pnl: number;
  executed_at: string;
};

type TradingBot = {
  id: string;
  name: string;
  market: string;
  strategy: string;
  status: string;
};

type PerformancePoint = {
  day: string;
  value: number;
  trades: number;
};

type Notification = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};

type NotificationRow = {
  id: string;
  title: string;
  message: string;
  created_at: string;
  read_at: string | null;
};

type LiveQuote = {
  price: number;
  change: number | null;
  source: string;
  updatedAt: string;
};

type LiveMarketResponse = {
  quotes?: Record<string, LiveQuote>;
  warning?: string;
  error?: string;
};

async function withTimeout<T>(
  promise: PromiseLike<T>,
  label: string,
  timeoutMs = 20000
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race([
      Promise.resolve(promise),
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            new Error(
              `${label} timed out after ${timeoutMs / 1000} seconds`
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const navItems = [
  { name: "Overview", icon: LayoutDashboard },
  { name: "Markets", icon: ChartNoAxesCombined },
  { name: "Trading", icon: ArrowRightLeft },
  { name: "Trading Bots", icon: Bot },
  { name: "Portfolio", icon: TrendingUp },
  { name: "Wallet", icon: Wallet },
  { name: "Transactions", icon: Activity },
  { name: "Orders", icon: ClipboardList },
  { name: "Trade History", icon: Receipt },
];

const periods = ["1D", "7D", "1M", "3M", "1Y"];

const money = (value: number, currency = "USD") =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

const numberFormat = (value: number) =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 8,
  }).format(value);

const marketColor = (type: string) => {
  switch (type?.toLowerCase()) {
    case "crypto":
      return "orange";
    case "forex":
      return "blue";
    case "commodity":
      return "yellow";
    default:
      return "purple";
  }
};

const assetInitials = (symbol: string) =>
  symbol.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();

function isActiveBot(status: string) {
  const normalized = status.trim().toLowerCase();
  return normalized === "active" || normalized === "running";
}

function buildPerformanceData(
  trades: Trade[],
  selectedPeriod: string,
  now: number
): PerformancePoint[] {
  const periodDays: Record<string, number> = {
    "1D": 1,
    "7D": 7,
    "1M": 30,
    "3M": 90,
    "1Y": 365,
  };

  const days = periodDays[selectedPeriod] ?? 7;
  const cutoff = now - days * 24 * 60 * 60 * 1000;

  const filtered = trades
    .filter((trade) => {
      const timestamp = new Date(trade.executed_at).getTime();
      return Number.isFinite(timestamp) && timestamp >= cutoff;
    })
    .sort(
      (a, b) =>
        new Date(a.executed_at).getTime() -
        new Date(b.executed_at).getTime()
    );

  if (filtered.length === 0) return [];

  const dailyTotals = new Map<
    string,
    { value: number; trades: number; timestamp: number }
  >();

  filtered.forEach((trade) => {
    const date = new Date(trade.executed_at);

    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);

    const existing = dailyTotals.get(key) ?? {
      value: 0,
      trades: 0,
      timestamp: date.getTime(),
    };

    existing.value += Number(trade.realized_pnl || 0);
    existing.trades += 1;

    dailyTotals.set(key, existing);
  });

  let cumulative = 0;

  return Array.from(dailyTotals.entries())
    .sort((a, b) => a[1].timestamp - b[1].timestamp)
    .map(([day, data]) => {
      cumulative += data.value;

      return {
        day,
        value: Number(cumulative.toFixed(2)),
        trades: data.trades,
      };
    });
}

export default function Home() {
  const [active, setActive] = useState("Overview");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [period, setPeriod] = useState("7D");
  const [search, setSearch] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);

  const [profileName, setProfileName] = useState("Loading...");
  const [profileEmail, setProfileEmail] = useState("");
  const [accountName, setAccountName] = useState("Loading...");

  const [balance, setBalance] = useState(0);
  const [currency, setCurrency] = useState("USD");
  const [positionsCount, setPositionsCount] = useState(0);
  const [cryptoPositions, setCryptoPositions] = useState(0);
  const [forexPositions, setForexPositions] = useState(0);
  const [todayPnl, setTodayPnl] = useState(0);

  const [markets, setMarkets] = useState<Market[]>([]);
  const [recentTrades, setRecentTrades] = useState<Trade[]>([]);
  const [performanceTrades, setPerformanceTrades] = useState<Trade[]>([]);
  const [assetNames, setAssetNames] = useState<Record<string, string>>({});

  const [tradingBots, setTradingBots] = useState<TradingBot[]>([]);
  const [botsError, setBotsError] = useState("");

  const [loadingData, setLoadingData] = useState(true);
  const [isMounted, setIsMounted] = useState(false);
  const [greeting, setGreeting] = useState("Good evening");

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  const [performanceNow, setPerformanceNow] = useState<number | null>(null);

  useEffect(() => {
    setPerformanceNow(Date.now());
  }, []);

  useEffect(() => {
    const updateGreeting = () => {
      const hourText = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Africa/Nairobi",
        hour: "2-digit",
        hourCycle: "h23",
      }).format(new Date());

      const hour = Number(hourText);

      if (hour >= 5 && hour < 12) {
        setGreeting("Good morning");
      } else if (hour >= 12 && hour < 17) {
        setGreeting("Good afternoon");
      } else {
        setGreeting("Good evening");
      }
    };

    updateGreeting();

    const interval = window.setInterval(updateGreeting, 60000);

    return () => window.clearInterval(interval);
  }, []);

  // NOTIFICATIONS AND SUPABASE REALTIME
  useEffect(() => {
    let activeRequest = true;
    const supabase = createClient();

    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function loadNotifications() {
      try {
        const {
          data: { session },
          error: authError,
        } = await withTimeout(
          supabase.auth.getSession(),
          "Notification authentication"
        );

        const user = session?.user ?? null;

        if (!activeRequest) return;

        if (authError || !user) {
          if (authError) {
            console.error(
              "Notification authentication error:",
              authError.message
            );
          }
          return;
        }

        const notificationChannel = supabase
          .channel(`dashboard-notifications-${user.id}`)
          .on(
            "postgres_changes",
            {
              event: "*",
              schema: "public",
              table: "notifications",
              filter: `user_id=eq.${user.id}`,
            },
            (payload) => {
              if (!activeRequest) return;

              if (payload.eventType === "INSERT") {
                const row = payload.new as NotificationRow;

                setNotifications((current) => {
                  if (current.some((item) => item.id === row.id)) {
                    return current;
                  }

                  return [
                    {
                      id: row.id,
                      title: row.title,
                      message: row.message,
                      createdAt: row.created_at,
                      readAt: row.read_at,
                    },
                    ...current,
                  ].slice(0, 50);
                });
              }

              if (payload.eventType === "UPDATE") {
                const row = payload.new as NotificationRow;

                setNotifications((current) =>
                  current.map((item) =>
                    item.id === row.id
                      ? {
                          ...item,
                          title: row.title,
                          message: row.message,
                          createdAt: row.created_at,
                          readAt: row.read_at,
                        }
                      : item
                  )
                );
              }

              if (payload.eventType === "DELETE") {
                const row = payload.old as { id?: string };

                if (row.id) {
                  setNotifications((current) =>
                    current.filter((item) => item.id !== row.id)
                  );
                }
              }
            }
          );

        channel = notificationChannel;

        notificationChannel.subscribe((status) => {
          if (!activeRequest) return;

          if (status === "SUBSCRIBED") {
            console.log("Dashboard notifications realtime connected.");
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT"
          ) {
            console.error(
              "Dashboard notifications realtime status:",
              status
            );
          }
        });

        const { data, error } = await withTimeout(
          supabase
            .from("notifications")
            .select("id, title, message, created_at, read_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(50),
          "Notifications query"
        );

        if (!activeRequest) return;

        if (error) {
          console.error("Notifications loading error:", error.message);
          return;
        }

        const loaded: Notification[] = (data || []).map((item) => ({
          id: item.id,
          title: item.title,
          message: item.message,
          createdAt: item.created_at,
          readAt: item.read_at,
        }));

        setNotifications((current) => {
          const realtimeOnly = current.filter(
            (item) => !loaded.some((loadedItem) => loadedItem.id === item.id)
          );

          return [...realtimeOnly, ...loaded]
            .filter(
              (item, index, all) =>
                all.findIndex((candidate) => candidate.id === item.id) ===
                index
            )
            .slice(0, 50);
        });
      } catch (error) {
        if (activeRequest) {
          console.error("Notifications loading failed:", error);
        }
      }
    }

    void loadNotifications();

    return () => {
      activeRequest = false;

      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };
  }, []);

  const unreadNotificationCount = notifications.filter(
    (notification) => !notification.readAt
  ).length;

  async function markAllNotificationsRead() {
    const unreadIds = notifications
      .filter((notification) => !notification.readAt)
      .map((notification) => notification.id);

    if (unreadIds.length === 0) return;

    const readAt = new Date().toISOString();
    const supabase = createClient();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .in("id", unreadIds);

    if (error) {
      console.error("Mark all notifications read error:", error.message);
      return;
    }

    setNotifications((current) =>
      current.map((item) =>
        unreadIds.includes(item.id) ? { ...item, readAt } : item
      )
    );
  }

  async function markNotificationRead(notificationId: string) {
    const notification = notifications.find(
      (item) => item.id === notificationId
    );

    if (!notification || notification.readAt) return;

    const readAt = new Date().toISOString();
    const supabase = createClient();

    const { error } = await supabase
      .from("notifications")
      .update({ read_at: readAt })
      .eq("id", notificationId);

    if (error) {
      console.error("Mark notification read error:", error.message);
      return;
    }

    setNotifications((current) =>
      current.map((item) =>
        item.id === notificationId ? { ...item, readAt } : item
      )
    );
  }

  async function clearAllNotifications() {
    const notificationIds = notifications.map((item) => item.id);

    if (notificationIds.length === 0) return;

    const supabase = createClient();

    const { error } = await supabase
      .from("notifications")
      .delete()
      .in("id", notificationIds);

    if (error) {
      console.error("Clear notifications error:", error.message);
      return;
    }

    setNotifications([]);
  }

  // LOAD DASHBOARD DATA
  useEffect(() => {
    let activeRequest = true;

    setIsMounted(true);

    async function loadDashboard() {
      const supabase = createClient();

      try {
        const {
          data: { session },
          error: authError,
        } = await withTimeout(
          supabase.auth.getSession(),
          "Dashboard authentication"
        );

        const user = session?.user ?? null;

        if (!activeRequest) return;

        if (authError || !user) {
          window.location.replace("/login");
          return;
        }

        const [
          profileResult,
          accountResult,
          assetsResult,
          botsResult,
        ] = await withTimeout(
          Promise.all([
            supabase
              .from("profiles")
              .select("full_name, email")
              .eq("id", user.id)
              .maybeSingle(),

            supabase
              .from("accounts")
              .select("id, account_name, balance, base_currency")
              .eq("user_id", user.id)
              .eq("account_type", "demo")
              .maybeSingle(),

            supabase
              .from("assets")
              .select("id, symbol, name, asset_type")
              .eq("is_active", true),

            supabase
              .from("trading_bots")
              .select("id, user_id, name, market, strategy, status")
              .eq("user_id", user.id)
              .order("name", { ascending: true }),
          ]),
          "Dashboard database queries"
        );

        if (!activeRequest) return;

        if (profileResult.error) {
          console.error("Profile error:", profileResult.error.message);
        }

        if (accountResult.error) {
          console.error("Account error:", accountResult.error.message);
        }

        if (assetsResult.error) {
          console.error("Assets error:", assetsResult.error.message);
        }

        if (botsResult.error) {
          console.error("Trading bots error:", botsResult.error.message);
          setBotsError(botsResult.error.message);
          setTradingBots([]);
        } else {
          setBotsError("");
          setTradingBots(
            (botsResult.data || []).map((bot) => ({
              id: bot.id,
              name: bot.name || "Unnamed bot",
              market: bot.market || "Market not specified",
              strategy: bot.strategy || "Strategy not specified",
              status: bot.status || "Unknown",
            }))
          );
        }

        const fullName =
          profileResult.data?.full_name ||
          user.user_metadata?.full_name ||
          user.email?.split("@")[0] ||
          "User";

        setProfileName(fullName);
        setProfileEmail(profileResult.data?.email || user.email || "");

        const account = accountResult.data;

        if (account) {
          setAccountName(account.account_name || "Demo Account");
          setBalance(Number(account.balance ?? 0));
          setCurrency(account.base_currency || "USD");
        } else {
          setAccountName("Demo Account not found");
          setBalance(0);
        }

        const assets = assetsResult.data || [];
        const names: Record<string, string> = {};
        const types: Record<string, string> = {};

        assets.forEach((asset) => {
          names[asset.id] = asset.name;
          types[asset.id] = asset.asset_type;
        });

        setAssetNames(names);

        // MARKET PRICES — LIVE PROVIDER DATA WITH SUPABASE FALLBACK
        const { data: priceRows, error: pricesError } = await withTimeout(
          supabase
            .from("market_prices")
            .select("asset_id, price, change_24h, updated_at"),
          "Market prices query"
        );

        if (pricesError) {
          console.error("Market prices error:", pricesError.message);
        }

        let liveQuotes: Record<string, LiveQuote> = {};

        try {
          const liveResponse = await fetch("/api/market-data/live", {
            cache: "no-store",
          });

          if (!liveResponse.ok) {
            throw new Error(
              `Live market request failed: HTTP ${liveResponse.status}`
            );
          }

          const liveData =
            (await liveResponse.json()) as LiveMarketResponse;

          liveQuotes = liveData.quotes || {};

          if (liveData.warning) {
            console.warn("Live market data warning:", liveData.warning);
          }
        } catch (liveError) {
          console.warn(
            "Live market data unavailable. Using database fallback:",
            liveError
          );
        }

        const priceByAssetId = new Map(
          (priceRows || []).map((row) => [row.asset_id, row])
        );

        const loadedMarkets: Market[] = assets.flatMap((asset): Market[] => {
          const databaseRow = priceByAssetId.get(asset.id);

          const symbol = asset.symbol.toUpperCase();
          const liveQuote = liveQuotes[symbol];

          const livePrice = Number(liveQuote?.price);
          const databasePrice = Number(databaseRow?.price);

          const hasLivePrice =
            Number.isFinite(livePrice) && livePrice > 0;

          const hasDatabasePrice =
            Number.isFinite(databasePrice) && databasePrice > 0;

          if (!hasLivePrice && !hasDatabasePrice) {
            return [];
          }

          const liveChange = Number(liveQuote?.change);
          const databaseChange = Number(databaseRow?.change_24h ?? 0);

          const change =
            liveQuote?.change !== null &&
            liveQuote?.change !== undefined &&
            Number.isFinite(liveChange)
              ? liveChange
              : Number.isFinite(databaseChange)
                ? databaseChange
                : 0;

          return [
            {
              id: asset.id,
              name: asset.name,
              symbol: asset.symbol,
              price: hasLivePrice ? livePrice : databasePrice,
              change,
              category: asset.asset_type,
              initials: assetInitials(asset.symbol),
              color: marketColor(asset.asset_type),
            },
          ];
        });

        if (!activeRequest) return;

        setMarkets(loadedMarkets);

        // ACCOUNT POSITIONS AND TRADES
        if (account?.id) {
          const [
            positionsResult,
            tradesResult,
            todayTradesResult,
          ] = await withTimeout(
            Promise.all([
              supabase
                .from("positions")
                .select("id, asset_id, side, quantity, entry_price")
                .eq("account_id", account.id)
                .eq("status", "open"),

              supabase
                .from("trades")
                .select(
                  "id, asset_id, side, quantity, execution_price, realized_pnl, executed_at"
                )
                .eq("account_id", account.id)
                .order("executed_at", { ascending: false })
                .limit(100),

              supabase
                .from("trades")
                .select("realized_pnl")
                .eq("account_id", account.id)
                .gte(
                  "executed_at",
                  new Date(
                    new Date().setHours(0, 0, 0, 0)
                  ).toISOString()
                ),
            ]),
            "Positions and trades queries"
          );

          if (!activeRequest) return;

          if (positionsResult.error) {
            console.error("Positions error:", positionsResult.error.message);
          }

          if (tradesResult.error) {
            console.error("Trades error:", tradesResult.error.message);
          }

          if (todayTradesResult.error) {
            console.error(
              "Today's trades error:",
              todayTradesResult.error.message
            );
          }

          const positions = positionsResult.data || [];
          const loadedTrades = (tradesResult.data || []) as Trade[];

          setPositionsCount(positions.length);

          setCryptoPositions(
            positions.filter(
              (position) =>
                types[position.asset_id]?.toLowerCase() === "crypto"
            ).length
          );

          setForexPositions(
            positions.filter(
              (position) =>
                types[position.asset_id]?.toLowerCase() === "forex"
            ).length
          );

          setRecentTrades(loadedTrades.slice(0, 5));
          setPerformanceTrades(loadedTrades);

          const pnl = (todayTradesResult.data || []).reduce(
            (total, trade) => total + Number(trade.realized_pnl || 0),
            0
          );

          setTodayPnl(pnl);
        } else {
          setPositionsCount(0);
          setCryptoPositions(0);
          setForexPositions(0);
          setRecentTrades([]);
          setPerformanceTrades([]);
          setTodayPnl(0);
        }
      } catch (error) {
        console.error("Dashboard loading error:", error);
      } finally {
        if (activeRequest) {
          setLoadingData(false);
        }
      }
    }

    void loadDashboard();

    return () => {
      activeRequest = false;
    };
  }, []);

  const displayedProfileName = isMounted ? profileName : "Loading...";
  const displayedProfileEmail = isMounted ? profileEmail : "";
  const displayedAccountName = isMounted ? accountName : "Loading...";

  const profileInitials = useMemo(() => {
    if (!isMounted) return "U";

    return (
      profileName
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join("") || "U"
    );
  }, [profileName, isMounted]);

  const filteredMarkets = useMemo(() => {
    const query = search.trim().toLowerCase();

    return markets.filter((market) =>
      `${market.name} ${market.symbol} ${market.category}`
        .toLowerCase()
        .includes(query)
    );
  }, [markets, search]);

  const activeBotsCount = tradingBots.filter((bot) =>
    isActiveBot(bot.status)
  ).length;

  const performanceData = useMemo(
    () =>
      performanceNow === null
        ? []
        : buildPerformanceData(
            performanceTrades,
            period,
            performanceNow
          ),
    [performanceTrades, period, performanceNow]
  );

  const periodPnl =
    performanceData.length > 0
      ? performanceData[performanceData.length - 1].value
      : 0;

  function navigateTo(section: string) {
    setMobileMenu(false);

    const routes: Record<string, string> = {
      Overview: "/",
      Markets: "/markets",
      Trading: "/trading",
      "Trading Bots": "/bots",
      Portfolio: "/portfolio",
      Wallet: "/wallet",
      Transactions: "/transactions",
      Orders: "/orders",
      "Trade History": "/history",
      Analytics: "/analytics",
      Settings: "/settings",
    };

    const destination = routes[section];

    if (!destination) {
      console.warn(`No route configured for: ${section}`);
      return;
    }

    window.location.assign(destination);
  }

  async function handleLogout() {
    if (loggingOut) return;

    setLoggingOut(true);

    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signOut();

      if (error) {
        console.error("Logout error:", error.message);
        alert("Logout failed: " + error.message);
        setLoggingOut(false);
        return;
      }

      window.location.assign("/login");
    } catch (error) {
      console.error("Logout error:", error);
      alert("Unable to log out. Please try again.");
      setLoggingOut(false);
    }
  }

  return (
    <main className="app-shell">
      {mobileMenu && (
        <button
          aria-label="Close navigation"
          className="sidebar-backdrop"
          onClick={() => setMobileMenu(false)}
        />
      )}

      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Activity size={22} />
          </div>

          <div>
            <span className="brand-name">
              LAUNCH<span>PAD</span>
            </span>
            <span className="brand-caption">FINANCIAL INTELLIGENCE</span>
          </div>

          <button
            className="mobile-close"
            onClick={() => setMobileMenu(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="workspace-label">WORKSPACE</div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;

            return (
              <button
                key={item.name}
                onClick={() => navigateTo(item.name)}
                className={`nav-link ${
                  active === item.name ? "nav-active" : ""
                }`}
              >
                <Icon size={19} strokeWidth={1.8} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </nav>

        <div className="workspace-label settings-label">PREFERENCES</div>

        <button
          className={`nav-link ${
            active === "Settings" ? "nav-active" : ""
          }`}
          onClick={() => navigateTo("Settings")}
        >
          <Settings size={19} strokeWidth={1.8} />
          <span>Settings</span>
        </button>

        <div className="sidebar-bottom">
          <div className="protection-card">
            <div className="protection-icon">
              <ShieldCheck size={19} />
            </div>

            <div className="protection-title">Demo environment</div>

            <p>
              Practice safely. No real funds or live orders are connected.
            </p>

            <span className="protection-status">
              <span /> PAPER TRADING ACTIVE
            </span>
          </div>

          <div className="profile-row">
            <div className="avatar">{profileInitials}</div>

            <div className="profile-info">
              <strong title={displayedProfileName}>
                {displayedProfileName}
              </strong>
              <span title={displayedProfileEmail}>
                {displayedProfileEmail}
              </span>
              <span title={displayedAccountName}>
                {displayedAccountName}
              </span>
            </div>

            <MoreHorizontal size={20} className="muted-icon" />
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut}
            className="logout-button"
          >
            <LogOut size={18} />
            <span>{loggingOut ? "Logging out..." : "Log Out"}</span>
          </button>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="mobile-menu"
              onClick={() => setMobileMenu(true)}
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>

            <div className="breadcrumb">
              Workspace <span>/</span> <strong>{active}</strong>
            </div>
          </div>

          <div className="topbar-actions">
            <div className="market-status">
              <span /> Markets are in demo mode
            </div>

            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="icon-button"
                aria-label={`Notifications${
                  unreadNotificationCount > 0
                    ? `, ${unreadNotificationCount} unread`
                    : ""
                }`}
                title="Notifications"
                aria-expanded={notificationsOpen}
                aria-haspopup="dialog"
                onClick={() =>
                  setNotificationsOpen((open) => !open)
                }
              >
                <Bell size={19} />

                {unreadNotificationCount > 0 && (
                  <span
                    style={{
                      position: "absolute",
                      top: "-5px",
                      right: "-5px",
                      minWidth: "17px",
                      height: "17px",
                      borderRadius: "999px",
                      background: "#ef4444",
                      color: "#ffffff",
                      fontSize: "10px",
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "0 4px",
                      boxSizing: "border-box",
                    }}
                  >
                    {unreadNotificationCount > 99
                      ? "99+"
                      : unreadNotificationCount}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div
                  role="dialog"
                  aria-label="Notifications"
                  style={{
                    position: "absolute",
                    top: "calc(100% + 12px)",
                    right: 0,
                    width: "350px",
                    maxWidth: "min(350px, calc(100vw - 32px))",
                    maxHeight: "min(460px, calc(100vh - 110px))",
                    overflowY: "auto",
                    zIndex: 1000,
                    background: "#111827",
                    border: "1px solid #374151",
                    borderRadius: "12px",
                    padding: "16px",
                    boxShadow: "0 15px 40px rgba(0,0,0,0.35)",
                    color: "#ffffff",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "12px",
                      marginBottom: "14px",
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: "15px" }}>
                        Notifications
                      </strong>
                      <div
                        style={{
                          color: "#9ca3af",
                          fontSize: "11px",
                          marginTop: "3px",
                        }}
                      >
                        {unreadNotificationCount} unread
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setNotificationsOpen(false)}
                      aria-label="Close notifications"
                      style={{
                        background: "transparent",
                        border: 0,
                        color: "#9ca3af",
                        cursor: "pointer",
                        padding: "5px",
                      }}
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "10px",
                      marginBottom: "12px",
                    }}
                  >
                    <button
                      type="button"
                      onClick={markAllNotificationsRead}
                      disabled={unreadNotificationCount === 0}
                      style={{
                        background: "transparent",
                        border: 0,
                        color:
                          unreadNotificationCount === 0
                            ? "#6b7280"
                            : "#60a5fa",
                        cursor:
                          unreadNotificationCount === 0
                            ? "default"
                            : "pointer",
                        fontSize: "12px",
                        padding: 0,
                      }}
                    >
                      Mark all as read
                    </button>

                    <button
                      type="button"
                      onClick={clearAllNotifications}
                      disabled={notifications.length === 0}
                      style={{
                        background: "transparent",
                        border: 0,
                        color:
                          notifications.length === 0
                            ? "#6b7280"
                            : "#f87171",
                        cursor:
                          notifications.length === 0
                            ? "default"
                            : "pointer",
                        fontSize: "12px",
                        padding: 0,
                      }}
                    >
                      Clear all
                    </button>
                  </div>

                  {notifications.length === 0 ? (
                    <div
                      style={{
                        padding: "25px 8px",
                        textAlign: "center",
                        color: "#9ca3af",
                        fontSize: "13px",
                      }}
                    >
                      You are all caught up. No notifications.
                    </div>
                  ) : (
                    <div>
                      {notifications.map((notification) => {
                        const isRead = Boolean(notification.readAt);

                        return (
                          <button
                            key={notification.id}
                            type="button"
                            onClick={() =>
                              markNotificationRead(notification.id)
                            }
                            aria-label={`${notification.title}${
                              isRead ? ", read" : ", unread"
                            }`}
                            style={{
                              display: "block",
                              width: "100%",
                              textAlign: "left",
                              padding: "12px 10px",
                              marginBottom: "7px",
                              border: "1px solid #374151",
                              borderRadius: "8px",
                              background: isRead ? "#111827" : "#1f2937",
                              color: "#ffffff",
                              cursor: "pointer",
                              opacity: isRead ? 0.72 : 1,
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                                gap: "8px",
                              }}
                            >
                              <strong style={{ fontSize: "13px" }}>
                                {notification.title}
                              </strong>

                              {!isRead && (
                                <span
                                  aria-hidden="true"
                                  style={{
                                    width: "7px",
                                    height: "7px",
                                    borderRadius: "50%",
                                    background: "#3b82f6",
                                    flexShrink: 0,
                                    marginTop: "5px",
                                  }}
                                />
                              )}
                            </div>

                            <p
                              style={{
                                fontSize: "12px",
                                color: "#9ca3af",
                                margin: "6px 0",
                                lineHeight: 1.5,
                              }}
                            >
                              {notification.message}
                            </p>

                            <small
                              style={{
                                color: "#6b7280",
                                fontSize: "10px",
                              }}
                            >
                              {notification.createdAt
                                ? new Date(
                                    notification.createdAt
                                  ).toLocaleString()
                                : "System notification"}
                            </small>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="top-avatar">{profileInitials}</div>
          </div>
        </header>

        <div className="page-content">
          <div className="welcome-row welcome-hero">
            <div>
              <div className="eyebrow">
                <span className="eyebrow-line" />
                YOUR FINANCIAL COMMAND CENTER
              </div>

              <h1>
                {active === "Overview"
                  ? isMounted && profileName && profileName !== "Loading..."
                    ? `${greeting}, ${profileName.trim().split(/\s+/)[0]}!`
                    : greeting
                  : active}
              </h1>

              <p className="welcome-subtitle">
                {active === "Overview"
                  ? "Here's what's happening with your trading workspace."
                  : `Explore your ${active.toLowerCase()} workspace.`}
              </p>
            </div>

            <div className="welcome-actions">
              <span className="demo-pill">
                <span /> DEMO MODE
              </span>

              <button className="date-button">
                <Clock3 size={15} />
                This week
                <ChevronDown size={15} />
              </button>
            </div>
          </div>

          {/* DATABASE SUMMARY */}
          <section className="stats-grid">
            <div className="stat-card">
              <div className="stat-top">
                <span>Demo account balance</span>
                <div className="stat-icon green">
                  <Wallet size={18} />
                </div>
              </div>

              <div className="stat-value">
                {loadingData ? "Loading..." : money(balance, currency)}
              </div>

              <div className="stat-foot">
                <span className="neutral-text">
                  Supabase demo account
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Today's demo P/L</span>
                <div className="stat-icon blue">
                  <ChartNoAxesCombined size={18} />
                </div>
              </div>

              <div
                className={`stat-value ${
                  todayPnl >= 0 ? "positive-text" : ""
                }`}
              >
                {loadingData
                  ? "Loading..."
                  : `${todayPnl > 0 ? "+" : ""}${money(
                      todayPnl,
                      currency
                    )}`}
              </div>

              <div className="stat-foot">
                <span
                  className={
                    todayPnl >= 0 ? "positive" : "change-down"
                  }
                >
                  {todayPnl >= 0 ? (
                    <ArrowUpRight size={14} />
                  ) : (
                    <ArrowDownRight size={14} />
                  )}
                  Realized P/L
                </span>
                <span>today</span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Open positions</span>
                <div className="stat-icon violet">
                  <Activity size={18} />
                </div>
              </div>

              <div className="stat-value">
                {loadingData
                  ? "..."
                  : String(positionsCount).padStart(2, "0")}
              </div>

              <div className="stat-foot">
                <span className="neutral-text">
                  {cryptoPositions} crypto · {forexPositions} forex
                </span>
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-top">
                <span>Active trading bots</span>
                <div className="stat-icon amber">
                  <Bot size={18} />
                </div>
              </div>

              <div className="stat-value">
                {loadingData
                  ? "..."
                  : String(activeBotsCount).padStart(2, "0")}
              </div>

              <div className="stat-foot">
                <span className="neutral-text">
                  {loadingData
                    ? "Loading bots..."
                    : `${tradingBots.length} total bots registered`}
                </span>
              </div>
            </div>
          </section>

          <section className="content-grid">
            <div className="panel performance-panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-title">
                    Realized trading performance
                  </div>
                  <div className="panel-description">
                    Cumulative realized P/L from recorded demo trades
                  </div>
                </div>

                <button
                  className="more-button"
                  aria-label="More chart options"
                >
                  <MoreHorizontal size={21} />
                </button>
              </div>

              <div className="chart-summary">
                <strong
                  className={
                    periodPnl >= 0 ? "positive-text" : "change-down"
                  }
                >
                  {performanceData.length > 0
                    ? `${periodPnl > 0 ? "+" : ""}${money(
                        periodPnl,
                        currency
                      )}`
                    : money(0, currency)}
                </strong>

                <span className="neutral-text">
                  {performanceData.length > 0
                    ? "Net realized P/L for selected period"
                    : "No recorded trades in this period"}
                </span>
              </div>

              <div className="chart-periods">
                {periods.map((item) => (
                  <button
                    key={item}
                    onClick={() => setPeriod(item)}
                    className={period === item ? "period-active" : ""}
                  >
                    {item}
                  </button>
                ))}
              </div>

              <div className="chart-wrap">
                {isMounted &&
                  performanceNow !== null &&
                  performanceData.length > 0 && (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={performanceData}
                        margin={{
                          top: 12,
                          right: 8,
                          left: -25,
                          bottom: 0,
                        }}
                      >
                        <defs>
                          <linearGradient
                            id="launchpadGradient"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#18c995"
                              stopOpacity={0.25}
                            />
                            <stop
                              offset="95%"
                              stopColor="#18c995"
                              stopOpacity={0}
                            />
                          </linearGradient>
                        </defs>

                        <CartesianGrid
                          stroke="#203047"
                          strokeDasharray="3 5"
                          vertical={false}
                        />

                        <XAxis
                          dataKey="day"
                          axisLine={false}
                          tickLine={false}
                          tick={{
                            fill: "#8190a5",
                            fontSize: 10,
                          }}
                          dy={10}
                          tickFormatter={(value) =>
                            new Date(
                              `${value}T12:00:00`
                            ).toLocaleDateString("en-GB", {
                              day: "2-digit",
                              month: "short",
                            })
                          }
                        />

                        <YAxis hide domain={["auto", "auto"]} />

                        <Tooltip
                          contentStyle={{
                            background: "#111f32",
                            border: "1px solid #293a50",
                            borderRadius: 12,
                            color: "#fff",
                          }}
                          labelStyle={{ color: "#a5b4c7" }}
                          formatter={(value) => [
                            money(Number(value), currency),
                            "Cumulative realized P/L",
                          ]}
                        />

                        <Area
                          type="monotone"
                          dataKey="value"
                          stroke="#18c995"
                          strokeWidth={2.5}
                          fill="url(#launchpadGradient)"
                          activeDot={{
                            r: 5,
                            fill: "#18c995",
                            stroke: "#0d1a2b",
                            strokeWidth: 3,
                          }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}

                {isMounted &&
                  performanceNow !== null &&
                  performanceData.length === 0 && (
                    <div className="empty-state">
                      No recorded demo trades for this period. Performance
                      data will appear here when trades are recorded.
                    </div>
                  )}
              </div>

              <div className="chart-note">
                <span />
                Based on recorded demo trades · Selected period: {period}
              </div>
            </div>

            <div className="panel actions-panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-title">Quick actions</div>
                  <div className="panel-description">
                    Shortcuts for your workspace
                  </div>
                </div>

                <div className="quick-icon">
                  <Zap size={18} />
                </div>
              </div>

              <button
                className="action-primary"
                onClick={() => navigateTo("Trading")}
              >
                <ArrowUpRight size={18} />
                Open trading workspace
                <ArrowUpRight size={16} className="action-end" />
              </button>

              <button
                className="action-secondary"
                onClick={() => navigateTo("Markets")}
              >
                <Globe2 size={18} />
                Explore markets
                <ArrowUpRight size={16} className="action-end" />
              </button>

              <button
                className="action-secondary"
                onClick={() => navigateTo("Trading Bots")}
              >
                <Bot size={18} />
                Manage trading bots
                <ArrowUpRight size={16} className="action-end" />
              </button>

              <div className="action-disclaimer">
                <ShieldCheck size={16} />
                Demo interface only. These shortcuts do not place orders or
                move funds.
              </div>
            </div>
          </section>

          {/* AUTOMATION MONITOR */}
          <AutomationMonitor />

          {/* AUTOMATION HISTORY */}
          <AutomationHistory />

          {/* MARKET WATCH */}
          <section className="panel markets-panel">
            <div className="panel-heading markets-heading">
              <div>
                <div className="panel-title">Market watch</div>
                <div className="panel-description">
                  Live provider prices where available, with database fallback
                </div>
              </div>

              <div className="market-tools">
                <div className="search-box">
                  <Search size={15} />

                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search markets..."
                    aria-label="Search markets"
                  />
                </div>

                <button
                  className="view-all"
                  onClick={() => navigateTo("Markets")}
                >
                  View all <ArrowUpRight size={15} />
                </button>
              </div>
            </div>

            <div className="table-scroll">
              <table className="market-table">
                <thead>
                  <tr>
                    <th>ASSET</th>
                    <th>MARKET</th>
                    <th>PRICE</th>
                    <th>24H CHANGE</th>
                    <th>TYPE</th>
                    <th />
                  </tr>
                </thead>

                <tbody>
                  {filteredMarkets.map((market) => (
                    <tr key={market.id}>
                      <td>
                        <div className="asset-cell">
                          <div className={`asset-symbol ${market.color}`}>
                            {market.initials}
                          </div>
                          <strong>{market.name}</strong>
                        </div>
                      </td>

                      <td className="symbol-cell">{market.symbol}</td>
                      <td className="price-cell">
                        {numberFormat(market.price)}
                      </td>

                      <td>
                        <span
                          className={`change-pill ${
                            market.change >= 0
                              ? "change-up"
                              : "change-down"
                          }`}
                        >
                          {market.change >= 0 ? (
                            <ArrowUpRight size={13} />
                          ) : (
                            <ArrowDownRight size={13} />
                          )}
                          {market.change > 0 ? "+" : ""}
                          {market.change.toFixed(2)}%
                        </span>
                      </td>

                      <td>
                        <span className="type-label">
                          {market.category}
                        </span>
                      </td>

                      <td>
                        <button
                          className="row-action"
                          onClick={() => navigateTo("Trading")}
                          aria-label={`Open ${market.name} trading`}
                        >
                          <ArrowUpRight size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}

                  {!loadingData && filteredMarkets.length === 0 && (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        No market records found. Add assets and market prices
                        in Supabase to display them here.
                      </td>
                    </tr>
                  )}

                  {loadingData && (
                    <tr>
                      <td colSpan={6} className="empty-state">
                        Loading market data...
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="table-footer">
              <span>
                Showing {filteredMarkets.length} instruments
              </span>
              <span>
                Live provider quotes where available · Demo environment
              </span>
            </div>
          </section>

          {/* TRADING BOTS AND RECENT TRADES */}
          <section className="bottom-grid">
            <div className="panel bot-panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-title">Trading bots</div>
                  <div className="panel-description">
                    Your registered automated strategies
                  </div>
                </div>

                <button
                  className="text-link"
                  onClick={() => navigateTo("Trading Bots")}
                >
                  Manage <ArrowUpRight size={14} />
                </button>
              </div>

              {loadingData ? (
                <div className="empty-state">
                  Loading trading bots...
                </div>
              ) : botsError ? (
                <div className="empty-state">
                  Unable to load trading bots. Check the browser console and
                  Supabase permissions.
                </div>
              ) : tradingBots.length === 0 ? (
                <div className="empty-state">
                  No trading bots found for this account. Create a bot in the
                  Trading Bots workspace.
                </div>
              ) : (
                <div className="bot-list">
                  {tradingBots.slice(0, 5).map((bot) => (
                    <div className="activity-row" key={bot.id}>
                      <div className="activity-icon buy">
                        <Bot size={17} />
                      </div>

                      <div className="activity-info">
                        <strong>{bot.name}</strong>
                        <span>
                          {bot.market} · {bot.strategy}
                        </span>
                      </div>

                      <span
                        className={`type-label ${
                          isActiveBot(bot.status) ? "change-up" : ""
                        }`}
                      >
                        {bot.status}
                      </span>
                    </div>
                  ))}

                  {tradingBots.length > 5 && (
                    <div className="empty-state">
                      Showing 5 of {tradingBots.length} bots.
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="panel activity-panel">
              <div className="panel-heading">
                <div>
                  <div className="panel-title">Recent activity</div>
                  <div className="panel-description">
                    Latest demo account trades
                  </div>
                </div>

                <button
                  className="text-link"
                  onClick={() => navigateTo("Trade History")}
                >
                  History <ArrowUpRight size={14} />
                </button>
              </div>

              {recentTrades.map((trade) => {
                const tradeValue =
                  Number(trade.quantity) *
                  Number(trade.execution_price);

                const isBuy = trade.side.toLowerCase() === "buy";

                return (
                  <div className="activity-row" key={trade.id}>
                    <div
                      className={`activity-icon ${
                        isBuy ? "buy" : "sell"
                      }`}
                    >
                      {isBuy ? (
                        <ArrowDownRight size={17} />
                      ) : (
                        <ArrowUpRight size={17} />
                      )}
                    </div>

                    <div className="activity-info">
                      <strong>
                        {trade.side.toUpperCase()} ·{" "}
                        {assetNames[trade.asset_id] || "Asset"}
                      </strong>

                      <span>
                        {new Date(
                          trade.executed_at
                        ).toLocaleString()}
                      </span>
                    </div>

                    <strong className="activity-value">
                      {money(tradeValue, currency)}
                    </strong>
                  </div>
                );
              })}

              {!loadingData && recentTrades.length === 0 && (
                <div className="empty-state">
                  No trades recorded yet.
                </div>
              )}

              {loadingData && (
                <div className="empty-state">
                  Loading activity...
                </div>
              )}
            </div>
          </section>

          <footer className="app-footer">
            <span>
              © 2026 LAUNCHPAD Financial Intelligence
            </span>

            <span>
              <ShieldCheck size={14} />
              Demo environment · Trading involves risk
            </span>
          </footer>
        </div>
      </section>
    </main>
  );
}
