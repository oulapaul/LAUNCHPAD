
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { initiateMpesaStkPush } from "@/lib/payments/mpesa";


function normalizeKenyanPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const phone = value.replace(/[\s-]/g, "").replace(/^\+/, "");

  if (/^254[71]\d{8}$/.test(phone)) return phone;
  if (/^0[71]\d{8}$/.test(phone)) return `254${phone.slice(1)}`;

  return null;
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Please sign in first." },
        { status: 401 },
      );
    }

    let body: { phoneNumber?: unknown; amount?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid request body." },
        { status: 400 },
      );
    }

    const phoneNumber = normalizeKenyanPhone(body.phoneNumber);
    const amount = Number(body.amount);

    if (!phoneNumber) {
      return NextResponse.json(
        {
          success: false,
          error: "Enter a valid Kenyan phone number, e.g. 0712345678.",
        },
        { status: 400 },
      );
    }

    if (
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 150000
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Amount must be a whole number between KES 1 and KES 150,000.",
        },
        { status: 400 },
      );
    }

    const admin = createAdminClient();

    const { data: account, error: accountError } = await admin
      .from("accounts")
      .select("id")
      .eq("user_id", user.id)
      .eq("account_type", "demo")
      .maybeSingle();

    if (accountError) {
      console.error("M-Pesa account lookup failed:", accountError.message);

      return NextResponse.json(
        { success: false, error: "Unable to locate your account." },
        { status: 500 },
      );
    }

    if (!account) {
      return NextResponse.json(
        { success: false, error: "Your demo account was not found." },
        { status: 404 },
      );
    }

    const { data: payment, error: insertError } = await admin
      .from("mpesa_payment_requests")
      .insert({
        user_id: user.id,
        account_id: account.id,
        amount,
        currency: "KES",
        phone_number: phoneNumber,
        status: "pending",
      })
      .select("id")
      .single();

    if (insertError || !payment) {
      console.error("M-Pesa payment record creation failed:", insertError?.message);

      return NextResponse.json(
        { success: false, error: "Unable to create the payment request." },
        { status: 500 },
      );
    }

    try {
      const stkResponse = await initiateMpesaStkPush({
        phoneNumber,
        amount,
        accountReference: `LP${payment.id.replace(/-/g, "").slice(0, 10)}`,
        transactionDescription: "Launchpad payment",
      });

      if (!stkResponse.CheckoutRequestID || !stkResponse.MerchantRequestID) {
        throw new Error("Safaricom returned an incomplete STK Push response.");
      }

      const { error: updateError } = await admin
        .from("mpesa_payment_requests")
        .update({
          merchant_request_id: stkResponse.MerchantRequestID,
          checkout_request_id: stkResponse.CheckoutRequestID,
          result_description: stkResponse.ResponseDescription ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id);

      if (updateError) {
        console.error("M-Pesa request update failed:", updateError.message);

        return NextResponse.json(
          {
            success: false,
            error: "The payment was submitted, but its reference could not be saved. Contact support before retrying.",
            paymentId: payment.id,
          },
          { status: 500 },
        );
      }

      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        customerMessage:
          stkResponse.CustomerMessage ??
          "Check your phone and enter your M-Pesa PIN to complete the request.",
      });
    } catch (stkError) {
      const message =
        stkError instanceof Error
          ? stkError.message
          : "Safaricom STK Push request failed.";

      await admin
        .from("mpesa_payment_requests")
        .update({
          status: "failed",
          result_description: message.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id);

      console.error("M-Pesa STK Push failed:", message);

      return NextResponse.json(
        {
          success: false,
          error: "Safaricom could not initiate the payment. Please try again.",
          paymentId: payment.id,
        },
        { status: 502 },
      );
    }
  } catch (error) {
    console.error(
      "M-Pesa STK endpoint error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return NextResponse.json(
      { success: false, error: "An unexpected payment error occurred." },
      { status: 500 },
    );
  }
}
