/* Member accounts via Supabase Auth. No service-role key. No PHI fields. */
(function () {
  var readyFired = false;
  var readyQueue = [];
  var ROLE_LABEL = {
    student: "Student",
    provider: "Dental provider",
    dental_staff: "Dental staff"
  };

  window.loupeWhenReady = function (fn) {
    if (readyFired) fn(window.LoupeUp || { client: null, session: null });
    else readyQueue.push(fn);
  };

  function fireReady() {
    readyFired = true;
    var api = window.LoupeUp || { client: null, session: null };
    readyQueue.forEach(function (fn) { fn(api); });
    readyQueue = [];
  }

  function page() {
    return document.documentElement.getAttribute("data-page") || "";
  }

  function setTitle(text) {
    var node = document.getElementById("page-title");
    if (node && text) node.textContent = text;
  }

  function showSoon() {
    var soon = document.querySelector("[data-auth-soon]");
    if (soon) soon.hidden = false;
  }

  function hideSoon() {
    var soon = document.querySelector("[data-auth-soon]");
    if (soon) soon.hidden = true;
  }

  function showAlert(message) {
    var node = document.querySelector("[data-auth-alert]");
    if (!node) return;
    node.textContent = message || "";
  }

  function jwtRole(key) {
    var parts = String(key || "").split(".");
    if (parts.length < 2) return "";
    try {
      var b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      var json = JSON.parse(atob(b64));
      return json.role || "";
    } catch (err) {
      return "";
    }
  }

  function anonKeyKind(key) {
    var value = String(key || "").trim();
    if (!value) return "empty";
    if (/^sb_secret_/i.test(value) || /service_role/i.test(value)) return "secret";
    if (/^sb_publishable_/i.test(value)) return "anon";
    var role = jwtRole(value);
    if (role === "service_role") return "secret";
    if (role === "anon") return "anon";
    return "invalid";
  }

  function friendlyAuthError(error) {
    if (!error) return "Something went wrong. Try again.";
    var msg = String(error.message || "");
    var status = error.status || error.statusCode;
    if (status === 429 || /rate limit/i.test(msg)) return "Too many attempts. Wait a few minutes and try again.";
    if (/email not confirmed/i.test(msg)) return "Confirm your email before logging in. Check your inbox for the message.";
    if (/invalid login|invalid credentials/i.test(msg)) return "That email and password didn't work, or the address isn't confirmed yet.";
    if (/failed to fetch|network/i.test(msg)) return "We couldn't reach the account service. Try again in a moment.";
    if (/password/i.test(msg) && /at least|weak|short/i.test(msg)) return "That password was refused. Use at least 12 characters.";
    return "That didn't go through. Check the fields and try again.";
  }

  function safeNext(raw) {
    var fallback = "/account/";
    if (!raw) return fallback;
    try {
      var url = new URL(raw, window.location.origin);
      if (url.origin !== window.location.origin) return fallback;
      var allowed = { "/": true, "/guides/": true, "/board-review/": true, "/account/": true };
      if (allowed[url.pathname]) return url.pathname;
    } catch (err) {
      return fallback;
    }
    return fallback;
  }

  function bindToggles(scope) {
    (scope || document).querySelectorAll("[data-toggle-password]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var input = document.getElementById(btn.getAttribute("data-toggle-password"));
        if (!input) return;
        var show = input.type === "password";
        input.type = show ? "text" : "password";
        btn.setAttribute("aria-pressed", show ? "true" : "false");
        btn.textContent = show ? "Hide" : "Show";
      });
    });
  }

  function bindHint(input, hint) {
    if (!input || !hint) return;
    function update() { hint.textContent = LoupeValidate.passwordHint(input.value); }
    input.addEventListener("input", update);
    update();
  }

  function logout(client) {
    client.auth.signOut().then(function () {
      window.location.href = "/";
    }, function () {
      window.location.href = "/";
    });
  }

  function renderNav(session, client) {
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
    if (!existing && client) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "nav-logout";
      btn.setAttribute("data-nav-logout", "");
      btn.textContent = "Log out";
      slot.insertAdjacentElement("afterend", btn);
      btn.addEventListener("click", function () { logout(client); });
    }
  }

  function loadLibrary() {
    return new Promise(function (resolve, reject) {
      if (window.supabase && window.supabase.createClient) {
        resolve();
        return;
      }
      var script = document.createElement("script");
      script.src = "/js/vendor/supabase.js";
      script.onload = function () {
        if (window.supabase && window.supabase.createClient) resolve();
        else reject(new Error("missing client"));
      };
      script.onerror = function () { reject(new Error("load failed")); };
      document.head.appendChild(script);
    });
  }

  function redirectToLogin() {
    var next = window.location.pathname;
    window.location.replace("/login/?next=" + encodeURIComponent(next));
  }

  function unlockMember() {
    document.documentElement.classList.remove("members-locked");
    hideSoon();
  }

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
      if (hint) hint.textContent = "Optional for students.";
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

  function bindSignup(client) {
    var form = document.getElementById("signup-form");
    if (!form) return;
    var role = document.getElementById("role");
    if (role) role.addEventListener("change", syncOfficeLabel);
    syncOfficeLabel();
    bindHint(document.getElementById("password"), document.getElementById("password-hint"));
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var chosen = LoupeValidate.normalizeRole(role.value);
      var office = document.getElementById("office").value;
      var email = document.getElementById("email").value;
      var password = document.getElementById("password").value;
      var confirm = document.getElementById("confirm").value;
      var problem = LoupeValidate.emailProblem(email)
        || (!chosen ? "Choose a role." : "")
        || LoupeValidate.officeProblem(chosen, office)
        || LoupeValidate.passwordProblem(password)
        || LoupeValidate.confirmProblem(password, confirm);
      if (problem) {
        status.textContent = problem;
        return;
      }
      status.textContent = "Creating the account…";
      client.auth.signUp({
        email: email.trim(),
        password: password,
        options: {
          emailRedirectTo: window.location.origin + "/login/",
          data: {
            role: chosen,
            office_name: office.trim()
          }
        }
      }).then(function (result) {
        if (result.error) {
          status.textContent = friendlyAuthError(result.error);
          return;
        }
        status.textContent = "Check your email to confirm your account before you log in. The message comes from the account service.";
        form.reset();
        syncOfficeLabel();
      }, function () {
        status.textContent = "We couldn't reach the account service. Try again in a moment.";
      });
    });
  }

  function bindLogin(client) {
    var form = document.getElementById("login-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var email = document.getElementById("email").value;
      var password = document.getElementById("password").value;
      var problem = LoupeValidate.emailProblem(email) || LoupeValidate.passwordProblem(password);
      if (problem) {
        status.textContent = problem;
        return;
      }
      status.textContent = "Signing in…";
      client.auth.signInWithPassword({ email: email.trim(), password: password }).then(function (result) {
        if (result.error) {
          status.textContent = friendlyAuthError(result.error);
          return;
        }
        var params = new URLSearchParams(window.location.search);
        window.location.href = safeNext(params.get("next"));
      }, function () {
        status.textContent = "We couldn't reach the account service. Try again in a moment.";
      });
    });
  }

  function bindForgot(client) {
    var form = document.getElementById("forgot-form");
    if (!form) return;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var email = document.getElementById("email").value;
      var problem = LoupeValidate.emailProblem(email);
      if (problem) {
        status.textContent = problem;
        return;
      }
      status.textContent = "Sending…";
      client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin + "/reset-password/"
      }).then(function (result) {
        if (result.error && (result.error.status === 429 || /rate limit/i.test(result.error.message || ""))) {
          status.textContent = "Too many attempts. Wait a few minutes and try again.";
          return;
        }
        if (result.error && /failed to fetch|network/i.test(result.error.message || "")) {
          status.textContent = "We couldn't reach the account service. Try again in a moment.";
          return;
        }
        status.textContent = "If an account exists for that address, a reset message is on its way. It expires, and it opens on this site.";
      }, function () {
        status.textContent = "We couldn't reach the account service. Try again in a moment.";
      });
    });
  }

  function bindReset(client) {
    var form = document.getElementById("reset-form");
    if (!form) return;
    bindHint(document.getElementById("password"), document.getElementById("password-hint"));
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var status = form.querySelector("[data-form-status]");
      var password = document.getElementById("password").value;
      var confirm = document.getElementById("confirm").value;
      var problem = LoupeValidate.passwordProblem(password) || LoupeValidate.confirmProblem(password, confirm);
      if (problem) {
        status.textContent = problem;
        return;
      }
      status.textContent = "Updating the password…";
      client.auth.updateUser({ password: password }).then(function (result) {
        if (result.error) {
          status.textContent = friendlyAuthError(result.error);
          return;
        }
        status.textContent = "Your password is updated. You can open the guides library.";
        form.reset();
      }, function () {
        status.textContent = "We couldn't reach the account service. Try again in a moment.";
      });
    });
  }

  function fillAccount(client, session) {
    var panel = document.getElementById("account-panel");
    if (!panel) return;
    panel.hidden = false;
    setTitle("Your account");
    var emailNode = panel.querySelector("[data-account-email]");
    if (emailNode) emailNode.textContent = session.user.email || "";
    client.from("profiles").select("role, office_name, created_at").eq("id", session.user.id).single()
      .then(function (result) {
        var roleNode = panel.querySelector("[data-account-role]");
        var sinceNode = panel.querySelector("[data-account-since]");
        var office = document.getElementById("account-office");
        var hint = panel.querySelector("[data-office-hint]");
        if (result.error || !result.data) {
          if (roleNode) roleNode.textContent = "Profile not available yet. Refresh in a moment.";
          return;
        }
        var row = result.data;
        if (roleNode) roleNode.textContent = ROLE_LABEL[row.role] || row.role;
        if (sinceNode && row.created_at) {
          sinceNode.textContent = new Date(row.created_at).toLocaleDateString("en-US", {
            year: "numeric", month: "long", day: "numeric"
          });
        }
        if (office) office.value = row.office_name || "";
        if (hint) {
          hint.textContent = row.role === "student"
            ? "School name is optional."
            : "Office name is required for this role.";
        }
        panel.setAttribute("data-role", row.role || "");
      }, function () {
        showAlert("We couldn't load the profile.");
      });

    var officeForm = document.getElementById("office-form");
    if (officeForm) {
      officeForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var status = officeForm.querySelector("[data-form-status]");
        var roleName = panel.getAttribute("data-role");
        var value = document.getElementById("account-office").value;
        var problem = LoupeValidate.officeProblem(roleName, value);
        if (problem) {
          status.textContent = problem;
          return;
        }
        var cleaned = value.trim();
        client.from("profiles").update({ office_name: cleaned || null }).eq("id", session.user.id)
          .then(function (result) {
            status.textContent = result.error
              ? "That name couldn't be saved. Dental providers and dental staff need an office name, 200 characters or fewer."
              : "Saved.";
          }, function () {
            status.textContent = "We couldn't reach the account service.";
          });
      });
    }

    var passwordForm = document.getElementById("account-password");
    if (passwordForm) {
      bindHint(document.getElementById("password"), document.getElementById("password-hint"));
      passwordForm.addEventListener("submit", function (event) {
        event.preventDefault();
        var status = passwordForm.querySelector("[data-form-status]");
        var password = document.getElementById("password").value;
        var confirm = document.getElementById("confirm").value;
        var problem = LoupeValidate.passwordProblem(password) || LoupeValidate.confirmProblem(password, confirm);
        if (problem) {
          status.textContent = problem;
          return;
        }
        client.auth.updateUser({ password: password }).then(function (result) {
          status.textContent = result.error ? friendlyAuthError(result.error) : "Your password is updated.";
          if (!result.error) passwordForm.reset();
        }, function () {
          status.textContent = "We couldn't reach the account service.";
        });
      });
    }
  }

  function showSignedIn() {
    hideSoon();
    ["login-form", "signup-form"].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) node.hidden = true;
    });
    var panel = document.getElementById("already-in");
    if (panel) panel.hidden = false;
    setTitle("You're signed in");
  }

  function showAuthForm(which) {
    hideSoon();
    var titles = {
      login: "Log in",
      signup: "Create an account",
      forgot: "Reset your password",
      reset: "Choose a new password"
    };
    setTitle(titles[which] || "Account");
    var form = document.getElementById(which + "-form");
    if (form) form.hidden = false;
  }

  function route(current, client, session) {
    if (current === "guides" || current === "board" || current === "account") {
      if (!session) {
        redirectToLogin();
        return;
      }
      unlockMember();
      if (current === "account") fillAccount(client, session);
      return;
    }
    if (current === "login" || current === "signup") {
      if (session) showSignedIn();
      else showAuthForm(current);
      return;
    }
    if (current === "forgot") {
      showAuthForm("forgot");
      return;
    }
    if (current === "reset") {
      if (!session) {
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
      window.LoupeUp = { client: null, session: null };
      renderNav(null, null);
      fireReady();
      return;
    }
    var kind = anonKeyKind(window.SUPABASE_ANON_KEY);
    if (kind === "secret") {
      showAlert("This configuration has a service-role or secret key. It was not used. Put the public anon key in js/config.js, and rotate that secret in Supabase if it was committed.");
      window.LoupeUp = { client: null, session: null };
      fireReady();
      return;
    }
    if (kind !== "anon") {
      showAlert("The account key isn't a public anon key, so member login stays off.");
      window.LoupeUp = { client: null, session: null };
      fireReady();
      return;
    }
    loadLibrary().then(function () {
      var url = String(window.SUPABASE_URL).trim().replace(/\/+$/, "");
      var client = window.supabase.createClient(url, String(window.SUPABASE_ANON_KEY).trim(), {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "implicit"
        }
      });
      return client.auth.getSession().then(function (result) {
        if (window.location.hash && /access_token|refresh_token|type=/.test(window.location.hash)) {
          history.replaceState(null, "", window.location.pathname + window.location.search);
        }
        var session = result.data ? result.data.session : null;
        window.LoupeUp = { client: client, session: session };
        renderNav(session, client);
        document.querySelectorAll("[data-logout]").forEach(function (btn) {
          btn.addEventListener("click", function () { logout(client); });
        });
        bindSignup(client);
        bindLogin(client);
        bindForgot(client);
        bindReset(client);
        route(current, client, session);
        fireReady();
      });
    }).catch(function () {
      showAlert("The account library didn't load. Member login opens soon.");
      window.LoupeUp = { client: null, session: null };
      fireReady();
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
