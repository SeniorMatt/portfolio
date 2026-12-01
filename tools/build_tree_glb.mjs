// Packs "Christmas Tree" by Alex Safayan (CC-BY 3.0, Poly Pizza https://poly.pizza/m/fO1vTvI0QIc) for tree.js.
// Nothing is modelled: the model's own meshes are kept as they are. Every part in the source is already its
// own mesh, so the parts only get names tree.js can find:
//   tree (up +y, height 1.0, the trunk's axis at x = z = 0, centred in height)
//    |- leaves_0..4   the five green layers
//    |- trunk
//    |- star          (the gold one on top)
//    |- bauble_0..13  (red, gold and purple balls; tree.js rings a note when one is clicked)
//    |- cane_0..7     (candy canes: red + white stripes)
// Materials are renamed after their colour. UVs and normals are dropped (no textures; tree.js shades it flat, as
// the source is), vertex data is quantized and packed with meshopt.
// Run from a folder where @gltf-transform/core, extensions, functions and meshoptimizer are installed:
//   node build_tree_glb.mjs <in.glb> <out.glb>
import { NodeIO, getBounds } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import fs from 'node:fs';

const [src, out] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
const scene = root.listScenes()[0];

const COLOURS = { mat8: 'red', mat12: 'gold', mat2: 'purple', mat10: 'leaves', mat20: 'trunk', mat21: 'white' };
for (const m of root.listMaterials()) m.setName(COLOURS[m.getName()] || m.getName());

// name the parts by what they are made of: a mesh of only "leaves" is a layer, two materials = a candy cane,
// one small 120-triangle sphere = a bauble, the 20-triangle gold one = the star
const tree = doc.createNode('tree');
const n = { leaves: 0, bauble: 0, cane: 0 };
let top = null;
for (const node of scene.listChildren()) {
  scene.removeChild(node); tree.addChild(node);
  const prims = node.getMesh().listPrimitives();
  const mats = prims.map((p) => p.getMaterial().getName());
  const tris = prims.reduce((t, p) => t + p.getIndices().getCount() / 3, 0);
  let name;
  if (mats.length === 2) name = `cane_${n.cane++}`;
  else if (mats[0] === 'leaves') { name = `leaves_${n.leaves++}`; const b = getBounds(node); if (!top || b.max[1] > getBounds(top).max[1]) top = node; }
  else if (mats[0] === 'trunk') name = 'trunk';
  else if (tris === 120) name = `bauble_${n.bauble++}`;
  else name = 'star';
  node.setName(name); node.getMesh().setName(name);
}
scene.addChild(tree);

// the spin axis goes through the top layer's middle (the baubles stick out unevenly, the bounds are lopsided)
const tb = getBounds(top);
const ax = (tb.min[0] + tb.max[0]) / 2, az = (tb.min[2] + tb.max[2]) / 2;
let b = getBounds(scene);
const s = 1 / (b.max[1] - b.min[1]);
const cy = (b.min[1] + b.max[1]) / 2;
tree.setScale([s, s, s]).setTranslation([-ax * s, -cy * s, -az * s]);
b = getBounds(scene);
console.log('parts', n, 'bounds', b.min.map((v) => +v.toFixed(3)), b.max.map((v) => +v.toFixed(3)));

// the model is flat-shaded and has no textures: its UVs are unused and its normals are one per face, which three.js
// works out by itself (flatShading). Dropping both lets the corners be shared again: a third of the size.
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { p.setAttribute('TEXCOORD_0', null); p.setAttribute('NORMAL', null); }
await doc.transform(dedup(), weld(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
root.getAsset().extras = { source: 'Christmas Tree by Alex Safayan, CC-BY 3.0, https://poly.pizza/m/fO1vTvI0QIc' };
await io.write(out, doc);
console.log('wrote', out, fs.statSync(out).size);
