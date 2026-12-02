/* Free CDT links by state: type-ahead filter and A-Z jump bar. The list is plain HTML, so it works without this script. */
(function () {
  var tools = document.querySelector("[data-cdt-tools]");
  var input = document.getElementById("cdt-q");
  var count = document.querySelector("[data-cdt-count]");
  var empty = document.querySelector("[data-cdt-empty]");
  var groups = document.querySelectorAll(".cdt-group");
  var states = document.querySelectorAll(".cdt-state");
  var letterLinks = document.querySelectorAll("[data-letter-link]");
  if (!tools || !input || !states.length) return;
  tools.hidden = false;

  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim(); }

  function apply() {
    var q = norm(input.value);
    var shown = 0;
    states.forEach(function (li) {
      var name = li.getAttribute("data-name");
      var abbr = li.getAttribute("data-abbr");
      var hit = !q || name.indexOf(q) !== -1 || abbr === q;
      li.hidden = !hit;
      if (hit) shown += 1;
    });
    groups.forEach(function (g) {
      var any = g.querySelector(".cdt-state:not([hidden])");
      g.hidden = !any;
      var link = document.querySelector('[data-letter-link="' + g.getAttribute("data-letter") + '"]');
      if (link) {
        if (any) link.removeAttribute("aria-disabled");
        else link.setAttribute("aria-disabled", "true");
      }
    });
    count.textContent = q ? "Showing " + shown + " of " + states.length + " (50 states and DC)." : states.length + " jurisdictions: 50 states and DC.";
    empty.hidden = shown !== 0;
  }

  input.addEventListener("input", apply);
  input.addEventListener("change", apply);
  input.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { input.value = ""; apply(); }
    if (e.key === "Enter") {
      var first = document.querySelector(".cdt-state:not([hidden]) a");
      if (first && norm(input.value)) { first.focus(); first.scrollIntoView({ block: "center" }); }
    }
  });
  letterLinks.forEach(function (a) {
    a.addEventListener("click", function () { if (input.value) { input.value = ""; apply(); } });
  });
  window.addEventListener("hashchange", function () {
    var t = document.getElementById(location.hash.slice(1));
    if (t && t.classList.contains("cdt-state") && t.hidden) { input.value = ""; apply(); }
  });
  apply();
})();
