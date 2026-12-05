/* Public page behavior: nav, consult mailto links, Stripe fallbacks. */
(function () {
  var TRUST = "Payments are processed by Stripe over encrypted connections; card details never touch this site; Apple Pay and Link accepted.";

  /* Spanish text for a draft email when Spanish is on (see /js/i18n.js); the string itself otherwise. */
  function t(text) { return window.LoupeI18n ? window.LoupeI18n.t(text) : text; }

  function contactEmail() {
    var email = String(window.CONTACT_EMAIL || "").trim();
    if (window.LoupeValidate && LoupeValidate.emailProblem(email)) return "";
    return email;
  }

  function consultHref(topic) {
    var email = contactEmail();
    if (!email) return "#contact";
    var subject = topic ? t("LoupeUp consult") + ": " + t(topic) : t("LoupeUp consult");
    var body = [
      t("Please do not include patient names, charts, radiographs, or any patient information."),
      "",
      t("Hello Kristi,"),
      "",
      t("I'd like to talk about") + " " + t(topic || "working together") + ".",
      "",
      t("Name") + ":",
      t("Practice or school") + ":",
      t("City and state") + ":",
      ""
    ].join("\n");
    return "mailto:" + email + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
  }

  function calendlyUrl() {
    var raw = String(window.CALENDLY_URL || "").trim();
    if (!raw) return "";
    var parsed;
    try {
      parsed = new URL(raw);
    } catch (err) {
      return "";
    }
    if (parsed.protocol !== "https:" || parsed.hostname !== "calendly.com") return "";
    if (!parsed.pathname || parsed.pathname === "/") return "";
    return parsed.origin + parsed.pathname.replace(/\/+$/, "") + parsed.search;
  }

  function applyCalendlyLink(el) {
    var url = calendlyUrl();
    if (!url) return false;
    el.href = url;
    el.target = "_blank";
    el.rel = "noopener noreferrer";
    return true;
  }

  function stripeLink(id) {
    var table = window.STRIPE_LINKS || {};
    var url = String(table[id] || "").trim();
    if (!window.LoupeValidate || !LoupeValidate.isStripePaymentLink(url)) return "";
    return url;
  }

  function applyStripe(scope) {
    (scope || document).querySelectorAll("[data-stripe]").forEach(function (el) {
      var id = el.getAttribute("data-stripe");
      var topic = el.getAttribute("data-topic") || "a LoupeUp consult";
      var note = el.parentElement ? el.parentElement.querySelector("[data-pay-note]") : null;
      var link = stripeLink(id);
      if (link) {
        el.href = link;
        el.target = "_blank";
        el.rel = "noopener noreferrer";
        el.textContent = "Pay securely with Stripe";
        if (note) note.textContent = "Secure checkout by Stripe. Apple Pay and Google Pay accepted where available. Sales tax added where required.";
      } else {
        el.href = consultHref(topic);
        el.removeAttribute("target");
        el.removeAttribute("rel");
        el.textContent = "Book a consult";
        if (note && el.closest(".is-index")) {
          note.remove();
        } else if (note) {
          note.textContent = calendlyUrl()
            ? "A 30-minute call. Please leave out patient information."
            : "This opens an email draft. Please leave out patient information.";
        }
      }
    });
    document.querySelectorAll(".trust").forEach(function (node) {
      if (!node.textContent.trim()) node.textContent = TRUST;
    });
  }

  function applyConsult() {
    var email = contactEmail();
    document.querySelectorAll("[data-contact-email]").forEach(function (el) {
      el.textContent = email || "not set";
    });
    document.querySelectorAll("[data-consult]").forEach(function (el) {
      el.href = consultHref(el.getAttribute("data-consult") || "");
    });
  }

  function wireBookButtons() {
    if (!calendlyUrl()) return;
    document.querySelectorAll("a").forEach(function (el) {
      if (el.hasAttribute("data-contact-email")) return;
      var label = (el.textContent || "").replace(/\s+/g, " ").trim();
      var book = label === "Book a consult" || label === t("Book a consult") || el.hasAttribute("data-calendly");
      if (!book) return;
      if (label === "Pay securely with Stripe" || label === t("Pay securely with Stripe")) return;
      applyCalendlyLink(el);
    });
  }

  function bindNav() {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.getElementById("site-nav");
    if (!toggle || !nav) return;
    function close() {
      nav.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      toggle.textContent = "Menu";
    }
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.textContent = open ? "Close" : "Menu";
    });
    nav.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", close);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") close();
    });
  }

  function bindContactForm() {
    var form = document.getElementById("consult-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var data = new FormData(form);
      var topic = String(data.get("topic") || "a consult").trim();
      var name = String(data.get("name") || "").trim();
      var org = String(data.get("org") || "").trim();
      var place = String(data.get("place") || "").trim();
      var message = String(data.get("message") || "").trim();
      if (!name || !message) {
        status.textContent = "Add your name and a short note. Leave out patient information.";
        return;
      }
      if (name.length > 200 || org.length > 200 || place.length > 200 || message.length > 4000) {
        status.textContent = "One of those fields is too long.";
        return;
      }
      var email = contactEmail();
      if (!email) {
        status.textContent = "The contact address is not set to a usable email yet.";
        return;
      }
      var body = [
        t("Please do not include patient names, charts, radiographs, or any patient information."),
        "",
        t("Name") + ": " + name,
        t("Practice or school") + ": " + (org || "—"),
        t("City and state") + ": " + (place || "—"),
        t("Topic") + ": " + t(topic),
        "",
        message
      ].join("\n");
      status.textContent = "Your email app should open with a draft. Nothing was saved on this site.";
      window.location.href = "mailto:" + email + "?subject=" + encodeURIComponent(t("LoupeUp consult") + ": " + t(topic)) + "&body=" + encodeURIComponent(body);
    });
  }

  function hardenBlankTargets() {
    document.querySelectorAll('a[target="_blank"]').forEach(function (anchor) {
      var rel = (anchor.getAttribute("rel") || "").split(/\s+/).filter(Boolean);
      if (rel.indexOf("noopener") === -1) rel.push("noopener");
      if (rel.indexOf("noreferrer") === -1) rel.push("noreferrer");
      anchor.setAttribute("rel", rel.join(" "));
    });
  }

  bindNav();
  applyConsult();
  applyStripe(document);
  wireBookButtons();
  bindContactForm();
  hardenBlankTargets();
  /* Draft emails are written in the chosen language, so refresh the links when the language changes. */
  document.addEventListener("loupeup:langchange", function () { applyConsult(); applyStripe(document); wireBookButtons(); });
  window.LoupeSite = { consultHref: consultHref, applyStripe: applyStripe, trust: TRUST };
})();
