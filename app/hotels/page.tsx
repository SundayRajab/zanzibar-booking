import type { Metadata } from "next"
import HotelsDiscovery from "./HotelsDiscovery"

export const metadata: Metadata = {
  title: "Hotels in Zanzibar | Oceanora",
  description: "Explore hotels in Zanzibar, compare published property details and rates, and send a booking request.",
}

export default function HotelsPage() {
  return <HotelsDiscovery />
}
