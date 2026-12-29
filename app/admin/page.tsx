
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Calendar,
  Building2,
  CreditCard,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  TrendingUp,
} from "lucide-react";
import { useAuth } from "@/app/lib/AuthContext";
import AdminPageHeader from "./components/AdminPageHeader";
import ActivityTimeline from "./components/ActivityTimeline";

type CurrencyTotals = Record<string, number>;

type CategoryStat = {
  key: string;
  name: string;
  bookings: number;
  paidBookings: number;
  listings: number;
  revenue: CurrencyTotals;
};

type DashboardData = {
  overview: {
    users: number | null;
    bookings: number;
    listings: number;
    paidBookings: number;
    pendingBookings: number;
    cancelledBookings: number;
    revenueByCurrency: CurrencyTotals;
    unclassifiedLegacyRevenue: number;
  };
  categories: CategoryStat[];
  dailyBookings: { date: string; count: number }[];
  recentBookings: {
    id: string;
    created_at: string;
    status: string;
    payment_status: string;
    total_price: number;
    currency: string | null;
    category: string;
  }[];
  dataLimit: {
    bookingsAnalyzed: number;
    maximumAnalyzed: number;
  };
};

function formatAmount(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString("en-US")}`;
  }
}

function formatDate(date: string) {
  return new Date(date).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function StatusLabel({ value }: { value: string }) {
  const normalized = (value || "unknown").toLowerCase();

  const styles: Record<string, string> = {
    paid: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300",
    confirmed: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    pending: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    unpaid: "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    cancelled: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
    rejected: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  };

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${styles[normalized] || "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"}`}>
      {normalized.replaceAll("_", " ")}
    </span>
  );
}

export default function AdminDashboardPage() {
  const { session, loading: authLoading } = useAuth();

  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchDashboard = useCallback(async () => {
    if (!session?.access_token) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/admin/dashboard", {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
        },
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Dashboard request failed.");
      }

      setData(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (!authLoading && session?.access_token) {
      void fetchDashboard();
    }
  }, [authLoading, session, fetchDashboard]);

  const overview = data?.overview;

  const statCards = [
    {
      title: "Platform Users",
      value: overview?.users?.toLocaleString() ?? "—",
      icon: Users,
      detail: "Registered authentication accounts",
    },
    {
      title: "Total Bookings",
      value: overview?.bookings.toLocaleString() ?? "—",
      icon: Calendar,
      detail: "All booking records",
    },
    {
      title: "Verified Paid Bookings",
      value: overview?.paidBookings.toLocaleString() ?? "—",
      icon: CheckCircle2,
      detail: "Payment status: paid",
    },
    {
      title: "Total Listings",
      value: overview?.listings.toLocaleString() ?? "—",
      icon: Building2,
      detail: "All platform listings",
    },
  ];

  return (
    <div className="space-y-8">
      <AdminPageHeader
        title="Dashboard"
        description="Oceanora platform performance and operational overview."
      />

      <div className="flex justify-end">
        <button
          onClick={() => void fetchDashboard()}
          disabled={loading || authLoading}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 dark:border-zinc-800 px-4 py-2.5 text-sm font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh data
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {statCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.title}
              className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-sm"
            >
              <div className="flex items-start justify-between">
                <p className="text-sm font-semibold text-zinc-500">
                  {card.title}
                </p>
                <div className="rounded-xl bg-zinc-100 dark:bg-zinc-800 p-2.5">
                  <Icon size={19} />
                </div>
              </div>
              <p className="mt-4 text-3xl font-black tracking-tight">
                {loading && !data ? "—" : card.value}
              </p>
              <p className="mt-2 text-xs text-zinc-500">{card.detail}</p>
            </div>
          );
        })}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center gap-3 mb-5">
            <CreditCard className="text-emerald-600" size={20} />
            <div>
              <h2 className="font-bold">Verified Revenue</h2>
              <p className="text-xs text-zinc-500">
                Grouped by booking currency
              </p>
            </div>
          </div>

          {Object.entries(overview?.revenueByCurrency || {}).length > 0 ? (
            <div className="space-y-4">
              {Object.entries(overview?.revenueByCurrency || {}).map(
                ([currency, amount]) => (
                  <div
                    key={currency}
                    className="flex items-center justify-between gap-4 border-b border-zinc-100 dark:border-zinc-800 pb-3 last:border-0"
                  >
                    <span className="text-sm font-semibold text-zinc-500">
                      {currency}
                    </span>
                    <span className="text-xl font-black">
                      {formatAmount(amount, currency)}
                    </span>
                  </div>
                )
              )}
            </div>
          ) : (
            <p className="text-sm text-zinc-500 py-5">
              No classified paid revenue available.
            </p>
          )}

          {(overview?.unclassifiedLegacyRevenue || 0) > 0 && (
            <div className="mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 p-3">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Legacy revenue — currency not recorded
              </p>
              <p className="text-sm font-semibold text-amber-700 dark:text-amber-400 mt-1">
                {(overview?.unclassifiedLegacyRevenue ?? 0).toLocaleString("en-US")}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                Excluded from currency totals to avoid incorrect conversion.
              </p>
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <div className="flex items-center gap-3 mb-5">
            <TrendingUp className="text-blue-600" size={20} />
            <div>
              <h2 className="font-bold">Booking Status Overview</h2>
              <p className="text-xs text-zinc-500">
                Current booking and payment records
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 p-3">
              <CheckCircle2 className="text-emerald-600" size={18} />
              <p className="text-2xl font-black mt-2">
                {overview?.paidBookings ?? 0}
              </p>
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                Paid
              </p>
            </div>
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-3">
              <Clock className="text-amber-600" size={18} />
              <p className="text-2xl font-black mt-2">
                {overview?.pendingBookings ?? 0}
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                Unpaid / Pending
              </p>
            </div>
            <div className="rounded-xl bg-red-50 dark:bg-red-950/30 p-3">
              <XCircle className="text-red-600" size={18} />
              <p className="text-2xl font-black mt-2">
                {overview?.cancelledBookings ?? 0}
              </p>
              <p className="text-[11px] text-red-700 dark:text-red-300">
                Cancelled
              </p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-4">
          <h2 className="text-xl font-black">Category Performance</h2>
          <p className="text-sm text-zinc-500 mt-1">
            Separate operational performance for each booking category.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {(data?.categories || [])
            .filter((category) => category.key !== "other")
            .map((category) => (
              <div
                key={category.key}
                className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5"
              >
                <p className="font-bold">{category.name}</p>

                <div className="grid grid-cols-2 gap-3 mt-5">
                  <div>
                    <p className="text-xs text-zinc-500">Listings</p>
                    <p className="text-2xl font-black mt-1">
                      {category.listings}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">Bookings</p>
                    <p className="text-2xl font-black mt-1">
                      {category.bookings}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">Paid bookings</p>
                    <p className="text-lg font-bold mt-1">
                      {category.paidBookings}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-zinc-500">Payment rate</p>
                    <p className="text-lg font-bold mt-1">
                      {category.bookings
                        ? `${Math.round(
                            (category.paidBookings / category.bookings) * 100
                          )}%`
                        : "—"}
                    </p>
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
                  <p className="text-xs font-semibold text-zinc-500 mb-2">
                    Verified revenue
                  </p>
                  {Object.entries(category.revenue).length > 0 ? (
                    Object.entries(category.revenue).map(([currency, amount]) => (
                      <p key={currency} className="text-sm font-bold">
                        {formatAmount(amount, currency)}
                      </p>
                    ))
                  ) : (
                    <p className="text-xs text-zinc-400">
                      No classified paid revenue
                    </p>
                  )}
                </div>
              </div>
            ))}
        </div>
      </section>

      <section className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
        <h2 className="font-bold">Recent Bookings</h2>
        <p className="text-xs text-zinc-500 mt-1 mb-5">
          Latest booking records. Payment status is shown separately.
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="text-[11px] uppercase tracking-wider text-zinc-500 border-b border-zinc-200 dark:border-zinc-800">
                <th className="py-3 pr-4">Reference</th>
                <th className="py-3 pr-4">Category</th>
                <th className="py-3 pr-4">Created</th>
                <th className="py-3 pr-4">Booking status</th>
                <th className="py-3 pr-4">Payment</th>
                <th className="py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(data?.recentBookings || []).map((booking) => (
                <tr
                  key={booking.id}
                  className="border-b border-zinc-100 dark:border-zinc-800 last:border-0"
                >
                  <td className="py-3 pr-4 text-xs font-mono">
                    {booking.id.slice(0, 8).toUpperCase()}
                  </td>
                  <td className="py-3 pr-4 text-xs capitalize">
                    {booking.category}
                  </td>
                  <td className="py-3 pr-4 text-xs text-zinc-500 whitespace-nowrap">
                    {formatDate(booking.created_at)}
                  </td>
                  <td className="py-3 pr-4">
                    <StatusLabel value={booking.status} />
                  </td>
                  <td className="py-3 pr-4">
                    <StatusLabel value={booking.payment_status} />
                  </td>
                  <td className="py-3 text-right text-xs font-bold whitespace-nowrap">
                    {booking.currency
                      ? formatAmount(Number(booking.total_price), booking.currency)
                      : "Currency unknown"}
                  </td>
                </tr>
              ))}

              {!loading && (data?.recentBookings.length || 0) === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-sm text-zinc-500">
                    No booking records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {data && data.dataLimit.bookingsAnalyzed >= data.dataLimit.maximumAnalyzed && (
        <p className="text-xs text-amber-600">
          Analytics currently analyze the latest 10,000 bookings. Older records may not be included in category and revenue breakdowns.
        </p>
      )}

      <div className="grid grid-cols-1 gap-6">
        <ActivityTimeline />
      </div>
    </div>
  );
}
