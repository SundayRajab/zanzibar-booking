
import { NextRequest, NextResponse } from "next/server"
import { getPesapalTransactionStatus } from "@/app/lib/payments/pesapal"
import { getSupabaseAdmin } from "@/app/lib/admin"

export const dynamic = "force-dynamic"

type BookingRecord = {
  id: string
  user_id: string | null
  status: string
  payment_status: string | null
  payment_reference: string | null
  total_price: number | string
  currency: string | null
}

function ipnResponse(
  notificationType: string,
  trackingId: string,
  merchantReference: string,
  status: 200 | 500
) {
  return NextResponse.json({
    orderNotificationType: notificationType,
    orderTrackingId: trackingId,
    orderMerchantReference: merchantReference,
    status,
  })
}

function amountsMatch(a: number, b: number) {
  return (
    Number.isFinite(a) &&
    Number.isFinite(b) &&
    Math.round(a * 100) === Math.round(b * 100)
  )
}

export async function GET(request: NextRequest) {
  const trackingId =
    request.nextUrl.searchParams.get("OrderTrackingId")?.trim() || ""

  const merchantReference =
    request.nextUrl.searchParams
      .get("OrderMerchantReference")
      ?.trim() || ""

  const notificationType =
    request.nextUrl.searchParams
      .get("OrderNotificationType")
      ?.trim() || "IPNCHANGE"

  if (
    !trackingId ||
    trackingId.length > 200 ||
    !merchantReference ||
    notificationType !== "IPNCHANGE"
  ) {
    return ipnResponse(
      notificationType,
      trackingId,
      merchantReference,
      500
    )
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      merchantReference
    )
  ) {
    return ipnResponse(
      notificationType,
      trackingId,
      merchantReference,
      500
    )
  }

  try {
    const supabase = getSupabaseAdmin()

    const { data: bookingData, error: bookingError } = await supabase
      .from("bookings")
      .select(
        "id, user_id, status, payment_status, payment_reference, total_price, currency"
      )
      .eq("id", merchantReference)
      .maybeSingle()

    if (bookingError || !bookingData) {
      console.error("Pesapal IPN booking lookup failed:", bookingError)

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    const booking = bookingData as BookingRecord

    if (booking.payment_reference !== trackingId) {
      console.error("Pesapal IPN tracking reference mismatch.")

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    const bookingCurrency = String(booking.currency ?? "")
      .trim()
      .toUpperCase()

    if (!/^[A-Z]{3}$/.test(bookingCurrency)) {
      console.error("Pesapal IPN booking currency is invalid:", {
        bookingId: merchantReference,
        currency: booking.currency,
      })

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    if (
      booking.status === "confirmed" &&
      booking.payment_status === "paid"
    ) {
      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        200
      )
    }

    if (
      booking.status !== "pending_payment" ||
      booking.payment_status !== "pending"
    ) {
      console.error("Pesapal IPN booking is not awaiting payment:", {
        bookingId: merchantReference,
        status: booking.status,
        paymentStatus: booking.payment_status,
      })

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    const transaction =
      await getPesapalTransactionStatus(trackingId)

    // An IPN notification alone is not proof of payment.
    // Only status_code 1 means completed.
    if (Number(transaction.status_code) !== 1) {
      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        200
      )
    }

    const expectedAmount = Number(booking.total_price)
    const receivedAmount = Number(transaction.amount)

    const transactionCurrency =
      typeof transaction.currency === "string"
        ? transaction.currency.trim().toUpperCase()
        : ""

    const validTransaction =
      transaction.order_tracking_id === trackingId &&
      transaction.merchant_reference === merchantReference &&
      transactionCurrency === bookingCurrency &&
      amountsMatch(expectedAmount, receivedAmount)

    if (!validTransaction) {
      console.error("Pesapal IPN transaction verification mismatch:", {
        bookingId: merchantReference,
        currencyMatches: transactionCurrency === bookingCurrency,
        bookingCurrency,
        transactionCurrency,
        amountMatches: amountsMatch(expectedAmount, receivedAmount),
        referenceMatches:
          transaction.merchant_reference === merchantReference,
        trackingIdMatches:
          transaction.order_tracking_id === trackingId,
      })

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    const idempotencyKey =
      `pesapal:${merchantReference}:${trackingId}`

    const { error: ledgerError } = await supabase
      .from("payment_transactions")
      .upsert(
        {
          booking_id: merchantReference,
          user_id: booking.user_id,
          provider: "pesapal",
          provider_reference: trackingId,
          idempotency_key: idempotencyKey,
          amount: receivedAmount,
          currency: bookingCurrency,
          status: "success",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      )

    if (ledgerError) {
      console.error("Pesapal IPN ledger update failed:", ledgerError)

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    const { data: updatedBooking, error: updateError } =
      await supabase
        .from("bookings")
        .update({
          status: "confirmed",
          payment_status: "paid",
        })
        .eq("id", merchantReference)
        .eq("status", "pending_payment")
        .eq("payment_status", "pending")
        .eq("payment_reference", trackingId)
        .select("id")
        .maybeSingle()

    if (updateError) {
      console.error("Pesapal IPN booking update failed:", updateError)

      return ipnResponse(
        notificationType,
        trackingId,
        merchantReference,
        500
      )
    }

    if (!updatedBooking) {
      const { data: latestBooking, error: latestError } =
        await supabase
          .from("bookings")
          .select("status, payment_status, payment_reference")
          .eq("id", merchantReference)
          .maybeSingle()

      if (
        latestError ||
        latestBooking?.status !== "confirmed" ||
        latestBooking?.payment_status !== "paid" ||
        latestBooking?.payment_reference !== trackingId
      ) {
        console.error("Pesapal IPN booking confirmation check failed:", {
          bookingId: merchantReference,
          latestError,
        })

        return ipnResponse(
          notificationType,
          trackingId,
          merchantReference,
          500
        )
      }
    }

    return ipnResponse(
      notificationType,
      trackingId,
      merchantReference,
      200
    )
  } catch (error) {
    console.error("Pesapal IPN processing failed:", error)

    return ipnResponse(
      notificationType,
      trackingId,
      merchantReference,
      500
    )
  }
}
