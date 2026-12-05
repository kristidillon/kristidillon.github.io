/* LoupeUp member accounts. Talks to the LoupeUp accounts API (a Cloudflare Worker, see API_BASE in /js/config.js).
   The session is an opaque token kept in localStorage; the server stores only a hash of it.
   No third-party scripts, no patient information. */
(function () {
  "use strict";
  var SESSION_KEY = "loupeup-session-v1";
  var readyFired = false;
  var readyQueue = [];
  var ROLE_LABEL = { student: "Student", provider: "Dental provider", dental_staff: "Dental staff" };

  window.loupeWhenReady = function (fn) {
    if (readyFired) fn(window.LoupeUp || { api: null, session: null });
    else readyQueue.push(fn);
  };
  function fireReady() {
    readyFired = true;
    var api = window.LoupeUp || { api: null, session: null };
    readyQueue.forEach(function (fn) { fn(api); });
    readyQueue = [];
  }

  /* ---------- tiny helpers ---------- */
  function page() { return document.documentElement.getAttribute("data-page") || ""; }
  function setTitle(text) { var n = document.getElementById("page-title"); if (n && text) n.textContent = text; }
  function showSoon() { var n = document.querySelector("[data-auth-soon]"); if (n) n.hidden = false; }
  function hideSoon() { var n = document.querySelector("[data-auth-soon]"); if (n) n.hidden = true; }
  function showAlert(message) { var n = document.querySelector("[data-auth-alert]"); if (n) n.textContent = message || ""; }

  /* ---------- API client ---------- */
  function readSession() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
      if (s && typeof s.token === "string" && s.expiresAt > Date.now()) return s;
    } catch (err) {}
    return null;
  }
  function writeSession(s) { try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (err) {} }
  function clearSession() { try { localStorage.removeItem(SESSION_KEY); } catch (err) {} }

  function request(path, opts) {
    opts = opts || {};
    var headers = {};
    var init = { method: opts.method || "GET", headers: headers, credentials: "omit", cache: "no-store" };
    if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; init.body = JSON.stringify(opts.body); }
    if (opts.auth !== false) {
      var s = readSession();
      if (s) headers.Authorization = "Bearer " + s.token;
    }
    return fetch(String(window.API_BASE).replace(/\/+$/, "") + path, init).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (err) {}
        return { status: r.status, ok: r.ok, data: data || {} };
      });
    });
  }
  /* Loading and error helpers: disable the submit button while a request runs, and point at the field that needs attention. */
  function busy(form, on) {
    var b = form.querySelector("button[type=submit]");
    if (b) b.disabled = !!on;
    form.setAttribute("aria-busy", on ? "true" : "false");
  }
  function clearInvalid(form) {
    form.querySelectorAll("[aria-invalid]").forEach(function (n) { n.removeAttribute("aria-invalid"); });
  }
  function invalid(form, id, status, message) {
    status.textContent = message;
    var n = id && document.getElementById(id);
    if (n) { n.setAttribute("aria-invalid", "true"); try { n.focus(); n.scrollIntoView({ block: "center", inline: "nearest" }); } catch (err) {} }
  }
  var NET = "We couldn't reach the account service. Try again in a moment.";
  function friendly(res) {
    var e = (res.data && res.data.error) || "";
    if (res.status === 429 || e === "rate_limited") return "Too many attempts. Wait a few minutes and try again.";
    if (e === "email_not_confirmed") return "Confirm your email before logging in. Check your inbox for the message.";
    if (e === "invalid_credentials") return "That email and password didn't work, or the address isn't confirmed yet.";
    if (e === "mail_unavailable" || e === "not_configured") return "We couldn't send the email just now. Try again in a few minutes, or write to hello@loupeup.com.";
    if (e === "invalid_or_expired") return "That link is missing, already used, or has expired.";
    if (e === "wrong_password") return "That current password didn't match.";
    if (e === "invalid" && res.data.message) return res.data.message;
    return "Something went wrong. Try again.";
  }

  var api = { request: request, readSession: readSession, clearSession: clearSession };

  function safeNext(raw) {
    var fallback = "/account/";
    if (!raw) return fallback;
    try {
      var url = new URL(raw, window.location.origin);
      if (url.origin !== window.location.origin) return fallback;
      var allowed = { "/": true, "/guides/": true, "/board-review/": true, "/account/": true, "/library/": true, "/library/nbdhe-flashcards/": true, "/library/inbde-flashcards/": true, "/study/": true, "/membership/": true };
      if (allowed[url.pathname]) return url.pathname;
    } catch (err) { return fallback; }
    return fallback;
  }

  function bindToggles(scope) {
    (scope || document).querySelectorAll("[data-toggle-password]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var input = document.getElementById(btn.getAttribute("data-toggle-password"));
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.textContent = show ? "Hide" : "Show";
        btn.setAttribute("aria-pressed", show ? "true" : "false");
      });
    });
  }
  function bindHint(input, hint) {
    if (!input || !hint) return;
    function update() { hint.textContent = LoupeValidate.passwordHint(input.value); }
    input.addEventListener("input", update);
    input.addEventListener("change", update);
    if (input.form) input.form.addEventListener("reset", function () { setTimeout(update, 0); });
    update();
  }
  function dismissKeyboard() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (err) {}
  }
  function takeToken(name) {
    var token = "";
    var hash = new RegExp("(?:^#|&)" + name + "=([A-Za-z0-9_-]{20,80})").exec(window.location.hash || "");
    if (hash) token = hash[1];
    if (!token) {
      try {
        var q = new URLSearchParams(window.location.search).get(name);
        if (q && /^[A-Za-z0-9_-]{20,80}$/.test(q)) token = q;
      } catch (err) {}
    }
    if (!token) return "";
    try {
      var params = new URLSearchParams(window.location.search);
      params.delete(name);
      var qs = params.toString();
      history.replaceState(null, "", window.location.pathname + (qs ? "?" + qs : ""));
    } catch (err) {}
    return token;
  }
  function hasToken(name) {
    if (new RegExp("(?:^#|&)" + name + "=([A-Za-z0-9_-]{20,80})").test(window.location.hash || "")) return true;
    try {
      var q = new URLSearchParams(window.location.search).get(name);
      return !!(q && /^[A-Za-z0-9_-]{20,80}$/.test(q));
    } catch (err) { return false; }
  }
  function logout() {
    request("/auth/logout", { method: "POST" }).then(done, done);
    function done() { clearSession(); window.location.href = "/"; }
  }
  function renderNav(session) {
    var slot = document.querySelector("[data-nav-auth]");
    if (!slot) return;
    var existing = document.querySelector("[data-nav-logout]");
    if (!session) {
      slot.textContent = "Log in";
      slot.setAttribute("href", "/login/");
      if (existing) existing.remove();
      return;
    }
    slot.textContent = "Account";
    slot.setAttribute("href", "/account/");
    if (!existing) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-logout";
      btn.setAttribute("data-nav-logout", "");
      btn.textContent = "Log out";
      slot.insertAdjacentElement("afterend", btn);
      btn.addEventListener("click", logout);
    }
  }
  function redirectToLogin() { window.location.replace("/login/?next=" + encodeURIComponent(window.location.pathname)); }
  function unlockMember() { document.documentElement.classList.remove("members-locked"); hideSoon(); }

  function syncOfficeLabel() {
    var role = document.getElementById("role");
    var label = document.getElementById("office-label");
    var input = document.getElementById("office");
    var hint = document.getElementById("office-hint");
    if (!role || !label || !input) return;
    if (role.value === "student") {
      label.textContent = "School name";
      input.required = false;
      input.placeholder = "Your school";
      if (hint) hint.textContent = "Optional for students. Students: free trial with your college email (.edu).";
    } else if (role.value === "provider" || role.value === "dental_staff") {
      label.textContent = "Office name";
      input.required = true;
      input.placeholder = "Your practice name";
      if (hint) hint.textContent = "Required for dental providers and dental staff.";
    } else {
      label.textContent = "Office or school name";
      input.required = false;
      input.placeholder = "";
      if (hint) hint.textContent = "Choose a role first.";
    }
  }

  /* ---------- forms ---------- */
  function showSignupDone(email) {
    var form = document.getElementById("signup-form");
    var done = document.getElementById("signup-done");
    if (form) form.hidden = true;
    if (done) done.hidden = false;
    var pw = document.getElementById("password");
    var cf = document.getElementById("confirm");
    if (pw) pw.value = "";
    if (cf) cf.value = "";
    var hint = document.getElementById("password-hint");
    if (hint && window.LoupeValidate) hint.textContent = LoupeValidate.passwordHint("");
    var sent = document.querySelector("[data-signup-sent]");
    if (sent) {
      sent.textContent = "";
      sent.appendChild(document.createTextNode("We sent a message to "));
      var strong = document.createElement("strong");
      strong.setAttribute("data-no-i18n", "");
      strong.textContent = email;
      sent.appendChild(strong);
      sent.appendChild(document.createTextNode("."));
    }
    dismissKeyboard();
    setTitle("Check your email");
    function reveal() {
      try {
        var root = document.documentElement;
        var prev = root.style.scrollBehavior;
        root.style.scrollBehavior = "auto";
        if (document.body) document.body.style.scrollBehavior = "auto";
        root.scrollTop = 0;
        if (document.body) document.body.scrollTop = 0;
        window.scrollTo(0, 0);
        var title = document.getElementById("page-title");
        if (title) title.scrollIntoView({ block: "start", inline: "nearest", behavior: "auto" });
        else if (done) done.scrollIntoView({ block: "start", inline: "nearest", behavior: "auto" });
        root.style.scrollBehavior = prev;
        if (document.body) document.body.style.scrollBehavior = "";
      } catch (err) {}
    }
    reveal();
    if (window.requestAnimationFrame) requestAnimationFrame(function () { requestAnimationFrame(reveal); });
    setTimeout(reveal, 50);
  }
  function showSignupForm() {
    var form = document.getElementById("signup-form");
    var done = document.getElementById("signup-done");
    if (done) done.hidden = true;
    if (form) {
      form.hidden = false;
      form.reset();
      syncOfficeLabel();
      var status = form.querySelector("[data-form-status]");
      if (status) status.textContent = "";
      clearInvalid(form);
    }
    setTitle("Create an account");
  }
  function bindSignup() {
    var form = document.getElementById("signup-form");
    if (!form) return;
    var role = document.getElementById("role");
    if (role) role.addEventListener("change", syncOfficeLabel);
    syncOfficeLabel();
    bindHint(document.getElementById("password"), document.getElementById("password-hint"));
    var pending = false;
    var lastEmail = "";
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (pending) return;
      var status = form.querySelector("[data-form-status]");
      var chosen = LoupeValidate.normalizeRole(role.value);
      var office = document.getElementById("office").value;
      var email = document.getElementById("email").value;
      var password = document.getElementById("password").value;
      var confirm = document.getElementById("confirm").value;
      clearInvalid(form);
      var checks = [["email", LoupeValidate.emailProblem(email)], ["role", !chosen ? "Choose a role." : ""], ["office", LoupeValidate.officeProblem(chosen, office)],
        ["password", LoupeValidate.passwordProblem(password)], ["confirm", LoupeValidate.confirmProblem(password, confirm)]];
      for (var i = 0; i < checks.length; i++) { if (checks[i][1]) { invalid(form, checks[i][0], status, checks[i][1]); return; } }
      status.textContent = "Creating the account…";
      pending = true;
      busy(form, true);
      lastEmail = email.trim();
      request("/auth/signup", { method: "POST", auth: false, body: { email: lastEmail, password: password, role: chosen, office: office.trim() } }).then(function (res) {
        pending = false;
        busy(form, false);
        if (!res.ok) { status.textContent = friendly(res); try { status.scrollIntoView({ block: "center", inline: "nearest" }); } catch (err) {} return; }
        showSignupDone(lastEmail);
      }, function () { pending = false; busy(form, false); status.textContent = NET; try { status.scrollIntoView({ block: "center", inline: "nearest" }); } catch (err) {} });
    });
    var resend = document.querySelector("[data-signup-resend]");
    if (resend) resend.addEventListener("click", function () {
      var email = lastEmail || (document.getElementById("email") && document.getElementById("email").value.trim());
      var sent = document.querySelector("[data-signup-sent]");
      if (!email) { if (sent) sent.textContent = "Enter your email on the form to send the message again."; return; }
      resend.disabled = true;
      if (sent) sent.textContent = "Sending…";
      request("/auth/resend", { method: "POST", auth: false, body: { email: email } }).then(function (res) {
        resend.disabled = false;
        if (!res.ok) { if (sent) sent.textContent = friendly(res); return; }
        showSignupDone(email);
        if (sent) {
          sent.appendChild(document.createTextNode(" If it still does not arrive, check spam or try again in a few minutes."));
        }
      }, function () { resend.disabled = false; if (sent) sent.textContent = NET; });
    });
    var again = document.querySelector("[data-signup-again]");
    if (again) again.addEventListener("click", showSignupForm);
  }

  function bindLogin() {
    var form = document.getElementById("login-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var email = document.getElementById("email").value;
      var password = document.getElementById("password").value;
      clearInvalid(form);
      var emailBad = LoupeValidate.emailProblem(email);
      if (emailBad) { invalid(form, "email", status, emailBad); return; }
      if (!password) { invalid(form, "password", status, "Enter your password."); return; }
      status.textContent = "Signing in…";
      busy(form, true);
      request("/auth/login", { method: "POST", auth: false, body: { email: email.trim(), password: password } }).then(function (res) {
        busy(form, false);
        if (!res.ok || !res.data.token) {
          status.textContent = friendly(res);
          if (res.data && res.data.error === "email_not_confirmed") offerResend(form, email.trim());
          return;
        }
        writeSession({ token: res.data.token, expiresAt: res.data.expiresAt });
        status.textContent = "Signed in. Opening your account…";
        window.location.href = safeNext(new URLSearchParams(window.location.search).get("next"));
      }, function () { busy(form, false); status.textContent = NET; });
    });
  }
  function offerResend(form, email) {
    if (form.querySelector("[data-resend]")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "link-btn";
    btn.setAttribute("data-resend", "");
    btn.textContent = "Send the confirmation email again";
    var status = form.querySelector("[data-form-status]");
    btn.addEventListener("click", function () {
      btn.disabled = true;
      status.textContent = "Sending…";
      request("/auth/resend", { method: "POST", auth: false, body: { email: email } }).then(function (res) {
        btn.disabled = false;
        status.textContent = res.ok ? "If that address has an unconfirmed account, a new link is on its way." : friendly(res);
      }, function () { btn.disabled = false; status.textContent = NET; });
    });
    status.insertAdjacentElement("afterend", btn);
  }
  /* Confirmation emails link to /login/?confirm=TOKEN (and still accept the older /login/#confirm=TOKEN form).
     The token is stripped from the address bar immediately, then posted to the accounts API. Query links are
     used because some iPhone mail apps drop the #fragment and would otherwise open a plain login page. */
  function handleConfirmToken() {
    var token = takeToken("confirm");
    if (!token) return;
    showAlert("Confirming your email…");
    request("/auth/confirm", { method: "POST", auth: false, body: { token: token } }).then(function (res) {
      showAlert(res.ok ? "Your email is confirmed. You can log in now." : friendly(res));
    }, function () { showAlert(NET); });
  }

  function bindForgot() {
    var form = document.getElementById("forgot-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var email = document.getElementById("email").value;
      clearInvalid(form);
      var problem = LoupeValidate.emailProblem(email);
      if (problem) { invalid(form, "email", status, problem); return; }
      status.textContent = "Sending…";
      busy(form, true);
      request("/auth/forgot", { method: "POST", auth: false, body: { email: email.trim() } }).then(function (res) {
        busy(form, false);
        if (!res.ok) { status.textContent = friendly(res); return; }
        status.textContent = "If an account exists for that address, a reset message is on its way. The link expires in one hour and opens on this site.";
      }, function () { busy(form, false); status.textContent = NET; });
    });
  }

  var resetToken = "";
  function bindReset() {
    var form = document.getElementById("reset-form");
    if (!form) return;
    resetToken = takeToken("token");
    bindHint(document.getElementById("password"), document.getElementById("password-hint"));
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var password = document.getElementById("password").value;
      var confirm = document.getElementById("confirm").value;
      clearInvalid(form);
      var pwBad = LoupeValidate.passwordProblem(password);
      if (pwBad) { invalid(form, "password", status, pwBad); return; }
      var cfBad = LoupeValidate.confirmProblem(password, confirm);
      if (cfBad) { invalid(form, "confirm", status, cfBad); return; }
      status.textContent = "Updating the password…";
      busy(form, true);
      request("/auth/reset", { method: "POST", auth: false, body: { token: resetToken, password: password } }).then(function (res) {
        busy(form, false);
        if (!res.ok) { status.textContent = friendly(res); return; }
        status.textContent = "Your password is updated. Log in with the new password.";
        form.reset();
        var next = document.createElement("a");
        next.href = "/login/";
        next.className = "btn btn-primary";
        next.textContent = "Log in";
        status.insertAdjacentElement("afterend", next);
      }, function () { busy(form, false); status.textContent = NET; });
    });
  }

  function fillAccount(user) {
    var panel = document.getElementById("account-panel");
    if (!panel) return;
    panel.hidden = false;
    setTitle("Your account");
    var set = function (sel, v) { var n = panel.querySelector(sel); if (n) n.textContent = v; };
    set("[data-account-email]", user.email || "");
    set("[data-account-role]", ROLE_LABEL[user.role] || user.role || "");
    if (user.createdAt) set("[data-account-since]", new Date(user.createdAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }));
    var office = document.getElementById("account-office");
    if (office) office.value = user.officeName || "";
    set("[data-office-hint]", user.role === "student" ? "School name is optional." : "Office name is required for this role.");
    panel.setAttribute("data-role", user.role || "");

    var officeForm = document.getElementById("office-form");
    if (officeForm) officeForm.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = officeForm.querySelector("[data-form-status]");
      var value = document.getElementById("account-office").value;
      clearInvalid(officeForm);
      var problem = LoupeValidate.officeProblem(panel.getAttribute("data-role"), value);
      if (problem) { invalid(officeForm, "account-office", status, problem); return; }
      status.textContent = "Saving…";
      busy(officeForm, true);
      request("/auth/profile", { method: "POST", body: { officeName: value.trim() } }).then(function (res) {
        busy(officeForm, false);
        status.textContent = res.ok ? "Saved." : "That name couldn't be saved. Dental providers and dental staff need an office name, 200 characters or fewer.";
      }, function () { busy(officeForm, false); status.textContent = NET; });
    });

    var passwordForm = document.getElementById("account-password");
    if (passwordForm) {
      bindHint(document.getElementById("password"), document.getElementById("password-hint"));
      passwordForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var status = passwordForm.querySelector("[data-form-status]");
        var current = document.getElementById("current");
        var password = document.getElementById("password").value;
        var confirm = document.getElementById("confirm").value;
        clearInvalid(passwordForm);
        if (current && !current.value) { invalid(passwordForm, "current", status, "Enter your current password."); return; }
        var pwBad = LoupeValidate.passwordProblem(password);
        if (pwBad) { invalid(passwordForm, "password", status, pwBad); return; }
        var cfBad = LoupeValidate.confirmProblem(password, confirm);
        if (cfBad) { invalid(passwordForm, "confirm", status, cfBad); return; }
        status.textContent = "Updating the password…";
        busy(passwordForm, true);
        request("/auth/password", { method: "POST", body: { currentPassword: current ? current.value : "", newPassword: password } }).then(function (res) {
          busy(passwordForm, false);
          status.textContent = res.ok ? "Your password is updated. Other devices were signed out." : friendly(res);
          if (res.ok) passwordForm.reset();
        }, function () { busy(passwordForm, false); status.textContent = NET; });
      });
    }
  }

  function showSignedIn() {
    hideSoon();
    ["login-form", "signup-form"].forEach(function (id) { var n = document.getElementById(id); if (n) n.hidden = true; });
    var done = document.getElementById("signup-done");
    if (done) done.hidden = true;
    var panel = document.getElementById("already-in");
    if (panel) panel.hidden = false;
    setTitle("You're signed in");
  }
  function showAuthForm(which) {
    hideSoon();
    var titles = { login: "Log in", signup: "Create an account", forgot: "Reset your password", reset: "Choose a new password" };
    setTitle(titles[which] || "Account");
    var done = document.getElementById("signup-done");
    if (done) done.hidden = true;
    var form = document.getElementById(which + "-form");
    if (form) form.hidden = false;
  }

  function route(current, session, offline) {
    if (current === "board" || current === "account") {
      if (offline) { hideSoon(); setTitle("Members"); showAlert(NET); return; }
      if (!session) { redirectToLogin(); return; }
      unlockMember();
      if (current === "account") fillAccount(session.user);
      return;
    }
    if (current === "login" || current === "signup") {
      if (session && !(current === "login" && hasToken("confirm"))) showSignedIn();
      else showAuthForm(current);
      if (current === "login") handleConfirmToken();
      return;
    }
    if (current === "forgot") { showAuthForm("forgot"); return; }
    if (current === "reset") {
      if (!resetToken) {
        hideSoon();
        setTitle("Reset link");
        showAlert("This reset link is missing or has expired. Request a new one.");
        var link = document.getElementById("request-reset");
        if (link) link.hidden = false;
        return;
      }
      showAuthForm("reset");
    }
  }

  function init() {
    bindToggles(document);
    var current = page();
    if (typeof siteAuthConfigured !== "function" || !siteAuthConfigured()) {
      window.LoupeUp = { api: null, session: null };
      renderNav(null);
      showSoon();
      document.documentElement.classList.remove("members-locked");
      fireReady();
      return;
    }
    if (current === "signup" && document.querySelector("[data-trial-days]")) {
      request("/config", { auth: false }).then(function (r) {
        var d = r.ok && r.data && parseInt(r.data.trialDays, 10);
        if (d > 0 && d < 100) document.querySelectorAll("[data-trial-days]").forEach(function (n) { n.textContent = String(d); });
      }, function () {});
    }
    bindSignup();
    bindLogin();
    bindForgot();
    bindReset();
    window.addEventListener("hashchange", function () {
      if (page() === "login") handleConfirmToken();
    });
    document.querySelectorAll("[data-logout]").forEach(function (btn) { btn.addEventListener("click", logout); });
    var stored = readSession();
    var finish = function (user, offline) {
      var session = user ? { user: user } : null;
      window.LoupeUp = { api: api, session: session, offline: !!offline };
      renderNav(session);
      route(current, session, offline);
      fireReady();
    };
    if (!stored) { finish(null, false); return; }
    request("/auth/me").then(function (res) {
      if (res.status === 401) { clearSession(); finish(null, false); return; }
      if (!res.ok || !res.data.user) { finish(null, true); return; }
      finish(res.data.user, false);
    }, function () { finish(null, true); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
