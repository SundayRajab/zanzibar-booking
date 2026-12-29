export function getWhatsAppUrl(message?: string): string | null {
  const configuredNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '+255674020254'
  const phoneNumber = configuredNumber?.replace(/\D/g, '')
  if (!phoneNumber || phoneNumber.length < 8 || phoneNumber.length > 15) return null

  const url = new URL(`https://wa.me/${phoneNumber}`)
  if (message) url.searchParams.set('text', message)
  return url.toString()
}
