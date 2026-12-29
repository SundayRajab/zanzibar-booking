
import { createClient } from "@supabase/supabase-js"
import { NextRequest, NextResponse } from "next/server"
import {
  bookingAccessCookieName,
  isValidGuestBookingAccessToken,
} from "@/app/lib/booking-access"
import { getPesapalTransactionStatus } from "@/app/lib/payments/pesapal"
import { getSupabaseAdmin } from "@/app/lib/admin"

export const dynamic = "force-dynamic"

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

const bookingIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

async function getAuthenticatedUserId(
  request: Request
): Promise<{ userId: string | null; error: string | null }> {
  const authorization = request.headers.get("authorization")

  if (!authorization) {
    return { userId: null, error: null }
  }

  if (!authorization.startsWith("Bearer ")) {
    return { userId: null, error: "Invalid authorization header." }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    return {
      userId: null,
      error: "Authentication service is not configured.",
    }
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(
    authorization.slice("Bearer ".length)
  )

  if (error || !user) {
    return { userId: null, error: "Invalid or expired session." }
  }

  return { userId: user.id, error: null }
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json()

    const bookingId =
      isRecord(body) && typeof body.booking_id === "string"
        ? body.booking_id
        : ""

    const orderTrackingId =
      isRecord(body) && typeof body.order_tracking_id === "string"
        ? body.order_tracking_id.trim()
        : ""

    if (!bookingIdPattern.test(bookingId) || !orderTrackingId) {
      return NextResponse.json(
        { verified: false, message: "Invalid payment reference." },
        { status: 400 }
      )
    }

    if (orderTrackingId.length > 200) {
      return NextResponse.json(
        { verified: false, message: "Invalid payment reference." },
        { status: 400 }
      )
    }

    const { userId, error: authError } =
      await getAuthenticatedUserId(request)

    if (authError) {
      return NextResponse.json(
        { verified: false, message: authError },
        { status: 401 }
      )
    }

    const guestToken = request.cookies.get(
      bookingAccessCookieName(bookingId)
    )?.value

    const hasGuestAccess = guestToken
      ? isValidGuestBookingAccessToken(guestToken, bookingId)
      : false

    const supabaseAdmin = getSupabaseAdmin()

    const { data: booking, error: bookingError } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, user_id, status, payment_status, payment_reference, total_price, currency"
      )
      .eq("id", bookingId)
      .maybeSingle()

    if (bookingError) {
      console.error(
        "Pesapal verification booking lookup failed:",
        bookingError
      )

      return NextResponse.json(
        { verified: false, message: "Unable to retrieve booking details." },
        { status: 503 }
      )
    }

    if (
      !booking ||
      (userId
        ? booking.user_id !== userId && !hasGuestAccess
        : !hasGuestAccess)
    ) {
      return NextResponse.json(
        { verified: false, message: "Booking not found." },
        { status: 404 }
      )
    }

    if (
      booking.status === "confirmed" &&
      booking.payment_status === "paid" &&
      booking.payment_reference === orderTrackingId
    ) {
      return NextResponse.json(
        { verified: true, message: "Payment has already been verified." },
        { headers: { "Cache-Control": "no-store" } }
      )
    }

    if (
      booking.status !== "pending_payment" ||
      booking.payment_status !== "pending" ||
      booking.payment_reference !== orderTrackingId
    ) {
      return NextResponse.json(
        {
          verified: false,
          message:
            "This payment does not match the current booking payment session.",
        },
        { status: 409 }
      )
    }

    const currency = String(booking.currency ?? "")
      .trim()
      .toUpperCase()

    if (!/^[A-Z]{3}$/.test(currency)) {
      console.error("Booking has no valid payment currency:", bookingId)

      return NextResponse.json(
        {
          verified: false,
          message: "This booking has no valid payment currency.",
        },
        { status: 409 }
      )
    }

    const transaction =
      await getPesapalTransactionStatus(orderTrackingId)

    const statusCode = Number(transaction.status_code)

    if (statusCode !== 1) {
      return NextResponse.json(
        {
          verified: false,
          message:
            transaction.payment_status_description ||
            "Pesapal has not confirmed this payment yet.",
        },
        { headers: { "Cache-Control": "no-store" } }
      )
    }

    const verifiedAmount =
      transaction.amount === undefined || transaction.amount === null
        ? Number.NaN
        : Number(transaction.amount)

    const bookingAmount = Number(booking.total_price)

    const amountMatches =
      Number.isFinite(verifiedAmount) &&
      Number.isFinite(bookingAmount) &&
      Math.round(verifiedAmount * 100) ===
        Math.round(bookingAmount * 100)

    const currencyMatches =
      typeof transaction.currency === "string" &&
      transaction.currency.trim().toUpperCase() === currency

    const referenceMatches =
      transaction.merchant_reference === bookingId

    const trackingIdMatches =
      transaction.order_tracking_id === orderTrackingId

    if (
      !amountMatches ||
      !currencyMatches ||
      !referenceMatches ||
      !trackingIdMatches
    ) {
      console.error("Pesapal transaction details did not match booking:", {
        bookingId,
        amountMatches,
        currencyMatches,
        referenceMatches,
        trackingIdMatches,
        bookingCurrency: currency,
        transactionCurrency: transaction.currency,
      })

      return NextResponse.json(
        {
          verified: false,
          message: "Payment details could not be matched to this booking.",
        },
        { status: 409 }
      )
    }

    const { error: ledgerError } = await supabaseAdmin
      .from("payment_transactions")
      .upsert(
        {
          booking_id: bookingId,
          user_id: booking.user_id,
          amount: bookingAmount,
          currency,
          provider: "pesapal",
          provider_reference: orderTrackingId,
          status: "success",
          idempotency_key: `pesapal:${bookingId}:${orderTrackingId}`,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      )

    if (ledgerError) {
      console.error(
        "Verified Pesapal payment ledger write failed:",
        ledgerError
      )

      return NextResponse.json(
        {
          verified: false,
          message:
            "Payment was verified but its payment record could not be saved.",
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
        .eq("payment_reference", orderTrackingId)
        .eq("status", "pending_payment")
        .eq("payment_status", "pending")
        .select("id")
        .maybeSingle()

    if (updateError) {
      console.error(
        "Pesapal verified payment could not be applied to booking:",
        updateError
      )

      return NextResponse.json(
        {
          verified: false,
          message:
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
        console.error(
          "Pesapal idempotency check failed:",
          currentBookingError
        )

        return NextResponse.json(
          { verified: false, message: "Unable to confirm booking payment." },
          { status: 503 }
        )
      }

      const alreadyConfirmed =
        currentBooking?.status === "confirmed" &&
        currentBooking.payment_status === "paid" &&
        currentBooking.payment_reference === orderTrackingId

      if (!alreadyConfirmed) {
        return NextResponse.json(
          {
            verified: false,
            message:
              "Payment verification succeeded, but booking confirmation is pending assistance.",
          },
          { status: 503 }
        )
      }
    }

    return NextResponse.json(
      {
        verified: true,
        message: "Payment verified and booking confirmed.",
      },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith(
        "Supabase admin service configuration is missing"
      )
    ) {
      console.error("Payment service configuration is incomplete.")

      return NextResponse.json(
        { verified: false, message: "Payment service is not configured." },
        { status: 503 }
      )
    }

    console.error("Pesapal payment verification failed:", error)

    return NextResponse.json(
      {
        verified: false,
        message: "Unable to verify Pesapal payment right now.",
      },
      { status: 502 }
    )
  }
}
