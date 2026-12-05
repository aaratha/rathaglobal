-- Run in the Supabase SQL editor (or via `supabase db push`) on a fresh
-- project. Backs the account / products / purchase history / owned products
-- pages: a product is something a user can access (a report, a database
-- tier, ...); a purchase links a user to a product they own. A product is
-- one of three things, decided by which of content_url/storage_path is set:
--   - content_url set: open access - a public/ path anyone can open
--     straight from the Products page, no account or purchase needed.
--   - storage_path set: a paid one-time file - lives in the private
--     product-files Storage bucket below, and is only readable by a user
--     with a matching purchases row (see the storage.objects policy).
--     OwnedProductsView mints a short-lived signed URL for it on click -
--     there's no self-serve checkout yet, so the purchases row itself is
--     inserted by hand once payment's arranged outside this schema.
--   - neither set: "request via email" - nothing to open yet (a bundle, or
--     an item that's contact-only regardless of payment).
-- Separately, tier ('open' | 'professional' | 'enterprise') is just which
-- column a product lists under on the Products page - orthogonal to the
-- above, since e.g. grr-report is self-serve but still a professional-tier
-- item.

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
  -- Open access: a public/ path (or external URL) anyone can open from
  -- the Products page. See the file header for how this, storage_path and
  -- "neither" are handled differently.
  content_url text,
  created_at timestamptz not null default now()
);

-- Which column a product lists under on the Products page. Independent of
-- content_url/storage_path - e.g. grr-report is a 'professional'-tier item
-- that happens to be self-serve, same tier as professional-bundle which
-- isn't. Added via ALTER for the same reason storage_path is below.
alter table public.products add column if not exists tier text;

alter table public.products drop constraint if exists products_tier_valid;
alter table public.products add constraint products_tier_valid
  check (tier is null or tier in ('open', 'professional', 'enterprise'));

-- Paid one-time file: its object path inside the private product-files
-- Storage bucket, e.g. 'grr-report/global-remittances-report-2026.pdf'.
-- Readable only by a user with a matching purchases row (see the
-- storage.objects policy below), via a signed URL minted on demand -
-- never exposed as a direct link the way content_url is. Added via ALTER
-- rather than inline above so this also lands on a products table that
-- already existed before storage_path did.
alter table public.products add column if not exists storage_path text;

alter table public.products drop constraint if exists products_content_url_or_storage_path_not_both;
alter table public.products add constraint products_content_url_or_storage_path_not_both
  check (content_url is null or storage_path is null);

-- Private bucket for paid one-time files (see storage_path above). Not
-- public - every read goes through the policy below, never a bare URL.
insert into storage.buckets (id, name, public)
values ('product-files', 'product-files', false)
on conflict (id) do nothing;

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

-- product-files Storage objects: readable only by a signed-in user who
-- owns the product that object belongs to - the same check
-- createSignedUrl() runs before it'll mint a URL, so there's no separate
-- "download" endpoint to keep in sync with purchases. storage.objects.name
-- is the full object path, matched 1:1 against products.storage_path.
drop policy if exists "product_files_select_if_purchased" on storage.objects;
create policy "product_files_select_if_purchased" on storage.objects
  for select using (
    bucket_id = 'product-files'
    and exists (
      select 1
      from public.purchases pu
      join public.products pr on pr.id = pu.product_id
      where pu.user_id = auth.uid()
        and pr.storage_path = storage.objects.name
    )
  );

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
-- SubscribeView.vue for the matching public descriptions).
--
-- The two Open Access items get a content_url below - a path under
-- public/products/<slug>/ - so drop the actual files there under these
-- names before running this.
--
-- grr-report and country-time-series get a storage_path instead - upload
-- the actual files to the private product-files bucket (Storage ->
-- product-files in the dashboard) at these exact object paths before
-- anyone with a purchases row tries to open one.
insert into public.products (slug, name, description, content_url, storage_path, tier) values
  (
    'open-access-report',
    'Global Remittances Report (Open Access)',
    'The Remittances Report, 2000-2024 edition - free for everyone.',
    '/products/open-access-report/report.pdf',
    null,
    'open'
  ),
  (
    'open-access-data',
    'Country Remittances Data (Open Access)',
    'Inward and outward remittances by country, 2000-2024 - free for everyone.',
    '/products/open-access-data/data.csv',
    null,
    'open'
  ),
  (
    'professional-bundle',
    'Professional Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026, for one named user.',
    null,
    null,
    'professional'
  ),
  (
    'grr-report',
    'Remittances Report + Insights + Regional Annexes',
    'The December 2026 edition of the Global Remittances Report, one-time purchase.',
    null,
    'grr-report/global-remittances-report-2026.pdf',
    'professional'
  ),
  (
    'country-time-series',
    'Country time series (2000-2026)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for 218 economies, one-time purchase.',
    null,
    'country-time-series/country-time-series-2000-2026.csv',
    'professional'
  ),
  (
    'enterprise-bundle',
    'Enterprise Bundle',
    'Remittances Report + Insights + Regional Annexes, 2000-2026 with 2027 forecast, and the full bilateral remittance matrix (about 11,100 corridors), for up to 10 users.',
    null,
    null,
    'enterprise'
  ),
  (
    'bilateral-remittance-matrix',
    'Bilateral remittance matrix (about 11,100 corridors)',
    'The full bilateral remittance matrix, estimating flows across about 11,100 corridors - an enterprise-level item, available on request.',
    null,
    null,
    'enterprise'
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  content_url = excluded.content_url,
  storage_path = excluded.storage_path,
  tier = excluded.tier;
