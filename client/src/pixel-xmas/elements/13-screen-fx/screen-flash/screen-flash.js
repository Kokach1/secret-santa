/* ==========================================================================
   screen-flash.js — Screen flash      (Pixel Xmas Elements · Screen FX)
   A white full-screen flash for big moments (reveals, wins). X8.flash().

   LOAD ORDER : 1) _shared/x8-core.js   2) this file
   USAGE      :
     X8.flash();
   ========================================================================== */

/* ---- module: flash ---- */
(function () {
  const X8 = (window.X8 = window.X8 || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

X8.flash = function () {
    if (X8.reducedMotion()) return;
    const f = document.createElement("div"); f.className = "x8-flash"; document.body.appendChild(f); setTimeout(() => f.remove(), 500);
  };
})();

