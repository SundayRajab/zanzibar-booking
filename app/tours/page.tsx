import type { Metadata } from "next"
import ServiceDiscovery from "../components/ServiceDiscovery"

export const metadata: Metadata = {
  title: "Tours & Experiences in Zanzibar | Oceanora",
  description: "Explore published tours and island experiences in Zanzibar.",
}

export default function ToursPage() {
  return <ServiceDiscovery kind="tour" />
}
