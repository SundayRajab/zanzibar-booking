
"use client"

import { useCallback, useEffect, useState } from "react"
import { useAuth } from "@/app/lib/AuthContext"

type UserRole = "user" | "provider" | "admin"

type Profile = {
  id: string
  email: string
  full_name: string
  role: UserRole
  created_at: string
  phone: string | null
  country: string | null
  avatar_url: string | null
  has_profile: boolean
  email_confirmed: boolean
  last_sign_in_at: string | null
}

const PAGE_SIZE = 20

export default function AdminUsersPage() {
  const { user, loading: authLoading, session } = useAuth()

  const [users, setUsers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [search, setSearch] = useState("")
  const [roleFilter, setRoleFilter] = useState("all")
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState<number | null>(null)
  const [hasMore, setHasMore] = useState(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [newRole, setNewRole] = useState<UserRole>("user")

  const apiRequest = useCallback(async (
    url: string,
    options: RequestInit = {}
  ) => {
    if (!session?.access_token) {
      throw new Error("Your session has expired. Please sign in again.")
    }

    const response = await fetch(url, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
        ...options.headers,
      },
      cache: "no-store",
    })

    const data = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(data.error || "Request failed.")
    }

    return data
  }, [session])

  const fetchUsers = useCallback(async () => {
    if (!session?.access_token) return

    setLoading(true)
    setError("")

    try {
      const data = await apiRequest(
        `/api/admin/users?page=${page}&limit=${PAGE_SIZE}`
      )

      setUsers(data.users || [])
      setTotal(data.metadata?.total ?? null)
      setHasMore(Boolean(data.metadata?.hasMore))
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load users.")
    } finally {
      setLoading(false)
    }
  }, [apiRequest, page, session])

  useEffect(() => {
    if (!authLoading && session?.access_token) {
      void fetchUsers()
    } else if (!authLoading && !user) {
      setLoading(false)
    }
  }, [authLoading, session, user, fetchUsers])

  const handleCreateUser = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setActionLoading(true)
    setError("")
    setSuccess("")

    try {
      await apiRequest("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          role: newRole,
        }),
      })

      setSuccess("User account created successfully.")
      setIsModalOpen(false)
      setEmail("")
      setPassword("")
      setFullName("")
      setNewRole("user")
      setPage(1)
      await fetchUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create user.")
    } finally {
      setActionLoading(false)
    }
  }

  const handleUpdateRole = async (id: string, role: UserRole) => {
    if (id === user?.id && role !== "admin") {
      setError("You cannot remove your own admin privileges.")
      return
    }

    setActionLoading(true)
    setError("")
    setSuccess("")

    try {
      await apiRequest("/api/admin/users", {
        method: "PATCH",
        body: JSON.stringify({
          targetUserId: id,
          action: "update_role",
          role,
        }),
      })

      setSuccess("User role updated.")
      await fetchUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update role.")
    } finally {
      setActionLoading(false)
    }
  }

  const handleDeleteUser = async (target: Profile) => {
    if (target.id === user?.id) {
      setError("You cannot delete your own account.")
      return
    }

    const confirmed = window.confirm(
      `Permanently delete ${target.full_name || target.email || "this user"}? This action cannot be undone.`
    )

    if (!confirmed) return

    setActionLoading(true)
    setError("")
    setSuccess("")

    try {
      await apiRequest(
        `/api/admin/users?id=${encodeURIComponent(target.id)}`,
        { method: "DELETE" }
      )

      setSuccess("User deleted.")
      await fetchUsers()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete user.")
    } finally {
      setActionLoading(false)
    }
  }

  const filteredUsers = users.filter((item) => {
    const term = search.trim().toLowerCase()

    const matchesSearch =
      !term ||
      item.full_name?.toLowerCase().includes(term) ||
      item.email?.toLowerCase().includes(term) ||
      item.phone?.toLowerCase().includes(term)

    const matchesRole =
      roleFilter === "all" || item.role === roleFilter

    return matchesSearch && matchesRole
  })

  const adminCount = users.filter((item) => item.role === "admin").length
  const providerCount = users.filter((item) => item.role === "provider").length

  if (authLoading || loading && users.length === 0) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-9 w-64 rounded-lg bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-28 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
        <div className="h-72 rounded-2xl bg-zinc-200 dark:bg-zinc-800" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 p-8 text-center">
        <h2 className="font-bold text-lg">Authentication required</h2>
        <p className="text-sm text-zinc-500 mt-2">
          Please sign in to access user management.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 text-zinc-900 dark:text-zinc-100">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">
            Oceanora Administration
          </p>
          <h1 className="text-3xl font-black tracking-tight mt-1">
            User Management
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            Manage customer accounts, platform staff and administrators.
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-5 py-3 font-bold text-sm transition-colors"
        >
          + Create User
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-900 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-900 p-4 text-sm text-emerald-700 dark:text-emerald-300">
          {success}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Accounts on this page
          </p>
          <p className="text-3xl font-black mt-2">{users.length}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {total === null ? "Total unavailable" : `${total} accounts overall`}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Administrators on this page
          </p>
          <p className="text-3xl font-black mt-2">{adminCount}</p>
          <p className="text-xs text-zinc-500 mt-1">Admin access</p>
        </div>

        <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Staff on this page
          </p>
          <p className="text-3xl font-black mt-2">{providerCount}</p>
          <p className="text-xs text-zinc-500 mt-1">Provider accounts</p>
        </div>
      </div>

      <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div>
            <h2 className="font-bold">Platform accounts</h2>
            <p className="text-xs text-zinc-500 mt-1">
              Customer, staff and administrator directory
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email or phone..."
              className="w-full sm:w-64 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
            />

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-3 py-2.5 text-sm"
            >
              <option value="all">All roles</option>
              <option value="admin">Administrators</option>
              <option value="provider">Staff / Providers</option>
              <option value="user">Customers</option>
            </select>

            <button
              onClick={() => void fetchUsers()}
              disabled={loading}
              className="rounded-xl border border-zinc-200 dark:border-zinc-700 px-4 py-2 text-sm font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-zinc-50 dark:bg-zinc-950">
              <tr className="text-[11px] uppercase tracking-wider text-zinc-500">
                <th className="px-5 py-4 font-bold">User</th>
                <th className="px-5 py-4 font-bold">Role</th>
                <th className="px-5 py-4 font-bold">Account</th>
                <th className="px-5 py-4 font-bold">Joined</th>
                <th className="px-5 py-4 font-bold text-right">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {filteredUsers.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3 min-w-56">
                      <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold shrink-0">
                        {(item.full_name || item.email || "?").charAt(0).toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold truncate">
                          {item.full_name || "Name not provided"}
                          {item.id === user.id && (
                            <span className="ml-2 text-[10px] text-blue-600">
                              YOU
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-zinc-500 truncate">
                          {item.email || "No email"}
                        </p>
                        {item.phone && (
                          <p className="text-xs text-zinc-500 mt-1">
                            {item.phone}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>

                  <td className="px-5 py-4">
                    <select
                      value={item.role}
                      disabled={actionLoading || item.id === user.id}
                      onChange={(e) =>
                        void handleUpdateRole(item.id, e.target.value as UserRole)
                      }
                      className={`rounded-lg border px-3 py-2 text-xs font-bold outline-none disabled:opacity-60 ${
                        item.role === "admin"
                          ? "border-purple-200 bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 dark:border-purple-900"
                          : item.role === "provider"
                          ? "border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-900"
                          : "border-zinc-200 bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700"
                      }`}
                    >
                      <option value="user">Customer</option>
                      <option value="provider">Staff / Provider</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>

                  <td className="px-5 py-4">
                    <div className="space-y-1">
                      <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        item.email_confirmed
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                          : "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300"
                      }`}>
                        {item.email_confirmed ? "Email verified" : "Unverified"}
                      </span>
                      {!item.has_profile && (
                        <p className="text-[10px] font-semibold text-amber-600">
                          Profile missing
                        </p>
                      )}
                    </div>
                  </td>

                  <td className="px-5 py-4 text-xs text-zinc-500 whitespace-nowrap">
                    {item.created_at
                      ? new Date(item.created_at).toLocaleDateString()
                      : "—"}
                  </td>

                  <td className="px-5 py-4 text-right">
                    <button
                      onClick={() => void handleDeleteUser(item)}
                      disabled={actionLoading || item.id === user.id}
                      className="rounded-lg px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}

              {filteredUsers.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center">
                    <p className="font-semibold text-sm">No matching accounts</p>
                    <p className="text-xs text-zinc-500 mt-1">
                      Try another search or role filter.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-zinc-200 dark:border-zinc-800 px-5 py-4 flex items-center justify-between">
          <p className="text-xs text-zinc-500">
            Page {page}{total !== null ? ` · ${total} total accounts` : ""}
          </p>
          <div className="flex gap-2">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs font-semibold disabled:opacity-40"
            >
              Previous
            </button>
            <button
              disabled={!hasMore || loading}
              onClick={() => setPage((current) => current + 1)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-2 text-xs font-semibold disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 mb-6">
              <div>
                <h2 className="text-xl font-black">Create platform user</h2>
                <p className="text-xs text-zinc-500 mt-1">
                  Create an authenticated account and profile.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-4">
              <div>
                <label className="block text-xs font-bold mb-2">Full name</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Full name"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-2">Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="name@example.com"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-2">
                  Temporary password
                </label>
                <input
                  required
                  type="password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="At least 8 characters"
                />
              </div>

              <div>
                <label className="block text-xs font-bold mb-2">Account role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 px-4 py-3 text-sm"
                >
                  <option value="user">Customer</option>
                  <option value="provider">Staff / Provider</option>
                  <option value="admin">Administrator</option>
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 rounded-xl border border-zinc-200 dark:border-zinc-700 py-3 text-sm font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="flex-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-3 text-sm font-bold disabled:opacity-50"
                >
                  {actionLoading ? "Creating..." : "Create account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
