# Supabase Auth email templates

Branded HTML for the emails Supabase Auth sends. They match the site: paper
card, logo and wordmark with the site's tagline, terracotta button, square
corners, Georgia and Arial standing in for the site's fonts. Each file uses
inline styles and a table layout so it renders in Outlook, Gmail and Apple
Mail, and shows the link as plain text under the button.

These files only take effect once they are pasted into the Supabase dashboard,
under Authentication > Emails > Templates. The repo has no `config.toml`, so
nothing here is deployed automatically.

| Dashboard template | File | Subject |
|---|---|---|
| Magic link | `magic-link.html` | Your Ratha Global sign-in link |
| Confirm signup | `confirm-signup.html` | Confirm your email for Ratha Global |
| Change email address | `change-email.html` | Confirm your new email for Ratha Global |

Notes:

- Every link goes to the site, not to supabase.co:
  `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next={{ .RedirectTo }}`
  (`type=email_change` in the change-email template). `/auth/confirm`
  (`AuthConfirmView.vue`) signs the visitor in with `verifyOtp` and goes on
  to `next`, the return address the site asked for. A link on the sender's
  own domain is better for spam filters, and a mail scanner that opens the
  link can't use it up, since signing in needs the page's JavaScript.
  `/auth/confirm` must be live on main before these templates go into
  Supabase, or the links won't work.
- Headings use Asul (the site's serif) from Google Fonts, with Georgia as the
  fallback; Gmail and Outlook ignore web fonts and show Georgia.
- The logo loads from `https://www.rathaglobal.com/email/ratha-global-logo.png`
  (`public/email/`). It shows only after this branch is live on main.
- Confirm signup goes to anyone whose email has no account yet: someone
  signing up, and (with pay-first checkout on) a buyer who paid signed out.
  Its wording fits both and promises nothing about a purchase.
- There is no Reset Password template to brand: the site has no passwords.
- The sender name ("Ratha Global") and address are set with the SMTP
  settings (Authentication > Emails > SMTP Settings), not in these files.
- For deliverability, keep auth emails to the one action link: no tracking,
  no link shorteners and no promotional content.
- No "copy this address" fallback showing the link as text. Brevo rewrites
  every link to its own tracking address (r.mail.rathaglobal.com), so the
  text and the real link differ, which Outlook scores as phishing: the
  sign-in email went to junk with a spam score of 5 because of it. The
  button is the only link.
