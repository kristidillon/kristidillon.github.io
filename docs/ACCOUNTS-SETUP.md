# Member accounts and library (Cloudflare)

The static site talks to one Cloudflare Worker, `loupeup-downloads`, at the address in `API_BASE` (`js/config.js`).
The Worker stores accounts in a D1 database (`loupeup-members`) and keeps the paid PDFs and quick decks in its KV namespace.
Nothing paid is in this repository, and no secret belongs here.

## What the Worker does
- Sign-up with email confirmation, log in, log out, forgot and reset password, change password, profile, delete account.
- Sessions are opaque bearer tokens (30 days) kept in the browser's localStorage. The server stores only a SHA-256 hash.
- Passwords: PBKDF2-SHA256 with a per-user random salt and a server-side pepper (`AUTH_PEPPER`). Minimum 12 characters.
- Library: purchases are matched by confirmed email using Stripe Checkout Sessions on the four Payment Links, or claimed by Checkout session id.
- Downloads: signed links that expire after 120 seconds. The old `/download?session_id=cs_live_...` route is unchanged.
- Free trial (from Dec 2026): Student Practice and Provider start with 14 days free, then bill monthly. The trial lives on
  those two Stripe Payment Links ("Include a free trial", 14 days), so Stripe saves the card and charges when the trial ends.
  Study + Tutoring has no trial. The Worker must treat a subscription with status `trialing` as an active plan.
  Recommended in Stripe: Settings > Billing > Subscriptions and emails > send a reminder before a free trial ends.
- Old student trial (retired from the site): a verified `.edu` email, no card, length `TRIAL_DAYS` (default 7).
  The site no longer offers the start button; members already in that trial still see their days left.

## Secrets and settings (Worker, not the repo)
| Name | Purpose |
| --- | --- |
| `STRIPE_RESTRICTED_KEY` | Read-only key: Checkout Sessions: Read |
| `AUTH_PEPPER` | Random secret mixed into password hashes and download signatures |
| `RESEND_API_KEY` | Sends the confirmation and reset emails through Resend (live since Dec 4, 2026) |
| `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME` | Sender, optional (default `LoupeUp <accounts@loupeup.com>`) |
| `TRIAL_DAYS` | Optional, default 7 |

Email is live. Resend sends from `accounts@loupeup.com` (the loupeup.com domain is verified there). If the key is ever missing, sign-up, resend and forgot-password return a "mail unavailable" error instead of silently failing, and `/health` on the Worker shows `mail` as `resend` when it is set.

## Pages
`/signup/`, `/login/`, `/forgot-password/`, `/reset-password/`, `/account/`, `/board-review/` (members only) and `/library/`.

## Analytics
Public pages load Cloudflare Web Analytics (cookie-free). The beacon is left off the sign-in, password, account and library pages because confirmation and reset links carry a token in the address. The beacon needs `https://static.cloudflareinsights.com` in `script-src` and `https://cloudflareinsights.com` in `connect-src` of each page's CSP meta tag.
Allowed browser origins are `https://loupeup.com` and `https://www.loupeup.com` only.
