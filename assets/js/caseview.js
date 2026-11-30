/* caseview.js: a game case opens right here instead of leaving the page.
   ps1.js calls CaseView.open(link, { rect, hide }) on the second click (and CaseView.prefetch(link) on the
   first one). A real 3D case (assets/3d/models/xbox_one_case.glb, "Xbox Game case" by Tonino, CC BY 4.0)
   with the game's own cover printed on its paper insert and on its disc starts exactly where the shelf
   case is, flies to the middle turning to its front, the cover swings open on its spine, the disc lifts
   out of the hub, spins and comes at you until it fills the screen, and the project page is uncovered
   from the disc's hole outwards in 3 px pixels with a torn green edge. "B Back", Esc or the browser's
   back plays it all in reverse into the shelf.
   Drawing: one WebGL renderer for the overlay, a third of the CSS size (3 px pixels, like the shelf's
   reflections and the Work background), copied to a 2D canvas that is scaled up with hard edges.
   The page itself never animates: it sits still under the canvas, which gets holes punched into it.
   Clicks on the plain card links (keyboard, no WebGL) open it too, from the middle of the screen. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ME = document.currentScript ? new URL(".", document.currentScript.src) : new URL("assets/js/", document.baseURI);
  const U = (p) => new URL(p, ME).href;
  const PX = 3;                                  // one rendered pixel = 3 CSS px
  const FOV = 30, CAMZ = 10;
  const BG = 0x06120a;                           // the overlay's backdrop: near-black Xbox green
  const HINGE_X = -0.4176;                       // the spine hinge in model units (tools/build_caseview_glb.mjs)
  const OPEN_W = 1.66;                           // the open case is 1.66 x as wide as it is tall
  // the cover wraps (assets/img/covers/<slug>.webp): 1536 x 1024, stored upside down, back | spine | front,
  // the front's top 118 px are the white XBOX 360 band (the green band of this case replaces it)
  const WRAP = { back: [0, 725], spine: [725, 810], front: [810, 1536], top: 170, ink: "#101210" };
  // the model's paper insert, measured from its mesh: UV ranges (u: back | spine | front, v: top..bottom) and size in m
  const INLAY = { back: [0.079, 0.4705], backFit: [0.088, 0.4705], spine: [0.4705, 0.512], front: [0.512, 0.903], v: [0.222, 0.845], wBack: 0.1322, h: 0.1406 };
  // the open timeline, in seconds: [start, length]
  const T = { fly: [0, 0.72], open: [0.56, 0.62], lift: [1.08, 0.3], spin: [1.1, 0.95], come: [1.26, 0.74], page: 1.45, reveal: [1.78, 0.5], end: 2.28 };
  const CLOSE_SPEED = 1.3;

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const ph = (t, [a, d]) => clamp01((t - a) / d);
  const io3 = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const o3 = (x) => 1 - Math.pow(1 - x, 3);
  const lerp = (a, b, k) => a + (b - a) * k;
  const slugOf = (href) => (String(href).match(/projects\/([\w-]+)\.html/) || [])[1];
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

  let cur = null, busy = false, raf = 0;
  const stats = {};

  /* ------------------------------------------------------------------ the page (fetched once per project) */
  const loaded = new Set([...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href));
  const pages = new Map();
  // never leaves the site for it (the music would stop): one more try, then an error inside the overlay
  function getPage(href) {
    const url = new URL(href, document.baseURI).href.replace(/#.*$/, "");
    if (!pages.has(url)) {
      pages.set(url, fetchPage(url)
        .catch(() => new Promise((r) => setTimeout(r, 700)).then(() => fetchPage(url)))
        .catch(() => { pages.delete(url); return null; }));
    }
    return pages.get(url);
  }
  async function fetchPage(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(res.status);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    const main = doc.querySelector("main");
    if (!main) throw new Error("no main");
    const nav = doc.querySelector("nav.proj-next");
    const id = doc.body.dataset.page || "";
    const waits = [];
    for (const l of doc.querySelectorAll('link[rel="stylesheet"]')) {
      const h = new URL(l.getAttribute("href"), url).href;
      if (loaded.has(h)) continue;
      loaded.add(h);
      const n = document.createElement("link"); n.rel = "stylesheet"; n.href = h; n.dataset.cv = "";
      waits.push(new Promise((r) => { n.onload = n.onerror = r; }));
      document.head.append(n);
    }
    for (const s of doc.querySelectorAll("script[src]")) {
      const h = new URL(s.getAttribute("src"), url).href;
      if (!/\/project\.js(\?|$)/.test(h) || window.ProjectPage || document.querySelector(`script[data-cv-js]`)) continue;
      const n = document.createElement("script"); n.src = h; n.dataset.cvJs = "";
      waits.push(new Promise((r) => { n.onload = n.onerror = r; }));
      document.body.append(n);
    }
    // every relative URL in the page now points at the right file from here
    for (const root of [main, nav]) {
      if (!root) continue;
      for (const el of root.querySelectorAll("[src],[href],[poster],[srcset],[data-src],[data-cover]")) {
        for (const at of ["src", "href", "poster", "data-src", "data-cover"]) {
          const v = el.getAttribute(at);
          if (v && !/^(#|[a-z][a-z0-9+.-]*:)/i.test(v)) el.setAttribute(at, new URL(v, url).href);
        }
        const ss = el.getAttribute("srcset");
        if (ss) el.setAttribute("srcset", ss.split(",").map((p) => { const [u, d] = p.trim().split(/\s+/); return new URL(u, url).href + (d ? " " + d : ""); }).join(", "));
      }
    }
    // links that would leave the page open in a new tab, so the music here keeps playing
    for (const l of main.querySelectorAll("a[href]")) {
      if (l.getAttribute("href").startsWith("#")) continue;   // a place on the page itself
      const u = new URL(l.href, url);
      if (u.origin === location.origin && (slugOf(u.pathname) || /(\/index\.html|\/)$/.test(u.pathname))) continue;
      l.target = "_blank"; l.rel = "noopener";
    }
    await Promise.all(waits);
    return { main, nav, id, shell: shellOf(id), title: doc.title, url };
  }
  // the standalone page's colours live on body.pp[data-page=...] in project.css (index.html has no such body):
  // copy its --pp-* values for the overlay, and its own rules for the footer nav
  function shellOf(id) {
    const vars = {}, nav = {};
    if (!id) return { vars, nav };
    const me = `body.pp[data-page="${id}"]`;
    for (const sh of document.styleSheets) {
      let rules; try { rules = sh.cssRules; } catch (e) { continue; }
      for (const r of rules || []) {
        if (!r.selectorText || !r.selectorText.includes(me)) continue;
        const sels = r.selectorText.split(",").map((s) => s.trim());
        const into = sels.includes(me) ? vars : sels.includes(me + " > .proj-next") ? nav : null;
        if (into) for (const p of r.style) into[p] = r.style.getPropertyValue(p);
      }
    }
    return { vars, nav };
  }

  /* ------------------------------------------------------------------ 3D: loaded once, early */
  let G = null, warmP = null;
  function warm() {
    if (RM) return Promise.resolve(null);
    if (!warmP) warmP = build().catch((e) => { console.warn("caseview: no 3D", e && (e.message || e)); return null; });
    return warmP;
  }
  async function build() {
    const THREE = await import(U("vendor/three.module.min.js"));
    const { GLTFLoader } = await import(U("vendor/addons/loaders/GLTFLoader.js"));
    const glc = document.createElement("canvas");
    const gl = glc.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: false });
    if (!gl) return null;
    const renderer = new THREE.WebGLRenderer({ canvas: glc, context: gl, alpha: true, antialias: false });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
    const gltf = await new GLTFLoader().loadAsync(U("../3d/models/xbox_one_case.glb"));

    const scene = new THREE.Scene();
    // the shelf's light (ps1.js createMount + makeShelf): soft daylight, a little calmer
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    scene.add(new THREE.HemisphereLight(0xcfe6ff, 0xb9cf9a, 1.1));
    const key = new THREE.DirectionalLight(0xfff3dc, 1.8); key.position.set(-3, 5, 6); scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8ccff, 0.7); fill.position.set(5, 1, 4); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xdfeeff, 1.1); rim.position.set(2, 3, -6); scene.add(rim);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.3, 40);
    cam.position.set(0, 0, CAMZ);

    const root = new THREE.Group(); scene.add(root);
    const model = gltf.scene; root.add(model);
    const upper = model.getObjectByName("upper"), inlay = model.getObjectByName("inlay"), disc = model.getObjectByName("disc");
    const mats = {};
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if ("metalness" in m) { m.metalness = 0; m.roughness = Math.max(m.roughness ?? 0.6, 0.55); }
      if (m.name === "Glossy") { m.opacity = 0.5; m.depthWrite = false; }   // the green see-through plastic
      if (m.map) { m.map.anisotropy = 4; }
      mats[m.name] = m;
    });
    // the insert: its outside shows the cover, its inside the back's art printed the right way round (seen from inside)
    mats.Label.side = THREE.FrontSide;
    const blank = new THREE.CanvasTexture(Object.assign(document.createElement("canvas"), { width: 4, height: 4 }));
    blank.flipY = false; blank.colorSpace = THREE.SRGBColorSpace;
    const paper = new THREE.Mesh(inlay.geometry, new THREE.MeshStandardMaterial({ map: blank, roughness: 0.9, metalness: 0, side: THREE.BackSide }));
    inlay.add(paper);
    // the insert bends at the spine: its front half turns with the cover (43 vertices, moved on the CPU)
    const geo = inlay.geometry, pa = geo.attributes.position, na = geo.attributes.normal, n = pa.count;
    const P0 = new Float32Array(n * 3), N0 = new Float32Array(n * 3), front = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      P0.set([pa.getX(i), pa.getY(i), pa.getZ(i)], i * 3); N0.set([na.getX(i), na.getY(i), na.getZ(i)], i * 3);
      front[i] = P0[i * 3 + 2] > 0.002 ? 1 : 0;
    }
    geo.setAttribute("position", new THREE.BufferAttribute(P0.slice(), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(N0.slice(), 3));
    inlay.frustumCulled = paper.frustumCulled = false;
    // the disc flies on its own: it lives in the scene and follows its rest place on the cover
    const discRest = new THREE.Matrix4().compose(disc.position, disc.quaternion, disc.scale);
    scene.add(disc);
    const dbox = new THREE.Box3().setFromObject(disc);
    const discR = (dbox.max.x - dbox.min.x) / 2;
    const cdBase = mats.CD_label.map && mats.CD_label.map.image;   // the original disc print: its hub is kept

    // the hole puncher: a full-screen pass that cuts the canvas open (alpha) from a centre outwards,
    // in whole 3 px pixels, with a ragged two-tone green edge
    const fxCommon = {
      uniforms: { uP: { value: 0 }, uC: { value: new THREE.Vector2() }, uR: { value: 1 } },
      vertexShader: "void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }",
      depthTest: false, depthWrite: false, transparent: true,
    };
    const FS = `uniform float uP; uniform vec2 uC; uniform float uR;
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + 1.0), f.x), f.y); }
      void main(){
        vec2 q = floor(gl_FragCoord.xy);
        float r = length(q - uC) / uR;
        float thr = r * 0.8 + vn(q / 12.0) * 0.13 + vn(q / 3.0) * 0.03 + h(floor(q / 2.0)) * 0.012;
        float p = uP * 1.12 - 0.04;
        #ifdef EDGE
          float d = p - thr;
          if (d < 0.0 || d > 0.032 || uP <= 0.0 || uP >= 1.0) discard;
          gl_FragColor = d < 0.014 ? vec4(0.608, 0.941, 0.043, 1.0) : vec4(0.063, 0.486, 0.063, 1.0);
        #else
          gl_FragColor = vec4(0.0, 0.0, 0.0, step(thr, p - 0.032));
        #endif
      }`;
    const punchM = new THREE.ShaderMaterial({ ...fxCommon, fragmentShader: FS,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    const edgeM = new THREE.ShaderMaterial({ ...fxCommon, uniforms: punchM.uniforms, fragmentShader: FS, defines: { EDGE: 1 }, blending: THREE.NormalBlending });
    const fx = new THREE.Scene();
    const quad = new THREE.PlaneGeometry(2, 2);
    for (const [m, o] of [[punchM, 0], [edgeM, 1]]) { const q = new THREE.Mesh(quad, m); q.frustumCulled = false; q.renderOrder = o; fx.add(q); }

    G = { THREE, renderer, glc, scene, cam, root, model, upper, inlay, disc, paper, mats, P0, N0, front, discRest, discR, cdBase, fx, punchU: punchM.uniforms,
      qFace: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI),
      zAxis: new THREE.Vector3(0, 0, 1), m4: new THREE.Matrix4(), v: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), s: new THREE.Vector3(),
      covers: new Map(), w: 0, h: 0 };
    // compile every shader and upload the meshes now, so the first real frame doesn't stall
    renderer.setSize(64, 40, false);
    renderer.compile(scene, cam); renderer.compile(fx, cam);
    renderer.setClearColor(BG, 1); renderer.clear(); renderer.render(scene, cam); renderer.render(fx, cam);
    return G;
  }

  // bend the insert's front half round the hinge with the cover (th = 0 closed .. PI flat open)
  function bend(th) {
    const { P0, N0, front, inlay } = G, pos = inlay.geometry.attributes.position, nor = inlay.geometry.attributes.normal;
    const a = -th, c = Math.cos(a), s = Math.sin(a), P = pos.array, N = nor.array;
    for (let i = 0; i < front.length; i++) {
      if (!front[i]) continue;
      const k = i * 3, dx = P0[k] - HINGE_X, dz = P0[k + 2], nx = N0[k], nz = N0[k + 2];
      P[k] = HINGE_X + dx * c + dz * s; P[k + 2] = -dx * s + dz * c;
      N[k] = nx * c + nz * s; N[k + 2] = -nx * s + nz * c;
    }
    pos.needsUpdate = true; nor.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ the game's cover on the case and its disc */
  const imgs = new Map();
  function loadImg(url) {
    if (!imgs.has(url)) imgs.set(url, new Promise((res) => {
      const i = new Image(); i.decoding = "async";
      i.onload = () => (i.decode ? i.decode().catch(() => {}) : Promise.resolve()).then(() => res(i));
      i.onerror = () => res(null); i.src = url;
    }));
    return imgs.get(url);
  }
  async function coverFor(a) {
    const url = a.dataset.cover && new URL(a.dataset.cover, document.baseURI).href;
    if (!url || !G) return null;
    if (G.covers.has(url)) return G.covers.get(url);
    const p = loadImg(url).then((im) => {
      if (!im) return null;
      const { THREE, renderer } = G;
      const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; renderer.initTexture(t); return t; };
      return { label: tex(labelCanvas(im)), inner: tex(innerCanvas(im)), cd: tex(discCanvas(im, G.cdBase)) };
    });
    G.covers.set(url, p);
    return p;
  }
  // draw upright rows [y0, y1) and columns [x0, x1) of the stored (upside-down) wrap into a box
  function blit(g, im, [x0, x1], [y0, y1], dx, dy, dw, dh) {
    const kx = im.naturalWidth / 1536, ky = im.naturalHeight / 1024;
    g.save(); g.translate(0, dy + dh); g.scale(1, -1);
    g.drawImage(im, x0 * kx, (1024 - y1) * ky, (x1 - x0) * kx, (y1 - y0) * ky, dx, 0, dw, dh);
    g.restore();
  }
  // the insert's texture (1024 x 512, the model's own UV layout): back | spine | front of the wrap
  function labelCanvas(im) {
    const W = 1024, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.fillStyle = WRAP.ink; g.fillRect(0, 0, W, H);
    const dy = INLAY.v[0] * H, dh = (INLAY.v[1] - INLAY.v[0]) * H;
    // back: kept in proportion (the insert is squarer than the wrap), the dark sides run on
    const pxPerM = (INLAY.backFit[1] - INLAY.backFit[0]) * W / INLAY.wBack;
    const bw = INLAY.h * (725 / 1024) * pxPerM, bc = (INLAY.backFit[0] + INLAY.backFit[1]) / 2 * W;
    blit(g, im, [0, 1], [0, 1024], INLAY.back[0] * W, dy, (INLAY.back[1] - INLAY.back[0]) * W, dh);   // its edge colour first
    blit(g, im, WRAP.back, [0, 1024], bc - bw / 2, dy, bw, dh);
    blit(g, im, WRAP.spine, [0, 1024], INLAY.spine[0] * W, dy, (INLAY.spine[1] - INLAY.spine[0]) * W, dh);
    // front: the XBOX 360 band and the kind line cut off (the case has its own green band), a little wider
    blit(g, im, WRAP.front, [WRAP.top, 1024], INLAY.front[0] * W, dy, (INLAY.front[1] - INLAY.front[0]) * W, dh);
    return c;
  }
  // the inside of the insert (seen when the case is open, through the green plastic): the back's art, mirrored so it reads right
  function innerCanvas(im) {
    const W = 1024, H = 512, c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d");
    g.imageSmoothingQuality = "high";
    g.fillStyle = WRAP.ink; g.fillRect(0, 0, W, H);
    const dy = INLAY.v[0] * H, dh = (INLAY.v[1] - INLAY.v[0]) * H;
    const pxPerM = (INLAY.backFit[1] - INLAY.backFit[0]) * W / INLAY.wBack;
    const bw = INLAY.h * (725 / 1024) * pxPerM, bc = (INLAY.backFit[0] + INLAY.backFit[1]) / 2 * W;
    // without the "click again to open" strip at its foot: that is for the outside
    const keep = 850, kh = dh * keep / 1024;
    g.save(); g.translate(2 * bc, 0); g.scale(-1, 1);
    blit(g, im, WRAP.back, [0, keep], bc - bw / 2, dy + (dh - kh) / 2, bw, kh);
    g.restore();
    return c;
  }
  // the disc: the front art printed on it, a silver rim, the model's own hub and clear middle
  function discCanvas(im, base) {
    const S = 512, c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"), m = S / 2, r = 0.427 * S;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#0b0d0b"; g.fillRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.clip();
    g.translate(m, m); g.rotate(Math.PI); g.translate(-m, -m);   // upright when the disc faces the viewer out of the open case
    const fw = 726, fh = 1024 - WRAP.top, w = 2 * r * 1.02, h = w * fh / fw;
    blit(g, im, WRAP.front, [WRAP.top, 1024], m - w / 2, m - h / 2 - r * 0.04, w, h);
    g.restore();
    g.lineWidth = 5; g.strokeStyle = "#c9d0d4";
    g.beginPath(); g.arc(m, m, r - 2.5, 0, Math.PI * 2); g.stroke();
    // the hub: copied from the model's own disc print
    const hr = 0.098 * S;
    g.save(); g.beginPath(); g.arc(m, m, hr, 0, Math.PI * 2); g.clip();
    if (base && (base.width || base.naturalWidth)) g.drawImage(base, 0, 0, S, S);
    else { g.fillStyle = "#b9c0c6"; g.fillRect(0, 0, S, S); }
    g.restore();
    g.lineWidth = 4; g.strokeStyle = "#0b0d0b";
    g.beginPath(); g.arc(m, m, hr, 0, Math.PI * 2); g.stroke();
    return c;
  }

  /* ------------------------------------------------------------------ overlay */
  function sizes() {
    const cw = Math.ceil(innerWidth / PX), ch = Math.ceil(innerHeight / PX);
    const el = cur.el, cv = el.querySelector(".cv-gl");
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; cur.g2 = cv.getContext("2d"); }
    cv.style.width = cw * PX + "px"; cv.style.height = ch * PX + "px";
    if (G && (G.w !== cw || G.h !== ch)) { G.renderer.setSize(cw, ch, false); G.cam.aspect = cw / ch; G.cam.updateProjectionMatrix(); G.w = cw; G.h = ch; }
    return { cw, ch };
  }
  // where things go, in world units: the start (the shelf case), the middle, the disc filling the screen
  function params(rect) {
    const { cw, ch } = sizes(), W = cw * PX, H = ch * PX;
    const k = (2 * CAMZ * Math.tan(FOV * Math.PI / 360)) / H;   // world units per CSS px at the case
    const sC = Math.min(H * 0.62, W * 0.8 / 0.79) * k;          // closed: as big as fits
    const sO = Math.min(H * 0.62, W * 0.9 / OPEN_W) * k;         // open: both halves fit
    const A = { k, sC, sO };
    if (rect && rect.height > 4) {
      A.s0 = rect.height * k; A.x0 = (rect.left + rect.width / 2 - W / 2) * k; A.y0 = -(rect.top + rect.height / 2 - H / 2) * k;
    } else { A.s0 = sC * 0.3; A.x0 = 0; A.y0 = -H * 0.28 * k; }
    const Rw = G.discR * sO;
    A.dFill = Rw / (Math.tan(FOV * Math.PI / 360) * Math.hypot(1, W / H)) * 0.9;
    A.uR = Math.hypot(cw, ch) / 2;
    return A;
  }

  // set every moving part for timeline time t (seconds); the whole open is a pure function of t
  function pose(t) {
    const { root, upper, disc, m4, v, q, q2, s, zAxis } = G, A = cur.A;
    const e1 = io3(ph(t, T.fly)), e2 = io3(ph(t, T.open));
    const sc = lerp(A.s0, lerp(A.sC, A.sO, e2), e1);
    root.scale.setScalar(sc);
    root.position.set(lerp(A.x0, 0, e1) - HINGE_X * sc * e2, lerp(A.y0, 0, e1), Math.sin(Math.PI * e1) * 0.9);
    root.rotation.set(Math.sin(Math.PI * e1) * 0.28 - 0.08 * e2, Math.PI + Math.PI * e1 + 0.12 * e2, 0);
    upper.rotation.y = -Math.PI * e2;
    bend(Math.PI * e2);
    root.updateMatrixWorld(true);
    // the disc: rest place on the cover -> lifted out of the hub -> right in front of the camera
    m4.multiplyMatrices(upper.matrixWorld, G.discRest).decompose(v, q, s);
    const e3 = o3(ph(t, T.lift)), e4 = io3(ph(t, T.come)), pr = ph(t, T.reveal);
    v.z += e3 * 0.17 * s.x; v.y += e3 * 0.03 * s.x;
    // come closer evenly in apparent size (interpolate 1/distance), and keep coming while the page opens
    const d0 = CAMZ - v.z, d1 = A.dFill;
    const d = 1 / lerp(1 / d0, 1 / d1, e4) * (1 - 0.3 * o3(pr));
    disc.position.set(v.x / d0 * (1 - e4) * d, v.y / d0 * (1 - e4) * d, CAMZ - d);
    q2.setFromAxisAngle(zAxis, io3(ph(t, T.spin)) * 4 * Math.PI);
    disc.quaternion.copy(q).slerp(G.qFace, e4).multiply(q2);
    disc.scale.copy(s);
  }
  // one frame: the 3D (optional), the backdrop, the holes, then the copy onto the page
  function draw(t, o = {}) {
    const { renderer } = G;
    const bg = o.bg ?? cur.bgFrom + (1 - cur.bgFrom) * o3(clamp01(t / 0.45));
    const p = o.p ?? ph(t, T.reveal);
    renderer.setClearColor(BG, bg); renderer.clear();
    if (o.show3d !== false) { pose(t); G.root.visible = G.disc.visible = true; renderer.render(G.scene, G.cam); }
    if (p > 0) {
      G.punchU.uP.value = p; G.punchU.uC.value.set(G.w / 2, G.h / 2); G.punchU.uR.value = cur.A.uR;
      renderer.render(G.fx, G.cam);
    }
    const g2 = cur.g2;
    g2.clearRect(0, 0, G.w, G.h); g2.drawImage(G.glc, 0, 0);
    cur.t = t;
  }

  // play timeline time from -> to (to < from plays it backwards), fn(t) per frame; frame times go to stats[name]
  function run(name, from, to, fn, speed = 1) {
    return new Promise((res) => {
      const dur = Math.abs(to - from) / speed, fz = window.CaseView.freeze && window.CaseView.freeze[name];
      const dts = (stats[name] = stats[name] || []), at = (stats[name + "@"] = stats[name + "@"] || []);
      let start = 0, last = 0;
      const step = (now) => {
        if (!start) start = last = now; else { dts.push(now - last); at.push(cur ? +cur.t.toFixed(2) : 0); last = now; }
        const k = dur ? Math.min(1, (now - start) / 1000 / dur) : 1;
        let t = from + (to - from) * k;
        if (fz != null && (to > from ? t >= fz && fz >= from : t <= fz && fz <= from)) { fn(fz); raf = 0; return; }   // held for a screenshot
        fn(t);
        if (k < 1) raf = requestAnimationFrame(step); else { raf = 0; res(); }
      };
      raf = requestAnimationFrame(step);
    });
  }
  function report(name) {
    const d = stats[name] || [];
    if (!d.length) return null;
    const sum = d.reduce((a, b) => a + b, 0);
    const at = stats[name + "@"] || [], top = d.map((x, i) => [x, at[i]]).sort((p, q) => q[0] - p[0]).slice(0, 3).map(([x, t]) => Math.round(x) + "ms@" + t);
    return { frames: d.length, avg: +(sum / d.length).toFixed(2), worst: +Math.max(...d).toFixed(2), over20: d.filter((x) => x > 20).length, top };
  }

  // "loading" ring while something isn't there yet (only shows after 200 ms)
  async function waiting(promise) {
    let box = null, ring = null;
    const tm = setTimeout(() => {
      if (!cur) return;
      box = document.createElement("div"); box.className = "cv-wait";
      cur.el.append(box);
      ring = window.AsciiRing ? window.AsciiRing(box, { label: "loading" }) : null;
      if (ring) ring.set(0.4);
      cur.waited = true;
    }, 200);
    try { return await promise; } finally {
      clearTimeout(tm);
      if (ring) { ring.set(1); ring.stop(); }
      if (box) box.remove();
    }
  }

  function overlay(a, slug) {
    const el = document.createElement("div");
    el.className = "cv"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.tabIndex = -1;
    el.setAttribute("aria-label", a.querySelector(".card-title")?.textContent.trim() || slug);
    el.innerHTML = `<div class="cv-page" tabindex="-1"><div class="cv-body"></div></div><button type="button" class="cv-close"><i>B</i>Back</button>
      <canvas class="cv-gl" aria-hidden="true" width="2" height="2"></canvas>`;
    document.body.append(el);
    document.documentElement.classList.add("cv-open");
    return el;
  }
  // the site under the overlay never scrolls; only the project page does, once it is there (the big iPod has its own wheel)
  const ipodOpen = () => document.documentElement.classList.contains("ipod-open");
  const noScroll = (e) => {
    if (!cur || ipodOpen() || e.target.closest?.(".ipod3d")) return;
    if (busy || !e.target.closest?.(".cv-page")) e.preventDefault();
  };
  addEventListener("wheel", noScroll, { passive: false });
  addEventListener("touchmove", noScroll, { passive: false });

  const pageEl = () => cur.el.querySelector(".cv-page");
  const glEl = () => cur.el.querySelector(".cv-gl");
  function errorPage(href) {
    const main = document.createElement("main");
    main.className = "cv-err";
    main.innerHTML = `<p>This page didn't load.</p><button type="button" class="cv-retry">Try again</button>`;
    return { main, nav: null, id: "", shell: { vars: {}, nav: {} }, url: new URL(href, document.baseURI).href, err: true };
  }
  function fill(page) {
    const body = cur.el.querySelector(".cv-body"), pe = pageEl();
    if (cur.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(cur.main); } catch (e) {}
    for (const v of body.querySelectorAll("video, audio")) v.pause();   // only the page's own clips, never the site's music
    body.replaceChildren(...[page.main, page.nav].filter(Boolean));
    pe.removeAttribute("style"); pe.style.visibility = cur.shown ? "visible" : "hidden";
    for (const [k, v] of Object.entries(page.shell.vars)) pe.style.setProperty(k, v);
    if (page.nav) for (const [k, v] of Object.entries(page.shell.nav)) page.nav.style.setProperty(k, v);
    pe.dataset.page = page.id;
    cur.main = page.main; cur.page = page;
    pe.scrollTop = 0;
    if (!page.err && window.ProjectPage?.mount) try { window.ProjectPage.mount(page.main); } catch (e) {}
  }
  const showPage = (on) => { cur.shown = on; pageEl().style.visibility = on ? "visible" : "hidden"; };
  const showGl = (on) => { glEl().style.visibility = on ? "" : "hidden"; };   // no layout either way
  // the page is up: the rest of the site sleeps, except the music player
  const KEEP = ".ipod3d, .ipod, .ipod-dim";
  function settle() {
    showGl(false);
    for (const el of document.body.children) {
      if (el === cur.el || el.inert || el.matches(KEEP)) continue;
      el.inert = true; el.dataset.cvInert = "";
    }
    cur.el.classList.add("cv-on");
    cur.el.querySelector(".cv-close").focus({ preventScroll: true });
    busy = false;
  }
  const pause = (on) => dispatchEvent(new CustomEvent("cv:pause", { detail: on }));

  /* ------------------------------------------------------------------ open / close */
  function prefetch(a) {
    const href = a && a.getAttribute("href");
    if (!slugOf(href || "")) return;
    getPage(href);
    warm().then((g) => g && coverFor(a));
  }

  async function open(a, opts = {}) {
    if (busy || cur) return;
    const href = a.getAttribute("href"), slug = slugOf(href || "");
    if (!slug) return;
    busy = true;
    for (const k of Object.keys(stats)) delete stats[k];
    const pageP = getPage(href);
    const el = overlay(a, slug);
    cur = { a, opts, el, slug, from: slug, href, bgFrom: 0, t: 0 };
    if (!history.state || history.state.cv !== slug) history.pushState({ cv: slug }, "", "#" + slug);
    el.focus({ preventScroll: true });
    const g = await waiting(warm().then(async (g) => { if (g) await coverFor(a).then((c) => c && use(c)); return g; }));
    if (!cur || cur.el !== el) return;
    if (!g) {                                      // reduced motion or no WebGL: just the page
      const page = await waiting(pageP);
      if (!cur || cur.el !== el) return;
      showGl(false); fill(page || errorPage(href)); showPage(true); settle(); return;
    }
    if (cur.waited) cur.bgFrom = 1;                // the loading screen was already dark: no fade back from clear
    cur.A = params(opts.rect ? opts.rect() : null);
    pageP.then((p) => { if (p && cur && cur.el === el && !cur.page) fill(p); });
    await nextFrame();                             // let a page that is already fetched be laid out first
    if (!cur || cur.el !== el) return;
    draw(0);
    if (opts.hide) opts.hide(true);
    let paused = false;
    await run("open", 0, T.reveal[0], (t) => {
      draw(t);
      if (!paused && t > 0.3) { paused = true; pause(true); }   // the backdrop hides the site by now
      if (cur.page && !cur.shown && t >= T.page) showPage(true);
    });
    if (!cur.page) {
      const page = await waiting(pageP);
      if (!cur || cur.el !== el) return;
      if (!cur.page) fill(page || errorPage(href));
      showPage(true); await nextFrame();
    }
    if (!cur.shown) showPage(true);
    if (!paused) pause(true);
    await run("open", T.reveal[0], T.end, draw);
    cur.stats = report("open");
    settle();
  }
  function use(c) { G.mats.Label.map = c.label; G.mats.CD_label.map = c.cd; G.paper.material.map = c.inner; }

  async function close() {
    if (!cur || busy) return;
    busy = true;
    delete stats.close;
    const { el, opts } = cur;
    el.classList.remove("cv-on");
    for (const v of el.querySelectorAll("video, audio")) v.pause();   // the page's clips only
    el.focus({ preventScroll: true });
    const same = cur.slug === cur.from && opts.rect && G && cur.A;
    if (G && !RM) {
      showGl(true);
      if (same) {
        cur.A = params(opts.rect());                // back to where the shelf case is now
        cur.bgFrom = 0;
        draw(T.end);
        let woke = false;
        await run("close", T.end, 0, (t) => {
          draw(t);
          if (cur.shown && t < T.page) showPage(false);
          if (!woke && t < 0.6) { woke = true; pause(false); }   // the shelf and the aurora draw again just before they show
        }, CLOSE_SPEED);
        if (!woke) pause(false);
      } else {                                    // another page by now, or no shelf case: the pixels close over it and open on the site
        if (!cur.A) cur.A = params(null);
        await run("close", 1, 0, (p) => draw(T.end, { show3d: false, bg: 1, p }), 1 / 0.32);
        showPage(false); pause(false);
        await run("close", 0, 1, (p) => draw(T.end, { show3d: false, bg: 1, p }), 1 / 0.36);
      }
    } else pause(false);
    if (opts.hide) opts.hide(false);
    if (cur.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(cur.main); } catch (e) {}
    if (G && !RM) { await nextFrame(); await nextFrame(); }   // the shelf draws its case again before ours goes
    for (const x of document.querySelectorAll("[data-cv-inert]")) { x.inert = false; delete x.dataset.cvInert; }   // after the motion: it restyles the whole site
    window.CaseView.lastStats = { open: cur.stats, close: report("close"), swap: report("swap") };
    el.remove();
    document.documentElement.classList.remove("cv-open");
    const a = cur.a; cur = null; busy = false;
    if (!opts.rect) a.focus?.({ preventScroll: true });
  }

  async function swap(href, slug) {               // "Next: ..." inside the page: pixels close over it, the new page opens out
    busy = true;
    cur.el.classList.remove("cv-on");
    const pageP = getPage(href);
    const fx = G && !RM && cur.A;
    if (fx) {
      showGl(true);
      await run("swap", 1, 0, (p) => draw(T.end, { show3d: false, bg: 1, p }), 1 / 0.3);
    }
    const page = (await waiting(pageP)) || errorPage(href);
    if (!cur) return;
    fill(page); cur.slug = slug; cur.href = href;
    history.replaceState({ cv: slug }, "", "#" + slug);
    if (fx) {
      await nextFrame();
      await run("swap", 0, 1, (p) => draw(T.end, { show3d: false, bg: 1, p }), 1 / 0.4);
      showGl(false);
    }
    cur.el.classList.add("cv-on");
    cur.el.querySelector(".cv-close").focus({ preventScroll: true });
    busy = false;
  }
  async function retry() {
    busy = true;
    const page = await waiting(getPage(cur.href));
    if (!cur) return;
    if (page) fill(page);
    busy = false;
  }

  // B Back / Esc go through history, so the browser's back button does the same thing
  const back = () => { if (history.state && history.state.cv) history.back(); else close(); };
  const cardFor = (slug) => document.querySelector(`.shelf .cards a[href$="projects/${CSS.escape(slug)}.html"]`);
  addEventListener("popstate", () => {
    const s = history.state && history.state.cv;
    if (cur && !s) close();
    else if (!cur && s && cardFor(s)) open(cardFor(s));   // forward again
  });
  addEventListener("hashchange", () => { if (!cur) deep(); });   // #kiri typed into the address bar
  addEventListener("keydown", (e) => {
    if (!cur || ipodOpen()) return;                 // the big iPod has the keys while it is up
    if (e.key === "Escape" && !busy) { e.preventDefault(); back(); }
    else if (busy && [" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(e.key)) e.preventDefault();
  });
  addEventListener("resize", () => {
    if (!cur || !cur.A || !G) return;
    cur.A = params(cur.opts.rect && cur.slug === cur.from ? cur.opts.rect() : null);
    if (busy && !raf) draw(cur.t);
  });

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (cur) {
      if (!e.target.closest(".cv")) return;         // the iPod and anything else above the overlay
      if (busy) { e.preventDefault(); return; }
      if (e.target.closest(".cv-close")) { back(); return; }
      if (e.target.closest(".cv-retry")) { retry(); return; }
      const l = e.target.closest(".cv-body a[href]");
      if (!l) return;
      const raw = l.getAttribute("href");
      if (raw.startsWith("#")) {                     // a place on the page itself: scroll there, the address stays
        e.preventDefault();
        const id = decodeURIComponent(raw.slice(1)), t = id && pageEl().querySelector("#" + CSS.escape(id));
        if (t) t.scrollIntoView({ block: "start", behavior: RM ? "auto" : "smooth" });
        return;
      }
      const u = new URL(l.href);
      if (u.origin !== location.origin) return;     // other sites: a new tab (fetchPage set target)
      const s = slugOf(u.pathname);
      if (s) { e.preventDefault(); if (s !== cur.slug) swap(u.href, s); else pageEl().scrollTo({ top: 0 }); }
      else if (/(\/index\.html|\/)$/.test(u.pathname)) {   // "All work" and the header links
        e.preventDefault();
        const hash = u.hash;
        back();
        if (hash && hash !== "#work") setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 50);
      }
      return;
    }
    // any link to a project on this page opens it here (the shelf's own card when there is one)
    const l = e.target.closest("a[href]");
    if (!l || l.target === "_blank") return;
    const raw = l.getAttribute("href"), s = slugOf(raw || "");
    if (!s || new URL(l.href).origin !== location.origin) return;
    e.preventDefault();
    open(l.closest(".shelf .cards") ? l : cardFor(s) || l);
  });

  // load the 3D early: when the Work shelves come near
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); warm(); } }, { rootMargin: "1200px 0px" });
    document.querySelectorAll(".shelf").forEach((s) => io.observe(s));
  }

  // a link to #bit-it opens that case straight away
  function deep() {
    const s = location.hash.slice(1), a = s && /^[\w-]+$/.test(s) && cardFor(s);
    if (a) { history.replaceState(null, "", location.pathname + location.search); open(a); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", deep); else deep();

  window.CaseView = { open, close, prefetch, warm, stats, freeze: null, lastStats: null, get state() { return cur && { slug: cur.slug, t: cur.t, busy, A: cur.A, stats: cur.stats }; } };
})();
