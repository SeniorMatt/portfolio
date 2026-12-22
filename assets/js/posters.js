// Projects: the disc of every project slides out of its case and turns with the scroll, and the moon on Movement comes up.
// The browser runs it itself where it has view timelines, elsewhere one small scroll handler does it for the cases on screen.
(() => {
  const box = document.getElementById("work");
  if (!box || !Element.prototype.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const PARTS = [
    [".po-cd", [{ translate: "-62% 0", offset: 0 }, { translate: "-62% 0", offset: .08 }, { translate: "0 0", offset: .32 }, { translate: "0 0", offset: 1 }]],
    [".po-disc", { rotate: ["-160deg", "150deg"] }],
    [".po-moon", { translate: ["0 26%", "0 -4%"] }],
  ];
  const runs = new Map();
  for (const [sel, k] of PARTS) box.querySelectorAll(sel).forEach((el) => {
    const host = el.closest(".po");
    if ("ViewTimeline" in window) { el.animate(k, { timeline: new ViewTimeline({ subject: host, axis: "block" }), fill: "both", easing: "linear" }); return; }
    const a = el.animate(k, { duration: 1000, fill: "both", easing: "linear" }); a.pause(); a.currentTime = 500;
    if (!runs.has(host)) runs.set(host, []);
    runs.get(host).push(a);
  });
  if (!runs.size) return;
  const seen = new Set(); let raf = 0;
  const draw = () => {
    raf = 0; const H = innerHeight;
    for (const [h, r] of [...seen].map((h) => [h, h.getBoundingClientRect()])) { const p = Math.min(1, Math.max(0, (H - r.top) / (H + r.height))); runs.get(h).forEach((a) => { a.currentTime = p * 1000; }); }
  };
  const ask = () => { if (!raf && seen.size) raf = requestAnimationFrame(draw); };
  const near = new IntersectionObserver((es) => { es.forEach((e) => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target)); ask(); }, { rootMargin: "120px" });
  runs.forEach((_, h) => near.observe(h));
  addEventListener("scroll", ask, { passive: true });
})();
