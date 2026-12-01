// Transitions between the three big parts of the main page, scrubbed by the scroll (scroll back and they
// play back). The page is never pinned: everything happens while it scrolls normally, and every part is
// completely normal once it is on screen. Stepped, about 12 frames a second, like the rest of the site.
//  (hero -> Work: no effect; owner removed the "TV turns off" one, the top of the page must stay as it is)
//  Work -> board: a 16-bit mosaic. The last shelf breaks into bigger and bigger blocks as it leaves at the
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
  const STEP = 1000 / 60;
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
    again = mos(vh);
    if (again) raf = requestAnimationFrame(tick);
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(tick); };
  addEventListener("scroll", queue, { passive: true });
  addEventListener("resize", () => { headKey = ""; queue(); });
  addEventListener("load", queue);
  addEventListener("ps1:ready", queue);
  addEventListener("board:ready", queue);
  queue();
})();
