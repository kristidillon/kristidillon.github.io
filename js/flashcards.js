/* LoupeUp study decks (NBDHE and INBDE): flashcards and quiz.
   Two modes, one script:
   - data-fc="full": the member deck. Cards come from the accounts API (/library/deck?id=<data-deck>) behind sign-in;
     the full deck is never stored in this repository.
   - data-fc="sample": ten free sample cards from /study/decks/<data-deck>-sample.json, flashcards only.
   The deck is chosen by data-deck on #fc-app ("nbdhe-cards" or "inbde-cards"); each deck keeps its own progress.
   Progress (cards marked Got it, filters, best quiz streak, recent scores) stays in localStorage on this device only.
   Card text is English (the exam is in English); all interface text is translated through /js/i18n-es.js. */
(function () {
  "use strict";
  var root = document.getElementById("fc-app");
  if (!root) return;
  var MODE = root.getAttribute("data-fc") === "sample" ? "sample" : "full";
  var DECK_ID = /^[a-z0-9-]+$/.test(root.getAttribute("data-deck") || "") ? root.getAttribute("data-deck") : "nbdhe-cards";
  var STORE = "loupeup-" + DECK_ID + "-v1";
  var DEFAULT_TOTAL = parseInt(root.getAttribute("data-total"), 10) || 0;
  var NET = "We couldn't reach the library service. Check your connection and try again.";
  var $ = function (id) { return document.getElementById(id); };
  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k]; else if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function shuffled(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  /* ---------- storage (this device only) ---------- */
  function load() {
    var d = null;
    try { d = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (err) { d = null; }
    if (!d || typeof d !== "object") d = {};
    if (!d.known || typeof d.known !== "object") d.known = {};
    if (typeof d.cat !== "string") d.cat = "";
    d.core = d.core === true;
    d.mode = d.mode === "quiz" ? "quiz" : "cards";
    d.best = parseInt(d.best, 10) > 0 ? parseInt(d.best, 10) : 0;
    if (!Array.isArray(d.hist)) d.hist = [];
    return d;
  }
  var store = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (err) {} }

  /* ---------- state ---------- */
  var deck = null;          /* { title, disclaimer, notice, categories, cards } */
  var byCat = {};           /* category -> cards */
  var order = [];           /* cards in the current filter, in study order */
  var pos = 0, flipped = false, isShuffled = false;
  var mode = "cards";
  var Q = null;             /* quiz run: { opts, correctIndex, answered, picked, score, streak, asked, done } */
  var run = { score: 0, streak: 0, asked: 0, done: false };

  function show(which) {
    ["fc-loading", "fc-gate", "fc-locked", "fc-deck"].forEach(function (id) { var n = $(id); if (n) n.hidden = id !== which; });
  }
  function alertMsg(text) { var n = $("fc-alert"); if (!n) return; n.textContent = text || ""; n.hidden = !text; }
  function say(text) { var n = $("fc-live"); if (n) n.textContent = text; }

  /* ---------- filter ---------- */
  function filtered() {
    return deck.cards.filter(function (c) { return (!store.cat || c.group === store.cat) && (!store.core || c.core); });
  }
  function rebuild(keepId) {
    var list = filtered();
    order = isShuffled ? shuffled(list) : list;
    pos = 0; flipped = false;
    if (keepId) { for (var i = 0; i < order.length; i++) if (order[i].id === keepId) { pos = i; break; } }
    run = { score: 0, streak: 0, asked: 0, done: false };
    Q = null;
    if (mode === "quiz") startQuestion(); else paintCard();
    paintProgress();
  }
  function knownCount() { var n = 0; deck.cards.forEach(function (c) { if (store.known[c.id]) n++; }); return n; }

  /* ---------- controls ---------- */
  function buildControls() {
    var sel = $("fc-cat"); clear(sel);
    sel.appendChild(h("option", { value: "", text: "All categories (" + deck.cards.length + ")" }));
    deck.categories.forEach(function (g) {
      sel.appendChild(h("option", { value: g, lang: "en", text: g + " (" + (byCat[g] || []).length + ")" }));
    });
    if (store.cat && !byCat[store.cat]) store.cat = "";
    sel.value = store.cat;
    var coreCount = deck.cards.filter(function (c) { return c.core; }).length;
    var coreBox = $("fc-core");
    if (coreBox) { coreBox.checked = store.core && coreCount > 0; $("fc-core-n").textContent = "(" + coreCount + ")"; }
    if (MODE === "sample") { var cl = $("fc-core-label"); if (cl) cl.hidden = true; store.core = false; }
    $("fc-disclaimer").textContent = (deck.disclaimer || "") + (deck.notice ? " " + deck.notice : "");
  }
  function setMode(m) {
    mode = m;
    store.mode = m; save();
    var btns = root.querySelectorAll("[data-fc-mode]");
    Array.prototype.forEach.call(btns, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-fc-mode") === m ? "true" : "false"); });
    $("fc-cards-view").hidden = m !== "cards";
    $("fc-quiz-view").hidden = m !== "quiz";
    $("fc-score").hidden = m !== "quiz";
    rebuild(m === "cards" && order[pos] ? order[pos].id : null);
  }

  /* ---------- flashcards ---------- */
  function paintCard() {
    var card = order[pos];
    var btn = $("fc-card");
    var side = $("fc-side"), cat = $("fc-cat-label"), text = $("fc-text"), src = $("fc-src"), star = $("fc-star"), note = $("fc-note");
    if (!card) {
      side.textContent = ""; cat.textContent = ""; src.hidden = true; star.hidden = true; note.hidden = true;
      text.textContent = "No cards match these filters. Choose another category or turn off Core only.";
      text.removeAttribute("lang");
      btn.disabled = true; btn.classList.remove("is-back");
      btn.setAttribute("aria-label", "No cards match these filters.");
      $("fc-prev").disabled = true; $("fc-next").disabled = true; $("fc-flip").disabled = true; $("fc-got").disabled = true; $("fc-again").disabled = true;
      $("fc-count").textContent = "0 cards";
      return;
    }
    btn.disabled = false;
    side.textContent = flipped ? "Answer" : "Question";
    cat.textContent = card.group;
    star.hidden = !card.core;
    text.setAttribute("lang", "en");
    text.textContent = flipped ? card.back : card.front;
    text.className = "fc-text" + (flipped ? " is-answer" : " is-question");
    note.hidden = !(flipped && card.note); note.textContent = flipped && card.note ? card.note : "";
    src.hidden = !(flipped && card.src); $("fc-src-text").textContent = flipped && card.src ? card.src : "";
    btn.classList.toggle("is-back", flipped);
    btn.setAttribute("aria-label", (flipped ? "Answer: " + card.back + (card.note ? " " + card.note : "") : "Question: " + card.front) + ". Press to flip.");
    $("fc-flip").textContent = flipped ? "Show question" : "Show answer";
    $("fc-prev").disabled = pos === 0; $("fc-next").disabled = pos >= order.length - 1;
    $("fc-flip").disabled = false; $("fc-got").disabled = false; $("fc-again").disabled = false;
    var knownNow = !!store.known[card.id];
    $("fc-known").textContent = knownNow ? "Marked Got it" : "";
    $("fc-count").textContent = "Card " + (pos + 1) + " of " + order.length;
    store.last = card.id;
  }
  function flip() {
    if (!order[pos]) return;
    flipped = !flipped;
    paintCard();
    var c = order[pos];
    say((flipped ? "Answer. " : "Question. ") + (flipped ? c.back + (c.note ? " " + c.note : "") : c.front));
    paintProgress();
  }
  function move(delta) {
    var p = pos + delta;
    if (p < 0 || p >= order.length) return;
    pos = p; flipped = false; paintCard(); paintProgress();
    say("Card " + (pos + 1) + " of " + order.length + ". " + order[pos].group + ". " + order[pos].front);
  }
  function mark(got) {
    var c = order[pos]; if (!c) return;
    if (got) store.known[c.id] = 1; else delete store.known[c.id];
    save();
    paintCard(); paintProgress();
    say(got ? "Marked Got it." : "Marked to review again.");
    if (pos < order.length - 1) move(1);
  }

  /* ---------- quiz ---------- */
  function distractors(card) {
    /* Wrong answers come from other cards in the same category; only if a category is too small do we borrow from the rest. */
    var same = (byCat[card.group] || []).filter(function (c) { return c.id !== card.id && c.back !== card.back; });
    var pick = shuffled(same).slice(0, 3);
    if (pick.length < 3) {
      var rest = deck.cards.filter(function (c) { return c.group !== card.group && c.back !== card.back; });
      pick = pick.concat(shuffled(rest).slice(0, 3 - pick.length));
    }
    return pick;
  }
  function startQuestion() {
    var card = order[pos];
    var area = $("fc-quiz-body");
    if (!card) {
      $("fc-q-cat").textContent = ""; $("fc-q-stem").textContent = "No cards match these filters. Choose another category or turn off Core only.";
      $("fc-q-stem").removeAttribute("lang");
      clear($("fc-opts")); $("fc-q-note").hidden = true; $("fc-q-next").hidden = true; $("fc-feedback").textContent = ""; $("fc-summary").hidden = true;
      $("fc-count").textContent = "0 questions"; paintScore();
      return;
    }
    $("fc-summary").hidden = true; $("fc-q-wrap").hidden = false;
    var wrong = distractors(card);
    var opts = shuffled([{ text: card.back, ok: true }].concat(wrong.map(function (c) { return { text: c.back, ok: false }; })));
    Q = { opts: opts, answered: false, picked: -1 };
    $("fc-q-cat").textContent = card.group;
    $("fc-q-star").hidden = !card.core;
    $("fc-q-stem").setAttribute("lang", "en");
    $("fc-q-stem").textContent = card.front;
    var ul = $("fc-opts"); clear(ul);
    opts.forEach(function (o, i) {
      var b = h("button", { type: "button", class: "fc-opt", "data-i": String(i) });
      b.appendChild(h("span", { class: "fc-opt-key", "aria-hidden": "true", text: String(i + 1) }));
      b.appendChild(h("span", { class: "fc-opt-text", lang: "en", text: o.text }));
      b.appendChild(h("span", { class: "fc-opt-flag" }));
      b.addEventListener("click", function () { answer(i); });
      ul.appendChild(h("li", {}, [b]));
    });
    $("fc-feedback").textContent = "";
    $("fc-q-note").hidden = true; $("fc-q-note").textContent = "";
    $("fc-q-next").hidden = true;
    $("fc-count").textContent = "Question " + (pos + 1) + " of " + order.length;
    paintScore(); paintProgress();
    say("Question " + (pos + 1) + " of " + order.length + ". " + card.front + ". Four answers, press 1 to 4.");
  }
  function answer(i) {
    if (!Q || Q.answered || !order[pos]) return;
    Q.answered = true; Q.picked = i;
    var ok = !!Q.opts[i].ok;
    run.asked++;
    if (ok) { run.score++; run.streak++; if (run.streak > store.best) store.best = run.streak; } else { run.streak = 0; }
    var buttons = $("fc-opts").querySelectorAll(".fc-opt");
    Array.prototype.forEach.call(buttons, function (b, k) {
      b.disabled = true;
      var flag = b.querySelector(".fc-opt-flag");
      if (Q.opts[k].ok) { b.classList.add("is-correct"); flag.textContent = "Correct answer"; }
      else if (k === i) { b.classList.add("is-wrong"); flag.textContent = "Your answer"; }
    });
    var last = pos >= order.length - 1;
    var qc = order[pos];
    if (qc && qc.note) { $("fc-q-note").textContent = qc.note; $("fc-q-note").hidden = false; }
    $("fc-feedback").textContent = ok ? "Correct." : "Not quite. The correct answer is marked.";
    var nb = $("fc-q-next"); nb.hidden = false; nb.textContent = last ? "See results" : "Next question";
    paintScore(); paintProgress();
    say((ok ? "Correct. " : "Not quite. The correct answer is marked. ") + "Score " + run.score + ". Streak " + run.streak + ".");
    try { nb.focus(); } catch (err) {}
  }
  function nextQuestion() {
    if (!Q || !Q.answered) return;
    if (pos >= order.length - 1) { finishQuiz(); return; }
    pos++; startQuestion();
    try { $("fc-q-stem").focus(); } catch (err) {}
  }
  function finishQuiz() {
    run.done = true;
    store.hist.unshift({ d: new Date().toISOString().slice(0, 10), s: run.score, t: run.asked, c: store.cat || "", k: store.core ? 1 : 0 });
    store.hist = store.hist.slice(0, 10); save();
    $("fc-q-wrap").hidden = true; $("fc-summary").hidden = false;
    $("fc-sum-score").textContent = run.score + " of " + run.asked + " correct";
    $("fc-sum-best").textContent = "Best streak on this device: " + store.best;
    var hist = $("fc-sum-hist"); clear(hist);
    store.hist.slice(0, 5).forEach(function (r) { hist.appendChild(h("li", { text: r.d + ": " + r.s + " of " + r.t })); });
    say("Quiz complete. " + run.score + " of " + run.asked + " correct.");
    paintProgress();
    try { $("fc-sum-title").focus(); } catch (err) {}
  }
  function paintScore() { $("fc-score").textContent = "Score " + run.score + " · Streak " + run.streak; }

  /* ---------- progress ---------- */
  function paintProgress() {
    var total = order.length, done = 0;
    if (mode === "quiz") done = run.done ? total : (Q && Q.answered ? pos + 1 : pos); else done = order.length ? pos + 1 : 0;
    var pct = total ? Math.round(done * 100 / total) : 0;
    var track = $("fc-track");
    $("fc-fill").style.width = pct + "%";
    track.setAttribute("aria-valuenow", String(pct));
    $("fc-known-total").textContent = knownCount() + " of " + deck.cards.length + " cards marked Got it on this device.";
    $("fc-best").textContent = store.best ? "Best quiz streak: " + store.best : "";
    save();
  }

  /* ---------- wiring ---------- */
  function bind() {
    Array.prototype.forEach.call(root.querySelectorAll("[data-fc-mode]"), function (b) {
      b.addEventListener("click", function () { if (!b.disabled) setMode(b.getAttribute("data-fc-mode")); });
    });
    $("fc-cat").addEventListener("change", function () { store.cat = this.value; save(); rebuild(); say(order.length + " cards in this view."); });
    if ($("fc-core")) $("fc-core").addEventListener("change", function () { store.core = this.checked; save(); rebuild(); say(order.length + " cards in this view."); });
    $("fc-shuffle").addEventListener("click", function () { isShuffled = true; $("fc-inorder").hidden = false; rebuild(); say("Shuffled. " + order.length + " cards."); });
    $("fc-inorder").addEventListener("click", function () { isShuffled = false; this.hidden = true; rebuild(); say("Original order."); });
    $("fc-card").addEventListener("click", flip);
    $("fc-flip").addEventListener("click", flip);
    $("fc-prev").addEventListener("click", function () { move(-1); });
    $("fc-next").addEventListener("click", function () { move(1); });
    $("fc-got").addEventListener("click", function () { mark(true); });
    $("fc-again").addEventListener("click", function () { mark(false); });
    $("fc-q-next").addEventListener("click", nextQuestion);
    $("fc-restart").addEventListener("click", function () { rebuild(); try { $("fc-q-stem").focus(); } catch (err) {} });
    $("fc-reset").addEventListener("click", function () {
      store.known = {}; store.best = 0; store.hist = []; save(); rebuild(); say("Saved progress cleared on this device.");
    });
    document.addEventListener("keydown", function (e) {
      if ($("fc-deck").hidden || e.ctrlKey || e.metaKey || e.altKey) return;
      var t = e.target, tag = (t && t.tagName) || "";
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      var onButton = tag === "BUTTON" || tag === "A";
      if (mode === "cards") {
        if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
        else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
        else if ((e.key === " " || e.key === "Spacebar") && !onButton) { e.preventDefault(); flip(); }
      } else if (Q) {
        var k = e.key;
        if (!Q.answered && /^[1-4]$/.test(k)) { e.preventDefault(); answer(parseInt(k, 10) - 1); }
        else if (!Q.answered && /^[a-dA-D]$/.test(k)) { e.preventDefault(); answer(k.toLowerCase().charCodeAt(0) - 97); }
        else if (Q.answered && (k === "ArrowRight" || k === "Enter" || ((k === " " || k === "Spacebar") && !onButton))) {
          if (!(onButton && k === "Enter")) { e.preventDefault(); nextQuestion(); }
        }
      }
    });
  }

  function startDeck(d) {
    deck = d;
    deck.categories = Array.isArray(d.categories) && d.categories.length ? d.categories : (function () { var s = [], seen = {}; d.cards.forEach(function (c) { if (!seen[c.group]) { seen[c.group] = 1; s.push(c.group); } }); return s; })();
    byCat = {};
    deck.cards.forEach(function (c) { (byCat[c.group] = byCat[c.group] || []).push(c); });
    buildControls();
    if (!root.getAttribute("data-bound")) { bind(); root.setAttribute("data-bound", "1"); }
    show("fc-deck");
    var want = MODE === "sample" ? "cards" : store.mode;
    mode = want;
    var btns = root.querySelectorAll("[data-fc-mode]");
    Array.prototype.forEach.call(btns, function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-fc-mode") === want ? "true" : "false"); });
    $("fc-cards-view").hidden = want !== "cards"; $("fc-quiz-view").hidden = want !== "quiz"; $("fc-score").hidden = want !== "quiz";
    rebuild(want === "cards" ? store.last : null);
  }

  /* ---------- loading ---------- */
  function validDeck(d) {
    return d && Array.isArray(d.cards) && d.cards.length > 0 && d.cards.every(function (c) { return c && typeof c.id === "string" && typeof c.front === "string" && typeof c.back === "string" && typeof c.group === "string"; });
  }
  function loadSample() {
    show("fc-loading");
    fetch("/study/decks/" + DECK_ID + "-sample.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (d) {
      if (!validDeck(d)) throw new Error("bad deck");
      var total = parseInt(d.total, 10) || DEFAULT_TOTAL;
      Array.prototype.forEach.call(document.querySelectorAll("[data-fc-total]"), function (n) { n.textContent = String(total); });
      var cta = document.getElementById("fc-cta-btn"); if (cta) cta.textContent = "Unlock all " + total + " cards";
      startDeck(d);
    }).catch(function () { show("fc-gate"); alertMsg("The sample cards couldn't be loaded. Check your connection and try again."); });
  }
  function loadFull(ctx) {
    if (!ctx || !ctx.api) { show("fc-gate"); alertMsg("Member sign-in isn't available right now."); return; }
    var api = ctx.api;
    if (ctx.offline) { show("fc-gate"); alertMsg(NET); return; }
    if (!api.readSession()) { show("fc-gate"); return; }
    show("fc-loading");
    api.request("/library/deck?id=" + DECK_ID).then(function (res) {
      if (res.status === 401) { api.clearSession(); show("fc-gate"); return; }
      if (res.status === 403) { show("fc-locked"); return; }
      if (!res.ok || !validDeck(res.data)) { show("fc-gate"); alertMsg(res.status === 404 ? "This deck isn't available yet. Try again soon." : "The deck couldn't be loaded. Try again."); return; }
      startDeck(res.data);
    }, function () { show("fc-gate"); alertMsg(NET); });
  }
  function start(ctx) {
    var out = $("fc-logout");
    if (out && ctx && ctx.api) out.addEventListener("click", function () { ctx.api.request("/auth/logout", { method: "POST" }).then(done, done); function done() { ctx.api.clearSession(); location.href = "/"; } });
    if (MODE === "sample") loadSample(); else loadFull(ctx);
  }
  if (MODE === "sample") start(null);
  else if (typeof window.loupeWhenReady === "function") window.loupeWhenReady(start); else start(null);
})();
