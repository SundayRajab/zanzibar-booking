
import { NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  requireAdmin,
  logAuditAction,
} from '@/app/lib/admin';

export const dynamic = 'force-dynamic';

const MAX_KEY_LENGTH = 100;
const MAX_VALUE_LENGTH = 5000;
const MAX_DESCRIPTION_LENGTH = 500;
const MAX_BULK_SETTINGS = 50;

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unexpected server error';
}

function validKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    key.length > 0 &&
    key.length <= MAX_KEY_LENGTH &&
    /^[a-zA-Z0-9_.-]+$/.test(key)
  );
}

function validValue(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_VALUE_LENGTH
  );
}

function validDescription(
  description: unknown
): description is string | null | undefined {
  return (
    description === undefined ||
    description === null ||
    (typeof description === 'string' &&
      description.length <= MAX_DESCRIPTION_LENGTH)
  );
}

function unauthorizedResponse(authorization: {
  error: string | null;
  status: number;
}) {
  return NextResponse.json(
    { error: authorization.error || 'Unauthorized' },
    { status: authorization.status }
  );
}

function serverError(error: unknown) {
  return NextResponse.json(
    { error: errorMessage(error) },
    { status: 500 }
  );
}

/**
 * GET /api/admin/settings
 * Returns system settings to authenticated admins.
 */
export async function GET(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error !== null) {
    return unauthorizedResponse(authorization);
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin
      .from('system_settings')
      .select('key, value, description, updated_at')
      .order('key', { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    const settings: Record<string, string> = {};

    for (const item of data || []) {
      settings[item.key] = item.value;
    }

    return NextResponse.json(
      {
        settings,
        items: data || [],
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    return serverError(error);
  }
}

/**
 * POST /api/admin/settings
 * Creates or updates one setting.
 *
 * Body:
 * {
 *   "key": "site_name",
 *   "value": "Oceanora",
 *   "description": "Website name"
 * }
 */
export async function POST(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error !== null || !authorization.user) {
    return unauthorizedResponse(authorization);
  }

  try {
    const body = await req.json();

    const key = body?.key;
    const value = body?.value;
    const description = body?.description;

    if (!validKey(key)) {
      return NextResponse.json(
        { error: 'Invalid setting key.' },
        { status: 400 }
      );
    }

    if (!validValue(value) || value.trim().length === 0) {
      return NextResponse.json(
        { error: 'A non-empty string value is required.' },
        { status: 400 }
      );
    }

    if (!validDescription(description)) {
      return NextResponse.json(
        { error: 'Invalid setting description.' },
        { status: 400 }
      );
    }

    const supabaseAdmin = getSupabaseAdmin();

    const setting: {
      key: string;
      value: string;
      description?: string | null;
      updated_at: string;
    } = {
      key,
      value,
      updated_at: new Date().toISOString(),
    };

    if (description !== undefined) {
      setting.description = description;
    }

    const { error } = await supabaseAdmin
      .from('system_settings')
      .upsert(setting, { onConflict: 'key' });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    await logAuditAction(
      authorization.user.id,
      'UPDATE_SETTING',
      'system_settings',
      key,
      { key }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return serverError(error);
  }
}

/**
 * PATCH /api/admin/settings
 * Updates multiple settings.
 *
 * Body:
 * {
 *   "site_name": "Oceanora",
 *   "support_email": "support@example.com"
 * }
 */
export async function PATCH(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error !== null || !authorization.user) {
    return unauthorizedResponse(authorization);
  }

  try {
    const settings = await req.json();

    if (
      !settings ||
      typeof settings !== 'object' ||
      Array.isArray(settings)
    ) {
      return NextResponse.json(
        { error: 'Settings must be a valid object.' },
        { status: 400 }
      );
    }

    const entries = Object.entries(settings);

    if (
      entries.length === 0 ||
      entries.length > MAX_BULK_SETTINGS
    ) {
      return NextResponse.json(
        {
          error: `Provide between 1 and ${MAX_BULK_SETTINGS} settings.`,
        },
        { status: 400 }
      );
    }

    // Validate every entry before making any database changes.
    for (const [key, value] of entries) {
      if (!validKey(key) || !validValue(value)) {
        return NextResponse.json(
          { error: `Invalid setting: ${key}` },
          { status: 400 }
        );
      }

      if (value.trim().length === 0) {
        return NextResponse.json(
          { error: `Setting "${key}" cannot be empty.` },
          { status: 400 }
        );
      }
    }

    const supabaseAdmin = getSupabaseAdmin();

    const updates = entries.map(([key, value]) => ({
      key,
      value: value as string,
      updated_at: new Date().toISOString(),
    }));

    const { error } = await supabaseAdmin
      .from('system_settings')
      .upsert(updates, { onConflict: 'key' });

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    await logAuditAction(
      authorization.user.id,
      'BULK_UPDATE_SETTINGS',
      'system_settings',
      undefined,
      {
        updated_keys: entries.map(([key]) => key),
        count: entries.length,
      }
    );

    return NextResponse.json({
      success: true,
      updated: entries.length,
    });
  } catch (error) {
    return serverError(error);
  }
}
