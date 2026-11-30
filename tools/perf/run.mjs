// Performance + cross-browser audit for the portfolio (runs on GitHub Actions, .github/workflows/perf.yml).
// usage: node tools/perf/run.mjs <profile> [baseURL] [outDir]
// Writes <outDir>/<profile>/results.json and a few JPEG screenshots. Nothing here changes the site.
import { chromium, webkit, devices } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const [NAME, BASE = 'http://127.0.0.1:8080/', OUTROOT = 'perf-out'] = process.argv.slice(2);
const PIXEL5 = { viewport: { width: 393, height: 851 }, deviceScaleFactor: 2.75, isMobile: true, hasTouch: true,
  userAgent: devices['Pixel 5'].userAgent };
const PROFILES = {
  'desktop-chrome': { engine: 'chromium', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
  'android-mid': { engine: 'chromium', cpu: 4, ctx: PIXEL5 },
  'android-weak': { engine: 'chromium', cpu: 6, net: true, ctx: PIXEL5 },
  'iphone-13': { engine: 'webkit', ctx: (({ defaultBrowserType, ...d }) => d)(devices['iPhone 13']) },
  'desktop-safari': { engine: 'webkit', ctx: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } },
};
const P = PROFILES[NAME];
if (!P) { console.error('unknown profile', NAME, Object.keys(PROFILES)); process.exit(2); }
const OUT = path.join(OUTROOT, NAME);
fs.mkdirSync(OUT, { recursive: true });
const touch = !!P.ctx.hasTouch;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ in-page recorder
const INIT = `(() => {
  const P = window.__perf = { frames: [], longtasks: [], ctx: [], cvs: [], draws: 0, copies: 0, copyPx: 0, uploads: 0, uploadPx: 0,
    readPx2d: 0, gid: 0, tex: [], paint: {}, lcp: null, cls: 0, marks: {} };
  const now = () => performance.now();
  let last = 0;
  const tick = (t) => { if (last) P.frames.push([Math.round(t), +(t - last).toFixed(2)]); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const obs = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch (e) {} };
  obs('longtask', (e) => P.longtasks.push([Math.round(e.startTime), Math.round(e.duration)]));
  obs('paint', (e) => { P.paint[e.name] = Math.round(e.startTime); });
  obs('largest-contentful-paint', (e) => { P.lcp = { t: Math.round(e.startTime), size: e.size,
    el: e.element ? (e.element.tagName + '.' + (e.element.className || '')).slice(0, 60) : '', url: (e.url || '').split('/').pop() }; });
  obs('layout-shift', (e) => { if (!e.hadRecentInput) P.cls = +(P.cls + e.value).toFixed(4); });
  const stackTop = () => ((new Error().stack || '').split('\\n').filter((l) => /\\.js/.test(l) && !/__perf|addInitScript/.test(l))[1] || '')
    .replace(/https?:\\/\\/[^/]+\\//g, '').trim().slice(0, 120);
  const gc = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, opts) {
    const c = gc.call(this, type, opts);
    if (c && /webgl/.test(type) && !this.__glType) {
      this.__glType = type; P.cvs.push(this);
      P.ctx.push({ type, opts: opts ? JSON.stringify(opts) : '', from: stackTop() });
    }
    return c;
  };
  const wrapGL = (proto) => {
    if (!proto) return;
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
      const o = proto[fn]; if (!o) continue;
      proto[fn] = function (...a) { P.draws++; return o.apply(this, a); };
    }
    for (const fn of ['texImage2D', 'texStorage2D', 'texSubImage2D']) {
      const o = proto[fn]; if (!o) continue;
      proto[fn] = function (...a) {
        try {
          let w, h, s = null;
          if (fn === 'texStorage2D') { w = a[3]; h = a[4]; }
          else if (fn === 'texImage2D') { if (a.length >= 9) { w = a[3]; h = a[4]; } else { s = a[5]; } }
          else { if (a.length >= 9) { w = a[4]; h = a[5]; } else { s = a[6]; } }
          if (s) { w = s.videoWidth || s.naturalWidth || s.displayWidth || s.width; h = s.videoHeight || s.naturalHeight || s.displayHeight || s.height; }
          if (fn !== 'texStorage2D' && w * h > 0) { P.uploads++; P.uploadPx += w * h; }
          if ((fn === 'texStorage2D' || (fn === 'texImage2D' && a[1] === 0)) && w * h >= 4096)
            P.tex.push([fn, w, h, s ? s.constructor.name : '', this.canvas && this.canvas.__glType ? P.cvs.indexOf(this.canvas) : -1]);
        } catch (e) {}
        return o.apply(this, a);
      };
    }
  };
  wrapGL(window.WebGLRenderingContext && WebGLRenderingContext.prototype);
  wrapGL(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype);
  const di = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (src, ...a) {
    if (src && src.__glType) { P.copies++; P.copyPx += a.length >= 8 ? a[2] * a[3] : src.width * src.height; }
    return di.call(this, src, ...a);
  };
  const gid = CanvasRenderingContext2D.prototype.getImageData;
  CanvasRenderingContext2D.prototype.getImageData = function (...a) { P.gid++; P.readPx2d += (a[2] * a[3]) || 0; return gid.apply(this, a); };
  const snap = () => ({ i: P.frames.length, t: now(), draws: P.draws, copies: P.copies, copyPx: P.copyPx, uploads: P.uploads, uploadPx: P.uploadPx, gid: P.gid });
  P.marks.intro = { i: 0, t: 0, draws: 0, copies: 0, copyPx: 0, uploads: 0, uploadPx: 0, gid: 0 };
  P.begin = (name) => { P.marks[name] = snap(); };
  P.end = (name) => {
    const a = P.marks[name], b = snap();
    const fr = P.frames.slice(a.i, b.i).map((f) => f[1]), n = fr.length, s = [...fr].sort((x, y) => x - y);
    const q = (p) => (n ? s[Math.min(n - 1, Math.floor(p * n))] : null);
    const per = (k, d = 1) => (n ? +((b[k] - a[k]) / n / d).toFixed(1) : null);
    const lts = P.longtasks.filter((l) => l[0] >= a.t && l[0] < b.t);
    return { ms: Math.round(b.t - a.t), frames: n, fps: +(n * 1000 / Math.max(1, b.t - a.t)).toFixed(1), p50: q(0.5), p95: q(0.95),
      max: n ? s[n - 1] : null, over33: n ? +(100 * fr.filter((x) => x > 33.4).length / n).toFixed(1) : null,
      over50: n ? +(100 * fr.filter((x) => x > 50).length / n).toFixed(1) : null,
      drawsPerFrame: per('draws'), glToCanvasCopiesPerFrame: per('copies'), copiedKpxPerFrame: per('copyPx', 1000),
      texUploadsPerFrame: per('uploads'), uploadKpxPerFrame: per('uploadPx', 1000), getImageData: b.gid - a.gid,
      longTasks: lts.length, longTaskMs: lts.reduce((x, l) => x + l[1], 0) };
  };
})();`;

// ------------------------------------------------------------------ run
const R = { profile: NAME, engine: P.engine, base: BASE, ua: '', errors: [], console: [], failed: [], phases: {}, cdp: {}, profiles: {}, checks: {} };
const reqs = [];
let phaseNow = 'load';

const launch = P.engine === 'chromium'
  ? await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome', args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
  : await webkit.launch();
R.browserVersion = launch.version();
const context = await launch.newContext({ ...P.ctx });
await context.addInitScript(INIT);
const page = await context.newPage();
page.setDefaultTimeout(180000);
R.ua = await page.evaluate(() => navigator.userAgent);

const short = (u) => u.replace(BASE, '/').slice(0, 140);
page.on('pageerror', (e) => R.errors.push({ phase: phaseNow, url: short(page.url()), msg: String(e.message || e).slice(0, 300), stack: String(e.stack || '').split('\n').slice(0, 3).join(' | ').replace(/https?:\/\/[^/]+\//g, '').slice(0, 300) }));
page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && R.console.length < 60) R.console.push({ phase: phaseNow, type: m.type(), text: m.text().slice(0, 300), at: short(m.location().url || '') + ':' + (m.location().lineNumber ?? '') }); });
page.on('requestfailed', (r) => { if (!/favicon/.test(r.url())) R.failed.push({ phase: phaseNow, url: short(r.url()), err: r.failure()?.errorText }); });
page.on('response', (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) R.failed.push({ phase: phaseNow, url: short(r.url()), status: r.status() }); });
page.on('requestfinished', async (r) => {
  const rec = { url: short(r.url()), type: r.resourceType(), phase: phaseNow, bytes: 0 };
  reqs.push(rec);
  try { const s = await r.sizes(); rec.bytes = s.responseBodySize + s.responseHeadersSize; } catch (e) {}
});

R.navs = [];
page.on('framenavigated', (f) => { if (f === page.mainFrame()) R.navs.push({ phase: phaseNow, url: short(f.url()) }); });
let cdp = null;
if (P.engine === 'chromium') {
  cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  if (P.cpu) await cdp.send('Emulation.setCPUThrottlingRate', { rate: P.cpu });
  if (P.net) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: 180000, uploadThroughput: 84375 });
  }
}
const metrics = async () => {
  if (!cdp) return null;
  const { metrics: m } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(m.filter((x) => /^(LayoutCount|RecalcStyleCount|LayoutDuration|RecalcStyleDuration|ScriptDuration|TaskDuration|JSHeapUsedSize|Nodes)$/.test(x.name)).map((x) => [x.name, x.value]));
};
const diff = (a, b) => (a && b ? Object.fromEntries(Object.keys(b).map((k) => [k, /Duration/.test(k) ? Math.round((b[k] - a[k]) * 1000) : (/Heap|Nodes/.test(k) ? Math.round(b[k] / (k === 'Nodes' ? 1 : 1048576)) : b[k] - a[k])])) : null);

// CPU profile (Chromium): top self-time functions during a phase
const profStart = async () => { if (!cdp) return; await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); };
const profStop = async (name) => {
  if (!cdp) return;
  const { profile } = await cdp.send('Profiler.stop');
  const total = profile.samples.length || 1, agg = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const cnt = new Map(); for (const s of profile.samples) cnt.set(s, (cnt.get(s) || 0) + 1);
  for (const [id, c] of cnt) {
    const f = byId.get(id).callFrame;
    const key = (f.functionName || '(anon)') + ' ' + (f.url ? f.url.replace(/^.*\/assets\//, '').replace(BASE, '') + ':' + (f.lineNumber + 1) : '');
    agg.set(key, (agg.get(key) || 0) + c);
  }
  R.profiles[name] = [...agg].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([k, c]) => `${(100 * c / total).toFixed(1)}% ${k}`);
};

async function phase(name, fn, { prof = false } = {}) {
  phaseNow = name;
  const m0 = await metrics();
  if (prof) await profStart();
  await page.evaluate((n) => window.__perf.begin(n), name);
  await fn();
  R.phases[name] = await page.evaluate((n) => window.__perf.end(n), name).catch((e) => ({ error: e.message.split('\n')[0].slice(0, 120), url: short(page.url()) }));
  if (prof) await profStop(name);
  R.cdp[name] = diff(m0, await metrics());
  console.log(name, JSON.stringify(R.phases[name]));
}
const shot = (n) => page.screenshot({ path: path.join(OUT, n + '.jpg'), type: 'jpeg', quality: 55 }).catch((e) => console.log('shot', n, e.message));

// ---------- 1. load + intro (no input at all: any wheel/touch/key would skip the intro)
const t0 = Date.now();
await page.goto(BASE + 'index.html', { waitUntil: 'load', timeout: 240000 });
R.loadWallMs = Date.now() - t0;
const bootGone = await page.waitForFunction(() => !document.querySelector('.mo-boot') && !document.documentElement.classList.contains('mo-pre'), null, { timeout: 30000, polling: 200 }).then(() => true).catch(() => false);
await sleep(3500);   // the collage is assembled and the ThinkPad lands
R.phases.intro = await page.evaluate(() => window.__perf.end('intro'));
R.introBootGone = bootGone;
R.cdp.intro = await metrics();
R.load = await page.evaluate(() => {
  const n = performance.getEntriesByType('navigation')[0] || {};
  return { ttfb: Math.round(n.responseStart || 0), dcl: Math.round(n.domContentLoadedEventEnd || 0), load: Math.round(n.loadEventEnd || 0),
    fcp: window.__perf.paint['first-contentful-paint'] ?? null, lcp: window.__perf.lcp, cls: window.__perf.cls };
});
R.bytesAtIntroEnd = reqs.reduce((s, r) => s + r.bytes, 0);
console.log('load', JSON.stringify(R.load), 'intro', JSON.stringify(R.phases.intro));

// ---------- 2. idle on the hero
await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
await sleep(500);
await phase('hero-idle', () => sleep(4000));
await shot('hero');

// ---------- 3. scroll the whole page (time-based, the same in every engine)
await phase('scroll', async () => {
  R.scrollMax = await page.evaluate(async (dur) => {
    const max = document.documentElement.scrollHeight - innerHeight, t0 = performance.now();
    await new Promise((res) => { const f = (t) => { const p = Math.min(1, (t - t0) / dur); scrollTo({ top: p * max, behavior: 'instant' }); p < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
    return max;
  }, 10000);
}, { prof: true });

// at the bottom: anything still drawing here (fixed iPod) runs for the whole visit
await sleep(800);
await phase('footer-idle', () => sleep(3000));

// ---------- 4. the shelf of 3D cases (#work)
await page.evaluate(() => document.querySelector('.g-games .shelf')?.scrollIntoView({ block: 'center', behavior: 'instant' }));
await page.waitForFunction(() => { const s = document.querySelector('.g-games .shelf'); return s && !s.dataset.deal; }, null, { timeout: 8000 }).catch(() => {});
await sleep(1200);
await phase('shelf-idle', () => sleep(3000));
await shot('shelf');
const box = await page.locator('.g-games .shelf canvas.ps1-canvas').boundingBox().catch(() => null);
R.checks.shelfCanvasBox = box;
if (box) {
  if (!touch) {
    await phase('shelf-hover', async () => {
      const tEnd = Date.now() + 3500;
      let k = 0;
      while (Date.now() < tEnd) {
        const x = box.x + box.width * (0.5 + 0.42 * Math.sin(k / 9)), y = box.y + box.height * (0.45 + 0.1 * Math.sin(k / 5));
        await page.mouse.move(x, y); k++; await sleep(30);
      }
    }, { prof: true });
  }
  await phase('shelf-click', async () => {
    const at = (fx, fy = 0.5) => [box.x + box.width * fx, box.y + box.height * fy];
    const tap = async (fx, fy) => { const [x, y] = at(fx, fy); if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
    await tap(0.32); await sleep(1300);       // a side case moves to the middle
    await tap(0.5); await sleep(1500);        // the middle one turns round (a second click would open it)
    const next = page.locator('.g-games .shelf-btn.next');
    if (await next.count()) { await next.click({ force: true }).catch(() => {}); await sleep(1300); }
  }, { prof: !touch ? false : true });
  await shot('shelf-turned');
  if (!page.url().includes('index.html')) {   // a tap opened a case: go back for the inventory
    R.checks.shelfLeftPage = short(page.url());
    await page.goto(BASE + 'index.html#work', { waitUntil: 'load' }); await sleep(3000);
  }
}

// ---------- 5. inventory: canvases, WebGL contexts, mounts, textures, support checks
R.checks.page = await page.evaluate(() => {
  const P = window.__perf;
  const rect = (c) => { const b = c.getBoundingClientRect(); return Math.round(b.width) + 'x' + Math.round(b.height); };
  let gpu = null;
  // the harness's own GPU probe: not counted as a site context (__glType set first), and released at once
  try { const pc = document.createElement('canvas'); pc.__glType = 'probe'; const g = pc.getContext('webgl'); const d = g.getExtension('WEBGL_debug_renderer_info');
    gpu = { renderer: d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER), maxTex: g.getParameter(g.MAX_TEXTURE_SIZE) };
    g.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) {}
  const sup = (p, v) => { try { return CSS.supports(p, v); } catch (e) { return 'err'; } };
  const texMB = P.tex.reduce((s, t) => s + (t[1] * t[2] * 4 * 1.33) / 1048576, 0);
  return {
    dpr: devicePixelRatio, vw: innerWidth, vh: innerHeight, gpu,
    glContexts: P.ctx.map((c, i) => ({ ...c, size: P.cvs[i].width + 'x' + P.cvs[i].height, inDom: P.cvs[i].isConnected })),
    canvases: [...document.querySelectorAll('canvas')].map((c) => ({ cls: c.className, parent: (c.parentElement?.className || c.parentElement?.tagName || '').toString().slice(0, 40),
      px: c.width + 'x' + c.height, css: rect(c), gl: c.__glType || '2d' })),
    textures: P.tex.slice(0, 60).map((t) => `${t[0]} ${t[1]}x${t[2]} ${t[3]} ctx${t[4]}`), texCount: P.tex.length, texMB: +texMB.toFixed(1),
    mounts: (window.PS1?.mounts || []).map((m) => ({ type: m.type, css: Math.round(m.w) + 'x' + Math.round(m.h), px: m.lw + 'x' + m.lh, visible: m.visible, live: m.live, failed: !!m.failed })),
    ps1Total: document.querySelectorAll('.ps1[data-model]').length, ps1Live: document.querySelectorAll('.ps1-live').length,
    shelf3d: document.querySelectorAll('.shelf-3d').length, fxOn: document.querySelectorAll('.fx-on').length,
    pixelatedImgs: document.querySelectorAll('img.pxd').length,
    brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map((i) => i.getAttribute('src').slice(0, 80)),
    fonts: [...document.fonts].map((f) => f.family.replace(/"/g, '') + ':' + f.weight + ':' + f.status),
    css: { translate: sup('translate', '1px'), hasSel: (() => { try { document.querySelector(':has(a)'); return true; } catch (e) { return false; } })(),
      maskImage: sup('mask-image', 'linear-gradient(#000,#000)'), webkitMask: sup('-webkit-mask-image', 'linear-gradient(#000,#000)'),
      clipPath: sup('clip-path', 'polygon(0 0,1px 0,0 1px)'), pixelated: sup('image-rendering', 'pixelated'), mixBlend: sup('mix-blend-mode', 'multiply'),
      overflowClip: sup('overflow-x', 'clip'), stepsJumpNone: sup('animation-timing-function', 'steps(4, jump-none)'), scaleProp: sup('scale', '1') },
    domNodes: document.getElementsByTagName('*').length,
    errorsFromPS1: !window.PS1 ? 'window.PS1 missing (ps1.js did not boot)' : '',
  };
});
console.log('checks', JSON.stringify(R.checks.page).slice(0, 2000));

// ---------- 6. a project page (Kiri: looping muted playsinline videos, matrix3d on a photo)
phaseNow = 'project';
const idxReqs = reqs.length;
await page.goto(BASE + 'projects/kiri.html', { waitUntil: 'load', timeout: 240000 });
await sleep(2500);
await shot('project-top');
await phase('project-scroll', async () => {
  await page.evaluate(async (dur) => {
    const max = document.documentElement.scrollHeight - innerHeight, t0 = performance.now();
    await new Promise((res) => { const f = (t) => { const p = Math.min(1, (t - t0) / dur); scrollTo({ top: p * max, behavior: 'instant' }); p < 1 ? requestAnimationFrame(f) : res(); }; requestAnimationFrame(f); });
  }, 5000);
});
const vids = await page.$$('video');
R.checks.video = [];
for (let i = 0; i < vids.length; i++) {
  await vids[i].scrollIntoViewIfNeeded().catch(() => {});
  await sleep(3500);
  if (i === vids.length - 1) await shot('project-video');
  R.checks.video.push(await vids[i].evaluate((v) => ({ src: (v.currentSrc || v.querySelector('source')?.src || '').split('/').pop(), paused: v.paused, t: +v.currentTime.toFixed(2),
    readyState: v.readyState, err: v.error ? v.error.code : 0, muted: v.muted, playsinline: v.playsInline, autoplayAttr: v.autoplay, loopClip: v.hasAttribute('data-loop-clip'),
    canPlayH264: v.canPlayType('video/mp4; codecs="avc1.42E01E"') })));
}
R.projectBytes = reqs.slice(idxReqs).reduce((s, r) => s + r.bytes, 0);

// ---------- 7. every project page once: JS errors only (skipped on the slow network profile)
if (!P.net) {
  for (const p of ['bit-it', 'blenda-maniac', 'full-steam', 'kinoklip', 'movement', 'platformer', 'scroll-past-your-life']) {
    phaseNow = 'crawl:' + p;
    await page.goto(BASE + 'projects/' + p + '.html', { waitUntil: 'load', timeout: 60000 }).catch((e) => R.errors.push({ phase: phaseNow, msg: 'goto ' + e.message.slice(0, 100) }));
    await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })).catch(() => {});
    await sleep(1500);
  }
}

// ---------- 8. bytes
const idx = reqs.slice(0, idxReqs);
const sum = (a) => a.reduce((s, r) => s + r.bytes, 0);
const byType = {};
for (const r of idx) byType[r.type] = (byType[r.type] || 0) + r.bytes;
R.bytes = { indexTotalKB: Math.round(sum(idx) / 1024), atIntroEndKB: Math.round(R.bytesAtIntroEnd / 1024), requests: idx.length,
  byTypeKB: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])),
  largest: [...idx].sort((a, b) => b.bytes - a.bytes).slice(0, 14).map((r) => `${Math.round(r.bytes / 1024)}KB ${r.url} [${r.phase}]`),
  projectKB: Math.round(R.projectBytes / 1024) };
R.reqCount = reqs.length;

fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(R, null, 1));
console.log('errors', JSON.stringify(R.errors), 'failed', JSON.stringify(R.failed.slice(0, 20)));
await launch.close();
