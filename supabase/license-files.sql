-- Per-license files. Run once in the Supabase SQL editor (it's the same
-- as the matching section at the end of supabase/schema.sql). Re-running
-- is safe. Then deploy download-product.
--
-- Setting up a license with its own files is in the comment at the end.

-- Who the license is for (also added by matrix-licenses.sql).
alter table public.licenses add column if not exists licensee text;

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

-- Setting one up (edit the values, run in the SQL editor):
--
--   1. Create the license and its seats; this prints the license id and
--      one invite link per seat. Seats get the usual numbers
--      (RG-<first 8 of the license id>-01, -02, ...) when claimed.
--        with l as (
--          insert into public.licenses (product_id, seats, licensee, expires_at)
--          select id, 2, '<organization>', '<end date>'::timestamptz
--          from public.products where slug = 'bilateral-remittance-matrix'
--          returning id
--        )
--        insert into public.license_seats (license_id)
--        select id from l cross join generate_series(1, 2)
--        returning license_id, 'https://www.rathaglobal.com/invite/' || invite_token as invite_link;
--   2. Upload the files to the product-files bucket under
--      licenses/<license id>/ (e.g. extract.csv, extract.xlsx and
--      LICENSE.txt).
--   3. List them:
--        insert into public.license_files (license_id, product_id, storage_path)
--        select '<license id>', id, path
--        from public.products,
--          unnest(array['licenses/<license id>/extract.csv',
--                       'licenses/<license id>/extract.xlsx',
--                       'licenses/<license id>/LICENSE.txt']) as path
--        where slug = 'bilateral-remittance-matrix';
