/* Old addresses that no longer have a file. GitHub Pages serves 404.html for them, and this sends the visitor to the right place. */
(function () {
  var p = (location.pathname || "").toLowerCase();
  if (/(^|\/)kristi-dillon-resume(-master)?\.pdf$/.test(p) || p === "/resume/resume.html" || p === "/resume/export-pdf.js") {
    location.replace("/founder/");
  }
})();
