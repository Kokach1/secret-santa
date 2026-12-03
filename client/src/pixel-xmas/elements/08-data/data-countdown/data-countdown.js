/* ==========================================================================
   data-countdown.js — Countdown      (Pixel Xmas Elements · Data)
   LCD-style D/H/M/S cells that tick every second. X8.countdown(el, date, onDone) returns {stop}.

   LOAD ORDER : 1) _shared/x8-core.js   2) this file
   USAGE      :
     X8.countdown(el, "2026-12-25T00:00:00", () => X8.confetti());
   ========================================================================== */

/* ---- module: countdown ---- */
(function () {
  const X8 = (window.X8 = window.X8 || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

/* ---------------- Countdown ---------------- */
  X8.countdown = function (el, date, onDone) {
    const target = +new Date(date);
    if (!el.querySelector(".x8-countdown__cell")) {
      el.classList.add("x8-countdown");
      el.innerHTML = ["Days", "Hours", "Mins", "Secs"].map((u) => `<div class="x8-countdown__cell"><span class="x8-countdown__num">00</span><span class="x8-countdown__unit">${u}</span></div>`).join("");
    }
    const nums = $$(".x8-countdown__num", el);
    const pad = (n) => String(n).padStart(2, "0");
    let id;
    const tick = () => {
      let d = Math.max(0, target - Date.now());
      const v = [Math.floor(d / 864e5), Math.floor((d % 864e5) / 36e5), Math.floor((d % 36e5) / 6e4), Math.floor((d % 6e4) / 1e3)];
      nums.forEach((n, i) => (n.textContent = pad(v[i])));
      if (d === 0) { clearInterval(id); onDone && onDone(); }
    };
    tick(); id = setInterval(tick, 1000);
    return { stop: () => clearInterval(id) };
  };
})();

