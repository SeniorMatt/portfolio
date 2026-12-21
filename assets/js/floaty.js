// The site moves with the scroll. Three things, all on the `translate` / `rotate` / `scale` properties so the layout's own
// transforms stay:
//  1. FLOAT: objects bob on their own slow wave, drift against the scroll (near things more) and lean with its speed.
//  2. ARRIVE: cards, photos and cases come in as they enter the screen, scrubbed by the scroll: from the side, small and
//     turned, to their place. Scroll back up and they leave the same way.
//  3. The home moon grows as you scroll down the hill.
// Positions are measured once per page (without our own movement), so nothing jitters. Off with reduced motion.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const BIG = ".ob, .ln-deco img, .ab-wall img, .hero .cloud, .big-cd, .pd-wrap, .guitar-wrap, .owl";
  const SMALL = ".ln-card, .lvls li, .ab-notes li, .print.polaroid, .pg-h";
  const ARRIVE = ".pshelf li, .sc-ph, .ln-card, .ab-notes li, .frow, .ab-wall img, .pg-h, .lvls li, .fav-label, .loves-head h2, #about-h, #work > h2";
  let items = [], moon = null, last = scrollY, vel = 0;
  function collect() {
    const els = new Set([...document.querySelectorAll(BIG + ", " + SMALL + ", " + ARRIVE)]);
    els.forEach((el) => { el.style.translate = ""; el.style.rotate = ""; el.style.scale = ""; el.style.opacity = ""; });
    items = [...els].map((el, i) => {
      const r = el.getBoundingClientRect(); if (!r.width) return null;
      const big = el.matches(BIG), cs = getComputedStyle(el), tr = cs.translate === "none" ? ["0px", "0px"] : cs.translate.split(" ");
      return { el, big, floats: big || el.matches(SMALL), arrives: el.matches(ARRIVE), top: r.top + scrollY, h: r.height, side: r.left + r.width / 2 < innerWidth / 2 ? -1 : 1,
        depth: big ? .05 + (i % 4) * .03 : .02 + (i % 4) * .007, ph: i * 1.7, sp: .45 + (i % 5) * .13, tx: tr[0], ty: tr[1] || "0px", rot: parseFloat(cs.rotate) || 0, k: i % 3 };
    }).filter(Boolean);
    moon = document.querySelector(".hero-moon");
  }
  function tick(t) {
    requestAnimationFrame(tick); if (document.hidden) return;
    const y = scrollY; vel += ((y - last) - vel) * .12; last = y; const vh = innerHeight, s = t / 1000;
    for (const it of items) {
      const top = it.top - y; if (top + it.h < -200 || top > vh + 260) continue;
      const mid = (top + it.h / 2 - vh / 2) / vh;
      let x = 0, yy = 0, rot = it.rot, sc = 1, op = 1;
      if (it.floats) {
        yy += Math.sin(s * it.sp + it.ph) * (it.big ? 13 : 4) - mid * it.depth * vh; x += it.big ? Math.cos(s * it.sp * .6 + it.ph) * 7 : 0;
        rot += Math.max(-8, Math.min(8, vel * (it.big ? .2 : .06))) + Math.sin(s * it.sp * .7 + it.ph) * (it.big ? 2.6 : .5);
      }
      if (it.arrives && top < vh * 1.05) {
        const p = Math.max(0, Math.min(1, (vh - top) / (vh * .42))), e = 1 - Math.pow(1 - p, 3), q = 1 - e;   // 0 just under the screen .. 1 in place
        x += q * it.side * (it.k === 1 ? 26 : 90); yy += q * 70; rot += q * it.side * (it.k === 2 ? -10 : 7); sc = .78 + .22 * e; op = Math.min(1, p * 1.6);
      } else if (it.arrives) { op = 0; }
      it.el.style.translate = `calc(${it.tx} + ${x.toFixed(1)}px) calc(${it.ty} + ${yy.toFixed(1)}px)`;
      it.el.style.rotate = rot.toFixed(2) + "deg";
      if (it.arrives) { it.el.style.scale = sc.toFixed(3); it.el.style.opacity = op.toFixed(2); }
    }
    if (moon && y < vh * 3) { const k = Math.min(1, y / (vh * 1.4)); moon.style.scale = (1 + k * .55).toFixed(3); moon.style.translate = `${(-k * 12).toFixed(1)}vw ${(-k * 6).toFixed(1)}vh`; }
  }
  let again = 0; const recollect = () => { clearTimeout(again); again = setTimeout(collect, 350); };
  const go = () => { collect(); requestAnimationFrame(tick); addEventListener("resize", recollect);
    new MutationObserver(recollect).observe(document.documentElement, { attributes: true, attributeFilter: ["data-world"] });
    document.addEventListener("click", (e) => { if (e.target.closest(".sc-tabs, .sc-next, .sc-go")) recollect(); });
    setTimeout(collect, 2500); };                               // once more when late pictures have their sizes
  if (document.readyState === "complete") go(); else addEventListener("load", go);
})();
