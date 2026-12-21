// Small shader + foil effects.
//  [data-fx="swirl"]  : a Balatro-style WebGL paint swirl behind the element's content
//  [data-fx="aurora"] : the Aurora dashboard's light curtains (modded Xbox 360), dithered to 5 colours
//  .foil              : holographic foil that follows the pointer, with a slight tilt
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- swirl ----------
  // Balatro-like paint: chunky pixels, a slow spin around the middle, warped bands with hard-ish edges.
  const HEAD = `precision highp float;
uniform vec2 res; uniform float t; uniform vec3 c1, c2, c3, c4, c5;
uniform vec4 warp[8];                                     // game cases above the paint: x, y, radius (shader px), strength
#define EDGE 64.
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bayer2(vec2 a) { a = floor(a); return fract(a.x / 2. + a.y * a.y * .75); }
float bayer4(vec2 a) { return bayer2(.5 * a) * .25 + bayer2(a); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
void main() {
  vec2 px = floor(gl_FragCoord.xy) + .5;
  // each case twists the paint under it like a stone in wet paint (the burnt edges stay where they are)
  vec2 wp = px;
  for (int i = 0; i < 8; i++) {
    vec4 w = warp[i];
    if (w.w <= 0.) continue;
    vec2 d = wp - w.xy;
    float f = exp(-dot(d, d) / (w.z * w.z));
    float a = f * w.w * 1.6;
    wp = w.xy + mat2(cos(a), sin(a), -sin(a), cos(a)) * d * (1. - .35 * f * min(w.w, 1.));
  }
`;
  const PAINT = {
    swirl: `  vec2 uv = (wp - .5 * res) / 346.;                       // fixed scale: tall and short hosts get the same paint
  float r = length(uv);
  float a = atan(uv.y, uv.x) + t * .05 - 1.6 * (r * .55 + .45) + .35 * sin(t * .07);
  uv = vec2(cos(a), sin(a)) * r * 9.;
  float sp = t * .9;
  vec2 q = vec2(uv.x + uv.y);
  for (int i = 0; i < 5; i++) {
    q += sin(max(uv.x, uv.y)) + uv;
    uv += .5 * vec2(cos(5.11 + .353 * q.y + sp * .131), sin(q.x - .113 * sp));
    uv -= cos(uv.x + uv.y) - sin(uv.x * .711 - uv.y);
  }
  float k = 1.9;                                          // contrast: higher = sharper paint bands
  float m = clamp(length(uv) * .035 * k, 0., 2.);
  m = floor(m * 7. + .5) / 7.;                            // colour bands, like a low-colour game palette
  float p1 = max(0., 1. - k * abs(1. - m)), p2 = max(0., 1. - k * abs(m));
  float p3 = 1. - min(1., p1 + p2);
  // strict palette: every pixel is exactly one of the four colours, never a mix
  vec3 col = p1 >= p2 && p1 >= p3 ? c1 : (p2 >= p3 ? c2 : c3);
  if (p2 > .93) col = c4;                                  // lime where the light band peaks
`,
    aurora: `  // Aurora (the custom dashboard modded 360s run): curtains of light hanging over a night sky, bright
  // lower hem, rays going up. Quantized to the palette with an ordered (Bayer) dither: palette colours only.
  vec2 uv = (wp - .5 * res) / 346.;
  float H = res.y / 346.;
  float L = 0.;
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float y0 = (k * .5 - .55) * H * .72 + .06 * sin(t * .05 + k * 1.7) * H;
    float c = y0 + .11 * sin(uv.x * 1.6 + t * .21 + k * 2.1) + .05 * sin(uv.x * 4.1 - t * .37 + k) + .02 * sin(uv.x * 9.3 + t * .6);
    float d = uv.y - c;
    float rx = uv.x * 30. + k * 7.3 + 2.5 * sin(uv.x * 1.9 + t * .19);
    float rays = pow(vnoise(vec2(rx, t * .3 + k)), 1.6) * .7 + .3 * vnoise(vec2(rx * 2.7, t * .5 - k));
    float h = .2 + .08 * sin(uv.x * 2.2 + t * .27 + k * 3.);
    float g = d > 0. ? exp(-d / h) * (.1 + 1.25 * rays) + .55 * exp(-(d - .015) * (d - .015) / .0003)
                     : exp(-(d * d) / .0006);
    L += g * (.95 - .18 * k) * (.75 + .25 * sin(uv.x * .9 - t * .15 + k * 2.4));
  }
  vec2 cell = floor(px);
  float lv = clamp(floor(clamp(L, 0., 1.) * 3.6 + bayer4(cell)), 0., 4.);
  float st = hash(cell);                                   // a few pixel stars, twinkling
  if (lv < 1. && st > .9965) lv = sin(t * 1.3 + st * 400.) > .2 ? 3. : 1.;
  vec3 col = lv < .5 ? c1 : lv < 1.5 ? c3 : lv < 2.5 ? c2 : lv < 3.5 ? c5 : c4;
`,
  };
  const TAIL = { swirl: `  // edges: the paint burns into the paper like a Balatro card dissolve (chunky noise, glowing rim)
  vec2 cell = floor(px);                                  // one edge block = one shader pixel
  float n = .55 * vnoise(cell * .057 + vec2(0., t * .35)) + .3 * vnoise(cell * .15 - vec2(t * .5, 0.)) + .12 * hash(cell + floor(t * 6.));
  float d = min(px.y, res.y - px.y) / EDGE;                // 0 at the very edge, 1 where the full paint starts
  float f = d * 1.15 - n;
  if (f < 0.) { gl_FragColor = vec4(0.); return; }
  if (f < .05) col = c4;                                   // lime rim
  else if (f < .1) col = vec3(.937, .91, .827);            // paper-white rim
  else if (f < .16) col = c3;                              // scorched dark band
  gl_FragColor = vec4(col, 1.);
}`, aurora: `  // edges: the paint burns into the paper like a Balatro card dissolve (chunky noise, glowing rim)
  float n = .55 * vnoise(cell * .057 + vec2(0., t * .35)) + .3 * vnoise(cell * .15 - vec2(t * .5, 0.)) + .12 * hash(cell + floor(t * 6.));
  float d = min(px.y, res.y - px.y) / EDGE;                // 0 at the very edge, 1 where the full paint starts
  float f = d * 1.15 - n;
  if (f < 0.) { gl_FragColor = vec4(0.); return; }
  if (f < .05) col = c4;                                   // lime rim
  else if (f < .1) col = vec3(.937, .91, .827);            // paper-white rim
  else if (f < .16) col = c3;                              // scorched dark band
  gl_FragColor = vec4(col, 1.);
}` };

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const swirl = (host) => {
    const mode = host.dataset.fx === "aurora" ? "aurora" : "swirl";
    const cv = document.createElement("canvas");
    cv.className = "fx-canvas"; cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    // the GL canvas itself is on the page: no copy into a 2D canvas each frame, no preserved buffer
    const o = { antialias: false, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false };
    const gl = cv.getContext("webgl2", o) || cv.getContext("webgl", o);
    if (!gl) { cv.remove(); return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, HEAD + PAINT[mode] + (document.documentElement.classList.contains("w-mode") ? TAIL[mode].replace(/\/ EDGE;/g, "/ EDGE + 99.;") : TAIL[mode])));
    gl.bindAttribLocation(pr, 0, "p");
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr);
    host.classList.add("fx-on");             // the flat fallback colour goes away once the shader runs
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const pal = (host.dataset.colors || "#1f4fa3 #2f6b25 #16213f #c9ef4b").split(" ");
    ["c1", "c2", "c3", "c4", "c5"].forEach((n, i) => gl.uniform3fv(U(n), hex(pal[i] || pal[1])));
    const uRes = U("res"), uT = U("t"), uWarp = U("warp"), wbuf = new Float32Array(32);
    // the game cases' positions (ps1.js, window.PS1warp), in this canvas's 3 px units, y from the bottom
    // the host's box in page coordinates, measured at most once a second (and after a resize), so a frame
    // needs no layout read: on screen it is that box minus the scroll
    let box = null, boxT = -1e9;
    const where = (now) => {
      if (!box || now - boxT > 1000) {
        const r = host.getBoundingClientRect();
        box = { left: r.left + scrollX, bottom: r.bottom + scrollY }; boxT = now;
      }
      return { left: box.left - scrollX, bottom: box.bottom - scrollY };
    };
    const warps = (now) => {
      wbuf.fill(0);
      const list = window.PS1warp || [];
      if (list.some((w) => now - w.t <= 200)) {
        const b = where(now);
        let n = 0;
        for (const w of list) {
          if (now - w.t > 200) continue;
          for (const p of w.pts) {
            if (n >= 8) break;
            wbuf.set([(p.x - b.left) / 3, (b.bottom - p.y) / 3, Math.max(1, p.r / 3), p.s], n * 4); n++;
          }
        }
      }
      gl.uniform4fv(uWarp, wbuf);
    };
    const size = () => {                       // a third of the real size (3 px pixels, same as the #px filter), shown with chunky pixels
      const b = host.getBoundingClientRect(); box = null;
      cv.width = Math.max(2, Math.round(b.width / 3)); cv.height = Math.max(2, Math.round(b.height / 3));
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height);
    };
    const t0 = performance.now() - 40000 * Math.random();
    let on = false, raf = 0, last = -1e9, held = false;   // held: a project page (caseview.js) covers the whole screen
    const paint = (now) => { last = now; gl.uniform1f(uT, (now - t0) / 1000); warps(now); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    // every frame (owner: no low fps)
    const draw = (now) => {
      paint(now);
      if (on && !still && !held) raf = requestAnimationFrame(draw);
    };
    addEventListener("cv:pause", (e) => {
      held = !!e.detail; cancelAnimationFrame(raf);
      if (on && !still && !held) raf = requestAnimationFrame(draw);
    });
    addEventListener("resize", () => { box = null; });
    size(); paint(performance.now());
    new ResizeObserver(() => { size(); paint(performance.now()); }).observe(host);
    new IntersectionObserver(([e]) => {
      on = e.isIntersecting; cancelAnimationFrame(raf);
      if (on && !still && !held) raf = requestAnimationFrame(draw);
    }).observe(host);
  };
  document.querySelectorAll('[data-fx="swirl"], [data-fx="aurora"]').forEach(swirl);

  // ---------- foil ----------
  document.querySelectorAll(".foil").forEach((el) => {
    el.addEventListener("pointermove", (e) => {
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
      if (!still) el.style.setProperty("--tilt", `rotateX(${((0.5 - y) * 10).toFixed(2)}deg) rotateY(${((x - 0.5) * 12).toFixed(2)}deg)`);
    });
    el.addEventListener("pointerleave", () => el.style.removeProperty("--tilt"));
  });
})();
