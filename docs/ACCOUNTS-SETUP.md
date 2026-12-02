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
- Student free trial: a verified `.edu` email, one per address, length set by `TRIAL_DAYS` (default 7), enforced on the server.
  The trial unlocks the quick decks and a sample chapter, not the full guides.

## Secrets and settings (Worker, not the repo)
| Name | Purpose |
| --- | --- |
| `STRIPE_RESTRICTED_KEY` | Read-only key: Checkout Sessions: Read |
| `AUTH_PEPPER` | Random secret mixed into password hashes and download signatures |
| `RESEND_API_KEY` or an `EMAIL` binding | Sends the confirmation and reset emails |
| `MAIL_FROM_ADDRESS`, `MAIL_FROM_NAME` | Sender (default `accounts@loupeup.com`) |
| `TRIAL_DAYS` | Optional, default 7 |

Sign-up, resend and forgot-password answer "email delivery is being switched on" until a mail provider is set.

## Pages
`/signup/`, `/login/`, `/forgot-password/`, `/reset-password/`, `/account/`, `/board-review/` (members only) and `/library/`.
Allowed browser origins are `https://loupeup.com` and `https://www.loupeup.com` only.
