/* LoupeUp service worker.
   - Caches the public pages, styles, scripts, fonts, icons and study decks so they open offline.
   - Never touches non-GET requests, other origins (Stripe, Calendly, the accounts API), or the sign-in and member pages.
   Bump VERSION when the precache list changes. */
var VERSION = "v12";
var CACHE = "loupeup-" + VERSION;
var PRECACHE = [
  "/", "/founder/", "/guides/", "/study/", "/offline/", "/membership/", "/cdt-by-state/",
  "/css/styles.css", "/js/boot.js", "/js/i18n.js", "/js/i18n-es.js", "/js/config.js", "/js/site.js", "/js/validate.js", "/js/interactions.js", "/js/guides.js", "/js/app.js", "/js/study.js", "/js/studylog.js", "/css/library.css", "/js/membership.js", "/css/cdt-by-state.css", "/js/cdt-by-state.js", "/study/nbdhe-flashcards/", "/css/flashcards.css", "/js/flashcards.js", "/study/decks/nbdhe-cards-sample.json", "/study/inbde-flashcards/", "/study/decks/inbde-cards-sample.json",
  "/study/decks/index.json", "/study/decks/all.json",
  "/study/decks/ch1.json", "/study/decks/ch2.json", "/study/decks/ch3.json", "/study/decks/ch4.json", "/study/decks/ch5.json", "/study/decks/ch6.json",
  "/assets/fonts/outfit-latin-400-normal.woff2", "/assets/fonts/outfit-latin-500-normal.woff2", "/assets/fonts/outfit-latin-600-normal.woff2", "/assets/fonts/outfit-latin-700-normal.woff2",
  "/assets/fonts/anton-latin-400-normal.woff2", "/assets/fonts/instrument-serif-latin-400-italic.woff2",
  "/assets/logo-on-dark.svg", "/assets/logo.svg", "/favicon.svg", "/assets/icons/icon-192.png", "/site.webmanifest"
];
/* Paths the worker leaves completely alone (always straight to the network). */
var BYPASS = /^\/(login|signup|account|forgot-password|reset-password|board-review|library)(\/|$)|^\/js\/(auth|gate|library)\.js$/;

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: "reload" })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf("loupeup-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isStatic(url) { return /\.(woff2|svg|png|jpg|jpeg|webp|ico)$/i.test(url.pathname); }

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js" || BYPASS.test(url.pathname)) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) { return hit || caches.match("/offline/"); });
      })
    );
    return;
  }

  if (isStatic(url)) {
    event.respondWith(
      caches.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
          return res;
        });
      })
    );
    return;
  }

  /* Scripts, styles, deck JSON, manifest: network first, cached copy when offline. */
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    }).catch(function () { return caches.match(req); })
  );
});
