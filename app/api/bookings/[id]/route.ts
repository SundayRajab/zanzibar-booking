
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { getSupabaseAdmin } from '@/app/lib/admin'
import {
  bookingAccessCookieName,
  isValidGuestBookingAccessToken,
} from '@/app/lib/booking-access'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id
    )
  ) {
    return NextResponse.json(
      { error: 'Booking not found.' },
      { status: 404 }
    )
  }

  try {
    const authorization = request.headers.get('authorization')
    let userId: string | null = null

    if (authorization) {
      if (!authorization.startsWith('Bearer ')) {
        return NextResponse.json(
          { error: 'Invalid authorization header.' },
          { status: 401 }
        )
      }

      const url = process.env.NEXT_PUBLIC_SUPABASE_URL
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

      if (!url || !anonKey) {
        return NextResponse.json(
          { error: 'Authentication service is not configured.' },
          { status: 503 }
        )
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
        return NextResponse.json(
          { error: 'Invalid or expired session.' },
          { status: 401 }
        )
      }

      userId = user.id
    }

    const guestToken = request.cookies.get(
      bookingAccessCookieName(id)
    )?.value

    const hasGuestAccess = guestToken
      ? isValidGuestBookingAccessToken(guestToken, id)
      : false

    const supabaseAdmin = getSupabaseAdmin()

    const { data: booking, error: bookingError } =
      await supabaseAdmin
        .from('bookings')
        .select(
          'id, user_id, listing_id, customer_name, start_date, end_date, status, payment_status, payment_reference, total_price, currency, booking_details, created_at, listings(id, title, category, images, location, details)'
        )
        .eq('id', id)
        .maybeSingle()

    if (bookingError) {
      console.error('Booking lookup failed:', bookingError)

      return NextResponse.json(
        { error: 'Unable to retrieve booking.' },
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

    const createdAt = Date.parse(booking.created_at)

    const paymentExpiresAt = Number.isFinite(createdAt)
      ? new Date(createdAt + 10 * 60 * 1000).toISOString()
      : null

    return NextResponse.json(
      {
        booking: {
          ...booking,
          payment_expires_at: paymentExpiresAt,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    )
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

    console.error('Booking retrieval failed:', error)

    return NextResponse.json(
      { error: 'Unable to retrieve booking.' },
      { status: 500 }
    )
  }
}
