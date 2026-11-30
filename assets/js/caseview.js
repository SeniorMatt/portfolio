/* caseview.js: a game case opens right here instead of leaving the page.
   ps1.js calls CaseView.open(link, { rect, hide }) on the second click. A paper copy of the case
   (drawn at 1/3 size, shown with 3 px pixels like the 3D shelf) starts exactly where the 3D case is,
   flies to the middle and turns to its front, the cover swings open, the disc spins up and the
   project page grows out of the disc. "B Back" (or Esc, or the browser's back) plays it in reverse.
   Clicks on the plain card links (keyboard, no WebGL) open it too, from the middle of the screen. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const WRAP = { back: [0, 725], front: [810, 1536] };   // panels of a 1536-wide cover wrap (back | spine | front)
  const ASPECT = 726 / 1024;
  const T = RM ? { fly: 1, open: 1, disc: 1, close: 1 } : { fly: 620, open: 640, disc: 700, close: 420 };
  const EASE = "cubic-bezier(.2,.75,.25,1)", SWING = "cubic-bezier(.55,0,.2,1)";
  let cur = null, busy = false;

  const slugOf = (href) => (href.match(/projects\/([\w-]+)\.html/) || [])[1];
  const img = (url) => new Promise((res) => { if (!url) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = url; });
  const cnv = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h)); return c; };
  const anim = (el, kf, o) => el.animate(kf, { fill: "forwards", ...o }).finished.catch(() => {});

  // ---------- the paper case, drawn small and shown with chunky pixels ----------
  function panel(im, part, w, h, dim) {
    const c = cnv(w, h), g = c.getContext("2d");
    if (im) {
      const k = im.naturalWidth / 1536, [x0, x1] = WRAP[part];
      g.save(); g.translate(0, c.height); g.scale(1, -1);          // the wrap is stored upside down (flipY off)
      g.drawImage(im, x0 * k, 0, (x1 - x0) * k, im.naturalHeight, 0, 0, c.width, c.height);
      g.restore();
    } else { g.fillStyle = "#107c10"; g.fillRect(0, 0, c.width, c.height); }
    if (dim) { g.fillStyle = `rgba(4,24,8,${dim})`; g.fillRect(0, 0, c.width, c.height); }
    return c;
  }
  const disk = (g, x, y, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  function tray(w, h) {                       // the inside: green plastic, the hub that holds the disc
    const c = cnv(w, h), g = c.getContext("2d"), W = c.width, H = c.height;
    g.fillStyle = "#0c6a18"; g.fillRect(0, 0, W, H);
    g.fillStyle = "#095314"; g.fillRect(W * .05, H * .03, W * .9, H * .94);
    g.fillStyle = "#0e7a1c"; g.fillRect(0, 0, Math.max(1, W * .04), H);
    disk(g, W / 2, H / 2, W * .44, "#0a5e17");
    disk(g, W / 2, H / 2, W * .2, "#12922a");
    disk(g, W / 2, H / 2, W * .13, "#0a5e17");
    for (let i = 0; i < 8; i++) {           // hub teeth
      const a = i * Math.PI / 4; disk(g, W / 2 + Math.cos(a) * W * .095, H / 2 + Math.sin(a) * W * .095, Math.max(1, W * .022), "#1db436");
    }
    return c;
  }
  function inner(im, w, h) {                  // inside of the cover: the manual under clear plastic, two clips
    const c = cnv(w, h), g = c.getContext("2d"), W = c.width, H = c.height;
    g.fillStyle = "#0c6a18"; g.fillRect(0, 0, W, H);
    const m = panel(im, "front", W * .84, H * .9, .45);
    g.drawImage(m, W * .08, H * .05);
    g.fillStyle = "rgba(255,255,255,.1)"; g.fillRect(W * .08, H * .05, W * .84, H * .12);
    g.fillStyle = "#12922a"; g.fillRect(W * .9, H * .2, W * .07, H * .08); g.fillRect(W * .9, H * .72, W * .07, H * .08);
    return c;
  }
  function disc(im, d) {                      // the disc: the cover art printed on it, a silver rim, the clear middle
    const c = cnv(d, d), g = c.getContext("2d"), D = c.width, R = D / 2;
    g.save(); g.beginPath(); g.arc(R, R, R, 0, Math.PI * 2); g.clip();
    if (im) {
      const f = panel(im, "front", D * ASPECT * 1.3, D * 1.3);
      g.drawImage(f, (D - f.width) / 2, (D - f.height) / 2 + D * .08);
    } else { g.fillStyle = "#e9f7dc"; g.fillRect(0, 0, D, D); }
    g.restore();
    g.lineWidth = Math.max(1, D * .025); g.strokeStyle = "#d8dde2"; g.beginPath(); g.arc(R, R, R - g.lineWidth / 2, 0, Math.PI * 2); g.stroke();
    disk(g, R, R, R * .34, "#c3c9cf");
    disk(g, R, R, R * .27, "#9aa3ab");
    g.globalCompositeOperation = "destination-out"; disk(g, R, R, R * .14, "#000");
    return c;
  }

  // ---------- layout ----------
  function geo() {
    const vw = innerWidth, vh = innerHeight;
    const H = Math.min(vh * .74, (vw * .94) / 2 / ASPECT), W = H * ASPECT;
    return { vw, vh, W, H, cx: vw / 2, cy: vh / 2 };
  }

  // ---------- the page that grows out of the disc ----------
  const loaded = new Set([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href));
  async function fetchPage(href) {
    const url = new URL(href, document.baseURI);
    const html = await (await fetch(url)).text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const main = doc.querySelector("main");
    if (!main) throw new Error("no main");
    const waits = [];
    for (const l of doc.querySelectorAll('link[rel="stylesheet"]')) {
      const h = new URL(l.getAttribute("href"), url).href;
      if (loaded.has(h)) continue;
      loaded.add(h);
      const n = document.createElement("link"); n.rel = "stylesheet"; n.href = h; n.dataset.cv = "";
      waits.push(new Promise((r) => { n.onload = n.onerror = r; }));
      document.head.append(n);
    }
    for (const s of doc.querySelectorAll("script[src]")) {
      const h = new URL(s.getAttribute("src"), url).href;
      if (!/\/project\.js/.test(h) || document.querySelector(`script[src="${h}"]`)) continue;
      const n = document.createElement("script"); n.src = h;
      waits.push(new Promise((r) => { n.onload = n.onerror = r; }));
      document.body.append(n);
    }
    // every relative URL in the page now points at the right file from here
    for (const el of main.querySelectorAll("[src],[href],[poster],[srcset],[data-src],[data-cover]")) {
      for (const at of ["src", "href", "poster", "data-src", "data-cover"]) {
        const v = el.getAttribute(at);
        if (v && !/^(#|[a-z]+:)/i.test(v)) el.setAttribute(at, new URL(v, url).href);
      }
      const ss = el.getAttribute("srcset");
      if (ss) el.setAttribute("srcset", ss.split(",").map((p) => { const [u, d] = p.trim().split(/\s+/); return new URL(u, url).href + (d ? " " + d : ""); }).join(", "));
    }
    await Promise.all(waits);
    return { main, title: doc.title };
  }

  // ---------- open / close ----------
  async function open(a, opts = {}) {
    if (busy || cur) return;
    const href = a.getAttribute("href"), slug = slugOf(href || "");
    if (!slug) { location.href = href; return; }
    busy = true;
    const G = geo(), r0 = opts.rect ? opts.rect() : null;
    const pageP = fetchPage(href).catch(() => null);
    const im = await img(a.dataset.cover && new URL(a.dataset.cover, document.baseURI).href);

    const root = document.createElement("div");
    root.className = "cv"; root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true");
    root.setAttribute("aria-label", a.querySelector(".card-title")?.textContent.trim() || slug);
    const w3 = G.W / 3, h3 = G.H / 3, d = G.W * .86;
    root.innerHTML = `<div class="cv-dim"></div>
      <div class="cv-shift" style="left:${G.cx - G.W / 2}px;top:${G.cy - G.H / 2}px;width:${G.W}px;height:${G.H}px">
        <div class="cv-case"><div class="cv-tray"></div><div class="cv-back"></div><div class="cv-door"><div class="cv-front"></div><div class="cv-inner"></div></div></div>
      </div>
      <div class="cv-page" tabindex="-1"><div class="cv-bar"><button type="button" class="cv-close"><i>B</i>Back</button></div><div class="cv-body"></div></div>`;
    const $ = (s) => root.querySelector(s);
    $(".cv-tray").append(tray(w3, h3));
    const dc = disc(im, d / 3); dc.className = "cv-disc"; $(".cv-tray").append(dc);
    $(".cv-back").append(panel(im, "back", w3, h3));
    $(".cv-front").append(panel(im, "front", w3, h3));
    $(".cv-inner").append(inner(im, w3, h3));
    document.body.append(root);
    for (const el of document.body.children) if (el !== root && !el.inert) { el.inert = true; el.dataset.cvInert = ""; }
    document.documentElement.classList.add("cv-lock");
    if (opts.hide) opts.hide(true);
    cur = { a, opts, root, slug, G, r0, from: slug };
    if (!history.state || history.state.cv !== slug) history.pushState({ cv: slug }, "", "#" + slug);

    // 1. fly from the 3D case to the middle, turning from its back to its front
    const caseEl = $(".cv-case"), shift = $(".cv-shift");
    anim($(".cv-dim"), [{ opacity: 0 }, { opacity: 1 }], { duration: T.fly, easing: "linear" });
    const start = r0
      ? `translate(${r0.left + r0.width / 2 - G.cx}px, ${r0.top + r0.height / 2 - G.cy}px) scale(${r0.height / G.H}) rotateY(180deg)`
      : `translateY(${G.vh * .2}px) scale(.6) rotateY(180deg)`;
    await anim(caseEl, [{ transform: start }, { transform: "none" }], { duration: T.fly, easing: EASE });
    // 2. the cover swings open on its spine; the open case slides so both halves sit in the middle
    anim(shift, [{ transform: "none" }, { transform: `translateX(${G.W / 2}px)` }], { duration: T.open, easing: SWING });
    await anim($(".cv-door"), [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-178deg)" }], { duration: T.open, easing: SWING });
    // 3. the disc lifts and spins up while the page grows out of it
    const page = await pageP;
    if (!page) { location.href = href; return; }
    fill(page);
    const dx = G.cx + G.W, dy = G.cy;
    const far = Math.hypot(Math.max(dx, G.vw - dx), Math.max(dy, G.vh - dy));
    anim(dc, [{ transform: "rotate(0deg) scale(1)" }, { transform: "rotate(540deg) scale(1.08)" }], { duration: T.disc, easing: "cubic-bezier(.4,0,.2,1)" });
    const pg = $(".cv-page");
    pg.style.visibility = "visible";
    await anim(pg, [{ clipPath: `circle(${d / 2}px at ${dx}px ${dy}px)` }, { clipPath: `circle(${far}px at ${dx}px ${dy}px)` }], { duration: T.disc, easing: "cubic-bezier(.6,0,.3,1)" });
    pg.getAnimations().forEach((x) => x.cancel()); pg.style.clipPath = "none";
    root.classList.add("cv-on");
    $(".cv-close").focus({ preventScroll: true });
    busy = false;
  }

  function fill(page) {
    const body = cur.root.querySelector(".cv-body");
    if (cur.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(cur.main); } catch (e) {}
    body.replaceChildren(page.main);
    cur.main = page.main;
    cur.root.querySelector(".cv-page").scrollTop = 0;
    if (window.ProjectPage?.mount) try { window.ProjectPage.mount(page.main); } catch (e) {}
  }

  async function close() {
    if (!cur || busy) return;
    busy = true;
    const { root, opts, G } = cur, $ = (s) => root.querySelector(s);
    root.classList.remove("cv-on");
    for (const v of root.querySelectorAll("video, audio")) v.pause();
    const pg = $(".cv-page"), dc = $(".cv-disc");
    const dx = G.cx + G.W, dy = G.cy, d = G.W * .86;
    const same = cur.slug === cur.from && opts.rect;
    if (!RM) {
      await anim(pg, [{ clipPath: `circle(${Math.hypot(G.vw, G.vh)}px at ${dx}px ${dy}px)` }, { clipPath: `circle(${d / 2}px at ${dx}px ${dy}px)` }], { duration: T.close, easing: "cubic-bezier(.5,0,.6,1)" });
      pg.style.visibility = "hidden";
      dc.getAnimations().forEach((x) => x.cancel());
      anim($(".cv-shift"), [{ transform: `translateX(${G.W / 2}px)` }, { transform: "none" }], { duration: T.open * .8, easing: SWING });
      await anim($(".cv-door"), [{ transform: "rotateY(-178deg)" }, { transform: "rotateY(0deg)" }], { duration: T.open * .8, easing: SWING });
      const r = same ? opts.rect() : null;
      const end = r
        ? `translate(${r.left + r.width / 2 - G.cx}px, ${r.top + r.height / 2 - G.cy}px) scale(${r.height / G.H}) rotateY(180deg)`
        : `translateY(${G.vh * .2}px) scale(.6) rotateY(180deg)`;
      anim($(".cv-dim"), [{ opacity: 1 }, { opacity: 0 }], { duration: T.fly, easing: "linear" });
      const caseAnim = anim($(".cv-case"), [{ transform: "none" }, { transform: end }], { duration: T.fly, easing: "cubic-bezier(.5,0,.75,.3)" });
      if (!r) anim($(".cv-case"), [{ opacity: 1 }, { opacity: 0 }], { duration: T.fly, easing: "linear" });
      await caseAnim;
    }
    if (opts.hide) opts.hide(false);
    if (cur.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(cur.main); } catch (e) {}
    for (const el of document.querySelectorAll("[data-cv-inert]")) { el.inert = false; delete el.dataset.cvInert; }
    document.documentElement.classList.remove("cv-lock");
    root.remove();
    const a = cur.a; cur = null; busy = false;
    if (!opts.rect) a.focus?.({ preventScroll: true });
  }

  // B Back / Esc go through history, so the browser's back button does the same thing
  const back = () => { if (history.state && history.state.cv) history.back(); else close(); };
  addEventListener("popstate", () => { if (cur && !(history.state && history.state.cv)) close(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && cur && !busy) { e.preventDefault(); back(); } });

  document.addEventListener("click", async (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (cur) {
      if (e.target.closest(".cv-close")) { back(); return; }
      const l = e.target.closest(".cv-body a[href]");
      if (!l) return;
      const u = new URL(l.href);
      if (u.origin !== location.origin) return;
      const s = slugOf(u.pathname);
      if (s) {                                  // "Next: …" swaps the page in place
        e.preventDefault();
        const page = await fetchPage(u.href).catch(() => null);
        if (!page) { location.href = u.href; return; }
        const pg = cur.root.querySelector(".cv-page");
        fill(page); cur.slug = s; history.replaceState({ cv: s }, "", "#" + s);
        if (!RM) pg.animate([{ clipPath: "inset(0 0 0 100%)" }, { clipPath: "inset(0)" }], { duration: 420, easing: "cubic-bezier(.6,0,.3,1)" });
      } else if (/index\.html$|\/$/.test(u.pathname)) {   // "All work" and the header links
        e.preventDefault();
        const hash = u.hash;
        back();
        if (hash && hash !== "#work") setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 50);
      }
      return;
    }
    const a = e.target.closest(".shelf .cards a[href]");
    if (a && slugOf(a.getAttribute("href"))) { e.preventDefault(); open(a); }
  });

  // a link to #bit-it opens that case straight away
  const deep = () => {
    const s = location.hash.slice(1);
    const a = s && document.querySelector(`.shelf .cards a[href$="projects/${CSS.escape(s)}.html"]`);
    if (a) { history.replaceState(null, "", location.pathname + location.search); open(a); }
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", deep); else deep();

  window.CaseView = { open, close };
})();
