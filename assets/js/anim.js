// anim.js - an animation for any element, straight from the HTML:
//   <p data-anim="pop" data-anim-t="600" data-anim-d="200">      t = how long, d = wait before it (ms)
// Entrances play once, when the element first comes on screen; float, wiggle and spin keep going.
// "none" takes an element out of the built-in entrances too (story.js, edge.js read it).
(() => {
  const A = {
    rise: [{ opacity: 0, translate: "0 60px" }, { opacity: 1, translate: "0 0" }],
    drop: [{ opacity: 0, translate: "0 -90px", rotate: "-5deg" }, { opacity: 1, translate: "0 8px", rotate: "1deg", offset: 0.65 }, { translate: "0 0", rotate: "0deg" }],
    pop: [{ opacity: 0, scale: 0.4 }, { opacity: 1, scale: 1.08, offset: 0.6 }, { scale: 1 }],
    slam: [{ opacity: 0, scale: 2.2, rotate: "-6deg" }, { opacity: 1, scale: 0.95, rotate: "1deg", offset: 0.6 }, { scale: 1, rotate: "0deg" }],
    left: [{ opacity: 0, translate: "-120px 0" }, { opacity: 1, translate: "0 0" }],
    right: [{ opacity: 0, translate: "120px 0" }, { opacity: 1, translate: "0 0" }],
    fade: [{ opacity: 0 }, { opacity: 1 }],
    float: [{ translate: "0 0" }, { translate: "0 -14px" }, { translate: "0 0" }],
    wiggle: [{ rotate: "-3deg" }, { rotate: "3deg" }, { rotate: "-3deg" }],
    spin: [{ rotate: "0deg" }, { rotate: "360deg" }],
  };
  const LOOP = { float: 3600, wiggle: 1400, spin: 9000 };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const seen = new WeakSet();
  function play(el) {
    const n = el.dataset.anim, k = A[n]; if (!k || still) return null;
    const loop = LOOP[n];
    return el.animate(k, { duration: +el.dataset.animT || loop || 650, delay: +el.dataset.animD || 0, fill: "backwards",
      iterations: loop ? Infinity : 1, easing: n === "spin" ? "linear" : loop ? "ease-in-out" : "cubic-bezier(.2,.8,.3,1)" });
  }
  const wait = new WeakMap();
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      const a = wait.get(e.target); if (!a) continue;
      const loop = LOOP[e.target.dataset.anim];
      if (e.isIntersecting) { a.play(); if (!loop) io.unobserve(e.target); } else if (loop) a.pause();
    }
  }, { rootMargin: "0px 0px -8% 0px" });
  function scan() {
    document.querySelectorAll("[data-anim]").forEach((el) => {
      if (seen.has(el)) return; seen.add(el);
      const a = play(el); if (!a) return;
      a.pause(); wait.set(el, a); io.observe(el);   // held on its first frame until it is on screen
    });
  }
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  window.SiteAnim = { play: (el) => { el.getAnimations().forEach((a) => a.cancel()); return play(el); } };
})();
