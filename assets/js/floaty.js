// How I learned: the objects and cards hang in the air. Each one bobs on its own slow wave, drifts against the scroll
// (near things move more) and leans with the scroll speed, then settles. Uses the `translate` / `rotate` properties only,
// so the layout's own transforms stay. Off with reduced motion.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.getElementById("learning"); if (!root) return;
  const items = [...root.querySelectorAll(".ob, .ln-card, .lvls li, .ln-float")].map((el, i) => ({
    el, obj: el.classList.contains("ob"), depth: el.classList.contains("ob") ? .07 + (i % 3) * .035 : .025 + (i % 4) * .008,
    rot: parseFloat(getComputedStyle(el).rotate) || 0,
    ph: i * 1.7, sp: .5 + (i % 5) * .13, base: getComputedStyle(el).translate === "none" ? "" : getComputedStyle(el).translate,
  }));
  if (!items.length) return;
  let last = scrollY, vel = 0, raf = 0, seen = false;
  const io = new IntersectionObserver((es) => { seen = es[0].isIntersecting; if (seen && !raf) raf = requestAnimationFrame(tick); }); io.observe(root);
  function tick(t) {
    raf = 0; if (!seen || document.hidden) return;
    const y = scrollY; vel += ((y - last) - vel) * .12; last = y; const vh = innerHeight, s = t / 1000;
    for (const it of items) {
      const r = it.el.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) continue;
      const mid = (r.top + r.height / 2 - vh / 2) / vh;                       // -0.5 top of screen .. 0.5 bottom
      const bob = Math.sin(s * it.sp + it.ph) * (it.obj ? 12 : 5), drift = -mid * it.depth * vh * (it.obj ? 1 : .6);
      const lean = Math.max(-7, Math.min(7, vel * (it.obj ? .22 : .07))) + Math.sin(s * it.sp * .7 + it.ph) * (it.obj ? 2.2 : .5);
      it.el.style.translate = (it.base ? it.base.split(" ")[0] : "0px") + " " + `calc(${it.base ? (it.base.split(" ")[1] || "0px") : "0px"} + ${(bob + drift).toFixed(1)}px)`;
      it.el.style.rotate = (it.rot + lean).toFixed(2) + "deg";
    }
    raf = requestAnimationFrame(tick);
  }
  addEventListener("scroll", () => { if (seen && !raf) raf = requestAnimationFrame(tick); }, { passive: true });
})();
