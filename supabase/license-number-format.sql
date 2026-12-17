-- License number format: RG-3F9C2A1B (purchases) and RG-3F9C2A1B-01
-- (Enterprise seats), replacing GRR-REPORT-3f9c2a1b and
-- ENTERPRISE-BUNDLE-3f9c2a1b-01. Run once in the Supabase SQL editor
-- (it's the same as the matching sections of supabase/schema.sql).
-- Re-running is safe: numbers already in the RG- format are left alone.
--
-- It replaces claim_license_seat() and the purchases trigger so new
-- numbers use the new format, then renumbers existing purchases and
-- claimed seats. A PDF someone already downloaded keeps the old number
-- printed on it; a re-download shows the new one.
--
-- It also fixes seat numbering: after a seat was revoked, the next claim
-- could pick a seat number already taken and fail. A claim now takes the
-- lowest number no seat on that license has, revoked seats included.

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

revoke all on function public.claim_license_seat(text) from public, anon;
grant execute on function public.claim_license_seat(text) to authenticated;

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
