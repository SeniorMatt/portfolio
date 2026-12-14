// "My taste" (index.html #taste): when the field first comes into view, the games rise out of the grass one
// after another, far rows first, moving on twos (motion.js stopMo, 12 fps).
// Nothing happens with prefers-reduced-motion (motion.js does not set window.stopMo then); without JS the
// games simply stand there.
(() => {
  const wall = document.querySelector(".fav-wall");
  if (!wall || !window.stopMo || !("IntersectionObserver" in window)) return;
  const clips = [...wall.querySelectorAll(".fclip > a")];
  const OUT = "cubic-bezier(.16, 1, .3, 1)";
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    clips.forEach((a, i) => {
      window.stopMo(a, [
        { translate: "0 40%", scale: "1 .6", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { translate: "0 0", scale: "1", opacity: 1 },
      ], { duration: 500, delay: 160 + i * 30, easing: OUT, fill: "backwards" });
    });
  }, { threshold: 0.15 });
  io.observe(wall);
})();

// The games stand in single file on a path that winds up the hill (owner picked "A · гуськом", 2026-12-02):
// the nearest (the last in the HTML: the favourites) big at the bottom, the farthest tiny near the top of the hill.
// Each one is placed along the curve as far from the one before as it is wide, so they overlap only a little.
// Phones (and no JS) keep the plain rows from loves.css.
(() => {
  const wall = document.querySelector(".fav-wall");
  if (!wall) return;
  const clips = [...wall.querySelectorAll(".fclip")].reverse();   // nearest first
  const art = clips.map((c) => {
    const im = c.querySelector("img"), box = c.classList.contains("box");
    const a = parseFloat(getComputedStyle(c).getPropertyValue("--a")) || 2.1333;
    return { box, a: box ? a * 64 / 45 : a, hk: box ? 64 / 45 : 1, im };
  });
  const PHONE = matchMedia("(max-width: 700px)");
  let lastW = 0;
  function lay() {
    if (wall.classList.contains("fav-3d")) return;   // the 3D cartridges (cartridges.js) took over
    if (PHONE.matches) {
      if (wall.classList.contains("trail")) { wall.classList.remove("trail"); wall.style.height = ""; clips.forEach((c) => c.removeAttribute("style")); }
      lastW = 0; return;
    }
    const W = wall.clientWidth;
    if (!W || W === lastW) return;
    lastW = W;
    const H = Math.round(Math.min(1000, W * 0.68)), HOR = H * 0.03, Y0 = H - 8, NEAR = Math.min(86, W * 0.062);
    const P = (u) => {
      const y = Y0 - Math.pow(u, 0.62) * (Y0 - HOR), sc = 0.16 + 0.84 * (y - HOR) / (Y0 - HOR);
      return { x: W / 2 + W * 0.37 * Math.sin(u * Math.PI * 3 + 0.3) * (0.3 + 0.7 * sc), y, sc };
    };
    wall.classList.add("trail");
    wall.style.height = H + "px";
    // walk the curve; k = how far apart (in card widths). Find the biggest k at which all of them still fit.
    function walk(k, put) {
      let u = 0, prev = P(0), acc = 1e9, i = 0;
      while (i < clips.length && u < 1) {
        u += 0.0004;
        const p = P(u);
        acc += Math.hypot(p.x - prev.x, p.y - prev.y); prev = p;
        const h = NEAR * p.sc, w = h * art[i].a;
        if (acc < Math.max(w * k, h * art[i].hk * k * 0.9)) continue;
        acc = 0;
        if (put) {
          const c = clips[i].style;
          c.left = p.x.toFixed(1) + "px"; c.top = p.y.toFixed(1) + "px"; c.zIndex = Math.round(p.y);
          c.setProperty("--h", h.toFixed(1) + "px");
        }
        i++;
      }
      return i;
    }
    let lo = 0.2, hi = 1.4;
    for (let n = 0; n < 18; n++) { const m = (lo + hi) / 2; if (walk(m) >= clips.length) lo = m; else hi = m; }
    walk(lo, true);
  }
  lay();
  new ResizeObserver(lay).observe(wall);
  PHONE.addEventListener?.("change", lay);
})();
