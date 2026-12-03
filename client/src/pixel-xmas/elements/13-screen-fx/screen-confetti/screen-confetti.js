/* ==========================================================================
   screen-confetti.js — Confetti      (Pixel Xmas Elements · Screen FX)
   Chunky square confetti on its own canvas layer. X8.confetti(x,y) · .fromEl(el) · .rain(ms).

   LOAD ORDER : 1) _shared/x8-core.js   2) this file
   USAGE      :
     X8.confetti(x, y, { count: 60 });
     X8.confetti.fromEl(btn);
     X8.confetti.rain(3000);
   ========================================================================== */

/* ---- module: confetti ---- */
/* ==========================================================================
   effects/confetti.js — pixel confetti + gift-pop particles

   X8.confetti(x, y, {count:60})   burst from a screen point (default: centre)
   X8.confetti.fromEl(el)          burst from the middle of an element
   X8.confetti.rain(ms)            let it rain from the top for a while
   Particles are chunky squares in Christmas colours with gravity.
   Skipped automatically when the OS asks for reduced motion.
   ========================================================================== */
(function () {
  const X8 = (window.X8 = window.X8 || {});
  const COLORS = ["#e63946", "#ff7b84", "#2fb457", "#7be08f", "#ffd23f", "#fff1a0", "#a8e6ff", "#ffffff"];
  let cv, ctx, parts = [], running = false, rainUntil = 0, scale = 3;

  function ensure() {
    if (cv) return;
    cv = document.createElement("canvas");
    cv.className = "x8-confetti";
    cv.setAttribute("aria-hidden", "true");
    document.body.appendChild(cv);
    ctx = cv.getContext("2d");
    size();
    window.addEventListener("resize", size);
  }
  function size() {
    scale = window.innerWidth < 520 ? 3 : 4;
    cv.width = Math.ceil(window.innerWidth / scale);
    cv.height = Math.ceil(window.innerHeight / scale);
    cv.style.width = cv.width * scale + "px";
    cv.style.height = cv.height * scale + "px";
    ctx.imageSmoothingEnabled = false;
  }

  function burst(x, y, opts) {
    if (X8.reducedMotion && X8.reducedMotion()) return;
    ensure();
    opts = opts || {};
    const n = opts.count || 60;
    const cx = (x == null ? window.innerWidth / 2 : x) / scale;
    const cy = (y == null ? window.innerHeight / 2 : y) / scale;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 25 + Math.random() * 70;
      parts.push({ x: cx, y: cy, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, s: Math.random() < 0.3 ? 2 : 1, c: COLORS[(Math.random() * COLORS.length) | 0], life: 1.4 + Math.random() });
    }
    start();
  }

  function rain(ms) {
    if (X8.reducedMotion && X8.reducedMotion()) return;
    ensure();
    rainUntil = performance.now() + (ms || 2500);
    start();
  }

  function start() { if (!running) { running = true; last = performance.now(); requestAnimationFrame(tick); } }
  let last = 0;
  function tick(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, cv.width, cv.height);
    if (now < rainUntil) for (let i = 0; i < 2; i++) parts.push({ x: Math.random() * cv.width, y: -2, vx: (Math.random() - 0.5) * 20, vy: 20 + Math.random() * 30, s: Math.random() < 0.3 ? 2 : 1, c: COLORS[(Math.random() * COLORS.length) | 0], life: 4 });
    parts.forEach((p) => {
      p.vy += 140 * dt; p.vx *= 0.99; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      ctx.fillStyle = p.c; ctx.fillRect(p.x | 0, p.y | 0, p.s, p.s);
    });
    parts = parts.filter((p) => p.life > 0 && p.y < cv.height + 4);
    if (parts.length || now < rainUntil) requestAnimationFrame(tick);
    else { running = false; ctx.clearRect(0, 0, cv.width, cv.height); }
  }

  X8.confetti = burst;
  X8.confetti.rain = rain;
  X8.confetti.fromEl = (el, opts) => {
    const r = el.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, opts);
  };
})();

