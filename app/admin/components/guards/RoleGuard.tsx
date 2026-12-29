
"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useAuth } from "@/app/lib/AuthContext";
import { Loader2, ShieldAlert } from "lucide-react";

type RoleGuardProps = {
  children: React.ReactNode;
  allowedRoles: ("admin" | "provider" | "user")[];
  redirectTo?: string;
};

export default function RoleGuard({
  children,
  allowedRoles,
  redirectTo = "/sign-in",
}: RoleGuardProps) {
  const { role, loading, user, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const isAuthorized = Boolean(
    user && role && allowedRoles.includes(role)
  );

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace(
        `${redirectTo}?redirect=${encodeURIComponent(pathname)}`
      );
      return;
    }

    if (role && !allowedRoles.includes(role)) {
      if (role === "admin") router.replace("/admin");
      else if (role === "provider") router.replace("/dashboard/provider");
      else router.replace("/dashboard");
    }
  }, [loading, user, role, allowedRoles, router, pathname, redirectTo]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white dark:bg-[#0a0a0a]">
        <Loader2 className="animate-spin text-zinc-500" size={32} />
      </div>
    );
  }

  if (!user) return null;

  if (!role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f7f4] p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#e7e1d8] bg-white p-8 text-center shadow-sm">
          <ShieldAlert className="mx-auto mb-4 text-amber-600" size={40} />
          <h1 className="text-xl font-semibold text-[#173247]">
            Access Restricted
          </h1>
          <p className="mt-3 text-sm leading-6 text-zinc-600">
            Your account role could not be verified. Please sign out and sign in
            again. If the problem continues, contact support.
          </p>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.replace("/sign-in");
            }}
            className="mt-6 w-full rounded-xl bg-[#173247] px-4 py-3 font-medium text-white hover:bg-[#24465d]"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!isAuthorized) return null;

  return <>{children}</>;
}
