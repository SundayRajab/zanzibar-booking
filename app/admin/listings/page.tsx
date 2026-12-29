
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

const inputClass =
  "w-full px-4 py-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 focus:ring-2 focus:ring-blue-500 outline-none text-sm dark:text-white transition-all"

const labelClass =
  "block text-xs font-bold text-zinc-500 uppercase tracking-wide mb-1.5"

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
  if (category === "cars") return "day"
  return "person"
}

export default function AdminListingsPage() {
  const { user, loading: authLoading } = useAuth()

  const [listings, setListings] = useState<Listing[]>([])
  const [loading, setLoading] = useState(true)
  const [filterCategory, setFilterCategory] = useState("all")
  const [loadError, setLoadError] = useState("")

  // Form states
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [title, setTitle] = useState("")
  const [description, setDescription] = useState("")
  const [category, setCategory] = useState("hotels")
  const [location, setLocation] = useState("")
  const [price, setPrice] = useState("")
  const [currency, setCurrency] = useState("USD")
  const [imageUrl, setImageUrl] = useState("")
  const [details, setDetails] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)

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
        error instanceof Error
          ? error.message
          : "Unable to load listings."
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
    setPrice("")
    setCurrency("USD")
    setImageUrl("")
    setDetails({})
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setLoadError("")

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession()

      if (sessionError) throw sessionError

      const accessToken = sessionData.session?.access_token

      if (!accessToken) {
        throw new Error("Your admin session has expired. Sign in again.")
      }

      const response = await fetch("/api/admin/listings", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          description,
          category,
          location,
          price: Number(price),
          currency,
          images: imageUrl ? [imageUrl] : [],
          details,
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
      await fetchListings()
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to publish listing."
      )
    } finally {
      setSubmitting(false)
    }
  }

  const filteredListings = listings.filter(
    (listing) =>
      filterCategory === "all" ||
      listing.category === filterCategory
  )

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-black dark:text-white tracking-tight">
            Content Management
          </h1>
          <p className="text-zinc-500 dark:text-zinc-400 mt-1">
            Manage hotels, tours, car rentals, and bungalows.
          </p>
        </div>

        <button
          onClick={() => {
            setLoadError("")
            setIsModalOpen(true)
          }}
          className="px-5 py-2.5 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold rounded-xl shadow-md hover:opacity-90 transition-opacity whitespace-nowrap"
        >
          + Add Listing
        </button>
      </div>

      {/* Category filters */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {["all", "hotels", "tours", "cars", "bungalows"].map((cat) => (
          <button
            key={cat}
            onClick={() => setFilterCategory(cat)}
            className={`px-4 py-2 rounded-full text-sm font-bold capitalize whitespace-nowrap transition-colors ${
              filterCategory === cat
                ? "bg-black text-white dark:bg-white dark:text-black"
                : "bg-white text-zinc-600 border border-zinc-200 hover:bg-zinc-50 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800 dark:hover:bg-zinc-800"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {loadError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200"
        >
          {loadError}
        </p>
      )}

      {/* Listings */}
      {loading ? (
        <div className="flex justify-center py-20">
          <div className="w-8 h-8 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin" />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filteredListings.map((listing) => (
            <div
              key={listing.id}
              className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow group flex flex-col"
            >
              <div className="h-48 relative overflow-hidden">
                <ListingImage
                  images={listing.images}
                  title={listing.title}
                  className="h-full w-full transition-transform duration-500 group-hover:scale-105"
                />

                <div className="absolute top-3 left-3 px-2 py-1 bg-black/60 backdrop-blur-md text-white text-xs font-bold uppercase tracking-wider rounded-md">
                  {listing.category}
                </div>

                <div className="absolute top-3 right-3 px-2 py-1 bg-white/90 text-zinc-900 text-xs font-bold rounded-md">
                  {listing.currency || "USD"}
                </div>
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <h3 className="font-bold text-lg text-black dark:text-white leading-tight mb-1 line-clamp-1">
                  {listing.title}
                </h3>

                <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4 line-clamp-1">
                  📍 {listing.location}
                </p>

                <div className="mt-auto flex items-center justify-between border-t border-zinc-100 dark:border-zinc-800 pt-4 gap-3">
                  <div className="text-lg font-black text-blue-600 dark:text-cyan-400">
                    {formatPrice(
                      Number(listing.price),
                      listing.currency || "USD"
                    )}
                    <span className="text-sm font-medium text-zinc-500">
                      /{getPriceUnit(listing.category)}
                    </span>
                  </div>

                  <span className="text-xs text-zinc-500 text-right">
                    Deletion disabled to preserve booking history
                  </span>
                </div>
              </div>
            </div>
          ))}

          {filteredListings.length === 0 && (
            <div className="col-span-full text-center py-12 bg-white dark:bg-zinc-900 border border-dashed border-zinc-300 dark:border-zinc-800 rounded-2xl">
              <p className="text-zinc-500 font-medium">
                No listings found for this category.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Add Listing Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-zinc-900 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 border border-zinc-200 dark:border-zinc-800 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              aria-label="Close modal"
              className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors"
            >
              ✕
            </button>

            <h2 className="text-2xl font-bold text-black dark:text-white mb-6">
              Add New Listing
            </h2>

            <form onSubmit={handleAdd} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="md:col-span-2">
                  <label className={labelClass}>Title</label>
                  <input
                    required
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>Description</label>
                  <textarea
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className={`${inputClass} appearance-none`}
                  >
                    <option value="hotels">Hotels</option>
                    <option value="tours">Tours</option>
                    <option value="cars">Car Rentals</option>
                    <option value="bungalows">Bungalows</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>Location</label>
                  <input
                    required
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Currency</label>
                  <select
                    required
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className={inputClass}
                  >
                    <option value="USD">USD — US Dollar</option>
                    <option value="TZS">TZS — Tanzanian Shilling</option>
                  </select>
                </div>

                <div>
                  <label className={labelClass}>
                    Price / {getPriceUnit(category)} ({currency})
                  </label>
                  <input
                    required
                    min="0.01"
                    step="0.01"
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>
                    Image URL (Optional)
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Category Specific Features */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-black dark:text-white mb-3">
                  Category Specific Features
                </h3>

                {category === "hotels" || category === "bungalows" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>
                        Room Types Provided
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Single, Double, Suite"
                        value={details.room_types || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            room_types: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Max Target Guests
                      </label>
                      <input
                        type="number"
                        min="1"
                        placeholder="2"
                        value={details.max_guests || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            max_guests: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                ) : category === "cars" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Transmission</label>
                      <select
                        value={details.transmission || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            transmission: e.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="">Not specified</option>
                        <option value="Automatic">Automatic</option>
                        <option value="Manual">Manual</option>
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Seats</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="4"
                        value={details.seats || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            seats: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>
                  </div>
                ) : category === "tours" ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className={labelClass}>Tour Duration</label>
                      <input
                        type="text"
                        placeholder="e.g. 4 Hours / Full Day"
                        value={details.duration || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            duration: e.target.value,
                          })
                        }
                        className={inputClass}
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Hotel Pickup</label>
                      <select
                        value={details.pickup || ""}
                        onChange={(e) =>
                          setDetails({
                            ...details,
                            pickup: e.target.value,
                          })
                        }
                        className={inputClass}
                      >
                        <option value="">Not specified</option>
                        <option value="Yes">Yes</option>
                        <option value="No">No</option>
                      </select>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="pt-4 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 text-zinc-600 dark:text-zinc-400 font-bold hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-xl transition-colors"
                >
                  Cancel
                </button>

                <button
                  disabled={submitting}
                  type="submit"
                  className="px-6 py-3 bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold rounded-xl hover:opacity-90 transition-opacity shadow-md disabled:opacity-50"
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
