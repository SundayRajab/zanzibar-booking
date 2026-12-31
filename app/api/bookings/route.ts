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

type BookingQuote = {
  totalPrice: number
  bookingDetails: JsonRecord
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseIsoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null
  }

  const date = new Date(`${value}T00:00:00.000Z`)

  return Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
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
  const number =
    typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : value

  return typeof number === 'number' &&
    Number.isSafeInteger(number) &&
    number > 0
    ? number
    : null
}

function toPositivePrice(value: unknown): number | null {
  const number =
    typeof value === 'string' && value.trim() !== ''
      ? Number(value)
      : value

  return typeof number === 'number' &&
    Number.isFinite(number) &&
    number > 0
    ? number
    : null
}

function getText(
  record: JsonRecord,
  key: string,
  maximumLength = 200
): string | null {
  const value = record[key]

  if (typeof value !== 'string') return null

  const text = value.trim()

  if (!text || text.length > maximumLength) return null

  return text
}

function getFirstText(
  record: JsonRecord,
  keys: string[],
  maximumLength = 200
): string | null {
  for (const key of keys) {
    const value = getText(record, key, maximumLength)
    if (value) return value
  }

  return null
}

function isValidTime(value: string | null): value is string {
  return value !== null && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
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
      currency:
        typeof item.currency === 'string'
          ? item.currency.toUpperCase()
          : null,
      rate_type:
        typeof item.rate_type === 'string'
          ? item.rate_type
          : null,
    }]
  })
}

function calculateCarOrTransportPrice(
  serviceType: string,
  details: JsonRecord,
  options: JsonRecord,
  days: number,
  listingCurrency: string
): BookingQuote | null {
  if (serviceType === 'car_rental') {
    const rentalOption = options.rental_option

    if (
      rentalOption !== 'self_drive' &&
      rentalOption !== 'with_driver'
    ) {
      return null
    }

    const priceKey =
      rentalOption === 'self_drive'
        ? 'self_drive_price'
        : 'with_driver_price'

    const dailyPrice = toPositivePrice(details[priceKey])

    if (!dailyPrice || days < 1) return null

    const pickupLocation = getText(options, 'pickup_location')
    const dropoffLocation = getText(options, 'dropoff_location')
    const pickupTime = getText(options, 'pickup_time', 5)
    const dropoffTime = getText(options, 'dropoff_time', 5)

    if (
      !pickupLocation ||
      !dropoffLocation ||
      !isValidTime(pickupTime) ||
      !isValidTime(dropoffTime)
    ) {
      return null
    }

    const rentalTerms = getText(details, 'rental_terms', 5000)
    const termsAccepted = options.terms_accepted === true

    if (rentalTerms && !termsAccepted) return null

    const totalPrice = dailyPrice * days

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) return null

    return {
      totalPrice: Number(totalPrice.toFixed(2)),
      bookingDetails: {
        service_type: 'car_rental',
        rental_option: rentalOption,
        pickup_location: pickupLocation,
        dropoff_location: dropoffLocation,
        pickup_time: pickupTime,
        dropoff_time: dropoffTime,
        rental_days: days,
        daily_price: dailyPrice,
        terms_accepted: termsAccepted,
        rental_terms: rentalTerms,
        currency: listingCurrency,
      },
    }
  }

  if (serviceType === 'taxi_transfer') {
    const fixedPrice = toPositivePrice(details.taxi_fixed_price)

    if (!fixedPrice) return null

    const fromLocation = getFirstText(
      options,
      ['from_location', 'pickup_location']
    )
    const toLocation = getFirstText(
      options,
      ['to_location', 'dropoff_location']
    )
    const pickupTime = getText(options, 'pickup_time', 5)

    if (
      !fromLocation ||
      !toLocation ||
      !isValidTime(pickupTime)
    ) {
      return null
    }

    const taxiTerms = getText(details, 'taxi_terms', 5000)
    const termsAccepted = options.terms_accepted === true

    if (taxiTerms && !termsAccepted) return null

    return {
      totalPrice: Number(fixedPrice.toFixed(2)),
      bookingDetails: {
        service_type: 'taxi_transfer',
        from_location: fromLocation,
        to_location: toLocation,
        pickup_time: pickupTime,
        fixed_price: fixedPrice,
        terms_accepted: termsAccepted,
        taxi_terms: taxiTerms,
        currency: listingCurrency,
      },
    }
  }

  if (serviceType === 'fleet') {
    const fleetPrice = toPositivePrice(details.fleet_price)

    if (!fleetPrice || days < 1) return null

    const route = getFirstText(
      options,
      ['fleet_route', 'route', 'service_route']
    )

    if (!route) return null

    const passengerCount = toPositiveInteger(
      options.passenger_count ?? options.passengers
    )

    const configuredSeats = toPositiveInteger(details.seats)

    if (
      passengerCount !== null &&
      configuredSeats !== null &&
      passengerCount > configuredSeats
    ) {
      return null
    }

    const fleetTerms = getText(details, 'fleet_terms', 5000)
    const termsAccepted = options.terms_accepted === true

    if (fleetTerms && !termsAccepted) return null

    const totalPrice = fleetPrice * days

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) return null

    return {
      totalPrice: Number(totalPrice.toFixed(2)),
      bookingDetails: {
        service_type: 'fleet',
        fleet_route: route,
        passenger_count: passengerCount,
        fleet_description: getText(details, 'fleet_description', 2000),
        fleet_days: days,
        daily_price: fleetPrice,
        terms_accepted: termsAccepted,
        fleet_terms: fleetTerms,
        currency: listingCurrency,
      },
    }
  }

  return null
}

function calculateTotalPrice(
  category: string,
  serviceType: string,
  basePrice: number,
  details: JsonRecord,
  options: JsonRecord,
  days: number,
  listingCurrency: string
): BookingQuote | null {
  const normalizedCategory = category.toLowerCase()

  if (normalizedCategory.includes('tour')) {
    const tickets = toPositiveInteger(options.tickets ?? 1)

    if (tickets === null) return null

    const maximumGuests = toPositiveInteger(details.max_guests)

    if (maximumGuests !== null && tickets > maximumGuests) {
      return null
    }

    return {
      totalPrice: Number((basePrice * tickets).toFixed(2)),
      bookingDetails: { tickets },
    }
  }

  if (
    serviceType === 'car_rental' ||
    serviceType === 'taxi_transfer' ||
    serviceType === 'fleet'
  ) {
    return calculateCarOrTransportPrice(
      serviceType,
      details,
      options,
      days,
      listingCurrency
    )
  }

  const isStay =
    normalizedCategory.includes('hotel') ||
    normalizedCategory.includes('bungalow') ||
    normalizedCategory.includes('apartment')

  if (!isStay) return null

  const guests = toPositiveInteger(options.guests ?? 1)

  if (guests === null) return null

  const maximumGuests = toPositiveInteger(details.max_guests)

  if (maximumGuests !== null && guests > maximumGuests) {
    return null
  }

  const roomOptions = parseRoomOptions(details.room_options)

  if (roomOptions.length > 0) {
    const requestedRoomType = options.room_type

    if (typeof requestedRoomType !== 'string') return null

    const selectedRoom = roomOptions.find(
      (room) => room.name === requestedRoomType
    )

    if (!selectedRoom) return null

    if (
      selectedRoom.guests !== null &&
      guests > selectedRoom.guests
    ) {
      return null
    }

    if (
      selectedRoom.currency &&
      selectedRoom.currency !== listingCurrency.toUpperCase()
    ) {
      return null
    }

    const totalPrice = selectedRoom.price * days

    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      return null
    }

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
  const roomTypes =
    typeof configuredRoomTypes === 'string'
      ? configuredRoomTypes
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean)
      : []

  const requestedRoomType = options.room_type

  if (
    roomTypes.length > 0 &&
    (
      typeof requestedRoomType !== 'string' ||
      !roomTypes.includes(requestedRoomType)
    )
  ) {
    return null
  }

  if (
    roomTypes.length === 0 &&
    requestedRoomType !== undefined
  ) {
    return null
  }

  return {
    totalPrice: Number((basePrice * days).toFixed(2)),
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

  if (!authorization) {
    return { userId: null, error: null }
  }

  if (!authorization.startsWith('Bearer ')) {
    return {
      userId: null,
      error: 'Invalid authorization header.',
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    return {
      userId: null,
      error: 'Authentication service is not configured.',
    }
  }

  const authClient = createClient(url, anonKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(
    authorization.slice('Bearer '.length)
  )

  if (error || !user) {
    return {
      userId: null,
      error: 'Invalid or expired session.',
    }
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

    const listingId =
      typeof body.listingId === 'string'
        ? body.listingId
        : ''

    const customerName =
      typeof body.customerName === 'string'
        ? body.customerName.trim()
        : ''

    const customerEmail =
      typeof body.customerEmail === 'string'
        ? body.customerEmail.trim()
        : ''

    const customerPhone =
      typeof body.customerPhone === 'string'
        ? body.customerPhone.trim()
        : ''

    const startDate = parseIsoDate(body.startDate)
    const requestedEndDate = parseIsoDate(body.endDate)

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        listingId
      )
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
        {
          error: 'Enter valid dates and customer contact details.',
        },
        { status: 400 }
      )
    }

    const {
      userId,
      error: authError,
    } = await getAuthenticatedUserId(request)

    if (authError) {
      return NextResponse.json(
        { error: authError },
        { status: 401 }
      )
    }

    if (
      !userId &&
      (
        !process.env.BOOKING_ACCESS_SECRET ||
        Buffer.byteLength(process.env.BOOKING_ACCESS_SECRET) < 32
      )
    ) {
      return NextResponse.json(
        { error: 'Guest booking access is not configured.' },
        { status: 503 }
      )
    }

    const supabaseAdmin = getSupabaseAdmin()

    const {
      data: listing,
      error: listingError,
    } = await supabaseAdmin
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
      return NextResponse.json(
        { error: 'Listing not found.' },
        { status: 404 }
      )
    }

    const category = String(listing.category || '').toLowerCase()
    const details: JsonRecord = isRecord(listing.details)
      ? listing.details
      : {}

    const requestedServiceType = getText(
      details,
      'service_type',
      40
    )?.toLowerCase()

    let serviceType = ''

    if (
      requestedServiceType === 'car_rental' ||
      requestedServiceType === 'taxi_transfer' ||
      requestedServiceType === 'fleet'
    ) {
      serviceType = requestedServiceType
    } else if (
      category.includes('taxi') ||
      category.includes('transfer')
    ) {
      serviceType = 'taxi_transfer'
    } else if (category.includes('fleet')) {
      serviceType = 'fleet'
    } else if (category.includes('car')) {
      serviceType = 'car_rental'
    }

    const isTour = category.includes('tour')
    const isTaxiTransfer = serviceType === 'taxi_transfer'

    const endDate = isTour || isTaxiTransfer
      ? startDate
      : requestedEndDate

    if (
      !endDate ||
      (
        !isTour &&
        !isTaxiTransfer &&
        endDate <= startDate
      )
    ) {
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
        {
          error: 'The start date must be today or later in Zanzibar.',
        },
        { status: 400 }
      )
    }

    const basePrice = toPositivePrice(listing.price) ?? 0
    const listingCurrency = String(
      listing.currency || 'USD'
    ).toUpperCase()

    const quote = calculateTotalPrice(
      category,
      serviceType,
      basePrice,
      details,
      body.bookingDetails,
      days,
      listingCurrency
    )

    if (
      !quote ||
      !Number.isFinite(quote.totalPrice) ||
      quote.totalPrice <= 0
    ) {
      return NextResponse.json(
        {
          error:
            'The selected booking options are invalid for this listing. Check the required locations, times, options and terms acceptance.',
        },
        { status: 400 }
      )
    }

    const {
      totalPrice,
      bookingDetails,
    } = quote

    const bookingId = crypto.randomUUID()

    const {
      data: createdBookingId,
      error: creationError,
    } = await supabaseAdmin.rpc(
      'create_booking_if_available',
      {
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
      }
    )

    if (creationError) {
      if (
        creationError.message.includes('BOOKING_CONFLICT')
      ) {
        return NextResponse.json(
          {
            error:
              'Those dates are no longer available. Choose different dates.',
          },
          { status: 409 }
        )
      }

      if (
        creationError.message.includes('LISTING_NOT_FOUND')
      ) {
        return NextResponse.json(
          { error: 'Listing not found.' },
          { status: 404 }
        )
      }

      console.error(
        'Atomic booking creation failed:',
        creationError
      )

      return NextResponse.json(
        { error: 'Unable to create the booking.' },
        { status: 503 }
      )
    }

    if (createdBookingId !== bookingId) {
      console.error(
        'Atomic booking creation returned an unexpected booking ID.'
      )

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

      response.cookies.set(
        bookingAccessCookieName(bookingId),
        token,
        {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          path: '/api',
          maxAge: guestBookingAccessTtl,
        }
      )
    }

    return response
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith(
        'Supabase admin service configuration is missing:'
      )
    ) {
      console.error(
        'Booking service configuration is incomplete:',
        error.message
      )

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
