/* How I learned: the clips play only while they are on screen (and never with reduced motion). */
(function () {
  var vids = document.querySelectorAll(".case-learn .ln-vid");
  if (!vids.length || matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      var v = e.target;
      if (e.isIntersecting) { v.preload = "auto"; var p = v.play(); if (p && p.catch) p.catch(function () {}); }
      else v.pause();
    });
  }, { threshold: 0.25 });
  vids.forEach(function (v) { io.observe(v); });
})();

/* How I learned, the Y2K scene: you scroll up out of the sky into space. The dark comes down from the top, the
   title turns white, a NASA astronaut drifts past and the Earth rises. Then the lineup (the level you are on gets
   the starburst) and the catalogue pages. Everything follows the scroll (scrub.js), nothing runs on a timer. */
(function () {
  var S = window.Scrub, root = document.documentElement;
  if (!S || S.reduced || !root.classList.contains("mo")) return;
  var cl = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var sub = function (k, a, b) { return cl((k - a) / (b - a)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };
  var out = function (t) { return 1 - Math.pow(1 - t, 3); };
  var inout = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  var sky = document.querySelector(".case-learn .ln-sky");
  if (sky) {
    var st = sky.querySelector(".ln-stage"), q = function (s) { return st.querySelector(s); };
    var cloud = q(".ln-cloud"), deep = q(".ln-deep"), earth = q(".ln-earth"), astro = q(".ln-astro");
    var head = q(".ln-head"), title = q(".ln-title"), deck = q(".ln-deck"), credit = q(".ln-credit");
    var W = 1, H = 1, last = 0;
    var draw = function (k) {
      last = k;
      var d = inout(sub(k, 0, 0.62)), e = out(sub(k, 0.3, 0.88)), w = sub(k, 0.27, 0.3);
      cloud.style.transform = "translate3d(0," + (k * 0.32 * H).toFixed(1) + "px,0)";
      cloud.style.opacity = (1 - sub(k, 0.32, 0.66)).toFixed(3);
      deep.style.transform = "translate3d(0," + mix(-1.1 * H, 0.62 * H, d).toFixed(1) + "px,0)";
      earth.style.transform = "translate3d(0," + mix(110, 68, e).toFixed(2) + "%,0)";
      var x = mix(0.62, 0.6, k) + Math.sin(k * Math.PI * 2) * 0.025, y = mix(0.42, 0.24, out(k));
      astro.style.transform = "translate3d(" + (x * W).toFixed(1) + "px," + (y * H).toFixed(1) + "px,0) rotate(" +
        mix(-24, 12, k).toFixed(2) + "deg) scale(" + mix(0.62, 1, out(k)).toFixed(3) + ")";
      head.style.transform = "translate3d(0," + (-k * 0.12 * H).toFixed(1) + "px,0)";
      var c = Math.round(255 * w);
      title.style.color = "rgb(" + c + "," + c + "," + c + ")";
      var f = out(sub(k, 0.5, 0.72));
      deck.style.opacity = f.toFixed(3);
      deck.style.transform = "translate3d(0," + ((1 - f) * 36).toFixed(1) + "px,0)";
      credit.style.opacity = sub(k, 0.72, 0.9).toFixed(3);
    };
    var size = function () { W = st.clientWidth; H = st.clientHeight; draw(last); };
    size();
    addEventListener("resize", size, { passive: true });
    S.on(sky, draw, { range: "pin", smooth: 0.2 });
  }

  // the lineup: the level you are on gets the acid starburst, which turns with the scroll in held steps
  var lv = document.querySelector(".case-learn .lvls");
  if (lv) {
    var items = lv.querySelectorAll("li"), on = -1;
    S.on(lv, function (t, p) {
      lv.style.setProperty("--rot", (t * 40).toFixed(1) + "deg");
      var i = Math.min(items.length - 1, Math.floor(sub(p, 0.22, 0.72) * items.length));
      if (i !== on) { if (on >= 0) items[on].classList.remove("on"); items[i].classList.add("on"); on = i; }
    }, { range: "cover", steps: 12 });
  }

  // the facts and the opening words slide up as they come in
  document.querySelectorAll(".case-learn .ln-what, .case-learn .ln-facts > div").forEach(function (el, n) {
    S.on(el, function (t) { el.style.transform = "translate3d(0," + ((1 - t) * 40).toFixed(1) + "px,0)"; el.style.opacity = (0.15 + 0.85 * t).toFixed(3); },
      { from: 1, to: 0.7, ease: "out", smooth: 0.25, win: [Math.min(n, 4) * 0.04, 1] });
  });

  // the catalogue pages are laid down one by one, and inside each page the picture moves more than the words
  document.querySelectorAll(".case-learn .ln-card").forEach(function (card, n) {
    var side = n % 2 ? 1 : -1, media = card.querySelector(".ln-medias"), text = card.querySelector(".ln-text");
    S.on(card, function (t) {
      card.style.transform = "translate3d(0," + ((1 - t) * 70).toFixed(1) + "px,0) rotate(" + ((1 - t) * 2 * side).toFixed(2) + "deg)";
    }, { from: 1, to: 0.62, ease: "out", smooth: 0.25 });
    S.on(card, function (t) {
      var m = 0.5 - t;
      if (media) media.style.transform = "translate3d(0," + (m * 50).toFixed(1) + "px,0)";
      if (text) text.style.transform = "translate3d(0," + (m * 18).toFixed(1) + "px,0)";
    }, { range: "cover" });
  });
})();
