
import "server-only";

const LAUNCHPAD_ACCOUNT_REFERENCE = "LAUNCHPAD";

type MpesaConfig = {
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;
  passkey: string;
  callbackUrl: string;
  baseUrl: string;
};

type MpesaTokenResponse = {
  access_token?: string;
  expires_in?: string;
  errorMessage?: string;
};

type MpesaStkResponse = {
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
  ResponseCode?: string;
  ResponseDescription?: string;
  CustomerMessage?: string;
  errorMessage?: string;
};

export type MpesaStkQueryResponse = {
  ResponseCode?: string;
  ResponseDescription?: string;
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
  ResultCode?: string;
  ResultDesc?: string;
};

function getMpesaConfig(): MpesaConfig {
  const env = process.env.MPESA_ENV?.trim().toLowerCase();

  if (env !== "sandbox" && env !== "production") {
    throw new Error("MPESA_ENV must be sandbox or production.");
  }

  const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
  const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
  const shortcode = process.env.MPESA_SHORTCODE?.trim();
  const passkey = process.env.MPESA_PASSKEY?.trim();
  const callbackUrl = process.env.MPESA_CALLBACK_URL?.trim();

  if (
    !consumerKey ||
    !consumerSecret ||
    !shortcode ||
    !passkey ||
    !callbackUrl
  ) {
    throw new Error("M-Pesa environment configuration is incomplete.");
  }

  const callback = new URL(callbackUrl);

  if (callback.protocol !== "https:") {
    throw new Error("M-Pesa callback URL must use HTTPS.");
  }

  return {
    consumerKey,
    consumerSecret,
    shortcode,
    passkey,
    callbackUrl,
    baseUrl:
      env === "sandbox"
        ? "https://sandbox.safaricom.co.ke"
        : "https://api.safaricom.co.ke",
  };
}

export function getMpesaTimestamp(): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return (
    values.year +
    values.month +
    values.day +
    values.hour +
    values.minute +
    values.second
  );
}

export async function getMpesaAccessToken(): Promise<string> {
  const config = getMpesaConfig();

  const credentials = Buffer.from(
    `${config.consumerKey}:${config.consumerSecret}`,
  ).toString("base64");

  const response = await fetch(
    `${config.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: "GET",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );

  const result = (await response.json()) as MpesaTokenResponse;

  if (!response.ok || !result.access_token) {
    throw new Error("Unable to authenticate with Safaricom Daraja.");
  }

  return result.access_token;
}

export function createMpesaPassword(timestamp: string): string {
  const config = getMpesaConfig();

  return Buffer.from(
    `${config.shortcode}${config.passkey}${timestamp}`,
  ).toString("base64");
}

export async function initiateMpesaStkPush(input: {
  phoneNumber: string;
  amount: number;
  accountReference: string;
  transactionDescription: string;
}): Promise<MpesaStkResponse> {
  const config = getMpesaConfig();
  const accessToken = await getMpesaAccessToken();
  const timestamp = getMpesaTimestamp();
  const password = createMpesaPassword(timestamp);

  const response = await fetch(
    `${config.baseUrl}/mpesa/stkpush/v1/processrequest`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        BusinessShortCode: config.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: input.amount,
        PartyA: input.phoneNumber,
        PartyB: config.shortcode,
        PhoneNumber: input.phoneNumber,
        CallBackURL: config.callbackUrl,

        // Fixed LAUNCHPAD payment reference.
        AccountReference: LAUNCHPAD_ACCOUNT_REFERENCE,

        TransactionDesc: input.transactionDescription.slice(0, 13),
      }),
    },
  );

  const result = (await response.json()) as MpesaStkResponse;

  if (!response.ok || result.ResponseCode !== "0") {
    throw new Error(
      result.errorMessage ||
        result.ResponseDescription ||
        "Safaricom could not initiate the STK Push.",
    );
  }

  return result;
}

export async function queryMpesaStkStatus(
  checkoutRequestId: string,
): Promise<MpesaStkQueryResponse> {
  const config = getMpesaConfig();
  const accessToken = await getMpesaAccessToken();
  const timestamp = getMpesaTimestamp();
  const password = createMpesaPassword(timestamp);

  const response = await fetch(
    `${config.baseUrl}/mpesa/stkpushquery/v1/query`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        BusinessShortCode: config.shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: checkoutRequestId,
      }),
    },
  );

  const result = (await response.json()) as MpesaStkQueryResponse;

  if (!response.ok || result.ResponseCode !== "0") {
    throw new Error(
      result.ResponseDescription ||
        "Safaricom could not verify the payment status.",
    );
  }

  return result;
}
