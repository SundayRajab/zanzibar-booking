import { MessageCircle } from 'lucide-react'
import { getWhatsAppUrl } from '../lib/whatsapp'

export default function WhatsAppFloatingButton() {
  const href = getWhatsAppUrl('Hello, I need help planning a Zanzibar trip.')
  if (!href) return null

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label="Contact us on WhatsApp"
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-green-600 px-4 py-3 font-semibold text-white shadow-xl transition hover:bg-green-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-700"
    >
      <MessageCircle aria-hidden="true" className="h-5 w-5" />
      <span className="hidden sm:inline">WhatsApp us</span>
    </a>
  )
}
