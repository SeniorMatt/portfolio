// "My taste" (index.html #taste): when the field first comes into view, the games rise out of the grass one
// after another, far rows first, moving on twos (motion.js stopMo, 12 fps).
// Nothing happens with prefers-reduced-motion (motion.js does not set window.stopMo then); without JS the
// games simply stand there.
(() => {
  const wall = document.querySelector(".fav-wall");
  if (!wall || !window.stopMo || !("IntersectionObserver" in window)) return;
  const clips = [...wall.querySelectorAll(".fclip > a")];
  const OUT = "cubic-bezier(.16, 1, .3, 1)";
  const io = new IntersectionObserver((es) => {
    if (!es.some((e) => e.isIntersecting)) return;
    io.disconnect();
    clips.forEach((a, i) => {
      window.stopMo(a, [
        { translate: "0 40%", scale: "1 .6", opacity: 0 },
        { opacity: 1, offset: 0.3 },
        { translate: "0 0", scale: "1", opacity: 1 },
      ], { duration: 500, delay: 160 + i * 30, easing: OUT, fill: "backwards" });
    });
  }, { threshold: 0.15 });
  io.observe(wall);
})();
