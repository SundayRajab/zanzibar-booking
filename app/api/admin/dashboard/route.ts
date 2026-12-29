
import { NextResponse } from "next/server";
import { getSupabaseAdmin, requireAdmin } from "@/app/lib/admin";

export const dynamic = "force-dynamic";

type CurrencyTotals = Record<string, number>;

type CategoryStats = {
  bookings: number;
  paidBookings: number;
  revenue: CurrencyTotals;
  listings: number;
};

const CATEGORY_NAMES: Record<string, string> = {
  hotels: "Hotels",
  hotel: "Hotels",
  tours: "Tours & Experiences",
  tour: "Tours & Experiences",
  cars: "Car Rentals",
  car: "Car Rentals",
  bungalows: "Bungalows",
  bungalow: "Bungalows",
  apartments: "Bungalows",
};

function normalizeCategory(value: unknown): string {
  const category = String(value || "").toLowerCase().trim();

  if (category.includes("hotel")) return "hotels";
  if (category.includes("tour") || category.includes("experience")) return "tours";
  if (category.includes("car") || category.includes("rental")) return "cars";
  if (category.includes("bungalow") || category.includes("apartment")) return "bungalows";

  return "other";
}

function addAmount(target: CurrencyTotals, currency: string, amount: number) {
  target[currency] = (target[currency] || 0) + amount;
}

export async function GET(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error || !authorization.user) {
    return NextResponse.json(
      { error: authorization.error || "Unauthorized" },
      { status: authorization.status }
    );
  }

  try {
    const supabase = getSupabaseAdmin();

    const [
      authResult,
      listingsResult,
      bookingsCountResult,
      bookingsResult,
    ] = await Promise.all([
      supabase.auth.admin.listUsers({ page: 1, perPage: 1 }),

      supabase
        .from("listings")
        .select("id, category"),

      supabase
        .from("bookings")
        .select("id", { count: "exact", head: true }),

      supabase
        .from("bookings")
        .select(`
          id,
          total_price,
          currency,
          status,
          payment_status,
          created_at,
          listings(category)
        `)
        .order("created_at", { ascending: false })
        .range(0, 9999),
    ]);

    if (authResult.error) throw authResult.error;
    if (listingsResult.error) throw listingsResult.error;
    if (bookingsCountResult.error) throw bookingsCountResult.error;
    if (bookingsResult.error) throw bookingsResult.error;

    const listings = listingsResult.data || [];
    const bookings = bookingsResult.data || [];

    const categories: Record<string, CategoryStats> = {
      hotels: { bookings: 0, paidBookings: 0, revenue: {}, listings: 0 },
      tours: { bookings: 0, paidBookings: 0, revenue: {}, listings: 0 },
      cars: { bookings: 0, paidBookings: 0, revenue: {}, listings: 0 },
      bungalows: { bookings: 0, paidBookings: 0, revenue: {}, listings: 0 },
      other: { bookings: 0, paidBookings: 0, revenue: {}, listings: 0 },
    };

    for (const listing of listings) {
      const category = normalizeCategory(listing.category);
      categories[category].listings += 1;
    }

    const revenueByCurrency: CurrencyTotals = {};
    let unclassifiedLegacyRevenue = 0;
    let paidBookings = 0;
    let pendingBookings = 0;
    let cancelledBookings = 0;

    const dailyBookings: Record<string, number> = {};

    for (const booking of bookings) {
      const relation = booking.listings as
        | { category?: string }
        | { category?: string }[]
        | null;

      const listing = Array.isArray(relation) ? relation[0] : relation;
      const category = normalizeCategory(listing?.category);

      categories[category].bookings += 1;

      const paymentStatus = String(booking.payment_status || "").toLowerCase();
      const bookingStatus = String(booking.status || "").toLowerCase();

      if (paymentStatus === "paid") {
        paidBookings += 1;
        categories[category].paidBookings += 1;

        const amount = Number(booking.total_price || 0);
        const currency = booking.currency;

        if (Number.isFinite(amount) && amount >= 0) {
          if (currency && /^[A-Z]{3}$/.test(currency)) {
            addAmount(revenueByCurrency, currency, amount);
            addAmount(categories[category].revenue, currency, amount);
          } else {
            unclassifiedLegacyRevenue += amount;
          }
        }
      } else if (
        paymentStatus === "unpaid" ||
        paymentStatus === "pending"
      ) {
        pendingBookings += 1;
      }

      if (
        bookingStatus === "cancelled" ||
        bookingStatus === "canceled" ||
        bookingStatus === "rejected"
      ) {
        cancelledBookings += 1;
      }

      const date = booking.created_at?.slice(0, 10);
      if (date) {
        dailyBookings[date] = (dailyBookings[date] || 0) + 1;
      }
    }

    const recentBookings = bookings.slice(0, 8).map((booking) => {
      const relation = booking.listings as
        | { category?: string }
        | { category?: string }[]
        | null;

      const listing = Array.isArray(relation) ? relation[0] : relation;

      return {
        id: booking.id,
        created_at: booking.created_at,
        status: booking.status,
        payment_status: booking.payment_status,
        total_price: booking.total_price,
        currency: booking.currency,
        category: normalizeCategory(listing?.category),
      };
    });

    return NextResponse.json(
      {
        overview: {
          users: authResult.data.total ?? null,
          bookings: bookingsCountResult.count ?? 0,
          listings: listings.length,
          paidBookings,
          pendingBookings,
          cancelledBookings,
          revenueByCurrency,
          unclassifiedLegacyRevenue,
        },
        categories: Object.entries(categories).map(([key, value]) => ({
          key,
          name: CATEGORY_NAMES[key] || "Other",
          ...value,
        })),
        dailyBookings: Object.entries(dailyBookings)
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-14)
          .map(([date, count]) => ({ date, count })),
        recentBookings,
        dataLimit: {
          bookingsAnalyzed: bookings.length,
          maximumAnalyzed: 10000,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Admin dashboard error:", error);

    return NextResponse.json(
      { error: "Unable to load dashboard analytics." },
      { status: 500 }
    );
  }
}
