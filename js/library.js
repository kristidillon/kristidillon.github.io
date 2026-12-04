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
    { id: "nbdhe", title: "NBDHE Quick Deck", needs: "nbdhe", buy: "nbdhe-study-guide", note: "Flashcards from the NBDHE Study Guide" },
    { id: "nbdhe-cards", title: "NBDHE Board Review Study Deck", needs: "nbdhe", buy: "nbdhe-study-guide", note: "Flashcards and a scored quiz in 16 categories", page: "/library/nbdhe-flashcards/" },
    { id: "inbde-cards", title: "INBDE Dental Board Review Study Deck", needs: "inbde", note: "Flashcards and a scored quiz in 20 categories", page: "/library/inbde-flashcards/" }
  ];
  var PLAN_META = [
    { id: "student_practice", name: "Student Practice", price: "$10 / month", note: "Quick decks and guided practice, view only. No downloads." },
    { id: "student_plus", name: "Study + Tutoring", price: "$199 / month", note: "Everything in Student Practice, NBDHE and DAT guide downloads, and 3 live tutoring sessions each billing month." },
    { id: "provider", name: "Provider", price: "$49 / month", note: "Every guide and playbook as a download, plus the quick decks." }
  ];
  var PLAN_NAME = { student_practice: "Student Practice", student_plus: "Study + Tutoring", provider: "Provider" };
  var INCLUDED_WITH = { nbdhe: "Included with Study + Tutoring and Provider", dat: "Included with Study + Tutoring and Provider", growing: "Included with Provider", starting: "Included with Provider" };
  var PICK = "loupeup-plan-choice";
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
    renderPlan();
    renderTutoring();

    var gl = $("lib-guides"); clear(gl);
    GUIDE_META.forEach(function (m) {
      var g = owned[m.id];
      var li = h("li", { class: "lib-tile" + (g ? " is-owned" : " is-locked") });
      li.appendChild(h("span", { class: "lib-kicker", text: g ? (g.via === "claim" ? "Yours (claimed)" : g.via === "membership" ? "Included in your plan" : "Yours") : "Locked" }));
      li.appendChild(h("span", { class: "lib-title", text: m.title }));
      li.appendChild(h("span", { class: "lib-meta", text: m.note }));
      if (g) {
        var b = h("button", { class: "btn btn-primary", type: "button", text: "Download PDF" });
        var st = h("span", { class: "lib-meta", role: "status" });
        b.addEventListener("click", function () { download(m.id, b, st); });
        li.appendChild(b); li.appendChild(st);
      } else {
        li.appendChild(h("span", { class: "lib-meta", text: INCLUDED_WITH[m.id] || "" }));
        li.appendChild(h("a", { class: "btn btn-ghost", href: buyLink(m.buy), target: buyLink(m.buy).charAt(0) === "h" ? "_blank" : "_self", rel: "noopener noreferrer", text: "Buy for " + m.price }));
      }
      gl.appendChild(li);
    });

    var dl = $("lib-decks"); clear(dl);
    DECK_META.forEach(function (m) {
      var d = deckAccess[m.id];
      var li = h("li", { class: "lib-tile" + (d ? " is-owned" : " is-locked") });
      li.appendChild(h("span", { class: "lib-kicker", text: d ? (d.access === "trial" ? "Free trial" : d.access === "membership" ? "Included in your plan" : "Yours") : "Locked" }));
      li.appendChild(h("span", { class: "lib-title", text: m.title }));
      li.appendChild(h("span", { class: "lib-meta", text: d ? (d.count + " cards") : m.note }));
      if (d) {
        var b = h("button", { class: "btn btn-primary", type: "button", text: "Open deck" });
        if (m.page) b.addEventListener("click", function () { window.location.href = m.page; });
        else b.addEventListener("click", function () { openDeck(m.id, b); });
        li.appendChild(b);
      } else {
        li.appendChild(h("a", { class: "btn btn-ghost", href: "#lib-plan", text: "Unlock with any plan" }));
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
      empty.textContent = "Nothing in your library yet. Choose a plan above, or buy a single guide. Purchases show up here when you sign in with the same email you used at checkout (" + lib.email + "). Bought with a different email? Add the purchase below.";
    }
    $("lib-lede").textContent = "Your plan, guides, quick decks, and tutoring sessions, in one place.";
    show("lib-body");
  }

  function renderTrial() {
    var box = $("lib-trial"); clear(box);
    var t = lib.trial || {};
    var days = t.trialDays || 7;
    var bits = null;
    if (lib.membership && lib.membership.plan) { box.hidden = true; return; }
    if (t.status === "eligible") {
      bits = [h("h2", { id: "trial-title", text: "Student free trial" }),
        h("p", { text: "Your college email qualifies. Start a free " + days + "-day trial of Student Practice: the DAT and NBDHE quick decks with guided practice, view only. No card needed. Downloads and tutoring are not part of the trial." })];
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
        h("p", { text: "Your Student Practice trial ends " + new Date(t.endsAt).toLocaleDateString("en-US", { month: "long", day: "numeric" }) + ". It includes the quick decks, view only. Keep going after the trial with any plan below." }),
        h("a", { class: "btn btn-ghost", href: "#lib-plan", text: "See the plans" })];
    } else if (t.status === "expired") {
      bits = [h("h2", { id: "trial-title", text: "Your free trial has ended" }),
        h("p", { text: "Keep practicing with Student Practice for $10 a month, month to month. Or buy a single study guide, and its deck unlocks here with the download." }),
        h("a", { class: "btn btn-primary", href: "#lib-plan", text: "Choose a plan" })];
    } else if (t.status === "not_eligible" && user && user.role === "student") {
      bits = [h("h2", { id: "trial-title", text: "Student free trial" }),
        h("p", { text: "Students get a free " + days + "-day trial with a college email address ending in .edu. Create an account with that address to use it." })];
    }
    box.hidden = !bits;
    (bits || []).forEach(function (n) { box.appendChild(n); });
  }

  function fmtDate(iso) { try { return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }); } catch (err) { return ""; } }
  function picked() {
    var m = /[?&]plan=(student_practice|student_plus|provider)\b/.exec(location.search);
    if (m) { try { sessionStorage.setItem(PICK, m[1]); } catch (err) {} return m[1]; }
    try { return sessionStorage.getItem(PICK) || ""; } catch (err) { return ""; }
  }
  function safeStripe(url, host) {
    try { var u = new URL(url); return u.protocol === "https:" && u.hostname === host ? u.toString() : ""; } catch (err) { return ""; }
  }
  function renderPlan() {
    var box = $("lib-plan"); clear(box);
    var m = lib.membership;
    if (!m) { box.hidden = true; return; }
    box.hidden = false;
    box.classList.toggle("has-plan", !!m.plan);
    var portal = m.portal ? safeStripe(m.portal, "billing.stripe.com") : "";
    if (m.plan) {
      var cur = (m.plans || [])[0] || {};
      box.appendChild(h("p", { class: "lib-kicker", text: "Your plan" }));
      box.appendChild(h("h2", { id: "plan-title", translate: "no", text: PLAN_NAME[m.plan] || m.planName || "Member" }));
      var line = cur.status === "past_due" ? "Your last payment didn't go through. Update your card in Manage billing to keep access."
        : cur.cancelAtPeriodEnd && cur.periodEnd ? "Canceled. You keep access until " + fmtDate(cur.periodEnd) + "."
        : cur.periodEnd ? "Renews " + fmtDate(cur.periodEnd) + ". Month to month." : "Active. Month to month.";
      box.appendChild(h("p", { text: line }));
      var acts = h("p", { class: "lib-plan-actions" });
      if (portal) acts.appendChild(h("a", { class: "btn btn-primary", href: portal, rel: "noopener noreferrer", text: "Manage billing" }));
      if (m.plan === "student_practice" && portal) acts.appendChild(h("a", { class: "btn btn-ghost", href: portal, rel: "noopener noreferrer", text: "Upgrade to Study + Tutoring" }));
      acts.appendChild(h("a", { class: "btn btn-ghost", href: "/membership/", text: "Compare plans" }));
      box.appendChild(acts);
      box.appendChild(h("p", { class: "lib-small", text: "Manage billing opens Stripe. Sign in there with " + lib.email + " to switch plans, update your card, see invoices, or cancel. Upgrades start right away; downgrades start on your next billing date." }));
      try { sessionStorage.removeItem(PICK); } catch (err) {}
      return;
    }
    var choice = picked();
    box.appendChild(h("p", { class: "lib-kicker", text: "Membership" }));
    box.appendChild(h("h2", { id: "plan-title", text: "Choose a plan" }));
    box.appendChild(h("p", { text: "Month to month, no contract. Cancel anytime. You pay on Stripe's secure checkout with " + lib.email + ", and this library unlocks when payment goes through." }));
    var ul = h("ul", { class: "lib-plan-grid" });
    PLAN_META.forEach(function (p) {
      var url = m.checkout ? safeStripe(m.checkout[p.id], "buy.stripe.com") : "";
      var li = h("li", { class: p.id === choice ? "is-picked" : "" }, [
        h("span", { class: "lib-title", translate: "no", text: p.name }),
        h("strong", { text: p.price }),
        h("span", { class: "lib-meta", text: p.note })
      ]);
      if (url) li.appendChild(h("a", { class: "btn " + (p.id === choice ? "btn-primary" : "btn-ghost"), href: url, rel: "noopener noreferrer", "data-plan": p.id, text: "Continue to checkout" }));
      ul.appendChild(li);
    });
    box.appendChild(ul);
    var foot = h("p", { class: "lib-small" }, [h("a", { href: "/membership/", text: "What each plan includes" })]);
    if (portal) { foot.appendChild(document.createTextNode(" · ")); foot.appendChild(h("a", { href: portal, rel: "noopener noreferrer", text: "Past invoices" })); }
    box.appendChild(foot);
  }
  function renderTutoring() {
    var box = $("lib-tutoring"); clear(box);
    var m = lib.membership;
    var t = m && m.tutoring;
    if (!t || (!m.plan && !t.total)) { box.hidden = true; return; }
    box.hidden = false;
    box.appendChild(h("h2", { id: "tutor-title", text: "Tutoring sessions" }));
    box.appendChild(h("p", { class: "lib-credits", text: t.total + (t.total === 1 ? " session" : " sessions") + " ready" }));
    var parts = [];
    if (t.planIncluded) parts.push(t.planRemaining + " of " + t.planIncluded + " included this billing month (they don't carry over)");
    if (t.addonRemaining) parts.push(t.addonRemaining + " extra " + (t.addonRemaining === 1 ? "session" : "sessions"));
    if (!parts.length) parts.push(m.plan === "student_plus" ? "All included sessions for this billing month are used." : "Your plan doesn't include tutoring. Add a session anytime for $75.");
    box.appendChild(h("p", { text: parts.join(" · ") + "." }));
    var acts = h("p", { class: "lib-plan-actions" });
    var st = h("p", { class: "form-status", role: "status" });
    if (t.total > 0) {
      var go = h("button", { class: "btn btn-primary", type: "button", text: "Request a session" });
      go.addEventListener("click", function () { requestSession(go, st); });
      acts.appendChild(go);
    }
    var extra = m.checkout ? safeStripe(m.checkout.session, "buy.stripe.com") : "";
    if (extra) acts.appendChild(h("a", { class: "btn btn-ghost", href: extra, rel: "noopener noreferrer", text: "Buy an extra session ($75)" }));
    box.appendChild(acts); box.appendChild(st);
    box.appendChild(h("p", { class: "lib-small", text: "Requesting uses one session. Your email app opens with the request filled in; send it and we reply to set a time. If a session can't be scheduled, email hello@loupeup.com." }));
  }
  function requestSession(btn, st) {
    btn.disabled = true; st.textContent = "Saving your request…";
    api.request("/library/tutoring/request", { method: "POST", body: {} }).then(function (res) {
      if (res.status === 401) { api.clearSession(); location.reload(); return; }
      if (!res.ok) { btn.disabled = false; st.textContent = res.status === 409 ? "No sessions left on your account. You can buy an extra session." : res.status === 429 ? "Too many requests. Try again later." : "The request couldn't be saved. Try again."; return; }
      var b = res.data.booking || {};
      var id = res.data.request && res.data.request.id;
      lib.membership.tutoring = Object.assign({}, lib.membership.tutoring, res.data.tutoring || {});
      renderTutoring();
      var st2 = $("lib-tutoring").querySelector("[role=status]");
      if (b.kind === "calendly" && safeStripe(b.url, "calendly.com")) {
        /* No new window after an async call: iPhone Safari blocks that. Offer a link the member taps. */
        st2.textContent = "Request " + id + " saved. Tap the button below to pick a time.";
        var pick = h("a", { class: "btn btn-primary", href: b.url, rel: "noopener noreferrer", text: "Pick a time" });
        st2.insertAdjacentElement("afterend", pick);
      } else if (/^mailto:hello@loupeup\.com\?/.test(b.url || "")) {
        st2.textContent = "Request " + id + " saved. Your email app should open. If it didn't, email hello@loupeup.com and include " + id + ".";
        window.location.href = b.url;
      } else {
        st2.textContent = "Request " + id + " saved. Email hello@loupeup.com and include " + id + " to set a time.";
      }
    }, function () { btn.disabled = false; st.textContent = NET; });
  }
  function checkoutReturn() {
    var m = /[?&]checkout=(membership|session)\b/.exec(location.search);
    if (!m) return;
    history.replaceState(null, "", location.pathname);
    var kind = m[1];
    var note = h("div", { class: "lib-return", id: "lib-checkout-return" }, [
      h("h2", { text: kind === "session" ? "Thanks! Your session is paid" : "Thanks! Your membership is starting" }),
      h("p", { text: kind === "session" ? "Your session credit appears here in a moment." : "Your plan usually appears here within a minute. This page checks for you." })
    ]);
    $("lib-status").parentNode.insertBefore(note, $("lib-status").nextSibling);
    var tries = 0;
    function poll() {
      tries++;
      fetchLibrary().then(function (data) {
        if (!data) return;
        var ready = data.membership && (kind === "session" ? data.membership.tutoring && data.membership.tutoring.addonRemaining > ((lib && lib.membership && lib.membership.tutoring && lib.membership.tutoring.addonRemaining) || 0) : data.membership.plan);
        lib = data; render();
        if (ready) { note.querySelector("p").textContent = "All set. Your library is updated."; return; }
        if (tries < 8) window.setTimeout(poll, 5000);
        else note.querySelector("p").textContent = "It's taking longer than usual. Refresh in a few minutes, and make sure you paid with " + data.email + ". Still missing? Email hello@loupeup.com.";
      }, function () { if (tries < 8) window.setTimeout(poll, 5000); });
    }
    window.setTimeout(poll, 3000);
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
      res.data.cards.forEach(function (c) { if (c.group && !seen[c.group]) { seen[c.group] = 1; sel.appendChild(h("option", { value: c.group, lang: "en", text: c.group })); } });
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
      var hintText = V.flipped ? (store.known[card.id] ? "Marked as known" : "") : (card.hint || "Tap to flip");
      /* The card hint is part of the English deck content; "Marked as known" and "Tap to flip" are interface text. */
      if (hintText && hintText === card.hint) $("card-hint").setAttribute("lang", "en"); else $("card-hint").removeAttribute("lang");
      $("card-hint").textContent = hintText;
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
    if (!api || !api.readSession()) { picked(); show("lib-gate"); fillTrialDays(); return; }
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
    checkoutReturn();
    boot();
  }
  if (typeof window.loupeWhenReady === "function") window.loupeWhenReady(start); else start(null);
})();
