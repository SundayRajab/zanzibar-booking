
"use client"

import { Suspense, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { supabase } from "../../lib/supabase"

type BookingConfirmation = {
  id: string
  status: string
  payment_status: string | null
  payment_reference: string | null
  start_date: string
  total_price: number
  listings: { title: string } | { title: string }[] | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isBookingConfirmation(value: unknown): value is BookingConfirmation {
  if (!isRecord(value)) return false

  const listings = value.listings
  const validListing = (listing: unknown) =>
    isRecord(listing) && typeof listing.title === "string"

  return (
    typeof value.id === "string" &&
    typeof value.status === "string" &&
    (typeof value.payment_status === "string" || value.payment_status === null) &&
    (typeof value.payment_reference === "string" || value.payment_reference === null) &&
    typeof value.start_date === "string" &&
    typeof value.total_price === "number" &&
    (
      listings === null ||
      validListing(listings) ||
      (Array.isArray(listings) && listings.every(validListing))
    )
  )
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] flex flex-col justify-center items-center">
          <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-4" />
          <p className="text-zinc-500 font-medium">Loading your reservation...</p>
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  )
}

function CheckoutSuccessContent() {
  const searchParams = useSearchParams()

  const bookingId = searchParams.get("booking_id")
  const provider = searchParams.get("provider")
  const orderTrackingId =
    searchParams.get("OrderTrackingId") ||
    searchParams.get("orderTrackingId") ||
    searchParams.get("order_tracking_id")

  const [hasLoaded, setHasLoaded] = useState(false)
  const [booking, setBooking] = useState<BookingConfirmation | null>(null)
  const [verificationMessage, setVerificationMessage] = useState("")
  const [isVerifying, setIsVerifying] = useState(false)

  const ticketNo = bookingId?.substring(0, 6).toUpperCase() || ""

  useEffect(() => {
    if (!bookingId) {
      setHasLoaded(true)
      return
    }

    let cancelled = false

    const loadBooking = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession()

        const headers: HeadersInit = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : {}

        // Pesapal must be verified on the server.
        // Returning to this page is NOT proof of payment.
        if (provider === "pesapal") {
          if (!orderTrackingId) {
            setVerificationMessage(
              "We received your return from Pesapal, but the transaction reference is missing. Your payment has not been confirmed."
            )
          } else {
            setIsVerifying(true)

            try {
              const verifyResponse = await fetch(
                "/api/checkout/pesapal/verify",
                {
                  method: "POST",
                  headers: {
                    ...headers,
                    "Content-Type": "application/json",
                  },
                  credentials: "same-origin",
                  cache: "no-store",
                  body: JSON.stringify({
                    booking_id: bookingId,
                    order_tracking_id: orderTrackingId,
                  }),
                }
              )

              const verifyResult: unknown = await verifyResponse.json()

              if (!verifyResponse.ok) {
                const message =
                  isRecord(verifyResult) &&
                  typeof verifyResult.message === "string"
                    ? verifyResult.message
                    : "We could not verify your Pesapal payment yet."

                setVerificationMessage(message)
              } else if (
                isRecord(verifyResult) &&
                verifyResult.verified === true
              ) {
                setVerificationMessage(
                  "Your payment has been verified successfully."
                )
              } else {
                setVerificationMessage(
                  isRecord(verifyResult) &&
                  typeof verifyResult.message === "string"
                    ? verifyResult.message
                    : "Your payment is still being processed. Booking confirmation is pending verification."
                )
              }
            } catch (error) {
              console.error("Pesapal verification request failed:", error)
              setVerificationMessage(
                "We could not reach the payment verification service. Your booking remains unconfirmed until payment is verified."
              )
            } finally {
              if (!cancelled) setIsVerifying(false)
            }
          }
        }

        // Always retrieve the booking status from our own server.
        const response = await fetch(`/api/bookings/${bookingId}`, {
          headers,
          credentials: "same-origin",
          cache: "no-store",
        })

        const result: unknown = await response.json()

        if (cancelled) return

        if (
          response.ok &&
          isRecord(result) &&
          isBookingConfirmation(result.booking)
        ) {
          setBooking(result.booking)
        }
      } catch (error) {
        console.error("Failed to fetch booking details:", error)
      } finally {
        if (!cancelled) setHasLoaded(true)
      }
    }

    void loadBooking()

    return () => {
      cancelled = true
    }
  }, [bookingId, provider, orderTrackingId])

  if (bookingId && !hasLoaded) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] flex flex-col justify-center items-center">
        <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-4" />
        <p className="text-zinc-500 font-medium">
          Loading your reservation...
        </p>
      </div>
    )
  }

  if (!booking) {
    return (
      <div className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] flex flex-col justify-center items-center py-12 px-6 text-center">
        <div className="text-red-500 text-6xl mb-4">⚠️</div>
        <h1 className="text-2xl font-bold mb-2">Booking Not Found</h1>
        <p className="text-zinc-500 mb-6 font-medium">
          We couldn&apos;t retrieve your booking details. Please check your
          email or dashboard.
        </p>
        <Link
          href="/dashboard"
          className="px-10 py-3 bg-black dark:bg-white text-white dark:text-black font-bold rounded-full transition-transform active:scale-95 shadow-xl"
        >
          Go to Dashboard
        </Link>
      </div>
    )
  }

  const paymentConfirmed =
    booking.payment_status === "paid" &&
    booking.status === "confirmed"

  const listing = Array.isArray(booking.listings)
    ? booking.listings[0]
    : booking.listings

  const statusLabel = paymentConfirmed
    ? "Verified"
    : booking.payment_status || "Pending"

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-[#0a0a0a] py-20 px-6 font-sans flex items-center justify-center">
      <div className="max-w-md w-full relative">
        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-3xl pt-10 px-8 pb-8 relative overflow-hidden shadow-2xl">
          <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-500 to-cyan-400" />

          <div className="flex justify-center mb-6">
            <div
              className={`w-20 h-20 rounded-full flex items-center justify-center border-4 border-white shadow-lg ${
                paymentConfirmed
                  ? "bg-green-100 text-green-600 shadow-green-500/20"
                  : "bg-amber-100 text-amber-600 shadow-amber-500/10"
              }`}
            >
              {paymentConfirmed ? (
                <svg
                  className="w-10 h-10"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={3}
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              ) : (
                <svg
                  className="w-10 h-10"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M12 8v4m0 4h.01M12 3a9 9 0 100 18 9 9 0 000-18z"
                  />
                </svg>
              )}
            </div>
          </div>

          <h1 className="text-3xl font-extrabold text-center text-black dark:text-white mb-2">
            {paymentConfirmed ? "Payment Confirmed" : "Booking Received"}
          </h1>

          <p className="text-center text-zinc-500 dark:text-zinc-400 text-sm mb-6 leading-relaxed">
            {paymentConfirmed ? (
              <>
                Your booking at <strong>{listing?.title}</strong> is confirmed.
              </>
            ) : (
              <>
                Your booking at <strong>{listing?.title}</strong> has been
                received but is not confirmed yet.
              </>
            )}
          </p>

          {isVerifying && (
            <div className="mb-6 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 p-4 text-center">
              <div className="w-6 h-6 border-2 border-blue-200 border-t-blue-600 rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm font-semibold text-blue-800 dark:text-blue-300">
                Verifying your Pesapal payment...
              </p>
            </div>
          )}

          {!paymentConfirmed && verificationMessage && (
            <div className="mb-6 rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-4">
              <p className="text-sm text-amber-800 dark:text-amber-300 text-center">
                {verificationMessage}
              </p>
            </div>
          )}

          <div className="space-y-4">
            <div className="flex justify-between items-end border-b border-dashed border-zinc-200 dark:border-zinc-800 pb-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-zinc-400 font-bold mb-1">
                  Ticket Number
                </p>
                <p className="text-xl font-bold text-black dark:text-white font-mono">
                  {ticketNo}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs uppercase tracking-widest text-zinc-400 font-bold mb-1">
                  Status
                </p>
                <span
                  className={`px-2 py-0.5 text-xs font-bold rounded uppercase tracking-tighter ${
                    paymentConfirmed
                      ? "bg-green-100 text-green-700"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pb-4 border-b border-dashed border-zinc-200 dark:border-zinc-800">
              <div>
                <p className="text-xs uppercase tracking-widest text-zinc-400 font-bold mb-1">
                  Check-in
                </p>
                <p className="text-sm font-bold text-black dark:text-white">
                  {new Date(booking.start_date).toLocaleDateString()}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs uppercase tracking-widest text-zinc-400 font-bold mb-1">
                  {paymentConfirmed ? "Total Paid" : "Total Due"}
                </p>
                <p className="text-sm font-bold text-black dark:text-white">
                  ${booking.total_price}
                </p>
              </div>
            </div>

            <div className="pt-2 text-center">
              <p className="text-[10px] uppercase tracking-widest text-zinc-400 font-bold mb-1">
                Transaction Ref
              </p>
              <p className="text-[11px] font-mono text-zinc-500 dark:text-zinc-500 truncate px-4">
                {booking.payment_reference || "Not available"}
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-between items-center -my-3 relative z-10 px-8">
          <div className="w-6 h-6 bg-zinc-50 dark:bg-[#0a0a0a] rounded-full -ml-11 border-r border-zinc-200 dark:border-zinc-800 absolute left-0 shadow-inner" />
          <div className="w-full border-t-[3px] border-dashed border-zinc-200 dark:border-zinc-800" />
          <div className="w-6 h-6 bg-zinc-50 dark:bg-[#0a0a0a] rounded-full -mr-11 border-l border-zinc-200 dark:border-zinc-800 absolute right-0 shadow-inner" />
        </div>

        <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-b-3xl p-8 pt-10 shadow-2xl flex flex-col items-center">
          <div className="w-full h-12 flex justify-center items-center opacity-30 dark:filter dark:invert transition-opacity hover:opacity-50 grayscale">
            <div className="flex gap-1 h-full w-full justify-center">
              {[...Array(30)].map((_, i) => (
                <div
                  key={i}
                  className={`w-[2px] bg-black ${
                    i % 3 === 0 ? "h-full" : i % 2 === 0 ? "h-3/4" : "h-1/2"
                  }`}
                />
              ))}
            </div>
          </div>

          <Link
            href="/dashboard"
            className="w-full mt-8 bg-black dark:bg-white text-white dark:text-black text-center py-4 rounded-2xl font-bold transition-all active:scale-95 shadow-xl hover:shadow-black/20 text-sm"
          >
            Manage My Trips
          </Link>
        </div>
      </div>
    </div>
  )
}
