
import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/app/lib/admin'
import {
  bookingAccessCookieName,
  createGuestBookingAccessToken,
  guestBookingAccessTtl,
} from '@/app/lib/booking-access'

type JsonRecord = Record<string, unknown>

type RoomOption = {
  name: string
  price: number
  guests: number | null
  currency: string | null
  rate_type: string | null
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const date = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value
    ? null
    : value
}

function dayDifference(startDate: string, endDate: string): number {
  return (
    Date.parse(`${endDate}T00:00:00.000Z`) -
    Date.parse(`${startDate}T00:00:00.000Z`)
  ) / 86_400_000
}

function toPositiveInteger(value: unknown): number | null {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof number === 'number' &&
    Number.isSafeInteger(number) &&
    number > 0
    ? number
    : null
}

function parseRoomOptions(value: unknown): RoomOption[] {
  if (!Array.isArray(value)) return []

  return value.flatMap((item): RoomOption[] => {
    if (!isRecord(item)) return []

    const name = typeof item.name === 'string' ? item.name.trim() : ''
    const price = Number(item.price)

    if (!name || !Number.isFinite(price) || price <= 0) return []

    return [{
      name,
      price,
      guests: toPositiveInteger(item.guests),
      currency: typeof item.currency === 'string'
        ? item.currency.toUpperCase()
        : null,
      rate_type: typeof item.rate_type === 'string'
        ? item.rate_type
        : null,
    }]
  })
}

function calculateTotalPrice(
  category: string,
  basePrice: number,
  details: JsonRecord,
  options: JsonRecord,
  nightsOrDays: number,
  listingCurrency: string
): { totalPrice: number; bookingDetails: JsonRecord } | null {
  const normalizedCategory = category.toLowerCase()

  if (normalizedCategory.includes('tour')) {
    const tickets = toPositiveInteger(options.tickets ?? 1)
    if (tickets === null) return null

    const maximumGuests = toPositiveInteger(details.max_guests)
    if (maximumGuests !== null && tickets > maximumGuests) return null

    return {
      totalPrice: Number((basePrice * tickets).toFixed(2)),
      bookingDetails: { tickets },
    }
  }

  if (normalizedCategory.includes('car')) {
    return {
      totalPrice: Number((basePrice * nightsOrDays).toFixed(2)),
      bookingDetails: {},
    }
  }

  const isStay =
    normalizedCategory.includes('hotel') ||
    normalizedCategory.includes('bungalow') ||
    normalizedCategory.includes('apartment')

  if (!isStay) return null

  const guests = toPositiveInteger(options.guests ?? 1)
  if (guests === null) return null

  const maximumGuests = toPositiveInteger(details.max_guests)
  if (maximumGuests !== null && guests > maximumGuests) return null

  const roomOptions = parseRoomOptions(details.room_options)

  if (roomOptions.length > 0) {
    const requestedRoomType = options.room_type

    if (typeof requestedRoomType !== 'string') return null

    const selectedRoom = roomOptions.find(
      (room) => room.name === requestedRoomType
    )

    if (!selectedRoom) return null

    if (selectedRoom.guests !== null && guests > selectedRoom.guests) {
      return null
    }

    if (
      selectedRoom.currency &&
      selectedRoom.currency !== listingCurrency.toUpperCase()
    ) {
      return null
    }

    const totalPrice = selectedRoom.price * nightsOrDays

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) return null

    return {
      totalPrice: Number(totalPrice.toFixed(2)),
      bookingDetails: {
        guests,
        room_type: selectedRoom.name,
        room_price: selectedRoom.price,
        room_rate_type: selectedRoom.rate_type,
      },
    }
  }

  // Backward compatibility for listings that still use room_types.
  const configuredRoomTypes = details.room_types
  const roomTypes = typeof configuredRoomTypes === 'string'
    ? configuredRoomTypes.split(',').map((item) => item.trim()).filter(Boolean)
    : []

  const requestedRoomType = options.room_type

  if (
    roomTypes.length > 0 &&
    (typeof requestedRoomType !== 'string' || !roomTypes.includes(requestedRoomType))
  ) return null

  if (roomTypes.length === 0 && requestedRoomType !== undefined) return null

  return {
    totalPrice: Number((basePrice * nightsOrDays).toFixed(2)),
    bookingDetails: {
      guests,
      ...(typeof requestedRoomType === 'string'
        ? { room_type: requestedRoomType }
        : {}),
    },
  }
}

async function getAuthenticatedUserId(
  request: Request
): Promise<{ userId: string | null; error: string | null }> {
  const authorization = request.headers.get('authorization')

  if (!authorization) return { userId: null, error: null }

  if (!authorization.startsWith('Bearer ')) {
    return { userId: null, error: 'Invalid authorization header.' }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    return { userId: null, error: 'Authentication service is not configured.' }
  }

  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(authorization.slice('Bearer '.length))

  if (error || !user) {
    return { userId: null, error: 'Invalid or expired session.' }
  }

  return { userId: user.id, error: null }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json()

    if (!isRecord(body) || !isRecord(body.bookingDetails)) {
      return NextResponse.json(
        { error: 'Invalid booking details.' },
        { status: 400 }
      )
    }

    const listingId = typeof body.listingId === 'string' ? body.listingId : ''
    const customerName = typeof body.customerName === 'string'
      ? body.customerName.trim()
      : ''
    const customerEmail = typeof body.customerEmail === 'string'
      ? body.customerEmail.trim()
      : ''
    const customerPhone = typeof body.customerPhone === 'string'
      ? body.customerPhone.trim()
      : ''

    const startDate = parseIsoDate(body.startDate)
    const requestedEndDate = parseIsoDate(body.endDate)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(listingId)
    ) {
      return NextResponse.json(
        { error: 'A valid listing is required.' },
        { status: 400 }
      )
    }

    if (
      !startDate ||
      !customerName ||
      customerName.length > 120 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
      customerEmail.length > 254 ||
      !customerPhone ||
      customerPhone.length > 40
    ) {
      return NextResponse.json(
        { error: 'Enter valid dates and customer contact details.' },
        { status: 400 }
      )
    }

    const { userId, error: authError } = await getAuthenticatedUserId(request)

    if (authError) {
      return NextResponse.json({ error: authError }, { status: 401 })
    }

    if (
      !userId &&
      (!process.env.BOOKING_ACCESS_SECRET ||
        Buffer.byteLength(process.env.BOOKING_ACCESS_SECRET) < 32)
    ) {
      return NextResponse.json(
        { error: 'Guest booking access is not configured.' },
        { status: 503 }
      )
    }

    const supabaseAdmin = getSupabaseAdmin()

    const { data: listing, error: listingError } = await supabaseAdmin
      .from('listings')
      .select('id, category, price, currency, details')
      .eq('id', listingId)
      .maybeSingle()

    if (listingError) {
      console.error('Booking listing lookup failed:', listingError)
      return NextResponse.json(
        { error: 'Unable to verify listing details.' },
        { status: 503 }
      )
    }

    if (!listing) {
      return NextResponse.json({ error: 'Listing not found.' }, { status: 404 })
    }

    const category = String(listing.category).toLowerCase()
    const isTour = category.includes('tour')
    const isStay =
      category.includes('hotel') ||
      category.includes('bungalow') ||
      category.includes('apartment')

    const endDate = isTour ? startDate : requestedEndDate

    if (!endDate || (isTour ? endDate !== startDate : endDate <= startDate)) {
      return NextResponse.json(
        { error: 'The selected booking dates are invalid.' },
        { status: 400 }
      )
    }

    const days = dayDifference(startDate, endDate)

    const currentDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Dar_es_Salaam',
    }).format(new Date())

    if (startDate < currentDate) {
      return NextResponse.json(
        { error: 'The start date must be today or later in Zanzibar.' },
        { status: 400 }
      )
    }

    const basePrice = Number(listing.price)
    const listingCurrency = String(listing.currency || 'USD').toUpperCase()
    const details = isRecord(listing.details) ? listing.details : {}

    const quote = Number.isFinite(basePrice) && basePrice > 0
      ? calculateTotalPrice(
          category,
          basePrice,
          details,
          body.bookingDetails,
          days,
          listingCurrency
        )
      : null

    if (!quote || !Number.isFinite(quote.totalPrice) || quote.totalPrice <= 0) {
      return NextResponse.json(
        { error: 'The selected booking options are invalid for this listing.' },
        { status: 400 }
      )
    }

    const { totalPrice, bookingDetails } = quote
    const bookingId = crypto.randomUUID()

    const {
      data: createdBookingId,
      error: creationError,
    } = await supabaseAdmin.rpc('create_booking_if_available', {
      p_booking_id: bookingId,
      p_user_id: userId,
      p_listing_id: listingId,
      p_customer_name: customerName,
      p_customer_email: customerEmail,
      p_customer_phone: customerPhone,
      p_start_date: startDate,
      p_end_date: endDate,
      p_total_price: totalPrice,
      p_booking_details: bookingDetails,
    })

    if (creationError) {
      if (creationError.message.includes('BOOKING_CONFLICT')) {
        return NextResponse.json(
          { error: 'Those dates are no longer available. Choose different dates.' },
          { status: 409 }
        )
      }

      if (creationError.message.includes('LISTING_NOT_FOUND')) {
        return NextResponse.json(
          { error: 'Listing not found.' },
          { status: 404 }
        )
      }

      console.error('Atomic booking creation failed:', creationError)

      return NextResponse.json(
        { error: 'Unable to create the booking.' },
        { status: 503 }
      )
    }

    if (createdBookingId !== bookingId) {
      console.error('Atomic booking creation returned an unexpected booking ID.')

      return NextResponse.json(
        { error: 'Unable to confirm the booking record.' },
        { status: 503 }
      )
    }

    const response = NextResponse.json({
      bookingId,
      totalPrice,
      currency: listingCurrency,
    })

    if (!userId) {
      const token = createGuestBookingAccessToken(bookingId)

      response.cookies.set(bookingAccessCookieName(bookingId), token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/api',
        maxAge: guestBookingAccessTtl,
      })
    }

    return response
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith('Supabase admin service configuration is missing:')
    ) {
      console.error('Booking service configuration is incomplete:', error.message)

      return NextResponse.json(
        { error: 'Booking service is not configured.' },
        { status: 503 }
      )
    }

    console.error('Booking creation failed:', error)

    return NextResponse.json(
      { error: 'Unable to create the booking.' },
      { status: 500 }
    )
  }
}
