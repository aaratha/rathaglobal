-- DUMMY bilateral matrix for testing subset downloads. The figures are
-- random numbers, NOT Ratha Global estimates. Everything here is in the
-- dataset named 'dummy', so it never mixes with a real edition, and
-- "Remove the dummy data" at the end takes it all out again.
--
-- Run matrix-licenses.sql first. Re-running this file is safe.

insert into public.matrix_countries (iso3, name, region) values
  ('USA', 'United States', 'North America'),
  ('CAN', 'Canada', 'North America'),
  ('MEX', 'Mexico', 'Latin America and Caribbean'),
  ('GTM', 'Guatemala', 'Latin America and Caribbean'),
  ('SLV', 'El Salvador', 'Latin America and Caribbean'),
  ('HND', 'Honduras', 'Latin America and Caribbean'),
  ('DOM', 'Dominican Republic', 'Latin America and Caribbean'),
  ('COL', 'Colombia', 'Latin America and Caribbean'),
  ('BRA', 'Brazil', 'Latin America and Caribbean'),
  ('GBR', 'United Kingdom', 'Europe and Central Asia'),
  ('DEU', 'Germany', 'Europe and Central Asia'),
  ('FRA', 'France', 'Europe and Central Asia'),
  ('ESP', 'Spain', 'Europe and Central Asia'),
  ('ITA', 'Italy', 'Europe and Central Asia'),
  ('RUS', 'Russian Federation', 'Europe and Central Asia'),
  ('UKR', 'Ukraine', 'Europe and Central Asia'),
  ('TUR', 'Turkiye', 'Europe and Central Asia'),
  ('ARE', 'United Arab Emirates', 'Middle East and North Africa'),
  ('SAU', 'Saudi Arabia', 'Middle East and North Africa'),
  ('EGY', 'Egypt, Arab Rep.', 'Middle East and North Africa'),
  ('MAR', 'Morocco', 'Middle East and North Africa'),
  ('IND', 'India', 'South Asia'),
  ('PAK', 'Pakistan', 'South Asia'),
  ('BGD', 'Bangladesh', 'South Asia'),
  ('NPL', 'Nepal', 'South Asia'),
  ('PHL', 'Philippines', 'East Asia and Pacific'),
  ('CHN', 'China', 'East Asia and Pacific'),
  ('VNM', 'Viet Nam', 'East Asia and Pacific'),
  ('NGA', 'Nigeria', 'Sub-Saharan Africa'),
  ('KEN', 'Kenya', 'Sub-Saharan Africa'),
  ('GHA', 'Ghana', 'Sub-Saharan Africa'),
  ('ZAF', 'South Africa', 'Sub-Saharan Africa')
on conflict (iso3) do nothing;

insert into public.matrix_pricing_tiers (tier, label) values
  (1, 'Tier 1'), (2, 'Tier 2'), (3, 'Tier 3')
on conflict (tier) do nothing;

-- Every pair of the countries above, for 2025 and 2026, with a random
-- value (fixed seed, so a rerun gives the same numbers). Roughly a third
-- of pairs get no row at all, like a real sparse matrix.
select setseed(0.42);
insert into public.matrix_corridors (dataset, year, sending, receiving, value_usd_m)
select 'dummy', y, s.iso3, r.iso3, round((random() ^ 3 * 5000)::numeric, 1)
from public.matrix_countries s
cross join public.matrix_countries r
cross join (values (2025), (2026)) as yrs (y)
where s.iso3 <> r.iso3
  and random() < 0.65
on conflict (dataset, year, sending, receiving) do nothing;

-- Dummy pricing tiers: the biggest third of corridors are tier 1.
update public.matrix_corridors c
set pricing_tier = t.tier
from (
  select dataset, year, sending, receiving,
    4 - ntile(3) over (partition by dataset, year order by value_usd_m) as tier
  from public.matrix_corridors
  where dataset = 'dummy'
) t
where c.dataset = t.dataset and c.year = t.year
  and c.sending = t.sending and c.receiving = t.receiving;

-- Remove the dummy data (run by hand when you're done testing; it leaves
-- matrix_countries alone, since the real edition uses the same names):
--   delete from public.license_matrix_scopes where dataset = 'dummy';
--   delete from public.matrix_corridors where dataset = 'dummy';
