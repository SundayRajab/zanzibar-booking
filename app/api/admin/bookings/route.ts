import { NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  requireAdmin,
  logAuditAction,
} from '@/app/lib/admin';

export const dynamic = 'force-dynamic';

const ALLOWED_STATUSES = [
  'pending',
  'pending_payment',
  'approved',
  'confirmed',
  'completed',
  'rejected',
  'cancelled',
];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status },
    );
  }

  if (!authorization.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const url = new URL(req.url);
  const requestedPage = Number.parseInt(url.searchParams.get('page') || '1', 10);
  const requestedLimit = Number.parseInt(url.searchParams.get('limit') || '50', 10);

  const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(100, Math.max(1, requestedLimit))
    : 50;

  const offset = (page - 1) * limit;
  const supabaseAdmin = getSupabaseAdmin();

  const { data, error, count } = await supabaseAdmin
    .from('bookings')
    .select('*, listings(id, title, category)', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1);

  if (error) {
    return NextResponse.json(
      { error: 'Failed to load bookings' },
      { status: 500 },
    );
  }

  return NextResponse.json(
    {
      bookings: data ?? [],
      metadata: {
        total: count ?? 0,
        page,
        limit,
        totalPages: Math.ceil((count ?? 0) / limit),
      },
    },
    {
      headers: {
        'Cache-Control': 'private, no-store, max-age=0',
      },
    },
  );
}

export async function PATCH(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error !== null) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status },
    );
  }

  if (!authorization.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const id = typeof body.id === 'string' ? body.id : '';
    const status = typeof body.status === 'string' ? body.status : '';

    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { error: 'A valid booking ID is required' },
        { status: 400 },
      );
    }

    if (!ALLOWED_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid booking status' },
        { status: 400 },
      );
    }

    // Payment status is intentionally not accepted by this endpoint.
    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin
      .from('bookings')
      .update({ status })
      .eq('id', id)
      .select('id, status')
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: 'Failed to update booking status' },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: 'Booking not found' },
        { status: 404 },
      );
    }

    await logAuditAction(
      authorization.user.id,
      'UPDATE_BOOKING_STATUS',
      'bookings',
      id,
      { status },
    );

    return NextResponse.json({ success: true, booking: data });
  } catch {
    return NextResponse.json(
      { error: 'Invalid request body' },
      { status: 400 },
    );
  }
}

export async function DELETE() {
  return NextResponse.json(
    {
      error:
        'Booking deletion is disabled to preserve booking and payment history.',
    },
    { status: 405 },
  );
}