// story.js - About me: the notes stay in a plain, readable grid; each one flies in and sticks down when it
// first scrolls into view (a short drop with a little overshoot, one after the other). No pinning, nothing
// overlaps. Reduced motion: they are simply there.
(() => {
  const sec = document.querySelector("#about-me");
  if (!sec || !("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const items = [...sec.querySelectorAll(".ab-notes > li, .guitar-wrap")].filter((el) => !el.dataset.anim);
  items.forEach((el) => el.classList.add("st-wait"));
  let q = 0, qt = 0;
  const io = new IntersectionObserver((es) => {
    const now = performance.now();
    es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top).forEach((e) => {
      io.unobserve(e.target);
      q = now - qt > 400 ? 0 : q + 1; qt = now;              // notes that arrive together land one after another
      e.target.style.animationDelay = (q * 110) + "ms";
      e.target.classList.add("st-in");
      e.target.addEventListener("animationend", (ev) => { if (ev.target === e.target) e.target.classList.remove("st-in", "st-wait"); }, { once: true });   // edge.js takes over
    });
  }, { rootMargin: "0px 0px -12% 0px" });
  items.forEach((el) => io.observe(el));
})();
