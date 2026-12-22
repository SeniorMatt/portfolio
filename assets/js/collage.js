// The cut-and-paste layer, made from pieces of his Pinterest board: ransom-note buttons, headings whose letters drop in,
// the yawning cat. The looks and the loops are in collage.css.
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const letters = (el, cls) => {     // every letter in its own piece; the words stay whole for screen readers
    const label = el.textContent.trim().replace(/\s+/g, " "); let n = 0;
    const walk = (node) => { for (const c of [...node.childNodes]) {
      if (c.nodeType === 1) walk(c);
      else if (c.nodeType === 3) { const f = document.createDocumentFragment();
        for (const word of c.textContent.split(/(\s+)/)) { if (!word) continue; if (/^\s+$/.test(word)) { f.append(" "); continue; }
          const w = document.createElement("span"); w.className = "cw"; for (const ch of word) { const s = document.createElement("span"); s.className = cls; s.textContent = ch; s.style.setProperty("--n", n++); w.append(s); } f.append(w); }
        c.replaceWith(f); } } };
    walk(el); return label;
  };

  // "next" on About me and "meow": letters cut out of different magazines
  const ransom = (el) => { const label = letters(el, "rl"); [...el.querySelectorAll(".rl")].forEach((s, i) => s.classList.add("r" + (i * 5 + (i >> 1)) % 7)); return label; };
  document.querySelectorAll(".po-ransom").forEach((el) => { el.setAttribute("aria-label", ransom(el)); });
  const next = document.querySelector("#about-me > .w-next");
  if (next) { const b = next.querySelector("b"); next.setAttribute("aria-label", "Next: " + ransom(b)); }
  const cat = document.querySelector(".cat");
  if (cat) {
    ransom(cat.querySelector(".cat-say"));
    let off = 0;
    cat.addEventListener("click", () => { cat.classList.remove("on"); void cat.offsetWidth; cat.classList.add("on"); clearTimeout(off); off = setTimeout(() => cat.classList.remove("on"), 1900); meow(); });
    if (!still) { cat.classList.add("low"); new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { cat.classList.remove("low"); o.disconnect(); } }, { rootMargin: "0px 0px -120px" }).observe(cat.parentElement.querySelector(".ab-path") || cat); }
  }
  let ac = null;
  function meow() {                  // two bent notes through a band-pass that opens and closes, like a mouth
    if (window.SFX && !window.SFX.on) return;
    try {
      ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); const t = ac.currentTime, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(480, t); o.frequency.linearRampToValueAtTime(760, t + .16); o.frequency.exponentialRampToValueAtTime(390, t + .62);
      f.type = "bandpass"; f.Q.value = 3.2; f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(2100, t + .2); f.frequency.linearRampToValueAtTime(620, t + .62);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .05); g.gain.setValueAtTime(.16, t + .3); g.gain.linearRampToValueAtTime(0, t + .66);
      o.connect(f).connect(g).connect(ac.destination); o.start(t); o.stop(t + .7);
    } catch (e) {}
  }

  // headings: the letters fall into place each time the page opens
  if (still || !Element.prototype.animate) return;
  const HEAD = { work: "#work > h2", "about-me": "#about-h", taste: "#loves-h" };
  const sets = {};
  for (const [id, sel] of Object.entries(HEAD)) { const h = document.querySelector(sel); if (!h) continue; const label = letters(h, "hl-c"); h.setAttribute("aria-label", label); sets[id] = [...h.querySelectorAll(".hl-c")]; }
  addEventListener("worlds:show", (e) => (sets[e.detail.id] || []).forEach((s, i) => s.animate(
    [{ transform: `translateY(-1.4em) rotate(${i % 2 ? 24 : -20}deg)`, opacity: 0 }, { transform: "translateY(.08em) rotate(-3deg)", opacity: 1, offset: .7 }, { transform: "none", opacity: 1 }],
    { duration: 560, delay: 380 + i * 45, easing: "cubic-bezier(.3, .7, .3, 1)", fill: "backwards" })));
})();
