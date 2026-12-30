# Builds the excavator attachments, the mobile crane and the parts of the house it puts up.
# Run: Blender -b --factory-startup -P tools/build_tools.py -- <outdir>
# Same helpers, axes and pivots as build_models.py: x forward, y up, z right.
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'build_models.py')).read()
head, rest = src.split('# ------------------------------------------------------------------ undercarriage', 1)
exec(head)
pro = open(os.path.join(here, 'build_pro.py')).read()
exec(pro[pro.index("R = lambda a"):pro.index("\npart(")])
mat('brick', (.40, .13, .07), 0, .92); mat('plaster', (.78, .70, .55), 0, .9); mat('door', (.16, .27, .22), 0, .6); mat('pane', (.10, .15, .17), 0, .08); mat('cement', (.46, .45, .43), 0, .93)
V = Vector

# ---------------------------------------------------------------- buckets: the standard shape in two other widths
prof = [(.24, -.07), (.13, .12), (.10, .38), (.24, .66), (.52, .82), (.86, .79), (1.16, .60), (1.40, .30), (1.54, .02)]
def spline(p, n=5):
    o = []
    for i in range(len(p) - 1):
        a, b, c, d = [V(p[max(0, min(len(p) - 1, i + k))]) for k in (-1, 0, 1, 2)]
        for t in range(n): t /= n; o.append(tuple(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return o + [p[-1]]
pf = spline(prof); cen = V((.8, .1))
def ears(m='paint'):
    for s in (-1, 1):
        prism([(-.1, -.09), (.06, -.11), (.2, .02), (.2, .3), (.36, .72), (.2, .74), (.02, .54), (-.16, .5), (-.18, .36), (-.12, .2)], s * .24 - .028, s * .24 + .028, m, .012)
        cyl((0, 0, s * .2), (0, 0, s * .3), .1, 'steel', 20); cyl((-.08, .42, s * .2), (-.08, .42, s * .3), .09, 'steel', 20)
    cyl((-.08, .42, -.28), (-.08, .42, .28), .042, 'worn', 14)
def bucket(name, hw, teeth, ribs):
    part(name); off = lambda p, d: tuple(V(p) - (cen - V(p)).normalized() * d)
    prism(pf + [off(p, -.03) for p in pf][::-1], -hw, hw, 'worn', .004, seg=1)
    prism([off(p, .004) for p in pf][:22] + [off(p, -.01) for p in pf[:22]][::-1], -hw - .002, hw + .002, 'paint', 0)
    for s in (-1, 1):
        prism(pf + [(1.35, -.05), (.8, .04), (.4, -.02)], s * hw - .016, s * hw + .016, 'paint', .006, seg=1)
        prism([(1.0, .05), (1.52, .0), (1.36, .34), (1.18, .3)], s * (hw + .022) - .012, s * (hw + .022) + .012, 'worn', .005)
    ears()
    for k in range(ribs):
        z = 0 if ribs == 1 else -hw * .78 + k * hw * 1.56 / (ribs - 1); q = pf[18:38]
        prism([off(p, .026) for p in q] + [off(p, .002) for p in q][::-1], z - .045, z + .045, 'worn', 0)
    box((1.53, .02, 0), (.13, .045, hw * 2 + .06), 'worn', .012, Matrix.Rotation(-.42, 3, 'Z'))
    for k in range(teeth):
        z = -hw * .86 + k * hw * 1.72 / (teeth - 1); prism([(1.40, .11), (1.60, .07), (1.80, -.12), (1.80, -.14), (1.56, -.055), (1.42, -.02)], z - .05, z + .05, 'worn', .012)
    if not teeth: prism([(1.42, .09), (1.60, .05), (1.80, -.12), (1.78, -.15), (1.56, -.06), (1.42, -.02)], -hw - .02, hw + .02, 'steel', .008)
bucket('tnarrow', .36, 3, 2)
bucket('twide', .98, 0, 7)

# ---------------------------------------------------------------- breaker: points along +x from the stick pin, chisel in its own part
part('tbreaker'); ears('paint')
prism([(.0, .02), (.22, -.06), (.62, .0), (.62, .50), (.2, .62), (.02, .5)], -.21, .21, 'paint', .02)
prism([(.4, .02), (1.42, .05), (1.5, .11), (1.5, .39), (1.42, .45), (.4, .48)], -.19, .19, 'paint', .03, seg=3)
for s in (-1, 1):
    prism([(.44, .06), (1.40, .09), (1.46, .13), (1.46, .37), (1.40, .41), (.44, .44)], s * .2 - .02, s * .2 + .02, 'dark', .01)
    bolts([(x, y, s * .222) for x in (.56, .86, 1.16, 1.36) for y in (.13, .37)], (0, 0, s), .026, 'worn')
    text('BR 14', .13, (.95, .25, s * .224), (s, 0, 0), (0, 1, 0), 'white', .003)
    tube([(.1, .5, s * .11), (.02, .66, s * .1), (-.3, .62, s * .09), (-.6, .3, s * .1)], .022, 'rubber')
ring((1.46, .25, 0), (1.6, .25, 0), .135, .078, 'steel', 32); cyl((1.36, .25, 0), (1.5, .25, 0), .16, 'dark', 32)
part('tchisel')  # slides along x, origin at the housing end
cyl((-.3, 0, 0), (.5, 0, 0), .074, 'worn', 28); cyl((.5, 0, 0), (.72, 0, 0), .074, 'steel', 28, .012); ring((.1, 0, 0), (.13, 0, 0), .079, .07, 'steel', 28)

# ---------------------------------------------------------------- grabber: hanging frame with two jaws on pins at (.62, y, 0)
part('tgrab'); ears('paint')
prism([(.0, .02), (.2, -.05), (.34, .02), (.34, .48), (.2, .58), (.02, .5)], -.2, .2, 'paint', .02)
cyl((.32, .25, 0), (.46, .25, 0), .25, 'dark', 36); ring((.45, .25, 0), (.50, .25, 0), .27, .1, 'steel', 36); bolts([(.505, .25 + .2 * math.cos(a * .785), .2 * math.sin(a * .785)) for a in range(8)], (1, 0, 0), .018)
box((.60, .25, 0), (.22, .62, .30), 'paint', .03, seg=3)
for s in (-1, 1): cyl((.66, .25 + s * .24, -.24), (.66, .25 + s * .24, .24), .055, 'worn', 20); cyl((.62, .25 + s * .05, -.2), (.62, .25 + s * .05, .2), .04, 'steel', 16)
part('tjaw')  # one curved jaw: pivot at the origin, closes towards -y at the tip, x away from the stick
curve = [(-.02, .10), (.18, .30), (.45, .40), (.75, .34), (.98, .12), (1.06, -.14)]
cs = spline(curve, 5); inner = [tuple(V(p) + (V((.35, -.2)) - V(p)).normalized() * .055) for p in cs]
for z in (-.42, -.21, 0, .21, .42): prism(cs + inner[::-1], z - .032, z + .032, 'worn', .008)
for i in (6, 13, 20): x, y = cs[i]; box((x, y, 0), (.05, .05, .92), 'paint', .01)
prism([(-.1, -.08), (.1, -.09), (.3, .2), (.24, .34), (.02, .16), (-.09, .07)], -.19, .19, 'paint', .015)
for z in (-.42, -.21, 0, .21, .42): prism([(1.0, .06), (1.075, .04), (1.10, -.24), (1.07, -.25), (1.01, -.1)], z - .024, z + .024, 'steel', .006)

# ---------------------------------------------------------------- mobile crane. carrier: origin on the ground, slew centre at x = -1.5
part('ccar')
for s in (-1, 1): prism([(-5.0, .92), (5.0, .80), (5.0, 1.12), (3.2, 1.24), (-5.0, 1.24)], s * .5 - .06, s * .5 + .06, 'dark', .012)
for x in (-4.9, -2.9, -.2, 1.6, 3.4): box((x, 1.04, 0), (.16, .22, 1.0), 'dark', .012)
prism([(-5.05, 1.22), (2.75, 1.22), (2.75, 1.36), (-5.05, 1.36)], -1.24, 1.24, 'grey', .015)                      # deck
for s in (-1, 1):
    prism([(-5.05, 1.05), (-3.95, 1.05), (-3.95, 1.36), (-5.05, 1.36)], s * 1.17 - .06, s * 1.17 + .06, 'yellow', .015)
    box((-.35, .98, s * 1.05), (1.15, .52, .36), 'yellow', .03, seg=3); box((1.15, .98, s * 1.05), (1.3, .5, .36), 'dark', .03, seg=3)
    for k in range(3): box((.7 + k * .45, .98, s * 1.24), (.06, .4, .02), 'steel', .005)
    for x in (-3.9, -2.52, 3.42):                                                                          # mudguards
        a = arc(x, .56, .66, 0, math.pi, 14); prism(a + [(p[0], p[1] + .04) for p in a][::-1], s * 1.02 - .22, s * 1.02 + .22, 'dark', 0)
    box((-4.97, 1.17, s * .95), (.05, .13, .34), 'red', .01); box((-5.0, .72, s * .95), (.04, .4, .5), 'rubber', .01)
    for x in (-4.6, 2.2): box((x, .82, 0 + s * .62), (.32, .26, .9), 'yellow', .02)                          # outrigger boxes
cyl((-1.5, 1.34, 0), (-1.5, 1.52, 0), .78, 'steel', 48); ring((-1.5, 1.36, 0), (-1.5, 1.46, 0), .86, .76, 'dark', 48)
# driver's cab: low and wide, the boom lies above it
cabp = [(2.85, .78), (4.95, .74), (5.06, 1.0), (4.98, 1.62), (4.62, 2.44), (4.45, 2.52), (2.95, 2.52), (2.85, 2.42)]
prism(cabp, -1.2, 1.2, 'yellow', .05, seg=3)
prism([(4.905, 1.70), (5.02, 1.72), (4.66, 2.40), (4.59, 2.38)], -1.08, 1.08, 'pane', .015)
for s in (-1, 1):
    prism([(3.45, 1.62), (4.82, 1.62), (4.52, 2.34), (3.45, 2.34)], s * 1.2 - .012, s * 1.2 + .012, 'pane', .02)
    rail([(3.36, 1.0, s * 1.215), (3.36, 2.42, s * 1.215)], .008, 'dark'); rail([(4.88, .92, s * 1.215), (4.9, 1.6, s * 1.215)], .008, 'dark'); box((3.6, 1.48, s * 1.225), (.2, .035, .03), 'dark', .008)
    rail([(4.7, 2.1, s * 1.2), (4.86, 2.18, s * 1.42), (4.86, 1.75, s * 1.42)], .015, 'dark'); box((4.84, 1.95, s * 1.43), (.07, .42, .2), 'dark', .03, seg=3)
    box((5.05, .98, s * .86), (.06, .17, .36), 'lamp', .03, seg=3); box((5.045, .98, s * .59), (.05, .13, .13), 'orangeglow', .02); box((4.2, .62, s * 1.1), (.55, .07, .2), 'dark', .01); box((4.2, .86, s * 1.12), (.5, .06, .16), 'dark', .01)
box((5.06, .78, 0), (.16, .26, 2.46), 'dark', .04, seg=3); box((5.03, 1.36, 0), (.05, .2, 1.3), 'dark', .02); text('MITTI', .22, (5.075, 1.36, 0), (0, 0, -1), (0, 1, 0), 'white', .004)
for z in (-.8, .8): cyl((3.3, 2.5, z), (3.3, 2.66, z), .07, 'orangeglow', 20)
box((2.62, 1.85, .95), (.22, .95, .34), 'dark', .04); cyl((2.62, 2.3, .95), (2.62, 2.9, .95), .06, 'steel', 20)
prism([(2.5, 1.36), (2.62, 1.36), (2.62, 2.75), (2.5, 2.75)], -.36, .36, 'yellow', .015); box((2.56, 2.80, 0), (.24, .1, .92), 'rubber', .02)  # boom rest
part('cwheel')  # origin at the centre, axle along z, outside +z
cyl((0, 0, -.17), (0, 0, .17), .56, 'rubber', 44, bevel=.05)
for i in range(22):
    a = i / 22 * math.tau
    for s in (-1, 1): box((math.cos(a + s * .06) * .562, math.sin(a + s * .06) * .562, s * .085), (.03, .06, .15), 'rubber', .006, R(a) @ R(s * .3, 'X'), 1)
cyl((0, 0, .10), (0, 0, .175), .35, 'steel', 36); cyl((0, 0, .12), (0, 0, .23), .16, 'grey', 28); ring((0, 0, .15), (0, 0, .195), .36, .31, 'steel', 36)
bolts([(.24 * math.cos(k * .628), .24 * math.sin(k * .628), .18) for k in range(10)], (0, 0, 1), .021)
part('cleg')  # outrigger: beam along +z from the carrier side, origin at the side of the deck
box((0, 0, .10), (.22, .2, 1.9), 'steel', .015); cyl((0, -.42, .95), (0, .3, .95), .1, 'yellow', 24)
part('cfoot'); cyl((0, 0, 0), (0, .62, 0), .06, 'chrome', 20); cyl((0, -.05, 0), (0, .02, 0), .30, 'dark', 32)
# upper structure: origin at the slew ring, y from the ring
part('cup')
box((-.35, .14, 0), (3.3, .24, 1.5), 'yellow', .03, seg=3)
for s in (-1, 1): prism([(-1.75, .24), (.25, .24), (-.55, 1.25), (-1.3, 1.62), (-1.75, 1.5)], s * .52 - .045, s * .52 + .045, 'yellow', .02)
box((-2.05, .62, 0), (.78, 1.0, 2.3), 'dark', .05, seg=3); text('28 t', .34, (-2.445, .62, 0), (0, 0, 1), (0, 1, 0), 'yellow', .005)
cyl((-1.1, .62, -.42), (-1.1, .62, .42), .27, 'steel', 32)
for z in range(-6, 7): ring((-1.1, .62, z * .062 - .028), (-1.1, .62, z * .062 + .028), .295, .26, 'dark', 28, 0)
for s in (-1, 1): cyl((-1.1, .62, s * .43), (-1.1, .62, s * .48), .37, 'yellow', 32)
box((-.9, .55, .98), (1.5, .62, .42), 'yellow', .04, seg=3); grille((-.9, .6, 1.2), 1.1, .42, 7)
prism([(.0, .26), (1.32, .26), (1.42, .8), (1.20, 1.86), (1.02, 1.94), (.0, 1.94)], -1.28, -.58, 'yellow', .04, seg=3)          # operator's cab
prism([(1.335, .56), (1.435, .82), (1.23, 1.80), (1.17, 1.80)], -1.22, -.64, 'pane', .012)
for z in (-1.285, -.575): prism([(.35, .86), (1.32, .86), (1.14, 1.78), (.35, 1.78)], z - .012, z + .012, 'pane', .015)
prism([(.2, 1.945), (.95, 1.945), (.95, 1.965), (.2, 1.965)], -1.18, -.68, 'pane', .01)
rail([(.0, 1.96, -1.2), (.0, 2.1, -1.2), (1.0, 2.1, -1.2)], .014, 'steel')
part('cb1')  # boom sections: pivot at the origin, x along the boom
def boom(x0, x1, w, h, m, y=0):
    q = [(-w, -h * .62), (-w * .55, -h), (w * .55, -h), (w, -h * .62), (w, h), (-w, h)]
    vs = [(x, y + b, a) for x in (x0, x1) for a, b in q]; add(mesh(vs, [tuple(range(6)), tuple(range(6, 12))] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)]), m, .02, 2)
boom(-.35, 7.6, .33, .40, 'yellow', .1); boom(7.45, 7.62, .37, .44, 'dark', .1); cyl((0, 0, -.44), (0, 0, .44), .1, 'steel', 24)
for s in (-1, 1): prism([(2.1, -.28), (3.1, -.28), (2.75, -.62), (2.45, -.62)], s * .2 - .03, s * .2 + .03, 'yellow', .01); text('MITTI', .42, (5.0, .1, s * .335), (s, 0, 0), (0, 1, 0), 'dark', .004)
cyl((2.6, -.5, -.3), (2.6, -.5, .3), .06, 'steel', 18)
part('cb2'); boom(-6.6, .0, .275, .335, 'yellow', .1); boom(-.12, .02, .31, .37, 'dark', .1)
part('cb3'); boom(-6.2, .0, .22, .275, 'yellow', .1)
for s in (-1, 1): prism([(-.3, -.2), (.35, -.34), (.62, -.30), (.62, .0), (.3, .42), (-.3, .40)], s * .16 - .025, s * .16 + .025, 'dark', .012)
cyl((.45, -.16, -.13), (.45, -.16, .13), .19, 'steel', 32); cyl((.22, .34, -.13), (.22, .34, .13), .13, 'steel', 28); lamp((.1, -.4, 0), 1, .16, .08)
part('chook')  # hook block: origin at the rope end, hangs down to y = -1
for s in (-1, 1): prism([(-.17, -.08), (.17, -.08), (.2, -.34), (.1, -.56), (-.1, -.56), (-.2, -.34)], s * .11 - .02, s * .11 + .02, 'yellow', .015); 
cyl((0, -.28, -.09), (0, -.28, .09), .19, 'steel', 32); cyl((0, -.28, -.15), (0, -.28, .15), .045, 'dark', 18); cyl((0, -.52, 0), (0, -.66, 0), .055, 'steel', 20)
hk = [(0, -.64), (.02, -.72), (.10, -.80), (.10, -.92), (0, -.985), (-.10, -.94), (-.125, -.85)]
tube([(a, b, 0) for a, b in hk], .034, 'worn', 8)
part('cball'); ball((0, -1.28, 0), .56, 'dark', sub=5); cyl((0, -.76, 0), (0, -.6, 0), .12, 'steel', 24, .07); ring((0, -.55, -.03), (0, -.55, .03), .11, .055, 'worn', 28)

# ---------------------------------------------------------------- precast parts of the 8 x 6 m house. origin at the lifting point of each part, y up
def panel(name, L, holes, H=2.9, t=.18, m='plaster'):
    """wall along x, outside +z; holes: (x0, x1, y0, y1)."""
    part(name); xs = sorted({-L / 2, L / 2, *[h[0] for h in holes], *[h[1] for h in holes]})
    for a, b in zip(xs, xs[1:]):
        mid = (a + b) / 2; hs = [h for h in holes if h[0] <= mid <= h[1]]; y = 0
        for h in hs:
            if h[2] > y: box((mid, (y + h[2]) / 2 - H, 0), (b - a + .001, h[2] - y, t), m, 0)
            y = h[3]
        box((mid, (y + H) / 2 - H, 0), (b - a + .001, H - y, t), m, 0)
    for x0, x1, y0, y1 in holes:
        w = .05
        for a, b in (((x0 + x1) / 2, (x1 - x0, w)),): box((a, y1 - w / 2 - H, .02), (b[0], w, t + .06), 'door', .008)
        for x in (x0 + w / 2, x1 - w / 2): box((x, (y0 + y1) / 2 - H, .02), (w, y1 - y0, t + .06), 'door', .008)
        if y0 > .3:
            box(((x0 + x1) / 2, y0 - H, .06), (x1 - x0 + .16, .06, t + .16), 'cement', .012); box(((x0 + x1) / 2, (y0 + y1) / 2 - H, 0), (x1 - x0, y1 - y0, .02), 'pane', 0); box(((x0 + x1) / 2, (y0 + y1) / 2 - H, 0), (.04, y1 - y0, .06), 'door', .005)
            for k in range(1, 5): box(((x0 + x1) / 2, y0 + (y1 - y0) * k / 5 - H, .05), (x1 - x0, .014, .014), 'dark', 0)
        else:
            box(((x0 + x1) / 2, (y0 + y1) / 2 - H, .02), (x1 - x0 - .08, y1 - y0 - .04, .05), 'door', .01)
            for k in range(2): box(((x0 + x1) / 2, y0 + .55 + k * .95 - H, .05), (x1 - x0 - .34, .7, .02), 'door', .015)
            ball((x1 - .16, y0 + 1.02 - H, .07), .03, 'steel')
    box((0, .012 - H, t / 2 + .01), (L, .34, .03), 'cement', .006)
    for x in (-L * .3, L * .3): ring((x, .05, -.03), (x, .05, .03), .07, .045, 'steel', 20)
panel('hlong1', 8, [(-.5, .5, 0, 2.15), (-3.0, -1.7, .95, 2.15), (1.7, 3.0, .95, 2.15)])
panel('hlong2', 8, [(-2.7, -1.4, .95, 2.15), (1.4, 2.7, .95, 2.15)])
panel('hside', 5.64, [(-.65, .65, .95, 2.15)])
part('hbeam'); box((0, -.17, 0), (6.0, .34, .24), 'cement', .012)
for x in (-1.8, 1.8): ring((x, .04, -.03), (x, .04, .03), .07, .045, 'steel', 20)
part('hroof'); box((0, -.08, 0), (2.95, .16, 6.9), 'cement', .012)
for x in (-.9, .9):
    for z in (-2, 2): ring((x, .04, z - .03), (x, .04, z + .03), .07, .045, 'steel', 16)
part('hslab'); box((0, -.1, 0), (8.5, .2, 6.5), 'cement', .02)

fin = rest.split('# ------------------------------------------------------------------ finish', 1)[1].split('bpy.ops.export_scene')[0]
exec(fin)
bpy.ops.export_scene.gltf(filepath=OUT + '/tools.glb', export_format='GLB', export_apply=True, export_yup=True, export_texcoords=False, export_animations=False)
