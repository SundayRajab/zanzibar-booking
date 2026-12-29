
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import {
  bookingAccessCookieName,
  isValidGuestBookingAccessToken,
} from '@/app/lib/booking-access'
import { submitPesapalOrder } from '@/app/lib/payments/pesapal'
import { getSupabaseAdmin } from '@/app/lib/admin'

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidCurrency(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value)
}

function getPesapalConfig() {
  const consumerKey = process.env.PESAPAL_CONSUMER_KEY
  const consumerSecret = process.env.PESAPAL_CONSUMER_SECRET
  const notificationId = process.env.PESAPAL_IPN_ID
  const currency = process.env.PESAPAL_CURRENCY?.trim().toUpperCase()
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL

  if (!consumerKey || !consumerSecret || !notificationId) {
    throw new Error('Pesapal credentials or IPN configuration is missing.')
  }

  if (!currency || !/^[A-Z]{3}$/.test(currency)) {
    throw new Error('Pesapal currency is not configured correctly.')
  }

  if (!siteUrl) {
    throw new Error('The website URL is not configured.')
  }

  const parsedSiteUrl = new URL(siteUrl)

  if (
    parsedSiteUrl.protocol !== 'https:' &&
    parsedSiteUrl.hostname !== 'localhost' &&
    parsedSiteUrl.hostname !== '127.0.0.1'
  ) {
    throw new Error('The website URL must use HTTPS.')
  }

  return {
    notificationId,
    currency,
    siteUrl: parsedSiteUrl.origin,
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
    return { userId: null, error: 'Invalid authorization header.' }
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
    return { userId: null, error: 'Invalid or expired session.' }
  }

  return { userId: user.id, error: null }
}

export async function GET() {
  try {
    const config = getPesapalConfig()

    return NextResponse.json(
      {
        configured: true,
        currency: config.currency,
        provider: 'pesapal',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return NextResponse.json(
      {
        configured: false,
        currency: null,
        provider: 'pesapal',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }
}

export async function POST(request: NextRequest) {
  let config: ReturnType<typeof getPesapalConfig>

  try {
    config = getPesapalConfig()
  } catch (error) {
    console.error('Pesapal configuration error:', error)

    return NextResponse.json(
      {
        error: 'Pesapal checkout is not ready. Payment configuration is incomplete.',
      },
      { status: 503 }
    )
  }

  try {
    let body: unknown

    try {
      body = await request.json()
    } catch {
      return NextResponse.json(
        { error: 'Invalid request body.' },
        { status: 400 }
      )
    }

    const bookingId =
      isRecord(body) && typeof body.bookingId === 'string'
        ? body.bookingId
        : ''

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        bookingId
      )
    ) {
      return NextResponse.json(
        { error: 'A valid booking is required.' },
        { status: 400 }
      )
    }

    const { userId, error: authError } =
      await getAuthenticatedUserId(request)

    if (authError) {
      return NextResponse.json(
        { error: authError },
        { status: 401 }
      )
    }

    const guestToken = request.cookies.get(
      bookingAccessCookieName(bookingId)
    )?.value

    const hasGuestAccess = guestToken
      ? isValidGuestBookingAccessToken(guestToken, bookingId)
      : false

    const supabaseAdmin = getSupabaseAdmin()

    const { data: booking, error: bookingError } =
      await supabaseAdmin
        .from('bookings')
        .select(
          'id, user_id, customer_name, customer_email, customer_phone, start_date, status, payment_status, payment_reference, total_price, currency, created_at, payment_expires_at, listings(title)'
        )
        .eq('id', bookingId)
        .maybeSingle()

    if (bookingError) {
      console.error('Pesapal booking lookup failed:', bookingError)

      return NextResponse.json(
        { error: 'Unable to retrieve booking details.' },
        { status: 503 }
      )
    }

    if (
      !booking ||
      (userId
        ? booking.user_id !== userId && !hasGuestAccess
        : !hasGuestAccess)
    ) {
      return NextResponse.json(
        { error: 'Booking not found.' },
        { status: 404 }
      )
    }

    const bookingCurrency = booking.currency

    if (!isValidCurrency(bookingCurrency)) {
      return NextResponse.json(
        {
          error: 'Booking currency is missing or invalid. Payment cannot be started.',
        },
        { status: 409 }
      )
    }

    if (bookingCurrency !== config.currency) {
      return NextResponse.json(
        {
          error: `Currency mismatch. This booking is in ${bookingCurrency}, but Pesapal is configured for ${config.currency}. Payment cannot be started.`,
        },
        { status: 409 }
      )
    }

    const expiryTimestamp = booking.payment_expires_at
      ? new Date(booking.payment_expires_at).getTime()
      : new Date(booking.created_at).getTime() + 10 * 60 * 1000

    if (
      !Number.isFinite(expiryTimestamp) ||
      Date.now() >= expiryTimestamp
    ) {
      return NextResponse.json(
        {
          error: 'This reservation has expired. Please book again.',
        },
        { status: 410 }
      )
    }

    if (
      booking.status !== 'pending_payment' ||
      booking.payment_status !== 'unpaid' ||
      booking.payment_reference
    ) {
      return NextResponse.json(
        { error: 'This booking is not available for payment.' },
        { status: 409 }
      )
    }

    const amount = Number(booking.total_price)

    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: 'The booking amount is invalid.' },
        { status: 409 }
      )
    }

    if (
      typeof booking.customer_email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.customer_email.trim())
    ) {
      return NextResponse.json(
        { error: 'A valid customer email is required for payment.' },
        { status: 409 }
      )
    }

    const listing = Array.isArray(booking.listings)
      ? booking.listings[0]
      : booking.listings

    const customerName = String(
      booking.customer_name || ''
    ).trim()

    const nameParts = customerName.split(/\s+/).filter(Boolean)

    const firstName = nameParts[0] || 'Guest'
    const lastName = nameParts.slice(1).join(' ') || firstName

    const callbackUrl = new URL(
      `/checkout/success?provider=pesapal&booking_id=${encodeURIComponent(
        bookingId
      )}`,
      config.siteUrl
    ).toString()

    // Claim the booking to prevent concurrent payment sessions.
    const { data: claimedBooking, error: claimError } =
      await supabaseAdmin
        .from('bookings')
        .update({ payment_status: 'pending' })
        .eq('id', bookingId)
        .eq('status', 'pending_payment')
        .eq('payment_status', 'unpaid')
        .is('payment_reference', null)
        .select('id')
        .maybeSingle()

    if (claimError) {
      console.error('Pesapal payment claim failed:', claimError)

      return NextResponse.json(
        { error: 'Unable to start payment right now.' },
        { status: 503 }
      )
    }

    if (!claimedBooking) {
      return NextResponse.json(
        {
          error: 'A payment session is already being created for this booking.',
        },
        { status: 409 }
      )
    }

    let orderTrackingId: string | null = null

    try {
      const order = await submitPesapalOrder({
        id: bookingId,
        currency: bookingCurrency,
        amount,
        description: `Oceanora booking - ${listing?.title || 'Zanzibar booking'}`,
        callback_url: callbackUrl,
        notification_id: config.notificationId,
        billing_address: {
          email_address: booking.customer_email.trim(),
          phone_number: booking.customer_phone || undefined,
          first_name: firstName,
          last_name: lastName,
        },
      })

      orderTrackingId = order.order_tracking_id || null

      if (!orderTrackingId || !order.redirect_url) {
        throw new Error('Pesapal returned an incomplete order response.')
      }

      const { data: updatedBooking, error: updateError } =
        await supabaseAdmin
          .from('bookings')
          .update({
            payment_reference: orderTrackingId,
          })
          .eq('id', bookingId)
          .eq('status', 'pending_payment')
          .eq('payment_status', 'pending')
          .is('payment_reference', null)
          .select('id')
          .maybeSingle()

      if (updateError || !updatedBooking) {
        console.error(
          'Pesapal booking reference persistence failed:',
          updateError
        )

        throw new Error(
          'Pesapal order was created but its reference could not be saved.'
        )
      }

      // The booking reference is now safely stored.
      // If the ledger write fails, keep the provider order available
      // for the verification route to reconcile.
      const { error: ledgerError } = await supabaseAdmin
        .from('payment_transactions')
        .upsert(
          {
            booking_id: bookingId,
            user_id: booking.user_id,
            amount,
            currency: bookingCurrency,
            provider: 'pesapal',
            provider_reference: orderTrackingId,
            status: 'pending',
            idempotency_key: `pesapal:${bookingId}:${orderTrackingId}`,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'idempotency_key' }
        )

      if (ledgerError) {
        console.error(
          'Pesapal pending ledger write failed. Checkout will continue and verification will retry the ledger write:',
          ledgerError
        )
      }

      return NextResponse.json(
        {
          url: order.redirect_url,
          provider: 'pesapal',
          orderTrackingId,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      )
    } catch (error) {
      console.error('Pesapal session creation failed:', error)

      // Only release the booking if Pesapal did not return an order ID.
      // Once an order ID exists, preserve the pending claim to prevent
      // duplicate provider orders.
      if (!orderTrackingId) {
        const { error: releaseError } = await supabaseAdmin
          .from('bookings')
          .update({
            payment_status: 'unpaid',
            payment_reference: null,
          })
          .eq('id', bookingId)
          .eq('status', 'pending_payment')
          .eq('payment_status', 'pending')
          .is('payment_reference', null)

        if (releaseError) {
          console.error(
            'Pesapal payment claim release failed:',
            releaseError
          )
        }
      } else {
        console.error(
          'Pesapal order exists. Booking claim has been preserved to prevent duplicate payment orders.',
          { bookingId, orderTrackingId }
        )
      }

      return NextResponse.json(
        {
          error: orderTrackingId
            ? 'A Pesapal order was created, but the booking could not be updated. Do not retry payment. Please contact support.'
            : 'Unable to start Pesapal payment. Please try again.',
        },
        { status: 502 }
      )
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith(
        'Supabase admin service configuration is missing'
      )
    ) {
      console.error('Payment service configuration is incomplete.')

      return NextResponse.json(
        { error: 'Payment service is not configured.' },
        { status: 503 }
      )
    }

    console.error('Pesapal checkout session failed:', error)

    return NextResponse.json(
      { error: 'Unable to start payment.' },
      { status: 500 }
    )
  }
}
