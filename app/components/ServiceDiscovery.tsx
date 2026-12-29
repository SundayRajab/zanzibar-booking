"use client"

import { FormEvent, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CalendarDays, MapPin, Search, Users } from "lucide-react"
import ListingImage from "./ListingImage"
import { supabase } from "../lib/supabase"

type ServiceKind = "car" | "tour" | "bungalow"

type Listing = {
  id: string
  title: string
  category: string
  location: string | null
  price: number
  currency?: string | null
  images: string[] | null
  description: string | null
  details: Record<string, unknown> | null
}

const serviceContent: Record<ServiceKind, {
  query: string
  title: string
  eyebrow: string
  description: string
  firstDateLabel: string
  secondDateLabel?: string
  countLabel: string
  countParam: "tickets" | "guests"
  unit: string
  detailHeading: string
  emptyTitle: string
  emptyDescription: string
}> = {
  car: {
    query: "%car%",
    title: "Find the right ride for the island.",
    eyebrow: "Car rentals in Zanzibar",
    description: "Compare published vehicle information and daily rates, then carry your rental dates into the booking request.",
    firstDateLabel: "Pick-up",
    secondDateLabel: "Drop-off",
    countLabel: "Travelers",
    countParam: "guests",
    unit: "day",
    detailHeading: "Vehicle details",
    emptyTitle: "No vehicles are listed yet",
    emptyDescription: "Published rental vehicles will appear here when available.",
  },
  tour: {
    query: "%tour%",
    title: "Make room for a new experience.",
    eyebrow: "Tours & experiences",
    description: "Discover published island experiences and keep your preferred date and traveler count with the booking request.",
    firstDateLabel: "Experience date",
    countLabel: "Tickets",
    countParam: "tickets",
    unit: "person",
    detailHeading: "Experience details",
    emptyTitle: "No experiences are listed yet",
    emptyDescription: "Published tours and experiences will appear here when available.",
  },
  bungalow: {
    query: "%bungalow%",
    title: "Find your own corner of Zanzibar.",
    eyebrow: "Bungalows in Zanzibar",
    description: "Browse published bungalow photographs, location, facilities and nightly rates before choosing your stay.",
    firstDateLabel: "Check-in",
    secondDateLabel: "Check-out",
    countLabel: "Guests",
    countParam: "guests",
    unit: "night",
    detailHeading: "Stay details",
    emptyTitle: "No bungalows are listed yet",
    emptyDescription: "Published bungalow stays will appear here when available.",
  },
}

const detailKeys: Record<ServiceKind, string[]> = {
  car: ["seats", "transmission", "fuel_type", "year", "air_conditioning", "luggage_capacity"],
  tour: ["duration", "itinerary", "meeting_point", "inclusions", "group_size"],
  bungalow: ["max_guests", "bedrooms", "bathrooms", "amenities", "facilities"],
}

function getPublishedDetails(listing: Listing, kind: ServiceKind): Array<[string, string]> {
  const details = listing.details
  if (!details) return []

  const entries = detailKeys[kind]
    .map((key) => [key, details[key]] as const)
    .filter((entry): entry is readonly [string, string | number | boolean | string[] | number[]] => {
      const value = entry[1]
      return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
        || (Array.isArray(value) && value.every((item) => typeof item === "string" || typeof item === "number"))
    })
    .filter(([, value]) => Array.isArray(value) ? value.length > 0 : String(value).trim() !== "")
    .map(([key, value]) => [key, Array.isArray(value) ? value.join(", ") : String(value)] as [string, string])

  return entries.slice(0, 3)
}

export default function ServiceDiscovery({ kind }: { kind: ServiceKind }) {
  const content = serviceContent[kind]
  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [query, setQuery] = useState("")
  const [appliedQuery, setAppliedQuery] = useState("")
  const [firstDate, setFirstDate] = useState("")
  const [secondDate, setSecondDate] = useState("")
  const [count, setCount] = useState(1)

  useEffect(() => {
    let active = true
    const loadListings = async () => {
      setLoading(true)
      setLoadError("")
      const { data, error } = await supabase
        .from("listings")
        .select("id, title, category, location, price, currency, images, description, details")
        .ilike("category", content.query)
        .order("created_at", { ascending: false })

      if (!active) return
      if (error) {
        console.error(`${kind} listings could not be loaded:`, error)
        setLoadError("We couldn’t load listings right now. Please try again.")
      } else {
        setListings((data ?? []) as Listing[])
      }
      setLoading(false)
    }

    void loadListings()
    return () => { active = false }
  }, [content.query, kind])

  const visibleListings = useMemo(() => {
    const normalizedQuery = appliedQuery.toLowerCase()
    return listings.filter((listing) => !normalizedQuery
      || `${listing.title} ${listing.location ?? ""}`.toLowerCase().includes(normalizedQuery))
  }, [appliedQuery, listings])

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAppliedQuery(query.trim())
  }

  const listingHref = (listing: Listing) => {
    const params = new URLSearchParams()
    if (firstDate) params.set("checkIn", firstDate)
    if (secondDate) params.set("checkOut", secondDate)
    if (count > 1) params.set(content.countParam, String(count))
    const queryString = params.toString()
    return `/listing/${listing.id}${queryString ? `?${queryString}` : ""}`
  }

  return (
    <div className="min-h-screen bg-white text-zinc-900">
      <section className="bg-gradient-to-br from-blue-950 via-blue-900 to-cyan-800 text-white">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">{content.eyebrow}</p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">{content.title}</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-blue-100 sm:text-lg">{content.description}</p>

          <form onSubmit={search} className="mt-8 grid gap-2 rounded-2xl bg-white p-3 text-zinc-900 shadow-xl sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_0.8fr_auto] lg:items-end">
            <label className="min-w-0 px-3 py-2">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><MapPin aria-hidden="true" className="h-4 w-4 text-blue-700" />Destination or listing</span>
              <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Zanzibar" className="w-full bg-transparent text-sm outline-none placeholder:text-zinc-400" />
            </label>
            <label className="min-w-0 border-t border-zinc-200 px-3 py-2 sm:border-t-0 sm:border-l">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><CalendarDays aria-hidden="true" className="h-4 w-4 text-blue-700" />{content.firstDateLabel}</span>
              <input type="date" min={new Date().toISOString().slice(0, 10)} value={firstDate} onChange={(event) => setFirstDate(event.target.value)} className="w-full bg-transparent text-sm outline-none" />
            </label>
            {content.secondDateLabel ? (
              <label className="min-w-0 border-t border-zinc-200 px-3 py-2 sm:border-t-0 sm:border-l">
                <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><CalendarDays aria-hidden="true" className="h-4 w-4 text-blue-700" />{content.secondDateLabel}</span>
                <input type="date" min={firstDate || new Date().toISOString().slice(0, 10)} value={secondDate} onChange={(event) => setSecondDate(event.target.value)} className="w-full bg-transparent text-sm outline-none" />
              </label>
            ) : <div className="hidden lg:block" />}
            <label className="min-w-0 border-t border-zinc-200 px-3 py-2 sm:border-l sm:border-t-0">
              <span className="mb-1 flex items-center gap-2 text-xs font-semibold text-zinc-700"><Users aria-hidden="true" className="h-4 w-4 text-blue-700" />{content.countLabel}</span>
              <input type="number" min="1" value={count} onChange={(event) => setCount(Math.max(1, Number(event.target.value) || 1))} className="w-full bg-transparent text-sm outline-none" />
            </label>
            <button type="submit" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-800 px-5 text-sm font-bold text-white transition hover:bg-blue-900">
              <Search aria-hidden="true" className="h-4 w-4" />Search
            </button>
          </form>
          <p className="mt-3 text-xs leading-5 text-blue-100">Dates and traveler selections are carried into the booking form. Availability is checked when you submit a booking request.</p>
        </div>
      </section>

      <main className="mx-auto max-w-7xl px-5 py-10 sm:px-8 sm:py-14">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-zinc-950">{appliedQuery ? `Results for “${appliedQuery}”` : content.eyebrow}</h2>
            {!loading && !loadError && <p className="mt-1 text-sm text-zinc-600">{visibleListings.length} {visibleListings.length === 1 ? "listing" : "listings"}</p>}
          </div>
          {appliedQuery && <button type="button" onClick={() => { setQuery(""); setAppliedQuery("") }} className="text-sm font-semibold text-blue-800 underline underline-offset-4">Clear search</button>}
        </div>

        {loadError ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">{loadError}</p>
        ) : loading ? (
          <div aria-label="Loading listings" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((item) => <div key={item} className="h-80 animate-pulse rounded-2xl bg-zinc-100" />)}
          </div>
        ) : visibleListings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-300 px-6 py-14 text-center">
            <h3 className="text-lg font-bold text-zinc-900">{appliedQuery ? "No listings match that search" : content.emptyTitle}</h3>
            <p className="mt-2 text-sm text-zinc-600">{appliedQuery ? "Try a different listing name or location." : content.emptyDescription}</p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleListings.map((listing) => {
              const details = getPublishedDetails(listing, kind)
              const price = Number(listing.price)
              return (
                <Link key={listing.id} href={listingHref(listing)} className="group overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-700">
                  <div className="aspect-[4/3] overflow-hidden bg-zinc-100">
                    <ListingImage images={listing.images} title={listing.title} className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
                  </div>
                  <div className="p-5">
                    <p className="text-xs font-bold uppercase tracking-wide text-blue-800">{listing.category}</p>
                    <h3 className="mt-2 line-clamp-2 text-lg font-bold text-zinc-950 group-hover:text-blue-800">{listing.title}</h3>
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-zinc-600"><MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />{listing.location || "Location not provided"}</p>
                    {listing.description && <p className="mt-3 line-clamp-2 text-sm leading-6 text-zinc-600">{listing.description}</p>}
                    {details.length > 0 && (
                      <div className="mt-4 border-t border-zinc-100 pt-4">
                        <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">{content.detailHeading}</p>
                        <dl className="mt-2 grid gap-1.5">
                          {details.map(([key, value]) => <div key={key} className="flex items-start justify-between gap-3 text-xs"><dt className="capitalize text-zinc-500">{key.replaceAll("_", " ")}</dt><dd className="text-right font-medium text-zinc-800">{value}</dd></div>)}
                        </dl>
                      </div>
                    )}
                    <div className="mt-5 flex items-end justify-between border-t border-zinc-100 pt-4">
                      {Number.isFinite(price) && price > 0
                        ? <p><span className="text-xl font-extrabold text-zinc-950">{new Intl.NumberFormat("en-US", {
                          style: "currency",
                          currency: listing.currency || "USD",
                          maximumFractionDigits: (listing.currency || "USD") === "USD" ? 2 : 0,
                        }).format(price)}</span><span className="ml-1 text-sm text-zinc-600">/ {content.unit}</span></p>
                        : <p className="text-sm text-zinc-600">Price not listed</p>}
                      <span className="text-sm font-bold text-blue-800 underline underline-offset-4">View details</span>
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        )}
      </main>
    </div>
  )
}
