-- Run in the Supabase SQL editor (or via `supabase db push`) on a fresh
-- project. Backs the account / products / purchase history / owned products
-- pages: a product is something a user can buy (a report, a database
-- tier, ...); a purchase links a user to a product they own.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  -- Where the gated content lives once owned, e.g. a storage path or
  -- external URL to the report/data file. Null means "contact to access".
  content_url text,
  -- 'bundle' groups the report/database access tiers (Professional,
  -- Enterprise) shown together for comparison on the Products page;
  -- 'item' is everything bought on its own (one-time purchases, and any
  -- a-la-carte enterprise-level item like a single corridor).
  kind text not null default 'item' check (kind in ('bundle', 'item')),
  created_at timestamptz not null default now()
);

-- Prices live in their own table, selectable only by signed-in users -
-- this is the only place a price exists, so the public marketing pages
-- (which never query it) can't surface one, and a signed-out visitor
-- hitting the API directly gets nothing back either; UI gating alone
-- wouldn't stop that, since the anon key is public. A product with no row
-- here is "contact us" everywhere it's listed, on both the public and the
-- signed-in pages - covers the Enterprise bundle and any a-la-carte
-- enterprise-level item without a separate flag to keep in sync.
create table if not exists public.product_prices (
  product_id uuid primary key references public.products (id) on delete cascade,
  price_cents integer not null,
  created_at timestamptz not null default now()
);

create table if not exists public.purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  purchased_at timestamptz not null default now(),
  unique (user_id, product_id)
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_prices enable row level security;
alter table public.purchases enable row level security;

-- Profiles: a user can read and update only their own row.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Products: the catalog is public (needed for the marketing/purchase page).
drop policy if exists "products_select_all" on public.products;
create policy "products_select_all" on public.products
  for select using (true);

-- Prices: signed-in users only (see the comment on the table above).
drop policy if exists "product_prices_select_authenticated" on public.product_prices;
create policy "product_prices_select_authenticated" on public.product_prices
  for select using (auth.role() = 'authenticated');

-- Purchases: a user can see only their own purchase history.
drop policy if exists "purchases_select_own" on public.purchases;
create policy "purchases_select_own" on public.purchases
  for select using (auth.uid() = user_id);

-- Auto-create a profile row when a new auth user signs up.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Seed the Global Remittances Report & Database catalog (see SubscribeView.vue
-- for the matching public descriptions). Open Access isn't a row here - it's
-- free for everyone and has nothing to purchase or own, so it stays a plain
-- description on the Subscribe page.
insert into public.products (slug, name, description, kind) values
  (
    'professional-bundle',
    'Professional Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026, for one named user.',
    'bundle'
  ),
  (
    'enterprise-bundle',
    'Enterprise Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026 with 2027 forecast, and the full bilateral remittance matrix (10,600+ corridors), for up to 10 users.',
    'bundle'
  ),
  (
    'grr-report',
    'Remittances Report + Insights + Regional Annexes',
    'The December 2026 edition of the Global Remittances Report, one-time purchase.',
    'item'
  ),
  (
    'country-time-series',
    'Country time series (2000-2026)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for about 200 countries, one-time purchase.',
    'item'
  ),
  (
    'bilateral-remittance-matrix',
    'Bilateral remittance matrix (10,600+ corridors)',
    'The full bilateral remittance matrix, estimating flows across more than 10,600 corridors - an enterprise-level item, available on request.',
    'item'
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  kind = excluded.kind;

insert into public.product_prices (product_id, price_cents)
select id, price_cents
from public.products
join (
  values
    ('professional-bundle', 109500),
    ('grr-report', 19500),
    ('country-time-series', 99500)
) as prices (slug, price_cents) using (slug)
on conflict (product_id) do nothing;

-- Temporary $5 item for exercising the Stripe checkout + webhook end to
-- end with a real test-mode payment. Not part of the real catalog - safe
-- to delete (the row and this block) once you've confirmed a test
-- purchase shows up as owned.
insert into public.products (slug, name, description, kind) values
  ('test-item', 'Test item', 'A $5 item for testing checkout - not a real product.', 'item')
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  kind = excluded.kind;

insert into public.product_prices (product_id, price_cents)
select id, 500 from public.products where slug = 'test-item'
on conflict (product_id) do update set price_cents = excluded.price_cents;
