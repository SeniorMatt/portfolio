/* pxfield.js: a field of dithered pixel squares that lights up under the cursor, only on the things you can touch
   (shelves, the board, photos, links...). A cloud of square dots around the pointer, a trail that sprays and fades,
   a ring burst on click. One small WebGL canvas over the page; it draws only while something is alive, a still
   mouse costs nothing. Off for touch, reduced motion and while the case view is open. */
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || matchMedia("(pointer: coarse)").matches) return;
  const TRAIL = window.SITE ? window.SITE.trail : 1; if (!TRAIL) return;   // strength, from settings.js

  // which things light up, and in which colours (darkest stop first; the centre of the cloud is the last stop)
  const HOT = [
    [".shelf, .ipod3d", "lime"],
    [".board-wrap", "paper"],
    ["#about-me .print, #about-me .pd-wrap, #about-me .guitar-wrap, .fav-wall .fclip, header.top nav a, .end-links a", "ink"],
    ["#learning .lvls li, #learning .ln-media", "y2k"],
  ];
  const PAL = {
    lime: ["#0a3510", "#107c10", "#5dc21e", "#c9ef4b"],
    paper: ["#16213f", "#1f4fa3", "#c9ef4b", "#efe8d3"],
    ink: ["#16213f", "#1f4fa3", "#5d86d6", "#c9ef4b"],
    y2k: ["#8f949c", "#00a3a6", "#c9ccd1", "#e8f03c"],
  };
  const NAMES = Object.keys(PAL);
  const NT = 24, NR = 12, NX = 8;

  const VS = "attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }";
  const FS = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec3 uM; uniform vec3 uT[${NT}]; uniform vec4 uR[${NR}]; uniform float uRP[${NR}]; uniform vec4 uX[${NX}];
uniform vec3 uPal[16]; uniform float uRad, uTime, uDef; uniform vec2 uRing;
float b2(vec2 a){ a = floor(a); return fract(a.x * 0.5 + a.y * a.y * 0.75); }
float b4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }
float h(vec2 c){ return fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 fc = gl_FragCoord.xy;
  float pal = -1.0;
  for (int i = 0; i < ${NR}; i++) { vec4 r = uR[i]; if (pal < 0.0 && fc.x >= r.x && fc.y >= r.y && fc.x < r.z && fc.y < r.w) pal = uRP[i]; }
  if (pal < 0.0) pal = uDef;   // off the touchable things the trail still shows, in the default colours
  for (int i = 0; i < ${NX}; i++) { vec4 r = uX[i]; if (fc.x >= r.x && fc.y >= r.y && fc.x < r.z && fc.y < r.w) discard; }   // the discs stay whole
  vec2 cell = floor(fc / 4.0), cc = cell * 4.0 + 2.0, sub = fc - cell * 4.0;
  float d = length(cc - uM.xy) / uRad;
  float I = uM.z * exp(-d * d * 2.2);
  for (int i = 0; i < ${NT}; i++) { vec3 t = uT[i]; if (t.z > 0.0) { float e = length(cc - t.xy) / (uRad * 0.5); I += t.z * 0.45 * exp(-e * e * 2.5); } }
  float rr = (length(cc - uM.xy) - uRing.x) / 7.0; I += uRing.y * exp(-rr * rr);
  I = min(I, 1.0) * 0.9;
  float n = h(cell + floor(uTime) * 0.731);
  if (I * 0.8 - 0.1 * n <= b4(cell) * 0.9 + 0.06) discard;
  float ds = I > 0.8 ? 3.0 : 2.0;
  if (sub.x >= ds || sub.y >= ds) discard;
  float idx = pal * 4.0 + clamp(floor(I * 4.4), 0.0, 3.0);
  vec3 col = uPal[0];
  for (int i = 0; i < 16; i++) if (float(i) == idx) col = uPal[i];
  gl_FragColor = vec4(col, 1.0);
}`;

  const cv = document.createElement("canvas");
  cv.id = "pxfield"; cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147483645;image-rendering:pixelated";
  const gl = cv.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
  if (!gl) return;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.bindAttribLocation(prog, 0, "p");
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("pxfield:", gl.getShaderInfoLog(prog)); return; }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  for (const n of ["uM", "uT", "uR", "uRP", "uX", "uPal", "uRad", "uTime", "uRing", "uDef"]) U[n] = gl.getUniformLocation(prog, n);
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  gl.uniform3fv(U.uPal, new Float32Array(NAMES.flatMap((k) => PAL[k].flatMap(hex))));
  gl.clearColor(0, 0, 0, 0);
  gl.uniform1f(U.uDef, NAMES.indexOf("ink"));

  let W = 0, H = 0;
  function fit() {
    W = innerWidth; H = innerHeight;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; gl.viewport(0, 0, W, H); }
  }

  // state
  const touched = new Map();          // hot element -> last time the pointer was on it
  const trail = [];                   // {x, y, life}
  let mx = -1e4, my = -1e4, hot = null, lastMove = 0, amp = 0, ring = null, raf = 0, last = 0, lx = -1e4, ly = -1e4, drawn = false;
  const root = document.documentElement;
  const blocked = () => document.hidden || root.classList.contains("cv-open");

  function onMove(e) {
    if (e.pointerType !== "mouse") return;
    mx = e.clientX; my = e.clientY; lastMove = performance.now();
    const t = e.target;
    hot = t && t.closest ? t.closest("[data-px]") : null;
    if (hot) touched.set(hot, lastMove);
    drop();
    kick();
  }
  // a trail dot where the pointer is ON THE PAGE: it stays where it was drawn while the page scrolls, and fades
  function drop() {
    const x = mx + scrollX, y = my + scrollY;
    if (Math.hypot(x - lx, y - ly) < 10) return;
    lx = x; ly = y;
    trail.push({ x, y, life: 1 });
    if (trail.length > NT) trail.shift();
  }
  function onScroll() {
    if (mx < -1e3) return;
    const t = document.elementFromPoint(mx, my);
    hot = t && t.closest ? t.closest("[data-px]") : null;
    if (hot) { lastMove = performance.now(); touched.set(hot, lastMove); }
    kick();
  }
  function onDown(e) {
    if (e.pointerType !== "mouse" || !hot) return;
    ring = { t0: performance.now() };
    kick();
  }
  function kick() { if (!raf && !blocked()) raf = requestAnimationFrame(frame); }

  const T = new Float32Array(NT * 3), R = new Float32Array(NR * 4), RP = new Float32Array(NR), X = new Float32Array(NX * 4);
  function frame(now) {
    raf = 0;
    if (blocked()) { clear(); return; }
    if (now - last < 32) { raf = requestAnimationFrame(frame); return; }   // at most ~30 fps
    const dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (cv.width !== innerWidth || cv.height !== innerHeight) fit();

    amp = hot && now - lastMove < 90 ? Math.min(1, amp + dt / 0.25) : Math.max(0, amp - dt / 0.6);
    for (const p of trail) p.life -= dt * 1.4 / TRAIL;   // gone in under a second
    while (trail.length && trail[0].life <= 0) trail.shift();
    let rs = [0, 0];
    if (ring) {
      const k = (now - ring.t0) / 250;
      if (k >= 1) ring = null;
      else { const st = Math.floor(k * 3) / 3; rs = [rad() * (0.3 + 1.2 * (st + 1 / 3)), 0.9 * (1 - st)]; }
    }
    const alive = amp > 0.01 || trail.length || ring;
    if (!alive) { clear(); last = 0; return; }

    // the hot rects: things touched in the last 3 s (reads first, all at once)
    const rects = [], holes = [];
    for (const [el, t] of touched) {
      if (now - t > 3000 || !el.isConnected) { touched.delete(el); continue; }
      if (rects.length < NR) rects.push([el.getBoundingClientRect(), NAMES.indexOf(el.dataset.px)]);
      if (el.pxHoles) for (const r of el.pxHoles()) if (holes.length < NX) holes.push(r);
    }
    X.fill(-1);
    holes.forEach((r, i) => X.set([r.left, H - r.top - r.height, r.left + r.width, H - r.top], i * 4));
    R.fill(0); RP.fill(-1);
    rects.forEach(([r, p], i) => { R.set([r.left, H - r.bottom, r.right, H - r.top], i * 4); RP[i] = p < 0 ? 0 : p; });
    T.fill(0);
    const sx = scrollX, sy = scrollY;
    trail.forEach((p, i) => T.set([p.x - sx, H - (p.y - sy), Math.max(0, p.life)], i * 3));

    gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT);
    // draw only around the cursor and the trail
    let x0 = mx, x1 = mx, y0 = my, y1 = my;
    for (const p of trail) { x0 = Math.min(x0, p.x - sx); x1 = Math.max(x1, p.x - sx); y0 = Math.min(y0, p.y - sy); y1 = Math.max(y1, p.y - sy); }
    const m = rad() * 1.8;
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.max(0, x0 - m) | 0, Math.max(0, H - y1 - m) | 0, Math.ceil(x1 - x0 + 2 * m), Math.ceil(y1 - y0 + 2 * m));
    gl.uniform3f(U.uM, mx, H - my, amp);
    gl.uniform3fv(U.uT, T); gl.uniform4fv(U.uR, R); gl.uniform1fv(U.uRP, RP); gl.uniform4fv(U.uX, X);
    gl.uniform1f(U.uRad, rad()); gl.uniform1f(U.uTime, Math.floor(now / 83));   // the shimmer steps at 12 fps
    gl.uniform2f(U.uRing, rs[0], rs[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawn = true;
    raf = requestAnimationFrame(frame);
  }
  function rad() {
    if (!hot) return 72;
    const r = hot.getBoundingClientRect();
    return Math.max(18, Math.min(72, 0.35 * Math.min(r.width, r.height)));
  }
  function clear() {
    if (!drawn) return;
    gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); drawn = false;
  }

  function init() {
    for (const [sel, pal] of HOT) document.querySelectorAll(sel).forEach((el) => { if (!el.dataset.px) el.dataset.px = pal; });
    document.body.append(cv);
    fit();
    addEventListener("pointermove", onMove, { passive: true, capture: true });
    addEventListener("pointerdown", onDown, { passive: true, capture: true });
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", fit, { passive: true });
    document.addEventListener("visibilitychange", () => (document.hidden ? clear() : kick()));
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", init) : init();
})();
