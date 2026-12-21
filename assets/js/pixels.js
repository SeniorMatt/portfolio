// Pixels: every picture on the page is redrawn in 3 CSS px blocks (text is never touched). The full file stays on disk.
// On by default. The "pixels" switch in the header, or `pixels` in the terminal, turns it off and on; the choice is remembered.
(() => {
  const PX = 3, KEY = "pixels";
  const SEL = 'main img, section img, .hero img, .end img, .hero-run img';
  const SKIP = 'img[src*="/icons/"], img[src$=".svg"], .w-err img, .inst img, .pxd-never';
  const state = new WeakMap(); const all = new Set();
  let on = true; try { on = localStorage.getItem(KEY) !== "off"; } catch (e) {}

  function draw(img) {
    const st = state.get(img); if (!on || !st || !st.full.naturalWidth) return;
    const bw = img.offsetWidth, bh = img.offsetHeight; if (!bw || !bh) return;
    const nw = st.full.naturalWidth, nh = st.full.naturalHeight, fit = getComputedStyle(img).objectFit;
    let lw, lh;
    if (fit === "cover" || fit === "contain" || fit === "scale-down") { const s = fit === "cover" ? Math.max(bw / nw, bh / nh) : Math.min(bw / nw, bh / nh); lw = nw * s / PX; lh = nh * s / PX; }
    else { lw = bw / PX; lh = bh / PX; }
    lw = Math.max(1, Math.round(lw)); lh = Math.max(1, Math.round(lh));
    if (lw >= nw) return;                                     // already small enough: leave it
    const key = lw + "x" + lh; if (st.key === key) return; st.key = key;
    const c = document.createElement("canvas"); c.width = lw; c.height = lh;
    const g = c.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    let src = st.full, w = nw, h = nh;                         // halve in steps so the small picture keeps its detail
    while (w / 2 > lw * 1.5) { const t = document.createElement("canvas"); t.width = Math.round(w / 2); t.height = Math.round(h / 2);
      const tg = t.getContext("2d"); tg.imageSmoothingQuality = "high"; tg.drawImage(src, 0, 0, t.width, t.height); src = t; w = t.width; h = t.height; }
    g.drawImage(src, 0, 0, lw, lh);
    c.toBlob((b) => { if (!b || st.key !== key || !on) return; if (st.url) URL.revokeObjectURL(st.url); st.url = URL.createObjectURL(b);
      if (st.srcset == null) st.srcset = img.getAttribute("srcset") || ""; img.removeAttribute("srcset"); img.src = st.url; img.classList.add("pxd"); }, "image/png");
  }
  const ro = "ResizeObserver" in window ? new ResizeObserver((es) => es.forEach((e) => draw(e.target))) : null;
  function setup(img) {
    if (state.has(img)) { draw(img); return; }
    const full = new Image(); full.decoding = "async";
    state.set(img, { full, key: "", orig: img.currentSrc || img.src }); all.add(img);
    full.onload = () => { draw(img); ro && ro.observe(img); };
    full.src = img.currentSrc || img.src;
  }
  const io = "IntersectionObserver" in window ? new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting && e.boundingClientRect.width) { io.unobserve(e.target); if (on) setup(e.target); else waiting.add(e.target); }
  }), { rootMargin: "600px 0px" }) : null;
  const waiting = new Set();
  function scan() { document.querySelectorAll(SEL).forEach((img) => { if (img.dataset.pxSeen || img.matches(SKIP)) return; img.dataset.pxSeen = "1"; io ? io.observe(img) : (on ? setup(img) : waiting.add(img)); }); }

  function set(v) {
    on = !!v; try { localStorage.setItem(KEY, on ? "on" : "off"); } catch (e) {}
    document.documentElement.classList.toggle("px-off", !on);
    if (on) { waiting.forEach(setup); waiting.clear(); all.forEach((img) => { const st = state.get(img); st.key = ""; draw(img); }); }
    else all.forEach((img) => { const st = state.get(img); st.key = ""; if (img.classList.contains("pxd")) { img.src = st.orig; if (st.srcset) img.setAttribute("srcset", st.srcset); img.classList.remove("pxd"); } });
    document.querySelectorAll(".px-btn").forEach((b) => { b.setAttribute("aria-pressed", String(on)); b.querySelector("span").textContent = on ? "pixels on" : "pixels off"; });
  }
  window.PIXELS = { get on() { return on; }, set, toggle() { set(!on); return on; } };

  function start() {
    document.documentElement.classList.toggle("px-off", !on);
    const snow = document.querySelector(".snow-btn");
    if (snow) { const b = document.createElement("button"); b.type = "button"; b.className = "px-btn"; b.innerHTML = '<i aria-hidden="true"></i><span></span>'; b.addEventListener("click", () => { window.PIXELS.toggle(); window.SFX?.play("select"); }); snow.after(b); }
    document.querySelectorAll(".px-btn").forEach((b) => { b.setAttribute("aria-pressed", String(on)); b.querySelector("span").textContent = on ? "pixels on" : "pixels off"; });
    scan(); new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
