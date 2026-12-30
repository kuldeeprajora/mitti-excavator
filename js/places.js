// Villages, farms, poles, crops, animals: instanced models placed over the open world, drawn by distance.
import * as THREE from 'three';
import { Flock, building, closed } from './cull.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { ROADS, FIELDS, QUARRY, BRIDGE, LAKE2, lines, WL } from './land.js';
import { FAR, tarRoad } from './far.js';
import { U } from './world.js';
// Rampur grows with the player's work: so many finished jobs and missions, and what the village makes of them.
export const GROWTH = [[2, 'Two new houses have gone up in Rampur'], [5, 'Street lamps now light the village lane'], [9, 'The village lane has a tar surface now'], [14, 'A second shop has opened in Rampur']];
const LANE = ROADS.find(r => r.name === 'Village lane');
const rand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
let loader; export const glb = async (renderer, name) => { loader ||= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(new KTX2Loader().setTranscoderPath('vendor/addons/libs/basis/').detectSupport(renderer)); return loader.loadAsync(`assets/world/${name}.glb`); };

// Joins every part of a model that shares a material into one geometry, in model space. pose: seconds into an animation clip.
export function bake(gltf, { pose, clip = 0, skip } = {}) {
  const root = gltf.scene; if (pose !== undefined && gltf.animations[clip]) { const x = new THREE.AnimationMixer(root); x.clipAction(gltf.animations[clip]).play(); x.setTime(pose); }
  root.updateMatrixWorld(true); const by = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3();
  root.traverse(o => { if (!o.isMesh || skip?.(o)) return; const m = o.material, key = m.name + m.uuid, e = by.get(key) || by.set(key, { m, p: [], n: [], u: [], i: [], c: m.vertexColors ? [] : null }).get(key), g = o.geometry, P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, K = g.attributes.color, base = e.p.length / 3; nm.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (o.isSkinnedMesh) { o.applyBoneTransform(i, v); } v.applyMatrix4(o.matrixWorld); e.p.push(v.x, v.y, v.z); if (N) n.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); e.n.push(n.x, n.y, n.z); e.u.push(T ? T.getX(i) : 0, T ? T.getY(i) : 0); if (e.c) K ? e.c.push(K.getX(i), K.getY(i), K.getZ(i)) : e.c.push(1, 1, 1); }
    if (g.index) for (let i = 0; i < g.index.count; i++) e.i.push(base + g.index.getX(i)); else for (let i = 0; i < P.count; i++) e.i.push(base + i); });
  return [...by.values()].map(e => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(e.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(e.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(e.u, 2)); if (e.c) g.setAttribute('color', new THREE.Float32BufferAttribute(e.c, 3)); g.setIndex(e.i); const m = plain(e.m); if (m.side === THREE.DoubleSide && !m.transparent && !m.alphaTest && closed(g)) { m.side = THREE.FrontSide; m.shadowSide = THREE.DoubleSide; } return { g, m }; });
}
export const lampMats = [];
// Leaves let sunlight through and are lit mostly from above, whichever way a single leaf faces.
function leafy(m) {
  if (/^fig_leaves/.test(m.name)) m.color.setRGB(.42, .44, .40); if (/^acacia_leaves/.test(m.name)) m.color.setRGB(.50, .66, .42);
  m.onBeforeCompile = s => { s.uniforms.sunCol = U.sunCol; s.uniforms.sunDir = U.sunDir; s.uniforms.amb = U.amb; s.uniforms.time = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n{ vec3 o=instanceMatrix[3].xyz; float k=min(position.y,14.)*.0042; transformed.x+=(sin(time*1.1+o.x)+.5*sin(time*2.7+position.z*1.3+o.z))*k; transformed.z+=sin(time*.9+o.z+position.x)*k*.7; }\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 sunCol,sunDir,amb;').replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n{ vec2 z=vMapUv*vec2(textureSize(map,0)); vec2 a=dFdx(z),b=dFdy(z); diffuseColor.a*=1.+max(0.,.5*log2(max(dot(a,a),dot(b,b))))*.28; }\n#endif').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal=normalize(mix(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),.45));').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 L=normalize((viewMatrix*vec4(sunDir,0.)).xyz); float th=pow(max(0.,dot(-normalize(vViewPosition),L)),2.); totalEmissiveRadiance+=diffuseColor.rgb*(sunCol*(.10+.22*th)+amb*.42); }'); };
  m.customProgramCacheKey = () => 'leaf'; }
// Windows and lamp heads that light up after dark. The models keep everything in one material, so the glass is found by its look.
const dusk = { value: 0 };
function nightLit(m) {
  const lamp = m.name === 'street_lamp';
  m.onBeforeCompile = s => { s.uniforms.dusk = dusk; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec4 vLit;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLit=vec4(position.y,normal.y,0.,0.);\n#ifdef USE_INSTANCING\nvLit.z=fract(instanceMatrix[3].x*.37+instanceMatrix[3].z*.11); vLit.w=step(.9,normalize(instanceMatrix[1].xyz).y);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float dusk; varying vec4 vLit;').replace('#include <emissivemap_fragment>', lamp ? 'totalEmissiveRadiance+=vec3(1.,.74,.42)*9.*dusk*vLit.w*step(7.4,vLit.x)*step(vLit.y,-.6);' : '{ float w=step(roughnessFactor,.32)*step(dot(diffuseColor.rgb,vec3(.33)),.10); totalEmissiveRadiance+=vec3(1.,.60,.24)*.85*w*dusk*step(vLit.z,.75); }'); };
  m.customProgramCacheKey = () => 'lit' + lamp; }
function plain(m) { if (/^(adobe-house|village-house|village-shop|street_lamp)/.test(m.name)) nightLit(m); if (m.transmission) { m.transmission = 0; m.transparent = true; m.opacity = .55; m.color.setRGB(.05, .07, .08); } if (/lamp|light|lens|glow/i.test(m.name) && !/trim|street/i.test(m.name)) { m.emissive = /red|rear/i.test(m.name) ? new THREE.Color(.9, .02, .01) : /amber/i.test(m.name) ? new THREE.Color(.5, .16, 0) : new THREE.Color(1, .78, .45); m.emissiveMap = null; m.emissiveIntensity = 0; lampMats.push(m); } if (m.alphaTest || m.transparent && m.map) { m.transparent = false; m.alphaTest = .4; m.alphaToCoverage = true; leafy(m); } m.envMapIntensity = .8; return m; }

// One kind of object with levels of detail. The light far level comes first; the detailed ones are fetched
// the first time the player gets close enough to need them, so nobody downloads models they never walk up to.
class Kind {
  constructor(scene, name, load, levels, items, opt) { Object.assign(this, { scene, name, load, items, opt }); this.lods = levels.map(([l, range]) => ({ l, range, meshes: null, busy: false })); for (const it of items) it.matrix = new THREE.Matrix4(); }
  async fetch(q) { if (q.busy || q.meshes) return; q.busy = true; const last = q === this.lods[this.lods.length - 1], n = last ? this.items.length : Math.min(this.items.length, this.opt.cap || 160), parts = await this.load(this.name, q.l, this.opt); q.cap = Math.max(1, n); const flock = ms => { q.flock = new Flock(ms, q.cap); return ms; };
    q.meshes = flock(parts.map(({ g, m }) => { const o = new THREE.InstancedMesh(g, m, q.cap); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = this.opt.shadow !== false && (!last || this.lods.length === 1); o.receiveShadow = true; if (m.transparent) { o.layers.set(1); o.castShadow = false; o.renderOrder = 6; } this.scene.add(o); return o; })); this.fresh = true; }
  place(it, h) { it.y = h(it.x, it.z) + (it.up || 0); const s = it.s || 1; it.matrix.makeRotationY(it.r || 0).scale(new THREE.Vector3(s, it.sy || s, s)).setPosition(it.x, it.y, it.z); it.set = true; }
  refresh(eye, k, h) {
    const L = this.lods, n = L.map(() => 0); for (const it of this.items) { if (it.dead) continue; const d = Math.hypot(it.x - eye.x, it.z - eye.z); let l = L.findIndex(q => d < q.range * (q === L[L.length - 1] ? k : Math.max(.6, k))); if (l < 0) continue; if (!it.set || (it.soft && d < 60)) this.place(it, h); if (!L[l].meshes) this.fetch(L[l]).catch(e => console.warn(this.name, e)); while (l < L.length && (!L[l].meshes || n[l] >= L[l].cap)) l++; if (l >= L.length) continue; L[l].flock.put(n[l], it.matrix, it); n[l]++; }
    L.forEach((q, l) => q.flock?.done(n[l]));
  }
}

export class Places {
  constructor(scene, renderer, reach, detail, trees) { this.trees = trees; this.detail = detail; this.scene = scene; this.r = renderer; this.reach = reach; this.kinds = []; this.boxes = new Map(); this.crops = []; this.lamps = []; this.anim = []; this.ready = this.build().catch(e => console.warn('places', e)); }
  // Solid footprint: centre, heading, half length and width, height.
  solid(x, z, r, a, b, h, y) { const o = { x, z, c: Math.cos(r), s: Math.sin(r), a, b, top: (y ?? FAR.h(x, z)) + h }, R = Math.hypot(a, b) + 3; for (let i = Math.floor((x - R) / 16); i <= Math.floor((x + R) / 16); i++) for (let j = Math.floor((z - R) / 16); j <= Math.floor((z + R) / 16); j++) { const k = i * 4096 + j; (this.boxes.get(k) || this.boxes.set(k, []).get(k)).push(o); } return o; }
  // Shows the village as it stands after the given amount of work.
  grow(level) {
    this.level = level; for (const k of this.kinds) for (const it of k.items) if (it.stage) { it.dead = it.stage > level; it.set = false; if (it.box) it.box.off = it.dead; if (!it.dead && it.wall && !it.told) { it.told = 1; building(...it.wall); } }
    for (const l of this.later || []) { const i = this.lamps.indexOf(l); if (level >= 2 && i < 0) this.lamps.push(l); if (level < 2 && i >= 0) this.lamps.splice(i, 1); } this.fresh = true;
  }
  tar(level) { tarRoad(LANE, level >= 3); return level >= 3; }
  near(x, z) { return this.boxes.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)) || []; }
  gap(x, z, y = -99) { let m = 9; for (const o of this.near(x, z)) { if (o.off || y > o.top) continue; const dx = x - o.x, dz = z - o.z, u = Math.abs(dx * o.c - dz * o.s) - o.a, v = Math.abs(dx * o.s + dz * o.c) - o.b; m = Math.min(m, u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)); } return m; }
  obst(x, y, z) { let m = -9; for (const o of this.near(x, z)) { if (o.off) continue; const dx = x - o.x, dz = z - o.z; if (Math.abs(dx * o.c - dz * o.s) < o.a && Math.abs(dx * o.s + dz * o.c) < o.b) m = Math.max(m, o.top - y); } return m; }
  async build() {
    const rn = rand(77), G = (n, l) => glb(this.r, n + '-' + l), H = (x, z) => this.h(x, z);
    // near: how close the full-detail and the middle model take over
    const parts = (name, l, opt) => G(name, l).then(g => bake(g, opt)), add = async (name, far, items, opt = {}) => {
      if (!items.length) return; const [a, b] = opt.near || [28, 70], base = opt.base ?? 2, lv = opt.only ? [[base, far]] : this.detail > 1 ? [[0, a], [1, b], [base, far]] : this.detail ? [[0, a * .55], [1, b * .8], [base, far]] : [[1, b * .55], [base, far]]; const k = new Kind(this.scene, name, parts, lv.filter(([l, r], i) => i === lv.length - 1 || l < base && r > 0), items, opt); await k.fetch(k.lods[k.lods.length - 1]); this.kinds.push(k); this.fresh = true; this.loose?.register(k);
      if (opt.box) for (const it of items) it.box = this.solid(it.x + (opt.box[3] || 0) * Math.cos(it.r || 0), it.z - (opt.box[3] || 0) * Math.sin(it.r || 0), it.r || 0, opt.box[0] * (it.s || 1), opt.box[1] * (it.s || 1), opt.box[2] * (it.s || 1), it.y0); if (opt.box && /house|shop|school|warehouse|barn|workshop/.test(name)) for (const it of items) { const w = [it.x + (opt.box[3] || 0) * Math.cos(it.r || 0), it.z - (opt.box[3] || 0) * Math.sin(it.r || 0), it.r || 0, opt.box[0] * (it.s || 1), opt.box[1] * (it.s || 1), it.y0 ?? FAR.h(it.x, it.z), opt.box[2] * (it.s || 1)]; if (it.stage) it.wall = w; else building(...w); } if (items.some(q => q.stage)) this.grow(this.level || 0); return k; };
    const at = (x, z, r = 0, o = {}) => ({ x, z, r, ...o });
    // poles and lamps follow the roads
    const poles = [], lights = [], signs = [], fences = [];
    for (const r of ROADS) { let run = 0; const L = r.line; for (let i = 1; i < L.length; i++) { const [a, b] = [L[i - 1], L[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / d, dz = (b[1] - a[1]) / d; for (let q = 0; q < d; q += 1) { run++; const x = a[0] + dx * q, z = a[1] + dz * q, spot = (o, side) => { const X = x - dz * o * side, Z = z + dx * o * side, n = lines(X, Z); return Math.abs(X) < 480 && Math.abs(Z) < 480 && n.road - n.half > 1.1 && n.river > 20 && [X, Z]; }; const yaw = Math.atan2(-dz, dx);
      if (r.name === 'Highway' && run % 38 === 10) { const p = spot(7.5, 1); p && poles.push(at(p[0], p[1], yaw)); } if (r.name === 'Village road' && run % 34 === 10 && run < 260) { const p = spot(5.4, -1); p && lights.push(at(p[0], p[1], yaw, { up: -.05 })); } if (r.name === 'Highway' && run % 30 === 20 && x > -90 && x < 130) { const p = spot(5.6, -1); p && lights.push(at(p[0], p[1], yaw, { up: -.05 })); } if (r.paved && r.name !== 'Highway' && run % 150 === 75) { const p = spot(4.9, 1); p && signs.push(at(p[0], p[1], yaw - Math.PI / 2)); } } } }
    this.lamps = lights.map((l, id) => Object.assign([l.x + Math.sin(l.r) * 1.6, l.z + Math.cos(l.r) * 1.6], { id })); this.lamps.push([-52, 116], [-46, 116], [288, 40], [-150, 206]);
    for (const f of FIELDS) for (const s of [-1, 1]) { for (let x = -f.w / 2 - 1; x < f.w / 2 + 1; x += 4.05) if (s > 0 || Math.abs(x) > 5) fences.push(at(f.x + x + 2, f.z + s * (f.l / 2 + 2.4), 0, { soft: 1 })); for (let z = -f.l / 2 - 1; z < f.l / 2 + 1; z += 4.05) fences.push(at(f.x + s * (f.w / 2 + 2.4), f.z + z + 2, Math.PI / 2, { soft: 1 })); }
    const okF = fences.filter(p => { const n = lines(p.x, p.z); return n.road - n.half > 1.6; });
    // the village: mud houses with a few painted ones along two lanes
    const mud = [], house = [], taken = [[-196, 176, 19]]; const free = (x, z, r) => { const n = lines(x, z); return n.road - n.half > r * .62 + 1.6 && taken.every(t => Math.hypot(t[0] - x, t[1] - z) > t[2] + r) && FIELDS.every(f => Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2) > r * .7); };
    const shop = [at(-141, 178, Math.PI / 2)]; taken.push([-141, 178, 9], [-160, 190, 6], [-166, 226, 9]);
    for (let i = 0; i < 900 && mud.length + house.length < 24; i++) { const a = rn() * 6.283, d = Math.sqrt(rn()) * 62, x = -150 + Math.cos(a) * d, z = 214 + Math.sin(a) * d; if (!free(x, z, 9.5)) continue; taken.push([x, z, 9.5]); const r = Math.round(rn() * 4) * Math.PI / 2 + (rn() - .5) * .3; (mud.length + house.length) % 4 === 3 ? house.push(at(x, z, r)) : mud.push(at(x, z, r, { up: -.08 })); }
    const cows = [], bales = [], cont = [], crates = []; for (let i = 0; i < 26; i++) { const x = i < 14 ? 118 + rn() * 44 : -100 + rn() * 34, z = i < 14 ? 118 + rn() * 90 : 196 + rn() * 24, n = lines(x, z); if (n.road - n.half > 3 && n.river > 24) cows.push(at(x, z, rn() * 6.28, { s: .92 + rn() * .16, soft: 1 })); }
    for (let i = 0; i < 26; i++) { const f = FIELDS[i % FIELDS.length]; bales.push(at(f.x + (rn() - .5) * (f.w + 16), f.z + (f.l / 2 + 5 + rn() * 3) * (rn() < .5 ? -1 : 1), rn() * 6.28, { soft: 1 })); }
    const rocks = [], big = [], shrubs = [], banana = []; for (let i = 0; i < 170; i++) { const a = rn() * 6.28, d = i % 8 ? 47 + rn() * 19 : 20 + rn() * 26, x = QUARRY.x + Math.cos(a) * d, z = QUARRY.z + Math.sin(a) * d, n = lines(x, z); if (Math.abs(x - QUARRY.x) < 9 && z > QUARRY.z) continue; if (n.road - n.half < 4) continue; (i % 9 ? rocks : big).push(at(x, z, rn() * 6.28, { s: .5 + rn() * 1.5, up: -.12, soft: 1 })); }
    for (let i = 0; i < 700; i++) { const x = (rn() - .5) * 900, z = (rn() - .5) * 900, n = lines(x, z); if (Math.max(Math.abs(x), Math.abs(z)) < 62 || n.road - n.half < 4 || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2]) || FAR.bare(x, z) > .5) continue; if (n.river < 40 && n.river > 17) (rn() < .5 ? rocks : shrubs).push(at(x, z, rn() * 6.28, { s: .5 + rn(), up: -.1 })); else if (i % 3 === 0) shrubs.push(at(x, z, rn() * 6.28, { s: .4 + rn() * .6, up: -.1 })); else if (i % 11 === 0) rocks.push(at(x, z, rn() * 6.28, { s: .6 + rn() * 1.8, up: -.15 })); }
    const homes = [...mud, ...house]; // before the plots for the houses that come later
    { const rg = rand(4242), keep = [[-250, 60, 16], [-290, 80, 14], [-130, 236, 9], [-198, 192, 6], [-150, 206, 6]]; const plot = (stage, list, R, o = {}) => { for (let i = 0; i < 1500; i++) { const a = rg() * 6.283, d = 14 + Math.sqrt(rg()) * 78, x = -156 + Math.cos(a) * d, z = 212 + Math.sin(a) * d; if (!free(x, z, R) || lines(x, z).road > 34 || lines(x, z).river < 40 || keep.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + R)) continue; taken.push([x, z, R]); for (const q of [...shrubs, ...rocks]) if (Math.hypot(q.x - x, q.z - z) < R) q.dead = true; const e = at(x, z, Math.round(rg() * 4) * Math.PI / 2 + (rg() - .5) * .16, { stage, ...o }); list.push(e); return e; } };
      plot(1, house, 9.5); plot(1, mud, 9.5, { up: -.08 }); plot(3, house, 9.5); plot(3, mud, 9.5, { up: -.08 }); plot(4, shop, 9); plot(4, house, 9.5);
      this.later = []; let run = 12; for (let i = 1; i < LANE.line.length; i++) { const a = LANE.line[i - 1], b = LANE.line[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / d, dz = (b[1] - a[1]) / d; run += d; if (run < 22) continue; const x = b[0] + dz * 4, z = b[1] - dx * 4, n = lines(x, z); if (n.road - n.half < 1.1 || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 6)) continue; run = 0; const yaw = Math.atan2(-dz, dx), id = lights.length; lights.push(at(x, z, yaw, { up: -.05, stage: 2 })); this.later.push(Object.assign([x + Math.sin(yaw) * 1.6, z + Math.cos(yaw) * 1.6], { id })); } }
    for (let i = 0; i < 40; i++) { const h = homes[i % 24]; if (!h) break; const a = rn() * 6.28, x = h.x + Math.cos(a) * 9.6, z = h.z + Math.sin(a) * 9.6, n = lines(x, z); if (n.road - n.half > 2.5) banana.push(at(x, z, a, { s: .7 + rn() * .5 })); }
    for (let i = 0; i < 5; i++) cont.push(at(266 + i * 6.4, 22, 0)); crates.push(at(410, 46, .4), at(416, 40, 1.4));
    const wheat = [], corn = []; for (const f of FIELDS) { const wh = f.crop === 'wheat', sx = wh ? 3.1 : 4.7, sz = wh ? 3.1 : 1.75; for (let x = -f.w / 2 + sx / 2; x < f.w / 2; x += sx) for (let z = -f.l / 2 + sz / 2; z < f.l / 2; z += sz) (wh ? wheat : corn).push(at(f.x + x + rn() * .3, f.z + z, wh ? Math.floor(rn() * 4) * Math.PI / 2 : rn() < .5 ? 0 : Math.PI, { sy: .85 + rn() * .3, up: -.04, soft: 1 })); }
    this.crops = [...wheat, ...corn];
    const jobs = [
      () => add('strangler-fig', 420, [at(-166, 226, 1), at(40, 172, 2.4, { s: .8 }), at(-272, 88, .3, { s: .85 })], { near: [40, 110], box: [1.6, 1.6, 18] }),
      () => add('steel-truss-bridge', 900, [at(BRIDGE.x, BRIDGE.z, 0)], { near: [70, 200], bridge: 1 }).then(k => this.fitBridge(k)),
      () => add('adobe-house', 420, mud, { near: [32, 90], box: [8.6, 4, 4.4] }), () => add('village-house', 480, house, { near: [36, 100], box: [5.4, 5.8, 11] }), () => add('village-shop', 420, shop, { near: [38, 100], box: [7.5, 6.6, 5.6] }),
      () => add('fuel-station', 500, [at(-52, 116, 0)], { base: 0, only: 1 }).then(() => { for (const x of [-56, -52, -48]) this.solid(x, 116, 0, .8, 1.6, 2.4); }), () => add('utility-pole', 420, poles, { near: [16, 60] }), () => add('street-lamp', 330, lights, { near: [16, 60] }),
      () => add('wheat-patch', 190, wheat, { near: [9, 55], cap: 420, shadow: false }), () => add('corn-row', 105, corn, { near: [8, 28], cap: 320, shadow: false }), () => add('roundpole-fence', 140, okF, { near: [13, 40] }),
      () => add('hazel-shrub', 190, shrubs, { near: [24, 60] }), () => add('granite-boulder', 170, rocks, { near: [14, 45] }), () => add('rock-outcrop', 380, big, { near: [28, 80], box: [3.6, 2.4, 2.2] }), () => add('banana-plant', 220, banana, { near: [22, 60] }),
      () => add('hay-barn', 480, [at(26, 206, 0)], { near: [38, 100], box: [9.3, 8.6, 9] }), () => add('grain-silos', 700, [at(4, 208, Math.PI / 2)], { near: [40, 110], box: [9.6, 4.8, 15] }), () => add('farm-tractor', 260, [at(44, 192, 2.2)], {}), () => add('silage-bales', 260, [at(40, 214, .2), at(40, 218, .1)], { box: [2.5, 1, 2.4] }), () => add('square-straw-bale', 130, bales, { near: [14, 40] }),
      () => add('dairy-cow', 200, cows, { near: [20, 60], pose: .4 }), () => add('village-well', 200, [at(-160, 190, .4)], { box: [1.4, 1.4, 4] }), () => add('school-building', 700, [at(-292, 56, 0)], { near: [55, 150], box: [21.3, 12.2, 10] }),
      () => add('workshop-building', 520, [at(300, 62, Math.PI)], { near: [32, 90], box: [8.4, 7.2, 8] }), () => add('water-tower', 520, [at(-250, 78, 0)], { near: [30, 90], box: [2.6, 2.6, 8] }), () => add('container-stack-20-ft-three-high', 420, cont, { near: [36, 100], box: [2.7, 3.1, 7.8] }), () => add('warehouse', 700, [at(340, 20, -Math.PI / 2)], { near: [55, 150], box: [21.1, 14.8, 10.6] }),
      () => add('road-worker', 130, [at(300, 40, 2.4), at(303, 41, -1.2), at(-198, 192, 3), at(398, 44, .5), at(52, -276, 2)], { near: [22, 60], pose: .6 }), () => add('tower-crane', 1000, [at(418, 22, .7)], { base: 1, only: 1, box: [2, 2, 40] }), () => add('power-pylon', 1000, [-300, -170, -40, 90].map(z => at(-330, z, 0)), { near: [0, 120] }), () => add('wind-turbine', 1400, [at(-402, -300, .5, { s: .8 }), at(-330, -392, .5, { s: .8 }), at(420, -330, .5, { s: .8 }), at(350, -412, .5, { s: .8 })], { near: [0, 220], box: [3, 3, 100] }),
      () => add('billboard-tower', 520, [at(150, 76, .35)], { near: [0, 90], box: [1, 1, 12] }), () => add('curve-warning-sign', 160, signs, {}), () => add('wooden-jetty', 260, [at(306, 316, .3, { y0: 0 })], {}), () => add('rowboat', 260, [at(302, 326, 1.1), at(313, 324, -.4)], { boat: 1 }).then(k => { for (const it of k.items) { it.set = true; it.matrix.makeRotationY(it.r).setPosition(it.x, WL - .16, it.z); } }), () => add('limestone-boulder-large', 240, [at(66, -300, 1), at(12, -300, 2, { s: 1.4 })], { box: [1.4, 1.1, 1.4] }),
    ];
    // full 3D trees around the player
    const T = this.trees; ['scots-pine', 'grey-alder', 'plane-tree', 'umbrella-acacia'].forEach((n, t) => { const lv = this.detail > 1 ? matchMedia('(pointer:coarse)').matches ? [[0, 11, 20], [1, 54, 220]] /* a phone's small screen cannot show more */ : [[0, 20, 40], [1, 62, 260]] : this.detail ? [[1, 40, 160]] : [[2, 34, 110]]; for (const [l, range, cap] of lv) jobs.unshift(async () => { const meshes = (await parts(n, l, {})).map(({ g, m }) => { const o = new THREE.InstancedMesh(g, m, cap); o.count = 0; o.visible = false; o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.scene.add(o); return o; }), k = T.solid[t] ||= []; k.push({ range, cap, meshes, flock: new Flock(meshes, cap), n: 0 }); k.sort((a, b) => a.range - b.range); T.changed = true; }); });
    // nearest things first, a few at a time so the game keeps running smoothly while they arrive
    const work = async () => { while (jobs.length) { const j = jobs.shift(); try { await j(); } catch (e) { console.warn(e); } await new Promise(r => setTimeout(r, 30)); } }; await Promise.all([work(), work(), work()]); this.done = true;
  }
  fitBridge(k) { // sit the model so that its road surface meets the highway
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 6, .9), new THREE.Vector3(0, -1, 0)); let top = -99; for (const q of k.lods[k.lods.length - 1].meshes) { const t = new THREE.Mesh(q.geometry, q.material); const h = ray.intersectObject(t)[0]; if (h) top = Math.max(top, h.point.y); } this.deck = top; const it = k.items[0]; it.set = true; it.matrix.makeTranslation(it.x, BRIDGE.y - top - .02, it.z); for (const s of [-1, 1]) this.solid(BRIDGE.x, BRIDGE.z + s * (BRIDGE.wide + .35), 0, BRIDGE.half - 1, .3, 6, BRIDGE.y); }
  update(dt, eye, h, dark, V) {
    this.h = h; dusk.value = dark; for (const m of lampMats) m.emissiveIntensity = dark * 5;
    this.wait = (this.wait || 0) - dt; if (this.wait > 0 && !this.fresh) return; this.wait = .35; this.fresh = false;
    // machines flatten crops
    if (V.moving > .02 && !V.foot) for (const c of this.crops) if (!c.dead && Math.abs(c.x - V.x) < 2.6 && Math.abs(c.z - V.z) < 2.6) { c.dead = true; this.crushed = (this.crushed || 0) + 1; }
    for (const k of this.kinds) { k.refresh(eye, this.reach, h); if (k.fresh) { k.fresh = false; this.fresh = true; } }
    const g = U.glow.value; if (dark < .05) for (const q of g) q.w = 0; else { const l = this.lamps.map(p => [(p[0] - eye.x) ** 2 + (p[1] - eye.z) ** 2, p]).sort((a, b) => a[0] - b[0]); g.forEach((q, i) => q.set(l[i][1][0], h(...l[i][1]) + 6, l[i][1][1], dark)); }
  }
}
