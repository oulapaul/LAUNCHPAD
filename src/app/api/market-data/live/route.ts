
import { NextResponse, connection } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
export const maxDuration = 60;

type BinanceTicker = {
  symbol: string;
  lastPrice: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  quoteVolume: string;
};

type TickBaseFxResponse = {
  base: string;
  rates: Record<string, number>;
  as_of: string;
};

type XausResponse = {
  spot_usd_oz: number;
  price_as_of: string;
  updated_at: string;
  stale: boolean;
  data_state?: {
    status?: string;
    as_of?: string;
    source?: string;
    age_seconds?: number;
  };
  source?: string;
  price_source?: string;
};

type LiveQuote = {
  price: number;
  change: number | null;
  high: number | null;
  low: number | null;
  volume: string | null;
  source: "Binance" | "TickBase" | "XAUS";
  updatedAt: string;
};

const CRYPTO_SYMBOLS = [
  "BTCUSDT",
  "ETHUSDT",
  "SOLUSDT",
  "BNBUSDT",
  "XRPUSDT",
] as const;

const FOREX_SYMBOLS = [
  "EUR/USD",
  "GBP/USD",
  "USD/JPY",
] as const;

const MAX_QUOTE_AGE_MS = 5 * 60 * 1000;
const MAX_FOREX_AGE_MS = 15 * 60 * 1000;
const MAX_FUTURE_SKEW_MS = 60 * 1000;

function asFiniteNumber(value: unknown): number | null {
  const numberValue = Number(value);

  return Number.isFinite(numberValue) ? numberValue : null;
}

async function getJson<T>(
  url: string,
  headers?: Record<string, string>
): Promise<T> {
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: "application/json",
      ...headers,
    },
  });

  if (!response.ok) {
    throw new Error(
      `Market-data provider returned HTTP ${response.status}.`
    );
  }

  return (await response.json()) as T;
}

function isFreshQuote(
  quote: LiveQuote,
  symbol: string
): boolean {
  const timestamp = Date.parse(quote.updatedAt);

  if (
    !Number.isFinite(timestamp) ||
    !Number.isFinite(quote.price) ||
    quote.price <= 0
  ) {
    return false;
  }

  const age = Date.now() - timestamp;

  const maxAge = FOREX_SYMBOLS.includes(
    symbol as (typeof FOREX_SYMBOLS)[number]
  )
    ? MAX_FOREX_AGE_MS
    : MAX_QUOTE_AGE_MS;

  return (
    age <= maxAge &&
    age >= -MAX_FUTURE_SKEW_MS
  );
}

async function persistLiveQuotes(
  quotes: Record<string, LiveQuote>
) {
  const admin = createAdminClient();

  const persisted: string[] = [];
  const skipped: string[] = [];
  const errors: string[] = [];

  for (const [symbol, quote] of Object.entries(quotes)) {
    if (!isFreshQuote(quote, symbol)) {
      skipped.push(
        `${symbol}: stale or invalid provider timestamp`
      );
      continue;
    }

    try {
      const { data: asset, error: assetError } = await admin
        .from("assets")
        .select("id")
        .eq("symbol", symbol)
        .eq("is_active", true)
        .maybeSingle();

      if (assetError) throw assetError;

      if (!asset) {
        skipped.push(`${symbol}: active asset not found`);
        continue;
      }

      const source = quote.source.toUpperCase();

      const priceRecord = {
        asset_id: asset.id,
        price: quote.price,
        source,
        updated_at: quote.updatedAt,
        ...(quote.change !== null
          ? { change_24h: quote.change }
          : {}),
      };

      const { error: priceError } = await admin
        .from("market_prices")
        .upsert(priceRecord, {
          onConflict: "asset_id",
        });

      if (priceError) throw priceError;

      const { error: historyError } = await admin
        .from("market_price_history")
        .insert({
          asset_id: asset.id,
          price: quote.price,
          source,
          recorded_at: quote.updatedAt,
        });

      if (historyError) {
        throw historyError;
      }

      persisted.push(symbol);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown database error";

      errors.push(`${symbol}: ${message}`);

      console.error(
        `[Live Market Data] Failed to persist ${symbol}:`,
        message
      );
    }
  }

  return {
    persisted,
    skipped,
    errors,
  };
}

async function loadLiveMarketData(
  shouldPersist: boolean
) {
  await connection();

  const now = new Date().toISOString();

  const quotes: Record<string, LiveQuote> = {};
  const unavailable: string[] = [];

  const apiKey = process.env.TICKBASE_API_KEY;

  // 1. BINANCE CRYPTO

  const cryptoUrl = new URL(
    "https://data-api.binance.vision/api/v3/ticker/24hr"
  );

  cryptoUrl.searchParams.set(
    "symbols",
    JSON.stringify(CRYPTO_SYMBOLS)
  );

  try {
    const tickers = await getJson<BinanceTicker[]>(
      cryptoUrl.toString()
    );

    for (const ticker of tickers) {
      const price = asFiniteNumber(ticker.lastPrice);
      const change = asFiniteNumber(
        ticker.priceChangePercent
      );

      if (
        price === null ||
        price <= 0 ||
        change === null
      ) {
        continue;
      }

      const symbol = ticker.symbol.replace(
        "USDT",
        "/USDT"
      );

      quotes[symbol] = {
        price,
        change,
        high: asFiniteNumber(ticker.highPrice),
        low: asFiniteNumber(ticker.lowPrice),
        volume: ticker.quoteVolume,
        source: "Binance",
        updatedAt: now,
      };
    }

    if (tickers.length === 0) {
      unavailable.push("crypto");
    }
  } catch (error) {
    unavailable.push("crypto");

    console.error(
      "[Live Market Data] Binance failed:",
      error
    );
  }

  // 2. TICKBASE FOREX

  if (!apiKey) {
    unavailable.push("forex");

    console.error(
      "[Live Market Data] TickBase API key missing."
    );
  } else {
    const headers = {
      Authorization: `Bearer ${apiKey}`,
    };

    try {
      const fxUrl = new URL(
        "https://api.thetickbase.com/v1/fx/latest"
      );

      fxUrl.searchParams.set("base", "USD");
      fxUrl.searchParams.set(
        "symbols",
        "EUR,GBP,JPY"
      );

      const fx = await getJson<TickBaseFxResponse>(
        fxUrl.toString(),
        headers
      );

      const eur = asFiniteNumber(fx.rates?.EUR);
      const gbp = asFiniteNumber(fx.rates?.GBP);
      const jpy = asFiniteNumber(fx.rates?.JPY);

      if (eur !== null && eur > 0 && fx.as_of) {
        quotes["EUR/USD"] = {
          price: 1 / eur,
          change: null,
          high: null,
          low: null,
          volume: null,
          source: "TickBase",
          updatedAt: fx.as_of,
        };
      } else {
        unavailable.push("EUR/USD");
      }

      if (gbp !== null && gbp > 0 && fx.as_of) {
        quotes["GBP/USD"] = {
          price: 1 / gbp,
          change: null,
          high: null,
          low: null,
          volume: null,
          source: "TickBase",
          updatedAt: fx.as_of,
        };
      } else {
        unavailable.push("GBP/USD");
      }

      if (jpy !== null && jpy > 0 && fx.as_of) {
        quotes["USD/JPY"] = {
          price: jpy,
          change: null,
          high: null,
          low: null,
          volume: null,
          source: "TickBase",
          updatedAt: fx.as_of,
        };
      } else {
        unavailable.push("USD/JPY");
      }
    } catch (error) {
      unavailable.push(
        "EUR/USD",
        "GBP/USD",
        "USD/JPY"
      );

      console.error(
        "[Live Market Data] TickBase FX failed:",
        error
      );
    }
  }

  // 3. XAUS GOLD

  try {
    const gold = await getJson<XausResponse>(
      "https://xaus.com/api/v1/spot?compact=1"
    );

    const goldPrice = asFiniteNumber(
      gold.spot_usd_oz
    );

    const goldTimestamp =
      gold.price_as_of || gold.data_state?.as_of;

    const providerConfirmsFresh =
      gold.data_state?.status === "fresh" &&
      gold.stale === false;

    if (
      goldPrice !== null &&
      goldPrice > 0 &&
      goldTimestamp &&
      providerConfirmsFresh
    ) {
      quotes["XAU/USD"] = {
        price: goldPrice,
        change: null,
        high: null,
        low: null,
        volume: null,
        source: "XAUS",
        updatedAt: goldTimestamp,
      };
    } else {
      unavailable.push("XAU/USD");

      console.warn(
        "[Live Market Data] XAUS gold quote rejected: stale, invalid, or provider did not confirm freshness."
      );
    }
  } catch (error) {
    unavailable.push("XAU/USD");

    console.error(
      "[Live Market Data] XAUS gold failed:",
      error
    );
  }

  // 4. RETURN ERROR IF NO QUOTES

  if (Object.keys(quotes).length === 0) {
    return NextResponse.json(
      {
        success: false,
        error: "Market-data providers are unavailable.",
        updatedAt: now,
        unavailable,
        trade_executed: false,
      },
      { status: 502 }
    );
  }

  // 5. PERSIST ONLY AUTHORIZED POST REQUESTS

  let persistence = {
    persisted: [] as string[],
    skipped: [] as string[],
    errors: [] as string[],
  };

  if (shouldPersist) {
    try {
      persistence = await persistLiveQuotes(quotes);
    } catch (error) {
      console.error(
        "[Live Market Data] Supabase persistence failed:",
        error
      );

      persistence.errors.push(
        "Unable to initialize Supabase persistence."
      );
    }
  }

  // 6. RESPONSE

  return NextResponse.json({
    success: true,
    quotes,
    updatedAt: now,
    totalQuotes: Object.keys(quotes).length,

    persistence: {
      persisted: persistence.persisted,
      totalPersisted: persistence.persisted.length,
      skipped: persistence.skipped,
      errors: persistence.errors,
    },

    unavailable: [...new Set(unavailable)],

    mode: shouldPersist
      ? "AUTHENTICATED_REFRESH"
      : "READ_ONLY",

    trade_executed: false,
  });
}

// PUBLIC READ-ONLY ENDPOINT

export async function GET() {
  return loadLiveMarketData(false);
}

// AUTHENTICATED MARKET REFRESH

export async function POST(request: Request) {
  const secret = process.env.BOT_WORKER_SECRET;

  const authorization =
    request.headers.get("authorization") ?? "";

  const suppliedSecret = authorization.startsWith("Bearer ")
    ? authorization.slice(7)
    : "";

  if (!secret || !suppliedSecret) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized.",
        trade_executed: false,
      },
      { status: 401 }
    );
  }

  const expectedBuffer = Buffer.from(secret);
  const suppliedBuffer = Buffer.from(suppliedSecret);

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    return NextResponse.json(
      {
        success: false,
        error: "Unauthorized.",
        trade_executed: false,
      },
      { status: 401 }
    );
  }

  return loadLiveMarketData(true);
}
