
import { NextResponse } from "next/server"
import {
  getSupabaseAdmin,
  requireAdmin,
  logAuditAction,
} from "@/app/lib/admin"

const listingCategories = ["hotels", "tours", "cars", "bungalows"] as const
const supportedCurrencies = ["USD", "TZS"] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isHttpsUrl(value: unknown): value is string {
  if (typeof value !== "string") return false

  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
}

function isSupportedCurrency(value: unknown): value is "USD" | "TZS" {
  return (
    typeof value === "string" &&
    (supportedCurrencies as readonly string[]).includes(value)
  )
}

function validListingPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
}

export async function GET(req: Request) {
  const authorization = await requireAdmin(req)

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    )
  }

  const supabaseAdmin = getSupabaseAdmin()
  const url = new URL(req.url)

  const requestedPage = Number(url.searchParams.get("page") || "1")
  const requestedLimit = Number(url.searchParams.get("limit") || "10")

  const page =
    Number.isSafeInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1

  const limit =
    Number.isSafeInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 100)
      : 10

  const offset = (page - 1) * limit

  const { data, error: fetchError, count } = await supabaseAdmin
    .from("listings")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1)

  if (fetchError) {
    return NextResponse.json(
      { error: fetchError.message },
      { status: 500 }
    )
  }

  return NextResponse.json(
    {
      listings: data,
      metadata: { total: count, page, limit },
    },
    {
      headers: {
        "Cache-Control": "s-maxage=60, stale-while-revalidate=300",
      },
    }
  )
}

export async function POST(req: Request) {
  const authorization = await requireAdmin(req)

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    )
  }

  const { user } = authorization
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const listingData: unknown = await req.json()

    if (!isRecord(listingData)) {
      return NextResponse.json(
        { error: "Invalid listing data." },
        { status: 400 }
      )
    }

    const title =
      typeof listingData.title === "string"
        ? listingData.title.trim()
        : ""

    const description =
      typeof listingData.description === "string"
        ? listingData.description.trim()
        : ""

    const location =
      typeof listingData.location === "string"
        ? listingData.location.trim()
        : ""

    const category =
      typeof listingData.category === "string"
        ? listingData.category
        : ""

    const price =
      typeof listingData.price === "number"
        ? listingData.price
        : Number.NaN

    const currency =
      listingData.currency === undefined
        ? "USD"
        : listingData.currency

    const images = Array.isArray(listingData.images)
      ? listingData.images
      : []

    const details = isRecord(listingData.details)
      ? listingData.details
      : {}

    if (
      (listingData.images !== undefined &&
        !Array.isArray(listingData.images)) ||
      (listingData.details !== undefined &&
        !isRecord(listingData.details)) ||
      !title ||
      title.length > 160 ||
      !description ||
      description.length > 10000 ||
      !location ||
      location.length > 160 ||
      !(listingCategories as readonly string[]).includes(category) ||
      !validListingPrice(price) ||
      !isSupportedCurrency(currency) ||
      images.length > 10 ||
      images.some((image) => !isHttpsUrl(image))
    ) {
      return NextResponse.json(
        {
          error:
            "Enter a valid title, description, location, category, positive price, supported currency (USD or TZS), and valid HTTPS image URLs.",
        },
        { status: 400 }
      )
    }

    const { data, error: insertError } = await supabaseAdmin
      .from("listings")
      .insert([
        {
          title,
          description,
          category,
          location,
          price,
          currency,
          images,
          details,
          provider_id: user.id,
        },
      ])
      .select()
      .single()

    if (insertError) {
      return NextResponse.json(
        { error: insertError.message },
        { status: 500 }
      )
    }

    await logAuditAction(
      user.id,
      "CREATE_LISTING",
      "listings",
      data.id,
      {
        title: data.title,
        currency: data.currency,
        price: data.price,
      }
    )

    return NextResponse.json({ success: true, listing: data })
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error",
      },
      { status: 500 }
    )
  }
}

export async function PATCH(req: Request) {
  const authorization = await requireAdmin(req)

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    )
  }

  const { user } = authorization
  const supabaseAdmin = getSupabaseAdmin()

  try {
    const body: unknown = await req.json()

    if (!isRecord(body)) {
      return NextResponse.json(
        { error: "Invalid listing data." },
        { status: 400 }
      )
    }

    const { id, ...updateData } = body

    if (
      typeof id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        id
      )
    ) {
      return NextResponse.json(
        { error: "A valid listing ID is required." },
        { status: 400 }
      )
    }

    const allowedFields = [
      "title",
      "description",
      "category",
      "location",
      "price",
      "currency",
      "images",
      "details",
    ]

    if (
      Object.keys(updateData).some(
        (key) => !allowedFields.includes(key)
      )
    ) {
      return NextResponse.json(
        { error: "Unsupported listing fields." },
        { status: 400 }
      )
    }

    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        { error: "At least one listing field is required." },
        { status: 400 }
      )
    }

    if (
      ("title" in updateData &&
        (typeof updateData.title !== "string" ||
          !updateData.title.trim() ||
          updateData.title.length > 160)) ||
      ("description" in updateData &&
        (typeof updateData.description !== "string" ||
          !updateData.description.trim() ||
          updateData.description.length > 10000)) ||
      ("category" in updateData &&
        (typeof updateData.category !== "string" ||
          !(listingCategories as readonly string[]).includes(
            updateData.category
          ))) ||
      ("location" in updateData &&
        (typeof updateData.location !== "string" ||
          !updateData.location.trim() ||
          updateData.location.length > 160)) ||
      ("price" in updateData &&
        !validListingPrice(updateData.price)) ||
      ("currency" in updateData &&
        !isSupportedCurrency(updateData.currency)) ||
      ("images" in updateData &&
        (!Array.isArray(updateData.images) ||
          updateData.images.length > 10 ||
          updateData.images.some((image) => !isHttpsUrl(image)))) ||
      ("details" in updateData &&
        !isRecord(updateData.details))
    ) {
      return NextResponse.json(
        { error: "One or more listing fields are invalid." },
        { status: 400 }
      )
    }

    const { error: updateError } = await supabaseAdmin
      .from("listings")
      .update(updateData)
      .eq("id", id)

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      )
    }

    await logAuditAction(
      user.id,
      "UPDATE_LISTING",
      "listings",
      id,
      updateData
    )

    return NextResponse.json({ success: true })
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Unexpected error",
      },
      { status: 500 }
    )
  }
}

export async function DELETE(req: Request) {
  const authorization = await requireAdmin(req)

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    )
  }

  return NextResponse.json(
    {
      error:
        "Permanent listing deletion is disabled to preserve booking history. A reviewed archive migration is required.",
    },
    { status: 409 }
  )
}
