-- Country time series, Pro and Enterprise. Run once in the Supabase SQL
-- editor (it's the same as the matching sections of supabase/schema.sql).
-- Re-running is safe.
--
-- The time series differs by tier: the Enterprise version adds the 2027
-- forecast. It was one item; now Country time series Pro
-- (country-time-series) and Country time series Enterprise
-- (country-time-series-enterprise) are separate items with separate files,
-- and the Enterprise Bundle includes the Enterprise one. Other names and
-- descriptions are refreshed to say Pro or Enterprise where the content
-- differs.
--
-- Afterwards, upload the Enterprise file to the product-files bucket at
-- country-time-series-enterprise/country-time-series-2000-2027.csv.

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
    'Global Remittances Report Pro (December 2026 edition), with 2026 estimates and a 2027 forecast, and Country time series Pro (2000-2026), for one named user.',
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
    'Country time series Pro (2000-2026)',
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
    'Country time series Enterprise (2000-2026, 2027 forecast)',
    'Annual inward and outward remittances and remittances-to-GDP ratios for 218 economies, with a 2027 forecast.',
    null,
    'country-time-series-enterprise/country-time-series-2000-2027.csv',
    'enterprise'
  ),
  (
    'enterprise-bundle',
    'Enterprise Bundle',
    'Global Remittances Report Pro (December 2026 and June 2027 editions), with 2026 estimates and a 2027 forecast, Country time series Enterprise (2000-2026, with a 2027 forecast), and the full bilateral remittance matrix (about 9,400 corridors), for up to 10 users.',
    null,
    null,
    'enterprise'
  ),
  (
    'bilateral-remittance-matrix',
    'Bilateral remittance matrix (about 9,400 corridors)',
    'The full bilateral remittance matrix, estimating flows across about 9,400 corridors - an enterprise-level item, available on request.',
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
