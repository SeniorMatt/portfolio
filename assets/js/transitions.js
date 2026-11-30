// Transitions between the three big parts of the main page, scrubbed by the scroll (scroll back and they
// play back). The page is never pinned: everything happens while it scrolls normally, and every part is
// completely normal once it is on screen. Stepped, about 12 frames a second, like the rest of the site.
//  1. hero -> Work: the collage "powers off" like an old TV: it squeezes into a bright line, the line into a
//     dot, the dot goes out; the screen around it is dark already, and that dark is the night of the Work
//     section. A soft light sweeps down over the Work background (the cases are then dealt by ps1.js).
//  2. Work -> board: a 16-bit mosaic. The last shelf breaks into bigger and bigger blocks as it leaves at the
//     top, the board comes in as big blocks and sharpens. The 3D is copied from its own 2D canvas into a tiny
//     canvas (nearest pixel, no smoothing) and shown big with hard pixels; ps1.js and board.js are untouched.
//     The board's heading comes in block by block (a stepped clip-path).
// prefers-reduced-motion: nothing here runs, the page just scrolls.
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const hero = document.querySelector("section.hero"), work = document.querySelector("#work"), board = document.querySelector("#board");
  if (!hero || !work || !board) return;
  const root = document.documentElement;
  root.classList.add("tr");

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const STEP = 1000 / 12;

  // ------------------------------------------------------------------ 1. the TV turns off
  const tube = document.createElement("div"); tube.className = "tr-tube"; tube.setAttribute("aria-hidden", "true");
  const line = document.createElement("div"); line.className = "tr-line"; line.setAttribute("aria-hidden", "true");
  document.body.prepend(tube);     // first in the page: under everything with the same z-index (the Work background paints over it)
  document.body.append(line);
  const workBg = work.querySelector(".work-bg");
  const sweep = document.createElement("div"); sweep.className = "tr-sweep"; sweep.setAttribute("aria-hidden", "true");
  if (workBg) workBg.append(sweep);
  let crtKey = "";

  function crt(vh, vw) {
    // the hero's box without the squeeze (getBoundingClientRect would measure the transformed one)
    let top = 0, left = 0;
    for (let el = hero; el; el = el.offsetParent) { top += el.offsetTop; left += el.offsetLeft; }
    const hr = { top: top - scrollY, bottom: top - scrollY + hero.offsetHeight, left: left - scrollX, width: hero.offsetWidth, height: hero.offsetHeight };
    const bg = (workBg || work).getBoundingClientRect();
    // 0 while the hero fills the screen, 1 once its bottom is a quarter of the way down; 24 held steps
    const raw = (vh * 0.72 - hr.bottom) / (vh * 0.55);
    const p = Math.round(clamp(raw) * 24) / 24;
    const sw = Math.round(clamp((raw - 0.7) / 0.8) * 12) / 12;   // the light sweep over the Work background
    const key = p + "|" + sw + "|" + Math.round(hr.top) + "|" + vw;
    if (key === crtKey) return;
    crtKey = key;

    // the dark screen: from the top of the window down into the Work background (whose burnt edge paints over it)
    const dark = Math.round(clamp(p / 0.1) * 2) / 2;   // the tube goes dark at once, like the real thing
    if (dark > 0 && bg.top + 150 > 0) {
      tube.style.display = "block";
      tube.style.height = Math.max(0, Math.round(bg.top + 150)) + "px";
      tube.style.opacity = dark;
    } else tube.style.display = "none";

    // where the picture collapses to: the middle of what is left of the hero on screen
    const cy = (Math.max(0, hr.top) + Math.max(Math.max(0, hr.top) + 8, hr.bottom)) / 2;
    const cx = hr.left + hr.width / 2;
    if (p <= 0) {
      hero.style.transform = ""; hero.style.transformOrigin = ""; hero.style.visibility = ""; hero.style.removeProperty("--tr-white");
      line.style.display = "none";
    } else if (p < 0.5) {   // a: squeezes flat, going white
      const a = p / 0.5, sy = Math.max(4 / hr.height, (1 - a) * (1 - a)), sx = 1 + 0.04 * a;
      hero.style.visibility = "";
      hero.style.transformOrigin = `50% ${(cy - hr.top).toFixed(0)}px`;
      hero.style.transform = `scale(${sx.toFixed(3)}, ${sy.toFixed(4)})`;
      hero.style.setProperty("--tr-white", clamp((a - 0.35) / 0.55).toFixed(2));
      line.style.display = "none";
    } else {                 // b: the line pulls in to a dot; c: the dot goes out
      hero.style.visibility = "hidden";
      const b = clamp((p - 0.5) / 0.28), c = clamp((p - 0.78) / 0.22);
      const w = Math.max(10, Math.round(hr.width * 1.04 * (1 - b) * (1 - b)));
      const h = c > 0 ? Math.max(0, Math.round(10 * (1 - c))) : 4;
      line.style.display = h > 0 ? "block" : "none";
      line.style.width = w + "px"; line.style.height = (b >= 1 ? 10 : h) + "px";
      if (c > 0) { line.style.width = h + "px"; line.style.height = h + "px"; }
      line.style.left = Math.round(cx - (c > 0 ? h : w) / 2) + "px";
      line.style.top = Math.round(cy - (c > 0 ? h : b >= 1 ? 10 : 4) / 2) + "px";
      line.classList.toggle("dot", b >= 1);
    }

    if (sw > 0 && sw < 1 && workBg) {
      sweep.style.display = "block";
      sweep.style.top = (130 + sw * Math.min(vh, workBg.offsetHeight - 300)).toFixed(0) + "px";
      sweep.style.opacity = (1 - sw * 0.6).toFixed(2);
    } else sweep.style.display = "none";
  }

  // ------------------------------------------------------------------ 2. mosaic
  // block sizes in CSS px, like the SNES mosaic register: 1 is sharp
  const BLOCKS = [1, 2, 3, 4, 6, 8, 11, 14, 18, 24, 32];
  const blockAt = (k) => BLOCKS[Math.round(clamp(k) * (BLOCKS.length - 1))];
  const mosaics = [];
  function mosaic(find) {
    const o = { find, src: null, cv: null, g: null, n: 1 };
    o.set = (n) => {
      const src = find();
      if (src !== o.src) { if (o.src) o.src.style.opacity = ""; if (o.cv) o.cv.remove(); o.src = src; o.cv = null; }
      if (!src) return false;
      if (n <= 1) {
        if (o.n > 1) { src.style.opacity = ""; if (o.cv) o.cv.style.display = "none"; }
        o.n = 1; return false;
      }
      if (!o.cv) {
        o.cv = document.createElement("canvas"); o.cv.className = "tr-mosaic"; o.cv.setAttribute("aria-hidden", "true");
        o.g = o.cv.getContext("2d");
        src.after(o.cv);
      }
      const w = src.offsetWidth, h = src.offsetHeight;
      if (!w || !h || !src.width || !src.height) return false;
      const sw = Math.ceil(w / n), sh = Math.ceil(h / n);
      if (o.cv.width !== sw) o.cv.width = sw;
      if (o.cv.height !== sh) o.cv.height = sh;
      const s = o.cv.style;
      s.display = "block"; s.left = src.offsetLeft + "px"; s.top = src.offsetTop + "px";
      s.width = sw * n + "px"; s.height = sh * n + "px";
      o.g.imageSmoothingEnabled = false;
      o.g.clearRect(0, 0, sw, sh);
      // one source pixel per block (nearest, no averaging), like the real mosaic
      o.g.drawImage(src, 0, 0, src.width, src.height, 0, 0, w / n, h / n);   // (a source rect past the edge draws nothing in some browsers)
      src.style.opacity = "0";
      o.n = n;
      return true;
    };
    mosaics.push(o);
    return o;
  }
  const shelves = work.querySelectorAll(".shelf");
  const lastShelf = shelves[shelves.length - 1];
  const shelfMo = lastShelf && mosaic(() => (lastShelf.classList.contains("ps1-live") ? lastShelf.querySelector(":scope > canvas.ps1-canvas") : null));
  const board3d = board.querySelector(".board3d");
  const boardMo = board3d && mosaic(() => (board3d.parentElement.classList.contains("live") ? board3d.querySelector(":scope > canvas.board-canvas") : null));

  // the board's heading: comes in block by block (a fixed random order), as a clip-path of squares
  const head = board.querySelector(".board-head");
  let headKey = "", order = null;
  function blocks(el, k) {
    const B = 22, w = el.offsetWidth, h = el.offsetHeight + 20, cols = Math.ceil(w / B), rows = Math.ceil(h / B);
    const lv = Math.round(clamp(k) * 12) / 12;
    const key = lv + "|" + cols + "x" + rows;
    if (key === headKey) return;
    headKey = key;
    if (lv >= 1) { el.style.clipPath = ""; return; }
    if (!order || order.length !== cols * rows) {
      let s = 7; order = Array.from({ length: cols * rows }, () => ((s = (s * 16807) % 2147483647) / 2147483647));
    }
    let d = "";
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      // a soft front from the bottom up, broken up by the random order
      const r = order[y * cols + x] * 0.6 + (1 - y / rows) * 0.4;
      if (r < lv) d += `M${x * B} ${y * B - 10}h${B}v${B}h-${B}z`;
    }
    el.style.clipPath = d ? `path("${d}")` : "inset(50%)";
  }

  function mos(vh) {
    let live = false;
    if (shelfMo) {
      const r = lastShelf.getBoundingClientRect(), mid = (r.top + r.bottom) / 2;
      // sharp until its middle is about a third of the way down (the mouse wheel still turns the cases there)
      const k = r.bottom < -40 || r.top > vh ? 0 : (vh * 0.36 - mid) / (vh * 0.42);
      live = shelfMo.set(blockAt(k)) || live;
    }
    if (boardMo) {
      const r = board3d.getBoundingClientRect();
      const k = r.top > vh + 40 || r.bottom < 0 ? 0 : (r.top - vh * 0.45) / (vh * 0.5);
      live = boardMo.set(blockAt(k)) || live;
    }
    if (head) {
      const r = head.getBoundingClientRect();
      blocks(head, r.top > vh ? 0 : (vh * 0.97 - r.top) / (vh * 0.25));
    }
    return live;
  }

  // ------------------------------------------------------------------ loop: only on scroll / resize, and
  // while a mosaic is showing (its 3D underneath keeps moving), at most 12 times a second
  let raf = 0, last = -1e9, again = false;
  function tick(now) {
    raf = 0;
    if (now - last < STEP - 4) { raf = requestAnimationFrame(tick); return; }
    last = now;
    const vh = innerHeight, vw = innerWidth;
    crt(vh, vw);
    again = mos(vh);
    if (again) raf = requestAnimationFrame(tick);
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(tick); };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => { crtKey = ""; headKey = ""; queue(); });
  addEventListener("load", queue);
  addEventListener("ps1:ready", queue);
  addEventListener("board:ready", queue);
  queue();
})();
