import { createHmac, timingSafeEqual } from 'node:crypto'

const guestBookingAccessTtlSeconds = 7 * 24 * 60 * 60

export function bookingAccessCookieName(bookingId: string): string {
  return `booking_access_${bookingId.replaceAll('-', '')}`
}

export function createGuestBookingAccessToken(bookingId: string): string {
  const secret = process.env.BOOKING_ACCESS_SECRET
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error('Guest booking access is not configured.')
  }

  const expiresAt = Math.floor(Date.now() / 1000) + guestBookingAccessTtlSeconds
  const payload = `${bookingId}.${expiresAt}`
  const signature = createHmac('sha256', secret).update(payload).digest('base64url')
  return `${payload}.${signature}`
}

export function isValidGuestBookingAccessToken(token: string, bookingId: string): boolean {
  const secret = process.env.BOOKING_ACCESS_SECRET
  if (!secret || Buffer.byteLength(secret) < 32) return false

  const [tokenBookingId, expiresAtValue, signature, extra] = token.split('.')
  if (tokenBookingId !== bookingId || !expiresAtValue || !signature || extra !== undefined) return false

  const expiresAt = Number(expiresAtValue)
  if (!Number.isSafeInteger(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) return false

  const payload = `${tokenBookingId}.${expiresAtValue}`
  const expected = createHmac('sha256', secret).update(payload).digest()
  let actual: Buffer
  try {
    actual = Buffer.from(signature, 'base64url')
  } catch {
    return false
  }
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

export const guestBookingAccessTtl = guestBookingAccessTtlSeconds
