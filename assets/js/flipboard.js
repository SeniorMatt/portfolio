// flipboard.js - the school board in About me. Press a photo: the camera goes to it, the whole board turns over
// and its page is on the back. Turn it back with the button, Esc, the browser's Back or a swipe to the right.
// Also draws the "me" arrow on every photo that has data-me="x y side" (see index.html).
(() => {
  const wrap = document.querySelector(".fb-wrap"), over = document.querySelector(".fb-over");
  if (!wrap || !over) return;
  const board = wrap.querySelector(".fb-board"), back = over.querySelector(".fb-back"), pages = [...over.querySelectorAll(".fb-page")];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  let open = null, busy = false, from = null, ghost = null;
  document.body.append(over);                                       // out of the section: no transform of a parent can catch it

  const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) { /* silent */ } };
  const pause = (on) => dispatchEvent(new CustomEvent("cv:pause", { detail: on }));   // the 3D and particles rest while the page covers them
  const run = (el, frames, ms, easing) => el.animate(frames, { duration: still ? 1 : ms, easing: easing || "linear", fill: "both" }).finished;

  // the date stamp in the corner, like an old camera prints it
  document.querySelectorAll(".fb-wrap [data-when], .fb-over [data-when]").forEach((f) => {
    const s = document.createElement("span"); s.className = "when"; s.textContent = f.dataset.when; s.setAttribute("aria-hidden", "true");
    f.append(s);
  });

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
      const w = s.getBoundingClientRect().width ? s.clientWidth || parseFloat(getComputedStyle(s).width) : 0; if (!w) return;
      const k = w / 160, tip = flip ? 17 : 143;
      s.style.left = img.offsetLeft + img.offsetWidth * x / 100 - (tip - 80) * k + "px";
      s.style.top = img.offsetTop + img.offsetHeight * y / 100 - 88 * k + "px";
    };
    fig.append(s); new ResizeObserver(place).observe(fig);
    new IntersectionObserver((es, io) => es.forEach((e) => { if (e.isIntersecting) { place(); s.classList.add("go"); io.disconnect(); } }), { threshold: .45 }).observe(img);
  }
  document.querySelectorAll(".fb-wrap [data-me], .fb-over [data-me]").forEach(arrow);

  // the clips load once the board is near, so a back page never turns round with an empty frame
  new IntersectionObserver((es, io) => { if (es.some((e) => e.isIntersecting)) { over.querySelectorAll("video").forEach((v) => { v.preload = "auto"; }); io.disconnect(); } }, { rootMargin: "300px" }).observe(board);

  // ---------- turning ----------
  function show(id) {
    pages.forEach((p) => { p.hidden = p.dataset.page !== id; });
    back.dataset.page = id; back.scrollTop = 0;
    back.querySelectorAll("video").forEach((v) => (v.closest(".fb-page").hidden || still ? v.pause() : v.play().catch(() => {})));
  }
  // where the board has to go so that the pressed photo is in the middle and the board is as tall as the screen
  function aim() {
    const r = board.getBoundingClientRect(), p = from.getBoundingClientRect(), s = Math.min(2.4, Math.max(innerHeight / r.height, 1.15));
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return { r, s, dx: innerWidth / 2 - cx, dy: innerHeight / 2 - cy, px: (cx - p.left - p.width / 2) * .5, py: (cy - p.top - p.height / 2) * .5 };
  }
  function copy(r) {
    ghost = board.cloneNode(true); ghost.querySelectorAll("button").forEach((b) => { b.tabIndex = -1; });
    ghost.querySelectorAll("img").forEach((i) => { i.loading = "eager"; i.decoding = "sync"; });
    Object.assign(ghost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    over.prepend(ghost);
  }
  const lock = (on) => { root.classList.toggle("fb-on", on); const g = innerWidth - root.clientWidth; root.style.overflow = on ? "hidden" : ""; document.body.style.paddingRight = on && g ? g + "px" : ""; };

  async function turn(id, btn) {
    if (busy || open) return; busy = true; from = btn;
    const a = aim();
    over.hidden = false; copy(a.r); board.style.visibility = "hidden"; lock(true); show(id); pause(true);
    requestAnimationFrame(() => over.classList.add("dim"));
    sfx("page");
    await run(ghost, [
      { transform: "none", easing: "cubic-bezier(.3,0,.5,1)" },
      { transform: `translate(${a.dx * .55 + a.px}px, ${a.dy * .55 + a.py}px) scale(${1 + (a.s - 1) * .6}) rotateY(9deg)`, offset: .48, easing: "cubic-bezier(.6,0,.9,.6)" },
      { transform: `translate(${a.dx}px, ${a.dy}px) scale(${a.s}) rotateY(-90deg)`, filter: "brightness(.55)" }], 640);
    ghost.remove(); ghost = null; back.classList.add("on");
    const an = run(back, [
      { transform: "rotateY(90deg)", filter: "brightness(.6)", easing: "cubic-bezier(.15,.6,.35,1)" },
      { transform: "rotateY(-9deg)", filter: "none", offset: .55, easing: "ease-in-out" },
      { transform: "rotateY(3.2deg)", offset: .78, easing: "ease-in-out" },
      { transform: "none" }], 820);
    await an; back.getAnimations().forEach((x) => x.cancel());      // no transform left on the page: text stays sharp
    open = id; busy = false; back.focus({ preventScroll: true });
    if (!history.state || history.state.fb !== id) history.pushState({ fb: id }, "");
  }
  async function unturn() {
    if (busy || !open) return; busy = true; open = null;
    sfx("page"); back.querySelectorAll("video").forEach((v) => v.pause());
    const a = aim();
    await run(back, [{ transform: "none", easing: "cubic-bezier(.6,0,.9,.6)" }, { transform: "rotateY(90deg)", filter: "brightness(.6)" }], 330);
    back.classList.remove("on"); back.getAnimations().forEach((x) => x.cancel());
    copy(a.r); over.classList.remove("dim");
    await run(ghost, [
      { transform: `translate(${a.dx}px, ${a.dy}px) scale(${a.s}) rotateY(-90deg)`, filter: "brightness(.55)", easing: "cubic-bezier(.15,.6,.35,1)" },
      { transform: "rotateY(8deg)", filter: "none", offset: .62, easing: "ease-in-out" },
      { transform: "rotateY(-2.5deg)", offset: .82, easing: "ease-in-out" },
      { transform: "none" }], 900);
    board.style.visibility = ""; ghost.remove(); ghost = null; over.hidden = true; lock(false); pause(false);
    from.focus({ preventScroll: true }); busy = false;
  }
  const leave = () => { if (busy || !open) return; if (history.state && history.state.fb) history.back(); else unturn(); };

  wrap.addEventListener("click", (e) => { const b = e.target.closest(".fb-pic"); if (b) turn(b.dataset.page, b); });
  over.querySelector(".fb-turn").addEventListener("click", leave);
  over.addEventListener("click", (e) => {                           // a link from one back to another: a quick full spin
    const b = e.target.closest(".fb-go"); if (!b || busy) return;
    busy = true; sfx("page");
    run(back, [{ transform: "none", easing: "cubic-bezier(.6,0,.9,.6)" }, { transform: "rotateY(90deg)" }], 300).then(() => {
      show(b.dataset.page); open = b.dataset.page; from = wrap.querySelector(`.fb-pic[data-page="${open}"]`);
      return run(back, [{ transform: "rotateY(-90deg)", easing: "cubic-bezier(.15,.6,.35,1)" }, { transform: "rotateY(7deg)", offset: .65, easing: "ease-in-out" }, { transform: "none" }], 640);
    }).then(() => { back.getAnimations().forEach((x) => x.cancel()); busy = false; });
  });
  addEventListener("popstate", () => { if (open) unturn(); });
  addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); leave(); }
    if (e.key === "Tab") {                                          // keep the focus on the page that is open
      const f = [...back.querySelectorAll("button")].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement);
      if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    }
  });
  let sx = 0, sy = 0;
  back.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  back.addEventListener("touchend", (e) => { const t = e.changedTouches[0], dx = t.clientX - sx; if (dx > 80 && Math.abs(t.clientY - sy) < dx * .5) leave(); }, { passive: true });
  window.FLIP = { turn: (id) => turn(id, wrap.querySelector(`.fb-pic[data-page="${id}"]`)), back: leave, get open() { return open; }, get busy() { return busy; } };   // tests
})();
