"use client";

import { useState } from "react";
import WhatsAppLink from "../components/WhatsAppLink";

const faqCategories = [
  {
    id: "general",
    title: "General",
    questions: [
      {
        q: "What is Oceanora?",
        a: "Oceanora helps visitors browse published Zanzibar listings for stays, tours, experiences, and car rentals."
      },
      {
        q: "Do I need an account to book?",
        a: "You can browse listings without an account. Sign in to manage bookings connected to your account. Guest booking access depends on the platform configuration."
      }
    ]
  },
  {
    id: "bookings",
    title: "Bookings",
    questions: [
      {
        q: "How do I make a booking?",
        a: "Choose a hotel, tour, car rental, or bungalow, enter the requested dates and details, and submit the booking request. Availability must be checked and payment verified before a booking is confirmed."
      },
      {
        q: "Can I book for large groups?",
        a: "Guest limits vary by listing. Check the listing details before submitting a request. Contact support if you need help with a group booking."
      }
    ]
  },
  {
    id: "payments",
    title: "Payments",
    questions: [
      {
  q: "What payment methods do you accept?",
  a: "Oceanora processes online payments securely through Pesapal. Available payment methods depend on the supported options for your transaction."
},
{
  q: "When is my booking confirmed?",
  a: "Your booking is confirmed only after Oceanora verifies your payment with Pesapal. Returning from the payment page does not automatically confirm a booking."
}
    ]
  },
  {
    id: "cancellation",
    title: "Cancellation",
    questions: [
      {
        q: "How do I cancel a booking?",
        a: "You can cancel your booking through your user dashboard or by contacting us directly. Please check the specific cancellation policy for your booking first."
      },
      {
        q: "When will I receive my refund?",
        a: "Refunds are typically processed within 5-10 business days, depending on your bank and the cancellation terms of the service provider."
      }
    ]
  }
];

export default function HelpCenter() {
  const [activeCategory, setActiveCategory] = useState("general");

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 pt-24 pb-16 transition-colors">
      <div className="max-w-7xl mx-auto px-6">
        <header className="mb-16 text-center">
          <h1 className="text-4xl md:text-6xl font-extrabold text-zinc-900 dark:text-white tracking-tight mb-6">
            How can we <span className="text-blue-600 dark:text-cyan-400">help you?</span>
          </h1>
          <p className="text-lg text-zinc-600 dark:text-zinc-400 max-w-2xl mx-auto leading-relaxed">
            Find answers to common questions about our platform, bookings, and services. 
            If you need further assistance, our concierge is just a message away.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Categories Sidebar */}
          <div className="lg:col-span-3">
            <nav className="flex lg:flex-col gap-2 overflow-x-auto pb-4 lg:pb-0">
              {faqCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`px-6 py-3 rounded-2xl text-sm font-semibold whitespace-nowrap transition-all duration-200 text-left ${
                    activeCategory === cat.id
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-500/25"
                      : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800"
                  }`}
                >
                  {cat.title}
                </button>
              ))}
            </nav>
          </div>

          {/* FAQ Content */}
          <div className="lg:col-span-9">
            <div className="space-y-6">
              {faqCategories
                .find((cat) => cat.id === activeCategory)
                ?.questions.map((faq, index) => (
                  <div
                    key={index}
                    className="p-8 bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-sm hover:shadow-md transition-shadow duration-300"
                  >
                    <h3 className="text-xl font-bold text-zinc-900 dark:text-white mb-4">
                      {faq.q}
                    </h3>
                    <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {faq.a}
                    </p>
                  </div>
                ))}
            </div>

            {/* Support CTA */}
            <div className="mt-12 p-8 bg-gradient-to-br from-blue-600 to-cyan-500 rounded-3xl text-white shadow-xl shadow-blue-500/20">
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div>
                  <h3 className="text-2xl font-bold mb-2">Still have questions?</h3>
                  <p className="text-blue-50 leading-relaxed">
                    Can&apos;t find what you&apos;re looking for? Reach out to our dedicated support team.
                  </p>
                </div>
                <div className="flex flex-wrap gap-4">
                  <WhatsAppLink
                    message="Hello, I need help with a Zanzibar booking."
                    className="px-6 py-3 bg-white text-blue-600 font-bold rounded-2xl hover:bg-zinc-50 transition-colors"
                  >
                    WhatsApp Support
                  </WhatsAppLink>
                  {process.env.NEXT_PUBLIC_SUPPORT_EMAIL && (
                    <a
                      href={`mailto:${process.env.NEXT_PUBLIC_SUPPORT_EMAIL}`}
                      className="px-6 py-3 bg-blue-700/50 text-white font-bold rounded-2xl border border-white/20 hover:bg-blue-700/70 transition-colors"
                    >
                      Email Us
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
