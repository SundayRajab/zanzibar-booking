"use client"

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CarFront, Compass, Hotel, MapPin, Search, TreePalm } from 'lucide-react'
import { supabase } from './lib/supabase'
import WhatsAppLink from './components/WhatsAppLink'
import ListingImage from './components/ListingImage'

type Listing = {
  id: string
  title: string
  category: string
  location: string | null
  price: number
  images: string[] | null
}

type Category = {
  id: string
  title: string
  description: string
  href: string
  query: string
  unit: string
  icon: typeof Hotel
}

type CategorySection = Category & {
  listings: Listing[]
  error: boolean
}

const categories: Category[] = [
  { id: 'hotel', title: 'Hotels', description: 'Places to stay across Zanzibar.', href: '/hotels', query: '%hotel%', unit: 'night', icon: Hotel },
  { id: 'tour', title: 'Tours & Experiences', description: 'Explore the island and its experiences.', href: '/tours', query: '%tour%', unit: 'person', icon: Compass },
  { id: 'car', title: 'Car Rentals', description: 'Find transport for your island trip.', href: '/cars', query: '%car%', unit: 'day', icon: CarFront },
  { id: 'bungalow', title: 'Bungalows', description: 'Browse bungalow stays in Zanzibar.', href: '/bungalows', query: '%bungalow%', unit: 'night', icon: TreePalm },
]

const emptySections: CategorySection[] = categories.map((category) => ({
  ...category,
  listings: [],
  error: false,
}))

export default function Home() {
  const [sections, setSections] = useState(emptySections)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [searchText, setSearchText] = useState('')
  const [searchCategory, setSearchCategory] = useState('all')
  const [searchResults, setSearchResults] = useState<Record<string, Listing[]> | null>(null)
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')

  useEffect(() => {
    let active = true
    const loadListings = async () => {
      try {
        const results = await Promise.all(categories.map(async (category) => {
          const { data, error } = await supabase
            .from('listings')
            .select('id, title, category, location, price, images')
            .ilike('category', category.query)
            .order('created_at', { ascending: false })
            .limit(3)

          if (error) console.error(`Homepage ${category.id} listings failed:`, error)
          return { listings: data || [], error: Boolean(error) }
        }))

        if (active) {
          setSections(categories.map((category, index) => ({ ...category, ...results[index] })))
        }
      } catch (error) {
        console.error('Homepage listings failed:', error)
        if (active) setLoadError('Listings could not be loaded. Please try again later.')
      } finally {
        if (active) setLoading(false)
      }
    }

    void loadListings()
    return () => {
      active = false
    }
  }, [])

  const filteredSections = useMemo(() => {
    return sections
      .filter((section) => searchCategory === 'all' || section.id === searchCategory)
  }, [sections, searchCategory])

  const displayedSections = searchResults
    ? filteredSections.map((section) => ({
        ...section,
        listings: searchResults[section.id] || [],
        error: false,
      }))
    : filteredSections

  const runSearch = async () => {
    setSearchLoading(true)
    setSearchError('')
    setSearchResults(null)
    const query = searchText.trim()
    const selectedCategories = categories.filter((category) => searchCategory === 'all' || category.id === searchCategory)

    try {
      const results = await Promise.all(selectedCategories.map(async (category) => {
        const buildQuery = () => supabase
          .from('listings')
          .select('id, title, category, location, price, images')
          .ilike('category', category.query)
          .order('created_at', { ascending: false })
          .limit(50)

        if (!query) {
          const { data, error } = await buildQuery()
          if (error) throw error
          return [category.id, data || []] as const
        }

        const pattern = `%${query}%`
        const [titleMatches, locationMatches] = await Promise.all([
          buildQuery().ilike('title', pattern),
          buildQuery().ilike('location', pattern),
        ])
        if (titleMatches.error) throw titleMatches.error
        if (locationMatches.error) throw locationMatches.error
        const uniqueListings = new Map<string, Listing>()
        for (const listing of [...(titleMatches.data || []), ...(locationMatches.data || [])]) {
          uniqueListings.set(listing.id, listing)
        }
        return [category.id, Array.from(uniqueListings.values()).slice(0, 50)] as const
      }))

      setSearchResults(Object.fromEntries(results))
      document.getElementById('featured-listings')?.scrollIntoView({ behavior: 'smooth' })
    } catch (error) {
      console.error('Listing search failed:', error)
      setSearchError('Search could not be completed. Please try again.')
    } finally {
      setSearchLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-white font-sans text-zinc-900 dark:bg-[#0a0a0a] dark:text-white">
      <section className="relative isolate overflow-hidden bg-zinc-950">
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-cover bg-center opacity-55"
          style={{ backgroundImage: "url('https://images.unsplash.com/photo-1590523277543-a94d2e4eb00b?auto=format&fit=crop&w=2200&q=85')" }}
        />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/85 via-black/55 to-black/20" />
        <div className="mx-auto max-w-7xl px-5 pb-24 pt-20 sm:px-8 sm:pb-32 sm:pt-28">
          <p className="mb-5 text-sm font-bold uppercase tracking-[0.24em] text-cyan-200">Zanzibar, Tanzania</p>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight text-white sm:text-6xl">
            Find your way to Zanzibar.
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-zinc-200 sm:text-xl">
            Browse hotels, island experiences, car rentals, and bungalows in one place.
          </p>

          <form
            className="mt-10 grid gap-3 rounded-2xl bg-white p-3 shadow-2xl sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:rounded-full sm:p-2"
            onSubmit={(event) => {
              event.preventDefault()
              void runSearch()
            }}
          >
            <label className="flex min-w-0 items-center gap-3 px-4 py-2">
              <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-blue-600" />
              <span className="sr-only">Search by listing or location</span>
              <input
                value={searchText}
                onChange={(event) => { setSearchText(event.target.value); setSearchResults(null) }}
                placeholder="Where do you want to go?"
                className="w-full bg-transparent text-sm text-zinc-900 outline-none placeholder:text-zinc-500 sm:text-base"
              />
            </label>
            <label className="flex items-center gap-3 border-t border-zinc-200 px-4 py-3 sm:border-l sm:border-t-0 sm:py-2">
              <span className="sr-only">Choose a category</span>
              <select
                value={searchCategory}
                onChange={(event) => { setSearchCategory(event.target.value); setSearchResults(null) }}
                className="w-full bg-transparent text-sm text-zinc-800 outline-none sm:text-base"
              >
                <option value="all">All categories</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}
              </select>
            </label>
            <button type="submit" className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-700 px-7 py-3 font-bold text-white transition hover:bg-blue-800">
              <Search aria-hidden="true" className="h-4 w-4" />
              Search
            </button>
          </form>

          <div className="mt-8 flex flex-wrap gap-3">
            {categories.map((category) => (
              <Link key={category.id} href={category.href} className="rounded-full border border-white/40 bg-black/20 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white hover:text-zinc-900">
                {category.title}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="featured-listings" className="mx-auto max-w-7xl scroll-mt-24 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mb-10 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-blue-700 dark:text-cyan-300">Explore Zanzibar</p>
            <h2 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Choose what brings you here</h2>
          </div>
          {(searchResults || searchText || searchCategory !== 'all') && (
            <button
              type="button"
              onClick={() => { setSearchText(''); setSearchCategory('all'); setSearchResults(null); setSearchError('') }}
              className="self-start text-sm font-semibold text-blue-700 underline underline-offset-4 dark:text-cyan-300 sm:self-auto"
            >
              Clear search
            </button>
          )}
        </div>

        {loadError && (
          <p role="alert" className="mb-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
            {loadError}
          </p>
        )}
        {searchError && (
          <p role="alert" className="mb-8 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
            {searchError}
          </p>
        )}
        {searchResults && (
          <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-400">
            Search checks listing titles and locations. Up to 50 matches per selected category are shown.
          </p>
        )}

        {displayedSections.map((section) => {
          const Icon = section.icon
          return (
            <section key={section.id} className="mb-16 last:mb-0">
              <div className="mb-6 flex items-end justify-between gap-4">
                <div className="flex items-start gap-3">
                  <span className="mt-1 rounded-xl bg-blue-50 p-2.5 text-blue-700 dark:bg-blue-950/50 dark:text-cyan-300">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-2xl font-bold">{section.title}</h3>
                    <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{section.description}</p>
                  </div>
                </div>
                <Link href={section.href} className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-blue-700 hover:text-blue-900 dark:text-cyan-300 dark:hover:text-cyan-100">
                  View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </div>

              {loading || searchLoading ? (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {[0, 1, 2].map((item) => <div key={item} className="h-72 animate-pulse rounded-2xl bg-zinc-100 dark:bg-zinc-900" />)}
                </div>
              ) : section.error ? (
                <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
                  {section.title} could not be loaded.
                </div>
              ) : section.listings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-zinc-300 px-6 py-10 text-center dark:border-zinc-700">
                  <p className="font-semibold">
                    {searchResults ? `No ${section.title.toLowerCase()} match this search.` : `No ${section.title.toLowerCase()} are currently listed.`}
                  </p>
                  <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                    {searchResults ? 'Try another title or location.' : 'Published listings will appear here when available.'}
                  </p>
                </div>
              ) : (
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {section.listings.map((listing) => (
                    <Link key={listing.id} href={`/listing/${listing.id}`} className="group overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:-translate-y-1 hover:shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
                      <ListingImage images={listing.images} title={listing.title} className="aspect-[4/3] transition duration-500 group-hover:scale-105" />
                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h4 className="line-clamp-2 text-lg font-bold group-hover:text-blue-700 dark:group-hover:text-cyan-300">{listing.title}</h4>
                          <span className="shrink-0 rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-semibold capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">{section.title}</span>
                        </div>
                        {listing.location && (
                          <p className="mt-3 flex items-center gap-1.5 text-sm text-zinc-600 dark:text-zinc-400">
                            <MapPin aria-hidden="true" className="h-4 w-4" />
                            {listing.location}
                          </p>
                        )}
                        <p className="mt-4 text-xl font-extrabold">
                          ${listing.price}<span className="ml-1 text-sm font-normal text-zinc-500">/ {section.unit}</span>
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

      <section className="bg-zinc-50 py-16 dark:bg-zinc-950 sm:py-20">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 sm:px-8 md:grid-cols-3">
          {[
            { title: 'Browse real listings', text: 'Review available listing details and pricing before you make a booking request.' },
            { title: 'Send your booking request', text: 'Choose your dates and options. The booking flow checks the current listing price on the server.' },
            { title: 'Get payment support', text: 'Secure payments are processed through Pesapal and verified before your booking is confirmed.'},

           ].map((item, index) => (
            <div key={item.title} className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-blue-700 text-sm font-bold text-white">{index + 1}</span>
              <h3 className="mt-4 text-lg font-bold">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-3xl bg-gradient-to-r from-blue-950 to-cyan-900 p-8 text-white sm:flex-row sm:items-center sm:p-12">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-cyan-200">Need a hand?</p>
            <h2 className="mt-2 text-2xl font-extrabold sm:text-3xl">Ask us about your Zanzibar trip</h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-blue-100">Contact options appear here when the business contact details are configured.</p>
          </div>
          <WhatsAppLink
            message="Hello, I need help planning a Zanzibar trip."
            className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-bold text-blue-950 transition hover:bg-cyan-100"
          >
            Contact on WhatsApp <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </WhatsAppLink>
        </div>
      </section>
    </div>
  )
}
