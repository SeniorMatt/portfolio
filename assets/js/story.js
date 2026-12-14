// story.js - About me plays with the scroll on wide screens: the section holds still (CSS sticky in .ab-run) and
// the notes land one by one on a pile; older ones are pushed up behind the new one. The guitar pops up with its
// note. Smooth, every frame; scroll back and it plays back. Phones and reduced motion: the plain grid.
(() => {
  const sec = document.querySelector("#about-me.story"), run = sec && sec.querySelector(".ab-run");
  if (!run || matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(pointer: coarse) and (max-width: 1024px)").matches) return;
  const wide = matchMedia("(min-width: 1000px)");
  const notes = [...sec.querySelectorAll(".ab-notes > li")], N = notes.length;
  const guitar = sec.querySelector(".guitar-wrap"), gi = notes.findIndex((li) => li.classList.contains("n-music"));
  const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const out = (x) => 1 - Math.pow(1 - x, 3);
  let raf = 0, last = -1;
  function reset() {
    sec.classList.remove("st-on");
    for (const li of notes) { li.style.transform = ""; li.style.opacity = ""; }
    if (guitar) { guitar.style.transform = ""; guitar.style.opacity = ""; }
  }
  function frame() {
    raf = 0;
    if (!wide.matches) { reset(); last = -1; return; }
    sec.classList.add("st-on");
    const r = run.getBoundingClientRect();
    const p = clamp(-r.top / Math.max(1, r.height - innerHeight));
    if (p === last) return;
    last = p;
    const seg = 0.9 / N, k = notes.map((_, i) => out(clamp((p - 0.02 - i * seg) / (seg * 0.75))));
    notes.forEach((li, i) => {
      let d = 0;
      for (let j = i + 1; j < N; j++) d += k[j];
      const a = k[i], s = i % 2 ? 1 : -1;
      const y = (1 - a) * -46 - d * 16, rot = s * (1.4 + (1 - a) * 7) + d * s * 1.2, sc = 1 + (1 - a) * 0.12 - d * 0.035;
      li.style.transform = `translateY(${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      li.style.opacity = (a <= 0 ? 0 : Math.min(1, a * 2.5) * (d > 3.2 ? Math.max(0, 4.2 - d) : 1)).toFixed(3);
      li.style.zIndex = String(i + 1);
    });
    if (guitar && gi >= 0) {
      const g = k[gi];
      guitar.style.transform = `translateY(${((1 - g) * 60).toFixed(1)}px) scale(${(0.7 + 0.3 * g).toFixed(4)}) rotate(${((1 - g) * 12).toFixed(2)}deg)`;
      guitar.style.opacity = g.toFixed(3);
    }
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", () => { last = -1; kick(); }, { passive: true });
  wide.addEventListener?.("change", () => { last = -1; kick(); });
  kick();
})();
