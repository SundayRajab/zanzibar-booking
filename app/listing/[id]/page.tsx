
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import {
  CalendarDays,
  MapPin,
  Star,
  Users,
  X,
  BedDouble,
  Check,
  Clock,
  Car,
  Navigation,
  Hotel,
  Home,
  Compass,
  ShieldCheck,
  Bath,
  Plane,
} from "lucide-react"
import { supabase } from "../../lib/supabase"
import { useAuth } from "../../lib/AuthContext"
import ListingImage from "../../components/ListingImage"
import WhatsAppLink from "../../components/WhatsAppLink"
import CustomerContactFields from "../../components/booking/CustomerContactFields"

type Listing = {
  id: string
  title: string
  category: string
  location: string
  price: number
  currency?: string | null
  images: string[] | null
  description?: string
  details?: Record<string, unknown>
  average_rating?: number
  reviews_count?: number
}

type RoomOption = {
  name: string
  price: number
  currency: string
  guests: number | null
  rate_type: string | null
}

type Review = {
  id: string
  rating: number
  comment: string
  created_at: string
  author_display_name?: string | null
}

const ZANZIBAR_AREAS = [
  "Stone Town",
  "Nungwi",
  "Kendwa",
  "Matemwe",
  "Pwani Mchangani",
  "Kiwengwa",
  "Pongwe",
  "Uroa",
  "Chwaka",
  "Michamvi",
  "Paje",
  "Bwejuu",
  "Jambiani",
  "Makunduchi",
  "Kizimkazi",
  "Fumba",
  "Zanzibar Airport",
  "Zanzibar Ferry Terminal",
]

const inputClass =
  "w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-3 text-sm text-zinc-900 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"

const getText = (
  details: Record<string, unknown> | undefined,
  key: string
) => {
  const value = details?.[key]
  return typeof value === "string" ? value.trim() : ""
}

const getNumber = (
  details: Record<string, unknown> | undefined,
  key: string
) => {
  const value = Number(details?.[key])
  return Number.isFinite(value) && value > 0 ? value : 0
}

const getList = (
  details: Record<string, unknown> | undefined,
  key: string
): string[] => {
  const value = details?.[key]

  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === "string")
      .map((item) => item.trim())
      .filter(Boolean)
  }

  if (typeof value === "string") {
    return value
      .split(/\n|,/)
      .map((item) => item.trim())
      .filter(Boolean)
  }

  return []
}

const uniqueList = (...lists: string[][]) =>
  [...new Set(lists.flat().map((item) => item.trim()).filter(Boolean))]

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: /^[A-Z]{3}$/.test(currency) ? currency : "USD",
    maximumFractionDigits: 2,
  }).format(amount)

const getRoomOptions = (
  details: Record<string, unknown> | undefined,
  listingCurrency: string
): RoomOption[] => {
  if (!Array.isArray(details?.room_options)) return []

  return details.room_options.flatMap((item): RoomOption[] => {
    if (!item || typeof item !== "object") return []

    const option = item as Record<string, unknown>
    const name = typeof option.name === "string" ? option.name.trim() : ""
    const price = Number(option.price)
    const currency =
      typeof option.currency === "string" ? option.currency : listingCurrency

    if (!name || !Number.isFinite(price) || price <= 0) return []

    return [{
      name,
      price,
      currency,
      guests:
        Number.isSafeInteger(Number(option.guests)) && Number(option.guests) > 0
          ? Number(option.guests)
          : null,
      rate_type:
        typeof option.rate_type === "string" ? option.rate_type : null,
    }]
  })
}

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow?: string
  title: string
  description?: string
}) {
  return (
    <div className="mb-5">
      {eyebrow && (
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-700">
          {eyebrow}
        </p>
      )}
      <h2 className="text-2xl font-bold tracking-tight text-zinc-950 dark:text-white">
        {title}
      </h2>
      {description && (
        <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
          {description}
        </p>
      )}
    </div>
  )
}

function FeatureList({
  items,
  emptyText = "Information has not been provided yet.",
}: {
  items: string[]
  emptyText?: string
}) {
  if (!items.length) {
    return <p className="text-sm text-zinc-500">{emptyText}</p>
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => (
        <div
          key={`${item}-${index}`}
          className="flex items-start gap-2.5 text-sm text-zinc-700 dark:text-zinc-300"
        >
          <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{item}</span>
        </div>
      ))}
    </div>
  )
}

function DetailGrid({
  details,
}: {
  details: Array<{ label: string; value: string }>
}) {
  if (!details.length) return null

  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {details.map((item) => (
        <div
          key={item.label}
          className="rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/70"
        >
          <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
            {item.label}
          </dt>
          <dd className="mt-1.5 text-sm font-semibold text-zinc-900 dark:text-white">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

export default function ListingDetailPage() {
  const params = useParams()
  const router = useRouter()
  const rawId = params.id
  const id = Array.isArray(rawId) ? rawId[0] : rawId

  const { user, session, profile, loading: authLoading } = useAuth()

  const [listing, setListing] = useState<Listing | null>(null)
  const [loading, setLoading] = useState(true)
  const [listingError, setListingError] = useState("")

  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [bookingDetails, setBookingDetails] = useState<Record<string, unknown>>({})
  const [galleryOpen, setGalleryOpen] = useState(false)

  const [customerName, setCustomerName] = useState("")
  const [customerEmail, setCustomerEmail] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [bookingError, setBookingError] = useState("")
  const [prefilledUserId, setPrefilledUserId] = useState<string | null>(null)
  const submissionStarted = useRef(false)

  const [reviews, setReviews] = useState<Review[]>([])
  const [reviewsLoading, setReviewsLoading] = useState(true)
  const [reviewsLoadError, setReviewsLoadError] = useState("")
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState("")
  const [submittingReview, setSubmittingReview] = useState(false)
  const [reviewError, setReviewError] = useState("")
  const [reviewSuccess, setReviewSuccess] = useState(false)

  const fetchListingDetails = useCallback(async () => {
    if (!id) return

    setLoading(true)
    setListingError("")

    try {
      const { data, error } = await supabase
        .from("listings")
        .select("*")
        .eq("id", id)
        .single()

      if (error) {
        console.error("Listing details could not be loaded:", error)
        setListingError(
          error.code === "PGRST116"
            ? "The listing you are looking for does not exist or has been removed."
            : "We couldn’t load this listing. Please try again."
        )
        setListing(null)
      } else if (data) {
        setListing(data as Listing)
      }
    } catch (error) {
      console.error("Listing details request failed:", error)
      setListingError("We couldn’t load this listing. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [id])

  const fetchReviews = useCallback(async () => {
    if (!id) return

    setReviewsLoading(true)
    setReviewsLoadError("")

    try {
      const response = await fetch(
        `/api/reviews?listing_id=${encodeURIComponent(id)}`
      )
      const data: unknown = await response.json()

      if (!response.ok) {
        const message =
          data &&
          typeof data === "object" &&
          "error" in data &&
          typeof data.error === "string"
            ? data.error
            : "Reviews could not be loaded."

        setReviewsLoadError(message)
        return
      }

      if (Array.isArray(data)) {
        setReviews(data as Review[])
      } else {
        setReviewsLoadError("Reviews could not be loaded.")
      }
    } catch (error) {
      console.error("Failed to fetch reviews:", error)
      setReviewsLoadError("Reviews could not be loaded. Please try again.")
    } finally {
      setReviewsLoading(false)
    }
  }, [id])

  useEffect(() => {
    if (!id) return

    void fetchListingDetails()
    void fetchReviews()

    const searchParams = new URLSearchParams(window.location.search)
    const requestedCheckIn = searchParams.get("checkIn")
    const requestedCheckOut = searchParams.get("checkOut")
    const requestedGuests = Number(searchParams.get("guests"))
    const requestedTickets = Number(searchParams.get("tickets"))
    const requestedRoomType = searchParams.get("room_type")

    if (requestedCheckIn) setStartDate(requestedCheckIn)
    if (requestedCheckOut) setEndDate(requestedCheckOut)

    if (Number.isSafeInteger(requestedGuests) && requestedGuests > 0) {
      setBookingDetails((current) => ({ ...current, guests: requestedGuests }))
    }

    if (Number.isSafeInteger(requestedTickets) && requestedTickets > 0) {
      setBookingDetails((current) => ({ ...current, tickets: requestedTickets }))
    }

    if (requestedRoomType) {
      setBookingDetails((current) => ({
        ...current,
        room_type: requestedRoomType,
      }))
    }
  }, [id, fetchListingDetails, fetchReviews])

  useEffect(() => {
    if (authLoading || !user || prefilledUserId === user.id) return

    setCustomerName(
      profile?.fullName ||
      (typeof user.user_metadata?.full_name === "string"
        ? user.user_metadata.full_name
        : "")
    )
    setCustomerEmail(user.email || "")
    setCustomerPhone(
      profile?.phone ||
      (typeof user.user_metadata?.phone === "string"
        ? user.user_metadata.phone
        : "")
    )
    setPrefilledUserId(user.id)
  }, [authLoading, user, profile, prefilledUserId])

  useEffect(() => {
    if (!galleryOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setGalleryOpen(false)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [galleryOpen])

  const handleSubmitReview = async () => {
    if (submittingReview) return

    setSubmittingReview(true)
    setReviewError("")
    setReviewSuccess(false)

    try {
      const { data: { session: currentSession } } =
        await supabase.auth.getSession()

      if (!currentSession?.access_token) {
        setReviewError("You must be signed in to leave a review.")
        return
      }

      const response = await fetch("/api/reviews", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${currentSession.access_token}`,
        },
        body: JSON.stringify({
          listing_id: id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        setReviewError(result.error || "Failed to submit review.")
        return
      }

      setReviewSuccess(true)
      setReviewComment("")
      await fetchReviews()
    } catch (error) {
      console.error("Review submission failed:", error)
      setReviewError("Network error. Please try again.")
    } finally {
      setSubmittingReview(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-[#0a0a0a]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
      </div>
    )
  }

  if (!listing) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 py-12 dark:bg-[#0a0a0a]">
        <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-10 text-center shadow-lg dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="mb-2 text-2xl font-semibold text-black dark:text-white">
            Listing Unavailable
          </h2>
          <p role="alert" className="text-zinc-500 dark:text-zinc-400">
            {listingError || "The listing could not be found."}
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-full bg-blue-600 px-6 py-2 font-medium text-white hover:bg-blue-700"
          >
            Back to Home
          </Link>
        </div>
      </div>
    )
  }

  const details = listing.details || {}
  const category = listing.category.toLowerCase()
  const serviceType = getText(details, "service_type")

  const isTour =
    category.includes("tour") ||
    category.includes("experience")

  const isHotel = category.includes("hotel")
  const isBungalow = category.includes("bungalow")
  const isApartment = category.includes("apartment")
  const isAccommodation = isHotel || isBungalow || isApartment

  const isTaxiTransfer = serviceType === "taxi_transfer"
  const isFleet = serviceType === "fleet"
  const isCarRental =
    serviceType === "car_rental" ||
    (category.includes("car") && !isTaxiTransfer && !isFleet)

  const isTransport = isTaxiTransfer || isFleet || isCarRental

  const listingCurrency = listing.currency || "USD"
  const roomOptions = getRoomOptions(details, listingCurrency)
  const roomTypes = getList(details, "room_types")
  const amenities = getList(details, "amenities")

  const pickupAreas = getList(details, "pickup_areas")
  const configuredDropoffAreas = uniqueList(
    getList(details, "dropoff_areas"),
    getList(details, "return_areas")
  )

 const tourMeetingPoints = uniqueList(
  getList(details, "meeting_points"),
  getList(details, "tour_locations"),
  getList(details, "pickup_areas"),
  typeof details.meeting_point === "string"
    ? [details.meeting_point]
    : [],
  getList(details, "pickup_point")
)

  const tourItinerary = getList(details, "itinerary")
  const tourInclusions = getList(details, "inclusions")
  const tourExclusions = getList(details, "exclusions")

  const selectedRoomOption =
    roomOptions.find((option) => option.name === bookingDetails.room_type) ??
    roomOptions[0]

  const rentalOption =
    bookingDetails.rental_option === "with_driver"
      ? "with_driver"
      : "self_drive"

  const selfDrivePrice = getNumber(details, "self_drive_price")
  const withDriverPrice = getNumber(details, "with_driver_price")
  const taxiPrice = getNumber(details, "taxi_fixed_price")
  const fleetPrice = getNumber(details, "fleet_price")

  const rentalPrice =
    rentalOption === "with_driver" ? withDriverPrice : selfDrivePrice

  const currentPrice = isAccommodation && selectedRoomOption
    ? selectedRoomOption.price
    : isTaxiTransfer && taxiPrice
      ? taxiPrice
      : isFleet && fleetPrice
        ? fleetPrice
        : isCarRental && rentalPrice
          ? rentalPrice
          : Number(listing.price)

  const currentCurrency =
    isAccommodation && selectedRoomOption
      ? selectedRoomOption.currency
      : listingCurrency

  const formatPrice = (amount: number) =>
    formatCurrency(amount, currentCurrency)

  const configuredMaximumGuests = Number(details.max_guests)
  const guestLimit =
    selectedRoomOption?.guests ??
    (
      Number.isSafeInteger(configuredMaximumGuests) &&
      configuredMaximumGuests > 0
        ? configuredMaximumGuests
        : undefined
    )

  const calculateDays = () => {
    if (!startDate || (!endDate && !isTour && !isTaxiTransfer)) return 1

    const start = new Date(`${startDate}T00:00:00`)
    const end = new Date(`${endDate || startDate}T00:00:00`)
    const difference = end.getTime() - start.getTime()
    const days = Math.ceil(difference / 86400000)

    return days > 0 ? days : 0
  }

  const calculatedDays = calculateDays()

  const tickets =
    typeof bookingDetails.tickets === "number" && bookingDetails.tickets > 0
      ? bookingDetails.tickets
      : 1

  const calculateTotalPrice = () => {
    if (isTour) return currentPrice * tickets
    if (isTaxiTransfer) return currentPrice
    return currentPrice * calculatedDays
  }

  const totalPrice = calculateTotalPrice()

  const galleryImages =
    listing.images
      ?.filter((image) => typeof image === "string" && image.trim() !== "")
      .slice(0, 5) || []

  const hasPrice = Number.isFinite(currentPrice) && currentPrice > 0
  const publishedRating = Number(listing.average_rating)
  const publishedReviewCount = Number(listing.reviews_count)

  const hasPublishedRating =
    Number.isFinite(publishedRating) &&
    publishedRating > 0 &&
    publishedRating <= 5 &&
    Number.isSafeInteger(publishedReviewCount) &&
    publishedReviewCount > 0

  const updateBookingDetail = (key: string, value: unknown) => {
    setBookingDetails((current) => ({ ...current, [key]: value }))
    setBookingError("")
  }

  const handleSelectRoom = (roomName: string) => {
    const room = roomOptions.find((option) => option.name === roomName)
    if (!room) return

    setBookingDetails((current) => ({
      ...current,
      room_type: room.name,
      guests: Math.min(
        typeof current.guests === "number" ? current.guests : 1,
        room.guests ?? Number.MAX_SAFE_INTEGER
      ),
    }))
    setBookingError("")
  }

  const handleBookNow = async () => {
    if (authLoading || submitting || submissionStarted.current) return

    setBookingError("")

    if (!startDate || (!isTour && !isTaxiTransfer && !endDate)) {
      setBookingError("Please select your booking date or dates.")
      return
    }

    if (!isTour && !isTaxiTransfer && endDate <= startDate) {
      setBookingError("The return or drop-off date must be after the start date.")
      return
    }

    if (!customerName.trim() || !customerEmail.trim() || !customerPhone.trim()) {
      setBookingError(
        "Please enter your contact details so we can coordinate your booking."
      )
      return
    }

    if (isAccommodation && roomOptions.length > 0 && !selectedRoomOption) {
      setBookingError("Please select an available room.")
      return
    }

    const guests =
      typeof bookingDetails.guests === "number" ? bookingDetails.guests : 1

    if (isAccommodation && guestLimit && guests > guestLimit) {
      setBookingError(`This room allows a maximum of ${guestLimit} guests.`)
      return
    }

    if (isCarRental) {
      if (
        !String(bookingDetails.pickup_location || "").trim() ||
        !String(bookingDetails.dropoff_location || "").trim()
      ) {
        setBookingError("Please select the vehicle pickup and return locations.")
        return
      }

      if (
        !String(bookingDetails.pickup_time || "").trim() ||
        !String(bookingDetails.dropoff_time || "").trim()
      ) {
        setBookingError(
          "Please select your pickup time and an approximate return time."
        )
        return
      }

      if (rentalOption === "self_drive" && !selfDrivePrice) {
        setBookingError("Self-drive is not currently available for this vehicle.")
        return
      }

      if (rentalOption === "with_driver" && !withDriverPrice) {
        setBookingError("A vehicle with driver is not currently available.")
        return
      }

      if (
        getText(details, "rental_terms") &&
        bookingDetails.terms_accepted !== true
      ) {
        setBookingError("Please accept the rental terms before continuing.")
        return
      }
    }

    if (isTaxiTransfer) {
      if (
        !String(bookingDetails.pickup_location || "").trim() ||
        !String(bookingDetails.dropoff_location || "").trim() ||
        !String(bookingDetails.pickup_time || "").trim()
      ) {
        setBookingError(
          "Please enter your pickup location, destination and pickup time."
        )
        return
      }

      if (
        getText(details, "taxi_terms") &&
        bookingDetails.terms_accepted !== true
      ) {
        setBookingError("Please accept the transfer terms before continuing.")
        return
      }
    }

    if (isFleet) {
      if (!String(bookingDetails.route || "").trim()) {
        setBookingError("Please enter the route or service required.")
        return
      }

      if (
        getText(details, "fleet_terms") &&
        bookingDetails.terms_accepted !== true
      ) {
        setBookingError("Please accept the fleet service terms before continuing.")
        return
      }
    }

    if (isTour && tourMeetingPoints.length > 0) {
      if (!String(bookingDetails.meeting_point || "").trim()) {
        setBookingError("Please select your tour meeting point.")
        return
      }
    }

    setSubmitting(true)
    submissionStarted.current = true

    const finalEndDate =
      isTour || isTaxiTransfer ? startDate : endDate

    const requestBookingDetails = {
      ...bookingDetails,
      ...(isAccommodation && selectedRoomOption
        ? { room_type: selectedRoomOption.name }
        : {}),
      ...(isCarRental
        ? {
            service_type: "car_rental",
            rental_option: rentalOption,
          }
        : {}),
      ...(isTaxiTransfer ? { service_type: "taxi_transfer" } : {}),
      ...(isFleet
        ? {
            service_type: "fleet",
            passenger_count: Number(bookingDetails.passenger_count || 1),
          }
        : {}),
      ...(isTour ? { service_type: "tour" } : {}),
    }

    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          listingId: listing.id,
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          startDate,
          endDate: finalEndDate,
          bookingDetails: requestBookingDetails,
        }),
      })

      const result: unknown = await response.json()

      if (
        !response.ok ||
        !result ||
        typeof result !== "object" ||
        !("bookingId" in result) ||
        typeof result.bookingId !== "string"
      ) {
        const message =
          result &&
          typeof result === "object" &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Unable to create the booking. Please try again."

        setBookingError(message)
        return
      }

      router.push(`/checkout/${result.bookingId}`)
    } catch (error) {
      console.error("Booking request failed:", error)
      setBookingError("Unable to create the booking. Please try again.")
    } finally {
      setSubmitting(false)
      submissionStarted.current = false
    }
  }

  const bookingReturnUrl = () => {
    const search = new URLSearchParams()
    if (startDate) search.set("checkIn", startDate)
    if (endDate) search.set("checkOut", endDate)

    if (typeof bookingDetails.guests === "number") {
      search.set("guests", String(bookingDetails.guests))
    }
    if (typeof bookingDetails.tickets === "number") {
      search.set("tickets", String(bookingDetails.tickets))
    }
    if (typeof bookingDetails.room_type === "string") {
      search.set("room_type", bookingDetails.room_type)
    }

    return `/listing/${listing.id}${search.size ? `?${search.toString()}` : ""}`
  }

  const customerContactFields = (
    <CustomerContactFields
      user={user}
      loading={authLoading}
      name={customerName}
      email={customerEmail}
      phone={customerPhone}
      signInHref={`/sign-in?redirect=${encodeURIComponent(bookingReturnUrl())}`}
      signUpHref={`/sign-up?redirect=${encodeURIComponent(bookingReturnUrl())}`}
      onNameChange={setCustomerName}
      onEmailChange={setCustomerEmail}
      onPhoneChange={setCustomerPhone}
    />
  )

  const renderReviews = () => (
    <section className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold text-zinc-950 dark:text-white">
          Guest reviews
        </h2>
        {hasPublishedRating && (
          <p className="mt-2 flex items-center gap-1.5 text-sm text-zinc-700 dark:text-zinc-300">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            <strong>{publishedRating.toFixed(1)}</strong>
            <span>· {publishedReviewCount} reviews</span>
          </p>
        )}
      </div>

      {reviewsLoading ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading guest reviews…
        </p>
      ) : reviewsLoadError ? (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {reviewsLoadError}
        </p>
      ) : reviews.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {reviews.map((review) => (
            <article
              key={review.id}
              className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">
                    {review.author_display_name || "Guest"}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {new Date(review.created_at).toLocaleDateString("en", {
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-sm font-semibold">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  {review.rating}
                </span>
              </div>
              {review.comment && (
                <p className="mt-4 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
                  {review.comment}
                </p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          No guest reviews have been published yet.
        </p>
      )}

      <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-5 dark:border-zinc-800 dark:bg-zinc-900/50">
        <h3 className="font-semibold text-zinc-950 dark:text-white">
          Share your experience
        </h3>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Reviews are available to guests with a completed, paid booking.
        </p>

        {reviewSuccess ? (
          <p role="status" className="mt-4 rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-medium text-green-900">
            Thank you. Your review has been submitted.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {reviewError && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                {reviewError}
              </p>
            )}
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                Your rating
              </legend>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((ratingValue) => (
                  <button
                    key={ratingValue}
                    type="button"
                    onClick={() => setReviewRating(ratingValue)}
                    aria-label={`Rate ${ratingValue} out of 5`}
                    aria-pressed={reviewRating === ratingValue}
                    className="rounded p-1 focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        ratingValue <= reviewRating
                          ? "fill-amber-500 text-amber-500"
                          : "text-zinc-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Your experience
              <textarea
                value={reviewComment}
                onChange={(event) => setReviewComment(event.target.value)}
                placeholder="Tell future guests about your experience"
                rows={3}
                className={`${inputClass} mt-2`}
              />
            </label>
            <button
              type="button"
              onClick={handleSubmitReview}
              disabled={submittingReview}
              className="rounded-lg bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60"
            >
              {submittingReview ? "Submitting…" : "Submit review"}
            </button>
          </div>
        )}
      </div>
    </section>
  )

  const gallery = (
    <>
      <section
        aria-label={`${listing.category} photos`}
        className="relative mt-6 overflow-hidden rounded-2xl bg-zinc-100 dark:bg-zinc-900"
      >
        {galleryImages.length > 0 ? (
          <div className="grid h-[280px] grid-cols-1 gap-2 md:h-[480px] md:grid-cols-4 md:grid-rows-2">
            {galleryImages.map((image, index) => (
              <div
                key={`${image}-${index}`}
                className={
                  index === 0
                    ? "h-full md:col-span-2 md:row-span-2"
                    : "hidden h-full md:block"
                }
              >
                <ListingImage
                  images={[image]}
                  title={`${listing.title} photo ${index + 1}`}
                  className="h-full w-full"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex h-[260px] items-center justify-center px-6 text-center text-sm text-zinc-600">
            Photos have not been provided for this listing.
          </div>
        )}

        {galleryImages.length > 0 && (
          <button
            type="button"
            onClick={() => setGalleryOpen(true)}
            className="absolute bottom-4 right-4 rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-900 shadow-sm hover:bg-zinc-50"
          >
            View all {galleryImages.length} photos
          </button>
        )}
      </section>

      {galleryOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${listing.title} photos`}
          className="fixed inset-0 z-[60] overflow-y-auto bg-black/95 p-4 sm:p-8"
          onClick={() => setGalleryOpen(false)}
        >
          <div
            className="mx-auto max-w-6xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between text-white">
              <h2 className="text-lg font-semibold">
                {listing.title} · {galleryImages.length} photos
              </h2>
              <button
                type="button"
                onClick={() => setGalleryOpen(false)}
                aria-label="Close photos"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/30 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {galleryImages.map((image, index) => (
                <div
                  key={`${image}-${index}`}
                  className="overflow-hidden rounded-lg bg-zinc-900"
                >
                  <ListingImage
                    images={[image]}
                    title={`${listing.title} photo ${index + 1}`}
                    className="aspect-[4/3] w-full"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  )

  const rating = (
    <div className="flex flex-wrap items-center gap-3 text-sm text-zinc-600 dark:text-zinc-300">
      <span className="flex items-center gap-1.5">
        <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
        {hasPublishedRating
          ? `${publishedRating.toFixed(1)} (${publishedReviewCount} reviews)`
          : "No reviews yet"}
      </span>
      <span className="flex items-center gap-1.5">
        <MapPin className="h-4 w-4" />
        {listing.location || "Location not provided"}
      </span>
    </div>
  )

  const termsText = isCarRental
    ? getText(details, "rental_terms")
    : isTaxiTransfer
      ? getText(details, "taxi_terms")
      : isFleet
        ? getText(details, "fleet_terms")
        : ""

  const showTerms = Boolean(termsText.trim())

  const renderDateFields = (accommodation = false) => (
    <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-zinc-300 dark:border-zinc-700">
      <label className="border-r border-zinc-300 p-3 dark:border-zinc-700">
        <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
          <CalendarDays className="h-3.5 w-3.5" />
          {accommodation ? "Check-in" : isTour ? "Experience date" : "Start date"}
        </span>
        <input
          type="date"
          value={startDate}
          onChange={(event) => {
            setStartDate(event.target.value)
            if (endDate && event.target.value >= endDate) setEndDate("")
          }}
          min={new Date().toLocaleDateString("en-CA")}
          className="w-full min-w-0 bg-transparent text-sm text-zinc-800 dark:text-white"
        />
      </label>

      {!isTour && !isTaxiTransfer && (
        <label className="p-3">
          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
            <CalendarDays className="h-3.5 w-3.5" />
            {accommodation ? "Check-out" : "Return date"}
          </span>
          <input
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            min={startDate || new Date().toLocaleDateString("en-CA")}
            className="w-full min-w-0 bg-transparent text-sm text-zinc-800 dark:text-white"
          />
        </label>
      )}
    </div>
  )

  const renderGuestField = () => (
    <label className="block rounded-xl border border-zinc-300 p-3 dark:border-zinc-700">
      <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
        <Users className="h-3.5 w-3.5" />
        Guests
      </span>
      <input
        type="number"
        min="1"
        max={guestLimit}
        value={
          typeof bookingDetails.guests === "number"
            ? bookingDetails.guests
            : 1
        }
        onChange={(event) =>
          updateBookingDetail(
            "guests",
            Math.max(1, Number(event.target.value) || 1)
          )
        }
        className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-white"
      />
      {guestLimit && (
        <span className="mt-1 block text-xs text-zinc-500">
          Maximum {guestLimit} guests
        </span>
      )}
    </label>
  )

  const renderRoomSelector = () => {
    if (roomOptions.length > 0) {
      return (
        <label className="block rounded-xl border border-zinc-300 p-3 dark:border-zinc-700">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
            Select room
          </span>
          <select
            value={selectedRoomOption?.name ?? ""}
            onChange={(event) => handleSelectRoom(event.target.value)}
            className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-white"
          >
            {roomOptions.map((room) => (
              <option key={room.name} value={room.name}>
                {room.name} — {formatCurrency(room.price, room.currency)}
              </option>
            ))}
          </select>
        </label>
      )
    }

    if (roomTypes.length > 0) {
      return (
        <label className="block rounded-xl border border-zinc-300 p-3 dark:border-zinc-700">
          <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
            Room type
          </span>
          <select
            value={
              typeof bookingDetails.room_type === "string"
                ? bookingDetails.room_type
                : ""
            }
            onChange={(event) =>
              updateBookingDetail("room_type", event.target.value)
            }
            className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-white"
          >
            <option value="">Select room type</option>
            {roomTypes.map((room) => (
              <option key={room} value={room}>{room}</option>
            ))}
          </select>
        </label>
      )
    }

    return null
  }

  const renderAreaSelect = (
    label: string,
    field: string,
    options: string[],
    placeholder: string
  ) => {
    const availableAreas = options.length > 0 ? options : ZANZIBAR_AREAS
    const currentValue = String(bookingDetails[field] || "")
    const isCustom = Boolean(
      currentValue && !availableAreas.includes(currentValue)
    )

    return (
      <div className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
        <label className="mb-1.5 flex items-center gap-2">
          <MapPin className="h-4 w-4 text-blue-700" />
          {label}
        </label>
        <select
          value={isCustom ? "__custom__" : currentValue}
          onChange={(event) => {
            if (event.target.value === "__custom__") {
              updateBookingDetail(field, "__enter_custom_location__")
            } else {
              updateBookingDetail(field, event.target.value)
            }
          }}
          className={inputClass}
        >
          <option value="">{placeholder}</option>
          {availableAreas.map((area) => (
            <option key={area} value={area}>{area}</option>
          ))}
          <option value="__custom__">Other location (enter below)</option>
        </select>

        {isCustom && (
          <input
            value={
              currentValue === "__enter_custom_location__" ? "" : currentValue
            }
            onChange={(event) =>
              updateBookingDetail(field, event.target.value)
            }
            placeholder="Enter your preferred location"
            className={`${inputClass} mt-2`}
          />
        )}
      </div>
    )
  }

  const renderRentalFields = () => {
    const dropoffAreas =
      configuredDropoffAreas.length > 0
        ? configuredDropoffAreas
        : pickupAreas

    return (
      <div className="space-y-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
            Choose rental option
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => updateBookingDetail("rental_option", "self_drive")}
              aria-pressed={rentalOption === "self_drive"}
              disabled={!selfDrivePrice}
              className={`rounded-xl border p-3 text-left transition disabled:opacity-40 ${
                rentalOption === "self_drive"
                  ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:bg-blue-950/40"
                  : "border-zinc-300 dark:border-zinc-700"
              }`}
            >
              <span className="block text-sm font-bold text-zinc-900 dark:text-white">
                Self-drive
              </span>
              <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-300">
                {selfDrivePrice
                  ? `${formatCurrency(selfDrivePrice, listingCurrency)} / day`
                  : "Unavailable"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => updateBookingDetail("rental_option", "with_driver")}
              aria-pressed={rentalOption === "with_driver"}
              disabled={!withDriverPrice}
              className={`rounded-xl border p-3 text-left transition disabled:opacity-40 ${
                rentalOption === "with_driver"
                  ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:bg-blue-950/40"
                  : "border-zinc-300 dark:border-zinc-700"
              }`}
            >
              <span className="block text-sm font-bold text-zinc-900 dark:text-white">
                With driver
              </span>
              <span className="mt-1 block text-xs text-zinc-600 dark:text-zinc-300">
                {withDriverPrice
                  ? `${formatCurrency(withDriverPrice, listingCurrency)} / day`
                  : "Unavailable"}
              </span>
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {renderAreaSelect(
            "Pickup area",
            "pickup_location",
            pickupAreas,
            "Choose pickup area"
          )}
          {renderAreaSelect(
            "Return / drop-off area",
            "dropoff_location",
            dropoffAreas,
            "Choose return area"
          )}

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            <span className="mb-1.5 flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Pickup time
            </span>
            <input
              type="time"
              value={String(bookingDetails.pickup_time || "")}
              onChange={(event) =>
                updateBookingDetail("pickup_time", event.target.value)
              }
              className={inputClass}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            <span className="mb-1.5 flex items-center gap-2">
              <Clock className="h-4 w-4" />
              Approximate return time
            </span>
            <input
              type="time"
              value={String(bookingDetails.dropoff_time || "")}
              onChange={(event) =>
                updateBookingDetail("dropoff_time", event.target.value)
              }
              className={inputClass}
            />
            <span className="mt-1 block text-xs text-zinc-500">
              An estimated time is acceptable. The team can confirm it with you.
            </span>
          </label>
        </div>

        {getText(details, "rental_terms") && (
          <div className="rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800">
            <h3 className="mb-2 text-sm font-bold text-zinc-900 dark:text-white">
              Rental terms
            </h3>
            <p className="whitespace-pre-line text-sm leading-6 text-zinc-600 dark:text-zinc-300">
              {getText(details, "rental_terms")}
            </p>
          </div>
        )}
      </div>
    )
  }

  const renderTourBookingFields = () => (
    <div className="space-y-4">
      {tourMeetingPoints.length > 0 && (
        <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
          <span className="mb-1.5 flex items-center gap-2">
            <MapPin className="h-4 w-4" />
            Meeting point
          </span>
          <select
            value={String(bookingDetails.meeting_point || "")}
            onChange={(event) =>
              updateBookingDetail("meeting_point", event.target.value)
            }
            className={inputClass}
          >
            <option value="">Select meeting point</option>
            {tourMeetingPoints.map((point) => (
              <option key={point} value={point}>{point}</option>
            ))}
            <option value="Other location">Other location</option>
          </select>
          {bookingDetails.meeting_point === "Other location" && (
            <input
              value={String(bookingDetails.custom_meeting_point || "")}
              onChange={(event) =>
                updateBookingDetail("custom_meeting_point", event.target.value)
              }
              placeholder="Enter your preferred meeting point"
              className={`${inputClass} mt-2`}
            />
          )}
        </label>
      )}

      <label className="block rounded-xl border border-zinc-300 p-3 dark:border-zinc-700">
        <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
          <Users className="h-3.5 w-3.5" />
          Participants / tickets
        </span>
        <input
          type="number"
          min="1"
          max={getNumber(details, "max_guests") || undefined}
          value={tickets}
          onChange={(event) =>
            updateBookingDetail(
              "tickets",
              Math.max(1, Number(event.target.value) || 1)
            )
          }
          className="w-full bg-transparent text-sm text-zinc-900 outline-none dark:text-white"
        />
      </label>
    </div>
  )

  const renderTransportFields = () => {
    if (isCarRental) return renderRentalFields()

    if (isTaxiTransfer) {
      return (
        <div className="space-y-4">
          {getText(details, "taxi_route") && (
            <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <Navigation className="mr-2 inline h-4 w-4" />
              {getText(details, "taxi_route")}
            </p>
          )}

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Pickup location
            <input
              value={String(bookingDetails.pickup_location || "")}
              onChange={(event) =>
                updateBookingDetail("pickup_location", event.target.value)
              }
              placeholder="Enter pickup point"
              className={`${inputClass} mt-1.5`}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Destination
            <input
              value={String(bookingDetails.dropoff_location || "")}
              onChange={(event) =>
                updateBookingDetail("dropoff_location", event.target.value)
              }
              placeholder="Enter destination"
              className={`${inputClass} mt-1.5`}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Pickup time
            <input
              type="time"
              value={String(bookingDetails.pickup_time || "")}
              onChange={(event) =>
                updateBookingDetail("pickup_time", event.target.value)
              }
              className={`${inputClass} mt-1.5`}
            />
          </label>
        </div>
      )
    }

    if (isFleet) {
      return (
        <div className="space-y-4">
          {getText(details, "fleet_description") && (
            <p className="rounded-xl bg-blue-50 p-3 text-sm leading-6 text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              {getText(details, "fleet_description")}
            </p>
          )}

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Route / service required
            <textarea
              value={String(bookingDetails.route || "")}
              onChange={(event) =>
                updateBookingDetail("route", event.target.value)
              }
              rows={3}
              placeholder="Describe your route, destination or transport service"
              className={`${inputClass} mt-1.5`}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Number of passengers
            <input
              type="number"
              min="1"
              max={getNumber(details, "seats") || undefined}
              value={String(bookingDetails.passenger_count || 1)}
              onChange={(event) =>
                updateBookingDetail(
                  "passenger_count",
                  Math.max(1, Number(event.target.value) || 1)
                )
              }
              className={`${inputClass} mt-1.5`}
            />
          </label>

          <label className="block text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Preferred pickup time
            <input
              type="time"
              value={String(bookingDetails.pickup_time || "")}
              onChange={(event) =>
                updateBookingDetail("pickup_time", event.target.value)
              }
              className={`${inputClass} mt-1.5`}
            />
          </label>
        </div>
      )
    }

    return null
  }

  const renderBookingSummary = () => (
    <div className="mt-5 border-t border-zinc-200 pt-4 dark:border-zinc-700">
      <div className="flex justify-between gap-3 text-sm text-zinc-700 dark:text-zinc-300">
        <span>
          {formatPrice(currentPrice)} ×{" "}
          {isTour ? tickets : isTaxiTransfer ? 1 : calculatedDays}{" "}
          {isTour
            ? "participants"
            : isTaxiTransfer
              ? "trip"
              : "days"}
        </span>
        <span>{formatPrice(totalPrice)}</span>
      </div>
      <div className="mt-3 flex justify-between border-t border-zinc-200 pt-3 font-bold text-zinc-950 dark:border-zinc-700 dark:text-white">
        <span>Estimated total</span>
        <span>{formatPrice(totalPrice)}</span>
      </div>
      <p className="mt-2 text-xs leading-5 text-zinc-500">
        This is an estimate. The booking service verifies the current listing rate before checkout.
      </p>
    </div>
  )

  const renderBookingCard = (
    type: "accommodation" | "tour" | "transport"
  ) => (
    <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-lg dark:border-zinc-800 dark:bg-zinc-900 sm:p-6">
      <div className="border-b border-zinc-200 pb-5 dark:border-zinc-700">
        <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
          {selectedRoomOption ? "Selected room rate" : "Published rate"}
        </p>
        <div className="mt-1 flex items-baseline gap-1">
          <span className="text-3xl font-extrabold text-zinc-950 dark:text-white">
            {hasPrice ? formatPrice(currentPrice) : "Rate unavailable"}
          </span>
          {hasPrice && (
            <span className="text-sm text-zinc-500">
              / {type === "accommodation"
                ? "night"
                : isTour
                  ? "person"
                  : isTaxiTransfer
                    ? "trip"
                    : "day"}
            </span>
          )}
        </div>
        {selectedRoomOption && (
          <p className="mt-1 text-xs text-zinc-500">
            {selectedRoomOption.name}
          </p>
        )}
      </div>

      <div className="mt-5 space-y-3">
        {renderDateFields(type === "accommodation")}

        {type === "accommodation" && (
          <>
            {renderGuestField()}
            {renderRoomSelector()}
          </>
        )}

        {type === "tour" && renderTourBookingFields()}

        {type === "transport" && renderTransportFields()}
      </div>

      {showTerms && type === "transport" && (
        <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-700 dark:bg-zinc-800">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-zinc-600 dark:text-zinc-300">
            Service terms
          </p>
          <p className="whitespace-pre-line text-sm leading-6 text-zinc-700 dark:text-zinc-300">
            {termsText}
          </p>
          <label className="mt-4 flex items-start gap-2 text-sm text-zinc-800 dark:text-zinc-200">
            <input
              type="checkbox"
              checked={bookingDetails.terms_accepted === true}
              onChange={(event) =>
                updateBookingDetail("terms_accepted", event.target.checked)
              }
              className="mt-1 h-4 w-4 rounded border-zinc-300"
            />
            <span>I have read and accept the listed service terms.</span>
          </label>
        </div>
      )}

      {bookingError && (
        <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {bookingError}
        </p>
      )}

      <button
        type="button"
        onClick={handleBookNow}
        disabled={submitting || authLoading || !hasPrice}
        className="mt-5 flex w-full items-center justify-center rounded-xl bg-blue-800 px-4 py-3.5 text-sm font-bold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting
          ? "Sending request…"
          : type === "accommodation"
            ? "Check availability"
            : isTour
              ? "Reserve this experience"
              : isTaxiTransfer
                ? "Book transfer"
                : isFleet
                  ? "Request fleet service"
                  : "Reserve vehicle"}
      </button>

      {totalPrice > 0 &&
        startDate &&
        (isTour || isTaxiTransfer || endDate) &&
        calculatedDays > 0 &&
        renderBookingSummary()}

      <div className="mt-6 border-t border-zinc-200 pt-5 dark:border-zinc-700">
        <h3 className="mb-3 text-sm font-bold text-zinc-900 dark:text-white">
          Customer information
        </h3>
        {customerContactFields}
      </div>
    </div>
  )

  const renderWhatsAppCard = (
    title: string,
    description: string,
    message: string,
    buttonText: string,
    dark = false
  ) => (
    <div className={`mt-4 rounded-2xl border p-5 ${
      dark
        ? "border-emerald-900/10 bg-emerald-50 dark:border-zinc-800 dark:bg-zinc-900"
        : "border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900"
    }`}>
      <h3 className="font-bold">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
        {description}
      </p>
      <WhatsAppLink
        message={message}
        className={`mt-4 flex w-full items-center justify-center rounded-xl px-4 py-3 text-sm font-bold ${
          dark
            ? "bg-[#183d35] text-white hover:bg-[#245548]"
            : "border border-green-700 text-green-800 hover:bg-green-50 dark:text-green-300"
        }`}
      >
        {buttonText}
      </WhatsAppLink>
    </div>
  )

  // HOTEL
  if (isHotel) {
    const hotelDetails = [
      { label: "Property type", value: getText(details, "property_type") },
      { label: "Maximum guests", value: getText(details, "max_guests") },
      { label: "Check-in time", value: getText(details, "check_in_time") },
      { label: "Check-out time", value: getText(details, "check_out_time") },
      { label: "Number of rooms", value: getText(details, "number_of_rooms") },
      { label: "Star category", value: getText(details, "star_rating") },
    ].filter((item) => item.value)

    const destinationAreas = getList(details, "destination_areas")

    return (
      <main className="min-h-screen bg-white pb-16 text-zinc-900 dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <Link href="/hotels" className="text-sm font-semibold text-blue-800 hover:underline">
            ← Back to hotels
          </Link>

          <header className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
                <Hotel className="h-4 w-4" /> Zanzibar hotel
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
                {listing.title}
              </h1>
              <div className="mt-3">{rating}</div>
            </div>
            {hasPublishedRating && (
              <div className="rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-700">
                <p className="flex items-center gap-2 text-lg font-bold">
                  <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
                  {publishedRating.toFixed(1)}
                </p>
                <p className="text-xs text-zinc-500">
                  {publishedReviewCount} guest reviews
                </p>
              </div>
            )}
          </header>

          {gallery}

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-10">
              <section>
                <SectionHeading eyebrow="Welcome" title="About this hotel" />
                <p className="whitespace-pre-line text-base leading-8 text-zinc-600 dark:text-zinc-300">
                  {listing.description || "Hotel description has not been provided yet."}
                </p>
              </section>

              {destinationAreas.length > 0 && (
                <section>
                  <SectionHeading title="Hotel location areas" />
                  <FeatureList items={destinationAreas} />
                </section>
              )}

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading
                  eyebrow="Accommodation"
                  title="Rooms & rates"
                  description="Choose the room option that best suits your stay."
                />
                {roomOptions.length ? (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {roomOptions.map((room) => {
                      const selected = selectedRoomOption?.name === room.name
                      return (
                        <button
                          key={room.name}
                          type="button"
                          onClick={() => handleSelectRoom(room.name)}
                          aria-pressed={selected}
                          className={`rounded-2xl border p-5 text-left transition ${
                            selected
                              ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700 dark:bg-blue-950/30"
                              : "border-zinc-200 hover:border-zinc-400 dark:border-zinc-700"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="flex items-center gap-2 font-bold">
                              <BedDouble className="h-5 w-5 text-blue-800" />
                              {room.name}
                            </span>
                            {selected && <Check className="h-5 w-5 text-blue-700" />}
                          </div>
                          <p className="mt-4 text-2xl font-extrabold">
                            {formatCurrency(room.price, room.currency)}
                          </p>
                          <p className="mt-1 text-xs text-zinc-500">Per night</p>
                          {room.rate_type && (
                            <p className="mt-3 text-sm text-zinc-600">
                              {room.rate_type}
                            </p>
                          )}
                          {room.guests && (
                            <p className="mt-2 text-xs text-zinc-500">
                              Up to {room.guests} guests
                            </p>
                          )}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <FeatureList
                    items={roomTypes}
                    emptyText="Room options have not been published yet."
                  />
                )}
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Hotel facilities & amenities" />
                <FeatureList
                  items={amenities}
                  emptyText="Hotel amenities have not been listed yet."
                />
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Hotel information" />
                <DetailGrid details={hotelDetails} />
                {!hotelDetails.length && (
                  <p className="text-sm text-zinc-500">
                    Additional hotel information has not been published.
                  </p>
                )}
              </section>

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              {renderBookingCard("accommodation")}
              {renderWhatsAppCard(
                "Questions about this hotel?",
                "Contact our team if you need more information before booking.",
                `Hello, I have a question about ${listing.title} in ${listing.location}.`,
                "Contact us on WhatsApp"
              )}
            </aside>
          </div>
        </div>
      </main>
    )
  }

  // BUNGALOW
  if (isBungalow) {
    const bungalowDetails = [
      {
        label: "Bungalow type",
        value:
          getText(details, "bungalow_type") ||
          getText(details, "property_type"),
      },
      { label: "Bedrooms", value: getText(details, "bedrooms") },
      { label: "Bathrooms", value: getText(details, "bathrooms") },
      { label: "Maximum guests", value: getText(details, "max_guests") },
      { label: "Check-in time", value: getText(details, "check_in_time") },
      { label: "Check-out time", value: getText(details, "check_out_time") },
      { label: "Privacy", value: getText(details, "privacy") },
      { label: "Beach access", value: getText(details, "beach_access") },
    ].filter((item) => item.value)

    const bungalowFeatures = uniqueList(
      amenities,
      getList(details, "bungalow_features")
    )

    return (
      <main className="min-h-screen bg-[#faf9f6] pb-16 text-zinc-900 dark:bg-[#0a0a0a] dark:text-white">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <Link href="/bungalows" className="text-sm font-semibold text-emerald-800 hover:underline dark:text-emerald-400">
            ← Explore bungalows
          </Link>

          <header className="mt-6 rounded-2xl bg-[#183d35] p-6 text-white sm:p-8">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">
              <Home className="h-4 w-4" /> Private Zanzibar stay
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-5xl">
              {listing.title}
            </h1>
            <p className="mt-3 flex items-center gap-2 text-sm text-emerald-100">
              <MapPin className="h-4 w-4" />
              {listing.location || "Zanzibar"}
            </p>
            <div className="mt-4">{rating}</div>
          </header>

          {gallery}

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-10">
              <section>
                <SectionHeading
                  eyebrow="Your own space"
                  title="A private bungalow experience"
                  description="Discover the property, its layout and the facilities available during your stay."
                />
                <p className="whitespace-pre-line text-base leading-8 text-zinc-600 dark:text-zinc-300">
                  {listing.description || "Bungalow description has not been provided yet."}
                </p>
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Inside the bungalow" />
                <DetailGrid details={bungalowDetails} />
                {!bungalowDetails.length && (
                  <p className="text-sm text-zinc-500">
                    Bedroom, bathroom and property details have not been published yet.
                  </p>
                )}
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading
                  title="Facilities & features"
                  description="Features and amenities provided at this property."
                />
                <FeatureList
                  items={bungalowFeatures}
                  emptyText="Bungalow facilities have not been listed yet."
                />
              </section>

              {roomOptions.length > 0 && (
                <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                  <SectionHeading title="Available accommodation options" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    {roomOptions.map((room) => (
                      <button
                        key={room.name}
                        type="button"
                        onClick={() => handleSelectRoom(room.name)}
                        aria-pressed={selectedRoomOption?.name === room.name}
                        className={`rounded-xl border p-4 text-left ${
                          selectedRoomOption?.name === room.name
                            ? "border-emerald-700 bg-emerald-50 dark:bg-emerald-950/30"
                            : "border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        <p className="font-bold">{room.name}</p>
                        <p className="mt-2 text-lg font-extrabold">
                          {formatCurrency(room.price, room.currency)}
                        </p>
                        <p className="text-xs text-zinc-500">Per night</p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              {renderBookingCard("accommodation")}
              {renderWhatsAppCard(
                "Need more details?",
                "Ask our team about the bungalow, facilities or your preferred stay dates.",
                `Hello, I would like to know more about ${listing.title} in ${listing.location}.`,
                "Ask about this bungalow",
                true
              )}
            </aside>
          </div>
        </div>
      </main>
    )
  }

  // APARTMENT
  if (isApartment) {
    const apartmentDetails = [
      { label: "Property type", value: getText(details, "property_type") },
      { label: "Bedrooms", value: getText(details, "bedrooms") },
      { label: "Bathrooms", value: getText(details, "bathrooms") },
      { label: "Maximum guests", value: getText(details, "max_guests") },
      { label: "Check-in time", value: getText(details, "check_in_time") },
      { label: "Check-out time", value: getText(details, "check_out_time") },
    ].filter((item) => item.value)

    return (
      <main className="min-h-screen bg-white pb-16 dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <Link href="/apartments" className="text-sm font-semibold text-blue-800 hover:underline">
            ← Back to apartments
          </Link>

          <header className="mt-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
              Zanzibar apartment
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-zinc-950 dark:text-white sm:text-4xl">
              {listing.title}
            </h1>
            <div className="mt-3">{rating}</div>
          </header>

          {gallery}

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-8">
              <section>
                <SectionHeading title="About this apartment" />
                <p className="whitespace-pre-line leading-8 text-zinc-600 dark:text-zinc-300">
                  {listing.description || "Apartment description has not been provided."}
                </p>
              </section>

              <section>
                <SectionHeading title="Rooms & accommodation" />
                {roomOptions.length > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    {roomOptions.map((room) => (
                      <button
                        key={room.name}
                        type="button"
                        onClick={() => handleSelectRoom(room.name)}
                        aria-pressed={selectedRoomOption?.name === room.name}
                        className={`rounded-xl border p-4 text-left ${
                          selectedRoomOption?.name === room.name
                            ? "border-blue-700 bg-blue-50 dark:bg-blue-950/30"
                            : "border-zinc-200 dark:border-zinc-700"
                        }`}
                      >
                        <p className="font-bold">{room.name}</p>
                        <p className="mt-2 text-xl font-extrabold">
                          {formatCurrency(room.price, room.currency)}
                        </p>
                        <p className="text-xs text-zinc-500">Per night</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <FeatureList items={roomTypes} />
                )}
              </section>

              <section>
                <SectionHeading title="Apartment amenities" />
                <FeatureList items={amenities} />
              </section>

              {apartmentDetails.length > 0 && (
                <section>
                  <SectionHeading title="Apartment information" />
                  <DetailGrid details={apartmentDetails} />
                </section>
              )}

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              {renderBookingCard("accommodation")}
            </aside>
          </div>
        </div>
      </main>
    )
  }

  // TOUR & EXPERIENCES
  if (isTour) {
    const tourDuration =
      getText(details, "duration") ||
      getText(details, "tour_duration")

    const meetingPoint =
      getText(details, "meeting_point") ||
      getText(details, "pickup_point") ||
      listing.location

    const tourDetails = [
      { label: "Duration", value: tourDuration },
      { label: "Meeting point", value: meetingPoint },
      { label: "Hotel pickup", value: getText(details, "hotel_pickup") },
      { label: "Group size", value: getText(details, "group_size") },
      { label: "Difficulty", value: getText(details, "difficulty") },
      { label: "Departure time", value: getText(details, "departure_time") },
    ].filter((item) => item.value)

    return (
      <main className="min-h-screen bg-[#f8fafc] pb-16 dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <Link href="/tours" className="text-sm font-semibold text-blue-800 hover:underline">
            ← Discover more tours
          </Link>

          <header className="mt-6">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
              <Compass className="h-4 w-4" /> Zanzibar tour & experience
            </p>
            <h1 className="mt-2 max-w-4xl text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl">
              {listing.title}
            </h1>
            <div className="mt-4">{rating}</div>
          </header>

          {gallery}

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="space-y-10">
              <section>
                <SectionHeading eyebrow="The experience" title="About this tour" />
                <p className="whitespace-pre-line text-base leading-8 text-zinc-600 dark:text-zinc-300">
                  {listing.description || "Tour description has not been provided yet."}
                </p>
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading
                  title="Tour overview"
                  description="Important information to help you plan your experience."
                />
                <DetailGrid details={tourDetails} />
              </section>

              {tourMeetingPoints.length > 0 && (
                <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                  <SectionHeading title="Available meeting points" />
                  <FeatureList items={tourMeetingPoints} />
                </section>
              )}

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading
                  title="Your itinerary"
                  description="The planned activities and experience sequence."
                />
                {tourItinerary.length > 0 ? (
                  <ol className="space-y-4">
                    {tourItinerary.map((item, index) => (
                      <li key={`${item}-${index}`} className="flex gap-4">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-sm font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-200">
                          {index + 1}
                        </span>
                        <p className="pt-1.5 text-sm leading-6 text-zinc-700 dark:text-zinc-300">
                          {item}
                        </p>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="text-sm text-zinc-500">
                    The tour itinerary has not been published yet.
                  </p>
                )}
              </section>

              <section className="grid gap-6 border-t border-zinc-200 pt-8 dark:border-zinc-800 sm:grid-cols-2">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/20">
                  <h3 className="mb-4 flex items-center gap-2 font-bold text-emerald-900 dark:text-emerald-200">
                    <Check className="h-5 w-5" /> What&apos;s included
                  </h3>
                  <FeatureList
                    items={tourInclusions}
                    emptyText="Inclusions have not been specified."
                  />
                </div>
                <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 dark:border-amber-900 dark:bg-amber-950/20">
                  <h3 className="mb-4 flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                    <X className="h-5 w-5" /> What&apos;s excluded
                  </h3>
                  <FeatureList
                    items={tourExclusions}
                    emptyText="Exclusions have not been specified."
                  />
                </div>
              </section>

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              {renderBookingCard("tour")}
              {renderWhatsAppCard(
                "Tour questions?",
                "Contact our team for details about meeting points, pickup and the experience.",
                `Hello, I would like more information about the ${listing.title} tour in ${listing.location}.`,
                "Ask about this tour"
              )}
            </aside>
          </div>
        </div>
      </main>
    )
  }

  // CAR RENTAL
  if (isCarRental) {
    const vehicleDetails = [
      { label: "Transmission", value: getText(details, "transmission") },
      { label: "Fuel type", value: getText(details, "fuel_type") },
      { label: "Seats", value: getText(details, "seats") },
      { label: "Luggage capacity", value: getText(details, "luggage_capacity") },
      { label: "Vehicle category", value: getText(details, "vehicle_category") },
      { label: "Air conditioning", value: getText(details, "air_conditioning") },
    ].filter((item) => item.value)

    const rentalFeatures = getList(details, "vehicle_features")

    return (
      <main className="min-h-screen bg-[#f8fafc] pb-16 dark:bg-[#0a0a0a]">
        <div className="mx-auto max-w-7xl px-5 py-7 sm:px-8 lg:px-10">
          <Link href="/car-rentals" className="text-sm font-semibold text-blue-800 hover:underline">
            ← Browse car rentals
          </Link>

          <header className="mt-6">
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
              <Car className="h-4 w-4" /> Zanzibar car rental
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-5xl">
              {listing.title}
            </h1>
            <div className="mt-4">{rating}</div>
          </header>

          {gallery}

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-10">
              <section>
                <SectionHeading
                  eyebrow="Your journey starts here"
                  title="About this vehicle"
                />
                <p className="whitespace-pre-line text-base leading-8 text-zinc-600 dark:text-zinc-300">
                  {listing.description || "Vehicle description has not been provided yet."}
                </p>
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Vehicle specifications" />
                <DetailGrid details={vehicleDetails} />
                {!vehicleDetails.length && (
                  <p className="text-sm text-zinc-500">
                    Vehicle specifications have not been published yet.
                  </p>
                )}
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Vehicle features" />
                <FeatureList
                  items={rentalFeatures}
                  emptyText="Vehicle features have not been listed yet."
                />
              </section>

              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Rental rates" />
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                    <p className="text-sm font-semibold text-zinc-500">Self-drive</p>
                    <p className="mt-2 text-2xl font-extrabold text-zinc-950 dark:text-white">
                      {selfDrivePrice > 0
                        ? formatCurrency(selfDrivePrice, listingCurrency)
                        : "Unavailable"}
                    </p>
                    {selfDrivePrice > 0 && (
                      <p className="mt-1 text-xs text-zinc-500">Per day</p>
                    )}
                  </div>
                  <div className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                    <p className="text-sm font-semibold text-zinc-500">With driver</p>
                    <p className="mt-2 text-2xl font-extrabold text-zinc-950 dark:text-white">
                      {withDriverPrice > 0
                        ? formatCurrency(withDriverPrice, listingCurrency)
                        : "Unavailable"}
                    </p>
                    {withDriverPrice > 0 && (
                      <p className="mt-1 text-xs text-zinc-500">Per day</p>
                    )}
                  </div>
                </div>
              </section>

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-24 lg:self-start">
              {renderBookingCard("transport")}
              <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <div className="flex items-center gap-2 font-bold text-zinc-900 dark:text-white">
                  <ShieldCheck className="h-5 w-5 text-blue-700" />
                  Before you book
                </div>
                <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">
                  Select your rental option, pickup and return areas, dates and times. The booking team will verify availability.
                </p>
                <WhatsAppLink
                  message={`Hello, I have a question about renting ${listing.title} in Zanzibar.`}
                  className="mt-4 flex w-full items-center justify-center rounded-xl border border-green-700 px-4 py-3 text-sm font-bold text-green-800 hover:bg-green-50 dark:text-green-300"
                >
                  Ask about this vehicle
                </WhatsAppLink>
              </div>
            </aside>
          </div>
        </div>
      </main>
    )
  }

  // TAXI, TRANSFER, FLEET AND OTHER SERVICES
  const serviceTitle = isTaxiTransfer
    ? "Taxi & transfer service"
    : isFleet
      ? "Fleet transportation service"
      : "Travel service"

  const excludedDetailKeys = [
    "service_type",
    "self_drive_price",
    "with_driver_price",
    "rental_terms",
    "taxi_fixed_price",
    "taxi_route",
    "taxi_terms",
    "fleet_price",
    "fleet_description",
    "fleet_terms",
    "room_types",
    "room_options",
    "website_url",
    "pickup_areas",
    "dropoff_areas",
    "return_areas",
  ]

  const otherDetailEntries = Object.entries(details).filter(([key, value]) =>
    !excludedDetailKeys.includes(key) &&
    (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      (Array.isArray(value) &&
        value.every((item) => typeof item === "string" || typeof item === "number"))
    )
  )

  return (
    <main className="min-h-screen bg-zinc-50 pb-20 dark:bg-[#0a0a0a]">
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-8 lg:px-10">
        <Link href="/" className="text-sm font-semibold text-blue-800 hover:underline">
          ← Back
        </Link>

        <header className="mt-6">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-800">
            {serviceTitle}
          </p>
          <h1 className="mt-2 text-3xl font-extrabold text-zinc-950 dark:text-white sm:text-5xl">
            {listing.title}
          </h1>
          <div className="mt-4">{rating}</div>
        </header>

        {gallery}

        <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
          <div className="space-y-9">
            <section>
              <SectionHeading title="About this service" />
              <p className="whitespace-pre-line text-base leading-8 text-zinc-600 dark:text-zinc-300">
                {listing.description || "Description has not been provided yet."}
              </p>
            </section>

            {otherDetailEntries.length > 0 && (
              <section className="border-t border-zinc-200 pt-8 dark:border-zinc-800">
                <SectionHeading title="Service information" />
                <DetailGrid
                  details={otherDetailEntries.map(([key, value]) => ({
                    label: key
                      .replace(/_/g, " ")
                      .replace(/\b\w/g, (letter) => letter.toUpperCase()),
                    value: Array.isArray(value)
                      ? value.join(", ")
                      : typeof value === "boolean"
                        ? value ? "Yes" : "No"
                        : String(value),
                  }))}
                />
              </section>
            )}

            {isTaxiTransfer && taxiPrice > 0 && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <SectionHeading title="Transfer fare" />
                <p className="text-3xl font-extrabold">
                  {formatCurrency(taxiPrice, listingCurrency)}
                </p>
                <p className="mt-1 text-sm text-zinc-500">Per trip</p>
              </section>
            )}

            {isFleet && fleetPrice > 0 && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
                <SectionHeading title="Fleet service rate" />
                <p className="text-3xl font-extrabold">
                  {formatCurrency(fleetPrice, listingCurrency)}
                </p>
                <p className="mt-1 text-sm text-zinc-500">Per day</p>
              </section>
            )}

            {renderReviews()}
          </div>

          <aside className="lg:sticky lg:top-24 lg:self-start">
            {renderBookingCard("transport")}
          </aside>
        </div>
      </div>
    </main>
  )
}
