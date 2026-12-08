# Ganelaamu Supabase backend

Supabase project: `https://okapvupozbtrbaeqgqof.supabase.co`
Publishable (anon) key: `sb_publishable_AfCsX6IpwqtC52V1rIvbrg_2sE8Ui__`

Client config for the static site:

```js
const SUPABASE_URL = 'https://okapvupozbtrbaeqgqof.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_AfCsX6IpwqtC52V1rIvbrg_2sE8Ui__';
```

## Deploy

1. **Run the schema** — paste `schema.sql` into the Supabase SQL editor and run
   it (or `supabase db execute --file supabase/schema.sql`). It is idempotent,
   so re-running is safe. It creates `profiles`, `posts`, `interactions`,
   `inquiries`, `notifications`, their indexes and RLS policies, adds the
   inquiries/notifications tables to realtime, and auto-creates a profile for
   every new auth user.

2. **Create the Storage bucket** — in Storage, create a bucket named
   `transaction-csv` (private is fine; reports are written with the service
   role). Set its file size limit as needed.

3. **Set secrets** (Supabase Dashboard → Edge Functions → Secrets, or
   `supabase secrets set ...`):

   | Secret | Purpose |
   | --- | --- |
   | `SUPABASE_SERVICE_ROLE_KEY` | Injected by Supabase; required by all functions |
   | `VAPID_PUBLIC_KEY` | Web Push public key (also used in the browser subscription) |
   | `VAPID_PRIVATE_KEY` | Web Push private key |
   | `VAPID_SUBJECT` | `mailto:you@example.com` (must be a URL you control) |
   | `DELIVERY_FEE` | Optional; per-order fee for reports (default `0`) |
   | `REPORT_SECRET` | Optional; require `x-report-secret` on monthly-report |

   > **Important:** the VAPID values in `functions/notify/index.ts` are
   > **placeholders**. Generate a real pair with `npx web-push generate-vapid-keys`,
   > set them as the secrets above, and use the public key in the browser's
   > `pushManager.subscribe()` call. The function refuses to run while the
   > placeholders remain.

4. **Deploy the functions** from this directory (`app/supabase`) with the CLI:

   ```bash
   supabase link --project-ref okapvupozbtrbaeqgqof
   supabase functions deploy admin-users
   supabase functions deploy notify
   supabase functions deploy monthly-report
   ```

   `admin-users` only accepts requests carrying a valid user JWT whose
   `app_metadata.role` is `admin`, and is called with the anon/publishable key.
   Promote an admin once via the SQL editor:

   ```sql
   update auth.users
   set app_metadata = coalesce(app_metadata, '{}'::jsonb) || '{"role":"admin","admin":true}'::jsonb
   where email = 'you@example.com';
   ```

5. **Schedule `monthly-report`** — either with `pg_cron` in the SQL editor:

   ```sql
   select cron.schedule(
     'ganelaamu-monthly-report',
     '0 2 1 * *',
     $$
     select net.http_post(
       url := 'https://okapvupozbtrbaeqgqof.supabase.co/functions/v1/monthly-report',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'Authorization', 'Bearer <SERVICE_ROLE_KEY>',
         'x-report-secret', '<REPORT_SECRET>'
       ),
       body := '{}'::jsonb
     )
     $$
   );
   ```

   (`pg_cron` and `pg_net` must be enabled in Extensions first.) Or use any
   external cron service to `POST` the function URL with the same headers and
   a JSON body `{ "month": "YYYY-MM" }`. Omitting the month reports on last
   month. Each report is written to `transaction-csv/<month>/<shop>.csv` with
   upsert, so re-running is safe.

6. **Push delivery** — call `notify` on a schedule (e.g. every few minutes)
   with a `GET`/`POST` and the service-role key. It scans unpushed
   notifications, sends them via Web Push and marks them as pushed.

No deployment has been performed by these files; they are source files ready
to be applied.
