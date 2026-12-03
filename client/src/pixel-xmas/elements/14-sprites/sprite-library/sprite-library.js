/* ==========================================================================
   sprite-library.js — Sprite library (all 15)      (Pixel Xmas Elements · Sprites)
   The complete sprite engine with all 15 sprites. Add your own with X8.sprites.maps.mine = ["..rr..", ".rrrr."] (one letter per pixel, palette X8.sprites.PAL).

   LOAD ORDER : this file (no other script needed)
   USAGE      :
     X8.sprites.mount(root);                       // render every [data-sprite] inside root
     X8.sprites.canvas("gift", { scale: 4 });
     X8.sprites.url("star", { scale: 4 });
     X8.sprites.maps.mine = ["..rr..", ".rrrr."];   // add your own
   ========================================================================== */

/* ---- sprite engine (only the sprites this element uses) ---- */
/* ==========================================================================
   core/sprites.js — pixel-art sprite library (no image files needed)

   Every sprite is an ASCII map: one character per pixel, mapped to the
   palette below. They render to <canvas> → data-URL <img>, auto outlined.

   USAGE (HTML):   <span class="x8-sprite" data-sprite="tree" data-scale="4"></span>
   USAGE (JS):     X8.sprites.mount(rootEl)          // render all [data-sprite] inside
                   X8.sprites.canvas("gift", {scale:1, outline:true})
                   X8.sprites.url("star", {scale:4})
   ADD YOUR OWN:   X8.sprites.maps.myThing = ["..rr..", ".rrrr.", ...]
   ========================================================================== */
(function () {
  const X8 = (window.X8 = window.X8 || {});

  /* Palette — one letter per colour. "." is transparent. */
  const PAL = {
    k: "#140e2b", // ink outline
    r: "#e63946", R: "#a31f2e", // red / dark red
    g: "#2fb457", G: "#1b7a3a", l: "#7be08f", // green / dark / light
    y: "#ffd23f", Y: "#d19a12", h: "#fff1a0", // gold / dark / highlight
    w: "#ffffff", c: "#fbf5e4", // white / cream
    i: "#a8e6ff", I: "#5fb4e0", // ice / dark ice
    b: "#9a6232", B: "#5d3a1a", // brown / dark brown
    p: "#ff8fab", o: "#e08a3c", s: "#ffcba4", // pink / cookie orange / skin
    n: "#243088", N: "#3b4ab5", // navy
  };

  const maps = {
    tree: [
      ".......y.......",
      "......yhy......",
      ".......y.......",
      ".......g.......",
      "......lgG......",
      ".....lggrG.....",
      "......lgG......",
      ".....lggyG.....",
      "....lggrggG....",
      ".....lgggG.....",
      "....lgggggG....",
      "...lggyggggG...",
      "....lgggggG....",
      "...lggggrggG...",
      "..lgggggggggG..",
      "......bbB......",
      "......bbB......",
    ],
    gift: [
      "...yy..yy...",
      "..y..yy..y..",
      "..y..yy..y..",
      "...yyyyyy...",
      "rrrrryyrrrrr",
      "rrrrryyrrrrr",
      ".rrrryyrrrR.",
      ".rrrryyrrrR.",
      ".rrrryyrrrR.",
      ".rrrryyrrrR.",
      ".RRRRYYRRRR.",
      ".RRRRYYRRRR.",
    ],
    star: [
      ".....y.....",
      "....yhy....",
      "....yyy....",
      "yyyyyyyyyyy",
      ".yyyyyyyyY.",
      "..yyyyyyY..",
      "..yyyyyyY..",
      ".yyyyyyyyY.",
      ".yyyy.yyyY.",
      ".yyY...Yyy.",
    ],
    candy: [
      "..wrwr..",
      ".rw..wr.",
      ".wr..rw.",
      ".rw.....",
      ".wr.....",
      ".rw.....",
      ".wr.....",
      ".rw.....",
      ".wr.....",
      ".rw.....",
    ],
    bell: [
      "....yy....",
      "...yyyy...",
      "..yywyyY..",
      "..ywyyyY..",
      "..yyyyyY..",
      ".yyyyyyyY.",
      ".yyyyyyyY.",
      "yyyyyyyyYY",
      "YYYYYYYYYY",
      "....YY....",
    ],
    snowman: [
      "....kkk....",
      "....kkk....",
      "..kkkkkkk..",
      "...wwwww...",
      "..wwkwkww..",
      "..wwwooow..",
      "...wwwww...",
      "..rrrrrrr..",
      ".wwwwwwwwi.",
      ".wwwkwwwwi.",
      ".wwwwwwwwi.",
      ".wwwkwwwwi.",
      ".wwwwwwwii.",
      "..wwwwwwi..",
    ],
    santa: [
      "....wwww....",
      "...rrrrrr...",
      "..rrrrrrrr..",
      ".wwwwwwwwww.",
      "..ssssssss..",
      "..ssksskss..",
      "..sssppsss..",
      ".wwwwwwwwww.",
      ".wwwwRRwwww.",
      "..wwwwwwww..",
      "...wwwwww...",
      "....wwww....",
    ],
    stocking: [
      ".wwwwwww.",
      ".wiwwwww.",
      ".rrrrrrR.",
      ".rrrrrrR.",
      ".rryrrrR.",
      ".rrrrrrR.",
      ".rrrrrrR.",
      "rrrrrrrR.",
      "rrrrrrRR.",
      "wwwwrRR..",
      "wwwwRR...",
    ],
    heart: [
      ".rr...rr.",
      "rrrr.rrrr",
      "rwrrrrrrr",
      "rrrrrrrrr",
      ".rrrrrrR.",
      "..rrrrR..",
      "...rrR...",
      "....R....",
    ],
    snowflake: [
      "....i....",
      ".i..i..i.",
      "..i.i.i..",
      "...iii...",
      "iiiiwiiii",
      "...iii...",
      "..i.i.i..",
      ".i..i..i.",
      "....i....",
    ],
    ornament: [
      "....y....",
      "...yYy...",
      "..rrrrR..",
      ".rwrrrrR.",
      ".rwrrrrR.",
      ".rrrrrrR.",
      ".rrrrrRR.",
      "..rrrRR..",
      "...RRR...",
    ],
    reindeer: [
      "b..b....b..b",
      "bb.b....b.bb",
      ".bbb....bbb.",
      "..bbbbbbbb..",
      "..bbbbbbbb..",
      "..bkbbbbkb..",
      "..bbbbbbbb..",
      "...bbbbbb...",
      "...bbrrbb...",
      "....brrb....",
      "....bbbb....",
    ],
    cookie: [
      "...ooo...",
      "..ooooo..",
      "..okoko..",
      "..ooroo..",
      "...ooo...",
      ".ooooooo.",
      "oooowoooo",
      ".ooowooo.",
      "..ooooo..",
      "..oo.oo..",
      ".oo...oo.",
      ".oo...oo.",
    ],
    deer: [
      ".......b.b.",
      ".......bbb.",
      "......bbbb.",
      "......bbbbr",
      ".bbbbbbbb..",
      "bbbbbbbbb..",
      "bbbbbbbbb..",
      "BBBBBBBB...",
      "b.b..b.b...",
      "b.b..b.b...",
    ],
    sleigh: [
      ".....ww.........",
      "....rrrr........",
      "...rrrrrr.......",
      "...wssssw.......",
      "...wwwwww.......",
      ".bbrrrrrrrrrr..r",
      "bbbrrrrrrrrrrrrr",
      ".RRRRRRRRRRRRRR.",
      "..RRRRRRRRRRRR..",
      ".yyyyyyyyyyyyyyy",
      "y..............y",
    ],
  };

  const cache = new Map();

  function dims(name) {
    const rows = maps[name];
    return { rows, w: Math.max(...rows.map((r) => r.length)), h: rows.length };
  }

  /** Draw a sprite into a new canvas. opts: {scale=1, outline=true} */
  function canvas(name, opts) {
    opts = opts || {};
    const scale = opts.scale || 1;
    const outline = opts.outline !== false;
    const d = dims(name);
    const o = outline ? 1 : 0;
    const cv = document.createElement("canvas");
    cv.width = (d.w + o * 2) * scale;
    cv.height = (d.h + o * 2) * scale;
    const ctx = cv.getContext("2d");
    const px = (x, y, col) => {
      ctx.fillStyle = col;
      ctx.fillRect((x + o) * scale, (y + o) * scale, scale, scale);
    };
    const at = (x, y) => {
      const ch = (d.rows[y] || "")[x];
      return ch && ch !== "." && PAL[ch] ? ch : null;
    };
    if (outline) {
      for (let y = -1; y <= d.h; y++)
        for (let x = -1; x <= d.w; x++) {
          if (at(x, y)) continue;
          if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) px(x, y, PAL.k);
        }
    }
    for (let y = 0; y < d.h; y++)
      for (let x = 0; x < d.w; x++) {
        const ch = at(x, y);
        if (ch) px(x, y, PAL[ch]);
      }
    return cv;
  }

  function url(name, opts) {
    const key = name + "|" + ((opts && opts.scale) || 1) + "|" + (opts && opts.outline === false ? 0 : 1);
    if (!cache.has(key)) cache.set(key, canvas(name, opts).toDataURL());
    return cache.get(key);
  }

  /** Render one element that has data-sprite */
  function render(el) {
    const name = el.getAttribute("data-sprite");
    if (!maps[name]) return;
    const scale = parseInt(el.getAttribute("data-scale") || "3", 10);
    const outline = el.getAttribute("data-outline") !== "0";
    el.classList.add("x8-sprite");
    let img = el.querySelector(":scope > img");
    if (!img) {
      img = document.createElement("img");
      img.alt = "";
      img.draggable = false;
      el.appendChild(img);
    }
    img.src = url(name, { scale, outline });
    if (!el.hasAttribute("aria-label") && !el.hasAttribute("aria-hidden")) el.setAttribute("aria-hidden", "true");
  }

  function mount(root) {
    (root || document).querySelectorAll("[data-sprite]").forEach(render);
  }

  X8.sprites = { PAL, maps, canvas, url, render, mount, list: () => Object.keys(maps) };

  document.addEventListener("DOMContentLoaded", () => mount());
})();

