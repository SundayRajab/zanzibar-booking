
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { bookingAccessCookieName, isValidGuestBookingAccessToken } from '@/app/lib/booking-access'
import { dpoPaymentUrl, createDpoToken, getDpoConfig, type DpoConfig } from '@/app/lib/payments/dpo'
import { getSupabaseAdmin } from '@/app/lib/admin'

type JsonRecord = Record<string, unknown>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isValidCurrency(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Z]{3}$/.test(value)
}

export async function GET() {
  try {
    const { currency } = getDpoConfig()
    return NextResponse.json(
      { configured: true, currency },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch {
    return NextResponse.json(
      { configured: false, currency: null },
      { headers: { 'Cache-Control': 'no-store' } }
    )
  }
}

async function getAuthenticatedUserId(request: Request): Promise<{ userId: string | null; error: string | null }> {
  const authorization = request.headers.get('authorization')
  if (!authorization) return { userId: null, error: null }
  if (!authorization.startsWith('Bearer ')) return { userId: null, error: 'Invalid authorization header.' }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anonKey) return { userId: null, error: 'Authentication service is not configured.' }

  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
  const { data: { user }, error } = await authClient.auth.getUser(authorization.slice('Bearer '.length))
  if (error || !user) return { userId: null, error: 'Invalid or expired session.' }
  return { userId: user.id, error: null }
}

export async function POST(request: NextRequest) {
  let config: DpoConfig
  try {
    config = getDpoConfig()
  } catch (error) {
    console.error('DPO configuration error:', error)
    return NextResponse.json({ error: 'DPO payments are not configured.' }, { status: 503 })
  }

  try {
    const body: unknown = await request.json()
    const bookingId = isRecord(body) && typeof body.bookingId === 'string' ? body.bookingId : ''
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(bookingId)) {
      return NextResponse.json({ error: 'A valid booking is required.' }, { status: 400 })
    }

    const { userId, error: authError } = await getAuthenticatedUserId(request)
    if (authError) return NextResponse.json({ error: authError }, { status: 401 })

    const guestToken = request.cookies.get(bookingAccessCookieName(bookingId))?.value
    const hasGuestAccess = guestToken ? isValidGuestBookingAccessToken(guestToken, bookingId) : false

    const supabaseAdmin = getSupabaseAdmin()
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, user_id, customer_name, customer_email, customer_phone, start_date, status, payment_status, payment_reference, total_price, currency, created_at, listings(title)')
      .eq('id', bookingId)
      .maybeSingle()

    if (bookingError) {
      console.error('DPO booking lookup failed:', bookingError)
      return NextResponse.json({ error: 'Unable to retrieve booking details.' }, { status: 503 })
    }
    if (!booking || (userId ? booking.user_id !== userId && !hasGuestAccess : !hasGuestAccess)) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })
    }

    const bookingCurrency = booking.currency
    if (!isValidCurrency(bookingCurrency)) {
      return NextResponse.json({ error: 'Booking currency is missing or invalid. Payment cannot be started.' }, { status: 409 })
    }

    if (bookingCurrency !== config.currency) {
      return NextResponse.json({
        error: `Currency mismatch. This booking is in ${bookingCurrency}, but DPO is configured for ${config.currency}. Payment cannot be started.`,
      }, { status: 409 })
    }

    if (Date.now() - new Date(booking.created_at).getTime() >= 10 * 60 * 1000) {
      return NextResponse.json({ error: 'This reservation has expired. Please book again.' }, { status: 410 })
    }

    if (booking.status === 'pending_payment' && booking.payment_status === 'pending' && booking.payment_reference) {
      return NextResponse.json({ url: dpoPaymentUrl(booking.payment_reference) })
    }

    if (booking.status !== 'pending_payment' || booking.payment_status !== 'unpaid' || booking.payment_reference) {
      return NextResponse.json({ error: 'This booking is not available for payment.' }, { status: 409 })
    }

    const amount = Number(booking.total_price)
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json({ error: 'The booking amount is invalid.' }, { status: 409 })
    }

    const { data: claimedBooking, error: claimError } = await supabaseAdmin
      .from('bookings')
      .update({ payment_status: 'pending' })
      .eq('id', bookingId)
      .eq('status', 'pending_payment')
      .eq('payment_status', 'unpaid')
      .is('payment_reference', null)
      .select('id')
      .maybeSingle()

    if (claimError) {
      console.error('DPO payment claim failed:', claimError)
      return NextResponse.json({ error: 'Unable to start payment right now.' }, { status: 503 })
    }
    if (!claimedBooking) {
      return NextResponse.json({ error: 'A payment session is already being created for this booking.' }, { status: 409 })
    }

    try {
      const listing = Array.isArray(booking.listings) ? booking.listings[0] : booking.listings
      const transactionToken = await createDpoToken({
        config,
        bookingId,
        amount,
        customerName: booking.customer_name,
        customerEmail: booking.customer_email,
        customerPhone: booking.customer_phone,
        listingTitle: listing?.title || 'Zanzibar booking',
        startDate: booking.start_date,
      })

      const { data: updatedBooking, error: updateError } = await supabaseAdmin
        .from('bookings')
        .update({ payment_reference: transactionToken })
        .eq('id', bookingId)
        .eq('status', 'pending_payment')
        .eq('payment_status', 'pending')
        .is('payment_reference', null)
        .select('id')
        .maybeSingle()

      if (updateError || !updatedBooking) {
        console.error('DPO payment token persistence failed:', updateError)
        const { error: releaseError } = await supabaseAdmin
          .from('bookings')
          .update({ payment_status: 'unpaid', payment_reference: null })
          .eq('id', bookingId)
          .eq('payment_status', 'pending')
        if (releaseError) console.error('DPO payment claim release failed:', releaseError)
        return NextResponse.json({ error: 'Unable to save the payment session. Please contact support.' }, { status: 503 })
      }

      const { error: ledgerError } = await supabaseAdmin
        .from('payment_transactions')
        .upsert({
          booking_id: bookingId,
          user_id: booking.user_id,
          amount,
          currency: bookingCurrency,
          provider: 'dpo',
          provider_reference: transactionToken,
          status: 'pending',
          idempotency_key: `dpo:${bookingId}:${transactionToken}`,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'idempotency_key' })

      if (ledgerError) {
        console.error('DPO payment ledger write failed:', ledgerError)
        const { error: releaseError } = await supabaseAdmin
          .from('bookings')
          .update({ payment_status: 'unpaid', payment_reference: null })
          .eq('id', bookingId)
          .eq('payment_status', 'pending')
          .eq('payment_reference', transactionToken)
        if (releaseError) console.error('DPO payment claim release failed:', releaseError)
        return NextResponse.json({ error: 'Unable to save the payment record. Please try again.' }, { status: 503 })
      }

      return NextResponse.json({ url: dpoPaymentUrl(transactionToken) })
    } catch (error) {
      console.error('DPO payment session creation failed:', error)
      const { error: releaseError } = await supabaseAdmin
        .from('bookings')
        .update({ payment_status: 'unpaid' })
        .eq('id', bookingId)
        .eq('payment_status', 'pending')
        .is('payment_reference', null)
      if (releaseError) console.error('DPO payment claim release failed:', releaseError)
      return NextResponse.json({ error: 'Unable to start DPO payment. Please try again.' }, { status: 502 })
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('Supabase admin service configuration is missing:')) {
      console.error('Payment service configuration is incomplete:', error.message)
      return NextResponse.json({ error: 'Payment service is not configured.' }, { status: 503 })
    }
    console.error('DPO checkout session failed:', error)
    return NextResponse.json({ error: 'Unable to start payment.' }, { status: 500 })
  }
}
