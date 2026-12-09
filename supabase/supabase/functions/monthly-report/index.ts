// Supabase Edge Function (Deno): monthly delivery-sales report.
//
// POST { "month": "YYYY-MM" }   (or omit the body to use last month)
// GET  ?month=YYYY-MM           (handy for external cron jobs)
//
// Selects paid inquiries with delivery = true in that month, groups them by
// shop, writes one CSV per shop into the Storage bucket `transaction-csv` at
// `${month}/${shop}.csv`, and upserts so re-running is safe (idempotent).

import { createClient } from 'jsr:@supabase/supabase-js@2';

const BUCKET = 'transaction-csv';

// Per-order delivery fee used for the report. Override with the DELIVERY_FEE
// secret (e.g. 5) if your marketplace charges a different amount.
const DELIVERY_FEE = Number(Deno.env.get('DELIVERY_FEE') ?? '0');

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-report-secret',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
};

const HEADERS = [
  'shop',
  'seller_id',
  'inquiry_id',
  'buyer',
  'item',
  'amount',
  'delivery_fee',
  'total',
  'paid_at',
];

type ReportRow = {
  id: string;
  seller_id: string;
  buyer_name: string | null;
  amount: number | string | null;
  paid_at: string | null;
  post: {
    item_name: string | null;
    store_name: string | null;
    store_slug: string | null;
  } | null;
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function resolveMonth(input: string): string {
  if (input) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input)) {
      throw new Error('month must be in YYYY-MM format (e.g. 2026-11)');
    }
    return input;
  }
  // Scheduled runs without an explicit month report on the previous month.
  const now = new Date();
  const lastMonth = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1),
  );
  const year = lastMonth.getUTCFullYear();
  const month = String(lastMonth.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function monthBounds(month: string): { from: string; to: string } {
  const [year, monthNumber] = month.split('-').map(Number);
  const from = new Date(Date.UTC(year, monthNumber - 1, 1));
  const to = new Date(Date.UTC(year, monthNumber, 1)); // first of next month
  return { from: from.toISOString(), to: to.toISOString() };
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST' && req.method !== 'GET') {
    return json({ error: 'Method not allowed; use POST or GET' }, 405);
  }

  try {
    // Optional shared secret for scheduled invocations. Set REPORT_SECRET to
    // enable it; cron callers then send header `x-report-secret: <value>`.
    const reportSecret = Deno.env.get('REPORT_SECRET');
    if (
      reportSecret &&
      req.headers.get('x-report-secret') !== reportSecret
    ) {
      return json({ error: 'Unauthorized' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    }

    let body: { month?: string } = {};
    if (req.method === 'POST') {
      try {
        body = (await req.json()) as { month?: string };
      } catch {
        body = {}; // an empty body means "last month"
      }
    }

    const month = resolveMonth(
      body.month ?? new URL(req.url).searchParams.get('month') ?? '',
    );
    const { from, to } = monthBounds(month);

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data, error } = await admin
      .from('inquiries')
      .select(
        'id, seller_id, buyer_name, amount, paid_at, post:posts!inner(item_name, store_name, store_slug)',
      )
      .eq('status', 'paid')
      .eq('delivery', true)
      .gte('paid_at', from)
      .lt('paid_at', to);

    if (error) throw error;

    const rows = (data ?? []) as unknown as ReportRow[];

    // Group by shop; `slug` is used in the Storage object path.
    const groups = new Map<
      string,
      { shopName: string; rows: ReportRow[] }
    >();
    for (const row of rows) {
      if (!row.paid_at) continue; // defensive: status paid should always have one
      const shopName =
        row.post?.store_name ||
        row.post?.store_slug ||
        `Seller ${row.seller_id.slice(0, 8)}`;
      const slug =
        slugify(row.post?.store_slug || shopName) ||
        `seller-${row.seller_id.slice(0, 8)}`;

      const existing = groups.get(slug);
      if (existing) {
        existing.rows.push(row);
      } else {
        groups.set(slug, { shopName, rows: [row] });
      }
    }

    const uploaded: string[] = [];

    for (const [slug, group] of groups.entries()) {
      const lines = [HEADERS.join(',')];

      for (const row of group.rows) {
        const amount = Number(row.amount ?? 0);
        const total = amount + DELIVERY_FEE;
        lines.push(
          [
            group.shopName,
            row.seller_id,
            row.id,
            row.buyer_name ?? '',
            row.post?.item_name ?? '',
            amount.toFixed(2),
            DELIVERY_FEE.toFixed(2),
            total.toFixed(2),
            row.paid_at,
          ]
            .map(csvCell)
            .join(','),
        );
      }

      // BOM keeps Excel happy with UTF-8 shop/buyer names; CRLF is standard CSV.
      const csv = `\uFEFF${lines.join('\r\n')}\r\n`;
      const path = `${month}/${slug}.csv`;

      const { error: uploadError } = await admin.storage
        .from(BUCKET)
        .upload(path, csv, {
          contentType: 'text/csv; charset=utf-8',
          upsert: true, // idempotent: re-running overwrites the same file
        });

      if (uploadError) {
        console.error(`monthly-report: upload failed for ${path}`, uploadError);
        throw uploadError;
      }
      uploaded.push(path);
    }

    return json({
      month,
      rows: rows.length,
      shops: uploaded.length,
      files: uploaded,
    });
  } catch (error) {
    console.error('monthly-report error:', error);
    return json(
      { error: error instanceof Error ? error.message : 'Internal error' },
      500,
    );
  }
});
