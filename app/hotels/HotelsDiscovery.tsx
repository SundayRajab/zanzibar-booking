"use client"

import { FormEvent, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CalendarDays, MapPin, Search, Users } from "lucide-react"
import ListingImage from "../components/ListingImage"
import { supabase } from "../lib/supabase"

type Listing = {
  id: string
  title: string
  category: string
  location: string
  price: number
  currency?: string | null
  images: string[] | null
  description?: string | null
  details?: Record<string, unknown> | null
  average_rating?: number | null
  reviews_count?: number | null
}

const amenityOptions = [
  { id: "beachfront", label: "Beachfront", terms: ["beachfront", "beach access", "seafront", "oceanfront"] },
  { id: "pool", label: "Swimming pool", terms: ["pool", "swimming pool"] },
  { id: "restaurant", label: "Restaurant", terms: ["restaurant", "dining"] },
  { id: "breakfast", label: "Breakfast", terms: ["breakfast"] },
  { id: "wifi", label: "Wi-Fi", terms: ["wifi", "wi-fi", "wireless", "internet"] },
  { id: "air-conditioning", label: "Air conditioning", terms: ["air conditioning", "aircon", "ac"] },
] as const

function isPresent(value: unknown): boolean {
  if (typeof value === "boolean") return value
  if (typeof value === "number") return value > 0
  if (typeof value === "string") return value.trim() !== "" && !/^(no|false|none|n\/a|0)$/i.test(value.trim())
  if (Array.isArray(value)) return value.some(isPresent)
  return false
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "")
}

function hasPublishedAmenity(listing: Listing, terms: readonly string[]): boolean {
  const details = listing.details
  if (!details || typeof details !== "object") return false

  const normalizedTerms = terms.map(normalize)
  return Object.entries(details).some(([key, value]) => {
    const normalizedKey = normalize(key)
    if (normalizedTerms.some((term) => normalizedKey.includes(term)) && isPresent(value)) return true

    if (!["amenities", "facilities", "features"].includes(normalizedKey)) return false
    const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(",") : []
    return values.some((item) => typeof item === "string" && normalizedTerms.some((term) => normalize(item).includes(term)))
  })
}

function getRoomTypes(listing: Listing): string[] {
  const value = listing.details?.room_types
  return typeof value === "string"
    ? value.split(",").map((roomType) => roomType.trim()).filter(Boolean)
    : []
}

function getVerifiedRating(listing: Listing): { rating: number; count: number } | null {
  const rating = Number(listing.average_rating)
  const count = Number(listing.reviews_count)
  return Number.isFinite(rating) && rating > 0 && rating <= 5 && Number.isSafeInteger(count) && count > 0
    ? { rating, count }
    : null
}

function buildListingHref(listing: Listing, checkIn: string, checkOut: string, guests: number): string {
  const params = new URLSearchParams()
  if (checkIn) params.set("checkIn", checkIn)
  if (checkOut) params.set("checkOut", checkOut)
  if (guests > 1) params.set("guests", String(guests))
  const query = params.toString()
  return `/listing/${listing.id}${query ? `?${query}` : ""}`
}

function formatPrice(price: number, currency?: string | null): string {
  const code = currency || "USD"

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: code === "USD" ? 2 : 0,
      maximumFractionDigits: code === "USD" ? 2 : 0,
    }).format(price)
  } catch {
    return `${code} ${price.toLocaleString("en-US")}`
  }
}

export default function HotelsDiscovery() {
  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [destination, setDestination] = useState("")
  const [appliedDestination, setAppliedDestination] = useState("")
  const [checkIn, setCheckIn] = useState("")
  const [checkOut, setCheckOut] = useState("")
  const [guests, setGuests] = useState(1)
  const [selectedLocation, setSelectedLocation] = useState("")
  const [selectedCurrency, setSelectedCurrency] = useState("ALL")
  const [minimumPrice, setMinimumPrice] = useState("")
  const [maximumPrice, setMaximumPrice] = useState("")
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([])

  useEffect(() => {
    let active = true

    const loadListings = async () => {
      setLoading(true)
      setLoadError("")
      try {
        const { data, error } = await supabase
          .from("listings")
          .select("*")
          .ilike("category", "%hotel%")
          .order("created_at", { ascending: false })

        if (error) {
          console.error("Hotel listings could not be loaded:", error)
          if (active) setLoadError("We couldn’t load hotels right now. Please try again.")
          return
        }

        if (active) setListings((data || []) as Listing[])
      } catch (error) {
        console.error("Hotel listings request failed:", error)
        if (active) setLoadError("We couldn’t load hotels right now. Please try again.")
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadListings()
    return () => {
      active = false
    }
  }, [])

  const locations = useMemo(
    () => [...new Set(listings.map((listing) => listing.location).filter((location) => typeof location === "string" && location.trim()))].sort(),
    [listings],
  )

  const availableAmenities = useMemo(
    () => amenityOptions.filter((amenity) => listings.some((listing) => hasPublishedAmenity(listing, amenity.terms))),
    [listings],
  )

  const currencies = useMemo(
    () => [...new Set(listings.map((listing) => listing.currency || "USD"))].sort(),
    [listings],
  )

  const currencyListings = selectedCurrency === "ALL"
    ? listings
    : listings.filter((listing) => (listing.currency || "USD") === selectedCurrency)

  const prices = currencyListings
    .map((listing) => Number(listing.price))
    .filter((price) => Number.isFinite(price) && price > 0)

  const priceRange = prices.length > 0
    ? { minimum: Math.min(...prices), maximum: Math.max(...prices) }
    : null

  const visibleListings = useMemo(() => listings.filter((listing) => {
    const location = typeof listing.location === "string" ? listing.location : ""
    const matchesDestination = !appliedDestination || `${listing.title} ${location}`.toLowerCase().includes(appliedDestination.toLowerCase())
    const matchesLocation = !selectedLocation || location === selectedLocation
    const currency = listing.currency || "USD"
    const matchesCurrency = selectedCurrency === "ALL" || currency === selectedCurrency
    const price = Number(listing.price)
    const matchesMinimum = minimumPrice === "" || (matchesCurrency && Number.isFinite(price) && price >= Number(minimumPrice))
    const matchesMaximum = maximumPrice === "" || (matchesCurrency && Number.isFinite(price) && price <= Number(maximumPrice))
    const publishedGuestLimit = Number(listing.details?.max_guests)
    const matchesGuests = guests <= 1 || (Number.isSafeInteger(publishedGuestLimit) && publishedGuestLimit >= guests)
    const matchesAmenities = selectedAmenities.every((amenityId) => {
      const amenity = amenityOptions.find((option) => option.id === amenityId)
      return amenity ? hasPublishedAmenity(listing, amenity.terms) : true
    })

    return matchesDestination && matchesLocation && matchesCurrency && matchesMinimum && matchesMaximum && matchesGuests && matchesAmenities
  }), [listings, appliedDestination, selectedLocation, selectedCurrency, minimumPrice, maximumPrice, guests, selectedAmenities])

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAppliedDestination(destination.trim())
  }

  const toggleAmenity = (amenityId: string) => {
    setSelectedAmenities((current) => current.includes(amenityId)
      ? current.filter((value) => value !== amenityId)
      : [...current, amenityId])
  }

  const resetFilters = () => {
    setSelectedLocation("")
    setSelectedCurrency("ALL")
    setMinimumPrice("")
    setMaximumPrice("")
    setSelectedAmenities([])
    setGuests(1)
    setAppliedDestination("")
    setDestination("")
  }

  const filters = (
    <div className="space-y-7">
      <div>
        <h3 className="text-sm font-semibold text-zinc-900">Location</h3>
        <label className="mt-3 block">
          <span className="sr-only">Filter by location</span>
          <select
            value={selectedLocation}
            onChange={(event) => setSelectedLocation(event.target.value)}
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          >
            <option value="">All locations</option>
            {locations.map((location) => <option key={location} value={location}>{location}</option>)}
          </select>
        </label>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-zinc-900">Currency</h3>
        <select
          value={selectedCurrency}
          onChange={(event) => {
            setSelectedCurrency(event.target.value)
            setMinimumPrice("")
            setMaximumPrice("")
          }}
          className="mt-3 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
        >
          <option value="ALL">All currencies</option>
          {currencies.map((currency) => (
            <option key={currency} value={currency}>{currency}</option>
          ))}
        </select>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-zinc-900">Price per night{selectedCurrency !== "ALL" ? ` (${selectedCurrency})` : ""}</h3>
        {priceRange ? (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label>
              <span className="mb-1 block text-xs text-zinc-600">Minimum</span>
              <input
                type="number"
                min={priceRange.minimum}
                max={priceRange.maximum}
                step="any"
                value={minimumPrice}
                onChange={(event) => setMinimumPrice(event.target.value)}
                placeholder={String(priceRange.minimum)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </label>
            <label>
              <span className="mb-1 block text-xs text-zinc-600">Maximum</span>
              <input
                type="number"
                min={priceRange.minimum}
                max={priceRange.maximum}
                step="any"
                value={maximumPrice}
                onChange={(event) => setMaximumPrice(event.target.value)}
                placeholder={String(priceRange.maximum)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 text-sm focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </label>
          </div>
        ) : <p className="mt-2 text-sm text-zinc-500">No published prices to filter yet.</p>}
      </div>

      {availableAmenities.length > 0 && (
        <fieldset>
          <legend className="text-sm font-semibold text-zinc-900">Property features</legend>
          <div className="mt-3 space-y-3">
            {availableAmenities.map((amenity) => (
              <label key={amenity.id} className="flex items-center gap-3 text-sm text-zinc-700">
                <input
                  type="checkbox"
                  checked={selectedAmenities.includes(amenity.id)}
                  onChange={() => toggleAmenity(amenity.id)}
                  className="h-4 w-4 rounded border-zinc-300 accent-blue-800 focus:ring-blue-700"
                />
                {amenity.label}
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <button type="button" onClick={resetFilters} className="text-sm font-semibold text-blue-800 underline underline-offset-4 hover:text-blue-950">
        Clear filters
      </button>
    </div>
  )

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <section className="border-b border-blue-950 bg-gradient-to-br from-blue-950 via-blue-900 to-cyan-800 text-white">
        <div className="mx-auto max-w-7xl px-5 pb-12 pt-10 sm:px-8 sm:pb-16 sm:pt-14 lg:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">Zanzibar stays</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl lg:text-6xl">
            Find a stay that feels like Zanzibar.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-zinc-600 sm:text-lg">
            Explore published hotel details, compare nightly rates and choose the right part of the island for your trip.
          </p>

          <form onSubmit={handleSearch}           className="mt-8 grid gap-3 rounded-2xl border border-white/30 bg-white p-3 text-zinc-900 shadow-xl sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] lg:items-end lg:p-4">
            <label className="min-w-0 px-2 py-1">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><MapPin aria-hidden="true" className="h-4 w-4 text-blue-700" />Destination</span>
              <input
                type="search"
                value={destination}
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Where in Zanzibar?"
                className="w-full border-0 bg-transparent p-0 text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-0"
              />
            </label>
            <label className="min-w-0 border-t border-zinc-200 px-2 py-2 sm:border-t-0 sm:border-l sm:py-1">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><CalendarDays aria-hidden="true" className="h-4 w-4 text-blue-700" />Check-in</span>
              <input
                type="date"
                value={checkIn}
                onChange={(event) => setCheckIn(event.target.value)}
                min={new Date().toISOString().slice(0, 10)}
                className="w-full border-0 bg-transparent p-0 text-sm text-zinc-800 focus:outline-none focus:ring-0"
              />
            </label>
            <label className="min-w-0 border-t border-zinc-200 px-2 py-2 sm:border-l sm:border-t-0 sm:py-1">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><CalendarDays aria-hidden="true" className="h-4 w-4 text-blue-700" />Check-out</span>
              <input
                type="date"
                value={checkOut}
                onChange={(event) => setCheckOut(event.target.value)}
                min={checkIn || new Date().toISOString().slice(0, 10)}
                className="w-full border-0 bg-transparent p-0 text-sm text-zinc-800 focus:outline-none focus:ring-0"
              />
            </label>
            <label className="min-w-0 border-t border-zinc-200 px-2 py-2 sm:border-l sm:border-t-0 sm:py-1">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><Users aria-hidden="true" className="h-4 w-4 text-blue-700" />Guests</span>
              <input
                type="number"
                min="1"
                value={guests}
                onChange={(event) => setGuests(Math.max(1, Number(event.target.value) || 1))}
                className="w-full border-0 bg-transparent p-0 text-sm text-zinc-800 focus:outline-none focus:ring-0"
              />
            </label>
            <button type="submit" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-800 px-6 text-sm font-semibold text-white transition hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:ring-offset-2">
              <Search aria-hidden="true" className="h-4 w-4" />
              Search
            </button>
          </form>
          <p className="mt-3 text-xs leading-5 text-zinc-500">
            Dates are carried to your booking request. Availability is checked when you submit that request.
          </p>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-5 py-9 sm:px-8 sm:py-12 lg:px-10">
        <details className="mb-6 rounded-xl border border-zinc-200 p-4 lg:hidden">
          <summary className="cursor-pointer text-sm font-semibold text-zinc-900">Filter hotels</summary>
          <div className="pt-5">{filters}</div>
        </details>

        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-10">
          <aside className="hidden self-start rounded-xl border border-zinc-200 p-5 lg:block">
            <h2 className="mb-6 text-base font-semibold">Filter hotels</h2>
            {filters}
          </aside>

          <section aria-labelledby="results-title">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="results-title" className="text-xl font-semibold tracking-tight text-zinc-950 sm:text-2xl">
                  {appliedDestination ? `Hotels in or near ${appliedDestination}` : "Hotels across Zanzibar"}
                </h2>
                {!loading && !loadError && <p className="mt-1 text-sm text-zinc-600">{visibleListings.length} {visibleListings.length === 1 ? "property" : "properties"}</p>}
              </div>
              <p className="text-xs text-zinc-500">Rates shown as published by each property</p>
            </div>

            {loadError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6">
                <h3 className="font-semibold text-red-900">Hotels couldn’t be loaded</h3>
                <p className="mt-2 text-sm text-red-800">{loadError}</p>
                <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-red-900 px-4 py-2 text-sm font-semibold text-white hover:bg-red-950">
                  Try again
                </button>
              </div>
            ) : loading ? (
              <div aria-label="Loading hotels" className="grid gap-5 md:grid-cols-2">
                {[1, 2, 3, 4].map((item) => <div key={item} className="animate-pulse overflow-hidden rounded-xl border border-zinc-200"><div className="aspect-[3/2] bg-zinc-200" /><div className="space-y-3 p-5"><div className="h-5 w-2/3 rounded bg-zinc-200" /><div className="h-4 w-1/2 rounded bg-zinc-100" /><div className="h-4 w-full rounded bg-zinc-100" /></div></div>)}
              </div>
            ) : visibleListings.length === 0 ? (
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-6 py-12 text-center">
                <h3 className="text-lg font-semibold text-zinc-900">{listings.length === 0 ? "No hotels are listed yet" : "No hotels match those filters"}</h3>
                <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-zinc-600">
                  {listings.length === 0 ? "Please check back later for published hotel listings." : "Try another destination or clear some filters to see more properties."}
                </p>
                {listings.length > 0 && <button type="button" onClick={resetFilters} className="mt-5 text-sm font-semibold text-blue-800 underline underline-offset-4">Clear filters</button>}
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2">
                {visibleListings.map((listing) => {
                  const rating = getVerifiedRating(listing)
                  const roomTypes = getRoomTypes(listing)
                  const amenities = availableAmenities.filter((amenity) => hasPublishedAmenity(listing, amenity.terms)).slice(0, 3)
                  const price = Number(listing.price)

                  return (
                    <article key={listing.id} className="group overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:border-zinc-300 hover:shadow-md">
                      <Link href={buildListingHref(listing, checkIn, checkOut, guests)} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-700">
                        <div className="relative aspect-[3/2] overflow-hidden bg-zinc-100">
                          <ListingImage images={listing.images} title={listing.title} className="h-full w-full transition-transform duration-500 group-hover:scale-[1.02]" />
                          {listing.category && <span className="absolute left-4 top-4 rounded bg-white/95 px-2.5 py-1 text-xs font-medium text-zinc-800">{listing.category}</span>}
                        </div>
                        <div className="p-5">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="text-lg font-semibold leading-6 text-zinc-950 group-hover:text-blue-800">{listing.title}</h3>
                            {rating && (
                              <span className="shrink-0 rounded bg-blue-800 px-2 py-1 text-xs font-semibold text-white" aria-label={`${rating.rating.toFixed(1)} out of 5 from ${rating.count} reviews`}>
                                {rating.rating.toFixed(1)} <span aria-hidden="true">·</span> {rating.count}
                              </span>
                            )}
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-sm text-zinc-600">
                            <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-zinc-500" />
                            {listing.location || "Location not provided"}
                          </p>
                          {listing.description && <p className="mt-3 line-clamp-2 text-sm leading-6 text-zinc-600">{listing.description}</p>}
                          {(amenities.length > 0 || roomTypes.length > 0) && (
                            <div className="mt-4 flex flex-wrap gap-2">
                              {amenities.map((amenity) => <span key={amenity.id} className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700">{amenity.label}</span>)}
                              {roomTypes.length > 0 && <span className="rounded-md bg-zinc-100 px-2.5 py-1 text-xs text-zinc-700">{roomTypes.length} published room {roomTypes.length === 1 ? "type" : "types"}</span>}
                            </div>
                          )}
                          <div className="mt-5 flex items-end justify-between border-t border-zinc-100 pt-4">
                            {Number.isFinite(price) && price > 0 ? (
                              <p><span className="text-xl font-semibold text-zinc-950">{formatPrice(price, listing.currency)}</span><span className="ml-1 text-sm text-zinc-600">/ night</span></p>
                            ) : <p className="text-sm text-zinc-600">Price not listed</p>}
                            <span className="text-sm font-semibold text-blue-800 underline underline-offset-4">View details</span>
                          </div>
                        </div>
                      </Link>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  )
}
