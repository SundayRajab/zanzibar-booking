import type { Metadata } from "next"
import ServiceDiscovery from "../components/ServiceDiscovery"

export const metadata: Metadata = {
  title: "Bungalows in Zanzibar | Oceanora",
  description: "Browse published bungalow stays, facilities and nightly prices in Zanzibar.",
}

export default function BungalowsPage() {
  return <ServiceDiscovery kind="bungalow" />
}
