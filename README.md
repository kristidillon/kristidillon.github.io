# LoupeUp

Static site for [LoupeUp](https://loupeup.com/), dental business education and consulting. GitHub Pages serves these files as they are. There is no build step. Board review on the site is dental hygiene board exam prep for hygiene students and new graduates, taught by Kristi Dillon, RDH. The page stays at `/board-review/`.

The old résumé files are gone. `/resume/` and the old PDF and HTML addresses send visitors to the founder page at `/founder/`. `/chair-time-cost/` sends visitors to chairtimecost.com.

Owner setup for the contact address, Stripe Payment Links, and member accounts (a Cloudflare Worker with D1) is in [docs/ACCOUNTS-SETUP.md](docs/ACCOUNTS-SETUP.md). Secrets do not belong in this repo. `js/config.js` holds placeholders only.

Preview locally:

```sh
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`.

The founder page is `/founder/`. To add a headshot, replace `/assets/founder-headshot.png` with a 1200×1500 (4:5 portrait) sRGB PNG, same filename. No HTML change is needed.
