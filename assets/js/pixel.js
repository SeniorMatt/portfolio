// Pixelates the photos into 3 CSS px blocks on a canvas, live in the browser.
// (An SVG filter did this before, but iPhone Safari drops big filtered images, so the sky vanished.)
// The full-quality file stays on disk; each image is redrawn small and shown with pixelated scaling.
(() => {
  const PX = 3;
  const SEL = '.hero .piece, .end .piece, .work img, .about img:not([src*="/icons/"]):not([src*="/school/"]), .owl img';
  const state = new WeakMap();   // img -> { full: Image, key: "WxH", url }

  function draw(img) {
    const st = state.get(img); if (!st || !st.full.naturalWidth) return;
    const bw = img.offsetWidth, bh = img.offsetHeight; if (!bw || !bh) return;
    const nw = st.full.naturalWidth, nh = st.full.naturalHeight;
    const fit = getComputedStyle(img).objectFit;
    let lw, lh;
    if (fit === "cover" || fit === "contain" || fit === "scale-down") {
      const s = fit === "cover" ? Math.max(bw / nw, bh / nh) : Math.min(bw / nw, bh / nh);
      lw = nw * s / PX; lh = nh * s / PX;
    } else { lw = bw / PX; lh = bh / PX; }
    lw = Math.max(1, Math.round(lw)); lh = Math.max(1, Math.round(lh));
    const key = lw + "x" + lh; if (st.key === key) return; st.key = key;
    const c = document.createElement("canvas"); c.width = lw; c.height = lh;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    // halve in steps first so the small picture keeps its detail instead of aliasing
    let src = st.full, w = nw, h = nh;
    while (w / 2 > lw * 1.5) {
      const t = document.createElement("canvas"); t.width = Math.round(w / 2); t.height = Math.round(h / 2);
      const tg = t.getContext("2d"); tg.imageSmoothingQuality = "high"; tg.drawImage(src, 0, 0, t.width, t.height);
      src = t; w = t.width; h = t.height;
    }
    g.drawImage(src, 0, 0, lw, lh);
    c.toBlob((b) => {
      if (!b || st.key !== key) return;
      if (st.url) URL.revokeObjectURL(st.url);
      st.url = URL.createObjectURL(b);
      img.removeAttribute("srcset"); img.src = st.url; img.classList.add("pxd");
    }, "image/png");
  }

  const ro = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => draw(e.target))) : null;

  function setup(img) {
    if (state.has(img)) return;
    const full = new Image(); full.decoding = "async";
    state.set(img, { full, key: "" });
    full.onload = () => { draw(img); ro && ro.observe(img); };
    full.src = img.currentSrc || img.src;
  }

  function start() {
    const imgs = document.querySelectorAll(SEL);
    // lazy images: only start once they are near the screen
    const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting && e.boundingClientRect.width) { io.unobserve(e.target); setup(e.target); }   // a hidden page reports "intersecting" at size 0
    }), { rootMargin: "600px 0px" }) : null;
    imgs.forEach((img) => (io ? io.observe(img) : setup(img)));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
