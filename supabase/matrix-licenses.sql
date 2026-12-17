-- Bilateral matrix subset licenses. Run once in the Supabase SQL editor
-- (it's the same as the matching section at the end of
-- supabase/schema.sql). Re-running is safe.
--
-- Adds the matrix tables (countries, corridors, pricing tiers), a per-
-- license scope saying which part of the matrix a license covers, and the
-- function download-product calls to build that part as a CSV. Then
-- deploy download-product so seat holders can download it.
--
-- To try it with made-up figures, run matrix-dummy-seed.sql next, then
-- matrix-license-example.sql to set up a license with 2 seats.

-- Bilateral remittance matrix: corridors in the database, subset licenses.
--
-- The matrix lives in a table, one row per corridor (sending country,
-- receiving country, year), not as a file in Storage. A download builds
-- the licensed part on the fly (matrix_export_for_caller below, called
-- by download-product), so nothing is saved per license and nothing piles
-- up in Storage. The whole matrix is about 9,400 corridors per year,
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
-- read in order; it's ~9,400 a year). These two serve a license that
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
