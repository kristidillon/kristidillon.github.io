/* Shared field checks for contact-adjacent forms and Stripe link shape. */
var LoupeValidate = {
  emailProblem: function (email) {
    var value = String(email || "").trim();
    if (!value) return "Enter an email address.";
    if (value.length > 254) return "That email address is too long.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return "That email address doesn't look complete.";
    return "";
  },
  passwordProblem: function (password) {
    var value = String(password || "");
    if (value.length < 12) return "Use at least 12 characters.";
    if (value.length > 200) return "Use 200 characters or fewer.";
    return "";
  },
  confirmProblem: function (password, confirm) {
    if (String(password || "") !== String(confirm || "")) return "Those passwords don't match.";
    return "";
  },
  officeProblem: function (role, office) {
    var name = String(office || "").trim();
    if (name.length > 200) return "Use 200 characters or fewer.";
    if ((role === "provider" || role === "dental_staff") && !name) {
      return "Office name is required for this role.";
    }
    return "";
  },
  passwordHint: function (password) {
    var value = String(password || "");
    if (!value) {
      return "Use at least 12 characters. A longer passphrase is easier to remember and harder to guess.";
    }
    if (value.length < 12) {
      return "Too short. Use at least 12 characters (" + value.length + " so far).";
    }
    var kinds = 0;
    if (/[a-z]/.test(value)) kinds += 1;
    if (/[A-Z]/.test(value)) kinds += 1;
    if (/[0-9]/.test(value)) kinds += 1;
    if (/[^A-Za-z0-9]/.test(value)) kinds += 1;
    if (value.length >= 16 && kinds >= 3) {
      return "This meets the length requirement, with a good mix of character types.";
    }
    if (kinds >= 2) return "This meets the 12-character minimum.";
    return "This meets the length requirement. Mixing upper and lower case, numbers, or symbols makes guessing harder.";
  },
  isStripePaymentLink: function (url) {
    var value = String(url || "").trim();
    if (!value) return false;
    if (/replace|todo|paste|placeholder|xxxx|your_link/i.test(value)) return false;
    return /^https:\/\/buy\.stripe\.com\/[A-Za-z0-9_-]+\/?(?:\?[^\s#]*)?$/.test(value);
  },
  normalizeRole: function (value) {
    var role = String(value || "").toLowerCase();
    if (role === "student" || role === "provider" || role === "dental_staff") return role;
    return "";
  }
};
