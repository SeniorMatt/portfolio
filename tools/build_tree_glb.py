# Packs "Christmas tree" by CHL (Sketchfab, CC BY 4.0,
# https://sketchfab.com/3d-models/christmas-tree-2683bbd6f802480cb36c901d357ff119) for tree.js.
# Nothing is modelled. The download is one mesh, but its baubles, candy canes and presents are loose islands
# inside it; they are only cut apart into their own meshes (so tree.js can ring and light each one) and named:
#   tree (up +y, height 1.0, the trunk's axis at x = z = 0, centred in height)
#    |- leaves, trunk
#    |- cane_0..   (by the texture they use)   bauble_0..   gift_0..  (the little boxes on the floor)
# The texture is shrunk to 64 px (the PS1 look; three shows it with nearest filtering).
# Usage: python3 -I build_tree_glb.py <dir with scene.gltf> <out.glb>   (with no <out.glb>: list the parts)
import json, struct, sys, os, io
from PIL import Image

def load(d):
    g = json.load(open(os.path.join(d, "scene.gltf")))
    bin_ = open(os.path.join(d, g["buffers"][0]["uri"]), "rb").read()
    def acc(i):
        a = g["accessors"][i]; bv = g["bufferViews"][a["bufferView"]]
        n = {"SCALAR": 1, "VEC2": 2, "VEC3": 3}[a["type"]]
        fmt = {5126: "f", 5125: "I", 5123: "H"}[a["componentType"]]
        size = struct.calcsize(fmt); stride = bv.get("byteStride", size * n)
        off = bv.get("byteOffset", 0) + a.get("byteOffset", 0)
        return [struct.unpack_from("<" + fmt * n, bin_, off + k * stride) for k in range(a["count"])]
    p = g["meshes"][0]["primitives"][0]
    return g, acc(p["attributes"]["POSITION"]), acc(p["attributes"]["NORMAL"]), acc(p["attributes"]["TEXCOORD_0"]), [i[0] for i in acc(p["indices"])]

def mul(a, b):  # column-major 4x4
    return [sum(a[r + 4 * k] * b[k + 4 * c] for k in range(4)) for c in range(4) for r in range(4)]

def world(g):
    # the chain from the root down to the node with the mesh
    parent = {c: i for i, n in enumerate(g["nodes"]) for c in n.get("children", [])}
    i = next(k for k, n in enumerate(g["nodes"]) if "mesh" in n)
    m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
    while True:
        m = mul(g["nodes"][i].get("matrix", [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), m)
        if i not in parent: return m
        i = parent[i]

def xf(m, v, w=1):
    return tuple(m[r] * v[0] + m[4 + r] * v[1] + m[8 + r] * v[2] + m[12 + r] * w for r in range(3))

def parts(pos, idx):
    # loose parts: triangles joined through shared positions (welded, so UV seams don't split a part)
    key = {}; vid = [key.setdefault(tuple(round(c, 4) for c in p), len(key)) for p in pos]
    up = list(range(len(key)))
    def f(x):
        while up[x] != x: up[x] = up[up[x]]; x = up[x]
        return x
    for t in range(0, len(idx), 3):
        a, b, c = (vid[idx[t + k]] for k in range(3))
        up[f(a)] = f(b); up[f(b)] = f(c)
    groups = {}
    for t in range(0, len(idx), 3): groups.setdefault(f(vid[idx[t]]), []).append(t)
    return list(groups.values())

def kind(rgb, y):
    r, g, b = rgb
    if g > r and g > b and g < 90: return "leaves"
    if r < 60 and g < 30 and b < 10: return "trunk"
    if r > 180 and g > 90 and b > 100 and b < 160: return "cane"
    if y < 0.12 and (b > r or r < 160): return "gift"
    return "bauble"

def build(d, out):
    g, pos, nor, uv, idx = load(d)
    m = world(g); P = [xf(m, p) for p in pos]
    N = []
    for n in nor:
        x = xf(m, n, 0); l = sum(c * c for c in x) ** 0.5 or 1; N.append(tuple(c / l for c in x))
    tex = Image.open(os.path.join(d, g["images"][0]["uri"])).convert("RGB"); TW, TH = tex.size
    groups = parts(P, idx)
    named, count = [], {}
    for tris in sorted(groups, key=lambda t: -len(t)):
        vs = sorted({idx[t + j] for t in tris for j in range(3)})
        cols = [tex.getpixel((min(TW - 1, int(uv[v][0] * TW)), min(TH - 1, int(uv[v][1] * TH)))) for v in vs]
        col = tuple(sum(c[i] for c in cols) // len(cols) for i in range(3))
        y = min(P[v][1] for v in vs)
        k = kind(col, y)
        name = k if k in ("leaves", "trunk") else "%s_%d" % (k, count.get(k, 0))
        count[k] = count.get(k, 0) + 1
        named.append((name, tris, vs))
    # place it: the trunk's axis at x = z = 0, height 1.0, centred in height
    tv = next(vs for n, _, vs in named if n == "trunk")
    ax = sum(P[v][0] for v in tv) / len(tv); az = sum(P[v][2] for v in tv) / len(tv)
    y0 = min(p[1] for p in P); y1 = max(p[1] for p in P); s = 1 / (y1 - y0)
    Q = [((x - ax) * s, (y - y0) * s - 0.5, (z - az) * s) for x, y, z in P]
    small = tex.resize((64, 64), Image.LANCZOS); png = io.BytesIO(); small.save(png, "PNG", optimize=True)
    blob = bytearray(); views, accs, meshes, nodes = [], [], [], []
    def put(data, target=None):
        while len(blob) % 4: blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), **({"target": target} if target else {})})
        blob.extend(data); return len(views) - 1
    def acc(rows, fmt, typ, comp, target, mm=False):
        data = b"".join(struct.pack("<" + fmt, *r) for r in rows)
        a = {"bufferView": put(data, target), "componentType": comp, "count": len(rows), "type": typ}
        if mm: a["min"] = [min(r[i] for r in rows) for i in range(3)]; a["max"] = [max(r[i] for r in rows) for i in range(3)]
        accs.append(a); return len(accs) - 1
    for name, tris, vs in named:
        re = {v: i for i, v in enumerate(vs)}
        ind = [(re[idx[t + j]],) for t in tris for j in range(3)]
        prim = {"attributes": {"POSITION": acc([Q[v] for v in vs], "fff", "VEC3", 5126, 34962, True),
                               "NORMAL": acc([N[v] for v in vs], "fff", "VEC3", 5126, 34962),
                               "TEXCOORD_0": acc([uv[v] for v in vs], "ff", "VEC2", 5126, 34962)},
                "indices": acc(ind, "H", "SCALAR", 5123, 34963), "material": 0}
        meshes.append({"name": name, "primitives": [prim]}); nodes.append({"name": name, "mesh": len(meshes) - 1})
    img = put(png.getvalue())
    nodes.append({"name": "tree", "children": list(range(len(named)))})
    gl = {"asset": {"version": "2.0", "generator": "build_tree_glb.py",
                    "copyright": "Christmas tree by CHL (sketchfab.com/chl_), CC BY 4.0"},
          "scene": 0, "scenes": [{"nodes": [len(nodes) - 1]}], "nodes": nodes, "meshes": meshes,
          "materials": [{"name": "tree", "doubleSided": True, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": 1}}],
          "textures": [{"sampler": 0, "source": 0}], "images": [{"bufferView": img, "mimeType": "image/png"}],
          "samplers": [{"magFilter": 9728, "minFilter": 9728, "wrapS": 33071, "wrapT": 33071}],
          "accessors": accs, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    while len(blob) % 4: blob.append(0)
    gl["buffers"][0]["byteLength"] = len(blob)
    js = json.dumps(gl, separators=(",", ":")).encode(); js += b" " * (-len(js) % 4)
    with open(out, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
        f.write(struct.pack("<II", len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942)); f.write(blob)
    for name, tris, _ in named: print(name, len(tris), end="; ")
    print("\n->", out, os.path.getsize(out), "bytes")

if __name__ == "__main__" and len(sys.argv) > 2:
    build(sys.argv[1], sys.argv[2]); sys.exit()
if __name__ == "__main__":
    d = sys.argv[1]
    g, pos, nor, uv, idx = load(d)
    m = world(g); P = [xf(m, p) for p in pos]
    tex = Image.open(os.path.join(d, g["images"][0]["uri"])).convert("RGB"); TW, TH = tex.size
    for k, tris in enumerate(sorted(parts(P, idx), key=len, reverse=True)):
        vs = {idx[t + j] for t in tris for j in range(3)}
        us = [uv[v] for v in vs]; cu = sum(u for u, _ in us) / len(us); cv = sum(v for _, v in us) / len(us)
        cols = [tex.getpixel((min(TW - 1, int(u * TW)), min(TH - 1, int(v * TH)))) for u, v in us]
        col = tuple(sum(c[i] for c in cols) // len(cols) for i in range(3))
        c = [sum(P[v][i] for v in vs) / len(vs) for i in range(3)]
        print(k, len(tris), "uv %.2f %.2f" % (cu, cv), "rgb", col, "at %.2f %.2f %.2f" % tuple(c))
