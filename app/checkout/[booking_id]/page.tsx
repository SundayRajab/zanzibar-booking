"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  CreditCard,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import ListingImage from "@/app/components/ListingImage";
import { supabase } from "@/app/lib/supabase";

type CheckoutListing = {
  id: string;
  title: string;
  category: string | null;
  images: string[] | null;
  location: string | null;
  details: Record<string, unknown> | null;
};

type CheckoutBooking = {
  id: string;
  listing_id: string;
  customer_name: string;
  start_date: string;
  end_date: string;
  status: string;
  payment_status: string;
  payment_reference: string | null;
  total_price: number;
  currency: string | null;
  booking_details: Record<string, unknown> | null;
  created_at: string;
  payment_expires_at: string | null;
  listings: CheckoutListing | CheckoutListing[] | null;
};

type PaymentAvailability = {
  configured: boolean;
  currency: string | null;
};

type CategoryKind = "hotel" | "tour" | "car" | "bungalow" | "other";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCheckoutListing(value: unknown): value is CheckoutListing {
  return isRecord(value)
    && typeof value.id === "string"
    && typeof value.title === "string"
    && (typeof value.category === "string" || value.category === null)
    && (value.images === null || (
      Array.isArray(value.images)
      && value.images.every((image) => typeof image === "string")
    ))
    && (typeof value.location === "string" || value.location === null)
    && (value.details === null || isRecord(value.details));
}

function isCheckoutBooking(value: unknown): value is CheckoutBooking {
  if (!isRecord(value)) return false;

  return typeof value.id === "string"
    && typeof value.listing_id === "string"
    && typeof value.customer_name === "string"
    && typeof value.start_date === "string"
    && typeof value.end_date === "string"
    && typeof value.status === "string"
    && typeof value.payment_status === "string"
    && (typeof value.payment_reference === "string" || value.payment_reference === null)
    && typeof value.total_price === "number"
    && (typeof value.currency === "string" || value.currency === null)
    && (value.booking_details === null || isRecord(value.booking_details))
    && typeof value.created_at === "string"
    && (typeof value.payment_expires_at === "string" || value.payment_expires_at === null)
    && (
      value.listings === null
      || isCheckoutListing(value.listings)
      || (
        Array.isArray(value.listings)
        && value.listings.every(isCheckoutListing)
      )
    );
}

function isPaymentAvailability(value: unknown): value is PaymentAvailability {
  return isRecord(value)
    && typeof value.configured === "boolean"
    && (typeof value.currency === "string" || value.currency === null);
}

function getCategoryKind(category: string | null | undefined): CategoryKind {
  const normalized = category?.toLowerCase() ?? "";

  if (normalized.includes("hotel") || normalized.includes("apartment")) return "hotel";
  if (normalized.includes("tour")) return "tour";
  if (normalized.includes("car")) return "car";
  if (normalized.includes("bungalow")) return "bungalow";

  return "other";
}

function categoryLabel(kind: CategoryKind, category: string | null | undefined): string {
  if (category?.trim()) return category;
  if (kind === "hotel") return "Hotel";
  if (kind === "tour") return "Tour";
  if (kind === "car") return "Car rental";
  if (kind === "bungalow") return "Bungalow";

  return "Travel";
}

function statusLabel(status: string): string {
  return status.replaceAll("_", " ");
}

function bookingStatusClasses(status: string): string {
  const normalized = status.toLowerCase();

  if (
    normalized === "confirmed"
    || normalized === "approved"
    || normalized === "completed"
  ) {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }

  if (normalized === "pending_payment" || normalized === "pending") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }

  if (
    normalized === "cancelled"
    || normalized === "rejected"
    || normalized === "expired"
  ) {
    return "border-rose-200 bg-rose-50 text-rose-800";
  }

  return "border-zinc-200 bg-zinc-100 text-zinc-700";
}

function paymentStatusClasses(status: string): string {
  const normalized = status.toLowerCase();

  if (normalized === "paid") return "border-emerald-200 bg-emerald-50 text-emerald-800";
  if (normalized === "pending") return "border-amber-200 bg-amber-50 text-amber-800";
  if (normalized === "failed" || normalized === "refunded") {
    return "border-rose-200 bg-rose-50 text-rose-800";
  }

  return "border-zinc-200 bg-zinc-100 text-zinc-700";
}

function formatDate(value: string, options?: Intl.DateTimeFormatOptions): string {
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);

  if (Number.isNaN(date.getTime())) return "Date unavailable";

  return date.toLocaleDateString(
    "en-US",
    options ?? { month: "short", day: "numeric", year: "numeric" },
  );
}

function getDetailValue(
  details: Record<string, unknown> | null | undefined,
  key: string,
): string | null {
  const value = details?.[key];

  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";

  return null;
}

function travelDuration(startDate: string, endDate: string): number | null {
  const days = (
    Date.parse(`${endDate}T00:00:00Z`)
    - Date.parse(`${startDate}T00:00:00Z`)
  ) / 86_400_000;

  return Number.isFinite(days) && days > 0 ? days : null;
}

function formatCurrency(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-US", {
      maximumFractionDigits: 2,
    })}`;
  }
}

function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function Detail({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;

  return (
    <div>
      <dt className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
        {label}
      </dt>
      <dd className="mt-1 break-words text-sm font-semibold text-zinc-900 dark:text-white">
        {value}
      </dd>
    </div>
  );
}

export default function CheckoutPortal() {
  const { booking_id } = useParams<{ booking_id: string }>();

  const [booking, setBooking] = useState<CheckoutBooking | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [paymentError, setPaymentError] = useState("");

  const [pesapalAvailability, setPesapalAvailability] =
    useState<PaymentAvailability | null>(null);

  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [paying, setPaying] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;

    const loadBooking = async () => {
      setLoading(true);
      setLoadError("");

      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError) throw sessionError;
        if (!booking_id) throw new Error("A booking reference is required.");

        const headers = session?.access_token
          ? { Authorization: `Bearer ${session.access_token}` }
          : undefined;

        const response = await fetch(`/api/bookings/${booking_id}`, {
          headers,
          cache: "no-store",
        });

        const result: unknown = await response.json();

        if (!response.ok) {
          const message = isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Unable to retrieve this reservation.";

          throw new Error(message);
        }

        if (!isRecord(result) || !isCheckoutBooking(result.booking)) {
          throw new Error("The reservation response was invalid.");
        }

        if (active) setBooking(result.booking);
      } catch (error) {
        if (!active) return;

        console.error("Booking retrieval failed:", error);
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to retrieve this reservation.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadBooking();

    return () => {
      active = false;
    };
  }, [booking_id, reloadKey]);

  useEffect(() => {
    let active = true;

    setAvailabilityLoading(true);
    setAvailabilityError("");
    setPesapalAvailability(null);

    const loadAvailability = async (): Promise<PaymentAvailability> => {
      const response = await fetch("/api/checkout/pesapal/session", {
        cache: "no-store",
      });

      const result: unknown = await response.json();

      if (!response.ok || !isPaymentAvailability(result)) {
        throw new Error("Pesapal availability could not be verified.");
      }

      return result;
    };

    loadAvailability()
      .then((result) => {
        if (active) setPesapalAvailability(result);
      })
      .catch((error: unknown) => {
        if (!active) return;

        console.error("Pesapal availability check failed:", error);
        setAvailabilityError(
          error instanceof Error
            ? error.message
            : "We couldn’t verify Pesapal availability.",
        );
      })
      .finally(() => {
        if (active) setAvailabilityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [reloadKey]);

  useEffect(() => {
    if (
      !booking?.payment_expires_at
      || booking.status !== "pending_payment"
      || booking.payment_status === "paid"
    ) {
      setRemainingSeconds(null);
      return;
    }

    const expiresAt = Date.parse(booking.payment_expires_at);

    if (!Number.isFinite(expiresAt)) {
      setRemainingSeconds(null);
      return;
    }

    const updateCountdown = () => {
      const remaining = Math.max(
        0,
        Math.ceil((expiresAt - Date.now()) / 1000),
      );

      setRemainingSeconds(remaining);

      if (remaining === 0) window.clearInterval(timer);
    };

    const timer = window.setInterval(updateCountdown, 1000);
    updateCountdown();

    return () => window.clearInterval(timer);
  }, [booking]);

  const listing = booking
    ? Array.isArray(booking.listings)
      ? booking.listings[0] ?? null
      : booking.listings
    : null;

  const kind = getCategoryKind(listing?.category);
  const isPaid = booking?.payment_status === "paid";
  const paymentVerified = isPaid && booking?.status === "confirmed";

  const expiryTimestamp = booking?.payment_expires_at
    ? Date.parse(booking.payment_expires_at)
    : Number.NaN;

  const deadlineExpired =
    Number.isFinite(expiryTimestamp) && expiryTimestamp <= Date.now();

  const isExpired = Boolean(
    booking && (
      booking.status === "expired"
      || (
        booking.status === "pending_payment"
        && !isPaid
        && (deadlineExpired || remainingSeconds === 0)
      )
    ),
  );

  const hasValidDeadline = Number.isFinite(expiryTimestamp);
  const canStartSession = booking?.payment_status === "unpaid";
  const paymentAvailability = pesapalAvailability;

  const currency = typeof booking?.currency === "string"
    && /^[A-Z]{3}$/.test(booking.currency)
    ? booking.currency
    : null;

  const providerCurrency =
    typeof paymentAvailability?.currency === "string"
    && /^[A-Z]{3}$/.test(paymentAvailability.currency)
      ? paymentAvailability.currency
      : null;

  const currencyMatches = Boolean(
    currency
    && providerCurrency
    && currency === providerCurrency,
  );

  const canPay = Boolean(
    booking
    && booking.status === "pending_payment"
    && canStartSession
    && paymentAvailability?.configured
    && currencyMatches
    && hasValidDeadline
    && !isExpired,
  );

  const amountLabel = useMemo(
    () => booking && currency
      ? formatCurrency(booking.total_price, currency)
      : "Currency unavailable",
    [booking, currency],
  );

  const travelDetails = useMemo(() => {
    if (!booking) return [];

    const items: { label: string; value: string | null }[] = [];

    if (kind === "tour") {
      items.push({
        label: "Experience date",
        value: formatDate(booking.start_date),
      });

      const participants = getDetailValue(booking.booking_details, "tickets");

      items.push({
        label: "Participants",
        value: participants
          ? `${participants} ${Number(participants) === 1 ? "person" : "people"}`
          : null,
      });

      items.push({
        label: "Duration",
        value: getDetailValue(listing?.details, "duration"),
      });
    } else {
      items.push({
        label: kind === "car" ? "Pick-up date" : "Check-in",
        value: formatDate(booking.start_date),
      });

      items.push({
        label: kind === "car" ? "Return date" : "Check-out",
        value: formatDate(booking.end_date),
      });

      const duration = travelDuration(booking.start_date, booking.end_date);

      if (duration) {
        items.push({
          label: kind === "car" ? "Rental duration" : "Stay length",
          value: `${duration} ${
            kind === "car"
              ? duration === 1 ? "day" : "days"
              : duration === 1 ? "night" : "nights"
          }`,
        });
      }

      if (kind === "car") {
        for (const [label, key] of [
          ["Seats", "seats"],
          ["Transmission", "transmission"],
          ["Fuel", "fuel_type"],
          ["Year", "year"],
        ]) {
          items.push({
            label,
            value: getDetailValue(listing?.details, key),
          });
        }
      } else {
        const guests = getDetailValue(booking.booking_details, "guests");

        items.push({
          label: "Guests",
          value: guests
            ? `${guests} ${Number(guests) === 1 ? "guest" : "guests"}`
            : null,
        });

        items.push({
          label: "Room type",
          value: getDetailValue(booking.booking_details, "room_type"),
        });
      }
    }

    return items.filter((item) => item.value);
  }, [booking, kind, listing]);

  const handlePayNow = async () => {
    if (!booking || !canPay || paying) return;

    setPaying(true);
    setPaymentError("");

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError) throw sessionError;

      const response = await fetch("/api/checkout/pesapal/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({ bookingId: booking.id }),
      });

      const result: unknown = await response.json();

      if (
        !response.ok
        || !isRecord(result)
        || typeof result.url !== "string"
      ) {
        const message =
          isRecord(result) && typeof result.error === "string"
            ? result.error
            : "Unable to start secure payment.";

        throw new Error(message);
      }

      const paymentUrl = new URL(result.url);

      if (paymentUrl.protocol !== "https:") {
        throw new Error("The payment provider returned an invalid URL.");
      }

      const isPesapalHost =
        paymentUrl.hostname === "pesapal.com"
        || paymentUrl.hostname.endsWith(".pesapal.com");

      if (!isPesapalHost) {
        throw new Error("Pesapal returned an invalid payment page.");
      }

      window.location.assign(paymentUrl.toString());
    } catch (error) {
      console.error("Payment initiation failed:", error);

      setPaymentError(
        error instanceof Error
          ? error.message
          : "Unable to start secure payment.",
      );

      setPaying(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-5rem)] bg-zinc-50 px-5 py-12 dark:bg-[#0a0a0a] sm:px-8">
        <div className="mx-auto max-w-7xl animate-pulse space-y-8">
          <div className="h-28 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="h-[460px] rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
            <div className="h-80 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
          </div>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <main className="flex min-h-[calc(100vh-5rem)] items-center justify-center bg-zinc-50 px-5 py-12 dark:bg-[#0a0a0a]">
        <section
          role="alert"
          className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-7 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-10"
        >
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-white">
            Reservation unavailable
          </h1>

          <p className="mt-3 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
            {loadError || "We couldn’t retrieve this reservation. Check the booking reference or try again."}
          </p>

          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-900"
          >
            Try again
          </button>
        </section>
      </main>
    );
  }

  const isPendingBooking = booking.status === "pending_payment";

  const deadlineDate = booking.payment_expires_at
    ? new Date(booking.payment_expires_at)
    : null;

  const deadlineText =
    deadlineDate && !Number.isNaN(deadlineDate.getTime())
      ? deadlineDate.toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        })
      : null;

  const progress = [
    { label: "Review booking", complete: true, current: false },
    { label: "Payment", complete: isPaid, current: isPendingBooking && !isPaid },
    { label: "Verified", complete: paymentVerified, current: isPaid && !paymentVerified },
  ];

  return (
    <main className="min-h-[calc(100vh-5rem)] bg-zinc-50 text-zinc-900 dark:bg-[#0a0a0a] dark:text-white">
      <div className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-800 dark:text-cyan-300">
              Oceanora checkout
            </p>

            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
              Review your booking
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
              Check your travel details and payment status before continuing.
            </p>
          </div>

          <Link
            href="/dashboard/bookings"
            className="text-sm font-semibold text-blue-800 underline underline-offset-4 hover:text-blue-950 dark:text-cyan-300 dark:hover:text-cyan-100"
          >
            My bookings
          </Link>
        </header>

        <ol
          aria-label="Checkout progress"
          className="mt-8 grid grid-cols-3 border-y border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
        >
          {progress.map((step, index) => (
            <li
              key={step.label}
              aria-current={step.current ? "step" : undefined}
              className={`flex min-w-0 items-center gap-2 border-r border-zinc-200 px-3 py-4 last:border-r-0 dark:border-zinc-800 sm:gap-3 sm:px-5 ${
                step.current
                  ? "text-blue-900 dark:text-cyan-200"
                  : "text-zinc-500 dark:text-zinc-400"
              }`}
            >
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  step.complete
                    ? "bg-blue-800 text-white"
                    : step.current
                      ? "border border-blue-800 text-blue-800 dark:border-cyan-300 dark:text-cyan-300"
                      : "border border-zinc-300 text-zinc-500 dark:border-zinc-700"
                }`}
              >
                {step.complete
                  ? <Check aria-hidden="true" className="h-4 w-4" />
                  : `0${index + 1}`}
              </span>

              <span className="truncate text-xs font-semibold sm:text-sm">
                {step.label}
              </span>
            </li>
          ))}
        </ol>

        <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="space-y-6">
            <section
              aria-labelledby="booking-summary-title"
              className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="grid sm:grid-cols-[220px_minmax(0,1fr)]">
                <div className="relative aspect-[16/10] overflow-hidden bg-zinc-100 dark:bg-zinc-800 sm:aspect-auto sm:min-h-56">
                  <ListingImage
                    images={listing?.images}
                    title={listing?.title || "Booked listing"}
                    className="h-full w-full"
                  />
                </div>

                <div className="min-w-0 p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-900 dark:bg-blue-950/60 dark:text-cyan-200">
                      {categoryLabel(kind, listing?.category)}
                    </span>

                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Booking reference
                    </span>
                  </div>

                  <p className="mt-1 break-all font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {booking.id}
                  </p>

                  <h2
                    id="booking-summary-title"
                    className="mt-3 text-xl font-bold leading-snug text-zinc-950 dark:text-white sm:text-2xl"
                  >
                    {listing?.title || "Listing details unavailable"}
                  </h2>

                  <p className="mt-2 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                    <MapPin
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-blue-800 dark:text-cyan-300"
                    />
                    {listing?.location || "Location not provided"}
                  </p>
                </div>
              </div>

              <div className="border-t border-zinc-100 px-5 py-5 dark:border-zinc-800 sm:px-6">
                <h3 className="text-sm font-bold text-zinc-950 dark:text-white">
                  Booking and payment status
                </h3>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${bookingStatusClasses(booking.status)}`}>
                    Booking · {statusLabel(booking.status)}
                  </span>

                  <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold capitalize ${paymentStatusClasses(booking.payment_status)}`}>
                    Payment · {statusLabel(booking.payment_status)}
                  </span>
                </div>
              </div>
            </section>

            <section
              aria-labelledby="travel-details-title"
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
            >
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-cyan-300">
                  <CalendarDays aria-hidden="true" className="h-5 w-5" />
                </span>

                <div>
                  <h2 id="travel-details-title" className="font-bold text-zinc-950 dark:text-white">
                    Customer and travel details
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Information attached to this booking request.
                  </p>
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-5 border-t border-zinc-100 pt-5 dark:border-zinc-800 sm:grid-cols-3">
                <div>
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    <UserRound aria-hidden="true" className="h-3.5 w-3.5" />
                    Customer
                  </dt>

                  <dd className="mt-1 break-words text-sm font-semibold text-zinc-900 dark:text-white">
                    {booking.customer_name}
                  </dd>
                </div>

                {travelDetails.map((detail) => (
                  <Detail key={detail.label} {...detail} />
                ))}
              </dl>
            </section>

            <section
              aria-labelledby="payment-security-title"
              className="rounded-2xl border border-blue-100 bg-blue-50/70 p-5 dark:border-blue-900/60 dark:bg-blue-950/30 sm:p-6"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-800 dark:bg-blue-950 dark:text-cyan-300">
                  <ShieldCheck aria-hidden="true" className="h-5 w-5" />
                </span>

                <div>
                  <h2 id="payment-security-title" className="font-bold text-blue-950 dark:text-blue-100">
                    Payment security and verification
                  </h2>

                  <p className="mt-2 text-sm leading-6 text-blue-900/80 dark:text-blue-100/80">
                    Payments are processed through Pesapal&apos;s secure hosted checkout.
                    Oceanora does not collect or store your card details.
                    Your payment remains pending until Pesapal verifies the transaction.
                    Booking and payment statuses are displayed separately.
                  </p>
                </div>
              </div>
            </section>
          </div>

          <aside className="space-y-5 lg:sticky lg:top-24">
            <section
              aria-labelledby="payment-summary-title"
              className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 sm:p-6"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-600 dark:text-zinc-300">
                <CreditCard aria-hidden="true" className="h-4 w-4 text-blue-800 dark:text-cyan-300" />
                Payment summary
              </div>

              <h2 id="payment-summary-title" className="sr-only">
                Payment summary
              </h2>

              <div className="mt-5 border-y border-zinc-100 py-5 dark:border-zinc-800">
                <p className="text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  Total amount
                </p>

                <p className="mt-2 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
                  {amountLabel}
                </p>

                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  {currency || "Booking currency unavailable"} · {listing?.title || "Zanzibar booking"}
                </p>
              </div>

              {isPendingBooking && deadlineText && !isPaid && (
                <div
                  className={`mt-5 flex items-center justify-between gap-3 rounded-xl border p-4 ${
                    isExpired
                      ? "border-rose-200 bg-rose-50 text-rose-900"
                      : "border-amber-200 bg-amber-50 text-amber-950"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">Payment deadline</p>
                    <p className="mt-1 text-xs opacity-80">
                      Closes {deadlineText}
                    </p>
                  </div>

                  <div
                    className="flex shrink-0 items-center gap-1.5 font-mono text-lg font-bold tabular-nums"
                    aria-live="polite"
                  >
                    <Clock3 aria-hidden="true" className="h-4 w-4" />
                    {remainingSeconds === null
                      ? "--:--"
                      : formatCountdown(remainingSeconds)}
                  </div>
                </div>
              )}

              {paymentVerified ? (
                <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                  <p className="font-bold">Payment verified</p>
                  <p className="mt-1 leading-5">
                    Your payment has been verified and the booking status is confirmed.
                  </p>

                  <Link
                    href="/dashboard/bookings"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold underline underline-offset-4"
                  >
                    Manage your bookings
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  </Link>
                </div>
              ) : isExpired ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
                >
                  <p className="font-bold">Payment window ended</p>
                  <p className="mt-1 leading-5">
                    A payment can no longer be started from this checkout.
                    Return to the listing to submit a new request.
                  </p>

                  {listing && (
                    <Link
                      href={`/listing/${listing.id}`}
                      className="mt-3 inline-flex min-h-10 items-center gap-2 font-bold underline underline-offset-4"
                    >
                      View listing
                      <ArrowRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  )}
                </div>
              ) : isPaid ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <p className="font-bold">Payment status: paid</p>
                  <p className="mt-1 leading-5">
                    Booking status remains {statusLabel(booking.status)}.
                    Contact support if it does not update.
                  </p>
                </div>
              ) : availabilityLoading ? (
                <p
                  role="status"
                  className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  Checking Pesapal availability…
                </p>
              ) : availabilityError ? (
                <p
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  {availabilityError}
                </p>
              ) : !isPendingBooking ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm leading-5 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  This booking is not currently available for payment.
                  Contact support if you need help.
                </div>
              ) : !hasValidDeadline ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  We couldn’t verify the payment deadline.
                  Refresh this page before continuing.
                </div>
              ) : !currency ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  <p className="font-bold">Booking currency unavailable</p>
                  <p className="mt-1">
                    The original currency for this booking could not be verified.
                    Payment is disabled to prevent charging the wrong amount.
                    Please contact support.
                  </p>
                </div>
              ) : booking.payment_status === "pending" && booking.payment_reference ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  <p className="font-bold">Payment session already started</p>
                  <p className="mt-1">
                    An existing payment session is associated with this booking.
                    A new payment session cannot be started while its status is pending.
                    Please refresh the booking status or contact support.
                  </p>
                </div>
              ) : booking.payment_status === "pending" ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  Your Pesapal payment session is still being prepared.
                  Refresh this page in a moment.
                </div>
              ) : booking.payment_status !== "unpaid" ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm leading-5 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                >
                  This booking is not currently available for payment.
                  Contact support for assistance.
                </div>
              ) : !paymentAvailability?.configured ? (
                <div
                  role="status"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950"
                >
                  <p className="font-bold">Pesapal unavailable</p>
                  <p className="mt-1 leading-5">
                    Pesapal is not configured for checkout yet.
                    Its payment setup must be completed before payment can begin.
                  </p>
                </div>
              ) : !providerCurrency ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  Pesapal&apos;s configured currency could not be verified.
                  Payment is disabled until the currency configuration is valid.
                </div>
              ) : !currencyMatches ? (
                <div
                  role="alert"
                  className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-5 text-amber-950"
                >
                  <p className="font-bold">Currency conversion required</p>
                  <p className="mt-1">
                    This booking is priced in {currency}, while Pesapal is currently
                    configured for {providerCurrency}.
                    Payment cannot continue until a valid converted payment amount
                    and currency are prepared and verified.
                  </p>
                </div>
              ) : (
                <>
                  {paymentError && (
                    <p
                      role="alert"
                      className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm leading-5 text-rose-900"
                    >
                      {paymentError}
                    </p>
                  )}

                  <p className="mt-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                    Continue to Pesapal secure checkout.
                    Your booking remains pending until Pesapal verifies your payment.
                  </p>

                  <button
                    type="button"
                    onClick={() => void handlePayNow()}
                    disabled={!canPay || paying}
                    className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {paying ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                        Preparing secure checkout…
                      </>
                    ) : (
                      <>
                        Continue with Pesapal
                        <ArrowRight aria-hidden="true" className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </>
              )}

              {!isExpired && !paymentVerified && (
                <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  <LockKeyhole aria-hidden="true" className="h-3.5 w-3.5" />
                  Card details are entered on Pesapal&apos;s hosted checkout.
                </p>
              )}
            </section>

            {!paymentVerified && (
              <Link
                href={`/contact?booking_id=${encodeURIComponent(booking.id)}`}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2 text-sm font-semibold text-zinc-700 transition hover:border-blue-200 hover:text-blue-800 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
              >
                Need help with this booking?
              </Link>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}