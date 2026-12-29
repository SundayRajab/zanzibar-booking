"use client"

import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/app/lib/supabase"
import { useAuth } from "@/app/lib/AuthContext"

type Listing = {
  id: string
  title: string
  category: string
}

type Booking = {
  id: string
  user_id: string
  listing_id: string
  start_date: string
  end_date: string
  status: string
  payment_status: string
  total_price: number
  currency?: string | null
  customer_name?: string
  customer_email?: string
  customer_phone?: string
  booking_details?: Record<string, unknown>
  created_at: string
  listings?: Listing | null
}

const STATUSES = [
  "all",
  "pending",
  "pending_payment",
  "approved",
  "confirmed",
  "completed",
  "cancelled",
  "rejected",
]

function formatAmount(amount: number, currency?: string | null) {
  if (!currency) {
    return `${Number(amount || 0).toLocaleString("en-US")} — Currency not recorded`
  }

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount || 0)
  } catch {
    return `${currency} ${Number(amount || 0).toLocaleString("en-US")}`
  }
}

function statusClass(status: string) {
  switch (status) {
    case "confirmed":
      return "bg-emerald-50 text-emerald-700 border-emerald-200"
    case "approved":
      return "bg-blue-50 text-blue-700 border-blue-200"
    case "completed":
      return "bg-teal-50 text-teal-700 border-teal-200"
    case "rejected":
    case "cancelled":
      return "bg-red-50 text-red-700 border-red-200"
    default:
      return "bg-amber-50 text-amber-700 border-amber-200"
  }
}

function paymentClass(status: string) {
  if (status === "paid") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200"
  }

  if (status === "refunded") {
    return "bg-zinc-100 text-zinc-600 border-zinc-200"
  }

  return "bg-orange-50 text-orange-700 border-orange-200"
}

export default function AdminBookingsPage() {
  const { user, loading: authLoading } = useAuth()

  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  const fetchBookings = useCallback(async () => {
    const { data: sessionData, error: sessionError } =
      await supabase.auth.getSession()

    if (sessionError || !sessionData.session?.access_token) {
      throw new Error("Your session has expired. Please sign in again.")
    }

    const response = await fetch("/api/admin/bookings?page=1&limit=100", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${sessionData.session.access_token}`,
      },
      cache: "no-store",
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result.error || "Failed to load bookings.")
    }

    setBookings(Array.isArray(result.bookings) ? result.bookings : [])
  }, [])

  useEffect(() => {
    if (authLoading) return

    if (!user) {
      setLoading(false)
      setBookings([])
      return
    }

    let active = true

    const load = async () => {
      setLoading(true)
      setError("")

      try {
        await fetchBookings()
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load bookings."
          )
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void load()

    return () => {
      active = false
    }
  }, [authLoading, user?.id, fetchBookings])

  const updateStatus = async (id: string, value: string) => {
    const booking = bookings.find((item) => item.id === id)
    if (!booking || booking.status === value) return

    const confirmed = window.confirm(
      `Change booking status from "${booking.status}" to "${value}"?`
    )

    if (!confirmed) return

    setUpdatingId(id)
    setError("")

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession()

      if (sessionError || !sessionData.session?.access_token) {
        throw new Error("Your session has expired. Please sign in again.")
      }

      const response = await fetch("/api/admin/bookings", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${sessionData.session.access_token}`,
        },
        body: JSON.stringify({ id, status: value }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Could not update booking.")
      }

      await fetchBookings()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update booking."
      )
    } finally {
      setUpdatingId(null)
    }
  }

  const filteredBookings = bookings.filter(
    (booking) =>
      statusFilter === "all" || booking.status === statusFilter
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#a88b5b]">
            Oceanora Administration
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[#173247]">
            Booking Management
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            Review bookings and manage their operational status.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setLoading(true)
            setError("")
            void fetchBookings()
              .catch((err) =>
                setError(
                  err instanceof Error ? err.message : "Refresh failed."
                )
              )
              .finally(() => setLoading(false))
          }}
          disabled={loading}
          className="rounded-xl border border-[#d9d0bf] bg-white px-4 py-2.5 text-sm font-semibold text-[#173247] transition hover:bg-[#f8f5ef] disabled:opacity-50"
        >
          {loading ? "Loading..." : "Refresh bookings"}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#e8e1d5] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Total loaded
          </p>
          <p className="mt-2 text-2xl font-bold text-[#173247]">
            {bookings.length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e8e1d5] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Pending
          </p>
          <p className="mt-2 text-2xl font-bold text-amber-700">
            {bookings.filter((b) =>
              ["pending", "pending_payment"].includes(b.status)
            ).length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e8e1d5] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Confirmed
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {bookings.filter((b) => b.status === "confirmed").length}
          </p>
        </div>

        <div className="rounded-2xl border border-[#e8e1d5] bg-white p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Paid
          </p>
          <p className="mt-2 text-2xl font-bold text-[#173247]">
            {bookings.filter((b) => b.payment_status === "paid").length}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto pb-2">
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setStatusFilter(status)}
            className={`whitespace-nowrap rounded-full border px-4 py-2 text-sm font-semibold capitalize transition ${
              statusFilter === status
                ? "border-[#173247] bg-[#173247] text-white"
                : "border-[#e8e1d5] bg-white text-zinc-600 hover:bg-[#f8f5ef]"
            }`}
          >
            {status.replaceAll("_", " ")}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e8e1d5] bg-white shadow-sm">
        {loading ? (
          <div className="flex justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#e8e1d5] border-t-[#173247]" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e8e1d5] bg-[#f8f7f3]">
                  {[
                    "Customer / Dates",
                    "Listing",
                    "Booking status",
                    "Payment",
                    "Amount",
                    "Actions",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-4 text-xs font-bold uppercase tracking-wider text-[#526575]"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-[#eee9e0]">
                {filteredBookings.map((booking) => (
                  <tr
                    key={booking.id}
                    className="transition hover:bg-[#fbfaf7]"
                  >
                    <td className="min-w-[190px] px-4 py-4">
                      <p className="text-sm font-bold text-[#173247]">
                        {booking.customer_name || "Guest"}
                      </p>
                      <p className="mt-1 text-xs text-zinc-500">
                        {booking.customer_email || "No email"}
                      </p>
                      <p className="mt-2 text-xs text-zinc-400">
                        {booking.start_date
                          ? new Date(booking.start_date).toLocaleDateString()
                          : "—"}
                        {" – "}
                        {booking.end_date
                          ? new Date(booking.end_date).toLocaleDateString()
                          : "—"}
                      </p>
                    </td>

                    <td className="min-w-[170px] px-4 py-4">
                      <p className="text-sm font-bold text-[#173247]">
                        {booking.listings?.title || "Unknown listing"}
                      </p>
                      <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-[#a88b5b]">
                        {booking.listings?.category || "Uncategorised"}
                      </p>
                    </td>

                    <td className="px-4 py-4">
                      <select
                        value={booking.status}
                        disabled={updatingId === booking.id}
                        onChange={(event) =>
                          void updateStatus(booking.id, event.target.value)
                        }
                        className={`rounded-lg border px-2.5 py-2 text-xs font-bold capitalize outline-none disabled:cursor-wait disabled:opacity-50 ${statusClass(
                          booking.status
                        )}`}
                      >
                        {STATUSES.filter((s) => s !== "all").map((status) => (
                          <option key={status} value={status}>
                            {status.replaceAll("_", " ")}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full border px-3 py-1.5 text-xs font-bold capitalize ${paymentClass(
                          booking.payment_status
                        )}`}
                      >
                        {(booking.payment_status || "unknown").replaceAll(
                          "_",
                          " "
                        )}
                      </span>
                      <p className="mt-1 text-[10px] text-zinc-400">
                        Provider-managed
                      </p>
                    </td>

                    <td className="whitespace-nowrap px-4 py-4">
                      <p className="text-sm font-bold text-[#173247]">
                        {formatAmount(booking.total_price, booking.currency)}
                      </p>
                    </td>

                    <td className="px-4 py-4 text-right">
                      {updatingId === booking.id ? (
                        <span className="text-xs text-zinc-500">
                          Updating...
                        </span>
                      ) : (
                        <span className="text-xs text-zinc-400">
                          Status controls
                        </span>
                      )}
                    </td>
                  </tr>
                ))}

                {filteredBookings.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-16 text-center text-sm text-zinc-500"
                    >
                      No bookings match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <p className="text-xs leading-relaxed text-zinc-500">
        Payment status is read-only here. Successful payments and refunds must
        be recorded through the verified payment-provider workflow.
        This page currently loads up to 100 latest bookings.
      </p>
    </div>
  )
}