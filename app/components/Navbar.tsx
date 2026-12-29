
"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import {
  Menu,
  X,
  UserRound,
  CalendarDays,
  Heart,
  LayoutDashboard,
  LogOut,
  ChevronDown,
  Waves,
  Compass,
} from "lucide-react"
import { useAuth } from "../lib/AuthContext"
import { supabase } from "../lib/supabase"
import WhatsAppLink from "./WhatsAppLink"

const navigation = [
  { label: "Hotels", href: "/hotels" },
  { label: "Tours & Experiences", href: "/tours" },
  { label: "Car Rentals", href: "/cars" },
  { label: "Bungalows", href: "/bungalows" },
  { label: "About Us", href: "/about" },
  { label: "Contact", href: "/contact" },
]

export default function Navbar() {
  const { user, session, loading, signOut: authSignOut, role } = useAuth()

  const [menuOpen, setMenuOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [profileName, setProfileName] = useState("")
  const [avatarUrl, setAvatarUrl] = useState("")
  const [signOutError, setSignOutError] = useState("")
  const [signingOut, setSigningOut] = useState(false)

  const accountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true

    const loadProfile = async () => {
      if (!user) {
        setProfileName("")
        setAvatarUrl("")
        return
      }

      const metadata = user.user_metadata || {}

      setProfileName(
        metadata.full_name ||
        metadata.name ||
        user.email?.split("@")[0] ||
        "Guest"
      )
      setAvatarUrl(metadata.avatar_url || "")

      const { data, error } = await supabase
        .from("profiles")
        .select("full_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle()

      if (!active) return

      if (!error && data) {
        setProfileName(
          data.full_name ||
          metadata.full_name ||
          metadata.name ||
          user.email?.split("@")[0] ||
          "Guest"
        )

        setAvatarUrl(data.avatar_url || metadata.avatar_url || "")
      }
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [user])

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        accountRef.current &&
        !accountRef.current.contains(event.target as Node)
      ) {
        setAccountOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountOpen(false)
        setMenuOpen(false)
      }
    }

    document.addEventListener("mousedown", handleOutsideClick)
    document.addEventListener("keydown", handleEscape)

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick)
      document.removeEventListener("keydown", handleEscape)
    }
  }, [])

  const closeMenus = () => {
    setMenuOpen(false)
    setAccountOpen(false)
  }

  const signOut = async () => {
    setSignOutError("")
    setSigningOut(true)

    try {
      await authSignOut()
      closeMenus()
    } catch (error) {
      console.error("Sign out failed:", error)
      setSignOutError("Unable to sign out. Please try again.")
    } finally {
      setSigningOut(false)
    }
  }

  const displayName = profileName || "Guest"
  const firstName = displayName.trim().split(/\s+/)[0] || "Guest"
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()

  const dashboardHref =
    role === "provider" ? "/dashboard/provider" : "/dashboard"

  const accountLinks = [
    {
      label: "My Profile",
      href: "/dashboard/profile",
      icon: UserRound,
    },
    {
      label: "My Bookings",
      href: "/dashboard/bookings",
      icon: CalendarDays,
    },
    {
      label: "Saved Places",
      href: "/dashboard/favorites",
      icon: Heart,
    },
    {
      label: role === "provider" ? "Provider Hub" : "Dashboard",
      href: dashboardHref,
      icon: LayoutDashboard,
    },
  ]

  return (
    <nav className="fixed left-0 right-0 top-0 z-50 border-b border-zinc-200 bg-white/95 backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">

        {/* Brand */}
        <Link
          href="/"
          onClick={closeMenus}
          className="flex shrink-0 items-center gap-2.5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-700 to-cyan-500 text-white shadow-md shadow-blue-600/20">
            <Waves className="h-6 w-6" />
          </span>

          <span className="flex flex-col leading-none">
            <span className="text-[22px] font-extrabold tracking-tight text-slate-900 dark:text-white">
              Oceanora
            </span>
            <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.19em] text-slate-500 dark:text-slate-400">
              Discover Zanzibar
            </span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <div className="hidden items-center gap-4 xl:flex">
          {navigation.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[13px] font-semibold text-slate-600 transition-colors hover:text-blue-700 dark:text-slate-300 dark:hover:text-cyan-400"
            >
              {item.label}
            </Link>
          ))}
        </div>

        {/* Right Side */}
        <div className="flex shrink-0 items-center gap-3">

          <WhatsAppLink
            message="Hello, I need help planning a Zanzibar trip."
            className="hidden rounded-full border border-green-200 bg-green-50 px-3.5 py-2 text-xs font-bold text-green-800 transition hover:bg-green-100 dark:border-green-800 dark:bg-green-950/40 dark:text-green-300 sm:inline-flex"
          >
            WhatsApp
          </WhatsAppLink>

          {/* Authenticated Desktop Account */}
          {!loading && session && user ? (
            <div className="relative hidden lg:block" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-expanded={accountOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2.5 rounded-full border border-slate-200 bg-white py-1.5 pl-2 pr-3 transition hover:border-blue-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:border-cyan-700 dark:hover:bg-slate-800"
              >
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-700 to-cyan-500 text-xs font-bold text-white">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials || <UserRound className="h-5 w-5" />
                  )}
                </span>

                <span className="flex flex-col items-start">
                  <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    Welcome,
                  </span>
                  <span className="max-w-[110px] truncate text-xs font-bold text-slate-900 dark:text-white">
                    {firstName}
                  </span>
                </span>

                <ChevronDown
                  className={`h-4 w-4 text-slate-500 transition-transform ${
                    accountOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {accountOpen && (
                <div
                  role="menu"
                  className="absolute right-0 top-[calc(100%+12px)] w-64 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="border-b border-slate-100 px-4 py-4 dark:border-slate-800">
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {displayName}
                    </p>
                    <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>

                  <div className="p-2">
                    {accountLinks.map((item) => {
                      const Icon = item.icon

                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          role="menuitem"
                          onClick={closeMenus}
                          className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-cyan-400"
                        >
                          <Icon className="h-4 w-4" />
                          {item.label}
                        </Link>
                      )
                    })}
                  </div>

                  <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                    <button
                      type="button"
                      role="menuitem"
                      disabled={signingOut}
                      onClick={signOut}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <LogOut className="h-4 w-4" />
                      {signingOut ? "Signing out..." : "Sign Out"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : !loading ? (
            <div className="hidden items-center gap-3 lg:flex">
              <Link
                href="/sign-in"
                className="whitespace-nowrap text-sm font-semibold text-slate-600 hover:text-blue-700 dark:text-slate-300 dark:hover:text-cyan-400"
              >
                Sign In
              </Link>

              <Link
                href="/sign-up"
                className="whitespace-nowrap rounded-full bg-gradient-to-r from-blue-700 to-cyan-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-500/20 transition hover:opacity-90"
              >
                Get Started
              </Link>
            </div>
          ) : (
            <div
              aria-hidden="true"
              className="hidden h-9 w-24 animate-pulse rounded-full bg-slate-200 lg:block dark:bg-slate-800"
            />
          )}

          {/* Mobile Menu Button */}
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation */}
      {menuOpen && (
        <div
          id="mobile-navigation"
          className="max-h-[calc(100vh-76px)] overflow-y-auto border-t border-slate-200 bg-white px-4 py-4 shadow-xl dark:border-slate-800 dark:bg-slate-950 lg:hidden"
        >
          <div className="mx-auto grid max-w-7xl gap-1">

            {!loading && session && user && (
              <div className="mb-3 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-blue-700 to-cyan-500 text-sm font-bold text-white">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    initials || <UserRound className="h-5 w-5" />
                  )}
                </div>

                <div className="min-w-0">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Welcome, {firstName}
                  </p>
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {user.email}
                  </p>
                </div>
              </div>
            )}

            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMenus}
                className="rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
              >
                {item.label}
              </Link>
            ))}

            {!loading && session && user ? (
              <>
                <div className="my-2 border-t border-slate-200 dark:border-slate-800" />

                {accountLinks.map((item) => {
                  const Icon = item.icon

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={closeMenus}
                      className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 transition hover:bg-blue-50 hover:text-blue-700 dark:text-slate-200 dark:hover:bg-slate-900"
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                    </Link>
                  )
                })}

                <button
                  type="button"
                  disabled={signingOut}
                  onClick={signOut}
                  className="mt-1 flex items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold text-red-600 transition hover:bg-red-50 disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  <LogOut className="h-4 w-4" />
                  {signingOut ? "Signing out..." : "Sign Out"}
                </button>
              </>
            ) : !loading ? (
              <>
                <div className="my-2 border-t border-slate-200 dark:border-slate-800" />

                <Link
                  href="/sign-in"
                  onClick={closeMenus}
                  className="rounded-xl px-3 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-900"
                >
                  Sign In
                </Link>

                <Link
                  href="/sign-up"
                  onClick={closeMenus}
                  className="rounded-xl bg-gradient-to-r from-blue-700 to-cyan-500 px-4 py-3 text-center text-sm font-bold text-white"
                >
                  Create Account
                </Link>
              </>
            ) : null}

            <WhatsAppLink
              message="Hello, I need help planning a Zanzibar trip."
              className="mt-3 inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-3 text-sm font-bold text-white"
            >
              <Compass className="h-4 w-4" />
              Chat with us on WhatsApp
            </WhatsAppLink>
          </div>
        </div>
      )}

      {signOutError && (
        <p
          role="alert"
          className="fixed right-4 top-24 z-[60] rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg"
        >
          {signOutError}
        </p>
      )}
    </nav>
  )
}
