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
/* Anti-framing. GitHub Pages cannot send X-Frame-Options or frame-ancestors, so a page that finds itself inside
   another site's frame hides itself and tries to break out. This protects the sign-in and account forms from click-jacking. */
(function () {
  try {
    if (window.top !== window.self) {
      document.documentElement.style.display = "none";
      window.top.location.href = window.self.location.href;
    }
  } catch (err) {
    document.documentElement.style.display = "none";
  }
})();

/* Old About anchors on the home page now live at /founder/. */
(function () {
  try {
    var path = location.pathname;
    if ((path === "/" || path === "/index.html") && /^#about\/?$/i.test(location.hash)) {
      location.replace("/founder/" + location.search);
    }
  } catch (err) {}
})();
