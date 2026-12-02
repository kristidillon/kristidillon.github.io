/* LoupeUp study log: a private, on-device record of study days, streak, quiz bests and cards marked Got it.
   It reads the progress that study.js already keeps and notes which days you studied. Nothing is sent anywhere. */
(function () {
  "use strict";
  var STUDY = "loupeup-study-v1", LOG = "loupeup-studylog-v1";
  var root = document.getElementById("study-log");
  if (!root) return;

  function dayKey(d) { d = d || new Date(); return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2); }
  function readLog() {
    try { var o = JSON.parse(localStorage.getItem(LOG) || "null"); if (o && Array.isArray(o.days)) return o.days.filter(function (s) { return /^\d{4}-\d\d-\d\d$/.test(s); }).slice(-400); } catch (err) {}
    return [];
  }
  function writeLog(days) { try { localStorage.setItem(LOG, JSON.stringify({ days: days })); } catch (err) {} }
  function readStudy() {
    try { var o = JSON.parse(localStorage.getItem(STUDY) || "null"); if (o && typeof o === "object") return { known: o.known || {}, best: o.best || {} }; } catch (err) {}
    return { known: {}, best: {} };
  }
  function markToday() {
    var days = readLog(), t = dayKey();
    if (days.indexOf(t) === -1) { days.push(t); days.sort(); writeLog(days); }
  }
  function streak(days) {
    var set = {}; days.forEach(function (d) { set[d] = 1; });
    var d = new Date(), n = 0;
    if (!set[dayKey(d)]) d.setDate(d.getDate() - 1); /* today not studied yet: the streak is still alive until tonight */
    while (set[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "class") n.className = attrs[k]; else if (k === "text") n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function stat(label, value) { return h("div", { class: "log-stat" }, [h("dt", { text: label }), h("dd", { text: String(value) })]); }

  function render() {
    var days = readLog(), s = readStudy();
    var known = Object.keys(s.known).filter(function (k) { return s.known[k]; }).length;
    var scores = Object.keys(s.best).map(function (k) { return { id: k, v: s.best[k] }; }).filter(function (x) { return x.v && x.v.total > 0; });
    var week = 0, d = new Date();
    for (var i = 0; i < 7; i++) { if (days.indexOf(dayKey(d)) !== -1) week++; d.setDate(d.getDate() - 1); }
    while (root.firstChild) root.removeChild(root.firstChild);
    root.appendChild(h("h2", { text: "Your study log" }));
    root.appendChild(h("p", { class: "log-note", text: "Kept on this device only. It counts a day when you mark a card or finish a quiz here." }));
    root.appendChild(h("dl", { class: "log-stats" }, [
      stat("Day streak", streak(days)), stat("Days studied (last 7)", week + " of 7"), stat("Cards marked Got it", known), stat("Quizzes with a best score", scores.length)
    ]));
    if (scores.length) {
      var ul = h("ul", { class: "log-scores" });
      scores.forEach(function (x) { ul.appendChild(h("li", { text: x.id.toUpperCase() + ": best " + x.v.score + " of " + x.v.total })); });
      root.appendChild(ul);
    }
    var clr = h("button", { type: "button", class: "link-btn", text: "Clear my study days" });
    clr.addEventListener("click", function () { writeLog([]); render(); });
    root.appendChild(clr);
  }

  /* study.js saves its progress with localStorage.setItem; notice that write to record today. */
  var orig = Storage.prototype.setItem, pending = 0;
  Storage.prototype.setItem = function (k, v) {
    var r = orig.apply(this, arguments);
    if (this === window.localStorage && k === STUDY) { markToday(); window.clearTimeout(pending); pending = window.setTimeout(render, 150); }
    return r;
  };
  render();
})();
