"""Merakit enam pelari premium RUNIVERSE: wajah dan tubuh dasar dari avatar VRoid CC0,
sedangkan rambut, pakaian, sepatu, dan aksesori dibuat di sini dari nol.

Pemakaian: python3 build_premium.py <folder vrm-samples> - <folder keluaran> [nama ...]
Butuh: numpy, Pillow, scipy
"""
import colorsys, io, math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_heroes as B
from build_heroes import BONES, PARENT, Writer, chibi, load_glb, quantize, reader, skeleton_nodes

VRM, OUT = B.VRM, B.OUT
AW, AH = 1024, 1792
rgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))
mix = lambda a, b, t: tuple(int(x + (y - x) * t) for x, y in zip(a, b))
ease = lambda t: t * t * (3 - 2 * t)
unit = lambda v: v / np.linalg.norm(v, axis=-1, keepdims=True).clip(1e-9)


class Atlas:
    """Satu gambar 1024 piksel untuk seluruh pelari. Sel kain dicatat supaya kostum bisa mengganti warnanya."""
    def __init__(self): self.im = Image.new('RGBA', (AW, AH), (0, 0, 0, 255)); self.x = self.y = self.row = 0; self.cloth = []; self.sw = {}
    def cell(self, w, h):
        if self.x + w > AW: self.x = 0; self.y += self.row; self.row = 0
        at = (self.x, self.y); self.x += w; self.row = max(self.row, h); assert self.y + self.row <= AH, 'atlas penuh'; return at
    def paste(self, pic, pad=4, cloth=False):
        w, h = pic.size; x, y = self.cell(w + pad * 2, h + pad * 2); a = np.pad(np.asarray(pic.convert('RGBA')), ((pad, pad), (pad, pad), (0, 0)), 'edge'); self.im.paste(Image.fromarray(a), (x, y))
        if cloth: self.cloth.append([x, y, w + pad * 2, h + pad * 2])
        return x + pad, y + pad, w, h
    def swatch(self, color, dark=None, cloth=True):
        """Petak gradasi vertikal: v=0 terang, v=1 lebih gelap."""
        key = (color, dark, cloth)
        if key not in self.sw:
            a, b = rgb(color), rgb(dark) if dark else mix(rgb(color), (70, 60, 120), .2)
            im = Image.new('RGB', (8, 56)); [im.paste(mix(a, b, ease(i / 55)), (0, i, 8, i + 1)) for i in range(56)]
            self.sw[key] = self.paste(im, 4, cloth)
        return self.sw[key]


class Model:
    def __init__(self, base, tall, mood, iris, hair, lift=.05, lashes=None):
        self.at = Atlas(); self.P, self.U, self.W, self.I = [], [], [], []; self.n = 0; self.N = []; self.hair_color = hair
        self.load(base, tall, mood, iris, hair, lift)

    # ---- tubuh dasar ----
    def load(self, name, tall, mood, iris, hair, lift):
        g, blob = load_glb(f'{VRM}/vroid/beta/{name}.vrm'); read = reader(g, blob); assert g['extensions']['VRM']['meta']['licenseName'] == 'CC0'
        N = g['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; flip = np.array([-1, 1, -1.])
        def world(i):
            p = np.zeros(3)
            while i is not None: p = p + np.array(N[i].get('translation', [0, 0, 0])); i = par.get(i)
            return p
        human = {x['bone']: x['node'] for x in g['extensions']['VRM']['humanoid']['humanBones']}; node2bone = {human[b]: b for b in BONES if b in human}
        def owner(i):
            while i is not None and i not in node2bone: i = par.get(i)
            return BONES.index(node2bone.get(i, 'hips'))
        old = {b: world(human[b]) * flip for b in BONES}; new = {}
        for b in BONES: p = PARENT.get(b); new[b] = new[p] + chibi(p) * (old[b] - old[p]) if p else old[b].copy()
        O = np.array([old[b] for b in BONES]); W = np.array([new[b] for b in BONES]); S = np.array([chibi(b) for b in BONES])
        parts = {}
        for i, nd in enumerate(N):
            if 'mesh' not in nd: continue
            joints = np.array([owner(j) for j in g['skins'][nd['skin']]['joints']])
            for pr in g['meshes'][nd['mesh']]['primitives']:
                mat = g['materials'][pr['material']]['name']
                if 'EyeExtra' in mat or 'Hair' in mat or 'Tops' in mat or 'Bottoms' in mat or 'Shoes' in mat or 'Accessory' in mat: continue
                idx = read(pr['indices']).ravel().astype('i8'); keep, inv = np.unique(idx, return_inverse=True); at = pr['attributes']
                v = read(at['POSITION'])[keep].astype(float); n = read(at['NORMAL'])[keep] * flip
                names = [t.split('Fcl_')[-1] for t in (pr.get('extras') or g['meshes'][nd['mesh']].get('extras') or {}).get('targetNames', [])]
                for k, power in mood.items():
                    if k in names: v += read(pr['targets'][names.index(k)]['POSITION'])[keep] * power
                v = v * flip; uv = read(at['TEXCOORD_0'])[keep].astype(float); jo = joints[read(at['JOINTS_0'])[keep].astype(int)]; w = read(at['WEIGHTS_0'])[keep].astype(float); w /= w.sum(1, keepdims=True).clip(1e-6)
                full = np.zeros((len(v), len(BONES))); np.add.at(full, (np.arange(len(v))[:, None], jo), w)
                q = np.einsum('vb,vbk->vk', full, W[None] + S[None] * (v[:, None] - O[None])); nn = unit(n / np.einsum('vb,bk->vk', full, S))
                parts.setdefault((mat, pr['material']), []).append((q, nn, uv, inv, full))
        allp = np.concatenate([x[0] for v in parts.values() for x in v]); low, high = allp[:, 1].min(), allp[:, 1].max(); k = (tall - .1) / (high - low); up = np.array([0, lift - low * k, 0])
        fix = lambda p: p * k + up
        self.bone = {b: fix(p) for b, p in new.items()}
        # mata sedikit dibesarkan, semua bagian wajah ikut bergeser bersama
        iris_v = fix(np.concatenate([x[0] for (mat, _), v in parts.items() if 'Iris' in mat for x in v])); eyes = [iris_v[iris_v[:, 0] * q > 0].mean(0) for q in (-1, 1)]
        def widen(q):
            q = q.copy()
            for e in eyes:
                d = q - e; f = np.exp(-(d[:, 0] / .085) ** 2 - (d[:, 1] / .085) ** 2 - ((d[:, 2]) / .12) ** 2); q[:, 0] += d[:, 0] * .06 * f; q[:, 1] += d[:, 1] * .24 * f
            return q
        body = []
        for (mat, mi), prims in parts.items():
            m = g['materials'][mi]; im = g['images'][g['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]; vw = g['bufferViews'][im['bufferView']]
            pic = Image.open(io.BytesIO(blob[vw.get('byteOffset', 0):vw.get('byteOffset', 0) + vw['byteLength']])).convert('RGBA')
            s = 504 if '_Face_' in mat else 248 if any(x in mat for x in ('Body', 'Iris')) else 120
            a = np.asarray(pic.resize((s, s), Image.LANCZOS)).astype(float) * np.array(m['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]))
            if 'Iris' in mat: a = np.asarray(eyeball(s, rgb(iris))).astype(float)
            if 'Brow' in mat: a[..., :3] = np.array(mix(rgb(hair), (50, 30, 60), .35))
            if m.get('alphaMode', 'OPAQUE') == 'OPAQUE': a[..., 3] = 255
            cx, cy, cw, ch = self.at.paste(Image.fromarray(a.clip(0, 255).astype('u1')))
            for q, nn, uv, inv, full in prims:
                q = fix(q); q = q if 'Body' in mat else widen(q); f = np.where((uv >= 0) & (uv <= 1), uv, uv % 1); t = np.stack([cx + f[:, 0] * cw, cy + f[:, 1] * ch], 1)
                if 'Body' in mat: body.append((q, nn, t, inv, full))
                else: self.put(q, inv.reshape(-1, 3), t, full, nn)
        # bagian depan badan diratakan supaya kain jatuh polos
        zone = lambda q, f: (sum(f[:, BONES.index(b)] for b in ('spine', 'chest', 'upperChest')) > .5) & (q[:, 2] > .07)
        for q, nn, t, inv, full in body: z = zone(q, full); q[z, 2] = .07 + (q[z, 2] - .07) * .3; nn[z] = unit(nn[z] * [1, .15, 1])
        # satukan tubuh dan las titik kembar supaya kain bisa dibentuk tanpa celah
        base = 0; V, NN, T, I, F = [], [], [], [], []
        for q, nn, t, inv, full in body: V.append(q); NN.append(nn); T.append(t); I.append(inv.reshape(-1, 3) + base); F.append(full); base += len(q)
        self.bv, self.bn, self.bt, self.bi, self.bw = map(np.concatenate, (V, NN, T, I, F))
        _, first, back = np.unique((self.bv * 4000).round().astype(int), axis=0, return_index=True, return_inverse=True); back = back.ravel()
        self.wv, self.ww, self.wi = self.bv[first], self.bw[first], back[self.bi]; n = np.zeros_like(self.wv); np.add.at(n, back, self.bn); self.wn = unit(n); self.back = back
        head = self.bone['head']; scalp = self.wv[(self.ww[:, BONES.index('head')] > .9)]; face = np.concatenate(self.P)
        self.top = max(scalp[:, 1].max(), face[:, 1].max()); self.chin = face[:, 1].min()
        ears = np.abs(face[:, 0]).max(); self.C = np.array([0, (self.top * .56 + self.chin * .44), (face[:, 2].max() + scalp[:, 2].min()) / 2 - .01]); self.R = np.array([ears * .93, self.top - self.C[1], (face[:, 2].max() - scalp[:, 2].min()) / 2 + .0]); self.hide = np.zeros(len(self.wv), bool)
        print(name, 'tinggi', round(self.top, 3), 'dagu', round(self.chin, 3), 'kepala', self.C.round(3), self.R.round(3), {b: self.bone[b].round(3).tolist() for b in ('hips', 'upperChest', 'neck', 'leftUpperArm', 'leftHand', 'leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'leftToes')})

    # ---- dasar penambahan ----
    def put(self, v, tri, uv, w, n=None):
        tri = np.asarray(tri).reshape(-1, 3)
        if n is None: n = normals(v, tri)
        self.P.append(np.asarray(v, float)); self.N.append(n); self.U.append(np.asarray(uv, float)); self.W.append(w); self.I.append(tri + self.n); self.n += len(v)
    def rigid(self, v, **share): w = np.zeros((len(v), len(BONES))); [w.__setitem__((slice(None), BONES.index(b)), k) for b, k in share.items()]; return w
    def solid(self, shape, color, pos, scale=1, rot=(0, 0, 0), bone='head', dark=None, cloth=True):
        v, tri = shape; s = np.broadcast_to(np.asarray(scale, float), 3); p = (v * s) @ spin(*rot).T + np.asarray(pos, float)
        cx, cy, cw, ch = self.at.swatch(color, dark, cloth); y = v[:, 1]; t = (y.max() - y) / max(1e-6, np.ptp(y)); uv = np.stack([np.full(len(v), cx + cw / 2), cy + 1 + t * (ch - 2)], 1)
        self.put(p, tri, uv, self.rigid(p, **(bone if isinstance(bone, dict) else {bone: 1})))
        return p
    def b(self, name): return self.bone[name].copy()

    # ---- kain ----
    def skin(self):
        """Kulit yang tidak tertutup kain."""
        keep = ~self.hide[self.wi].all(1); self.put(self.bv, self.bi[keep], self.bt, self.bw, self.bn)
    def shell(self, mask, offset, uv, smooth=4, rim=.012, hide=True, cover=None):
        """Kain dari permukaan tubuh: digeser sepanjang normal, dihaluskan, lalu diberi tebal di tepinya."""
        tri = self.wi[mask[self.wi].all(1)]; used, inv = np.unique(tri, return_inverse=True); tri = inv.reshape(-1, 3); base = self.wv[used]; n = self.wn[used]; w = self.ww[used]
        off = offset(base) if callable(offset) else np.full(len(base), offset); v = base + n * off[:, None]
        ring = neighbours(tri, len(v)); edge = border(tri)
        for _ in range(smooth): v = v + (ring @ v - v) * .5
        d = ((v - base) * n).sum(1); v += n * np.maximum(0, off * .75 - d)[:, None]
        if hide: self.hide[used] = True
        if edge is not None:
            lone = np.unique(edge)
            if hide: self.hide[used[lone]] = False
        t, vid = uv(v, tri)
        nn = normals(v, tri); self.put(v[vid], np.arange(len(vid)).reshape(-1, 3) if len(vid) == tri.size else None, t, w[vid], nn[vid])
        if rim and edge is not None:  # lipatan tepi ke arah badan
            inner = base + n * .002; m = len(v); ev = np.concatenate([v, inner]); et = np.concatenate([np.stack([edge[:, 1], edge[:, 0], edge[:, 0] + m], 1), np.stack([edge[:, 1], edge[:, 0] + m, edge[:, 1] + m], 1)]); look = np.zeros((len(v), 2)); look[tri.ravel()] = t[np.arange(tri.size)] if len(vid) == tri.size else 0
            self.put(ev, et, np.concatenate([look, look]), np.concatenate([w, w]))
        return v
    # ---- rambut ----
    def on_head(self, az, el, out=1.0):
        """Titik di permukaan kepala. az 0 = depan, positif ke kiri pelari; el 90 = ubun-ubun."""
        a, e = math.radians(az), math.radians(el); return self.C + self.R * out * np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)])
    def lock(self, path, width, thick=.42, color=None, tip=.03, bulge=.35, bone='head', cloth=False, mapping=(0, 1)):
        """Satu helai tebal mengikuti path; lebar mengembang lalu meruncing."""
        path = np.asarray(path, float); n = len(path); d = unit(np.gradient(path, axis=0)); out = unit(path - self.C * np.array([1, 1, 1])); side = unit(np.cross(d, out)); up = unit(np.cross(side, d)); k = 6; v, uv, tri = [], [], []
        cx, cy, cw, ch = self.at.swatch(*(color or (self.hair_color, self.hair_dark)), cloth)
        for i in range(n):
            t = i / (n - 1); r = width * (1 - (1 - tip) * max(0, (t - bulge) / (1 - bulge)) ** 1.5) * (.62 + .38 * min(1, t / max(.01, bulge)))
            for j in range(k): a = j / k * math.tau; h = math.sin(a); v.append(path[i] + side[i] * math.cos(a) * r + up[i] * h * r * thick * (1 if h > 0 else .5)); uv.append([cx + cw / 2, cy + 1 + (mapping[0] + (mapping[1] - mapping[0]) * (t * .8 + (1 - h) * .1)) * (ch - 2)])
        for i in range(n - 1):
            for j in range(k): a, b = i * k + j, i * k + (j + 1) % k; tri += [[a, b, a + k], [b, b + k, a + k]]
        v.append(path[-1] + d[-1] * width * .3); uv.append(uv[-1]); e = len(v) - 1; tri += [[(n - 1) * k + j, (n - 1) * k + (j + 1) % k, e] for j in range(k)]
        v = np.array(v); self.put(v, orient(v, tri, path, k), uv, self.rigid(v, **(bone if isinstance(bone, dict) else {bone: 1})))
    def drape(self, az, el0, el1, width, out=(1.06, 1.12), az1=None, fall=0, flare=0, wave=0, steps=8, **kw):
        """Helai yang menyusuri kepala dari el0 ke el1, lalu jatuh sepanjang fall."""
        az1 = az if az1 is None else az1; p = [self.on_head(az + (az1 - az) * ease(t), el0 + (el1 - el0) * t, out[0] + (out[1] - out[0]) * math.sin(t * math.pi * .6)) for t in np.linspace(0, 1, steps)]
        if fall:
            last = p[-1]; a = math.radians(az1); dirv = np.array([math.sin(a), 0, math.cos(a)])
            for t in np.linspace(0, 1, 9)[1:]: p.append(last + np.array([0, -fall * t, 0]) + dirv * flare * t ** 1.4 + np.array([math.cos(a), 0, -math.sin(a)]) * wave * math.sin(t * 5.2))
        self.lock(p, width, **kw)
    def spike(self, az, el, length, width, lean=(0, 0, 0), curl=.25, **kw):
        """Jabrik: keluar dari kepala searah normal lalu melengkung."""
        root = self.on_head(az, el, .9); d = unit(self.on_head(az, el) - self.C) * .8 + np.array(lean); d = unit(d); bend = np.array([0, -1, 0]) * curl
        self.lock([root + d * length * t + bend * length * t * t for t in np.linspace(0, 1, 7)], width, **kw)
    def cap(self, hairline=22, back=-34, out=1.05, color=None):
        """Tempurung rambut: menutup kepala selain wajah."""
        v, uv, tri, cols, rows = [], [], [], 40, 14; cx, cy, cw, ch = self.at.swatch(*(color or (self.hair_color, self.hair_dark)), False)
        for i in range(rows + 1):
            for j in range(cols + 1):
                az = j / cols * 360 - 180; low = back + (hairline - back) * ease(min(1, max(0, (105 - abs(az)) / 45))); el = 90 + (low - 90) * i / rows; v.append(self.on_head(az, el, out)); uv.append([cx + cw / 2, cy + 2 + i / rows * (ch - 4) * .8])
        for i in range(rows):
            for j in range(cols): a = i * (cols + 1) + j; tri += [[a, a + cols + 1, a + 1], [a + 1, a + cols + 1, a + cols + 2]]
        v = np.array(v); self.put(v, tri, uv, self.rigid(v, head=1), unit((v - self.C) / self.R ** 2))

    def save(self, hid):
        P = np.concatenate(self.P); N = np.concatenate(self.N); UV = np.concatenate(self.U) / [AW, 1]; W = np.concatenate(self.W); I = np.concatenate([np.asarray(i).reshape(-1, 3) for i in self.I]); H = self.at.y + self.at.row; H += -H % 64; im = self.at.im.crop((0, 0, AW, H)); UV[:, 1] /= H
        I = I.ravel(); key = np.concatenate([(P[I] * 8000).round(), (unit(N[I]) * 24).round(), (UV[I] * 4000).round()], 1).astype('i4'); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); src = I[first]; I = inv.ravel(); P, N, UV, W = P[src], N[src], UV[src], W[src]
        t = I.reshape(-1, 3); I = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])].ravel(); assert len(P) < 65536, len(P)
        top = np.argsort(-W, 1)[:, :4]; tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True); w = Writer(); buf = io.BytesIO(); im.save(buf, 'WEBP', quality=86, method=6)
        ibm = np.tile(np.eye(4, dtype='f4'), (len(BONES), 1, 1)); ibm[:, 3, :3] = [-self.bone[b] for b in BONES]
        prim = {'attributes': {'POSITION': w.add(P.astype('f4'), 'VEC3', 34962), 'NORMAL': w.add(np.pad((unit(N) * 127).round().astype('i1'), ((0, 0), (0, 1))), 'VEC4', 34962, True), 'TEXCOORD_0': w.add((UV.clip(0, 1) * 65535).round().astype('u2'), 'VEC2', 34962, True), 'JOINTS_0': w.add(top.astype('u1'), 'VEC4', 34962), 'WEIGHTS_0': w.add(quantize(tw), 'VEC4', 34962, True)}, 'indices': w.add(I.astype('u2')[:, None], 'SCALAR', 34963), 'material': 0}
        nodes = skeleton_nodes(self.bone); nodes.append({'name': 'Runner', 'mesh': 0, 'skin': 0})
        w.save(f'{OUT}/{hid}.glb', {'scene': 0, 'scenes': [{'nodes': [0, len(BONES)]}], 'nodes': nodes, 'meshes': [{'primitives': [prim]}], 'skins': [{'joints': list(range(len(BONES))), 'inverseBindMatrices': w.add(ibm.reshape(-1, 16), 'MAT4')}],
            'materials': [{'name': 'Anime', 'alphaMode': 'MASK', 'alphaCutoff': .45, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}}],
            'textures': [{'extensions': {'EXT_texture_webp': {'source': 0}}}], 'images': [{'mimeType': 'image/webp', 'bufferView': w.view(buf.getvalue())}], 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization']})
        print('   segitiga', len(I) // 3, 'titik', len(P), 'atlas', im.size); im.save(f'/tmp/atlas_{hid}.png')
        return {'size': [AW, H], 'cloth': self.at.cloth}


# ---------- alat bantu ----------
def eyeball(s, c):
    k = 4; w = s * k; im = Image.new('RGBA', (w, w), (*mix(c, (30, 20, 50), .7), 0)); d = ImageDraw.Draw(im); dark = mix(c, (30, 18, 56), .72)
    for x in (.266, .766):
        e = lambda rx, ry, dy, f: d.ellipse([(x - rx) * w, (.5 + dy - ry) * w, (x + rx) * w, (.5 + dy + ry) * w], fill=f)
        e(.114, .258, 0, (*dark, 255)); steps = 40
        for i in range(steps): t = i / steps; e(.1 * (1 - t * .55), .24 * (1 - t * .62), .1 * t, (*mix(mix(c, dark, .45), mix(c, (255, 255, 255), .42), ease(t)), 255))
        e(.046, .105, -.02, (*mix(dark, (10, 6, 24), .5), 255)); e(.03, .03, .165, (*mix(c, (255, 255, 255), .75), 255))
    return im.resize((s, s), Image.LANCZOS)
def tone(a, color, gain=1.0):
    l = a.mean(-1, keepdims=True) / 255; l = (l / max(.05, np.percentile(l, 80))).clip(0, 1.6) * gain; c = np.array(color, float); return np.where(l < 1, c * l, c + (255 - c) * (l - 1) * .8)
def spin(rx, ry, rz):
    cx, sx, cy, sy, cz, sz = (f(a) for a in (rx, ry, rz) for f in (math.cos, math.sin)); return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
def normals(v, tri):
    tri = np.asarray(tri); f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); n = np.zeros_like(v); [np.add.at(n, tri[:, k], f) for k in range(3)]; return unit(n)
def neighbours(tri, n):
    from scipy.sparse import coo_matrix
    a = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); a = np.concatenate([a, a[:, ::-1]]); m = coo_matrix((np.ones(len(a)), (a[:, 0], a[:, 1])), (n, n)).tocsr(); m.data[:] = 1; from scipy.sparse import diags; return diags(1 / np.asarray(m.sum(1)).ravel().clip(1)) @ m
def border(tri):
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]); k = np.sort(e, 1); _, i, c = np.unique(k, axis=0, return_index=True, return_counts=True); e = e[i[c == 1]]; return e if len(e) else None
def orient(v, tri, path, k):
    tri = np.array(tri); mid = v[tri].mean(1); f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); near = path[cKDTree(path).query(mid)[1]]
    return tri[:, ::-1] if ((mid - near) * f).sum() < 0 else tri
def outward(v, tri, c=(0, 0, 0)):
    tri = np.array(tri); f = np.cross(v[tri[:, 1]] - v[tri[:, 0]], v[tri[:, 2]] - v[tri[:, 0]]); bad = ((v[tri].mean(1) - c) * f).sum(1) < 0; tri[bad] = tri[bad][:, ::-1]; return tri
def grid(rows, cols, f, wrap=True):
    v = np.array([f(i / (rows - 1), j / cols) for i in range(rows) for j in range(cols if wrap else cols + 1)]); c = cols if wrap else cols + 1; tri = []
    for i in range(rows - 1):
        for j in range(cols): a, b = i * c + j, i * c + (j + 1) % c; tri += [[a, b, a + c], [b, b + c, a + c]]
    return v, np.array(tri)
def sphere(r=10, c=16, top=1, low=-1):
    v, t = grid(r, c, lambda i, j: (lambda y: np.array([math.sqrt(max(0, 1 - y * y)) * math.sin(j * math.tau), y, math.sqrt(max(0, 1 - y * y)) * math.cos(j * math.tau)]))(math.sin(math.asin(top) + (math.asin(low) - math.asin(top)) * i))); return v, outward(v, t)
def cylinder(c=20, taper=1, bevel=.12):
    prof = [(0, .5), (taper * (1 - bevel), .5), (taper, .5 - bevel), (1, -.5 + bevel), (1 - bevel, -.5), (0, -.5)]; v, t = grid(len(prof), c, lambda i, j: (lambda p: np.array([p[0] * math.sin(j * math.tau), p[1], p[0] * math.cos(j * math.tau)]))(prof[round(i * (len(prof) - 1))])); return v, outward(v, t)
def torus(r=.25, a=28, b=10, arc=1.0):
    v, t = grid(a + 1 if arc < 1 else a + 1, b, lambda i, j: np.array([(1 + r * math.cos(j * math.tau)) * math.cos(i * math.tau * arc), (1 + r * math.cos(j * math.tau)) * math.sin(i * math.tau * arc), r * math.sin(j * math.tau)])); mid = unit(v * [1, 1, 0]); f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); m = v[t].mean(1); bad = ((m - unit(m * [1, 1, 0])) * f).sum(1) < 0; t[bad] = t[bad][:, ::-1]; return v, t
def box(p=5, n=8):
    """Balok bersudut bulat (superelips)."""
    v, t = sphere(n + 3, n * 2 + 8); k = (np.abs(v) ** p).sum(1) ** (1 / p); return v / k[:, None], t
def plate(points, depth=.25, puff=.18):
    """Bentuk datar (bintang, telapak, hati) dengan muka sedikit cembung."""
    pts = np.array(points, float); n = len(pts); c = pts.mean(0); v = [[*c, depth / 2 + puff]] + [[*p, depth / 2] for p in pts] + [[*p, -depth / 2] for p in pts] + [[*c, -depth / 2]]; t = []
    for i in range(n): j = (i + 1) % n; t += [[0, 1 + i, 1 + j], [1 + i, 1 + n + i, 1 + j], [1 + j, 1 + n + i, 1 + n + j], [2 * n + 1, 1 + n + j, 1 + n + i]]
    v = np.array(v); sharp = np.array(t); flat = v[sharp.ravel()]; return flat, outward(flat, np.arange(len(flat)).reshape(-1, 3), [*c, 0])
STAR = [(math.cos(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else .48), math.sin(math.pi / 2 + i * math.pi / 5) * (1 if i % 2 == 0 else .48)) for i in range(10)]
HEART = [(16 * math.sin(t) ** 3 / 17, (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 17) for t in np.linspace(0, math.tau, 24, False)]


def wrap(cell, axis, v0, v1, lengths=None, mirror=False):
    """UV melingkari sebuah sumbu. Gambar memuat satu putaran (muka depan di tengah) ditambah seperempat putaran ulangan."""
    cx, cy, cw, ch = cell
    def f(v, tri):
        a, b = np.array(axis[0], float), np.array(axis[1], float); d = unit(b - a); q = v - a; along = q @ d; r = q - along[:, None] * d; fz = np.array([0, 0, 1.]); fz = unit(fz - (fz @ d) * d); fx = np.cross(d, fz); ang = np.arctan2(r @ fx, r @ fz); u = (ang / math.tau + .5)[tri]; u = np.where((u.max(1, keepdims=True) - u > .5), u + 1, u); t = ((along[tri] - v0) / (v1 - v0)).clip(0, 1)
        return np.stack([cx + (u.ravel() / 1.25).clip(0, 1) * cw, cy + t.ravel() * ch], 1), tri.ravel()
    return f


def canvas(w, h, base):
    """Kanvas kain: satu putaran selebar w, sisanya ulangan."""
    return Image.new('RGB', (w, h), rgb(base))
def finish(im):
    w, h = im.size; big = Image.new('RGB', (w + w // 4, h)); big.paste(im, (0, 0)); big.paste(im.crop((0, 0, w // 4, h)), (w, 0)); return big
def star_at(d, x, y, r, fill, line=None, width=3): p = [(x + a * r, y - b * r) for a, b in STAR]; d.polygon(p, fill=fill); line and d.line(p + p[:2], fill=line, width=width, joint='curve')


# ---------- bagian busana ----------
SS = 2  # lukis dua kali lebih besar lalu kecilkan
def art(m, w, h, base, draw):
    im = Image.new('RGB', (w * SS, h * SS), rgb(base)); draw(ImageDraw.Draw(im), lambda *p: [x * SS for x in p], im); im = im.resize((w, h), Image.LANCZOS); g = np.asarray(im).astype(float)
    g *= (1.03 - .13 * np.linspace(0, 1, h) ** 2)[:, None, None]; return m.at.paste(finish(Image.fromarray(g.clip(0, 255).astype('u1'))), cloth=True)
has = lambda m, *bones: sum(m.ww[:, BONES.index(b)] for b in bones)
BODY, SIDES = ('hips', 'spine', 'chest', 'upperChest'), ('left', 'right')
sign = lambda side: 1 if side == 'left' else -1

def top(m, cell, hem, offset=.022, neck=.0, smooth=6):
    y1 = m.b('neck')[1] + neck; sx = m.b('leftUpperArm')[0] + .012; mask = (m.wv[:, 1] > hem) & (m.wv[:, 1] < y1) & (np.abs(m.wv[:, 0]) < sx + .03) & (has(m, *BODY, 'leftShoulder', 'rightShoulder', 'neck', 'leftUpperArm', 'rightUpperArm') > .5)
    return m.shell(mask, offset, wrap(cell, ((0, hem, .015), (0, y1, .015)), y1 - hem, 0), smooth)
def sleeves(m, cell, end=.97, offset=.022, smooth=5, sides=SIDES, start=-.035):
    for s in sides:
        a, b = m.b(s + 'UpperArm'), m.b(s + 'Hand'); L = np.linalg.norm(b - a); along = (m.wv - a) @ ((b - a) / L); mask = (along > start) & (along < L * end) & (has(m, s + 'Shoulder', s + 'UpperArm', s + 'LowerArm', s + 'Hand') > .35)
        m.shell(mask, (lambda v, a=a, b=b, L=L: offset(((v - a) @ ((b - a) / L) / L).clip(0, 1))) if callable(offset) else offset, wrap(cell, (a, b), 0, L * end), smooth)
def legs(m, cell, end, offset=.02, start=None, smooth=5, hide=True):
    for s in SIDES:
        a, b = m.b(s + 'UpperLeg'), m.b(s + 'Foot'); y0 = start if start is not None else a[1] + .03; mask = (m.wv[:, 1] < y0) & (m.wv[:, 1] > end) & (has(m, s + 'UpperLeg', s + 'LowerLeg', s + 'Foot') > .45) & (m.wv[:, 0] * sign(s) > -.012)
        L = y0 - end; m.shell(mask, (lambda v: offset(((y0 - v[:, 1]) / L).clip(0, 1))) if callable(offset) else offset, wrap(cell, (np.array([a[0] * .9, y0, 0]), np.array([b[0] * 1.1, end, -.01])), 0, L), smooth, hide=hide)
def hips(m, cell, waist, low, offset=.022): mask = (m.wv[:, 1] < waist) & (m.wv[:, 1] > low) & (has(m, 'hips', 'spine', 'leftUpperLeg', 'rightUpperLeg') > .5); m.shell(mask, offset, wrap(cell, ((0, low, .01), (0, waist, .01)), waist - low, 0), 5)
def ring(m, color, y, rx, rz, h=.03, thick=.014, z=.01, bone='hips', dark=None):
    v, t = grid(40, 8, lambda i, j: (lambda a, b: np.array([(rx + thick * math.cos(b)) * math.sin(a), y + h / 2 * np.sign(math.sin(b)) * abs(math.sin(b)) ** .6, z + (rz + thick * math.cos(b)) * math.cos(a)]))(i * math.tau * 40 / 39 * 39 / 40 if False else i * math.tau, j * math.tau)); t = outward(v, t); mid = v[t].mean(1); d = mid - np.array([0, y, z]); r = np.stack([d[:, 0] / rx, d[:, 2] / rz], 1); r = unit(r); c = np.stack([r[:, 0] * rx, np.full(len(r), 0), r[:, 1] * rz], 1) + [0, y, z]; f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); bad = ((mid - c) * f).sum(1) < 0; t[bad] = t[bad][:, ::-1]
    cx, cy, cw, ch = m.at.swatch(color, dark); uv = np.stack([np.full(len(v), cx + cw / 2), cy + 8 + (y + h / 2 - v[:, 1]) / max(h, 1e-6) * (ch - 20)], 1); m.put(v, t, uv, m.rigid(v, **(bone if isinstance(bone, dict) else {bone: 1})))
def skirt(m, cell, waist, hem, r0=.15, r1=.27, pleats=14, depth=.018, double=True, phase=0):
    rows, cols = 8, pleats * 6
    def f(i, j):
        a = j * math.tau; r = r0 + (r1 - r0) * i ** .8 + depth * i * math.cos(j * math.tau * pleats + phase); return np.array([math.sin(a) * r, waist + (hem - waist) * i, .01 + math.cos(a) * r * (.84 + .1 * i)])
    v, t = grid(rows, cols, f, wrap=False); t = outward(v, t, [0, (waist + hem) / 2, 0]); w = np.zeros((len(v), len(BONES))); k = (waist - v[:, 1]) / (waist - hem); side = (v[:, 0] / r1 * 1.6).clip(-1, 1); w[:, 0] = 1 - .5 * k; w[:, BONES.index('leftUpperLeg')] = .25 * k * (1 + side); w[:, BONES.index('rightUpperLeg')] = .25 * k * (1 - side)
    cx, cy, cw, ch = cell; j = np.tile(np.arange(cols + 1) / cols, rows); uv = np.stack([cx + ((j + .5) % 1.0001) / 1.25 * cw, cy + k.clip(0, 1) * ch], 1); uv[:, 0] = cx + np.where(j <= .5, j + .5, j - .5) / 1.25 * cw
    u3 = uv[t]; wide = np.ptp(u3[:, :, 0], axis=1) > cw * .4; v3, w3 = v[t].reshape(-1, 3), w[t].reshape(-1, len(BONES)); u3[wide, :, 0] = np.where(u3[wide, :, 0] < cx + cw * .4, u3[wide, :, 0] + cw / 1.25, u3[wide, :, 0]); m.put(v3, np.arange(len(v3)).reshape(-1, 3), u3.reshape(-1, 2), w3, normals(v, t)[t].reshape(-1, 3))
def collar(m, color, h=.06, rx=.085, rz=.085, flare=.025, gap=.16, y=None, z=-.004, dark=None, lean=.0):
    y0 = (m.b('neck')[1] - .02) if y is None else y; cols = 30; span = math.tau * (1 - gap); v = []; n = cols + 1
    for r, yy, k in ((0, 0, 0), (1, h, 1), (1, h + .006, 1.06), (0, 0, .18)):
        for j in range(n): a = math.pi + (j / cols - .5) * span; e = rx + flare * k + .012 * (1 - r) * 0; v.append([math.sin(a) * e, y0 + yy + lean * math.cos(a) * r, z + math.cos(a) * (rz + flare * k)])
    v = np.array(v); t = []
    for r in range(3):
        for j in range(cols): a = r * n + j; t += [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]
    cx, cy, cw, ch = m.at.swatch(color, dark); uv = np.stack([np.full(len(v), cx + cw / 2), cy + ch * .7 - (v[:, 1] - y0) / h * ch * .5], 1); m.put(v, t, uv, m.rigid(v, upperChest=.7, neck=.3))
def shoes(m, upper, accent, sole='#ffffff', lace='#ffffff', lining=None, high=.245, emblem=None, emblem_color='#ffd24a', size=1.0, tongue=None):
    """Sepatu tebal: sol, ujung bulat, tumit, lidah, tali, dan lambang."""
    m.hide |= m.wv[:, 1] < .19; B8, B4 = box(4, 5), box(6, 2)
    for s in SIDES:
        g = sign(s); x = (m.b(s + 'Foot')[0] * g + .018) * g; b = s + 'Foot'; A = lambda shape, c, p, k, r=(0, 0, 0), **q: m.solid(shape, c, (x + p[0] * g * size, p[1], p[2] * size + .005), np.array(k) * size, (r[0], r[1] * g, r[2] * g), b, **q)
        A(B4, sole, (0, .034, .028), (.088, .034, .196), dark='#c9cbe0'); A(B4, accent, (0, .05, .03), (.0895, .009, .1975))
        A(B8, upper, (0, .1, .112), (.078, .062, .105)); A(B8, sole, (0, .083, .175), (.07, .04, .05), dark='#d3d5e8'); A(B8, upper, (0, .145, -.055), (.07, .105, .092)); A(B8, accent, (0, .12, -.12), (.05, .07, .035))
        A(B8, tongue or lace, (0, .19, .035), (.044, .085, .03), (-.5, 0, 0)); ringy = torus(.28, 18, 6); A(ringy, lining or accent, (0, high, -.045), (.064, .07, .06), (math.pi / 2 - .15, 0, 0))
        for i in range(4): A(B4, lace, (0, .152 + i * .024, .098 - i * .021), (.05, .0075, .012), (-.5, 0, .12 * (-1) ** i))
        for q in (-1, 1): A(B4, accent, (q * .073, .115, .03), (.008, .016, .07), (0, 0, 0)); A(B4, accent, (q * .07, .15, -.02), (.008, .013, .045), (.7, 0, 0))
        if emblem: A(emblem, emblem_color, (0, .245, .012), (.026, .026, .03), (-.5, 0, 0))
def headphones(m, color, accent, pos='head', tilt=0):
    if pos == 'head':
        m.solid(torus(.085, 36, 8, .5), color, m.C + [0, .03, -.01], (m.R[0] * 1.17, m.R[1] * 1.13, .24), (0, 0, 0)); ends = [(m.C + [q * m.R[0] * 1.18, -.01, .0], q, 1.0, 'head') for q in (-1, 1)]
    else:
        y = m.b('neck')[1] - .02; m.solid(torus(.11, 32, 8), color, (0, y, .004), (.142, .138, .15), (math.pi / 2 + .1, 0, 0) if False else (math.pi / 2, 0, 0), 'upperChest'); ends = [((q * .082, y - .012, .142), q, .7, 'upperChest') for q in (-1, 1)]
    for p, q, k, bone in ends:
        r = (0, 0, math.pi / 2) if bone == 'head' else (0, q * .75, math.pi / 2); d = np.array([q, 0, 0]) if bone == 'head' else np.array([q * .7, 0, .7]); m.solid(cylinder(24), '#3a3550', p, (.078 * k, .06 * k, .078 * k), r, bone); m.solid(cylinder(24), color, np.array(p) + d * .03 * k, (.066 * k, .045 * k, .066 * k), r, bone); m.solid(cylinder(20), accent, np.array(p) + d * .052 * k, (.042 * k, .02 * k, .042 * k), r, bone)
def hood_down(m, color, dark=None, s=1.0): y = m.b('neck')[1]; m.solid(sphere(), color, (0, y - .012, -.088), (.15 * s, .068 * s, .078 * s), (.35, 0, 0), 'upperChest', dark); m.solid(torus(.3, 26, 8, .5), color, (0, y + .012, -.03), (.115 * s, .125 * s, .11), (-math.pi / 2 - .12, 0, 0), 'upperChest', dark)
def strings(m, color, x=.035, y=None, z=.145, n=.1):
    y = y or m.b('upperChest')[1] + .05
    for q in (-1, 1): m.solid(cylinder(8), color, (q * x, y - n / 2, z), (.006, n, .006), (.04, 0, q * .05), 'upperChest'); m.solid(sphere(6, 8), '#ffd24a', (q * x * 1.1, y - n, z + .002), .011, bone='upperChest')

def bangs(m, spec, el=66, **kw):
    for az, low, width, shift in spec: m.drape(az * .55, el, low - 9, width * 1.06, (1.07, 1.13), az, **{'steps': 9, 'tip': .04, 'bulge': .45} | kw) if not shift else m.drape(az * .55, el, low - 9, width * 1.06, (1.07, 1.13), az + shift, **{'steps': 9, 'tip': .04, 'bulge': .45} | kw)


# ---------- enam pelari ----------
def evan():
    m = Model('HairSample_Male', 1.74, {'MTH_Fun': 1, 'BRW_Fun': .6}, '#c98a2e', '#8d583a'); m.hair_dark = '#50301f'; W, BL, NV, BK, YL = '#f7f8fc', '#2f6fe0', '#1f3f96', '#2b2c38', '#ffc93a'
    def t(d, p, im):
        d.rectangle(p(150, 0, 250, 300), fill=rgb('#e3e9f5')); star_at(d, *p(200, 118), 44 * SS, rgb(BL), rgb(YL), 8)
        for x in (128, 246): d.rectangle(p(x, 0, x + 26, 300), fill=rgb(BL)); d.line(p(x + 13, 20, x + 13, 300), fill=rgb(W), width=5)
        d.rectangle(p(0, 0, 128, 62), fill=rgb(BL)); d.rectangle(p(272, 0, 400, 62), fill=rgb(BL)); d.rectangle(p(0, 62, 128, 70), fill=rgb(YL)); d.rectangle(p(272, 62, 400, 70), fill=rgb(YL)); d.rectangle(p(0, 262, 128, 300), fill=rgb(BL)); d.rectangle(p(272, 262, 400, 300), fill=rgb(BL)); d.line(p(128, 0, 128, 300), fill=rgb(NV), width=5); d.line(p(272, 0, 272, 300), fill=rgb(NV), width=5)
    def a(d, p, im): d.rectangle(p(0, 0, 200, 50), fill=rgb(BL)); d.rectangle(p(0, 50, 200, 57), fill=rgb(YL)); d.rectangle(p(0, 156, 200, 200), fill=rgb(BL)); d.rectangle(p(0, 148, 200, 156), fill=rgb(NV))
    def l(d, p, im): d.rectangle(p(0, 196, 200, 240), fill=rgb(W)); d.rectangle(p(0, 186, 200, 196), fill=rgb('#8e93a8')); [d.polygon(p(x, 0, x + 22, 0, x + 34, 186, x + 12, 186), fill=rgb(W)) for x in (30, 150)]
    hips(m, art(m, 200, 60, BK, lambda d, p, im: None), .945, .73, .024); legs(m, art(m, 200, 240, BK, l), .475, lambda k: .028 + .045 * k, smooth=6)
    top(m, art(m, 400, 300, W, t), .875, .03); sleeves(m, art(m, 200, 200, W, a), .94, lambda k: .026 + .018 * np.sin(k * 3)); ring(m, '#3d4155', .925, .172, .135, .034); m.solid(box(5, 6), '#d9dde8', (0, .925, .15), (.03, .02, .012), bone='hips')
    collar(m, BL, .065, .088, .086, .03, .2); hood_down(m, BL, NV, .9); strings(m, W, .068)
    for s in SIDES:  # sarung tangan tanpa jari dan kaus kaki
        h = m.b(s + 'Hand'); m.shell((has(m, s + 'Hand') > .5) & (np.abs(m.wv[:, 0]) < abs(h[0]) + .125), .006, wrap(m.at.swatch(BK), (h, h + [sign(s) * .15, 0, 0]), 0, .15), 0, 0); m.solid(torus(.22, 20, 8), BL, h + [sign(s) * .008, -.004, .0], (.044, .05, .05), (0, math.pi / 2, 0), s + 'LowerArm')
    legs(m, m.at.swatch(BK), .18, .007, .285, 2); shoes(m, BL, NV, emblem=plate(STAR), emblem_color=YL)
    y = m.b('upperChest')[1] - .035; m.solid(box(4, 8), BL, (0, y, -.165), (.115, .14, .062), bone='upperChest', dark=NV); m.solid(box(4, 7), NV, (0, y - .05, -.222), (.082, .06, .02), bone='upperChest'); m.solid(plate(STAR), YL, (0, y + .055, -.226), (.035, .035, .03), (0, math.pi, 0), 'upperChest')
    for q in (-1, 1): m.lock([[q * .095, 1.19, -.11], [q * .1, 1.245, -.02], [q * .1, 1.19, .1], [q * .105, 1.08, .145], [q * .125, .99, .1], [q * .12, .97, -.1]], .017, .5, (NV, '#14285e'), .9, .1, 'upperChest', True)
    m.cap(26); r = np.random.default_rng(4)
    bangs(m, [(-62, 4, .042, 0), (-42, 14, .046, 4), (-22, 17, .046, 8), (-4, 13, .05, 8), (14, 18, .046, 10), (32, 14, .046, 8), (50, 8, .044, 6), (68, 0, .04, 0)], 58)
    for el, n, L, w, off in ((84, 4, .2, .07, 20), (64, 9, .19, .066, 0), (42, 10, .17, .062, 18), (20, 9, .15, .058, 0), (-4, 8, .13, .05, 10)):
        for i in range(n):
            az = (i / n * 360 + off) if el > 60 else 62 + (i + .5) / n * 236
            m.spike(az, el, L * r.uniform(.85, 1.15), w, (r.uniform(-.15, .15), .28 if el > 30 else .02, -.12), .22 if el > 30 else .1)
    for az in (-82, 82): m.drape(az, 30, -14, .036, (1.05, 1.12), az + 4 * np.sign(az), .05)
    goggles(m, NV, YL, '#9fd8ff'); m.skin(); return m.save('evan')

def goggles(m, band, frame, glass, el=34):
    c = m.on_head(0, el, 1.16); y = c[1]; k = math.cos(math.radians(el)) * 1.17; m.solid(torus(.075, 40, 8), band, (0, y - .012, m.C[2] - .008), (m.R[0] * k * 1.04, m.R[2] * k * 1.0, .32), (math.pi / 2 - .12, 0, 0))
    for q in (-1, 1): p = m.on_head(q * 22, el, 1.18); d = unit(p - m.C); rx = math.pi / 2 - math.radians(el) * .62; m.solid(cylinder(26, .94), frame, p, (.077, .05, .064), (rx, 0, 0) if False else (rx, q * .33, 0), dark='#d98a1c'); m.solid(cylinder(26, .9), '#3a4a7a', p + d * .012, (.064, .05, .052), (rx, q * .33, 0)); m.solid(sphere(8, 20), glass, p + d * .03, (.056, .046, .02), (-math.radians(el) * .62, q * .33, 0), dark='#4a8fe8'); m.solid(sphere(6, 10), '#ffffff', p + d * .05 + [-.016, .014, 0], (.014, .01, .006), (0, 0, 0), dark='#ffffff')

def luna():
    m = Model('HairSample_Female', 1.68, {'MTH_Joy': .75, 'BRW_Joy': .6}, '#b45ce0', '#ff84b8'); m.hair_dark = '#d9468c'; W, PK, HP, BK = '#fbf7fc', '#ff8dbd', '#ee4f92', '#33293e'
    def t(d, p, im):
        d.rectangle(p(134, 0, 266, 200), fill=rgb(BK)); d.polygon(p(190, 78, 210, 78, 200, 96), fill=rgb(HP)); d.line(p(176, 40, 200, 86, 224, 40), fill=rgb(HP), width=6)
        for x in (112, 262): d.rectangle(p(x, 0, x + 26, 200), fill=rgb(PK))
        d.rectangle(p(0, 176, 138, 200), fill=rgb(PK)); d.rectangle(p(262, 176, 400, 200), fill=rgb(PK)); d.ellipse(p(368, 52, 400, 84), fill=rgb(HP)); d.ellipse(p(0, 52, 16, 84), fill=rgb(HP))
    def a(d, p, im): d.rectangle(p(0, 158, 200, 200), fill=rgb(PK)); d.rectangle(p(0, 148, 200, 158), fill=rgb(HP)); d.rectangle(p(0, 0, 200, 12), fill=rgb(PK)); d.polygon(p(90, 58, 110, 58, 100, 78), fill=rgb(HP))
    top(m, art(m, 400, 200, W, t), .868, .03, smooth=12); sleeves(m, art(m, 200, 200, W, a), .97, lambda k: .024 + .034 * np.sin(k * 3.0)); collar(m, PK, .055, .08, .078, .035, .24); ring(m, BK, m.b('neck')[1] + .035, .052, .052, .018, .006, -.014, 'neck'); m.solid(plate(HEART), HP, (0, m.b('neck')[1] + .018, .048), (.018, .018, .02), bone='neck')
    def s1(d, p, im): d.rectangle(p(0, 0, 400, 26), fill=rgb(PK)); d.rectangle(p(0, 128, 400, 140), fill=rgb(HP)); [d.line(p(x, 26, x, 128), fill=rgb('#ded6ea'), width=3) for x in range(0, 400, 28)]
    skirt(m, art(m, 400, 150, BK, lambda d, p, im: d.rectangle(p(0, 120, 400, 134), fill=rgb(HP))), .86, .625, .135, .252, 16, .015); skirt(m, art(m, 400, 150, W, s1), .872, .66, .14, .272, 14, .012); ring(m, HP, .865, .147, .125, .03)
    legs(m, m.at.swatch(BK), .6, .01, .8, 1); legs(m, art(m, 200, 150, W, lambda d, p, im: (d.rectangle(p(0, 4, 200, 16), fill=rgb(HP)), d.rectangle(p(0, 22, 200, 27), fill=rgb(PK)))), .17, .009, .57, 2); shoes(m, PK, HP, emblem=plate(HEART), emblem_color='#fff3b0', size=.94)
    m.cap(24); bangs(m, [(-66, -8, .04, 0), (-46, 9, .046, 2), (-26, 15, .048, 5), (-7, 12, .05, 5), (12, 15, .05, 7), (32, 12, .048, 5), (52, 2, .044, 2), (70, -12, .04, 0)], 64)
    for q in (-1, 1):
        m.drape(q * 80, 42, -24, .036, (1.06, 1.12), q * 84, .17, .03, .012); m.drape(q * 98, 38, -20, .034, (1.05, 1.1), q * 100, .06)
        for i, az in enumerate((112, 130, 150, 168)): m.drape(q * az, 60, -28, .06, (1.05, 1.05), q * az, .0)
        root = m.on_head(q * 104, 42, 1.1); r = np.random.default_rng(8)
        for i in range(9):  # kuncir panjang bergelombang
            a = i / 9 * math.tau; o = np.array([math.cos(a) * .05, 0, math.sin(a) * .06]); L = .62 + .1 * math.sin(i * 2.1); pts = []
            for t_ in np.linspace(0, 1, 13): pts.append(root + o * (.35 + 1.5 * math.sin(min(1, t_ * 1.5) * math.pi * .6)) + np.array([q * (.06 + .2 * ease(min(1, t_ * 1.7)) + .035 * math.sin(t_ * 7 + i)), .045 * math.sin(t_ * 5) - L * t_ ** 1.25, -.06 * t_ + .03 * math.sin(t_ * 6 + i * 1.7)]))
            m.lock(pts, .066 + .014 * (i % 3), .75, tip=.05, bulge=.6)
        m.solid(torus(.5, 18, 8), W, root + [q * .02, 0, 0], (.042, .042, .042), (0, math.pi / 2, 0))
        for z in (-1, 1): m.solid(sphere(8, 12), W, root + [q * .03, .035, z * .055 + .02], (.022, .036, .052), (z * .5, 0, 0)); 
    headphones(m, W, HP); m.skin(); return m.save('luna')

def raven():
    m = Model('HairSample_Male', 1.78, {'MTH_Fun': .7, 'BRW_Angry': .7, 'EYE_Angry': .35}, '#7d86c9', '#eceaf6'); m.hair_dark = '#a7a3cc'; BK, RD, W, GY = '#2a2732', '#e2312f', '#f5f2f7', '#4b4658'
    def t(d, p, im):
        d.rectangle(p(146, 0, 254, 300), fill=rgb(RD)); d.polygon(p(172, 84, 200, 130, 228, 84, 214, 92, 200, 74, 186, 92), fill=rgb(W)); d.polygon(p(200, 134, 190, 158, 210, 158), fill=rgb(W))
        for x in (140, 252): d.rectangle(p(x, 0, x + 8, 300), fill=rgb('#d8d5e4'))
        d.rectangle(p(0, 268, 140, 300), fill=rgb(RD)); d.rectangle(p(260, 268, 400, 300), fill=rgb(RD)); d.rectangle(p(0, 274, 140, 280), fill=rgb(W)); d.rectangle(p(260, 274, 400, 280), fill=rgb(W)); d.polygon(p(0, 0, 138, 0, 100, 40, 0, 40), fill=rgb(W)); d.polygon(p(400, 0, 262, 0, 300, 40, 400, 40), fill=rgb(W)); d.polygon(p(70, 180, 100, 150, 104, 160, 78, 190), fill=rgb(W)); d.polygon(p(330, 180, 300, 150, 296, 160, 322, 190), fill=rgb(W))
    def a(d, p, im): d.rectangle(p(0, 0, 200, 30), fill=rgb(W)); d.rectangle(p(0, 30, 200, 38), fill=rgb(RD)); d.rectangle(p(0, 84, 200, 104), fill=rgb(W)); d.rectangle(p(0, 110, 200, 114), fill=rgb(RD)); d.rectangle(p(0, 168, 200, 200), fill=rgb(RD)); d.rectangle(p(0, 176, 200, 182), fill=rgb(W))
    def l(d, p, im):
        r = np.random.default_rng(2)
        for c, h0, n in ((RD, 118, 9), ('#ff7a2a', 78, 9), ('#ffc23a', 42, 9)):
            pts = [0, 300]
            for i in range(n): x = i * 200 / n; pts += [x + 2, 300 - h0 * .45, x + 200 / n * .55, 300 - h0 * (1.0 if i % 2 else .68) ]
            d.polygon(p(*pts, 200, 300 - h0 * .45, 200, 300), fill=rgb(c))
        d.rectangle(p(18, 70, 78, 130), fill=rgb(GY)); d.rectangle(p(18, 70, 78, 84), fill=rgb('#5d5770')); d.rectangle(p(122, 70, 182, 130), fill=rgb(GY)); d.rectangle(p(122, 70, 182, 84), fill=rgb('#5d5770'))
    hips(m, art(m, 200, 60, BK, lambda d, p, im: None), .955, .74, .026); legs(m, art(m, 200, 300, BK, l), .225, lambda k: .032 + .05 * np.sin(k * 2.9) ** .8, smooth=7); ring(m, BK, .245, 0.001, .001, .001) if False else None
    top(m, art(m, 400, 300, BK, t), .9, .034); sleeves(m, art(m, 200, 200, BK, a), .99, lambda k: .03 + .03 * np.sin(k * 3)); collar(m, BK, .075, .092, .09, .034, .2); collar(m, RD, .07, .086, .084, .03, .22); hood_down(m, BK, '#15131c', .95); shoes(m, RD, BK, emblem=plate(STAR), emblem_color=W); headphones(m, '#3a3644', RD, 'neck')
    for q in (-1, 1): m.solid(box(5, 6), W, (q * .168, .8, .02), (.01, .11, .014), (0, 0, q * .06), 'hips'); m.solid(torus(.25, 16, 8), '#c9c6d8', (q * .17, .69, .04), (.02, .026, .02), (0, math.pi / 2, 0), 'hips')
    m.cap(26); r = np.random.default_rng(7); bangs(m, [(-66, -4, .042, 0), (-46, 8, .046, 8), (-28, 10, .046, 12), (-10, 6, .05, 12), (8, 15, .046, -8), (26, 9, .048, -6), (46, 6, .046, 2), (66, -6, .042, 0)], 62)
    for el, n, L, w, off in ((84, 5, .16, .07, 0), (62, 11, .15, .066, 10), (40, 12, .14, .06, 0), (18, 11, .13, .056, 12), (-4, 10, .12, .05, 0), (-22, 8, .1, .044, 8)):
        for i in range(n): az = (i / n * 360 + off) if el > 55 else 66 + (i + .5) / n * 228; m.spike(az, el, L * r.uniform(.85, 1.2), w, (r.uniform(-.35, .35), .12 if el > 30 else -.1, r.uniform(-.2, .1)), .5)
    for az in (-80, 80): m.drape(az, 34, -20, .038, (1.06, 1.13), az, .05)
    m.skin(); return m.save('raven')

def mira():
    m = Model('HairSample_Female', 1.7, {'MTH_Fun': .9}, '#8a5ce0', '#5a3a9e'); m.hair_dark = '#2f1d63'; W, PU, DP, GD = '#faf7fc', '#5b3fae', '#3a2678', '#f2c04e'
    def t(d, p, im):
        d.polygon(p(150, 0, 250, 0, 226, 92, 200, 112, 174, 92), fill=rgb(PU)); d.line(p(150, 0, 174, 92, 200, 112, 226, 92, 250, 0), fill=rgb(GD), width=7); d.line(p(200, 112, 200, 260), fill=rgb(GD), width=5)
        for y in (136, 168, 200): [d.ellipse(p(x - 6, y - 6, x + 6, y + 6), fill=rgb(GD)) for x in (182, 218)]
        for x in (120, 280): d.line(p(x, 30, x + (14 if x < 200 else -14), 260), fill=rgb(GD), width=5)
        d.rectangle(p(0, 0, 90, 24), fill=rgb(PU)); d.rectangle(p(310, 0, 400, 24), fill=rgb(PU)); d.rectangle(p(0, 244, 400, 260), fill=rgb(GD))
    def a(d, p, im): d.rectangle(p(0, 82, 200, 104), fill=rgb(DP)); d.line(p(0, 82, 200, 82), fill=rgb(GD), width=6); d.line(p(0, 104, 200, 104), fill=rgb(GD), width=6); d.rectangle(p(0, 182, 200, 200), fill=rgb(GD))
    top(m, art(m, 400, 260, W, t), .88, .024, smooth=12); sleeves(m, art(m, 200, 200, W, a), .99, lambda k: np.where(k < .42, .02 + .062 * np.sin((k / .42).clip(0, 1) * 3.0), .01 + .05 * np.sin(((k - .42) / .58).clip(0, 1) * 3.1) * ((k - .42) / .58).clip(0, 1)), 3)
    collar(m, W, .05, .068, .068, .03, .12); m.solid(plate([(0, .1), (1, .75), (1, -.75), (0, -.1), (-1, -.75), (-1, .75)]), DP, (0, m.b('neck')[1] - .01, .085), (.045, .026, .04), (-.2, 0, 0), 'upperChest'); m.solid(sphere(8, 12), GD, (0, m.b('neck')[1] - .01, .1), .013, bone='upperChest')
    def s1(d, p, im): d.rectangle(p(0, 128, 400, 140), fill=rgb(GD))
    def s2(d, p, im): d.rectangle(p(0, 120, 400, 128), fill=rgb(GD)); [d.line(p(x, 0, x, 120), fill=rgb('#dcd3ee'), width=4) for x in range(10, 400, 30)]; d.polygon(p(160, 0, 240, 0, 262, 150, 138, 150), fill=rgb(PU)); d.line(p(160, 0, 138, 150), fill=rgb(GD), width=7); d.line(p(240, 0, 262, 150), fill=rgb(GD), width=7)
    skirt(m, art(m, 400, 150, PU, s1), .9, .635, .125, .256, 16, .015); skirt(m, art(m, 400, 150, W, s2), .905, .675, .13, .27, 13, .016); ring(m, GD, .895, .137, .118, .022)
    legs(m, m.at.swatch(DP), .62, .01, .82, 1); legs(m, art(m, 200, 150, DP, lambda d, p, im: (d.rectangle(p(0, 2, 200, 8), fill=rgb(GD)), d.line(p(*sum(([x, 26 if (x // 20) % 2 else 14] for x in range(0, 201, 20)), [])), fill=rgb(GD), width=5))), .17, .009, .6, 2); shoes(m, DP, PU, sole='#f1ecfa', lace=W, emblem=plate(STAR), emblem_color=GD, size=.93, high=.25)
    m.cap(20); bangs(m, [(-70, -14, .044, 0), (-52, 2, .046, 0), (-34, 11, .048, 0), (-16, 13, .048, 2), (2, 11, .05, 2), (20, 13, .048, 2), (38, 10, .048, 0), (56, 0, .046, 0), (72, -16, .042, 0)], 66)
    for q in (-1, 1): m.drape(q * 82, 44, -26, .046, (1.07, 1.12), q * 82, .3, .03, .012); m.drape(q * 96, 40, -26, .05, (1.06, 1.1), q * 100, .44, .05, .016)
    for i, az in enumerate(np.linspace(112, 248, 11)): m.drape(az, 74, -26, .066, (1.07, 1.1), az, .6 + .07 * math.sin(i * 2.3), .12, .022 * math.sin(i * 1.9), 9, tip=.06, bulge=.6, bone={'head': .75, 'upperChest': .25} if False else 'head')
    for i, az in enumerate(np.linspace(122, 238, 8)): m.drape(az, 50, -22, .06, (1.02, 1.03), az, .5, .06, .02, 7, tip=.1, bulge=.6)
    p = m.on_head(52, 36, 1.2); m.solid(plate(STAR), '#fff6d0', p, (.05, .05, .05), (-.4, .85, .2), dark=GD); m.solid(plate(STAR), GD, m.on_head(64, 22, 1.19), (.026, .026, .04), (-.2, 1.0, 0)); m.skin(); return m.save('mira')

def kai():
    m = Model('HairSample_Male', 1.76, {'MTH_Fun': 1, 'BRW_Fun': .4}, '#7a86d8', '#f7d071'); m.hair_dark = '#d9973c'; BK, YL, W, GR = '#2b2a31', '#f9bb2d', '#f6f5f8', '#4a4a50'
    def t(d, p, im):
        d.rectangle(p(138, 0, 262, 300), fill=rgb(W)); d.line(p(160, 120, 186, 90, 200, 124, 216, 90, 240, 122), fill=rgb('#3a4a78'), width=13, joint='curve'); d.line(p(186, 140, 214, 140), fill=rgb(YL), width=12)
        for x in (126, 262): d.rectangle(p(x, 0, x + 12, 300), fill=rgb(BK))
        d.rectangle(p(0, 0, 126, 70), fill=rgb(W)); d.rectangle(p(274, 0, 400, 70), fill=rgb(W)); d.rectangle(p(0, 70, 126, 84), fill=rgb(BK)); d.rectangle(p(274, 70, 400, 84), fill=rgb(BK)); d.rectangle(p(0, 268, 126, 300), fill=rgb(BK)); d.rectangle(p(274, 268, 400, 300), fill=rgb(BK)); star_at(d, *p(300, 128), 15 * SS, rgb(W)); d.polygon(p(386, 120, 400, 120, 400, 170, 392, 170), fill=rgb(W))
    def a(d, p, im): d.rectangle(p(0, 0, 200, 64), fill=rgb(YL)); d.rectangle(p(0, 64, 200, 92), fill=rgb(BK)); d.rectangle(p(0, 74, 200, 80), fill=rgb(W)); d.rectangle(p(0, 160, 200, 200), fill=rgb(BK)); d.rectangle(p(0, 172, 200, 178), fill=rgb(YL))
    def l(d, p, im):
        for x in (14, 126): d.rectangle(p(x, 84, x + 60, 158), fill=rgb('#5b5b62')); d.rectangle(p(x, 84, x + 60, 100), fill=rgb('#6c6c74')); d.ellipse(p(x + 25, 102, x + 35, 112), fill=rgb(YL))
        d.line(p(100, 0, 100, 300), fill=rgb('#3c3c42'), width=5); d.rectangle(p(0, 284, 200, 300), fill=rgb(BK))
    hips(m, art(m, 200, 60, GR, lambda d, p, im: None), .955, .74, .026); legs(m, art(m, 200, 300, GR, l), .222, lambda k: .032 + .052 * np.sin(k * 2.85) ** .8, smooth=7); top(m, art(m, 400, 300, YL, t), .9, .034); sleeves(m, art(m, 200, 200, W, a), .99, lambda k: .03 + .03 * np.sin(k * 3)); collar(m, W, .07, .09, .088, .034, .2); hood_down(m, W, '#c9c6d4', 1.0); strings(m, BK, .06); shoes(m, YL, BK, emblem=plate(STAR), emblem_color=W); headphones(m, BK, YL, 'neck')
    m.lock([[.15, .88, .1], [.215, .78, .08], [.21, .7, .02], [.2, .76, -.07], [.155, .87, -.09]], .011, .8, ('#ffcf52', '#c98a1c'), .9, .1, 'hips', True)
    m.cap(18); bangs(m, [(-66, -6, .042, 0), (-48, 6, .046, 6), (-28, 11, .048, 8), (-10, 7, .05, 10), (10, 13, .048, -4), (30, 9, .048, -6), (50, 5, .046, 0), (68, -8, .042, 0)], 52)
    for q in (-1, 1): m.drape(q * 82, 34, -24, .042, (1.05, 1.13), q * 84, .04, .03); m.drape(q * 100, 30, -24, .046, (1.05, 1.12), q * 102, .03, .03)
    for i, az in enumerate(np.linspace(116, 244, 9)): m.drape(az, 30, -30, .052, (1.05, 1.12), az, .05 + .02 * (i % 2), .04)
    # kupluk rajut
    v, t_ = grid(13, 44, lambda i, j: (lambda e, k: np.array([math.sin(j * math.tau) * math.cos(e) * k, math.sin(e) * k * 1.06, math.cos(j * math.tau) * math.cos(e) * k]))(math.radians(90 - 66 * i), 1.2 + .018 * (1 if int(j * 44) % 2 else 0) * min(1, i * 2))); m.solid((v, outward(v, t_)), BK, m.C + [0, .012, -.016], m.R, (-.1, 0, 0), dark='#1a1920')
    c = m.on_head(0, 24, 1.0); k = math.cos(math.radians(25)) * 1.24; m.solid(torus(.17, 44, 10), '#3a3943', (0, c[1] + .012, m.C[2] - .018), (m.R[0] * k * .97, m.R[2] * k * .97, .2), (math.pi / 2 - .1, 0, 0), dark='#25242c'); p = m.on_head(-20, 27, 1.4); m.solid(plate(STAR), YL, p, (.036, .036, .04), (-.25, -.34, 0)); m.skin(); return m.save('kai')

def elly():
    m = Model('HairSample_Female', 1.66, {'MTH_Joy': .8, 'BRW_Joy': .7}, '#6a8cf0', '#93d8fb'); m.hair_dark = '#4f9fe0'; W, LB, BL, NV = '#fbfdff', '#a8dcfb', '#5aa6ee', '#33457f'
    def t(d, p, im):
        d.rectangle(p(130, 0, 270, 240), fill=rgb(LB)); d.polygon(p(160, 0, 240, 0, 200, 64), fill=rgb(W)); d.line(p(160, 0, 200, 64, 240, 0), fill=rgb(BL), width=6)
        for y in (104, 138, 172): d.ellipse(p(194, y, 206, y + 12), fill=rgb('#ffd76a'))
        for x in (118, 268): d.rectangle(p(x, 0, x + 14, 240), fill=rgb('#d3ebfb'))
        d.rectangle(p(0, 196, 118, 206), fill=rgb(LB)); d.rectangle(p(282, 196, 400, 206), fill=rgb(LB))
        for x in (60, 340): d.ellipse(p(x - 11, 150, x + 11, 168), fill=rgb(BL)); [d.ellipse(p(x + dx - 4, 138 + abs(dx) / 3, x + dx + 4, 147 + abs(dx) / 3), fill=rgb(BL)) for dx in (-11, 0, 11)]
    def a(d, p, im): d.rectangle(p(0, 120, 200, 132), fill=rgb(LB)); d.rectangle(p(0, 176, 200, 200), fill=rgb('#dff1fd')); [d.ellipse(p(x, 60, x + 14, 72), fill=rgb(LB)) for x in (22, 92, 162)]
    top(m, art(m, 400, 240, W, t), .84, .036, smooth=12); sleeves(m, art(m, 200, 200, W, a), 1.0, lambda k: .028 + .045 * k); m.solid(torus(.3, 20, 9), W, (0, 0, 0), .0001) if False else None
    for s in SIDES: h = m.b(s + 'Hand'); m.solid(torus(.4, 22, 10), W, h + [-sign(s) * .012, -.004, 0], (.066, .066, .07), (0, math.pi / 2, 0), s + 'LowerArm', dark='#cfe3f5')
    m.solid(plate([(0, .12), (1, .8), (.8, -.7), (0, -.12), (-.8, -.7), (-1, .8)]), BL, (0, m.b('upperChest')[1] + .04, .155), (.055, .035, .06), (-.15, 0, 0), 'upperChest'); m.solid(sphere(8, 12), '#ffd76a', (0, m.b('upperChest')[1] + .04, .168), .015, bone='upperChest')
    skirt(m, m.at.paste(finish(Image.new('RGB', (400, 40), rgb(W))), cloth=True), .845, .612, .135, .25, 18, .014); skirt(m, art(m, 400, 120, NV, lambda d, p, im: d.rectangle(p(0, 96, 400, 104), fill=rgb(LB))), .86, .645, .14, .272, 15, .013); legs(m, m.at.swatch(W), .6, .01, .8, 1)
    shoes(m, W, LB, sole='#eef6fd', lace=LB, lining=W, size=.95); B8 = sphere(6, 9)
    for s in SIDES: f = m.b(s + 'Foot'); [m.solid(B8, W, (f[0] + math.sin(a_) * .052, .285 + .012 * math.sin(a_ * 3) + yy, f[2] + .01 + math.cos(a_) * .055), (.046, .042, .046), (0, 0, 0), s + 'LowerLeg', dark='#cfe3f5') for a_ in np.linspace(0, math.tau, 8)[:-1] for yy in (0, .05)]
    m.cap(22); bangs(m, [(-64, -6, .042, 0), (-45, 8, .046, 2), (-26, 13, .048, 4), (-8, 10, .05, 4), (11, 14, .048, 6), (31, 11, .048, 3), (50, 2, .044, 0), (66, -10, .04, 0)], 60)
    for q in (-1, 1): m.drape(q * 72, 34, -30, .044, (1.06, 1.12), q * 66, .24, .05, .018); m.drape(q * 84, 30, -30, .05, (1.05, 1.1), q * 74, .3, .05, -.02); m.drape(q * 62, 30, -26, .034, (1.07, 1.14), q * 56, .14, .05, .01)
    # tudung beruang
    def hood(i, j):
        a_ = math.radians(178 - 116 * i); b_ = j * math.tau; k = 1.27 + .02 * math.sin(i * 3.1); return np.array([math.sin(a_) * math.sin(b_) * k * 1.02, math.sin(a_) * math.cos(b_) * k * 1.02 + .03, math.cos(a_) * k * .98 - .04])
    v, t_ = grid(14, 40, hood); m.solid((v, outward(v, t_)), W, m.C, m.R, dark='#d2e5f6'); e = np.array([hood(1, j / 40) for j in range(40)]) * m.R + m.C
    for i in range(0, 40): m.solid(sphere(5, 7), W, e[i], (.036, .036, .04), dark='#dcebf8')
    for q in (-1, 1): p = m.C + m.R * np.array([q * .86, 1.06, -.12]); m.solid(sphere(10, 16), W, p, (.085, .085, .05), (0, q * .2, 0), dark='#d2e5f6'); m.solid(sphere(8, 14), LB, p + [0, -.004, .03], (.052, .052, .034), (0, q * .2, 0)); m.solid(sphere(8, 10), NV, m.C + m.R * np.array([q * .33, 1.17, .62]), (.016, .02, .012), (-.7, 0, 0))
    m.solid(sphere(8, 12), BL, m.C + m.R * np.array([0, 1.08, .78]), (.024, .016, .014), (-.7, 0, 0)); hood_down(m, W, '#d2e5f6', 1.05)
    # tas telapak
    m.solid(box(3.2, 9), W, (.2, .74, .09), (.092, .078, .042), (0, .55, 0), 'hips', dark='#d2e5f6'); n_ = np.array([math.sin(.55), 0, math.cos(.55)]); sx = np.array([math.cos(.55), 0, -math.sin(.55)]); c = np.array([.2, .735, .09]) + n_ * .042; m.solid(sphere(8, 12), BL, c - [0, .016, 0], (.034, .026, .012), (0, .55, 0), 'hips'); [m.solid(sphere(7, 9), BL, c + sx * dx + [0, .024 - abs(dx) * .28, 0], (.0115, .014, .01), (0, .55, 0), 'hips') for dx in (-.04, -.014, .014, .04)]
    m.lock([[.2, .81, .09], [.13, .93, .14], [.02, 1.02, .165], [-.08, 1.1, .12], [-.1, 1.15, .02]], .009, .7, (BL, NV), .9, .1, {'upperChest': .6, 'hips': .4}, True); m.skin(); return m.save('elly')


if __name__ == '__main__':
    import json
    os.makedirs(OUT, exist_ok=True); names = sys.argv[4:] or ['evan', 'luna', 'raven', 'mira', 'kai', 'elly']; path = f'{OUT}/cloth.json'; data = json.load(open(path)) if os.path.exists(path) else {}
    for n in names: data[n] = globals()[n]()
    json.dump(data, open(path, 'w'), separators=(',', ':'))
