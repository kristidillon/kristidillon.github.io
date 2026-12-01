/* Home-page update banner. Hide before paint when already dismissed. */
(function () {
  var KEY = "loupeup-update-ny-block";
  try {
    if (localStorage.getItem(KEY) === "dismissed") {
      document.documentElement.classList.add("update-dismissed");
    }
  } catch (err) {
    return;
  }

  function dismiss(banner) {
    document.documentElement.classList.add("update-dismissed");
    if (banner) banner.hidden = true;
    try {
      localStorage.setItem(KEY, "dismissed");
    } catch (err) {}
  }

  function setup() {
    var banner = document.getElementById("update-banner");
    if (!banner || document.documentElement.classList.contains("update-dismissed")) return;
    var button = banner.querySelector("[data-dismiss-update]");
    if (button) {
      button.addEventListener("click", function () {
        dismiss(banner);
        var toggle = document.querySelector(".nav-toggle");
        if (toggle && getComputedStyle(toggle).display !== "none") toggle.focus();
      });
    }
    banner.addEventListener("keydown", function (event) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      dismiss(banner);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup);
  else setup();
})();
