/* LoupeUp Study: flashcards and a scored quiz.
   Loads deck JSON from this site only. Progress is kept in localStorage on this device and is never sent anywhere. */
(function () {
  "use strict";
  var root = document.getElementById("study-app");
  if (!root) return;

  var STORE = "loupeup-study-v1";
  var QUIZ_LENGTH = 12;
  var reduceQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function reduced() { return !!(reduceQuery && reduceQuery.matches); }

  var el = {
    loading: document.getElementById("study-loading"),
    picker: document.getElementById("study-picker"),
    grid: document.getElementById("deck-grid"),
    locked: document.getElementById("locked-grid"),
    resetAll: document.getElementById("reset-all"),
    session: document.getElementById("study-session"),
    title: document.getElementById("session-title"),
    body: document.getElementById("session-body"),
    live: document.getElementById("session-live"),
    back: document.getElementById("back-to-decks"),
    modes: Array.prototype.slice.call(document.querySelectorAll("[data-mode]"))
  };

  /* ---------- storage ---------- */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      var data = raw ? JSON.parse(raw) : null;
      if (data && typeof data === "object") return { known: data.known || {}, best: data.best || {} };
    } catch (err) {}
    return { known: {}, best: {} };
  }
  var store = load();
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (err) {}
  }

  /* ---------- helpers ---------- */
  function h(tag, attrs, children) {
    var node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") node.className = attrs[k];
      else if (k === "text") node.textContent = attrs[k];
      else node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return node;
  }
  function shuffle(list) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function say(msg) { el.live.textContent = ""; window.setTimeout(function () { el.live.textContent = msg; }, 30); }
  function knownCount(deck) {
    return deck.cards.filter(function (c) { return store.known[c.id]; }).length;
  }
  function optionText(card, letter) {
    for (var i = 0; i < card.opts.length; i++) if (card.opts[i][0] === letter) return card.opts[i][1];
    return "";
  }

  /* ---------- deck picker ---------- */
  var index = null;
  var deckCache = {};
  function fetchJson(url) {
    return fetch(url, { credentials: "same-origin" }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    });
  }
  function getDeck(entry) {
    if (deckCache[entry.id]) return Promise.resolve(deckCache[entry.id]);
    return fetchJson(entry.file).then(function (d) { deckCache[entry.id] = d; return d; });
  }

  function renderPicker() {
    el.grid.textContent = "";
    var totalAll = { id: "all", title: "All six chapters", count: 72, file: "/study/decks/all.json", all: true };
    var entries = index.decks.concat([totalAll]);
    entries.forEach(function (entry) {
      var known = 0;
      if (deckCache[entry.id]) known = knownCount(deckCache[entry.id]);
      var btn = h("button", { type: "button", class: "deck-tile", "data-deck": entry.id }, [
        h("span", { class: "deck-kicker", text: entry.all ? "Every question" : "Free deck" }),
        h("span", { class: "deck-title", text: entry.title }),
        h("span", { class: "deck-meta", text: entry.count + " cards" }),
        h("span", { class: "deck-progress", "data-progress": entry.id, text: "" })
      ]);
      btn.addEventListener("click", function () { openDeck(entry); });
      el.grid.appendChild(h("li", {}, [btn]));
      /* Fill the progress line without waiting on every deck: use cached counts if we have them. */
      updateProgressLine(entry);
    });
    el.locked.textContent = "";
    (index.locked || []).forEach(function (l) {
      var tile = h("a", { class: "deck-tile deck-locked", href: l.href }, [
        h("span", { class: "deck-kicker", text: "Locked" }),
        h("span", { class: "deck-title", text: l.title }),
        h("span", { class: "deck-meta", text: l.note }),
        h("span", { class: "deck-progress", text: l.cta + " \u2192" })
      ]);
      el.locked.appendChild(h("li", {}, [tile]));
    });
  }
  function updateProgressLine(entry) {
    var node = el.grid.querySelector('[data-progress="' + entry.id + '"]');
    if (!node) return;
    function paint(deck) {
      var k = knownCount(deck);
      node.textContent = k + " of " + deck.cards.length + " marked Got it";
      var tile = node.closest(".deck-tile");
      if (tile) tile.classList.toggle("has-progress", k > 0);
    }
    if (deckCache[entry.id]) paint(deckCache[entry.id]);
    else getDeck(entry).then(paint, function () { node.textContent = ""; });
  }

  /* ---------- session ---------- */
  var S = null; /* { entry, deck, mode, order, pos, flipped, onlyLearn, queue } */

  function openDeck(entry) {
    getDeck(entry).then(function (deck) {
      S = { entry: entry, deck: deck, mode: "cards", flipped: false, onlyLearn: false, order: [], pos: 0, missed: [] };
      el.title.textContent = deck.title;
      el.picker.hidden = true;
      el.session.hidden = false;
      setMode("cards");
      el.title.setAttribute("tabindex", "-1");
      el.title.focus();
      el.session.scrollIntoView({ block: "start" });
    }, function () {
      say("That deck could not be loaded. Check your connection and try again.");
    });
  }
  function closeDeck() {
    S = null;
    el.session.hidden = true;
    el.picker.hidden = false;
    renderPicker();
    var first = el.grid.querySelector("button");
    if (first) first.focus();
  }
  function setMode(mode) {
    S.mode = mode;
    el.modes.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-mode") === mode ? "true" : "false"); });
    if (mode === "cards") startCards(false);
    else startQuiz();
  }

  /* ----- flashcards ----- */
  function buildOrder(shuffled) {
    var cards = S.deck.cards.slice();
    if (S.onlyLearn) cards = cards.filter(function (c) { return !store.known[c.id]; });
    S.order = shuffled ? shuffle(cards) : cards;
    S.pos = 0;
    S.flipped = false;
    S.missed = [];
  }
  function startCards(shuffled) { buildOrder(shuffled); renderCard(); }

  function renderCard() {
    el.body.textContent = "";
    var total = S.order.length;
    var toolbar = h("div", { class: "fc-tools" }, []);
    var shuffleBtn = h("button", { type: "button", class: "tool-btn", text: "Shuffle" });
    shuffleBtn.addEventListener("click", function () { startCards(true); say("Deck shuffled."); });
    var learnLabel = h("label", { class: "tool-check" }, []);
    var learnBox = h("input", { type: "checkbox" });
    learnBox.checked = S.onlyLearn;
    learnBox.addEventListener("change", function () { S.onlyLearn = learnBox.checked; startCards(false); });
    learnLabel.appendChild(learnBox);
    learnLabel.appendChild(document.createTextNode(" Only cards I have not marked Got it"));
    var resetBtn = h("button", { type: "button", class: "tool-btn", text: "Reset this deck" });
    resetBtn.addEventListener("click", function () {
      S.deck.cards.forEach(function (c) { delete store.known[c.id]; });
      save(); startCards(false); say("Progress for this deck was cleared.");
    });
    toolbar.appendChild(shuffleBtn); toolbar.appendChild(learnLabel); toolbar.appendChild(resetBtn);
    if (!total) {
      el.body.appendChild(toolbar);
      el.body.appendChild(h("p", { class: "study-status", text: "Every card in this deck is marked Got it. Clear the filter or reset the deck to go again." }));
      return;
    }
    if (S.pos >= total) { renderDone(); return; }

    var card = S.order[S.pos];
    var known = knownCount(S.deck);
    var bar = h("div", { class: "progress", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(S.deck.cards.length), "aria-valuenow": String(known), "aria-label": "Cards marked Got it" }, [
      h("span", { class: "progress-fill", "data-pct": String(Math.round(100 * known / S.deck.cards.length)) })
    ]);
    el.body.appendChild(h("p", { class: "fc-count", text: "Card " + (S.pos + 1) + " of " + total + ". " + known + " of " + S.deck.cards.length + " marked Got it." }));
    el.body.appendChild(bar);
    setFill(bar.firstChild);

    var stage = h("div", { class: "fc-stage" }, []);
    var fc = h("button", { type: "button", class: "fc" + (S.flipped ? " is-flipped" : ""), "aria-label": "Flashcard. Press to flip.", "aria-describedby": "fc-hint" }, []);
    var front = h("span", { class: "fc-face fc-front", "aria-hidden": S.flipped ? "true" : "false" }, [
      h("span", { class: "fc-label", text: "Question" }),
      h("span", { class: "fc-text", lang: "en", text: card.stem })
    ]);
    var list = h("span", { class: "fc-opts" }, []);
    card.opts.forEach(function (o) { list.appendChild(h("span", { class: "fc-opt", lang: "en", text: o[0] + ". " + o[1] })); });
    front.appendChild(list);
    var back = h("span", { class: "fc-face fc-back", "aria-hidden": S.flipped ? "false" : "true" }, [
      h("span", { class: "fc-label", text: "Answer" }),
      h("span", { class: "fc-text fc-answer", lang: "en", text: card.ans + ". " + optionText(card, card.ans) }),
      h("span", { class: "fc-why", lang: "en", text: card.why })
    ]);
    fc.appendChild(front); fc.appendChild(back);
    stage.appendChild(fc);
    el.body.appendChild(stage);
    el.body.appendChild(h("p", { class: "fc-hint", id: "fc-hint", text: "Press the card, or Space or Enter, to flip. Left and right arrow keys move between cards. On a touch screen, swipe." }));

    function flip() {
      S.flipped = !S.flipped;
      fc.classList.toggle("is-flipped", S.flipped);
      front.setAttribute("aria-hidden", S.flipped ? "true" : "false");
      back.setAttribute("aria-hidden", S.flipped ? "false" : "true");
      say(S.flipped ? "Answer: " + card.ans + ". " + optionText(card, card.ans) + ". " + card.why : "Question side.");
    }
    fc.addEventListener("click", flip);

    var nav = h("div", { class: "fc-nav" }, []);
    var prev = h("button", { type: "button", class: "btn btn-ghost", text: "Previous" });
    var flipBtn = h("button", { type: "button", class: "btn btn-ghost", text: "Flip" });
    var next = h("button", { type: "button", class: "btn btn-ghost", text: "Next" });
    prev.disabled = S.pos === 0;
    prev.addEventListener("click", function () { go(-1); });
    next.addEventListener("click", function () { go(1); });
    flipBtn.addEventListener("click", flip);
    nav.appendChild(prev); nav.appendChild(flipBtn); nav.appendChild(next);
    el.body.appendChild(nav);

    var mark = h("div", { class: "fc-mark" }, []);
    var again = h("button", { type: "button", class: "btn btn-ghost", text: "Review again" });
    var got = h("button", { type: "button", class: "btn btn-primary", text: "Got it" });
    again.addEventListener("click", function () {
      delete store.known[card.id]; save();
      S.missed.push(card);
      go(1, true);
    });
    got.addEventListener("click", function () {
      store.known[card.id] = true; save();
      go(1, true);
    });
    mark.appendChild(again); mark.appendChild(got);
    el.body.appendChild(mark);
    el.body.appendChild(toolbar);

    /* Swipe */
    var startX = null, startY = null;
    stage.addEventListener("touchstart", function (e) {
      if (e.touches.length !== 1) return;
      startX = e.touches[0].clientX; startY = e.touches[0].clientY;
    }, { passive: true });
    stage.addEventListener("touchend", function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      var dy = e.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(dx < 0 ? 1 : -1, false, dx < 0 ? "left" : "right");
    }, { passive: true });
  }
  function setFill(node) {
    var pct = parseInt(node.getAttribute("data-pct"), 10) || 0;
    node.className = "progress-fill pct-" + (Math.round(pct / 5) * 5);
  }
  function go(step, marked, dir) {
    var next = S.pos + step;
    if (next < 0) return;
    S.pos = next;
    S.flipped = false;
    renderCard();
    var stage = el.body.querySelector(".fc-stage");
    if (stage && !reduced()) {
      stage.classList.add(dir === "right" ? "slide-from-left" : "slide-from-right");
    }
    var fc = el.body.querySelector(".fc");
    if (fc && document.activeElement !== fc) fc.focus({ preventScroll: true });
    if (S.pos < S.order.length) say("Card " + (S.pos + 1) + " of " + S.order.length + ".");
    void marked;
  }
  function renderDone() {
    var known = knownCount(S.deck);
    var total = S.deck.cards.length;
    el.body.textContent = "";
    var box = h("div", { class: "done-box" }, [
      h("h3", { text: "Round complete" }),
      h("p", { text: known + " of " + total + " cards are marked Got it." + (S.missed.length ? " " + S.missed.length + " to review again from this round." : "") })
    ]);
    var actions = h("div", { class: "fc-mark" }, []);
    if (S.missed.length) {
      var rev = h("button", { type: "button", class: "btn btn-primary", text: "Review the missed cards" });
      rev.addEventListener("click", function () { S.order = S.missed.slice(); S.missed = []; S.pos = 0; S.flipped = false; renderCard(); });
      actions.appendChild(rev);
    }
    var again = h("button", { type: "button", class: "btn btn-ghost", text: "Go through the deck again" });
    again.addEventListener("click", function () { startCards(false); });
    var quiz = h("button", { type: "button", class: "btn btn-ghost", text: "Take the quiz" });
    quiz.addEventListener("click", function () { setMode("quiz"); });
    actions.appendChild(again); actions.appendChild(quiz);
    box.appendChild(actions);
    el.body.appendChild(box);
    say("Round complete. " + known + " of " + total + " cards marked Got it.");
  }

  /* ----- quiz ----- */
  function startQuiz() {
    var pool = shuffle(S.deck.cards);
    var questions = pool.slice(0, Math.min(QUIZ_LENGTH, pool.length));
    S.quiz = { questions: questions, pos: 0, score: 0, answers: [], answered: false };
    renderQuestion();
  }
  function renderQuestion() {
    var Q = S.quiz;
    el.body.textContent = "";
    if (Q.pos >= Q.questions.length) { renderResult(); return; }
    var card = Q.questions[Q.pos];
    el.body.appendChild(h("p", { class: "fc-count", text: "Question " + (Q.pos + 1) + " of " + Q.questions.length + ". Score so far: " + Q.score + "." }));
    var fs = h("fieldset", { class: "quiz-q" }, [h("legend", { class: "quiz-stem", lang: "en", text: card.stem })]);
    var feedback = h("div", { class: "quiz-feedback", "aria-live": "polite" }, []);
    var nextBtn = h("button", { type: "button", class: "btn btn-primary", text: Q.pos + 1 === Q.questions.length ? "See my score" : "Next question" });
    nextBtn.hidden = true;
    nextBtn.addEventListener("click", function () { Q.pos += 1; renderQuestion(); var f = el.body.querySelector(".quiz-opt, .done-box h3"); if (f) f.focus({ preventScroll: true }); });
    var opts = card.opts.map(function (o) {
      var b = h("button", { type: "button", class: "quiz-opt", "data-letter": o[0] }, [
        h("span", { class: "quiz-letter", text: o[0] }),
        h("span", { class: "quiz-text", lang: "en", text: o[1] }),
        h("span", { class: "quiz-flag", text: "" })
      ]);
      b.addEventListener("click", function () {
        if (Q.answered) return;
        Q.answered = true;
        var right = o[0] === card.ans;
        if (right) Q.score += 1;
        Q.answers.push({ id: card.id, chosen: o[0], right: right });
        opts.forEach(function (x) {
          x.disabled = true;
          var letter = x.getAttribute("data-letter");
          var flag = x.querySelector(".quiz-flag");
          if (letter === card.ans) { x.classList.add("is-correct"); flag.textContent = "Correct answer"; }
          else if (x === b) { x.classList.add("is-wrong"); flag.textContent = "Your answer"; }
        });
        feedback.textContent = "";
        feedback.appendChild(h("strong", { text: right ? "Correct. " : "Not this time. The answer is " + card.ans + ". " }));
        feedback.appendChild(h("span", { lang: "en", text: card.why }));
        nextBtn.hidden = false;
        nextBtn.focus();
        Q.answered = true;
      });
      fs.appendChild(b);
      return b;
    });
    Q.answered = false;
    el.body.appendChild(fs);
    el.body.appendChild(feedback);
    el.body.appendChild(nextBtn);
    opts[0].focus({ preventScroll: true });
  }
  function renderResult() {
    var Q = S.quiz;
    var total = Q.questions.length;
    var key = S.deck.id;
    var prev = store.best[key];
    var isBest = !prev || Q.score / total > prev.score / prev.total;
    if (isBest) { store.best[key] = { score: Q.score, total: total }; save(); }
    el.body.textContent = "";
    var box = h("div", { class: "done-box" }, [
      h("h3", { tabindex: "-1", text: "You answered " + Q.score + " of " + total + " correctly." }),
      h("p", { text: (isBest ? "That is your best score on this deck so far." : "Your best on this deck is " + prev.score + " of " + prev.total + ".") + " Practice scores show where to review. They are not a prediction of an exam result." })
    ]);
    var missed = Q.answers.filter(function (a) { return !a.right; });
    if (missed.length) {
      var list = h("ul", { class: "missed-list" }, []);
      missed.forEach(function (a) {
        var c = S.deck.cards.filter(function (x) { return x.id === a.id; })[0];
        list.appendChild(h("li", {}, [h("strong", { lang: "en", text: c.stem }), h("br"), h("span", { text: "Answer " + c.ans + "." }), document.createTextNode(" "), h("span", { lang: "en", text: optionText(c, c.ans) + " " + c.why })]));
      });
      box.appendChild(h("h4", { text: "To review" }));
      box.appendChild(list);
    }
    var actions = h("div", { class: "fc-mark" }, []);
    var retry = h("button", { type: "button", class: "btn btn-primary", text: "Try a new quiz" });
    retry.addEventListener("click", startQuiz);
    var toCards = h("button", { type: "button", class: "btn btn-ghost", text: "Back to flashcards" });
    toCards.addEventListener("click", function () { setMode("cards"); });
    actions.appendChild(retry); actions.appendChild(toCards);
    box.appendChild(actions);
    el.body.appendChild(box);
    var heading = box.querySelector("h3");
    if (heading) heading.focus();
    say("Quiz finished. " + Q.score + " of " + total + " correct.");
  }

  /* ---------- wiring ---------- */
  el.back.addEventListener("click", closeDeck);
  el.modes.forEach(function (b) {
    b.addEventListener("click", function () { if (S) setMode(b.getAttribute("data-mode")); });
  });
  el.resetAll.addEventListener("click", function () {
    store = { known: {}, best: {} };
    save();
    renderPicker();
  });
  document.addEventListener("keydown", function (event) {
    if (!S || S.mode !== "cards" || el.session.hidden) return;
    var t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "SELECT" || t.tagName === "TEXTAREA")) return;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight") { if (S.pos < S.order.length) { event.preventDefault(); go(1, false, "left"); } }
    else if (event.key === "ArrowLeft") { if (S.pos > 0) { event.preventDefault(); go(-1, false, "right"); } }
  });

  fetchJson(root.getAttribute("data-decks")).then(function (data) {
    index = data;
    root.classList.add("is-ready");
    el.loading.hidden = true;
    el.picker.hidden = false;
    renderPicker();
  }, function () {
    root.classList.add("is-ready");
    el.loading.textContent = "The decks could not be loaded. Check your connection and reload this page.";
  });
})();
