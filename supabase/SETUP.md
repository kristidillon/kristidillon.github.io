# LoupeUp accounts and payments — owner setup

This site is static. GitHub Pages cannot hide a file that is committed in the repository. Guide PDFs stay protected only if they live in the private Supabase bucket below and are never committed here. The login pages in this repo are a door on the interface. Anyone can read the HTML.

Do not add a HIPAA compliance or certification claim to the site, to Stripe, or to Supabase. The privacy page states only what the site actually does.

## 1. Contact address

Open `js/config.js`. `CONTACT_EMAIL` is `hello@loupeup.com` until you change it. Confirm the mailbox before the domain goes live. Every consult link is built from that one value.

## 2. Stripe Payment Links

1. In the Stripe Dashboard, create a product for each tier or guide you actually sell.
2. Create a Payment Link (hosted Checkout) for each product. Checkout includes Apple Pay, Google Pay, and Link when those methods are enabled. Link and Apple Pay are on by default for Checkout; confirm they are enabled for this account.
3. Paste each `https://buy.stripe.com/...` URL into `STRIPE_LINKS` in `js/config.js`, using the key already in that object (`single-session`, `team-workshop`, `practice-partnership`, `self-serve-guides`, `board-review`, and the `guide-...` keys). The `board-review` link is for dental hygiene board review only, for hygiene students and new graduates. Do not rename that key.
4. Leave a value as `""` if you do not have a link yet. The button stays “Book a consult” and opens an email draft.
5. Confirm the amount on each Payment Link in Stripe. This repository does not list prices. Do not add prices to the site unless you intend to show them, and do not invent them here.

Card numbers are entered on Stripe’s site, not on LoupeUp. There is no Stripe secret key in this repo. Do not add one.

## 3. Supabase project

1. Create a Supabase project.
2. Authentication → Providers → Email: turn email confirmation on.
3. Authentication → Password: set the minimum length to 12 so the server matches the form.
4. Authentication → URL configuration:
   - Site URL: `https://loupeup.com`
   - Redirect URLs:
     - `https://loupeup.com/login/`
     - `https://loupeup.com/reset-password/`
     - `https://loupeup.com/**`
   - Add the same three paths on `https://kristidillon.github.io` if you test before the custom domain is connected.
5. SQL editor: run `supabase/schema.sql` from top to bottom.
   - It creates `public.profiles` (`id`, `role`, `office_name`, `created_at`).
   - A trigger copies role and office or school name from sign-up metadata. Providers and dental staff must have an office name. Students may leave school blank.
   - Row Level Security lets a signed-in user read and update only their own row. They can update `office_name` only.
   - It creates a private Storage bucket named `guides` (not public) and a select policy for signed-in users. There is no browser upload policy. You upload files from the dashboard.
6. Project Settings → API: copy the project URL and the **anon public** key (or the publishable key that starts with `sb_publishable_`). Paste them into `SUPABASE_URL` and `SUPABASE_ANON_KEY` in `js/config.js`.
7. Do not paste the service-role key or any `sb_secret_` key. The site refuses to start auth if the key looks like a secret. If a secret was ever committed, rotate it in Supabase and remove it from git history.

Until both values are real, member pages say “Member login opens soon” and do not call Supabase.

The browser client uses the implicit email flow so a confirmation or reset link still works when the inbox opens it in another browser. Tokens in that link sit in the URL fragment, which GitHub Pages does not receive. After the page reads them, the script removes the fragment.

Password reset redirect: `https://loupeup.com/reset-password/`
Email confirmation redirect: `https://loupeup.com/login/`

## 4. Guide PDFs

Upload PDFs into the private `guides` bucket. Paths the site requests:

- `ny/doctor/clinical-day.pdf`
- `ny/doctor/digital-workflow.pdf`
- `ny/hygienist/hygiene-visit.pdf`
- `ny/hygienist/airway-sleep-tmj.pdf`
- `ny/assistant/digital-handoff.pdf`
- `ny/front-desk/scheduling.pdf`
- `ny/treatment-coordinator/presenting-a-plan.pdf`
- `ny/billing/how-a-claim-moves.pdf`
- `ny/billing/cdt-codes.pdf`
- `ny/shared/going-digital.pdf`

Use the same filenames under `nj/` and `ct/`. A signed-in member gets a link that lasts 120 seconds. If the object is missing, the card stays “Coming soon.” Do not commit those PDFs to this repository. A file in the repo is public, logged-in or not.

### Practice-owner playbooks

Two listings are not state packets. Their `GUIDE_FILES` values have no slash, so the site requests the object name itself, with no `ny/`, `nj/`, or `ct/` folder. Upload these two PDFs to the private `guides` bucket at the bucket root. Do not commit them to this repository.

| Listing key in `STRIPE_LINKS` and `GUIDE_FILES` | Object name in the bucket |
| --- | --- |
| `growing-your-dental-practice` | `LoupeUp-Growing-Your-Dental-Practice.pdf` |
| `starting-a-dental-practice` | `LoupeUp-Starting-a-Dental-Practice.pdf` |
| `nbdhe-study-guide` | `LoupeUp-NBDHE-Study-Guide.pdf` |
| `dat-study-guide` | `LoupeUp-DAT-Study-Guide.pdf` |

Leave the Stripe values empty until you paste a real `https://buy.stripe.com/...` Payment Link. Until then the button says “Book a consult.” The prices shown on the cards are $14.99 for each playbook, $4.99 for the NBDHE study guide, and $19.70 for the DAT study guide. Set that amount on the Payment Link in Stripe. The site does not charge the card.

The guide text on the site is general education. It is not a statement of New York, New Jersey, or Connecticut law, and it is not a CDT manual. CDT means Current Dental Terminology, the ADA procedure-code set. Confirm that reading before you publish a PDF that teaches codes.

## 5. What GitHub Pages cannot do

The site sets a Content-Security-Policy meta tag: scripts, styles, and fonts from this site only; connections to this site and `https://*.supabase.co`; no frames. GitHub Pages does not let you set real HTTP headers, so HSTS, `X-Frame-Options`, and `frame-ancestors` are not available. Stripe Checkout is a normal link to `https://buy.stripe.com`, not an embedded frame, so `js.stripe.com` is not allowed and is not loaded.

## 6. Custom domain

Do not add a CNAME file until you mean to point `loupeup.com` at this repository. That step was left for you on purpose.
