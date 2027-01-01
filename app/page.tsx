
"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowRight,
  Building2,
  CarFront,
  CheckCircle2,
  Compass,
  Hotel,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  TreePalm,
} from "lucide-react"
import { supabase } from "./lib/supabase"
import WhatsAppLink from "./components/WhatsAppLink"
import ListingImage from "./components/ListingImage"

type Listing = {
  id: string
  title: string
  category: string
  location: string | null
  price: number
  currency: string
  images: string[] | null
}

type Category = {
  id: string
  title: string
  shortTitle: string
  description: string
  href: string
  query: string
  unit: string
  icon: typeof Hotel
  image: string
}

type CategorySection = Category & {
  listings: Listing[]
  error: boolean
}
function formatListingPrice(price: number, currency: string) {
  const amount = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(price)

  if (currency === "USD") {
    return `$${amount}`
  }

  return `${currency} ${amount}`
}

const categories: Category[] = [
  {
    id: "hotel",
    title: "Hotels",
    shortTitle: "Hotels",
    description: "Discover welcoming stays, from boutique hideaways to beachfront resorts.",
    href: "/hotels",
    query: "%hotel%",
    unit: "night",
    icon: Hotel,
    image: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "apartment",
    title: "Apartments",
    shortTitle: "Apartments",
    description: "Find space to settle in, with the comfort and flexibility of a home.",
    href: "/apartments",
    query: "%apartment%",
    unit: "night",
    icon: Building2,
    image: "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "bungalow",
    title: "Bungalows",
    shortTitle: "Bungalows",
    description: "Slow down in island-style retreats close to the sand and sea.",
    href: "/bungalows",
    query: "%bungalow%",
    unit: "night",
    icon: TreePalm,
    image: "https://images.unsplash.com/photo-1510798831971-661eb04b3739?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "tour",
    title: "Tours & Experiences",
    shortTitle: "Experiences",
    description: "Explore the culture, coastline and unforgettable moments of Zanzibar.",
    href: "/tours",
    query: "%tour%",
    unit: "person",
    icon: Compass,
    image: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=900&q=85",
  },
  {
    id: "car",
    title: "Car Rentals",
    shortTitle: "Car rentals",
    description: "Make island exploring easier with transport for your trip.",
    href: "/cars",
    query: "%car%",
    unit: "day",
    icon: CarFront,
    image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=900&q=85",
  },
]

const destinations = [
  {
    name: "Stone Town",
    detail: "Culture, history & winding streets",
    image: "https://images.unsplash.com/photo-1586861635167-e5223aadc9fe?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Nungwi",
    detail: "Northern beaches & ocean days",
    image: "https://images.unsplash.com/photo-1510414842594-a61c69b5ae57?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Kendwa",
    detail: "White sand & sunset views",
    image: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Paje",
    detail: "Kitesurfing & laid-back coast",
    image: "https://images.unsplash.com/photo-1530789253388-582c481c54b0?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Jambiani",
    detail: "Quiet village life by the sea",
    image: "https://images.unsplash.com/photo-1473116763249-2baaef2c1197?auto=format&fit=crop&w=900&q=85",
  },
  {
    name: "Matemwe",
    detail: "A peaceful northeastern escape",
    image: "https://images.unsplash.com/photo-1499793983690-e29da59ef1c2?auto=format&fit=crop&w=900&q=85",
  },
]

const emptySections: CategorySection[] = categories.map((category) => ({
  ...category,
  listings: [],
  error: false,
}))

export default function Home() {
  const [sections, setSections] = useState(emptySections)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState("")
  const [searchText, setSearchText] = useState("")
  const [searchCategory, setSearchCategory] = useState("all")
  const [searchResults, setSearchResults] = useState<Record<string, Listing[]> | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState("")

  useEffect(() => {
    let active = true

    const loadListings = async () => {
      try {
        const results = await Promise.all(
          categories.map(async (category) => {
            const { data, error } = await supabase
              .from("listings")
              .select("id, title, category, location, price, currency, images")
              .ilike("category", category.query)
              .order("created_at", { ascending: false })
              .limit(3)

            if (error) {
              console.error(`Homepage ${category.id} listings failed:`, error)
            }

            return {
              listings: (data || []) as Listing[],
              error: Boolean(error),
            }
          }),
        )

        if (active) {
          setSections(
            categories.map((category, index) => ({
              ...category,
              ...results[index],
            })),
          )
        }
      } catch (error) {
        console.error("Homepage listings failed:", error)

        if (active) {
          setLoadError("Listings could not be loaded. Please try again later.")
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadListings()

    return () => {
      active = false
    }
  }, [])

  const filteredSections = useMemo(
    () =>
      sections.filter(
        (section) =>
          searchCategory === "all" || section.id === searchCategory,
      ),
    [sections, searchCategory],
  )

  const displayedSections = searchResults
    ? filteredSections.map((section) => ({
        ...section,
        listings: searchResults[section.id] || [],
        error: false,
      }))
    : filteredSections

  const runSearch = async () => {
    setSearchLoading(true)
    setSearchError("")
    setSearchResults(null)

    const query = searchText.trim()

    const selectedCategories = categories.filter(
      (category) =>
        searchCategory === "all" || category.id === searchCategory,
    )

    try {
      const results = await Promise.all(
        selectedCategories.map(async (category) => {
          const buildQuery = () =>
            supabase
              .from("listings")
              .select("id, title, category, location, price, currency, images")
              .ilike("category", category.query)
              .order("created_at", { ascending: false })
              .limit(50)

          if (!query) {
            const { data, error } = await buildQuery()

            if (error) throw error

            return [category.id, (data || []) as Listing[]] as const
          }

          const pattern = `%${query}%`

          const [titleMatches, locationMatches] = await Promise.all([
            buildQuery().ilike("title", pattern),
            buildQuery().ilike("location", pattern),
          ])

          if (titleMatches.error) throw titleMatches.error
          if (locationMatches.error) throw locationMatches.error

          const uniqueListings = new Map<string, Listing>()

          for (const listing of [
            ...(titleMatches.data || []),
            ...(locationMatches.data || []),
          ] as Listing[]) {
            uniqueListings.set(listing.id, listing)
          }

          return [
            category.id,
            Array.from(uniqueListings.values()).slice(0, 50),
          ] as const
        }),
      )

      setSearchResults(Object.fromEntries(results))

      document
        .getElementById("featured-listings")
        ?.scrollIntoView({ behavior: "smooth" })
    } catch (error) {
      console.error("Listing search failed:", error)
      setSearchError("Search could not be completed. Please try again.")
    } finally {
      setSearchLoading(false)
    }
  }

  const searchDestination = (destination: string) => {
    setSearchText(destination)
    setSearchCategory("all")
    setSearchResults(null)

    document
      .getElementById("home-search")
      ?.scrollIntoView({ behavior: "smooth", block: "center" })
  }

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#082d3b]">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-20 bg-cover bg-center"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1590523277543-a94d2e4eb00b?auto=format&fit=crop&w=2200&q=90')",
          }}
        />

        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-[#062a38]/90 via-[#082d3b]/65 to-[#082d3b]/15"
        />

        <div className="mx-auto max-w-7xl px-5 pb-24 pt-16 sm:px-8 sm:pb-32 sm:pt-24 lg:pt-28">
          <div className="max-w-3xl">
            <p className="mb-5 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-cyan-200 sm:text-sm">
              <span className="h-px w-8 bg-cyan-300" />
              Zanzibar, Tanzania
            </p>

            <h1 className="text-4xl font-semibold leading-[1.08] tracking-tight text-white sm:text-6xl lg:text-7xl">
              Your Zanzibar journey
              <span className="block font-light italic text-cyan-200">
                starts here.
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-7 text-white/85 sm:text-lg sm:leading-8">
              Find beautiful places to stay, discover island experiences and
              plan every part of your escape.
            </p>
          </div>

          <form
            id="home-search"
            className="mt-10 grid gap-2 rounded-[1.5rem] border border-white/70 bg-white p-3 shadow-2xl shadow-slate-950/20 sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-center sm:rounded-full sm:p-2"
            onSubmit={(event) => {
              event.preventDefault()
              void runSearch()
            }}
          >
            <label className="flex min-w-0 items-center gap-3 px-4 py-2">
              <MapPin
                aria-hidden="true"
                className="h-5 w-5 shrink-0 text-teal-700"
              />

              <span className="sr-only">
                Search by destination or listing
              </span>

              <input
                value={searchText}
                onChange={(event) => {
                  setSearchText(event.target.value)
                  setSearchResults(null)
                }}
                placeholder="Where would you like to go?"
                className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 sm:text-base"
              />
            </label>

            <label className="flex items-center gap-3 border-t border-slate-100 px-4 py-3 sm:border-l sm:border-t-0 sm:py-2">
              <span className="sr-only">Choose a category</span>

              <select
                value={searchCategory}
                onChange={(event) => {
                  setSearchCategory(event.target.value)
                  setSearchResults(null)
                }}
                className="w-full bg-transparent text-sm text-slate-800 outline-none sm:text-base"
              >
                <option value="all">All experiences</option>

                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.title}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              disabled={searchLoading}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#087e83] px-8 text-sm font-bold text-white transition hover:bg-[#06696e] disabled:cursor-wait disabled:opacity-70"
            >
              <Search aria-hidden="true" className="h-4 w-4" />
              {searchLoading ? "Searching…" : "Search"}
            </button>
          </form>

          <p className="mt-4 text-xs text-white/70">
            Search published listings by name or destination.
          </p>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
              Explore your way
            </p>

            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Everything for your island escape
            </h2>
          </div>

          <p className="max-w-md text-sm leading-6 text-slate-500">
            A considered collection of stays, transport and experiences to help
            you make the most of Zanzibar.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {categories.map((category) => {
            const Icon = category.icon

            return (
              <Link
                key={category.id}
                href={category.href}
                className="group relative isolate min-h-64 overflow-hidden rounded-2xl bg-slate-200"
              >
                <img
                  src={category.image}
                  alt=""
                  className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />

                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#062b38]/90 via-[#062b38]/20 to-transparent" />

                <div className="flex h-full min-h-64 flex-col justify-end p-5 text-white">
                  <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-white/15 backdrop-blur">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>

                  <h3 className="text-xl font-semibold">
                    {category.shortTitle}
                  </h3>

                  <p className="mt-2 text-xs leading-5 text-white/80">
                    {category.description}
                  </p>

                  <span className="mt-4 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-200">
                    Explore
                    <ArrowRight
                      aria-hidden="true"
                      className="h-4 w-4 transition group-hover:translate-x-1"
                    />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      {/* DESTINATIONS */}
      <section className="bg-[#f5f8f7] py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mb-8">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
              Find your place
            </p>

            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Discover Zanzibar’s most-loved corners
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
              From historic streets to quiet stretches of coastline, every
              part of the island has its own rhythm.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
            {destinations.map((destination, index) => (
              <button
                key={destination.name}
                type="button"
                onClick={() => searchDestination(destination.name)}
                className={`group relative isolate overflow-hidden rounded-2xl bg-slate-300 text-left ${
                  index === 0 || index === 3
                    ? "min-h-64 sm:min-h-80"
                    : "min-h-64"
                }`}
              >
                <img
                  src={destination.image}
                  alt=""
                  className="absolute inset-0 -z-20 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />

                <div className="absolute inset-0 -z-10 bg-gradient-to-t from-[#062b38]/85 via-transparent to-transparent" />

                <span className="absolute bottom-0 left-0 p-4 text-white sm:p-6">
                  <span className="block text-lg font-semibold sm:text-2xl">
                    {destination.name}
                  </span>

                  <span className="mt-1 block text-xs text-white/80 sm:text-sm">
                    {destination.detail}
                  </span>

                  <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-cyan-200">
                    Explore area
                    <ArrowRight aria-hidden="true" className="h-3.5 w-3.5" />
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* REAL SUPABASE LISTINGS */}
      <section
        id="featured-listings"
        className="mx-auto max-w-7xl scroll-mt-24 px-5 py-14 sm:px-8 sm:py-20"
      >
        <div className="mb-9 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
              Handpicked for your journey
            </p>

            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              {searchResults ? "Your search results" : "Explore available listings"}
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Browse current listings published by our partners.
            </p>
          </div>

          {(searchResults || searchText || searchCategory !== "all") && (
            <button
              type="button"
              onClick={() => {
                setSearchText("")
                setSearchCategory("all")
                setSearchResults(null)
                setSearchError("")
              }}
              className="self-start text-sm font-semibold text-teal-800 underline underline-offset-4 sm:self-auto"
            >
              Clear search
            </button>
          )}
        </div>

        {loadError && (
          <p
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {loadError}
          </p>
        )}

        {searchError && (
          <p
            role="alert"
            className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
          >
            {searchError}
          </p>
        )}

        {searchResults && (
          <p className="mb-6 text-sm text-slate-500">
            Search checks listing titles and locations. Up to 50 matches per
            category are shown.
          </p>
        )}

        {displayedSections.map((section) => {
          const Icon = section.icon

          return (
            <section key={section.id} className="mb-14 last:mb-0">
              <div className="mb-5 flex items-end justify-between gap-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>

                  <div>
                    <h3 className="text-xl font-semibold text-slate-900">
                      {section.title}
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                      {section.description}
                    </p>
                  </div>
                </div>

                <Link
                  href={section.href}
                  className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-teal-800 hover:text-teal-950"
                >
                  View all
                  <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>

              {loading || searchLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {[0, 1, 2].map((item) => (
                    <div
                      key={item}
                      className="h-80 animate-pulse rounded-2xl bg-slate-100"
                    />
                  ))}
                </div>
              ) : section.error ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800"
                >
                  {section.title} could not be loaded.
                </div>
              ) : section.listings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 px-6 py-9 text-center">
                  <p className="font-semibold text-slate-700">
                    {searchResults
                      ? `No ${section.title.toLowerCase()} match this search.`
                      : `No ${section.title.toLowerCase()} are currently listed.`}
                  </p>

                  <p className="mt-2 text-sm text-slate-500">
                    {searchResults
                      ? "Try another listing name or destination."
                      : "New partner listings will appear here when published."}
                  </p>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {section.listings.map((listing) => (
                    <Link
                      key={listing.id}
                      href={`/listing/${listing.id}`}
                      className="group overflow-hidden rounded-2xl border border-slate-200 bg-white transition duration-300 hover:-translate-y-1 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5"
                    >
                      <div className="overflow-hidden">
                        <ListingImage
                          images={listing.images}
                          title={listing.title}
                          className="aspect-[4/3] transition duration-500 group-hover:scale-105"
                        />
                      </div>

                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h4 className="line-clamp-2 text-lg font-semibold text-slate-900 group-hover:text-teal-800">
                            {listing.title}
                          </h4>

                          <span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-teal-800">
                            {section.shortTitle}
                          </span>
                        </div>

                        {listing.location && (
                          <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-500">
                            <MapPin aria-hidden="true" className="h-4 w-4" />
                            {listing.location}
                          </p>
                        )}

                        <p className="mt-4 border-t border-slate-100 pt-4 text-xl font-semibold text-slate-900">
                          {formatListingPrice(listing.price, listing.currency || "USD")}
                          <span className="ml-1 text-xs font-normal text-slate-500">
                            / {section.unit}
                          </span>
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          )
        })}
      </section>

      {/* ISLAND INSPIRATION */}
      <section className="bg-[#082f3b] py-14 text-white sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 md:grid-cols-[0.9fr_1.1fr] md:items-center">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
              The island is calling
            </p>

            <h2 className="mt-3 text-3xl font-semibold leading-tight sm:text-4xl">
              A little inspiration for your next escape.
            </h2>

            <p className="mt-4 max-w-lg text-sm leading-7 text-white/70">
              Spend your days discovering spice-scented streets, warm turquoise
              water and the easy pace of island life.
            </p>

            <Link
              href="/tours"
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-[#083744] transition hover:bg-cyan-100"
            >
              Explore island experiences
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <img
              src="https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=900&q=85"
              alt="Clear tropical ocean water"
              className="h-48 w-full rounded-2xl object-cover sm:h-64"
            />

            <img
              src="https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?auto=format&fit=crop&w=900&q=85"
              alt="Traditional dhow sailing on the ocean"
              className="mt-8 h-48 w-full rounded-2xl object-cover sm:h-64"
            />
          </div>
        </div>
      </section>

      {/* WHY OCEANORA */}
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
            Travel with confidence
          </p>

          <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
            A smoother way to plan Zanzibar
          </h2>

          <p className="mt-3 text-sm leading-6 text-slate-500">
            The essentials in one place, with clear information at every step.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
              <Sparkles aria-hidden="true" className="h-5 w-5" />
            </span>

            <h3 className="mt-5 text-lg font-semibold">A world of choice</h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Explore stays, tours and transport in one convenient place.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" />
            </span>

            <h3 className="mt-5 text-lg font-semibold">Clear booking steps</h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Review listing details, submit your request and follow its booking
              status.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 p-6">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-800">
              <CheckCircle2 aria-hidden="true" className="h-5 w-5" />
            </span>

            <h3 className="mt-5 text-lg font-semibold">
              Payment confirmation
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Pesapal payment status is checked as part of the booking
              confirmation process.
            </p>
          </div>
        </div>
      </section>

      {/* CONTACT */}
      <section className="border-y border-slate-100 bg-[#f7faf9] py-12">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-teal-700">
              Here to help
            </p>

            <h2 className="mt-2 text-2xl font-semibold text-slate-900">
              Let’s plan your Zanzibar journey.
            </h2>

            <p className="mt-2 text-sm text-slate-500">
              Have a question about a stay, tour or booking? Get in touch with
              our team.
            </p>
          </div>

          <WhatsAppLink
            message="Hello, I need help planning a Zanzibar trip."
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#087e83] px-6 py-3 text-sm font-bold text-white transition hover:bg-[#06696e]"
          >
            Talk to our team
            <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </WhatsAppLink>
        </div>
      </section>
    </div>
  )
}
