import type { Metadata } from "next"
import type { ReactNode } from "react"

export const metadata: Metadata = {
  title: "Hotel details and booking | Oceanora",
  description: "Explore published hotel photographs, property details, nightly rates and booking options in Zanzibar.",
}

export default function ListingDetailLayout({ children }: { children: ReactNode }) {
  return children
}
