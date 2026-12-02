/* Runs in <head>, before first paint.
   1) Marks the page as script-enabled, so collapsed panels only collapse when the script that opens them is running.
   2) Marks the page as running inside the installed app (standalone window), so the app layout is in place before paint.
      A normal browser tab never gets the is-app class, so the regular site is unchanged. */
(function () {
  var root = document.documentElement;
  root.classList.add("js");
  try {
    var standalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      (window.matchMedia && window.matchMedia("(display-mode: window-controls-overlay)").matches) ||
      window.navigator.standalone === true;
    if (standalone) root.classList.add("is-app");
  } catch (err) {}
})();
