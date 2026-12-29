
import { NextResponse } from 'next/server';
import {
  getSupabaseAdmin,
  requireAdmin,
  logAuditAction,
} from '@/app/lib/admin';

export const dynamic = 'force-dynamic';

const ALLOWED_ROLES = ['user', 'provider', 'admin'] as const;
type UserRole = (typeof ALLOWED_ROLES)[number];

function isValidRole(role: unknown): role is UserRole {
  return (
    typeof role === 'string' &&
    ALLOWED_ROLES.includes(role as UserRole)
  );
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : 'Unexpected server error';
}

function unauthorizedResponse() {
  return NextResponse.json(
    { error: 'Unauthorized' },
    { status: 401 }
  );
}

/**
 * GET /api/admin/users?page=1&limit=20
 * Lists Auth users and merges their profiles.
 */
export async function GET(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error || !authorization.user) {
    return NextResponse.json(
      { error: authorization.error || 'Unauthorized' },
      { status: authorization.status }
    );
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const url = new URL(req.url);

    const page = Math.max(
      1,
      Number.parseInt(url.searchParams.get('page') || '1', 10) || 1
    );

    const limit = Math.min(
      100,
      Math.max(
        1,
        Number.parseInt(url.searchParams.get('limit') || '20', 10) || 20
      )
    );

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.listUsers({
        page,
        perPage: limit,
      });

    if (authError) {
      return NextResponse.json(
        { error: authError.message },
        { status: 500 }
      );
    }

    const authUsers = authData.users;
    const userIds = authUsers.map((item) => item.id);

    let profiles: Array<{
      id: string;
      email: string | null;
      full_name: string | null;
      role: string | null;
      created_at: string;
      phone: string | null;
      country: string | null;
      avatar_url: string | null;
    }> = [];

    if (userIds.length > 0) {
      const { data, error } = await supabaseAdmin
        .from('profiles')
        .select(
          'id, email, full_name, role, created_at, phone, country, avatar_url'
        )
        .in('id', userIds);

      if (error) {
        return NextResponse.json(
          { error: error.message },
          { status: 500 }
        );
      }

      profiles = data || [];
    }

    const profileMap = new Map(
      profiles.map((profile) => [profile.id, profile])
    );

    const users = authUsers.map((authUser) => {
      const profile = profileMap.get(authUser.id);
      const metadata = authUser.user_metadata || {};

      return {
        id: authUser.id,
        email: profile?.email || authUser.email || '',
        full_name:
          profile?.full_name ||
          metadata.full_name ||
          metadata.name ||
          '',
        role: profile?.role || 'user',
        created_at: profile?.created_at || authUser.created_at,
        phone: profile?.phone || authUser.phone || null,
        country: profile?.country || null,
        avatar_url: profile?.avatar_url || metadata.avatar_url || null,
        has_profile: Boolean(profile),
        email_confirmed: Boolean(authUser.email_confirmed_at),
        last_sign_in_at: authUser.last_sign_in_at || null,
      };
    });

    return NextResponse.json(
      {
        users,
        metadata: {
          page,
          limit,
          total: authData.total ?? null,
          hasMore: authUsers.length === limit,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    return NextResponse.json(
      { error: getErrorMessage(error) },
      { status: 500 }
    );
  }
}

/**
 * POST /api/admin/users
 * Creates Auth user and profile.
 */
export async function POST(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error || !authorization.user) {
    return unauthorizedResponse();
  }

  const adminUser = authorization.user;

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const body = await req.json();

    const email =
      typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';

    const password =
      typeof body.password === 'string'
        ? body.password
        : '';

    const fullName =
      typeof body.full_name === 'string'
        ? body.full_name.trim()
        : '';

    const role = body.role || 'user';

    if (!email || !password || !fullName) {
      return NextResponse.json(
        { error: 'Full name, email and password are required.' },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must contain at least 8 characters.' },
        { status: 400 }
      );
    }

    if (!isValidRole(role)) {
      return NextResponse.json(
        { error: 'Invalid user role.' },
        { status: 400 }
      );
    }

    const { data: authData, error: authError } =
      await supabaseAdmin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          full_name: fullName,
        },
      });

    if (authError || !authData.user) {
      return NextResponse.json(
        { error: authError?.message || 'Failed to create user.' },
        { status: 400 }
      );
    }

    const newUser = authData.user;

    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .upsert(
        {
          id: newUser.id,
          email,
          full_name: fullName,
          role,
        },
        { onConflict: 'id' }
      );

    if (profileError) {
      // Roll back Auth account if profile creation fails.
      const { error: rollbackError } =
        await supabaseAdmin.auth.admin.deleteUser(newUser.id);

      return NextResponse.json(
        {
          error: `Profile creation failed: ${profileError.message}`,
          rollback_failed: Boolean(rollbackError),
        },
        { status: 500 }
      );
    }

    await logAuditAction(
      adminUser.id,
      'CREATE_USER',
      'users',
      newUser.id,
      { email, role }
    );

    return NextResponse.json(
      {
        success: true,
        user: {
          id: newUser.id,
          email,
          full_name: fullName,
          role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json(
      { error: getErrorMessage(error) },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/admin/users
 * Updates user role.
 */
export async function PATCH(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error || !authorization.user) {
    return unauthorizedResponse();
  }

  const adminUser = authorization.user;

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const body = await req.json();

    const targetUserId = body.targetUserId;
    const action = body.action;
    const role = body.role;

    if (
      typeof targetUserId !== 'string' ||
      !targetUserId ||
      !action
    ) {
      return NextResponse.json(
        { error: 'Target user ID and action are required.' },
        { status: 400 }
      );
    }

    if (action !== 'update_role' || !isValidRole(role)) {
      return NextResponse.json(
        { error: 'Only valid role updates are supported.' },
        { status: 400 }
      );
    }

    if (targetUserId === adminUser.id && role !== 'admin') {
      return NextResponse.json(
        { error: 'You cannot remove your own admin privileges.' },
        { status: 403 }
      );
    }

    const { data: targetProfile, error: lookupError } =
      await supabaseAdmin
        .from('profiles')
        .select('id, role')
        .eq('id', targetUserId)
        .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: lookupError.message },
        { status: 500 }
      );
    }

    if (!targetProfile) {
      return NextResponse.json(
        { error: 'User profile not found. Refresh the users list.' },
        { status: 404 }
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({ role })
      .eq('id', targetUserId);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 500 }
      );
    }

    await logAuditAction(
      adminUser.id,
      'UPDATE_USER_ROLE',
      'users',
      targetUserId,
      {
        previous_role: targetProfile.role,
        new_role: role,
      }
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: getErrorMessage(error) },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/admin/users
 * Permanent deletion is disabled until a reviewed
 * account deactivation and data-retention workflow exists.
 */
export async function DELETE(req: Request) {
  const authorization = await requireAdmin(req);

  if (authorization.error || !authorization.user) {
    return unauthorizedResponse();
  }

  return NextResponse.json(
    {
      error:
        'Permanent user deletion is disabled to preserve booking, payment and audit history. Use an approved account deactivation process instead.',
    },
    { status: 409 }
  );
}
