// worlds.js - the site is a set of separate screens ("worlds"), one at a time, like tmux windows.
// A status bar is stuck to the bottom: the windows are numbered tabs (1 home, 2 games ...), keys 1-6 jump,
// arrows / the ‹ › buttons go to the next or previous one, and "menu" (or M, or `) opens a terminal where you
// can pick a place or type commands (some are not listed in "help").
// The worlds are the old long-page sections; the address keeps the #id, so old links still work.
// Hashes that are not a world (#kiri, #school ...) open the world that holds that element.
(() => {
  const W = [
    { id: "home", name: "home", path: "~", sel: ".hero-run" },
    { id: "work", name: "projects", path: "~/projects", sel: "#work" },
    { id: "about-me", name: "about me", path: "~/me", sel: "#about-me" },
    { id: "learning", name: "how I learned", path: "~/learned", sel: "#learning" },
    { id: "taste", name: "taste", path: "~/taste", sel: "#taste" },
    { id: "contact", name: "contact", path: "~/contact", sel: "#contact" },
  ];
  W.forEach((w) => (w.el = document.querySelector(w.sel)));
  if (W.some((w) => !w.el)) return;
  const root = document.documentElement, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const extra = { home: [".scroll-hint"], contact: [] };
  root.classList.add("worlds");
  let cur = null;

  // ---------------------------------------------------------------- status bar
  const bar = document.createElement("nav");
  bar.className = "w-bar"; bar.setAttribute("aria-label", "Pages");
  bar.innerHTML = `<button type="button" class="w-path" aria-label="Open the menu"><b>matthew@os</b>:<span></span>$</button>
    <ol>${W.map((w, i) => `<li><a href="#${w.id === "home" ? "top" : w.id}" data-w="${w.id}"><i>${i + 1}</i>${w.name}</a></li>`).join("")}</ol>
    <span class="w-step"><button type="button" data-d="-1" aria-label="Previous page">‹</button><button type="button" data-d="1" aria-label="Next page">›</button></span>
    <button type="button" class="w-open">menu</button>`;
  document.body.append(bar);

  // the "next" plate at the end of every world
  W.forEach((w, i) => {
    const n = W[(i + 1) % W.length];
    const a = document.createElement("a");
    a.className = "w-next"; a.href = "#" + (n.id === "home" ? "top" : n.id);
    a.innerHTML = `<span>next</span><b>${n.name}</b><i aria-hidden="true">→</i>`;
    (w.id === "contact" ? w.el.querySelector(".end-text") || w.el : w.el).append(a);
  });

  // ---------------------------------------------------------------- switching
  const wipe = document.createElement("div"); wipe.className = "w-wipe"; wipe.setAttribute("aria-hidden", "true");
  document.body.append(wipe);

  function worldOf(hash) {
    let id = (hash || "").replace(/^#/, "");
    id = ({ about: "about-me", games: "work", projects: "work", me: "about-me" })[id] || id;   // old links from the project pages
    if (!id || id === "top") return W[0];
    const hit = W.find((w) => w.id === id);
    if (hit) return hit;
    let t = null; try { t = document.getElementById(decodeURIComponent(id)); } catch (e) {}
    return (t && W.find((w) => w.el.contains(t))) || null;
  }
  function apply(w, target) {
    cur = w;
    W.forEach((o) => {
      const off = o !== w;
      o.el.classList.toggle("w-off", off);
      (extra[o.id] || []).forEach((s) => document.querySelectorAll(s).forEach((e) => e.classList.toggle("w-off", off)));
    });
    root.dataset.world = w.id;
    w.el.querySelectorAll("video[data-poster]").forEach((v) => { v.poster = v.dataset.poster; v.removeAttribute("data-poster"); });
    bar.querySelector(".w-path span").textContent = w.path;
    bar.querySelectorAll("ol a").forEach((a) => a.toggleAttribute("aria-current", a.dataset.w === w.id));
    document.title = w.id === "home" ? TITLE : `${w.name} · ${TITLE}`;
    if (target && target !== w.el) target.scrollIntoView({ block: "start" });
    else scrollTo({ top: 0, behavior: "instant" });
    dispatchEvent(new Event("resize")); dispatchEvent(new Event("scroll"));
    dispatchEvent(new CustomEvent("worlds:show", { detail: { id: w.id } }));
  }
  const TITLE = document.title;
  let busy = false, queued = null;
  // the pictures of a page that are on the first screen; wait for them so nothing pops in after the cover lifts
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
  async function settle(w) {
    const t0 = performance.now(), vh = innerHeight * 1.2;
    const onScreen = () => [...w.el.querySelectorAll("img")].filter((i) => { const r = i.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < vh; });
    await frame();
    const imgs = onScreen();
    imgs.forEach((i) => { i.loading = "eager"; });
    await Promise.race([
      Promise.all(imgs.map((i) => (i.complete && i.naturalWidth ? null : i.decode().catch(() => {})))),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
    await frame();
  }
  // after the first page is up: fetch the other pages' pictures quietly, one page after another
  addEventListener("load", () => setTimeout(() => {
    const rest = W.filter((o) => o !== cur);
    (function next() {
      const o = rest.shift(); if (!o) return;
      const imgs = [...o.el.querySelectorAll("img[loading=lazy]")];
      imgs.forEach((i) => { i.fetchPriority = "low"; i.loading = "eager"; });
      Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.addEventListener("load", r, { once: true }); i.addEventListener("error", r, { once: true }); })))).then(() => setTimeout(next, 200));
    })();
  }, 1500), { once: true });

  // what covers the screen on the way to each page: real things from that page (the movement is in worlds.css)
  const PIC = "assets/img/", PINS = ["meow", "navy", "when", "siamese", "catspace", "blackcat", "aliencat", "paint"];
  const COVER = {
    home: `<i class="w-bg"></i><img class="w-ob" alt="" src="${PIC}cloud-cut.webp"><img class="w-ob o2" alt="" src="${PIC}cloud-cut.webp">`,
    work: `<i class="w-bg"></i><img class="w-ob" alt="" src="${PIC}space/saturn-warm.webp">`,
    "about-me": `<i class="w-bg"></i>${PINS.map((n, i) => `<img class="w-pin" alt="" src="${PIC}pins/${n}.webp" style="--i:${i};--r:${[-7, 5, -4, 8, 6, -8, 4, -5][i]}deg">`).join("")}`,
    taste: `<i class="w-bg"></i><img class="w-ob" alt="" src="${PIC}big-cd.webp">`,
    contact: `<i class="w-bg"></i><img class="w-ob" alt="" src="${PIC}hill-torn.webp">`,
  };
  addEventListener("load", () => setTimeout(() => {   // ready before the first switch
    for (const f of ["cloud-cut", "space/saturn-warm", "space/stars", "big-cd", "hill-torn", "learn/sky", "pins/clouds", ...PINS.map((n) => "pins/" + n)]) new Image().src = PIC + f + ".webp";
  }, 600), { once: true });

  // the way into "How I learned": a Windows 95 copy window. The files fly over while the page loads behind it, then it says
  // "Copy complete", throws confetti and opens up into the page. No button to press.
  function copyWindow() {
    const N = 24, FILES = ["scratch/", "minecraft-mods/", "unity/", "godot-4-mono/", "notes.txt"], ICON = "assets/img/icons/w95-folder.svg";
    wipe.innerHTML = `<div class="win w95 w-copy"><div class="w95-title"><span>~/matthew/path</span><b class="b-min"></b><b class="b-max"></b><b class="b-x"></b></div>
      <div class="w95-menu"><span><u>F</u>ile</span><span><u>E</u>dit</span><span><u>V</u>iew</span><span><u>H</u>elp</span></div>
      <div class="w95-field inst"><p class="inst-big">WAIT!!!</p>
        <div class="cp-row"><div class="cp-fold"><img alt="" src="${ICON}"><span>Downloads</span></div><div class="cp-lane">${'<i class="cp-sheet"></i>'.repeat(4)}</div><div class="cp-fold"><img alt="" src="${ICON}"><span>~/matthew/path</span></div></div>
        <p class="inst-now">Copying…</p><p class="inst-from"></p><div class="inst-bar">${"<i></i>".repeat(N)}</div>
        <p class="inst-meta"><span class="inst-eta"></span><span class="inst-pct"></span></p></div>
      <div class="w95-status"><span>Copying ${FILES.length} file(s)…</span></div></div>`;
    const $ = (s) => wipe.querySelector(s), blocks = [...$(".inst-bar").children], sheets = [...$(".cp-lane").children];
    let k = 0, p = 0, loaded = false;
    const paint = () => {
      const lane = Math.max(0, $(".cp-lane").clientWidth - 26);
      sheets.forEach((e, i) => { const f = ((k + i * 3) % 12) / 11;
        e.style.transform = `translate(${Math.round(f * lane / 2) * 2}px, ${-Math.round(Math.sin(Math.PI * f) * 25) * 2}px) rotate(${Math.round((f - .5) * 4) * 15}deg)`; e.style.opacity = f < .05 || f > .96 ? 0 : 1; });
      blocks.forEach((b, i) => b.classList.toggle("on", i < Math.floor(p * N)));
      $(".inst-from").textContent = FILES[Math.min(FILES.length - 1, Math.floor(p * FILES.length))];
      $(".inst-pct").textContent = Math.round(p * 100) + "%";
      $(".inst-eta").textContent = "Estimated time left: " + (p >= 1 ? "0 seconds" : k % 12 < 9 ? Math.ceil((1 - p) * 9) + " seconds" : "2 minutes 10 seconds");
    };
    paint();
    const id = setInterval(() => { k++; p = Math.min(loaded ? 1 : .92, p + .085); paint(); }, 1000 / 12);   // on twos, like the real one
    return {
      run: () => new Promise((r) => setTimeout(r, 650)),
      done: async () => {
        loaded = true; clearInterval(id); p = 1; k = 5; paint();
        $(".inst-now").textContent = "Copy complete."; window.SFX?.play("setup");
        const box = $(".inst"), W0 = box.clientWidth, H0 = box.clientHeight;
        ["#000080", "#008080", "#ffff00", "#ff0000", "#c0c0c0"].forEach((c, j) => { for (let i = 0; i < 5; i++) {
          const b = document.createElement("i"), a = (i * 5 + j) / 25 * Math.PI * 2 + Math.random() * .3, d = .35 + Math.random() * .6; b.className = "inst-bit"; b.style.background = c; box.append(b);
          b.animate([{ translate: "0 0" }, { translate: `${Math.round(Math.cos(a) * d * W0 / 2)}px ${Math.round(Math.sin(a) * d * H0 / 2)}px` }], { duration: 420, easing: "steps(7, jump-end)", fill: "forwards" }); } });
        await new Promise((r) => setTimeout(r, 520));
      },
    };
  }

  function go(w, target, push = true) {
    if (!w) return;
    if (busy) { queued = [w, target, push]; return; }              // pressed again mid-switch: do it right after
    if (push) {
      const h = "#" + (target && target !== w.el ? target.id : w.id === "home" ? "top" : w.id);
      if (location.hash !== h) history.pushState(null, "", w.id === "home" && !target ? location.pathname + location.search : h);
    }
    if (w === cur) { if (target) target.scrollIntoView({ block: "start", behavior: still ? "auto" : "smooth" }); else scrollTo({ top: 0, behavior: still ? "auto" : "smooth" }); return; }
    window.SFX?.play("page");
    if (still || !cur) { apply(w, target); return; }
    busy = true;
    const d = W.indexOf(w) > W.indexOf(cur) ? 1 : -1;
    wipe.style.setProperty("--d", d);
    wipe.dataset.to = w.id;
    const copy = w.id === "learning" ? copyWindow() : null;
    if (!copy) wipe.innerHTML = COVER[w.id] || "";
    wipe.className = "w-wipe in";
    // behind the cover: show the page, then wait (at most 1.5 s) until the pictures on screen are in and drawn
    setTimeout(async () => {
      apply(w, target);
      await Promise.all([settle(w), copy && copy.run()]);
      if (copy) await copy.done();
      wipe.className = "w-wipe out";
      setTimeout(() => { wipe.className = "w-wipe"; wipe.textContent = ""; busy = false; if (queued) { const q = queued; queued = null; go(...q); } }, w.id === "learning" ? 440 : 620);
    }, w.id === "learning" ? 400 : 560);
  }
  const step = (d) => go(W[(W.indexOf(cur) + d + W.length) % W.length]);

  addEventListener("popstate", () => { const w = worldOf(location.hash); if (w) go(w, null, false); });
  addEventListener("hashchange", () => {
    const w = worldOf(location.hash); if (!w) return;
    const id = location.hash.slice(1), t = id && !W.some((o) => o.id === id) ? document.getElementById(id) : null;
    if (w !== cur) go(w, t, false);
  });

  // every in-page link to a world (or to something inside one) switches worlds
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const id = a.getAttribute("href").slice(1);
    const w = worldOf("#" + id);
    if (!w) return;
    const t = id && id !== "top" && !W.some((o) => o.id === id) ? document.getElementById(id) : null;
    if (t && t.closest(".case, [data-case]")) return;        // the game cases open themselves (caseview.js)
    e.preventDefault(); closeMenu(); go(w, t);
  }, true);

  bar.addEventListener("click", (e) => {
    const s = e.target.closest("[data-d]"); if (s) step(+s.dataset.d);
    if (e.target.closest(".w-open, .w-path")) openMenu();
  });

  const typing = (e) => e.target.closest && e.target.closest("input, textarea, select, [contenteditable]");
  const modal = () => root.classList.contains("fb-on") || !!document.querySelector(".cv-open, .case-open, dialog[open]");
  addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (menu.classList.contains("on")) return;
    if (typing(e) || modal()) return;
    if (/^[1-6]$/.test(e.key)) { go(W[+e.key - 1]); e.preventDefault(); }
    else if (e.key === "m" || e.key === "M" || e.key === "`") { openMenu(); e.preventDefault(); }
    else if (e.key === "ArrowRight" && e.shiftKey) step(1);
    else if (e.key === "ArrowLeft" && e.shiftKey) step(-1);
  });

  // ---------------------------------------------------------------- the terminal menu
  const menu = document.createElement("div");
  menu.className = "w-menu"; menu.setAttribute("role", "dialog"); menu.setAttribute("aria-modal", "true"); menu.setAttribute("aria-label", "Menu");
  menu.innerHTML = `<div class="w-term">
    <p class="w-head"><span>matthew@os: ~</span><button type="button" class="w-x" aria-label="Close">×</button></p>
    <div class="w-out" aria-live="polite"></div>
    <ul class="w-list">${W.map((w, i) => `<li><button type="button" data-w="${w.id}"><i>${i + 1}</i>${w.name}<span>${w.path}</span></button></li>`).join("")}</ul>
    <form class="w-cmd"><label><b>$</b> <input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type a command" placeholder="type help"></label></form>
  </div>`;
  document.body.append(menu);
  const out = menu.querySelector(".w-out"), input = menu.querySelector("input"), list = [...menu.querySelectorAll(".w-list button")];
  let back = null, sel = 0;
  function openMenu() {
    if (menu.classList.contains("on")) return;
    back = document.activeElement; menu.classList.add("on"); root.classList.add("w-menu-on");
    sel = Math.max(0, W.indexOf(cur)); mark();
    window.SFX?.play("select");
    setTimeout(() => (matchMedia("(pointer: coarse)").matches ? list[sel] : input).focus(), 30);
  }
  function closeMenu() {
    if (!menu.classList.contains("on")) return;
    menu.classList.remove("on"); root.classList.remove("w-menu-on");
    if (back && back.focus) back.focus({ preventScroll: true });
  }
  const mark = () => list.forEach((b, i) => b.classList.toggle("sel", i === sel));
  menu.addEventListener("click", (e) => {
    if (e.target === menu || e.target.closest(".w-x")) return closeMenu();
    const b = e.target.closest(".w-list button"); if (b) { closeMenu(); go(W.find((w) => w.id === b.dataset.w)); }
  });
  menu.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); return closeMenu(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault(); sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + W.length) % W.length; mark();
      if (document.activeElement !== input) list[sel].focus();
    } else if (e.key === "Enter" && document.activeElement === input && !input.value.trim()) {
      e.preventDefault(); closeMenu(); go(W[sel]);
    } else if (/^[1-6]$/.test(e.key) && document.activeElement === input && !input.value) {
      e.preventDefault(); closeMenu(); go(W[+e.key - 1]);
    } else if (e.key === "Tab") {                                 // keep focus inside
      const f = [...menu.querySelectorAll("button, input")]; const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });

  const print = (cmd, text) => {
    const p = document.createElement("pre");
    p.innerHTML = `<b>$</b> ${esc(cmd)}\n${text}`;
    out.append(p);
    while (out.children.length > 6) out.firstChild.remove();
    out.scrollTop = out.scrollHeight;
  };
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const nav = (id) => () => { closeMenu(); go(W.find((w) => w.id === id)); return null; };
  const open = (url) => () => { closeMenu(); location.href = url; return null; };
  const PROJ = { "bit-it": "bit-it", kinoklip: "kinoklip", kiri: "kiri", "full-steam": "full-steam", "blenda": "blenda-maniac",
    "blenda-maniac": "blenda-maniac", movement: "movement", platformer: "platformer", "scroll-past": "scroll-past-your-life" };
  const C = {
    help: () => "1-6 or a name    go there\nls               what is here\ncd <place>       go there too\nopen <game>      a game's own page\nmusic            play / pause the music\nsnow             let it snow\ntheme <name>     change how everything looks\nclear            clean this screen\nexit             close (or Esc)\n\nthere are more. try things.",
    ls: () => W.map((w) => w.path.replace("~/", "") + "/").join("  ").replace("~/", "") + "\n" + Object.keys(PROJ).filter((k) => k !== "blenda").join("  "),
    cd: (a) => { const t = (a || "").replace(/^~\/?|\/$/g, ""); if (!t || t === "..") return nav("home")(); const w = W.find((o) => o.path === "~/" + t || o.name === t || o.id === t); return w ? nav(w.id)() : `cd: ${t}: no such page`; },
    open: (a) => PROJ[a] ? open(`projects/${PROJ[a]}.html`)() : `open: which one? ${Object.keys(PROJ).filter((k) => k !== "blenda").join(", ")}`,
    whoami: () => "matthew. 17. Almaty.\nI make games in Godot with C#.",
    pwd: () => "/home/matthew/" + (cur ? cur.path.replace(/^~\/?/, "") : ""),
    music: () => { const b = document.querySelector(".ipod .play"); if (b) { b.click(); return "♪"; } return "no music here"; },
    snow: () => { if (window.SNOW) { window.SNOW.toggle(); return window.SNOW.on ? "it's snowing" : "snow stopped"; } return "no snow today"; },
    clear: () => { out.textContent = ""; return null; },
    exit: () => { closeMenu(); return null; },
    linux: open("linux.html"),
    github: open("https://github.com/SeniorMatt"),
    telegram: open("https://t.me/MatthewsWorkspace"),
    mail: open("mailto:matthew.prakhov@gmail.com"),
    sudo: () => "matthew is not in the sudoers file. this incident will be reported.",
    "rm": (a) => a && a.includes("-rf") ? (document.body.animate([{ transform: "none" }, { transform: "translate(6px,-4px)" }, { transform: "translate(-8px,3px)" }, { transform: "none" }], { duration: 300 }), "nice try") : "rm: missing operand",
    vim: () => "you are now stuck here forever. (Esc still works.)",
    godot: () => "Godot 4, C#. the engine I use for everything now.",
    unity: () => "we had a good run. 2022 - 2025.",
    owl: () => "  ,___,\n  (O,O)\n  /)  )\n---\"-\"---",
    hello: () => "hi :)", hi: () => "hello :)",
    date: () => new Date().toDateString(),
    neofetch: () => "matthew@os\n----------\nage: 17\nhome: Almaty\nengine: Godot + C#\nalso: C, Qt\nlanguages: ru, en, de (learning)\nmusic: guitar, piano",
  };
  // ---- themes: the whole site in another light, remembered for next time
  const THEMES = { aero: "the normal one", night: "after dark", sunset: "golden hour", pink: "everything pink", mono: "old photo", "98": "grey boxes" };
  const setTheme = (n) => {
    const h = document.documentElement;
    if (!n || n === "aero" || n === "off" || n === "normal") { delete h.dataset.theme; try { localStorage.removeItem("theme"); } catch (e) {} return; }
    h.dataset.theme = n; try { localStorage.setItem("theme", n); } catch (e) {}
  };
  C.theme = (a) => {
    const cur = document.documentElement.dataset.theme || "aero";
    if (!a) return "theme <name>\n" + Object.entries(THEMES).map(([k, v]) => (k === cur ? "* " : "  ") + k.padEnd(8) + v).join("\n");
    if (!THEMES[a] && a !== "off") return `theme: no "${a}". try: ${Object.keys(THEMES).join(", ")}`;
    setTheme(a); closeMenu(); return null;                         // shut the menu so the new look is seen
  };
  C.set = C.theme;
  // ---- small jokes
  const typed = [];
  C.history = () => typed.slice(-12).map((h, i) => String(i + 1).padStart(4) + "  " + h).join("\n") || "nothing yet";
  C.echo = (a) => a || "";
  C.ping = () => "pong";
  C.reboot = () => { closeMenu(); setTimeout(() => location.reload(), 150); return null; };
  C.bsod = () => {
    closeMenu();
    const d = document.createElement("div"); d.className = "w-crash"; d.setAttribute("role", "alert");
    d.innerHTML = "<div><b> matthew-os </b>\n\nA fatal exception 0E has occurred at 0028:C0011E36.\nThe current page will be terminated.\n\n*  Press any key to go back.\n*  Press CTRL+ALT+DEL again to lose all unsaved games.\n\nPress any key to continue _</div>";
    document.body.append(d); window.SFX?.play("back");
    const bye = (e) => { if (e && e.type === "keydown") { e.preventDefault(); e.stopPropagation(); } d.remove(); removeEventListener("keydown", bye, true); };
    setTimeout(() => { addEventListener("keydown", bye, true); d.addEventListener("pointerdown", bye); }, 400);
    return null;
  };
  const ERRS = ["Not enough sleep to complete this operation.", "Game jam ends in 2 hours. Continue anyway?", "Unity was moved to the Recycle Bin.",
    "Kinoklip is still rendering. Please wait.", "Godot is not responding. It is building C#.", "Cannot open Homework.docx: file was never created."];
  let errs = 0;
  const errorBox = (x, y) => {
    if (errs >= 14) { document.querySelectorAll(".w-err").forEach((e) => e.remove()); errs = 0; return; }
    errs++;
    const b = document.createElement("div"); b.className = "w-err"; b.setAttribute("role", "alertdialog");
    b.style.left = Math.max(4, Math.min(innerWidth - 334, x)) + "px"; b.style.top = Math.max(4, Math.min(innerHeight - 160, y)) + "px";
    b.innerHTML = `<header>Error<button aria-label="Close">×</button></header><p>${ERRS[(errs - 1) % ERRS.length]}</p><footer><button>OK</button></footer>`;
    document.body.append(b); window.SFX?.play("back");
    b.querySelector("header button").onclick = () => { b.remove(); errs = Math.max(0, errs - 1); };
    b.querySelector("footer button").onclick = () => { const r = b.getBoundingClientRect(); b.remove(); errorBox(r.left + 26, r.top + 26); errorBox(r.left - 40 + Math.random() * 120, r.top + 60 + Math.random() * 60); };
  };
  C.error = () => { closeMenu(); errorBox(innerWidth / 2 - 165, innerHeight / 2 - 90); return null; };
  // konami code anywhere: the themes go round
  { const K = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "b", "a"]; let k = 0;
    addEventListener("keydown", (e) => {
      k = e.key === K[k] || e.key.toLowerCase() === K[k] ? k + 1 : e.key === K[0] ? 1 : 0;
      if (k === K.length) { k = 0; const n = Object.keys(THEMES), i = n.indexOf(document.documentElement.dataset.theme || "aero"); setTheme(n[(i + 1) % n.length]); window.SFX?.play("select"); }
    }); }
  C.cls = C.clear; C.quit = C.exit; C.q = C.exit; C.home = nav("home"); C.games = nav("work"); C.projects = nav("work"); C.work = nav("work");
  C.about = nav("about-me"); C.me = nav("about-me"); C.learned = nav("learning"); C.taste = nav("taste"); C.contact = nav("contact");
  menu.querySelector(".w-cmd").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = input.value.trim(); input.value = "";
    if (!raw) return;
    const [c, ...rest] = raw.replace(/^\//, "").toLowerCase().split(/\s+/), a = rest.join(" ");
    typed.push(raw);
    let r;
    if (/^[1-6]$/.test(c)) r = nav(W[+c - 1].id)();
    else if (C[c]) r = C[c](a);
    else { const w = W.find((o) => o.name === raw.toLowerCase()); r = w ? nav(w.id)() : `${c}: command not found. try help`; }
    if (r != null) print(raw, esc(r));
    window.SFX?.play("select");
  });

  // ---------------------------------------------------------------- start
  const first = worldOf(location.hash) || W[0];
  const id0 = location.hash.slice(1), t0 = id0 && !W.some((o) => o.id === id0) && id0 !== "top" ? document.getElementById(id0) : null;
  apply(first, null);
  if (t0) {                                                        // again once pictures have their sizes
    const to = () => t0.scrollIntoView({ block: "start" });
    requestAnimationFrame(to);
    if (document.readyState !== "complete") addEventListener("load", () => setTimeout(to, 60), { once: true });
  }
  window.WORLDS = { go: (id) => go(W.find((w) => w.id === id)), step, open: openMenu, close: closeMenu, get cur() { return cur && cur.id; } };
})();
