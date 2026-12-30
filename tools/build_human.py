# Builds assets/worker.glb: a Microsoft Rocketbox avatar (MIT licence) with its motion-captured clips on one skeleton.
# Blender -b --factory-startup -P tools/build_human.py -- <folder with av/ and an/> <assets folder>
#   av/m.fbx + av/m108_*.tga  from Assets/Avatars/Professions/Construction_Male_08
#   an/<clip>.fbx             from Assets/Animations (names in CLIPS)
import bpy, sys, os
from mathutils import Matrix, Vector
SRC, OUT = sys.argv[sys.argv.index('--') + 1:][:2]
# name in the game: file, first and last frame, keep every nth frame, loops
CLIPS = {'idle': ('m_idle_breathe_01', 1, 83, 2, 1), 'look': ('m_idle_look_around_01', 1, 140, 2, 0), 'walk': ('m_walk_neutral', 1, 33, 1, 1), 'run': ('m_run_neutral', 1, 24, 1, 1),
         'sit': ('m_sit_chair_breathe_01', 1, 121, 3, 0), 'crouch': ('m_crouch_in', 1, 136, 2, 0)}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.fps = 30
def load(p):
    a, b = set(bpy.data.objects), set(bpy.data.actions); bpy.ops.import_scene.fbx(filepath=p)
    return [o for o in bpy.data.objects if o not in a], [o for o in bpy.data.actions if o not in b]
objs, _ = load(f'{SRC}/av/m.fbx')
arm = next(o for o in objs if o.type == 'ARMATURE'); mesh = next(o for o in objs if o.type == 'MESH')
for o in objs:
    if o.type == 'EMPTY': bpy.data.objects.remove(o)

# the small face bones never move in the game, so their weights go to the head
FACE = {b.name for b in arm.data.bones if b.parent and any(p.name == 'Bip01 Head' for p in b.parent_recursive)}
head = mesh.vertex_groups['Bip01 Head']
for v in mesh.data.vertices:
    w = sum(g.weight for g in v.groups if mesh.vertex_groups[g.group].name in FACE)
    if w: head.add([v.index], w, 'ADD')
for n in FACE:
    g = mesh.vertex_groups.get(n)
    if g: mesh.vertex_groups.remove(g)
bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
for n in FACE: arm.data.edit_bones.remove(arm.data.edit_bones[n])
bpy.ops.object.mode_set(mode='OBJECT')

# metres, standing on the origin, one clean transform
bpy.ops.object.select_all(action='DESELECT'); mw = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = mw
for o in (arm, mesh): o.select_set(True)
if arm.animation_data: arm.animation_data_clear()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
mesh.parent = arm
for m in mesh.modifiers:
    if m.type == 'ARMATURE': m.object = arm
bpy.ops.object.shade_smooth()

def bones(a):
    out = []
    def go(b): out.append(b); [go(c) for c in b.children]
    [go(b) for b in a.data.bones if not b.parent]; return out
order = bones(arm); rest = {b.name: b.matrix_local.copy() for b in order}
for p in arm.pose.bones: p.rotation_mode = 'QUATERNION'
arm.animation_data_create()
def retarget(name, file, first, last, step, loop):
    new, acts = load(f'{SRC}/an/{file}.fbx'); src = next(o for o in new if o.type == 'ARMATURE')
    act = bpy.data.actions.new(name); arm.animation_data.action = act; prev = {}; frames = list(range(first, last + 1, step)); hipat = lambda f: (sc.frame_set(f), src.matrix_world @ src.pose.bones['Bip01 Pelvis'].head)[1]; A, B = hipat(first), hipat(last); drift = Vector((B.x - A.x, B.y - A.y, 0)) if loop else Vector()
    for i, f in enumerate(frames):
        sc.frame_set(f); W = {p.name: (src.matrix_world @ p.matrix).to_quaternion() for p in src.pose.bones}
        hip = src.matrix_world @ src.pose.bones['Bip01 Pelvis'].head - drift * (f - first) / (last - first); pose = {}  # walks on the spot, the game moves it
        for b in order:
            p = arm.pose.bones[b.name]; R = W[b.name].to_matrix().to_4x4()
            if b.parent:
                par = b.parent.name; pos = pose[par] @ (rest[par].inverted() @ rest[b.name]).to_translation()
            else: pos = Vector((hip.x, hip.y, hip.z))
            pose[b.name] = Matrix.Translation(pos) @ R
            base = (rest[b.parent.name].inverted() @ rest[b.name]).inverted() @ pose[b.parent.name].inverted() @ pose[b.name] if b.parent else rest[b.name].inverted() @ pose[b.name]
            q = base.to_quaternion()
            if b.name in prev and prev[b.name].dot(q) < 0: q.negate()
            prev[b.name] = q; p.rotation_quaternion = q; p.keyframe_insert('rotation_quaternion', frame=f - first)
            if not b.parent: p.location = base.to_translation(); p.keyframe_insert('location', frame=f - first)
        if not i: print('CLIP', name, 'moves', round(drift.length, 3), 'm in', round((last - first) / 30, 3), 's')
    for o in new: bpy.data.objects.remove(o)
    act.use_fake_user = True; return act
for n, c in CLIPS.items(): retarget(n, *c)
for a in list(bpy.data.actions):
    if a.name not in CLIPS: bpy.data.actions.remove(a)
arm.animation_data.action = None
for n in CLIPS:
    t = arm.animation_data.nla_tracks.new(); t.name = n; t.strips.new(n, 0, bpy.data.actions[n])

def img(part, kind, size, data):
    i = bpy.data.images.load(f'{SRC}/av/m108_{part}_{kind}.tga'); i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'; h = max(1, round(size * i.size[1] / i.size[0])); i.scale(size, h); return i
import numpy as np
for m in mesh.data.materials:
    part = m.name.split('_')[1].split('.')[0]; m.use_nodes = True; T = m.node_tree; T.nodes.clear(); out = T.nodes.new('ShaderNodeOutputMaterial'); b = T.nodes.new('ShaderNodeBsdfPrincipled'); T.links.new(b.outputs[0], out.inputs[0]); m.name = 'worker_' + part; m.blend_method = 'OPAQUE'
    c = T.nodes.new('ShaderNodeTexImage'); c.image = img(part, 'color', 2048 if part == 'body' else 1024, False); T.links.new(c.outputs[0], b.inputs['Base Color'])
    n = T.nodes.new('ShaderNodeTexImage'); n.image = img(part, 'normal', 1024 if part != 'helmet' else 512, True); N = T.nodes.new('ShaderNodeNormalMap'); T.links.new(n.outputs[0], N.inputs[1]); T.links.new(N.outputs[0], b.inputs['Normal'])
    # shiny where the specular map is bright
    s = img(part, 'specular', 512, True); a = np.empty(len(s.pixels), np.float32); s.pixels.foreach_get(a); a = a.reshape(-1, 4); l = a[:, :3].mean(1); r = np.ones_like(a); r[:, 0] = 1; r[:, 2] = 0; r[:, 1] = np.clip({'body': .92, 'head': .66, 'helmet': .55}[part] - l * .45, .28, 1); s.pixels.foreach_set(r.ravel()); s.update(); s.pack()
    R = T.nodes.new('ShaderNodeTexImage'); R.image = s; S = T.nodes.new('ShaderNodeSeparateColor'); T.links.new(R.outputs[0], S.inputs[0]); T.links.new(S.outputs['Green'], b.inputs['Roughness']); b.inputs['Metallic'].default_value = 0
bpy.ops.object.select_all(action='DESELECT'); arm.select_set(True); mesh.select_set(True); arm.name = 'worker'
bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'worker.glb'), use_selection=True, export_format='GLB', export_image_format='WEBP', export_image_quality=84, export_animations=True, export_animation_mode='NLA_TRACKS', export_force_sampling=False, export_optimize_animation_size=True, export_tangents=False, export_yup=True, export_influence_nb=4)
print('DONE', os.path.getsize(os.path.join(OUT, 'worker.glb')))
