# Builds the excavator and site props. Run: Blender -b --factory-startup -P build_models.py -- <outdir>
# Coordinates in this script are game space: x forward, y up, z right.
import bpy, bmesh, math, sys, random
from mathutils import Vector, Matrix
OUT = sys.argv[-1]; random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context.scene.collection
def P(x, y, z): return Vector((x, -z, y))
MAT = {}
def mat(n, col, metal, rough, emit=None, alpha=1):
    m = bpy.data.materials.new(n); m.use_nodes = True
    b = next(x for x in m.node_tree.nodes if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    MAT[n] = m
for a in [('paint', (.86, .235, .018), 0, .38), ('dark', (.035, .037, .042), .1, .55), ('steel', (.30, .29, .28), .85, .5), ('worn', (.42, .41, .40), .9, .38), ('chrome', (.75, .76, .78), 1, .1),
          ('rubber', (.02, .02, .021), 0, .8), ('glass', (.6, .7, .7), 0, .05), ('trim', (.33, .32, .30), 0, .62), ('grey', (.10, .105, .115), 0, .6), ('seat', (.045, .047, .055), 0, .9), ('white', (.85, .85, .82), 0, .45),
          ('red', (.55, .015, .01), 0, .35), ('lamp', (.95, .95, .88), 0, .2), ('screen', (.01, .01, .012), 0, .2), ('track', (.17, .145, .12), .7, .62), ('concrete', (.52, .50, .46), 0, .9), ('cone', (.9, .16, .02), 0, .5), ('yellow', (.85, .5, .02), 0, .45), ('wood', (.42, .28, .15), 0, .85), ('cabin', (.55, .57, .55), 0, .55), ('orangeglow', (1, .32, .02), 0, .4)]: mat(*a)
parts = {}; cur = None
def part(n):
    global cur; cur = n; parts[n] = []
def add(me, m, bevel=0, seg=2, smooth=True):
    o = bpy.data.objects.new(cur, me); C.objects.link(o); me.materials.append(MAT[m])
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(38); b.harden_normals = False
    o['sm'] = smooth; parts[cur].append(o); return o
def mesh(vs, fs):
    me = bpy.data.meshes.new('m'); me.from_pydata([P(*v) for v in vs], [], fs); me.update()
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me
def box(c, s, m, bevel=.015, rot=None, seg=2):
    vs = []
    for x in (-.5, .5):
        for y in (-.5, .5):
            for z in (-.5, .5):
                v = Vector((x * s[0], y * s[1], z * s[2]))
                if rot: v = rot @ v
                vs.append((c[0] + v.x, c[1] + v.y, c[2] + v.z))
    return add(mesh(vs, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]), m, bevel, seg)
def prism(pts, z0, z1, m, bevel=.015, axis='z', seg=2):  # polygon in (x,y) extruded in z, or (x,z) extruded in y
    n = len(pts); f = (lambda a, b, h: (a, b, h)) if axis == 'z' else (lambda a, b, h: (a, h, b))
    vs = [f(a, b, z0) for a, b in pts] + [f(a, b, z1) for a, b in pts]
    return add(mesh(vs, [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]), m, bevel, seg)
def cyl(a, b, r, m, seg=20, r2=None, bevel=.006, cap=True):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); r2 = r if r2 is None else r2
    vs = []
    for c, q in ((a, r), (b, r2)):
        for i in range(seg): t = 2 * math.pi * i / seg; v = c + (u * math.cos(t) + w * math.sin(t)) * q; vs.append(tuple(v))
    fs = [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)]
    if cap: fs += [tuple(range(seg)), tuple(range(seg, 2 * seg))]
    return add(mesh(vs, fs), m, bevel if cap else 0, 1)
def ring(a, b, r, ri, m, seg=28, bevel=.005):
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); u = d.orthogonal().normalized(); w = d.cross(u); vs = []
    for c, q in ((a, r), (b, r), (b, ri), (a, ri)):
        for i in range(seg): t = 2 * math.pi * i / seg; vs.append(tuple(c + (u * math.cos(t) + w * math.sin(t)) * q))
    return add(mesh(vs, [(k * seg + i, k * seg + (i + 1) % seg, ((k + 1) % 4) * seg + (i + 1) % seg, ((k + 1) % 4) * seg + i) for k in range(4) for i in range(seg)]), m, bevel, 1)
def tube(pts, r, m, res=6):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 2; cu.resolution_u = res; cu.use_fill_caps = True
    s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for b, p in zip(s.bezier_points, pts): b.co = P(*p); b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('t', cu); C.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); me.materials.clear(); return add(me, m)
def rail(pts, r, m): # straight segments with rounded joints
    for a, b in zip(pts, pts[1:]): cyl(a, b, r, m, 10, bevel=0)
    for a in pts[1:-1]: ball(a, r * 1.02, m)
def ball(c, r, m, s=(1, 1, 1), sub=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
    for v in bm.verts: p = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2])); v.co = P(c[0] + p.x, c[1] + p.y, c[2] + p.z)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); me = bpy.data.meshes.new('b'); bm.to_mesh(me); bm.free(); return add(me, m)
def text(s, size, origin, right, up, m, ext=.004):
    cu = bpy.data.curves.new('x', 'FONT'); cu.body = s; cu.size = size; cu.extrude = ext; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.resolution_u = 3; cu.offset = size * .018; cu.shear = .12
    o = bpy.data.objects.new('t', cu); C.objects.link(o); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    r, u, q = Vector(right).normalized(), Vector(up).normalized(), Vector(origin); n = r.cross(u)
    for v in me.vertices: p = q + r * v.co.x + u * v.co.y + n * v.co.z; v.co = P(*p)
    me.materials.clear(); return add(me, m, smooth=False)
def bolts(cs, ax, r=.016, m='steel'):
    a = Vector(ax)
    for c in cs: cyl(Vector(c) - a * .01, Vector(c) + a * .014, r, m, 6, bevel=0)

# ------------------------------------------------------------------ undercarriage
part('under')
for s in (-1, 1):
    z = s * 1.2
    prism([(-1.75, .32), (1.75, .32), (1.85, .45), (1.75, .60), (.9, .70), (-.9, .70), (-1.75, .60), (-1.85, .45)], z - .16, z + .16, 'dark', .02)
    box((0, .5, z + s * .19), (2.6, .13, .06), 'dark', .01)
    for i in range(8): x = -1.45 + i * .414; cyl((x, .2, z - .15), (x, .2, z + .15), .1, 'steel', 16); cyl((x, .2, z - .20), (x, .2, z + .20), .055, 'dark', 12)
    for x in (-.75, .75): cyl((x, .76, z - .12), (x, .76, z + .12), .075, 'steel', 14)
    ring((1.85, .47, z - .07), (1.85, .47, z + .07), .345, .22, 'steel', 32); cyl((1.85, .47, z - .1), (1.85, .47, z + .1), .23, 'dark', 24)
    # sprocket
    n = 21; pts = []
    for i in range(n * 2): a = math.pi * i / n; r = .37 if i % 2 else .31; pts.append((-1.85 + r * math.cos(a), .47 + r * math.sin(a)))
    prism(pts, z - .035, z + .035, 'steel', .004, seg=1); cyl((-1.85, .47, z - .2), (-1.85, .47, z + .2), .22, 'paint', 28); bolts([(-1.85 + .17 * math.cos(a * .628), .47 + .17 * math.sin(a * .628), z + s * .2) for a in range(10)], (0, 0, s))
prism([(-.9, -1.1), (-.45, -.55), (-.45, .55), (-.9, 1.1), (-.45, 1.1), (0, .75), (.45, 1.1), (.9, 1.1), (.45, .55), (.45, -.55), (.9, -1.1), (.45, -1.1), (0, -.75), (-.45, -1.1)], .48, .78, 'dark', .03, axis='y')
cyl((0, .72, 0), (0, .96, 0), .62, 'dark', 40); ring((0, .93, 0), (0, 1.04, 0), .68, .5, 'steel', 48)
part('shoe')  # one track plate, x = travel, +y = outside
box((0, .0, 0), (.198, .022, .6), 'track', .004, seg=1)
for x in (-.075, 0, .075): box((x, .022, 0), (.016, .032, .6), 'track', .004, seg=1)
for z in (-.09, .09): box((0, -.045, z), (.2, .07, .035), 'steel', .008, seg=1)

# ------------------------------------------------------------------ upper structure
part('house')
prism([(-2.0, -1.33), (1.45, -1.33), (1.6, -1.2), (1.6, -.42), (1.0, -.42), (1.0, .42), (1.6, .42), (1.6, 1.2), (1.45, 1.33), (-2.0, 1.33)], 1.06, 1.2, 'dark', .02, axis='y')
cw = [(-1.72, -1.33), (-1.72, 1.33), (-2.2, 1.3), (-2.52, 1.0), (-2.66, .5), (-2.7, 0), (-2.66, -.5), (-2.52, -1.0), (-2.2, -1.3)]
prism(cw, 1.02, 1.95, 'paint', .06, axis='y', seg=3); prism([(x * .985, z * .96) for x, z in cw], 1.95, 2.08, 'grey', .05, axis='y')
prism([(-1.74, 1.2), (-.62, 1.2), (-.62, 2.12), (-.72, 2.24), (-1.74, 2.24)], -1.32, 1.32, 'paint', .035, seg=3)
box((-1.2, 2.27, .1), (.85, .1, 1.6), 'grey', .04); box((-1.2, 2.33, .1), (.55, .06, 1.1), 'dark', .02)
for z in [(-.35 + i * .11) for i in range(9)]: box((-1.2, 2.365, z), (.5, .012, .05), 'rubber', .003, seg=1)
for s in (-1, 1):
    for k, x in enumerate((-1.42, -.95)):
        box((x, 1.72, s * 1.322), (.42, .78, .02), 'paint', .008); box((x + .14, 1.72, s * 1.337), (.03, .14, .015), 'dark', .005)
        for j in range(9): box((x - .03, 1.44 + j * .055, s * 1.335), (.27, .022, .012), 'rubber', .003, seg=1)
prism([(-.62, 1.2), (1.42, 1.2), (1.5, 1.3), (1.5, 1.72), (1.38, 1.86), (.55, 1.86), (.45, 2.05), (-.62, 2.05)], .5, 1.32, 'paint', .035, seg=3)
box((.95, 1.875, .9), (.8, .02, .62), 'dark', .004); box((-.1, 2.065, .9), (.9, .02, .62), 'dark', .004)
for x in (.6, .75, .9, 1.05, 1.2, 1.32, -.4, -.2, 0, .2): box((x, 1.89 if x > .5 else 2.08, .9), (.02, .012, .58), 'steel', .003, seg=1)
for y in (1.32, 1.52, 1.7): box((1.56, y, .95), (.16, .025, .42), 'dark', .006)
rail([(1.42, 1.8, 1.28), (1.42, 2.65, 1.28), (.6, 2.72, 1.28), (-.55, 2.95, 1.28), (-.55, 2.05, 1.28)], .02, 'red'); rail([(.45, 2.05, 1.28), (.45, 2.74, 1.28)], .02, 'red'); rail([(1.42, 2.25, 1.28), (.45, 2.32, 1.28), (-.55, 2.5, 1.28)], .016, 'red')
rail([(-1.7, 2.24, 1.22), (-1.7, 2.75, 1.22), (-1.7, 2.75, -1.22), (-1.7, 2.24, -1.22)], .02, 'red'); rail([(-1.7, 2.24, 0), (-1.7, 2.75, 0)], .02, 'red')
cyl((-.85, 2.2, .95), (-.85, 2.72, .95), .065, 'steel', 18); cyl((-.85, 2.7, .95), (-.92, 2.84, .95), .06, 'steel', 18)
for s in (-1, 1): prism([(-.25, 1.18), (1.12, 1.18), (1.12, 1.36), (.98, 1.44), (.62, 1.62), (.5, 1.86), (.35, 1.9), (.18, 1.84), (.0, 1.5)], s * .38 - .025, s * .38 + .025, 'paint', .012)
cyl((.35, 1.7, -.43), (.35, 1.7, .43), .07, 'steel', 20); cyl((.95, 1.3, -.46), (.95, 1.3, .46), .055, 'steel', 18)
text('MITTI 240', .3, (-1.0, 2.0, 1.345), (1, 0, 0), (0, 1, 0), 'white') if False else None
text('MITTI', .34, (-2.705, 1.52, 0), (0, 0, 1), (0, 1, 0), 'white', .012)
text('MX 240', .22, (.45, 1.55, 1.325), (1, 0, 0), (0, 1, 0), 'white'); 
for z in (-.75, .75): box((-2.62, 1.2, z), (.05, .07, .24), 'red', .01)
for z in (1.2,): box((1.5, 1.95, z), (.09, .13, .17), 'dark', .02); box((1.55, 1.95, z), (.02, .1, .14), 'lamp', .01)
rail([(1.5, 1.86, 1.3), (1.62, 2.4, 1.42)], .014, 'dark'); box((1.62, 2.5, 1.45), (.05, .32, .2), 'dark', .02)

# ------------------------------------------------------------------ cab shell; z -1.33 .. -.47, x -.5 .. 1.55
part('cab')
zl, zr = -1.32, -.48
for z in (zl + .03, zr - .03):
    prism([(1.43, 1.2), (1.55, 1.2), (1.55, 1.7), (1.36, 2.9), (1.27, 2.9), (1.45, 1.7)], z - .03, z + .03, 'dark', .014)
    prism([(.42, 1.2), (.5, 1.2), (.47, 2.9), (.39, 2.9)], z - .025, z + .025, 'dark', .012)
    prism([(-.5, 1.2), (-.4, 1.2), (-.36, 2.9), (-.48, 2.9)], z - .03, z + .03, 'dark', .014)
    box((.5, 1.24, z), (2.0, .09, .06), 'dark', .012); box((.44, 2.87, z), (1.85, .09, .065), 'dark', .015)
prism([(-.5, 1.2), (.42, 1.2), (.42, 1.72), (-.48, 1.78)], zl - .005, zl + .03, 'paint', .01); prism([(.5, 1.2), (1.47, 1.2), (1.47, 1.6), (.5, 1.72)], zl - .005, zl + .03, 'paint', .01)
prism([(-.5, 1.2), (.7, 1.2), (.7, 1.6), (-.48, 1.78)], zr - .03, zr + .005, 'paint', .01)
prism([(-.53, 2.9), (1.42, 2.9), (1.44, 2.95), (1.3, 3.02), (-.4, 3.02), (-.53, 2.97)], zl - .02, zr + .02, 'paint', .03, seg=3)
box((-.46, 1.75, -.9), (.05, 1.1, .8), 'dark', .012)
box((1.485, 1.705, -.9), (.06, .075, .8), 'grey', .018); box((1.49, 1.25, -.9), (.07, .1, .8), 'dark', .012); box((1.33, 2.86, -.9), (.08, .1, .8), 'dark', .012)
box((.47, 1.95, zl - .015), (.03, .22, .03), 'dark', .01)
for z in (-1.2, -.6): box((1.42, 3.05, z), (.09, .1, .17), 'dark', .02); box((1.475, 3.05, z), (.015, .08, .14), 'lamp', .01)
rail([(1.56, 1.45, -1.36), (1.72, 2.1, -1.5), (1.66, 2.25, -1.52)], .014, 'dark'); box((1.66, 2.4, -1.53), (.05, .36, .2), 'dark', .02)
cyl((-.3, 3.02, -.6), (-.3, 3.14, -.6), .055, 'orangeglow', 16); cyl((-.42, 3.02, -1.2), (-.46, 3.6, -1.22), .006, 'dark', 6, bevel=0)
part('cabglass')
for me in ([(1.485, 1.74, 1), (1.32, 2.82, 1)], [(1.5, 1.3, 1), (1.495, 1.67, 1)]):
    a, b = me; add(mesh([(a[0], a[1], zl + .06), (a[0], a[1], zr - .06), (b[0], b[1], zr - .06), (b[0], b[1], zl + .06)], [(0, 1, 2, 3)]), 'glass')
for z in (zl + .03, zr - .03):
    add(mesh([(.5, 1.7, z), (1.44, 1.62, z), (1.27, 2.83, z), (.47, 2.83, z)], [(0, 1, 2, 3)]), 'glass'); add(mesh([(-.4, 1.76, z), (.42, 1.7, z), (.39, 2.83, z), (-.37, 2.83, z)], [(0, 1, 2, 3)]), 'glass')

# ------------------------------------------------------------------ cab interior
part('interior')
box((.5, 1.235, -.9), (1.9, .05, .8), 'rubber', .01)
for i in range(14): box((.62 + i * .06, 1.265, -.9), (.02, .012, .7), 'grey', .003, seg=1)
box((.45, 2.895, -.9), (1.75, .03, .78), 'trim', .012); box((1.22, 2.80, -.9), (.12, .10, .76), 'trim', .035, seg=3); box((.72, 2.872, -.9), (.62, .02, .52), 'rubber', .02)
cyl((1.31, 2.76, -1.24), (1.31, 2.76, -.56), .026, 'dark', 12); box((1.3, 2.75, -.9), (.03, .045, .06), 'rubber', .01)
for z, s in ((zl + .075, 1), (zr - .075, -1)):   # padded pillar covers
    prism([(1.36, 1.74), (1.43, 1.74), (1.27, 2.8), (1.2, 2.8)], z - .02, z + .02, 'trim', .016); box((.45, 2.80, z), (1.55, .07, .035), 'trim', .014)
box((1.44, 1.755, -.9), (.05, .03, .72), 'rubber', .01)
# seat
box((-.02, 1.45, -.9), (.44, .22, .4), 'dark', .04); box((.03, 1.62, -.9), (.52, .13, .5), 'seat', .05, seg=3); box((-.23, 1.98, -.9), (.13, .68, .48), 'seat', .055, Matrix.Rotation(.12, 3, 'Z'), 3); box((-.31, 2.45, -.9), (.1, .2, .28), 'seat', .04, seg=3)
for z in (-1.18, -.62):   # arm consoles with joystick pods
    s = 1 if z > -.9 else -1
    prism([(-.15, 1.66), (.52, 1.66), (.6, 1.72), (.57, 1.80), (.45, 1.83), (-.15, 1.86)], z - .07, z + .07, 'trim', .025, seg=3); box((.1, 1.88, z), (.42, .05, .11), 'seat', .02, seg=3); cyl((.5, 1.81, z), (.5, 1.85, z), .055, 'rubber', 20, r2=.035)
box((.98, 1.50, -.575), (.36, .55, .10), 'grey', .035, seg=3); box((.86, 1.8, -.56), (.12, .06, .06), 'dark', .015)
rail([(1.33, 1.62, -.56), (1.33, 2.02, -.56)], .016, 'dark')
box((.6, 1.70, -.54), (.24, .16, .05), 'grey', .02)
for i in range(3):
    for j in range(2): box((.53 + i * .065, 1.74 - j * .07, -.568), (.05, .05, .012), 'rubber', .006); box((.53 + i * .065, 1.728 - j * .07, -.576), (.022, .006, .004), 'orangeglow', .001, seg=1)
box((1.17, 1.33, -.985), (.22, .02, .13), 'steel', .006, Matrix.Rotation(-.5, 3, 'Z')); box((1.17, 1.33, -.815), (.22, .02, .13), 'steel', .006, Matrix.Rotation(-.5, 3, 'Z'))
box((1.3, 1.30, -.6), (.05, .05, .05), 'red', .01); cyl((.62, 1.5, -1.22), (.78, 1.74, -1.22), .012, 'dark', 8); cyl((.75, 1.70, -1.22), (.83, 1.82, -1.22), .022, 'red', 14)
part('lever')   # travel lever: origin at floor pivot
cyl((0, 0, 0), (-.03, .46, 0), .011, 'steel', 12); box((-.03, .49, 0), (.045, .07, .105), 'trim', .018, seg=3); box((-.056, .497, 0), (.006, .008, .07), 'orangeglow', .002, seg=1)
ring((0, .0, 0), (-.004, .05, 0), .035, .012, 'rubber', 16)
part('joy')     # origin at boot
cyl((0, 0, 0), (0, .05, 0), .034, 'rubber', 18, r2=.018); cyl((0, .04, 0), (.004, .1, 0), .013, 'dark', 12)
prism([(-.026, .085), (.022, .08), (.03, .14), (.022, .2), (.034, .235), (.02, .262), (-.03, .255), (-.034, .2), (-.022, .15)], -.021, .021, 'dark', .012, seg=3); box((-.012, .262, 0), (.05, .02, .05), 'grey', .008); cyl((-.02, .262, .011), (-.02, .279, .011), .008, 'orangeglow', 12); cyl((-.02, .262, -.011), (-.02, .277, -.011), .008, 'trim', 12)
part('tablet')  # origin centre, faces -x
box((0, 0, 0), (.022, .30, .205), 'dark', .012, seg=3)
for y in (-.14, .14):
    for z in (-.095, .095): box((0, y, z), (.03, .04, .03), 'rubber', .01)
for i in range(4): cyl((-.011, -.133, -.045 + i * .03), (-.0135, -.133, -.045 + i * .03), .005, 'trim', 10, bevel=0)
part('monitor'); box((0, 0, 0), (.03, .19, .15), 'dark', .014, seg=3)
for i in range(4): box((-.017, -.083, -.045 + i * .03), (.006, .012, .02), 'trim', .003, seg=1)

# ------------------------------------------------------------------ front linkage (each part has its pivot at the origin, x towards the next pivot)
def plate_beam(low, up, hw, m, t=.02):
    n = len(low); assert n == len(up)
    prism(low + up[::-1], -hw, hw, m, .022, seg=2)
part('boom')
low = [(-.02, -.17), (.6, -.05), (1.3, .26), (2.1, .54), (2.75, .62), (3.5, .47), (4.5, .16), (5.55, -.12)]
up = [(-.02, .17), (.55, .47), (1.2, .85), (2.0, 1.16), (2.75, 1.22), (3.5, 1.0), (4.5, .58), (5.55, .16)]
plate_beam(low, up, .235, 'paint')
for s in (-1, 1):
    prism([(p[0], p[1] - .035) for p in low[1:]] + [(p[0], p[1] + .02) for p in low[1:]][::-1], s * .25 - .02, s * .25 + .02, 'paint', .006)
    prism([(p[0], p[1] - .02) for p in up[1:]] + [(p[0], p[1] + .03) for p in up[1:]][::-1], s * .25 - .02, s * .25 + .02, 'paint', .006)
    cyl((2.35, .72, s * .23), (2.35, .72, s * .3), .19, 'paint', 28); 
    prism([(5.35, -.2), (5.7, -.17), (5.84, 0), (5.7, .17), (5.35, .22)], s * .2 - .03, s * .2 + .03, 'paint', .012); cyl((5.7, 0, s * .22), (5.7, 0, s * .27), .085, 'steel', 20)
    cyl((0, 0, s * .2), (0, 0, s * .3), .17, 'paint', 26)
    text('MITTI', .4, (3.35, .72, s * .238), (s * .96, s * -.27, 0), (.27, .96, 0), 'white', .003)
    prism([(2.3, 1.12), (2.75, 1.16), (2.6, 1.45), (2.5, 1.48), (2.4, 1.44)], s * .13 - .02, s * .13 + .02, 'paint', .01)
cyl((2.35, .72, -.5), (2.35, .72, .5), .06, 'steel', 18); cyl((2.5, 1.38, -.17), (2.5, 1.38, .17), .05, 'steel', 16)
for z in (-.08, 0, .08): tube([(.2, .4, z), (1.1, .92, z), (2.0, 1.24, z), (2.9, 1.28, z), (3.7, 1.0, z), (4.6, .62, z), (5.2, .5, z * 1.4), (5.75, .62, z * 1.6), (6.0, .3, z * 1.6)], .02, 'rubber', 8)
for x, y in ((1.25, .93), (3.3, 1.13), (4.4, .68)): box((x, y, 0), (.06, .06, .26), 'dark', .01)
box((3.95, .86, .2), (.08, .1, .16), 'dark', .02); box((3.99, .86, .2), (.02, .08, .13), 'lamp', .01)
part('stick')
plate_beam([(-.82, .0), (-.35, -.16), (0, -.21), (.7, -.23), (1.7, -.17), (2.78, -.11)], [(-.82, .2), (-.4, .36), (0, .41), (.7, .36), (1.7, .22), (2.78, .11)], .165, 'paint')
for s in (-1, 1):
    prism([(-.95, .1), (-.84, -.02), (-.6, -.02), (-.5, .3), (-.72, .26), (-.86, .22)], s * .14 - .025, s * .14 + .025, 'paint', .01); cyl((0, 0, s * .16), (0, 0, s * .2), .13, 'steel', 24)
    prism([(.05, .36), (.5, .36), (.32, .62), (.2, .63)], s * .1 - .02, s * .1 + .02, 'paint', .01); cyl((2.9, 0, s * .1), (2.9, 0, s * .2), .11, 'steel', 22); cyl((2.45, .02, s * .16), (2.45, .02, s * .2), .085, 'steel', 20)
    tube([(.1, .15, s * .19), (.9, .12, s * .2), (1.7, .08, s * .2), (2.3, .06, s * .2)], .014, 'steel')
    text('MX', .2, (1.15, .06, s * .168), (s, 0, 0), (0, 1, 0), 'white', .003)
cyl((-.75, .12, -.19), (-.75, .12, .19), .045, 'steel', 16); cyl((.25, .55, -.14), (.25, .55, .14), .045, 'steel', 16); cyl((2.9, 0, -.24), (2.9, 0, .24), .05, 'worn', 16)
for z in (-.05, .05): tube([(-.1, .5, z), (.1, .75, z), (.5, .72, z), (.8, .52, z)], .016, 'rubber')
part('rocker')  # H link, length .5
for s in (-1, 1): prism([(-.07, -.06), (0, -.085), (.5, -.065), (.57, 0), (.5, .065), (0, .085), (-.07, .06)], s * .225 - .022, s * .225 + .022, 'paint', .012); cyl((0, 0, s * .2), (0, 0, s * .27), .06, 'steel', 18); cyl((.5, 0, s * .2), (.5, 0, s * .27), .055, 'steel', 18)
cyl((.5, 0, -.25), (.5, 0, .25), .042, 'steel', 16)
part('plink')  # power link, length .48
for s in (-1, 1): prism([(-.06, -.06), (.48, -.07), (.55, 0), (.48, .07), (-.06, .06)], s * .14 - .03, s * .14 + .03, 'paint', .012)
box((.24, 0, 0), (.16, .09, .26), 'paint', .015); cyl((.48, 0, -.2), (.48, 0, .2), .042, 'steel', 16)

part('bucket')
prof = [(.24, -.07), (.13, .12), (.10, .38), (.24, .66), (.52, .82), (.86, .79), (1.16, .60), (1.40, .30), (1.54, .02)]
def spline(p, n=5):
    o = []
    for i in range(len(p) - 1):
        a, b, c, d = [Vector(p[max(0, min(len(p) - 1, i + k))]) for k in (-1, 0, 1, 2)]
        for t in range(n): t /= n; o.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return o + [p[-1]]
pf = spline(prof); cen = Vector((.8, .1)); hw = .72
inn = [tuple(Vector(p) + (cen - Vector(p)).normalized() * .03) for p in pf]
prism(pf + inn[::-1], -hw, hw, 'worn', .004, seg=1)
outp = [tuple(Vector(p) - (cen - Vector(p)).normalized() * .004) for p in pf]
prism(outp[:22] + [tuple(Vector(p) + (cen - Vector(p)).normalized() * .01) for p in pf[:22]][::-1], -hw - .002, hw + .002, 'paint', 0)
for s in (-1, 1):
    prism(pf + [(1.35, -.05), (.8, .04), (.4, -.02)], s * hw - .016, s * hw + .016, 'paint', .006, seg=1); prism([(1.0, .05), (1.52, .0), (1.36, .34), (1.18, .3)], s * (hw + .022) - .012, s * (hw + .022) + .012, 'worn', .005)
    prism([(-.1, -.09), (.06, -.11), (.2, .02), (.2, .3), (.36, .72), (.2, .74), (.02, .54), (-.16, .5), (-.18, .36), (-.12, .2)], s * .24 - .028, s * .24 + .028, 'paint', .012)
    cyl((0, 0, s * .2), (0, 0, s * .3), .1, 'steel', 20); cyl((-.08, .42, s * .2), (-.08, .42, s * .3), .09, 'steel', 20)
cyl((-.08, .42, -.28), (-.08, .42, .28), .042, 'worn', 14)
for k in range(5): z = -.56 + k * .28; q = pf[18:38]; prism([tuple(Vector(p) - (cen - Vector(p)).normalized() * .026) for p in q] + [tuple(Vector(p) - (cen - Vector(p)).normalized() * .002) for p in q][::-1], z - .045, z + .045, 'worn', 0)
box((1.53, .02, 0), (.13, .045, 1.5), 'worn', .012, Matrix.Rotation(-.42, 3, 'Z'))
for k in range(5):
    z = -.62 + k * .31; prism([(1.40, .11), (1.60, .07), (1.80, -.12), (1.80, -.14), (1.56, -.055), (1.42, -.02)], z - .05, z + .05, 'worn', .012)
text('BHOOMI', .17, (.72, .42, hw + .018), (1, -.12, 0), (.12, 1, 0), 'dark', .003); text('BHOOMI', .17, (.72, .42, -hw - .018), (-1, .12, 0), (.12, 1, 0), 'dark', .003)

def hyd(n, blen, br, rlen, rr):  # barrel: origin at base pin, along +x; rod: origin at rod-end pin, along -x
    part(n + 'B'); cyl((.05, 0, 0), (blen, 0, 0), br, 'dark' if n != 'cylBoom' else 'paint', 24); cyl((blen - .07, 0, 0), (blen + .03, 0, 0), br * 1.14, 'dark', 24); cyl((0, 0, -br * .9), (0, 0, br * .9), br * 1.0, 'dark', 20)
    tube([(.15, br * 1.15, 0), (blen * .5, br * 1.3, 0), (blen - .12, br * 1.1, 0)], .013, 'steel'); box((.16, br, 0), (.1, .07, .07), 'dark', .01)
    part(n + 'R'); cyl((-rlen, 0, 0), (-.05, 0, 0), rr, 'chrome', 24); cyl((0, 0, -br * .9), (0, 0, br * .9), br * .95, 'dark', 20)
hyd('cylBoom', 1.52, .085, 1.5, .052); hyd('cylStick', 2.25, .095, 2.1, .06); hyd('cylBucket', 1.62, .08, 1.45, .05)

# ------------------------------------------------------------------ dump truck: x forward, origin on the ground under the frame
part('truck')
for s in (-1, 1):
    box((.35, .98, s * .42), (7.0, .26, .1), 'dark', .012); box((-1.88, .62, s * .55), (1.75, .12, .12), 'dark', .02)
    prism([(-3.35, 1.05), (-2.95, 1.05), (-2.95, 1.32), (-3.1, 1.4), (-3.3, 1.32)], s * .5 - .04, s * .5 + .04, 'dark', .012)
    cyl((.75, .82, s * .78), (1.75, .82, s * .78), .3, 'steel', 26); box((-.15, .85, s * .86), (.85, .5, .5), 'dark', .04)
    pts = [(2.6 + .78 * math.cos(a), .58 + .74 * math.sin(a)) for a in [math.pi * i / 10 for i in range(11)]]
    prism(pts + [(2.6 + .70 * math.cos(a), .58 + .67 * math.sin(a)) for a in [math.pi * i / 10 for i in range(10, -1, -1)]], s * 1.02 - .24, s * 1.02 + .24, 'dark', .01)
    for k, y in enumerate((.55, .86)): box((3.35, y, s * 1.12), (.42, .05, .26), 'steel', .01)
    rail([(1.78, 1.5, s * 1.3), (1.78, 2.5, s * 1.3)], .018, 'steel'); rail([(3.55, 2.55, s * 1.2), (3.78, 2.6, s * 1.5), (3.78, 2.0, s * 1.5)], .018, 'dark'); box((3.76, 2.28, s * 1.52), (.07, .5, .24), 'dark', .03)
    box((3.86, 1.1, s * .92), (.06, .2, .42), 'lamp', .02); box((3.845, 1.1, s * .92), (.05, .26, .48), 'dark', .02); box((3.87, .93, s * .92), (.04, .07, .3), 'orangeglow', .01)
    box((-3.42, .95, s * .95), (.05, .14, .4), 'red', .015)
for x in (-2.55, -1.2, 2.6): cyl((x, .58, -.95), (x, .58, .95), .1, 'dark', 16)
for x in (-2.55, -1.2): ball((x, .58, 0), .24, 'dark')
box((3.72, .72, 0), (.28, .34, 2.4), 'dark', .05, seg=3); box((-3.4, .95, 0), (.08, .2, 2.3), 'dark', .02)
# cab body: lower box, pillars, roof, so that the driver can look out
prism([(1.85, 1.05), (3.78, 1.05), (3.86, 1.3), (3.82, 1.92), (1.85, 1.92)], -1.24, -1.18, 'paint', .015); prism([(1.85, 1.05), (3.78, 1.05), (3.86, 1.3), (3.82, 1.92), (1.85, 1.92)], 1.18, 1.24, 'paint', .015)
box((3.81, 1.5, 0), (.09, .84, 2.44), 'paint', .035, seg=3); box((1.87, 2.0, 0), (.07, 1.9, 2.46), 'paint', .03); box((2.85, 1.07, 0), (1.95, .07, 2.42), 'dark', .02)
for s in (-1, 1): prism([(3.72, 1.9), (3.83, 1.9), (3.60, 2.92), (3.49, 2.92)], s * 1.2 - .04, s * 1.2 + .04, 'paint', .015); prism([(2.52, 1.9), (2.60, 1.9), (2.58, 2.92), (2.50, 2.92)], s * 1.21 - .025, s * 1.21 + .025, 'dark', .01); box((2.9, 1.93, s * 1.21), (1.85, .06, .07), 'dark', .012)
prism([(1.82, 2.88), (3.64, 2.88), (3.70, 2.94), (3.50, 3.06), (1.95, 3.08), (1.82, 3.0)], -1.27, 1.27, 'paint', .04, seg=3); box((3.68, 2.85, 0), (.2, .05, 2.3), 'dark', .02)
for y in (1.28, 1.40, 1.52): box((3.865, y, 0), (.02, .06, 1.5), 'dark', .008)
text('MITTI', .24, (3.862, 1.72, 0), (0, 0, -1), (0, 1, 0), 'white', .008); cyl((2.1, 3.06, .8), (2.1, 3.2, .8), .06, 'orangeglow', 16)
cyl((1.68, 1.0, -1.0), (1.68, 3.25, -1.0), .07, 'chrome', 20); cyl((1.68, 1.5, -1.0), (1.68, 2.5, -1.0), .11, 'steel', 20)
cyl((-.05, .95, 0), (.3, 1.2, 0), .11, 'steel', 18)
# cab interior
prism([(3.30, 1.12), (3.78, 1.12), (3.78, 1.93), (3.5, 1.99), (3.28, 1.90), (3.25, 1.7)], -1.15, 1.15, 'grey', .05, seg=3); box((3.42, 1.97, -.58), (.2, .13, .5), 'dark', .05, seg=3)
for s in (-1, 1): box((2.32, 1.42, s * .58), (.52, .16, .52), 'seat', .05, seg=3); box((2.08, 1.86, s * .58), (.14, .8, .5), 'seat', .06, Matrix.Rotation(.12, 3, 'Z'), 3); box((2.3, 1.24, s * .58), (.4, .24, .4), 'dark', .02)
box((2.6, 1.3, 0), (1.2, .3, .3), 'grey', .05); cyl((2.7, 1.45, -.05), (2.72, 1.68, -.05), .014, 'steel', 10); ball((2.72, 1.71, -.05), .038, 'rubber'); box((2.75, 2.87, 0), (1.6, .03, 2.2), 'trim', .012)
part('truckglass')
add(mesh([(3.78, 1.95, -1.15), (3.78, 1.95, 1.15), (3.555, 2.86, 1.15), (3.555, 2.86, -1.15)], [(0, 1, 2, 3)]), 'glass')
for s in (-1, 1): add(mesh([(2.6, 1.95, s * 1.215), (3.72, 1.95, s * 1.215), (3.5, 2.87, s * 1.215), (2.58, 2.87, s * 1.215)], [(0, 1, 2, 3)]), 'glass')
part('wheelst')  # steering wheel, spins around local x
n = 28; tube([(0, .21 * math.cos(2 * math.pi * i / 16), .21 * math.sin(2 * math.pi * i / 16)) for i in range(17)], .016, 'rubber', 3)
cyl((-.02, 0, 0), (.04, 0, 0), .055, 'dark', 20)
for a in (0, 2.1, 4.19): cyl((0, 0, 0), (0, .2 * math.cos(a), .2 * math.sin(a)), .013, 'dark', 8, bevel=0)
part('tyre')  # axle along z, outside face +z
ring((0, 0, -.19), (0, 0, .19), .58, .33, 'rubber', 40, .045); ring((0, 0, -.17), (0, 0, .17), .34, .27, 'steel', 32, .01); cyl((0, 0, -.02), (0, 0, .05), .28, 'steel', 32); cyl((0, 0, .04), (0, 0, .15), .1, 'dark', 20)
bolts([(.19 * math.cos(i * .628), .19 * math.sin(i * .628), .055) for i in range(10)], (0, 0, 1), .02)
for i in range(30):
    a = 2 * math.pi * i / 30
    for s in (-1, 1): b = a + (.05 if s > 0 else -.05); box((.578 * math.cos(b), .578 * math.sin(b), s * .1), (.045, .055, .17), 'rubber', .006, Matrix.Rotation(b, 3, 'Z'), 1)
part('bed')  # origin on the hinge, x forward, floor at y = .12
L, HW, HH = 4.75, 1.24, 1.2
prism([(-.25, .02), (L, .02), (L, .12), (-.25, .12)], -HW, HW, 'worn', .01)
for s in (-1, 1):
    prism([(-.1, .08), (L, .08), (L, HH), (.15, HH), (-.1, .9)], s * HW - .035, s * HW + .035, 'paint', .01); prism([(.05, .12), (L - .05, .12), (L - .05, HH - .02), (.18, HH - .02)], s * (HW - .042) - .006, s * (HW - .042) + .006, 'worn', 0)
    box((L / 2 + .05, HH, s * HW), (L - .2, .1, .15), 'paint', .02)
    for i in range(7): box((.45 + i * .68, .62, s * (HW + .06)), (.1, 1.08, .08), 'paint', .015)
    box((L / 2, -.06, s * .42), (L - .3, .16, .1), 'dark', .015); text('BHOOMI', .3, (2.49, .66, s * (HW + .105)), (s, 0, 0), (0, 1, 0), 'white', .004)
box((L, .68, 0), (.08, 1.24, HW * 2), 'paint', .015); box((L - .046, .68, 0), (.01, 1.1, HW * 2 - .1), 'worn', 0)
for i in range(6): box((.4 + i * .8, .0, 0), (.1, .1, HW * 2 - .1), 'dark', .01)
cyl((0, 0, -.62), (0, 0, .62), .06, 'steel', 16)
hyd('cylBed', 1.35, .1, 1.5, .07)

# ------------------------------------------------------------------ site props
part('pipe'); ring((-1.2, 0, 0), (1.2, 0, 0), .62, .5, 'concrete', 40, .015); ring((.95, 0, 0), (1.22, 0, 0), .68, .5, 'concrete', 40, .015)
part('culvert')  # origin: water side of wall, water flows to +x (placed facing south)
n = 28; r = .95; hole = [(0 + r * math.cos(2 * math.pi * i / n), 1.05 + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
W = 3.6; H0 = -1.2; H1 = 3.7
def wallring():
    vs = []; fs = []
    outer = []
    for a, b in hole:
        d = Vector((a, b - 1.05)); k = min((W / abs(d.x)) if d.x else 1e9, ((H1 - 1.05) / d.y) if d.y > 0 else (((1.05 - H0) / -d.y) if d.y < 0 else 1e9)); outer.append((d.x * k, 1.05 + d.y * k))
    for x in (0, .45):
        for a, b in hole: vs.append((x, b, a))
        for a, b in outer: vs.append((x, b, a))
    for i in range(n):
        j = (i + 1) % n; fs += [(i, j, n + j, n + i), (2 * n + i, 3 * n + i, 3 * n + j, 2 * n + j), (i, 2 * n + i, 2 * n + j, j), (n + i, n + j, 3 * n + j, 3 * n + i)]
    return mesh(vs, fs)
add(wallring(), 'concrete'); ring((-.12, 1.05, 0), (3.2, 1.05, 0), .98, .84, 'concrete', 36)
box((.22, 3.8, 0), (.75, .25, 7.5), 'concrete', .04)
for s in (-1, 1): prism([(-3.0, H0), (.1, H0), (.1, 3.7), (-.5, 3.7), (-3.0, 1.2)], s * 3.45 - .16, s * 3.45 + .16, 'concrete', .03)
rail([(.3, 3.9, -3.5), (.3, 4.9, -3.5), (.3, 4.9, 3.5), (.3, 3.9, 3.5)], .03, 'yellow'); rail([(.3, 4.4, -3.5), (.3, 4.4, 3.5)], .025, 'yellow')
for z in (-1.75, 0, 1.75): cyl((.3, 3.9, z), (.3, 4.9, z), .025, 'yellow', 10)
part('cone'); box((0, .015, 0), (.36, .03, .36), 'rubber', .01); cyl((0, .03, 0), (0, .68, 0), .135, 'cone', 20, r2=.03); cyl((0, .27, 0), (0, .39, 0), .104, 'white', 20, r2=.083, bevel=0); cyl((0, .47, 0), (0, .55, 0), .069, 'white', 20, r2=.055, bevel=0)
part('stake'); box((0, .55, 0), (.05, 1.5, .03), 'wood', .004); box((0, 1.24, 0), (.054, .12, .034), 'cone', .003)
part('barrier'); prism([(-.3, 0), (.3, 0), (.3, .12), (.14, .34), (.09, .85), (-.09, .85), (-.14, .34), (-.3, .12)], -1.0, 1.0, 'concrete', .02)
part('cabin'); box((0, 1.35, 0), (6.0, 2.5, 2.4), 'cabin', .04)
for i in range(38): x = -2.88 + i * .1557; [box((x, 1.38, s * 1.205), (.07, 2.2, .03), 'cabin', .012, seg=1) for s in (-1, 1) if not (s == 1 and (-1.75 < x < -.75 or .3 < x < 2.1))]
box((-1.25, 1.2, 1.215), (.9, 2.05, .05), 'grey', .01); box((1.2, 1.65, 1.215), (1.6, .95, .05), 'white', .01); box((1.2, 1.65, 1.235), (1.44, .8, .03), 'screen', .005); box((0, 2.63, 0), (6.1, .08, 2.5), 'dark', .02); box((0, .08, 0), (6.05, .16, 2.45), 'dark', .02)

# ------------------------------------------------------------------ finish
total = 0
for n, obs in parts.items():
    bpy.ops.object.select_all(action='DESELECT')
    dg = bpy.context.evaluated_depsgraph_get()
    for o in obs:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
        for p in me.polygons: p.use_smooth = bool(o['sm'])
        if o['sm']:
            bm = bmesh.new(); bm.from_mesh(me)
            for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(50)
            bm.to_mesh(me); bm.free()
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = n; o.data.name = n; o.modifiers.new('w', 'WEIGHTED_NORMAL').keep_sharp = True
    t = sum(len(p.vertices) - 2 for p in o.data.polygons); total += t; print('PART', n, t, [round(v, 2) for v in o.dimensions])
print('TOTAL tris', total)
bpy.ops.export_scene.gltf(filepath=OUT + '/models.glb', export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/../tools/models.blend')
