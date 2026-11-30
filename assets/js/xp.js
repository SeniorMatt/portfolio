/* xp.js: the Windows XP taskbar along the bottom of the page (see xp.css). Start opens a menu with every
   project and section; the section buttons jump; the one on screen looks pressed; the tray shows how far
   down the page you are. */
(() => {
  const root = document.documentElement;
  const I = "assets/img/";
  const SECTIONS = [
    ["top", "Start screen", null],
    ["work", "Work", I + "icons/w95-game.svg"],
    ["about", "About", I + "icons/w95-doc.svg"],
    ["opensource", "Linux", I + "icons/tux.png"],
    ["contact", "Contact", I + "icons/w95-app.svg"],
  ].filter(([id]) => document.getElementById(id));
  const GAMES = [
    ["bit-it", "Bit It", "my Steam game"],
    ["platformer", "Platformer", "prototype"],
    ["movement", "Movement", "prototype"],
    ["full-steam", "Full Steam", "game jam"],
    ["blenda-maniac", "Blend'a Maniac", "game jam"],
    ["scroll-past-your-life", "Scroll Past Your Life", "game jam"],
    ["kinoklip", "Kinoklip", "video editor"],
    ["kiri", "Kiri", "tool"],
  ];
  const LINKS = [
    ["https://github.com/SeniorMatt", "GitHub", I + "icons/github.png"],
    ["https://matthewo-0.itch.io", "itch.io", I + "icons/w95-game.svg"],
    ["https://store.steampowered.com/app/4069270/", "Bit It on Steam", I + "icons/w95-game.svg"],
  ];
  const h = (tag, attrs = {}, kids = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.append(...kids);
    return e;
  };
  const img = (src, alt = "") => h("img", { src, alt, width: 32, height: 32, decoding: "async", loading: "lazy" });

  // ---------- bar ----------
  const bar = h("nav", { class: "xp-bar", "aria-label": "Sections" });
  const start = h("button", { class: "xp-start", type: "button", "aria-expanded": "false", "aria-controls": "xp-menu" },
    [img(I + "icons/w95-flag.svg"), h("span", {}, ["start"])]);
  const tasks = h("div", { class: "xp-tasks" });
  const btn = {};
  for (const [id, name, icon] of SECTIONS) {
    if (!icon) continue;
    const a = h("a", { href: "#" + id }, icon ? [img(icon), h("span", {}, [name])] : [h("span", {}, [name])]);
    btn[id] = a; tasks.append(a);
  }
  const meter = h("i", { "aria-hidden": "true" });
  const pct = h("span", {}, ["0%"]);
  const tray = h("div", { class: "xp-tray", title: "How far down the page you are" }, [meter, pct]);
  bar.append(start, tasks, tray);

  // ---------- Start menu ----------
  const games = h("ul", { class: "games" }, [h("li", { class: "ttl" }, ["My games and tools"])]);
  for (const [slug, name, kind] of GAMES)
    games.append(h("li", {}, [h("a", { href: "projects/" + slug + ".html" },
      [img(I + "xp/" + slug + ".webp"), h("span", {}, [h("b", {}, [name]), h("small", {}, [kind])])])]));
  const places = h("ul", { class: "places" });
  for (const [id, name, icon] of SECTIONS) if (icon) places.append(h("li", {}, [h("a", { href: "#" + id }, [img(icon), name])]));
  places.append(h("li", { class: "sep", role: "separator" }));
  for (const [url, name, icon] of LINKS) places.append(h("li", {}, [h("a", { href: url, class: "ext" }, [img(icon), name])]));
  const menu = h("div", { class: "xp-menu", id: "xp-menu", hidden: "", role: "dialog", "aria-label": "Start menu" }, [
    h("header", {}, [h("img", { src: I + "xp/me.webp", alt: "", width: 52, height: 52 }), h("b", {}, ["Matthew"])]),
    h("div", { class: "xp-cols" }, [games, places]),
    h("footer", {}, [h("a", { href: "#top" }, [img(I + "icons/w95-pc.svg"), "Back to the start"])]),
  ]);

  const setOpen = (open, focus) => {
    menu.hidden = !open;
    start.setAttribute("aria-expanded", String(open));
    if (open && focus) menu.querySelector("a")?.focus();
    if (!open && focus) start.focus();
  };
  start.addEventListener("click", (e) => setOpen(menu.hidden, e.detail === 0));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setOpen(false, true); });
  addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && !start.contains(e.target)) setOpen(false); });

  document.body.append(menu, bar);
  root.classList.add("xp-on");

  // ---------- the section on screen looks pressed ----------
  const seen = new Map();
  const mark = () => {
    let best = null, top = -Infinity;
    for (const [id, y] of seen) if (y <= innerHeight * 0.5 && y > top) { top = y; best = id; }
    for (const [id, a] of Object.entries(btn)) a.setAttribute("aria-current", String(id === best));
  };
  // ---------- tray: how far down ----------
  let raf = 0;
  const tick = () => {
    raf = 0;
    const max = root.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    pct.textContent = Math.round(p * 100) + "%";
    meter.style.setProperty("--p", p.toFixed(3));
    seen.clear();
    for (const [id] of SECTIONS) seen.set(id, document.getElementById(id).getBoundingClientRect().top);
    mark();
  };
  addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
  addEventListener("resize", () => { if (!raf) raf = requestAnimationFrame(tick); });
  tick();
})();
