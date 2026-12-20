// edge.js - things near the top or the bottom of the screen give a little: coming up from the bottom edge a card
// is a touch lower and squashed, and it straightens out as it reaches the middle; going out at the top it lifts
// and shrinks a hair. Small on purpose. Uses the individual `translate` and `scale` properties, so it adds to
// whatever rotation an element already has. Works in the window and inside the case view (.cv-page).
// Phones and reduced motion: off.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(pointer: coarse) and (max-width: 1024px)").matches) return;
  const K = window.SITE ? window.SITE.edge : 1; if (!K) return;   // strength, from settings.js
  const SEL = ".ln-card, .ab-notes > li, #learning .lvls li, .projpage figure, .projpage pre, .projpage details, .projpage video";
  const seen = new WeakSet(), live = new Set();
  const io = new IntersectionObserver((es) => {
    for (const e of es) { if (e.isIntersecting) live.add(e.target); else { live.delete(e.target); e.target.style.translate = ""; e.target.style.scale = ""; } }
    kick();
  }, { rootMargin: "10% 0px" });
  const scan = () => document.querySelectorAll(SEL).forEach((el) => {
    if (seen.has(el) || el.closest(".edge-off") || el.dataset.anim) return;
    seen.add(el); io.observe(el);
  });
  const view = (el) => {   // the box the element scrolls in: the case view page or the window
    const p = el.closest(".cv-page");
    if (!p) return [0, innerHeight];
    const r = p.getBoundingClientRect(); return [r.top, r.height];
  };
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ease = (x) => x * x * (3 - 2 * x);
  let raf = 0;
  function frame() {
    raf = 0;
    for (const el of live) {
      if (el.classList.contains("st-wait")) continue;   // its own entrance first (story.js)
      const r = el.getBoundingClientRect(), [top, h] = view(el);
      const c = (r.top + Math.min(r.height, h) / 2 - top) / h;   // 0 = top edge, 1 = bottom edge
      const lo = K * ease(clamp((c - 0.72) / 0.32)), hi = K * ease(clamp((0.2 - c) / 0.3));
      const y = lo * 26 - hi * 14, sx = 1 - lo * 0.025 - hi * 0.02, sy = 1 - lo * 0.06 - hi * 0.02;
      el.style.translate = y ? `0 ${y.toFixed(1)}px` : "";
      el.style.scale = sx < 1 ? `${sx.toFixed(4)} ${sy.toFixed(4)}` : "";
    }
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }
  addEventListener("scroll", kick, { passive: true, capture: true });   // capture: the case view's own scroll too
  addEventListener("resize", kick, { passive: true });
  scan();
  new MutationObserver(() => { scan(); kick(); }).observe(document.body, { childList: true, subtree: true });
})();
