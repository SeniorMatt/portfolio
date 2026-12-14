/* scrub.js: scroll-scrubbed motion. Things move WITH the scroll (forwards and backwards), not on a timer,
   so nothing ever makes you wait and the wheel is never touched (passive listeners only).

   Three ways to use it:
   1. HTML: <div data-scrub data-scrub-range="enter" data-scrub-steps="24" data-scrub-ease="out">
      the engine writes --p (raw 0..1) and --ps (eased, held frames) on the element; CSS reads var(--ps, 1),
      so the page is complete without JS.
   2. Scrub.play(el, keyframes, opts): a paused Web Animation whose time follows the scroll.
   3. Scrub.on(el, (ps, raw) => {}, opts): any callback.

   opts: trigger (element measured, default el), range "enter" | "cover" | "exit" | "pin",
   from / to (enter: viewport fractions of the trigger's top, default 1 -> .45), win [a, b] (a slice of the
   range), steps (0 = smooth, else held frames), ease "linear" | "out" | "inout", smooth (0..1 lerp per frame). */
(() => {
  const EASE = {
    linear: (t) => t,
    out: (t) => 1 - Math.pow(1 - t, 3),
    inout: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  };
  const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  // phones and small tablets: no scroll-driven motion at all (iOS scrolls on its own thread; JS-moved things lag and jump)
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(pointer: coarse) and (max-width: 1024px)").matches;
  const items = new Set(), active = new Set(), pend = new Set(), byTrig = new Map();
  let H = innerHeight, raf = 0;

  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => {
    for (const e of es) for (const it of byTrig.get(e.target) || []) {
      if (e.isIntersecting) active.add(it); else { active.delete(it); pend.add(it); }
    }
    kick();
  }, { rootMargin: "50% 0px" }) : null;

  let maxY = 0, sy = 0;
  function raw(it, r) {
    switch (it.range) {
      case "cover": return (H - r.top) / (H + r.height);
      case "exit": return -r.top / Math.max(1, r.height);
      case "pin": return -r.top / Math.max(1, r.height - H);
      default: {
        // near the bottom of the page a piece may never reach its end line: then it ends where the page ends
        const a = it.from * H, b = Math.min(a - 40, Math.max(it.to * H, r.top + sy - maxY));
        return (a - r.top) / (a - b);
      }
    }
  }

  function frame() {
    raf = 0;
    const list = [...active, ...pend];
    pend.clear();
    // all reads first...
    const rects = new Map();
    sy = scrollY; maxY = document.documentElement.scrollHeight - H;
    for (const it of list) if (!rects.has(it.trig)) rects.set(it.trig, it.trig.getBoundingClientRect());
    // ...then all writes
    let again = false;
    for (const it of list) {
      const p = clamp(raw(it, rects.get(it.trig)));
      let t = clamp((p - it.win[0]) / (it.win[1] - it.win[0]));
      t = it.ease(t);
      // held frames (it.steps) are off: the owner wants every scroll motion smooth, nothing stepping or shaking
      if (it.smooth) {
        const d = t - it.cur;
        if (Math.abs(d) > 0.001) { it.cur += d * it.smooth; again = true; } else it.cur = t;
        t = it.cur;
      }
      if (t === it.last) continue;
      it.last = t;
      it.write(t, p);
    }
    if (again) kick();
  }
  function kick() { if (!raf) raf = requestAnimationFrame(frame); }

  function add(el, write, o = {}) {
    if (!el) return null;
    const trig = o.trigger || el;
    const it = {
      el, trig, write,
      range: o.range || "enter",
      from: o.from ?? 1, to: o.to ?? 0.45,
      win: o.win || [0, 1],
      steps: o.steps ?? 0,
      ease: EASE[o.ease] || EASE.linear,
      smooth: o.smooth || 0, cur: 0, last: -1,
    };
    items.add(it);
    if (!byTrig.has(trig)) { byTrig.set(trig, []); io && io.observe(trig); }
    byTrig.get(trig).push(it);
    pend.add(it);          // first state right away, wherever the page is
    kick();
    return it;
  }

  const api = {
    reduced,
    on: (el, fn, o) => add(el, fn, o),
    // a paused animation scrubbed by the scroll; the keyframes keep their own easing (o.easing)
    play(el, kf, o = {}) {
      if (!el || reduced) return null;
      const a = el.animate(kf, { duration: 1000, easing: o.easing || "linear", fill: "both" });
      a.pause(); a.currentTime = 0;
      return add(el, (t) => { a.currentTime = t * 999.9; }, o);
    },
    css(el, o) {
      return add(el, (t, p) => { el.style.setProperty("--ps", t.toFixed(4)); el.style.setProperty("--p", p.toFixed(4)); }, o);
    },
    refresh() { H = innerHeight; for (const it of items) pend.add(it); kick(); },
  };
  window.Scrub = api;

  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", () => api.refresh(), { passive: true });

  const scan = () => {
    if (reduced) return;
    document.querySelectorAll("[data-scrub]").forEach((el) => {
      const d = el.dataset;
      api.css(el, {
        range: d.scrubRange || "cover",
        steps: +(d.scrubSteps || 0),
        ease: d.scrubEase || "linear",
        smooth: +(d.scrubSmooth || 0),
      });
    });
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", scan) : scan();
})();
