// build_caseview_glb.mjs - packs "Xbox Game case" by Tonino (CC BY 4.0, Sketchfab) into
// assets/3d/models/xbox_one_case.glb for caseview.js. Nothing is modelled here: the CLOSED variant's own
// meshes are kept as they are, their node transforms are baked in, and they are re-parented so the
// front cover can turn on its spine:
//   case
//    |- lower   (back half, translucent green plastic)
//    |- inlay   (the paper wrap: back | spine | front; caseview.js bends it at the spine per frame)
//    |- upper   (front half; its origin is the hinge, so rotation.y opens it)
//        |- logo  (XBOX ONE print on the front band)
//        |- disc  (CD 2: metal + CD_label; its origin is the disc centre, so rotation.z spins it)
// Frame: front faces +z, up +y, case height 1.0, centred. The Open variant is dropped.
// Vertex data is quantized (KHR_mesh_quantization): positions int16, normals int8, UVs uint16.
// Run with node >= 20 and @gltf-transform/core + extensions on the module path:
//   node tools/build_caseview_glb.mjs <scene.gltf> <cd.jpg> <label.jpg> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { KHRMeshQuantization } from '@gltf-transform/extensions';
import fs from 'node:fs';

const [src, cdJpg, labelJpg, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions([KHRMeshQuantization]);
const doc = await io.read(src);
const root = doc.getRoot();
const byName = (p) => root.listNodes().find((n) => n.getName().startsWith(p));

// source frame: case lies flat, front = +y, top = -z, spine at min x. Closed case bbox:
const C = [0.188, 0.069, 0];          // centre
const S = 1 / 0.17;                   // height 0.17 -> 1.0
const HINGE_X = 0.117;                // just outside the spine wall (0.1209): opens with a spine-wide gap like the Open variant
// (x, y, z) -> ((x - cx) S, -(z - cz) S, (y - cy) S): a +90 deg turn about x, no mirroring
const R = [S, 0, 0, 0, 0, 0, S, 0, 0, -S, 0, 0, -C[0] * S, C[2] * S, -C[1] * S, 1];   // column-major

const mul4 = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const app = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
function normalMat(m) { // inverse transpose of the 3x3
  const a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
  const A = e * i - f * h, B = -(d * i - f * g), Cc = d * h - e * g;
  const det = a * A + b * B + c * Cc;
  const inv = [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), Cc, -(a * h - b * g), a * e - b * d].map((v) => v / det); // row-major inverse
  // transpose of inverse, as row-major n' = N n
  return { N: [inv[0], inv[3], inv[6], inv[1], inv[4], inv[7], inv[2], inv[5], inv[8]], det };
}
const buf = doc.getRoot().listBuffers()[0];

function bake(node, offset, keepUv) {
  const M = mul4(R, node.getWorldMatrix());
  const { N, det } = normalMat(M);
  const mesh = node.getMesh();
  for (const p of mesh.listPrimitives()) {
    const pos = p.getAttribute('POSITION'), nor = p.getAttribute('NORMAL'), uv = p.getAttribute('TEXCOORD_0');
    const n = pos.getCount();
    const P = new Int16Array(n * 4), Nn = new Int8Array(n * 4);
    const q16 = (v) => { if (Math.abs(v) > 1) throw new Error('out of range ' + v); return Math.round(v * 32767); };
    for (let i = 0; i < n; i++) {
      const w = app(M, pos.getElement(i, []));
      P.set([q16(w[0] - offset[0]), q16(w[1] - offset[1]), q16(w[2] - offset[2])], i * 4);
      const s = nor.getElement(i, []);
      let x = N[0] * s[0] + N[1] * s[1] + N[2] * s[2], y = N[3] * s[0] + N[4] * s[1] + N[5] * s[2], z = N[6] * s[0] + N[7] * s[1] + N[8] * s[2];
      const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
      Nn.set([Math.round(x * 127), Math.round(y * 127), Math.round(z * 127)], i * 4);
    }
    const pa = doc.createAccessor().setType('VEC3').setArray(compact(P, n, 3)).setNormalized(true).setBuffer(buf);
    const na = doc.createAccessor().setType('VEC3').setArray(compact(Nn, n, 3)).setNormalized(true).setBuffer(buf);
    p.setAttribute('POSITION', pa).setAttribute('NORMAL', na);
    p.setAttribute('TEXCOORD_1', null);
    if (uv && keepUv) {
      const U = new Uint16Array(n * 2);
      for (let i = 0; i < n; i++) { const t = uv.getElement(i, []); U[i * 2] = Math.round(Math.min(1, Math.max(0, t[0])) * 65535); U[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, t[1])) * 65535); }
      p.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(U).setNormalized(true).setBuffer(buf));
    } else p.setAttribute('TEXCOORD_0', null);
    const ix = p.getIndices(), a = Uint16Array.from(ix.getArray());   // every part has < 65536 vertices
    if (det < 0) for (let k = 0; k < a.length; k += 3) { const t = a[k + 1]; a[k + 1] = a[k + 2]; a[k + 2] = t; }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(a).setBuffer(buf));
  }
  return mesh;
}
function compact(arr, n, k) { const o = new arr.constructor(n * k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) o[i * k + j] = arr[i * 4 + j]; return o; }

const tf = (x, y, z) => app(R, [x, y, z]);
const hinge = tf(HINGE_X, C[1], 0);
// disc centre from its own node
const cdNode = byName('CD 2');
const cdM = mul4(R, cdNode.getWorldMatrix());
const discC = app(cdM, [0, 0, 0]);
// the CD mesh origin may not be its centre: measure
{
  const p = cdNode.listChildren()[0].getMesh().listPrimitives()[0].getAttribute('POSITION');
  const Mc = mul4(R, cdNode.listChildren()[0].getWorldMatrix());
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < p.getCount(); i++) { const w = app(Mc, p.getElement(i, [])); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); } }
  for (let k = 0; k < 3; k++) discC[k] = (lo[k] + hi[k]) / 2;
}
const meshOf = (name, k = 0) => byName(name).listChildren()[k];
const merged = [];
function merge(name, ...ms) { const o = doc.createMesh(name); for (const m of ms) { for (const p of m.listPrimitives()) o.addPrimitive(p); merged.push(m); } return o; }

const parts = {
  lower: bake(meshOf('Lower cover'), [0, 0, 0], false),
  inlay: bake(meshOf('Closed Inlay'), [0, 0, 0], true),
  upper: merge('upper', bake(meshOf('Upper cover', 0), hinge, false), bake(meshOf('Upper cover', 1), hinge, false)),
  logo: bake(meshOf('Closed XBOX ONE'), hinge, false),
};
const disc = merge('disc', bake(meshOf('CD 2', 0), discC, false), bake(meshOf('CD 2', 1), discC, true));

// new hierarchy
const scene = root.listScenes()[0];
for (const n of scene.listChildren()) scene.removeChild(n);
for (const n of root.listNodes()) n.dispose();
const caseN = doc.createNode('case');
const mk = (name, mesh, t = [0, 0, 0]) => doc.createNode(name).setMesh(mesh).setTranslation(t);
const upperN = mk('upper', parts.upper, hinge);
upperN.addChild(mk('logo', parts.logo));
upperN.addChild(mk('disc', disc, [discC[0] - hinge[0], discC[1] - hinge[1], discC[2] - hinge[2]]));
caseN.addChild(mk('lower', parts.lower)).addChild(mk('inlay', parts.inlay)).addChild(upperN);
scene.addChild(caseN);

// textures: small fallbacks (the site paints the game's own art over both at runtime)
for (const t of root.listTextures()) {
  const isCd = /CD/i.test(t.getURI());
  t.setImage(fs.readFileSync(isCd ? cdJpg : labelJpg)).setMimeType('image/jpeg').setURI(isCd ? 'cd.jpg' : 'label.jpg');
}
for (const m of root.listMaterials()) m.setName(m.getName());
doc.createExtension(KHRMeshQuantization).setRequired(true);
// prune by hand (@gltf-transform/functions pulls in sharp)
const kept = new Set([...Object.values(parts), disc, ...merged]);
for (const m of root.listMeshes()) if (!kept.has(m)) { for (const p of m.listPrimitives()) p.dispose(); m.dispose(); }
const orphan = (x) => x.listParents().every((p) => p === root);
for (const m of merged) m.dispose();
for (const a of root.listAccessors()) if (orphan(a)) a.dispose();
for (const m of root.listMaterials()) if (orphan(m)) m.dispose();
for (const t of root.listTextures()) if (orphan(t)) t.dispose();
await io.write(out, doc);
console.log('hinge', hinge.map((v) => v.toFixed(4)).join(','), 'disc', discC.map((v) => v.toFixed(4)).join(','), 'bytes', fs.statSync(out).size);
