
import { NextResponse } from "next/server"
import { getSupabaseAdmin } from "@/app/lib/admin"
import {
  getDpoConfig,
  verifyDpoToken,
  type DpoConfig,
} from "@/app/lib/payments/dpo"

const bookingIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function redirectToCheckout(
  siteUrl: URL,
  bookingId: string,
  paid: boolean
) {
  const destination = paid
    ? "/checkout/success"
    : `/checkout/${bookingId}`

  const url = new URL(destination, siteUrl)

  if (paid) {
    url.searchParams.set("booking_id", bookingId)
  }

  return NextResponse.redirect(url)
}

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams

  const bookingId = searchParams.get("booking_id") || ""

  const transactionToken =
    searchParams.get("TransactionToken") ||
    searchParams.get("transactionToken") ||
    searchParams.get("TransToken") ||
    ""

  if (!bookingIdPattern.test(bookingId)) {
    return NextResponse.json(
      { error: "Invalid booking reference." },
      { status: 400 }
    )
  }

  let config: DpoConfig

  try {
    config = getDpoConfig()
  } catch (error) {
    console.error("DPO callback configuration error:", error)

    return NextResponse.json(
      { error: "DPO payment verification is not configured." },
      { status: 503 }
    )
  }

  try {
    const supabaseAdmin = getSupabaseAdmin()

    const { data: booking, error: bookingError } =
      await supabaseAdmin
        .from("bookings")
        .select(
          "id, user_id, status, payment_status, payment_reference, total_price, currency"
        )
        .eq("id", bookingId)
        .maybeSingle()

    if (bookingError) {
      console.error("DPO callback booking lookup failed:", bookingError)

      return NextResponse.json(
        { error: "Unable to verify booking payment." },
        { status: 503 }
      )
    }

    if (!booking) {
      return NextResponse.json(
        { error: "Booking not found." },
        { status: 404 }
      )
    }

    if (
      booking.status === "confirmed" &&
      booking.payment_status === "paid"
    ) {
      return redirectToCheckout(config.siteUrl, bookingId, true)
    }

    if (
      !transactionToken ||
      transactionToken !== booking.payment_reference ||
      booking.payment_status !== "pending"
    ) {
      return redirectToCheckout(config.siteUrl, bookingId, false)
    }

    const bookingCurrency = String(booking.currency ?? "")
      .trim()
      .toUpperCase()

    if (!/^[A-Z]{3}$/.test(bookingCurrency)) {
      console.error("DPO callback booking currency is invalid:", {
        bookingId,
        currency: booking.currency,
      })

      return redirectToCheckout(config.siteUrl, bookingId, false)
    }

    if (config.currency !== bookingCurrency) {
      console.error("DPO configured currency does not match booking:", {
        bookingId,
        bookingCurrency,
        providerCurrency: config.currency,
      })

      return redirectToCheckout(config.siteUrl, bookingId, false)
    }

    const transaction = await verifyDpoToken(
      config,
      transactionToken
    )

    const verifiedAmount =
      transaction?.amount === null ||
      transaction?.amount === undefined
        ? Number.NaN
        : Number(transaction.amount)

    const bookingAmount = Number(booking.total_price)

    const amountMatches =
      Number.isFinite(verifiedAmount) &&
      Number.isFinite(bookingAmount) &&
      Math.round(verifiedAmount * 100) ===
        Math.round(bookingAmount * 100)

    const transactionCurrency =
      typeof transaction?.currency === "string"
        ? transaction.currency.trim().toUpperCase()
        : ""

    const paymentVerified =
      transaction?.companyRef === bookingId &&
      transaction.approval?.toUpperCase() === "APPROVED" &&
      transactionCurrency === bookingCurrency &&
      amountMatches

    if (!paymentVerified) {
      console.error("DPO transaction verification mismatch:", {
        bookingId,
        amountMatches,
        bookingCurrency,
        transactionCurrency,
        referenceMatches: transaction?.companyRef === bookingId,
        approved: transaction?.approval?.toUpperCase() === "APPROVED",
      })

      return redirectToCheckout(config.siteUrl, bookingId, false)
    }

    const { error: ledgerError } = await supabaseAdmin
      .from("payment_transactions")
      .upsert(
        {
          booking_id: bookingId,
          user_id: booking.user_id,
          amount: bookingAmount,
          currency: bookingCurrency,
          provider: "dpo",
          provider_reference: transactionToken,
          status: "success",
          idempotency_key: `dpo:${bookingId}:${transactionToken}`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      )

    if (ledgerError) {
      console.error(
        "Verified DPO payment ledger write failed:",
        ledgerError
      )

      return NextResponse.json(
        {
          error:
            "Payment was verified but its ledger record could not be saved.",
        },
        { status: 503 }
      )
    }

    const { data: confirmedBooking, error: updateError } =
      await supabaseAdmin
        .from("bookings")
        .update({
          status: "confirmed",
          payment_status: "paid",
        })
        .eq("id", bookingId)
        .eq("payment_reference", transactionToken)
        .eq("status", "pending_payment")
        .eq("payment_status", "pending")
        .select("id")
        .maybeSingle()

    if (updateError) {
      console.error(
        "DPO verified payment could not be applied to booking:",
        updateError
      )

      return NextResponse.json(
        {
          error:
            "Payment was verified but booking confirmation needs assistance.",
        },
        { status: 503 }
      )
    }

    if (!confirmedBooking) {
      const { data: currentBooking, error: currentBookingError } =
        await supabaseAdmin
          .from("bookings")
          .select("status, payment_status, payment_reference")
          .eq("id", bookingId)
          .maybeSingle()

      if (currentBookingError) {
        console.error("DPO idempotency check failed:", currentBookingError)

        return NextResponse.json(
          { error: "Unable to confirm booking payment." },
          { status: 503 }
        )
      }

      const alreadyConfirmed =
        currentBooking?.status === "confirmed" &&
        currentBooking.payment_status === "paid" &&
        currentBooking.payment_reference === transactionToken

      return redirectToCheckout(
        config.siteUrl,
        bookingId,
        alreadyConfirmed
      )
    }

    return redirectToCheckout(config.siteUrl, bookingId, true)
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith(
        "Supabase admin service configuration is missing:"
      )
    ) {
      console.error(
        "Payment service configuration is incomplete:",
        error.message
      )

      return NextResponse.json(
        { error: "Payment service is not configured." },
        { status: 503 }
      )
    }

    console.error("DPO callback verification failed:", error)

    return NextResponse.json(
      { error: "Unable to verify DPO payment." },
      { status: 502 }
    )
  }
}
