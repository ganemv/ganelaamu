-- =============================================================================
-- Ganelaamu marketplace — Supabase database schema
-- -----------------------------------------------------------------------------
-- Idempotent: safe to run repeatedly (SQL editor, `supabase db execute`, CI).
-- It creates missing objects, adds missing columns, refreshes check constraints
-- and RLS policies, and adds the two tables to the realtime publication.
-- Supabase's default privileges grant access on new public tables to
-- anon / authenticated / service_role, so no extra GRANTs are needed here.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tables
-- -----------------------------------------------------------------------------

create table if not exists public.profiles (
  id                uuid primary key references auth.users(id) on delete cascade,
  full_name         text,
  birthdate         date,
  phone             text,
  island            text,
  email             text,
  premium           boolean not null default false,
  role              text not null default 'customer',
  push_subscription jsonb,
  complete          boolean not null default false,
  created_at        timestamptz not null default now()
);

create table if not exists public.posts (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  store_slug   text,
  store_name   text,
  store_logo   text,
  item_name    text,
  caption      text,
  image        text,
  price        numeric(12, 2),
  category_slug text,
  island       text,
  availability text,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz,                 -- null = never expires (premium)
  premium      boolean not null default false,
  likes        integer not null default 0,
  reposts      integer not null default 0,
  is_repost    boolean not null default false,
  repost_of    uuid references public.posts(id) on delete set null
);

create table if not exists public.interactions (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  type       text not null,
  body       text,
  created_at timestamptz not null default now()
);

create table if not exists public.inquiries (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts(id) on delete cascade,
  seller_id  uuid not null references auth.users(id) on delete cascade,
  buyer_id   uuid not null references auth.users(id) on delete cascade,
  buyer_name text,
  message    text,
  type       text not null default 'buy_request',
  status     text not null default 'pending',
  amount     numeric(12, 2),
  delivery   boolean not null default false,
  slip_url   text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  paid_at    timestamptz
);

create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  title      text not null,
  body       text,
  read       boolean not null default false,
  pushed     boolean not null default false,
  created_at timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- 2. Idempotent alterations (add columns missing from an older version)
-- -----------------------------------------------------------------------------

alter table public.profiles add column if not exists full_name         text;
alter table public.profiles add column if not exists birthdate         date;
alter table public.profiles add column if not exists phone             text;
alter table public.profiles add column if not exists island            text;
alter table public.profiles add column if not exists email             text;
alter table public.profiles add column if not exists premium           boolean not null default false;
alter table public.profiles add column if not exists role              text not null default 'customer';
alter table public.profiles add column if not exists push_subscription jsonb;
alter table public.profiles add column if not exists complete          boolean not null default false;
alter table public.profiles add column if not exists created_at        timestamptz not null default now();

alter table public.posts add column if not exists user_id       uuid;
alter table public.posts add column if not exists store_slug    text;
alter table public.posts add column if not exists store_name    text;
alter table public.posts add column if not exists store_logo    text;
alter table public.posts add column if not exists item_name     text;
alter table public.posts add column if not exists caption       text;
alter table public.posts add column if not exists image         text;
alter table public.posts add column if not exists price         numeric(12, 2);
alter table public.posts add column if not exists category_slug text;
alter table public.posts add column if not exists island        text;
alter table public.posts add column if not exists availability  text;
alter table public.posts add column if not exists created_at    timestamptz not null default now();
alter table public.posts add column if not exists expires_at    timestamptz;
alter table public.posts add column if not exists premium       boolean not null default false;
alter table public.posts add column if not exists likes         integer not null default 0;
alter table public.posts add column if not exists reposts       integer not null default 0;
alter table public.posts add column if not exists is_repost     boolean not null default false;
alter table public.posts add column if not exists repost_of     uuid;

alter table public.interactions add column if not exists post_id    uuid;
alter table public.interactions add column if not exists user_id    uuid;
alter table public.interactions add column if not exists type       text not null default 'like';
alter table public.interactions add column if not exists body       text;
alter table public.interactions add column if not exists created_at timestamptz not null default now();

alter table public.inquiries add column if not exists post_id     uuid;
alter table public.inquiries add column if not exists seller_id   uuid;
alter table public.inquiries add column if not exists buyer_id    uuid;
alter table public.inquiries add column if not exists buyer_name  text;
alter table public.inquiries add column if not exists message     text;
alter table public.inquiries add column if not exists type        text not null default 'buy_request';
alter table public.inquiries add column if not exists status      text not null default 'pending';
alter table public.inquiries add column if not exists amount      numeric(12, 2);
alter table public.inquiries add column if not exists delivery    boolean not null default false;
alter table public.inquiries add column if not exists slip_url    text;
alter table public.inquiries add column if not exists created_at  timestamptz not null default now();
alter table public.inquiries add column if not exists accepted_at timestamptz;
alter table public.inquiries add column if not exists paid_at     timestamptz;

alter table public.notifications add column if not exists user_id    uuid;
alter table public.notifications add column if not exists title      text not null default '';
alter table public.notifications add column if not exists body       text;
alter table public.notifications add column if not exists read       boolean not null default false;
alter table public.notifications add column if not exists pushed     boolean not null default false;
alter table public.notifications add column if not exists created_at timestamptz not null default now();

-- Refresh check constraints so their definitions stay in sync.
alter table public.interactions drop constraint if exists interactions_type_check;
alter table public.interactions add  constraint interactions_type_check
  check (type in ('like', 'comment', 'share', 'repost'));

alter table public.inquiries drop constraint if exists inquiries_type_check;
alter table public.inquiries add  constraint inquiries_type_check
  check (type in ('buy_request', 'message'));

alter table public.inquiries drop constraint if exists inquiries_status_check;
alter table public.inquiries add  constraint inquiries_status_check
  check (status in ('pending', 'accepted', 'paid'));

-- -----------------------------------------------------------------------------
-- 3. Indexes
-- -----------------------------------------------------------------------------

create index if not exists posts_user_id_idx        on public.posts (user_id);
create index if not exists posts_store_slug_idx     on public.posts (store_slug);
create index if not exists posts_category_slug_idx  on public.posts (category_slug);
create index if not exists posts_island_idx         on public.posts (island);
create index if not exists posts_created_at_idx     on public.posts (created_at desc);
create index if not exists posts_expires_at_idx     on public.posts (expires_at);
create index if not exists posts_repost_of_idx      on public.posts (repost_of);

create index if not exists interactions_post_id_idx on public.interactions (post_id);
create index if not exists interactions_user_id_idx on public.interactions (user_id);
create index if not exists interactions_type_idx    on public.interactions (post_id, type);

create index if not exists inquiries_post_id_idx    on public.inquiries (post_id);
create index if not exists inquiries_seller_id_idx  on public.inquiries (seller_id);
create index if not exists inquiries_buyer_id_idx   on public.inquiries (buyer_id);
create index if not exists inquiries_status_idx     on public.inquiries (status);
create index if not exists inquiries_paid_at_idx    on public.inquiries (paid_at);

create index if not exists notifications_user_id_idx on public.notifications (user_id);
create index if not exists notifications_unpushed_idx on public.notifications (pushed, created_at);
create index if not exists profiles_island_idx        on public.profiles (island);
create index if not exists profiles_role_idx          on public.profiles (role);

-- -----------------------------------------------------------------------------
-- 4. Row Level Security
-- -----------------------------------------------------------------------------

alter table public.profiles     enable row level security;
alter table public.posts        enable row level security;
alter table public.interactions enable row level security;
alter table public.inquiries    enable row level security;
alter table public.notifications enable row level security;

-- profiles: public read, owner-only writes
drop policy if exists "profiles_public_read"  on public.profiles;
drop policy if exists "profiles_owner_insert" on public.profiles;
drop policy if exists "profiles_owner_update" on public.profiles;
drop policy if exists "profiles_owner_delete" on public.profiles;

create policy "profiles_public_read" on public.profiles
  for select to authenticated, anon using (true);
create policy "profiles_owner_insert" on public.profiles
  for insert to authenticated with check (auth.uid() = id);
create policy "profiles_owner_update" on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "profiles_owner_delete" on public.profiles
  for delete to authenticated using (auth.uid() = id);

-- posts: public read, seller-only writes
drop policy if exists "posts_public_read"    on public.posts;
drop policy if exists "posts_owner_insert"   on public.posts;
drop policy if exists "posts_owner_update"   on public.posts;
drop policy if exists "posts_owner_delete"   on public.posts;

create policy "posts_public_read" on public.posts
  for select to authenticated, anon using (true);
create policy "posts_owner_insert" on public.posts
  for insert to authenticated with check (auth.uid() = user_id);
create policy "posts_owner_update" on public.posts
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "posts_owner_delete" on public.posts
  for delete to authenticated using (auth.uid() = user_id);

-- interactions: public read, users create/remove their own
drop policy if exists "interactions_public_read"  on public.interactions;
drop policy if exists "interactions_owner_insert" on public.interactions;
drop policy if exists "interactions_owner_delete" on public.interactions;

create policy "interactions_public_read" on public.interactions
  for select to authenticated, anon using (true);
create policy "interactions_owner_insert" on public.interactions
  for insert to authenticated with check (auth.uid() = user_id);
create policy "interactions_owner_delete" on public.interactions
  for delete to authenticated using (auth.uid() = user_id);

-- inquiries: buyer creates, both parties read; seller accepts; buyer pays
drop policy if exists "inquiries_participants_read"   on public.inquiries;
drop policy if exists "inquiries_buyer_insert"        on public.inquiries;
drop policy if exists "inquiries_seller_accept"       on public.inquiries;
drop policy if exists "inquiries_buyer_pay"           on public.inquiries;

create policy "inquiries_participants_read" on public.inquiries
  for select to authenticated
  using (auth.uid() = seller_id or auth.uid() = buyer_id);

create policy "inquiries_buyer_insert" on public.inquiries
  for insert to authenticated
  with check (auth.uid() = buyer_id and buyer_id <> seller_id);

create policy "inquiries_seller_accept" on public.inquiries
  for update to authenticated
  using (auth.uid() = seller_id)
  with check (status = 'accepted');

create policy "inquiries_buyer_pay" on public.inquiries
  for update to authenticated
  using (auth.uid() = buyer_id)
  with check (
    status = 'paid'
    and slip_url is not null
    and length(trim(slip_url)) > 0
  );

-- notifications: owner-only read / mark-as-read
drop policy if exists "notifications_owner_read"   on public.notifications;
drop policy if exists "notifications_owner_update" on public.notifications;

create policy "notifications_owner_read" on public.notifications
  for select to authenticated using (auth.uid() = user_id);
create policy "notifications_owner_update" on public.notifications
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 5. Realtime (inquiries + notifications)
-- -----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'inquiries'
    ) then
      alter publication supabase_realtime add table public.inquiries;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      alter publication supabase_realtime add table public.notifications;
    end if;
  end if;
end $$;

-- Realtime needs replica identity for UPDATE/DELETE payloads.
alter table public.inquiries     replica identity full;
alter table public.notifications replica identity full;

-- -----------------------------------------------------------------------------
-- 6. Auto-create a profile when an auth user signs up
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, phone)
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'full_name',
    new.raw_user_meta_data ->> 'phone'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
