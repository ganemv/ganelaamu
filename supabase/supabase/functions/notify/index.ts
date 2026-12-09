// Supabase Edge Function (Deno): drain unsent push notifications.
//
// For every notifications row with pushed = false it loads the browser's
// push_subscription from profiles, sends a Web Push message with VAPID keys,
// then flags the row as pushed. Failures are logged and left unpushed so a
// later run retries them; users without a subscription are simply skipped.

import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'https://esm.sh/webpush@3.0.2';

// ---------------------------------------------------------------------------
// VAPID configuration
// ---------------------------------------------------------------------------
// !! REPLACE THESE PLACEHOLDERS WITH REAL VALUES IN SUPABASE SECRETS !!
// Generate a key pair locally with:   npx web-push generate-vapid-keys
// VAPID_PUBLIC_KEY must also be passed to the browser when it calls
// pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: ... }).
// VAPID_SUBJECT must be a mailto: or https: URL you control.
const VAPID_PUBLIC_KEY =
  Deno.env.get('VAPID_PUBLIC_KEY') ?? 'REPLACE_WITH_VAPID_PUBLIC_KEY';
const VAPID_PRIVATE_KEY =
  Deno.env.get('VAPID_PRIVATE_KEY') ?? 'REPLACE_WITH_VAPID_PRIVATE_KEY';
const VAPID_SUBJECT =
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:REPLACE_WITH_ADMIN_EMAIL';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

type PushSubscriptionShape = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

type NotificationRow = {
  id: string;
  user_id: string;
  title: string;
  body: string | null;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function keysArePlaceholders(): boolean {
  return (
    VAPID_PUBLIC_KEY.startsWith('REPLACE_WITH') ||
    VAPID_PRIVATE_KEY.startsWith('REPLACE_WITH') ||
    VAPID_SUBJECT.startsWith('mailto:REPLACE_WITH')
  );
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405);
  }

  try {
    if (keysArePlaceholders()) {
      throw new Error(
        'VAPID keys are still placeholders. Set VAPID_PUBLIC_KEY, ' +
          'VAPID_PRIVATE_KEY and VAPID_SUBJECT before invoking notify.',
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    }

    // Service role bypasses RLS so we can read every user's subscription.
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: pending, error: pendingError } = await admin
      .from('notifications')
      .select('id, user_id, title, body')
      .eq('pushed', false)
      .order('created_at', { ascending: true })
      .limit(100);

    if (pendingError) throw pendingError;

    let sent = 0;
    let skipped = 0;
    let failed = 0;

    for (const notification of (pending ?? []) as NotificationRow[]) {
      const { data: profile, error: profileError } = await admin
        .from('profiles')
        .select('push_subscription')
        .eq('id', notification.user_id)
        .maybeSingle();

      if (profileError) {
        console.error(`notify: profile lookup failed for ${notification.id}`, profileError);
        failed += 1;
        continue;
      }

      const subscription = profile?.push_subscription as
        | unknown
        | null;

      // No subscription yet (user never enabled notifications): nothing to
      // deliver, so drain the row instead of retrying it forever.
      if (
        !subscription ||
        typeof (subscription as PushSubscriptionShape).endpoint !== 'string'
      ) {
        await admin
          .from('notifications')
          .update({ pushed: true })
          .eq('id', notification.id);
        skipped += 1;
        continue;
      }

      try {
        const payload = JSON.stringify({
          title: notification.title,
          body: notification.body ?? '',
          url: '/notifications',
        });

        await webpush.sendNotification(
          subscription as Parameters<typeof webpush.sendNotification>[0],
          payload,
          {
            vapidDetails: {
              subject: VAPID_SUBJECT,
              publicKey: VAPID_PUBLIC_KEY,
              privateKey: VAPID_PRIVATE_KEY,
            },
          },
        );

        await admin
          .from('notifications')
          .update({ pushed: true })
          .eq('id', notification.id);
        sent += 1;
      } catch (sendError) {
        // Expired (404/410) subscriptions could be removed here; leaving the
        // row unpushed allows a controlled retry on the next invocation.
        console.error(`notify: send failed for ${notification.id}`, sendError);
        failed += 1;
      }
    }

    return json({
      processed: (pending ?? []).length,
      sent,
      skipped,
      failed,
    });
  } catch (error) {
    console.error('notify error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
