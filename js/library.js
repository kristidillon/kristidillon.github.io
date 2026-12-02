/* LoupeUp member library: shows what the signed-in member owns, downloads through short-lived links,
   claims a purchase, starts the student trial, and runs the quick-deck flashcard viewer.
   Everything comes from the accounts API; paid decks are never in this repository. Progress stays on this device. */
(function () {
  "use strict";
  var STORE = "loupeup-lib-v1";
  var GUIDE_META = [
    { id: "growing", title: "Growing Your Dental Practice", price: "$14.99", note: "Playbook for practice owners", buy: "growing-your-dental-practice" },
    { id: "starting", title: "Starting a Dental Practice", price: "$14.99", note: "Playbook for new practice owners", buy: "starting-a-dental-practice" },
    { id: "nbdhe", title: "NBDHE Study Guide", price: "$4.99", note: "For dental hygiene students", buy: "nbdhe-study-guide" },
    { id: "dat", title: "DAT Study Guide", price: "$19.70", note: "For pre-dental students", buy: "dat-study-guide" }
  ];
  var DECK_META = [
    { id: "dat", title: "DAT Quick Deck", needs: "dat", buy: "dat-study-guide", note: "Flashcards from the DAT Study Guide" },
    { id: "nbdhe", title: "NBDHE Quick Deck", needs: "nbdhe", buy: "nbdhe-study-guide", note: "Flashcards from the NBDHE Study Guide" }
  ];
  var $ = function (id) { return document.getElementById(id); };
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k]; else if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function buyLink(key) {
    var links = window.STRIPE_LINKS || {};
    return window.LoupeValidate && LoupeValidate.isStripePaymentLink(links[key]) ? links[key] : "/guides/";
  }
  function alertMsg(text) { var n = $("lib-alert"); n.textContent = text || ""; n.hidden = !text; }
  var NET = "We couldn't reach the library service. Check your connection and try again.";

  var api = null, user = null, lib = null;

  /* ---------- storage ---------- */
  function load() {
    try { var d = JSON.parse(localStorage.getItem(STORE) || "null"); if (d && typeof d === "object" && d.known) return d; } catch (err) {}
    return { known: {} };
  }
  var store = load();
  function save() { try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (err) {} }

  /* ---------- screens ---------- */
  function show(which) {
    ["lib-loading", "lib-gate", "lib-body", "lib-viewer"].forEach(function (id) { $(id).hidden = id !== which; });
  }
  function fillTrialDays() {
    api && api.request("/config", { auth: false }).then(function (r) {
      if (r.ok && r.data.trialDays) document.querySelectorAll("[data-trial-days]").forEach(function (n) { n.textContent = String(r.data.trialDays); });
    }, function () {});
  }

  function fetchLibrary() {
    return api.request("/library").then(function (res) {
      if (res.status === 401) { api.clearSession(); user = null; return null; }
      if (!res.ok) throw new Error("status " + res.status);
      return res.data;
    });
  }

  function render() {
    var owned = {};
    lib.guides.forEach(function (g) { owned[g.id] = g; });
    var deckAccess = {};
    lib.decks.forEach(function (d) { deckAccess[d.id] = d; });

    var status = $("lib-status");
    clear(status);
    status.appendChild(h("p", {}, ["Signed in as ", h("strong", { text: lib.email })]));
    if (lib.purchaseLookup === "unavailable") alertMsg("We couldn't check your payments by email just now. Your claimed purchases still show. Try again in a minute, or add a purchase below.");
    else alertMsg("");

    renderTrial();

    var gl = $("lib-guides"); clear(gl);
    GUIDE_META.forEach(function (m) {
      var g = owned[m.id];
      var li = h("li", { class: "lib-tile" + (g ? " is-owned" : " is-locked") });
      li.appendChild(h("span", { class: "lib-kicker", text: g ? (g.via === "claim" ? "Yours (claimed)" : "Yours") : "Locked" }));
      li.appendChild(h("span", { class: "lib-title", text: m.title }));
      li.appendChild(h("span", { class: "lib-meta", text: m.note }));
      if (g) {
        var b = h("button", { class: "btn btn-primary", type: "button", text: "Download PDF" });
        var st = h("span", { class: "lib-meta", role: "status" });
        b.addEventListener("click", function () { download(m.id, b, st); });
        li.appendChild(b); li.appendChild(st);
      } else {
        li.appendChild(h("a", { class: "btn btn-ghost", href: buyLink(m.buy), target: buyLink(m.buy).charAt(0) === "h" ? "_blank" : "_self", rel: "noopener noreferrer", text: "Buy for " + m.price }));
      }
      gl.appendChild(li);
    });

    var dl = $("lib-decks"); clear(dl);
    DECK_META.forEach(function (m) {
      var d = deckAccess[m.id];
      var li = h("li", { class: "lib-tile" + (d ? " is-owned" : " is-locked") });
      li.appendChild(h("span", { class: "lib-kicker", text: d ? (d.access === "trial" ? "Free trial" : "Yours") : "Locked" }));
      li.appendChild(h("span", { class: "lib-title", text: m.title }));
      li.appendChild(h("span", { class: "lib-meta", text: d ? (d.count + " cards") : m.note }));
      if (d) {
        var b = h("button", { class: "btn btn-primary", type: "button", text: "Open deck" });
        b.addEventListener("click", function () { openDeck(m.id, b); });
        li.appendChild(b);
      } else {
        li.appendChild(h("a", { class: "btn btn-ghost", href: buyLink(m.buy), target: "_blank", rel: "noopener noreferrer", text: "Unlock with the guide" }));
      }
      dl.appendChild(li);
    });

    var sample = $("lib-sample"); clear(sample);
    sample.hidden = !lib.sample;
    if (lib.sample) {
      sample.appendChild(h("h2", { id: "sample-title", text: "Sample chapter" }));
      sample.appendChild(h("p", { text: lib.sample.title }));
      var sb = h("button", { class: "btn btn-ghost", type: "button", text: "Download sample (PDF)" });
      var sst = h("span", { class: "lib-meta", role: "status" });
      sb.addEventListener("click", function () { download("sample", sb, sst); });
      sample.appendChild(sb); sample.appendChild(sst);
    }

    var empty = $("lib-empty");
    var nothing = !lib.guides.length && !lib.decks.length;
    empty.hidden = !nothing;
    if (nothing) {
      empty.textContent = "Nothing in your library yet. Purchases show up here when you sign in with the same email you used at checkout (" + lib.email + "). Bought with a different email? Add the purchase below.";
    }
    $("lib-lede").textContent = "Your guides and quick decks, in one place.";
    show("lib-body");
  }

  function renderTrial() {
    var box = $("lib-trial"); clear(box);
    var t = lib.trial || {};
    var days = t.trialDays || 7;
    var bits = null;
    if (t.status === "eligible") {
      bits = [h("h2", { id: "trial-title", text: "Student free trial" }),
        h("p", { text: "Your college email qualifies. Start a free " + days + "-day trial of the member library: the DAT and NBDHE quick decks and a sample chapter. No card needed. The full paid guides are not part of the trial." })];
      var go = h("button", { class: "btn btn-primary", type: "button", text: "Start my free " + days + "-day trial" });
      go.addEventListener("click", function () {
        go.disabled = true;
        api.request("/library/trial/start", { method: "POST", body: {} }).then(function (res) {
          if (!res.ok) { go.disabled = false; alertMsg("The trial couldn't start. Try again."); return; }
          boot();
        }, function () { go.disabled = false; alertMsg(NET); });
      });
      bits.push(go);
    } else if (t.status === "active") {
      bits = [h("h2", { id: "trial-title", text: "Free trial: " + t.daysLeft + (t.daysLeft === 1 ? " day" : " days") + " left" }),
        h("p", { text: "Your trial ends " + new Date(t.endsAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) + ". It includes the quick decks and a sample chapter. The full guides are separate." }),
        h("a", { class: "btn btn-ghost", href: "/guides/", text: "See the full guides" })];
    } else if (t.status === "expired") {
      bits = [h("h2", { id: "trial-title", text: "Your free trial has ended" }),
        h("p", { text: "The quick decks come with the DAT and NBDHE study guides. Buy a guide and its deck unlocks here, along with the download." }),
        h("a", { class: "btn btn-primary", href: "/guides/", text: "See the guides" })];
    } else if (t.status === "not_eligible" && user && user.role === "student") {
      bits = [h("h2", { id: "trial-title", text: "Student free trial" }),
        h("p", { text: "Students get a free " + days + "-day trial with a college email address ending in .edu. Create an account with that address to use it." })];
    }
    box.hidden = !bits;
    (bits || []).forEach(function (n) { box.appendChild(n); });
  }

  function download(id, btn, st) {
    btn.disabled = true; st.textContent = "Preparing a short-lived link…";
    fetchLibrary().then(function (data) {
      if (!data) { location.reload(); return; }
      var hit = id === "sample" ? data.sample : (data.guides || []).filter(function (g) { return g.id === id; })[0];
      if (!hit) { st.textContent = "That file isn't available on your account."; btn.disabled = false; return; }
      st.textContent = "Starting your download…";
      window.location.href = hit.url;
      window.setTimeout(function () { btn.disabled = false; st.textContent = "If nothing downloaded, press the button again."; }, 4000);
    }, function () { st.textContent = NET; btn.disabled = false; });
  }

  /* ---------- claim ---------- */
  function bindClaim() {
    var form = $("claim-form");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var status = $("claim-status");
      var val = $("claim-id").value.trim();
      if (!/cs_(live|test)_[A-Za-z0-9]{10,}/.test(val)) { status.textContent = "Paste the full download link or the session ID that starts with cs_live_."; return; }
      status.textContent = "Checking the purchase…";
      api.request("/library/claim", { method: "POST", body: { session_id: val } }).then(function (res) {
        if (res.ok) { status.textContent = "Added: " + (res.data.title || "your purchase") + "."; $("claim-id").value = ""; boot(); return; }
        var e2 = (res.data && res.data.error) || "";
        status.textContent = e2 === "purchase_not_found" ? "We couldn't find a completed purchase for that ID."
          : e2 === "already_claimed" ? "That purchase is already linked to another account."
          : e2 === "too_many_claims" || res.status === 429 ? "Too many attempts. Try again later."
          : e2 === "invalid_session" ? "That doesn't look like a valid link or session ID."
          : "That couldn't be added. Try again.";
      }, function () { status.textContent = NET; });
    });
  }
  /* If someone is sent here right after paying (?session_id=cs_...), offer the direct download and prefill the claim box. */
  function purchaseReturn() {
    var m = /[?&]session_id=(cs_(?:live|test)_[A-Za-z0-9]{10,200})/.exec(location.search);
    if (!m) return;
    history.replaceState(null, "", location.pathname);
    var note = h("div", { class: "lib-return" }, [
      h("h2", { text: "Thanks for your purchase" }),
      h("p", { text: "Download your file now, or add it to your library so it's here next time." }),
      h("a", { class: "btn btn-primary", href: String(window.API_BASE).replace(/\/+$/, "") + "/download?session_id=" + m[1], text: "Download my file" })
    ]);
    $("lib-status").parentNode.insertBefore(note, $("lib-status").nextSibling);
    $("claim-id").value = m[1];
  }

  /* ---------- deck viewer ---------- */
  var V = null; /* { id, deck, order, pos, flipped } */
  function openDeck(id, btn) {
    if (btn) btn.disabled = true;
    api.request("/library/deck?id=" + encodeURIComponent(id)).then(function (res) {
      if (btn) btn.disabled = false;
      if (res.status === 401) { api.clearSession(); location.reload(); return; }
      if (!res.ok || !res.data.cards) { alertMsg(res.status === 403 ? "That deck isn't part of your library yet." : "The deck couldn't be loaded. Try again."); return; }
      V = { id: id, deck: res.data, order: [], pos: 0, flipped: false };
      $("viewer-title").textContent = res.data.title || "Quick deck";
      $("viewer-disclaimer").textContent = (res.data.disclaimer || "Independent study aid, not affiliated with or endorsed by the JCNDE or ADA.") + (res.data.notice ? " " + res.data.notice : "");
      var sel = $("viewer-group"); clear(sel);
      sel.appendChild(h("option", { value: "", text: "All topics" }));
      var seen = {};
      res.data.cards.forEach(function (c) { if (c.group && !seen[c.group]) { seen[c.group] = 1; sel.appendChild(h("option", { value: c.group, text: c.group })); } });
      $("viewer-learn").checked = false; $("viewer-shuffle").checked = false;
      show("lib-viewer");
      rebuild();
      $("viewer-title").focus();
      window.scrollTo(0, 0);
    }, function () { if (btn) btn.disabled = false; alertMsg(NET); });
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rebuild() {
    var g = $("viewer-group").value, learn = $("viewer-learn").checked;
    var list = V.deck.cards.filter(function (c) { return (!g || c.group === g) && (!learn || !store.known[c.id]); });
    V.order = $("viewer-shuffle").checked ? shuffle(list) : list;
    V.pos = 0; V.flipped = false;
    paint();
  }
  function knownCount() { return V.deck.cards.filter(function (c) { return store.known[c.id]; }).length; }
  function paint() {
    var card = V.order[V.pos];
    var btn = $("viewer-card");
    if (!card) {
      $("card-side").textContent = ""; $("card-section").textContent = "";
      $("card-text").textContent = "No cards here. Change the topic or turn off “Hide cards I know”.";
      $("card-hint").textContent = "";
      $("viewer-count").textContent = "0 cards";
    } else {
      $("card-side").textContent = V.flipped ? "Answer" : "Question";
      $("card-section").textContent = card.section || "";
      var text = $("card-text"); clear(text);
      (V.flipped ? card.back : card.front).split(" | ").forEach(function (line) { text.appendChild(h("span", { class: "lib-line", text: line })); });
      $("card-hint").textContent = V.flipped ? (store.known[card.id] ? "Marked as known" : "") : (card.hint || "Tap to flip");
      $("viewer-count").textContent = "Card " + (V.pos + 1) + " of " + V.order.length;
      btn.classList.toggle("is-back", V.flipped);
      btn.setAttribute("aria-label", (V.flipped ? "Answer. " : "Question. ") + "Press to flip.");
    }
    $("viewer-progress").textContent = knownCount() + " of " + V.deck.cards.length + " marked Got it on this device.";
    $("viewer-prev").disabled = !card || V.pos === 0;
    $("viewer-next").disabled = !card || V.pos >= V.order.length - 1;
    $("viewer-got").disabled = !card; $("viewer-again").disabled = !card;
  }
  function move(delta) {
    var p = V.pos + delta;
    if (p < 0 || p >= V.order.length) return;
    V.pos = p; V.flipped = false; paint();
  }
  function bindViewer() {
    $("viewer-card").addEventListener("click", function () { if (V && V.order[V.pos]) { V.flipped = !V.flipped; paint(); } });
    $("viewer-prev").addEventListener("click", function () { move(-1); });
    $("viewer-next").addEventListener("click", function () { move(1); });
    $("viewer-got").addEventListener("click", function () { var c = V.order[V.pos]; store.known[c.id] = true; save(); if ($("viewer-learn").checked) { V.order.splice(V.pos, 1); if (V.pos >= V.order.length) V.pos = Math.max(0, V.order.length - 1); V.flipped = false; paint(); } else if (V.pos < V.order.length - 1) move(1); else paint(); });
    $("viewer-again").addEventListener("click", function () { var c = V.order[V.pos]; delete store.known[c.id]; save(); if (V.pos < V.order.length - 1) move(1); else paint(); });
    $("viewer-group").addEventListener("change", function () { rebuild(); });
    $("viewer-learn").addEventListener("change", function () { rebuild(); });
    $("viewer-shuffle").addEventListener("change", function () { rebuild(); });
    $("viewer-back").addEventListener("click", function () { show("lib-body"); V = null; });
    $("viewer-reset").addEventListener("click", function () { if (!V) return; V.deck.cards.forEach(function (c) { delete store.known[c.id]; }); save(); rebuild(); });
    document.addEventListener("keydown", function (e) {
      if (!V || $("lib-viewer").hidden) return;
      var tag = (e.target && e.target.tagName) || "";
      if (tag === "SELECT" || tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowRight") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); }
    });
  }

  /* ---------- boot ---------- */
  function boot() {
    show("lib-loading");
    if (!api || !api.readSession()) { show("lib-gate"); fillTrialDays(); return; }
    fetchLibrary().then(function (data) {
      if (!data) { show("lib-gate"); fillTrialDays(); return; }
      lib = data;
      render();
    }, function () { show("lib-gate"); alertMsg(NET); });
  }

  function start(ctx) {
    $("lib-logout").addEventListener("click", function () {
      api.request("/auth/logout", { method: "POST" }).then(done, done);
      function done() { api.clearSession(); location.href = "/"; }
    });
    bindClaim(); bindViewer();
    if (!ctx || !ctx.api) { show("lib-gate"); alertMsg("Member sign-in isn't available right now."); return; }
    api = ctx.api; user = ctx.session ? ctx.session.user : null;
    if (ctx.offline) { show("lib-gate"); alertMsg(NET); return; }
    purchaseReturn();
    boot();
  }
  if (typeof window.loupeWhenReady === "function") window.loupeWhenReady(start); else start(null);
})();
