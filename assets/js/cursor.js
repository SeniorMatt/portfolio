// Sounds for the whole site, plus the XP cursor drawn by the page so it can move.
// Sounds: soft console-menu ones (a tick on hover, a little glassy chime on select, a breath of air when
// a page or a folded card opens), all made on the spot with Web Audio (no sound files), quiet, and
// only after the visitor's own clicks or keys. The iPod menu has "Sounds: On/Off" (window.SFX).
// Cursor: leans toward where the mouse is going and wobbles back upright when it stops, squashes on a
// click and throws a few pixels out. Mouse only: phones and tablets get the sounds but no cursor.
(() => {
  if (window.__cursor) return;
  window.__cursor = true;
  const here = document.currentScript ? document.currentScript.src : location.href;
  const img = (n) => new URL("../img/cursor/" + n + ".png", here).href;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;

  // ---------- sounds ----------
  let ac = null, out = null, wet = null, lastTick = 0;
  let sfxOn = (() => { try { return localStorage.getItem("sfx") !== "off"; } catch (e) { return true; } })();
  function audio() {
    if (!sfxOn) return null;
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        out = ac.createGain(); out.gain.value = 2.4;   // master volume (owner: "louder")
        const soft = ac.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 7000;   // no harsh tops
        out.connect(soft).connect(ac.destination);
        // a small room: a short echo that dies fast, so chimes sound like a console menu, not a phone
        wet = ac.createGain(); wet.gain.value = 0.22;
        const d = ac.createDelay(0.5), fb = ac.createGain(), lp = ac.createBiquadFilter();
        d.delayTime.value = 0.085; fb.gain.value = 0.32; lp.type = "lowpass"; lp.frequency.value = 2600;
        wet.connect(d).connect(lp).connect(fb).connect(d); lp.connect(out);
        loadSamples();
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    } catch (e) { return null; }
  }
  // filtered noise: the plastic click of a button, or (long, sweeping) a breath of air
  function noise(t, dur, f0, f1, vol, q, attack) {
    const n = Math.ceil(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = b; f.type = "bandpass"; f.Q.value = q || 1.6;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const at = attack || 0.002;
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + at); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(v).connect(out); s.start(t); s.stop(t + dur + 0.01);
  }
  function tone(t, f0, f1, dur, vol, type, echo) {
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(vol, t + 0.004); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v).connect(out); if (echo) v.connect(wet); o.start(t); o.stop(t + dur + 0.02);
  }
  const sfx = {
    down() { if (!audio()) return; noise(ac.currentTime, 0.016, 3400, 2800, 0.12); },
    up() { if (!audio()) return; noise(ac.currentTime, 0.011, 4300, 3800, 0.05); },
    hover() { noise(ac.currentTime, 0.012, 5200, 4800, 0.025, 3); },
    wheel() { if (!audio()) return; noise(ac.currentTime, 0.008, 2600, 2400, 0.05, 4); },   // the iPod click wheel
    select() {   // two soft glassy notes going up, with a little room
      if (!audio()) return; const t = ac.currentTime + 0.01;
      tone(t, 1318.5, 1318.5, 0.16, 0.035, "triangle", true); tone(t + 0.055, 1975.5, 1975.5, 0.22, 0.028, "sine", true);
    },
    back() {     // the same notes going down
      if (!audio()) return; const t = ac.currentTime + 0.01;
      tone(t, 1975.5, 1975.5, 0.12, 0.026, "sine", true); tone(t + 0.05, 1174.7, 1174.7, 0.18, 0.03, "triangle", true);
    },
    open() {     // a breath of air rising + a low soft thump
      if (!audio()) return; const t = ac.currentTime;
      noise(t, 0.22, 500, 2600, 0.05, 0.9, 0.08); tone(t, 150, 95, 0.12, 0.05, "sine");
    },
    close() {    // the breath falling back
      if (!audio()) return; const t = ac.currentTime;
      noise(t, 0.16, 2200, 500, 0.04, 0.9, 0.03); tone(t + 0.02, 120, 80, 0.09, 0.035, "sine");
    },
    page() {     // going to another page: a slow whoosh and a high chime as it lands
      if (!audio()) return; const t = ac.currentTime;
      noise(t, 0.32, 400, 3800, 0.06, 0.8, 0.14); tone(t + 0.1, 1568, 1568, 0.3, 0.026, "sine", true); tone(t + 0.16, 2349.3, 2349.3, 0.34, 0.018, "sine", true);
    },
    snow() {     // snow mode on (snow.js): a shake of little sleigh bells, a few metal hits with off-key overtones
      if (!audio()) return; const t = ac.currentTime + 0.01, base = [2093, 2637, 2349.3, 3136, 2637, 3520];
      for (let i = 0; i < base.length; i++) {
        const at = t + i * 0.042 + Math.random() * 0.012, f = base[i] * (0.99 + Math.random() * 0.02), v = 0.022 - i * 0.002;
        tone(at, f, f, 0.16, v, "sine", true); tone(at, f * 2.76, f * 2.76, 0.07, v * 0.5, "sine"); tone(at, f * 5.4, f * 5.4, 0.04, v * 0.3, "sine");
        noise(at, 0.03, 6500, 6000, 0.018, 3);
      }
    },
    tick() { if (!audio()) return; noise(ac.currentTime, 0.014, 2600, 2200, 0.07, 2.5); },   // a file name going by in the installer
    setup() {    // installer finished: my own little 90s chime (not any real system sound): a bright rising run, then a held major chord
      if (!audio()) return; const t = ac.currentTime + 0.02, run = [523.3, 659.3, 784, 1046.5, 1318.5];
      run.forEach((f, i) => { tone(t + i * 0.085, f, f, 0.2, 0.05, "triangle", true); tone(t + i * 0.085, f * 2, f * 2, 0.1, 0.012, "sine"); });
      const c = t + run.length * 0.085 + 0.05;
      [523.3, 659.3, 784, 1046.5].forEach((f) => { tone(c, f, f, 0.95, 0.04, "triangle", true); tone(c, f * 0.5, f * 0.5, 0.7, 0.02, "sine"); });
    },
    error() {    // a little error dialog (the ~/matthew/path jokes): two low buzzy notes going down, my own sound
      if (!audio()) return; const t = ac.currentTime + 0.01;
      tone(t, 330, 300, 0.11, 0.05, "square"); tone(t + 0.12, 247, 220, 0.22, 0.05, "square"); tone(t + 0.12, 123.5, 110, 0.22, 0.04, "triangle");
    },
    melt() {     // snow mode off: the bells' two lowest notes going down, and a breath out
      if (!audio()) return; const t = ac.currentTime + 0.01;
      tone(t, 2637, 2637, 0.14, 0.022, "sine", true); tone(t + 0.07, 1760, 1760, 0.24, 0.024, "triangle", true);
      noise(t, 0.2, 2200, 600, 0.025, 0.9, 0.04);
    },
  };
  // real recordings of real things (a mouse button, a scroll wheel, a DVD case, paper; Freesound, CC0) replace the
  // synth once they are loaded; the synth stays as the fallback. Hover is the quietest, the case sounds the loudest.
  const VOL = { down: 0.45, up: 0.35, hover: 0.35, wheel: 0.45, select: 1, back: 0.55, open: 0.9, close: 1, page: 0.85 };
  const bufs = {};
  function loadSamples() {
    for (const k of Object.keys(VOL)) {
      fetch(new URL("../audio/sfx/" + k + ".mp3", here).href)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject()))
        .then((a) => new Promise((ok, no) => ac.decodeAudioData(a, ok, no)))
        .then((b) => { bufs[k] = b; }).catch(() => {});
    }
  }
  function sample(k) {
    if (!bufs[k]) return false;
    const s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = bufs[k]; s.playbackRate.value = 0.97 + Math.random() * 0.06;   // a little life: no two clicks quite alike
    g.gain.value = VOL[k]; s.connect(g).connect(ac.destination); s.start();
    return true;
  }
  for (const k of Object.keys(sfx)) {
    const syn = sfx[k];
    sfx[k] = () => {
      if (!sfxOn) return;
      if (k === "hover") {   // only once the visitor has clicked somewhere (browsers keep sound off before that)
        if (!ac) return; const t = performance.now(); if (t - lastTick < 90) return; lastTick = t;
      } else if (!audio()) return;
      if (!sample(k)) syn();
    };
  }
  window.SFX = {
    get on() { return sfxOn; },
    play(name) { if (sfx[name]) sfx[name](); },
    set(on) { sfxOn = !!on; try { localStorage.setItem("sfx", on ? "on" : "off"); } catch (e) {} if (on) sfx.select(); },
    toggle() { this.set(!sfxOn); return sfxOn; },
  };

  // what a press means: a new page, a folded card, or just a button
  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || !sfxOn) return;
    const t = e.target && e.target.closest ? e.target : null; if (!t) return;
    const sum = t.closest("summary");
    if (sum) { const d = sum.parentElement; (d && d.open ? sfx.close : sfx.open)(); return; }
    const a = t.closest("a[href]");
    if (a) {
      const u = new URL(a.href, location.href);
      const samePage = u.origin === location.origin && u.pathname === location.pathname;
      if (samePage) { sfx.select(); return; }
      sfx.page();
      // let the whoosh start before the page goes (plain left clicks to our own pages only)
      if (u.origin === location.origin && !a.target && !a.hasAttribute("download") && e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) {
        e.preventDefault(); setTimeout(() => { location.href = u.href; }, 140);
      }
      return;
    }
    if (t.closest('button, [role="button"], label[for], input[type="checkbox"], input[type="radio"], select')) {
      const b = t.closest('button, [role="button"]');
      const txt = b ? ((b.getAttribute("aria-label") || "") + " " + (b.className || "")).toLowerCase() : "";
      (/close|back|prev|exit|x\b/.test(txt) ? sfx.back : sfx.select)();
    }
  });

  if (!matchMedia("(any-pointer: fine)").matches) return;   // the rest is the mouse cursor

  // ---------- the cursor itself ----------
  const css = document.createElement("style");
  css.textContent = `
html.mcur-on, html.mcur-on * { cursor: none !important; }
html.mcur-on input:not([type]), html.mcur-on input[type="text"], html.mcur-on input[type="search"], html.mcur-on input[type="email"],
html.mcur-on textarea, html.mcur-on [contenteditable="true"] { cursor: text !important; }
.mcur { position: fixed; left: 0; top: 0; z-index: 2147483647; pointer-events: none; will-change: transform; visibility: hidden; }
.mcur.on { visibility: visible; }
.mcur-r { position: absolute; left: 0; top: 0; transform-origin: 0 0; will-change: transform; }
.mcur-r img { position: absolute; display: block; image-rendering: pixelated; max-width: none; }
.mcur-r .mcur-hand { left: -11px; top: 0; display: none; }
.mcur.hand .mcur-arrow { display: none; } .mcur.hand .mcur-hand { display: block; }
.mcur-px { position: fixed; left: 0; top: 0; width: 4px; height: 4px; background: #fff; box-shadow: 0 0 0 2px #000; z-index: 2147483646; pointer-events: none; }
`;
  document.head.append(css);
  const el = document.createElement("div");
  el.className = "mcur"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<div class="mcur-r"><img class="mcur-arrow" alt="" src="${img("arrow")}" width="26" height="40"><img class="mcur-hand" alt="" src="${img("hand")}" width="36" height="38"></div>`;
  const rot = el.firstChild;
  const mount = () => { const host = document.fullscreenElement || document.body; if (el.parentNode !== host) host.append(el); };
  if (document.body) mount(); else addEventListener("DOMContentLoaded", mount);
  document.addEventListener("fullscreenchange", mount);

  // what the mouse is over: hand for things you can press or grab, the normal text bar in text fields
  const PRESS = 'a[href], button:not(:disabled), summary, [role="button"], label[for], select, input[type="checkbox"], input[type="radio"], input[type="range"], input[type="file"]';
  const TEXT = 'input:not([type]), input[type="text"], input[type="search"], input[type="email"], textarea, [contenteditable="true"]';
  function kindOf(t) {
    if (!t || !t.closest) return { k: "arrow" };
    if (t.closest(TEXT)) return { k: "text" };
    if (/pointer|grab/.test(root.style.cursor)) return { k: "hand", el: root, grab: root.style.cursor === "grabbing" };
    for (let n = t; n && n !== root; n = n.parentElement) {   // the 3D scenes set style.cursor from JS
      const c = n.style && n.style.cursor;
      if (c === "pointer" || c === "grab" || c === "grabbing") return { k: "hand", el: n, grab: c === "grabbing" };
      if (c === "default" || c === "auto") return { k: "arrow" };
    }
    const p = t.closest(PRESS);
    if (p && p.getAttribute("aria-disabled") !== "true") return { k: "hand", el: p };
    return { k: "arrow" };
  }

  // springs: the lean (degrees) and the size (1 = normal). Under-damped, so it overshoots a little.
  let x = -100, y = -100, vx = 0, lastT = 0, lastX = 0, moveAt = 0, shown = false;
  let ang = 0, angV = 0, sc = 1, scV = 0, scGoal = 1, pressed = false, grabbing = false;
  let kind = "arrow", overEl = null, raf = 0, prev = 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function place() { el.style.transform = `translate3d(${x}px,${y}px,0)`; }
  function setKind(t) {
    const k = kindOf(t);
    el.style.visibility = k.k === "text" ? "hidden" : "";
    const hand = k.k === "hand";
    if (hand !== (kind === "hand")) el.classList.toggle("hand", hand);
    if (hand && k.el !== overEl && !pressed) sfx.hover();
    grabbing = !!k.grab; kind = k.k; overEl = hand ? k.el : null;
  }
  function tick(t) {
    raf = 0;
    const dt = Math.min(0.05, prev ? (t - prev) / 1000 : 1 / 60); prev = t;
    if (performance.now() - moveAt > 60) vx *= Math.pow(0.0005, dt);   // mouse stopped: lean goes back
    const goal = still ? 0 : clamp(vx * 34, -45, 45);
    angV += ((goal - ang) * 320 - angV * 17) * dt; ang += angV * dt;
    const sg = scGoal * (grabbing ? 0.9 : 1);
    scV += ((sg - sc) * 700 - scV * 22) * dt; sc += scV * dt;
    rot.style.transform = `rotate(${ang.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
    if (Math.abs(goal - ang) + Math.abs(angV) + Math.abs(sg - sc) + Math.abs(scV) > 0.02 || Math.abs(vx) > 0.01) raf = requestAnimationFrame(tick);
    else prev = 0;
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };

  function show(on) {
    if (on === shown) return; shown = on;
    el.classList.toggle("on", on); root.classList.toggle("mcur-on", on);
  }
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    x = e.clientX; y = e.clientY; place(); show(true);
    const t = e.timeStamp;
    if (lastT && t > lastT) {
      const v = clamp((x - lastX) / (t - lastT), -4, 4);   // px per ms
      vx += (v - vx) * 0.35;
    }
    lastT = t; lastX = x; moveAt = performance.now();
    setKind(e.target); kick();
  }, { capture: true, passive: true });
  addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") { show(false); return; }
    pressed = true; scGoal = 0.72; angV += still ? 0 : (ang >= 0 ? -1 : 1) * 160; kick();
    sfx.down(); if (!still) burst(e.clientX, e.clientY);
  }, { capture: true, passive: true });
  addEventListener("pointerup", (e) => {
    if (e.pointerType === "touch" || !pressed) return;
    pressed = false; scGoal = 1; scV += 9; kick(); sfx.up();   // pops back a bit too big, then settles
  }, { capture: true, passive: true });
  addEventListener("pointercancel", () => { pressed = false; scGoal = 1; kick(); }, true);
  root.addEventListener("mouseleave", () => show(false));
  addEventListener("blur", () => show(false));
  // scrolling moves the page under a still mouse: re-check what it's over
  addEventListener("scroll", () => { if (shown) setKind(document.elementFromPoint(x, y)); }, { passive: true });

  // a few square pixels thrown out from the click, in 12 fps steps like the 3D
  function burst(cx, cy) {
    const n = 6, a0 = Math.random() * Math.PI;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("i"), a = a0 + (i / n) * Math.PI * 2, r = 16 + Math.random() * 8;
      p.className = "mcur-px"; (document.fullscreenElement || document.body).append(p);
      const dx = Math.round(Math.cos(a) * r / 2) * 2, dy = Math.round(Math.sin(a) * r / 2) * 2;
      p.animate([
        { transform: `translate(${cx - 2}px,${cy - 2}px) scale(1)` },
        { transform: `translate(${cx - 2 + dx}px,${cy - 2 + dy}px) scale(.25)` },
      ], { duration: 250, easing: "steps(3, end)" }).onfinish = () => p.remove();
    }
  }
})();
