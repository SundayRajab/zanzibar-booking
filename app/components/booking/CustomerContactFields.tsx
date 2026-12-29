"use client"

import { useState } from "react"
import Link from "next/link"
import type { User } from "@supabase/supabase-js"

type Props = {
  user: User | null
  loading: boolean
  name: string
  email: string
  phone: string
  signInHref: string
  signUpHref: string
  onNameChange: (value: string) => void
  onEmailChange: (value: string) => void
  onPhoneChange: (value: string) => void
}

const inputClassName = "mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm text-zinc-900 outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15"

export default function CustomerContactFields({
  user,
  loading,
  name,
  email,
  phone,
  signInHref,
  signUpHref,
  onNameChange,
  onEmailChange,
  onPhoneChange,
}: Props) {
  const [editing, setEditing] = useState(false)
  const hasCompleteProfile = Boolean(name.trim() && email.trim() && phone.trim())

  if (loading) {
    return <div aria-label="Loading customer details" className="mt-3 h-16 animate-pulse rounded-lg bg-zinc-100" />
  }

  if (user && hasCompleteProfile && !editing) {
    return (
      <div className="mt-3 rounded-lg border border-blue-100 bg-blue-50/70 p-3">
        <dl className="space-y-1.5 text-sm text-zinc-700">
          <div><dt className="sr-only">Name</dt><dd className="font-semibold text-zinc-900">{name}</dd></div>
          <div><dt className="sr-only">Email</dt><dd>{email}</dd></div>
          <div><dt className="sr-only">Phone</dt><dd>{phone}</dd></div>
        </dl>
        <button type="button" onClick={() => setEditing(true)} className="mt-3 text-xs font-semibold text-blue-800 underline underline-offset-4">Edit contact details</button>
      </div>
    )
  }

  return (
    <div className="mt-3 space-y-3">
      {user ? (
        <p className="text-xs leading-5 text-zinc-600">
          {hasCompleteProfile ? "Update your contact details for this booking." : "We’ll use your saved details and ask only for what’s missing."}
        </p>
      ) : (
        <p className="text-xs leading-5 text-zinc-600">
          Have an Oceanora account? <Link href={signInHref} className="font-semibold text-blue-800 underline underline-offset-2">Sign in</Link>
          {" "}or <Link href={signUpHref} className="font-semibold text-blue-800 underline underline-offset-2">create one</Link>. You can also continue as a guest.
        </p>
      )}
      {(!user || editing || !name.trim()) && (
        <label className="block text-xs font-semibold text-zinc-700">
          Full name
          <input className={inputClassName} type="text" autoComplete="name" value={name} onChange={(event) => onNameChange(event.target.value)} required />
        </label>
      )}
      {(!user || editing || !email.trim()) && (
        <label className="block text-xs font-semibold text-zinc-700">
          Email address
          <input className={inputClassName} type="email" autoComplete="email" value={email} onChange={(event) => onEmailChange(event.target.value)} required />
        </label>
      )}
      {(!user || editing || !phone.trim()) && (
        <label className="block text-xs font-semibold text-zinc-700">
          Phone number
          <input className={inputClassName} type="tel" autoComplete="tel" value={phone} onChange={(event) => onPhoneChange(event.target.value)} required />
        </label>
      )}
      {editing && <button type="button" onClick={() => setEditing(false)} className="text-xs font-semibold text-zinc-600 underline underline-offset-4">Use saved details</button>}
    </div>
  )
}
