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

/* How I learned, the ad page: it holds still while you scroll. The cloud photo drifts, the product shot turns a
   little (a "360 view"), the starburst spins in, the title slides, and the "model variation" row pops in one by
   one. Then the lineup (the level you are on gets the starburst) and the catalogue pages. Smooth, every frame. */
(function () {
  var S = window.Scrub, root = document.documentElement;
  if (!S || S.reduced || !root.classList.contains("mo")) return;
  var cl = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var sub = function (k, a, b) { return cl((k - a) / (b - a)); };
  var mix = function (a, b, t) { return a + (b - a) * t; };
  var out = function (t) { return 1 - Math.pow(1 - t, 3); };
  var back = function (t) { var c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

  var sky = document.querySelector(".case-learn .ln-sky");
  if (sky) {
    var st = sky.querySelector(".ln-stage"), q = function (s) { return st.querySelector(s); };
    var cloud = q(".ln-cloud"), head = q(".ln-head"), shot = q(".ln-shot"), burst = q(".ln-burst"), jp = q(".ln-jp");
    var vary = [].slice.call(st.querySelectorAll(".ln-vary li"));
    var H = 1, last = 0;
    var draw = function (k) {
      last = k;
      cloud.style.transform = "translate3d(0," + (-k * 0.08 * H).toFixed(1) + "px,0) scale(" + (1 + k * 0.06).toFixed(4) + ")";
      var a = out(sub(k, 0, 0.35));
      head.style.transform = "translate3d(" + ((1 - a) * -60).toFixed(1) + "px,0,0)";
      head.style.opacity = (0.2 + 0.8 * a).toFixed(3);
      var b = back(sub(k, 0.05, 0.45));
      shot.style.transform = "perspective(900px) translate3d(" + ((1 - b) * 120).toFixed(1) + "px," + ((1 - b) * 40).toFixed(1) + "px,0) rotate(" + mix(8, -4, b).toFixed(2) + "deg) rotateY(" + mix(-38, 0, cl(b)).toFixed(1) + "deg)";
      var c = back(sub(k, 0.3, 0.55));
      burst.style.transform = "scale(" + Math.max(0, c).toFixed(3) + ") rotate(" + (k * 90 - 20).toFixed(1) + "deg)";
      if (jp) jp.style.transform = "translate3d(0," + ((1 - out(sub(k, 0.1, 0.5))) * -80).toFixed(1) + "px,0)";
      vary.forEach(function (li, i) {
        var t = back(sub(k, 0.4 + i * 0.07, 0.56 + i * 0.07));
        li.style.transform = "translate3d(0," + ((1 - t) * 30).toFixed(1) + "px,0) scale(" + mix(0.6, 1, Math.max(0, t)).toFixed(3) + ")";
        li.style.opacity = cl(t * 2).toFixed(3);
      });
    };
    var size = function () { H = st.clientHeight; draw(last); };
    size();
    addEventListener("resize", size, { passive: true });
    S.on(sky, draw, { range: "pin", smooth: 0.18 });
  }
})();
(function () {
  var S = window.Scrub, root = document.documentElement;
  if (!S || S.reduced || !root.classList.contains("mo")) return;
  var cl = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var sub = function (k, a, b) { return cl((k - a) / (b - a)); };

  // the lineup: the level you are on gets the acid starburst, which turns with the scroll in held steps
  var lv = document.querySelector(".case-learn .lvls");
  if (lv) {
    var items = lv.querySelectorAll("li"), on = -1;
    S.on(lv, function (t, p) {
      lv.style.setProperty("--rot", (t * 40).toFixed(1) + "deg");
      var i = Math.min(items.length - 1, Math.floor(sub(p, 0.22, 0.72) * items.length));
      if (i !== on) { if (on >= 0) items[on].classList.remove("on"); items[i].classList.add("on"); on = i; }
    }, { range: "cover" });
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

/* the dialogue box, rebuilt from my DialogueSystem.cs (May 2023): each line types itself letter by letter; a click
   finishes the line, the next click goes on; after the first lines come Yes / No, and each answer has its own lines. */
(function () {
  var box = document.querySelector(".case-learn .ln-dlg");
  if (!box) return;
  var t = box.querySelector(".ln-dlg-t"), next = box.querySelector(".ln-dlg-next"), yes = box.querySelector(".ln-dlg-yes"), no = box.querySelector(".ln-dlg-no");
  var START = ["Hi! This is a copy of the dialogue box I made in May 2023.", "Every letter types itself. Click to skip to the end of a line.", "Do you want to see how it branches?"];
  var YES = ["Yes has its own lines.", "In Unity they were arrays I filled in the Inspector."], NO = ["No has its own lines too.", "That is the whole trick: two arrays, one for each answer."];
  var reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, SPEED = 28;
  var lines = START, i = 0, timer = 0, typing = false, done = false;
  function type() {
    var line = lines[i], n = 0;
    clearInterval(timer); t.textContent = "";
    if (reduce) { t.textContent = line; typing = false; return; }
    typing = true;
    timer = setInterval(function () {
      n++; t.textContent = line.slice(0, n);
      if (n >= line.length) { clearInterval(timer); typing = false; }
    }, SPEED);
  }
  function step() {
    if (typing) { clearInterval(timer); t.textContent = lines[i]; typing = false; return; }   // finish the line first
    if (i < lines.length - 1) { i++; type(); return; }
    if (lines === START) { next.hidden = true; yes.hidden = no.hidden = false; yes.focus({ preventScroll: true }); return; }
    lines = START; i = 0; done = true; type();   // from the top again
  }
  function answer(set) { lines = set; i = 0; yes.hidden = no.hidden = true; next.hidden = false; next.focus({ preventScroll: true }); type(); }
  next.addEventListener("click", step);
  t.addEventListener("click", step);
  yes.addEventListener("click", function () { answer(YES); });
  no.addEventListener("click", function () { answer(NO); });
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); type(); } }, { threshold: 0.6 });
    io.observe(box);
  } else type();
})();
