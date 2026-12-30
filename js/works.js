// Missions: five pieces of work that stand apart from the story. Each one is played in its own fresh copy of the world,
// brings along the machines it needs and pays into the same purse.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressMaterials } from './machine.js';
import { lines, ROADS } from './land.js';
import { FAR } from './far.js';
import { glb, bake } from './places.js';
import { rod, span } from './crane.js';
import { Rubble } from './rubble.js';
const { cos, sin, abs, min, max, hypot, atan2, sign, PI } = Math, V3 = THREE.Vector3, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, turn = (a, b) => atan2(sin(b - a), cos(b - a));
const PLOT = [-196, 176], SLIDE_Z = -100, VAN = { x: -4, z: 331 }, SLAB = { a: 4, b: 3, deep: .17 };
export const NAMES = ['Excavator', 'Dump truck', 'Bulldozer', 'Wheel loader', 'Road roller', 'Pickup', 'Crane', 'Cement mixer'];
const roadX = z => { let b = 9e9, r = 345; for (let x = 325; x < 365; x += .25) { const d = lines(x, z).road; if (d < b) { b = d; r = x; } } return r; };

// kit: the machines on site and where they stand. hold: seconds the result has to last.
export const TASKS = {
  demolish: { name: 'Bring it down', note: 'Demolish an old house', pay: 320, brief: 'The old house on the Rampur plot is falling apart. Bring down at least 90 % of it.', tip: 'Press the breaker against the walls, or take the crane and swing the steel ball into them.', unit: w => `${Math.round((w.rubble?.down || 0) * 100)} / 90 %`, prog: w => cl((w.rubble?.down || 0) / .9), hold: 1.5,
    kit: { 0: [PLOT[0] + 12.4, PLOT[1] + .5, PI], 6: [PLOT[0] + 1, PLOT[1] + 13.5, 0] }, tool: 'breaker' },
  slide: { name: 'Clear the landslide', note: 'Open the Hill road again', pay: 340, brief: 'A landslide blocks the Hill road and the traffic is waiting. Clear the soil and get the boulders off the tar.', tip: 'The bulldozer pushes the soil aside. Boulders can be pushed, lifted with the grab or split with the breaker.', unit: w => `${Math.round(w.clear() * 100)} %`, prog: w => w.clear(), hold: 1.5,
    first: 2, kit: () => { const x = roadX(SLIDE_Z + 16), X = roadX(SLIDE_Z + 27); return { 2: [x, SLIDE_Z + 16, PI / 2], 0: [roadX(SLIDE_Z + 30) - 1.6, SLIDE_Z + 30, PI / 2], 3: [X + 1.9, SLIDE_Z + 38, PI / 2], 1: [X - 1.6, SLIDE_Z + 44, PI / 2] }; } },
  flood: { name: 'Stop the flood', note: 'Close the broken dam', pay: 280, brief: 'The dam above Rampur has broken. Fill the gap with soil until the water stops.', tip: 'Drop full buckets on the upstream side. Fast water washes thin layers away.', unit: (w, m) => `${m.flow.toFixed(2)} m³/s`, prog: (w, m) => 1 - cl(m.flow / 1.9), done: (w, m) => m.flow < .06, hold: 5, rain: .45, opts: {}, lake: -.8, still: 1,
    kit: { 0: [-3.7, 0, 0], 1: [-11.6, 1.1, PI], 2: [-24, -4, 0] } },
  tow: { name: 'Pull out the van', note: 'Rescue a van from the mud', pay: 220, brief: 'A delivery van slid off the road and sank into the mud. Pull it back onto the road.', tip: 'Stop close to the van, press G or tap Rope, then pull gently. A tight rope pulls back at you.', unit: w => w.van ? w.van.off > .05 ? w.g.tr('{0} m to the road', w.van.off.toFixed(1)) : w.g.tr('On the road') : '', prog: w => w.van ? cl(1 - w.van.off / (w.van.start || 1)) : 0, done: w => w.van && w.van.off <= .05 && abs(w.van.v) < .25, hold: 1.2,
    first: 3, kit: w => { const s = w.vanSpot(); return { 3: [s.rx + s.dx * 9, s.rz + s.dz * 9, s.yaw + PI], 2: [s.rx - s.dx * 11, s.rz - s.dz * 11, s.yaw] }; } },
  build: { name: 'Build a house', note: 'Pour the slab, then lift the walls', pay: 480, brief: 'Pour the concrete slab with the mixer. Then lift the walls, beams and roof into place with the crane.', tip: 'Back the mixer up to the frame and hold Pour.', unit: w => w.stage ? w.g.tr('{0} / 9 parts', w.set) : `${w.poured.toFixed(1)} / 8 m³`, prog: w => w.stage ? .4 + .6 * w.set / 9 : .4 * cl(w.poured / 8), done: w => w.set >= 9, hold: 1.5,
    first: 7, kit: { 7: [PLOT[0] - 11.5, PLOT[1], PI], 6: [PLOT[0] + 3, PLOT[1] + 10.5, 0] } },
};

export class Works {
  // g: scene, renderer, tx, detail, all, loose(), fx, sound, toast, tr, h, post, M, crane, mixer, tools, active(), driving()
  constructor(g) { this.g = g; this.id = null; this.clean(); this.objs = []; }
  clean() { Object.assign(this, { rubble: null, rocks: [], van: null, rope: null, parts: [], ghosts: [], slab: null, poured: 0, stage: 0, set: 0, total: 1, soil: null, trash: [], force: 0 }); }
  get task() { return TASKS[this.id]; }
  // attachments, crane and house parts come in one file, fetched after the game has started
  load() { return this.ready ||= new GLTFLoader().loadAsync('assets/tools.glb').then(o => { dressMaterials(o.scene, this.g.tx); this.P = {}; for (const c of [...o.scene.children]) { this.P[c.name] = c; c.position.set(0, 0, 0); } this.g.tools.dress(this.P); this.g.crane.dress(this.P); }); }
  kit(id) { const k = TASKS[id].kit; return typeof k === 'function' ? k(this) : k; }
  add(o) { this.g.scene.add(o); this.objs.push(o); o.traverse(q => { if (q.isMesh) q.castShadow = q.receiveShadow = !q.material.transparent; }); return o; }

  async begin(id) {
    this.end(); this.id = id; const g = this.g, post = s => g.post({ type: 'shape', list: s });
    if (id !== 'flood' && id !== 'tow') await this.load(); if (this.id !== id) return;
    if (id === 'demolish') { this.rubble = new Rubble({ scene: g.scene, loose: g.loose(), fx: g.fx, sound: g.sound, h: (x, z) => FAR.h(x, z) }, ...PLOT, 0); g.loose().max = g.detail ? 130 : 80; g.crane.ball = true; }
    if (id === 'slide') {
      const x = roadX(SLIDE_Z); post([{ k: 'heap', x: x + 1.2, z: SLIDE_Z, a: 5.6, b: 5.4, h: .85 }, { k: 'heap', x: x + 5.5, z: SLIDE_Z + 1, a: 3.6, b: 4, h: 1.3 }]); this.at = [x, SLIDE_Z]; g.post({ type: 'job', job: { id, kind: 'clear', x0: x - 9, x1: x + 9, z0: SLIDE_Z - 11, z1: SLIDE_Z + 11, y: 0 } });
      this.stoneOf ||= glb(g.renderer, 'granite-boulder-' + (g.detail ? 0 : 1)).then(o => bake(o)); const S = await this.stoneOf; if (this.id !== id) return; for (const [a, b, k, r] of [[-.6, 3.4, 1.2, .4], [1.7, -1.2, 1.35, 1.9], [-2, -4.2, 1.1, 3]]) this.rock(S, x + a, SLIDE_Z + b, k, r, 1.6); this.total = 3;
    }
    if (id === 'tow') await this.mire(post);
    if (id === 'build') this.site(post);
  }
  end() {
    const g = this.g, L = g.loose(); this.rubble?.clear(); for (const r of this.rocks) { L.removeProp(r); } for (const t of this.trash) t(); for (const o of this.objs) { g.scene.remove(o); } this.objs = []; if (L) L.max = 44; g.crane.ball = false; g.crane.held = null; g.mixer.floor = g.mixer.floor0; this.clean(); this.id = null;
  }

  /* ---- boulders, on the road and split by the breaker */
  rock(parts, x, z, k, r = 0, up = 0) { const o = new THREE.Group(); for (const { g, m } of parts) o.add(new THREE.Mesh(g, m)); o.children.forEach(c => c.scale.setScalar(k)); this.add(o); o.position.set(x, this.g.h(x, z) + up, z); o.rotation.y = r; const e = this.g.loose().addProp('rock', { o, x, z }); e.k = k; e.parts = parts; this.rocks.push(e); if (up) this.pending = 1; else this.g.loose().wake(e); return e; }
  async split(e) {
    const g = this.g, L = g.loose(); e.hurt = 0; if (e.n === 'chunk') return; const k0 = e.prop ? e.k : e.o.s || 1; if (k0 < .5) return; const p = e.body ? e.body.p.clone() : new V3(e.o.x, g.h(e.o.x, e.o.z) + .4 * k0, e.o.z); this.stoneOf ||= glb(g.renderer, 'granite-boulder-' + (g.detail ? 0 : 1)).then(o => bake(o)); const S = await this.stoneOf;
    if (e.prop) { L.removeProp(e); this.rocks = this.rocks.filter(r => r !== e); e.o.o.removeFromParent(); } else { if (e.body) L.drop(e.body); e.o.dead = true; L.leave(e); L.note(e); L.dirty(e.kind); }
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + .6, n = this.rock(S, p.x + cos(a) * .34 * k0, p.z + sin(a) * .34 * k0, k0 * .55, a * 1.7); const b = n.body || L.wake(n); b.p.y = max(b.p.y, p.y); b.v.set(cos(a) * .8, .6, sin(a) * .8); } g.sound.hit(.8, 130); g.sound.crash?.(.6); for (let i = 0; i < 5; i++) g.fx.puff(p.x, p.y, p.z, (Math.random() - .5) * 2, .8, (Math.random() - .5) * 2, .6, .22, .4, 1.4, 2);
  }
  clear() { if (this.id !== 'slide') return 0; const on = this.rocks.filter(e => { const x = e.o.x, z = e.o.z, n = lines(x, z); return n.road < n.half + .3 && !(e.cargo || e.body?.bed); }).length; this.on = on; return min(1, (this.soil || 0) / .75) * .8 + .2 * (1 - min(3, on) / 3); }

  /* ---- a van in the mud */
  vanSpot() { if (this.vs) return this.vs; let b = 9e9, q = null; for (const r of ROADS) { if (r.name !== 'Village road') continue; for (let i = 1; i < r.line.length; i++) { const [a, c] = [r.line[i - 1], r.line[i]], d = hypot(c[0] - a[0], c[1] - a[1]); for (let t = 0; t < d; t += .5) { const x = a[0] + (c[0] - a[0]) * t / d, z = a[1] + (c[1] - a[1]) * t / d, e = hypot(x - VAN.x, z - VAN.z); if (e < b) { b = e; q = { rx: x, rz: z, dx: (c[0] - a[0]) / d, dz: (c[1] - a[1]) / d }; } } } } q.yaw = atan2(-q.dz, q.dx); const l = b || 1; q.nx = (VAN.x - q.rx) / l; q.nz = (VAN.z - q.rz) / l; q.x = q.rx + q.nx * 9.5; q.z = q.rz + q.nz * 9.5; return this.vs = q; }
  async mire(post) {
    const s = this.vanSpot(), yaw = atan2(s.nz, -s.nx) + .35; post([{ k: 'mud', x: s.x, z: s.z, a: 4.6, b: 3.2, h: .42, r: yaw }]);
    this.vanOf ||= glb(this.g.renderer, 'delivery-van-' + (this.g.detail ? 0 : 1)); const o = (await this.vanOf).scene; if (this.id !== 'tow') return; o.rotation.y = PI / 2; const root = new THREE.Group(); root.rotation.order = 'YZX'; root.add(o); o.traverse(q => { if (q.isMesh && q.material.transmission) { q.material.transmission = 0; q.material.transparent = true; q.material.opacity = .45; q.material.color.setRGB(.04, .06, .07); } }); this.add(root);
    this.van = { root, x: s.x, z: s.z, y: this.g.h(s.x, s.z), yaw, v: 0, speed: 0, pitch: .05, roll: .09, spin: 0, mud: [s.x, s.z], wheels: ['FL', 'FR', 'RL', 'RR'].map(n => o.getObjectByName('wheel_' + n)) }; this.line = [...Array(10)].map(() => { const r = this.add(rod(.022, new THREE.MeshStandardMaterial({ color: 0xc27a1c, roughness: .8 }))); r.visible = false; return r; }); this.van.off = this.van.start = this.away(); this.pose(0);
  }
  corners() { const v = this.van, c = cos(v.yaw), s = sin(v.yaw); return [[2.0, -.9], [2.0, .9], [-1.65, -.9], [-1.65, .9]].map(([a, b]) => [v.x + c * a + s * b, v.z - s * a + c * b]); }
  away() { return max(0, ...this.corners().map(([x, z]) => { const n = lines(x, z); return n.road - n.half - .75; })); }
  end2(v, f) { return [v.x + cos(v.yaw) * f, v.z - sin(v.yaw) * f]; }
  // which end of the machine and of the van are closest
  hooks() { const V = this.g.driving(), v = this.van, R = this.g.active() === 2 ? 2.35 : 3.0; let b = 99, r = null; for (const f of [-R, R]) for (const e of [-2.95, 2.95]) { const p = this.end2(V, f), q = this.end2(v, e), d = hypot(p[0] - q[0], p[1] - q[1]); if (d < b) { b = d; r = { V, f, e, d }; } } return r; }
  tug() {
    if (this.rope) { this.rope = null; this.g.toast('Rope off'); return; } const k = this.hooks(); if (![2, 3].includes(this.g.active())) return; if (k.d > 7.5) { this.g.toast('Come closer to the van'); return; } this.rope = { ...k, L: max(3, k.d + .25) }; this.g.sound.clank(.5); this.g.toast('Rope on. Pull slowly');
  }
  pull(dt) {
    const v = this.van, g = this.g, r = this.rope; let T = 0, ux = 0, uz = 0; if (r) { const p = this.end2(r.V, r.f), q = this.end2(v, r.e), d = hypot(p[0] - q[0], p[1] - q[1]) || 1, s = d - r.L; ux = (p[0] - q[0]) / d; uz = (p[1] - q[1]) / d; const V0 = r.V, closing = (V0.speed * (cos(V0.yaw) * ux - sin(V0.yaw) * uz)) - v.v * (cos(v.yaw) * ux - sin(v.yaw) * uz); if (s > 0) { T = cl(s * 60000 + closing * 15000, 0, 110000); if (s > 1.1) { r.V.x -= ux * (s - 1.1); r.V.z -= uz * (s - 1.1); } const V = r.V, c = cos(V.yaw), z = -sin(V.yaw), M = 17000; V.speed -= T * (ux * c + uz * z) / M * dt; } r.T = T; r.p = p; r.q = q; if (g.driving() !== r.V) this.rope = null; }
    // the wheels roll one way only; the mud holds them until the pull is stronger
    const c = cos(v.yaw), s = -sin(v.yaw), along = T * (ux * c + uz * s), deep = cl(1.25 - hypot(v.x - v.mud[0], v.z - v.mud[1]) / 4), grip = 3500 * 9.81 * (.16 + .75 * deep), drag = abs(v.v) > .01 ? sign(v.v) * grip : cl(along, -grip, grip), a = (along - drag) / 3500, was = v.v; v.v += a * dt; if (was * v.v < 0 && abs(along) < grip) v.v = 0; v.v = cl(v.v, -3, 3); if (this.gap(...this.end2(r?.V || v, 0), 2) < 1.6 && r) v.v = 0; v.speed = v.v;
    if (abs(v.v) > .001) { const want = r?.T > 100 ? atan2(-uz, ux) + (r.e < 0 ? PI : 0) : v.yaw, e = cl(turn(v.yaw, want), -.7, .7), dir = r ? sign(r.e) : 1; v.x += c * v.v * dt; v.z += s * v.v * dt; v.yaw += abs(v.v) / 3.66 * Math.tan(e) * dt * (dir * v.v > 0 ? 1 : -.2); v.spin += v.v * dt / .35; if (deep > .1 && Math.random() < .3) { const [x, z] = this.corners()[Math.random() * 4 | 0]; g.fx.puff(x, g.h(x, z) + .1, z, (Math.random() - .5) * 2, 1 + Math.random(), (Math.random() - .5) * 2, .12, .5, .8, .5); } }
    v.off = this.away(); this.strain = T; this.pose(dt);
  }
  pose(dt) {
    const v = this.van, h = this.corners().map(([x, z]) => this.g.h(x, z)), k = dt ? 1 - Math.exp(-dt * 7) : 1, y = (h[0] + h[1] + h[2] + h[3]) / 4; v.y += (y - v.y) * k; v.pitch += (Math.atan((h[0] + h[1] - h[2] - h[3]) / 7.3) - v.pitch) * k; v.roll += (Math.atan((h[0] + h[2] - h[1] - h[3]) / 3.6) - v.roll) * k; v.root.position.set(v.x, v.y, v.z); v.root.rotation.set(v.roll, v.yaw, v.pitch, 'YZX'); for (const w of v.wheels) if (w) w.rotation.x = v.spin;
    const r = this.rope; this.line.forEach((o, i) => { o.visible = !!r?.p; if (!r?.p) return; const A = new V3(r.p[0], r.V.y + .75, r.p[1]), B = new V3(r.q[0], v.y + .5, r.q[1]), sag = max(0, r.L - A.distanceTo(B)) * .45, P = t => { const q = A.clone().lerp(B, t); q.y = max(this.g.h(q.x, q.z) + .03, q.y - sag * 4 * t * (1 - t)); return q; }; span(o, P(i / 10), P((i + 1.02) / 10)); });
  }

  /* ---- a house: concrete first, then nine heavy parts */
  site(post) {
    const g = this.g, [cx, cz] = PLOT, y = this.y0 = FAR.h(cx, cz) + .05, N = 41, K = 31, mat = this.mud = new THREE.MeshStandardMaterial({ color: 0x77756f, roughness: .32, metalness: 0 }), wood = new THREE.MeshStandardMaterial({ color: 0x9a7448, roughness: .85 });
    post([{ k: 'flat', x: cx + 2, z: cz + 3, a: 17, b: 13, y }, { k: 'cut', x: cx, z: cz, a: SLAB.a + .02, b: SLAB.b + .02, y: y - .12 }]); this.bottom = y - .12; this.top = this.bottom + SLAB.deep;
    const geo = new THREE.PlaneGeometry(SLAB.a * 2, SLAB.b * 2, N - 1, K - 1).rotateX(-PI / 2), m = this.add(new THREE.Mesh(geo, mat)); m.position.set(cx, this.bottom, cz); m.visible = false; this.slab = { N, K, h: new Float32Array(N * K), m, geo };
    for (const [x, z, a, b] of [[0, SLAB.b + .03, SLAB.a + .06, .03], [0, -SLAB.b - .03, SLAB.a + .06, .03], [SLAB.a + .03, 0, .03, SLAB.b], [-SLAB.a - .03, 0, .03, SLAB.b]]) { const o = this.add(new THREE.Mesh(new THREE.BoxGeometry(a * 2, .3, b * 2), wood)); o.position.set(cx + x, this.bottom + .13, cz + z); }
    g.mixer.floor = (x, z) => { const u = x - cx, w = z - cz; return abs(u) < SLAB.a && abs(w) < SLAB.b ? this.bottom + this.slab.h[this.cell(u, w)] : g.h(x, z); };
    // the parts wait in a steel rack beside the crane
    const P = this.P, T = this.top, wall = T + 2.9, put = (n, x, z, top, yaw, stage, spots, half, tall) => { const o = this.add(P[n].clone()); o.position.set(cx + x, y + top, cz + z); o.rotation.y = yaw; this.parts.push({ o, n, stage, spots, half, tall, yaw, lie: top, m: { 1: 5.2, 2: 1.1, 3: 6.2 }[stage], done: false, kind: n.replace(/\d$/, '') }); };
    const X = 17; put('hlong1', X, 2, 3.0, 0, 1, [[0, SLAB.b - .09, wall, 0]], 2.6, 2.9); put('hlong2', X, 3.1, 3.0, 0, 1, [[0, -SLAB.b + .09, wall, PI]], 2.6, 2.9); const sides = [[SLAB.a - .09, 0, wall, PI / 2], [-SLAB.a + .09, 0, wall, -PI / 2]]; put('hside', X, 4.2, 3.0, 0, 1, sides, 1.9, 2.9); put('hside', X, 5.3, 3.0, 0, 1, sides, 1.9, 2.9);
    const beams = [[-1.475, 0, wall, PI / 2], [1.475, 0, wall, PI / 2]]; for (const i of [0, 1]) put('hbeam', X, 8 + i * .7, .5, 0, 2, beams, 1.8, .34); const roofs = [-2.95, 0, 2.95].map(q => [q, 0, wall + .16, 0]); for (const i of [0, 1, 2]) put('hroof', 13, 16.5, .3 + i * .28, PI / 2, 3, roofs, 1.1, .16);
    const steel = new THREE.MeshStandardMaterial({ color: 0x3d4a55, roughness: .5, metalness: .6 }), bar = (x, yy, z, a, b, c, q = steel) => { const o = this.add(new THREE.Mesh(new THREE.BoxGeometry(a, b, c), q)); o.position.set(cx + x, y + yy, cz + z); }; for (const x of [-2.4, 2.4]) { bar(X + x, .05, 3.65, .12, .1, 5.2); for (const z of [1.45, 2.55, 3.65, 4.75, 5.85]) bar(X + x, .85, z, .07, 1.6, .07); bar(X + x, .08, 8.35, .12, .16, 1.6, wood); } for (const z of [-2.3, 2.3]) for (const i of [0, 1, 2]) bar(13, .08 + i * .28, 16.5, .12, .1, 2.7, wood);
    this.ghost = new THREE.MeshBasicMaterial({ color: 0x36e07a, transparent: true, opacity: .28, depthWrite: false });
  }
  cell(u, w) { const { N, K } = this.slab; return cl(Math.round((w + SLAB.b) / .2), 0, K - 1) * N + cl(Math.round((u + SLAB.a) / .2), 0, N - 1); }
  // Wet concrete spreads until its slope is too gentle to keep it moving.
  pour(dt) {
    const X = this.g.mixer, S = this.slab, { N, K, h } = S, [cx, cz] = PLOT, m = X.mouth, T = Math.sqrt(2 * max(.1, m[1] - this.bottom) / 9.81), u = m[0] + cos(X.yaw + PI) * .55 * T - cx, w = m[2] - sin(X.yaw + PI) * .55 * T - cz; this.over = abs(u) < SLAB.a - .1 && abs(w) < SLAB.b - .1; if (this.poured >= 8.16) this.over = false;
    if (X.poured > 0 && this.over) { const k = this.cell(u, w), i = k % N, j = k / N | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) h[cl(j + b, 0, K - 1) * N + cl(i + a, 0, N - 1)] += X.poured / .04 / 9 * (N - 1) * (K - 1) / (N * K); this.poured += X.poured; X.poured = 0; this.wet = 2; }
    if ((this.wet = (this.wet || 0) - dt) > 0) { for (let n = 0; n < 5; n++) for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) { const k = j * N + i; for (const q of [i < N - 1 ? k + 1 : -1, j < K - 1 ? k + N : -1]) { if (q < 0) continue; const d = h[k] - h[q], f = abs(d) > .0035 ? (d - sign(d) * .0035) * .23 : 0; h[k] -= f; h[q] += f; } } const P = S.geo.attributes.position; for (let k = 0; k < h.length; k++) P.setY(k, h[k] > .002 ? h[k] : -.04); P.needsUpdate = true; if (!((this.nt = (this.nt || 0) + 1) % 3)) S.geo.computeVertexNormals(); S.m.visible = true; }
    if (X.left <= 0 && this.poured < 8) { X.left = X.full; this.g.toast('The mixer has been filled again'); }
    if (this.poured >= 8) { this.stage = 1; h.fill(SLAB.deep); const P = S.geo.attributes.position; for (let k = 0; k < h.length; k++) P.setY(k, SLAB.deep); P.needsUpdate = true; S.geo.computeVertexNormals(); this.mud.roughness = .9; this.mud.color.set(0x9a9891); X.flow = 0; this.g.sound.chime(); this.g.toast('The slab has set. Take the crane and lift the walls'); this.g.next?.(6); this.mark(); }
  }
  // green shapes show where the parts of this step belong
  mark() { for (const q of this.ghosts) q.o.removeFromParent(); this.ghosts = []; const L = this.parts.filter(p => !p.done && p.stage === this.stage); if (!L.length && this.stage < 3) { this.stage++; this.mark(); return; } const used = new Set(this.parts.filter(p => p.done).map(p => p.spot)); for (const s of new Set(L.flatMap(p => p.spots))) { if (used.has(s)) continue; const p = L.find(q => q.spots.includes(s)), o = p.o.clone(); o.traverse(q => { if (q.isMesh) { q.material = this.ghost; q.castShadow = q.receiveShadow = false; q.layers.set(1); q.renderOrder = 5; } }); o.position.set(PLOT[0] + s[0], s[2], PLOT[1] + s[1]); o.rotation.set(0, s[3], 0); this.g.scene.add(o); this.objs.push(o); this.ghosts.push({ o, s, kind: p.kind, n: p.n }); } }
  hook() {
    const C = this.g.crane, held = C.held; if (held) { const p = held.o.position; if (p.y - held.tall - this.g.h(p.x, p.z) > .35 || abs(p.x - PLOT[0]) < SLAB.a + 1 && abs(p.z - PLOT[1]) < SLAB.b + 1) { this.g.toast('Lower it onto open ground first'); return; } C.drop(); held.lie = p.y - this.y0; held.yaw = turn(0, atan2(-new V3(1, 0, 0).applyQuaternion(held.o.quaternion).z, new V3(1, 0, 0).applyQuaternion(held.o.quaternion).x)); held.o.rotation.set(0, held.yaw, 0); this.g.toast('Let go'); return; }
    const c = this.reach(); if (!c) { this.g.toast(this.stage ? 'Bring the hook just above a part' : 'Pour the slab first'); return; } c.off = c.o.position.clone().sub(C.p).add(new V3(0, 2, 0)); C.take(c); this.g.sound.clank(.6); this.g.toast('Hooked. Lift it to the green shape');
  }
  reach() { const C = this.g.crane; if (!this.stage) return null; let b = 1.5, r = null; for (const p of this.parts) { if (p.done || p.stage !== this.stage) continue; const q = p.o.position, d = hypot(q.x - C.p.x, q.z - C.p.z), up = C.p.y - .5 - q.y; if (d < b && up > -.4 && up < 2.6) { if (this.parts.some(o => o !== p && !o.done && hypot(o.o.position.x - q.x, o.o.position.z - q.z) < .3 && o.o.position.y > q.y + .05)) continue; b = d; r = p; } } return r; }
  place(dt) {
    const C = this.g.crane, L = C.held; for (const q of this.ghosts) q.o.visible = !L || q.kind === L.kind && (L.kind !== 'hlong' || q.n === L.n); if (!L) { this.lay = 0; return; } let b = 5, g = null; for (const q of this.ghosts) { if (!q.o.visible) continue; const d = hypot(q.o.position.x - L.o.position.x, q.o.position.z - L.o.position.z); if (d < b) { b = d; g = q; } }
    if (!g) { L.want = null; return; } let want = g.s[3]; if (L.kind === 'hbeam' || L.kind === 'hroof') if (abs(turn(L.yaw, want)) > PI / 2) want += PI; L.want = want; const up = L.o.position.y - g.o.position.y, sq = abs(turn(L.yaw, want)); this.lay = b < .5 && abs(up) < .28 && sq < .2 && hypot(C.v.x, C.v.z) < .7 ? (this.lay || 0) + dt : 0;
    if (this.lay > .35) { C.drop(); L.done = true; L.spot = g.s; L.o.position.copy(g.o.position); L.o.rotation.set(0, want, 0); this.set++; this.g.sound.hit(.8, 55); this.g.sound.crash?.(.35); for (let i = 0; i < 5; i++) this.g.fx.puff(L.o.position.x + (Math.random() - .5) * 3, L.o.position.y - L.tall + .1, L.o.position.z + (Math.random() - .5) * 3, 0, .3, 0, .4, .14, .5, 1); this.g.toast(this.set < 9 ? this.g.tr('In place. {0} to go', 9 - this.set) : 'The house stands'); this.mark(); }
  }
  // what a hanging load would rest on
  deck(x, z) { let y = this.g.h(x, z); if (this.id !== 'build') return y; const u = x - PLOT[0], w = z - PLOT[1]; if (this.stage && abs(u) < SLAB.a && abs(w) < SLAB.b) y = max(y, this.top); const L = this.g.crane.held; if (this.stage === 3 && L && abs(u) < SLAB.a && abs(w) < SLAB.b) y = this.top + 2.9; if (this.stage === 2 && L && abs(u) < SLAB.a - .5) y = this.top + 2.56; return y; }

  /* ---- what the rest of the game asks */
  get button() { const a = this.g.active(); if (this.id === 'tow' && (a === 2 || a === 3)) return { say: 'Rope', on: !!this.rope, run: () => this.tug() }; if (this.id === 'build' && a === 6) return { say: 'Hook', on: !!this.g.crane.held, run: () => this.hook() }; return null; }
  gap(x, z, i) {
    let m = 9; if (this.rubble && ![0, 2, 3].includes(i)) m = min(m, this.rubble.gap(x, z)); const box = (o, a, b, s = 0) => { const dx = x - o.x, dz = z - o.z, u = abs(dx * cos(o.yaw) - dz * sin(o.yaw)) - a, v = abs(dx * sin(o.yaw) + dz * cos(o.yaw)) - b; m = min(m, (u > 0 && v > 0 ? hypot(u, v) : max(u, v)) + s); };
    if (this.van) box(this.van, 2.95, 1); if (this.id === 'build') { box({ x: PLOT[0], z: PLOT[1], yaw: 0 }, SLAB.a + .06, SLAB.b + .06, i === 7 ? 1.3 : 0); box({ x: PLOT[0] + 17, z: PLOT[1] + 5, yaw: 0 }, 4, 3.8); box({ x: PLOT[0] + 13, z: PLOT[1] + 16.5, yaw: 0 }, 3.4, 1.5); } return m;
  }
  solids(out) { this.rubble?.solids(out); const v = this.van; if (v) out.push({ x: v.x, z: v.z, c: cos(v.yaw), s: sin(v.yaw), a: 2.95, b: 1, top: v.y + 2.4 }); if (this.id === 'build') for (const p of this.parts) { if (p.stage !== 1 || this.g.crane.held === p) continue; const q = p.o.position, r = p.o.rotation.y; out.push({ x: q.x, z: q.z, c: cos(r), s: sin(r), a: p.n === 'hside' ? 2.82 : 4, b: .1, top: q.y, rail: 0, door: p.n === 'hlong1' }); } return out; }
  movers() { const L = [], C = this.g.crane; if (C.unlocked && C.ball) L.push([this.bob ||= {}, .45, .45, .56, 1, 10, -.56]) && Object.assign(this.bob, { x: C.p.x, y: C.p.y - 1.28, z: C.p.z, yaw: 0 }); if (this.van) L.push([this.van, 2.95, 1, 2.3, 1, 10, 0]); return L; }
  cars() { if (this.id !== 'slide' || this.clear() > .97) return []; const [x, z] = this.at, L = []; for (const s of [-1, 1]) for (const l of [-1.65, 1.65]) L.push({ x: roadX(z + s * 11) + l, z: z + s * 11, len: 2 }); return L; }
  // progress and the finished check
  state(m) { const t = this.task; if (this.force) return { v: 1, text: '✓', done: true }; return { v: t.prog(this, m), text: t.unit(this, m), done: t.done ? t.done(this, m) : t.prog(this, m) >= .999 }; }
  update(dt, metrics) {
    if (!this.id) return; const g = this.g, C = g.crane, M = g.M; if (metrics.job?.id === this.id) this.soil = metrics.job.v;
    if (this.pending && this.soil !== null) { this.pending = 0; for (const r of this.rocks) { r.o.o.position.y = g.h(r.o.x, r.o.z) + .3; g.loose().wake(r); } }
    if (this.rubble) { const R = this.rubble; R.update(dt); R.shove(M, dt);
      if (C.unlocked && C.ball && C.set) { const y = C.p.y - 1.28, v = C.v, sp = v.length(); if (sp > .9 && R.touches(C.p.x, y, C.p.z, .6)) { const n = R.strike(C.p.x, y, C.p.z, .75, v.x * .8, v.y * .8, v.z * .8, sp * sp * .16 * min(1, dt * 30)); v.multiplyScalar(n ? .72 : .5); } }
      const t = M.tipV; if (t && M.unlocked !== false && M.toolName !== 'breaker') { const sp = hypot(...t); if (sp > .7 && sp < 9) R.strike(...M.mid, .7, t[0] * .6, t[1] * .6, t[2] * .6, dt * 2.6 * sp); } }
    if (this.van) this.pull(dt); if (this.id === 'build') { if (!this.stage) this.pour(dt); else this.place(dt); }
  }
}
