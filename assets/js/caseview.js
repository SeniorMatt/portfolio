/* caseview.js: a game case opens right here instead of leaving the page.
   ps1.js calls CaseView.open(link, { rect, hide }) on the second click (and CaseView.prefetch(link) on the
   first one). A real 3D case (assets/3d/models/xbox_one_case.glb, "Xbox Game case" by Tonino, CC BY 4.0)
   with the game's own cover printed on its paper insert and on its disc opens; until the case turns
   edge-on, what flies is a copy of the shelf's own case (its model, materials and cover), started exactly
   where the shelf draws it (same pose, size, light, view and pixel; a 3-frame cross-fade there). It flies
   to the middle over the live site turning to its front, the cover swings open on
   its spine, the disc lifts out of the hub, spins and comes at you until it fills the screen. Then the
   level-load fade of 16-bit platformers, stepped at 15 fps (a change every other frame at 60 Hz): the
   spinning disc breaks up into a mosaic whose blocks grow in even steps while the brightness drops to
   black, a short black hold, then the project page comes in the other way round: big dark blocks that
   shrink back to sharp as the brightness comes up, and at the last step the page itself.
   "B Back", Esc or the browser's back plays it all in reverse into the shelf; "Next" fades page to page.
   Drawing: one WebGL canvas, shown directly and scaled up with hard edges: at the shelf's own pixel
   during the flight (ps1.js PIXEL mode: 0.8 rendered px per CSS px), at the block size during the fade
   (the 3D is rendered that small). The page's blocks are averaged from a 1:1 drawing of the real page as
   it is laid out (its colours, pictures and text lines), made in a 2D canvas while the screen is black;
   the page itself never animates. The brightness is a black layer over it all, its opacity stepped.
   Clicks on the plain card links (keyboard, no WebGL) open it too, from the middle of the screen. */
(() => {
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ME = document.currentScript ? new URL(".", document.currentScript.src) : new URL("assets/js/", document.baseURI);
  const U = (p) => new URL(p, ME).href;
  const FINE = 0.8;                              // the shelf's pixel when ps1.js can't say (SCALE.shelf: 0.8 rendered px per CSS px)
  const FOV = 30, CAMZ = 10;
  let FPS = 15;                                 // the fade's steps: the mosaic and the brightness change every other frame at 60 Hz
  let LV = 8;                                  // mosaic levels each way: the block grows by 1/8 of the biggest and the light drops 1/8 a step
  let HOLD = 1;                                // steps of black between the two (after the out's last one, already black)
  let NSTEP = LV + HOLD + LV;                  // out: levels 1..LV, the hold, in: LV-1..0 (0 is the page itself)
  const FADE = 3;                                // frames the overlay's case and the shelf's cross-fade over
  const HINGE_X = -0.4176;                       // the spine hinge in model units (tools/build_caseview_glb.mjs)
  const OPEN_W = 1.66;                           // the open case is 1.66 x as wide as it is tall
  // the cover wraps (assets/img/covers/<slug>.webp): 1536 x 1024, stored upside down, back | spine | front,
  // the front's top 118 px are the white XBOX 360 band (the green band of this case replaces it)
  const WRAP = { back: [0, 725], spine: [725, 810], front: [810, 1536], top: 170, ink: "#101210" };
  // the model's paper insert, measured from its mesh: UV ranges (u: back | spine | front, v: top..bottom) and size in m
  const INLAY = { back: [0.079, 0.4705], backFit: [0.088, 0.4705], spine: [0.4705, 0.512], front: [0.512, 0.903], v: [0.222, 0.845], wBack: 0.1322, h: 0.1406 };
  // the open timeline, in seconds: [start, length]
  const T = { fly: [0, 0.72], open: [0.56, 0.62], lift: [1.08, 0.3], spin: [1.1, 0.4], come: [1.22, 0.62], reveal: [1.9, NSTEP / FPS] };
  T.out = [T.reveal[0], LV / FPS];               // the 3D's half of it
  T.mid = T.reveal[0] + LV / FPS;                // the black hold: the page changes here
  T.end = T.reveal[0] + T.reveal[1];
  // the default open ("mosaic", fast, 12 fps): the whole view goes to 4/8/16/32-px blocks while it fades to black, one black
  // frame, then the page comes back the same way. mosaicMode() swaps the fade's numbers for it and settle() puts them back
  let MOS = false;
  const DEF = { FPS, LV, HOLD, NSTEP, T: JSON.parse(JSON.stringify(T)) };
  function mosaicMode(on) {
    if (on === MOS) return;
    MOS = on;
    if (on) {
      FPS = 12; LV = 5; HOLD = 0; NSTEP = 10;
      T.fly = [0, 0.3]; T.open = [0.03, 0.3]; T.lift = T.spin = T.come = [9, 0.1]; T.reveal = [4 / 12, NSTEP / FPS];
    } else {
      ({ FPS, LV, HOLD, NSTEP } = DEF);
      Object.assign(T, JSON.parse(JSON.stringify(DEF.T)));
    }
    T.out = [T.reveal[0], LV / FPS]; T.mid = T.reveal[0] + LV / FPS; T.end = T.reveal[0] + T.reveal[1];
  }
  const SPIN = 2 * Math.PI * 1.1;                // the disc's turn once it is up to speed, rad/s (about 33 degrees a step at 12 fps)
  const CLOSE_SPEED = 1.3;                       // the flight back is a little quicker (the stepped part keeps 12 fps)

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
  // every case page and its pictures load in the background soon after the site opens: nothing waits later
  const keep = [];
  async function preloadAll() {
    const links = [...document.querySelectorAll(".shelf .cards a, .pshelf a")].filter((a) => slugOf(a.getAttribute("href") || ""));
    for (const a of links) {
      const page = await getPage(a.getAttribute("href"));
      if (!page || !page.main) continue;
      const urls = new Set();
      for (const n of page.main.querySelectorAll("img[src], video[poster], source[srcset], img[srcset]")) {
        const u = n.getAttribute("src") || n.getAttribute("poster") || (n.getAttribute("srcset") || "").split(/[\s,]/)[0];
        if (u && !u.startsWith("data:")) try { urls.add(new URL(u, page.url || location.href).href); } catch (e) {}
      }
      await Promise.all([...urls].map((u) => new Promise((done) => {
        const i = new Image(); i.decoding = "async"; i.onload = i.onerror = () => done(); i.src = u; keep.push(i);
      })));
    }
  }
  let casesJob = null;
  window.CASES = () => (casesJob ||= Promise.all([preloadAll(), warm()]).catch(() => {}));   // loadall.js asks for it while the loading screen is up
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
    const { gltfLoader } = await import(U("gltf.js"));   // GLTFLoader + the meshopt decoder
    const glc = document.createElement("canvas");
    const gl = glc.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: !!window.CV_SHOT });   // CV_SHOT: test screenshots only
    if (!gl) return null;
    const renderer = new THREE.WebGLRenderer({ canvas: glc, context: gl, alpha: true, antialias: false });
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.autoClear = false;
    const gltf = await gltfLoader().loadAsync(U("../3d/models/xbox_one_case.glb"));

    const scene = new THREE.Scene();
    // the shelf's light (ps1.js createMount, calmed down by makeShelf); open() copies the live values over
    // and turns the rig with the shelf camera's view, so the case is lit the same as on the shelf
    const lg = new THREE.Group(); scene.add(lg);
    const lights = [new THREE.AmbientLight(0xffffff, 0.75), new THREE.HemisphereLight(0xcfe6ff, 0xb9cf9a, 1.0),
      new THREE.DirectionalLight(0xfff3dc, 2.1 * 0.8), new THREE.DirectionalLight(0xa8ccff, 0.8 * 0.8), new THREE.DirectionalLight(0xdfeeff, 1.4 * 0.8)];
    lights[2].position.set(-3, 5, 6); lights[3].position.set(5, 1, 4); lights[4].position.set(2, 3, -6);
    lg.add(...lights);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.3, 40);
    cam.position.set(0, 0, CAMZ); cam.updateMatrixWorld();

    const root = new THREE.Group(); scene.add(root);
    const model = gltf.scene; root.add(model);
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model);   // the closed case, in the root's own units
    const upper = model.getObjectByName("upper"), inlay = model.getObjectByName("inlay"), disc = model.getObjectByName("disc");
    const logo = model.getObjectByName("logo"); if (logo) logo.visible = false;   // owner: the band must not say "XBOX ONE" (the shelf cases are 360 ones)
    const mats = {};
    model.traverse((o) => {
      if (!o.isMesh) return;
      const m = o.material;
      if ("metalness" in m) { m.metalness = 0; m.roughness = Math.max(m.roughness ?? 0.6, 0.55); }
      if (m.name === "Glossy") { m.transparent = false; m.opacity = 1; m.depthWrite = true; m.alphaTest = 0; m.needsUpdate = true; }   // the green plastic: opaque (review: it read as glass)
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

    // the page's mosaic: one full-screen picture of it at a time, one texel per block
    const none = new THREE.CanvasTexture(Object.assign(document.createElement("canvas"), { width: 2, height: 2 }));
    const quadM = new THREE.MeshBasicMaterial({ map: none, depthTest: false, depthWrite: false, toneMapped: false });
    const qScene = new THREE.Scene(), qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadM); qm.position.z = -0.5; qm.frustumCulled = false; qScene.add(qm);

    const c = box.getCenter(new THREE.Vector3()), hs = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    G = { THREE, renderer, glc, scene, cam, root, model, upper, inlay, disc, paper, mats, P0, N0, front, discRest, discR, cdBase,
      lg, lights, quadM, qScene, qCam, box: { c, hs }, Pov: new THREE.Matrix4(),
      qFace: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI),
      qBackInv: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI), qI: new THREE.Quaternion(),
      zAxis: new THREE.Vector3(0, 0, 1), m4: new THREE.Matrix4(), m5: new THREE.Matrix4(), m6: new THREE.Matrix4(),
      v: new THREE.Vector3(), v2: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), q3: new THREE.Quaternion(),
      s: new THREE.Vector3(), e: new THREE.Euler(), boxes: new WeakMap(),
      covers: new Map(), w: 0, h: 0, aw: 0, ah: 0 };
    // compile every shader and upload the meshes now, so the first real frame doesn't stall
    renderer.setSize(64, 40, false);
    renderer.compile(scene, cam); renderer.compile(qScene, qCam);
    renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.render(qScene, qCam);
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
  // the insert's texture (2048 x 1024, the model's own UV layout): back | spine | front of the wrap.
  // Big enough that the front gets every pixel of the cover file (726 px of it over 800), as sharp as on the shelf
  function labelCanvas(im) {
    const W = 2048, H = 1024, c = document.createElement("canvas"); c.width = W; c.height = H;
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
    const S = 1024, c = document.createElement("canvas"); c.width = c.height = S;
    const g = c.getContext("2d"), m = S / 2, r = 0.427 * S;
    g.imageSmoothingQuality = "high";
    g.fillStyle = "#0b0d0b"; g.fillRect(0, 0, S, S);
    g.save();
    g.beginPath(); g.arc(m, m, r, 0, Math.PI * 2); g.clip();
    g.translate(m, m); g.rotate(Math.PI); g.translate(-m, -m);   // upright when the disc faces the viewer out of the open case
    const fw = 726, fh = 1024 - WRAP.top, w = 2 * r * 1.02, h = w * fh / fw;
    blit(g, im, WRAP.front, [WRAP.top, 1024], m - w / 2, m - h / 2 - r * 0.04, w, h);
    g.restore();
    g.lineWidth = 10; g.strokeStyle = "#c9d0d4";
    g.beginPath(); g.arc(m, m, r - 5, 0, Math.PI * 2); g.stroke();
    // the hub: copied from the model's own disc print
    const hr = 0.098 * S;
    g.save(); g.beginPath(); g.arc(m, m, hr, 0, Math.PI * 2); g.clip();
    if (base && (base.width || base.naturalWidth)) g.drawImage(base, 0, 0, S, S);
    else { g.fillStyle = "#b9c0c6"; g.fillRect(0, 0, S, S); }
    g.restore();
    g.lineWidth = 8; g.strokeStyle = "#0b0d0b";
    g.beginPath(); g.arc(m, m, hr, 0, Math.PI * 2); g.stroke();
    return c;
  }

  /* ------------------------------------------------------------------ the shelf case, as ps1.js draws it */
  // its mount and its case's parts (ps1.js keeps them on window.PS1.mounts[].model.debug.cases)
  function shelfOf(a, opts) {
    if (opts.pose) return opts.pose();             // a direct hook from ps1.js, when it has one
    const ms = window.PS1 && window.PS1.mounts;
    const m = ms && ms.find((x) => x.type === "shelf" && x.el.contains(a));
    const cases = m && m.model && m.model.debug && m.model.debug.cases;
    if (!cases || !m.camera) return null;
    const i = [...m.el.querySelectorAll(".cards a")].indexOf(a);
    const part = cases[i] && cases[i].parts && cases[i].parts[0];
    return part && part.scaleG ? { m, obj: part.scaleG } : null;
  }
  // the box of the shelf's model in the frame of its scale group (once per case)
  function shelfBox(obj) {
    if (G.boxes.has(obj)) return G.boxes.get(obj);
    const { THREE } = G, inv = obj.matrixWorld.clone().invert(), b = new THREE.Box3(), bb = new THREE.Box3(), mm = new THREE.Matrix4();
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      bb.copy(o.geometry.boundingBox).applyMatrix4(mm.multiplyMatrices(inv, o.matrixWorld)); b.union(bb);
    });
    // our case is a different model (an Xbox One case, a little wider and with a green band): it is
    // stretched to the shelf case's box at the start, and the stretch eases out on the way
    const hs = b.getSize(new THREE.Vector3()).multiplyScalar(0.5), c = b.getCenter(new THREE.Vector3());
    const k = new THREE.Vector3(hs.x / G.box.hs.x, hs.y / G.box.hs.y, hs.z / G.box.hs.z);
    const r = { k, t: c.clone().sub(G.box.c.clone().multiply(k)) };
    G.boxes.set(obj, r);
    return r;
  }
  // the start: where the shelf case is right now, in front of our camera, and the projection that puts
  // it on exactly the same window pixels as the shelf camera does (its fov, its mount's place on the page)
  function start() {
    const S = cur.S, sh = cur.shelf;
    if (sh) {
      const { m, obj } = sh, r = m.el.getBoundingClientRect(), W = innerWidth, H = innerHeight;
      if (r.width > 4 && r.height > 4) {
        G.m5.set(r.width / W, 0, 0, (2 * r.left + r.width) / W - 1, 0, r.height / H, 0, 1 - (2 * r.top + r.height) / H, 0, 0, 1, 0, 0, 0, 0, 1);
        S.P.multiplyMatrices(G.m5, m.camera.projectionMatrix);
        const e = S.P.elements, o = G.Pov.elements;
        e[2] = o[2]; e[6] = o[6]; e[10] = o[10]; e[14] = o[14];   // our near / far
        const bx = shelfBox(obj);
        G.m6.compose(bx.t, G.qI, bx.k);
        S.M.multiplyMatrices(m.camera.matrixWorldInverse, obj.matrixWorld).multiply(G.m6).premultiply(G.cam.matrixWorld);
        S.M.decompose(S.p, S.q, S.s);
        S.c.copy(S.q).multiply(G.qBackInv);         // what the shelf adds to our "facing away" start (its camera's tilt, the case's turn)
        return S;
      }
    }
    // no shelf case (a plain card link, the keyboard): small, from the bottom middle, facing away
    const A = cur.A;
    S.P.copy(G.Pov); S.p.set(A.x0, A.y0, 0); S.s.setScalar(A.s0); S.c.identity();
    return S;
  }
  // the shelf's light, turned with its camera into our view
  function lightsFrom(sh) {
    G.lg.quaternion.identity();
    if (!sh) return;
    const src = [];
    sh.m.scene && sh.m.scene.traverse((o) => { if (o.isLight) src.push(o); });
    if (src.length === G.lights.length && src.every((o, i) => o.type === G.lights[i].type)) {
      src.forEach((o, i) => {
        const d = G.lights[i]; d.color.copy(o.color); d.intensity = o.intensity; d.position.copy(o.position);
        if (o.groundColor) d.groundColor.copy(o.groundColor);
      });
    }
    G.m4.multiplyMatrices(G.cam.matrixWorld, sh.m.camera.matrixWorldInverse).decompose(G.v, G.lg.quaternion, G.s);
  }

  // the shelf's own case, copied (same model, same materials and cover): it is what flies until the case
  // turns edge-on, where our Xbox One case (the one that opens) takes over
  function ghost(sh) {
    if (G.ghost) { G.root.remove(G.ghost); G.ghost = null; }
    if (!sh) return;
    const g = new G.THREE.Group();
    for (const ch of sh.obj.children) g.add(ch.clone(true));
    g.traverse((o) => { o.visible = true; o.layers.set(0); });
    G.ghost = g; G.ghostBox = shelfBox(sh.obj);
    G.root.add(g);
  }
  // which of the two cases shows, and the copy's own stretch: none at the start (it is the shelf case),
  // and it keeps its shape while the box eases from the shelf's proportions to ours
  function ghostAt(e1) {
    const on = !!G.ghost && e1 < 0.5;
    G.model.visible = !on; G.disc.visible = !on;
    if (!G.ghost) return;
    G.ghost.visible = on;
    const { k, t } = G.ghostBox, f = G.v2;
    f.set(lerp(1, k.x, e1) / k.x, lerp(1, k.y, e1) / k.y, lerp(1, k.z, e1) / k.z);
    G.ghost.scale.copy(f);
    G.ghost.position.copy(t).multiply(f).negate();
  }

  /* ------------------------------------------------------------------ overlay */
  // the canvas: at the shelf's pixel while things fly (B = 0), one rendered px per B x B CSS px block in the fade
  // (the blocks start at the top left, the last row and column run off the window's edge)
  function setMode(B) {
    const W = innerWidth, H = innerHeight, c = G.glc;
    const w = B ? Math.ceil(W / B) : Math.max(16, Math.round(W * cur.fine));
    const h = B ? Math.ceil(H / B) : Math.max(16, Math.round(H * cur.fine));
    if (G.w !== w || G.h !== h) { G.renderer.setSize(w, h, false); G.w = w; G.h = h; }
    const cw = (B ? w * B : W) + "px", ch = (B ? h * B : H) + "px";
    if (c.style.width !== cw) c.style.width = cw;
    if (c.style.height !== ch) c.style.height = ch;
    if (G.aw !== W || G.ah !== H) { G.cam.aspect = W / H; G.cam.updateProjectionMatrix(); G.Pov.copy(G.cam.projectionMatrix); G.aw = W; G.ah = H; }
  }
  // where things go, in world units: the fallback start, the middle, the disc filling the screen
  function params(rect) {
    const W = innerWidth, H = innerHeight;
    const k = (2 * CAMZ * Math.tan(FOV * Math.PI / 360)) / H;   // world units per CSS px at the case
    const sC = Math.min(H * 0.62, W * 0.8 / 0.79) * k;          // closed: as big as fits
    const sO = Math.min(H * 0.62, W * 0.9 / OPEN_W) * k;         // open: both halves fit
    const A = { k, sC, sO, bmax: Math.max(16, Math.min(32, Math.round(Math.min(W, H) * 0.036))) };   // the biggest block, CSS px
    if (rect && rect.height > 4) {
      A.s0 = rect.height * k; A.x0 = (rect.left + rect.width / 2 - W / 2) * k; A.y0 = -(rect.top + rect.height / 2 - H / 2) * k;
    } else { A.s0 = sC * 0.3; A.x0 = 0; A.y0 = -H * 0.28 * k; }
    const Rw = G.discR * sO;
    A.dFill = Rw / (Math.tan(FOV * Math.PI / 360) * Math.hypot(1, W / H)) * 0.9;
    return A;
  }
  // everything that depends on where it opens from (again on close: the window may have changed)
  function setup() {
    const { THREE } = G;
    cur.shelf = shelfOf(cur.a, cur.opts);
    const fine = cur.shelf && cur.shelf.m.lw / cur.shelf.m.w;
    cur.fine = fine > 0.2 && fine < 4 ? fine : FINE;
    cur.S = cur.S || { P: new THREE.Matrix4(), M: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), c: new THREE.Quaternion() };
    lightsFrom(cur.shelf);
    ghost(cur.shelf);
    G.aw = 0; setMode(0);
    cur.A = params(cur.opts.rect ? cur.opts.rect() : null);
    const c = G.glc;
    c.className = "cv-gl"; c.setAttribute("aria-hidden", "true");
    if (c.parentNode !== cur.el) cur.el.append(c);
  }

  // the open timeline in use: T (default) or a ?open=a|b|c variant's (see the variants block, before open())
  let TT = T, EZ = {}, VX = null;
  // the disc's turn: it speeds up out of the hub, then keeps going (it never stops while it is on screen)
  function spinAt(t) {
    const x = t - TT.spin[0], r = TT.spin[1], K = VX ? VX.spinK : 1;
    return K * (x <= 0 ? 0 : x < r ? SPIN * x * x / (2 * r) : SPIN * (x - r / 2));
  }
  // set every moving part for timeline time t (seconds); the whole open is a pure function of t
  function pose(t) {
    const { root, upper, disc, m4, v, q, q2, s, zAxis } = G, A = cur.A;
    const e1 = (EZ.fly || io3)(ph(t, TT.fly)), e2 = (EZ.open || io3)(ph(t, TT.open));
    const S = start(), sc = lerp(A.sC, A.sO, e2);
    root.scale.copy(S.s).lerp(G.v2.set(sc, sc, sc), e1);
    root.position.copy(S.p).lerp(G.v2.set(-HINGE_X * sc * e2, 0, 0), e1);
    root.position.z += Math.sin(Math.PI * e1) * 0.9;
    G.e.set(Math.sin(Math.PI * e1) * 0.28 - 0.08 * e2, Math.PI + Math.PI * e1 + 0.12 * e2, 0);
    root.quaternion.setFromEuler(G.e).premultiply(G.q3.copy(S.c).slerp(G.qI, e1));
    // the view: the shelf's at the start, ours in the middle
    const pm = G.cam.projectionMatrix.elements, a0 = S.P.elements, a1 = G.Pov.elements;
    for (let i = 0; i < 16; i++) pm[i] = a0[i] + (a1[i] - a0[i]) * e1;
    G.cam.projectionMatrixInverse.copy(G.cam.projectionMatrix).invert();
    upper.rotation.y = -Math.PI * e2;
    bend(Math.PI * e2);
    ghostAt(e1);
    if (VX && VX.root) VX.root(t, root);   // ?open=b: the dolly and the tilt
    root.updateMatrixWorld(true);
    // the disc: rest place on the cover -> lifted out of the hub -> right in front of the camera
    m4.multiplyMatrices(upper.matrixWorld, G.discRest).decompose(v, q, s);
    const e3 = (EZ.lift || o3)(ph(t, TT.lift)), e4 = io3(ph(t, TT.come)) * (VX ? VX.comeMax : 1), pr = ph(t, TT.out);
    v.z += e3 * 0.17 * s.x; v.y += e3 * 0.03 * s.x;
    // come closer evenly in apparent size (interpolate 1/distance), and keep coming while it breaks up
    const d0 = CAMZ - v.z, d1 = A.dFill;
    const d = 1 / lerp(1 / d0, 1 / d1, e4) * (1 - 0.3 * o3(pr));
    disc.position.set(v.x / d0 * (1 - e4) * d, v.y / d0 * (1 - e4) * d, CAMZ - d);
    q2.setFromAxisAngle(zAxis, spinAt(t));
    disc.quaternion.copy(q).slerp(G.qFace, e4).multiply(q2);
    disc.scale.copy(s);
  }

  /* ------------------------------------------------------------------ the page, as a mosaic */
  const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } };
  const clear = (c) => !c || c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  function fit(g, src, iw, ih, r, mode) {
    if (iw && ih && (mode === "cover" || mode === "contain")) {
      const k = (mode === "cover" ? Math.max : Math.min)(r.width / iw, r.height / ih), w = iw * k, h = ih * k;
      g.save(); g.beginPath(); g.rect(r.left, r.top, r.width, r.height); g.clip();   // a cover picture stays in its box
      g.drawImage(src, r.left + (r.width - w) / 2, r.top + (r.height - h) / 2, w, h);
      g.restore();
    } else g.drawImage(src, r.left, r.top, r.width, r.height);
  }
  // the words of a text node in its element's font and colour, each one fitted into the box the page laid it out in
  function words(g, n, s, range, H) {
    g.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    if ("letterSpacing" in g) g.letterSpacing = s.letterSpacing === "normal" ? "0px" : s.letterSpacing;
    g.fillStyle = s.color; g.textBaseline = "alphabetic";
    const m = g.measureText("Hg"), asc = m.fontBoundingBoxAscent || parseFloat(s.fontSize) * 0.8, desc = m.fontBoundingBoxDescent || parseFloat(s.fontSize) * 0.2;
    const tt = s.textTransform;
    for (const w of n.data.matchAll(/[^\s-]+-*|-+/g)) {   // the pieces a line can break between: spaces, and after a hyphen
      range.setStart(n, w.index); range.setEnd(n, w.index + w[0].length);
      const rs = range.getClientRects(), r = rs[0];
      if (!r || r.bottom < 0 || r.top > H || r.width < 1) continue;
      if (rs.length > 1) { for (const q of rs) g.fillRect(q.left, q.top + q.height * 0.2, q.width, q.height * 0.6); continue; }   // broken anywhere: bars
      const str = tt === "uppercase" ? w[0].toUpperCase() : tt === "lowercase" ? w[0].toLowerCase() : w[0];
      const mw = g.measureText(str).width;
      if (!mw) continue;
      g.save();
      g.translate(r.left, r.top + (r.height - asc - desc) / 2 + asc); g.scale(r.width / mw, 1);
      g.fillText(str, 0, 0);
      g.restore();
    }
  }
  // a quick drawing of what is on screen of the page: backgrounds, pictures, videos, canvases and its text
  // (all a block of the mosaic needs, close enough that its smallest blocks match the page)
  function paint(g, root, W, H, pics) {
    const range = document.createRange();
    const visit = (el) => {
      for (const ch of el.children) {
        if (ch.classList && ch.classList.contains("cv")) continue;   // the overlay itself
        const s = getComputedStyle(ch);
        if (s.display === "none" || +s.opacity < 0.05) continue;
        const r = ch.getBoundingClientRect();
        if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) { if (s.position !== "fixed" && s.position !== "sticky") continue; }
        if ((r.width <= 1 || r.height <= 1) && s.overflow !== "visible") continue;   // for screen readers only
        g.save();
        if (+s.opacity < 1) g.globalAlpha = +s.opacity;
        if (!clear(s.backgroundColor) && r.width && r.height) { g.fillStyle = s.backgroundColor; g.fillRect(r.left, r.top, r.width, r.height); }
        for (const [side, x, y, w, h] of [["Top", 0, 0, 1, 0], ["Bottom", 0, 1, 1, 0], ["Left", 0, 0, 0, 1], ["Right", 1, 0, 0, 1]]) {
          const bw = parseFloat(s["border" + side + "Width"]), bc = s["border" + side + "Color"];
          if (!bw || s["border" + side + "Style"] === "none" || clear(bc)) continue;
          g.fillStyle = bc;
          g.fillRect(r.left + x * (r.width - bw), r.top + y * (r.height - bw), w ? r.width : bw, h ? r.height : bw);
        }
        const tag = ch.tagName.toUpperCase();
        if (pics) try {
          if (tag === "IMG" && ch.complete && ch.naturalWidth && sameOrigin(ch.currentSrc || ch.src)) fit(g, ch, ch.naturalWidth, ch.naturalHeight, r, s.objectFit);
          else if (tag === "VIDEO" && ch.readyState >= 2 && sameOrigin(ch.currentSrc)) fit(g, ch, ch.videoWidth, ch.videoHeight, r, s.objectFit);
          else if (tag === "CANVAS" && ch.width && ch.height) g.drawImage(ch, r.left, r.top, r.width, r.height);
        } catch (e) {}
        for (const n of ch.childNodes) if (n.nodeType === 3 && /\S/.test(n.data)) words(g, n, s, range, H);
        g.restore();
        if (tag !== "SVG" && tag !== "VIDEO" && tag !== "CANVAS") visit(ch);
      }
    };
    visit(root);
  }
  // the page as it is on screen right now, 1:1 in CSS px; its mosaic levels are averaged from it
  function makeSnap(root, key = "snap") {
    const W = innerWidth, H = innerHeight, pe = root || pageEl(), t0 = performance.now();
    const shot = (pics) => {                        // a new canvas each time: one that a picture from elsewhere tainted stays so
      const c = document.createElement("canvas"); c.width = W; c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true }), bg = getComputedStyle(pe).backgroundColor;
      g.fillStyle = clear(bg) ? "#111" : bg; g.fillRect(0, 0, W, H);
      paint(g, pe, W, H, pics);
      return g.getImageData(0, 0, W, H);
    };
    let img;
    try { img = shot(true); } catch (e) { img = shot(false); }   // a picture from elsewhere got in: without pictures
    if (key === "snapS") { if (cur.snapS) cur.snapS.tex.forEach((t) => t.dispose()); cur.snapS = { img, W, H, tex: new Map(), grid: new Map() }; return; }
    if (cur.snap) cur.snap.tex.forEach((t) => t.dispose());
    cur.snap = { img, W, H, tex: new Map(), grid: new Map() };
    cur.k = null;
    stats.snapMs = Math.max(stats.snapMs || 0, Math.round(performance.now() - t0));
  }
  // the pictures on screen of a page just put in, so its blocks have them (a short wait, in the black)
  function picsIn(ms) {
    const H = innerHeight, list = [];
    for (const im of pageEl().querySelectorAll("img")) {
      if (im.complete && im.naturalWidth) continue;
      const r = im.getBoundingClientRect();
      if (!r.width || r.bottom < 0 || r.top > H) continue;
      im.loading = "eager";
      list.push(im.decode().catch(() => {}));
    }
    return list.length ? Promise.race([Promise.all(list), new Promise((r) => setTimeout(r, ms))]) : null;
  }
  function dropSnap() { if (cur.snap) cur.snap.tex.forEach((t) => t.dispose()); cur.snap = null; if (cur.snapS) cur.snapS.tex.forEach((t) => t.dispose()); cur.snapS = null; }
  // the page's colour sums and pixel counts in B x B blocks: from the pixels for the smallest block, the
  // bigger ones (its multiples) from its blocks, so the whole set costs about one pass over the page
  function grid(B) {
    const sn = cur.snap;
    if (sn.grid.has(B)) return sn.grid.get(B);
    const { W, H } = sn, b0 = blockOf(1), w = Math.ceil(W / B), h = Math.ceil(H / B);
    const sum = new Uint32Array(w * h * 3), n = new Uint32Array(w * h);
    const from = B !== b0 && B % b0 === 0 ? grid(b0) : null;
    const [SW, SH, k, ss, sc] = from ? [from.w, from.h, B / b0, from.sum, from.n] : [W, H, B, null, null];
    const d = sn.img.data, col = new Int32Array(SW);
    for (let x = 0; x < SW; x++) col[x] = (x / k) | 0;
    for (let y = 0; y < SH; y++) {
      const row = ((y / k) | 0) * w;
      for (let x = 0, i = y * SW; x < SW; x++, i++) {
        const c = row + col[x], j = c * 3;
        if (ss) { sum[j] += ss[i * 3]; sum[j + 1] += ss[i * 3 + 1]; sum[j + 2] += ss[i * 3 + 2]; n[c] += sc[i]; }
        else { sum[j] += d[i * 4]; sum[j + 1] += d[i * 4 + 1]; sum[j + 2] += d[i * 4 + 2]; n[c]++; }
      }
    }
    const gr = { w, h, sum, n };
    sn.grid.set(B, gr);
    return gr;
  }
  // the page in B x B blocks, each block the average of its CSS px, as a texture with one texel a block
  function snapTex(B) {
    const sn = cur.snap;
    if (sn.tex.has(B)) return sn.tex.get(B);
    const { THREE, renderer } = G, { w, h, sum, n } = grid(B);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"), out = g.createImageData(w, h), o = out.data;
    for (let b = 0; b < w * h; b++) {
      const k = n[b] || 1;
      o[b * 4] = sum[b * 3] / k + 0.5; o[b * 4 + 1] = sum[b * 3 + 1] / k + 0.5; o[b * 4 + 2] = sum[b * 3 + 2] / k + 0.5; o[b * 4 + 3] = 255;
    }
    g.putImageData(out, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
    renderer.initTexture(t);
    sn.tex.set(B, t);
    return t;
  }
  // every level the page steps through, made before it moves (while the screen is black, or right on close)
  function allLevels() {
    const t0 = performance.now();
    for (let lv = 1; lv < LV; lv++) snapTex(blockOf(lv));
    stats.levelMs = Math.max(stats.levelMs || 0, Math.round(performance.now() - t0));
  }

  // step s of the fade: its mosaic level (0 sharp .. LV black) and whether it shows the page or the 3D
  const stepOf = (s) => (s < LV ? { lv: s + 1, page: false } : s < LV + HOLD ? { lv: LV, page: false } : { lv: NSTEP - 1 - s, page: true });
  // the block of a level, in CSS px: even steps up to the biggest, like the console's mosaic register
  const blockOf = (lv) => MOS ? 2 ** (lv + 1) : Math.max(2, Math.round(cur.A.bmax * lv / LV));
  const dim = (v) => { v = Math.max(v, cur.opts.dimFrom || 0); const s = v > 0 ? String(+v.toFixed(3)) : "0"; if (cur.dim.style.opacity !== s) cur.dim.style.opacity = s; };
  // the 3D in blocks: the canvas runs past the window to the next whole block, so the view is widened by
  // as much (the picture stays where it is; the last blocks are only partly on screen)
  function fitView(B) {
    const sx = innerWidth / (G.w * B), sy = innerHeight / (G.h * B), cam = G.cam;
    G.m4.set(sx, 0, 0, sx - 1, 0, sy, 0, 1 - sy, 0, 0, 1, 0, 0, 0, 0, 1);
    cam.projectionMatrix.premultiply(G.m4);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  // one frame. Before the fade: the 3D at the shelf's pixel. From it on, a step every 1/15 s: the 3D in
  // growing blocks going dark, black, the page in shrinking blocks coming up, the page itself (the canvas off)
  function draw(t, o = {}) {
    const { renderer } = G, R0 = T.reveal[0];
    const s = t >= R0 - 1e-9 ? Math.min(NSTEP - 1, Math.floor((t - R0) * FPS + 1e-6)) : -1;
    cur.t = t;
    if (s >= 0 && s === cur.k && !o.force) return;   // still the same step
    cur.k = s;
    const st = s >= 0 ? stepOf(s) : { lv: 0, page: false };
    dim(st.lv / LV);
    if (st.page && !st.lv && cur.page) { showPage(true); showGl(false); return; }
    showGl(true);
    if (cur.shown) showPage(false);
    const B = st.lv ? blockOf(st.lv) : MOS ? 4 : 0;
    setMode(B);
    renderer.setClearColor(0, 0); renderer.clear();
    if (st.lv === LV) return;                       // black: nothing to draw
    if (st.page) { if (cur.snap && B) { G.quadM.map = snapTex(B); renderer.render(G.qScene, G.qCam); } }
    else if (MOS && st.lv && cur.snapS) {            // the shelf and the case together, in blocks
      const keep = cur.snap; cur.snap = cur.snapS; G.quadM.map = snapTex(B); cur.snap = keep;
      renderer.render(G.qScene, G.qCam); renderer.clearDepth();
      pose(t); fitView(B);
      const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(G.scene, G.cam); renderer.autoClear = ac;
    }
    else if (o.show3d !== false) {
      pose(t);                                      // smooth (owner: no low fps)
      if (B) fitView(B);
      renderer.render(G.scene, G.cam);
    }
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
    el.innerHTML = `<div class="cv-page" tabindex="-1"><div class="cv-body"></div></div><button type="button" class="cv-close" aria-label="Back"><i>B</i><span>Back</span></button><div class="cv-dim" aria-hidden="true"></div>`;
    document.body.append(el);
    document.documentElement.classList.add("cv-open");
    return el;
  }
  // the site under the overlay never scrolls; only the project page does, once it is there (the big iPod has its own wheel)
  const ipodOpen = () => document.documentElement.classList.contains("ipod-open");
  const noScroll = (e) => {
    if (!cur || cur.closing || ipodOpen() || e.target.closest?.(".ipod3d")) return;
    if (busy || !e.target.closest?.(".cv-page")) e.preventDefault();
  };
  addEventListener("wheel", noScroll, { passive: false });
  addEventListener("touchmove", noScroll, { passive: false });

  const pageEl = () => cur.el.querySelector(".cv-page");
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
  const showGl = (on) => { if (G) G.glc.style.visibility = on ? "" : "hidden"; };   // no layout either way
  // the page is up: the rest of the site sleeps, except the music player
  const KEEP = ".ipod3d, .ipod, .ipod-dim";
  function settle() {
    mosaicMode(false);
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
  // the hand-over at the shelf: the overlay's case and the shelf's sit at the same pose; ours fades in or out over a few frames
  async function crossfade(a, b) {
    const el = cur.el;
    for (let i = 1; i <= FADE; i++) {
      G.glc.style.opacity = String(a + (b - a) * i / FADE);
      draw(0, { force: true });
      await nextFrame();
      if (!cur || cur.el !== el) return;
    }
  }
  const held = (name) => { const f = window.CaseView.freeze; return f && f[name]; };   // tests: stop on a hand-over frame

  /* ------------------------------------------------------------------ open variants: default iris; ?open=a|b|c (or old)
     Three short, stylised opens (about 0.8 s to the page) that sit next to the default one, which stays as it
     was. The 3D uses the same pose() with another timeline and easing (smooth, every frame); the 2D parts
     (flash, bars, speed lines) are a pure function of t drawn on twos at 12 fps. Debug: ?open=a&freeze=0.3 holds
     the open at t = 0.3 s (use with #slug to open a case without clicks). The close is still the default one. */
  const FXFPS = 12;
  const backOut = (x, k = 1.9) => { x -= 1; return x * x * ((k + 1) * x + k) + 1; };
  const outQ = (x) => 1 - Math.pow(1 - x, 4);
  const stepT = (t) => Math.floor(t * FXFPS + 1e-6) / FXFPS;
  const ramp = (t, a, b) => clamp01((t - a) / (b - a));
  const putOp = (el, v) => { const s = v > 0 ? String(+v.toFixed(2)) : "0"; if (el.style.opacity !== s) el.style.opacity = s; };
  const VARS = {
    // A: snap open. The case is thrown to the middle, the cover snaps open past flat and settles, the disc pops
    // out and spins up, a white flash covers the cut and drains away over the page.
    a: { name: "snap open", pageAt: 0.62, end: 0.86, spinK: 1.6, comeMax: 0.5,
      T: { fly: [0, 0.28], open: [0.1, 0.3], lift: [0.34, 0.14], spin: [0.34, 0.16], come: [0.36, 0.3], out: [9, 0.1] },
      EZ: { fly: outQ, open: (x) => backOut(x, 2.2), lift: (x) => backOut(x, 2.6) },
      build(fx) { fx.innerHTML = '<i class="cv-fx-flash"></i>'; this.f = fx.firstChild; },
      fx(ts) { putOp(this.f, ts < 0.5 ? 0 : ts < 0.62 ? (ts - 0.4) / 0.2 : Math.max(0, 1 - (ts - 0.58) / 0.28)); } },
    // B: console zoom. Short flight with a tilt, then the camera dollies into the open case (everything grows
    // and rolls back level) under stepped streaks; black bars slam across in turn and lift off the page.
    b: { name: "console zoom", pageAt: 0.7, end: 0.9, spinK: 1.2, comeMax: 0.3,
      T: { fly: [0, 0.26], open: [0.08, 0.28], lift: [0.3, 0.12], spin: [0.3, 0.2], come: [0.34, 0.3], out: [9, 0.1] },
      EZ: { fly: outQ, open: (x) => backOut(x, 1.4) },
      root(t, root) {
        const z = io3(ph(t, [0.3, 0.4])), r = 0.2 * Math.sin(Math.PI * ph(t, [0, 0.7])) * (1 - z);
        root.scale.multiplyScalar(1 + 0.7 * z);
        root.quaternion.premultiply(G.q3.setFromAxisAngle(G.zAxis, r));
      },
      build(fx) { fx.innerHTML = '<i class="cv-fx-streak"></i>' + '<b class="cv-fx-bar"></b>'.repeat(5); this.s = fx.firstChild; this.bars = [...fx.querySelectorAll("b")]; },
      fx(ts) {
        putOp(this.s, ph(ts, [0.3, 0.2]) * (1 - ph(ts, [0.58, 0.12])) * 0.55);
        this.s.style.transform = "rotate(" + Math.round(ts * FXFPS) * 7 + "deg) scale(1.6)";
        this.bars.forEach((b, i) => {   // in at 0.5.., out at 0.7.., staggered by 0.03 s: a bar is a column fifth, scaled in height
          const k = ts < 0.7 ? ramp(ts, 0.5 + i * 0.03, 0.62 + i * 0.015) : 1 - ramp(ts, 0.7 + i * 0.03, 0.84 + i * 0.015);
          const v = "scaleY(" + (Math.round(k * 4) / 4) + ")";
          if (b.style.transform !== v) b.style.transform = v;
        });
      } },
    // C: disc tray. Quick case, the disc slides out and spins up fast under speed lines, hard cut to the page
    // through one solid green frame.
    c: { name: "disc tray", pageAt: 0.62, end: 0.76, spinK: 3.2, comeMax: 0.85,
      T: { fly: [0, 0.2], open: [0.06, 0.2], lift: [0.2, 0.12], spin: [0.18, 0.25], come: [0.22, 0.34], out: [9, 0.1] },
      EZ: { fly: outQ, open: (x) => backOut(x, 1.2) },
      build(fx) { fx.innerHTML = '<i class="cv-fx-lines"></i><i class="cv-fx-solid"></i>'; this.l = fx.firstChild; this.s = fx.lastChild; },
      fx(ts) {
        putOp(this.l, ph(ts, [0.22, 0.12]) * (ts < 0.55 ? 1 : 0));
        const a = Math.round(ts * FXFPS) * 11 + "deg";
        if (this.l.style.getPropertyValue("--a") !== a) this.l.style.setProperty("--a", a);
        putOp(this.s, ts >= 0.5 && ts < 0.55 ? 1 : 0);   // one 12-fps frame (0.5 s)
      } },
    // IRIS (the default): the cover swings open, then a hard-edged black circle closes in on the case, holds
    // black for two 12-fps frames (the page is swapped in under it) and opens out again onto the page.
    // Plain circle mask, no assets. 3 steps in, 2 black, 3 steps out; about 1.08 s in all.
    iris: { name: "iris", pageAt: 9 / 12, end: 13 / 12, spinK: 0, comeMax: 0,
      T: { fly: [0, 0.3], open: [0.04, 0.36], lift: [9, 0.1], spin: [9, 0.1], come: [9, 0.1], out: [9, 0.1] },
      EZ: { fly: outQ, open: (x) => backOut(x, 1.1) },
      // the circle is drawn on a low-res canvas (one cell = P CSS px, the same grid as the 3D) and scaled up hard-edged
      build(fx) {
        const c = document.createElement("canvas"); c.className = "cv-fx-iris"; c.style.opacity = "1"; fx.append(c);
        this.c = c; this.g = c.getContext("2d"); this.k = "";
      },
      fx(ts) {
        const n = Math.round((ts - 5 / 12) * FXFPS), R = n >= 0 ? [0.75, 0.45, 0.18, 0, 0, 0.18, 0.45, 0.75][n] : null;
        const P = this.P = VARS.iris.P || 4, w = Math.ceil(innerWidth / P), h = Math.ceil(innerHeight / P), key = w + "x" + h + ":" + R;
        if (key === this.k) return;
        this.k = key;
        const c = this.c;
        if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = w * P + "px"; c.style.height = h * P + "px"; }
        const g = this.g; g.clearRect(0, 0, w, h);
        if (R == null) return;
        const r = R * Math.hypot(w, h) / 2, im = g.createImageData(w, h), d = im.data, r2 = r * r;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const dx = x + 0.5 - w / 2, dy = y + 0.5 - h / 2;
          if (dx * dx + dy * dy > r2) d[(y * w + x) * 4 + 3] = 255;
        }
        g.putImageData(im, 0, 0);
      } },
  };
  const variantName = () => (new URLSearchParams(location.search).get("open") || "").toLowerCase();
  async function openVariant(el, pageP, href, V) {
    const fx = document.createElement("div");
    fx.className = "cv-fx"; fx.setAttribute("aria-hidden", "true");
    cur.el.append(fx); V.build(fx);
    if (V === VARS.iris) V.P = Math.max(3, Math.round(innerWidth / 360));   // chunky, PS1-style: 4 CSS px per rendered pixel at 1440
    TT = V.T; EZ = V.EZ; VX = V;
    const frame = (t) => {
      const on = t >= V.pageAt && cur.page;
      if (on && !cur.shown) showPage(true);
      if (on) showGl(false);
      else {
        showGl(true); setMode(V.P || 0); cur.t = t;
        G.renderer.setClearColor(0, 0); G.renderer.clear();
        pose(t); if (V.P) fitView(V.P); G.renderer.render(G.scene, G.cam);
      }
      V.fx(stepT(t), t);
    };
    let paused = false;
    try {
      await run("open", 0, V.pageAt, (t) => { frame(t); if (!paused && t > 0.15) { paused = true; pause(true); } });
      if (!paused) pause(true);
      if (!cur || cur.el !== el) return;
      if (!cur.page) {                              // the page is late: hold the covered frame, then go on
        const page = await waiting(pageP);
        if (!cur || cur.el !== el) return;
        if (!cur.page) fill(page || errorPage(href));
        await nextFrame();
      }
      await run("open", V.pageAt, V.end, frame);
      if (!cur || cur.el !== el) return;
      cur.stats = report("open");
      fx.remove();
      settle();
    } finally { TT = T; EZ = {}; VX = null; }
  }

  /* ------------------------------------------------------------------ the default open: a window out of the disc
     The case flies in and opens, the disc lifts and comes forward, and the page opens out of the disc's circle
     into a window over the site, which stays there around it (dimmed, never blurred). Pull the window sideways
     (drag, swipe, or a sideways trackpad scroll) and it goes back into its disc, the case flies home and the
     next one opens. ?open=mosaic: the earlier full-screen open. */
  const PT = { fly: [0, 0.52], open: [0.3, 0.44], lift: [0.68, 0.22], spin: [0.68, 0.34], come: [0.76, 0.4], out: [9, 0.1] };
  const PM = { at: 1.1, len: 0.66, dim: 0.6, rad: 14 };
  const PV = { comeMax: 0.5, spinK: 1.3 };
  const panelMode = () => { const v = variantName(); return !v || v === "panel"; };
  function panelBox() {
    const W = innerWidth, H = innerHeight, sm = W <= 600;
    const x = sm ? 6 : Math.round(Math.max(16, W * 0.06)), y = sm ? 6 : Math.round(Math.max(12, H * 0.045));
    return { L: x, T: y, W: W - 2 * x, H: H - 2 * y, x, y };
  }
  // the disc on screen: its centre and radius in CSS px
  let _da = null, _db = null;
  function discCircle() {
    const { THREE, disc, cam } = G;
    _da = _da || new THREE.Vector3(); _db = _db || new THREE.Vector3();
    disc.updateMatrixWorld(true); cam.updateMatrixWorld(true);
    _da.setFromMatrixPosition(disc.matrixWorld); _db.copy(_da); _db.x += G.discR * G.root.scale.x;
    _da.project(cam); _db.project(cam);
    const W = innerWidth, H = innerHeight;
    return { cx: (_da.x + 1) / 2 * W, cy: (1 - _da.y) / 2 * H, r: Math.abs(_db.x - _da.x) / 2 * W };
  }
  // k = 0: the disc's circle, k = 1: the window. Wide first, then tall, the corners last: it stretches out of the disc
  function shapeAt(k, C, B) {
    // first the page covers the disc inside its own circle, then the circle opens into the panel
    const kx = outQ(ramp(k, 0.14, 0.8)), ky = outQ(ramp(k, 0.22, 1)), kr = io3(ramp(k, 0.28, 0.94));
    const l = lerp(C.cx - C.r, B.L, kx), r = lerp(C.cx + C.r, B.L + B.W, kx);
    const t = lerp(C.cy - C.r, B.T, ky), b = lerp(C.cy + C.r, B.T + B.H, ky);
    return { l, r, t, b, rad: Math.min(lerp(C.r, PM.rad, kr), (r - l) / 2, (b - t) / 2) };
  }
  const px = (v) => (v > 0 ? v : 0).toFixed(1) + "px";
  // only the clip changes per frame: no layout, no shadow to repaint
  function applyShape(S, B, pe = pageEl()) {
    pe.style.clipPath = `inset(${px(S.t - B.T)} ${px(B.L + B.W - S.r)} ${px(B.T + B.H - S.b)} ${px(S.l - B.L)} round ${px(S.rad)})`;
  }
  function panelFrame(t) {
    const B = cur.B, el = cur.el;
    cur.t = t;
    dim(Math.max(cur.opts.dimFrom || 0, PM.dim * io3(clamp01(t / 0.9))));
    const k = clamp01((t - PM.at) / PM.len);
    // the disc and its case melt into the page in the first third of the stretch; after that the 3D sleeps
    const gl = k < GLK;
    if (gl) {
      showGl(true); setMode(0);
      G.renderer.setClearColor(0, 0); G.renderer.clear(); pose(t); G.renderer.render(G.scene, G.cam);
      G.glc.style.opacity = String(+(1 - ramp(k, 0.14, GLK)).toFixed(3));   // the case goes only once the page hides the disc
    } else showGl(false);
    const on = t >= PM.at && !!cur.page;
    if (on !== !!cur.shown) showPage(on);
    el.classList.toggle("cv-morph", on && k < 1);
    if (!on) return;
    if (gl || !cur.C) { if (!gl) pose(t); cur.C = discCircle(); }
    applyShape(shapeAt(k, cur.C, B), B);
    const pe = pageEl(), op = k < 1 ? String(+io3(ramp(k, 0, 0.16)).toFixed(3)) : "";
    if (pe.style.opacity !== op) pe.style.opacity = op;
  }
  const GLK = 0.3;
  function panelSetup(el) {
    const B = (cur.B = panelBox());
    el.classList.add("cv-panel");
    el.style.setProperty("--px", B.x + "px"); el.style.setProperty("--py", B.y + "px");
    TT = PT; EZ = {}; VX = Object.assign({}, PV, { comeMax: 1 });
    // how far the disc comes: until it is about a third of the window tall (its size grows evenly with e4)
    pose(PT.come[0]); const r0 = discCircle().r;
    pose(PT.come[0] + PT.come[1]); const r1 = discCircle().r;
    const want = Math.min(B.W, B.H) * 0.34;
    VX.comeMax = r1 > r0 ? clamp01((want - r0) / (r1 - r0)) : 0;
  }
  const panelOff = () => { TT = T; EZ = {}; VX = null; };
  async function openPanel(el, pageP, href) {
    panelSetup(el);
    const end = PM.at + PM.len, gone = () => !cur || cur.el !== el || cur.cut;
    let paused = false;
    cur.opening = true;   // never waited out: Back, a click outside or a pull cuts it where it is (cut())
    try {
      await run("open", 0, PM.at, (t) => { panelFrame(t); if (!paused && t > 0.3) { paused = true; pause(true); } });
      if (!paused) pause(true);
      if (gone()) return;
      if (!cur.page) {
        const page = await waiting(pageP);
        if (gone()) return;
        if (!cur.page) fill(page || errorPage(href));
        await nextFrame();
      }
      await run("open", PM.at, end, panelFrame);
      if (gone()) return;
      cur.opening = false; cur.opts.dimFrom = 0;
      panelFrame(end);
      pageEl().style.clipPath = "";
      cur.stats = report("open");
      panelNav(el);
      settle();
    } finally { panelOff(); }
  }
  // back into the disc and home to the shelf; dx: where a sideways pull left the window
  async function closePanel(same, speed = 1) {
    const el = cur.el, pe = pageEl(), end = PM.at + PM.len;
    if (same) setup();
    panelSetup(el);
    cur.C = null;
    for (const x of [pe]) { x.style.transform = ""; x.style.transition = ""; }
    if (!same) {   // no shelf case to fly home to: the window just closes into a disc in the middle and goes
      const B = cur.B, C = { cx: innerWidth / 2, cy: innerHeight / 2, r: Math.min(B.W, B.H) * 0.2 };
      showPage(true);
      await run("close", 1, 0, (k) => { applyShape(shapeAt(k, C, B), B); pe.style.opacity = String(+ramp(k, 0, 0.5).toFixed(3)); dim(PM.dim * k); }, 1.6 * speed);
      panelOff(); pause(false);
      return;
    }
    const t0 = cur.cut ? Math.min(end, cur.t) : end;
    panelFrame(t0);
    try {
      if (t0 > PM.at) await run("close", t0, PM.at, panelFrame, 1.15 * speed);
      showPage(false);
      let woke = false;
      await run("close", Math.min(t0, PM.at), 0, (t) => { panelFrame(t); if (!woke && t < 0.45) { woke = true; pause(false); } }, CLOSE_SPEED * speed);
      if (!woke) pause(false);
      if (cur.opts.hide) cur.opts.hide(false);
      panelFrame(0); await nextFrame();
      for (const x of document.querySelectorAll("[data-cv-inert]")) { x.inert = false; delete x.dataset.cvInert; }
      panelFrame(0); await nextFrame();
      G.glc.style.opacity = "1";
      for (let i = 1; i <= FADE; i++) { G.glc.style.opacity = String(1 - i / FADE); await nextFrame(); }
    } finally { panelOff(); }
  }

  // pull the window sideways: it follows, and past a point the next (or the one before) opens
  const order = () => [...document.querySelectorAll(".shelf .cards a, .pshelf a")].filter((a) => slugOf(a.getAttribute("href") || ""));
  function neighbour(dir) {
    const list = order(), i = list.findIndex((a) => slugOf(a.getAttribute("href")) === cur.slug);
    return list.length > 1 ? list[(i < 0 ? 0 : i + dir + list.length) % list.length] : null;
  }
  // the arrows at the window's sides (the names of the cases they open)
  function panelNav(el) {
    if (el.querySelector(".cv-nav")) return;
    for (const dir of [-1, 1]) {
      const a = neighbour(dir), b = document.createElement("button");
      if (!a) continue;
      b.type = "button"; b.className = "cv-nav " + (dir < 0 ? "cv-prev" : "cv-next");
      const name = a.querySelector(".card-title")?.textContent.trim() || slugOf(a.getAttribute("href"));
      b.setAttribute("aria-label", (dir < 0 ? "Previous: " : "Next: ") + name);
      b.innerHTML = `<i aria-hidden="true">${dir < 0 ? "&lsaquo;" : "&rsaquo;"}</i><span>${name.replace(/[<&]/g, "")}</span>`;
      b.addEventListener("click", () => goTo(dir));
      el.append(b);
    }
  }
  addEventListener("keydown", (e) => {
    if (!cur || busy || !cur.el.classList.contains("cv-panel") || ipodOpen()) return;
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && (e.target === cur.el || e.target.closest?.(".cv-close, .cv-nav"))) {
      e.preventDefault(); goTo(e.key === "ArrowRight" ? 1 : -1);
    }
  });
  addEventListener("resize", () => {
    if (!cur || !cur.el.classList.contains("cv-panel") || busy) return;
    const B = (cur.B = panelBox());
    cur.el.style.setProperty("--px", B.x + "px"); cur.el.style.setProperty("--py", B.y + "px");
    applyShape(shapeAt(1, { cx: 0, cy: 0, r: 0 }, B), B); pageEl().style.clipPath = "";
  });
  // stop an open where it is: nothing is ever waited out but the first part of the very first open
  function cut() {
    if (!busy || !cur || !cur.opening) return false;
    cancelAnimationFrame(raf); raf = 0;
    cur.opening = false; cur.cut = true; busy = false;
    return true;
  }
  const pullTf = (dx) => ({ rot: dx / innerWidth * 3, sc: 1 - Math.min(0.06, Math.abs(dx) / innerWidth * 0.15) });
  // the window without the 3D: the page grows out of the case's box on the shelf and shrinks back into it
  const GROW = 420, SHRINK = 340;
  const outE = (u) => 1 - Math.pow(1 - u, 4), inOutE = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  function boxSetup(el) {
    const B = (cur.B = panelBox());
    el.classList.add("cv-panel");
    el.style.setProperty("--px", B.x + "px"); el.style.setProperty("--py", B.y + "px");
  }
  function startBox() {
    const B = cur.B, r = cur.opts.rect ? cur.opts.rect() : null;
    if (r && r.width > 8 && r.height > 8 && r.bottom !== 0) return r;
    return { left: B.L + B.W * 0.4, top: B.T + B.H * 0.4, width: B.W * 0.2, height: B.H * 0.2 };
  }
  // the page fitted into box R (CSS px), its top-left corner as the transform origin
  function fitTo(pe, R, B, k) {
    const s = Math.min(R.width / B.W, R.height / B.H);
    const x = R.left + (R.width - B.W * s) / 2 - B.L, y = R.top + (R.height - B.H * s) / 2 - B.T;
    pe.style.transform = k >= 1 ? "" : `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${s.toFixed(4)})`;
  }
  const lerpBox = (R, B, e) => ({ left: R.left + (B.L - R.left) * e, top: R.top + (B.T - R.top) * e,
    width: R.width + (B.W - R.width) * e, height: R.height + (B.H - R.height) * e });
  function tween(ms, ease, f, stop) {
    return new Promise((done) => {
      let t1 = 0;
      const step = (now) => {
        if (stop && stop()) return done(false);
        if (!t1) t1 = now;
        const u = clamp01((now - t1) / ms);
        f(ease(u), u);
        if (u < 1) requestAnimationFrame(step); else done(true);
      };
      requestAnimationFrame(step);
    });
  }
  async function growOpen(el, pageP, href) {
    const gone = () => !cur || cur.el !== el || cur.cut;
    boxSetup(el);
    cur.opening = true; cur.t = PM.at;
    if (!cur.page) {
      const page = await waiting(pageP);
      if (gone()) return;
      if (!cur.page) fill(page || errorPage(href));
    }
    const B = cur.B, R = startBox(), pe = pageEl();
    pe.style.transition = "none"; pe.style.clipPath = ""; pe.style.transformOrigin = "0 0"; pe.style.willChange = "transform, opacity";
    fitTo(pe, R, B, 0); pe.style.opacity = "0";
    showPage(true);
    await tween(GROW, outE, (e, u) => {
      fitTo(pe, lerpBox(R, B, e), B, u);
      pe.style.opacity = String(+Math.min(1, u * 5).toFixed(3));
      dim(PM.dim * Math.min(1, u * 2));
    }, gone);
    if (gone()) return;
    pe.style.transform = ""; pe.style.opacity = ""; pe.style.transformOrigin = ""; pe.style.willChange = "";
    cur.opening = false; cur.opts.dimFrom = 0; cur.t = PM.at + PM.len; cur.quick = true;
    pause(true);
    cur.stats = report("open");
    panelNav(el);
    settle();
  }
  async function shrinkClose(o) {
    const el = cur.el, pe = pageEl(), B = cur.B || panelBox();
    pause(false);
    for (const n of el.querySelectorAll(".cv-nav")) n.remove();
    const R = startBox();
    pe.style.transition = "none"; pe.style.transformOrigin = "0 0"; pe.style.willChange = "transform, opacity";
    const d0 = parseFloat(cur.dim.style.opacity) || PM.dim;
    await tween(SHRINK / (o.speed || 1), inOutE, (e, u) => {
      fitTo(pe, lerpBox(R, B, 1 - e), B, 0);
      pe.style.opacity = String(+(1 - ramp(u, 0.55, 1)).toFixed(3));
      cur.dim.style.opacity = String(+(d0 * (1 - e)).toFixed(3));
    });
  }
  // switching between open cases: the old window slides out, the next slides in from the other side (no disc)
  const SLIDE = 460, slideE = (u) => 1 - Math.pow(1 - u, 3);
  function slideOut(o, dx0, dir) {
    const { el } = o, pe = el.querySelector(".cv-page"), W = innerWidth, { rot: r0, sc: s0 } = pullTf(dx0);
    const to = -dir * W * 1.04;
    el.classList.remove("cv-on", "cv-pulling"); el.inert = true;
    el.style.pointerEvents = "none"; el.style.zIndex = "10002";
    el.querySelector(".cv-dim").style.opacity = "0";   // the next one's dim is already there, under this
    for (const n of el.querySelectorAll(".cv-nav, .cv-close, .cv-gl")) n.remove();
    for (const v of el.querySelectorAll("video, audio")) v.pause();
    pe.style.transition = "none"; pe.style.clipPath = ""; pe.style.willChange = "transform";
    return new Promise((done) => {
      let t1 = 0;
      const f = (now) => {
        if (!t1) t1 = now;
        const u = clamp01((now - t1) / SLIDE), e = slideE(u);
        pe.style.transform = `translateX(${(dx0 + (to - dx0) * e).toFixed(1)}px) rotate(${(r0 * (1 - e)).toFixed(3)}deg) scale(${(s0 + (1 - s0) * e).toFixed(4)})`;
        if (u < 1) requestAnimationFrame(f); else done();
      };
      requestAnimationFrame(f);
    });
  }
  async function slideIn(el, pageP, href, dir) {
    const gone = () => !cur || cur.el !== el || cur.cut;
    boxSetup(el);
    cur.opening = true; cur.t = PM.at;
    if (!cur.page) {
      const page = await waiting(pageP);
      if (gone()) return;
      if (!cur.page) fill(page || errorPage(href));
    }
    const pe = pageEl(), from = dir * innerWidth * 1.04;
    pe.style.clipPath = ""; pe.style.opacity = ""; pe.style.transition = "none";
    pe.style.transform = `translateX(${from}px)`; pe.style.willChange = "transform";
    showPage(true);
    dim(PM.dim);
    await new Promise((done) => {
      let t1 = 0;
      const f = (now) => {
        if (gone()) return done();
        if (!t1) t1 = now;
        const u = clamp01((now - t1) / SLIDE), x = from * (1 - slideE(u));
        cur.sx = x; pe.style.transform = u < 1 ? `translateX(${x.toFixed(1)}px)` : "";
        if (u < 1) requestAnimationFrame(f); else done();
      };
      requestAnimationFrame(f);
    });
    if (gone()) return;
    pe.style.willChange = ""; cur.sx = 0; cur.quick = true;
    cur.opening = false; cur.opts.dimFrom = 0; cur.t = PM.at + PM.len;
    pause(true);
    cur.stats = report("open");
    panelNav(el);
    settle();
  }
  function goTo(dir, dx = 0, to = null) {
    if (!cur || (busy && !cut())) return;
    const a = to || neighbour(dir);
    if (!a) return;
    const s = slugOf(a.getAttribute("href"));
    if (!(cur.quick && cur.B && !RM)) {   // no 3D: plain close, then open
      close({ speed: 1.7, dir }).then(() => { history.replaceState({ cv: s }, "", "#" + s); const f = window.ShelfOpts && window.ShelfOpts.get(a); open(a, f ? f() : {}); });
      return;
    }
    const o = cur;
    drag = null; wheelX = 0;
    showGl(false); panelOff();
    if (o.opts.hide) o.opts.hide(false);
    pause(false);                                   // the shelf draws again under the dim: the next case leaves it for real
    cur = null; busy = false;
    slideOut(o, dx || o.sx || 0, dir).then(() => {   // the old page goes when the browser is idle, never in the middle of the next open
      o.el.style.display = "none";
      const drop = () => { if (o.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(o.main); } catch (e) {} o.el.remove(); };
      if (window.requestIdleCallback) requestIdleCallback(drop, { timeout: 2500 }); else setTimeout(drop, 1200);
    });
    history.replaceState({ cv: s }, "", "#" + s);
    const f = window.ShelfOpts && window.ShelfOpts.get(a);
    open(a, Object.assign(f ? f() : {}, { dimFrom: PM.dim, slide: dir }));
  }
  let drag = null, wheelX = 0, wheelT = 0, pulled = 0;
  addEventListener("click", (c) => { if (performance.now() - pulled < 80) { c.preventDefault(); c.stopPropagation(); } }, true);   // no click at the end of a pull
  const pullTo = (dx) => {
    const pe = pageEl(), { rot, sc } = pullTf(dx);
    const tf = `translateX(${dx.toFixed(1)}px) rotate(${rot.toFixed(3)}deg) scale(${sc.toFixed(4)})`;
    for (const x of [pe]) { x.style.transition = "none"; x.style.transform = tf; }
  };
  const pullEnd = (dx, v) => {
    const pe = pageEl(), far = Math.abs(dx) > Math.min(240, innerWidth * 0.18) || (Math.abs(dx) > 60 && Math.abs(v) > 0.6);
    if (far) { goTo(dx < 0 ? 1 : -1, dx); return; }
    for (const x of [pe]) { x.style.transition = "transform .45s cubic-bezier(.2,1.4,.4,1)"; x.style.transform = ""; }
  };
  const noPull = (t) => t.closest("button, input, textarea, select, video, audio, summary, label, [contenteditable], .ipod3d");
  // pictures and links never get dragged out of the window: a sideways drag on them is a swipe to the next case
  addEventListener("dragstart", (e) => { if (cur && e.target.closest?.(".cv-page")) e.preventDefault(); });
  addEventListener("pointerdown", (e) => {
    if (!cur || (busy && !(cur.opening && cur.shown)) || !cur.el.classList.contains("cv-panel") || e.button !== 0 || !e.target.closest?.(".cv-page") || noPull(e.target)) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, lt: e.timeStamp, lx: e.clientX, v: 0 };
  });
  addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id || !cur) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag = null; return; }   // a scroll
      if (Math.abs(dx) < 12) return;
      drag.on = true; cur.el.classList.add("cv-pulling");
      try { pageEl().setPointerCapture(e.pointerId); } catch (x) {}
      getSelection()?.removeAllRanges();
    }
    const dt = e.timeStamp - drag.lt;
    if (dt > 0) { drag.v = (e.clientX - drag.lx) / dt; drag.lt = e.timeStamp; drag.lx = e.clientX; }
    drag.dx = dx; pullTo(dx);
  });
  const dragUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (!d.on || !cur) return;
    cur.el.classList.remove("cv-pulling");
    pulled = performance.now();
    pullEnd(d.dx, d.v);
  };
  addEventListener("pointerup", dragUp);
  addEventListener("pointercancel", (e) => { if (drag && e.pointerId === drag.id) { drag.dx = 0; dragUp(e); } });
  // a sideways trackpad scroll does the same (only sideways: the up/down wheel always scrolls the page)
  addEventListener("wheel", (e) => {
    if (!cur || (busy && !(cur.opening && cur.shown)) || !cur.el.classList.contains("cv-panel") || !e.target.closest?.(".cv-page")) return;
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) * 1.2) return;
    for (let n = e.target; n && !n.classList?.contains("cv-page"); n = n.parentElement)
      if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) return;   // its own sideways scroller
    e.preventDefault();
    wheelX -= e.deltaX * (e.deltaMode === 1 ? 16 : 1);
    pullTo(wheelX * 0.6);
    clearTimeout(wheelT);
    wheelT = setTimeout(() => { const x = wheelX; wheelX = 0; if (cur) pullEnd(x * 0.6, 0); }, 140);
  }, { passive: false });

  /* ------------------------------------------------------------------ open / close */
  // the first click: the page, the 3D, the cover, and one frame drawn at the real size so nothing is
  // uploaded or compiled on the second click
  function prefetch(a) {
    const href = a && a.getAttribute("href");
    if (!slugOf(href || "")) return;
    getPage(href);
    warm().then((g) => g && coverFor(a)).then((c) => {
      if (!c || cur) return;
      use(c);
      const { renderer } = G, W = innerWidth, H = innerHeight;
      G.root.visible = true;
      ghost(shelfOf(a, {}));                     // the shelf case's materials get compiled here too
      if (G.ghost) G.ghost.visible = true;
      renderer.setSize(Math.round(W * FINE), Math.round(H * FINE), false); G.w = G.h = 0;
      renderer.setClearColor(0, 0); renderer.clear(); renderer.render(G.scene, G.cam);
    });
  }

  async function open(a, opts = {}) {
    if (busy || cur) return;
    const href = a.getAttribute("href"), slug = slugOf(href || "");
    if (!slug) return;
    busy = true;
    for (const k of Object.keys(stats)) delete stats[k];
    const pageP = getPage(href);
    const el = overlay(a, slug);
    if (opts.dimFrom) { el.classList.add("cv-panel"); el.querySelector(".cv-dim").style.opacity = String(opts.dimFrom); }
    cur = { a, opts, el, slug, from: slug, href, t: 0, k: null, dim: el.querySelector(".cv-dim") };
    if (!history.state || history.state.cv !== slug) history.pushState({ cv: slug }, "", "#" + slug);
    el.focus({ preventScroll: true });
    if (panelMode() && !RM) return opts.slide ? slideIn(el, pageP, href, opts.slide) : growOpen(el, pageP, href);   // no disc: the page grows out of the box
    const g = await waiting(warm().then(async (g) => { if (g) await coverFor(a).then((c) => c && use(c)); return g; }));
    if (!cur || cur.el !== el) return;
    if (!g) {                                      // reduced motion or no WebGL: just the page
      const page = await waiting(pageP);
      if (!cur || cur.el !== el) return;
      fill(page || errorPage(href)); showPage(true); settle(); return;
    }
    setup();
    pageP.then((p) => { if (p && cur && cur.el === el && !cur.page) fill(p); });
    await nextFrame();                             // let a page that is already fetched be laid out first
    if (!cur || cur.el !== el) return;
    G.glc.style.opacity = "0";
    await crossfade(0, 1);
    if (!cur || cur.el !== el) return;
    if (opts.hide) opts.hide(true);
    if (panelMode()) return openPanel(el, pageP, href);   // default: the window out of the disc
    const vn = variantName(), V = vn === "old" || vn === "mosaic" ? null : VARS[vn];   // ?open=mosaic: full screen; ?open=old: the earlier slow one
    if (V) return openVariant(el, pageP, href, V);
    if (vn !== "old") {
      mosaicMode(true);
      try { makeSnap(document.body, "snapS"); for (let lv = 1; lv < LV; lv++) { const keep = cur.snap; cur.snap = cur.snapS; snapTex(blockOf(lv)); cur.snap = keep; } } catch (e) { cur.snapS = null; }
    }
    let paused = false;
    await run("open", 0, T.reveal[0], (t) => {
      draw(t);
      if (!paused && t > 0.3) { paused = true; pause(true); }   // the shelf has drawn its empty place by now: it can sleep
    });
    if (!paused) pause(true);
    await run("open", T.reveal[0], T.mid, draw);  // the disc breaks up and goes dark
    if (!cur || cur.el !== el) return;
    if (!cur.page) {                               // black now: a page still on its way has the loading ring
      const page = await waiting(pageP);
      if (!cur || cur.el !== el) return;
      if (!cur.page) fill(page || errorPage(href));
      await nextFrame();
    }
    await picsIn(700);
    if (!cur || cur.el !== el) return;
    makeSnap(); allLevels();
    await run("open", T.mid, T.end, draw);        // the page comes up out of the black
    if (!cur || cur.el !== el) return;
    cur.stats = report("open");
    settle();
  }
  function use(c) { G.mats.Label.map = c.label; G.mats.CD_label.map = c.cd; G.paper.material.map = c.inner; }

  async function close(o = {}) {
    mosaicMode(false);
    if (!cur || (busy && !cut())) return;
    busy = true;
    delete stats.close;
    const { el, opts } = cur;
    opts.dimFrom = 0;
    el.classList.remove("cv-on");
    for (const v of el.querySelectorAll("video, audio")) v.pause();   // the page's clips only
    el.focus({ preventScroll: true });
    const same = cur.slug === cur.from && G && cur.A && (opts.rect || cur.shelf);
    const unInert = () => { for (const x of document.querySelectorAll("[data-cv-inert]")) { x.inert = false; delete x.dataset.cvInert; } };
    if (cur.quick || (!cur.A && el.classList.contains("cv-panel") && !RM)) {
      cur.closing = true; el.style.pointerEvents = "none"; unInert();
      await shrinkClose(o);
    }
    else if (G && !RM && cur.A && el.classList.contains("cv-panel")) {
      cur.closing = true; el.style.pointerEvents = "none"; unInert();   // the site is yours again right away; the case flies home meanwhile
      await closePanel(!!same, o.speed || 1);
    }
    else if (G && !RM && cur.A) {
      if (same) {
        setup();                                  // back to where the shelf case is now
        makeSnap(); allLevels();
        draw(T.end);
        await run("close", T.end, T.reveal[0], draw);
        let woke = false;
        await run("close", T.reveal[0], 0, (t) => {
          draw(t);
          if (!woke && t < 0.6) { woke = true; pause(false); }   // the shelf and the aurora draw again just before they show
        }, CLOSE_SPEED);
        if (!woke) pause(false);
        // the hand-back: our last frame holds where the shelf case is, the shelf draws its case under it,
        // the site wakes up (a restyle, while nothing moves), then ours fades out
        if (opts.hide) opts.hide(false);
        draw(0, { force: true }); await nextFrame();
        unInert();
        draw(0, { force: true }); await nextFrame();
        if (held("hand")) return;
        await crossfade(1, 0);
      } else {                                    // another page by now, or no shelf case: the page fades out in blocks, the site comes up out of the black
        pause(false);
        makeSnap(); allLevels();
        draw(T.end);
        await run("close", T.end, T.reveal[0], (t) => draw(t, { show3d: false }));
      }
    } else pause(false);
    if (opts.hide) opts.hide(false);
    if (cur.main && window.ProjectPage?.unmount) try { window.ProjectPage.unmount(cur.main); } catch (e) {}
    unInert();
    window.CaseView.lastStats = { open: cur.stats, close: report("close"), swap: report("swap"), snapMs: stats.snapMs, levelMs: stats.levelMs };
    if (G) dropSnap();
    el.remove();
    if (G) G.glc.style.opacity = "";
    document.documentElement.classList.remove("cv-open");
    const a = cur.a; cur = null; busy = false;
    if (!opts.rect) a.focus?.({ preventScroll: true });
  }

  async function swap(href, slug) {               // "Next: ..." inside the page: it fades out in blocks to black, the new one fades in
    busy = true;
    cur.el.classList.remove("cv-on");
    const pageP = getPage(href);
    const fx = G && !RM && cur.A;
    if (fx) {
      makeSnap(); allLevels(); draw(T.end);
      await run("swap", T.end, T.mid, (t) => draw(t, { show3d: false }));
    }
    const page = (await waiting(pageP)) || errorPage(href);
    if (!cur) return;
    fill(page); cur.slug = slug; cur.href = href;
    history.replaceState({ cv: slug }, "", "#" + slug);
    if (fx) {
      await nextFrame();
      await picsIn(700);
      if (!cur) return;
      makeSnap(); allLevels(); draw(T.mid, { show3d: false });
      await run("swap", T.mid, T.end, (t) => draw(t, { show3d: false }));
      showGl(false);
    } else showPage(true);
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
  const cardFor = (slug) => document.querySelector(`:is(.shelf .cards, .pshelf) a[href$="projects/${CSS.escape(slug)}.html"]`);
  addEventListener("popstate", () => {
    const s = history.state && history.state.cv;
    if (cur && !s) close();
    else if (!cur && s && cardFor(s)) open(cardFor(s));   // forward again
  });
  addEventListener("scroll", () => { if (cur && cur.closing && cur.A && G && cur.opts.rect && cur.slug === cur.from) cur.A = params(cur.opts.rect()); }, { passive: true });
  addEventListener("hashchange", () => { if (!cur) deep(); });   // #kiri typed into the address bar
  addEventListener("keydown", (e) => {
    if (!cur || ipodOpen()) return;                 // the big iPod has the keys while it is up
    if (e.key === "Escape" && (!busy || cur.opening)) { e.preventDefault(); back(); }
    else if (busy && !cur.closing && [" ", "ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End"].includes(e.key)) e.preventDefault();
  });
  addEventListener("resize", () => {
    if (!cur || !cur.A || !G) return;
    cur.A = params(cur.opts.rect && cur.slug === cur.from ? cur.opts.rect() : null);
    if (busy && cur.snap && cur.k >= 0 && stepOf(cur.k).page) makeSnap();   // the page's blocks are made for the window's size
    if (busy && !raf) draw(cur.t, { force: true });
  });

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (cur) {
      if (!e.target.closest(".cv")) return;         // the iPod and anything else above the overlay
      if (busy) { e.preventDefault(); if (cur.opening && (e.target === cur.el || e.target.closest(".cv-dim"))) back(); return; }
      if (e.target.closest(".cv-close") || e.target.closest(".cv-dim")) { back(); return; }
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
      if (s) { e.preventDefault(); if (s !== cur.slug) {
        const t = order().find((a) => slugOf(a.getAttribute("href")) === s);
        if (t && cur.el.classList.contains("cv-panel")) goTo(1, 0, t);   // "Next": slides in from the right, like the arrow
        else swap(u.href, s);
      } else pageEl().scrollTo({ top: 0 }); }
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
    open(l.closest(".shelf .cards, .pshelf") ? l : cardFor(s) || l);
  });

  // load the 3D early: when the Work shelves come near
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); warm(); } }, { rootMargin: "1200px 0px" });
    document.querySelectorAll(".shelf, .pshelf").forEach((s) => io.observe(s));
  }

  // a link to #bit-it opens that case straight away
  function deep() {
    const s = location.hash.slice(1), a = s && /^[\w-]+$/.test(s) && cardFor(s);
    if (a) { history.replaceState(null, "", location.pathname + location.search); open(a); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", deep); else deep();

  window.CaseView = { open, close, prefetch, warm, stats, freeze: (() => { const f = new URLSearchParams(location.search).get("freeze"); return f != null && f !== "" ? { open: +f } : null; })(), lastStats: null, get state() { return cur && { slug: cur.slug, t: cur.t, busy, A: cur.A, stats: cur.stats }; } };
})();
