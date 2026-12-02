/* LoupeUp configuration — the only place for contact, Stripe, and Supabase.
   TODO(owner): confirm CONTACT_EMAIL before launch.
   Paste Stripe Payment Links into STRIPE_LINKS. Leave "" to use Book a consult.
   Paste the Supabase project URL and the public anon key only.
   Never put a service-role key or secret key in this file. */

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

/* Private bucket paths. A value with a slash is requested as {state}/{path}
   (ny/doctor/clinical-day.pdf, and the same shape for nj and ct).
   A value with no slash is the object name itself, with no state folder. */
var GUIDE_FILES = {
  "guide-doctor-clinical-day": "doctor/clinical-day.pdf",
  "guide-doctor-digital": "doctor/digital-workflow.pdf",
  "guide-hygienist-system": "hygienist/hygiene-visit.pdf",
  "guide-hygienist-airway": "hygienist/airway-sleep-tmj.pdf",
  "guide-assistant-handoff": "assistant/digital-handoff.pdf",
  "guide-front-desk": "front-desk/scheduling.pdf",
  "guide-coordinator": "treatment-coordinator/presenting-a-plan.pdf",
  "guide-billing-claim": "billing/how-a-claim-moves.pdf",
  "guide-billing-cdt": "billing/cdt-codes.pdf",
  "guide-all-digital": "shared/going-digital.pdf",
  "growing-your-dental-practice": "LoupeUp-Growing-Your-Dental-Practice.pdf",
  "starting-a-dental-practice": "LoupeUp-Starting-a-Dental-Practice.pdf",
  "nbdhe-study-guide": "LoupeUp-NBDHE-Study-Guide.pdf",
  "dat-study-guide": "LoupeUp-DAT-Study-Guide.pdf"
};

var SUPABASE_URL = "";
var SUPABASE_ANON_KEY = "";

function siteAuthConfigured() {
  var url = String(window.SUPABASE_URL || "").trim();
  var key = String(window.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) return false;
  if (/your|todo|placeholder|xxxx|changeme|paste|replace/i.test(url)) return false;
  if (/your|todo|placeholder|xxxx|changeme|paste|replace/i.test(key)) return false;
  try {
    var parsed = new URL(url);
    return parsed.protocol === "https:" && /\.supabase\.co$/i.test(parsed.hostname);
  } catch (err) {
    return false;
  }
}
