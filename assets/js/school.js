// school.js - the school part of About me: five chapters of photos in a row, with tabs that follow the scroll.
// Also draws the "me" arrow on every photo that has data-me="x y side" (see index.html).
(() => {
  const box = document.querySelector(".sc");
  if (!box) return;
  const tabs = [...box.querySelectorAll(".sc-tabs [data-page]")], pages = [...box.querySelectorAll(".sc-page")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cur = pages[0];
  const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) { /* silent */ } };

  // ---------- the arrow ----------
  const ME = ["M4 46 L7 25 C11 14 18 16 16 43 C18 21 27 14 27 27 L26 45", "M35 34 C45 34 51 28 46 21 C40 15 33 25 34 36 C35 47 45 47 52 40"];
  const TAIL = "M62 32 C86 14 114 24 104 44 C96 60 78 50 88 36 C104 16 140 40 143 82", HEAD = "M125 68 L143 86 L154 63";
  function arrow(fig) {
    const [x, y, side] = fig.dataset.me.split(" "), img = fig.querySelector("img, video"), flip = side === "r";
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 160 92"); s.setAttribute("class", "me-arrow"); s.setAttribute("aria-hidden", "true");
    const two = (d, c, t) => `<path class="u ${c}" pathLength="1" d="${d}"${t}/><path class="o ${c}" pathLength="1" d="${d}"${t}/>`;
    const m = flip ? ' transform="matrix(-1 0 0 1 160 0)"' : "", tx = flip ? ' transform="translate(106 0)"' : "";
    s.innerHTML = ME.map((d) => `<path class="u tx" d="${d}"${tx}/>`).join("") + ME.map((d) => `<path class="o tx" d="${d}"${tx}/>`).join("") + two(TAIL, "ln", m) + two(HEAD, "hd", m);
    const place = () => {                                           // the tip (143,86) lands on the point
      const w = s.clientWidth || parseFloat(getComputedStyle(s).width); if (!w || !img.offsetWidth) return;
      const k = w / 160, tip = flip ? 17 : 143;
      s.style.left = img.offsetLeft + img.offsetWidth * x / 100 - (tip - 80) * k + "px";
      s.style.top = img.offsetTop + img.offsetHeight * y / 100 - 88 * k + "px";
    };
    fig.append(s); new ResizeObserver(place).observe(fig);
    new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { place(); s.classList.add("go"); } else if (!e.target.offsetWidth) s.classList.remove("go");
    }), { threshold: .45 }).observe(img);
  }
  box.querySelectorAll("[data-me]").forEach(arrow);

  // clips play only while you can see them
  const vio = new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting && !still ? e.target.play().catch(() => {}) : e.target.pause())), { threshold: .3 });
  box.querySelectorAll("video").forEach((v) => vio.observe(v));

  // all the photos come in early (they are small), so a chapter never fills in piece by piece
  const imgs = [...box.querySelectorAll("img")];
  const warm = () => imgs.forEach((i) => { i.loading = "eager"; i.decoding = "async"; });
  const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting && e.boundingClientRect.width)) { warm(); near.disconnect(); } }, { rootMargin: "1500px 0px" });
  near.observe(box);

  // ---------- the chapters: one after another, the page scrolls as always ----------
  // The tab of the chapter on screen is lit, a read one gets a tick. A tab jumps to its chapter.
  // The way to the next page opens only when every chapter has been scrolled through.
  const KEY = "sc-seen", seen = new Set((() => { try { return JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) { return []; } })());
  const bar = box.querySelector(".sc-tabs"), about = box.closest("#about-me");
  const tick = () => tabs.forEach((t) => t.classList.toggle("seen", seen.has(t.dataset.page)));
  const mark = (p) => { if (seen.has(p.dataset.page)) return; seen.add(p.dataset.page); tick(); try { sessionStorage.setItem(KEY, JSON.stringify([...seen])); } catch (e) { /* private window */ } };
  let lastY = scrollY, raf = 0;
  function read() {
    raf = 0;
    const y = scrollY, step = y - lastY; lastY = y;
    if (!box.offsetWidth) return;                                    // another page is open
    const H = innerHeight, line = H * .5; let now = null;
    for (const p of pages) {
      const r = p.getBoundingClientRect();
      if (r.top <= line) now = p;
      if (step > 0 && step < H * 2 && r.bottom <= H && r.bottom + step > 0) mark(p);   // its end came by while scrolling, not in a jump
    }
    now = now || pages[0];
    if (now === cur) return;
    cur = now;
    tabs.forEach((t) => { const on = t.dataset.page === cur.dataset.page; if (on) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current"); if (on && bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: t.offsetLeft - (bar.clientWidth - t.offsetWidth) / 2, behavior: still ? "auto" : "smooth" }); });
  }
  const queue = () => { if (!raf) raf = requestAnimationFrame(read); };
  addEventListener("scroll", queue, { passive: true }); addEventListener("resize", queue, { passive: true }); addEventListener("worlds:show", () => { lastY = scrollY; queue(); });
  function jump(id) {
    const p = pages.find((q) => q.dataset.page === id); if (!p) return;
    sfx("page"); warm();
    const y = scrollY + p.getBoundingClientRect().top - bar.offsetHeight - 24;
    scrollTo({ top: y, behavior: "instant" }); lastY = scrollY; queue();
    if (!still) p.animate([{ opacity: 0, translate: "0 40px" }, { opacity: 1, translate: "0 0" }], { duration: 380, easing: "cubic-bezier(.2,.7,.3,1)" });
  }
  box.addEventListener("click", (e) => { const b = e.target.closest(".sc-tabs [data-page], .sc-go"); if (b) jump(b.dataset.page); });
  // the link to the next page: with a chapter still unread it takes you there first
  addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest("#about-me > .w-next"); if (!a || !about.contains(a)) return;
    const left = pages.find((p) => !seen.has(p.dataset.page)); if (!left) return;
    e.preventDefault(); e.stopImmediatePropagation(); jump(left.dataset.page);
    const t = tabs.find((q) => q.dataset.page === left.dataset.page);
    if (!still) t.animate([{ translate: "0 0" }, { translate: "0 -9px" }, { translate: "0 0" }, { translate: "0 -5px" }, { translate: "0 0" }], { duration: 620, delay: 250, easing: "ease-out" });
  }, true);
  tick(); queue();
})();
