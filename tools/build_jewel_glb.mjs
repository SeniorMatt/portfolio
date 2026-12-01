// Packs "CD + Jewel Case" by bloobloo (CC BY 4.0, Sketchfab f6c8386e76e54918b551ebdd276479dd) for discs.js.
// Nothing is modelled: the model's own meshes are kept; the open lid is turned shut on its own hinge, the CD
// (which floats next to the case in the source) is put into the tray, and the parts are re-parented:
//   case (front +z, up +y, height 1.0, centred)
//    |- back  (tray, black plastic, spine, clear back)
//        |- lid   (origin = hinge on the left edge; turning it about local x opens it)
//        |    |- cover  (the paper insert behind the clear lid; UVs re-laid: u left->right, v top->bottom)
//        |- disc  (origin = disc centre)
// usage: node build_jewel.mjs <in.glb> <texdir with cd.webp label.webp blank.webp> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { prune, dedup, meshopt, getBounds } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';

const [src, texDir, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
const node = (n) => root.listNodes().find((x) => x.getName() === n);

const back = node('Case Back_2'), lid = node('Case Front_0'), cd = node('CD_1');
const scene = root.listScenes()[0];
// unused alpha-0 plane
node('Object_7').dispose();
// wrappers away: case -> back
const kase = doc.createNode('case');
for (const c of scene.listChildren()) scene.removeChild(c);
scene.addChild(kase);
for (const p of back.listParents()) if (p.removeChild) p.removeChild(back);
kase.addChild(back);
back.setName('back').setTranslation([0, 0, 0]).setRotation([0, 0, 0, 1]);
lid.setName('lid').setRotation([0, 0, -Math.SQRT1_2, Math.SQRT1_2]);   // shut: the lid's thin axis (y) -> the back's +x
cd.setName('disc').setTranslation([0.012, 0, -0.1]).setRotation([0, 0, -Math.SQRT1_2, Math.SQRT1_2]);
node('Object_11').setName('cover');
node('Object_13').setName('cd');
node('Object_14').setName('cdlabel');
node('Object_10').setName('lidplastic');

// back-local: front = +x, up = +y, hinge at +z  ->  final: front = +z, hinge at -x (left). Turn -90 deg about y.
const s = 1 / 1.982;
const q = [0, Math.sin(-Math.PI / 4), 0, Math.cos(-Math.PI / 4)];
kase.setRotation(q).setScale([s, s, s]);
let b = getBounds(scene);
const c = b.min.map((v, i) => (v + b.max[i]) / 2);
kase.setTranslation(c.map((v) => -v));
b = getBounds(scene);
console.log('bounds', b.min.map((v) => +v.toFixed(3)), b.max.map((v) => +v.toFixed(3)));
console.log('lid', JSON.stringify(getBounds(lid)), 'disc', JSON.stringify(getBounds(cd)));

// cover UVs: u = 0 at the hinge (left) .. 1 right; v = 0 at the top .. 1 bottom (glTF convention, flipY false)
const cov = node('cover').getMesh().listPrimitives()[0];
const P = cov.getAttribute('POSITION'), UV = cov.getAttribute('TEXCOORD_0');
let zmin = 1e9, zmax = -1e9, xmin = 1e9, xmax = -1e9;
for (let i = 0; i < P.getCount(); i++) { const e = P.getElement(i, []); zmin = Math.min(zmin, e[2]); zmax = Math.max(zmax, e[2]); xmin = Math.min(xmin, e[0]); xmax = Math.max(xmax, e[0]); }
for (let i = 0; i < P.getCount(); i++) { const e = P.getElement(i, []); UV.setElement(i, [(zmax - e[2]) / (zmax - zmin), (e[0] - xmin) / (xmax - xmin)]); }
for (const k of ['TEXCOORD_1', 'TEXCOORD_2']) cov.setAttribute(k, null);

// textures -> small WebP
const webp = (f) => fs.readFileSync(`${texDir}/${f}`);
for (const m of root.listMaterials()) {
  const n = m.getName();
  if (n === 'Cover') { m.getBaseColorTexture().setImage(webp('blank.webp')).setMimeType('image/webp'); m.setMetallicRoughnessTexture(null); m.setName('cover'); }
  if (n === 'Material.001') { m.getBaseColorTexture().setImage(webp('cd.webp')).setMimeType('image/webp'); m.setName('cd'); }
  if (n === 'Material.002') { m.getBaseColorTexture().setImage(webp('label.webp')).setMimeType('image/webp'); m.setName('cdlabel'); }
}
doc.createExtension(EXTTextureWebP).setRequired(true);
await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
doc.getRoot().getAsset().extras = { source: 'CD + Jewel Case by bloobloo, CC BY 4.0, https://sketchfab.com/3d-models/f6c8386e76e54918b551ebdd276479dd' };
await io.write(out, doc);
console.log('wrote', out, fs.statSync(out).size);
