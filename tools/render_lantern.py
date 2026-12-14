"""Build the original transparent layers for Quiet Light in Blender.

Run in a new background instance. Example:
blender -b -P tools/render_lantern.py -- lantern 1856
Each invocation writes to the current directory. The high-resolution lamp
also produces an editable .blend file, which isn't part of the site build.
"""

import os
import random as r
import sys
from math import cos, sin, hypot, pi, tau, sqrt
import bpy as b
from mathutils import Vector as V, noise

argv = sys.argv[sys.argv.index("--") + 1 :]
if not b.app.background or len(argv) != 2 or argv[0] not in ("lantern", "ground", "lamp", "fern", "stone"):
    raise SystemExit("Run Blender in background mode with -- {lantern,ground,lamp,fern,stone} PIXELS")
layer = argv[0]
q = int(argv[1])
r.seed(243)
rand, un = r.random, r.uniform
b.ops.wm.read_factory_settings(use_empty=True)
sc = b.context.scene
sc.render.engine = "CYCLES"
sc.cycles.samples = 6 if q < 750 else (22 if layer == "fern" else 44)
sc.cycles.use_denoising = False
sc.cycles.max_bounces = 4
sc.cycles.transparent_max_bounces = 10
sc.cycles.sample_clamp_indirect = 4
sc.render.film_transparent = True
sc.render.resolution_x = sc.render.resolution_y = q
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = "PNG"
sc.render.image_settings.color_mode = "RGBA"
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.world = b.data.worlds.new("Night")
sc.world.use_nodes = True
sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.062, 0.083, 0.101, 1)


def mat(name, c, m=0, rough=0.42, bump=0, emit=0):
    a = b.data.materials.new(name)
    a.use_nodes = True
    n = a.node_tree.nodes
    links = a.node_tree.links
    p = n["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*c, 1)
    p.inputs["Metallic"].default_value = m
    p.inputs["Roughness"].default_value = rough
    if emit:
        p.inputs["Emission Color"].default_value = (*c, 1)
        p.inputs["Emission Strength"].default_value = emit
    if bump:
        tex = n.new("ShaderNodeTexNoise")
        tex.inputs["Scale"].default_value = 41
        tex.inputs["Detail"].default_value = 4
        b1 = n.new("ShaderNodeBump")
        b1.inputs["Strength"].default_value = 0.31
        b1.inputs["Distance"].default_value = bump
        links.new(tex.outputs["Fac"], b1.inputs["Height"])
        links.new(b1.outputs[0], p.inputs["Normal"])
        ramp = n.new("ShaderNodeValToRGB")
        ramp.color_ramp.elements[0].position = 0.2
        ramp.color_ramp.elements[0].color = (*[x * 0.22 for x in c], 1)
        ramp.color_ramp.elements[1].position = 0.77
        ramp.color_ramp.elements[1].color = (*[x * 1.52 for x in c], 1)
        links.new(tex.outputs[0], ramp.inputs[0])
        links.new(ramp.outputs[0], p.inputs["Base Color"])
    return a


bronze = mat("Weathered brass", (0.43, 0.208, 0.072), 0.9, 0.26, 0.004)
gold = mat("Brushed edges", (0.77, 0.404, 0.12), 0.9, 0.235, 0.0015)
metal = mat("Blackened copper", (0.081, 0.056, 0.031), 0.86, 0.31, 0.009)
black = mat("Air slots", (0.006, 0.004, 0.002), 0.1)
glass = mat("Borosilicate", (0.04, 0.04, 0.04))
n = glass.node_tree.nodes
l = glass.node_tree.links
f = n.new("ShaderNodeFresnel")
f.inputs[0].default_value = 1.27
mix = n.new("ShaderNodeMixShader")
trans = n.new("ShaderNodeBsdfTransparent")
p = n["Principled BSDF"]
p.inputs["Base Color"].default_value = (0.92, 0.88, 0.76, 1)
p.inputs["Metallic"].default_value = 1
p.inputs["Roughness"].default_value = 0.085
l.new(f.outputs[0], mix.inputs[0])
l.new(trans.outputs[0], mix.inputs[1])
l.new(p.outputs[0], mix.inputs[2])
l.new(mix.outputs[0], n["Material Output"].inputs[0])
fire = mat("Wick", (1, 0.41, 0.056), emit=48)
soil = mat("Stone", (0.052, 0.031, 0.023), 0, 0.92, 0.07)
forest = mat("Moss beds", (0.09, 0.124, 0.022), 0, 0.86, 0.036)
blades = [
    mat("Leaves" + str(i), c, 0, 0.49)
    for i, c in enumerate(
        [
            (0.18, 0.24, 0.046),
            (0.36, 0.39, 0.083),
            (0.053, 0.102, 0.017),
            (0.11, 0.18, 0.025),
            (0.045, 0.078, 0.018),
            (0.081, 0.14, 0.026),
            (0.25, 0.275, 0.047),
        ]
    )
]


def mesh(name, verts, faces, material, smooth=True):
    m = b.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.update()
    obj = b.data.objects.new(name, m)
    sc.collection.objects.link(obj)
    if isinstance(material, list):
        for mat in material:
            m.materials.append(mat)
    else:
        m.materials.append(material)
    if smooth:
        for face in m.polygons:
            face.use_smooth = True
    return obj


def ring(name, profile, m, x=0, y=0, N=96):
    """Revolve a radius-height profile around the vertical axis."""
    pts = [
        (x + radius * cos(i * tau / N), y + radius * sin(i * tau / N), z)
        for radius, z in profile
        for i in range(N)
    ]
    faces = [
        (k + i, k + (i + 1) % N, k + N + (i + 1) % N, k + i + N)
        for k in range(0, len(pts) - N, N)
        for i in range(N)
    ]
    return mesh(name, pts, faces, m)


def bead(rad, z, w, m):
    return ring(
        "Milled rim",
        [(rad + cos(i * tau / 10) * w, z + sin(i * tau / 10) * w) for i in range(11)],
        m,
    )


def pipe(points, radius, m, kind="BEZIER"):
    c = b.data.curves.new("Tube", "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 10
    c.bevel_depth = radius
    c.bevel_resolution = 3
    spline = c.splines.new(kind)
    if kind == "BEZIER":
        spline.bezier_points.add(len(points) - 1)
        for p, co in zip(spline.bezier_points, points):
            p.co = co
            p.handle_left_type = p.handle_right_type = "AUTO"
    else:
        spline.points.add(len(points) - 1)
        for p, co in zip(spline.points, points):
            p.co = (*co, 1)
    obj = b.data.objects.new("Fillet", c)
    sc.collection.objects.link(obj)
    c.materials.append(m)
    return obj


def sphere(pos, scale, m):
    b.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, location=pos)
    o = b.context.object
    o.scale = scale
    o.data.materials.append(m)
    for p in o.data.polygons:
        p.use_smooth = True
    return o


def lantern():
    ring(
        "Foot",
        [
            (0, 0),
            (0.391, 0),
            (0.406, 0.01),
            (0.424, 0.032),
            (0.421, 0.061),
            (0.395, 0.08),
            (0.39, 0.17),
            (0.366, 0.217),
            (0.306, 0.25),
            (0.25, 0.269),
            (0.14, 0.28),
            (0, 0.281),
        ],
        metal,
    )
    for rr, z, w in [
        (0.418, 0.048, 0.009),
        (0.394, 0.087, 0.007),
        (0.39, 0.17, 0.008),
        (0.309, 0.251, 0.006),
        (0.256, 0.276, 0.014),
        (0.256, 0.312, 0.011),
        (0.27, 0.359, 0.009),
    ]:
        bead(rr, z, w, gold)
    ring("Fuel tank", [(0.395, 0.089), (0.397, 0.093), (0.397, 0.158), (0.393, 0.162)], bronze)
    ring(
        "Chamber",
        [
            (0.26, 0.265),
            (0.263, 0.29),
            (0.26, 0.32),
            (0.265, 0.362),
            (0.24, 0.366),
            (0.204, 0.366),
            (0.14, 0.39),
            (0.12, 0.43),
            (0.09, 0.49),
            (0, 0.49),
        ],
        metal,
    )
    bead(0.116, 0.445, 0.012, gold)
    bead(0.09, 0.485, 0.012, bronze)
    ring("Jet", [(0.055, 0.46), (0.055, 0.514), (0.041, 0.53), (0, 0.53)], black)
    for i in range(24):
        a = tau * i / 24
        o = sphere((0.264 * sin(a), -0.264 * cos(a), 0.337), (0.016, 0.004, 0.012), black)
        o.rotation_euler.z = a
    ring(
        "Filler",
        [(0.057, 0.195), (0.068, 0.27), (0.076, 0.275), (0.079, 0.312), (0.063, 0.32), (0, 0.32)],
        bronze,
        -0.171,
        -0.258,
        N=48,
    )
    for i in range(28):
        a = tau * i / 28
        pipe(
            [(-0.171 + 0.078 * cos(a), -0.258 + 0.078 * sin(a), z) for z in (0.279, 0.31)],
            0.003,
            gold,
            "POLY",
        )
    pipe([(0.045, 0, 0.38), (0.221, -0.29, 0.35), (0.265, -0.361, 0.35)], 0.012, metal)
    o = sphere((0.279, -0.369, 0.35), (0.065, 0.022, 0.065), gold)
    o.rotation_euler.z = 0.67
    # Double-crimped chimney, wire guard and independent wick.
    chimney = [
        (0.215, 0.347),
        (0.25, 0.366),
        (0.30, 0.401),
        (0.337, 0.445),
        (0.36, 0.509),
        (0.366, 0.58),
        (0.361, 0.667),
        (0.344, 0.75),
        (0.31, 0.894),
        (0.277, 1.04),
        (0.262, 1.14),
        (0.258, 1.238),
        (0.268, 1.269),
        (0.254, 1.276),
        (0.246, 1.24),
        (0.25, 1.139),
        (0.265, 1.036),
        (0.298, 0.89),
        (0.333, 0.746),
        (0.35, 0.665),
        (0.354, 0.583),
        (0.348, 0.512),
        (0.327, 0.451),
        (0.296, 0.41),
        (0.245, 0.378),
        (0.215, 0.36),
    ]
    ring("Hand-blown glass", chimney, glass)
    for s in (-1, 1):
        pipe(
            [
                (s * x, 0, z)
                for x, z in [
                    (0.298, 0.182),
                    (0.446, 0.312),
                    (0.486, 0.61),
                    (0.48, 1.19),
                    (0.459, 1.34),
                    (0.353, 1.42),
                    (0.184, 1.47),
                ]
            ],
            0.063,
            metal,
        )
        pipe(
            [
                (s * x, -0.055, z)
                for x, z in [
                    (0.34, 0.215),
                    (0.446, 0.312),
                    (0.486, 0.61),
                    (0.48, 1.19),
                    (0.459, 1.34),
                    (0.353, 1.42),
                    (0.184, 1.47),
                ]
            ],
            0.0054,
            bronze,
        )
        for z, xx in [(1.26, 0.478), (0.515, 0.485), (0.478, 0.482)]:
            ring(
                "Collar",
                [(0.06, z - 0.017), (0.069, z - 0.014), (0.069, z + 0.013), (0.061, z + 0.017)],
                bronze,
                s * xx,
                0,
                N=36,
            )
        sphere((s * 0.48, -0.054, 1.325), (0.058, 0.025, 0.058), bronze)
        sphere((s * 0.48, -0.081, 1.325), (0.021, 0.012, 0.021), gold)
        for side in (-1, 1):
            pipe(
                [
                    (s * 0.455, 0, 1.19),
                    (s * 0.302, 0.18 * side, 1.02),
                    (0.01 * s, 0.38 * side, 0.61),
                    (-0.176 * s, 0.248 * side, 0.352),
                ],
                0.009,
                bronze,
            )
    pipe(
        [
            (-0.47, -0.073, 1.33),
            (-0.594, -0.017, 1.60),
            (-0.489, 0.05, 1.966),
            (-0.31, 0.10, 2.24),
            (0, 0.13, 2.35),
            (0.31, 0.10, 2.24),
            (0.489, 0.05, 1.966),
            (0.594, -0.017, 1.6),
            (0.47, -0.073, 1.33),
        ],
        0.013,
        bronze,
    )
    for a in range(2):
        pipe([(-0.42, 0, 1.202), (0, (-1) ** a * 0.306, 1.21), (0.42, 0, 1.202)], 0.009, gold)
    ring(
        "Hood",
        [
            (0, 1.214),
            (0.242, 1.214),
            (0.32, 1.224),
            (0.36, 1.25),
            (0.358, 1.272),
            (0.325, 1.285),
            (0.30, 1.326),
            (0.268, 1.381),
            (0.239, 1.4),
            (0.205, 1.456),
            (0.20, 1.57),
            (0.207, 1.596),
            (0.16, 1.62),
            (0, 1.63),
        ],
        metal,
    )
    for rr, z, w in [
        (0.358, 1.253, 0.011),
        (0.307, 1.31, 0.009),
        (0.25, 1.396, 0.009),
        (0.206, 1.488, 0.009),
        (0.211, 1.579, 0.008),
    ]:
        bead(rr, z, w, bronze)
    for i in range(18):
        a = tau * i / 18
        o = sphere((0.202 * sin(a), -0.202 * cos(a), 1.534), (0.022, 0.005, 0.033), black)
        o.rotation_euler.z = a
    ring(
        "Crown",
        [
            (0, 1.599),
            (0.259, 1.607),
            (0.277, 1.619),
            (0.274, 1.638),
            (0.217, 1.669),
            (0.111, 1.71),
            (0.067, 1.715),
            (0.048, 1.767),
            (0, 1.77),
        ],
        bronze,
    )
    bead(0.273, 1.627, 0.008, gold)
    pipe(
        [(0.1 * cos(i * tau / 36), 0, 1.851 + 0.105 * sin(i * tau / 36)) for i in range(37)],
        0.015,
        metal,
        "POLY",
    )
    wick = ring(
        "Flame",
        [
            (0.01, 0.50),
            (0.061, 0.528),
            (0.085, 0.575),
            (0.088, 0.61),
            (0.063, 0.705),
            (0.025, 0.82),
            (0.004, 0.926),
        ],
        fire,
        N=48,
    )
    for v in wick.data.vertices:
        z = v.co.z
        v.co.x += 0.028 * sin((z - 0.55) * 17) + 0.019 * (z - 0.5)


def field(x, y, scale):
    return noise.noise(V((x * scale, y * scale, 2.487)))


def elevation(x, y):
    d = hypot(x, y * 1.14)
    return -0.055 + smooth(0.31, 0.77, d) * (
        0.133 * field(x, y, 2.6)
        + 0.061 * field(x, y, 7.3)
        + 0.024 * field(x, y, 18)
        + 0.013 * field(x, y, 48)
        - 0.17 * max(0, d - 1) ** 1.4
    )


def smooth(a, b, d):
    t = min(1, max(0, (d - a) / (b - a)))
    return t * t * (3 - 2 * t)


def edge(a):
    return (
        1.65
        + 0.162 * sin(3 * a + 1.6)
        + 0.07 * cos(9 * a)
        + 0.08 * cos(4 * a)
        + 0.021 * sin(15 * a)
    )


def pos(a, d):
    x = cos(a) * d * edge(a)
    y = sin(a) * d * edge(a) * 0.885
    return V((x, y, elevation(x, y)))


def earth():
    """Loft the irregular top surface into a taper of rock and trailing roots."""
    N = 236
    vertices = []
    faces = []
    for k in range(136):
        for j in range(N):
            a = tau * j / N
            if k < 101:
                v = pos(a, k * 0.01)
            else:
                t = (k - 100) / 35
                v = pos(a, (1 - t**1.05) ** 0.72)
                v.z -= t**0.63 * (
                    1.04
                    + 0.27 * field(v.x, v.y, 2.3)
                    + 0.16 * field(v.x, v.y, 5.6)
                    + 0.067 * field(v.x, v.y, 17)
                    + 0.05 * field(v.x, v.y, 34)
                )
                v.x += 0.057 * sin(t * 16) * sin(a * 25) * sin(t * pi) + 0.244 * t
                v.y += 0.087 * sin(t * 12) * cos(a * 13) * sin(t * pi)
            vertices.append(v)
            if k > 0:
                i = (k - 1) * N + j
                h = (k - 1) * N + (j + 1) % N
                faces.append((i, N + i, N + h, h))
    ob = mesh("Island", vertices, faces, [forest, soil])
    for face in ob.data.polygons:
        face.material_index = int(face.index > N * 102)
    for i in range(78):
        a = un(0, tau)
        v = pos(a, un(0.79, 0.99))
        v.z -= un(0.034, 0.32)
        b.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1, location=v)
        o = b.context.object
        o.scale = (un(0.05, 0.173), un(0.072, 0.18), un(0.06, 0.32))
        for p in o.data.vertices:
            p.co *= un(0.80, 1.19)
        o.data.materials.append(soil if i % 4 else forest)
    for a in range(74):
        v = pos(un(0, tau), un(0.82, 0.99))
        d = un(0.11, 0.65)
        s = un(1, 7)
        pipe(
            [
                (v.x + 0.031 * sin(s + 0.7 * i), v.y + 0.025 * cos(i * 0.8), v.z - i * d / 9)
                for i in range(10)
            ],
            un(0.002, 0.011),
            forest,
            "POLY",
        )


Z = V((0, 0, 1))


def direction(a):
    return V((cos(a), sin(a), 0))


def moss():
    """Batch the filaments into one mesh, choosing pigment by local height."""
    pts = []
    faces = []
    col = []
    for i in range(13000):
        v = pos(un(0, tau), sqrt(un(0.042, 1.006)))
        group = field(v.x, v.y, 4.7)
        h = un(0.025, 0.075) + group * 0.046
        idx = r.choice([0, 2, 4, 5, 3] if group < 0 else [0, 1, 6, 3])
        for j in range(7):
            d = direction(un(0, tau))
            w = V((-d.y, d.x, 0)) * un(0.003, 0.011)
            p = v + d * rand() * 0.035
            mid = p + (Z + d * 0.24) * h * 0.66
            tip = p + (Z + d * 0.36) * h * un(0.7, 1.68)
            k = len(pts)
            pts.extend((p - w, p + w, mid + w, mid - w, tip))
            faces.extend(((k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 4)))
            col.extend([idx, idx])
    o = mesh("Moss filaments", pts, faces, blades)
    for f, i in zip(o.data.polygons, col):
        f.material_index = i


def frond(p, a, length, upright, sag, wid=0.1, idx=3):
    """Grow paired, folded leaflets along a bent spine."""
    d = direction(a)
    side = V((-d.y, d.x, 0))
    roll = un(-0.26, 0.26)
    bend = un(-0.24, 0.24)

    def spine(t):
        return p + length * (
            (d * (1.2 - 0.43 * upright) + Z * upright) * t + (side * bend - Z * sag) * t * t
        )

    pipe([spine(i / 12) for i in range(13)], length * 0.004, blades[0])
    pts = []
    faces = []
    for i in range(20):
        for st in (-1, 1):
            t = 0.116 + (i + 0.17 * st) * 0.0439
            leaf = spine(t)
            s = sin(t * pi) ** 0.65
            out = side * st + Z * (0.25 + st * roll) + d * 0.3
            tip = length * (out * s * wid + d * 0.04)
            w = length * 0.019 * s * (d + Z * (upright - 2 * sag * t))
            k = len(pts)
            for j in range(9):
                u = j / 8
                v = leaf + tip * u + length * (Z * 0.024 * sin(u * pi) + d * 0.028 * u * u)
                w2 = w * (sin(pi * u) ** 0.7 * (1 if j % 2 else 0.8) + 0.06)
                pts.extend((v - w2, v + Z * 0.0035 * length, v + w2))
                if j > 0:
                    z = k + j * 3
                    faces.extend(((z - 3, z - 2, z + 1, z), (z - 2, z - 1, z + 2, z + 1)))
    mesh("Fern", pts, faces, blades[idx])


def ferns():
    for i, (a, size) in enumerate(
        [
            (0, 0.89),
            (1.6, 0.68),
            (2.92, 1.00),
            (3.43, 0.57),
            (4.36, 0.41),
            (5.62, 0.49),
            (0.55, 0.53),
            (2.38, 0.69),
        ]
    ):
        p = pos(a, 0.63 if i in (0, 2) else 0.71)
        for j in range(8):
            directionAngle = a + (-1 if i % 2 else 1) * un(-1.85, 1.85)
            frond(
                p,
                directionAngle,
                size * un(0.55, 1.07),
                un(0.8, 1.72) if i < 4 else un(0.42, 1.05),
                un(0.49, 0.85),
                un(0.1, 0.152),
                r.choice([0, 2, 3, 4, 5]),
            )
    for i in range(50):
        a = un(0, tau)
        p = pos(a, un(0.54, 0.98))
        for j in range(r.randint(1, 4)):
            h = un(0.058, 0.258)
            v = p + direction(a + un(-1, 1)) * 0.065 + h * Z
            pipe((p, (v + p) * 0.5 + direction(a + 1.2) * 0.021, v), 0.0025, blades[3])
            o = sphere(v, (0.006, 0.006, 0.014), gold)
            o.rotation_euler.y = un(-0.72, 0.72)


def light(kind, loc, color, power, size, center=(0, 0, 0.68)):
    data = b.data.lights.new("Luminaire", kind)
    data.energy = power
    data.color = color
    if kind == "AREA":
        data.shape = "DISK"
        data.size = size
    else:
        data.shadow_soft_size = size
    obj = b.data.objects.new("Luminaire", data)
    sc.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (V(center) - obj.location).to_track_quat("-Z", "Y").to_euler()


light("AREA", (-3, 2, 4.1), (0.62, 0.79, 1), 375, 3)
light("AREA", (1.8, 2, 2.3), (1, 0.58, 0.22), 175, 1.68)
light("AREA", (-3.2, -4, 2.7), (1, 0.84, 0.62), 78, 4)
light("POINT", (0, 0, 0.716), (1, 0.361, 0.071), 67, 0.149)
light("POINT", (0, -0.483, 0.392), (1, 0.47, 0.123), 8, 0.23)
if layer in ("lantern","ground","lamp"):
    light("AREA", (-3.2, -4, -1.7), (0.72, 0.79, 1), 50, 4)
if layer in ("lantern","ground","lamp"):
    lantern()
    hardware = set(sc.objects)
    earth()
    moss()
    ferns()
    # Leave the metal and glass in the light transport even in the ground pass.
    if layer in ("ground", "lamp"):
        for obj in sc.objects:
            if obj.type != "LIGHT":
                obj.visible_camera = (obj in hardware) == (layer == "lamp")
        sc.cycles.samples = 22
elif layer == "fern":
    for i in range(7):
        frond(
            V((-0.96, -0.41, -0.49)),
            1.57 - 0.29 * i,
            1.27 + 0.411 * sin(i * 0.87),
            1.82 - 0.224 * i,
            0.62,
            0.146,
            r.choice([0, 3, 5]),
        )
elif layer == "stone":
    earth()
    moss()
    for i in range(5):
        frond(V((-0.104, 0, 0)), 1.57 - i * 1.02, un(0.44, 0.9), un(0.8, 1.56), 0.55, 0.16, 3)
camera = b.data.cameras.new("Still camera")
cam = b.data.objects.new("Original plate", camera)
sc.collection.objects.link(cam)
sc.camera = cam
target = 0.625 if layer in ("lantern","ground","lamp") else (0.52 if layer == "fern" else -0.16)
cam.location = (3.63, -13.7, 3.8)
cam.rotation_euler = (V((0, 0, target)) - cam.location).to_track_quat("-Z", "Y").to_euler()
camera.lens = 118 if layer in ("lantern","ground","lamp") else (161 if layer == "fern" else 122)
if q > 1100 and layer == "lantern":
    b.ops.wm.save_as_mainfile(filepath=os.path.abspath(layer + ".blend"), compress=True)
sc.render.filepath = os.path.abspath(layer + str(q) + ".png")
b.ops.render.render(write_still=True)
