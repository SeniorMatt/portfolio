// ~/matthew/path: first visit = a modal Win95 file-copy dialog (folders, paper sheets flying in an arc at 12 fps,
// block bar, "Estimated time left") over a dimmed page that does not scroll; it ends only with the "All done!" OK,
// then the window settles back into the page showing a small Linux-style file listing. Once per visit.
// The title-bar buttons are real buttons with little jokes: X = error + reinstall (in place), _ = collapse into a task
// button, box = "not enough memory". Reduced motion / ?shot / no JS: no modal, the listing straight away (jokes still work, instantly).
(function () {
  "use strict";
  const win = document.querySelector(".ab-path");
  if (!win) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const still = reduce || /[?&]shot\b/.test(location.search);
  const canAnim = !still && "animate" in win;
  const KEY = "pathInstalled";
  let played = false;
  try { played = sessionStorage.getItem(KEY) === "1"; } catch (e) {}
  const auto = canAnim && !played && "IntersectionObserver" in window;

  const $ = (s, el = win) => el.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) {} };
  const here = document.currentScript ? document.currentScript.src : location.href;
  const IMG = (n) => new URL("../img/icons/" + n, here).href;
  const BLOCKS = 24, TOTAL = 3600, STEP = 1000 / 12;
  const pop = (el, kf, o) => {
    if (!canAnim) return Promise.resolve();
    return window.stopMo ? window.stopMo(el, kf, o).done : el.animate(kf, { duration: o.duration, easing: "steps(4, jump-end)" }).finished.catch(() => {});
  };
  const POP = [{ opacity: 0, scale: "0.55 0.2", offset: 0 }, { opacity: 1, scale: "1.04 0.9", offset: 0.5 }, { opacity: 1, scale: "1 1", offset: 1 }];
  const POPD = { duration: 420, easing: "steps(5, jump-end)" };
  const statusL = $(".w95-status span");
  const FINAL_STATUS = statusL ? statusL.textContent : "";
  let busy = false, minned = false, panel = null, P = {}, slot = null, ovl = null, cur = null;

  // ---------- the copy dialog (replaces the listing while it plays)
  const files = [
    ["Godot_v4_mono_linux.x86_64.zip", 0.0], ["Godot_v4_mono_linux.x86_64.zip", 0.18], ["Godot_v4_mono_linux.x86_64.zip", 0.34],
    ["GodotSharp/Api/Release/GodotSharp.dll", 0.5], ["GodotSharp/Tools/GodotTools.dll", 0.56],
    ["dotnet-sdk/Microsoft.NET.Sdk.dll", 0.62], ["Godot.SourceGenerators.dll", 0.7],
    ["export_templates/linux_release.x86_64", 0.78], ["godot-mono (link in ~/bin)", 0.88], ["notes.txt", 0.95],
  ];
  const phaseAt = (p) => (p < 0.5 ? "Downloading Godot 4 .NET…" : p < 0.62 ? "Unpacking…" : p < 0.95 ? "Installing C#…" : "Almost there…");
  function buildPanel() {
    panel = document.createElement("div");
    panel.className = "w95-field inst";
    panel.innerHTML =
      '<p class="inst-big" aria-hidden="true">WAIT!!!</p>' +
      '<div class="cp-row" aria-hidden="true"><div class="cp-fold"><img alt="" src="' + IMG("w95-folder.svg") + '"><span>Downloads</span></div>' +
      '<div class="cp-lane">' + '<i class="cp-sheet"></i>'.repeat(4) + '</div>' +
      '<div class="cp-fold"><img alt="" src="' + IMG("w95-folder.svg") + '"><span>~/matthew/path</span></div></div>' +
      '<p class="inst-now" role="status" aria-live="polite">Preparing to copy…</p><p class="inst-from">&nbsp;</p>' +
      '<div class="inst-bar" role="progressbar" aria-label="Setup progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' + "<i></i>".repeat(BLOCKS) + "</div>" +
      '<p class="inst-meta"><span class="inst-eta">Estimated time left: calculating…</span><span class="inst-pct">0%</span></p>';
    P = { now: $(".inst-now", panel), bar: $(".inst-bar", panel), file: $(".inst-from", panel), pct: $(".inst-pct", panel), eta: $(".inst-eta", panel), lane: $(".cp-lane", panel) };
    P.blocks = [...P.bar.children];
  }
  function paint(p) {
    const n = Math.min(BLOCKS, Math.floor(p * BLOCKS));
    P.blocks.forEach((b, i) => b.classList.toggle("on", i < n));
    const v = Math.min(100, Math.round(p * 100));
    P.pct.textContent = p < 0.5 ? (p * 124).toFixed(1) + " of 62.0 MB" : v + "%";
    P.bar.setAttribute("aria-valuenow", v);
    P.now.textContent = phaseAt(p);
    let f = files[0][0];
    for (const [name, at] of files) if (p >= at) f = name;
    if (P.file.textContent !== f) { P.file.textContent = f; sfx("tick"); }
  }
  function eta(p, t) {   // jumps around on purpose
    let s;
    if (p >= 0.96) s = "1 second";
    else if (t < 600) s = "calculating…";
    else if (Math.random() < 0.14) s = "2 minutes 10 seconds";
    else s = Math.max(2, Math.round((1 - p) * 16 + Math.random() * 7 - 3)) + " seconds";
    P.eta.textContent = "Estimated time left: " + s;
  }
  function sheets() {   // paper flying in an arc from Downloads to ~/matthew/path, 12 fps, no tweening
    if (!canAnim) return () => {};
    const els = [...P.lane.children]; let k = 0;
    const draw = () => {
      const W = Math.max(0, P.lane.clientWidth - 26);
      els.forEach((e, i) => {
        const f = ((k + i * 3) % 12) / 11;
        const x = Math.round((f * W) / 2) * 2, y = -Math.round((Math.sin(Math.PI * f) * 50) / 2) * 2, r = Math.round(((f - 0.5) * 60) / 15) * 15;
        e.style.transform = "translate(" + x + "px," + y + "px) rotate(" + r + "deg)";
        e.style.opacity = f < 0.05 || f > 0.96 ? "0" : "1";
      });
    };
    draw();
    const id = setInterval(() => { k++; draw(); }, STEP);
    return () => clearInterval(id);
  }
  function showPanel() {
    if (!panel) buildPanel();
    if (!panel.isConnected) $(".files", win).after(panel);
    win.classList.add("inst-on");
    if (statusL) statusL.textContent = "Copying 1 file(s)…";
    paint(0); P.eta.textContent = "Estimated time left: calculating…"; P.bar.classList.remove("blink");
  }
  function showListing() {
    if (panel) panel.remove();
    win.classList.remove("inst-on", "inst-wait");
    if (statusL) statusL.textContent = FINAL_STATUS;
  }

  // ---------- dialogs inside the window; focus stays in them, Esc closes (when allowed), focus goes back
  function msg(o) {
    return new Promise((res) => {
      const d = document.createElement("div");
      d.className = "inst-dlg"; d.setAttribute("role", "alertdialog"); d.setAttribute("aria-modal", "true");
      d.setAttribute("aria-labelledby", "inst-t"); d.setAttribute("aria-describedby", "inst-d");
      d.innerHTML = '<div class="w95-title"><span id="inst-t">' + o.title + '</span></div>' +
        '<div class="inst-body"><img alt="" src="' + o.icon + '"><p id="inst-d">' + o.text + '</p></div>' +
        '<div class="inst-ok-row">' + o.buttons.map((b) => '<button type="button" class="inst-ok" data-v="' + b[1] + '">' + b[0] + '</button>').join("") + '</div>';
      const others = [...win.children].filter((c) => c !== d);
      others.forEach((c) => { c.inert = true; });
      win.append(d);
      const close = (v) => {
        if (!cur || cur.d !== d) return;
        cur = null; d.remove();
        others.forEach((c) => { c.inert = false; });
        if (o.back && o.back.isConnected) o.back.focus({ preventScroll: true });
        res(v);
      };
      cur = { d, esc: o.esc === undefined ? null : o.esc, close };
      d.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => close(b.dataset.v)));
      pop(d, [{ opacity: 0, scale: "0.6 0.3", offset: 0 }, { opacity: 1, scale: "1.05 0.95", offset: 0.6 }, { opacity: 1, scale: "1 1", offset: 1 }], { duration: 300, easing: "steps(3, jump-end)" });
      d.querySelectorAll("button")[o.def || 0].focus({ preventScroll: true });
    });
  }
  const BOX = { title: "~/matthew/path", icon: IMG("w95-error.svg") };

  // ---------- the modal: dark page, no scrolling at all, exact restore
  const lk = { on: false, y: 0, ov: "", pr: "" };
  const stopEv = (e) => { if (e.cancelable) e.preventDefault(); };
  function lockScroll() {
    const de = document.documentElement, sb = innerWidth - de.clientWidth;
    lk.y = scrollY; lk.ov = de.style.overflow; lk.pr = de.style.paddingRight; lk.on = true;
    de.style.overflow = "hidden"; if (sb > 0) de.style.paddingRight = sb + "px";
    addEventListener("wheel", stopEv, { passive: false }); addEventListener("touchmove", stopEv, { passive: false });
  }
  function unlockScroll() {
    if (!lk.on) return;
    const de = document.documentElement;
    lk.on = false; de.style.overflow = lk.ov; de.style.paddingRight = lk.pr;
    removeEventListener("wheel", stopEv); removeEventListener("touchmove", stopEv);
    if (Math.abs(scrollY - lk.y) > 0.5) scrollTo({ top: lk.y, behavior: "instant" });
  }
  const KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "End", "Home"]);
  addEventListener("keydown", (e) => {
    if (e.key === "Tab" && (cur || lk.on)) {   // focus stays inside the dialog
      e.preventDefault();
      const bs = cur ? [...cur.d.querySelectorAll("button")] : [];
      if (!bs.length) { win.focus({ preventScroll: true }); return; }
      const i = bs.indexOf(document.activeElement);
      bs[(i + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus({ preventScroll: true });
      return;
    }
    if (e.key === "Escape" && (cur || lk.on)) { e.preventDefault(); if (cur && cur.esc !== null) cur.close(cur.esc); return; }
    if (lk.on && KEYS.has(e.key) && !(e.key === " " && e.target && e.target.tagName === "BUTTON")) stopEv(e);
  }, true);

  function makeSlot(r, cls) {
    const s = document.createElement("div"), cs = getComputedStyle(win);
    s.className = "ab-path-slot " + (cls || "");
    s.style.cssText = "height:" + r.height + "px;margin:" + cs.marginTop + " auto 0;max-width:" + r.width + "px;";
    return s;
  }
  async function enterModal() {
    const r = win.getBoundingClientRect();
    slot = makeSlot(r); win.before(slot);
    // parallax/drag put `translate` on ancestors, which would pin a fixed window to them instead of the screen:
    // lift the window into <body> for the modal and put it back in its slot after
    win.style.translate = ""; document.body.append(win);
    ovl = document.createElement("div"); ovl.className = "inst-ovl"; document.body.append(ovl);
    lockScroll();
    win.classList.add("inst-modal"); win.classList.remove("inst-wait");
    win.setAttribute("role", "dialog"); win.setAttribute("aria-modal", "true"); win.setAttribute("aria-label", "Setup");
    win.tabIndex = -1; win.style.outline = "0";
    $(".w95-title", win).querySelectorAll("button").forEach((b) => (b.inert = true));   // the bar still drags the window
    win.focus({ preventScroll: true });
    pop(ovl, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "steps(4, jump-end)" });
    await pop(win, POP, POPD);
  }
  async function leaveModal() {
    const from = win.getBoundingClientRect();
    win.classList.remove("inst-modal");
    ["role", "aria-modal", "aria-label", "tabindex"].forEach((a) => win.removeAttribute(a));
    win.style.outline = ""; $(".w95-title", win).querySelectorAll("button").forEach((b) => (b.inert = false));
    if (slot) { slot.before(win); slot.remove(); } slot = null;
    $(".w95-title", win).dispatchEvent(new MouseEvent("dblclick"));   // dragged during the copy: back to its own place
    unlockScroll();
    const to = win.getBoundingClientRect(), o = ovl; ovl = null;
    if (canAnim) {   // settle back into place, in held frames
      win.style.transformOrigin = "0 0";
      if (o) pop(o, [{ opacity: 1 }, { opacity: 0 }], { duration: 400, easing: "steps(5, jump-end)" }).then(() => o.remove());
      await pop(win, [{ translate: (from.left - to.left) + "px " + (from.top - to.top) + "px", scale: (from.width / to.width) + " " + (from.height / to.height) },
        { translate: "0 0", scale: "1 1" }], { duration: 420, easing: "steps(5, jump-end)" });
      win.style.transformOrigin = "";
    }
    if (o) o.remove();
  }
  function abort() {   // something went wrong: leave the page in its normal final state
    try { cur = null; win.querySelectorAll(".inst-dlg").forEach((d) => d.remove()); [...win.children].forEach((c) => { c.inert = false; }); } catch (e) {}
    win.classList.remove("inst-modal"); ["role", "aria-modal", "aria-label", "tabindex"].forEach((a) => win.removeAttribute(a));
    if (slot) { if (win.parentElement === document.body) slot.before(win); slot.remove(); } slot = null; if (ovl) ovl.remove(); ovl = null;
    unlockScroll(); showListing(); busy = false;
  }

  // ---------- the install itself (modal = first visit; otherwise the same thing replays in place)
  async function install(modal, back) {
    busy = true;
    const prev = document.activeElement;
    showPanel();
    if (modal) await enterModal(); else { win.classList.remove("inst-wait"); await pop(win, POP, POPD); }
    const stopSheets = sheets();
    if (canAnim) {
      let p = 0, t = 0;
      while (t < TOTAL) {   // uneven, with a couple of stalls like a real copy
        await wait(STEP); t += STEP;
        const base = t / TOTAL, stall = (t > 900 && t < 1250) || (t > 2300 && t < 2550);
        p = Math.max(p, stall ? p : Math.min(1, base + Math.sin(t / 230) * 0.03));
        paint(Math.min(p, 0.99));
        if (Math.round(t / STEP) % 6 === 0) eta(p, t);
      }
    }
    stopSheets();
    paint(1); P.now.textContent = "Copy complete."; P.eta.textContent = "Estimated time left: 0 seconds";
    sfx("setup");
    if (canAnim) {   // the finish: the bar blinks, the icon stamps, little squares fly out
      for (let i = 0; i < 4; i++) { P.bar.classList.toggle("blink"); await wait(STEP * 1.5); }
      P.bar.classList.remove("blink");
      const colors = ["#000080", "#008080", "#ffff00", "#ff0000", "#ffffff", "#c0c0c0"];
      for (let i = 0; i < 22; i++) {
        const b = document.createElement("i"); b.className = "inst-bit"; b.style.background = colors[i % colors.length];
        b.style.boxShadow = "inset -2px -2px #0006";
        panel.append(b);
        const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, d = 90 + Math.random() * Math.min(240, panel.clientWidth / 2 - 30);
        const dx = Math.round(Math.cos(a) * d * 1.3), dy = Math.round(Math.sin(a) * d * 0.6);
        pop(b, [{ translate: "0 0", opacity: 1, offset: 0 }, { translate: dx + "px " + dy + "px", opacity: 1, offset: 0.7 }, { translate: dx + "px " + (dy + 40) + "px", opacity: 0, offset: 1 }], { duration: 700, easing: "steps(8, jump-end)" }).then(() => b.remove());
      }
      await wait(350);
    }
    await msg({ title: "Setup", icon: IMG("godot.png"), text: "<b>All done!</b><br>Godot 4 .NET and C# are installed.", buttons: [["OK", "ok"]], esc: modal ? null : "ok", back: modal ? null : back });
    if (modal) await leaveModal();
    showListing();
    if (modal && prev && prev !== document.body && prev.isConnected) prev.focus({ preventScroll: true });
    if (canAnim) {
      const lis = [...win.querySelectorAll(".ls > li")];
      lis.forEach((l, i) => pop(l, [{ opacity: 0, scale: "1.15 .8", offset: 0 }, { opacity: 1, scale: ".95 1.06", offset: 0.5 }, { opacity: 1, scale: "1 1", offset: 1 }], { duration: 300, delay: i * 120, easing: "steps(3, jump-end)" }));
    }
    busy = false;
  }

  // ---------- title-bar buttons: real buttons, little jokes
  const bMin = $(".b-min"), bMax = $(".b-max"), bX = $(".b-x");
  const free = () => !busy && !minned && !cur;
  bX.addEventListener("click", async () => {
    if (!free()) return;
    sfx("error");
    const v = await msg({ ...BOX, text: "~/matthew/path is still in use by Godot.<br>Reinstall?", buttons: [["Yes", "y"], ["No", "n"]], esc: "n", back: bX });
    if (v === "y") { try { await install(false, bX); } catch (e) { abort(); } }
  });
  // the secret: this error is how you get the iPod (ps1.js listens for 'ipod:unlock')
  bMax.addEventListener("click", async () => {
    if (!free()) return;
    sfx("error");
    if (document.documentElement.classList.contains("ipod-ok")) {
      msg({ ...BOX, text: "Not enough memory to maximise.<br>Close Steam and try again.", buttons: [["OK", "ok"]], esc: "ok", back: bMax });
      return;
    }
    const v = await msg({ ...BOX, text: "Not enough memory to maximise.<br>An iPod is still mounted at /media/ipod.", buttons: [["Eject", "e"], ["Cancel", "c"]], esc: "c", back: bMax });
    if (v !== "e") return;
    await msg({ title: "Safe To Remove Hardware", icon: IMG("w95-folder.svg"), text: "The iPod can now be safely removed.<br>It's in the corner. Press play.", buttons: [["OK", "ok"]], esc: "ok", back: bMax });
    dispatchEvent(new Event("ipod:unlock"));
  });
  bMin.addEventListener("click", async () => {
    if (!free()) return;
    minned = true;
    const r = win.getBoundingClientRect();
    win.style.transformOrigin = "0 0";
    await pop(win, [{ scale: "1 1", opacity: 1, offset: 0 }, { scale: "1 .5", opacity: 1, offset: 0.35 }, { scale: ".3 .12", opacity: 1, offset: 0.75 }, { scale: ".12 .06", opacity: 0, offset: 1 }], { duration: 360, easing: "steps(5, jump-end)" });
    slot = makeSlot(r, "is-min");
    slot.innerHTML = '<button type="button" class="path-task" aria-label="Restore ~/matthew/path"><img alt="" src="' + IMG("w95-folder.svg") + '"><span>~/matthew/path</span></button>';
    win.before(slot); win.style.display = "none"; win.style.transformOrigin = "";
    const tb = $("button", slot);
    tb.focus({ preventScroll: true });
    tb.addEventListener("click", async () => {
      slot.remove(); slot = null; win.style.display = ""; minned = false;
      win.style.transformOrigin = "0 0";
      await pop(win, [{ scale: ".12 .06", opacity: 0, offset: 0 }, { scale: ".3 .12", opacity: 1, offset: 0.25 }, { scale: "1 .5", opacity: 1, offset: 0.65 }, { scale: "1 1", opacity: 1, offset: 1 }], { duration: 360, easing: "steps(5, jump-end)" });
      win.style.transformOrigin = "";
      bMin.focus({ preventScroll: true });
    });
  });

  // ---------- first visit: start when the window comes into view; if it is already far above (a link to a later section), skip it quietly
  if (!auto) return;
  buildPanel(); showPanel(); win.classList.add("inst-wait");
  let started = false;
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (started) return;
      const rc = e.boundingClientRect;
      if (!e.isIntersecting && rc.bottom < 0) { started = true; io.disconnect(); showListing(); return; }
      if (e.isIntersecting && (e.intersectionRatio >= 0.4 || rc.top < innerHeight * 0.6)) {
        started = true; io.disconnect();
        try { sessionStorage.setItem(KEY, "1"); } catch (er) {}
        install(true).catch(abort);
        return;
      }
    }
  }, { threshold: [0, 0.2, 0.4] });
  io.observe(win);
})();

// drag the path window by its title bar (uses the `translate` property so it never fights the pop-up animations)
(() => {
  const win = document.querySelector(".ab-path"), bar = win && win.querySelector(".w95-title");
  if (!bar) return;
  let x = 0, y = 0, sx = 0, sy = 0, id = null;
  bar.style.cursor = "move"; bar.style.touchAction = "none";
  bar.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("b, button")) return;
    id = e.pointerId; sx = e.clientX - x; sy = e.clientY - y;
    bar.setPointerCapture(id); e.preventDefault();
  });
  bar.addEventListener("pointermove", (e) => {
    if (e.pointerId !== id) return;
    const r = win.getBoundingClientRect(), nx = e.clientX - sx, ny = e.clientY - sy;
    // keep at least 60 px of the window on screen
    const minX = x - (r.right - 60), maxX = x + (innerWidth - 60 - r.left);
    const minY = y - (r.top + 0), maxY = y + (innerHeight - 30 - r.top);
    x = Math.min(maxX, Math.max(minX, nx)); y = Math.min(maxY, Math.max(minY, ny));
    win.style.translate = `${x}px ${y}px`; if (!win.classList.contains("inst-modal")) win.style.zIndex = 30;
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  bar.addEventListener("dblclick", () => { x = y = 0; win.style.translate = ""; });
})();
