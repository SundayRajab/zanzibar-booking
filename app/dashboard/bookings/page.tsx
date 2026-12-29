"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabase } from "@/app/lib/supabase";
import { useAuth } from "@/app/lib/AuthContext";
import ListingImage from "@/app/components/ListingImage";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  CarFront,
  CheckCircle2,
  Clock3,
  Compass,
  CreditCard,
  Hotel,
  MapPin,
  Search,
  TreePalm,
  Users,
} from "lucide-react";

type Listing = {
  id: string;
  title: string;
  category: string | null;
  images: string[] | null;
  location: string | null;
  details: Record<string, unknown> | null;
};

type Booking = {
  id: string;
  status: string;
  payment_status: string | null;
  total_price: number;
  start_date: string;
  end_date: string;
  created_at: string;
  booking_details: Record<string, unknown> | null;
  listing: Listing | null;
};

type CategoryKind = "hotel" | "tour" | "car" | "bungalow" | "other";
type StatusFilter = "all" | "pending" | "confirmed" | "completed" | "cancelled";

const statusFilters: { id: StatusFilter; label: string }[] = [
  { id: "all", label: "All bookings" },
  { id: "pending", label: "Pending" },
  { id: "confirmed", label: "Confirmed" },
  { id: "completed", label: "Completed" },
  { id: "cancelled", label: "Cancelled" },
];

function categoryKind(category: string | null | undefined): CategoryKind {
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

function matchesStatusFilter(status: string, filter: StatusFilter): boolean {
  const normalized = status.toLowerCase();
  if (filter === "all") return true;
  if (filter === "pending") return normalized === "pending" || normalized === "pending_payment";
  if (filter === "confirmed") return normalized === "confirmed";
  if (filter === "completed") return normalized === "completed";
  return normalized === "cancelled";
}

function displayStatus(status: string | null | undefined): string {
  return status?.trim().replaceAll("_", " ") || "Not recorded";
}

function statusClasses(status: string | null | undefined, payment = false): string {
  const normalized = status?.toLowerCase() ?? "";
  if (normalized === "confirmed" || normalized === "approved" || normalized === "paid") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800";
  }
  if (normalized === "pending" || normalized === "pending_payment" || normalized === "unpaid" || normalized === "refunding") {
    return "border-amber-200 bg-amber-50 text-amber-800";
  }
  if (normalized === "completed") return "border-blue-200 bg-blue-50 text-blue-800";
  if (normalized === "cancelled" || normalized === "rejected" || normalized === "failed") {
    return "border-rose-200 bg-rose-50 text-rose-800";
  }
  if (normalized === "refunded") return "border-slate-200 bg-slate-100 text-slate-700";
  return payment
    ? "border-slate-200 bg-slate-50 text-slate-700"
    : "border-slate-200 bg-slate-100 text-slate-700";
}

function formatDate(value: string | null | undefined, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return "Not provided";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "Not provided";
  return date.toLocaleDateString("en-US", options ?? { month: "short", day: "numeric", year: "numeric" });
}

function getDetailValue(details: Record<string, unknown> | null | undefined, key: string): string | null {
  const value = details?.[key];
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function getBookingCountValue(booking: Booking, kind: CategoryKind): string | null {
  if (kind === "tour") return getDetailValue(booking.booking_details, "tickets");
  if (kind === "hotel" || kind === "bungalow") return getDetailValue(booking.booking_details, "guests");
  return getDetailValue(booking.booking_details, "guests");
}

function formatMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 2,
  }).format(value);
}

function getDateRangeLabel(booking: Booking, kind: CategoryKind): string {
  const start = formatDate(booking.start_date);
  const end = formatDate(booking.end_date);
  if (kind === "tour") return start;
  if (kind === "hotel" || kind === "bungalow") return `${start} – ${end}`;
  if (kind === "car") return `${start} – ${end}`;
  return start === end ? start : `${start} – ${end}`;
}

function getTravelDuration(startDate: string, endDate: string): number | null {
  const duration = (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
  return Number.isFinite(duration) && duration > 0 ? duration : null;
}

export default function BookingsPage() {
  const { user, loading: authLoading } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [reviewedListingIds, setReviewedListingIds] = useState<Set<string>>(new Set());
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState<StatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sortOrder, setSortOrder] = useState("newest");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setBookings([]);
      setLoading(false);
      return;
    }

    let active = true;
    const fetchBookings = async () => {
      setLoading(true);
      setLoadError("");
      setReviewsLoaded(false);

      try {
        const { data, error } = await supabase
          .from("bookings")
          .select(`
            id, status, payment_status, total_price, start_date, end_date, created_at, booking_details,
            listing:listing_id (id, title, category, images, location, details)
          `)
          .eq("user_id", user.id)
          .order("created_at", { ascending: false });

        if (error) throw error;

        const loadedBookings: Booking[] = (data ?? []).map((record) => {
          const booking = record as unknown as Omit<Booking, "listing"> & {
            listing: Listing | Listing[] | null;
          };
          return {
            ...booking,
            listing: Array.isArray(booking.listing) ? booking.listing[0] ?? null : booking.listing,
          };
        });

        if (!active) return;
        setBookings(loadedBookings);

        const reviewableListingIds = Array.from(new Set(loadedBookings
          .filter((booking) => booking.status === "completed" && booking.payment_status === "paid")
          .map((booking) => booking.listing?.id)
          .filter((listingId): listingId is string => Boolean(listingId))));

        if (reviewableListingIds.length === 0) {
          setReviewedListingIds(new Set());
          setReviewsLoaded(true);
        } else {
          const { data: reviews, error: reviewsError } = await supabase
            .from("reviews")
            .select("listing_id")
            .eq("user_id", user.id)
            .in("listing_id", reviewableListingIds);

          if (!active) return;
          if (reviewsError) {
            console.error("Could not verify booking review eligibility:", reviewsError);
            setReviewsLoaded(false);
          } else {
            setReviewedListingIds(new Set((reviews ?? [])
              .map((review) => review.listing_id)
              .filter((listingId): listingId is string => typeof listingId === "string")));
            setReviewsLoaded(true);
          }
        }
      } catch (error) {
        if (!active) return;
        console.error("Could not load customer bookings:", error);
        setLoadError("Your bookings couldn’t be loaded. Please try again.");
      } finally {
        if (active) setLoading(false);
      }
    };

    void fetchBookings();
    return () => {
      active = false;
    };
  }, [authLoading, reloadKey, user]);

  const statusCounts = useMemo(() => {
    return statusFilters.reduce<Record<StatusFilter, number>>((counts, filter) => {
      counts[filter.id] = filter.id === "all"
        ? bookings.length
        : bookings.filter((booking) => matchesStatusFilter(booking.status, filter.id)).length;
      return counts;
    }, { all: 0, pending: 0, confirmed: 0, completed: 0, cancelled: 0 });
  }, [bookings]);

  const stats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayString = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    return {
      total: bookings.length,
      upcoming: bookings.filter((booking) =>
        (booking.status === "confirmed" || booking.status === "approved")
        && booking.start_date >= todayString
      ).length,
      pendingPayments: bookings.filter((booking) =>
        booking.status === "pending_payment"
        && (booking.payment_status === "unpaid" || booking.payment_status === "pending")
      ).length,
      completed: bookings.filter((booking) => booking.status === "completed").length,
    };
  }, [bookings]);

  const filteredBookings = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const result = bookings.filter((booking) => {
      const listing = booking.listing;
      const kind = categoryKind(listing?.category);
      const bookingDatesMatch = (!dateFrom || booking.end_date >= dateFrom)
        && (!dateTo || booking.start_date <= dateTo);
      const searchMatches = !query
        || booking.id.toLowerCase().includes(query)
        || Boolean(listing?.title.toLowerCase().includes(query));

      return matchesStatusFilter(booking.status, activeFilter)
        && (categoryFilter === "all" || kind === categoryFilter)
        && bookingDatesMatch
        && searchMatches;
    });

    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    return result.sort((first, second) => {
      if (sortOrder === "oldest") return first.created_at.localeCompare(second.created_at);
      if (sortOrder === "upcoming") {
        const firstIsUpcoming = first.start_date >= today;
        const secondIsUpcoming = second.start_date >= today;
        if (firstIsUpcoming !== secondIsUpcoming) return firstIsUpcoming ? -1 : 1;
        const dateOrder = first.start_date.localeCompare(second.start_date);
        return (firstIsUpcoming ? dateOrder : -dateOrder) || second.created_at.localeCompare(first.created_at);
      }
      return second.created_at.localeCompare(first.created_at);
    });
  }, [activeFilter, bookings, categoryFilter, dateFrom, dateTo, searchTerm, sortOrder]);

  const clearFilters = () => {
    setSearchTerm("");
    setActiveFilter("all");
    setCategoryFilter("all");
    setDateFrom("");
    setDateTo("");
    setSortOrder("newest");
  };

  const hasActiveFilters = Boolean(searchTerm || activeFilter !== "all" || categoryFilter !== "all" || dateFrom || dateTo);

  return (
    <div className="space-y-8 pb-10">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700">Your travel, together</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-4xl">My Bookings</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400 sm:text-base">
            Manage and keep track of all your Zanzibar adventures in one place.
          </p>
        </div>
        <Link
          href="/tours"
          className="inline-flex min-h-11 items-center justify-center gap-2 self-start rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 sm:self-auto"
        >
          Explore Experiences <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      </section>

      {loadError ? (
        <section role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900">
          <h2 className="font-bold">We couldn’t load your bookings</h2>
          <p className="mt-1 text-sm">{loadError}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 min-h-11 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white hover:bg-blue-900"
          >
            Try again
          </button>
        </section>
      ) : (
        <>
          <section aria-label="Booking overview" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {[
              { label: "Total bookings", value: stats.total, icon: BriefcaseBusiness, iconStyle: "bg-blue-50 text-blue-800" },
              { label: "Upcoming trips", value: stats.upcoming, icon: Clock3, iconStyle: "bg-amber-50 text-amber-700" },
              { label: "Pending payments", value: stats.pendingPayments, icon: CreditCard, iconStyle: "bg-sky-50 text-sky-800" },
              { label: "Completed trips", value: stats.completed, icon: CheckCircle2, iconStyle: "bg-emerald-50 text-emerald-700" },
            ].map((stat) => (
              <article key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold leading-5 text-slate-600 dark:text-slate-400 sm:text-sm">{stat.label}</p>
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${stat.iconStyle}`}>
                    <stat.icon aria-hidden="true" className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                  {loading ? <span className="inline-block h-8 w-8 animate-pulse rounded bg-slate-100 dark:bg-slate-800" /> : stat.value}
                </p>
              </article>
            ))}
          </section>

          <section aria-label="Find a booking" className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              <label className="relative min-w-0 flex-1">
                <span className="sr-only">Search by booking reference or listing name</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search reference or listing"
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex lg:flex-wrap">
                <label className="min-w-0">
                  <span className="sr-only">Filter by category</span>
                  <select
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-40"
                  >
                    <option value="all">All categories</option>
                    <option value="hotel">Hotels</option>
                    <option value="tour">Tours</option>
                    <option value="car">Car rentals</option>
                    <option value="bungalow">Bungalows</option>
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Sort bookings</span>
                  <select
                    value={sortOrder}
                    onChange={(event) => setSortOrder(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-40"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="upcoming">Upcoming first</option>
                  </select>
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Travel dates from</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(event) => setDateFrom(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-36"
                  />
                </label>
                <label className="min-w-0">
                  <span className="sr-only">Travel dates through</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(event) => setDateTo(event.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 lg:w-36"
                  />
                </label>
              </div>
            </div>

            <nav aria-label="Filter bookings by status" className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              {statusFilters.map((filter) => {
                const isActive = activeFilter === filter.id;
                return (
                  <button
                    key={filter.id}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setActiveFilter(filter.id)}
                    className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 ${
                      isActive
                        ? "border-blue-800 bg-blue-800 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-blue-200 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {filter.label}
                    <span className={`rounded-full px-1.5 py-0.5 text-xs ${isActive ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}>
                      {loading ? "–" : statusCounts[filter.id]}
                    </span>
                  </button>
                );
              })}
            </nav>
          </section>

          {loading ? (
            <section aria-label="Loading bookings" className="space-y-4">
              {[0, 1, 2].map((item) => (
                <div key={item} className="animate-pulse overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <div className="grid md:grid-cols-[240px_minmax(0,1fr)]">
                    <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-800 md:aspect-auto" />
                    <div className="space-y-4 p-5 sm:p-6">
                      <div className="h-4 w-24 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="h-6 w-2/3 rounded bg-slate-100 dark:bg-slate-800" />
                      <div className="h-16 rounded bg-slate-100 dark:bg-slate-800" />
                    </div>
                  </div>
                </div>
              ))}
            </section>
          ) : bookings.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900 sm:py-16">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-800 dark:bg-blue-950/50 dark:text-cyan-300">
                <Compass aria-hidden="true" className="h-7 w-7" />
              </span>
              <h2 className="mt-5 text-xl font-bold text-slate-950 dark:text-white">Your Zanzibar story starts here</h2>
              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600 dark:text-slate-400">
                You don’t have any bookings yet. Find a place to stay, a new island experience, or a ride for your trip.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                {[
                  { label: "Hotels", href: "/hotels", icon: Hotel },
                  { label: "Tours", href: "/tours", icon: Compass },
                  { label: "Cars", href: "/cars", icon: CarFront },
                  { label: "Bungalows", href: "/bungalows", icon: TreePalm },
                ].map((category) => (
                  <Link key={category.href} href={category.href} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-800 dark:border-slate-700 dark:text-slate-200">
                    <category.icon aria-hidden="true" className="h-4 w-4" />
                    {category.label}
                  </Link>
                ))}
              </div>
            </section>
          ) : filteredBookings.length === 0 ? (
            <section className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900 sm:py-16">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                <Search aria-hidden="true" className="h-6 w-6" />
              </span>
              <h2 className="mt-5 text-xl font-bold text-slate-950 dark:text-white">No bookings match your filters</h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">Try a different search or clear some filters.</p>
              {hasActiveFilters && (
                <button type="button" onClick={clearFilters} className="mt-5 min-h-11 rounded-xl bg-blue-800 px-5 py-2 text-sm font-bold text-white hover:bg-blue-900">
                  Clear filters
                </button>
              )}
            </section>
          ) : (
            <section aria-label={`${filteredBookings.length} bookings`} className="space-y-4">
              {filteredBookings.map((booking) => {
                const listing = booking.listing;
                const kind = categoryKind(listing?.category);
                const count = getBookingCountValue(booking, kind);
                const details = listing?.details;
                const duration = kind === "tour" ? getDetailValue(details, "duration") : null;
                const vehicleDetails = kind === "car"
                  ? [
                    ["Seats", "seats"],
                    ["Transmission", "transmission"],
                    ["Fuel", "fuel_type"],
                    ["Year", "year"],
                  ]
                    .map(([label, key]) => {
                      const value = getDetailValue(details, key);
                      return value ? `${label}: ${value}` : null;
                    })
                    .filter((value): value is string => Boolean(value))
                  : [];
                const isPendingPayment = booking.status === "pending_payment"
                  && (booking.payment_status === "unpaid" || booking.payment_status === "pending");
                const canContactSupport = ["pending", "confirmed", "approved", "cancelled", "rejected"].includes(booking.status);
                const canLeaveReview = booking.status === "completed"
                  && booking.payment_status === "paid"
                  && reviewsLoaded
                  && Boolean(listing?.id)
                  && !reviewedListingIds.has(listing?.id ?? "");

                return (
                  <article key={booking.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:border-blue-200 hover:shadow-md dark:border-slate-800 dark:bg-slate-900">
                    <div className="grid md:grid-cols-[220px_minmax(0,1fr)] xl:grid-cols-[260px_minmax(0,1fr)]">
                      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800 md:aspect-auto md:min-h-60">
                        <ListingImage
                          images={listing?.images}
                          title={listing?.title || "Booked listing"}
                          className="h-full w-full"
                        />
                        <span className="absolute left-3 top-3 rounded-full border border-white/80 bg-white/95 px-3 py-1 text-xs font-bold text-slate-800 shadow-sm">
                          {categoryLabel(kind, listing?.category)}
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-col p-4 sm:p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide text-blue-800 dark:text-cyan-300">
                              Booking reference
                            </p>
                            <p className="mt-1 break-all font-mono text-xs text-slate-500 dark:text-slate-400">{booking.id}</p>
                            <h2 className="mt-3 text-xl font-bold leading-snug text-slate-950 dark:text-white sm:text-2xl">
                              {listing?.title || "Listing details unavailable"}
                            </h2>
                            <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                              <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" />
                              {listing?.location || "Location not provided"}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2 sm:justify-end">
                            <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusClasses(booking.status)}`}>
                              Booking · {displayStatus(booking.status)}
                            </span>
                            <span className={`inline-flex min-h-7 items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${statusClasses(booking.payment_status, true)}`}>
                              Payment · {displayStatus(booking.payment_status)}
                            </span>
                          </div>
                        </div>

                        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-y border-slate-100 py-4 dark:border-slate-800 sm:grid-cols-3">
                          <div className="min-w-0">
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {kind === "tour" ? "Tour date" : kind === "car" ? "Pick-up · return" : "Check-in · check-out"}
                            </dt>
                            <dd className="mt-1 flex items-start gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                              <CalendarDays aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                              <span>{getDateRangeLabel(booking, kind)}</span>
                            </dd>
                          </div>
                          <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {kind === "tour" ? "Participants" : kind === "car" ? "Passengers" : "Guests"}
                            </dt>
                            <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
                              <Users aria-hidden="true" className="h-4 w-4 shrink-0 text-blue-700" />
                              {count ? `${count} ${kind === "tour" ? Number(count) === 1 ? "participant" : "participants" : Number(count) === 1 ? "guest" : "guests"}` : "Not provided"}
                            </dd>
                          </div>
                          {kind === "hotel" || kind === "bungalow" ? (
                            <div>
                              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Nights</dt>
                              <dd className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                                {(() => {
                                  const nights = getTravelDuration(booking.start_date, booking.end_date);
                                  return nights ? `${nights} ${nights === 1 ? "night" : "nights"}` : "Not provided";
                                })()}
                              </dd>
                            </div>
                          ) : kind === "car" ? (
                            <div>
                              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Rental duration</dt>
                              <dd className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">
                                {(() => {
                                  const days = getTravelDuration(booking.start_date, booking.end_date);
                                  return days ? `${days} ${days === 1 ? "day" : "days"}` : "Not provided";
                                })()}
                              </dd>
                            </div>
                          ) : kind === "tour" && duration ? (
                            <div>
                              <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Duration</dt>
                              <dd className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{duration}</dd>
                            </div>
                          ) : null}
                          <div>
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Booked on</dt>
                            <dd className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-200">{formatDate(booking.created_at)}</dd>
                          </div>
                          <div className="col-span-2 sm:col-span-1">
                            <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Total</dt>
                            <dd className="mt-1 text-base font-extrabold text-slate-950 dark:text-white">
                              {Number.isFinite(Number(booking.total_price)) ? formatMoney(Number(booking.total_price)) : "Price unavailable"}
                            </dd>
                          </div>
                        </dl>

                        {vehicleDetails.length > 0 && (
                          <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">
                            Vehicle details: {vehicleDetails.join(" · ")}
                          </p>
                        )}

                        <div className="mt-4 flex flex-wrap justify-end gap-2">
                            {isPendingPayment && (
                              <Link
                                href={`/checkout/${booking.id}`}
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-blue-800 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 sm:flex-none"
                              >
                                Continue payment <ArrowRight aria-hidden="true" className="h-4 w-4" />
                              </Link>
                            )}
                            {canLeaveReview && listing && (
                              <Link
                                href={`/listing/${listing.id}#reviews-title`}
                                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-800 transition hover:bg-blue-50 sm:flex-none"
                              >
                                Leave a review
                              </Link>
                            )}
                            <Link
                              href={`/checkout/${booking.id}`}
                              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-800 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
                            >
                              View details
                            </Link>
                            {canContactSupport && (
                              <Link
                                href={`/dashboard/messages?booking_id=${booking.id}&title=${encodeURIComponent(`Support for ${listing?.title || "my booking"}`)}`}
                                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:border-blue-200 hover:text-blue-800 dark:border-slate-700 dark:text-slate-200 sm:flex-none"
                              >
                                Contact support
                              </Link>
                            )}
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
