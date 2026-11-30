// Project pages: small extras that need JS. Everything works without it.
// window.ProjectPage.mount(root) / .unmount(root): root = <main class="projpage ...">.
// Standalone pages mount themselves; index.html can mount a page after injecting it.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const live = new Map(); // root -> cleanup functions

  // Put an element onto a photo's screen: data-quad = 8 numbers, the corners TL TR BR BL in % of the parent.
  function homography(w, h, p) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = p;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
    const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    let g = 0, k = 0;
    if (dx3 || dy3) {
      const den = dx1 * dy2 - dx2 * dy1;
      g = (dx3 * dy2 - dx2 * dy3) / den;
      k = (dx1 * dy3 - dx3 * dy1) / den;
    }
    const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, c = x0;
    const d = y1 - y0 + g * y1, e = y3 - y0 + k * y3, f = y0;
    return [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, c, f, 0, 1];
  }
  function quads(root, done) {
    root.querySelectorAll("[data-quad]").forEach((el) => {
      const box = el.parentElement;
      const pct = el.dataset.quad.trim().split(/[\s,]+/).map(Number);
      const place = () => {
        const W = box.clientWidth, H = box.clientHeight;
        if (!W || !H || pct.length !== 8) return;
        const pts = pct.map((v, i) => (i % 2 ? H : W) * v / 100);
        const m = homography(el.offsetWidth, el.offsetHeight, pts);
        el.style.transform = "matrix3d(" + m.map((n) => +n.toFixed(9)).join(",") + ")";
        box.classList.add("pj-quad-on");
      };
      place();
      if ("ResizeObserver" in window) {
        const ro = new ResizeObserver(place);
        ro.observe(box);
        done.push(() => { ro.disconnect(); box.classList.remove("pj-quad-on"); el.style.transform = ""; });
      } else {
        addEventListener("resize", place);
        done.push(() => removeEventListener("resize", place));
      }
    });
  }

  // Looping clips play only while on screen, and never with reduced motion.
  function clips(root, done) {
    const vids = root.querySelectorAll("video[data-loop-clip]");
    if (!vids.length) return;
    if (still.matches || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (en.isIntersecting) { en.target.preload = "auto"; en.target.play().catch(() => {}); }
        else en.target.pause();
      }
    }, { threshold: 0.3 });
    vids.forEach((v) => io.observe(v));
    done.push(() => { io.disconnect(); vids.forEach((v) => v.pause()); });
  }

  // Kiri: the ThinkLight. Fn+PgUp keycaps (or the lamp itself in the photo) switch it; the room in the photo goes dark.
  function lamp(root, done) {
    const hero = root.querySelector(".ki-hero"), photo = root.querySelector(".ki-photo");
    if (!hero || !photo) return;
    const btns = root.querySelectorAll(".ki-fn, .ki-led");
    const set = (on) => {
      photo.classList.toggle("lamp-off", !on); hero.classList.toggle("lamp-off", !on);
      btns.forEach((b) => b.setAttribute("aria-pressed", String(on)));
      const w = root.querySelector(".ki-fn-l b"); if (w) w.textContent = on ? "on" : "off";
    };
    const flip = () => {
      const fn = root.querySelector(".ki-fn");
      if (fn) { fn.classList.add("press"); setTimeout(() => fn.classList.remove("press"), 120); }
      set(photo.classList.contains("lamp-off"));
    };
    btns.forEach((b) => b.addEventListener("click", flip));
    done.push(() => btns.forEach((b) => b.removeEventListener("click", flip)));
  }

  function mount(root) {
    if (!root || live.has(root)) return;
    const done = [];
    quads(root, done);
    clips(root, done);
    lamp(root, done);
    root.classList.add("pj-js");
    live.set(root, done);
  }
  function unmount(root) {
    const done = live.get(root);
    if (!done) return;
    done.forEach((fn) => fn());
    root.classList.remove("pj-js");
    live.delete(root);
  }
  window.ProjectPage = { mount, unmount };

  const auto = () => document.querySelectorAll("body.pp > main.projpage").forEach(mount);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", auto);
  else auto();
})();
