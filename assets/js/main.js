// The little music player. It starts on load if the browser allows sound;
// otherwise on the visitor's first click, tap or key press (browsers block sound before that).
// paths are relative to this script, so the player works on project pages too
const here = document.currentScript ? document.currentScript.src : location.href;
const tracks = [
  { title: "Inside of a Castle", src: new URL("../audio/inside-of-a-castle.mp3", here).href },
  { title: "Everything's Aight", src: new URL("../audio/everythings-aight.mp3", here).href },
  { title: "Happy Happy", src: new URL("../audio/happy-happy.mp3", here).href },
  { title: "Underground", src: new URL("../audio/underground.mp3", here).href },
  { title: "Cosmic", src: new URL("../audio/cosmic.mp3", here).href },
  { title: "Funky, I Hope", src: new URL("../audio/funky-i-hope.mp3", here).href },
];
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

let stopped = false; // the visitor paused it: never start it again by ourselves
play.addEventListener("click", () => { stopped = audio.paused; }); // runs after the toggle above
function autostart(e) {
  // a press on the player itself is handled by its own buttons
  if (e && e.target.closest && e.target.closest(".ipod, .ipod3d, .ipod-dim")) return;
  if (document.documentElement.classList.contains("ipod-open")) return; // the big iPod has its own controls
  if (stopped || !audio.paused) return;
  if (!audio.src) load(0);
  audio.play().then(() => {
    ["pointerdown", "keydown", "touchend"].forEach((t) => removeEventListener(t, autostart, true));
  }).catch(() => {});
}
["pointerdown", "keydown", "touchend"].forEach((t) => addEventListener(t, autostart, true));

// Going to another page of the site: carry on from the same track and second.
const KEY = "matthew-player";
try {
  const s = JSON.parse(sessionStorage.getItem(KEY) || "null");
  if (s) {
    load(s.i || 0);
    audio.addEventListener("loadedmetadata", () => { audio.currentTime = s.t || 0; }, { once: true });
    stopped = !!s.stopped; // only a real pause by the visitor keeps it quiet
  }
} catch (e) {}
addEventListener("pagehide", () => {
  try { sessionStorage.setItem(KEY, JSON.stringify({ i, t: audio.currentTime || 0, stopped })); } catch (e) {}
});
autostart();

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
