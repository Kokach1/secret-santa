/* _shared/x8-core.js — REQUIRED by every element that has a .js file (load it first).
   Defines the global X8 namespace + tiny helpers. */
/* ==========================================================================
   core/util.js — tiny helpers shared by the rest of the kit
   X8.$ / X8.$$        querySelector shortcuts
   X8.reducedMotion()  true if the OS asks for less motion
   X8.rand(a,b)  X8.pick(arr)  X8.debounce(fn,ms)  X8.sleep(ms)
   X8.splitChars(el)   wrap each letter in <span class="x8-ch" style="--i:n">
   X8.reveal(sel)      scroll-reveal for .x8-mo-reveal elements
   X8.copy(text)       clipboard helper
   ========================================================================== */
(function () {
  const X8 = (window.X8 = window.X8 || {});

  X8.$ = (sel, root) => (root || document).querySelector(sel);
  X8.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  X8.reducedMotion = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  X8.rand = (a, b) => a + Math.random() * (b - a);
  X8.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  X8.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  X8.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  X8.splitChars = function (el) {
    if (typeof el === "string") el = X8.$(el);
    if (!el || el.dataset.x8Split) return el;
    const text = el.textContent;
    el.setAttribute("aria-label", text);
    el.textContent = "";
    Array.from(text).forEach((ch, i) => {
      const s = document.createElement("span");
      s.className = "x8-ch";
      s.setAttribute("aria-hidden", "true");
      s.style.setProperty("--i", i);
      s.textContent = ch;
      el.appendChild(s);
    });
    el.dataset.x8Split = "1";
    return el;
  };

  X8.reveal = function (selector) {
    const els = X8.$$(selector || ".x8-mo-reveal");
    if (!("IntersectionObserver" in window)) return els.forEach((e) => e.classList.add("is-in"));
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("is-in");
            io.unobserve(en.target);
          }
        }),
      { threshold: 0.15 }
    );
    els.forEach((e) => io.observe(e));
  };

  X8.copy = async function (text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (_) {}
      ta.remove();
      return ok;
    }
  };

  // Auto-split any element marked data-x8-split
  document.addEventListener("DOMContentLoaded", () => X8.$$("[data-x8-split]").forEach(X8.splitChars));
})();
