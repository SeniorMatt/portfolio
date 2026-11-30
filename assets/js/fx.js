// Small shader + foil effects, Balatro-style but calm.
//  [data-fx="swirl"]  : a WebGL paint swirl behind the element's content
//  .foil              : holographic foil that follows the pointer, with a slight tilt
(() => {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- swirl ----------
  const FS = `precision mediump float;
uniform vec2 res; uniform float t; uniform vec3 c1, c2, c3, c4;
void main() {
  vec2 uv = (gl_FragCoord.xy - .5 * res) / 170.;          // fixed size: same swirl on tall and short hosts
  float r = length(uv), a = atan(uv.y, uv.x);
  a += 1.4 / (r + .7) * sin(t * .12) + t * .04;          // slow spin, stronger near the middle
  vec2 p = vec2(cos(a), sin(a)) * r * 3.2;
  for (int i = 0; i < 5; i++) p += vec2(sin(p.y * 1.3 + t * .35), cos(p.x * 1.1 - t * .27)) * .42;
  float v = .5 + .5 * sin(p.x + p.y);
  float w = .5 + .5 * sin(length(p) * 1.8 - t * .5);
  vec3 col = mix(c1, c2, smoothstep(.2, .8, v));
  col = mix(col, c3, smoothstep(.88, .97, w) * .6);       // thin cream ribbons
  col = mix(col, c4, smoothstep(.94, .99, v) * .55);       // rare lime sparks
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
    const pal = (host.dataset.colors || "#16213f #1f4fa3 #efe8d3 #c9ef4b").split(" ");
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
