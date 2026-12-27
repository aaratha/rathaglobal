-- Pay-first checkout. Run once in the Supabase SQL editor (it's the same
-- as the matching section at the end of supabase/schema.sql). Re-running
-- is safe. Run it BEFORE setting the GUEST_CHECKOUT secret to "on" (see
-- create-checkout-session).
--
-- With GUEST_CHECKOUT on, someone who isn't signed in can pay first: the
-- account is made afterwards by stripe-webhook, from the email address
-- they gave Stripe. When that address already has an account, the purchase
-- goes to that account instead, and the webhook needs its id. Supabase's
-- admin API has no lookup by email, so this is it.
--
-- Service role only: it would otherwise tell anyone whether an address
-- has an account here.
create or replace function public.user_id_for_email(p_email text)
returns uuid
language sql
security definer
set search_path = public
stable
as $$
  select u.id
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  order by u.created_at
  limit 1;
$$;

revoke all on function public.user_id_for_email(text) from public, anon, authenticated;
grant execute on function public.user_id_for_email(text) to service_role;
