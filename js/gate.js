/* Hide member pages before paint when auth is configured. Fail closed. */
(function () {
  var page = document.documentElement.getAttribute("data-page") || "";
  var locked = { guides: true, board: true, account: true };
  if (!locked[page]) return;
  if (typeof siteAuthConfigured === "function" && siteAuthConfigured()) {
    document.documentElement.classList.add("members-locked");
  }
})();
