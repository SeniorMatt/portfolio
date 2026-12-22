// Everything loads behind the loading screen, then the whole site is there at once: every picture on every page, the pictures
// inside the CSS, the transition covers, album covers, project pages, fonts and the 3D models. Only long videos stream later
// (their first frame is loaded). window.LOADALL = { p: 0..1, done }. The loading screen (motion.js) waits for it.
(() => {
  const L = (window.LOADALL = { p: 0, done: false, keep: new Map() });
  const root = document.documentElement, t0 = performance.now(), jobs = [];
  let n = 0, last = t0;
  try { new PerformanceObserver(() => { last = performance.now(); }).observe({ type: "resource" }); } catch (e) {}   // any file that arrives counts as progress
  const add = (pr) => jobs.push(Promise.resolve(pr).catch(() => {}).then(() => { n++; last = performance.now(); L.p = Math.max(L.p, Math.min(.99, n / Math.max(jobs.length, 60))); }));
  const image = (u) => {
    if (!u || u.startsWith("data:") || L.keep.has(u)) return;
    const i = new Image(); L.keep.set(u, i);              // held, so the browser keeps the file at hand
    add(new Promise((r) => { i.onload = i.onerror = r; i.src = u; }));
  };
  const abs = (u, base) => { try { return new URL(u, base || document.baseURI).href; } catch (e) { return ""; } };
  const until = (ok, ms) => new Promise((r) => { const s = performance.now(); (function t() { if (ok() || performance.now() - s > ms) r(); else setTimeout(t, 80); })(); });

  // pictures in the page. decoding=sync: a picture is painted together with what is around it, never as a blank first
  for (const i of document.images) { i.loading = "eager"; i.decoding = "sync"; add(i.complete ? 0 : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); })); }
  for (const v of document.querySelectorAll("video")) image(abs(v.dataset.poster || v.getAttribute("poster") || ""));
  // 3D models that are built later (guitar, Playdate) and the sounds: the files are here already when they are asked for
  const file = (u) => u && add(fetch(u).then((r) => r.arrayBuffer()));
  new Set([...document.querySelectorAll(".ps1[data-src]")].map((e) => e.dataset.src)).forEach(file);
  if (location.protocol !== "file:") ["down", "up", "hover", "wheel", "select", "back", "open", "close", "page"].forEach((s) => file("assets/audio/sfx/" + s + ".mp3"));
  image(abs("assets/img/icons/w95-folder.svg"));
  // pictures in the styles
  const rules = (list, base) => { for (const r of list) {
    if (r.cssRules && r.cssRules.length) rules(r.cssRules, base);
    if (r.style) for (const m of r.style.cssText.matchAll(/url\(["']?([^"')]+\.(?:webp|png|jpe?g|svg)[^"')]*)["']?\)/g)) image(abs(m[1], base));
  } };
  for (const s of document.styleSheets) try { rules(s.cssRules, s.href); } catch (e) {}
  addEventListener("DOMContentLoaded", () => {             // the other scripts have run by now
    for (const u of window.WORLDS?.covers || []) image(abs(u));
    if (window.CASES) add(window.CASES());
    if (document.fonts) { for (const f of document.fonts) add(f.load()); add(document.fonts.ready); }
    if (document.querySelector(".ps1[data-model]")) add(until(() => window.PS1 && window.PS1.warmed, 20000));
    if (document.querySelector(".fav-music")) add(until(() => window.DISCS || document.querySelector(".fav-music.flat"), 20000));
    // done when all is in. If the network stands still for 30 s (or 120 s in all) the site opens with what there is
    (function wait() {
      const now = performance.now();
      if ((n >= jobs.length && document.readyState === "complete") || now - last > 30000 || now - t0 > 120000) { L.p = 1; L.done = true; L.ms = Math.round(now - t0); L.files = n; dispatchEvent(new Event("loadall")); if (!document.querySelector(".mo-boot")) root.classList.remove("w-wait"); }
      else setTimeout(wait, 80);
    })();
  }, { once: true });
})();
