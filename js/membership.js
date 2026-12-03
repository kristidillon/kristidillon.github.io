/* Membership page: fills the trial length from the accounts API. Plan prices are static on the page and match Stripe. */
(function () {
  "use strict";
  var base = String(window.API_BASE || "").replace(/\/+$/, "");
  if (!base || typeof fetch !== "function") return;
  fetch(base + "/config", { credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (c) {
    if (!c || !c.trialDays) return;
    document.querySelectorAll("[data-trial-days]").forEach(function (n) { n.textContent = String(c.trialDays); });
  }).catch(function () {});
})();
