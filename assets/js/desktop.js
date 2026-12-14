// The lower half of the page comes alive.
//  About (paper): the note slips slam onto the page with a puff of pixel dust, then their tape slaps on;
//  the polaroid is thrown down, the guitar swings in.
//  Open source = a Windows 95 desktop: the teal dissolves into the paper in 3 px blocks, windows zoom open
//  from the taskbar (Win95 outline rectangles), and there is a working taskbar with a Start menu, an Almaty
//  clock, window buttons (_ minimizes, the box maximizes, x shows an error... or many), and a Telnet
//  window you can type into.
// Without JS everything is already on the page. With prefers-reduced-motion nothing zooms or hides;
// the buttons, the terminal and the Start menu still work. ?shot shows the finished state at once.
(() => {
  const root = document.documentElement;
  const SHOT = /[?&]shot\b/.test(location.search);
  const still = SHOT || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const IO = "IntersectionObserver" in window;
  const anim = !still && IO && "animate" in root && !!(window.CSS && CSS.supports("translate", "1px"));
  // the desktop lives on linux.html (the Linux world, contributions included)
  const desk = document.getElementById("opensource");
  if (!desk && !document.querySelector(".about")) return;
  if (desk) root.classList.add("dk");

  const here = document.currentScript ? document.currentScript.src : location.href;
  const ICON = (n) => new URL(`../img/icons/${n}${n.includes(".") ? "" : ".svg"}`, here).href;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const box = (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height });
  // run fn once when el is on screen enough (share of el visible, or its top above `line` of the viewport)
  const onSee = (el, fn, at = 0.2, line = 0.75) => {
    if (!el) return;
    if (!IO) { fn(el); return; }
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting && (e.intersectionRatio >= at || e.boundingClientRect.top < innerHeight * line)) {
        io.disconnect(); fn(el); return;
      }
    }, { threshold: [0, at / 2, at] });
    io.observe(el);
  };
  // scrollbar width, so the full-bleed taskbar keeps its clock clear of a classic scrollbar
  const sb = () => root.style.setProperty("--sb", Math.max(0, innerWidth - root.clientWidth) + "px");
  sb(); addEventListener("resize", sb);

  // paper moves "on twos" (12 frames a second) sampled from a real easing curve, the same way as the
  // hero (motion.js): the animation is paused and its time is set in held frames
  const held = new Set();
  let heldRaf = 0;
  function hand(el, kf, o) {
    const a = el.animate(kf, { fill: "backwards", ...o });
    a.pause(); a.currentTime = 0;
    const j = { a, t0: performance.now(), end: a.effect.getComputedTiming().endTime };
    j.done = new Promise((r) => (j.res = r));
    held.add(j);
    const tick = (now) => {
      heldRaf = 0;
      for (const h of held) {
        const q = Math.floor(((now - h.t0) * 12) / 1000) * (1000 / 12);
        if (q >= h.end) { held.delete(h); h.a.cancel(); h.res(); }
        else h.a.currentTime = q;
      }
      if (held.size) heldRaf = requestAnimationFrame(tick);
    };
    if (!heldRaf) heldRaf = requestAnimationFrame(tick);
    return j;
  }

  // =================================================================== About: paper put down by hand
  // a few chunky "pixel dust" squares burst from the bottom of something that just landed
  function dust(el, n = 10) {
    if (!anim) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const d = document.createElement("i");
      d.className = "dk-dust";
      const left = i % 2 === 0;
      const x = (left ? r.left + rnd(-6, r.width * 0.25) : r.right - rnd(-6, r.width * 0.25));
      const y = r.bottom - rnd(0, 14);
      const s = [6, 6, 9, 12][i % 4];
      Object.assign(d.style, { left: x + "px", top: y + "px", width: s + "px", height: s + "px", background: i % 3 ? "#cdbf9b" : "#16213f" });
      document.body.append(d);
      const dx = (left ? -1 : 1) * rnd(20, 70), dy = rnd(-50, -8);
      d.animate([
        { translate: "0 0", opacity: 1 },
        { translate: `${dx * 0.7}px ${dy}px`, opacity: 1, offset: 0.5 },
        { translate: `${dx}px ${dy + 30}px`, opacity: 0 },
      ], { duration: rnd(380, 560), easing: "steps(6)" }).finished.then(() => d.remove(), () => d.remove());
    }
  }
  const thud = (el, px = 6) => anim && el && el.animate(
    [{ translate: "0 0" }, { translate: `${-px}px ${px * 0.6}px` }, { translate: `${px * 0.7}px ${-px * 0.4}px` }, { translate: `${-px * 0.3}px 0` }, { translate: "0 0" }],
    { duration: 200, easing: "steps(4)" });

  if (anim) {
    // wide screens: story.js plays the notes with the scroll instead
    const notes = document.querySelector("#about-me.story") && matchMedia("(min-width: 1000px)").matches ? [] : $$(".ab-notes li");
    notes.forEach((li) => li.classList.add("dk-pre", "dk-untaped"));
    let queue = Promise.resolve();
    notes.forEach((li, i) => onSee(li, () => {
      // slips seen together land one after another, not all at once
      // a hand brings each slip in from its side, lifted (a bit bigger), and presses it flat;
      // then its tape goes on. Slips seen together come one after another.
      queue = queue.then(() => new Promise((done) => {
        const s = i % 2 ? 1 : -1;
        li.classList.remove("dk-pre");
        hand(li, [
          { opacity: 0, scale: 1.1, rotate: `${s * 7}deg`, translate: `${s * -70}px -36px` },
          { opacity: 1, offset: 0.2 },
          { opacity: 1, scale: 0.985, rotate: `${s * -0.8}deg`, translate: "0 3px", offset: 0.78 },
          { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
        ], { duration: 460, easing: "cubic-bezier(.3, .7, .4, 1)" }).done.then(() => {
          setTimeout(() => li.classList.remove("dk-untaped"), 80);
        });
        setTimeout(done, 200);
      }));
    }, 0.4, 0.8));

    const pol = $(".about .polaroid");
    if (pol) {
      pol.classList.add("dk-pre");
      const tape = $(".tape", pol);
      tape && tape.classList.add("dk-pre");
      onSee(pol, () => {
        pol.classList.remove("dk-pre");
        // tossed onto the table: comes down turning, lands, slides a hair, then gets taped
        hand(pol, [
          { opacity: 0, scale: 1.35, rotate: "-16deg", translate: "-20% -28%" },
          { opacity: 1, offset: 0.25 },
          { opacity: 1, scale: 1, rotate: "1.5deg", translate: "1% 0", offset: 0.7 },
          { opacity: 1, scale: 1, rotate: "0deg", translate: "0 0" },
        ], { duration: 560, easing: "cubic-bezier(.35, .55, .3, 1)" }).done.then(() => {
          dust(pol, 6);
          if (tape) {
            tape.classList.remove("dk-pre");
            hand(tape, [{ scale: "1.5 1.2", rotate: "-8deg", opacity: 0 }, { scale: "1 1", rotate: "0deg", opacity: 1 }],
              { duration: 170, delay: 40, easing: "ease-in" });
          }
        });
      }, 0.35);
    }

    const gtr = $(".about .guitar-wrap");
    if (gtr) {
      gtr.classList.add("dk-pre");
      onSee(gtr, () => {
        gtr.classList.remove("dk-pre");
        gtr.style.transformOrigin = "50% 0";
        // hung on a nail: drops in, swings, settles (12 frames, like a cheap animation)
        // hung on a nail: drops onto it, then swings out, each swing smaller (eased like a pendulum)
        const sw = "cubic-bezier(.45, 0, .55, 1)";
        hand(gtr, [
          { opacity: 0, translate: "0 -120px", rotate: "18deg", easing: "cubic-bezier(.5, 0, 1, .6)" },
          { opacity: 1, translate: "0 0", rotate: "-14deg", offset: 0.2, easing: sw },
          { rotate: "9deg", offset: 0.42, easing: sw },
          { rotate: "-5deg", offset: 0.62, easing: sw },
          { rotate: "2.5deg", offset: 0.8, easing: sw },
          { opacity: 1, translate: "0 0", rotate: "0deg" },
        ], { duration: 1500, easing: "linear" });
      }, 0.3);
    }
  }

  if (!desk) return;

  // =================================================================== the desktop edge: paper dissolves into teal
  const bg = $(".desk-bg", desk);
  if (bg) {
    const cv = document.createElement("canvas");
    const g = cv.getContext && cv.getContext("2d");
    if (g) {
      bg.append(cv); bg.classList.add("dk-on");
      const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
      const vn = (x, y) => {
        const ix = Math.floor(x), iy = Math.floor(y); let fx = x - ix, fy = y - iy;
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
        return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
      };
      let p = anim ? 0 : 1, W = 0, H = 0, E = 1;
      const draw = () => {
        g.clearRect(0, 0, W, H);
        g.fillStyle = "#008080"; g.fillRect(0, E, W, H - E);
        const img = g.createImageData(W, E), D = img.data;
        for (let y = 0; y < E; y++) for (let x = 0; x < W; x++) {
          const n = 0.6 * vn(x * 0.09, y * 0.09) + 0.28 * vn(x * 0.27 + 9, y * 0.27) + 0.12 * hash(x, y);
          const f = (y / E) * 1.25 - n + (p - 1) * 1.3;
          if (f < 0) continue;
          const k = (y * W + x) * 4;
          let c = f < 0.05 ? [0, 0, 128] : f < 0.1 ? [0, 64, 64] : [0, 128, 128];
          if (f < 0.05 && hash(x + 3, y) > 0.7) c = [201, 239, 75];       // a few lime sparks on the rim
          D[k] = c[0]; D[k + 1] = c[1]; D[k + 2] = c[2]; D[k + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      };
      const size = () => {
        W = Math.max(2, Math.round(bg.offsetWidth / 3)); H = Math.max(2, Math.round(bg.offsetHeight / 3));
        E = Math.max(1, Math.min(H, Math.round(-bg.offsetTop / 3)));
        cv.width = W; cv.height = H; draw();
      };
      size();
      if ("ResizeObserver" in window) new ResizeObserver(size).observe(bg); else addEventListener("resize", size);
      if (anim) onSee(desk, async () => {
        for (let i = 1; i <= 10; i++) { p = i / 10; draw(); await wait(45); }
      }, 0.01, 0.92);
    }
  }

  // =================================================================== windows
  const MSGS = [
    "Still can't close it.",
    "Error while showing the error.",
    "Too many errors. Please try again never.",
    "This window is not responding. Matthew is coding.",
    "OWL.EXE did an illegal operation. The owl stays anyway.",
    "Have you tried turning it off and on again?",
    "Out of memory. Please close some windows. Not this one.",
    "General protection fault in KINOKLIP.EXE. It's fine, it's a Linux app.",
    "You found a hidden thing. There are more.",
  ];
  const WINS = [
    { el: $(".ab-path"), id: "path", app: "Explorer", task: "~/matthew/path", icon: "w95-folder",
      joke: "Can't close ~/matthew/path. You can't quit at Level 4." },
    { el: $(".oss-setup"), id: "telnet", app: "Telnet", task: "Telnet", icon: "w95-term",
      joke: "Can't close Telnet. The owl is still connected." },
    { el: $(".oss-prs"), id: "notepad", app: "Notepad", task: "patches.log", icon: "w95-doc",
      joke: "Can't close patches.log. Matthew is still fixing things." },
  ].filter((w) => w.el);

  let active = null;
  function activate(w) {
    active = w;
    WINS.forEach((o) => o.el.classList.toggle("dk-inactive", o !== w && o.id !== "path"));
    if (w.id === "path") w.el.classList.remove("dk-inactive");
    sync();
  }

  // Win95 "zoom" outlines: a rectangle with a title strip flies between two rects in a few hard frames;
  // the last frames stay for a moment as a trail.
  function zoom(from, to, frames = 9, dt = 24) {
    if (!anim) return Promise.resolve();
    return new Promise((res) => {
      const trail = [];
      let i = 0;
      const step = () => {
        const t = i / frames;
        const z = document.createElement("div");
        z.className = "dk-zoom";
        Object.assign(z.style, {
          left: (from.left + (to.left - from.left) * t) + "px", top: (from.top + (to.top - from.top) * t) + "px",
          width: Math.max(8, from.width + (to.width - from.width) * t) + "px", height: Math.max(8, from.height + (to.height - from.height) * t) + "px",
        });
        document.body.append(z); trail.push(z);
        if (trail.length > 3) trail.shift().remove();
        if (i++ < frames) setTimeout(step, dt);
        else setTimeout(() => { trail.forEach((x) => x.remove()); res(); }, dt);
      };
      step();
    });
  }
  // the window shows up inverted for two frames, like the old screen redrawing it
  function flash(el) {
    if (!anim) return;
    const r = el.getBoundingClientRect();
    const f = document.createElement("div");
    f.className = "dk-flash-box";
    Object.assign(f.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    document.body.append(f);
    setTimeout(() => { f.style.background = "#000080"; f.style.mixBlendMode = "normal"; f.style.opacity = ".25"; }, 50);
    setTimeout(() => f.remove(), 110);
  }
  const taskRect = (w) => {
    const b = w.tbtn && !w.tbtn.hidden ? w.tbtn : start;
    const r = b && b.getBoundingClientRect();
    if (r && r.width && r.top < innerHeight && r.bottom > 0) return box(r);
    return { left: 4, top: innerHeight - 50, width: 160, height: 44 };
  };

  // content that appears like a program filling its window
  async function fill(w) {
    if (!anim) return;
    const el = w.el;
    if (w.id === "path") {
      const lis = $$(".lvls > li", el), st = $(".w95-status span", el);
      for (let i = 0; i < lis.length; i++) {
        await wait(150);
        lis[i].classList.remove("dk-line");
        lis[i].animate([{ scale: "1.25 .75" }, { scale: ".9 1.12" }, { scale: "1 1" }], { duration: 120, easing: "steps(3)" });
        if (st) st.textContent = `${i + 1} object(s)`;
      }
      await wait(200);
      const bar = $(".w95-bar", el); bar && bar.classList.add("dk-go");
    } else if (w.id === "telnet") {
      for (const l of $$(".dk-line", el)) {
        if (l.matches("h3.prompt")) {
          const text = l.textContent; l.textContent = ""; l.classList.remove("dk-line");
          for (let i = 1; i <= text.length; i++) { l.textContent = text.slice(0, i) + "\u2588"; await wait(18); }
          l.textContent = text; await wait(80);
        } else { l.classList.remove("dk-line"); await wait(32); }
      }
    } else if (w.id === "notepad") {
      for (const l of $$(".dk-line", el)) { l.classList.remove("dk-line"); await wait(38); }
      await wait(150);
      $$(".prs .merged", el).forEach((li) => li.classList.add("dk-flash"));
    }
  }

  async function openWin(w) {
    if (w.opened) return;
    w.opened = true;
    if (w.tbtn) w.tbtn.hidden = false;
    sync();
    if (!anim) { w.el.classList.remove("dk-wait"); return; }
    const to = box(w.el.getBoundingClientRect());
    await zoom(taskRect(w), to);
    w.el.classList.remove("dk-wait");
    flash(w.el);
    fill(w);
  }

  async function minimize(w) {
    if (w.min) return;
    if (w.max) await unmax(w, true);
    const r = box(w.el.getBoundingClientRect());
    w.el.style.visibility = "hidden";
    w.min = true; sync();
    await zoom(r, taskRect(w));
    w.el.classList.add("dk-minned");
    w.el.style.visibility = "";
    if (w.bMax) w.bMax.setAttribute("aria-label", "Restore " + w.app);
  }
  async function restore(w, scroll) {
    if (!w.min) return;
    const from = taskRect(w);
    w.el.style.visibility = "hidden";
    w.el.classList.remove("dk-minned");
    w.min = false;
    if (w.bMax) w.bMax.setAttribute("aria-label", "Maximize " + w.app);
    if (scroll) w.el.scrollIntoView({ block: "center", behavior: "instant" });
    await zoom(from, box(w.el.getBoundingClientRect()));
    w.el.style.visibility = "";
    flash(w.el);
    activate(w);
  }
  async function toggleMax(w) {
    if (w.min) return restore(w);
    return w.max ? unmax(w) : maximize(w);
  }
  async function maximize(w) {
    const r = box(w.el.getBoundingClientRect());
    const ph = document.createElement("div");
    ph.className = "dk-ph";
    ph.style.height = r.height + "px";
    ph.style.gridArea = getComputedStyle(w.el).gridArea;
    w.el.before(ph); w.ph = ph;
    const tb = bar.getBoundingClientRect();
    root.style.setProperty("--dk-maxb", tb.top < innerHeight - 4 && tb.bottom > 0 ? (innerHeight - tb.top) + "px" : "0px");
    w.el.style.visibility = "hidden";
    w.el.classList.add("dk-max"); root.classList.add("dk-maxed");
    w.max = true;
    if (w.bMax) w.bMax.setAttribute("aria-label", "Restore " + w.app);
    await zoom(r, box(w.el.getBoundingClientRect()), 7);
    w.el.style.visibility = "";
    activate(w);
  }
  async function unmax(w, quick) {
    if (!w.max) return;
    const r = box(w.el.getBoundingClientRect());
    w.el.style.visibility = "hidden";
    w.el.classList.remove("dk-max");
    w.ph && w.ph.remove(); w.ph = null;
    w.max = false;
    if (!WINS.some((o) => o.max)) root.classList.remove("dk-maxed");
    if (w.bMax) w.bMax.setAttribute("aria-label", "Maximize " + w.app);
    if (!quick) await zoom(r, box(w.el.getBoundingClientRect()), 7);
    w.el.style.visibility = "";
  }

  // ---------- message boxes ----------
  const dlgs = [];
  let made = 0;
  function msgBox(title, msg, opts = {}) {
    const d = document.createElement("div");
    const id = "dk-m" + ++made;
    d.className = "win w95 dk-dlg";
    d.setAttribute("role", "alertdialog");
    d.setAttribute("aria-labelledby", id);
    d.innerHTML = `<div class="w95-title"><span>${esc(title)}</span><button type="button" class="b-x" aria-label="Close"></button></div>` +
      `<div class="dk-msg"><img src="${ICON("w95-error")}" alt="" width="48" height="48"><p id="${id}">${esc(msg)}</p></div>` +
      `<div class="dk-btns"><button type="button" class="dk-btn">OK</button></div>`;
    document.body.append(d);
    const k = opts.k || 0, step = innerWidth < 700 ? 14 : 30;
    const off = k ? (k - 4) * step : 0;
    const x = Math.max(0, Math.min((innerWidth - d.offsetWidth) / 2 + off, innerWidth - d.offsetWidth));
    const y = Math.max(8, Math.min((innerHeight - d.offsetHeight) / 2 + off, innerHeight - d.offsetHeight - 8));
    d.style.left = x + "px"; d.style.top = y + "px";
    const close = () => {
      const i = dlgs.indexOf(d); if (i >= 0) dlgs.splice(i, 1);
      d.remove();
      const top = dlgs[dlgs.length - 1];
      (top ? $(".dk-btn", top) : opts.back) && (top ? $(".dk-btn", top) : opts.back).focus({ preventScroll: true });
    };
    $(".dk-btn", d).addEventListener("click", close);
    $(".b-x", d).addEventListener("click", close);
    drag(d);
    dlgs.push(d);
    $(".dk-btn", d).focus({ preventScroll: true });
    beep();
    return d;
  }
  // drag a dialog by its title bar
  function drag(d) {
    const t = $(".w95-title", d);
    t.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button")) return;
      const sx = e.clientX - d.offsetLeft, sy = e.clientY - d.offsetTop;
      t.setPointerCapture(e.pointerId);
      const mv = (ev) => { d.style.left = (ev.clientX - sx) + "px"; d.style.top = Math.max(0, ev.clientY - sy) + "px"; };
      const up = () => { t.removeEventListener("pointermove", mv); t.removeEventListener("pointerup", up); };
      t.addEventListener("pointermove", mv); t.addEventListener("pointerup", up);
    });
  }
  let mi = 0, cascading = false;
  async function cascade(n, title, back) {
    if (cascading) return;
    cascading = true;
    for (let i = 0; i < n && dlgs.length < 40; i++) {
      msgBox(title || "Error", MSGS[mi++ % MSGS.length], { k: (dlgs.length % 9) + 1, back });
      await wait(anim ? 75 : 0);
    }
    cascading = false;
  }
  const closeAll = () => { while (dlgs.length) dlgs.pop().remove(); };
  // a short low "ding" for message boxes, made on the spot (no sound file), only after a click
  let ac = null;
  function beep() {
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
      o.type = "square"; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(440, t + 0.07);
      v.gain.setValueAtTime(0.025, t); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      o.connect(v).connect(ac.destination); o.start(t); o.stop(t + 0.23);
    } catch (e) {}
  }
  function closeWin(w) {
    w.closes = (w.closes || 0) + 1;
    if (dlgs.length || w.closes >= 3) cascade(dlgs.length ? 6 : 8, w.app, w.bX);
    else msgBox(w.app, w.joke, { back: w.bX });
  }

  // ---------- title bar buttons become real buttons ----------
  for (const w of WINS) {
    const t = $(".w95-title", w.el);
    t.removeAttribute("aria-hidden");
    const mk = (cls, label, fn) => {
      const old = $("." + cls, t); if (!old) return null;
      const b = document.createElement("button");
      b.type = "button"; b.className = cls; b.setAttribute("aria-label", label + " " + w.app);
      b.addEventListener("click", (e) => { e.stopPropagation(); fn(w); });
      old.replaceWith(b); return b;
    };
    w.bMin = mk("b-min", "Minimize", minimize);
    w.bMax = mk("b-max", "Maximize", toggleMax);
    w.bX = mk("b-x", "Close", closeWin);
    t.addEventListener("dblclick", (e) => { if (!e.target.closest("button")) toggleMax(w); });
    w.el.addEventListener("pointerdown", () => { if (active !== w) activate(w); });
  }

  // =================================================================== taskbar
  const bar = document.createElement("div");
  bar.className = "dk-taskbar";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", "Taskbar");
  bar.innerHTML = `<div class="dk-startwrap">
      <button type="button" class="dk-start" aria-haspopup="true" aria-expanded="false"><img src="${ICON("w95-flag")}" alt="" width="32" height="32">Start</button>
      <div class="dk-menu" hidden>
        <div class="band" aria-hidden="true">Matthew<b>95</b></div>
        <ul aria-label="Start menu">
          <li><a href="https://github.com/SeniorMatt"><img src="${ICON("github.png")}" alt="" width="32" height="32"><span><u>G</u>itHub</span></a></li>
          <li><a href="https://matthewo-0.itch.io"><img src="${ICON("w95-game")}" alt="" width="32" height="32"><span>My games on <u>i</u>tch.io</span></a></li>
          <li><a href="https://store.steampowered.com/app/4069270/"><img src="${ICON("w95-game")}" alt="" width="32" height="32"><span>Bit It on <u>S</u>team</span></a></li>
          <li class="sep" role="separator"></li>
          <li><button type="button" data-do="run"><img src="${ICON("w95-term")}" alt="" width="32" height="32"><span><u>R</u>un...</span></button></li>
          <li class="sep" role="separator"></li>
          <li><button type="button" data-do="shut"><img src="${ICON("w95-pc")}" alt="" width="32" height="32"><span>Sh<u>u</u>t Down...</span></button></li>
        </ul>
      </div>
    </div>
    <div class="dk-tasks"></div>
    <div class="dk-tray"><span class="dk-clock"></span><span class="tip" role="tooltip"></span></div>`;
  desk.append(bar);
  const start = $(".dk-start", bar), menu = $(".dk-menu", bar), tasks = $(".dk-tasks", bar);
  for (const w of WINS) {
    const b = document.createElement("button");
    b.type = "button"; b.className = "t-" + w.id; b.hidden = true;
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", w.task);
    b.innerHTML = `<img src="${ICON(w.icon)}" alt="" width="32" height="32"><span>${esc(w.task)}</span>`;
    b.addEventListener("click", () => {
      if (w.min) return restore(w, true);
      if (!w.opened) openWin(w);
      w.el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
      activate(w);
    });
    tasks.append(b); w.tbtn = b;
  }
  function sync() {
    for (const w of WINS) if (w.tbtn) w.tbtn.setAttribute("aria-pressed", String(active === w && !w.min));
  }

  // the clock: Almaty is UTC+5 all year
  const clock = $(".dk-clock", bar), tip = $(".dk-tray .tip", bar);
  const tick = () => {
    const d = new Date(Date.now() + 5 * 3600e3);
    const h = d.getUTCHours(), m = String(d.getUTCMinutes()).padStart(2, "0");
    clock.textContent = `${h % 12 || 12}:${m} ${h < 12 ? "AM" : "PM"}`;
    tip.textContent = "Almaty, " + d.toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
    clock.setAttribute("aria-label", "Time in Almaty: " + clock.textContent);
  };
  tick(); setInterval(tick, 20000);

  // the taskbar slides up the first time it shows; the iPod moves up while the bar covers the bottom of the
  // screen (the desktop is on screen, but its bottom end - where the bar finally rests - is still below)
  if (IO) {
    const end = document.createElement("i");
    end.className = "dk-end"; end.setAttribute("aria-hidden", "true");
    desk.append(end);
    let inDesk = false, endBelow = true, first = true;
    const set = () => root.classList.toggle("dk-bar", inDesk && endBelow);
    new IntersectionObserver(([e]) => {
      inDesk = e.isIntersecting; set();
      if (inDesk && first && anim) {
        first = false;
        bar.animate([{ translate: "0 100%" }, { translate: "0 0" }], { duration: 160, easing: "steps(4)" });
      }
    }).observe(desk);
    new IntersectionObserver(([e]) => { endBelow = !e.isIntersecting && e.boundingClientRect.top > 0; set(); }).observe(end);
  }

  // ---------- Start menu ----------
  const items = () => $$("a, button", menu);
  function toggleMenu(open, focusFirst) {
    open = open === undefined ? menu.hidden : open;
    menu.hidden = !open;
    start.setAttribute("aria-expanded", String(open));
    if (open && anim) menu.animate([{ clipPath: "inset(100% 0 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 120, easing: "steps(4)" });
    if (open && focusFirst) items()[0].focus();
  }
  start.addEventListener("click", (e) => toggleMenu(undefined, e.detail === 0));
  menu.addEventListener("keydown", (e) => {
    const list = items(), i = list.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); list[(i + 1) % list.length].focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); list[(i - 1 + list.length) % list.length].focus(); }
  });
  menu.addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]");
    toggleMenu(false);
    if (!b) return;
    if (b.dataset.do === "run") runBox();
    if (b.dataset.do === "shut") shutDown();
  });
  document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !e.target.closest(".dk-startwrap")) toggleMenu(false); });

  // ---------- Shut Down... ----------
  let shutting = null;
  function shutDown() {
    const dim = document.createElement("div");
    dim.className = "dk-dim";
    const d = document.createElement("div");
    d.className = "win w95 dk-dlg dk-shut";
    d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-labelledby", "dk-shut-h");
    d.innerHTML = `<div class="w95-title"><span id="dk-shut-h">Shut Down Windows</span><button type="button" class="b-x" aria-label="Close"></button></div>
      <div class="dk-msg"><img src="${ICON("w95-pc")}" alt="" width="48" height="48"><fieldset><legend>Are you sure you want to:</legend>
      <label><input type="radio" name="dk-sd" value="off" checked> Shut down the computer?</label>
      <label><input type="radio" name="dk-sd" value="re"> Restart the computer?</label></fieldset></div>
      <div class="dk-btns"><button type="button" class="dk-btn" data-v="yes"><u>Y</u>es</button><button type="button" class="dk-btn" data-v="no"><u>N</u>o</button></div>`;
    document.body.append(dim, d);
    d.style.left = Math.max(0, (innerWidth - d.offsetWidth) / 2) + "px";
    d.style.top = Math.max(8, (innerHeight - d.offsetHeight) / 2) + "px";
    const done = () => { dim.remove(); d.remove(); shutting = null; start.focus({ preventScroll: true }); };
    shutting = done;
    $(".b-x", d).addEventListener("click", done);
    $('[data-v="no"]', d).addEventListener("click", done);
    $('[data-v="yes"]', d).addEventListener("click", () => {
      const re = $("input:checked", d).value === "re";
      dim.remove(); d.remove(); shutting = null;
      re ? restart() : blackout();
    });
    drag(d);
    $('[data-v="yes"]', d).focus({ preventScroll: true });
  }
  function blackout() {
    const a = $(".ipod audio"), playing = a && !a.paused;
    a && a.pause();
    const o = document.createElement("div");
    o.className = "dk-off";
    o.setAttribute("role", "dialog"); o.setAttribute("aria-label", "Computer turned off"); o.tabIndex = -1;
    o.innerHTML = `<p>It's now safe to turn off<br>your computer.</p><small hidden>(click to turn it back on)</small>`;
    document.body.append(o);
    o.focus();
    const hint = setTimeout(() => { $("small", o).hidden = false; }, 2500);
    const wake = () => {
      clearTimeout(hint);
      o.removeEventListener("click", wake); o.removeEventListener("keydown", wake);
      o.className = "dk-off boot";
      o.innerHTML = "<p>Starting Matthew 95...</p>";
      setTimeout(() => { o.remove(); if (playing) a.play().catch(() => {}); start.focus({ preventScroll: true }); }, anim ? 900 : 0);
    };
    o.addEventListener("click", wake); o.addEventListener("keydown", wake);
  }
  function restart() {
    const o = document.createElement("div");
    o.className = "dk-off boot";
    o.innerHTML = "<p>Please wait while your computer restarts...</p>";
    document.body.append(o);
    try { sessionStorage.removeItem("mo-intro-seen"); sessionStorage.setItem("dk-restart", "1"); } catch (e) {}
    setTimeout(() => location.replace(location.pathname + location.search), 900);
  }
  try {
    if (sessionStorage.getItem("dk-restart")) { sessionStorage.removeItem("dk-restart"); history.scrollRestoration = "manual"; scrollTo(0, 0); }
  } catch (e) {}

  // =================================================================== Telnet you can type into
  const tw = WINS.find((w) => w.id === "telnet");
  const term = tw && $(".term", tw.el);
  let input = null;
  if (term) {
    const log = document.createElement("div");
    log.className = "tty-log"; log.setAttribute("aria-live", "polite");
    const hint = document.createElement("p");
    hint.className = "tty-hint"; hint.innerHTML = "Type <b>help</b> and press Enter.";
    const form = document.createElement("form");
    form.className = "tty";
    form.innerHTML = `<label for="dk-tty">matthew@thinkpad:~$</label><span class="tty-in"><input id="dk-tty" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><i class="cur" aria-hidden="true"></i></span>`;
    term.append(hint, log, form);
    input = $("input", form);
    const fit = () => { input.style.width = Math.max(1, input.value.length + 0.2) + "ch"; };
    input.addEventListener("input", fit);
    term.addEventListener("click", (e) => {
      if (e.target.closest("a, input") || String(getSelection())) return;
      input.focus({ preventScroll: true });
    });

    const A = (href, text) => ({ html: `<a href="${href}">${esc(text)}</a>` });
    const ART = {
      owl: ["   ,_,", "  (O,O)", "  (   )", "  -\"-\"-", "", "hoo. The owl from the top of the page says hi."],
      guitar: ["   _____", "  /  o  \\________________", " |  =|=  |_|_|_|_|_|_|_|_=@", "  \\_____/", "", "I taught myself guitar first. Then piano."],
    };
    const COLORS = ["#000", "#800000", "#008000", "#808000", "#000080", "#800080", "#008080", "#c0c0c0"];
    const ago = () => {
      const d = new Date(Date.now() + 5 * 3600e3);
      return d.toUTCString().replace("GMT", "+05 (Almaty)");
    };
    const CMDS = {
      help: () => ["Commands:", "  neofetch    about me", "  ls          my files", "  owl, guitar  pictures", "  kiri, kinoklip  my projects",
        "  sudo        try it", "  clear, exit", { dim: "There are a few secret ones too." }],
      neofetch: () => [{ pre: ["matthew@thinkpad", "----------------"].join("\n") },
        "OS:       Linux", "DE:       KDE Plasma", "Editor:   Neovim", "Laptops:  ThinkPad T61, T14s G2i", "Engine:   Godot 4 + C#",
        "Lives:    Almaty, Kazakhstan", "From:     Moscow", "Age:      17", "Uptime:   17 years",
        { html: COLORS.map((c) => `<span class="cl" style="background:${c}"></span>`).join("") }],
      ls: (a) => /games/.test(a) ? ["bit-it/   scroll-past-your-life/   jam-games/"] : ["games/   music/   dotfiles/   owl.txt   todo.txt"],
      cat: (a) => /owl/.test(a) ? CMDS.owl() : /todo/.test(a) ? ["1. get into a game dev uni in Germany", "2. learn German (in progress)", "3. Kinoklip 1.0", "4. sleep"]
        : [a ? `cat: ${a}: No such file` : "cat: what file?"],
      owl: () => [{ pre: ART.owl.slice(0, 4).join("\n") }, ART.owl[5]],
      guitar: () => [{ pre: ART.guitar.slice(0, 4).join("\n") }, ART.guitar[5]],
      kiri: () => ["Kiri: niri-style scrolling tiling for KWin. 160 stars.", A("https://github.com/SeniorMatt/kiri", "github.com/SeniorMatt/kiri")],
      kinoklip: () => ["Kinoklip: a fast video editor for Linux. Qt 6 + FFmpeg. 232 stars.", A("https://github.com/SeniorMatt/kinoklip", "github.com/SeniorMatt/kinoklip")],
      sudo: () => ["[sudo] password for guest: ********", "guest is not in the sudoers file.", "This incident will be reported to the owl."],
      whoami: () => ["guest", { dim: "I'm matthew. You're my guest. Welcome!" }],
      date: () => [ago()],
      godot: () => ["Godot is already open. It is always open."],
      nvim: () => ["I use Neovim every day.", { dim: "You can't exit it here either." }],
      vim: () => CMDS.nvim(),
      play: () => { dispatchEvent(new CustomEvent("ps1:play", { detail: { index: 0 } })); return ["Now playing: Inside of a Castle"]; },
      music: () => CMDS.play(),
      pwd: () => ["/home/matthew"],
      echo: (a) => [a],
      uname: () => ["Linux thinkpad 6.x #1 SMP x86_64 GNU/Linux"],
      clear: () => { log.textContent = ""; return []; },
      exit: () => { setTimeout(() => minimize(tw), 120); return ["logout", "Connection closed."]; },
    };
    const hist = []; let hi = 0;
    let busy = Promise.resolve();
    async function print(lines) {
      for (const l of lines) {
        let n;
        if (typeof l === "string") { n = document.createElement("div"); n.textContent = l; }
        else if (l.pre) { n = document.createElement("pre"); n.textContent = l.pre; }
        else if (l.dim) { n = document.createElement("div"); n.className = "dim"; n.textContent = l.dim; }
        else { n = document.createElement("div"); n.innerHTML = l.html; }
        log.append(n);
        if (anim) await wait(22);
      }
      while (log.childElementCount > 80) log.firstElementChild.remove();
      if (tw.max) tw.el.querySelector(".w95-field").scrollTop = 1e6;
      else form.scrollIntoView({ block: "nearest" });
    }
    function run(raw) {
      const line = raw.trim();
      hint.hidden = true;
      busy = busy.then(() => {
        const echo = document.createElement("div");
        echo.className = "echo";
        echo.innerHTML = `<b>matthew@thinkpad:~$</b> ${esc(line)}`;
        log.append(echo);
      });
      if (!line) return busy;
      const [cmd, ...rest] = line.split(/\s+/);
      const arg = rest.join(" ");
      const c = cmd.toLowerCase();
      if (/^(sudo\s+)?rm\s+-\w*r/i.test(line)) {
        busy = busy.then(() => print(["rm: cannot remove '/': Nice try."])).then(() => cascade(9, "Telnet", input));
        return busy;
      }
      const f = c === "sudo" ? CMDS.sudo : CMDS[c] || (c === "cd" ? () => [] : null);
      busy = busy.then(() => print(f ? f(arg) : [`bash: ${cmd}: command not found. Try 'help'.`]));
      return busy;
    }
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const v = input.value;
      if (v.trim()) hist.push(v);
      hi = hist.length;
      input.value = ""; fit();
      run(v);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi]; fit(); }
      else if (e.key === "ArrowDown" && hist.length) { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ""; fit(); }
      else if (e.key === "Tab" && input.value) {
        const m = Object.keys(CMDS).filter((k) => k.startsWith(input.value.toLowerCase()));
        if (m.length === 1) { e.preventDefault(); input.value = m[0] + " "; fit(); }
      } else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); log.textContent = ""; }
    });
    window.DK = Object.assign(window.DK || {}, { run });
  }
  function runBox() {
    if (!tw) return;
    if (tw.min) restore(tw, true); else tw.el.scrollIntoView({ block: "center", behavior: still ? "auto" : "smooth" });
    setTimeout(() => input && input.focus({ preventScroll: true }), still ? 0 : 450);
  }

  // =================================================================== reveals on scroll
  if (anim) {
    for (const w of WINS) {
      w.el.classList.add("dk-wait");
      const lines = w.id === "path" ? $$(".lvls > li", w.el)
        : w.id === "telnet" ? $$(".term > h3, .term .setup > div, .term .distros > li, .term > .os-note, .tty-hint, .tty", w.el)
        : $$(".np > h3, .np > p, .np .prs > li", w.el);
      lines.forEach((l) => l.classList.add("dk-line"));
      if (w.id === "path") { const st = $(".w95-status span", w.el); if (st) st.textContent = "0 object(s)"; }
      onSee(w.el, () => openWin(w), 0.2, 0.7);
    }
    // desktop icons pop in one by one with a two-frame squash
    const icons = $$(".dk-icons > li");
    icons.forEach((li) => li.classList.add("dk-line"));
    onSee($(".dk-icons"), async () => {
      for (const li of icons) {
        li.classList.remove("dk-line");
        li.animate([{ scale: "1.35 .6", translate: "0 12px" }, { scale: ".85 1.25", translate: "0 -10px" }, { scale: "1 1", translate: "0 0" }],
          { duration: 150, easing: "steps(3)" });
        await wait(85);
      }
    }, 0.3, 0.8);
  } else {
    WINS.forEach((w) => { w.opened = true; if (w.tbtn) w.tbtn.hidden = false; });
    $$(".w95-bar").forEach((b) => b.classList.add("dk-go"));
  }

  // =================================================================== keys
  addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (dlgs.length) { closeAll(); return; }
    if (shutting) { shutting(); return; }
    if (!menu.hidden) { toggleMenu(false); start.focus(); return; }
    const m = WINS.find((w) => w.max);
    if (m) unmax(m);
  });

  // for testing states: DK.min("telnet"), DK.max("notepad"), DK.error("notepad"), DK.cascade(), DK.start(), DK.shut()
  const W = (id) => WINS.find((w) => w.id === id);
  window.DK = Object.assign(window.DK || {}, {
    min: (id) => minimize(W(id)), max: (id) => maximize(W(id)), error: (id) => closeWin(W(id)),
    cascade: (n) => cascade(n || 8), start: () => toggleMenu(true), shut: shutDown, off: blackout,
  });
})();
