/* Guide catalog filters. Paid guides download from the member library (/library/). */
(function () {
  var STATE_NAMES = {
    ny: "New York",
    nj: "New Jersey",
    ct: "Connecticut",
    more: "More states coming"
  };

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
    }

    if (select) select.addEventListener("change", applyState);
    applyState();
  }

  setupFilters();
})();
