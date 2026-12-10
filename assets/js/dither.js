// Dither field: a grid of small square pixels behind a section. A slow noise cloud drifts through it
// (ordered/Bayer dithering, redrawn at 12 fps), and the mouse stirs up a brighter cloud with a short trail.
// Idea from the about.gitlab.com hero; written from scratch for this site, in the page's own palette.
// Use: <div class="dither-field" data-cell="6" data-dot="3" data-radius="110"
//        data-bg="#2a2927" data-dim="#57544c" data-ink="#e9e4d4"><canvas></canvas></div>
(() => {
  const TRAIL = 24;
  const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uCell, uDot, uTime, uR;
uniform vec3 uCursor; uniform vec3 uTrail[${TRAIL}]; uniform int uTrailN;
uniform vec3 uBg, uDim, uInk;
out vec4 o;
const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
bool inSq(vec2 c, float s){ vec2 d = abs(c - uCell*0.5); return max(d.x, d.y) <= s*0.5; }
void main(){
  vec2 frag = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 ic = floor(frag / uCell), inC = frag - ic*uCell, ctr = (ic + 0.5) * uCell;
  ivec2 bi = ivec2(mod(ic, 4.0));
  float b = (B[bi.x + bi.y*4] + 0.5) / 16.0;
  vec3 col = uBg;
  // drifting background cloud, quieter in the middle where the text sits
  float n = noise(ic*0.035 + vec2(uTime*0.05, uTime*0.03))*0.65 + noise(ic*0.09 - vec2(uTime*0.04, 0.0))*0.35;
  float amb = smoothstep(0.45, 0.85, n) * 0.6;
  vec2 q = frag/uRes - 0.5;
  amb *= mix(1.0, 0.3, 1.0 - smoothstep(0.0, 0.45, length(q*vec2(1.0, 1.4))));
  if (amb > b && inSq(inC, uDot)) col = uDim;
  // the mouse cloud and its trail
  float m = 0.0;
  for (int i = 0; i < ${TRAIL}; i++) {
    if (i >= uTrailN) break;
    vec3 t = uTrail[i];
    vec2 d = (ctr - t.xy) / (uR * (0.45 + 0.4*t.z));
    m = max(m, exp(-dot(d, d)*1.8) * t.z*t.z * 0.75);
  }
  vec2 p = (ctr - uCursor.xy) / uR;
  float wob = 0.85 + 0.25*sin(p.x*6.0 + p.y*5.0 + uTime*1.4)*cos(p.y*4.0 - uTime*0.8);
  m = max(m, exp(-dot(p, p)*1.5) * wob * uCursor.z);
  float h = hash(ic);
  if (m > 0.03 && m > b*1.1 + (h - 0.5)*0.3) {
    float s = uDot + (uCell - uDot) * clamp((m - 0.5)*2.0, 0.0, 1.0);
    if (inSq(inC, s)) col = m > 0.42 ? uInk : uDim;
  }
  o = vec4(col, 1.0);
}`;

  const rgb = (hex) => { const v = parseInt(hex.replace("#", ""), 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };

  function mount(host) {
    const cv = host.querySelector("canvas") || host.appendChild(document.createElement("canvas"));
    const gl = cv.getContext("webgl2", { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "low-power" });
    if (!gl) return;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn("dither:", gl.getShaderInfoLog(s)); return null; } return s; };
    const v = sh(gl.VERTEX_SHADER, VS), f = sh(gl.FRAGMENT_SHADER, FS); if (!v || !f) return;
    const pr = gl.createProgram(); gl.attachShader(pr, v); gl.attachShader(pr, f); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ["uRes", "uCell", "uDot", "uTime", "uR", "uCursor", "uTrail", "uTrailN", "uBg", "uDim", "uInk"].forEach((n) => U[n] = gl.getUniformLocation(pr, n));
    const d = host.dataset;
    gl.uniform3f(U.uBg, ...rgb(d.bg || "#2a2927")); gl.uniform3f(U.uDim, ...rgb(d.dim || "#57544c")); gl.uniform3f(U.uInk, ...rgb(d.ink || "#e9e4d4"));
    const CELL = +d.cell || 6, DOT = +d.dot || 3, RAD = +d.radius || 110;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = host.getBoundingClientRect(); if (!r.width || !r.height) return;
      cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.uRes, cv.width, cv.height);
      gl.uniform1f(U.uCell, Math.round(CELL * dpr)); gl.uniform1f(U.uDot, Math.round(DOT * dpr)); gl.uniform1f(U.uR, RAD * dpr);
      lastFrame = -1;
    };

    // pointer state (CSS px inside the host)
    const s = { x: 0, y: 0, tx: 0, ty: 0, amp: 0, speed: 0, inside: false, trail: [] };
    const trailBuf = new Float32Array(TRAIL * 3);
    const onMove = (e) => {
      const r = host.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      s.inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height;
      s.speed = Math.min(30, s.speed * 0.75 + Math.hypot(x - s.tx, y - s.ty) * 0.75);
      s.tx = x; s.ty = y; if (s.amp < 0.01) { s.x = x; s.y = y; }
    };
    const onLeave = () => { s.inside = false; };
    const step = (dt) => {
      const k = (r) => 1 - Math.exp(-r * dt);
      s.speed *= Math.exp(-7 * dt);
      const target = s.inside ? Math.min(1, s.speed / 6) : 0;
      const px = s.x, py = s.y;
      s.x += (s.tx - s.x) * k(8); s.y += (s.ty - s.y) * k(8);
      s.amp += (target - s.amp) * k(target > s.amp ? 2 : 0.8);
      const last = s.trail[s.trail.length - 1];
      if (s.amp > 0.05 && Math.hypot(s.x - px, s.y - py) > 1 && (!last || Math.hypot(s.x - last.x, s.y - last.y) > 10)) {
        s.trail.push({ x: s.x, y: s.y, a: 1 }); if (s.trail.length > TRAIL) s.trail.shift();
      }
      for (let i = s.trail.length - 1; i >= 0; i--) { s.trail[i].a -= 0.5 * dt; if (s.trail[i].a <= 0) s.trail.splice(i, 1); }
      return s.amp > 0.005 || s.trail.length > 0 || target > 0;
    };

    let raf = 0, t0 = 0, prev = 0, lastFrame = -1, running = false;
    const draw = (time) => {
      gl.uniform1f(U.uTime, time);
      gl.uniform3f(U.uCursor, s.x * dpr, s.y * dpr, s.amp);
      const n = s.trail.length;
      for (let i = 0; i < n; i++) { trailBuf[i * 3] = s.trail[i].x * dpr; trailBuf[i * 3 + 1] = s.trail[i].y * dpr; trailBuf[i * 3 + 2] = s.trail[i].a; }
      gl.uniform3fv(U.uTrail, trailBuf); gl.uniform1i(U.uTrailN, n);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      if (!t0) t0 = now;
      const dt = Math.min(0.05, (now - (prev || now)) / 1000); prev = now;
      const busy = step(dt);
      const sec = (now - t0) / 1000;
      const frame = Math.floor(sec * 12);           // the background drifts at 12 fps
      if (!busy && frame === lastFrame) return;
      lastFrame = frame;
      draw(busy ? sec : frame / 12);
      host.classList.add("is-live");
    };
    const setRunning = (on) => {
      if (on === running) return; running = on;
      if (on) { prev = 0; raf = requestAnimationFrame(loop); } else { cancelAnimationFrame(raf); raf = 0; }
    };

    resize();
    new ResizeObserver(resize).observe(host);
    let visible = false;
    new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); setRunning(visible && !document.hidden); }).observe(host);
    document.addEventListener("visibilitychange", () => setRunning(visible && !document.hidden));
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.addEventListener("mouseleave", onLeave);
    cv.addEventListener("webglcontextlost", () => setRunning(false));
  }

  const start = () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.querySelectorAll(".dither-field").forEach(mount);
  };
  if ("requestIdleCallback" in window) requestIdleCallback(start, { timeout: 300 }); else setTimeout(start, 100);
})();
