-- Example: set up a matrix license covering some countries, with 2 seats,
-- and get the two invite links. Edit the values marked EDIT, then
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
  insert into public.license_matrix_scopes (license_id, dataset, sending, receiving)
  select id,
    'dummy',                               -- EDIT: the dataset (edition) name
    null,                                  -- EDIT: sending countries (null = all)
    array['MEX', 'IND', 'PHL', 'NGA']      -- EDIT: receiving countries (null = all)
  from new_license
  returning license_id
)
insert into public.license_seats (license_id)
select license_id from scope cross join generate_series(1, 2)
returning 'https://rathaglobal.com/invite/' || invite_token as invite_link;

-- The license covers corridors from a sending country in the first list
-- to a receiving country in the second. Each list is ISO3 codes, or null
-- for all countries:
--   null, array['MEX', 'IND']   everyone to Mexico and India
--   array['USA'], null          the United States to everyone
--   null, null                  the whole matrix
--
-- To add single corridors on top (or instead: set both lists to '{}'),
-- replace <license id> with the new license's id:
--   insert into public.license_matrix_corridors (license_id, sending, receiving)
--   values ('<license id>', 'USA', 'MEX'), ('<license id>', 'ARE', 'IND');
