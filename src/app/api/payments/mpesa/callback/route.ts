
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";


type StkCallback = {
  MerchantRequestID?: string;
  CheckoutRequestID?: string;
  ResultCode?: number;
  ResultDesc?: string;
  CallbackMetadata?: {
    Item?: Array<{
      Name?: string;
      Value?: string | number;
    }>;
  };
};

export async function POST(request: Request) {
  try {
    const payload = await request.json();

    const callback = payload?.Body?.stkCallback as
      | StkCallback
      | undefined;

    if (
      !callback?.CheckoutRequestID ||
      !callback.MerchantRequestID ||
      typeof callback.ResultCode !== "number"
    ) {
      return NextResponse.json(
        { ResultCode: 0, ResultDesc: "Callback received." },
      );
    }

    const admin = createAdminClient();

    const { data: payment, error: lookupError } = await admin
      .from("mpesa_payment_requests")
      .select("id,status")
      .eq("checkout_request_id", callback.CheckoutRequestID)
      .eq("merchant_request_id", callback.MerchantRequestID)
      .maybeSingle();

    if (lookupError) {
      console.error("M-Pesa callback lookup failed:", lookupError.message);

      return NextResponse.json(
        { ResultCode: 0, ResultDesc: "Callback received." },
      );
    }

    if (!payment) {
      console.error("M-Pesa callback has no matching payment request.");

      return NextResponse.json(
        { ResultCode: 0, ResultDesc: "Callback received." },
      );
    }

    // Store the callback for reconciliation.
    // Do not mark a payment completed from callback data alone.
    const { error: updateError } = await admin
      .from("mpesa_payment_requests")
      .update({
        callback_payload: payload,
        result_code: callback.ResultCode,
        result_description: callback.ResultDesc ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id);

    if (updateError) {
      console.error("M-Pesa callback storage failed:", updateError.message);
    }

    return NextResponse.json(
      { ResultCode: 0, ResultDesc: "Callback received." },
    );
  } catch (error) {
    console.error(
      "M-Pesa callback error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    // Return 200 to avoid unnecessary callback retries.
    return NextResponse.json(
      { ResultCode: 0, ResultDesc: "Callback received." },
    );
  }
}
