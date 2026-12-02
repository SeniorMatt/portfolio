# Packs "PSX Style Wooden Bookshelf (Low Poly)" by profileFromHere (Sketchfab, CC BY 4.0,
# https://sketchfab.com/3d-models/psx-style-wooden-bookshelf-low-poly-bf8be00f3d344ebdafd701fb90d65497) for discs.js.
# Nothing is modelled or changed in the mesh: the geometry, nodes and UVs are copied as they are. Only the
# texture is shrunk to 128 px (PNG, nearest filtering: the PS1 look) and the material made plain (not metal).
# In the model: front = +x, up = +y, centred at the origin, 1.73 deep x 11.8 tall x 10.1 wide (Sketchfab units).
# Usage: python3 -I build_bookshelf_glb.py <downloaded .glb> <out.glb>
import json, struct, sys, io
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
d = open(src, "rb").read()
jl = struct.unpack("<I", d[12:16])[0]
g = json.loads(d[20:20 + jl])
b0 = 20 + jl + 8
binl = struct.unpack("<I", d[20 + jl:24 + jl])[0]
old = d[b0:b0 + binl]

img_bv = g["images"][0]["bufferView"]
bv = g["bufferViews"][img_bv]
im = Image.open(io.BytesIO(old[bv["byteOffset"]:bv["byteOffset"] + bv["byteLength"]])).convert("RGB")
print("texture", im.size, "->", 128)
im = im.resize((128, 128), Image.LANCZOS)
buf = io.BytesIO(); im.save(buf, "PNG", optimize=True); png = buf.getvalue()

# new binary: every buffer view but the picture as it was, then the small PNG
out = bytearray()
for i, v in enumerate(g["bufferViews"]):
    data = png if i == img_bv else old[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]
    while len(out) % 4: out += b"\0"
    v["byteOffset"] = len(out); v["byteLength"] = len(data)
    out += data
while len(out) % 4: out += b"\0"
g["buffers"][0]["byteLength"] = len(out)
g["images"][0]["mimeType"] = "image/png"
g["samplers"] = [{"magFilter": 9728, "minFilter": 9728, "wrapS": 10497, "wrapT": 10497}]
m = g["materials"][0]["pbrMetallicRoughness"]; m["metallicFactor"] = 0.0; m["roughnessFactor"] = 1.0

js = json.dumps(g, separators=(",", ":")).encode()
while len(js) % 4: js += b" "
total = 12 + 8 + len(js) + 8 + len(out)
with open(dst, "wb") as f:
    f.write(struct.pack("<III", 0x46546C67, 2, total))
    f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack("<II", len(out), 0x004E4942)); f.write(out)
print(dst, total, "bytes")
