// The little music player. Silent until the visitor presses play (on the iPod).
// If it was playing on the previous page of the site, it carries on (from the first click, tap or key
// press if the browser blocks sound before that).
// paths are relative to this script, so the player works on project pages too
const here = document.currentScript ? document.currentScript.src : location.href;
const tracks = [
  { title: "Inside of a Castle", src: new URL("../audio/inside-of-a-castle.mp3", here).href, artist: "Matthew" },
  { title: "Everything's Aight", src: new URL("../audio/everythings-aight.mp3", here).href, artist: "Matthew" },
  { title: "Happy Happy", src: new URL("../audio/happy-happy.mp3", here).href, artist: "Matthew" },
  { title: "Underground", src: new URL("../audio/underground.mp3", here).href, artist: "Matthew" },
  { title: "Cosmic", src: new URL("../audio/cosmic.mp3", here).href, artist: "Matthew" },
  { title: "Funky, I Hope", src: new URL("../audio/funky-i-hope.mp3", here).href, artist: "Matthew" },
  { title: "Wow", src: new URL("../audio/wow.mp3", here).href, artist: "Matthew" },
];
// the moving pixel cursor + quiet click sounds live in cursor.js; every page with the iPod gets it from here
{ const cs = document.createElement("script"); cs.src = new URL("cursor.js", here).href; document.head.append(cs); }
// phones: the footer credits fold into a "Credits" line (open on wider screens, where they fit)
if (matchMedia("(max-width: 820px)").matches) document.querySelectorAll("details.credits").forEach((d) => { d.open = false; });
const pod = document.querySelector(".ipod");
const audio = pod.querySelector("audio");
const title = pod.querySelector(".title");
const play = pod.querySelector(".play");
const bar = pod.querySelector(".bar i");
let i = 0;

function load(n, autoplay) {
  i = (n + tracks.length) % tracks.length;
  audio.src = tracks[i].src;
  title.textContent = tracks[i].title;
  bar.style.width = "0";
  if (autoplay) audio.play();
}
function sync() {
  const on = !audio.paused;
  play.textContent = on ? "❚❚" : "▶";
  play.setAttribute("aria-label", on ? "Pause" : "Play");
}

play.addEventListener("click", () => {
  if (!audio.src) load(0);
  audio.paused ? audio.play() : audio.pause();
});
pod.querySelector(".next").addEventListener("click", () => load(i + 1, !audio.paused || !audio.src));
pod.querySelector(".prev").addEventListener("click", () => load(i - 1, !audio.paused || !audio.src));
audio.addEventListener("play", sync);
audio.addEventListener("pause", sync);
audio.addEventListener("ended", () => load(i + 1, true));
audio.addEventListener("timeupdate", () => {
  if (audio.duration) bar.style.width = (100 * audio.currentTime / audio.duration) + "%";
});

// Resume (only) what the visitor was already playing on the previous page.
function resume(e) {
  if (e && e.target.closest && e.target.closest(".ipod, .ipod3d, .ipod-dim, .dsc-note")) return; // the player's own buttons (and a CD's) decide
  if (document.documentElement.classList.contains("ipod-open")) return;
  if (!audio.paused) return off();
  audio.play().then(off).catch(() => {});
}
function off() { ["pointerdown", "keydown", "touchend"].forEach((t) => removeEventListener(t, resume, true)); }

// Going to another page of the site: carry on from the same track and second, if it was playing.
const KEY = "matthew-player";
try {
  const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
  if (s) {
    load(s.i || 0);
    audio.addEventListener("loadedmetadata", () => { audio.currentTime = s.t || 0; }, { once: true });
    if (s.playing) { ["pointerdown", "keydown", "touchend"].forEach((t) => addEventListener(t, resume, true)); resume(); }
  }
} catch (e) {}
addEventListener("pagehide", () => {
  try { sessionStorage.setItem(KEY, JSON.stringify({ i, t: audio.currentTime || 0, playing: !audio.paused })); } catch (e) {}
});

// Anything that asks for a track by number.
window.addEventListener("ps1:play", (e) => load(e.detail.index, true));
// The 3D iPod (ipod.js) reads the same audio and track list; its buttons press the ones above.
window.PLAYER = { audio, tracks, get index() { return i; } };

// Looping clips (prototypes, Kiri) play only while on screen, and never with reduced motion.
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clips = document.querySelectorAll("video[data-autoplay]");
if (!still && "IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (en.isIntersecting) { en.target.preload = "auto"; en.target.play().catch(() => {}); }
      else en.target.pause();
    }
  }, { threshold: 0.35 });
  clips.forEach((v) => io.observe(v));
} else {
  clips.forEach((v) => v.setAttribute("controls", ""));
}

// Comic corners: halftone dots and speed lines over the whole page (never in the way of clicks).
(() => {
  const el = document.createElement("div");
  el.className = "comic";
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = '<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>';
  document.body.append(el);
})();

// (the mouse wheel always scrolls the page; shelves turn with drag, arrows, keys or shift+wheel)
