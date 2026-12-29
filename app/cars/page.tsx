import type { Metadata } from "next"
import ServiceDiscovery from "../components/ServiceDiscovery"

export const metadata: Metadata = {
  title: "Car Rentals in Zanzibar | Oceanora",
  description: "Compare published rental vehicles, specifications and daily prices in Zanzibar.",
}

export default function CarsPage() {
  return <ServiceDiscovery kind="car" />
}
