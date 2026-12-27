-- Run in the Supabase SQL editor (or via `supabase db push`) on a fresh
-- project. Backs the account / products / purchase history / owned products
-- pages: a product is something a user can access (a report, a database
-- tier, ...); a purchase links a user to a product they own. A product is
-- one of two things, decided by which of content_url/storage_path is set:
--   - content_url set: a public/ path anyone can open straight from the
--     Products page, no account or purchase needed - reserved for
--     something that genuinely shouldn't be gated at all. Not used by any
--     seeded product below.
--   - storage_path set: lives in the private product-files Storage bucket
--     below, and is only readable by a user with a matching purchases row
--     (see the storage.objects policy), so it's also where every
--     watermarked PDF comes from (download-product Edge Function). This
--     is how both paid items and the free/open-access ones work now - see
--     handle_new_user() below for how an open-access purchases row gets
--     granted automatically. OwnedProductsView calls download-product
--     for these on click; there's no self-serve checkout for paid items
--     yet, so that purchases row is inserted by hand once payment's
--     arranged outside this schema.
--   - neither set: "request via email" - nothing to open yet (a bundle, or
--     an item that's contact-only regardless of payment).
-- Separately, tier ('open' | 'professional' | 'enterprise') is just which
-- column a product lists under on the Products page - orthogonal to the
-- above, since e.g. grr-report is self-serve but still a professional-tier
-- item. tier = 'open' additionally means every signed-in user gets a
-- purchases row for it automatically (see handle_new_user()).

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

-- Collected at signup (see SignupView.vue) - the same name/company/
-- country a standalone lead-capture form would ask for, but gathered
-- once at account creation instead of per download. Added via ALTER for
-- the same reason storage_path below is.
alter table public.profiles add column if not exists company text;
alter table public.profiles add column if not exists country text;

-- The optional "send me news about new editions and events" checkbox on
-- signup (see PrivacyPolicyView.vue's "Marketing emails" choice) - the
-- *_at columns are the consent/opt-out record the privacy notice
-- promises to keep, not just the current boolean. This table plus a
-- `where marketing_opt_in` filter on a join to auth.users for the email
-- address is the mailing list itself - no separate table duplicating
-- emails that already live in auth.users.
alter table public.profiles add column if not exists marketing_opt_in boolean not null default false;
alter table public.profiles add column if not exists marketing_opt_in_at timestamptz;
alter table public.profiles add column if not exists marketing_unsubscribed_at timestamptz;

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

-- Whether the product shows on the public site (Publications, its detail
-- page, the cart). false = a private custom bundle for a licence agreed
-- outside the site: its owners still see and download it under Your
-- products and Purchase history. Unlisted rows are still readable through
-- the API like every product row, so never put a client's name in one.
alter table public.products add column if not exists listed boolean not null default true;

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
-- For a file that isn't a PDF (a CSV), download-product also zips every
-- other file in the same folder (e.g. the Excel edition next to the CSV),
-- once the caller's own read of storage_path has passed the policy below.
-- So a product's folder holds only that product's files.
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
  -- Nullable, on delete set null: see "Account deletion" at the end.
  user_id uuid references auth.users (id) on delete set null,
  product_id uuid not null references public.products (id) on delete cascade,
  purchased_at timestamptz not null default now(),
  unique (user_id, product_id)
);

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.purchases enable row level security;

-- Profiles: a user can read, update, and (see updateProfile() in
-- useAuth.ts, which upserts) insert only their own row - insert matters
-- for a user whose row is somehow missing despite handle_new_user(),
-- so CompleteProfileView.vue's save isn't a silent no-op for them.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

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

-- Auto-create a profile row when a new auth user signs up, and grant them
-- a purchases row for every open-access product - the signup form is the
-- lead-capture step (name/company/country, same info a standalone
-- download form would ask for), so from here on an open-access item is
-- opened the same gated, watermarked way a paid one is, via
-- download-product.
--
-- full_name falls back to 'name' because that's the key an OAuth
-- provider's metadata actually uses (Google/Azure never set 'full_name'
-- themselves) - company/country have no such fallback since no provider
-- supplies them at all. Whatever's still null after this is exactly what
-- CompleteProfileView.vue (via the router guard) asks the user for -
-- nothing they already gave an auth provider gets asked twice.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_marketing_opt_in boolean := coalesce((new.raw_user_meta_data ->> 'marketing_opt_in')::boolean, false);
begin
  insert into public.profiles (id, full_name, company, country, marketing_opt_in, marketing_opt_in_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'company',
    new.raw_user_meta_data ->> 'country',
    v_marketing_opt_in,
    case when v_marketing_opt_in then now() else null end
  );

  insert into public.purchases (user_id, product_id)
  select new.id, p.id from public.products p where p.tier = 'open'
  on conflict (user_id, product_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keeps marketing_opt_in_at/marketing_unsubscribed_at correct no matter
-- how marketing_opt_in gets toggled later (there's no account-settings
-- UI for it yet, but a plain profiles update from one is all it'll ever
-- need) - callers only ever have to set the boolean itself.
create or replace function public.stamp_marketing_opt_in()
returns trigger
language plpgsql
as $$
begin
  if new.marketing_opt_in is distinct from old.marketing_opt_in then
    if new.marketing_opt_in then
      new.marketing_opt_in_at := now();
      new.marketing_unsubscribed_at := null;
    else
      new.marketing_unsubscribed_at := now();
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists on_profiles_marketing_opt_in_change on public.profiles;

create trigger on_profiles_marketing_opt_in_change
  before update on public.profiles
  for each row execute function public.stamp_marketing_opt_in();

-- Backfills a profiles row for any existing auth.users row missing one -
-- handle_new_user() only fires going forward, at signup, so this covers
-- whatever got out of sync before (or by some means other than signup)
-- the same way the open-access purchases backfill above does. Safe and
-- idempotent to rerun. Whatever's still null afterward (full_name here;
-- company/country never came from anywhere but the signup form itself)
-- is exactly what CompleteProfileView.vue will ask that user for the
-- next time they hit a gated page.
insert into public.profiles (id, full_name)
select u.id, coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;

-- Seed the Global Remittances Report & Database catalog (see
-- SubscribeView.vue for the matching public descriptions).
--
-- open-access-data (the free-tier country time series CSV) was dropped
-- from the catalog - also removes it from a database that still has it
-- from before. Cascades to purchases automatically (see that table's own
-- foreign key); the matching storage object (open-access-data/data.csv)
-- isn't deleted here, since that needs the Storage API, not SQL.
delete from public.products where slug = 'open-access-data';

-- Every item below gets a storage_path - upload the actual files to the
-- private product-files bucket (Storage -> product-files in the
-- dashboard) at these exact object paths before anyone with a purchases
-- row tries to open one.
insert into public.products (slug, name, description, content_url, storage_path, tier) values
  (
    'open-access-report',
    'Global Remittances Report',
    'Remittances and Diaspora Finance in a Fractured World: A Trillion Dollars and Rising. December 2026 edition, with headline global and regional figures, free to download.',
    null,
    'open-access-report/report.pdf',
    'open'
  ),
  (
    'professional-bundle',
    'Professional Bundle',
    'Global Remittances Report Pro (December 2026 edition), with 2026 estimates and a 2027 forecast, and Country Time Series Pro (2000-2026), for one named user.',
    null,
    null,
    'professional'
  ),
  (
    'grr-report',
    'Global Remittances Report Pro',
    'The December 2026 edition of the Global Remittances Report, with 2026 estimates and a 2027 forecast.',
    null,
    'grr-report/global-remittances-report-2026.pdf',
    'professional'
  ),
  (
    'country-time-series',
    'Country Time Series Pro (2000-2026)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for 218 economies.',
    null,
    'country-time-series/country-time-series-2000-2026.csv',
    'professional'
  ),
  -- The Enterprise version adds the 2027 forecast, so it's its own item
  -- with its own file: the Pro file can never carry the forecast by
  -- accident, and the Enterprise Bundle points here instead (bundle_items
  -- below).
  (
    'country-time-series-enterprise',
    'Country Time Series Enterprise (2000-2026, 2027 Forecast)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for 218 economies, with a 2027 forecast.',
    null,
    'country-time-series-enterprise/country-time-series-2000-2027.csv',
    'enterprise'
  ),
  (
    'enterprise-bundle',
    'Enterprise Bundle',
    'Global Remittances Report Pro (December 2026 and June 2027 editions), with 2026 estimates and a 2027 forecast, Country Time Series Enterprise (2000-2026, with a 2027 forecast), and the full bilateral remittance matrix (9,369 corridors), for up to 10 users.',
    null,
    null,
    'enterprise'
  ),
  (
    'bilateral-remittance-matrix',
    'Bilateral Remittance Matrix',
    'The full bilateral remittance matrix, estimating flows across 9,369 corridors - an enterprise-level item, available on request.',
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

-- Backfills open-access purchases for every existing user (handle_new_user
-- above only grants them going forward, at signup) - safe and idempotent
-- to rerun, including after adding a new open-tier product later.
insert into public.purchases (user_id, product_id)
select u.id, p.id
from auth.users u
cross join public.products p
where p.tier = 'open'
on conflict (user_id, product_id) do nothing;

-- Licensing: a bundle purchased once but used by up to `seats` separate
-- people (e.g. an Enterprise Bundle for a 10-person team). A license is
-- the purchase itself; each license_seats row is one invited person,
-- identified later by invite_token. Claiming a seat (claim_license_seat
-- below) inserts ordinary purchases rows for the bundle and everything
-- bundle_items says it includes - that's the only effect it has, so
-- nothing downstream (OwnedProductsView, the storage.objects policy,
-- isOwned() on the Products page) needs to know licenses or seats exist;
-- they only ever look at purchases, same as a hand-granted purchase.
create table if not exists public.licenses (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  seats integer not null check (seats > 0),
  purchased_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists public.license_seats (
  id uuid primary key default gen_random_uuid(),
  license_id uuid not null references public.licenses (id) on delete cascade,
  -- The invite link is "/invite/<invite_token>" - knowing the token is
  -- what grants the ability to claim this one seat (see
  -- get_invite_preview/claim_license_seat below), so it's never exposed
  -- through a table-level select policy, only through those two
  -- functions, each of which takes it as an explicit parameter.
  invite_token text not null unique default gen_random_uuid()::text,
  invited_email text,
  user_id uuid references auth.users (id) on delete set null,
  -- Assigned at claim time (see claim_license_seat) - null until then.
  license_number text unique,
  status text not null default 'invited' check (status in ('invited', 'active', 'revoked')),
  invited_at timestamptz not null default now(),
  claimed_at timestamptz,
  unique (license_id, user_id)
);

-- Which products a bundle unlocks. Claiming an enterprise-bundle seat
-- grants the bundle product itself plus every item row here for that
-- bundle (grr-report, country-time-series-enterprise,
-- bilateral-remittance-matrix),
-- not just "Enterprise Bundle" as a standalone row.
create table if not exists public.bundle_items (
  bundle_product_id uuid not null references public.products (id) on delete cascade,
  item_product_id uuid not null references public.products (id) on delete cascade,
  primary key (bundle_product_id, item_product_id)
);

alter table public.licenses enable row level security;
alter table public.license_seats enable row level security;
alter table public.bundle_items enable row level security;

-- Licenses: visible to whoever purchased them (a future "manage my
-- team's seats" page would read this).
drop policy if exists "licenses_select_own" on public.licenses;
create policy "licenses_select_own" on public.licenses
  for select using (auth.uid() = purchased_by);

-- License seats: a claimed seat is visible to the person who claimed it
-- and to whoever purchased the license - deliberately no policy lets
-- anyone look a seat up by invite_token (that's what the two functions
-- below are for, so an unclaimed seat's token/email can't be enumerated).
drop policy if exists "license_seats_select_own" on public.license_seats;
create policy "license_seats_select_own" on public.license_seats
  for select using (
    auth.uid() = user_id
    or auth.uid() = (select purchased_by from public.licenses where id = license_id)
  );

-- Bundle items: just a mapping table, nothing sensitive in it.
drop policy if exists "bundle_items_select_all" on public.bundle_items;
create policy "bundle_items_select_all" on public.bundle_items
  for select using (true);

-- Lets the invite page show what someone's being invited to (product
-- name) and whether the link's already been used, before they've signed
-- in - without a select policy on license_seats that would let the token
-- or invited_email leak through an unrelated query.
create or replace function public.get_invite_preview(p_token text)
returns table (product_name text, product_slug text, status text)
language sql
security definer
set search_path = public
stable
as $$
  select pr.name, pr.slug, ls.status
  from public.license_seats ls
  join public.licenses li on li.id = ls.license_id
  join public.products pr on pr.id = li.product_id
  where ls.invite_token = p_token;
$$;

-- Claims a seat for the signed-in user: assigns a license_number and
-- grants purchases rows for the bundle and its bundle_items. Idempotent
-- for the same user re-visiting their own already-claimed link; rejects
-- anyone else trying to claim an already-active or revoked seat.
create or replace function public.claim_license_seat(p_token text)
returns public.license_seats
language plpgsql
security definer
set search_path = public
as $$
declare
  v_seat public.license_seats;
  v_license_part text;
  v_seat_number int;
begin
  if auth.uid() is null then
    raise exception 'You must be signed in to claim an invite.';
  end if;

  select * into v_seat from public.license_seats where invite_token = p_token for update;

  if not found then
    raise exception 'Invalid or expired invite link.';
  end if;

  if v_seat.status = 'active' then
    if v_seat.user_id = auth.uid() then
      return v_seat;
    end if;
    raise exception 'This invite has already been claimed.';
  end if;

  if v_seat.status = 'revoked' then
    raise exception 'This invite has been revoked.';
  end if;

  -- Seat numbers look like RG-3F9C2A1B-01: 'RG-', the first 8 characters
  -- of the license's id, then the seat. If another license's seats already
  -- use those 8 characters, take 13 (RG-3F9C2A1B-1A2B-01) so the two
  -- licenses' seats can't clash on license_seats.license_number.
  v_license_part := upper(substr(v_seat.license_id::text, 1, 8));
  if exists (
    select 1 from public.license_seats
    where license_id <> v_seat.license_id
      and license_number like 'RG-' || v_license_part || '-%'
  ) then
    v_license_part := upper(substr(v_seat.license_id::text, 1, 13));
  end if;

  -- Lock the license row so two people claiming seats on the same
  -- license at once take turns here, and the second one sees the number
  -- the first just took.
  perform 1 from public.licenses where id = v_seat.license_id for update;

  -- The lowest seat number whose license number no row has yet. Revoked
  -- seats keep their number, so it's never handed out again. (The old
  -- count-of-active-seats + 1 could reuse a taken number after a revoke,
  -- and the claim then failed on the unique license_number.) Numbers
  -- below 100 are two digits (01-99); from 100 on they're written out
  -- in full, as lpad would cut them to two characters.
  select n into v_seat_number
  from generate_series(1, 100000) as n
  where not exists (
    select 1 from public.license_seats
    where license_number = 'RG-' || v_license_part || '-'
      || case when n < 100 then lpad(n::text, 2, '0') else n::text end
  )
  order by n
  limit 1;

  update public.license_seats
  set user_id = auth.uid(),
      status = 'active',
      claimed_at = now(),
      license_number = 'RG-' || v_license_part || '-'
        || case when v_seat_number < 100 then lpad(v_seat_number::text, 2, '0') else v_seat_number::text end
  where id = v_seat.id
  returning * into v_seat;

  insert into public.purchases (user_id, product_id)
  select auth.uid(), li.product_id
  from public.licenses li
  where li.id = v_seat.license_id
  on conflict (user_id, product_id) do nothing;

  insert into public.purchases (user_id, product_id)
  select auth.uid(), bi.item_product_id
  from public.licenses li
  join public.bundle_items bi on bi.bundle_product_id = li.product_id
  where li.id = v_seat.license_id
  on conflict (user_id, product_id) do nothing;

  return v_seat;
end;
$$;

revoke all on function public.get_invite_preview(text) from public;
grant execute on function public.get_invite_preview(text) to anon, authenticated;

-- Supabase grants execute on every new public-schema function to anon by
-- default (a schema-level default privilege, separate from the PUBLIC
-- pseudo-role) - revoked explicitly here since this one is meant for
-- signed-in callers only. The function's own auth.uid() check would
-- still reject an anon call either way; this just keeps the grants
-- themselves honest about that.
revoke all on function public.claim_license_seat(text) from public, anon;
grant execute on function public.claim_license_seat(text) to authenticated;

-- Maps each bundle to what it includes (see bundle_items above). Re-run
-- whenever a bundle's contents change.
insert into public.bundle_items (bundle_product_id, item_product_id)
select pb.id, item.id
from public.products pb
join public.products item on item.slug in ('grr-report', 'country-time-series')
where pb.slug = 'professional-bundle'
on conflict do nothing;

insert into public.bundle_items (bundle_product_id, item_product_id)
select eb.id, item.id
from public.products eb
join public.products item
  on item.slug in ('grr-report', 'country-time-series-enterprise', 'bilateral-remittance-matrix')
where eb.slug = 'enterprise-bundle'
on conflict do nothing;

-- The Enterprise Bundle used to include the Pro time series
-- (country-time-series); it now includes the Enterprise one instead.
delete from public.bundle_items bi
using public.products eb, public.products item
where bi.bundle_product_id = eb.id and eb.slug = 'enterprise-bundle'
  and bi.item_product_id = item.id and item.slug = 'country-time-series';

-- license_number_for() (used by download-product to stamp downloads) is
-- defined in "License numbers for purchases" at the end of this file,
-- since it also reads purchases.license_number, added there.

-- Stripe checkout for Professional-tier products (open-access is free via
-- handle_new_user() above; enterprise stays negotiated/manual via the
-- licensing tables above it - neither gets a stripe_price_id). A product
-- is only checkout-eligible when tier = 'professional' AND this is set -
-- create-checkout-session checks both explicitly, not just presence of a
-- price id, so a future professional item with no price yet is never
-- accidentally buyable for $0.
alter table public.products add column if not exists stripe_price_id text;

update public.products set stripe_price_id = 'price_1Un5CnIeeqXqBaAaGOD5yWSN'
  where slug = 'grr-report';
update public.products set stripe_price_id = 'price_1Un5D1IeeqXqBaAaP3zkbniP'
  where slug = 'country-time-series';
update public.products set stripe_price_id = 'price_1Un5D2IeeqXqBaAaZsFTTK7N'
  where slug = 'professional-bundle';

-- Lets the refund/dispute webhook handler find and revoke exactly the
-- purchases rows one payment created (a bundle purchase grants several
-- rows from one session/payment, so this isn't unique).
alter table public.purchases add column if not exists stripe_checkout_session_id text;
alter table public.purchases add column if not exists stripe_payment_intent_id text;
create index if not exists purchases_stripe_session_idx
  on public.purchases (stripe_checkout_session_id);
create index if not exists purchases_stripe_payment_intent_idx
  on public.purchases (stripe_payment_intent_id);

-- Webhook idempotency: Stripe delivers events at-least-once, so the same
-- checkout.session.completed can arrive twice. Insert the event id before
-- acting on it - a primary-key conflict means "already handled," skip.
create table if not exists public.stripe_events (
  id text primary key,
  type text not null,
  created_at timestamptz not null default now()
);
alter table public.stripe_events enable row level security;
-- No select/insert policies - only the webhook's service-role key ever
-- touches this table, same reasoning as every other admin-only write path
-- in this file (e.g. the purchases insert in claim_license_seat above).

-- Account deletion (the delete-account Edge Function, or deleting a user
-- from the Supabase dashboard). Deleting an auth.users row:
--   - deletes the profiles row (its FK cascades, above);
--   - deletes that user's purchases that no Stripe payment created (the
--     Open Access grants handle_new_user() makes at signup, and the grants
--     claim_license_seat() makes) - the trigger below;
--   - keeps purchases paid through Stripe, with user_id set to null, as the
--     accounting record the Privacy Notice keeps for 7 years. The Stripe
--     ids still tie each row to its payment; the refund/dispute webhook
--     still finds them by PaymentIntent id. RLS and the storage policy
--     match on user_id = auth.uid(), so a null row grants nobody anything;
--   - sets license_seats.user_id and licenses.purchased_by to null (FKs
--     above). An orphaned active seat can't be claimed again by its token
--     (claim_license_seat rejects it), so freeing it stays a manual revoke.
-- Run all of this again safely: every statement is idempotent.

alter table public.purchases alter column user_id drop not null;

-- Replace whatever FK purchases.user_id has to auth.users (originally
-- on delete cascade) with on delete set null. Looked up by column, not by
-- name, so a differently named constraint can't be left behind.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_attribute a on a.attrelid = con.conrelid and a.attnum = any (con.conkey)
    where con.conrelid = 'public.purchases'::regclass
      and con.contype = 'f'
      and con.confrelid = 'auth.users'::regclass
      and a.attname = 'user_id'
  loop
    execute format('alter table public.purchases drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.purchases add constraint purchases_user_id_fkey
  foreign key (user_id) references auth.users (id) on delete set null;

-- Runs before the row goes, so these purchases are deleted rather than
-- nulled by the FK above.
create or replace function public.handle_user_deleted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.purchases
  where user_id = old.id
    and stripe_payment_intent_id is null
    and stripe_checkout_session_id is null;
  return old;
end;
$$;

drop trigger if exists on_auth_user_deleted on auth.users;
create trigger on_auth_user_deleted
  before delete on auth.users
  for each row execute function public.handle_user_deleted();

-- License numbers for purchases. Enterprise seats get theirs from
-- claim_license_seat() above; this gives every Professional or Enterprise
-- purchases row its own too, so a self-serve Stripe buyer's download is
-- stamped with a real number instead of "License no. N/A". Same style as
-- the seat number, without the seat suffix:
--   'RG-' || first 8 characters of the row's id, upper-cased
-- e.g. RG-3F9C2A1B (seats: RG-3F9C2A1B-01, see claim_license_seat). The
-- product isn't part of it - the stamped notice already names it. In the
-- rare case another row already has those 8 characters, the first 13 are
-- used instead (RG-3F9C2A1B-1A2B), so an insert never fails on the unique
-- index. Numbers made before this format (GRR-REPORT-3f9c2a1b) are
-- renumbered below. Assigned once, on insert, and not changed after,
-- so re-downloads show the same number. Each row gets its own - a bundle
-- purchase's bundle row and item rows each carry one, and a download is
-- stamped with the number of the row for the file being downloaded.
-- Open Access rows (handle_new_user) never get one. Rows claim_license_seat
-- grants get one too, but license_number_for() returns the seat number
-- first, so seat holders still see their seat number. A row inserted by
-- hand gets one the same way. A row deleted (full refund, dispute, account
-- deletion of an unpaid grant) takes its number with it; buying again
-- inserts a new row with a new number. The webhook's upsert only updates
-- the Stripe id columns on conflict, so an existing number survives it.
-- Run all of this again safely: every statement is idempotent.

alter table public.purchases add column if not exists license_number text;
create unique index if not exists purchases_license_number_key
  on public.purchases (license_number);

create or replace function public.assign_purchase_license_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tier text;
begin
  if new.license_number is not null then
    return new;
  end if;

  select tier into v_tier from public.products where id = new.product_id;

  if v_tier in ('professional', 'enterprise') then
    new.license_number := 'RG-' || upper(substr(new.id::text, 1, 8));
    if exists (select 1 from public.purchases where license_number = new.license_number) then
      new.license_number := 'RG-' || upper(substr(new.id::text, 1, 13));
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_purchase_assign_license_number on public.purchases;
create trigger on_purchase_assign_license_number
  before insert on public.purchases
  for each row execute function public.assign_purchase_license_number();

-- Backfill rows that existed before the trigger, and renumber any still
-- in the old product-slug format (GRR-REPORT-3f9c2a1b) to RG-3F9C2A1B.
-- Rows already in the RG- format are never touched, so re-running this
-- changes nothing. As in the trigger, a row whose first 8 id characters
-- another row shares gets 13 instead.
update public.purchases pu
set license_number = 'RG-' || upper(substr(pu.id::text, 1,
  case when exists (
    select 1 from public.purchases other
    where other.id <> pu.id and substr(other.id::text, 1, 8) = substr(pu.id::text, 1, 8)
  ) then 13 else 8 end
))
from public.products pr
where pr.id = pu.product_id
  and (pu.license_number is null and pr.tier in ('professional', 'enterprise')
       or pu.license_number not like 'RG-%');

-- Same for Enterprise seats already claimed: keep each seat's number (the
-- digits after the last '-') and swap what comes before it for 'RG-' and
-- the license's id, as claim_license_seat now does.
update public.license_seats ls
set license_number = 'RG-' || upper(substr(ls.license_id::text, 1,
  case when exists (
    select 1 from public.license_seats other
    where other.license_id <> ls.license_id
      and substr(other.license_id::text, 1, 8) = substr(ls.license_id::text, 1, 8)
  ) then 13 else 8 end
)) || '-' || substring(ls.license_number from '-([0-9]+)$')
where ls.license_number not like 'RG-%'
  and ls.license_number ~ '-[0-9]+$';

-- Used by the download-product Edge Function to stamp a downloaded PDF
-- with its owner's license number alongside their name: the active
-- Enterprise seat's number if one covers this product (directly or through
-- its bundle), otherwise the number on the caller's own purchases row for
-- it, otherwise null (the notice then reads "N/A"). Runs as SECURITY
-- DEFINER so it can read license_seats/licenses regardless of who's named
-- on them (a seat holder who isn't the purchaser can't select the licenses
-- row directly - see licenses_select_own), but the p_user = auth.uid()
-- check means it only ever returns data about the caller themselves,
-- never anyone else's.
create or replace function public.license_number_for(p_user uuid, p_product_id uuid)
returns text
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    (
      select ls.license_number
      from public.license_seats ls
      join public.licenses li on li.id = ls.license_id
      where ls.user_id = p_user
        and p_user = auth.uid()
        and ls.status = 'active'
        and (
          li.product_id = p_product_id
          or exists (
            select 1 from public.bundle_items bi
            where bi.bundle_product_id = li.product_id and bi.item_product_id = p_product_id
          )
        )
      limit 1
    ),
    (
      select pu.license_number
      from public.purchases pu
      where pu.user_id = p_user
        and p_user = auth.uid()
        and pu.product_id = p_product_id
      limit 1
    )
  );
$$;

revoke all on function public.license_number_for(uuid, uuid) from public, anon;
grant execute on function public.license_number_for(uuid, uuid) to authenticated;

-- Bilateral remittance matrix: corridors in the database, subset licenses.
--
-- The matrix lives in a table, one row per corridor (sending country,
-- receiving country, year), not as a file in Storage. A download builds
-- the licensed part on the fly (matrix_export_for_caller below, called
-- by download-product), so nothing is saved per license and nothing piles
-- up in Storage. The whole matrix is 9,369 corridors per year,
-- which is a few MB at most.
--
-- Licensing: a license (see licenses above) gets one license_matrix_scopes
-- row saying which part of the matrix it covers: a list of sending
-- countries and a list of receiving countries, either of which can be
-- "all". A seat holder on that
-- license downloads only that part. Countries are ISO 3166-1 alpha-3
-- codes (USA, MEX, IND, ...).
--
-- Re-running this section is safe.

-- Country names and groupings, used in the export's CSV and metadata and
-- later by an interactive matrix page. Names aren't confidential, so
-- anyone can read them.
create table if not exists public.matrix_countries (
  iso3 text primary key check (iso3 ~ '^[A-Z]{3}$'),
  name text not null,
  region text,
  income_group text
);

-- Groundwork for live pricing by corridor: each corridor can be put in a
-- pricing tier (1, 2 or 3). The tier's price is meant to live in Stripe
-- (stripe_price_id), never in this repo. Nothing reads this yet.
create table if not exists public.matrix_pricing_tiers (
  tier smallint primary key check (tier between 1 and 9),
  label text not null,
  stripe_price_id text
);

-- The matrix itself. dataset names an edition (e.g. 'grd-2026-12'), so a
-- new edition can be loaded next to the old one and licenses can say
-- which one they cover. value_usd_m is remittances from the sending
-- country to the receiving country, in US$ millions.
create table if not exists public.matrix_corridors (
  dataset text not null,
  year integer not null,
  sending text not null references public.matrix_countries (iso3),
  receiving text not null references public.matrix_countries (iso3),
  value_usd_m numeric,
  pricing_tier smallint references public.matrix_pricing_tiers (tier),
  primary key (dataset, year, sending, receiving),
  check (sending <> receiving)
);

-- The primary key serves the whole-matrix case (the dataset's rows are
-- read in order; it's 9,369 a year). These two serve a license that
-- lists sending or receiving countries, without reading every row.
create index if not exists matrix_corridors_sending_idx
  on public.matrix_corridors (dataset, sending);
create index if not exists matrix_corridors_receiving_idx
  on public.matrix_corridors (dataset, receiving);

-- Who the license is for (an organization), shown in the export's
-- LICENSE.txt and metadata. Optional; kept only in the database.
alter table public.licenses add column if not exists licensee text;

-- Which part of the matrix a license covers: corridors whose sending
-- country is in sending AND whose receiving country is in receiving.
-- Each list is ISO3 codes, or null for all countries:
--   sending null, receiving array['MEX', 'IND']  - everyone to MEX and IND
--   sending array['USA'], receiving null         - USA to everyone
--   both null                                    - the whole matrix
-- An empty list ('{}') means no countries, so sending '{}' with
-- receiving '{}' covers nothing except the extra corridors listed in
-- license_matrix_corridors below. years null means every year in the
-- dataset.
create table if not exists public.license_matrix_scopes (
  license_id uuid primary key references public.licenses (id) on delete cascade,
  dataset text not null,
  sending text[],
  receiving text[],
  years integer[],
  created_at timestamptz not null default now()
);

-- Brings a table made by an earlier draft of this file (a match_mode and
-- one countries list) up to the two lists above.
alter table public.license_matrix_scopes add column if not exists sending text[];
alter table public.license_matrix_scopes add column if not exists receiving text[];
alter table public.license_matrix_scopes drop constraint if exists license_matrix_scopes_match_mode_check;
alter table public.license_matrix_scopes drop constraint if exists license_matrix_scopes_check;
alter table public.license_matrix_scopes drop constraint if exists license_matrix_scopes_mode_valid;
alter table public.license_matrix_scopes drop constraint if exists license_matrix_scopes_countries_needed;
alter table public.license_matrix_scopes drop column if exists match_mode;
alter table public.license_matrix_scopes drop column if exists countries;

-- Extra corridors on top of the two lists, one row each. This is what a
-- "pick the corridors you want" checkout would write later.
create table if not exists public.license_matrix_corridors (
  license_id uuid not null references public.license_matrix_scopes (license_id) on delete cascade,
  sending text not null references public.matrix_countries (iso3),
  receiving text not null references public.matrix_countries (iso3),
  primary key (license_id, sending, receiving)
);

alter table public.matrix_countries enable row level security;
alter table public.matrix_pricing_tiers enable row level security;
alter table public.matrix_corridors enable row level security;
alter table public.license_matrix_scopes enable row level security;
alter table public.license_matrix_corridors enable row level security;

drop policy if exists "matrix_countries_select_all" on public.matrix_countries;
create policy "matrix_countries_select_all" on public.matrix_countries
  for select using (true);

-- No policies on the other four: only the service role (the dashboard's
-- SQL editor and table editor) reads or writes them directly. Signed-in
-- users only ever get matrix figures through matrix_export_for_caller,
-- which checks their seat first. The revokes keep the grants honest
-- about that too (Supabase grants anon/authenticated on new tables).
revoke all on public.matrix_pricing_tiers from anon, authenticated;
revoke all on public.matrix_corridors from anon, authenticated;
revoke all on public.license_matrix_scopes from anon, authenticated;
revoke all on public.license_matrix_corridors from anon, authenticated;

-- Builds the caller's licensed part of the matrix as one CSV, plus what
-- download-product needs for LICENSE.txt and metadata.json. Returns null
-- when the caller has no active seat on an unexpired license with a
-- matrix scope for this product (directly, or through a bundle that
-- includes it). If they have several, the most recently claimed seat
-- wins. Returning the CSV as one text value (not a set of rows) keeps it
-- clear of PostgREST's row limit on RPC results.
create or replace function public.matrix_export_for_caller(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_license_id uuid;
  v_license public.licenses;
  v_seat_number text;
  v_scope public.license_matrix_scopes;
  v_csv text;
  v_rows integer;
  v_corridors integer;
  v_years integer[];
  v_sending jsonb;
  v_receiving jsonb;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select li.id, ls.license_number into v_license_id, v_seat_number
  from public.license_seats ls
  join public.licenses li on li.id = ls.license_id
  join public.license_matrix_scopes sc on sc.license_id = li.id
  where ls.user_id = v_uid
    and ls.status = 'active'
    and (li.expires_at is null or li.expires_at > now())
    and (
      li.product_id = p_product_id
      or exists (
        select 1 from public.bundle_items bi
        where bi.bundle_product_id = li.product_id and bi.item_product_id = p_product_id
      )
    )
  order by ls.claimed_at desc nulls last
  limit 1;

  if v_license_id is null then
    return null;
  end if;

  select * into v_license from public.licenses where id = v_license_id;
  select * into v_scope from public.license_matrix_scopes where license_id = v_license.id;

  with picked as (
    select c.*
    from public.matrix_corridors c
    where c.dataset = v_scope.dataset
      and (v_scope.years is null or c.year = any (v_scope.years))
      and (
        (
          (v_scope.sending is null or c.sending = any (v_scope.sending))
          and (v_scope.receiving is null or c.receiving = any (v_scope.receiving))
        )
        or exists (
          select 1 from public.license_matrix_corridors lc
          where lc.license_id = v_scope.license_id
            and lc.sending = c.sending and lc.receiving = c.receiving
        )
      )
  )
  select
    'year,sending_iso3,sending_country,receiving_iso3,receiving_country,remittances_usd_millions' || E'\n' ||
      coalesce(string_agg(
        p.year || ',' || p.sending || ',"' || replace(sc.name, '"', '""') || '",' ||
          p.receiving || ',"' || replace(rc.name, '"', '""') || '",' ||
          coalesce(p.value_usd_m::text, ''),
        E'\n' order by p.year, p.sending, p.receiving
      ) || E'\n', ''),
    count(*),
    count(distinct (p.sending, p.receiving)),
    array_agg(distinct p.year order by p.year) filter (where p.year is not null)
  into v_csv, v_rows, v_corridors, v_years
  from picked p
  join public.matrix_countries sc on sc.iso3 = p.sending
  join public.matrix_countries rc on rc.iso3 = p.receiving;

  -- Each side as a list of {iso3, name}, or null for all countries.
  select case when v_scope.sending is null then null else coalesce(
    jsonb_agg(jsonb_build_object('iso3', code, 'name', mc.name) order by code), '[]'::jsonb)
  end
  into v_sending
  from unnest(coalesce(v_scope.sending, '{}')) as code
  left join public.matrix_countries mc on mc.iso3 = code;

  select case when v_scope.receiving is null then null else coalesce(
    jsonb_agg(jsonb_build_object('iso3', code, 'name', mc.name) order by code), '[]'::jsonb)
  end
  into v_receiving
  from unnest(coalesce(v_scope.receiving, '{}')) as code
  left join public.matrix_countries mc on mc.iso3 = code;

  return jsonb_build_object(
    'licensee', v_license.licensee,
    'license_number', v_seat_number,
    'dataset', v_scope.dataset,
    'sending', v_sending,
    'receiving', v_receiving,
    'extra_corridors', (
      select coalesce(jsonb_agg(jsonb_build_object('sending', lc.sending, 'receiving', lc.receiving)
        order by lc.sending, lc.receiving), '[]'::jsonb)
      from public.license_matrix_corridors lc where lc.license_id = v_scope.license_id
    ),
    'years', coalesce(to_jsonb(v_years), '[]'::jsonb),
    'corridor_count', v_corridors,
    'row_count', v_rows,
    'csv', v_csv
  );
end;
$$;

revoke all on function public.matrix_export_for_caller(uuid) from public, anon;
grant execute on function public.matrix_export_for_caller(uuid) to authenticated;

-- Country time series, Pro and Enterprise. The Enterprise Bundle now
-- includes country-time-series-enterprise (with the 2027 forecast) instead
-- of the Pro country-time-series (see the catalog and bundle_items above).
-- People who already hold the Enterprise Bundle get the Enterprise time
-- series, and lose the Pro one only where their seat gave it to them:
-- a Pro time series that was bought (it has a Stripe session) or that
-- came with a Professional Bundle is kept. Idempotent.
insert into public.purchases (user_id, product_id)
select distinct pu.user_id, cte.id
from public.purchases pu
join public.products eb on eb.id = pu.product_id and eb.slug = 'enterprise-bundle'
cross join public.products cte
where cte.slug = 'country-time-series-enterprise'
  and pu.user_id is not null
on conflict (user_id, product_id) do nothing;

delete from public.purchases pro
using public.products cts
where pro.product_id = cts.id
  and cts.slug = 'country-time-series'
  and pro.stripe_checkout_session_id is null
  and exists (
    select 1 from public.purchases eb_pu
    join public.products eb on eb.id = eb_pu.product_id and eb.slug = 'enterprise-bundle'
    where eb_pu.user_id = pro.user_id
  )
  and not exists (
    select 1 from public.purchases pb_pu
    join public.products pb on pb.id = pb_pu.product_id and pb.slug = 'professional-bundle'
    where pb_pu.user_id = pro.user_id
  );

-- Per-license files: a license's own data instead of the standard file.
--
-- Usually every licensee of a product downloads the same thing: the
-- product's storage_path file, or for the bilateral matrix their part of
-- matrix_corridors. A license agreed outside the site (an Order Form for
-- a custom extract, say) can instead come with its own files, prepared
-- and checked by hand: list them here, one row per file, and a seat
-- holder on that license downloads exactly those files, zipped. If one of
-- them is named LICENSE.txt it is the zip's license notice (the license's
-- own terms, named users and so on); otherwise download-product adds the
-- standard notice. Seats are numbered the usual way when claimed
-- (RG-<first 8 of the license id>-01, ...). The files can carry three
-- placeholders, filled in on each download (in .txt and .csv files, and
-- in the text of .xlsx workbooks, headers and footers included):
-- {{license_number}} the downloader's own seat number, {{licensee}} the
-- license's licensee, and {{named_user}} the downloader's name (their
-- profile's full name, or their email). So no client's or user's name
-- ever needs writing into the files ahead of time.
--
-- The files go in the private product-files bucket under
-- licenses/<license id>/, which no storage policy opens to users:
-- download-product reads them with the service role, and only after
-- license_files_for_caller below has checked the caller's seat. Which
-- licenses have files, and what they are, lives only in the database.
--
-- Re-running this section is safe.
create table if not exists public.license_files (
  license_id uuid not null references public.licenses (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  storage_path text not null check (storage_path like 'licenses/%'),
  created_at timestamptz not null default now(),
  primary key (license_id, product_id, storage_path)
);

alter table public.license_files enable row level security;
-- No policies: only the service role reads or writes it directly.
revoke all on public.license_files from anon, authenticated;

-- The caller's license files for a product: null when they have no active
-- seat on an unexpired license that lists files for it (the license's own
-- product, or a bundle that includes it). If several do, the most
-- recently claimed seat wins.
create or replace function public.license_files_for_caller(p_product_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_license_id uuid;
  v_seat_number text;
  v_licensee text;
begin
  if v_uid is null then
    raise exception 'You must be signed in.';
  end if;

  select li.id, ls.license_number, li.licensee into v_license_id, v_seat_number, v_licensee
  from public.license_seats ls
  join public.licenses li on li.id = ls.license_id
  where ls.user_id = v_uid
    and ls.status = 'active'
    and (li.expires_at is null or li.expires_at > now())
    and exists (
      select 1 from public.license_files lf
      where lf.license_id = li.id and lf.product_id = p_product_id
    )
    and (
      li.product_id = p_product_id
      or exists (
        select 1 from public.bundle_items bi
        where bi.bundle_product_id = li.product_id and bi.item_product_id = p_product_id
      )
    )
  order by ls.claimed_at desc nulls last
  limit 1;

  if v_license_id is null then
    return null;
  end if;

  return jsonb_build_object(
    'license_number', v_seat_number,
    'licensee', v_licensee,
    'files', (
      select jsonb_agg(lf.storage_path order by lf.storage_path)
      from public.license_files lf
      where lf.license_id = v_license_id and lf.product_id = p_product_id
    )
  );
end;
$$;

revoke all on function public.license_files_for_caller(uuid) from public, anon;
grant execute on function public.license_files_for_caller(uuid) to authenticated;

-- Pay-first checkout (supabase/pay-first-checkout.sql, which also has the
-- optional daily reminder job): a signed-out buyer's payment, saved by
-- stripe-webhook under the email they gave Stripe until claim-purchases
-- moves it into purchases for the account that proves it owns that
-- email. Server only: RLS on, no policies.
create table if not exists public.pending_purchases (
  id uuid primary key default gen_random_uuid(),
  stripe_checkout_session_id text not null unique,
  stripe_payment_intent_id text,
  -- As typed at checkout; matched case-insensitively at claim time.
  email text not null,
  -- Checkout's "Full name for your license" and optional organization.
  -- They become the new account's profile name and company; an existing
  -- account keeps its own profile name.
  license_name text,
  organization text,
  -- What was paid for (the Checkout Session's product_ids). Bundles are
  -- expanded at claim time, the same way stripe-webhook does it.
  product_ids uuid[] not null,
  -- The sign-in link email: first sent, and the one reminder after three
  -- days (remind-pending-purchases).
  link_sent_at timestamptz,
  reminded_at timestamptz,
  -- Set once, by claim-purchases, when the purchase reaches an account.
  claimed_at timestamptz,
  claimed_by uuid references auth.users (id) on delete set null,
  -- Items the account already owned at claim time, refunded in Stripe
  -- (amount in the currency's smallest unit, e.g. cents).
  refunded_product_ids uuid[] not null default '{}',
  refunded_amount integer,
  -- A full refund or a dispute before the claim: the purchase can no
  -- longer be claimed.
  cancelled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists pending_purchases_open_email_idx
  on public.pending_purchases (lower(email))
  where claimed_at is null and cancelled_at is null;

create index if not exists pending_purchases_payment_intent_idx
  on public.pending_purchases (stripe_payment_intent_id);

alter table public.pending_purchases enable row level security;
revoke all on public.pending_purchases from anon, authenticated;
