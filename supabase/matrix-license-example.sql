-- Example: set up a matrix license covering some countries, with 2 seats,
-- and get the two invite links. Edit the four values marked EDIT, then
-- run the whole thing in the Supabase SQL editor. It prints the two
-- links at the end; send one to each person. Each person signs in (or
-- signs up) at their link to claim their seat, then downloads from
-- "Your products".
--
-- This grants the Enterprise Bundle (report, time series and matrix).
-- For the matrix alone, change 'enterprise-bundle' to
-- 'bilateral-remittance-matrix'.

with new_license as (
  insert into public.licenses (product_id, seats, licensee, expires_at)
  select id,
    2,
    'Example Organization',                -- EDIT: who the license is for
    now() + interval '1 year'              -- EDIT: end date, or null for none
  from public.products
  where slug = 'enterprise-bundle'
  returning id
),
scope as (
  insert into public.license_matrix_scopes (license_id, dataset, match_mode, countries)
  select id,
    'dummy',                               -- EDIT: the dataset (edition) name
    'receiving_in_list',                   -- EDIT: see the modes below
    array['MEX', 'IND', 'PHL', 'NGA']      -- EDIT: ISO3 codes
  from new_license
  returning license_id
)
insert into public.license_seats (license_id)
select license_id from scope cross join generate_series(1, 2)
returning 'https://rathaglobal.com/invite/' || invite_token as invite_link;

-- Modes: 'receiving_in_list' (every sending country to the countries
-- listed), 'sending_in_list' (the countries listed to every receiving
-- country), 'both' (both ends listed), 'either' (either end listed),
-- 'all' (the whole matrix) or 'listed' (below).
--
-- For match_mode 'listed', leave countries as array[]::text[] and list the
-- corridors instead (replace <license id> with the new license's id):
--   insert into public.license_matrix_corridors (license_id, sending, receiving)
--   values ('<license id>', 'USA', 'MEX'), ('<license id>', 'ARE', 'IND');
