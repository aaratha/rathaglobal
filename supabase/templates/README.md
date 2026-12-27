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

- Every link is `{{ .ConfirmationURL }}`, the same variable the default
  templates use, so the `redirect_to` the site passes keeps working.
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
