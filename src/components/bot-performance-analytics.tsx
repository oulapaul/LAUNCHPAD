
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type AutomationEvent = {
  id: string;
  bot_id?: string | null;
  event_type?: string | null;
  message?: string | null;
  metadata?: unknown;
  created_at?: string | null;
};

type HistoryResponse = {
  success?: boolean;
  count?: number;
  events?: AutomationEvent[];
  error?: string;
};

function getEventText(event: AutomationEvent) {
  let metadata = "";

  try {
    metadata =
      typeof event.metadata === "string"
        ? event.metadata
        : JSON.stringify(event.metadata ?? {});
  } catch {
    metadata = "";
  }

  return `${event.event_type ?? ""} ${event.message ?? ""} ${metadata}`.toLowerCase();
}

function isSignal(event: AutomationEvent) {
  return (event.event_type ?? "").toLowerCase() === "signal";
}

function isRiskCheck(event: AutomationEvent) {
  const type = (event.event_type ?? "").toLowerCase();
  return type === "risk_check" || type === "risk-check";
}

function isTradeEvent(event: AutomationEvent) {
  const type = (event.event_type ?? "").toLowerCase();
  return type.includes("trade") || type.includes("execution");
}

function isErrorEvent(event: AutomationEvent) {
  const type = (event.event_type ?? "").toLowerCase();
  const text = getEventText(event);

  return (
    type.includes("error") ||
    type.includes("failed") ||
    text.includes('"status":"failed"') ||
    text.includes('"success":false')
  );
}

function getSignal(event: AutomationEvent) {
  const text = getEventText(event);

  if (/\b(buy|long)\b/.test(text)) return "BUY";
  if (/\b(sell|short)\b/.test(text)) return "SELL";
  if (/\bhold\b/.test(text)) return "HOLD";

  return null;
}

function formatTime(value?: string | null) {
  if (!value) return "Unknown";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Unknown";

  return new Intl.DateTimeFormat("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function makeDailyActivity(events: AutomationEvent[]) {
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));

    return {
      key: [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-"),
      day: new Intl.DateTimeFormat("en-KE", {
        timeZone: "Africa/Nairobi",
        weekday: "short",
      }).format(date),
      events: 0,
    };
  });

  for (const event of events) {
    if (!event.created_at) continue;

    const date = new Date(event.created_at);

    if (Number.isNaN(date.getTime())) continue;

    const key = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Nairobi",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date);

    const day = days.find((item) => item.key === key);

    if (day) day.events += 1;
  }

  return days.map(({ day, events: count }) => ({
    day,
    events: count,
  }));
}

const panelStyle: React.CSSProperties = {
  background: "var(--panel, #101d30)",
  border: "1px solid var(--border, #26364b)",
  borderRadius: 16,
  padding: 20,
  minWidth: 0,
  color: "var(--foreground, #f8fafc)",
};

const mutedStyle: React.CSSProperties = {
  color: "var(--muted, #94a3b8)",
  fontSize: 12,
};

export default function BotPerformanceAnalytics() {
  const [events, setEvents] = useState<AutomationEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadAnalytics = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);

    try {
      const response = await fetch("/api/automation-history", {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
        headers: {
          Accept: "application/json",
        },
      });

      const result =
        (await response.json()) as HistoryResponse;

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to load automation history."
        );
      }

      setEvents(Array.isArray(result.events) ? result.events : []);
      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Analytics could not be loaded."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalytics();

    const interval = window.setInterval(() => {
      void loadAnalytics();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadAnalytics]);

  const stats = useMemo(() => {
    const signals = events.filter(isSignal);
    const riskChecks = events.filter(isRiskCheck);
    const tradeEvents = events.filter(isTradeEvent);
    const errors = events.filter(isErrorEvent);

    const signalCounts = {
      buy: 0,
      sell: 0,
      hold: 0,
    };

    for (const event of signals) {
      const signal = getSignal(event);

      if (signal === "BUY") signalCounts.buy += 1;
      if (signal === "SELL") signalCounts.sell += 1;
      if (signal === "HOLD") signalCounts.hold += 1;
    }

    return {
      total: events.length,
      signals: signals.length,
      riskChecks: riskChecks.length,
      tradeEvents: tradeEvents.length,
      errors: errors.length,
      ...signalCounts,
    };
  }, [events]);

  const dailyActivity = useMemo(
    () => makeDailyActivity(events),
    [events]
  );

  const latestEvent = events[0];

  return (
    <section style={{ display: "grid", gap: 16, marginBottom: 22 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 9,
              fontSize: 18,
              fontWeight: 750,
            }}
          >
            <TrendingUp size={20} color="#18c995" />
            Bot Performance Analytics
          </div>

          <p style={{ ...mutedStyle, margin: "5px 0 0" }}>
            Performance indicators from recorded automation events
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAnalytics(true)}
          disabled={refreshing}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            border: "1px solid #334155",
            borderRadius: 9,
            padding: "9px 12px",
            background: "#17263a",
            color: "#e2e8f0",
            cursor: refreshing ? "wait" : "pointer",
            fontSize: 12,
          }}
        >
          <RefreshCw
            size={14}
            style={{
              animation: refreshing ? "spin 1s linear infinite" : "none",
            }}
          />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            ...panelStyle,
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: "#fca5a5",
            borderColor: "#7f1d1d",
          }}
        >
          <AlertTriangle size={18} />
          <span style={{ fontSize: 13 }}>{error}</span>
        </div>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
          gap: 12,
        }}
      >
        {[
          {
            label: "Recorded events",
            value: stats.total,
            icon: Activity,
            color: "#60a5fa",
          },
          {
            label: "Signal evaluations",
            value: stats.signals,
            icon: Bot,
            color: "#a78bfa",
          },
          {
            label: "Risk checks",
            value: stats.riskChecks,
            icon: ShieldCheck,
            color: "#18c995",
          },
          {
            label: "Trade events",
            value: stats.tradeEvents,
            icon: TrendingUp,
            color: "#fbbf24",
          },
          {
            label: "Errors",
            value: stats.errors,
            icon: AlertTriangle,
            color: "#f87171",
          },
        ].map((item) => {
          const Icon = item.icon;

          return (
            <div key={item.label} style={panelStyle}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <span style={mutedStyle}>{item.label}</span>
                <Icon size={18} color={item.color} />
              </div>

              <div
                style={{
                  fontSize: 27,
                  fontWeight: 800,
                  marginTop: 12,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {loading ? "—" : item.value}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
        }}
      >
        <div style={panelStyle}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            Signal distribution
          </div>

          <p style={{ ...mutedStyle, margin: "5px 0 18px" }}>
            BUY, SELL and HOLD signals in the loaded audit history
          </p>

          {[
            {
              label: "BUY",
              count: stats.buy,
              color: "#18c995",
              icon: ArrowUpRight,
            },
            {
              label: "SELL",
              count: stats.sell,
              color: "#f87171",
              icon: ArrowDownRight,
            },
            {
              label: "HOLD",
              count: stats.hold,
              color: "#60a5fa",
              icon: Activity,
            },
          ].map((item) => {
            const Icon = item.icon;
            const total =
              stats.buy + stats.sell + stats.hold;
            const percentage =
              total > 0 ? (item.count / total) * 100 : 0;

            return (
              <div key={item.label} style={{ marginBottom: 17 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 7,
                    fontSize: 12,
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 7,
                      color: item.color,
                      fontWeight: 700,
                    }}
                  >
                    <Icon size={15} />
                    {item.label}
                  </span>

                  <strong>
                    {loading ? "—" : item.count}
                    <span style={{ ...mutedStyle, marginLeft: 7 }}>
                      {percentage.toFixed(0)}%
                    </span>
                  </strong>
                </div>

                <div
                  style={{
                    height: 7,
                    borderRadius: 99,
                    background: "#26364b",
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      width: `${percentage}%`,
                      background: item.color,
                      borderRadius: 99,
                      transition: "width 250ms ease",
                    }}
                  />
                </div>
              </div>
            );
          })}

          <div
            style={{
              borderTop: "1px solid #26364b",
              paddingTop: 12,
              ...mutedStyle,
            }}
          >
            Signal counts are based on saved signal events, not executed trades.
          </div>
        </div>

        <div style={panelStyle}>
          <div style={{ fontWeight: 700, fontSize: 14 }}>
            Seven-day automation activity
          </div>

          <p style={{ ...mutedStyle, margin: "5px 0 12px" }}>
            Number of saved events per day · Nairobi time
          </p>

          <div style={{ width: "100%", height: 190 }}>
            {isChartReady(dailyActivity) ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailyActivity}
                  margin={{
                    top: 5,
                    right: 5,
                    left: -24,
                    bottom: 0,
                  }}
                >
                  <CartesianGrid
                    stroke="#26364b"
                    strokeDasharray="3 4"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#94a3b8", fontSize: 11 }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#94a3b8", fontSize: 10 }}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "#111f32",
                      border: "1px solid #334155",
                      borderRadius: 9,
                      color: "#fff",
                    }}
                    formatter={(value) => [
                      Number(value),
                      "Recorded events",
                    ]}
                  />
                  <Bar
                    dataKey="events"
                    fill="#18c995"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div
                style={{
                  height: "100%",
                  display: "grid",
                  placeItems: "center",
                  color: "#94a3b8",
                  fontSize: 12,
                }}
              >
                {loading ? "Loading activity..." : "No activity recorded"}
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={panelStyle}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>
              Latest automation event
            </div>
            <p style={{ ...mutedStyle, margin: "5px 0 0" }}>
              Most recent record from your automation audit history
            </p>
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 6,
              color: "#18c995",
              fontSize: 11,
              fontWeight: 700,
            }}
          >
            <CheckCircle2 size={14} />
            READ ONLY
          </div>
        </div>

        {latestEvent ? (
          <div
            style={{
              marginTop: 15,
              padding: 13,
              borderRadius: 10,
              background: "#17263a",
              border: "1px solid #293a50",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <strong style={{ fontSize: 13 }}>
                {(latestEvent.event_type || "Automation event")
                  .replaceAll("_", " ")
                  .toUpperCase()}
              </strong>

              <span style={mutedStyle}>
                {formatTime(latestEvent.created_at)}
              </span>
            </div>

            <p
              style={{
                margin: "9px 0 0",
                color: "#cbd5e1",
                fontSize: 13,
                lineHeight: 1.6,
              }}
            >
              {latestEvent.message || "No event message provided."}
            </p>
          </div>
        ) : (
          <div
            style={{
              marginTop: 15,
              padding: 18,
              borderRadius: 10,
              background: "#17263a",
              color: "#94a3b8",
              fontSize: 13,
              textAlign: "center",
            }}
          >
            {loading
              ? "Loading automation records..."
              : "No automation events have been recorded yet."}
          </div>
        )}

        <p
          style={{
            ...mutedStyle,
            margin: "13px 0 0",
            lineHeight: 1.5,
          }}
        >
          Analytics summarize the latest records returned by your
          automation history endpoint. They do not represent
          profitability or verified trading performance.
        </p>
      </div>
    </section>
  );
}

function isChartReady(
  data: { events: number }[]
) {
  return data.some((item) => item.events > 0);
}
