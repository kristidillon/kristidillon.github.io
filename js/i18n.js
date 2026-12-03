/* LoupeUp language toggle (EN | ES). Static, client-side, no build step.
   How it works: the pages are written in English. When Spanish is chosen, this script swaps each piece of visible
   text (and aria-label, title, placeholder, alt, page title and description) for its Spanish pair from /js/i18n-es.js,
   and keeps doing so for text that other scripts add later (library, study, forms, messages). Switching back restores
   the English text. Nothing is fetched from a server and no page reloads.
   Choice: saved in localStorage ("loupeup-lang"); on a first visit the browser language decides (es* = Spanish).
   A link can also open a language with ?lang=es or ?lang=en.
   Text with no Spanish pair stays in English (and is listed in LoupeI18n.missed() for QA).
   Mark English-only content with lang="en", data-no-i18n or translate="no". */
(function () {
  "use strict";
  var KEY = "loupeup-lang";
  var root = document.documentElement;
  var ATTRS = ["aria-label", "title", "placeholder", "alt", "aria-description"];
  var SKIP_TAG = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, TEMPLATE: 1 };
  var INLINE = { A: 1, STRONG: 1, EM: 1, B: 1, I: 1, SPAN: 1, CODE: 1, ABBR: 1, SMALL: 1, BR: 1, SUP: 1, SUB: 1, MARK: 1, KBD: 1, TIME: 1, CITE: 1 };
  var SKIP_SEL = "[data-no-i18n],[translate='no'],[lang='en']";
  var MONTHS = { January: "enero", February: "febrero", March: "marzo", April: "abril", May: "mayo", June: "junio", July: "julio", August: "agosto", September: "septiembre", October: "octubre", November: "noviembre", December: "diciembre" };

  var lang = "en";
  var dict = null;          /* exact pairs, normalized English -> Spanish */
  var rev = null;           /* Spanish -> English */
  var tpls = [];            /* templates with {name} slots */
  var textRec = new WeakMap();
  var attrRec = new WeakMap();
  var htmlRec = new WeakMap();
  var missed = {};
  var observer = null;
  var busy = false;
  var started = false;
  var loading = null;

  function norm(s) { return String(s).replace(/\s+/g, " ").trim(); }
  function hasLetters(s) { return /[A-Za-z\u00C0-\u024F]{2}/.test(s); }
  function esc(s) { return s.replace(/[.*+?^$()|[\]\\]/g, "\\$&"); }

  /* ---------- storage and detection ---------- */
  function stored() { try { var v = localStorage.getItem(KEY); return v === "es" || v === "en" ? v : null; } catch (err) { return null; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (err) {} }
  function fromUrl() {
    try {
      var v = new URLSearchParams(window.location.search).get("lang");
      return v === "es" || v === "en" ? v : null;
    } catch (err) { return null; }
  }
  function detect() {
    var q = fromUrl();
    if (q) { save(q); return q; }
    var s = stored();
    if (s) return s;
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || ""];
    return /^es(-|$)/i.test(String(list[0] || "")) ? "es" : "en";
  }

  /* ---------- dictionary ---------- */
  function register(code, pairs, templates) {
    if (code !== "es") return;
    dict = Object.create(null); rev = Object.create(null); tpls = [];
    pairs.forEach(function (p) { dict[norm(p[0])] = p[1]; if (!(p[1] in rev)) rev[norm(p[1])] = norm(p[0]); });
    (templates || []).forEach(function (p) {
      var names = [];
      var src = esc(norm(p[0])).replace(/\{(#?)(\w+)\}/g, function (m, d, n) { names.push(n); return d ? "(\\d+)" : "(.+?)"; });
      tpls.push({ re: new RegExp("^" + src + "$"), names: names, es: p[1] });
    });
  }
  function loadDict(cb) {
    if (dict) { cb(); return; }
    if (loading) { loading.push(cb); return; }
    loading = [cb];
    var s = document.createElement("script");
    s.src = "/js/i18n-es.js";
    s.onload = s.onerror = function () { var q = loading; loading = null; q.forEach(function (f) { f(); }); };
    document.head.appendChild(s);
  }

  function trDate(s) {
    var m = /^([A-Z][a-z]+) (\d{1,2})(?:, (\d{4}))?$/.exec(s);
    if (m && MONTHS[m[1]]) return m[2] + " de " + MONTHS[m[1]] + (m[3] ? " de " + m[3] : "");
    return null;
  }
  /* Spanish text for one English string, or null when there is no pair. */
  function tr(s) {
    var k = norm(s);
    if (!k) return null;
    if (dict[k] !== undefined) return dict[k];
    var d = trDate(k);
    if (d) return d;
    for (var i = 0; i < tpls.length; i++) {
      var t = tpls[i], m = t.re.exec(k);
      if (!m) continue;
      var caps = {};
      t.names.forEach(function (n, j) { var c = m[j + 1]; var r = tr(c); caps[n] = r === null ? c : r; });
      return t.es.replace(/\{(\w+)\}/g, function (x, n) { return caps[n] !== undefined ? caps[n] : x; });
    }
    return null;
  }
  function miss(k, kind) {
    k = norm(k);
    if (!k || !hasLetters(k) || /^\S+@\S+$/.test(k) || /^https?:\/\/\S+$/.test(k)) return;
    var id = kind + "|" + k;
    missed[id] = (missed[id] || 0) + 1;
  }

  /* ---------- applying ---------- */
  function skipped(el) {
    return !el || SKIP_TAG[el.tagName] || (el.closest && el.closest(SKIP_SEL) && el.closest(SKIP_SEL) !== root);
  }
  function isMixed(el) {
    var text = false, elem = false, i, c;
    for (i = 0; i < el.childNodes.length; i++) {
      c = el.childNodes[i];
      if (c.nodeType === 3) { if (c.data.trim()) text = true; }
      else if (c.nodeType === 1) { elem = true; if (!INLINE[c.tagName]) return false; }
    }
    if (!(text && elem)) return false;
    return !el.querySelector(":not(a):not(strong):not(em):not(b):not(i):not(span):not(code):not(abbr):not(small):not(br):not(sup):not(sub):not(mark):not(kbd):not(time):not(cite)");
  }

  function doText(node) {
    var rec = textRec.get(node), cur = node.data;
    if (rec && cur === rec.es) return;
    var en = cur;
    if (rev && !rec) { var r = rev[norm(cur)]; if (r !== undefined && r !== norm(cur)) { textRec.set(node, { en: leadTrail(cur, r), es: cur }); return; } }
    var es = tr(en);
    if (es === null) { miss(en, "text"); textRec.set(node, { en: en, es: null }); return; }
    var out = leadTrail(en, es);
    textRec.set(node, { en: en, es: out });
    if (out !== cur) node.data = out;
  }
  function leadTrail(orig, es) {
    var a = /^\s*/.exec(orig)[0], b = /\s*$/.exec(orig)[0];
    return a + es + b;
  }

  function doAttr(el, name) {
    if (!el.hasAttribute(name)) return;
    var map = attrRec.get(el); if (!map) { map = {}; attrRec.set(el, map); }
    var cur = el.getAttribute(name), rec = map[name];
    if (rec && cur === rec.es) return;
    var es = tr(cur);
    if (es === null) { map[name] = { en: cur, es: null }; miss(cur, name); return; }
    map[name] = { en: cur, es: es };
    el.setAttribute(name, es);
  }
  function doAttrs(el) {
    if (el.nodeType !== 1 || SKIP_TAG[el.tagName]) return;
    if (el.closest(SKIP_SEL)) return;
    for (var i = 0; i < ATTRS.length; i++) doAttr(el, ATTRS[i]);
    if (el.tagName === "INPUT" && /^(submit|button|reset)$/.test(el.type)) doAttr(el, "value");
    if (el.tagName === "META" && el.name === "description") doAttr(el, "content");
  }

  function doMixed(el) {
    var cur = norm(el.innerHTML), rec = htmlRec.get(el);
    if (rec && cur === norm(rec.es)) return true;
    var es = tr(cur);
    if (es === null) { if (window.LoupeI18nCollectHtml) miss(cur, "html"); return false; }
    htmlRec.set(el, { en: el.innerHTML, es: es });
    el.innerHTML = es;
    return true;
  }

  function walk(node) {
    if (node.nodeType === 3) { if (node.parentNode && !skipped(node.parentNode)) doText(node); return; }
    if (node.nodeType !== 1 || skipped(node)) return;
    doAttrs(node);
    if (isMixed(node) && doMixed(node)) return;
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }
  function applyAll() {
    busy = true;
    try { walk(root); } finally { busy = false; }
    if (observer) observer.takeRecords();
  }

  function restoreNode(node) {
    if (node.nodeType === 3) {
      var r = textRec.get(node);
      if (r && r.es !== null && node.data === r.es) node.data = r.en;
      return;
    }
    if (node.nodeType !== 1) return;
    var h = htmlRec.get(node);
    if (h && norm(node.innerHTML) === norm(h.es)) { node.innerHTML = h.en; htmlRec.delete(node); return; }
    var map = attrRec.get(node);
    if (map) Object.keys(map).forEach(function (n) { var a = map[n]; if (a.es !== null && node.getAttribute(n) === a.es) node.setAttribute(n, a.en); });
    for (var c = node.firstChild; c; c = c.nextSibling) restoreNode(c);
  }
  function restoreAll() {
    busy = true;
    try { restoreNode(root); } finally { busy = false; }
    if (observer) observer.takeRecords();
  }

  /* ---------- watching later changes ---------- */
  function onMutations(records) {
    if (busy || lang !== "es") return;
    busy = true;
    try {
      records.forEach(function (r) {
        if (r.type === "characterData") { if (r.target.parentNode && !skipped(r.target.parentNode)) doText(r.target); }
        else if (r.type === "attributes") { if (r.target.nodeType === 1 && !r.target.closest(SKIP_SEL)) { var n = r.attributeName; if (n === "value" || n === "content" || ATTRS.indexOf(n) > -1) doAttr(r.target, n); } }
        else {
          var t = r.target;
          if (t.nodeType === 1 && !skipped(t)) { if (!(isMixed(t) && doMixed(t))) for (var i = 0; i < r.addedNodes.length; i++) walk(r.addedNodes[i]); }
          else if (t.nodeType === 1) { /* skipped subtree */ }
        }
      });
    } finally { busy = false; }
    observer.takeRecords();
  }
  function startObserver() {
    if (observer || !window.MutationObserver) return;
    observer = new MutationObserver(onMutations);
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS.concat(["value", "content"]) });
  }

  /* ---------- the toggle ---------- */
  function paintToggle() {
    var btns = document.querySelectorAll(".lang-btn[data-lang]");
    for (var i = 0; i < btns.length; i++) btns[i].setAttribute("aria-pressed", btns[i].getAttribute("data-lang") === lang ? "true" : "false");
  }
  function finish() {
    root.classList.remove("i18n-pending");
    paintToggle();
    try { document.dispatchEvent(new CustomEvent("loupeup:langchange", { detail: { lang: lang } })); } catch (err) {}
  }
  function setLang(next, persist) {
    if (next !== "es" && next !== "en") return;
    if (persist !== false) save(next);
    lang = next;
    root.lang = next;
    root.setAttribute("data-lang", next);
    if (next === "es") {
      loadDict(function () { if (lang !== "es" || !dict) { if (!dict) { lang = "en"; root.lang = "en"; root.setAttribute("data-lang", "en"); } finish(); return; } startObserver(); applyAll(); finish(); });
    } else {
      if (started && dict) restoreAll();
      finish();
    }
  }

  window.LoupeI18n = {
    register: register,
    lang: function () { return lang; },
    set: setLang,
    /* Spanish for an English string when Spanish is on; otherwise the string itself. For scripts that build text. */
    t: function (s) { if (lang !== "es" || !dict) return s; var r = tr(s); return r === null ? s : r; },
    /* English strings seen on screen with no Spanish pair (for QA). */
    missed: function () { return Object.keys(missed); },
    clearMissed: function () { missed = {}; },
    rescan: function () { if (lang === "es" && dict) applyAll(); }
  };

  /* ---------- start ---------- */
  var initial = detect();
  lang = initial;
  root.lang = initial;
  root.setAttribute("data-lang", initial);
  if (initial === "es") {
    root.classList.add("i18n-pending");
    document.write('<script src="/js/i18n-es.js"><\/script>');
  }

  function ready() {
    started = true;
    document.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".lang-btn[data-lang]");
      if (!b) return;
      e.preventDefault();
      setLang(b.getAttribute("data-lang"), true);
    });
    window.addEventListener("storage", function (e) { if (e.key === KEY && (e.newValue === "es" || e.newValue === "en") && e.newValue !== lang) setLang(e.newValue, false); });
    if (initial === "es") setLang("es", false); else finish();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ready); else ready();
  /* If the dictionary never arrives, show the page in English rather than keep it hidden. */
  setTimeout(function () { root.classList.remove("i18n-pending"); }, 3000);
})();
