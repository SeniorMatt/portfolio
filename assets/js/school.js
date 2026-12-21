// school.js - the school part of About me: four chapters of photos, one at a time.
// The tabs, the link at the end of a chapter or a sideways swipe turn the page (a small turn, nothing more).
// Also draws the "me" arrow on every photo that has data-me="x y side" (see index.html).
(() => {
  const box = document.querySelector(".sc");
  if (!box) return;
  const tabs = [...box.querySelectorAll(".sc-tabs [data-page]")], pages = [...box.querySelectorAll(".sc-page")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let cur = pages.find((p) => !p.hidden), busy = false;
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
  box.querySelectorAll("video").forEach((v) => { v.preload = "metadata"; vio.observe(v); });

  // all the photos come in early (they are small), so a chapter never fills in piece by piece
  const imgs = [...box.querySelectorAll("img")];
  const warm = () => imgs.forEach((i) => { i.loading = "eager"; i.decoding = "async"; });
  const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting && e.boundingClientRect.width)) { warm(); near.disconnect(); } }, { rootMargin: "1500px 0px" });
  near.observe(box);
  const ready = (pg) => Promise.race([
    Promise.all([...pg.querySelectorAll("img")].map((i) => (i.complete ? null : i.decode().catch(() => {})))),
    new Promise((r) => setTimeout(r, 1200)),
  ]);

  // ---------- turning the page ----------
  async function show(id) {
    const next = pages.find((p) => p.dataset.page === id);
    if (!next || next === cur || busy) return;
    busy = true; sfx("page"); warm();
    const loaded = ready(next);
    const dir = pages.indexOf(next) > pages.indexOf(cur) ? 1 : -1;
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.page === id)));
    if (!still) await cur.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: `perspective(1400px) rotateY(${-6 * dir}deg) translateX(${-24 * dir}px)` }], { duration: 180, easing: "ease-in" }).finished;
    await loaded;
    cur.hidden = true; next.hidden = false; cur = next;
    const top = box.getBoundingClientRect().top;
    if (top < 0) scrollTo({ top: scrollY + top - 16, behavior: "instant" });
    if (!still) await next.animate([{ opacity: 0, transform: `perspective(1400px) rotateY(${6 * dir}deg) translateX(${24 * dir}px)` }, { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.7,.3,1)" }).finished;
    busy = false;
    dispatchEvent(new Event("resize"));                             // the arrows and anything lazy measure again
  }
  box.addEventListener("click", (e) => { const b = e.target.closest(".sc-tabs [data-page], .sc-next, .sc-go"); if (b) show(b.dataset.page); });
  box.querySelector(".sc-tabs").addEventListener("keydown", (e) => {
    const i = tabs.indexOf(document.activeElement); if (i < 0 || !/^Arrow(Left|Right)$/.test(e.key)) return;
    const t = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; t.focus(); show(t.dataset.page); e.preventDefault();
  });
  // a clear sideways swipe on a phone turns the page too
  let sx = 0, sy = 0;
  box.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  box.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    const i = pages.indexOf(cur) + (dx < 0 ? 1 : -1);
    if (i >= 0 && i < pages.length) show(pages[i].dataset.page);
  }, { passive: true });
})();
