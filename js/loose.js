// Things that give way: fences break into their own poles, posts topple, boulders, bales, cones and pipes
// get shoved, roll, float, can be lifted in the bucket and carried in the truck. Bushes are flattened, animals and people step aside.
import * as THREE from 'three';
const { abs, min, max, hypot, cos, sin, sign, random, atan2 } = Math, cl = (x, a, b) => x < a ? a : x > b ? b : x, V3 = THREE.Vector3;
// half: half size of the model in metres, cy: height of its middle, heavy: only heavy machines can move it
const SPEC = {
  'roundpole-fence': { mode: 'break', half: [2.04, .66, .14], cy: .55, f: 150 },
  'utility-pole': { mode: 'body', half: [.16, 4.75, .16], cy: 4.37, heavy: 1, thin: 1, f: 60, float: 1 }, 'street-lamp': { mode: 'body', half: [.13, 4.05, .13], cy: 3.95, heavy: 1, thin: 1, f: 120, lamp: 1 },
  'curve-warning-sign': { mode: 'body', half: [.33, 1.33, .05], cy: 1.05, thin: 1, f: 300 }, 'square-straw-bale': { mode: 'body', half: [.6, .26, .36], cy: .26, f: 45, float: 1 },
  'granite-boulder': { mode: 'body', half: [.76, .48, .52], cy: .4, round: 1, f: 55, big: .95 }, 'farm-tractor': { mode: 'body', half: [1.05, 1.3, 2.05], cy: 1.35, heavy: 1, f: 50 },
  'hazel-shrub': { mode: 'flat', r: .7 }, 'banana-plant': { mode: 'flat', r: .35 }, 'dairy-cow': { mode: 'alive', r: 1.1 }, 'road-worker': { mode: 'alive', r: .4 },
};
const PROPS = { cone: { f: 260, float: 1 }, stake: { f: 220, thin: 1, float: 1 }, barrier: { f: 160 }, pipe: { f: 55, tube: 1, half: [1.25, .6, .6] }, find: { f: 210, slow: .03 }, sign: { f: 190, thin: 1, float: 1 }, chunk: { f: 70 }, rock: { f: 50, round: 1 } };
export const SIZE = [[1.95, 1.5, 1.25], [3.5, 1.3, 1.25], [2.5, 1.75, 1.7], [2.9, 1.4, 1.8], [2.5, 1.25, 1.8], [2.35, .98, 1.5], [5.1, 1.27, 2.4], [4.8, 1.25, 3.2]], HEAVY = [1, 0, 1, 1, 1, 0, 0, 0], CELL = 8;
const t1 = new V3(), t2 = new V3(), t3 = new V3(), t4 = new V3(), dq = new THREE.Quaternion(), m1 = new THREE.Matrix4(), one = new V3(1, 1, 1), sc = new V3();

export class Loose {
  constructor(g) { this.g = g; this.cells = new Map(); this.bodies = []; this.flats = []; this.kinds = new Map(); this.was = new Map(); this.packs = {}; this.boxes = []; this.props = []; this.T = 0; this.max = 44; }
  get saved() { return this.g.state().broken ||= {}; }
  key(x, z) { return Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); }
  enter(e) { const k = this.key(e.o.x, e.o.z); if (e.cell === k) return; this.leave(e); e.cell = k; (this.cells.get(k) || this.cells.set(k, []).get(k)).push(e); }
  leave(e) { if (e.cell === undefined) return; const l = this.cells.get(e.cell), i = l.indexOf(e); if (i >= 0) l.splice(i, 1); e.cell = undefined; }
  each(x, z, r, f) { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const l = this.cells.get(i * 4096 + j); if (l) for (let q = l.length - 1; q >= 0; q--) f(l[q]); } }
  // one kind of placed model; what the player already knocked over comes back the way it was left
  register(kind) { const s = SPEC[kind.name]; if (!s) return; this.kinds.set(kind.name, kind); kind.loose = kind.items.map((it, i) => { const e = { o: it, i, s, kind, was: { ...it } }; this.enter(e); return e; }); this.restore(kind); }
  restore(kind) { const old = this.saved[kind.name]; if (!old) return; for (const i in old) { const e = kind.loose[i], a = old[i]; if (!e) continue; if (!a) { e.o.dead = true; this.leave(e); } else { const it = e.o; it.matrix.fromArray(m1.compose(t1.set(a[0], a[1], a[2]), dq.set(a[3], a[4], a[5], a[6]), sc.set(it.s || 1, it.sy || it.s || 1, it.s || 1)).elements); Object.assign(it, { x: a[0], y: a[1], z: a[2], set: true, soft: 0, moved: 1 }); this.enter(e); if (e.s.lamp) this.unlight(e); } } this.dirty(kind); }
  // Puts every placed thing back where it was built, for a fresh copy of the world.
  renew(level = 0) { this.level = level; for (const b of [...this.bodies]) this.drop(b); this.flats = []; for (const P of Object.values(this.packs)) { P.n = 0; for (const m of P.meshes || []) m.count = 0; } for (const k of this.kinds.values()) { for (const e of k.loose) { const it = e.o; if (!it.dead && !it.moved && !e.flat && !e.seen && e.gy === undefined && !it.stage) continue; const m = it.matrix; for (const q in it) delete it[q]; Object.assign(it, e.was, { matrix: m, set: false }); if (it.stage) it.dead = it.stage > this.level; e.flat = 0; e.body = null; e.seen = e.cargo = e.gy = undefined; e.hurt = 0; this.leave(e); this.enter(e); } this.dirty(k); } const L = this.g.lamps(); for (const l of this.dark || []) if (!L.includes(l)) L.push(l); this.dark = []; }
  resume() { for (const k of this.kinds.values()) this.restore(k); }
  note(e) { if (!e.kind) return; const l = this.saved[e.kind.name] ||= {}, it = e.o; l[e.i] = it.dead ? 0 : (it.matrix.decompose(t1, dq, sc), [t1.x, t1.y, t1.z, dq.x, dq.y, dq.z, dq.w].map(v => +v.toFixed(3))); }
  addProp(name, p, extra) { const s = PROPS[name]; if (!s) return; const b = new THREE.Box3(), o = p.o, q = o.quaternion.clone(), at = o.position.clone(); o.quaternion.identity(); o.position.set(0, 0, 0); o.updateMatrixWorld(true); b.setFromObject(o); o.quaternion.copy(q); o.position.copy(at); const c = b.getCenter(new V3()), h = b.getSize(new V3()).multiplyScalar(.5); const e = { o: p, n: name, prop: 1, home: [p.x, p.z, at.clone(), q], s: { mode: 'body', ...s, ...extra, half: [max(h.x, .03), max(h.y, .03), max(h.z, .03)], mid: c } }; this.enter(e); this.props.push(e); return e; }
  removeProp(e) { if (e.body) this.drop(e.body); this.leave(e); const i = this.props.indexOf(e); if (i >= 0) this.props.splice(i, 1); }
  // Whatever lies in the truck keeps its place in the bed when the truck is moved by fast travel.
  load() { const T = this.g.T, c = cos(T.yaw), s = sin(T.yaw), o = []; const near = new Set(); this.each(T.x, T.z, 6, e => { if (e.cargo && !e.body) near.add(e); }); for (const e of near) this.wake(e).bed = true; for (const b of this.bodies) if (b.bed && !b.held) { const x = b.p.x - T.x, z = b.p.z - T.z; o.push([b, x * c - z * s, b.p.y - T.y, x * s + z * c, T.yaw]); } return o; }
  unload(o) { const T = this.g.T, c = cos(T.yaw), s = sin(T.yaw); for (const [b, x, y, z, was] of o) { b.p.set(T.x + x * c + z * s, T.y + y + .05, T.z - x * s + z * c); b.q.premultiply(dq.setFromAxisAngle(t1.set(0, 1, 0), T.yaw - was)); b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.still = 0; this.pose(b); } }
  // a mission starts with its cones and stakes standing again
  reset() { for (const e of this.props) { const p = e.o; if (e.body) this.drop(e.body); if (p.loose) { p.loose = false; [p.x, p.z] = e.home; p.o.position.copy(e.home[2]); p.o.quaternion.copy(e.home[3]); p.vy = 0; this.enter(e); } } this.was.clear(); }
  dirty(k) { if (k) k.dirty = true; }
  unlight(e) { const L = this.g.lamps(), i = L.findIndex(l => l.id === e.i); if (i >= 0) (this.dark ||= []).push(...L.splice(i, 1)); }

  /* ---- what moves things: machines, traffic and the bucket */
  movers(dt) {
    const B = this.boxes = [], P = this.g.player(), add = (v, a, b, top, heavy, i, lo = -9) => { const w = this.was.get(v), far = !w || hypot(v.x - w[0], v.z - w[1]) > 2.5, dy = far ? 0 : atan2(sin(v.yaw - w[2]), cos(v.yaw - w[2])); this.was.set(v, [v.x, v.z, v.yaw]); B.push({ v, i, a, b, lo, top, heavy, x: v.x, y: v.y, z: v.z, c: cos(v.yaw), s: sin(v.yaw), vx: far ? 0 : (v.x - w[0]) / dt, vz: far ? 0 : (v.z - w[1]) / dt, w: dy / dt, R: hypot(a, b) }); };
    this.g.fleet().forEach((v, i) => { if (v.unlocked !== false) add(v, ...SIZE[i], HEAVY[i], i); });
    // the excavator's upper body swings on its own
    const M = this.g.M, H = this.house ||= {}, hy = M.yaw + M.swing; H.x = M.x - cos(hy) * .65; H.z = M.z + sin(hy) * .65; H.y = M.y; H.yaw = hy; if (M.unlocked !== false) add(H, 2.2, 1.35, 3, 1, 8, 1.1); for (const e of this.g.extra()) add(...e);
    if (this.g.free()) for (const c of this.g.traffic()) if (abs(c.x - P.x) + abs(c.z - P.z) < 70) add(c, c.len / 2, 1.15, 2.4, 0, 9);
    for (const o of B) o.go = hypot(o.vx, o.vz) + abs(o.w) * 2;
  }
  inside(o, x, z, m) { const dx = x - o.x, dz = z - o.z; return abs(dx * o.c - dz * o.s) < o.a + m && abs(dx * o.s + dz * o.c) < o.b + m; }
  marks(e) { const it = e.o, s = e.s; if (e.s.mode !== 'break') return [[it.x, it.z]]; const c = cos(it.r || 0), q = sin(it.r || 0); return [-1.9, -.95, 0, .95, 1.9].map(d => [it.x + c * d, it.z - q * d]); }
  size(e) { const s = e.s, k = e.prop ? 1 : e.o.s || 1; return s.r ? s.r * k : s.mode === 'break' ? .1 : min(s.half[0], s.half[2]) * k; }
  // light vehicles cannot shift the heavy things
  blocks(i, ax, az, bx, bz, w) { if (HEAVY[i]) return false; let hit = false; this.each(ax, az, 4, e => { if (hit || e.body || e.o.dead || e.prop || !(e.s.heavy || e.s.big && (e.o.s || 1) > e.s.big) || e.o.moved && e.s.thin) return; const d = hypot(e.o.x - ax, e.o.z - az); if (d < w + this.size(e) && d < hypot(e.o.x - bx, e.o.z - bz)) hit = true; }); return hit; }
  touch() {
    const M = this.g.M, free = this.g.free();
    for (const o of this.boxes) { if (o.go < .06) continue; this.each(o.x, o.z, o.R + 3, e => { if (e.body || e.o.dead || e.flat || !free && !e.prop) return; if (!o.heavy && (e.s.heavy || e.s.big && (e.o.s || 1) > e.s.big)) return; const m = this.size(e) + .05; if (e.s.mode === 'alive' || o.lo > 0 && e.s.half && e.s.half[1] * 2 * (e.prop ? 1 : e.o.s || 1) < 1.6) return; for (const [x, z] of this.marks(e)) if (this.inside(o, x, z, m)) { this.hit(e, o.vx - o.w * (z - o.z), o.vz + o.w * (x - o.x), 0, o); break; } }); }
    const v = M.tipV || [0, 0, 0], sp = hypot(...v); if (sp > .25 && sp < 12 && M.mid) this.each(M.mid[0], M.mid[2], 4, e => { if (e.body || e.o.dead || e.flat || !free && !e.prop || e.s.mode === 'alive') return; const m = this.size(e) + .8, it = e.o, base = e.prop ? it.o.position.y : it.y ?? 0, up = e.s.half ? e.s.half[1] * 2 * (e.prop ? 1 : it.s || 1) : 2.5; if (M.mid[1] - .7 > base + up || M.mid[1] + .9 < base) return; for (const [x, z] of this.marks(e)) if (hypot(x - M.mid[0], z - M.mid[2]) < m) { this.hit(e, v[0], v[2], v[1]); break; } });
  }
  hit(e, vx, vz, vy = 0, o) {
    const sp = hypot(vx, vz), it = e.o, P = this.g.player(), near = 1 - hypot(it.x - P.x, it.z - P.z) / 70;
    if (near > 0) this.g.sound.hit(cl((.18 + sp * .12) * near, 0, .8), e.s.f || 90);
    if (e.s.mode === 'flat') { e.flat = .01; e.dir = sp > .05 ? atan2(vz, vx) : 0; this.flats.push(e); this.leave(e); return; }
    if (o && 'speed' in o.v && !o.heavy && abs(o.v.speed) > 2) o.v.speed *= e.s.mode === 'break' ? .8 : .93;
    if (e.s.mode === 'break') { it.dead = true; this.leave(e); this.note(e); this.dirty(e.kind); this.shatter(e, vx, vy, vz); return; }
    const b = this.wake(e); if (b && e.s.thin && !it.moved) { b.w.set(vz, 0, -vx).multiplyScalar(.10 + .25 / (1 + sp)); b.pin = t1.set(0, -b.half[1], 0).applyQuaternion(b.q).add(b.p).clone(); if (e.s.lamp) this.unlight(e); }
  }

  /* ---- bodies */
  make(half, p, q, v, s) {
    const [a, b, c] = half, P = []; if (s.round) for (const [x, y, z] of [[1, 0, 0], [0, 1, 0], [0, 0, 1], ...[-1, 1].flatMap(i => [-1, 1].map(j => [.577, .577 * i, .577 * j]))]) P.push(new V3(x * a, y * b, z * c), new V3(-x * a, -y * b, -z * c)); else if (s.tube) for (const x of [-a, a]) for (let i = 0; i < 8; i++) P.push(new V3(x, b * cos(i * .7854), c * sin(i * .7854))); else for (const x of [-a, a]) for (const y of [-b, b]) for (const z of [-c, c]) P.push(new V3(x, y, z));
    const L = a >= b && a >= c ? 'x' : b >= c ? 'y' : 'z', ax = [-.85, -.7, -.5, -.25, 0, .25, .5, .85].map(k => { const o = new V3(); o[L] = k * max(a, b, c); return o; }), I = new V3(3 / (b * b + c * c), 3 / (a * a + c * c), 3 / (a * a + b * b)), lim = 3 / (.05 * .05 + .12 * .12); I.set(min(I.x, lim), min(I.y, lim), min(I.z, lim));
    const o = { half, long: max(a, b, c), thick: [a, b, c].sort((i, j) => i - j)[1], pts: P, ax, I, p, q, v, w: new V3(), s, still: 0, R: hypot(a, b, c) }; if (this.bodies.length >= this.max) { let i = -1, m = -9; this.bodies.forEach((q, k) => { if (!q.held && !q.hand && q.still - q.v.length() > m) { m = q.still - q.v.length(); i = k; } }); if (i >= 0) this.rest(this.bodies[i]); } this.bodies.push(o); return o;
  }
  wake(e) {
    if (e.body) return e.body; const it = e.o; let pos, q, k = one; if (e.prop) { pos = it.o.position.clone(); q = it.o.quaternion.clone(); it.loose = true; } else { if (!it.set) e.kind.place(it, this.h); it.matrix.decompose(pos = new V3(), q = new THREE.Quaternion(), k = new V3()); }
    const half = e.s.half.map((v, i) => v * [k.x, k.y, k.z][i]), c = (e.s.mid ? e.s.mid.clone() : new V3(0, e.s.cy, 0)).multiply(k), b = this.make(half, t1.copy(c).applyQuaternion(q).add(pos).clone(), q, new V3(), e.s); b.e = e; b.c = c; b.k = k.clone(); e.body = b; it.soft = 0; it.set = true; this.leave(e); return b;
  }
  drop(b) { const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1); if (b.e) b.e.body = null; }
  rest(b) { this.drop(b); this.pose(b); const e = b.e; if (!e) return; e.o.moved = 1; e.gy = this.h(e.o.x, e.o.z); e.cargo = b.bed; this.enter(e); this.note(e); }
  pose(b) {
    if (b.piece) { const { pack, slot, j } = b.piece; m1.compose(b.p, b.q, one); m1.toArray(pack.meshes[j].instanceMatrix.array, slot * 16); pack.meshes[j].instanceMatrix.needsUpdate = true; return; }
    const e = b.e, it = e.o; t1.copy(b.c).applyQuaternion(b.q); t2.copy(b.p).sub(t1); it.x = b.p.x; it.z = b.p.z; if (e.prop) { it.o.position.copy(t2); it.o.quaternion.copy(b.q); } else { it.y = t2.y; it.matrix.compose(t2, b.q, b.k); this.dirty(e.kind); }
  }
  // Splits a model into its loose parts, the small ones going with the nearest big one.
  async pack(kind) {
    if (this.packs[kind.name]) return; const P = this.packs[kind.name] = { n: 0 }, [{ g, m }] = await kind.load(kind.name, this.g.detail ? 1 : 2, kind.opt), pos = g.attributes.position, ix = g.index, up = new Map(), key = i => pos.getX(i).toFixed(3) + pos.getY(i).toFixed(3) + pos.getZ(i).toFixed(3), root = k => { while (up.get(k) !== k) k = up.get(k); return k; };
    const K = []; for (let i = 0; i < pos.count; i++) { K[i] = key(i); up.set(K[i], K[i]); } for (let i = 0; i < ix.count; i += 3) { const r = root(K[ix.getX(i)]); up.set(root(K[ix.getX(i + 1)]), r); up.set(root(K[ix.getX(i + 2)]), r); }
    const parts = new Map(); for (let i = 0; i < ix.count; i += 3) { const r = root(K[ix.getX(i)]); (parts.get(r) || parts.set(r, { t: [], b: new THREE.Box3() }).get(r)).t.push(i); const o = parts.get(r); for (let q = 0; q < 3; q++) o.b.expandByPoint(t1.fromBufferAttribute(pos, ix.getX(i + q))); }
    const all = [...parts.values()].map(o => ({ ...o, c: o.b.getCenter(new V3()), l: o.b.getSize(new V3()).length() })).sort((a, b) => b.l - a.l), big = all.slice(0, this.g.detail ? 9 : 6); for (const o of all.slice(big.length)) { let n = big[0], d = 1e9; for (const q of big) { const e = q.b.distanceToPoint(o.c) + q.c.distanceTo(o.c) * .05; if (e < d) { d = e; n = q; } } n.t.push(...o.t); }
    P.cap = this.g.detail ? 40 : 20; P.parts = big.map(o => { o.b.getCenter(o.c); const n = new THREE.BufferGeometry(), ids = o.t.flatMap(i => [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]); for (const a in g.attributes) { const A = g.attributes[a], arr = new Float32Array(ids.length * A.itemSize); ids.forEach((v, i) => { for (let q = 0; q < A.itemSize; q++) arr[i * A.itemSize + q] = A.getComponent(v, q) - (a === 'position' ? o.c.getComponent(q) : 0); }); n.setAttribute(a, new THREE.BufferAttribute(arr, A.itemSize)); } const h = o.b.getSize(new V3()).multiplyScalar(.5); return { g: n, c: o.c.clone(), h: [max(.04, h.x), max(.04, h.y), max(.04, h.z)] }; });
    P.meshes = P.parts.map(o => { const q = new THREE.InstancedMesh(o.g, m, P.cap); q.count = 0; q.frustumCulled = false; q.castShadow = q.receiveShadow = true; this.g.scene.add(q); return q; });
  }
  shatter(e, vx, vy, vz) {
    const P = this.packs[e.kind.name]; if (!P?.meshes) return; const slot = P.n++ % P.cap; for (const b of [...this.bodies]) if (b.piece?.pack === P && b.piece.slot === slot) this.drop(b);
    if (!e.o.set) e.kind.place(e.o, this.h); const pos = new V3(), q = new THREE.Quaternion(); e.o.matrix.decompose(pos, q, sc);
    P.parts.forEach((o, j) => { P.meshes[j].count = min(P.cap, P.n); const b = this.make(o.h, o.c.clone().applyQuaternion(q).add(pos), q.clone(), new V3(vx * (.3 + random() * .5) + (random() - .5) * .6, max(0, vy) * .4 + random() * (.4 + min(1.5, hypot(vx, vz) * .25)), vz * (.3 + random() * .5) + (random() - .5) * .6), { thin: 1, float: 1 }); b.w.set((random() - .5) * 2 + vz * .3, (random() - .5) * 2, (random() - .5) * 2 - vx * .3); b.piece = { pack: P, slot, j }; this.pose(b); });
  }

  // Impulse at point r (from the middle) along n so that the point stops sinking into a surface moving at vs.
  push(b, r, n, pen, vs, mu, out = 6) {
    const Iw = v => { v.applyQuaternion(dq.copy(b.q).conjugate()).multiply(b.I).applyQuaternion(b.q); return v; }, u = t1.copy(b.w).cross(r).add(b.v).sub(vs), vn = u.dot(n), want = min(pen * out, 2.2); if (vn > want) return 0;
    const K = 1 + t2.copy(r).cross(n).dot(Iw(t3.copy(r).cross(n))), j = (want - vn) / K; b.v.addScaledVector(n, j); b.w.add(Iw(t3.copy(r).cross(n)).multiplyScalar(j));
    const t = t1.copy(b.w).cross(r).add(b.v).sub(vs); t.addScaledVector(n, -t.dot(n)); const l = t.length(); if (l > 1e-4) { t.multiplyScalar(-1 / l); t4.copy(t); const Kt = 1 + t2.copy(r).cross(t4).dot(Iw(t3.copy(r).cross(t4))), f = min(l / Kt, mu * j); b.v.addScaledVector(t4, f); b.w.add(Iw(t3.copy(r).cross(t4)).multiplyScalar(f)); } return j;
  }
  step(b, dt) {
    const { T, M } = this.g, h = this.h, n = this.nn ||= new V3(), r = this.rr ||= new V3(), vs = this.vs ||= new V3(), zero = this.zero ||= new V3(), p = b.p; b.v.y -= 9.81 * dt;
    const wet = h(p.x, p.z, 3); if (wet > .08) { const top = h(p.x, p.z) + wet, sub = cl((top - p.y) / (2 * b.thick) + .5, 0, 1); if (sub > 0) { b.v.y += 9.81 * (b.s.float ? 1.7 : .35) * sub * dt; const k = Math.exp(-dt * 2.2 * sub); b.v.multiplyScalar(k); b.w.multiplyScalar(k); } }
    if (b.pin) { // a post hinges at the ground until it is nearly down
      r.set(0, -b.half[1], 0).applyQuaternion(b.q); const up = -r.y / b.half[1]; if (up < .3 || (b.age || 0) > 6) b.pin = null; else { t1.copy(b.pin).sub(p).sub(r); const l = t1.length(); vs.copy(t1).multiplyScalar(5); for (const a of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) { n.set(...a); this.push(b, r, n, 0, vs, 0); n.multiplyScalar(-1); this.push(b, r, n, 0, vs, 0); } if (l > 1) b.pin = null; } }
    const ox = p.x, oz = p.z; p.addScaledVector(b.v, dt); const a = b.w.length() * dt; if (a > 1e-6) { b.q.premultiply(dq.setFromAxisAngle(t1.copy(b.w).normalize(), a)); b.q.normalize(); }
    const pl = this.g.places(); if (pl && this.g.free()) { const g = pl.gap(p.x, p.z, p.y - b.thick); if (g < b.thick && g < pl.gap(ox, oz, p.y - b.thick)) { p.x = ox; p.z = oz; b.v.x *= -.25; b.v.z *= -.25; } }
    const e = .3; n.set(h(p.x - e, p.z) - h(p.x + e, p.z), 2 * e, h(p.x, p.z - e) - h(p.x, p.z + e)).normalize(); const nx = n.x, ny = n.y, nz = n.z, bed = hypot(p.x - T.x, p.z - T.z) < 5.5, tb = this.boxes.find(o => o.v === T); let lift = 0; b.bed = false;
    for (const q of b.pts) { r.copy(q).applyQuaternion(b.q); const x = p.x + r.x, y = p.y + r.y, z = p.z + r.z; if (bed) { const f = T.obst(x, y, z); if (f > -.02 && f < .55 && p.y > T.y + 1) { vs.set(tb ? tb.vx - tb.w * (z - T.z) : 0, 0, tb ? tb.vz + tb.w * (x - T.x) : 0); n.set(0, 1, 0).applyQuaternion(T.bed.getWorldQuaternion(this.bq ||= new THREE.Quaternion())); this.push(b, r, n, f, vs, .55); lift = max(lift, f); b.bed = true; continue; } } const g = h(x, z) - y; if (g > 0) { n.set(nx, ny, nz); this.push(b, r, n, g, zero, b.s.round || b.s.tube ? .55 : .75, b.s.slow ? 1.2 : 6); lift = max(lift, g); } }
    if (lift > .04) p.y += min(lift * (b.s.slow || .25), .12);
    // machines shove; low things end up under tracks and wheels
    for (const o of this.boxes) { if (hypot(p.x - o.x, p.z - o.z) > o.R + b.R) continue; if (b.bed && o.v === T) continue; for (const l of [b.pts, b.ax]) for (const q of l) { r.copy(q).applyQuaternion(b.q); const dx = p.x + r.x - o.x, dz = p.z + r.z - o.z, y = p.y + r.y - o.y, lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c, px = o.a - abs(lx), pz = o.b - abs(lz); if (px <= 0 || pz <= 0 || y > o.top || y < o.lo || y < .32 && b.thick < .3) continue; let d; if (o.top - y < min(px, pz)) { d = o.top - y; n.set(0, 1, 0); } else if (px < pz) { d = px; n.set(o.c * sign(lx), 0, -o.s * sign(lx)); } else { d = pz; n.set(o.s * sign(lz), 0, o.c * sign(lz)); } vs.set(o.vx - o.w * dz, 0, o.vz + o.w * dx); if (this.push(b, r, n, d, vs, .4) > 0) { b.still = 0; p.addScaledVector(n, min(d * .2, .05)); } } }
    // bucket: the shell pushes, the mouth lets things in
    if (M.mid && M.tool.w && p.distanceTo(t1.set(...M.mid)) < 1.1 + b.R) { const v = M.tipV || [0, 0, 0]; vs.set(...v); if (vs.length() > 9) vs.set(0, 0, 0); for (const l of [b.pts, b.ax]) for (const q of l) { r.copy(q).applyQuaternion(b.q); const w = t4.copy(p).add(r).applyMatrix4(this.inv), deep = abs(w.z) < M.tool.e + .06 && w.x > .05 && w.x < 1.62 && w.y > -.1 && w.y < .95; if (!deep) continue; b.still = 0; n.set(0, w.y > .62 ? 1 : -1, 0).transformDirection(this.buk); if (w.y < .35 && w.y > -.1) continue; if (this.push(b, r, n, .12, vs, .5) > 0) b.still = 0; } }
    const k = Math.exp(-dt * (b.s.round ? .9 : 1.4)); b.w.multiplyScalar(k); const s = b.w.length(); if (s > 9) b.w.multiplyScalar(9 / s); if (b.v.length() > 16) b.v.setLength(16);
  }
  // Small things that lie in the bucket's mouth travel with it until it tips over.
  hold(b) {
    if (b.hand) return true; // carried by the player, who moves it
    const M = this.g.M; if (M.toolName === 'breaker') { b.held = null; return false; }
    if (M.toolName === 'grab') { // the jaws close around one thing of up to about a cubic metre
      if (b.held && !M.grip) { const v = M.tipV || [0, 0, 0]; b.held = null; b.v.set(v[0] * .6, min(0, v[1]), v[2] * .6); b.w.set(0, 0, 0); b.still = -.5; return false; }
      if (!b.held) { if (!M.grip || b.thick > .85 || this.bodies.some(o => o.held)) return false; const l = t1.copy(b.p).applyMatrix4(this.inv); if (abs(l.z) > .45 + b.thick * .5 || l.x < .5 || l.x > 1.9 + b.thick * .5 || abs(l.y - .25) > .5 + b.thick * .5) return false; b.held = { p: l.clone(), q: this.bukQ.clone().conjugate().multiply(b.q) }; this.g.sound.hit(.3, 120); }
      b.held.p.lerp(t1.set(1.2 + b.thick * .3, .25, 0), .12); b.p.copy(b.held.p).applyMatrix4(this.buk); b.q.copy(this.bukQ).multiply(b.held.q); b.still = 0; return true;
    }
    if (b.held) { if (M.cap < .16) { const v = M.tipV || [0, 0, 0]; b.held = null; b.v.set(v[0] * .6, min(0, v[1]), v[2] * .6); b.w.set(0, 0, 0); b.still = -.5; return false; } b.held.p.lerp(t1.set(.82, max(.12, .5 - b.thick * .5), cl(b.held.p.z, -.3, .3)), .08); b.p.copy(b.held.p).applyMatrix4(this.buk); b.q.copy(this.bukQ).multiply(b.held.q); return true; }
    if (M.cap < .34 || b.thick > .62 || b.long > 2.1 || this.bodies.filter(o => o.held).length > 3) return false; const l = t1.copy(b.p).applyMatrix4(this.inv); if (abs(l.z) > .75 || l.x < .1 || l.x > 1.6 || l.y < -.45 || l.y > .8) return false; b.held = { p: l.clone(), q: this.bukQ.clone().conjugate().multiply(b.q) }; b.still = 0; return true;
  }

  update(dt, h) {
    if (!(dt > 0)) return; this.h = h; this.T += dt; const { M } = this.g, free = this.g.free(); this.movers(dt); this.touch();
    if (this.bodies.length) {
      M.bucketG.updateWorldMatrix(true, false); this.buk = M.bucketG.matrixWorld; (this.inv ||= new THREE.Matrix4()).copy(this.buk).invert(); this.buk.decompose(t1, this.bukQ ||= new THREE.Quaternion(), t2);
      const A = this.bodies; for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) { const a = A[i], b = A[j]; if (a.s.thin || b.s.thin || a.held || b.held) continue; const R = a.thick + b.thick, d = t1.copy(b.p).sub(a.p), l = d.length(); if (l < R && l > .01) { d.multiplyScalar(1 / l); const v = t2.copy(b.v).sub(a.v).dot(d), x = (R - l) * .2; a.p.addScaledVector(d, -x); b.p.addScaledVector(d, x); if (v < 0) { a.v.addScaledVector(d, v * .5); b.v.addScaledVector(d, -v * .5); } } }
      for (const b of [...A]) { if (!this.hold(b)) { const k = max(1, Math.ceil(dt / .012)); for (let i = 0; i < k; i++) this.step(b, dt / k); b.still = b.v.lengthSq() < .03 && b.w.lengthSq() < .06 ? b.still + dt : 0; b.age = (b.age || 0) + dt; } if (!isFinite(b.p.x + b.p.y + b.p.z + b.q.w)) { this.drop(b); continue; } this.pose(b); if (b.still > .7 || b.piece && b.age > 14) this.rest(b); }
      // whatever rides in the truck wakes as soon as the truck moves
    }
    const tb = this.boxes.find(o => o.v === this.g.T); if (tb && (tb.go > .05 || abs(this.g.T.tip01 - (this.tip0 ?? 0)) > .001)) this.each(tb.x, tb.z, 5, e => { if (e.cargo && !e.body) this.wake(e); }); this.tip0 = this.g.T.tip01;
    // flattened bushes
    for (const e of this.flats) { const it = e.o; e.flat = min(1, e.flat + dt * (1 + e.flat * 5)); if (!it.set) e.kind.place(it, h); const s = it.s || 1; m1.makeRotationY(it.r || 0); dq.setFromAxisAngle(t1.set(sin(e.dir), 0, -cos(e.dir)), e.flat * 1.42); it.matrix.makeRotationFromQuaternion(dq).multiply(m1).scale(t2.set(s, s * (1 - e.flat * .35), s)).setPosition(it.x, it.y, it.z); it.soft = 0; if (e.flat >= 1) this.note(e); this.dirty(e.kind); } this.flats = this.flats.filter(e => e.flat < 1);
    if (free) this.living(dt);
    if ((this.wait = (this.wait || 0) - dt) < 0) { this.wait = .4; this.around(free); }
    for (const k of this.kinds.values()) if (k.dirty) { k.dirty = false; k.refresh(this.g.eye(), this.g.reach, h); }
  }
  // ground dug away under something makes it fall
  around(free) {
    const P = this.g.player(), f = this.kinds.get('roundpole-fence'); if (free) this.each(P.x, P.z, 40, e => { const it = e.o; if (e.s.mode === 'break') { this.pack(f).catch(x => console.warn(x)); return; } if (e.prop || e.body || it.dead || e.s.mode !== 'body' || !it.set || e.cargo) return; const g = this.h(it.x, it.z); if (it.moved) { if (e.gy === undefined) e.gy = g; else if (abs(g - e.gy) > .1) this.wake(e); } else if (e.s.thin && g < it.y - (it.up || 0) - .8) { const b = this.wake(e); b.w.set(random() - .5, 0, random() - .5); if (e.s.lamp) this.unlight(e); } });
    for (const e of this.props) if (e.o.loose && !e.body) { const g = this.h(e.o.x, e.o.z); if (e.gy !== undefined && abs(g - e.gy) > .1 && !e.cargo) this.wake(e); }
  }
  // cows and workers walk out of the way of anything that comes close
  living(dt) {
    const M = this.g.M, pl = this.g.places(), list = this.boxes.filter(o => o.i !== 9 && (o.go > .1 || o.v === M)); for (const o of list) this.each(o.x, o.z, 14, e => { if (e.s.mode !== 'alive' || e.seen === this.T) return; const it = e.o; let dx = it.x - o.x, dz = it.z - o.z, d = hypot(dx, dz) || 1, need = o.R + 1.6 + min(9, o.go * 1.3) + (o.v === M ? 1 : 0); if (o.go > .6 && (dx * o.vx + dz * o.vz) > 0) { const q = hypot(o.vx, o.vz) || 1, side = sign(dz * o.vx - dx * o.vz) || 1; dx = dx / d * .35 - o.vz / q * side; dz = dz / d * .35 + o.vx / q * side; } const ix = it.x - o.x, iz = it.z - o.z, lz = ix * o.s + iz * o.c; if (abs(ix * o.c - iz * o.s) < o.a + e.s.r && abs(lz) < o.b + e.s.r) { const k = min(o.b + e.s.r - abs(lz), dt * 9) * (sign(lz) || 1); it.x += o.s * k; it.z += o.c * k; } if (o.v === M && M.mid && hypot(it.x - M.mid[0], it.z - M.mid[2]) < 3) { dx = it.x - M.mid[0]; dz = it.z - M.mid[2]; d = hypot(dx, dz) || 1; need = 3; } if (d > need) { e.run = 0; return; }
      e.seen = this.T; const sp = d < need * .75 ? 5 : 2.4, a0 = atan2(dz, dx); for (const t of [0, .7, -.7, 1.5, -1.5]) { const nx = it.x + cos(a0 + t) * sp * dt, nz = it.z + sin(a0 + t) * sp * dt; if (pl.gap(nx, nz) < e.s.r && pl.gap(nx, nz) < pl.gap(it.x, it.z) || this.h(nx, nz, 3) > .4) continue; const yaw = atan2(cos(a0 + t), sin(a0 + t)), k = atan2(sin(yaw - (it.r || 0)), cos(yaw - (it.r || 0))); it.r = (it.r || 0) + k * min(1, dt * 6); it.x = nx; it.z = nz; break; }
      e.run = (e.run || 0) + dt * sp; e.kind.place(it, this.h); it.matrix.elements[13] += abs(sin(e.run * 3.2)) * .05; this.enter(e); this.dirty(e.kind); });
  }
}
