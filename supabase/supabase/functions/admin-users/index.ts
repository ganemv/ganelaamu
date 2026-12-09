// Supabase Edge Function (Deno): admin-only user management.
//
// POST body:
//   { "action": "list" }
//   { "action": "set-premium", "userId": "<uuid>", "premium": true }
//   { "action": "set-admin",   "userId": "<uuid>", "admin": true }
//
// Every action requires a valid caller JWT whose app_metadata.role === 'admin'.
// The service role key is only ever used after that check has passed.

import { createClient, type User } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type ActionBody = {
  action?: string;
  userId?: string;
  premium?: boolean;
  admin?: boolean;
};

type PublicUser = {
  id: string;
  email: string | null;
  phone: string | null;
  premium: boolean;
  role: string;
  admin: boolean;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function requiredEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function toPublicUser(user: User): PublicUser {
  const metadata = user.app_metadata ?? {};
  return {
    id: user.id,
    email: user.email ?? null,
    phone: user.phone ?? null,
    premium: Boolean(metadata.premium),
    role: typeof metadata.role === 'string' ? metadata.role : 'customer',
    admin: Boolean(metadata.admin || metadata.role === 'admin'),
  };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Method not allowed; use POST' }, 405);
  }

  try {
    const supabaseUrl = requiredEnv('SUPABASE_URL');
    const serviceRoleKey = requiredEnv('SUPABASE_SERVICE_ROLE_KEY');
    // SUPABASE_ANON_KEY is injected automatically in Supabase Edge Functions.
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? serviceRoleKey;

    // --- 1. Authenticate the caller via their JWT ---------------------------
    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';
    if (!token) {
      return json({ error: 'Missing Authorization: Bearer <token>' }, 401);
    }

    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error: callerError } = await callerClient.auth.getUser(token);
    if (callerError || !data.user) {
      return json({ error: 'Invalid or expired token' }, 401);
    }
    if (data.user.app_metadata?.role !== 'admin') {
      return json({ error: 'Forbidden: admin role required' }, 403);
    }

    // --- 2. Parse and validate the requested action ------------------------
    const body = (await req.json()) as ActionBody;
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // --- 3. Dispatch --------------------------------------------------------
    if (body.action === 'list') {
      const users: PublicUser[] = [];
      const perPage = 100;
      let page = 1;

      // listUsers is paginated; walk every page so the admin sees all users.
      while (true) {
        const { data: result, error } = await admin.auth.admin.listUsers({
          page,
          perPage,
        });
        if (error) throw error;

        users.push(...result.users.map(toPublicUser));
        if (result.users.length < perPage) break;
        page += 1;
      }

      return json({ users, count: users.length });
    }

    if (body.action === 'set-premium' || body.action === 'set-admin') {
      if (typeof body.userId !== 'string' || body.userId.length === 0) {
        return json({ error: 'userId is required' }, 400);
      }

      const { data: found, error: fetchError } =
        await admin.auth.admin.getUserById(body.userId);
      if (fetchError || !found.user) {
        return json({ error: 'User not found' }, 404);
      }

      // Always merge with existing metadata so unrelated flags are preserved.
      const metadata = { ...(found.user.app_metadata ?? {}) };

      if (body.action === 'set-premium') {
        if (typeof body.premium !== 'boolean') {
          return json({ error: 'premium must be a boolean' }, 400);
        }
        metadata.premium = body.premium;
      } else {
        if (typeof body.admin !== 'boolean') {
          return json({ error: 'admin must be a boolean' }, 400);
        }
        metadata.role = body.admin ? 'admin' : 'customer';
        metadata.admin = body.admin;
      }

      const { data: updated, error: updateError } =
        await admin.auth.admin.updateUserById(body.userId, {
          app_metadata: metadata,
        });
      if (updateError) throw updateError;

      return json({ user: toPublicUser(updated.user) });
    }

    return json(
      {
        error:
          'Unknown action. Use "list", "set-premium" or "set-admin".',
      },
      400,
    );
  } catch (error) {
    console.error('admin-users error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
