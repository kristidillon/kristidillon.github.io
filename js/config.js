/* LoupeUp configuration — the only place for contact, Stripe links, and the accounts API address.
   TODO(owner): confirm CONTACT_EMAIL before launch.
   Paste Stripe Payment Links into STRIPE_LINKS. Leave "" to use Book a consult.
   API_BASE is the public address of the LoupeUp accounts Worker. Never put a secret key in this file. */

var CONTACT_EMAIL = "hello@loupeup.com";

/* Free 30-minute phone consult. Leave "" to keep Book a consult on the mailto / contact fallback.
   Only https://calendly.com/ links are used. */
var CALENDLY_URL = "https://calendly.com/loupeup/free-consult";

var STRIPE_LINKS = {
  "single-session": "",
  "team-workshop": "",
  "practice-partnership": "",
  "self-serve-guides": "",
  "board-review": "",
  "guide-doctor-clinical-day": "",
  "guide-doctor-digital": "",
  "guide-hygienist-system": "",
  "guide-hygienist-airway": "",
  "guide-assistant-handoff": "",
  "guide-front-desk": "",
  "guide-coordinator": "",
  "guide-billing-claim": "",
  "guide-billing-cdt": "",
  "guide-all-digital": "",
  "growing-your-dental-practice": "https://buy.stripe.com/dRm4gy4O9ePmfC80Mf5J602",
  "starting-a-dental-practice": "https://buy.stripe.com/5kQ3cucgBaz6ahOamP5J603",
  "nbdhe-study-guide": "https://buy.stripe.com/eVq28qa8tePm4Xudz15J604",
  "dat-study-guide": "https://buy.stripe.com/dRm3cu6WhfTqahObqT5J605"
};

/* Public address of the accounts and library API (a Cloudflare Worker). Set this to https://api.loupeup.com
   if the Worker is later attached to that hostname, and update the connect-src host in each page's CSP to match. */
var API_BASE = "https://loupeup-downloads.loupeup.workers.dev";

function siteAuthConfigured() {
  var base = String(window.API_BASE || "").trim();
  if (!base) return false;
  try {
    var parsed = new URL(base);
    return parsed.protocol === "https:";
  } catch (err) {
    return false;
  }
}
