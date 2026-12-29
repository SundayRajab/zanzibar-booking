import Link from "next/link";
import { ArrowRight } from "lucide-react";
import ListingImage from "@/app/components/ListingImage";

const imagery = {
  hero: "https://images.unsplash.com/photo-1590523277543-a94d2e4eb00b?auto=format&fit=crop&w=2200&q=85",
  introduction: "https://images.unsplash.com/photo-1519046904884-53103b34b206?auto=format&fit=crop&w=1400&q=85",
  hotels: "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1400&q=85",
  experiences: "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1400&q=85",
  cars: "https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1600&q=85",
  bungalows: "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=2000&q=85",
  destination: "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=2200&q=85",
};

export default function AboutPage() {
  return (
    <div className="bg-white font-sans text-zinc-900 dark:bg-[#0a0a0a] dark:text-white">
      <section className="relative isolate flex min-h-[72svh] items-end overflow-hidden bg-blue-950 text-white sm:min-h-[78svh]">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <ListingImage images={[imagery.hero]} title="Zanzibar shoreline" className="h-full w-full" />
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/40 to-black/10" />
        <div className="mx-auto w-full max-w-7xl px-5 pb-16 pt-28 sm:px-8 sm:pb-24 md:pb-28">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-cyan-200 sm:text-sm">About Oceanora</p>
          <h1 className="mt-5 max-w-4xl text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-6xl lg:text-7xl">
            A Better Way to Discover Zanzibar.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-7 text-zinc-100 sm:text-lg sm:leading-8">
            Find places to stay, island experiences and ways to get around—then compare the details and make a booking request in one place.
          </p>
          <Link
            href="/#featured-listings"
            className="mt-8 inline-flex min-h-12 items-center gap-2 rounded-full bg-blue-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-blue-900"
          >
            Explore Zanzibar <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16 lg:py-28">
        <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100 dark:bg-zinc-900 sm:aspect-[5/4]">
          <ListingImage
            images={[imagery.introduction]}
            title="A view along the Zanzibar coast"
            className="h-full w-full"
          />
        </div>
        <div className="max-w-xl lg:py-8">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-800 dark:text-cyan-300">A considered way to explore</p>
          <h2 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
            Start with the island. Find what feels like your trip.
          </h2>
          <p className="mt-6 text-base leading-7 text-zinc-600 dark:text-zinc-300">
            Oceanora brings Zanzibar stays, tours and car rentals together, with bungalows among the places to stay. Explore what is listed, review the details available and compare options at your own pace.
          </p>
          <p className="mt-4 text-base leading-7 text-zinc-600 dark:text-zinc-300">
            From a place to land after a day out to a way to see more of the island, the experience begins with the information shared for each listing.
          </p>
          <Link href="/hotels" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-blue-800 underline decoration-blue-300 underline-offset-4 transition hover:text-blue-950 dark:text-cyan-300 dark:decoration-cyan-700 dark:hover:text-cyan-100">
            Browse places to stay <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section aria-labelledby="experience-title" className="bg-zinc-50 dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-5 pb-5 pt-16 sm:px-8 sm:pt-24 lg:pt-28">
          <div className="max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-800 dark:text-cyan-300">The Oceanora experience</p>
            <h2 id="experience-title" className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">
              Four ways into the island.
            </h2>
            <p className="mt-4 text-base leading-7 text-zinc-600 dark:text-zinc-400">
              Explore different parts of a Zanzibar stay, all in one place.
            </p>
          </div>
        </div>

        <article className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16">
          <div className="group relative aspect-[4/3] overflow-hidden bg-zinc-200 dark:bg-zinc-800">
            <ListingImage images={[imagery.hotels]} title="A hotel with a tropical pool" className="h-full w-full transition-transform duration-700 group-hover:scale-[1.03]" />
          </div>
          <div className="max-w-lg">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">01 / Places to stay</p>
            <h3 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">Exceptional Places to Stay.</h3>
            <p className="mt-5 leading-7 text-zinc-600 dark:text-zinc-300">
              Browse hotels across Zanzibar and review the published location, amenities and rates before sending a request.
            </p>
            <Link href="/hotels" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-blue-800 transition hover:text-blue-950 dark:text-cyan-300 dark:hover:text-cyan-100">
              Explore hotels <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </article>

        <article className="bg-white dark:bg-[#0a0a0a]">
          <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:items-center lg:gap-16">
            <div className="order-2 group relative aspect-[4/3] overflow-hidden bg-zinc-200 dark:bg-zinc-800 lg:order-1">
              <ListingImage images={[imagery.experiences]} title="A boat on the water near Zanzibar" className="h-full w-full transition-transform duration-700 group-hover:scale-[1.03]" />
            </div>
            <div className="order-1 max-w-lg lg:order-2 lg:justify-self-end">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">02 / Out on the island</p>
              <h3 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">Discover Island Experiences.</h3>
              <p className="mt-5 leading-7 text-zinc-600 dark:text-zinc-300">
                Find tours and experiences with the information provided for each listing, then choose what fits the day you have in mind.
              </p>
              <Link href="/tours" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-blue-800 transition hover:text-blue-950 dark:text-cyan-300 dark:hover:text-cyan-100">
                Browse tours &amp; experiences <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </article>

        <article className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-12 lg:items-center lg:gap-12">
          <div className="group relative aspect-[16/10] overflow-hidden bg-zinc-200 dark:bg-zinc-800 lg:col-span-7">
            <ListingImage images={[imagery.cars]} title="A car ready for an island journey" className="h-full w-full transition-transform duration-700 group-hover:scale-[1.03]" />
          </div>
          <div className="max-w-lg lg:col-span-5 lg:pl-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-zinc-500 dark:text-zinc-400">03 / Set your own pace</p>
            <h3 className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">Travel at Your Own Pace.</h3>
            <p className="mt-5 leading-7 text-zinc-600 dark:text-zinc-300">
              Compare available car rentals, vehicle details and daily rates. Choose preferred dates and send a rental request.
            </p>
            <Link href="/cars" className="mt-7 inline-flex items-center gap-2 text-sm font-bold text-blue-800 transition hover:text-blue-950 dark:text-cyan-300 dark:hover:text-cyan-100">
              Explore car rentals <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </article>

        <article className="mx-auto max-w-7xl px-5 pb-16 sm:px-8 sm:pb-24">
          <div className="group relative min-h-[420px] overflow-hidden bg-blue-950 sm:min-h-[500px]">
            <ListingImage images={[imagery.bungalows]} title="A quiet bungalow retreat in Zanzibar" className="absolute inset-0 h-full w-full transition-transform duration-700 group-hover:scale-[1.02]" />
            <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/40 to-black/5" />
            <div className="relative flex min-h-[420px] max-w-2xl flex-col justify-end px-6 py-10 text-white sm:min-h-[500px] sm:px-12 sm:py-14">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-200">04 / A slower kind of stay</p>
              <h3 className="mt-4 max-w-xl text-3xl font-extrabold tracking-tight sm:text-5xl">Private Island Retreats.</h3>
              <p className="mt-4 max-w-lg leading-7 text-zinc-100">
                Explore Zanzibar bungalows and compare the facilities, locations and nightly prices shared on each listing.
              </p>
              <Link href="/bungalows" className="mt-7 inline-flex min-h-11 w-fit items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-blue-950 transition hover:bg-cyan-100">
                Discover bungalows <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </article>
      </section>

      <section aria-labelledby="how-title" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24 lg:py-28">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-800 dark:text-cyan-300">A clear journey</p>
          <h2 id="how-title" className="mt-4 text-3xl font-extrabold tracking-tight text-zinc-950 dark:text-white sm:text-4xl">How it works.</h2>
          <p className="mt-4 leading-7 text-zinc-600 dark:text-zinc-400">
            From first look to verified payment, each step keeps the booking process clear.
          </p>
        </div>

        <ol className="mt-12 grid gap-0 md:grid-cols-5 md:border-t md:border-zinc-300 dark:md:border-zinc-700">
          {[
            { title: "Explore", description: "Browse stays, tours, car rentals and bungalows." },
            { title: "Compare", description: "Review the listing details and prices provided." },
            { title: "Request", description: "Choose your dates and options, then send a request." },
            { title: "Confirmation", description: "Availability and booking status are subject to confirmation." },
            { title: "Payment verification", description: "Payment is complete only after provider verification." },
          ].map((step, index) => (
            <li key={step.title} className="relative border-l border-zinc-300 py-2 pl-5 md:border-l-0 md:border-t-0 md:pl-0 md:pr-5 md:pt-6 dark:border-zinc-700">
              <span className="absolute -left-[5px] top-3 h-2.5 w-2.5 rounded-full bg-blue-800 md:left-0 md:top-[-6px] dark:bg-cyan-300" />
              <span className="text-xs font-bold tracking-[0.14em] text-blue-800 dark:text-cyan-300">0{index + 1}</span>
              <h3 className="mt-2 text-lg font-bold text-zinc-950 dark:text-white">{step.title}</h3>
              <p className="mt-2 pb-5 text-sm leading-6 text-zinc-600 dark:text-zinc-400 md:pb-0">{step.description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="commitment-title" className="bg-blue-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20 lg:py-24">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">Our commitment</p>
            <h2 id="commitment-title" className="mt-4 max-w-md text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
              Clear information. Thoughtful travel.
            </h2>
            <p className="mt-5 max-w-md leading-7 text-blue-100">
              We make it easier to explore the details available and understand what happens when you send a booking request.
            </p>
          </div>
          <div className="divide-y divide-white/20 border-y border-white/20">
            {[
              {
                title: "Information to compare",
                description: "Review the listing details and prices provided before choosing what to request.",
              },
              {
                title: "Booking status, clearly stated",
                description: "Availability and booking status are subject to confirmation.",
              },
              {
                title: "Payment verification",
                description: "A payment is considered complete only after it has been verified with the payment provider.",
              },
            ].map((item, index) => (
              <div key={item.title} className="grid gap-2 py-5 sm:grid-cols-[48px_1fr] sm:gap-4 sm:py-6">
                <span className="text-xs font-bold tracking-[0.14em] text-cyan-200">0{index + 1}</span>
                <div>
                  <h3 className="font-bold">{item.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-blue-100">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="relative isolate flex min-h-[420px] items-center overflow-hidden bg-blue-950 text-white sm:min-h-[520px]">
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <ListingImage images={[imagery.destination]} title="Ocean waves along a tropical shoreline" className="h-full w-full" />
        </div>
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-black/70 via-black/35 to-black/10" />
        <div className="mx-auto w-full max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">Your Zanzibar, your way</p>
          <h2 className="mt-4 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Find your way to the island.
          </h2>
          <p className="mt-4 max-w-xl leading-7 text-zinc-100">
            Start exploring stays, island experiences, car rentals and bungalows.
          </p>
          <Link
            href="/#featured-listings"
            className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-blue-700 px-6 py-3 text-sm font-bold text-white transition hover:bg-blue-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-blue-900"
          >
            Explore Zanzibar <ArrowRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
