// One place that makes GLTFLoaders for ps1.js, board.js and caseview.js. The .glb files are packed with
// EXT_meshopt_compression (geometry squeezed to a fraction, decoded in a few ms by meshoptimizer's
// small WebAssembly decoder, vendored from the same three.js release as the loader) and KHR_mesh_quantization.
import { GLTFLoader } from './vendor/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/addons/libs/meshopt_decoder.module.js';

export { GLTFLoader, MeshoptDecoder };
export function gltfLoader() {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
}
