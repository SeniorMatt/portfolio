// Projects: the parts of the posters move with the scroll (the record turns, the moon comes up, the pictures of the games drift),
// and the short clips of the games play while they are on screen. The browser runs the movement itself where it has view
// timelines; elsewhere one small scroll handler does it, only for posters on screen.
(() => {
  const box = document.getElementById("work"); if (!box) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const clips = box.querySelectorAll(".po-snap video");
  if ("IntersectionObserver" in window && !still) {
    const io = new IntersectionObserver((es) => { for (const e of es) { if (e.isIntersecting) { const p = e.target.play(); if (p) p.catch(() => {}); } else e.target.pause(); } }, { threshold: .35 });
    clips.forEach((v) => { v.muted = true; io.observe(v); });
  }
  if (still || !Element.prototype.animate) return;

  const PARTS = [[".po-disc img", { rotate: ["-120deg", "150deg"] }], [".po-moon img", { translate: ["0 46%", "0 -16%"] }], [".po-name", { translate: ["0 34px", "0 -34px"] }], [".po-snap", { translate: ["0 90px", "0 -70px"] }], [".pj-saturn", null]];
  const runs = [];
  for (const [sel, k] of PARTS) if (k) box.querySelectorAll(sel).forEach((el) => {
    const host = el.closest(".po");
    if ("ViewTimeline" in window) el.animate(k, { timeline: new ViewTimeline({ subject: host, axis: "block" }), fill: "both", easing: "linear" });
    else { const a = el.animate(k, { duration: 1000, fill: "both", easing: "linear" }); a.pause(); a.currentTime = 500; runs.push({ a, host }); }
  });
  if (!runs.length) return;
  const hosts = new Map(); runs.forEach((r) => { if (!hosts.has(r.host)) hosts.set(r.host, []); hosts.get(r.host).push(r.a); });
  const seen = new Set(); let raf = 0;
  const draw = () => { raf = 0; const H = innerHeight; const at = [...seen].map((h) => [h, h.getBoundingClientRect()]); for (const [h, r] of at) { const p = Math.min(1, Math.max(0, (H - r.top) / (H + r.height))); hosts.get(h).forEach((a) => { a.currentTime = p * 1000; }); } };
  const ask = () => { if (!raf && seen.size) raf = requestAnimationFrame(draw); };
  const near = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); ask(); }, { rootMargin: "120px" });
  hosts.forEach((_, h) => near.observe(h));
  addEventListener("scroll", ask, { passive: true });
})();
