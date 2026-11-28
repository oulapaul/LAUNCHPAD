
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  RefreshCw,
  ShieldCheck,
  Clock3,
  Bot,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Database,
  TrendingUp,
  Search,
  ChevronDown,
  ChevronUp,
  Filter,
} from "lucide-react";

type AutomationEvent = {
  id: string;
  bot_id: string;
  event_type: string;
  message: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type HistoryResponse = {
  success: boolean;
  count?: number;
  events?: AutomationEvent[];
  error?: string;
};

type FilterType =
  | "all"
  | "buy"
  | "sell"
  | "hold"
  | "risk_check"
  | "trade"
  | "error";

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return date.toLocaleString("en-KE", {
    timeZone: "Africa/Nairobi",
    dateStyle: "medium",
    timeStyle: "medium",
  });
}

function metadataText(
  metadata: Record<string, unknown> | null,
  key: string
): string | null {
  const value = metadata?.[key];

  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (
    typeof value === "object" ||
    typeof value === "function" ||
    typeof value === "symbol"
  ) {
    return null;
  }

  return String(value);
}

function eventLabel(eventType: string, eventKind: string | null) {
  switch (eventKind) {
    case "worker_failed":
      return "Worker failure";
    case "worker_recovered":
      return "Worker recovery";
    case "market_refresh":
      return "Market data refreshed";
  }

  switch (eventType.toLowerCase()) {
    case "signal":
      return "Trading signal evaluation";
    case "risk_check":
      return "Safety check";
    case "warning":
      return "Warning";
    case "error":
      return "Error";
    case "trade":
      return "Trade event";
    case "created":
      return "Bot created";
    case "started":
      return "Bot started";
    case "paused":
      return "Bot paused";
    case "stopped":
      return "Bot stopped";
    default:
      return eventType.replaceAll("_", " ");
  }
}

function getSignalClass(signal: string | null) {
  switch (signal?.trim().toUpperCase()) {
    case "BUY":
      return "signal-buy";
    case "SELL":
      return "signal-sell";
    case "HOLD":
      return "signal-hold";
    default:
      return "signal-unknown";
  }
}

function getTradeExecution(value: string | null) {
  if (!value) return null;

  const normalized = value.trim().toLowerCase();

  if (["true", "1", "yes"].includes(normalized)) return true;
  if (["false", "0", "no"].includes(normalized)) return false;

  return null;
}

function matchesFilter(
  event: AutomationEvent,
  filter: FilterType
) {
  const type = event.event_type.toLowerCase();
  const signal = metadataText(event.metadata, "signal")?.toLowerCase();
  const kind = metadataText(event.metadata, "event_kind");

  switch (filter) {
    case "buy":
    case "sell":
    case "hold":
      return type === "signal" && signal === filter;

    case "risk_check":
      return type === "risk_check";

    case "trade":
      return type === "trade";

    case "error":
      return (
        type === "error" ||
        kind === "worker_failed"
      );

    default:
      return true;
  }
}

export default function AutomationHistory() {
  const [events, setEvents] = useState<AutomationEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [expandedEvents, setExpandedEvents] = useState<string[]>([]);

  const loadHistory = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);

    try {
      const response = await fetch("/api/automation-history", {
        cache: "no-store",
      });

      const result: HistoryResponse = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to load automation history."
        );
      }

      setEvents(
        Array.isArray(result.events)
          ? result.events.filter(
              (event) =>
                event &&
                typeof event.id === "string" &&
                typeof event.event_type === "string"
            )
          : []
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to load automation history."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadHistory();

    const interval = window.setInterval(() => {
      void loadHistory();
    }, 30000);

    return () => window.clearInterval(interval);
  }, [loadHistory]);

  const statistics = useMemo(() => {
    const signals = events.filter(
      (event) => event.event_type.toLowerCase() === "signal"
    );

    return {
      total: events.length,
      signals: signals.length,
      buys: signals.filter(
        (event) =>
          metadataText(event.metadata, "signal")?.toUpperCase() === "BUY"
      ).length,
      sells: signals.filter(
        (event) =>
          metadataText(event.metadata, "signal")?.toUpperCase() === "SELL"
      ).length,
      holds: signals.filter(
        (event) =>
          metadataText(event.metadata, "signal")?.toUpperCase() === "HOLD"
      ).length,
      trades: events.filter(
        (event) => event.event_type.toLowerCase() === "trade"
      ).length,
      errors: events.filter(
        (event) =>
          event.event_type.toLowerCase() === "error" ||
          metadataText(event.metadata, "event_kind") === "worker_failed"
      ).length,
      riskChecks: events.filter(
        (event) => event.event_type.toLowerCase() === "risk_check"
      ).length,
    };
  }, [events]);

  const filteredEvents = useMemo(() => {
    const query = search.trim().toLowerCase();

    return events.filter((event) => {
      if (!matchesFilter(event, filter)) return false;
      if (!query) return true;

      const metadata = event.metadata;

      const searchable = [
        event.message,
        event.event_type,
        metadataText(metadata, "signal"),
        metadataText(metadata, "bot_name"),
        metadataText(metadata, "market"),
        metadataText(metadata, "symbol"),
        metadataText(metadata, "reason"),
        metadataText(metadata, "mode"),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return searchable.includes(query);
    });
  }, [events, filter, search]);

  function toggleExpanded(id: string) {
    setExpandedEvents((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  function renderFilter(
    value: FilterType,
    label: string,
    count: number
  ) {
    return (
      <button
        key={value}
        type="button"
        className={`automation-filter ${
          filter === value ? "automation-filter-active" : ""
        }`}
        onClick={() => setFilter(value)}
      >
        {label}
        <span>{count}</span>
      </button>
    );
  }

  return (
    <section className="panel automation-history-panel">
      <div className="panel-heading automation-heading">
        <div>
          <div className="panel-title">Automation History</div>
          <div className="panel-description">
            Trading signals, bot activity, worker health and safety audit events
          </div>
        </div>

        <button
          type="button"
          className="automation-refresh"
          onClick={() => void loadHistory(true)}
          disabled={refreshing}
          title="Refresh audit history"
        >
          <RefreshCw
            size={15}
            className={refreshing ? "automation-spinning" : ""}
          />
          {refreshing ? "Refreshing" : "Refresh"}
        </button>
      </div>

      {loading ? (
        <div className="automation-message">
          Loading automation history...
        </div>
      ) : error && events.length === 0 ? (
        <div className="automation-message automation-error">
          {error}
        </div>
      ) : events.length === 0 ? (
        <div className="automation-message">
          No automation events have been recorded yet.
        </div>
      ) : (
        <>
          <div className="automation-history-summary">
            <Activity size={16} />
            <span>
              Showing {filteredEvents.length} of {events.length} audit events
            </span>
            <span className="automation-mode">READ ONLY</span>
          </div>

          <div className="automation-health-grid">
            <div className="automation-health-item">
              <span>TOTAL EVENTS</span>
              <strong>{statistics.total}</strong>
            </div>

            <div className="automation-health-item">
              <span>SIGNAL EVENTS</span>
              <strong>{statistics.signals}</strong>
            </div>

            <div className="automation-health-item">
              <span>RISK CHECKS</span>
              <strong>{statistics.riskChecks}</strong>
            </div>

            <div className="automation-health-item">
              <span>TRADE EVENTS</span>
              <strong>{statistics.trades}</strong>
            </div>

            <div className="automation-health-item">
              <span>BUY SIGNALS</span>
              <strong className="signal-buy">{statistics.buys}</strong>
            </div>

            <div className="automation-health-item">
              <span>SELL SIGNALS</span>
              <strong className="signal-sell">{statistics.sells}</strong>
            </div>

            <div className="automation-health-item">
              <span>HOLD SIGNALS</span>
              <strong>{statistics.holds}</strong>
            </div>

            <div className="automation-health-item">
              <span>ERROR EVENTS</span>
              <strong className={statistics.errors > 0 ? "signal-sell" : "is-healthy"}>
                {statistics.errors}
              </strong>
            </div>

            <div className="automation-health-item">
              <span>AUTOMATION MODE</span>
              <strong className="mode-dry-run">DRY_RUN</strong>
            </div>

            <div className="automation-health-item">
              <span>HISTORY ACCESS</span>
              <strong className="is-healthy">READ ONLY</strong>
            </div>
          </div>

          <div className="automation-history-controls">
            <div className="automation-history-search">
              <Search size={16} />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search bot, market, signal or reason..."
                aria-label="Search automation history"
              />
            </div>

            <div className="automation-filter-heading">
              <Filter size={15} />
              Filter events
            </div>

            <div className="automation-filter-list">
              {renderFilter("all", "All", statistics.total)}
              {renderFilter("buy", "BUY", statistics.buys)}
              {renderFilter("sell", "SELL", statistics.sells)}
              {renderFilter("hold", "HOLD", statistics.holds)}
              {renderFilter("risk_check", "Risk checks", statistics.riskChecks)}
              {renderFilter("trade", "Trades", statistics.trades)}
              {renderFilter("error", "Errors", statistics.errors)}
            </div>
          </div>

          <div className="automation-history-list">
            {filteredEvents.length === 0 ? (
              <div className="automation-message">
                No events match your search or selected filter.
              </div>
            ) : (
              filteredEvents.map((event) => {
                const metadata = event.metadata;

                const signal = metadataText(metadata, "signal");
                const reason = metadataText(metadata, "reason");
                const botName = metadataText(metadata, "bot_name");
                const mode = metadataText(metadata, "mode");
                const eventKind = metadataText(metadata, "event_kind");
                const botStatus = metadataText(metadata, "bot_status");
                const market =
                  metadataText(metadata, "market") ||
                  metadataText(metadata, "symbol");

                const tradeExecuted = getTradeExecution(
                  metadataText(metadata, "trade_executed")
                );

                const marketsUpdated = metadataText(
                  metadata,
                  "markets_updated"
                );

                const expectedMarkets = metadataText(
                  metadata,
                  "expected_markets"
                );

                const previousRun = metadataText(
                  metadata,
                  "previous_successful_run_at"
                );

                const normalizedType = event.event_type.toLowerCase();

                const isSignal = normalizedType === "signal";
                const isRiskCheck = normalizedType === "risk_check";
                const isWorkerFailure = eventKind === "worker_failed";
                const isWorkerRecovery = eventKind === "worker_recovered";
                const isMarketRefresh = eventKind === "market_refresh";

                const isError =
                  normalizedType === "error" || isWorkerFailure;

                const isWarning =
                  normalizedType === "warning" &&
                  !isWorkerRecovery &&
                  !isMarketRefresh;

                const expanded = expandedEvents.includes(event.id);

                return (
                  <article
                    key={event.id}
                    className="automation-history-item"
                  >
                    <div className="automation-history-icon">
                      {isWorkerFailure ? (
                        <XCircle size={18} />
                      ) : isWorkerRecovery ? (
                        <CheckCircle2 size={18} />
                      ) : isMarketRefresh ? (
                        <Database size={18} />
                      ) : isSignal ? (
                        <TrendingUp size={18} />
                      ) : isRiskCheck ? (
                        <ShieldCheck size={18} />
                      ) : isError || isWarning ? (
                        <AlertTriangle size={18} />
                      ) : (
                        <Bot size={18} />
                      )}
                    </div>

                    <div className="automation-history-content">
                      <div className="automation-history-topline">
                        <strong>
                          {eventLabel(event.event_type, eventKind)}
                        </strong>

                        <span
                          className={`automation-history-type ${
                            isRiskCheck ||
                            isWorkerRecovery ||
                            isMarketRefresh
                              ? "history-safe"
                              : isError
                                ? "history-error"
                                : isWarning
                                  ? "history-warning"
                                  : "history-neutral"
                          }`}
                        >
                          {event.event_type.replaceAll("_", " ").toUpperCase()}
                        </span>
                      </div>

                      {isSignal && signal && (
                        <div className="automation-signal">
                          <div>
                            <span className="automation-section-label">
                              EVALUATED SIGNAL
                            </span>

                            <strong
                              className={`automation-signal-value ${getSignalClass(signal)}`}
                            >
                              {signal.toUpperCase()}
                            </strong>
                          </div>

                          <div className="automation-signal-icon">
                            <TrendingUp size={20} />
                          </div>
                        </div>
                      )}

                      <p className="automation-history-message">
                        {event.message}
                      </p>

                      <div className="automation-history-details">
                        {botName && (
                          <span>
                            <Bot size={13} />
                            {botName}
                          </span>
                        )}

                        {market && (
                          <span>
                            Market: <strong>{market}</strong>
                          </span>
                        )}

                        {signal && !isSignal && (
                          <span>
                            Signal:{" "}
                            <strong className={getSignalClass(signal)}>
                              {signal.toUpperCase()}
                            </strong>
                          </span>
                        )}

                        {botStatus && <span>Bot status: {botStatus}</span>}
                        {mode && <span>Mode: {mode}</span>}

                        {marketsUpdated && (
                          <span>
                            Markets updated:{" "}
                            <strong>
                              {marketsUpdated}
                              {expectedMarkets ? `/${expectedMarkets}` : ""}
                            </strong>
                          </span>
                        )}
                      </div>

                      {reason && (
                        <p className="automation-history-reason">
                          Reason: {reason}
                        </p>
                      )}

                      {tradeExecuted !== null && (
                        <div className="automation-history-safety">
                          <ShieldCheck size={14} />
                          <span>
                            Trade executed:{" "}
                            <strong>{tradeExecuted ? "YES" : "NO"}</strong>
                          </span>
                        </div>
                      )}

                      <div className="automation-history-bottom">
                        <div className="automation-history-time">
                          <Clock3 size={13} />
                          {formatDate(event.created_at)}
                        </div>

                        <button
                          type="button"
                          className="automation-expand-button"
                          onClick={() => toggleExpanded(event.id)}
                          aria-expanded={expanded}
                        >
                          {expanded ? "Hide details" : "View details"}
                          {expanded ? (
                            <ChevronUp size={15} />
                          ) : (
                            <ChevronDown size={15} />
                          )}
                        </button>
                      </div>

                      {expanded && (
                        <div className="automation-event-expanded">
                          <div>
                            <span>Event ID</span>
                            <code>{event.id}</code>
                          </div>

                          <div>
                            <span>Bot ID</span>
                            <code>{event.bot_id}</code>
                          </div>

                          {previousRun && (
                            <div>
                              <span>Previous successful run</span>
                              <strong>{formatDate(previousRun)}</strong>
                            </div>
                          )}

                          <div>
                            <span>Event metadata</span>
                            <pre>
                              {JSON.stringify(metadata ?? {}, null, 2)}
                            </pre>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </>
      )}

      {error && events.length > 0 && (
        <div className="automation-inline-error">
          Latest history refresh failed: {error}
        </div>
      )}

      <div className="automation-footer">
        <span>History is read-only. No trades can be executed here.</span>
        <span>Automatic refresh: 30 seconds</span>
      </div>
    </section>
  );
}
