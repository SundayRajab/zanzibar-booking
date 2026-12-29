
import React from "react";

type RoleBadgeProps = {
  role: string;
};

export default function RoleBadge({ role }: RoleBadgeProps) {
  const normalizedRole = (role || "unknown").toLowerCase();

  const styles: Record<string, string> = {
    admin:
      "bg-[#172b3a] text-white border-[#172b3a]",
    provider:
      "bg-[#eaf2f7] text-[#24536d] border-[#cbdce7]",
    user:
      "bg-[#f5f1e8] text-[#796743] border-[#e7dcc5]",
    unknown:
      "bg-zinc-100 text-zinc-600 border-zinc-200",
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold capitalize tracking-wide ${
        styles[normalizedRole] || styles.unknown
      }`}
    >
      {normalizedRole.replaceAll("_", " ")}
    </span>
  );
}
