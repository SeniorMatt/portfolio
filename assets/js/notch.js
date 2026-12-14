// notch.js - the case file hangs from the top of the screen as a small pill (notch.css). Hover the top edge or
// the pill (tap it on a phone) and it opens into the cork board; leave it, click outside, press Esc or pick a pin
// and it closes again.
(() => {
  const n = document.querySelector(".notch");
  if (!n) return;
  const zone = document.querySelector(".notch-zone"), pill = n.querySelector(".notch-pill"), panel = n.querySelector(".notch-panel");
  let open = false, t = 0, t2 = 0;
  const mouse = (e) => e.pointerType === "mouse";
  function show() {
    clearTimeout(t); clearTimeout(t2);
    if (open) return;
    open = true;
    n.style.setProperty("--pw", pill.offsetWidth + "px");
    n.classList.remove("closing"); n.classList.add("show");
    pill.setAttribute("aria-expanded", "true");
    panel.getBoundingClientRect();                       // laid out closed first, so the opening animates
    requestAnimationFrame(() => open && n.classList.add("open"));
  }
  function hide(now) {
    clearTimeout(t);
    t = setTimeout(() => {
      if (!open) return;
      open = false;
      n.classList.add("closing"); n.classList.remove("open");
      pill.setAttribute("aria-expanded", "false");
      t2 = setTimeout(() => { if (!open) n.classList.remove("show", "closing"); }, 320);
    }, now ? 0 : 280);
  }
  zone.addEventListener("pointerenter", (e) => mouse(e) && show());
  zone.addEventListener("pointerleave", (e) => mouse(e) && hide());
  pill.addEventListener("pointerenter", (e) => mouse(e) && show());
  n.addEventListener("pointerenter", (e) => { if (mouse(e) && open) clearTimeout(t); });
  n.addEventListener("pointerleave", (e) => mouse(e) && hide());
  pill.addEventListener("click", () => (open ? hide(true) : show()));
  document.addEventListener("pointerdown", (e) => { if (open && !n.contains(e.target)) hide(true); }, true);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && open) { hide(true); pill.focus(); } });
  panel.addEventListener("click", (e) => { if (e.target.closest("a[href]")) hide(true); });
})();
