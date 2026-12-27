-- Pay-first checkout: buying without an account first. Run once in the
-- Supabase SQL editor (part 1 is the same as the matching section of
-- supabase/schema.sql). Re-running is safe.
--
-- How it works (see SITE.md, "Pay-first checkout"): a signed-out buyer
-- pays on Stripe Checkout, which asks for their email and the name to
-- print on the license. stripe-webhook saves the payment here as a
-- pending purchase under that email and emails a sign-in link. Opening
-- the link signs them in (creating the account if it's new), and
-- claim-purchases moves the pending purchase into purchases, where it's
-- an ordinary purchase like any other. Nothing reaches an account until
-- someone proves they own the email.
--
-- Only the server reads or writes this table: row level security is on
-- with no policies, so the anon and signed-in roles see nothing, and the
-- Edge Functions use the service role.

-- ---------------------------------------------------------------------
-- Part 1: the table (required)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- Part 2: the daily reminder (optional, run after deploying
-- remind-pending-purchases and setting its REMINDER_SECRET)
-- ---------------------------------------------------------------------
--
-- Once a day, asks remind-pending-purchases to email a second sign-in
-- link to anyone who paid three or more days ago and hasn't opened the
-- first. Refunds for buyers who never claim stay manual.
--
-- Before running: Database -> Extensions, turn on pg_cron and pg_net.
-- Replace <REMINDER_SECRET> below with the same value as the
-- function's REMINDER_SECRET secret; it's kept in Vault, not in the job.
--
-- select vault.create_secret('<REMINDER_SECRET>', 'reminder_secret');
--
-- select cron.schedule(
--   'remind-pending-purchases',
--   '0 14 * * *',
--   $$
--   select net.http_post(
--     url := 'https://tgklfspiccguifvwaorx.supabase.co/functions/v1/remind-pending-purchases',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-reminder-secret',
--       (select decrypted_secret from vault.decrypted_secrets where name = 'reminder_secret')
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
--
-- To stop it: select cron.unschedule('remind-pending-purchases');
