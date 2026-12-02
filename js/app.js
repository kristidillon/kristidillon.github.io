/* LoupeUp app support: service worker, "Install app" button, iOS Add to Home Screen hint,
   and the bottom tab bar inside the installed app. No network calls other than registering /sw.js. */
(function () {
  "use strict";
  var root = document.documentElement;
  var isApp = root.classList.contains("is-app");

  /* ---------- service worker ---------- */
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(function () {});
    });
  }

  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "text") n.textContent = attrs[k];
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(c); });
    return n;
  }
  var SVGNS = "http://www.w3.org/2000/svg";
  function icon(paths) {
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "24");
    svg.setAttribute("height", "24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "square");
    svg.setAttribute("stroke-linejoin", "miter");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    paths.forEach(function (d) {
      var p = document.createElementNS(SVGNS, "path");
      p.setAttribute("d", d);
      svg.appendChild(p);
    });
    return svg;
  }

  /* ---------- bottom tab bar (installed app, phones) ---------- */
  function buildTabs() {
    var tabs = [
      { href: "/", label: "Home", match: /^\/$/, d: ["M3 11 12 3l9 8", "M5 10v11h14V10", "M10 21v-6h4v6"] },
      { href: "/study/", label: "Study", match: /^\/study\//, d: ["M4 5h16v11H4z", "M8 20h8", "M12 16v4"] },
      { href: "/library/", label: "Library", match: /^\/library\//, d: ["M4 4h4v16H4z", "M10 4h4v16h-4z", "M16 5l4 1-3 14-4-1z"] },
      { href: "/guides/", label: "Guides", match: /^\/guides\//, d: ["M5 3h14v18H5z", "M9 8h6", "M9 12h6"] },
      { href: "/account/", label: "Account", match: /^\/(account|login|signup|forgot-password|reset-password)\//, d: ["M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z", "M4 21c0-4 3.5-7 8-7s8 3 8 7"] }
    ];
    var nav = el("nav", { class: "app-tabs", "aria-label": "App" });
    tabs.forEach(function (t) {
      var a = el("a", { href: t.href }, [icon(t.d), el("span", { text: t.label })]);
      if (t.match.test(location.pathname)) a.setAttribute("aria-current", "page");
      nav.appendChild(a);
    });
    document.body.appendChild(nav);
  }

  /* ---------- install ---------- */
  var deferred = null;
  var isIos = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var installedAlready = isApp;

  function installTargets() { return Array.prototype.slice.call(document.querySelectorAll("[data-install]")); }
  function paintInstall() {
    var canPrompt = !!deferred && !installedAlready;
    var canIos = isIos && !installedAlready && !deferred;
    installTargets().forEach(function (b) {
      b.hidden = !(canPrompt || canIos);
      b.textContent = canIos ? "Add to Home Screen" : "Install app";
    });
    Array.prototype.slice.call(document.querySelectorAll("[data-install-row]")).forEach(function (r) { r.hidden = !(canPrompt || canIos); });
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
    paintInstall();
  });
  window.addEventListener("appinstalled", function () {
    installedAlready = true;
    deferred = null;
    paintInstall();
  });

  var hint = null, hintReturn = null;
  function buildHint() {
    var title = el("h2", { id: "install-hint-title", text: "Add LoupeUp to your Home Screen" });
    var list = el("ol", { class: "install-steps" }, [
      el("li", { text: "In Safari, tap the Share button." }),
      el("li", { text: "Scroll down and tap Add to Home Screen." }),
      el("li", { text: "Tap Add. LoupeUp opens like an app." })
    ]);
    var close = el("button", { type: "button", class: "btn btn-primary", text: "Got it" });
    var box = el("div", { class: "install-box", role: "document" }, [title, list, close]);
    hint = el("div", { class: "install-hint", role: "dialog", "aria-modal": "true", "aria-labelledby": "install-hint-title", hidden: "" }, [box]);
    function shut() {
      hint.hidden = true;
      root.classList.remove("hint-open");
      if (hintReturn) hintReturn.focus();
    }
    close.addEventListener("click", shut);
    hint.addEventListener("click", function (e) { if (e.target === hint) shut(); });
    hint.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); shut(); }
      if (e.key === "Tab") { e.preventDefault(); close.focus(); }
    });
    document.body.appendChild(hint);
    hint.shut = shut;
    hint.closeBtn = close;
  }
  function openHint(from) {
    if (!hint) buildHint();
    hintReturn = from;
    hint.hidden = false;
    root.classList.add("hint-open");
    hint.closeBtn.focus();
  }

  function wireInstall() {
    var links = document.querySelector(".site-footer .footer-links");
    if (links && !links.querySelector("[data-install]")) {
      links.appendChild(el("button", { type: "button", class: "footer-install", "data-install": "", hidden: "", text: "Install app" }));
    }
    installTargets().forEach(function (b) {
      b.addEventListener("click", function () {
        if (deferred) {
          var d = deferred;
          deferred = null;
          d.prompt();
          if (d.userChoice && d.userChoice.then) d.userChoice.then(function () { paintInstall(); }, function () { paintInstall(); });
          paintInstall();
        } else if (isIos) {
          openHint(b);
        }
      });
    });
    paintInstall();
  }

  ready(function () {
    if (isApp) buildTabs();
    wireInstall();
  });
})();
