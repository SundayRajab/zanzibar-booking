
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

type AdminAuthResult =
  | { user: User; error: null; status: 200 }
  | { user: null; error: string; status: 401 | 403 | 503 };

let adminClient: SupabaseClient | undefined;
let adminClientUrl: string | undefined;
let adminClientKey: string | undefined;

/**
 * Server-side Supabase admin client.
 * NEVER expose the service role key to client-side code.
 */
export function getSupabaseAdmin(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!supabaseUrl || !supabaseServiceKey) {
    const missingConfiguration = [
      !supabaseUrl ? 'NEXT_PUBLIC_SUPABASE_URL' : null,
      !supabaseServiceKey ? 'SUPABASE_SERVICE_ROLE_KEY' : null,
    ].filter((value): value is string => value !== null);

    throw new Error(
      `Supabase admin service configuration is missing: ${missingConfiguration.join(', ')}.`
    );
  }

  if (
    !adminClient ||
    adminClientUrl !== supabaseUrl ||
    adminClientKey !== supabaseServiceKey
  ) {
    adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    adminClientUrl = supabaseUrl;
    adminClientKey = supabaseServiceKey;
  }

  return adminClient;
}

/**
 * Validates the authenticated user and checks admin privileges.
 * Uses only columns that exist in the current profiles schema.
 */
export async function requireAdmin(
  request: Request
): Promise<AdminAuthResult> {
  let supabaseAdmin: SupabaseClient;

  try {
    supabaseAdmin = getSupabaseAdmin();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.startsWith('Supabase admin service configuration is missing:')
    ) {
      return {
        user: null,
        error: 'Admin service configuration is missing.',
        status: 503,
      };
    }

    throw error;
  }

  const authHeader = request.headers.get('Authorization');

  if (!authHeader?.startsWith('Bearer ')) {
    return {
      user: null,
      error: 'Missing or invalid Authorization header',
      status: 401,
    };
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return {
      user: null,
      error: 'Invalid authorization token',
      status: 401,
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabaseAdmin.auth.getUser(token);

  if (authError || !user) {
    return {
      user: null,
      error: 'Unauthorized: Invalid token',
      status: 401,
    };
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('Admin profile lookup failed:', profileError.message);

    return {
      user: null,
      error: 'Unable to verify admin permissions',
      status: 503,
    };
  }

  if (!profile) {
    return {
      user: null,
      error: 'Admin profile not found',
      status: 403,
    };
  }

  if (profile.role !== 'admin') {
    return {
      user: null,
      error: 'Forbidden: Requires admin privileges',
      status: 403,
    };
  }

  return {
    user,
    error: null,
    status: 200,
  };
}

/**
 * Creates an audit log entry for administrative actions.
 */
export async function logAuditAction(
  userId: string,
  action: string,
  entity: string,
  entityId?: string,
  details?: Record<string, unknown>
): Promise<void> {
  const supabaseAdmin = getSupabaseAdmin();

  const { error } = await supabaseAdmin
    .from('audit_logs')
    .insert([
      {
        user_id: userId,
        action,
        entity,
        entity_id: entityId,
        details,
      },
    ]);

  if (error) {
    console.error('Admin audit log failed:', error.message);
  }
}
