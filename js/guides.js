/* Guide catalog filters and short-lived private downloads. */
(function () {
  var STATE_NAMES = {
    ny: "New York",
    nj: "New Jersey",
    ct: "Connecticut",
    more: "More states coming"
  };

  var downloadsArmed = false;

  function setupFilters() {
    var buttons = document.querySelectorAll("[data-role-filter]");
    var cards = document.querySelectorAll(".guide-card");
    var select = document.getElementById("state");
    var moreNote = document.getElementById("more-states");
    if (!buttons.length) return;

    function applyRole(role) {
      cards.forEach(function (card) {
        var cardRole = card.getAttribute("data-role");
        var show = role === "all" || cardRole === role || cardRole === "shared";
        card.hidden = !show;
      });
      buttons.forEach(function (btn) {
        btn.setAttribute("aria-pressed", btn.getAttribute("data-role-filter") === role ? "true" : "false");
      });
    }

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        applyRole(btn.getAttribute("data-role-filter"));
      });
    });

    function applyState() {
      if (!select) return;
      var state = select.value;
      document.querySelectorAll("[data-state-label]").forEach(function (node) {
        node.textContent = STATE_NAMES[state] || state;
      });
      if (moreNote) moreNote.hidden = state !== "more";
      document.querySelectorAll("[data-download]").forEach(function (btn) {
        var national = btn.getAttribute("data-national") === "true";
        btn.setAttribute("data-state", state);
        btn.disabled = (!national && state === "more") || !downloadsArmed;
      });
    }

    if (select) select.addEventListener("change", applyState);
    applyState();
  }

  function bindDownloads(api) {
    var select = document.getElementById("state");
    downloadsArmed = true;
    if (select) select.dispatchEvent(new Event("change"));
    document.querySelectorAll("[data-download]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var chosen = select ? select.value : "";
        var status = btn.parentElement.querySelector("[data-file-status]");
        var id = btn.getAttribute("data-download");
        var rel = (window.GUIDE_FILES || {})[id];
        var national = btn.getAttribute("data-national") === "true" || (rel && rel.indexOf("/") === -1);
        if (!national && chosen === "more") {
          if (status) status.textContent = "Guides for more states are not available yet.";
          return;
        }
        if (!rel || !api.client) {
          if (status) status.textContent = "Coming soon. This PDF isn't in the library yet.";
          return;
        }
        var path = national ? rel : chosen + "/" + rel;
        if (status) status.textContent = "Checking the private library…";
        api.client.storage.from("guides").createSignedUrl(path, 120).then(function (result) {
          if (result.error || !result.data || !result.data.signedUrl) {
            if (status) status.textContent = "Coming soon. This PDF isn't in the library yet.";
            return;
          }
          if (status) status.textContent = "Opening a short-lived link…";
          var anchor = document.createElement("a");
          anchor.href = result.data.signedUrl;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          anchor.click();
        }, function () {
          if (status) status.textContent = "Coming soon. This PDF isn't in the library yet.";
        });
      });
    });
  }

  setupFilters();
  if (typeof window.loupeWhenReady === "function") {
    window.loupeWhenReady(function (api) {
      if (api && api.session) bindDownloads(api);
    });
  }
})();
