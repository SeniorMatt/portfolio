// The editor's page side (only the local editor server adds it; the public site never has it).
(() => {
  const PE = window.__PE, html = document.documentElement; if (!PE || window.top !== window) return;
  const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const x in a) x.startsWith("on") ? (e[x] = a[x]) : e.setAttribute(x, a[x]); e.append(...k); return e; };
  const say = h("div", { class: "pe pe-say", hidden: "", role: "status" }); let sayT;
  const tell = (t, err) => { say.textContent = t; say.classList.toggle("err", !!err); say.hidden = false; clearTimeout(sayT); sayT = setTimeout(() => (say.hidden = true), err ? 7000 : 2600); };
  const WORDS = { stale: "The file changed, reloading", "nothing to undo": "Nothing to undo", "nothing to redo": "Nothing to redo", "already at the edge": "Already at the edge", "cannot edit this one": "This one can't be edited here" };
  async function post(what, body, raw) {
    const r = await fetch("/__edit/" + what, { method: "POST", body: raw ? body : JSON.stringify(body || {}) }).then((x) => x.json()).catch(() => ({ error: "The editor is not answering" }));
    if (r.error) { tell(WORDS[r.error] || r.error, true); if (r.error === "stale") setTimeout(reload, 900); throw new Error(r.error); }
    return r;
  }
  const reload = (id) => { document.querySelectorAll(".pe-panel, .pe-bar").forEach((e) => (e.inert = true));   // no clicks on a page that is going away
    sessionStorage.setItem("pe-y", JSON.stringify([location.pathname, scrollY, !!on, typeof id === "string" ? id : null])); location.reload(); };
  let on = false, cur = null, writing = null;
  const box = h("div", { class: "pe pe-box", hidden: "" }), hov = h("div", { class: "pe pe-box hover", hidden: "" });
  const place = (b, el) => { if (!el || !el.isConnected) { b.hidden = true; return; } const r = el.getBoundingClientRect(); b.hidden = !r.width; Object.assign(b.style, { left: r.left - 3 + "px", top: r.top - 3 + "px", width: r.width + 6 + "px", height: r.height + 6 + "px" }); };
  const target = (e) => (e.target.closest && !e.target.closest(".pe") ? e.target.closest("[data-e]") : null);
  async function op(name, extra = {}) {
    const r = await post("edit", { page: PE.page, ver: PE.ver, id: cur.dataset.e, op: name, ...extra });
    if (r.ver && name !== "src") PE.ver = r.ver;
    if (r.reload) reload(name === "html" || name === "copy" || name.startsWith("add") ? cur.dataset.e : null); return r;
  }

  // text: the source text goes into the box (not what scripts made of it), and back on finish
  async function write() {
    if (writing || !cur) return;
    const el = cur, r = await op("src"); const was = el.innerHTML; el.innerHTML = r.html; const start = el.innerHTML;
    el.contentEditable = "true"; el.focus(); writing = { el, was, start };
    tell("Type. Enter = new line, Esc = cancel, click outside = save");
  }
  async function finish(keep) {
    const w = writing; if (!w) return; writing = null; w.el.removeAttribute("contenteditable");
    if (!keep || w.el.innerHTML === w.start) { w.el.innerHTML = w.was; return; }
    const prev = cur; cur = w.el;
    try { const r = await op("html", { html: w.el.innerHTML }); if (!r.reload) { w.el.innerHTML = r.html; tell("Saved"); } } catch { w.el.innerHTML = w.was; }
    cur = prev && prev.isConnected ? prev : w.el; panelFor(cur);
  }
  addEventListener("keydown", (e) => {
    if (writing) {
      if (e.key === "Escape") { e.preventDefault(); finish(false); }
      else if (e.key === "Enter") { e.preventDefault(); document.execCommand("insertLineBreak"); }
      e.stopImmediatePropagation(); return;
    }
    if (!on || (e.target.closest && e.target.closest(".pe"))) return;
    if ((e.ctrlKey || e.metaKey) && e.code === "KeyZ") { e.preventDefault(); e.stopImmediatePropagation(); post(e.shiftKey ? "redo" : "undo").then(reload, () => {}); }
    else if (e.key === "Escape") pick(null);
  }, true);
  addEventListener("paste", (e) => { if (!writing) return; e.preventDefault(); e.stopImmediatePropagation(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }, true);

  // while editing, clicks choose things instead of working the site
  for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick", "touchstart", "touchend"]) addEventListener(t, (e) => {
    if (!on || (e.target.closest && e.target.closest(".pe"))) return;
    if (writing && writing.el.contains(e.target)) { e.stopImmediatePropagation(); if (t === "click" && e.target.closest("a")) e.preventDefault(); return; }
    e.stopImmediatePropagation(); if (e.cancelable && (/click/.test(t) || (t === "mousedown" && e.target.closest("img, a, button, input, select, summary, video, canvas")))) e.preventDefault();   // plain text can still be selected with the mouse
    if (t === "click") { if (writing) finish(true); else pick(target(e)); }
    if (t === "dblclick" && cur) write();
  }, { capture: true, passive: false });
  addEventListener("pointermove", (e) => { if (on && !writing) place(hov, target(e)); }, true);

  const ANIMS = [["", "default"], ["none", "none"], ["rise", "rise"], ["drop", "drop in"], ["pop", "pop"], ["slam", "slam"], ["left", "from the left"], ["right", "from the right"], ["fade", "fade in"], ["float", "float (loops)"], ["wiggle", "wiggle (loops)"], ["spin", "spin (loops)"]];
  const panel = h("div", { class: "pe pe-panel", hidden: "", style: "right:14px;top:60px" });
  const btn = (t, f, c = "") => h("button", { type: "button", class: c, onclick: f }, t);
  const run = (f) => () => Promise.resolve(f()).catch(() => {});
  const set = async (name, value) => { const r = await op("attr", { name, value }); value ? cur.setAttribute(name, value) : cur.removeAttribute(name); tell("Saved"); return r; };
  async function file() {
    const i = h("input", { type: "file", accept: "image/*" }); i.click();
    const f = await new Promise((ok) => (i.onchange = () => ok(i.files[0]))); if (!f) throw 0;
    return (await post("upload?name=" + encodeURIComponent(f.name), f, true)).src;
  }
  function panelFor(el) {
    place(box, el); panel.hidden = !el; if (!el) return;
    const img = el.tagName === "IMG" ? el : null, a = el.tagName === "A" ? el : null, media = /^(IMG|VIDEO|CANVAS|IFRAME)$/.test(el.tagName);
    const name = (el.getAttribute("alt") || el.textContent || el.className || el.tagName).trim().replace(/\s+/g, " ").slice(0, 42);
    const anim = h("select", { onchange: run(async () => { await set("data-anim", anim.value || null); if (window.SiteAnim) SiteAnim.play(el); }) }, ...ANIMS.map(([v, t]) => { const o = h("option", { value: v }, t); o.selected = (el.dataset.anim || "") === v; return o; }));
    const range = (lab, at, min, max, def, step) => { const out = h("span", {}, ""), i = h("input", { type: "range", min, max, step, value: el.getAttribute(at) || def, onchange: run(async () => { await set(at, i.value); if (window.SiteAnim) SiteAnim.play(el); }) }); const upd = () => (out.textContent = lab + ": " + i.value / 1000 + " s"); i.oninput = upd; upd(); return h("label", {}, out, i); };
    const size = h("input", { type: "range", min: .5, max: 2, step: .05, value: parseFloat(el.style.zoom) || 1, oninput: () => { el.style.zoom = size.value; place(box, el); }, onchange: run(async () => { await op("size", { value: size.value }); tell("Saved"); }) });
    panel.replaceChildren(
      h("h4", {}, name || "Element"), askBox(el),
      h("div", { class: "pe-row" }, ...(media ? [] : [btn("Edit text", run(write), "on")]), btn("Select parent", () => { const p = el.parentElement && el.parentElement.closest("[data-e]"); if (p) pick(p); })),
      ...(img ? [btn("Replace picture", run(async () => { const s = await file(); await set("src", (PE.page.includes("/projects/") ? "../" : "") + s); })), h("label", {}, "Picture description", h("input", { value: img.alt, onchange: function () { run(() => set("alt", this.value || " "))(); } }))] : []),
      ...(a ? [h("label", {}, "Link", h("input", { value: a.getAttribute("href") || "", onchange: function () { run(() => set("href", this.value))(); } }))] : []),
      h("label", {}, "Animation", anim), range("Duration", "data-anim-t", 150, 3000, 650, 50), range("Delay", "data-anim-d", 0, 2000, 0, 50),
      h("label", {}, "Size", size),
      h("div", { class: "pe-row" }, btn("↑ Up", run(() => op("up"))), btn("↓ Down", run(() => op("down"))), btn("Duplicate", run(() => op("copy")))),
      h("div", { class: "pe-row" }, btn("+ Text", run(() => op("add-text"))), btn("+ Picture", run(async () => { const src = await file(); await op("add-image", { src }); }))),
      btn("Delete", run(() => op("delete")), "bad"));
  }
  const pick = (el) => { marked = String(getSelection()).trim(); cur = el; motion.hidden = true; hov.hidden = true; panelFor(el); };

  // Ask Claude: a note about the picked element goes to the Claude session; the page reloads itself when it is done
  let marked = "";
  addEventListener("selectionchange", () => { const t = String(getSelection()).trim(); if (t && !(document.activeElement && document.activeElement.closest(".pe"))) marked = t; });
  const pathOf = (el) => { const p = []; for (let e = el; e && e !== document.body && p.length < 6; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + [...e.classList].slice(0, 3).map((c) => "." + c).join("")); return p.join(" > "); };
  function askBox(el) {
    const t = h("textarea", { rows: 3, placeholder: marked ? "Selected: “" + marked.slice(0, 60) + "”. What should change?" : "Tell Claude what to change here" });
    const go = btn("Ask Claude", run(async () => {
      const part = marked;
      await post("ask", { page: PE.page, el: el.dataset.e, path: pathOf(el), html: el.outerHTML.slice(0, 3000), selected: part, view: innerWidth + "x" + innerHeight, note: t.value });
      t.value = ""; tell("Sent to Claude"); watch();
    }), "go");
    t.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) go.click(); };
    return h("div", { class: "pe-ask" }, t, go);
  }
  const job = h("div", { class: "pe pe-job", hidden: "", role: "status" }); let watching = 0;
  const WAIT = { sent: "Waiting for Claude: ", working: "Claude is working on: " };
  async function watch() {
    clearTimeout(watching); const st = await fetch("/__edit/state").then((r) => r.json()).catch(() => null); if (!st) return;
    const seen = +sessionStorage.getItem("pe-seen") || 0, open = st.asks.filter((a) => a.status !== "done"), done = st.asks.filter((a) => a.status === "done" && a.id > seen).pop();
    if (done && !writing) { sessionStorage.setItem("pe-seen", done.id); sessionStorage.setItem("pe-reply", done.reply || "Done"); return reload(cur && cur.dataset.e); }
    const a = open.find((x) => x.status === "working") || open[0];
    job.hidden = !a; if (a) { job.textContent = WAIT[a.status] + a.note.slice(0, 80); watching = setTimeout(watch, 2000); }
  }

  // the site's own motion
  const motion = h("div", { class: "pe pe-panel", hidden: "", style: "right:14px;top:60px" });
  async function showMotion() {
    pick(null); const { settings } = await fetch("/__edit/state").then((r) => r.json());
    const N = { edge: "Cards bend at the screen edges", trail: "Cursor trail", pop: "Discs pop up again", drift: "Objects drift on scroll" };
    motion.replaceChildren(h("h4", {}, "Site animations"), h("span", {}, "0 = off, 1 = normal, 2 = strong"), ...Object.keys(settings).map((k) => {
      const i = h("input", { type: "range", min: 0, max: 2, step: .1, value: settings[k], onchange: run(async () => { await post("settings", { [k]: +i.value }); reload(); }) }); return h("label", {}, N[k] || k, i); }));
    motion.hidden = false;
  }

  const PAGES = [["/index.html", "Home"], ["/linux.html", "Linux"], ["/about.html", "About"], ["/contributions.html", "Contributions"], ["/projects/bit-it.html", "Bit It"], ["/projects/kinoklip.html", "Kinoklip"], ["/projects/kiri.html", "Kiri"], ["/projects/scroll-past-your-life.html", "Scroll Past"], ["/projects/blenda-maniac.html", "Blend’a Maniac"], ["/projects/full-steam.html", "Full Steam"], ["/projects/movement.html", "Movement"], ["/projects/platformer.html", "Platformer"]];
  const mode = btn("Edit", () => toggle(!on));
  const pub = btn("Publish", run(async () => { if (!confirm("Publish all changes to the live site? Everyone will see them.")) return; pub.disabled = true; tell("Publishing…"); try { await post("publish"); tell("Published. Live in a minute or two"); } finally { pub.disabled = false; } }), "go");
  const bar = h("div", { class: "pe pe-bar" }, mode,
    h("select", { "aria-label": "Page", onchange: function () { sessionStorage.setItem("pe-y", JSON.stringify([this.value, 0, on])); location.href = this.value; } }, ...PAGES.map(([v, t]) => { const o = h("option", { value: v }, t); o.selected = v === PE.page; return o; })),
    btn("↶ Undo", run(() => post("undo").then(reload))), btn("↷ Redo", run(() => post("redo").then(reload))), btn("Animations", run(showMotion)), pub);
  function toggle(v) { if (writing) finish(true); on = v; html.classList.toggle("pe-on", on); mode.classList.toggle("on", on); mode.textContent = on ? "Done" : "Edit"; if (!on) { pick(null); hov.hidden = true; } else tell("Click any text or picture"); }
  document.body.append(hov, box, panel, motion, bar, say, job); watch();
  { const t = sessionStorage.getItem("pe-reply"); if (t) { sessionStorage.removeItem("pe-reply"); setTimeout(() => tell("Claude: " + t), 900); } }
  const tick = () => { if (on) place(box, cur); requestAnimationFrame(tick); }; tick();
  try { const [p, y, o, id] = JSON.parse(sessionStorage.getItem("pe-y") || "[]"); sessionStorage.removeItem("pe-y"); if (p === PE.page || p === location.pathname) { const go = () => scrollTo({ top: y, behavior: "instant" }); go(); addEventListener("load", () => { go(); setTimeout(go, 600); }); if (o) toggle(true); if (o && id) setTimeout(() => pick(document.querySelector(`[data-e="${id}"]`)), 700); } } catch {}
})();
