
"use client"

import { FormEvent, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Eye,
  EyeOff,
  LoaderCircle,
  Check,
  Compass,
  Waves,
  MapPin,
  ShieldCheck,
} from "lucide-react"
import { supabase } from "../../lib/supabase"
import { useAuth } from "../../lib/AuthContext"

type AuthMode = "sign-in" | "sign-up" | "forgot-password" | "reset-password"

const fieldClassName =
  "mt-2 w-full rounded-xl border border-zinc-200 bg-white px-4 py-3.5 text-sm text-zinc-900 outline-none transition placeholder:text-zinc-400 hover:border-zinc-300 focus:border-cyan-700 focus:ring-4 focus:ring-cyan-700/10"

function getSafeRedirect(value: string | null, origin: string): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null

  try {
    const target = new URL(value, origin)

    return target.origin === origin
      ? `${target.pathname}${target.search}${target.hash}`
      : null
  } catch {
    return null
  }
}

function getRoleDestination(role: string | null | undefined): string {
  if (role === "admin") return "/admin"
  if (role === "provider") return "/dashboard/provider"
  return "/"
}

function OceanoraLogo({ light = false }: { light?: boolean }) {
  return (
    <Link
      href="/"
      aria-label="Oceanora home"
      className="inline-flex w-fit items-center gap-3"
    >
      <span className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-cyan-400 via-sky-500 to-blue-700 shadow-lg shadow-cyan-950/20">
        <svg
          viewBox="0 0 48 48"
          fill="none"
          className="h-9 w-9"
          aria-hidden="true"
        >
          <circle
            cx="24"
            cy="24"
            r="17"
            stroke="white"
            strokeWidth="1.8"
            opacity=".9"
          />
          <path
            d="M10 25.5C15 19 20 19 25 25.5C30 32 35 32 39 26"
            stroke="white"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
          <path
            d="M13 31C17 27.5 21 27.5 25 31C29 34.5 33 34.5 36 32"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            opacity=".8"
          />
          <path
            d="M24 7.5L26 12L30.5 14L26 16L24 20.5L22 16L17.5 14L22 12L24 7.5Z"
            fill="white"
          />
        </svg>
      </span>

      <span className="flex flex-col">
        <span
          className={`text-[22px] font-extrabold leading-none tracking-[-0.06em] ${
            light ? "text-white" : "text-slate-950"
          }`}
        >
          oceanora
        </span>
        <span
          className={`mt-1 text-[9px] font-bold uppercase tracking-[0.24em] ${
            light ? "text-cyan-100" : "text-slate-500"
          }`}
        >
          Discover Zanzibar
        </span>
      </span>
    </Link>
  )
}

function PasswordRequirements({ password }: { password: string }) {
  const requirements = [
    { label: "At least 8 characters", valid: password.length >= 8 },
    { label: "One uppercase letter", valid: /[A-Z]/.test(password) },
    { label: "One lowercase letter", valid: /[a-z]/.test(password) },
    { label: "One number", valid: /[0-9]/.test(password) },
    {
      label: "One special character",
      valid: /[^A-Za-z0-9]/.test(password),
    },
  ]

  const score = requirements.filter((item) => item.valid).length

  const strengthLabel =
    score <= 2 ? "Weak" : score <= 4 ? "Almost there" : "Strong"

  const strengthWidth = `${(score / requirements.length) * 100}%`

  return (
    <div className="mt-3 rounded-xl border border-zinc-100 bg-zinc-50 p-3.5">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-zinc-600">
          Password strength
        </span>
        <span
          className={`text-xs font-bold ${
            score === 5 ? "text-emerald-700" : "text-zinc-500"
          }`}
        >
          {password.length === 0 ? "Not set" : strengthLabel}
        </span>
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            score === 5
              ? "bg-emerald-500"
              : score >= 3
                ? "bg-cyan-600"
                : "bg-amber-500"
          }`}
          style={{ width: strengthWidth }}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
        {requirements.map((item) => (
          <div
            key={item.label}
            className="flex items-center gap-2 text-xs text-zinc-600"
          >
            <span
              className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${
                item.valid
                  ? "bg-emerald-100 text-emerald-700"
                  : "bg-zinc-200 text-zinc-400"
              }`}
            >
              {item.valid && <Check className="h-3 w-3" />}
            </span>
            {item.label}
          </div>
        ))}
      </div>
    </div>
  )
}

export default function AuthPage({ mode }: { mode: AuthMode }) {
  const router = useRouter()
  const { user, role, loading: authLoading } = useAuth()

  const [redirectPath, setRedirectPath] = useState<string | null>(null)
  const [redirectReady, setRedirectReady] = useState(false)

  const [fullName, setFullName] = useState("")
  const [phone, setPhone] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const [busy, setBusy] = useState(false)
  const [errorMessage, setErrorMessage] = useState("")
  const [successMessage, setSuccessMessage] = useState("")

  // Read redirect before allowing automatic navigation.
  useEffect(() => {
    const safeRedirect = getSafeRedirect(
      new URLSearchParams(window.location.search).get("redirect"),
      window.location.origin
    )

    setRedirectPath(safeRedirect)
    setRedirectReady(true)
  }, [])

  // Redirect already-authenticated users.
  // Wait until redirect is read and role loading is complete.
  useEffect(() => {
    if (
      !redirectReady ||
      authLoading ||
      busy ||
      !user ||
      mode === "forgot-password" ||
      mode === "reset-password"
    ) {
      return
    }

    router.replace(redirectPath || getRoleDestination(role))
  }, [
    redirectReady,
    authLoading,
    busy,
    user,
    role,
    mode,
    redirectPath,
    router,
  ])

  const isSignUp = mode === "sign-up"
  const isSignIn = mode === "sign-in"
  const isForgotPassword = mode === "forgot-password"
  const isResetPassword = mode === "reset-password"
  const needsPassword = isSignIn || isSignUp || isResetPassword

  const passwordRequirementsMet =
    password.length >= 8 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password) &&
    /[^A-Za-z0-9]/.test(password)

  const passwordsMatch =
    password.length > 0 && password === confirmPassword

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    setErrorMessage("")
    setSuccessMessage("")

    if (isSignUp || isResetPassword) {
      if (!passwordRequirementsMet) {
        setErrorMessage(
          "Please create a stronger password using all the requirements shown below."
        )
        return
      }

      if (!passwordsMatch) {
        setErrorMessage("Your passwords do not match. Please check again.")
        return
      }
    }

    setBusy(true)

    try {
      // SIGN IN
      if (isSignIn) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })

        if (error) throw error

        const { data: userProfile, error: profileError } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .maybeSingle()

        if (profileError) {
          console.error("Unable to load role after sign in:", profileError)
        }

        const nextRole = userProfile?.role

        router.replace(
          redirectPath || getRoleDestination(nextRole)
        )

        return
      }

      // SIGN UP
      if (isSignUp) {
        const callback = new URL("/sign-in", window.location.origin)

        if (redirectPath) {
          callback.searchParams.set("redirect", redirectPath)
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: phone.trim(),
            },
            emailRedirectTo: callback.toString(),
          },
        })

        if (error) throw error

        if (data.session && data.user) {
          const { data: newProfile, error: newProfileError } =
            await supabase
              .from("profiles")
              .select("role")
              .eq("id", data.user.id)
              .maybeSingle()

          if (newProfileError) {
            console.error(
              "Unable to load new account role:",
              newProfileError
            )
          }

          router.replace(
            redirectPath || getRoleDestination(newProfile?.role)
          )

          return
        }

        setSuccessMessage(
          "Your account has been created. Please check your email to confirm your address, then sign in to continue."
        )

        return
      }

      // FORGOT PASSWORD
      if (isForgotPassword) {
        const callback = new URL("/reset-password", window.location.origin)

        if (redirectPath) {
          callback.searchParams.set("redirect", redirectPath)
        }

        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: callback.toString() }
        )

        if (error) throw error

        setSuccessMessage(
          "If an account exists for that email, a password reset link is on its way."
        )

        return
      }

      // RESET PASSWORD
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()

      if (sessionError) throw sessionError

      if (!session) {
        setErrorMessage(
          "Open the password reset link from your email to choose a new password."
        )
        return
      }

      const { error } = await supabase.auth.updateUser({ password })

      if (error) throw error

      setSuccessMessage(
        "Your password has been updated. You can continue to your account."
      )

      window.setTimeout(() => {
        router.replace(redirectPath || getRoleDestination(role))
      }, 900)
    } catch (error) {
      console.error("Authentication request failed:", error)

      setErrorMessage(
        error instanceof Error
          ? error.message
          : "We couldn't complete that request. Please try again."
      )
    } finally {
      setBusy(false)
    }
  }

  const title = isSignIn
    ? "Welcome back"
    : isSignUp
      ? "Create your account"
      : isForgotPassword
        ? "Reset your password"
        : "Choose a new password"

  const description = isSignIn
    ? "Sign in to pick up where your Zanzibar journey left off."
    : isSignUp
      ? "One account for stays, island experiences and everything in between."
      : isForgotPassword
        ? "Enter your account email and we'll send you a secure reset link."
        : "Choose a strong new password for your Oceanora account."

  const signInHref = `/sign-in${
    redirectPath ? `?redirect=${encodeURIComponent(redirectPath)}` : ""
  }`

  const signUpHref = `/sign-up${
    redirectPath ? `?redirect=${encodeURIComponent(redirectPath)}` : ""
  }`

  return (
    <main className="flex flex-1 items-center justify-center bg-[#f3f7fa] px-3 py-8 sm:px-6 sm:py-12">
      <section className="grid w-full max-w-6xl overflow-hidden rounded-[28px] border border-white bg-white shadow-2xl shadow-slate-900/10 md:min-h-[690px] md:grid-cols-[0.92fr_1.08fr]">

        {/* Oceanora brand panel */}
        <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#062b43] p-9 text-white md:flex lg:p-12">
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle at 15% 15%, #38bdf8 0, transparent 35%), radial-gradient(circle at 90% 85%, #0e7490 0, transparent 40%)",
            }}
          />

          <div className="pointer-events-none absolute -bottom-12 -left-20 h-72 w-72 rounded-full border border-cyan-300/20" />
          <div className="pointer-events-none absolute -bottom-20 -left-10 h-64 w-64 rounded-full border border-cyan-300/20" />
          <div className="pointer-events-none absolute -right-24 top-1/3 h-80 w-80 rounded-full border border-cyan-300/10" />

          <div className="relative z-10">
            <OceanoraLogo light />
          </div>

          <div className="relative z-10 max-w-md py-12">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-white/5 px-3 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-100">
              <Compass className="h-3.5 w-3.5" />
              Your island, your pace
            </div>

            <h1 className="text-4xl font-extrabold leading-[1.15] tracking-tight lg:text-[46px]">
              A better way to
              <span className="block text-cyan-300">discover Zanzibar.</span>
            </h1>

            <p className="mt-5 max-w-sm text-sm leading-7 text-slate-300">
              Discover beautiful places, plan your island experiences and keep
              your travel details together with Oceanora.
            </p>

            <div className="mt-9 space-y-4">
              {[
                { icon: MapPin, text: "Handpicked places to stay" },
                { icon: Waves, text: "Island tours and experiences" },
                { icon: Compass, text: "Car rentals and bungalows" },
              ].map((item) => {
                const Icon = item.icon

                return (
                  <div
                    key={item.text}
                    className="flex items-center gap-3 text-sm text-slate-200"
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-200/15 bg-white/5 text-cyan-300">
                      <Icon className="h-4 w-4" />
                    </span>
                    {item.text}
                  </div>
                )
              })}
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between border-t border-white/10 pt-5">
            <p className="text-xs text-slate-400">
              Oceanora · Zanzibar, Tanzania
            </p>
            <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Your journey starts here
            </span>
          </div>
        </aside>

        {/* Authentication panel */}
        <div className="flex flex-col justify-center px-5 py-7 sm:px-10 sm:py-10 lg:px-14">
          <div className="mb-9 md:hidden">
            <OceanoraLogo />
          </div>

          <header>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-cyan-800">
              Oceanora account
            </p>

            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-[34px]">
              {title}
            </h2>

            <p className="mt-3 max-w-md text-sm leading-6 text-slate-500">
              {description}
            </p>
          </header>

          {errorMessage && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-6 text-red-800"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-900"
            >
              {successMessage}
            </div>
          )}

          {!successMessage || isResetPassword ? (
            <form onSubmit={handleSubmit} className="mt-7 space-y-5">
              {isSignUp && (
                <>
                  <label className="block text-sm font-semibold text-slate-800">
                    Full name
                    <input
                      className={fieldClassName}
                      type="text"
                      autoComplete="name"
                      placeholder="Enter your full name"
                      value={fullName}
                      onChange={(event) => setFullName(event.target.value)}
                      required
                    />
                  </label>

                  <label className="block text-sm font-semibold text-slate-800">
                    Phone number{" "}
                    <span className="font-normal text-slate-400">
                      (optional)
                    </span>
                    <input
                      className={fieldClassName}
                      type="tel"
                      autoComplete="tel"
                      placeholder="+255 ..."
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                    />
                  </label>
                </>
              )}

              {!isResetPassword && (
                <label className="block text-sm font-semibold text-slate-800">
                  Email address
                  <input
                    className={fieldClassName}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </label>
              )}

              {needsPassword && (
                <label className="block text-sm font-semibold text-slate-800">
                  {isResetPassword ? "New password" : "Password"}

                  <span className="relative mt-2 block">
                    <input
                      className={`${fieldClassName} mt-0 pr-12`}
                      type={showPassword ? "text" : "password"}
                      autoComplete={
                        isSignIn ? "current-password" : "new-password"
                      }
                      placeholder="Enter your password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      required
                      minLength={isSignIn ? undefined : 8}
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      className="absolute inset-y-0 right-3 inline-flex items-center text-slate-400 transition hover:text-cyan-800"
                    >
                      {showPassword ? (
                        <EyeOff className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Eye className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  </span>
                </label>
              )}

              {(isSignUp || isResetPassword) && (
                <>
                  <PasswordRequirements password={password} />

                  <label className="block text-sm font-semibold text-slate-800">
                    Confirm password

                    <span className="relative mt-2 block">
                      <input
                        className={`${fieldClassName} mt-0 pr-12`}
                        type={showConfirmPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Enter your password again"
                        value={confirmPassword}
                        onChange={(event) =>
                          setConfirmPassword(event.target.value)
                        }
                        required
                        minLength={8}
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setShowConfirmPassword((visible) => !visible)
                        }
                        aria-label={
                          showConfirmPassword
                            ? "Hide confirm password"
                            : "Show confirm password"
                        }
                        className="absolute inset-y-0 right-3 inline-flex items-center text-slate-400 transition hover:text-cyan-800"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-5 w-5" aria-hidden="true" />
                        ) : (
                          <Eye className="h-5 w-5" aria-hidden="true" />
                        )}
                      </button>
                    </span>

                    {confirmPassword.length > 0 && (
                      <span
                        className={`mt-2 block text-xs font-medium ${
                          passwordsMatch
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        {passwordsMatch
                          ? "Passwords match"
                          : "Passwords do not match"}
                      </span>
                    )}
                  </label>
                </>
              )}

              {isSignIn && (
                <div className="-mt-2 text-right">
                  <Link
                    href={`/forgot-password${
                      redirectPath
                        ? `?redirect=${encodeURIComponent(redirectPath)}`
                        : ""
                    }`}
                    className="text-sm font-semibold text-cyan-800 hover:underline"
                  >
                    Forgot password?
                  </Link>
                </div>
              )}

              <button
                type="submit"
                disabled={
                  busy ||
                  (authLoading && (isSignIn || isSignUp)) ||
                  ((isSignUp || isResetPassword) &&
                    (!passwordRequirementsMet || !passwordsMatch))
                }
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#073b59] px-5 py-4 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-[#052d45] focus:outline-none focus:ring-4 focus:ring-cyan-800/20 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy && (
                  <LoaderCircle
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                  />
                )}

                {busy
                  ? "Please wait..."
                  : isSignIn
                    ? "Sign in to Oceanora"
                    : isSignUp
                      ? "Create account"
                      : isForgotPassword
                        ? "Send reset link"
                        : "Update password"}
              </button>
            </form>
          ) : null}

          <footer className="mt-8 border-t border-slate-100 pt-6 text-center text-sm text-slate-500">
            {isSignIn ? (
              <>
                New to Oceanora?{" "}
                <Link
                  href={signUpHref}
                  className="font-bold text-cyan-800 hover:underline"
                >
                  Create an account
                </Link>
              </>
            ) : isSignUp ? (
              <>
                Already have an account?{" "}
                <Link
                  href={signInHref}
                  className="font-bold text-cyan-800 hover:underline"
                >
                  Sign in
                </Link>
              </>
            ) : (
              <Link
                href={signInHref}
                className="font-bold text-cyan-800 hover:underline"
              >
                Back to sign in
              </Link>
            )}
          </footer>

          <p className="mt-6 text-center text-[11px] text-slate-400">
            Oceanora · Zanzibar, Tanzania
          </p>
        </div>
      </section>
    </main>
  )
}
