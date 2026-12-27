# rathaglobal.com: site guide

What the site is, how its pages are organized, and where its content lives. For environment
setup, build, and deploy, see the README and `.github/workflows/`.

## Sections

The site is organized into four top-level sections, in nav order:

- **Publications** (`/publications`) — reports and data products, top to bottom: the three
  products (Global Remittances Report Pro, the country time series, the bilateral matrix), the
  two bundles (Professional, Enterprise), a request form, then the free Open Access report (hidden
  for now: `SHOW_OPEN_ACCESS` in `src/lib/openAccess.ts` brings it back). An item
  sold online (the Pro report) has Buy Now on its card, straight to Stripe Checkout (sign-up first
  when signed out, unless pay-first checkout is on: see below). Everything else is requested by ticking it in the form, which opens the
  visitor's email app; the form also offers the upcoming edition (33% off it for Professional
  items, Enterprise editions quoted on request).
  There is no cart; `/cart` redirects to the form.
- **Press** (`/press`) — official press releases, plus "In the Media" (interviews and outside
  coverage of Ratha Global).
- **Notes** (`/notes`) — insights, commentary, and perspectives (formerly "Blog" at `/blog`,
  which now redirects). Deliberately excludes press releases, even ones published as a post for
  their own page (see "Content model" below) — those surface on Press instead; they still have a
  `/notes/:slug` page, but don't appear in the Notes index.
- **Subscribe** (`/subscribe`) — the Global Remittances Report & Database: coverage, tiers,
  audience, and the lead author.

Plus a signed-in **Account** area (`/account` and its sub-pages) for purchases, owned items, and
profile.

## Routes

| Path | Page | Notes |
|---|---|---|
| `/` | Home | Hero, latest/featured post, partners, services, resources, contact |
| `/publications` | Publications | Products row, bundles row, request form (`#request`), Open Access (`#open-access`, hidden for now). Cards have ids by slug; old `#professional` / `#enterprise` links land on `#grr-report` / `#enterprise-bundle`. `/products`, `/products/:slug` and `/cart` redirect here (old URLs) |
| `/publications/:slug` | Publication detail | Only for items with a direct preview file |
| `/press` | Press | Press releases + In the Media |
| `/media` | — | Redirects to `/press` |
| `/launch-event/recording` | Launch event recording | The December 16, 2026 report launch, embedded from YouTube. Linked from the site banner and Press |
| `/notes` | Notes | Posts only (no press releases), newest first, plus a hand-picked featured post |
| `/notes/:slug` | Note | Individual post page; a `pdf` front-matter field adds a Print button |
| `/blog`, `/blog/:slug` | — | Redirect to `/notes` and `/notes/:slug` (old URLs) |
| `/subscribe` | Subscribe | Global Remittances Report & Database: tiers, audience, author |
| `/solutions/:slug` | Solutions | `remittances`, `diaspora-finance`, `structured-finance`, `credit-ratings`, `migration-development` |
| `/privacy`, `/terms` | Legal | Privacy Notice, Terms of Service |
| `/login`, `/signup`, `/complete-profile` | Auth | Emailed sign-in link, Google, Microsoft; signup collects name/company/country |
| `/account`, `/account/purchases`, `/account/owned` | Account | Signed-in only |
| `/invite/:token` | Invite | Enterprise seat claim |
| `/checkout/success` | Checkout | Stripe's return URL after a successful payment |
| `/checkout/sent` | Checkout | Pay-first: "check your email" after paying signed out |

## Pay-first checkout

Off until the `PAY_FIRST_CHECKOUT` Edge Function secret is `on`. Set to `trial`, it's on only for a browser tab that opened the site with `?try=pay-first` (e.g. `/publications?try=pay-first`; `?try=off` leaves the trial), so it can be tried on the live site while every other buyer still signs up first. With it on, a signed-out Buy
Now goes straight to Stripe Checkout, which asks for the email and the full name for the license
(organization optional). After payment:

1. `stripe-webhook` saves the payment in `pending_purchases` under that email and sends
   Supabase's sign-in email, linking to `/checkout/success`. The buyer lands on `/checkout/sent`
   ("check your email", with a resend button).
2. Opening the link signs them in, creating the account if the email is new (profile name and
   company from checkout). `claim-purchases` then moves the payment into `purchases`, where it is
   an ordinary purchase: license number, Your Products, receipt, stamped download. Every sign-in
   asks it too, so signing in some other way later also works.
3. Only an account signed in by emailed link or Google for that email can claim (Microsoft
   sign-in can't, as its email isn't always verified). An existing account keeps its own profile
   name for the license stamp.
4. An item the account already owned is refunded in Stripe at claim time, and the thank-you page
   says so. Checking at claim time, not payment time, means checkout never reveals whether an
   email has an account.
5. A full refund or dispute before the claim cancels it. Anyone who hasn't opened the link after
   3 days gets one reminder (`remind-pending-purchases`, daily via pg_cron). Refunds for buyers
   who never claim are manual.

Signed-in buyers' checkout is unchanged. Setup steps: `supabase/pay-first-checkout.sql`.

## Content model

Content lives as Markdown under `src/content/`, loaded at build time (no CMS backend calls at
runtime):

- **Posts** (`src/content/posts/*.md`) — notes (shown on `/notes`). Front matter: `title`, `date`, `description`,
  optional `contributors`, `banner`, `banner_alt`, `banner_credit`, `pdf`. A post with a `pdf`
  field gets a Print button on its page linking to a print-ready PDF in `public/documents/`.
  Images in a post body, and the banner, open a full-screen viewer on click; wrap an image in
  `<figure>` with a `<figcaption>` to give it a caption there. In the viewer, scroll zooms toward the
  pointer, drag pans, double-click toggles zoom, Escape closes. Other site images opt in with the
  `v-lightbox` directive (`src/composables/useLightbox.ts`, viewer in
  `src/components/image-lightbox.vue`).
- **Press releases** (`src/content/press/*.md`) — front matter `title`, `date`, `description`,
  `url`, optional `recording` (on-site path of a launch event video, linked beside "Read"). A press release gets its own
  page by publishing it as an ordinary post (above) and pointing `url` at that post's `/notes/:slug` path (an older `/blog/:slug` url still works); the
  Press page renders an internal `url` (one starting with `/`) as a same-site link rather than a
  new tab, and the Notes index excludes
  any post a press release's `url` points at, so it doesn't appear in both places as unrelated
  listings.
- **Media mentions** (`src/content/media/YYYY-MM-DD-<outlet>.md`) — interviews/outside coverage.
  Front matter `outlet`, `date`, `title`, `description`, `cta`, `url`, optional `thumbnail`.
- **Solutions pages** (`src/content/solutions.ts`) — data, not Markdown.
- **Bilateral remittances matrix** — not a file: one row per corridor in the Supabase table
  `matrix_corridors`. Each matrix licence says which countries or corridors it covers
  (`license_matrix_scopes`), and `download-product` builds that part as a CSV when a seat holder
  downloads it. See `supabase/matrix-licenses.sql`.

Editing: Decap CMS at `/admin` commits Markdown directly to the repo (editorial workflow - CMS
saves land on a `cms/*` branch and go live only once published from the CMS board).

## Content rules

- No prices, anywhere on the site or in its metadata/commit history — this repository is public.
- No client names.
- Legal text (Privacy Notice, Terms of Service, license notices) is counsel's; don't reword it.
