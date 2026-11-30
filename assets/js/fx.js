// Small shader + foil effects, Balatro-style.
//  [data-fx="swirl"]  : a WebGL paint swirl behind the element's content
//  .foil              : holographic foil that follows the pointer, with a slight tilt
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- swirl ----------
  // Balatro-like paint: chunky pixels, a slow spin around the middle, warped bands with hard-ish edges.
  const FS = `precision highp float;
uniform vec2 res; uniform float t; uniform vec3 c1, c2, c3, c4;
void main() {
  vec2 px = floor(gl_FragCoord.xy) + .5;
  vec2 uv = (px - .5 * res) / 260.;                       // fixed scale: tall and short hosts get the same paint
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
  float p1 = max(0., 1. - k * abs(1. - m)), p2 = max(0., 1. - k * abs(m));
  float p3 = 1. - min(1., p1 + p2);
  vec3 col = .16 * c1 + .84 * (c1 * p1 + c2 * p2 + c3 * p3);
  col = mix(col, c4, smoothstep(.9, 1., p2) * .35);       // a little lime where the light band peaks
  gl_FragColor = vec4(col, 1.);
}`;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const swirl = (host) => {
    const cv = document.createElement("canvas");
    cv.className = "fx-canvas"; cv.setAttribute("aria-hidden", "true");
    host.prepend(cv);
    const out = cv.getContext("2d");               // the GL canvas stays off-page; each frame is copied here
    const glc = document.createElement("canvas");
    const o = { antialias: false, alpha: false, preserveDrawingBuffer: true };
    const gl = glc.getContext("webgl2", o) || glc.getContext("webgl", o);
    if (!gl || !out) { cv.remove(); return; }
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(pr, 0, "p");
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { cv.remove(); return; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const U = (n) => gl.getUniformLocation(pr, n);
    const pal = (host.dataset.colors || "#1f4fa3 #2f6b25 #16213f #c9ef4b").split(" ");
    ["c1", "c2", "c3", "c4"].forEach((n, i) => gl.uniform3fv(U(n), hex(pal[i])));
    const uRes = U("res"), uT = U("t");
    const size = () => {                       // a quarter of the real size, shown with chunky pixels
      const b = host.getBoundingClientRect();
      glc.width = cv.width = Math.max(2, Math.round(b.width / 4)); glc.height = cv.height = Math.max(2, Math.round(b.height / 4));
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(uRes, cv.width, cv.height);
    };
    const t0 = performance.now() - 40000 * Math.random();
    let on = false, raf = 0;
    const draw = (now) => {
      gl.uniform1f(uT, (now - t0) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3);
      out.drawImage(glc, 0, 0);
      if (on && !still) raf = requestAnimationFrame(draw);
    };
    size(); draw(performance.now());
    new ResizeObserver(() => { size(); draw(performance.now()); }).observe(host);
    new IntersectionObserver(([e]) => {
      on = e.isIntersecting; cancelAnimationFrame(raf);
      if (on && !still) raf = requestAnimationFrame(draw);
    }).observe(host);
  };
  document.querySelectorAll('[data-fx="swirl"]').forEach(swirl);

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
