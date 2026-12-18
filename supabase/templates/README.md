# Supabase Auth email templates

Branded HTML for the emails Supabase Auth sends. They match the look of the
Ratha Global newsletter: paper card, logo and wordmark, terracotta button. Each
file uses inline styles and a table layout so it renders in Outlook, Gmail and
Apple Mail.

These files only take effect once they are pasted into the Supabase dashboard,
under Authentication > Emails > Templates. The repo has no `config.toml`, so
nothing here is deployed automatically.

| Dashboard template | File | Subject |
|---|---|---|
| Magic link | `magic-link.html` | Your Ratha Global sign-in link |
| Confirm signup | `confirm-signup.html` | Confirm your Ratha Global account |
| Change email address | `change-email.html` | Confirm your new email for Ratha Global |

Notes:

- Every link is `{{ .ConfirmationURL }}`, the same variable the default
  templates use, so the `redirect_to` the site passes keeps working.
- The logo loads from `https://www.rathaglobal.com/email/ratha-global-logo.png`
  (`public/email/`). It shows only after this branch is live on main.
- For deliverability, keep auth emails to the one action link: no tracking,
  no link shorteners and no promotional content.
