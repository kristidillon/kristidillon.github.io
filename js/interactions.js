/* LoupeUp page interactions. Plain JavaScript, no network calls.
   Every enhancement is optional: without this file the pages still read and link correctly. */
(function () {
  "use strict";

  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function reduced() { return !!(reduceQuery && reduceQuery.matches); }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function ready(fn) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fn);
    else fn();
  }

  /* ---------- Smooth in-page anchors with focus handling ---------- */
  function initAnchors() {
    document.addEventListener("click", function (event) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      var link = event.target.closest ? event.target.closest("a[href]") : null;
      if (!link || link.target === "_blank") return;
      var url;
      try { url = new URL(link.href, window.location.href); } catch (err) { return; }
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash || url.hash === "#") return;
      var target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: reduced() ? "auto" : "smooth", block: "start" });
      if (window.history && history.pushState) history.pushState(null, "", url.hash);
      if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
      target.focus({ preventScroll: true });
    });
  }

  /* ---------- Header condenses on scroll; nav highlights the section in view ---------- */
  function initHeader() {
    var header = $(".site-header");
    if (!header) return;
    var ticking = false;
    function update() {
      ticking = false;
      header.classList.toggle("is-condensed", window.scrollY > 48);
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    update();

    if (!("IntersectionObserver" in window)) return;
    var links = $$('#site-nav a[href^="/#"]');
    if (!links.length || window.location.pathname !== "/") return;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute("href").slice(2)] = a; });
    var visible = {};
    function mark() {
      var current = null;
      var ids = Object.keys(map);
      for (var i = 0; i < ids.length; i++) {
        if (visible[ids[i]]) current = ids[i];
      }
      links.forEach(function (a) {
        var on = current && map[current] === a;
        a.classList.toggle("is-active", !!on);
        if (on) a.setAttribute("aria-current", "location");
        else if (a.getAttribute("aria-current") === "location") a.removeAttribute("aria-current");
      });
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { visible[entry.target.id] = entry.isIntersecting; });
      mark();
    }, { rootMargin: "-35% 0px -55% 0px", threshold: 0 });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }

  /* ---------- Mobile menu: focus in, trap, Escape, outside click ---------- */
  function initMenu() {
    var toggle = $(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!toggle || !nav) return;
    function isOpen() { return nav.classList.contains("is-open"); }
    function focusables() {
      return $$("a[href], button:not([disabled])", nav).filter(function (el) { return el.offsetParent !== null; });
    }
    function closeMenu(returnFocus) {
      if (!isOpen()) return;
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "Menu";
      if (returnFocus) toggle.focus();
    }
    toggle.addEventListener("click", function () {
      /* site.js has already toggled the menu by the time this runs. */
      window.setTimeout(function () {
        if (isOpen()) {
          var items = focusables();
          if (items.length) items[0].focus();
        }
      }, 0);
    });
    /* Capture phase, so this runs before site.js closes the menu on Escape. */
    document.addEventListener("keydown", function (event) {
      if (!isOpen()) return;
      if (event.key === "Escape") {
        window.setTimeout(function () { toggle.focus(); }, 0);
        return;
      }
      if (event.key !== "Tab") return;
      /* Tab order is the toggle, then the links. Wrap at both ends. */
      var order = [toggle].concat(focusables());
      var idx = order.indexOf(document.activeElement);
      if (idx === -1) return;
      if (event.shiftKey && idx === 0) { event.preventDefault(); order[order.length - 1].focus(); }
      else if (!event.shiftKey && idx === order.length - 1) { event.preventDefault(); toggle.focus(); }
    }, true);
    document.addEventListener("click", function (event) {
      if (!isOpen()) return;
      if (nav.contains(event.target) || toggle.contains(event.target)) return;
      closeMenu(false);
    });
    window.addEventListener("resize", function () {
      if (window.innerWidth >= 1180 && isOpen()) closeMenu(false);
    });
  }

  /* ---------- Back to top ---------- */
  function initBackToTop() {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "to-top";
    btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML = '<span aria-hidden="true">&uarr;</span>';
    document.body.appendChild(btn);
    var ticking = false;
    function update() {
      ticking = false;
      btn.classList.toggle("is-visible", window.scrollY > 700);
    }
    window.addEventListener("scroll", function () {
      if (!ticking) { ticking = true; window.requestAnimationFrame(update); }
    }, { passive: true });
    btn.addEventListener("click", function () {
      window.scrollTo({ top: 0, behavior: reduced() ? "auto" : "smooth" });
      var skip = $(".skip");
      var main = document.getElementById("main");
      var target = main || skip;
      if (target) {
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      }
    });
    update();
  }

  /* ---------- Count-up for the numerals in the facts strip ---------- */
  function initCountUp() {
    var nodes = $$(".fact-num");
    if (!nodes.length) return;
    nodes.forEach(function (node) {
      var text = node.textContent.trim();
      var m = /^(\d+)(\D*)$/.exec(text);
      if (!m) return;
      var finalValue = parseInt(m[1], 10);
      var suffix = m[2];
      var isYear = finalValue >= 1900;
      var start = isYear ? finalValue - 24 : 0;
      node.textContent = "";
      var sr = document.createElement("span");
      sr.className = "sr-only";
      sr.textContent = text;
      var shown = document.createElement("span");
      shown.setAttribute("aria-hidden", "true");
      shown.textContent = text;
      node.appendChild(sr);
      node.appendChild(shown);
      node.setAttribute("data-count-final", text);

      function run() {
        if (reduced()) { shown.textContent = text; return; }
        var duration = 1100;
        var t0 = null;
        function step(ts) {
          if (t0 === null) t0 = ts;
          var p = Math.min(1, (ts - t0) / duration);
          var eased = 1 - Math.pow(1 - p, 3);
          shown.textContent = Math.round(start + (finalValue - start) * eased) + (p === 1 ? suffix : "");
          if (p < 1) window.requestAnimationFrame(step);
          else shown.textContent = text;
        }
        shown.textContent = String(start);
        window.requestAnimationFrame(step);
      }
      if (!("IntersectionObserver" in window) || reduced()) { shown.textContent = text; return; }
      var seen = false;
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !seen) { seen = true; io.disconnect(); run(); }
        });
      }, { threshold: 0.6 });
      io.observe(node);
    });
  }

  /* ---------- Copy the colleague code ---------- */
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.className = "sr-only";
      document.body.appendChild(area);
      area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      document.body.removeChild(area);
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }
  function initCopyCode() {
    var CODE = "COLLEAGUE10";
    $$(".pay-note, .faq-answer p").forEach(function (p) {
      if (p.children.length || p.textContent.indexOf(CODE) === -1) return;
      var parts = p.textContent.split(CODE);
      p.textContent = "";
      parts.forEach(function (part, i) {
        p.appendChild(document.createTextNode(part));
        if (i < parts.length - 1) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "copy-code";
          btn.setAttribute("aria-label", CODE + " Copy code");
          var label = document.createElement("span");
          label.textContent = CODE;
          var state = document.createElement("span");
          state.className = "copy-state";
          state.textContent = "Copy";
          state.setAttribute("aria-hidden", "true");
          var live = document.createElement("span");
          live.className = "sr-only";
          live.setAttribute("role", "status");
          btn.appendChild(label);
          btn.appendChild(state);
          btn.appendChild(live);
          var timer = null;
          btn.addEventListener("click", function () {
            copyText(CODE).then(function () {
              btn.classList.add("is-copied");
              state.textContent = "Copied";
              live.textContent = "Copied " + CODE;
            }, function () {
              state.textContent = "Select and copy";
              live.textContent = "Copy was blocked. Select the code and copy it.";
            });
            window.clearTimeout(timer);
            timer = window.setTimeout(function () {
              btn.classList.remove("is-copied");
              state.textContent = "Copy";
              live.textContent = "";
            }, 2200);
          });
          p.appendChild(btn);
        }
      });
    });
  }

  /* ---------- Disclosures (accordions) ---------- */
  function setDisclosure(trigger, panel, open) {
    trigger.setAttribute("aria-expanded", open ? "true" : "false");
    panel.classList.toggle("is-open", open);
    if ("inert" in panel) panel.inert = !open;
  }
  function bindDisclosure(trigger, panel, group) {
    setDisclosure(trigger, panel, trigger.getAttribute("aria-expanded") === "true");
    trigger.addEventListener("click", function () {
      var open = trigger.getAttribute("aria-expanded") !== "true";
      if (open && group) {
        $$("[data-disclose]", group).forEach(function (other) {
          if (other === trigger) return;
          var p = document.getElementById(other.getAttribute("aria-controls"));
          if (p) setDisclosure(other, p, false);
        });
      }
      setDisclosure(trigger, panel, open);
    });
  }
  function initDisclosures() {
    $$("[data-disclose]").forEach(function (trigger) {
      var panel = document.getElementById(trigger.getAttribute("aria-controls"));
      if (!panel) return;
      bindDisclosure(trigger, panel, trigger.closest("[data-accordion]"));
    });
  }

  /* ---------- Hero chooser: practice or student ---------- */
  function initChooser() {
    var root = $(".chooser");
    if (!root) return;
    var buttons = $$("[data-choice]", root);
    var panels = $$("[data-panel]", root);
    function choose(name) {
      buttons.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-choice") === name ? "true" : "false"); });
      panels.forEach(function (p) { p.classList.toggle("is-active", p.getAttribute("data-panel") === name); });
    }
    buttons.forEach(function (b) {
      b.addEventListener("click", function () { choose(b.getAttribute("data-choice")); });
      b.addEventListener("keydown", function (event) {
        if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
        var i = buttons.indexOf(b);
        var next = buttons[(i + (event.key === "ArrowRight" ? 1 : buttons.length - 1)) % buttons.length];
        event.preventDefault();
        next.focus();
        choose(next.getAttribute("data-choice"));
      });
    });
    /* The "For students" path card on the page should open the student steps too. */
    $$('.path-b[href="#students"]').forEach(function (a) {
      a.addEventListener("click", function () { choose("student"); });
    });
    $$('.path-a[href="#services"]').forEach(function (a) {
      a.addEventListener("click", function () { choose("practice"); });
    });
  }

  /* ---------- Services list becomes an accordion ---------- */
  function initServices() {
    var items = $$(".service-list > li");
    if (!items.length) return;
    var list = $(".service-list");
    list.setAttribute("data-accordion", "");
    items.forEach(function (li, i) {
      var box = li.querySelector("div");
      var h3 = box && box.querySelector("h3");
      if (!h3) return;
      var body = $$("p", box);
      var title = h3.textContent;
      var id = "service-panel-" + (i + 1);
      var trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "acc-trigger";
      trigger.setAttribute("data-disclose", "");
      trigger.setAttribute("aria-controls", id);
      trigger.setAttribute("aria-expanded", i === 0 ? "true" : "false");
      trigger.textContent = title;
      h3.textContent = "";
      h3.appendChild(trigger);
      var panel = document.createElement("div");
      panel.className = "disclosure";
      panel.id = id;
      var inner = document.createElement("div");
      inner.className = "disclosure-inner";
      body.forEach(function (p) { inner.appendChild(p); });
      panel.appendChild(inner);
      box.appendChild(panel);
      bindDisclosure(trigger, panel, list);
    });
  }

  /* ---------- Tier descriptions: clamp, with a Read more toggle when they overflow ---------- */
  function initTiers() {
    var cards = $$(".tier");
    if (!cards.length) return;
    var entries = [];
    cards.forEach(function (card, i) {
      var desc = null;
      $$(":scope > p", card).forEach(function (p) {
        if (!desc && !p.classList.contains("tier-label") && !p.classList.contains("pay-note") && !p.classList.contains("trust")) desc = p;
      });
      if (!desc) return;
      desc.classList.add("tier-desc");
      desc.id = desc.id || "tier-desc-" + (i + 1);
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "more-toggle";
      btn.setAttribute("aria-controls", desc.id);
      btn.setAttribute("aria-expanded", "false");
      btn.textContent = "Read more";
      btn.hidden = true;
      desc.insertAdjacentElement("afterend", btn);
      btn.addEventListener("click", function () {
        var open = btn.getAttribute("aria-expanded") !== "true";
        desc.classList.toggle("is-expanded", open);
        btn.setAttribute("aria-expanded", open ? "true" : "false");
        btn.textContent = open ? "Read less" : "Read more";
      });
      entries.push({ desc: desc, btn: btn });
    });
    function measure() {
      entries.forEach(function (e) {
        if (e.desc.classList.contains("is-expanded")) { e.btn.hidden = false; return; }
        e.btn.hidden = !(e.desc.scrollHeight > e.desc.clientHeight + 2);
      });
    }
    measure();
    window.addEventListener("resize", measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  }

  /* ---------- Guides library: result count, animated entry, empty shelves ---------- */
  function initGuideFilters() {
    var cards = $$(".guide-card");
    var filters = $(".filters");
    if (!cards.length || !filters || !("MutationObserver" in window)) return;
    var status = document.createElement("p");
    status.className = "results-count";
    status.setAttribute("role", "status");
    var chips = $(".chip-row", filters);
    if (chips) chips.insertAdjacentElement("afterend", status);
    function refresh() {
      var shown = cards.filter(function (c) { return !c.hidden; }).length;
      status.textContent = "Showing " + shown + " of " + cards.length + " guides";
      $$(".guide-grid").forEach(function (grid) {
        var any = $$(".guide-card", grid).some(function (c) { return !c.hidden; });
        var title = grid.previousElementSibling;
        if (title && title.classList.contains("shelf-title")) title.hidden = !any;
        grid.hidden = !any;
      });
    }
    var observer = new MutationObserver(function (records) {
      records.forEach(function (r) {
        var card = r.target;
        if (!card.hidden && r.oldValue !== null && !reduced()) {
          card.classList.remove("is-entering");
          void card.offsetWidth;
          card.classList.add("is-entering");
        }
      });
      refresh();
    });
    cards.forEach(function (c) {
      observer.observe(c, { attributes: true, attributeFilter: ["hidden"], attributeOldValue: true });
      c.addEventListener("animationend", function () { c.classList.remove("is-entering"); });
    });
    refresh();
  }


  ready(function () {
    initAnchors();
    initHeader();
    initMenu();
    initBackToTop();
    initCountUp();
    initCopyCode();
    initDisclosures();
    initChooser();
    initServices();
    initTiers();
    initGuideFilters();
    /* @@INIT@@ */
  });
})();
