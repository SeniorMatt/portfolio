// ~/matthew/path: the Win95 window pops up when About me scrolls past, installs "Godot 4 .NET" + C# with a chunky
// progress bar, plays a little chime and asks for an OK; then the normal path list shows. Once per visit.
// Scroll is held only while the bar runs (max ~5 s). Esc / the bar finishing / the OK button always let go.
// Reduced motion, no JS, no IntersectionObserver or already played = the final state straight away, no lock.
(function () {
  "use strict";
  const win = document.querySelector(".ab-path");
  if (!win) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches || /[?&]shot\b/.test(location.search);
  const KEY = "pathInstalled";
  let played = false;
  try { played = sessionStorage.getItem(KEY) === "1"; } catch (e) {}
  if (still || played || !("IntersectionObserver" in window) || !("animate" in win)) return;

  const $ = (s, el = win) => el.querySelector(s);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const sfx = (k) => { try { if (window.SFX && window.SFX.on) window.SFX.play(k); } catch (e) {} };
  const icon = (($("img[src*='godot']") || {}).src) || "assets/img/icons/godot.png";
  const BLOCKS = 24, TOTAL = 3600, STEP = 1000 / 12;
  const pop = (el, kf, o) => (window.stopMo ? window.stopMo(el, kf, o).done : el.animate(kf, { duration: o.duration, easing: "steps(4, jump-end)" }).finished.catch(() => {}));

  // ---- the installer panel (replaces the path list until OK)
  const panel = document.createElement("div");
  panel.className = "w95-field inst";
  panel.innerHTML =
    '<div class="inst-top"><img alt="" width="60" height="56"><p class="inst-now" role="status" aria-live="polite">Preparing setup…</p></div>' +
    '<div class="inst-bar" role="progressbar" aria-label="Setup progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">' + "<i></i>".repeat(BLOCKS) + "</div>" +
    '<p class="inst-meta"><span class="inst-file">&nbsp;</span><span class="inst-pct">0%</span></p>';
  $("img", panel).src = icon;
  const now = $(".inst-now", panel), bar = $(".inst-bar", panel), blocks = [...bar.children], file = $(".inst-file", panel), pct = $(".inst-pct", panel);
  const field = $(".w95-field");
  field.after(panel);
  win.classList.add("inst-on", "inst-wait");

  // ---- the gentle scroll hold
  let lock = false;
  const KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "End", "Home"]);
  const stop = (e) => { if (lock && e.cancelable) e.preventDefault(); };
  const key = (e) => {
    if (e.key === "Escape") { release(); return; }
    if (lock && KEYS.has(e.key) && !(e.target && /^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.key === " ")) stop(e);
  };
  function hold() {
    lock = true;
    addEventListener("wheel", stop, { passive: false }); addEventListener("touchmove", stop, { passive: false });
    addEventListener("keydown", key);
    setTimeout(release, 5000);
  }
  function release() {
    lock = false;
    removeEventListener("wheel", stop); removeEventListener("touchmove", stop);
  }

  const files = [
    ["Godot_v4_mono_linux.x86_64.zip", 0.0], ["Godot_v4_mono_linux.x86_64.zip", 0.18], ["Godot_v4_mono_linux.x86_64.zip", 0.34],
    ["Unpacking GodotSharp/Api/Release/GodotSharp.dll", 0.5], ["Unpacking GodotSharp/Tools/GodotTools.dll", 0.56],
    ["Installing C# support: Microsoft.NET.Sdk", 0.62], ["Installing C# support: Godot.SourceGenerators.dll", 0.7],
    ["Setting up export templates", 0.78], ["Linking godot-mono to ~/bin", 0.88], ["Finishing up", 0.95],
  ];
  const phaseAt = (p) => (p < 0.5 ? "Downloading Godot 4 .NET…" : p < 0.62 ? "Unpacking…" : p < 0.95 ? "Installing C#…" : "Almost there…");
  function paint(p) {
    const n = Math.min(BLOCKS, Math.floor(p * BLOCKS));
    blocks.forEach((b, i) => b.classList.toggle("on", i < n));
    const v = Math.min(100, Math.round(p * 100));
    pct.textContent = p < 0.5 ? (p * 124).toFixed(1) + " of 62.0 MB" : v + "%";
    bar.setAttribute("aria-valuenow", v);
    now.textContent = phaseAt(p);
    let f = files[0][0];
    for (const [name, at] of files) if (p >= at) f = name;
    if (file.textContent !== f) { file.textContent = f; sfx("tick"); }
  }
  function ending() {   // the final state: the path list, as without JS
    release();
    panel.remove();
    win.classList.remove("inst-on", "inst-wait");
    removeEventListener("keydown", key);
  }

  async function run() {
    try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
    // bring the window fully into view first (smooth, once), then it pops up in hard 12 fps steps
    const r = win.getBoundingClientRect();
    if (r.bottom > innerHeight - 8 || r.top < 8) {
      const y = scrollY + r.top - Math.max(16, (innerHeight - Math.min(r.height, innerHeight - 32)) / 2);
      scrollTo({ top: y, behavior: "smooth" });
      await wait(450);
    }
    win.classList.remove("inst-wait");
    await pop(win, [{ opacity: 0, scale: "0.55 0.2", offset: 0 }, { opacity: 1, scale: "1.04 0.9", offset: 0.5 }, { opacity: 1, scale: "1 1", offset: 1 }], { duration: 420, easing: "steps(5, jump-end)" });
    hold();
    let p = 0, t = 0;
    while (t < TOTAL) {   // the bar: uneven, with a couple of stalls like a real download
      await wait(STEP); t += STEP;
      const base = t / TOTAL, stall = (t > 1100 && t < 1500) || (t > 2500 && t < 2750);
      p = Math.max(p, stall ? p : Math.min(1, base + Math.sin(t / 230) * 0.03));
      paint(Math.min(p, 0.99));
    }
    paint(1); now.textContent = "Setup is complete.";
    release();
    sfx("setup");
    // the finish: the bar blinks, the Godot icon stamps, little squares fly out
    for (let i = 0; i < 6; i++) { bar.classList.toggle("blink"); await wait(STEP * 1.5); }
    bar.classList.remove("blink");
    const colors = ["#000080", "#008080", "#ffff00", "#ff0000", "#ffffff", "#c0c0c0"];
    const ic = $(".inst-top img", panel);
    pop(ic, [{ scale: "1.7 0.5", offset: 0 }, { scale: "0.85 1.2", offset: 0.5 }, { scale: "1 1", offset: 1 }], { duration: 330, easing: "steps(4, jump-end)" });
    for (let i = 0; i < 22; i++) {
      const b = document.createElement("i"); b.className = "inst-bit"; b.style.background = colors[i % colors.length];
      b.style.boxShadow = "inset -2px -2px #0006";
      panel.append(b);
      const a = (i / 22) * Math.PI * 2 + Math.random() * 0.3, d = 90 + Math.random() * Math.min(240, panel.clientWidth / 2 - 30);
      const dx = Math.round(Math.cos(a) * d * 1.3), dy = Math.round(Math.sin(a) * d * 0.6);
      pop(b, [{ translate: "0 0", opacity: 1, offset: 0 }, { translate: dx + "px " + dy + "px", opacity: 1, offset: 0.7 }, { translate: dx + "px " + (dy + 40) + "px", opacity: 0, offset: 1 }], { duration: 700, easing: "steps(8, jump-end)" }).then(() => b.remove());
    }
    await wait(520);
    dialog();
  }

  function dialog() {
    const d = document.createElement("div");
    d.className = "inst-dlg"; d.setAttribute("role", "alertdialog"); d.setAttribute("aria-labelledby", "inst-t"); d.setAttribute("aria-describedby", "inst-d");
    d.innerHTML = '<div class="w95-title"><span id="inst-t">Setup</span></div>' +
      '<div class="inst-body"><img alt="" width="60" height="56"><p id="inst-d"><b>All done!</b><br>Godot 4 .NET and C# are installed.</p></div>' +
      '<div class="inst-ok-row"><button type="button" class="inst-ok">OK</button></div>';
    $("img", d).src = icon;
    panel.append(d);
    const ok = $(".inst-ok", d);
    const done = async () => {
      if (done.used) return; done.used = true;
      removeEventListener("keydown", esc);
      d.remove(); ending();
      win.scrollIntoView({ block: "nearest" });
      const lis = [...win.querySelectorAll(".lvls > li")], st = $(".w95-status span", win);
      lis.forEach((l, i) => pop(l, [{ opacity: 0, scale: "1.25 .75", offset: 0 }, { opacity: 1, scale: ".92 1.1", offset: 0.5 }, { opacity: 1, scale: "1 1", offset: 1 }], { duration: 300, delay: i * 140, easing: "steps(3, jump-end)" }));
      if (st) { st.textContent = "0 object(s)"; for (let i = 1; i <= lis.length; i++) { await wait(140); st.textContent = i + " object(s)"; } }
    };
    const esc = (e) => { if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); done(); } };
    addEventListener("keydown", esc);
    ok.addEventListener("click", done);
    pop(d, [{ opacity: 0, scale: "0.6 0.3", offset: 0 }, { opacity: 1, scale: "1.05 0.95", offset: 0.6 }, { opacity: 1, scale: "1 1", offset: 1 }], { duration: 300, easing: "steps(3, jump-end)" });
    ok.focus({ preventScroll: true });
  }

  // ---- start when the window comes into view; if it is already far above (a link to a later section), skip it quietly
  let started = false;
  const io = new IntersectionObserver((es) => {
    for (const e of es) {
      if (started) return;
      const rc = e.boundingClientRect;
      if (!e.isIntersecting && rc.bottom < 0) { started = true; io.disconnect(); ending(); return; }
      if (e.isIntersecting && (e.intersectionRatio >= 0.4 || rc.top < innerHeight * 0.6)) {
        started = true; io.disconnect();
        run().catch(() => ending());
        return;
      }
    }
  }, { threshold: [0, 0.2, 0.4] });
  paint(0);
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
    win.style.translate = `${x}px ${y}px`; win.style.zIndex = 30;
  });
  const end = (e) => { if (e.pointerId === id) id = null; };
  bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  bar.addEventListener("dblclick", () => { x = y = 0; win.style.translate = ""; });
})();
