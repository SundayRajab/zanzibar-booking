
"use client"

import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/app/lib/supabase"
import { useAuth } from "@/app/lib/AuthContext"
import ListingImage from "@/app/components/ListingImage"

type Listing = {
  id: string
  title: string
  category: string
  location: string
  price: number
  currency?: string
  images: string[]
  details?: Record<string, unknown>
  created_at: string
}

type Details = Record<string, string>

const ZANZIBAR_AREAS = [
  "Stone Town",
  "Shangani",
  "Forodhani",
  "Malindi",
  "Mbweni",
  "Fumba",
  "Mangapwani",
  "Bububu",
  "Mtoni",
  "Chukwani",
  "Nungwi",
  "Kendwa",
  "Mnarani",
  "Matemwe",
  "Pwani Mchangani",
  "Kiwengwa",
  "Pongwe",
  "Uroa",
  "Chwaka",
  "Paje",
  "Bwejuu",
  "Jambiani",
  "Michamvi",
  "Pingwe",
  "Dongwe",
  "Kizimkazi",
  "Makunduchi",
  "Jozani",
  "Dunga",
  "Kizimbani",
  "Chake Chake",
  "Wete",
  "Mkoani",
  "Micheweni",
  "Misali Island",
  "Zanzibar Airport",
  "Zanzibar Ferry Terminal",
]

const inputClass =
  "w-full rounded-xl border border-zinc-200 bg-white px-4 py-3 text-sm text-zinc-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"

const labelClass =
  "mb-1.5 block text-xs font-bold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"

const sectionClass =
  "space-y-4 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50"

const panelClass =
  "rounded-xl border border-blue-200 bg-blue-50/60 p-4 dark:border-blue-900 dark:bg-blue-950/20"

function parseList(value: string) {
  return [...new Set(
    value
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
  )]
}

function formatPrice(price: number, currency = "USD") {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: currency === "TZS" ? 0 : 2,
    }).format(price)
  } catch {
    return `${currency} ${price.toLocaleString()}`
  }
}

function getPriceUnit(category: string) {
  if (category === "hotels" || category === "bungalows") return "night"
  if (category === "cars") return "service"
  return "person"
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  min,
  step,
  required = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: string
  min?: string
  step?: string
  required?: boolean
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        min={min}
        step={step}
        required={required}
        className={inputClass}
      />
    </div>
  )
}

function SelectField({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  rows?: number
}) {
  return (
    <div>
      <label className={labelClass}>{label}</label>
      <textarea
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`${inputClass} resize-y`}
      />
    </div>
  )
}

function AreaField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder: string
}) {
  return (
    <TextAreaField
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      rows={3}
    />
  )
}

function SectionHeading({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <div>
      <h4 className="font-bold text-sm text-zinc-900 dark:text-white">
        {title}
      </h4>
      {description && (
        <p className="mt-1 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          {description}
        </p>
      )}
    </div>
  )
}

function getString(value: unknown) {
  return typeof value === "string" ? value : ""
}

export default function AdminListingsPage() {
  const { user, loading: authLoading } = useAuth()

  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [filterCategory, setFilterCategory] = useState("all")
  const [loadError, setLoadError] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  const [isModalOpen, setIsModalOpen] = useState(false)

  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState("hotels")
  const [location, setLocation] = useState("")
  const [customLocation, setCustomLocation] = useState("")
  const [isCustomLocation, setIsCustomLocation] = useState(false)
  const [price, setPrice] = useState("")
  const [currency, setCurrency] = useState("USD")
  const [imageUrl, setImageUrl] = useState("")
  const [details, setDetails] = useState<Details>({})

  const serviceType = details.service_type || "car_rental"

  const updateDetail = (key: string, value: string) => {
    setDetails((current) => ({
      ...current,
      [key]: value,
    }))
  }

  const fetchListings = useCallback(async () => {
    setLoading(true)
    setLoadError("")

    try {
      if (!user) {
        setListings([])
        return
      }

      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession()

      if (sessionError) throw sessionError

      const accessToken = sessionData.session?.access_token

      if (!accessToken) {
        throw new Error("Your admin session has expired. Sign in again.")
      }

      const response = await fetch(
        "/api/admin/listings?page=1&limit=100",
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        }
      )

      const payload: unknown = await response.json()

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Unable to load listings."

        throw new Error(message)
      }

      if (
        typeof payload !== "object" ||
        payload === null ||
        !("listings" in payload) ||
        !Array.isArray(payload.listings)
      ) {
        throw new Error("The listings response was invalid.")
      }

      setListings(payload.listings as Listing[])
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Unable to load listings."
      )
      setListings([])
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!authLoading) void fetchListings()
  }, [authLoading, fetchListings])

  const resetForm = () => {
    setTitle("")
    setDescription("")
    setCategory("hotels")
    setLocation("")
    setCustomLocation("")
    setIsCustomLocation(false)
    setPrice("")
    setCurrency("USD")
    setImageUrl("")
    setDetails({})
  }

  const openAddModal = () => {
    resetForm()
    setLoadError("")
    setSuccessMessage("")
    setIsModalOpen(true)
  }

  const handleCategoryChange = (nextCategory: string) => {
    setCategory(nextCategory)
    setDetails({})
  }

  const handleAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setLoadError("")
    setSuccessMessage("")

    try {
      const finalLocation = isCustomLocation
        ? customLocation.trim()
        : location.trim()

      if (!finalLocation) {
        throw new Error("Please select or enter a listing location.")
      }

      if (!title.trim() || !description.trim()) {
        throw new Error("Title and description are required.")
      }

      if (!price || !Number.isFinite(Number(price)) || Number(price) <= 0) {
        throw new Error("Enter a valid listing price.")
      }

      if (category === "cars") {
        if (
          serviceType === "car_rental" &&
          !details.self_drive_price &&
          !details.with_driver_price
        ) {
          throw new Error(
            "Enter at least one rental rate: Self-drive or With driver."
          )
        }

        if (
          serviceType === "taxi_transfer" &&
          (!details.taxi_fixed_price ||
            Number(details.taxi_fixed_price) <= 0)
        ) {
          throw new Error("Enter a valid Taxi / Transfer fixed price.")
        }

        if (
          serviceType === "fleet" &&
          (!details.fleet_price || Number(details.fleet_price) <= 0)
        ) {
          throw new Error("Enter a valid Fleet service price.")
        }
      }

      if (
        category === "hotels" &&
        details.max_guests &&
        Number(details.max_guests) < 1
      ) {
        throw new Error("Maximum guests must be at least 1.")
      }

      if (
        category === "bungalows" &&
        details.max_guests &&
        Number(details.max_guests) < 1
      ) {
        throw new Error("Maximum guests must be at least 1.")
      }

      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession()

      if (sessionError) throw sessionError

      const accessToken = sessionData.session?.access_token

      if (!accessToken) {
        throw new Error("Your admin session has expired. Sign in again.")
      }

      const listingDetails: Record<string, unknown> = {
        ...details,
      }

      // HOTEL
      if (category === "hotels") {
        listingDetails.destination_areas = parseList(
          details.destination_areas || ""
        )
        listingDetails.amenities = parseList(details.amenities || "")
        listingDetails.room_types = details.room_types || ""
        listingDetails.max_guests = details.max_guests
          ? Number(details.max_guests)
          : null
      }

      // BUNGALOW
      if (category === "bungalows") {
        listingDetails.destination_areas = parseList(
          details.destination_areas || ""
        )
        listingDetails.amenities = parseList(details.amenities || "")
        listingDetails.bungalow_features = parseList(
          details.bungalow_features || ""
        )
        listingDetails.max_guests = details.max_guests
          ? Number(details.max_guests)
          : null
        listingDetails.bedrooms = details.bedrooms
          ? Number(details.bedrooms)
          : null
        listingDetails.bathrooms = details.bathrooms
          ? Number(details.bathrooms)
          : null
      }

      // CAR RENTAL AND TRANSPORT
      if (category === "cars") {
        const pickupAreas = parseList(details.pickup_areas || "")
        const dropoffAreas = parseList(
          details.dropoff_areas || details.return_areas || ""
        )

        listingDetails.pickup_areas = pickupAreas
        listingDetails.dropoff_areas = dropoffAreas

        // Keep legacy key for compatibility with existing records/pages.
        listingDetails.return_areas = dropoffAreas

        if (details.seats) {
          listingDetails.seats = Number(details.seats)
        }
      }

      // TOURS
      if (category === "tours") {
        const tourLocations = parseList(details.tour_locations || "")
        const meetingPoints = parseList(details.meeting_points || "")
        const pickupAreas = parseList(details.pickup_areas || "")

        listingDetails.tour_locations = tourLocations
        listingDetails.meeting_points = meetingPoints
        listingDetails.meeting_point =
          details.meeting_point?.trim() || meetingPoints[0] || ""
        listingDetails.pickup_areas = pickupAreas
      }

      const response = await fetch("/api/admin/listings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          location: finalLocation,
          price: Number(price),
          currency,
          images: imageUrl.trim() ? [imageUrl.trim()] : [],
          details: listingDetails,
        }),
      })

      const payload: unknown = await response.json()

      if (!response.ok) {
        const message =
          typeof payload === "object" &&
          payload !== null &&
          "error" in payload &&
          typeof payload.error === "string"
            ? payload.error
            : "Unable to publish listing."

        throw new Error(message)
      }

      resetForm()
      setIsModalOpen(false)
      setSuccessMessage("Listing published successfully.")
      await fetchListings()
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Unable to publish listing."
      )
    } finally {
      setSubmitting(false)
    }
  }

  const filteredListings = listings.filter(
    (listing) =>
      filterCategory === "all" || listing.category === filterCategory
  )

  const categories = [
    { value: "all", label: "All listings" },
    { value: "hotels", label: "Hotels" },
    { value: "bungalows", label: "Bungalows" },
    { value: "tours", label: "Tours" },
    { value: "cars", label: "Transport" },
  ]

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600 dark:text-cyan-400">
            Oceanora Administration
          </p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-black dark:text-white">
            Listings Management
          </h1>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Manage accommodation, tours, car rentals and transport services.
          </p>
        </div>

        <button
          onClick={openAddModal}
          className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 font-bold text-white shadow-md transition hover:opacity-90"
        >
          + Add New Listing
        </button>
      </div>

      {/* FEEDBACK */}
      {loadError && !isModalOpen && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {loadError}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-200"
        >
          {successMessage}
        </div>
      )}

      {/* FILTERS */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {categories.map((item) => (
          <button
            key={item.value}
            onClick={() => setFilterCategory(item.value)}
            className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold transition ${
              filterCategory === item.value
                ? "bg-black text-white dark:bg-white dark:text-black"
                : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* LISTINGS */}
      {loading ? (
        <div className="flex justify-center py-20">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
          {filteredListings.map((listing) => {
            const service =
              typeof listing.details?.service_type === "string"
                ? listing.details.service_type.replace(/_/g, " ")
                : ""

            return (
              <article
                key={listing.id}
                className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="relative h-48 overflow-hidden">
                  <ListingImage
                    images={listing.images}
                    title={listing.title}
                    className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                  />

                  <span className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-1 text-xs font-bold uppercase tracking-wide text-white">
                    {listing.category}
                  </span>

                  <span className="absolute right-3 top-3 rounded-md bg-white/90 px-2 py-1 text-xs font-bold text-zinc-900">
                    {listing.currency || "USD"}
                  </span>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h3 className="mb-1 line-clamp-1 text-lg font-bold text-black dark:text-white">
                    {listing.title}
                  </h3>

                  <p className="mb-3 line-clamp-1 text-sm text-zinc-500 dark:text-zinc-400">
                    📍 {listing.location}
                  </p>

                  {service && (
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-blue-700 dark:text-cyan-400">
                      {service}
                    </p>
                  )}

                  <div className="mt-auto flex items-end justify-between gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800">
                    <div className="text-lg font-black text-blue-600 dark:text-cyan-400">
                      {formatPrice(
                        Number(listing.price),
                        listing.currency || "USD"
                      )}
                      <span className="ml-1 text-sm font-medium text-zinc-500">
                        /{getPriceUnit(listing.category)}
                      </span>
                    </div>

                    <span className="text-right text-[10px] text-zinc-400">
                      Booking history protected
                    </span>
                  </div>
                </div>
              </article>
            )
          })}

          {filteredListings.length === 0 && (
            <div className="col-span-full rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center dark:border-zinc-800 dark:bg-zinc-900">
              <p className="font-semibold text-zinc-500">
                No listings found in this category.
              </p>
              <button
                onClick={openAddModal}
                className="mt-3 text-sm font-bold text-blue-600 hover:underline dark:text-cyan-400"
              >
                Add your first listing
              </button>
            </div>
          )}
        </div>
      )}

      {/* ADD LISTING MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-5">
          <div className="relative max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl sm:p-7 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-zinc-100 text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"
            >
              ✕
            </button>

            <div className="mb-6 pr-10">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600 dark:text-cyan-400">
                Content Management
              </p>
              <h2 className="mt-1 text-2xl font-black text-zinc-900 dark:text-white">
                Create New Listing
              </h2>
              <p className="mt-1 text-sm text-zinc-500">
                Add the information customers need to discover and book this service.
              </p>
            </div>

            {loadError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
              >
                {loadError}
              </div>
            )}

            <form onSubmit={handleAdd} className="space-y-6">
              {/* GENERAL INFORMATION */}
              <section className={sectionClass}>
                <SectionHeading
                  title="1. General Information"
                  description="Basic information displayed on the listing and discovery pages."
                />

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Field
                      label="Listing Title"
                      value={title}
                      onChange={setTitle}
                      placeholder="e.g. Ocean View Boutique Hotel"
                      required
                    />
                  </div>

                  <div className="md:col-span-2">
                    <TextAreaField
                      label="Description"
                      value={description}
                      onChange={setDescription}
                      placeholder="Describe the property, experience or service..."
                      rows={4}
                    />
                  </div>

                  <SelectField
                    label="Category"
                    value={category}
                    onChange={handleCategoryChange}
                    options={[
                      { value: "hotels", label: "Hotel" },
                      { value: "bungalows", label: "Bungalow / Villa" },
                      { value: "tours", label: "Tour & Experience" },
                      { value: "cars", label: "Transport & Car Rental" },
                    ]}
                  />

                  <div>
                    <label className={labelClass}>Main Listing Location</label>
                    <select
                      required={!isCustomLocation}
                      value={isCustomLocation ? "__custom__" : location}
                      onChange={(e) => {
                        if (e.target.value === "__custom__") {
                          setIsCustomLocation(true)
                          setLocation("")
                        } else {
                          setIsCustomLocation(false)
                          setCustomLocation("")
                          setLocation(e.target.value)
                        }
                      }}
                      className={inputClass}
                    >
                      <option value="">Select location</option>
                      {ZANZIBAR_AREAS.map((area) => (
                        <option key={area} value={area}>
                          {area}
                        </option>
                      ))}
                      <option value="__custom__">Other / Custom location</option>
                    </select>

                    {isCustomLocation && (
                      <input
                        required
                        value={customLocation}
                        onChange={(e) => setCustomLocation(e.target.value)}
                        placeholder="Enter location"
                        className={`${inputClass} mt-2`}
                      />
                    )}
                  </div>

                  <SelectField
                    label="Currency"
                    value={currency}
                    onChange={setCurrency}
                    options={[
                      { value: "USD", label: "USD — US Dollar" },
                      { value: "TZS", label: "TZS — Tanzanian Shilling" },
                    ]}
                  />

                  <Field
                    label={`Base / Display Price (${currency})`}
                    value={price}
                    onChange={setPrice}
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Enter amount"
                    required
                  />

                  <div className="md:col-span-2">
                    <Field
                      label="Main Image URL"
                      value={imageUrl}
                      onChange={setImageUrl}
                      type="url"
                      placeholder="https://example.com/image.jpg"
                    />
                    <p className="mt-1 text-xs text-zinc-500">
                      Optional. Use a publicly accessible image URL.
                    </p>
                  </div>
                </div>
              </section>

              {/* HOTEL */}
              {category === "hotels" && (
                <section className={sectionClass}>
                  <SectionHeading
                    title="2. Hotel Configuration"
                    description="Hotel-specific information, room arrangements and guest facilities."
                  />

                  <div className={panelClass}>
                    <AreaField
                      label="Hotel Destination Areas"
                      value={details.destination_areas || ""}
                      onChange={(value) =>
                        updateDetail("destination_areas", value)
                      }
                      placeholder="Nungwi, Kendwa, Matemwe"
                    />
                    <p className="mt-2 text-xs text-zinc-500">
                      Leave empty if the main listing location is sufficient.
                      Separate multiple areas with commas or new lines.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field
                      label="Room Types"
                      value={details.room_types || ""}
                      onChange={(value) => updateDetail("room_types", value)}
                      placeholder="Standard, Deluxe, Suite"
                    />

                    <Field
                      label="Maximum Guests"
                      value={details.max_guests || ""}
                      onChange={(value) => updateDetail("max_guests", value)}
                      type="number"
                      min="1"
                      placeholder="e.g. 4"
                    />

                    <Field
                      label="Check-in Time"
                      value={details.check_in || ""}
                      onChange={(value) => updateDetail("check_in", value)}
                      placeholder="e.g. 14:00"
                    />

                    <Field
                      label="Check-out Time"
                      value={details.check_out || ""}
                      onChange={(value) => updateDetail("check_out", value)}
                      placeholder="e.g. 10:00"
                    />
                  </div>

                  <TextAreaField
                    label="Hotel Amenities"
                    value={details.amenities || ""}
                    onChange={(value) => updateDetail("amenities", value)}
                    placeholder="Swimming pool, Wi-Fi, Restaurant, Air conditioning, Spa..."
                    rows={4}
                  />
                </section>
              )}

              {/* BUNGALOW */}
              {category === "bungalows" && (
                <section className={sectionClass}>
                  <SectionHeading
                    title="2. Bungalow & Villa Configuration"
                    description="Separate property information for private bungalows, villas and holiday homes."
                  />

                  <div className={panelClass}>
                    <AreaField
                      label="Bungalow Destination Areas"
                      value={details.destination_areas || ""}
                      onChange={(value) =>
                        updateDetail("destination_areas", value)
                      }
                      placeholder="Paje, Jambiani, Bwejuu, Matemwe"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                      label="Bungalow / Property Type"
                      value={details.bungalow_type || ""}
                      onChange={(value) =>
                        updateDetail("bungalow_type", value)
                      }
                      options={[
                        { value: "", label: "Select property type" },
                        { value: "Private Bungalow", label: "Private Bungalow" },
                        { value: "Beachfront Bungalow", label: "Beachfront Bungalow" },
                        { value: "Villa", label: "Villa" },
                        { value: "Holiday Home", label: "Holiday Home" },
                        { value: "Beach House", label: "Beach House" },
                        { value: "Cottage", label: "Cottage" },
                        { value: "Eco Lodge", label: "Eco Lodge" },
                        { value: "Other", label: "Other" },
                      ]}
                    />

                    <Field
                      label="Maximum Guests"
                      value={details.max_guests || ""}
                      onChange={(value) => updateDetail("max_guests", value)}
                      type="number"
                      min="1"
                      placeholder="e.g. 6"
                    />

                    <Field
                      label="Bedrooms"
                      value={details.bedrooms || ""}
                      onChange={(value) => updateDetail("bedrooms", value)}
                      type="number"
                      min="1"
                      placeholder="e.g. 3"
                    />

                    <Field
                      label="Bathrooms"
                      value={details.bathrooms || ""}
                      onChange={(value) => updateDetail("bathrooms", value)}
                      type="number"
                      min="1"
                      placeholder="e.g. 2"
                    />

                    <Field
                      label="Check-in Time"
                      value={details.check_in || ""}
                      onChange={(value) => updateDetail("check_in", value)}
                      placeholder="e.g. 14:00"
                    />

                    <Field
                      label="Check-out Time"
                      value={details.check_out || ""}
                      onChange={(value) => updateDetail("check_out", value)}
                      placeholder="e.g. 10:00"
                    />
                  </div>

                  <TextAreaField
                    label="Property Amenities"
                    value={details.amenities || ""}
                    onChange={(value) => updateDetail("amenities", value)}
                    placeholder="Private pool, Kitchen, Wi-Fi, Garden, Sea view..."
                    rows={4}
                  />

                  <TextAreaField
                    label="Property Features"
                    value={details.bungalow_features || ""}
                    onChange={(value) =>
                      updateDetail("bungalow_features", value)
                    }
                    placeholder="Private garden, Direct beach access, Outdoor dining..."
                    rows={3}
                  />
                </section>
              )}

              {/* TOURS */}
              {category === "tours" && (
                <section className={sectionClass}>
                  <SectionHeading
                    title="2. Tour & Experience Configuration"
                    description="Configure the experience, schedule information, pickup and customer meeting arrangements."
                  />

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <Field
                      label="Tour Duration"
                      value={details.duration || ""}
                      onChange={(value) => updateDetail("duration", value)}
                      placeholder="e.g. 4 Hours / Full Day"
                    />

                    <SelectField
                      label="Hotel Pickup Available?"
                      value={details.pickup || ""}
                      onChange={(value) => updateDetail("pickup", value)}
                      options={[
                        { value: "", label: "Not specified" },
                        { value: "Yes", label: "Yes" },
                        { value: "No", label: "No" },
                      ]}
                    />
                  </div>

                  <div className={panelClass}>
                    <SectionHeading
                      title="Tour Destinations"
                      description="Locations visited during this experience."
                    />
                    <div className="mt-3">
                      <AreaField
                        label="Tour Locations"
                        value={details.tour_locations || ""}
                        onChange={(value) =>
                          updateDetail("tour_locations", value)
                        }
                        placeholder="Stone Town, Prison Island, Nakupenda..."
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelClass}>Primary Meeting Point</label>
                      <select
                        value={details.meeting_point || ""}
                        onChange={(e) =>
                          updateDetail("meeting_point", e.target.value)
                        }
                        className={inputClass}
                      >
                        <option value="">Select meeting point</option>
                        {ZANZIBAR_AREAS.map((area) => (
                          <option key={area} value={area}>
                            {area}
                          </option>
                        ))}
                        <option value="Custom">Other / Custom</option>
                      </select>
                      {details.meeting_point === "Custom" && (
                        <input
                          value={details.custom_meeting_point || ""}
                          onChange={(e) =>
                            updateDetail("custom_meeting_point", e.target.value)
                          }
                          placeholder="Enter meeting point"
                          className={`${inputClass} mt-2`}
                        />
                      )}
                    </div>

                    <AreaField
                      label="Additional Meeting Points"
                      value={details.meeting_points || ""}
                      onChange={(value) =>
                        updateDetail("meeting_points", value)
                      }
                      placeholder="Stone Town, Nungwi, Paje..."
                    />
                  </div>

                  <AreaField
                    label="Hotel Pickup Areas"
                    value={details.pickup_areas || ""}
                    onChange={(value) =>
                      updateDetail("pickup_areas", value)
                    }
                    placeholder="Stone Town, Nungwi, Paje..."
                  />

                  <TextAreaField
                    label="Tour Itinerary"
                    value={details.itinerary || ""}
                    onChange={(value) => updateDetail("itinerary", value)}
                    placeholder="Describe the activities and sequence of the tour..."
                    rows={6}
                  />

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <TextAreaField
                      label="What's Included"
                      value={details.inclusions || ""}
                      onChange={(value) =>
                        updateDetail("inclusions", value)
                      }
                      placeholder="Professional guide, transport, entrance fees..."
                      rows={4}
                    />

                    <TextAreaField
                      label="What's Excluded"
                      value={details.exclusions || ""}
                      onChange={(value) =>
                        updateDetail("exclusions", value)
                      }
                      placeholder="Meals, personal expenses, optional activities..."
                      rows={4}
                    />
                  </div>
                </section>
              )}

              {/* CARS */}
              {category === "cars" && (
                <section className={sectionClass}>
                  <SectionHeading
                    title="2. Transport Configuration"
                    description="Choose the transport service type and configure its availability, locations and pricing."
                  />

                  <SelectField
                    label="Transport Service Type"
                    value={serviceType}
                    onChange={(value) => updateDetail("service_type", value)}
                    options={[
                      { value: "car_rental", label: "Car Rental" },
                      { value: "taxi_transfer", label: "Taxi / Airport Transfer" },
                      { value: "fleet", label: "Fleet Service" },
                    ]}
                  />

                  {(serviceType === "car_rental" ||
                    serviceType === "taxi_transfer") && (
                    <div className={panelClass}>
                      <SectionHeading
                        title="Pickup & Drop-off Coverage"
                        description="These areas can be used as selectable options on the customer booking page."
                      />

                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <AreaField
                          label="Pickup Areas"
                          value={details.pickup_areas || ""}
                          onChange={(value) =>
                            updateDetail("pickup_areas", value)
                          }
                          placeholder="Zanzibar Airport, Stone Town, Nungwi..."
                        />

                        <AreaField
                          label="Drop-off / Return Areas"
                          value={
                            details.dropoff_areas || details.return_areas || ""
                          }
                          onChange={(value) => {
                            updateDetail("dropoff_areas", value)
                            updateDetail("return_areas", value)
                          }}
                          placeholder="Zanzibar Airport, Stone Town, Paje..."
                        />
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <SelectField
                      label="Transmission"
                      value={details.transmission || ""}
                      onChange={(value) => updateDetail("transmission", value)}
                      options={[
                        { value: "", label: "Not specified" },
                        { value: "Automatic", label: "Automatic" },
                        { value: "Manual", label: "Manual" },
                      ]}
                    />

                    <Field
                      label="Seats / Passenger Capacity"
                      value={details.seats || ""}
                      onChange={(value) => updateDetail("seats", value)}
                      type="number"
                      min="1"
                      placeholder="e.g. 4"
                    />

                    <SelectField
                      label="Fuel Type"
                      value={details.fuel_type || ""}
                      onChange={(value) => updateDetail("fuel_type", value)}
                      options={[
                        { value: "", label: "Not specified" },
                        { value: "Petrol", label: "Petrol" },
                        { value: "Diesel", label: "Diesel" },
                        { value: "Hybrid", label: "Hybrid" },
                        { value: "Electric", label: "Electric" },
                      ]}
                    />

                    <Field
                      label="Luggage Capacity"
                      value={details.luggage_capacity || ""}
                      onChange={(value) =>
                        updateDetail("luggage_capacity", value)
                      }
                      placeholder="e.g. 2 large bags"
                    />
                  </div>

                  {serviceType === "car_rental" && (
                    <div className={panelClass}>
                      <SectionHeading
                        title="Car Rental Rates"
                        description="Set the daily price for each rental option. At least one option is required."
                      />

                      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                        <Field
                          label={`Self-drive / day (${currency})`}
                          value={details.self_drive_price || ""}
                          onChange={(value) =>
                            updateDetail("self_drive_price", value)
                          }
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="e.g. 45"
                        />

                        <Field
                          label={`With driver / day (${currency})`}
                          value={details.with_driver_price || ""}
                          onChange={(value) =>
                            updateDetail("with_driver_price", value)
                          }
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="e.g. 65"
                        />
                      </div>

                      <div className="mt-4">
                        <TextAreaField
                          label="Rental Terms & Conditions"
                          value={details.rental_terms || ""}
                          onChange={(value) =>
                            updateDetail("rental_terms", value)
                          }
                          placeholder="Rental requirements, mileage policy, fuel policy, deposit information and return conditions..."
                          rows={5}
                        />
                      </div>
                    </div>
                  )}

                  {serviceType === "taxi_transfer" && (
                    <div className={panelClass}>
                      <SectionHeading
                        title="Taxi / Transfer Pricing"
                        description="Configure the fixed transfer price and route."
                      />

                      <div className="mt-4 space-y-4">
                        <Field
                          label={`Fixed Transfer Price (${currency})`}
                          value={details.taxi_fixed_price || ""}
                          onChange={(value) =>
                            updateDetail("taxi_fixed_price", value)
                          }
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="e.g. 30"
                        />

                        <Field
                          label="Route / Service Description"
                          value={details.taxi_route || ""}
                          onChange={(value) =>
                            updateDetail("taxi_route", value)
                          }
                          placeholder="e.g. Airport to Stone Town"
                        />

                        <TextAreaField
                          label="Transfer Terms"
                          value={details.taxi_terms || ""}
                          onChange={(value) =>
                            updateDetail("taxi_terms", value)
                          }
                          placeholder="Waiting time, luggage arrangements and passenger conditions..."
                        />
                      </div>
                    </div>
                  )}

                  {serviceType === "fleet" && (
                    <div className={panelClass}>
                      <SectionHeading
                        title="Fleet Service"
                        description="Configure fleet pricing and service arrangements."
                      />

                      <div className="mt-4 space-y-4">
                        <Field
                          label={`Fleet Service Price (${currency})`}
                          value={details.fleet_price || ""}
                          onChange={(value) =>
                            updateDetail("fleet_price", value)
                          }
                          type="number"
                          min="0.01"
                          step="0.01"
                          placeholder="e.g. 250"
                        />

                        <TextAreaField
                          label="Fleet / Route Description"
                          value={details.fleet_description || ""}
                          onChange={(value) =>
                            updateDetail("fleet_description", value)
                          }
                          placeholder="Vehicle availability, routes, capacity and service coverage..."
                        />

                        <TextAreaField
                          label="Fleet Service Terms"
                          value={details.fleet_terms || ""}
                          onChange={(value) =>
                            updateDetail("fleet_terms", value)
                          }
                          placeholder="Service conditions and arrangements..."
                        />
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* PUBLISH */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-zinc-200 pt-5 sm:flex-row dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="rounded-xl px-5 py-3 font-bold text-zinc-600 transition hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-7 py-3 font-bold text-white shadow-md transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? "Publishing..." : "Publish Listing"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
