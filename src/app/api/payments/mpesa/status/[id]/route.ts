
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { queryMpesaStkStatus } from "@/lib/payments/mpesa";


type CallbackItem = {
  Name?: string;
  Value?: string | number;
};

type PaymentRecord = {
  id: string;
  amount: number;
  phone_number: string;
  checkout_request_id: string | null;
  merchant_request_id: string | null;
  mpesa_receipt_number: string | null;
  status: string;
  result_code: number | null;
  callback_payload: {
    Body?: {
      stkCallback?: {
        CheckoutRequestID?: string;
        MerchantRequestID?: string;
        ResultCode?: number;
        ResultDesc?: string;
        CallbackMetadata?: {
          Item?: CallbackItem[];
        };
      };
    };
  } | null;
};

function getMetadataValue(
  items: CallbackItem[],
  name: string,
): string | number | undefined {
  return items.find((item) => item.Name === name)?.Value;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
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

    const { id } = await context.params;

    const admin = createAdminClient();

    const { data, error } = await admin
      .from("mpesa_payment_requests")
      .select(
        "id,amount,phone_number,checkout_request_id,merchant_request_id,mpesa_receipt_number,status,result_code,callback_payload",
      )
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Payment status lookup failed:", error.message);

      return NextResponse.json(
        { success: false, error: "Unable to check payment status." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { success: false, error: "Payment request not found." },
        { status: 404 },
      );
    }

    const payment = data as PaymentRecord;

    if (payment.status === "completed" || payment.status === "failed" || payment.status === "cancelled") {
      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: payment.status,
        receiptNumber: payment.mpesa_receipt_number,
      });
    }

    const callback = payment.callback_payload?.Body?.stkCallback;

    if (!callback || !payment.checkout_request_id) {
      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Waiting for Safaricom's payment response.",
      });
    }

    if (
      callback.CheckoutRequestID !== payment.checkout_request_id ||
      callback.MerchantRequestID !== payment.merchant_request_id
    ) {
      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Payment details are awaiting verification.",
      });
    }

    if (callback.ResultCode !== 0) {
      const cancelled = callback.ResultCode === 1032;
      const finalStatus = cancelled ? "cancelled" : "failed";

      const { error: updateError } = await admin
        .from("mpesa_payment_requests")
        .update({
          status: finalStatus,
          result_code: callback.ResultCode,
          result_description: callback.ResultDesc ?? "Payment was not completed.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", payment.id)
        .eq("status", "pending");

      if (updateError) {
        console.error("Payment failure update failed:", updateError.message);
      }

      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: finalStatus,
      });
    }

    let queryResult;

    try {
      queryResult = await queryMpesaStkStatus(payment.checkout_request_id);
    } catch (queryError) {
      console.error(
        "Safaricom payment verification is not yet available:",
        queryError instanceof Error ? queryError.message : "Unknown error",
      );

      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Safaricom verification is still pending. Please check again shortly.",
      });
    }

    if (
      queryResult.ResultCode === undefined ||
      queryResult.ResultCode !== "0"
    ) {
      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Safaricom has not confirmed successful payment yet.",
      });
    }

    const metadata = callback.CallbackMetadata?.Item ?? [];
    const callbackAmount = Number(getMetadataValue(metadata, "Amount"));
    const callbackPhone = String(
      getMetadataValue(metadata, "PhoneNumber") ?? "",
    );
    const receiptNumber = String(
      getMetadataValue(metadata, "MpesaReceiptNumber") ?? "",
    );

    const amountMatches = callbackAmount === Number(payment.amount);
    const phoneMatches = callbackPhone === payment.phone_number;
    const receiptValid = /^[A-Z0-9]{8,20}$/.test(receiptNumber);

    if (!amountMatches || !phoneMatches || !receiptValid) {
      console.error("M-Pesa callback metadata did not match the payment request.");

      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Payment details did not pass verification. Contact support.",
      });
    }

    if (
      (queryResult.CheckoutRequestID &&
        queryResult.CheckoutRequestID !== payment.checkout_request_id) ||
      (queryResult.MerchantRequestID &&
        queryResult.MerchantRequestID !== payment.merchant_request_id)
    ) {
      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: "pending",
        message: "Safaricom verification references did not match.",
      });
    }

    const { data: updatedPayment, error: completionError } = await admin
      .from("mpesa_payment_requests")
      .update({
        status: "completed",
        mpesa_receipt_number: receiptNumber,
        result_code: 0,
        result_description: "Payment confirmed by Safaricom STK Query.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", payment.id)
      .eq("status", "pending")
      .select("id,status,mpesa_receipt_number")
      .maybeSingle();

    if (completionError) {
      console.error("Verified payment update failed:", completionError.message);

      return NextResponse.json(
        { success: false, error: "Unable to save verified payment status." },
        { status: 500 },
      );
    }

    if (!updatedPayment) {
      const { data: latestPayment } = await admin
        .from("mpesa_payment_requests")
        .select("status,mpesa_receipt_number")
        .eq("id", payment.id)
        .single();

      return NextResponse.json({
        success: true,
        paymentId: payment.id,
        status: latestPayment?.status ?? "pending",
        receiptNumber: latestPayment?.mpesa_receipt_number ?? null,
      });
    }

    return NextResponse.json({
      success: true,
      paymentId: payment.id,
      status: "completed",
      receiptNumber: updatedPayment.mpesa_receipt_number,
      message: "Payment confirmed by Safaricom.",
    });
  } catch (error) {
    console.error(
      "Payment status endpoint error:",
      error instanceof Error ? error.message : "Unknown error",
    );

    return NextResponse.json(
      { success: false, error: "Unable to check payment status." },
      { status: 500 },
    );
  }
}
