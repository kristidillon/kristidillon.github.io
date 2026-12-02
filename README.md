# LoupeUp

Static site for [LoupeUp](https://loupeup.com/), dental business education and consulting. GitHub Pages serves these files as they are. There is no build step. Board review on the site is dental hygiene board exam prep for hygiene students and new graduates, taught by Kristi Dillon, RDH. The page stays at `/board-review/`.

Kristi Dillon’s résumé stays at [/resume/](resume/index.html). The PDFs are `Kristi-Dillon-Resume.pdf` and `Kristi-Dillon-Resume-Master.pdf` (the same file under both names). The printable source is `resume/resume.html`.

Owner setup for the contact address, Stripe Payment Links, and member accounts (a Cloudflare Worker with D1) is in [docs/ACCOUNTS-SETUP.md](docs/ACCOUNTS-SETUP.md). Secrets do not belong in this repo. `js/config.js` holds placeholders only.

Preview locally:

```sh
python3 -m http.server 8765
```

Open `http://127.0.0.1:8765/`.
