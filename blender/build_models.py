"""Builds every Blender-made model for the aquarium and exports blender/out/*.glb (then run `npm run models`).

Run inside Blender (Scripting tab, or through the Blender MCP):
    exec(compile(open(PATH).read(), PATH, "exec"), {"__file__": PATH})
or headless:
    blender --background --python blender/build_models.py

Everything here is authored in three.js axes (x right, y up, z toward the
viewer) and converted to Blender's z-up on the way in, so "forward" is +z for
every creature once it is loaded in the site.
"""
import math
import os

import bpy
import numpy as np
from mathutils import Vector, noise

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "blender", "out")
os.makedirs(OUT, exist_ok=True)
TAU = math.tau


# ---------------------------------------------------------------- helpers
def lin(hexcolor):
    """'#rrggbb' -> linear rgb array."""
    c = np.array([int(hexcolor[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def n3(p, s=1.0):
    return noise.noise(Vector((p[0] * s, p[1] * s, p[2] * s)))


class Geo:
    """Accumulates vertices, faces and vertex colours for one object."""

    def __init__(self):
        self.v, self.f, self.c = [], [], []

    def add(self, verts, faces, colors):
        o = len(self.v)
        self.v += [tuple(map(float, p)) for p in verts]
        self.f += [tuple(i + o for i in f) for f in faces]
        self.c += [tuple(map(float, c)) for c in colors]
        return self

    def grid(self, rows, colors, close=True, cap0=False, cap1=False):
        """rows: list of rings (each a list of points)."""
        n = len(rows[0])
        verts = [p for r in rows for p in r]
        cols = [c for r in colors for c in r]
        faces = []
        for i in range(len(rows) - 1):
            for j in range(n if close else n - 1):
                k = (j + 1) % n
                faces.append((i * n + j, i * n + k, (i + 1) * n + k, (i + 1) * n + j))
        if cap0:
            faces.append(tuple(reversed(range(n))))
        if cap1:
            b = (len(rows) - 1) * n
            faces.append(tuple(b + j for j in range(n)))
        return self.add(verts, faces, cols)

    def sphere(self, center, r, color, seg=16, rings=10, scale=(1, 1, 1)):
        rows, cols = [], []
        col = color if callable(color) else (lambda d: color)
        for i in range(rings + 1):
            t = math.pi * min(max(i / rings, 0.002), 0.998)
            ring = [(math.sin(t) * math.cos(TAU * j / seg), math.cos(t),
                     math.sin(t) * math.sin(TAU * j / seg)) for j in range(seg)]
            rows.append([[center[k] + d[k] * r * scale[k] for k in range(3)] for d in ring])
            cols.append([col(d) for d in ring])
        return self.grid(rows, cols, True, True, True)

    def tube(self, path, radii, color, seg=10):
        path = [np.array(p, float) for p in path]
        rows, cols = [], []
        prev = None
        for i, p in enumerate(path):
            t = path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]
            t = t / (np.linalg.norm(t) + 1e-9)
            if prev is None:
                up = np.array([0, 1, 0]) if abs(t[1]) < 0.9 else np.array([1, 0, 0])
                a = np.cross(up, t)
            else:
                a = prev - t * np.dot(prev, t)
            a = a / np.linalg.norm(a)
            prev = a
            b = np.cross(t, a)
            r = radii[i] if hasattr(radii, "__len__") else radii
            rows.append([p + r * (a * math.cos(TAU * j / seg) + b * math.sin(TAU * j / seg))
                         for j in range(seg)])
            k = i / (len(path) - 1)
            cols.append([color(k, TAU * j / seg) if callable(color) else color for j in range(seg)])
        return self.grid(rows, cols, True, True, True)

    def fin(self, root, span, chord, sections, color, thick=0.02, seg=8):
        """Flat elliptical blade. sections: (t along span, chord length, chord offset)."""
        root, span, chord = (np.array(a, float) for a in (root, span, chord))
        cn = chord / np.linalg.norm(chord)
        nrm = np.cross(span, cn)
        nrm = nrm / np.linalg.norm(nrm)
        rows, cols = [], []
        for t, length, off in sections:
            mid = root + span * t + cn * off
            rows.append([mid + cn * math.cos(TAU * j / seg) * length / 2
                         + nrm * math.sin(TAU * j / seg) * thick * (1.05 - 0.8 * t)
                         for j in range(seg)])
            cols.append([color(t, math.cos(TAU * j / seg)) if callable(color) else color
                         for j in range(seg)])
        return self.grid(rows, cols, True, True, True)

    def loft(self, sections, color, rings=40, seg=24):
        """sections: (z, yc, half width, half up, half down) interpolated smoothly.
        color(u, dx, dy, p) gets position along body and ring direction."""
        s = np.array(sections, float)
        # arc-like parameter so bodies may fold back on themselves (mouths)
        t = np.linspace(0, 1, len(s))
        q = np.linspace(0, 1, rings)
        out = np.zeros((rings, 5))
        idx = np.clip(np.searchsorted(t, q, "right") - 1, 0, len(s) - 2)
        for k in range(5):  # Catmull-Rom
            for i, x in enumerate(q):
                a = idx[i]
                f = (x - t[a]) / (t[a + 1] - t[a])
                p0, p1 = s[max(a - 1, 0), k], s[a, k]
                p2, p3 = s[a + 1, k], s[min(a + 2, len(s) - 1), k]
                out[i, k] = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f
                                   + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3)
        out[:, 2:] = np.maximum(out[:, 2:], 0.002)
        rows, cols = [], []
        for i, (z, yc, w, up, dn) in enumerate(out):
            ring, rc = [], []
            for j in range(seg):
                a = TAU * j / seg
                dx, dy = math.cos(a), math.sin(a)
                p = (dx * w, yc + dy * (up if dy > 0 else dn), z)
                ring.append(p)
                rc.append(color(q[i], dx, dy, p))
            rows.append(ring)
            cols.append(rc)
        return self.grid(rows, cols, True, True, True)


def make(name, geo, parent=None, loc=(0, 0, 0), angle=None, mat=None, bevel=0, seg=2):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in geo.v], [], geo.f)
    col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    col.data.foreach_set("color", np.array([(*c, 1.0) for c in geo.c], dtype=np.float32).ravel())
    me.color_attributes.active_color = col
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = (loc[0], -loc[2], loc[1])
    ob.parent = parent
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    if bevel:
        m = ob.modifiers.new("bevel", "BEVEL")
        m.width, m.segments, m.limit_method = bevel, seg, "ANGLE"
        m.angle_limit = math.radians(40)
        bpy.ops.object.modifier_apply(modifier="bevel")
    if angle is None:
        bpy.ops.object.shade_smooth()
    else:
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(angle))
    me.materials.append(mat or basic_material())
    return ob


def basic_material():
    m = bpy.data.materials.get("vcol")
    if not m:
        m = bpy.data.materials.new("vcol")
        m.use_nodes = True
        nt = m.node_tree
        a = nt.nodes.new("ShaderNodeVertexColor")
        a.layer_name = "Color"
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        nt.links.new(a.outputs["Color"], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.55
    return m


def box(geo, c, s, color, taper=(1, 1), z_taper=(1, 1)):
    """Box centred at c, size s. taper scales the top face, z_taper the back face."""
    x, y, z = (k / 2 for k in s)
    v = []
    for sy in (-1, 1):
        for sz in (-1, 1):
            for sx in (-1, 1):
                kx, kz = taper if sy > 0 else (1, 1)
                bx, by = z_taper if sz < 0 else (1, 1)
                v.append((c[0] + sx * x * kx * bx, c[1] + sy * y * by, c[2] + sz * z * kz))
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    # separate verts per box keep colours crisp
    return geo.add(v, f, [color] * 8)


def cyl(geo, c, r, h, color, axis="y", seg=24, r2=None):
    r2 = r if r2 is None else r2
    rows = []
    for k, rr in ((-0.5, r), (0.5, r2)):
        ring = []
        for j in range(seg):
            a, b = rr * math.cos(TAU * j / seg), rr * math.sin(TAU * j / seg)
            d = {"y": (a, k * h, b), "z": (a, b, k * h), "x": (k * h, a, b)}[axis]
            ring.append([c[i] + d[i] for i in range(3)])
        rows.append(ring)
    return geo.grid(rows, [[color] * seg] * 2, True, True, True)


def clear():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images):
        for d in list(coll):
            if d.users == 0:
                coll.remove(d)


def export(name):
    bpy.ops.object.select_all(action="SELECT")
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(
        filepath=path, export_format="GLB", use_selection=True, export_yup=True,
        export_apply=True, export_animations=False, export_image_format="JPEG",
        export_jpeg_quality=82, export_vertex_color="ACTIVE", export_all_vertex_colors=False,
        export_active_vertex_color_when_no_material=True)
    tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
    return {"kb": os.path.getsize(path) // 1024, "tris": tris}


# ---------------------------------------------------------------- tikis
def value_noise(shape, cells, rng):
    """Smooth 2D noise in 0..1, periodic horizontally."""
    h, w = shape
    cy, cx = cells
    g = rng.random((cy + 2, cx))
    y, x = np.linspace(0, cy, h, endpoint=False), np.linspace(0, cx, w, endpoint=False)
    yi, xi = y.astype(int), x.astype(int)
    fy, fx = (y - yi)[:, None], (x - xi)[None, :]
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a, b = g[yi][:, xi], g[yi][:, (xi + 1) % cx]
    c, d = g[yi + 1][:, xi], g[yi + 1][:, (xi + 1) % cx]
    return mix(mix(a, b, fx), mix(c, d, fx), fy)


def blur(a, r):
    """Separable box blur x2, wrapping in u and clamped in v."""
    for _ in range(2):
        k = 2 * r + 1
        p = np.pad(a, ((0, 0), (r + 1, r)), mode="wrap").cumsum(1)
        a = (p[:, k:] - p[:, :-k]) / k
        p = np.pad(a, ((r + 1, r), (0, 0)), mode="edge").cumsum(0)
        a = (p[k:] - p[:-k]) / k
    return a


TIKI_H = 4.6


def tiki_height(X, Y, kind):
    """Carving depth for a tiki face. X = arc around the pole, Y = height."""
    ax = np.abs(X)
    h = np.zeros_like(X)
    if kind == "wood":
        # headband with a centre buckle and rivets
        band = smooth(3.72, 3.78, Y) * (1 - smooth(4.1, 4.16, Y))
        h += band * 0.10
        h -= band * 0.05 * (1 - smooth(0.0, 0.035, np.abs(Y - 3.94)))
        buckle = (1 - smooth(0.2, 0.24, ax)) * smooth(3.6, 3.65, Y) * (1 - smooth(4.42, 4.46, Y))
        h = np.maximum(h, buckle * 0.17)
        h -= 0.07 * (1 - smooth(0.05, 0.08, np.hypot(X, Y - 4.1)))
        # scowling brow
        yb = 3.12 + 0.30 * smooth(0.05, 1.1, ax) - 0.25 * smooth(1.1, 1.5, ax)
        brow = np.exp(-((Y - yb) / 0.15) ** 2) * (1 - smooth(1.15, 1.5, ax))
        h += brow * 0.24
        # sockets and bulging ringed eyes
        d = np.hypot((X - np.sign(X) * 0.62) * 0.92, Y - 2.72)
        h -= 0.17 * (1 - smooth(0.36, 0.5, d))
        h += 0.30 * np.sqrt(np.clip(1 - (d / 0.36) ** 2, 0, 1))
        h -= 0.07 * np.exp(-((d - 0.19) / 0.03) ** 2)
        h -= 0.12 * (1 - smooth(0.05, 0.09, d))
        # nose: broad wedge with flared nostrils
        t = np.clip((3.15 - Y) / 1.35, 0, 1)
        on = smooth(1.72, 1.86, Y) * (1 - smooth(3.05, 3.25, Y))
        w = 0.13 + 0.30 * t ** 1.6
        h = np.maximum(h, on * (0.12 + 0.36 * t) * (1 - smooth(w * 0.55, w, ax)))
        h -= 0.14 * (1 - smooth(0.04, 0.09, np.hypot(ax - 0.21, (Y - 1.85) * 1.4)))
        # cheek folds
        yc = 1.95 - (ax - 0.4) * 1.0
        h -= 0.07 * np.exp(-((Y - yc) / 0.05) ** 2) * smooth(0.42, 0.5, ax) * (1 - smooth(0.95, 1.1, ax))
        # grimacing mouth
        my = 1.02 + 0.16 * ax ** 2
        q = ((ax / 1.02) ** 3 + (np.abs(Y - my) / 0.52) ** 3) ** (1 / 3)
        h += 0.22 * np.exp(-((q - 1.0) / 0.13) ** 2)
        inside = 1 - smooth(0.82, 0.9, q)
        h -= inside * 0.16
        cell = np.abs(((X / 0.27) + 0.5) % 1 - 0.5) * 2
        tooth = (1 - smooth(0.72, 0.92, cell)) * smooth(0.03, 0.07, np.abs(Y - my)) * (1 - smooth(0.76, 0.84, q))
        h += tooth * 0.22
        # ears
        e = np.maximum(np.abs(ax - 1.66) / 0.2, np.abs(Y - 2.45) / 0.55)
        h += 0.17 * (1 - smooth(0.8, 1.0, e)) - 0.12 * (1 - smooth(0.35, 0.55, e))
        # carved chevrons around the back and base
        back = smooth(1.95, 2.05, ax)
        zig = np.abs(((X * 2.55) % 1) - 0.5) * 0.5
        h -= back * 0.06 * np.exp(-((((Y - zig) % 0.8) - 0.4) / 0.05) ** 2)
        base = 1 - smooth(0.24, 0.3, Y)
        h += base * 0.07
    else:
        # calm stone moai: one T of brow and nose, deep eyes, pressed lips
        yb = 3.25 - 0.10 * ax ** 2
        h += 0.34 * smooth(yb - 0.20, yb - 0.04, Y) * (1 - smooth(yb + 0.1, yb + 0.7, Y)) * (1 - smooth(1.0, 1.45, ax))
        eye = np.maximum(np.abs(ax - 0.56) / 0.40, np.abs(Y - 2.83) / 0.25)
        h -= 0.26 * (1 - smooth(0.6, 1.15, eye))
        t = np.clip((3.2 - Y) / 1.45, 0, 1)
        on = smooth(1.62, 1.78, Y) * (1 - smooth(3.1, 3.35, Y))
        w = 0.17 + 0.20 * t ** 2
        h = np.maximum(h, on * (0.24 + 0.32 * t) * (1 - smooth(w * 0.5, w, ax)))
        lip = lambda y0: np.exp(-((Y - y0) / 0.085) ** 2) * (1 - smooth(0.5, 0.74, ax))
        h += 0.20 * lip(1.36) + 0.17 * lip(1.12)
        h += 0.16 * np.exp(-((Y - 0.62) / 0.24) ** 2) * (1 - smooth(0.5, 1.1, ax))
        e = np.maximum(np.abs(ax - 1.58) / 0.17, np.abs(Y - 2.3) / 0.85)
        h += 0.2 * (1 - smooth(0.75, 1.0, e))
    return h


def image(name, rgb, srgb=True):
    h, w, _ = rgb.shape
    im = bpy.data.images.new(name, w, h, alpha=False)
    im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    im.pixels.foreach_set(np.concatenate([np.clip(rgb, 0, 1), np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    im.pack()
    return im


def tiki(kind, seed, res=1024):
    """Low-poly pole displaced by the carving, plus maps baked from the same carving."""
    rng = np.random.default_rng(seed)
    u, v = np.meshgrid(np.linspace(-math.pi, math.pi, res, endpoint=False), np.linspace(0, 1, res))
    H = tiki_height(u, v * TIKI_H, kind)
    fine = sum(value_noise(H.shape, c, rng) * a for c, a in (((8, 8), .5), ((32, 32), .3), ((128, 128), .2)))
    if kind == "wood":
        grain = (value_noise(H.shape, (5, 90), rng) * .45 + value_noise(H.shape, (12, 260), rng) * .55)
        warp = value_noise(H.shape, (10, 7), rng)
        lines = 0.5 + 0.5 * np.sin((u * 11 + warp * 9) * 2.2)
        crack = np.zeros_like(H)
        for _ in range(16):
            c0, y0, ln = rng.uniform(-math.pi, math.pi), rng.uniform(0, .85), rng.uniform(.12, .42)
            wob = (value_noise((res, 8), (14, 8), rng)[:, :1] - .5) * .1
            dist = np.abs(u - c0 - wob)
            taper = np.sin(np.clip((v - y0) / ln, 0, 1) * math.pi)
            crack = np.maximum(crack, (1 - smooth(0.004, 0.022 * taper + 0.005, dist)) * (taper > 0.02))
        detail = H + grain * 0.022 + lines * 0.008 - crack * 0.07
        tone = 0.42 + grain * 0.45 + lines * 0.14 + (fine - .5) * .5
        base = mix(np.array([.25, .20, .17]), np.array([.72, .64, .55]), np.clip(tone, 0, 1)[..., None])
        base *= (1 - 0.75 * crack)[..., None]
    else:
        pits = value_noise(H.shape, (90, 90), rng)
        pit = smooth(.70, .85, pits)
        detail = H + fine * 0.07 - pit * 0.035
        tone = np.clip(0.25 + fine * 0.75 - pit * .3, 0, 1)
        base = mix(np.array([.28, .21, .15]), np.array([.66, .55, .42]), tone[..., None])
    ao = np.clip(1 + (detail - blur(detail, 22)) * 3.0, .28, 1.22) * np.clip(1 + (detail - blur(detail, 5)) * 5, .6, 1.2)
    algae = smooth(.50, .75, value_noise(H.shape, (9, 10), rng)) * (1 - v) * .55
    col = base * ao[..., None]
    col = mix(col, col * np.array([.62, .95, .55]), algae[..., None])
    # tangent-space normals from the carving's fine detail
    micro = detail - blur(H, 3)
    dx = (np.roll(micro, -1, 1) - np.roll(micro, 1, 1)) / (2 * TAU / res)
    dy = np.gradient(micro, axis=0) / (TIKI_H / res)
    nrm = np.stack([-dx, -dy, np.ones_like(dx)], 2)
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)

    cols, rows = 84, 112
    name = "tiki_" + kind
    verts, uvs, faces = [], [], []
    uu, vv = np.meshgrid(np.linspace(-math.pi, math.pi, cols + 1), np.linspace(0, 1, rows + 1))
    carve = tiki_height(uu, vv * TIKI_H, kind)
    for i in range(rows + 1):
        for j in range(cols + 1):
            a, t = uu[i, j], vv[i, j]
            if kind == "wood":
                r = 1.0 + 0.07 * math.sin(t * math.pi * 1.1) + 0.05 * t
                sx, sz = 1.0, 0.95
            else:
                r = 1.02 + 0.10 * math.sin(t * math.pi) - 0.16 * t
                sx, sz = 1.0, 0.82
            r += carve[i, j]
            y = t * TIKI_H
            verts.append((math.sin(a) * r * sx, y, math.cos(a) * r * sz))
            uvs.append((j / cols, t))
    w = cols + 1
    for i in range(rows):
        for j in range(cols):
            faces.append((i * w + j, i * w + j + 1, (i + 1) * w + j + 1, (i + 1) * w + j))
    # domed top
    top0 = rows * w
    prev = [top0 + j for j in range(w)]
    for k, (s, lift) in enumerate(((.93, .07), (.7, .15), (.35, .2), (.02, .21))):
        cur = []
        for j in range(w):
            x, y, z = verts[top0 + j]
            cur.append(len(verts))
            verts.append((x * s, y + lift, z * s))
            uvs.append((.5 + math.sin(uu[0, j]) * s * .06, .93 + math.cos(uu[0, j]) * s * .03))
        for j in range(cols):
            faces.append((prev[j], prev[j + 1], cur[j + 1], cur[j]))
        prev = cur
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x, -z, y) for x, y, z in verts], [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    loops = np.empty(len(me.loops), dtype=np.int32)
    me.loops.foreach_get("vertex_index", loops)
    uvl.data.foreach_set("uv", np.array(uvs, dtype=np.float32)[loops].ravel())
    me.polygons.foreach_set("use_smooth", np.ones(len(me.polygons), dtype=bool))
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Roughness"].default_value = .75
    t1 = nt.nodes.new("ShaderNodeTexImage")
    t1.image = image(name + "_color", col)
    nt.links.new(t1.outputs["Color"], bsdf.inputs["Base Color"])
    t2 = nt.nodes.new("ShaderNodeTexImage")
    t2.image = image(name + "_normal", nrm * .5 + .5, False)
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nt.links.new(t2.outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- fish
WHITE, BLACK = lin("#f4f6f2"), lin("#0c0d12")


def eye(geo, x, y, z, r, iris="#e8c65a"):
    ic = lin(iris)
    for s in (-1, 1):
        geo.sphere((s * x, y, z), r, lambda d, s=s: BLACK if d[0] * s > .80 else (ic if d[0] * s > .45 else WHITE * .8), 14, 10)


def reef_fish(name, body, color, fins, eye_at, tall_dorsal=False):
    g = Geo()
    g.loft(body, color, 38, 14)
    finc = lin(fins)
    fade = lambda t, c: finc * (1 - .35 * t) * (1 + .25 * c)
    g.fin((0, 0, -.72), (0, 0, -.42), (0, 1, 0), [(0, .13, 0), (.4, .42, 0), (.8, .66, 0), (1, .70, 0)], fade, .022)
    if tall_dorsal:
        g.fin((0, .42, .08), (0, 1.05, -.75), (0, .1, -1), [(0, .8, .15), (.25, .45, .1), (.6, .16, 0), (1, .03, 0)], fade, .02)
    else:
        g.fin((0, .22, -.02), (0, .30, -.12), (0, 0, 1), [(0, 1.0, 0), (.5, .86, -.03), (1, .5, -.1)], fade, .022)
    g.fin((0, -.22, -.2), (0, -.26, -.16), (0, 0, 1), [(0, .55, 0), (.6, .42, -.04), (1, .18, -.08)], fade, .022)
    for s in (-1, 1):
        g.fin((s * .15, -.05, .25), (s * .24, -.09, -.22), (0, 1, .1), [(0, .1, 0), (.6, .24, 0), (1, .13, 0)], fade, .016)
    eye(g, *eye_at)
    return make(name, g)


def fishes():
    orange, purple, yellow = lin("#ff6a10"), lin("#8a2fd0"), lin("#ffd21c")

    def clown(u, dx, dy, p):
        z = p[2] + .05 * abs(dx)
        c = orange * (1.1 if dy > -.3 else 1.35)
        for z0, w in ((.36, .07), (-.06, .09), (-.6, .05)):
            d = abs(z - z0)
            if d < w:
                return WHITE
            if d < w + .035:
                return BLACK
        return c

    def royal(u, dx, dy, p):
        k = float(smooth(-.12, .12, p[2] + .25 * dy))
        return mix(yellow, purple, k) * (1 + .15 * dy)

    def banner(u, dx, dy, p):
        z = p[2]
        if z > .58 or -.02 < z < .25 or -.62 < z < -.42:
            return BLACK * 1.5
        return mix(WHITE, yellow, float(smooth(-.2, -.45, z)))

    def blue(u, dx, dy, p):
        if p[2] < -.55:
            return yellow
        k = abs(p[1] - .05 - .12 * math.sin(p[2] * 5))
        return BLACK * 2 if (k < .055 and p[2] < .35) else lin("#1560e8")

    slim = [(-.78, 0, .02, .05, .05), (-.6, 0, .05, .11, .11), (-.2, 0, .13, .27, .27), (.2, 0, .17, .31, .30),
            (.5, -.01, .14, .22, .22), (.7, -.03, .08, .11, .10), (.79, -.04, .01, .02, .02)]
    deep = [(-.76, 0, .02, .06, .06), (-.55, 0, .05, .18, .18), (-.1, 0, .11, .46, .46), (.22, 0, .13, .45, .44),
            (.5, -.03, .10, .25, .25), (.74, -.06, .05, .09, .09), (.92, -.08, .01, .025, .025)]
    snout = [(-.78, 0, .02, .05, .05), (-.55, 0, .05, .14, .14), (-.1, 0, .12, .29, .30), (.3, 0, .14, .28, .28),
             (.55, -.02, .10, .16, .16), (.8, -.05, .045, .055, .055), (.95, -.055, .012, .015, .015)]
    reef_fish("fish_clown", slim, clown, "#ff7a1c", (.105, .07, .53, .052))
    reef_fish("fish_royal", snout, royal, "#ffcf2e", (.092, .06, .52, .05, "#ff9ad0"))
    reef_fish("fish_banner", deep, banner, "#e9ecf0", (.085, .06, .52, .05), True)
    reef_fish("fish_blue", deep, blue, "#ffd028", (.085, .06, .54, .048))


# ---------------------------------------------------------------- big animals
def whale():
    top, belly = lin("#33506b"), lin("#b9cbd4")
    g = Geo()

    def col(u, dx, dy, p):
        line = -.25 + .2 * math.sin(p[2] * .9)
        k = float(smooth(line - .12, line + .14, dy + n3(p, .9) * .28))
        c = mix(belly, top, k)
        if dy < line and p[2] > -.5:  # throat grooves
            c = c * (.62 if (dx * 13) % 1 < .32 else 1)
        return c * (1 + .35 * n3(p, 3.2))

    g.loft([(-5.6, .15, .05, .10, .10), (-4.6, .1, .20, .28, .26), (-3, 0, .55, .62, .6), (-1, -.05, 1.02, .95, 1.02),
            (1, -.08, 1.2, 1.0, 1.2), (2.6, -.05, 1.1, .82, 1.08), (3.9, -.02, .82, .52, .8), (4.7, -.05, .48, .26, .42),
            (5.05, -.08, .06, .05, .07)], col, 84, 40)
    g.fin((0, .75, -2.2), (0, .55, -.6), (0, 0, 1), [(0, 1.1, 0), (.5, .6, -.1), (1, .12, -.25)], top, .08)
    eye(g, .86, -.02, 3.35, .07, "#5a4a3a")
    body = make("whale", g)
    for s, nm in ((-1, "R"), (1, "L")):
        f = Geo()
        f.fin((0, 0, 0), (s * 2.6, -.7, -1.0), (0, 0, 1),
              [(0, .62, 0), (.3, .78, -.05), (.7, .56, -.12), (1, .1, -.3)], lambda t, c: mix(top, belly, .25 + .3 * t), .12, 12)
        make("whale_fin" + nm, f, body, (s * .95, -.45, 1.9))
    t = Geo()
    for s in (-1, 1):
        t.fin((0, 0, 0), (s * 1.75, .1, -.75), (0, 0, 1),
              [(0, .85, -.1), (.4, .8, -.1), (.75, .5, -.15), (1, .06, -.3)], top, .09, 12)
    make("whale_fluke", t, body, (0, .15, -5.4))


def turtle():
    skin, spot, cream = lin("#6d8a4a"), lin("#3c5230"), lin("#e6d8a4")
    a, b = lin("#8a4a1c"), lin("#d9a24a")
    centers = [(0, z) for z in (.62, .22, -.2, -.6)] + [(s * .48, z) for s in (-1, 1) for z in (.42, 0, -.42)]
    g = Geo()
    rows, cols = [], []
    for i in range(37):
        t = i / 36
        rr = math.sin(t * math.pi / 2)
        ring, rc = [], []
        for j in range(64):
            an = TAU * j / 64
            x, z = math.cos(an) * rr, math.sin(an) * rr
            x2, z2 = x * .80, z * (1.0 if z > 0 else 1.12)
            d = sorted(math.hypot((x2 - cx) * 1.1, z2 - cz) for cx, cz in centers)
            edge = float(smooth(.015, .07, d[1] - d[0])) if rr < .86 else float(smooth(.05, .3, abs(((an / TAU * 24) % 1) - .5) * 2))
            y = .46 * math.sqrt(max(0, 1 - rr ** 2.3)) + edge * .025
            ring.append((x2, y, z2))
            streak = .5 + .5 * math.sin(d[0] * 40 + math.atan2(z2, x2) * 9)
            rc.append(mix(b * 1.15, mix(a, b, .35 * streak), edge))
        rows.append(ring)
        cols.append(rc)
    g.grid(rows, cols, True, True, False)
    rows2 = [[(x * k, -.02 - .16 * (1 - k), z * k) for x, _, z in rows[-1]] for k in (1, .8, .4, .02)]
    g.grid(rows2, [[cream * (.7 + .3 * k)] * 64 for k in (1, .8, .4, .02)], True, False, True)

    def scales(p):
        cell = noise.voronoi(Vector(p) * 9)[0]
        return mix(cream * .85, skin if n3(p, 4) > -.1 else spot, float(smooth(.03, .16, cell[1] - cell[0])))
    g.loft([(.85, .08, .17, .13, .13), (1.05, .12, .17, .14, .13), (1.28, .16, .21, .18, .16), (1.48, .14, .17, .15, .14),
            (1.62, .09, .08, .07, .06), (1.66, .07, .01, .01, .01)], lambda u, dx, dy, p: cream if dy < -.55 else scales(p), 26, 24)
    eye(g, .175, .2, 1.42, .045, "#3a2c18")
    g.fin((0, .02, -1.05), (0, 0, -.22), (1, 0, 0), [(0, .2, 0), (1, .03, 0)], skin, .04)
    body = make("turtle", g)
    for s, nm in ((-1, "R"), (1, "L")):
        for part, root, span, secs in (
            ("front", (s * .58, .02, .62), (s * 1.05, 0, -.55), [(0, .3, 0), (.25, .4, .03), (.6, .33, -.03), (.9, .18, -.12), (1, .04, -.16)]),
            ("back", (s * .48, 0, -.78), (s * .45, 0, -.42), [(0, .2, 0), (.5, .3, 0), (1, .1, -.05)])):
            f = Geo()
            c0 = np.array(span, float)
            rows, cols = [], []
            for i in range(15):  # resampled so the scale pattern reads
                t = i / 14
                ln = np.interp(t, [q[0] for q in secs], [q[1] for q in secs])
                off = np.interp(t, [q[0] for q in secs], [q[2] for q in secs])
                mid = c0 * t
                ring = [(mid[0], math.sin(TAU * j / 16) * .055 * (1.1 - .8 * t), mid[2] + off + math.cos(TAU * j / 16) * ln / 2) for j in range(16)]
                rows.append(ring)
                cols.append([scales((p[0] + root[0], p[1], p[2])) for p in ring])
            f.grid(rows, cols, True, True, True)
            make(f"turtle_{part}{nm}", f, body, root)


def angler():
    hide, lip, dark = lin("#3a3358"), lin("#6d4a78"), lin("#14060f")
    g = Geo()

    def col(u, dx, dy, p):
        if u > .80:
            return dark
        c = mix(hide, lip, float(smooth(.62, .8, u)))
        return c * (1 + .55 * n3(p, 5)) * (1.0 if dy > -.4 else 1.5)
    g.loft([(-1.35, 0, .04, .12, .12), (-1.0, 0, .14, .2, .2), (-.5, 0, .5, .55, .5), (0, 0, .78, .8, .74), (.45, -.03, .82, .8, .8),
            (.78, -.10, .74, .62, .72), (.92, -.16, .64, .42, .62), (.86, -.18, .55, .34, .53), (.5, -.15, .45, .3, .42), (.1, -.1, .1, .08, .1)],
           col, 70, 36)
    tooth = lin("#e9eccb")
    for up in (1, -1):
        for i in range(9):
            a = (i + .5) / 9 * math.pi
            x = math.cos(a) * .60
            y = -.17 + up * math.sin(a) * (.38 if up > 0 else .57)
            L = (.15 + .16 * ((i * 7) % 3) / 2) * (1 if up > 0 else 1.25)
            g.tube([(x, y, .9), (x * .97, y - up * L * .55, .97), (x * .93, y - up * L, .93)], [.042, .028, .003], tooth, 6)
    eye(g, .56, .42, .56, .15, "#7fe0c0")
    f = lambda t, c: mix(hide, lip, t) * (1 + .3 * c)
    g.fin((0, 0, -1.25), (0, 0, -.62), (0, 1, 0), [(0, .25, 0), (.5, .72, 0), (1, .85, 0)], f, .035)
    g.fin((0, .6, -.45), (0, .42, -.3), (0, 0, 1), [(0, .7, 0), (.6, .6, -.05), (1, .3, -.1)], f, .035)
    for s in (-1, 1):
        g.fin((s * .7, -.2, -.05), (s * .5, -.15, -.35), (0, 1, 0), [(0, .2, 0), (.6, .5, 0), (1, .42, 0)], f, .03)
    # lure stalk ends at (0, 1.42, 1.32); the LED is built in three.js
    path = [(0, .74 + .72 * math.sin(t * math.pi * .62), .25 + 1.1 * t) for t in np.linspace(0, 1, 16)]
    g.tube(path, np.linspace(.05, .02, 16), lip, 8)
    make("angler", g)
    return [round(float(c), 3) for c in path[-1]]


def bass():
    back, side, belly = lin("#3d5a26"), lin("#93a552"), lin("#eee9cf")
    g = Geo()

    def col(u, dx, dy, p):
        if u > .87:
            return lin("#7d2430")
        c = mix(side, back, float(smooth(.15, .7, dy)))
        c = mix(belly, c, float(smooth(-.55, -.15, dy)))
        if abs(dy - .02 + .25 * n3(p, 6)) < .17 and p[2] < .8:
            c = back * .45
        scale = .5 + .5 * math.sin(p[2] * 52 + math.sin(p[1] * 42) * 1.5)
        return c * (.82 + .3 * scale if p[2] < .75 else 1)
    g.loft([(-1.35, .02, .04, .13, .13), (-1.0, .02, .08, .19, .18), (-.4, .02, .19, .42, .4), (.15, 0, .25, .5, .5), (.65, 0, .25, .43, .46),
            (1.0, .0, .21, .32, .38), (1.3, .0, .16, .22, .30), (1.42, .02, .13, .18, .27), (1.36, .02, .09, .13, .2), (1.0, 0, .02, .02, .03)],
           col, 90, 30)
    fc = lambda t, c: mix(back, side, .5 + .4 * math.sin(c * 14)) * (1 - .2 * t)
    g.fin((0, .02, -1.28), (0, 0, -.55), (0, 1, 0), [(0, .28, 0), (.5, .75, 0), (1, 1.02, 0)], fc, .03, 14)
    g.fin((0, .4, .35), (0, .42, -.22), (0, 0, 1), [(0, .72, 0), (.6, .6, -.05), (1, .25, -.05)], fc, .03, 14)
    g.fin((0, .3, -.5), (0, .4, -.2), (0, 0, 1), [(0, .62, 0), (.6, .52, -.06), (1, .22, -.1)], fc, .03, 14)
    g.fin((0, -.32, -.55), (0, -.34, -.2), (0, 0, 1), [(0, .5, 0), (.6, .4, -.05), (1, .16, -.1)], fc, .03, 14)
    g.fin((0, -.42, .5), (0, -.3, -.25), (0, 0, 1), [(0, .28, 0), (.6, .28, -.05), (1, .1, -.1)], fc, .03, 14)
    g.fin((.2, -.05, .6), (.22, -.12, -.36), (0, 1, 0), [(0, .13, 0), (.6, .32, 0), (1, .2, 0)], fc, .025, 14)
    eye(g, .185, .13, 1.12, .07, "#e0a030")
    make("bass", g)
    p = Geo()
    wood, dark = lin("#7a4522"), lin("#4b2612")
    rows, cols = [], []
    for z, k in ((-.1, 1), (.04, 1), (.10, .955), (.10, .91), (.06, .88), (.06, .02)):
        ring, rc = [], []
        for j in range(72):
            a = TAU * j / 72
            sq = (abs(math.cos(a)) ** 3.2 + abs(math.sin(a)) ** 3.2) ** (-1 / 3.2)
            x, y = math.cos(a) * sq * 2.25 * k, math.sin(a) * sq * (1.0 - .0 * k) * k
            ring.append((x, y, z))
            rc.append(mix(dark, wood, .5 + .5 * n3((x * .6, y * 7, z), 1.4)) if k < .9 else dark)
        rows.append(ring)
        cols.append(rc)
    p.grid(rows, cols, True, True, True)
    make("plaque", p, angle=35)


def serpent():
    """A ribbed, many-humped sea serpent. Eyeballs are added in three.js so they can track the cursor."""
    g1, g2, bel = lin("#5f8f3c"), lin("#2e5a34"), lin("#c9cf86")

    def ribs(k0, n, scale=1):
        def f(k, a):
            r = .5 + .5 * math.cos(k * n * TAU)
            c = mix(g2, g1, r)
            return mix(c, bel, float(smooth(.35, .9, math.cos(a - k0))) * .8)
        return f

    def hump(cx, R, r, n, z=0):
        ts = np.linspace(-.18, 1.18, n * 8)
        path = [(cx + math.cos(math.pi * (1 - t)) * R, math.sin(math.pi * t) * R * 1.25, z) for t in ts]
        rad = [r * (1 + .10 * math.cos(i / 8 * TAU)) for i in range(len(ts))]
        return path, rad, n * 1.0
    for i, (cx, R, r, n) in enumerate(((1.2, 1.45, .62, 17), (4.6, 1.1, .48, 15), (7.3, .75, .34, 12))):
        g = Geo()
        path, rad, k = hump(cx, R, r, n)
        g.tube(path, rad, ribs(math.pi / 2, k), 22)
        make(f"serpent_hump{i}", g)
    # tail tip
    g = Geo()
    ts = np.linspace(0, 1, 60)
    g.tube([(9.2 + .5 * math.sin(t * 2.6), -.3 + 1.6 * t, 0) for t in ts], [.24 * (1 - t) ** .7 + .01 + .015 * math.cos(t * 9 * TAU) for t in ts], ribs(0, 9), 16)
    make("serpent_tail", g)
    # neck and head
    g = Geo()
    ts = np.linspace(0, 1, 120)
    path = [(-2.6 - .55 * math.sin(t * 3.0), -.5 + 4.0 * t, .0 + .9 * t ** 3) for t in ts]
    rad = [(.62 - .16 * t) * (1 + .09 * math.cos(t * 15 * TAU)) for t in ts]
    g.tube(path, rad, lambda k, a: mix(mix(g2, g1, .5 + .5 * math.cos(k * 15 * TAU)), bel, float(smooth(.3, .95, math.sin(a))) * .0), 22)
    hx, hy, hz = path[-1]

    def skin(u, dx, dy, p):
        if u > .86:
            return lin("#7a2338")
        return mix(bel, mix(g1, g2, .5 + .5 * n3(p, 6)), float(smooth(-.5, .1, dy)))
    h = Geo()
    h.loft([(-.75, 0, .1, .1, .1), (-.55, 0, .45, .42, .4), (0, 0, .68, .55, .52), (.6, -.08, .7, .42, .46), (1.1, -.16, .62, .30, .38),
            (1.4, -.2, .46, .2, .27), (1.36, -.2, .38, .10, .17), (.9, -.2, .3, .05, .10)], skin, 60, 30)
    for s in (-1, 1):
        h.sphere((s * .17, .04, 1.36), .05, g2 * .4, 8, 6)
        h.fin((s * .55, .05, -.2), (s * .75, .35, -.45), (0, 1, 0), [(0, .3, 0), (.5, .6, 0), (1, .25, .1)], lambda t, c: mix(g1, lin("#e08a3a"), t), .03, 12)
    neck = make("serpent_neck", g)
    make("serpent_head", h, neck, (hx, hy, hz))
    return [round(float(c), 3) for c in (hx, hy, hz)]


# ---------------------------------------------------------------- props
def chest():
    w1, w2, gold = lin("#6e3f1d"), lin("#8d5527"), lin("#e2ad35")
    b = Geo()
    for i in range(4):
        box(b, (0, .13 + i * .235, .62), (2.0, .22, .1), w1 if i % 2 else w2)
        box(b, (0, .13 + i * .235, -.62), (2.0, .22, .1), w1 if i % 2 else w2)
        for s in (-1, 1):
            box(b, (s * .97, .13 + i * .235, 0), (.1, .22, 1.2), w2 if i % 2 else w1)
    box(b, (0, .06, 0), (1.95, .1, 1.25), w1)
    for x in (-.72, .72):
        box(b, (x, .5, .68), (.17, 1.0, .07), gold)
    for x in (-1, 1):
        for z in (-.64, .64):
            box(b, (x, .5, z), (.13, 1.02, .13), gold)
    box(b, (0, .93, .69), (2.1, .1, .08), gold)
    body = make("chest", b, bevel=.018, angle=35)
    # lid pivots on the back edge
    l = Geo()
    N = 10
    for i in range(N):
        a0, a1 = math.pi * i / N, math.pi * (i + 1) / N
        for x0, x1, r, c in ((-1, 1, .66, w1 if i % 2 else w2), (-.81, -.63, .71, gold), (.63, .81, .71, gold), (-1.05, -.93, .7, gold), (.93, 1.05, .7, gold)):
            v = []
            for x in (x0, x1):
                for rr in (r - .1, r):
                    for a in (a0, a1):
                        v.append((x, math.sin(a) * rr * .8, .66 + math.cos(a) * rr))
            l.add(v, [(0, 1, 3, 2), (4, 6, 7, 5), (2, 3, 7, 6), (0, 4, 5, 1), (0, 2, 6, 4), (1, 5, 7, 3)], [c] * 8)
    for x in (-.96, .96):
        ring = [(x, math.sin(math.pi * k / 16) * .6 * .8, .66 + math.cos(math.pi * k / 16) * .6) for k in range(17)]
        l.add(ring, [tuple(range(17))], [w1 * .8] * 17)
    box(l, (0, .02, 1.36), (.34, .36, .1), gold)
    make("chest_lid", l, body, (0, 1.0, -.66), angle=35)
    # pile of coins
    c = Geo()
    rng = np.random.default_rng(4)
    for _ in range(95):
        x, z = rng.uniform(-.82, .82), rng.uniform(-.48, .48)
        y = .80 + .26 * (1 - (x / .95) ** 2) * (1 - (z / .62) ** 2) + rng.uniform(-.03, .05)
        n = Vector((rng.normal(0, .35), 1, rng.normal(0, .35))).normalized()
        a = n.cross(Vector((1, 0, 0))).normalized()
        b2 = n.cross(a)
        rows = [[tuple(Vector((x, y, z)) + n * h + (a * math.cos(TAU * j / 14) + b2 * math.sin(TAU * j / 14)) * .125) for j in range(14)] for h in (-.018, .018)]
        c.grid(rows, [[gold * rng.uniform(.9, 1.3)] * 14] * 2, True, True, True)
    make("chest_gold", c, body, angle=35)


def crt():
    beige, shade, dark = lin("#d9cfb4"), lin("#b7ab8c"), lin("#2a2a2c")
    g = Geo()
    # bezel built as four bars so the screen sits recessed
    for x in (-1.06, 1.06):
        box(g, (x, 1.45, .52), (.28, 1.98, .36), beige)
    box(g, (0, 2.33, .52), (2.4, .24, .36), beige)
    box(g, (0, .6, .52), (2.4, .32, .36), beige)
    box(g, (0, 1.46, -.32), (2.34, 1.92, 1.36), shade, (1, 1), (.62, .66))
    box(g, (0, .34, .05), (.8, .26, .8), shade, (.7, .7))
    box(g, (0, .16, .1), (1.5, .14, 1.2), beige, (.9, .9))
    box(g, (0, 1.46, .36), (1.95, 1.6, .04), dark)
    cyl(g, (.95, .6, .71), .055, .05, lin("#7cf04a"), "z", 14)
    for i in range(3):
        cyl(g, (.45 + i * .15, .6, .71), .04, .05, shade, "z", 12)
    for i in range(7):  # vents
        box(g, (-.45 + i * .15, 2.31, -.15), (.07, .08, .7), dark)
    # keyboard and mouse
    box(g, (-.12, .1, 1.45), (2.1, .14, .74), beige, (.97, .92))
    for r in range(4):
        for k in range(14):
            box(g, (-1.02 + k * .138, .195, 1.2 + r * .155), (.115, .07, .125), shade if (r == 3 and 3 < k < 9) or k in (0, 13) else beige * 1.12, (.8, .8))
    g.sphere((1.35, .09, 1.45), .2, beige, 18, 10, (.8, .6, 1.2))
    make("crt", g, bevel=.022, angle=35)


def printer():
    """Enclosed desktop 3D printer. Moving parts are separate nodes."""
    body, grey, dark, acc = lin("#3b4048"), lin("#9aa3ad"), lin("#17191d"), lin("#19c37d")
    g = Geo()
    for x in (-1, 1):
        for z in (-.95, .95):
            box(g, (x * .98, 1.2, z), (.16, 2.4, .16), body)
    box(g, (0, .16, 0), (2.12, .32, 2.06), body)
    for z in (-.95, .95):
        box(g, (0, 2.32, z), (2.12, .2, .16), body)
    for x in (-.98, .98):
        box(g, (x, 2.32, 0), (.16, .2, 2.06), body)
    box(g, (0, 1.25, -.97), (1.9, 2.0, .06), dark)
    box(g, (-.62, .17, 1.05), (.62, .2, .04), acc)
    cyl(g, (.0, 1.2, -.72), .035, 1.9, grey)
    for x in (-.6, .6):
        cyl(g, (x, 1.2, -.72), .03, 1.9, grey)
    cyl(g, (.55, 2.78, -.35), .42, .2, dark, "x", 28)
    cyl(g, (.55, 2.78, -.35), .34, .26, acc, "x", 28)
    root = make("printer", g, bevel=.02, angle=35)
    b = Geo()
    box(b, (0, 0, 0), (1.5, .07, 1.4), lin("#c98a3a"))
    box(b, (0, -.08, -.3), (1.6, .1, .8), dark)
    make("printer_bed", b, root, (0, .7, .05), bevel=.012, angle=35)
    a = Geo()
    cyl(a, (0, 0, 0), .035, 1.86, grey, "x", 14)
    cyl(a, (0, -.12, 0), .035, 1.86, grey, "x", 14)
    gantry = make("printer_gantry", a, root, (0, 2.08, .05), angle=35)
    h = Geo()
    box(h, (0, -.05, .1), (.34, .42, .3), grey)
    box(h, (0, -.03, .26), (.2, .2, .03), acc)
    cyl(h, (0, -.33, .1), .02, .14, lin("#d8a24a"), "y", 12, .07)
    make("printer_head", h, gantry, bevel=.015, angle=35)


def clam():
    c1, c2 = lin("#e8a6c0"), lin("#8c5aa8")
    for nm, up in (("clam_bottom", -1), ("clam_top", 1)):
        g = Geo()
        for inner in (0, 1):
            rows, cols = [], []
            for i in range(16):
                r = i / 15
                ring, rc = [], []
                for j in range(65):
                    a = math.pi * j / 64
                    rib = math.cos(a * 18)
                    R = r * (1 + .05 * rib * r)
                    y = (.42 * math.sin(math.pi * min(1, r * .5 + .5)) * (1 - inner * .15) + .03 * rib * r) * up
                    y = up * (.40 * math.sqrt(max(0, 1 - r ** 2)) * r ** .4 + .05 * rib * r * (1 - r * .3) - inner * .035)
                    ring.append((math.cos(a) * R * .95, y, math.sin(a) * R))
                    rc.append(lin("#fff0ea") if inner else mix(c2, c1, .5 + .5 * rib) * (.7 + .4 * r))
                rows.append(ring)
                cols.append(rc)
            g.grid(rows, cols, False)
        make(nm, g)


def corals():
    rng = np.random.default_rng(11)

    def branch(g, p, d, r, depth, color, tip):
        n = 5
        pts = [np.array(p, float)]
        for i in range(n):
            d = d + rng.normal(0, .12, 3)
            d = d / np.linalg.norm(d)
            pts.append(pts[-1] + d * (.17 + .05 * depth))
        c0, c1 = mix(tip, color, min(1, depth / 3)), mix(tip, color, min(1, (depth - 1) / 3))
        g.tube(pts, np.linspace(r, r * .72, n + 1), lambda k, a: mix(c0, c1, k), 7)
        if depth <= 0:
            g.sphere(pts[-1], r * .8, tip, 7, 5)
            return
        for _ in range(3 if depth > 1 else 2):
            nd = d + rng.normal(0, .55, 3)
            nd[1] = abs(nd[1]) * .8 + .35
            branch(g, pts[-1], nd / np.linalg.norm(nd), r * .72, depth - 1, color, tip)
    g = Geo()
    for k in range(3):
        a = TAU * k / 3
        branch(g, (.12 * math.cos(a), -.1, .12 * math.sin(a)), np.array([.45 * math.cos(a), 1, .45 * math.sin(a)]), .10, 3, lin("#b81f4c"), lin("#ffc0b0"))
    make("coral_branch", g)
    # tube sponges
    g = Geo()
    for _ in range(9):
        a, d, h = rng.uniform(0, TAU), rng.uniform(0, .38), rng.uniform(.5, 1.35)
        x, z, r = math.cos(a) * d, math.sin(a) * d, rng.uniform(.11, .17)
        ks = [0, .3, .7, .95, 1, .98, .6]
        rs = [.8, .85, 1, 1.2, 1.1, .85, .7]
        rows, cols = [], []
        for k, q in zip(ks, rs):
            rows.append([(x * (1 + k * .8) + math.cos(TAU * j / 16) * r * q, -.05 + h * k, z * (1 + k * .8) + math.sin(TAU * j / 16) * r * q) for j in range(16)])
            cols.append([mix(lin("#c26a10"), lin("#ffd84a"), k) * (.25 if (q < .8 and k == .6) else 1)] * 16)
        g.grid(rows, cols, True, True, True)
    make("coral_tube", g)
    # brain coral
    g = Geo()
    rows, cols = [], []
    for i in range(40):
        t = i / 39 * math.pi * .55
        ring, rc = [], []
        for j in range(80):
            a = TAU * j / 80
            d = (math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a))
            w = math.sin(n3(d, 2.6) * 26)
            r = .7 * (1 + .045 * w)
            ring.append((d[0] * r, d[1] * r * .8 - .05, d[2] * r))
            rc.append(mix(lin("#3d7a34"), lin("#cfe87a"), .5 + .5 * w))
        rows.append(ring)
        cols.append(rc)
    g.grid(rows, cols, True, True, False)
    make("coral_brain", g)
    # rocks
    for i, sq in enumerate((.62, .9)):
        g = Geo()
        rows, cols = [], []
        for a_ in range(25):
            t = math.pi * min(max(a_ / 24, .01), .99)
            ring, rc = [], []
            for j in range(36):
                a = TAU * j / 36
                d = (math.sin(t) * math.cos(a), math.cos(t), math.sin(t) * math.sin(a))
                q = (d[0] + i * 9, d[1], d[2])
                r = 1 + .42 * n3(q, 1.3) + .16 * n3(q, 3.4) + .05 * n3(q, 9)
                ring.append((d[0] * r, d[1] * r * sq, d[2] * r))
                rc.append(mix(lin("#54626e"), lin("#a5a596"), float(np.clip(.5 + n3(q, 4) + .3 * d[1], 0, 1))))
            rows.append(ring)
            cols.append(rc)
        g.grid(rows, cols, True, True, True)
        make(f"rock{i}", g)


# ---------------------------------------------------------------- run
def build(only=None):
    report = {}
    jobs = {
        "tiki_wood": lambda: tiki("wood", 7), "tiki_stone": lambda: tiki("stone", 3),
        "fish": fishes, "whale": whale, "turtle": turtle, "angler": angler, "bass": bass,
        "serpent": serpent, "chest": chest, "crt": crt, "printer": printer, "clam": clam, "coral": corals,
    }
    for name, fn in jobs.items():
        if only and name not in only:
            continue
        clear()
        extra = fn()
        report[name] = export(name)
        if isinstance(extra, list):
            report[name]["anchor"] = extra
    return report


if __name__ == "__main__" or globals().get("RUN", True):
    result = build(globals().get("ONLY") or os.environ.get("ONLY", "").split())
    print(result)
