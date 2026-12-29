
import { MessageCircle, Mail, Headphones, ArrowUpRight } from "lucide-react"
import WhatsAppLink from "../components/WhatsAppLink"

const supportEmail = "rtechinvestment@gmail.com"

export default function ContactUs() {
  return (
    <main className="min-h-screen bg-white text-zinc-900">
      <section className="border-b border-blue-950 bg-gradient-to-br from-blue-950 via-blue-900 to-cyan-800 text-white">
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20 lg:px-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-cyan-200">
            Oceanora support
          </p>
          <h1 className="mt-4 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">
            How can we help?
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-white/80 sm:text-lg">
            Have a question about a hotel, tour, car rental or an existing
            booking? Contact our support team and we will be happy to assist.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16 lg:px-10">
        <div className="mb-8">
          <p className="text-sm font-semibold text-blue-800">Get in touch</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Contact our team
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-zinc-600 sm:text-base">
            Choose your preferred contact method. We can help with booking
            questions, property information and general enquiries.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <article className="group rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:border-green-200 hover:shadow-lg sm:p-9">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-green-50 text-green-700">
              <MessageCircle aria-hidden="true" className="h-7 w-7" />
            </div>
            <h3 className="mt-6 text-xl font-bold text-zinc-950">WhatsApp</h3>
            <p className="mt-3 text-sm leading-7 text-zinc-600">
              Message us directly for booking assistance, questions about
              listings or general support.
            </p>
            <p className="mt-4 text-sm font-semibold text-zinc-900">
              +255 674 020 254
            </p>
            <WhatsAppLink
              message="Hello Oceanora, I need help with a Zanzibar booking."
              className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl bg-green-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-green-800 focus:outline-none focus:ring-2 focus:ring-green-600 focus:ring-offset-2"
            >
              Chat on WhatsApp
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </WhatsAppLink>
          </article>

          <article className="group rounded-2xl border border-zinc-200 bg-white p-7 shadow-sm transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg sm:p-9">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-800">
              <Mail aria-hidden="true" className="h-7 w-7" />
            </div>
            <h3 className="mt-6 text-xl font-bold text-zinc-950">Email support</h3>
            <p className="mt-3 text-sm leading-7 text-zinc-600">
              Send us an email for general enquiries, booking assistance or
              other support requests.
            </p>
            <p className="mt-4 break-all text-sm font-semibold text-zinc-900">
              {supportEmail}
            </p>
            <a
              href={`mailto:${supportEmail}?subject=${encodeURIComponent("Oceanora Support Enquiry")}`}
              className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-700 focus:ring-offset-2"
            >
              Email our team
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </a>
          </article>
        </div>

        <div className="mt-8 flex items-start gap-4 rounded-2xl border border-blue-100 bg-blue-50/70 p-6">
          <Headphones className="mt-0.5 h-6 w-6 shrink-0 text-blue-800" />
          <div>
            <h3 className="font-bold text-zinc-950">Booking assistance</h3>
            <p className="mt-1 text-sm leading-6 text-zinc-700">
              If your question concerns an existing booking, include your
              booking reference when contacting us so we can assist more
              efficiently.
            </p>
          </div>
        </div>
      </section>
    </main>
  )
}
