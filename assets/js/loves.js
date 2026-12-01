// "Things I love" (index.html #loves): when the kraft sheet first comes into view, the game clippings are
// dealt onto it one after another, moving like paper on twos (motion.js stopMo, 12 fps).
// Nothing happens with prefers-reduced-motion (motion.js does not set window.stopMo then); without JS the
// clippings are simply there.
(() => {
  const wall = document.querySelector(".fav-wall");
  if (!wall || !window.stopMo || !("IntersectionObserver" in window)) return;
  const clips = [...wall.querySelectorAll(".fclip > a")];
  const OUT = "cubic-bezier(.16, 1, .3, 1)";
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    clips.forEach((a, i) => {
      const r = parseFloat(getComputedStyle(a.parentElement).getPropertyValue("--r")) || 0;
      const side = i % 2 ? 1 : -1;
      window.stopMo(a, [
        { translate: `${side * 14}px -34px`, rotate: `${r * 3 + side * 6}deg`, scale: "1.12", opacity: 0 },
        { opacity: 1, offset: 0.15 },
        { translate: "0 0", rotate: `${r}deg`, scale: "1", opacity: 1 },
      ], { duration: 420, delay: 160 + i * 28, easing: OUT, fill: "backwards" });
    });
  }, { threshold: 0.15 });
  io.observe(wall);
})();
