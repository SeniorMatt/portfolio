// Things on the site move, and nothing here runs per frame: every movement is a browser animation of `translate`, `rotate`,
// `scale` and `opacity`, ADDED to the element's own place (composite "add"), so scrolling stays smooth.
//  1. FLOAT: objects bob on their own slow wave, only while they are on screen.
//  2. ARRIVE: cards and cases come in from their side, small and turned. Where the browser has view timelines the scroll
//     itself plays it, both ways. Elsewhere it plays once when the thing comes on screen.
// Off with reduced motion.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window) || !Element.prototype.animate) return;
  const FLOAT = ".ob, .ln-deco img, .ab-wall img, .big-cd, .pd-wrap .ps1, .guitar-wrap .ps1, .owl";
  const ARRIVE = ".pshelf li, .ln-card, .pg-h, .lvls li, .fav-label, .loves-head h2, .sc-ph, .sc-t";
  const SCRUB = "ViewTimeline" in window;

  const bobs = new Map();
  const io = new IntersectionObserver((es) => { for (const e of es) { const a = bobs.get(e.target); if (a) e.isIntersecting ? a.play() : a.pause(); } }, { rootMargin: "80px" });
  document.querySelectorAll(FLOAT).forEach((el, i) => {
    const y = 9 + (i % 4) * 3, x = 4 + (i % 3) * 3, r = 1.4 + (i % 3) * .8, s = i % 2 ? 1 : -1;
    const a = el.animate([{ translate: `${-x * s}px ${-y}px`, rotate: `${-r * s}deg` }, { translate: `${x * s}px ${y}px`, rotate: `${r * s}deg` }],
      { duration: 3600 + (i % 5) * 700, delay: -i * 830, iterations: Infinity, direction: "alternate", easing: "ease-in-out", composite: "add" });
    a.pause(); bobs.set(el, a); io.observe(el);
  });

  const come = (el, i) => {
    const kids = el.parentElement.children, side = [...kids].indexOf(el) < kids.length / 2 && !el.matches(".ln-card:nth-child(even)") ? -1 : 1;
    return [{ translate: `${side * (i % 3 === 1 ? 30 : 90)}px 70px`, rotate: `${side * (i % 3 === 2 ? -9 : 6)}deg` }, { translate: "0px 0px", rotate: "0deg" }];
  };
  // the start pose is set right away, off the screen, and only played when the thing comes in: no flash of it in place first
  const waiting = new Map();
  const seen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { seen.unobserve(e.target); waiting.get(e.target).forEach((a) => a.play()); waiting.delete(e.target); } });
  document.querySelectorAll(ARRIVE).forEach((el, i) => {
    if (SCRUB) {
      const o = { timeline: new ViewTimeline({ subject: el, axis: "block" }), rangeStart: "entry 0%", rangeEnd: "entry 90%", fill: "both", easing: "ease-out" };
      el.animate(come(el, i), { ...o, composite: "add" }); el.animate([{ scale: .8, opacity: .2 }, { scale: 1, opacity: 1 }], o);
      return;
    }
    const o = { duration: 750, delay: (i % 4) * 60, fill: "backwards", easing: "cubic-bezier(.2, 1.1, .3, 1)" };
    const as = [el.animate(come(el, i), { ...o, composite: "add" }), el.animate([{ scale: .8, opacity: 0 }, { scale: 1, opacity: 1 }], o)];
    as.forEach((a) => a.pause()); waiting.set(el, as); seen.observe(el);
  });
})();
