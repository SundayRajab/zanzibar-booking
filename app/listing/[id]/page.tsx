
"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { CalendarDays, MapPin, Star, Users, X, BedDouble, Check } from "lucide-react"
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

const formatCurrency = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount)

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
      setBookingDetails((current) => ({
        ...current,
        guests: requestedGuests,
      }))
    }

    if (Number.isSafeInteger(requestedTickets) && requestedTickets > 0) {
      setBookingDetails((current) => ({
        ...current,
        tickets: requestedTickets,
      }))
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

  const category = listing.category.toLowerCase()
  const isTour = category.includes("tour")
  const isCar = category.includes("car")
  const isHotel = category.includes("hotel")
  const isBungalow = category.includes("bungalow")
  const isAccommodation = isHotel || isBungalow

  const listingCurrency = listing.currency || "USD"
  const roomOptions = getRoomOptions(listing.details, listingCurrency)

  const roomTypes =
    typeof listing.details?.room_types === "string"
      ? listing.details.room_types
          .split(",")
          .map((roomType) => roomType.trim())
          .filter(Boolean)
      : []

  const selectedRoomOption =
    roomOptions.find(
      (option) => option.name === bookingDetails.room_type
    ) ?? roomOptions[0]

  const currentPrice =
    isAccommodation && selectedRoomOption
      ? selectedRoomOption.price
      : Number(listing.price)

  const currentCurrency =
    isAccommodation && selectedRoomOption
      ? selectedRoomOption.currency
      : listingCurrency

  const formatPrice = (amount: number) =>
    formatCurrency(amount, currentCurrency)

  const configuredMaximumGuests = Number(listing.details?.max_guests)

  const guestLimit =
    selectedRoomOption?.guests ??
    (
      Number.isSafeInteger(configuredMaximumGuests) &&
      configuredMaximumGuests > 0
        ? configuredMaximumGuests
        : undefined
    )

  const calculateDays = () => {
    if (!startDate || (!endDate && !isTour)) return 1

    const start = new Date(`${startDate}T00:00:00`)
    const end = new Date(`${endDate || startDate}T00:00:00`)
    const difference = end.getTime() - start.getTime()
    const days = Math.ceil(difference / (1000 * 60 * 60 * 24))

    return days > 0 ? days : 0
  }

  const calculatedDays = calculateDays()

  const calculateTotalPrice = () => {
    if (isTour) {
      const tickets =
        typeof bookingDetails.tickets === "number"
          ? bookingDetails.tickets
          : 1

      return currentPrice * tickets
    }

    return currentPrice * calculatedDays
  }

  const totalPrice = calculateTotalPrice()

  const galleryImages =
    listing.images
      ?.filter(
        (image) => typeof image === "string" && image.trim() !== ""
      )
      .slice(0, 5) || []

  const hasPrice =
    Number.isFinite(currentPrice) && currentPrice > 0

  const publishedRating = Number(listing.average_rating)
  const publishedReviewCount = Number(listing.reviews_count)

  const hasPublishedRating =
    Number.isFinite(publishedRating) &&
    publishedRating > 0 &&
    publishedRating <= 5 &&
    Number.isSafeInteger(publishedReviewCount) &&
    publishedReviewCount > 0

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

    if (!startDate || (!isTour && !endDate)) {
      setBookingError("Please select your dates first.")
      return
    }

    if (!isTour && endDate <= startDate) {
      setBookingError("Check-out date must be after check-in date.")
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
      typeof bookingDetails.guests === "number"
        ? bookingDetails.guests
        : 1

    if (isAccommodation && guestLimit && guests > guestLimit) {
      setBookingError(`This room allows a maximum of ${guestLimit} guests.`)
      return
    }

    setSubmitting(true)
    submissionStarted.current = true

    const finalEndDate = isTour && !endDate ? startDate : endDate

    const requestBookingDetails = {
      ...bookingDetails,
      ...(isAccommodation && selectedRoomOption
        ? { room_type: selectedRoomOption.name }
        : {}),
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

    if (selectedRoomOption) {
      search.set("room_type", selectedRoomOption.name)
    } else if (typeof bookingDetails.room_type === "string") {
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

  const renderReviews = (modern = false) => (
    <section className={modern ? "space-y-5" : "border-b border-zinc-200 pb-8"}>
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
                {[1, 2, 3, 4, 5].map((rating) => (
                  <button
                    key={rating}
                    type="button"
                    onClick={() => setReviewRating(rating)}
                    aria-label={`Rate ${rating} out of 5`}
                    aria-pressed={reviewRating === rating}
                    className="rounded p-1 focus:outline-none focus:ring-2 focus:ring-blue-700"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        rating <= reviewRating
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
                placeholder="Tell future guests about your stay"
                rows={3}
                className="mt-2 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm dark:border-zinc-700 dark:bg-zinc-950"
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

  if (isAccommodation) {
    const detailRows = Object.entries(listing.details || {})
      .filter(([key, value]) =>
        key !== "room_types" &&
        key !== "room_options" &&
        key !== "website_url" &&
        (
          typeof value === "string" ||
          typeof value === "number" ||
          typeof value === "boolean" ||
          (
            Array.isArray(value) &&
            value.every(
              (item) => typeof item === "string" || typeof item === "number"
            )
          )
        )
      )
      .map(([key, value]) => ({
        label: key.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
        value:
          typeof value === "boolean"
            ? value ? "Yes" : "No"
            : Array.isArray(value)
              ? value.join(", ")
              : String(value),
      }))

    return (
      <div className="min-h-screen bg-white pb-16 text-zinc-900">
        <div className="mx-auto max-w-7xl px-5 pb-8 pt-7 sm:px-8 lg:px-10">
          <Link
            href={isHotel ? "/hotels" : "/bungalows"}
            className="text-sm font-medium text-blue-800 underline underline-offset-4 hover:text-blue-950"
          >
            {isHotel ? "Back to hotels" : "Back to bungalows"}
          </Link>

          <header className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-800">
                {isHotel ? "Hotel in Zanzibar" : "Bungalow in Zanzibar"}
              </p>

              <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight text-zinc-950 sm:text-4xl">
                {listing.title}
              </h1>

              <p className="mt-2 flex items-center gap-1.5 text-sm text-zinc-600 sm:text-base">
                <MapPin className="h-4 w-4 shrink-0" />
                {listing.location || "Location not provided"}
              </p>
            </div>

            {hasPublishedRating && (
              <div className="inline-flex items-center gap-2 self-start rounded-lg border border-zinc-200 px-3 py-2 text-sm sm:self-auto">
                <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
                <span className="font-semibold">{publishedRating.toFixed(1)}</span>
                <span className="text-zinc-600">
                  ({publishedReviewCount} reviews)
                </span>
              </div>
            )}
          </header>

          <section
            aria-label={`${isHotel ? "Hotel" : "Bungalow"} photos`}
            className="relative mt-6 overflow-hidden rounded-xl bg-zinc-100"
          >
            {galleryImages.length > 0 ? (
              <div className="grid h-[300px] grid-cols-1 gap-2 md:h-[460px] md:grid-cols-4 md:grid-rows-2">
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
                Photos have not been provided for this property.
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

          <div className="mt-9 grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
            <div className="min-w-0 space-y-10">
              <section className="border-b border-zinc-200 pb-8">
                <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                  {isHotel ? "About this hotel" : "About this bungalow"}
                </h2>

                <p className="mt-4 whitespace-pre-line text-base leading-7 text-zinc-700">
                  {listing.description || "A description has not been provided for this property."}
                </p>
              </section>

              <section className="border-b border-zinc-200 pb-8">
                <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                  {isHotel ? "Rooms & accommodation" : "Choose your bungalow accommodation"}
                </h2>

                {roomOptions.length > 0 ? (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    {roomOptions.map((room) => {
                      const selected = selectedRoomOption?.name === room.name

                      return (
                        <button
                          key={room.name}
                          type="button"
                          onClick={() => handleSelectRoom(room.name)}
                          aria-pressed={selected}
                          className={`rounded-xl border p-5 text-left transition ${
                            selected
                              ? "border-blue-700 bg-blue-50 ring-1 ring-blue-700"
                              : "border-zinc-200 bg-white hover:border-zinc-400"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2">
                              <BedDouble className="mt-0.5 h-5 w-5 shrink-0 text-blue-800" />
                              <span className="font-semibold leading-6 text-zinc-900">
                                {room.name}
                              </span>
                            </div>

                            {selected && (
                              <Check className="h-5 w-5 shrink-0 text-blue-700" />
                            )}
                          </div>

                          <p className="mt-4 text-xl font-bold text-zinc-950">
                            {formatCurrency(room.price, room.currency)}
                          </p>

                          <p className="mt-1 text-xs text-zinc-500">
                            Per night
                          </p>

                          {room.rate_type && (
                            <p className="mt-3 text-sm text-zinc-700">
                              {room.rate_type}
                            </p>
                          )}

                          {room.guests && (
                            <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-500">
                              <Users className="h-3.5 w-3.5" />
                              Up to {room.guests} guests
                            </p>
                          )}

                          <span className="mt-4 block text-xs font-semibold text-blue-800">
                            {selected ? "Selected accommodation" : "Select this accommodation"}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : roomTypes.length > 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {roomTypes.map((roomType) => (
                      <span
                        key={roomType}
                        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm text-zinc-800"
                      >
                        {roomType}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-sm leading-6 text-zinc-600">
                    Room information has not been provided for this property.
                  </p>
                )}
              </section>

              <section className="border-b border-zinc-200 pb-8">
                <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                  Property information
                </h2>

                {detailRows.length > 0 ? (
                  <dl className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-2">
                    {detailRows.map((detail) => (
                      <div key={detail.label} className="border-b border-zinc-100 pb-4">
                        <dt className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                          {detail.label}
                        </dt>
                        <dd className="mt-1 text-sm leading-6 text-zinc-800">
                          {detail.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p className="mt-4 text-sm leading-6 text-zinc-600">
                    Additional property information has not been published.
                  </p>
                )}
              </section>

              {renderReviews()}
            </div>

            <aside className="lg:sticky lg:top-28 lg:self-start">
              <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm sm:p-6">
                <div className="border-b border-zinc-200 pb-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                    {selectedRoomOption ? "Selected room rate" : "Published rate"}
                  </p>

                  <p className="mt-1">
                    {hasPrice ? (
                      <>
                        <span className="text-2xl font-semibold text-zinc-950">
                          {formatPrice(currentPrice)}
                        </span>
                        <span className="ml-1 text-sm text-zinc-600">/ night</span>
                      </>
                    ) : (
                      <span className="text-base font-semibold text-zinc-800">
                        Rate not listed
                      </span>
                    )}
                  </p>

                  {selectedRoomOption && (
                    <p className="mt-2 text-xs text-zinc-600">
                      {selectedRoomOption.name}
                    </p>
                  )}
                </div>

                <div className="mt-5 overflow-hidden rounded-lg border border-zinc-300">
                  <div className="grid grid-cols-2">
                    <label className="border-b border-r border-zinc-300 p-3">
                      <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Check-in
                      </span>

                      <input
                        type="date"
                        value={startDate}
                        onChange={(event) => setStartDate(event.target.value)}
                        min={new Date().toISOString().slice(0, 10)}
                        className="w-full min-w-0 bg-transparent text-sm text-zinc-800 focus:outline-none"
                      />
                    </label>

                    <label className="border-b border-zinc-300 p-3">
                      <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                        <CalendarDays className="h-3.5 w-3.5" />
                        Check-out
                      </span>

                      <input
                        type="date"
                        value={endDate}
                        onChange={(event) => setEndDate(event.target.value)}
                        min={startDate || new Date().toISOString().slice(0, 10)}
                        className="w-full min-w-0 bg-transparent text-sm text-zinc-800 focus:outline-none"
                      />
                    </label>

                    <label className="col-span-2 p-3">
                      <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-zinc-600">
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
                          setBookingDetails((current) => ({
                            ...current,
                            guests: Math.max(1, Number(event.target.value) || 1),
                          }))
                        }
                        className="w-full bg-transparent text-sm text-zinc-800 focus:outline-none"
                      />
                      {guestLimit && (
                        <span className="mt-1 block text-xs text-zinc-500">
                          Maximum {guestLimit} guests for this room
                        </span>
                      )}
                    </label>

                    {roomOptions.length > 0 ? (
                      <label className="col-span-2 border-t border-zinc-300 p-3">
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                          Select room
                        </span>

                        <select
                          value={selectedRoomOption?.name ?? ""}
                          onChange={(event) => handleSelectRoom(event.target.value)}
                          className="w-full bg-transparent text-sm text-zinc-800 focus:outline-none"
                        >
                          {roomOptions.map((room) => (
                            <option key={room.name} value={room.name}>
                              {room.name} — {formatCurrency(room.price, room.currency)}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : roomTypes.length > 0 ? (
                      <label className="col-span-2 border-t border-zinc-300 p-3">
                        <span className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-zinc-600">
                          Published room type
                        </span>

                        <select
                          value={
                            typeof bookingDetails.room_type === "string"
                              ? bookingDetails.room_type
                              : ""
                          }
                          onChange={(event) =>
                            setBookingDetails((current) => ({
                              ...current,
                              room_type: event.target.value,
                            }))
                          }
                          className="w-full bg-transparent text-sm text-zinc-800 focus:outline-none"
                        >
                          <option value="" disabled>Select room type</option>
                          {roomTypes.map((roomType) => (
                            <option key={roomType} value={roomType}>
                              {roomType}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                  </div>
                </div>

                {bookingError && (
                  <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                    {bookingError}
                  </p>
                )}

                <button
                  type="button"
                  onClick={handleBookNow}
                  disabled={submitting || authLoading || !hasPrice}
                  className="mt-4 w-full rounded-lg bg-blue-800 px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Sending request…" : "Check availability"}
                </button>

                <p className="mt-3 text-center text-xs leading-5 text-zinc-600">
                  Availability is checked when you send your booking request.
                </p>

                {hasPrice && totalPrice > 0 && startDate && endDate && calculatedDays > 0 && (
                  <div className="mt-5 border-t border-zinc-200 pt-4">
                    <div className="flex justify-between gap-3 text-sm text-zinc-700">
                      <span>
                        {formatPrice(currentPrice)} × {calculatedDays} nights
                      </span>
                      <span>{formatPrice(totalPrice)}</span>
                    </div>

                    <div className="mt-3 flex justify-between border-t border-zinc-200 pt-3 font-semibold text-zinc-950">
                      <span>Listed total</span>
                      <span>{formatPrice(totalPrice)}</span>
                    </div>

                    <p className="mt-2 text-xs leading-5 text-zinc-500">
                      The booking service verifies the current listing rate before checkout.
                    </p>
                  </div>
                )}

                <div className="mt-5 border-t border-zinc-200 pt-5">
                  <h3 className="text-sm font-semibold text-zinc-900">
                    Guest information
                  </h3>
                  {customerContactFields}
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-zinc-200 bg-zinc-50 p-5">
                <h3 className="text-sm font-semibold text-zinc-900">
                  Questions about this {isHotel ? "hotel" : "bungalow"}?
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-zinc-600">
                  Contact the team before sending your booking request.
                </p>

                <WhatsAppLink
                  message={`Hello, I have a question about ${listing.title} in ${listing.location}.`}
                  className="mt-4 inline-flex w-full items-center justify-center rounded-lg border border-green-700 px-4 py-2.5 text-sm font-semibold text-green-900 hover:bg-green-50"
                >
                  Message us on WhatsApp
                </WhatsAppLink>
              </div>
            </aside>
          </div>
        </div>
      </div>
    )
  }

  // Tours and car rentals use the general listing layout.
  const detailEntries = Object.entries(listing.details || {}).filter(
    ([, value]) =>
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number"))
  )

  return (
    <div className="min-h-screen bg-zinc-50 pb-24 font-sans dark:bg-[#0a0a0a]">
      <div className="mx-auto max-w-7xl px-6 py-8 lg:px-24">
        <Link
          href={isTour ? "/tours" : "/car-rentals"}
          className="text-sm font-medium text-blue-700 underline"
        >
          {isTour ? "Back to tours" : "Back to car rentals"}
        </Link>

        <h1 className="mb-4 mt-5 text-3xl font-extrabold tracking-tight text-black dark:text-white md:text-5xl">
          {listing.title}
        </h1>

        <div className="mb-6 flex flex-wrap items-center gap-4 font-medium text-zinc-600 dark:text-zinc-300">
          <span className="flex items-center gap-1">
            <Star className="h-4 w-4 fill-amber-500 text-amber-500" />
            {listing.average_rating && listing.average_rating > 0
              ? `${listing.average_rating} (${listing.reviews_count || 0} reviews)`
              : "No reviews yet"}
          </span>

          <span className="flex items-center gap-1">
            <MapPin className="h-4 w-4" />
            {listing.location}
          </span>

          <span className="rounded-full bg-zinc-200 px-3 py-1 text-xs font-bold uppercase tracking-widest text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
            {listing.category}
          </span>
        </div>

        <div className="grid h-[50vh] grid-cols-1 grid-rows-2 gap-2 overflow-hidden rounded-3xl md:h-[60vh] md:grid-cols-4">
          {galleryImages.length === 0 ? (
            <div className="col-span-full row-span-full flex items-center justify-center bg-zinc-100 text-sm text-zinc-600 dark:bg-zinc-900">
              Listing photos have not been provided.
            </div>
          ) : (
            galleryImages.map((image, index) => (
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
            ))
          )}
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-6 py-8 lg:grid-cols-3 lg:px-24">
        <div className="space-y-10 lg:col-span-2">
          <section className="border-b border-zinc-200 pb-8 dark:border-zinc-800">
            <h2 className="mb-4 text-2xl font-bold text-black dark:text-white">
              {isCar ? "Vehicle details" : "About this experience"}
            </h2>

            <p className="text-lg leading-relaxed text-zinc-600 dark:text-zinc-400">
              {listing.description || "A description has not been provided for this listing."}
            </p>
          </section>

          {detailEntries.length > 0 && (
            <section className="border-b border-zinc-200 pb-8 dark:border-zinc-800">
              <h3 className="mb-6 text-xl font-bold text-black dark:text-white">
                Specific details
              </h3>

              <div className="grid grid-cols-2 gap-x-8 gap-y-6 md:grid-cols-3">
                {detailEntries.map(([key, value]) => (
                  <div key={key}>
                    <p className="mb-1 text-sm font-semibold uppercase tracking-wider text-zinc-500">
                      {key.replace(/_/g, " ")}
                    </p>
                    <p className="text-lg font-medium text-black dark:text-white">
                      {Array.isArray(value) ? value.join(", ") : String(value)}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {renderReviews(true)}
        </div>

        <div className="lg:col-span-1">
          <div className="sticky top-24">
            <div className="mb-8 rounded-3xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
              <div className="mb-6 flex items-baseline gap-1">
                <span className="text-3xl font-extrabold text-black dark:text-white">
                  {formatPrice(currentPrice)}
                </span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  / {isCar ? "day" : "person"}
                </span>
              </div>

              <div className="mb-4 overflow-hidden rounded-xl border border-zinc-300 dark:border-zinc-700">
                <div className="flex border-b border-zinc-300 dark:border-zinc-700">
                  <label className="w-1/2 border-r border-zinc-300 p-3 dark:border-zinc-700">
                    <span className="mb-1 block text-xs font-bold uppercase text-zinc-900 dark:text-white">
                      {isCar ? "Pick-up" : "Date"}
                    </span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(event) => setStartDate(event.target.value)}
                      min={new Date().toISOString().slice(0, 10)}
                      className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300"
                    />
                  </label>

                  {!isTour && (
                    <label className="w-1/2 p-3">
                      <span className="mb-1 block text-xs font-bold uppercase text-zinc-900 dark:text-white">
                        Drop-off
                      </span>
                      <input
                        type="date"
                        value={endDate}
                        onChange={(event) => setEndDate(event.target.value)}
                        min={startDate || new Date().toISOString().slice(0, 10)}
                        className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300"
                      />
                    </label>
                  )}
                </div>

                <div className="p-3">
                  {isTour && (
                    <label className="block">
                      <span className="mb-1 block text-xs font-bold uppercase text-zinc-900 dark:text-white">
                        Tickets / People
                      </span>
                      <input
                        type="number"
                        min="1"
                        max={guestLimit}
                        value={
                          typeof bookingDetails.tickets === "number"
                            ? bookingDetails.tickets
                            : 1
                        }
                        onChange={(event) =>
                          setBookingDetails((current) => ({
                            ...current,
                            tickets: Math.max(1, Number(event.target.value) || 1),
                          }))
                        }
                        className="w-full bg-transparent text-sm text-zinc-700 dark:text-zinc-300"
                      />
                    </label>
                  )}
                </div>
              </div>

              {bookingError && (
                <p role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {bookingError}
                </p>
              )}

              <button
                type="button"
                onClick={handleBookNow}
                disabled={submitting || authLoading || !hasPrice}
                className="flex w-full items-center justify-center rounded-xl bg-blue-800 py-4 text-lg font-bold text-white hover:bg-blue-900 disabled:opacity-50"
              >
                {submitting ? "Requesting..." : "Reserve"}
              </button>

              {totalPrice > 0 && startDate && (isTour || endDate) && (
                <div className="mt-6 space-y-4 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                  <div className="flex justify-between text-sm text-zinc-700 dark:text-zinc-300">
                    <span>
                      {formatPrice(currentPrice)} × {
                        isTour
                          ? typeof bookingDetails.tickets === "number"
                            ? bookingDetails.tickets
                            : 1
                          : calculatedDays
                      } {isTour ? "tickets" : "days"}
                    </span>

                    <span>{formatPrice(totalPrice)}</span>
                  </div>

                  <div className="flex justify-between border-t border-zinc-200 pt-4 text-lg font-extrabold text-black dark:border-zinc-800 dark:text-white">
                    <span>Total</span>
                    <span>{formatPrice(totalPrice)}</span>
                  </div>
                </div>
              )}

              <div className="mt-8 border-t border-zinc-200 pt-6 dark:border-zinc-800">
                <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-black dark:text-white">
                  Customer information
                </h3>
                {customerContactFields}
              </div>
            </div>

            <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-6 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
              <h3 className="mb-2 text-lg font-bold text-black dark:text-white">
                Have questions?
              </h3>

              <p className="mb-6 text-sm text-zinc-500 dark:text-zinc-400">
                Ask a question with the listing name included in your message.
              </p>

              <WhatsAppLink
                message={`Hello, I have a question about ${listing.title} (${listing.category}) in ${listing.location}.`}
                className="flex w-full items-center justify-center rounded-xl border-2 border-green-500 py-3 font-bold text-green-700 hover:bg-green-50 dark:text-green-300"
              >
                Message us on WhatsApp
              </WhatsAppLink>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
