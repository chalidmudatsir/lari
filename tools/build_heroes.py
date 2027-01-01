"""Mengubah avatar VRoid CC0 menjadi pelari chibi yang ringan, dan memindahkan animasi Quaternius (CC0) ke kerangkanya.

Pemakaian: python3 build_heroes.py <folder vrm-samples> <folder gltf-universal-animation-library> <folder keluaran>
Butuh: numpy, Pillow
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image

VRM, UAL, OUT = (sys.argv[1:4] + [''] * 3)[:3]
FMT = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
BONES = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'] + [s + b for s in ('left', 'right') for b in ('Shoulder', 'UpperArm', 'LowerArm', 'Hand', 'UpperLeg', 'LowerLeg', 'Foot', 'Toes')]
PARENT = {'spine': 'hips', 'chest': 'spine', 'upperChest': 'chest', 'neck': 'upperChest', 'head': 'neck'}
for s in ('left', 'right'):
    PARENT |= {s + 'Shoulder': 'upperChest', s + 'UpperArm': s + 'Shoulder', s + 'LowerArm': s + 'UpperArm', s + 'Hand': s + 'LowerArm', s + 'UpperLeg': 'hips', s + 'LowerLeg': s + 'UpperLeg', s + 'Foot': s + 'LowerLeg', s + 'Toes': s + 'Foot'}
# Proporsi chibi per tulang (x, y, z)
CHIBI = {'hips': (.95, .8, 1), 'spine': (.93, .72, .97), 'chest': (.93, .72, .97), 'upperChest': (.93, .74, .97), 'neck': (.85, .5, .85), 'head': (1.72,) * 3,
         'Shoulder': (.84, 1, 1), 'UpperArm': (.8, 1.12, 1.12), 'LowerArm': (.8, 1.18, 1.18), 'Hand': (1.4,) * 3, 'UpperLeg': (1.1, .64, 1.1), 'LowerLeg': (1.2, .62, 1.2), 'Foot': (1.34,) * 3, 'Toes': (1.34,) * 3}
chibi = lambda b: np.array(CHIBI.get(b) or CHIBI[b.replace('left', '').replace('right', '')])
HEROES = {  # berkas: (id, tinggi, {potongan nama bahan: warna pengali})
    'Vivi': ('vivi', 1.66, {}), 'Vita': ('vita', 1.78, {}), 'Victoria_Rubin': ('ruby', 1.76, {}), 'Darkness_Shibu': ('shibu', 1.74, {}),
    'HairSample_Female': ('neko', 1.74, {'Tops': (1, .66, .3), 'Shoes': (1, .45, .25)}),
    'HairSample_Male': ('haru', 1.8, {'Tops': (.35, .82, .78), 'Shoes': (1, .9, .4), 'Bottoms': (1.5, 1.5, 1.9)}),
    'Sakurada_Fumiriya': ('fumi', 1.86, {'Tops': (1.1, 1.05, 1.5), 'Shoes': (1.6, 1.1, .8)}),
}
CLOTH = {}  # letak kain di gambar tiap pelari, untuk ganti warna kostum
SIZE = lambda n: 512 if ('_Face_' in n or 'Tops' in n) else 256 if any(k in n for k in ('Bottoms', 'Body', 'Shoes', 'Iris', 'Brow', 'Eyeline', 'Eyelash', 'HairBack')) else 128


def load_glb(path):
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[28 + n:]


def reader(g, blob):
    def read(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; w = WIDTH[a['type']]; t = np.dtype(FMT[a['componentType']])
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0); stride = v.get('byteStride') or t.itemsize * w
        raw = np.frombuffer(blob, 'u1', stride * (a['count'] - 1) + t.itemsize * w, o)
        idx = np.arange(a['count'])[:, None] * stride + np.arange(t.itemsize * w)
        return np.frombuffer(raw[idx].tobytes(), t).reshape(a['count'], w)
    return read


class Writer:
    def __init__(self): self.bin = bytearray(); self.views = []; self.acc = []
    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        self.views.append({'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)} | ({'target': target} if target else {})); self.bin += data
        return len(self.views) - 1
    def add(self, a, kind, target=None, norm=False):
        a = np.ascontiguousarray(a); code = {v: k for k, v in FMT.items()}[a.dtype.str[1:]]
        flat = a.reshape(len(a), -1)
        d = {'bufferView': self.view(a.tobytes(), target), 'componentType': code, 'count': len(a), 'type': kind}
        if kind in ('VEC3', 'SCALAR') and code == 5126: d |= {'min': flat.min(0).tolist(), 'max': flat.max(0).tolist()}
        if norm: d['normalized'] = True
        if kind == 'VEC4' and code == 5120: d['type'] = 'VEC3'; self.views[-1]['byteStride'] = 4
        self.acc.append(d); return len(self.acc) - 1
    def save(self, path, g):
        while len(self.bin) % 4: self.bin.append(0)
        g |= {'asset': {'version': '2.0', 'generator': 'RUNIVERSE build_heroes'}, 'buffers': [{'byteLength': len(self.bin)}], 'bufferViews': self.views, 'accessors': self.acc}
        j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(self.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(self.bin), 0x004E4942) + self.bin)
        print(os.path.basename(path), 28 + len(j) + len(self.bin))


def quantize(w):
    q = (w * 255).round().astype(int); q[:, 0] += 255 - q.sum(1)
    return q.astype('u1')


def skeleton_nodes(pos):
    nodes = []
    for b in BONES:
        p = PARENT.get(b); nodes.append({'name': b, 'translation': (pos[b] - (pos[p] if p else 0)).tolist()})
    for b, p in PARENT.items(): nodes[BONES.index(p)].setdefault('children', []).append(BONES.index(b))
    return nodes


def hero(name):
    hid, tall, tint = HEROES[name]
    g, blob = load_glb(f'{VRM}/vroid/beta/{name}.vrm'); read = reader(g, blob)
    assert g['extensions']['VRM']['meta']['licenseName'] == 'CC0'
    N = g['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; flip = np.array([-1, 1, -1.])
    def world(i):
        p = np.zeros(3)
        while i is not None: p = p + np.array(N[i].get('translation', [0, 0, 0])); i = par.get(i)
        return p
    human = {x['bone']: x['node'] for x in g['extensions']['VRM']['humanoid']['humanBones']}
    node2bone = {human[b]: b for b in BONES if b in human}
    def owner(i):
        while i is not None and i not in node2bone: i = par.get(i)
        return BONES.index(node2bone.get(i, 'hips'))
    old = {b: world(human[b]) * flip for b in BONES}; new = {}
    for b in BONES: p = PARENT.get(b); new[b] = new[p] + chibi(p) * (old[b] - old[p]) if p else old[b].copy()
    O = np.array([old[b] for b in BONES]); W = np.array([new[b] for b in BONES]); S = np.array([chibi(b) for b in BONES])

    used = [m for m in range(len(g['materials'])) if 'EyeExtra' not in g['materials'][m]['name']]
    backs = []; cells, atlas = {}, Image.new('RGBA', (1024, 1536)); x = y = row = 0
    for m in sorted(used, key=lambda m: -SIZE(g['materials'][m]['name'])):
        mat = g['materials'][m]; n = mat['name']; s = SIZE(n); im = g['images'][g['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]['source']]
        v = g['bufferViews'][im['bufferView']]; pic = Image.open(io.BytesIO(blob[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])).convert('RGBA')
        c = np.array(mat['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]), float)
        for k, t in tint.items():
            if k in n: c[:3] = c[:3] * t
        a = np.asarray(pic.resize((s - 12, s - 12), Image.LANCZOS)).astype(float) * c; a = np.pad(a.clip(0, 255).astype('u1'), ((6, 6), (6, 6), (0, 0)), 'edge')
        if '_Hair_' in n: hair = a[a[..., 3] > 128][:, :3].mean(0)
        if mat.get('alphaMode', 'OPAQUE') == 'OPAQUE': a[..., 3] = 255
        if 'HairBack' in n: backs.append((x, y, a))
        if x + s > 1024: x = 0; y += row; row = 0
        atlas.paste(Image.fromarray(a), (x, y)); cells[m] = (x + 6, y + 6, s - 12); x += s; row = max(row, s)
    for bx, by, a in backs:  # rambut belakang mengikuti warna rambut depan
        a[..., :3] = (hair * .82).clip(0, 255); atlas.paste(Image.fromarray(a), (bx, by))
    if x + 32 > 1024: x = 0; y += row; row = 0
    atlas.paste((52, 44, 74, 255), (x, y, x + 32, y + 32)); dark = (x + 16, y + 16); row = max(row, 32)
    H = y + row; H += -H % 64; atlas = atlas.crop((0, 0, 1024, H))

    P, NN, UV, J, WT, I = [], [], [], [], [], []; base = 0
    legs = old['leftUpperLeg'][1], old['leftLowerLeg'][1]
    for i, nd in enumerate(N):
        if 'mesh' not in nd: continue
        joints = np.array([owner(j) for j in g['skins'][nd['skin']]['joints']])
        for pr in g['meshes'][nd['mesh']]['primitives']:
            m = pr['material']
            if m not in cells: continue
            idx = read(pr['indices']).ravel().astype('i8'); keep, inv = np.unique(idx, return_inverse=True); at = pr['attributes']
            v = read(at['POSITION'])[keep] * flip; n = read(at['NORMAL'])[keep] * flip; uv = read(at['TEXCOORD_0'])[keep].astype(float)
            jo = joints[read(at['JOINTS_0'])[keep].astype(int)]; w = read(at['WEIGHTS_0'])[keep].astype(float); w /= w.sum(1, keepdims=True).clip(1e-6)
            full = np.zeros((len(v), len(BONES))); np.add.at(full, (np.arange(len(v))[:, None], jo), w)
            sets = [(v, uv, inv, False)]
            if 'Body' in g['materials'][m]['name'] and name not in ('HairSample_Male', 'Sakurada_Fumiriya'):  # celana pendek di balik rok
                hi, lo = legs[0] + .1, legs[0] + (legs[1] - legs[0]) * .42; band = (v[:, 1] < hi) & (v[:, 1] > lo) & (np.abs(v[:, 0]) < .2); tri = inv.reshape(-1, 3)
                sets.append((v + n * .007, uv, tri[band[tri].all(1)].ravel(), True))
            for vv, u, ii, short in sets:
                q = np.einsum('vb,vbk->vk', full, W[None] + S[None] * (vv[:, None] - O[None])); nn = n / np.einsum('vb,bk->vk', full, S); nn /= np.linalg.norm(nn, axis=1, keepdims=True).clip(1e-6)
                if short: t = np.tile([dark[0] / 1024, dark[1] / H], (len(vv), 1))
                else:
                    cx, cy, s = cells[m]; f = np.where((u >= 0) & (u <= 1), u, u % 1); t = np.stack([(cx + f[:, 0] * s) / 1024, (cy + f[:, 1] * s) / H], 1)
                top = np.argsort(-full, 1)[:, :4]; tw = np.take_along_axis(full, top, 1); tw /= tw.sum(1, keepdims=True)
                P.append(q); NN.append(nn); UV.append(t); J.append(top); WT.append(tw); I.append(ii + base); base += len(vv)
    P = np.concatenate(P); low, high = P[:, 1].min(), P[:, 1].max(); k = tall / (high - low); shift = np.array([0, -low, 0])
    P = (P + shift) * k; new = {b: (p + shift) * k for b, p in new.items()}
    w = Writer(); buf = io.BytesIO(); atlas.save(buf, 'WEBP', quality=84, method=6)
    ibm = np.tile(np.eye(4, dtype='f4'), (len(BONES), 1, 1)); ibm[:, 3, :3] = [-new[b] for b in BONES]
    prim = {'attributes': {'POSITION': w.add(P.astype('f4'), 'VEC3', 34962), 'NORMAL': w.add(np.pad((np.concatenate(NN) * 127).round().astype('i1'), ((0, 0), (0, 1))), 'VEC4', 34962, True), 'TEXCOORD_0': w.add((np.concatenate(UV).clip(0, 1) * 65535).round().astype('u2'), 'VEC2', 34962, True),
                           'JOINTS_0': w.add(np.concatenate(J).astype('u1'), 'VEC4', 34962), 'WEIGHTS_0': w.add(quantize(np.concatenate(WT)), 'VEC4', 34962, True)},
            'indices': w.add(np.concatenate(I).astype('u2')[:, None], 'SCALAR', 34963), 'material': 0}
    nodes = skeleton_nodes(new); nodes.append({'name': 'Runner', 'mesh': 0, 'skin': 0})
    w.save(f'{OUT}/{hid}.glb', {'scene': 0, 'scenes': [{'nodes': [0, len(BONES)]}], 'nodes': nodes, 'meshes': [{'primitives': [prim]}],
        'skins': [{'joints': list(range(len(BONES))), 'inverseBindMatrices': w.add(ibm.reshape(-1, 16), 'MAT4')}],
        'materials': [{'name': 'Anime', 'alphaMode': 'MASK', 'alphaCutoff': .45, 'doubleSided': True, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0}}],
        'textures': [{'extensions': {'EXT_texture_webp': {'source': 0}}}], 'images': [{'mimeType': 'image/webp', 'bufferView': w.view(buf.getvalue())}], 'extensionsUsed': ['EXT_texture_webp', 'KHR_mesh_quantization'], 'extensionsRequired': ['EXT_texture_webp', 'KHR_mesh_quantization']})
    print('   segitiga', sum(map(len, I)) // 3, 'titik', len(P), 'atlas', atlas.size)
    CLOTH[hid] = {'size': [1024, H], 'cloth': [[cells[m][0] - 6, cells[m][1] - 6, cells[m][2] + 12, cells[m][2] + 12] for m in cells if any(k in g['materials'][m]['name'] for k in ('Tops', 'Bottoms', 'Shoes', 'Onepiece'))]}
    return new


# ---------- animasi ----------
def qmul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz], -1)
qinv = lambda q: q * np.array([-1, -1, -1, 1])
def qrot(q, v): t = 2 * np.cross(q[..., :3], v); return v + q[..., 3:] * t + np.cross(q[..., :3], t)

SOURCE = {'hips': 'DEF-hips', 'spine': 'DEF-spine.001', 'chest': 'DEF-spine.002', 'upperChest': 'DEF-spine.003', 'neck': 'DEF-neck', 'head': 'DEF-head'}
for s, e in (('left', 'L'), ('right', 'R')):
    SOURCE |= {s + 'Shoulder': f'DEF-shoulder.{e}', s + 'UpperArm': f'DEF-upper_arm.{e}', s + 'LowerArm': f'DEF-forearm.{e}', s + 'Hand': f'DEF-hand.{e}', s + 'UpperLeg': f'DEF-thigh.{e}', s + 'LowerLeg': f'DEF-shin.{e}', s + 'Foot': f'DEF-foot.{e}', s + 'Toes': f'DEF-toe.{e}'}
CLIPS = ['Idle_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Roll', 'Hit_Chest', 'Dance_Loop', 'Sitting_Idle_Loop', 'Interact', 'Crouch_Idle_Loop', 'Idle_Talking_Loop']


def moves(rest):
    g = json.load(open(f'{UAL}/glTF/AnimationLibrary_Godot_Standard.gltf')); blob = open(f'{UAL}/glTF/AnimationLibrary_Godot_Standard.bin', 'rb').read(); read = reader(g, blob)
    N = g['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; byname = {n.get('name'): i for i, n in enumerate(N)}; anims = {a['name']: a for a in g['animations']}
    def sample(a, times):
        out = {}
        for c in a['channels']:
            s = a['samplers'][c['sampler']]; t = read(s['input']).ravel(); v = read(s['output']).astype(float)
            i = np.clip(np.searchsorted(t, times, 'right') - 1, 0, len(t) - 1); j = np.minimum(i + 1, len(t) - 1); f = np.where(t[j] > t[i], (times - t[i]) / np.maximum(t[j] - t[i], 1e-9), 0).clip(0, 1)[:, None]
            A, B = v[i], v[j]
            if c['target']['path'] == 'rotation': B = np.where((A * B).sum(1, keepdims=True) < 0, -B, B)
            if s.get('interpolation') == 'STEP': f = f * 0
            r = A + (B - A) * f
            if c['target']['path'] == 'rotation': r /= np.linalg.norm(r, axis=1, keepdims=True)
            out[c['target']['node'], c['target']['path']] = r
        return out
    def worlds(tr, n):
        memo = {}
        def w(i):
            if i not in memo:
                nd = N[i]; q = tr.get((i, 'rotation'), np.tile(nd.get('rotation', [0, 0, 0, 1]), (n, 1))); p = tr.get((i, 'translation'), np.tile(nd.get('translation', [0, 0, 0]), (n, 1))); s = np.array(nd.get('scale', [1, 1, 1]))
                if i in par: pq, pp, ps = w(par[i]); q, p, s = qmul(pq, q), pp + qrot(pq, p * ps), ps * s
                memo[i] = (q, p, s)
            return memo[i]
        return w
    T = worlds(sample(anims['A_TPose'], np.zeros(1)), 1); ref = {b: T(byname[n])[0][0] for b, n in SOURCE.items()}; hip0 = T(byname['DEF-hips'])[1][0]
    print('   arah kaki sumber z', T(byname['DEF-toe.L'])[1][0] - T(byname['DEF-foot.L'])[1][0], 'kiri x', T(byname['DEF-hand.L'])[1][0])
    w = Writer(); out = []; ratio = rest['hips'][1] / hip0[1]
    for name in CLIPS:
        a = anims[name]; end = max(read(s['input']).max() for s in a['samplers']); n = max(2, int(round(end * 30)) + 1); times = np.linspace(0, end, n); W = worlds(sample(a, times), n)
        world = {b: qmul(W(byname[s])[0], qinv(np.tile(ref[b], (n, 1)))) for b, s in SOURCE.items()}; tin = w.add(times.astype('f4')[:, None], 'SCALAR'); ch, sm = [], []
        for b in BONES:
            q = qmul(qinv(world[PARENT[b]]), world[b]) if b in PARENT else world[b]
            for k in range(1, n):
                if (q[k] * q[k - 1]).sum() < 0: q[k] = -q[k]
            sm.append({'input': tin, 'output': w.add(q.astype('f4'), 'VEC4'), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sm) - 1, 'target': {'node': BONES.index(b), 'path': 'rotation'}})
        d = (W(byname['DEF-hips'])[1] - hip0) * ratio; d[:, [0, 2]] *= .6
        sm.append({'input': tin, 'output': w.add((rest['hips'] + d).astype('f4'), 'VEC3'), 'interpolation': 'LINEAR'}); ch.append({'sampler': len(sm) - 1, 'target': {'node': 0, 'path': 'translation'}})
        out.append({'name': name, 'channels': ch, 'samplers': sm})
    w.save(f'{OUT}/moves.glb', {'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': skeleton_nodes(rest), 'animations': out})


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    rest = {n: hero(n) for n in HEROES}
    json.dump({HEROES[n][0]: round(float(r['hips'][1]), 4) for n, r in rest.items()}, sys.stdout); print()
    moves(rest['Victoria_Rubin'])
    json.dump(CLOTH, open(f'{OUT}/cloth.json', 'w'), separators=(',', ':'))
