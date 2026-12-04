-- Run in the Supabase SQL editor (or via `supabase db push`) on a fresh
-- project. Backs the account / products / purchase history / owned products
-- pages: a product is something a user can access (a report, a database
-- tier, ...); a purchase links a user to a product they own. Products with
-- content_url set are open access - anyone can open them straight from the
-- Products page, no account or purchase needed. Products with no
-- content_url are "request via email" - there's no self-serve checkout
-- yet, so access is granted by hand (insert a purchases row once payment's
-- arranged) and shows up for that user on the owned-products page.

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
  -- Where the content lives, e.g. a storage path or external URL to the
  -- report/data file. Set means "open access, anyone can open it from the
  -- Products page"; null means "request via email".
  content_url text,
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
alter table public.purchases enable row level security;

-- Profiles: a user can read and update only their own row.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- Products: the catalog is public (needed for the marketing/products page).
drop policy if exists "products_select_all" on public.products;
create policy "products_select_all" on public.products
  for select using (true);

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

-- Seed the Global Remittances Report & Database catalog (see
-- SubscribeView.vue for the matching public descriptions). The two Open
-- Access items get a content_url below (fill in the real storage/external
-- URL before running this) so they're directly accessible from the
-- Products page; everything else is request-via-email until there's a
-- self-serve checkout.
insert into public.products (slug, name, description, content_url) values
  (
    'open-access-report',
    'Global Remittances Report (Open Access)',
    'The Remittances Report, 2000-2024 edition - free for everyone.',
    'https://example.com/replace-with-open-access-report-url'
  ),
  (
    'open-access-data',
    'Country Remittances Data (Open Access)',
    'Inward and outward remittances by country, 2000-2024 - free for everyone.',
    'https://example.com/replace-with-open-access-data-url'
  ),
  (
    'professional-bundle',
    'Professional Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026, for one named user.',
    null
  ),
  (
    'enterprise-bundle',
    'Enterprise Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026 with 2027 forecast, and the full bilateral remittance matrix (10,600+ corridors), for up to 10 users.',
    null
  ),
  (
    'grr-report',
    'Remittances Report + Insights + Regional Annexes',
    'The December 2026 edition of the Global Remittances Report, one-time purchase.',
    null
  ),
  (
    'country-time-series',
    'Country time series (2000-2026)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for about 200 countries, one-time purchase.',
    null
  ),
  (
    'bilateral-remittance-matrix',
    'Bilateral remittance matrix (10,600+ corridors)',
    'The full bilateral remittance matrix, estimating flows across more than 10,600 corridors - an enterprise-level item, available on request.',
    null
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  content_url = excluded.content_url;
