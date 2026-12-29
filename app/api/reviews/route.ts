
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isValidUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  );
}

function getPublicClient() {
  if (!supabaseUrl || !anonKey) {
    throw new Error("Supabase public configuration is missing.");
  }

  return createClient(supabaseUrl, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

function getAdminClient() {
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase server configuration is missing.");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function authenticateRequest(req: Request) {
  const authorization = req.headers.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7).trim();

  if (!token) return null;

  const supabase = getPublicClient();
  const { data, error } = await supabase.auth.getUser(token);

  if (error || !data.user) return null;

  return data.user;
}

// GET: Public reviews for a listing.
export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const listingId = searchParams.get("listing_id");

    if (!isValidUuid(listingId)) {
      return jsonError("A valid listing_id is required.", 400);
    }

    const supabase = getPublicClient();

    const { data, error } = await supabase
      .from("reviews")
      .select(
        "id, listing_id, rating, comment, created_at, author_display_name"
      )
      .eq("listing_id", listingId)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Reviews GET error:", error.message);
      return jsonError("Unable to load reviews.", 500);
    }

    return NextResponse.json(data ?? [], {
      headers: {
        "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
      },
    });
  } catch (error) {
    console.error("Reviews GET exception:", error);
    return jsonError("Unable to load reviews.", 500);
  }
}

// POST: Only an authenticated user with an eligible paid booking can review.
export async function POST(req: Request) {
  try {
    const user = await authenticateRequest(req);

    if (!user) {
      return jsonError("Please sign in before submitting a review.", 401);
    }

    const body = await req.json();

    const listingId = body?.listing_id;
    const rating = body?.rating;
    const rawComment = body?.comment;

    if (!isValidUuid(listingId)) {
      return jsonError("A valid listing_id is required.", 400);
    }

    if (
      typeof rating !== "number" ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5
    ) {
      return jsonError("Rating must be an integer between 1 and 5.", 400);
    }

    if (
      rawComment !== undefined &&
      rawComment !== null &&
      typeof rawComment !== "string"
    ) {
      return jsonError("Invalid review comment.", 400);
    }

    const comment =
      typeof rawComment === "string" ? rawComment.trim() : null;

    if (comment && comment.length > 2000) {
      return jsonError("Review comment must not exceed 2000 characters.", 400);
    }

    const supabaseAdmin = getAdminClient();

    // Verify the user has a paid, confirmed or completed booking.
    const { data: eligibleBooking, error: bookingError } =
      await supabaseAdmin
        .from("bookings")
        .select("id")
        .eq("user_id", user.id)
        .eq("listing_id", listingId)
        .in("status", ["confirmed", "completed"])
        .eq("payment_status", "paid")
        .limit(1)
        .maybeSingle();

    if (bookingError) {
      console.error("Review booking verification error:", bookingError.message);
      return jsonError("Unable to verify booking eligibility.", 500);
    }

    if (!eligibleBooking) {
      return jsonError(
        "You can only review a listing you have booked and paid for.",
        403
      );
    }

    // Prevent duplicate reviews by the authenticated user.
    const { data: existingReview, error: duplicateError } =
      await supabaseAdmin
        .from("reviews")
        .select("id")
        .eq("user_id", user.id)
        .eq("listing_id", listingId)
        .limit(1)
        .maybeSingle();

    if (duplicateError) {
      console.error("Review duplicate check error:", duplicateError.message);
      return jsonError("Unable to verify existing reviews.", 500);
    }

    if (existingReview) {
      return jsonError("You have already reviewed this listing.", 409);
    }

    // Read only the display name needed for the public review snapshot.
    const { data: profile, error: profileError } = await supabaseAdmin
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      console.error("Review profile lookup error:", profileError.message);
      return jsonError("Unable to prepare your review.", 500);
    }

    const metadataName =
      user.user_metadata?.full_name || user.user_metadata?.name;

    const authorDisplayName =
      (typeof profile?.full_name === "string" &&
      profile.full_name.trim()
        ? profile.full_name.trim()
        : typeof metadataName === "string" && metadataName.trim()
          ? metadataName.trim()
          : "Oceanora Guest"
      ).slice(0, 100);

    // Insert using the verified identity, never a client-supplied user_id.
    const { data: review, error: insertError } = await supabaseAdmin
      .from("reviews")
      .insert({
        user_id: user.id,
        listing_id: listingId,
        rating,
        comment,
        author_display_name: authorDisplayName,
      })
      .select(
        "id, listing_id, rating, comment, created_at, author_display_name"
      )
      .single();

    if (insertError) {
      console.error("Review insert error:", insertError.message);
      return jsonError("Unable to submit your review.", 500);
    }

    // Recalculate the listing's rating from the stored reviews.
    const { data: allReviews, error: aggregateError } =
      await supabaseAdmin
        .from("reviews")
        .select("rating")
        .eq("listing_id", listingId);

    if (aggregateError) {
      console.error("Review aggregate lookup error:", aggregateError.message);
      return NextResponse.json({
        success: true,
        review,
        ratingUpdate: "pending",
      });
    }

    if (allReviews && allReviews.length > 0) {
      const average =
        allReviews.reduce((sum, item) => sum + item.rating, 0) /
        allReviews.length;

      const { error: listingUpdateError } = await supabaseAdmin
        .from("listings")
        .update({
          average_rating: Number(average.toFixed(2)),
          reviews_count: allReviews.length,
        })
        .eq("id", listingId);

      if (listingUpdateError) {
        console.error(
          "Listing rating update error:",
          listingUpdateError.message
        );

        return NextResponse.json({
          success: true,
          review,
          ratingUpdate: "pending",
        });
      }
    }

    return NextResponse.json({ success: true, review });
  } catch (error) {
    console.error("Reviews POST exception:", error);
    return jsonError("Unable to submit your review.", 500);
  }
}
