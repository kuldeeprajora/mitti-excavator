// The person you play: walks, runs, vaults, carries things and climbs into the machines.
// Motion-captured clips give the base movement. Feet and hands are then placed on what is really there:
// uneven soil, ladder rungs, door frames, steering wheels and whatever is being carried.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { BOUND } from './land.js';
import { SIZE } from './loose.js';
const { abs, min, max, hypot, cos, sin, atan2, sqrt, sign, PI } = Math, V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = x => (x = cl(x)) * x * (3 - 2 * x), mix = (a, b, k) => a + (b - a) * k, turn = (a, b) => atan2(sin(b - a), cos(b - a));
const WALK = 1.5, RUN = 3.9, WALK_STEP = 1.496, RUN_STEP = 2.357, HIP = .895, SEAT = .591, R = .27, TALL = 1.82, STEP = .45, WADE = 1.3, UP = new V3(0, 1, 0);
// How to board each machine, in metres from its middle (x ahead, y up, z to the right): where to stand, the rungs,
// what the right and left hand hold, where the hips end up and what the hands do while driving. door: opening angle.
export const BOARD = [
  { name: 'Excavator', at: [.74, -2.2], rungs: [[.62, .50, -1.68], [.88, .95, -1.56]], grab: [[.22, 2.1, -1.42], [1.26, 2.1, -1.42]], seat: [.42, 1.98, -.9], hands: [[.62, 2.02, -.62], [.62, 2.02, -1.18]], door: 1.9 },
  { name: 'Dump truck', at: [1.86, -2.1], rungs: [[1.78, .52, -1.5], [1.98, 1.0, -1.42]], grab: [[1.74, 2.0, -.98], [2.6, 2.0, -.98]], seat: [2.02, 2.03, 0], hands: [[2.36, 2.24, .17], [2.36, 2.24, -.17]], door: -1.4 },
  { name: 'Bulldozer', at: [-.6, -2.3], rungs: [[-.7, .52, -1.5], [-.48, 1.0, -1.2]], grab: [[-1.12, 1.95, -.85], [-.06, 1.95, -.85]], seat: [-.72, 1.78, 0], hands: [[-.34, 1.92, .26], [-.34, 1.92, -.26]], door: -1.5 },
  { name: 'Wheel loader', at: [-.68, -2.0], rungs: [[-.8, .52, -1.2], [-.56, .98, -1.08]], grab: [[-1.3, 2.1, -.88], [-.3, 2.1, -.88]], seat: [-.98, 2.08, 0], hands: [[-.36, 2.26, .17], [-.36, 2.26, -.17]], door: 1.5 },
  { name: 'Road roller', at: [0, -1.75], rungs: [[-.12, .52, -1.1], [.12, .96, -1.0]], grab: [[-.62, 2.1, -.9], [.6, 2.1, -.9]], seat: [-.3, 2.08, 0], hands: [[.1, 2.34, .16], [.1, 2.34, -.16]] },
  { name: 'Pickup', at: [.34, -1.62], rungs: [], grab: [[-.02, 1.30, -.90], [.72, 1.12, -.98]], seat: [-.04, .72, -.37], hands: [[.40, 1.24, -.21], [.40, 1.24, -.53]], door: -1.15 },
  { name: 'Crane', at: [4.2, -2.2], rungs: [[4.1, .5, -1.4], [4.35, .95, -1.25]], grab: [[3.75, 1.9, -1.2], [4.8, 1.9, -1.2]], seat: [4.1, 1.25, -.55], hands: [[4.55, 1.55, -.35], [4.55, 1.55, -.75]] },
  { name: 'Cement mixer', at: [3.75, -2.25], rungs: [[3.65, .5, -1.45], [3.85, .95, -1.35], [3.7, 1.3, -1.2]], grab: [[3.2, 2.2, -1.28], [4.4, 2.2, -1.28]], seat: [3.5, 1.62, -.5], hands: [[3.98, 1.95, -.33], [3.98, 1.95, -.67]], door: 1.2 },
];
const a1 = new V3(), a2 = new V3(), a3 = new V3(), a4 = new V3(), a5 = new V3(), a6 = new V3(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), q4 = new Q4();

// Bends a two-part limb so that its end reaches the target. pole: which way the knee or elbow points.
export function reach(a, b, c, target, pole, w = 1) {
  if (w < .01) return; const keepA = a.quaternion.clone(), keepB = b.quaternion.clone();
  a.getWorldPosition(a1); b.getWorldPosition(a2); c.getWorldPosition(a3); const la = a1.distanceTo(a2), lb = a2.distanceTo(a3), n = a4.copy(target).sub(a1), d = cl(n.length(), abs(la - lb) + .02, la + lb - .004); n.normalize();
  const ca = cl((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), p = a5.copy(pole).addScaledVector(n, -pole.dot(n)).normalize(), knee = a6.copy(a1).addScaledVector(n, la * ca).addScaledVector(p, la * sqrt(1 - ca * ca)), end = n.multiplyScalar(d).add(a1).clone();
  const swing = (bone, from, tip, to) => { q1.setFromUnitVectors(tip.clone().sub(from).normalize(), to.clone().sub(from).normalize()); bone.getWorldQuaternion(q2).premultiply(q1); bone.parent.getWorldQuaternion(q3).invert(); bone.quaternion.copy(q3).multiply(q2); bone.updateWorldMatrix(false, true); };
  const start = a1.clone(), k = knee.clone(); swing(a, start, a2.clone(), k); b.getWorldPosition(a2); c.getWorldPosition(a3); swing(b, a2.clone(), a3.clone(), end);
  if (w < 1) { a.quaternion.slerpQuaternions(keepA, a.quaternion.clone(), w); b.quaternion.slerpQuaternions(keepB, b.quaternion.clone(), w); a.updateWorldMatrix(false, true); }
}

export class Human {
  // g: scene, M, fleet(), loose, places(), traffic(), trees, free(), sound, toast, tr, seated(i), left()
  constructor(g, model) {
    this.g = g; this.foot = true; this.root = new THREE.Group(); this.root.visible = false; g.scene.add(this.root);
    Object.assign(this, { x: 0, y: 0, z: 0, yaw: 0, speed: 0, moving: 0, vx: 0, vz: 0, vy: 0, air: false, phase: 0, clock: 0, sink: 0, rest: 0, act: null, item: null, going: null, sitting: -1, name: 'On foot', wIdle: 1, wWalk: 0, wRun: 0, wSit: 0, wLook: 0, tDown: 0, strain: 0, rpm: 0, depth: 0 });
    const L = new GLTFLoader(); this.ready = Promise.all([L.loadAsync('assets/worker.glb'), model && L.loadAsync(model)]).then(([w, o]) => { if (o) o.animations = w.animations; this.dress(o || w); }).catch(e => console.warn('person', e));
  }
  dress(o) {
    const m = this.body = o.scene; m.traverse(q => { if (!q.isMesh) return; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; for (const t of [q.material.map, q.material.normalMap]) if (t) t.anisotropy = 4; });
    const B = n => m.getObjectByName('Bip01_' + n), limb = (s, ...n) => n.map(x => B(s + '_' + x)); this.root.add(m);
    this.b = { hip: B('Pelvis'), head: B('Head'), spine: B('Spine2'), neck: B('Neck'), leg: [limb('L', 'Thigh', 'Calf', 'Foot'), limb('R', 'Thigh', 'Calf', 'Foot')], arm: [limb('L', 'UpperArm', 'Forearm', 'Hand'), limb('R', 'UpperArm', 'Forearm', 'Hand')] };
    this.mixer = new THREE.AnimationMixer(m); this.a = {}; for (const c of o.animations) { const a = this.a[c.name] = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); }
    // where in each gait the left foot lands, so that walking can turn into running without a stumble
    this.land = {}; for (const n of ['walk', 'run']) { const a = this.a[n], d = a.getClip().duration; let best = -9; a.setEffectiveWeight(1); for (let i = 0; i < 24; i++) { a.time = i / 24 * d; this.mixer.update(0); m.updateMatrixWorld(true); const z = this.b.leg[0][2].getWorldPosition(a1).z - this.root.position.z; if (z > best) { best = z; this.land[n] = i / 24; } } a.setEffectiveWeight(0); }
  }
  get busy() { return !!this.act; }
  frame(i) { const v = this.g.fleet()[i]; return i ? v.root : this.g.M.house; }
  world(i, x, y, z, out = new V3()) { const f = this.frame(i); f.updateWorldMatrix(true, false); return f.localToWorld(out.set(x, y, z)); }
  heading(i) { const f = this.frame(i); a1.set(1, 0, 0).applyQuaternion(f.getWorldQuaternion(q1)); return atan2(-a1.z, a1.x); }
  ground(x, z) { return this.g.M.h(x, z); }
  water(x, z) { return this.g.M.h(x, z, 3); }

  /* ---- everything solid near a point: boxes (with a heading) and round things, each with a bottom and a top */
  solids(x, z, out = []) {
    const g = this.g, box = (px, pz, c, s, a, b, top, o) => { if (abs(px - x) < 14 && abs(pz - z) < 14 || a > 5) out.push({ x: px, z: pz, c, s, a, b, top, ...o }); }, round = (px, pz, r, top, o) => out.push({ x: px, z: pz, r, top, ...o });
    g.fleet().forEach((v, i) => { if (v.unlocked === false ) return; if (hypot(v.x - x, v.z - z) > 11) return; const [a, b] = SIZE[i]; box(v.x, v.z, cos(v.yaw), sin(v.yaw), a, b, v.y + 3, { v: i }); });
    const M = g.M, hy = M.yaw + M.swing; if (M.unlocked !== false && hypot(M.x - x, M.z - z) < 14) { box(M.x - cos(hy) * .65, M.z + sin(hy) * .65, cos(hy), sin(hy), 2.2, 1.35, M.y + 3, { low: M.y + 1.05, v: 0 }); if (M.mid) round(M.mid[0], M.mid[2], .75, M.mid[1] + .8, { low: M.mid[1] - .8 }); }
    box(-32.6, 5, 1, 0, 1.3, 3.1, this.y + 3);
    if (!g.free()) { g.loose.each(x, z, 4, e => this.loosely(e, round, box)); return out; }
    g.solids?.(out);
    for (const o of g.places()?.near(x, z) || []) box(o.x, o.z, o.c, o.s, o.a, o.b, o.top);
    g.loose.each(x, z, 4, e => this.loosely(e, round, box)); for (const b of g.loose.bodies) if (b.e && !b.hand && !b.held && b.thick > .2 && hypot(b.p.x - x, b.p.z - z) < 4) round(b.p.x, b.p.z, b.thick, b.p.y + b.thick, { body: b });
    g.trees.near(x, z, t => { if (!t.fall && !t.dead && t.s > .35) round(t.x, t.z, .17 * t.s, 99); });
    for (const p of g.people()) if (p !== this && p.root.visible && hypot(p.x - x, p.z - z) < 6) round(p.x, p.z, .24, p.y + 1.8);
    for (const q of g.traffic()) if (hypot(q.x - x, q.z - z) < 12) box(q.x, q.z, cos(q.yaw), sin(q.yaw), q.len / 2, 1.05, q.y + 2.4);
    return out;
  }
  loosely(e, round, box) {
    const it = e.o, s = e.s; if (it.dead || e.flat || e.body || s.mode === 'flat') return; const k = e.prop ? 1 : it.s || 1, y = e.prop ? it.o.position.y : it.y ?? this.ground(it.x, it.z);
    if (s.mode === 'break') { box(it.x, it.z, cos(it.r || 0), sin(it.r || 0), 2.04, .07, y + 1.12, { rail: 1 }); return; }
    if (s.mode === 'alive') { round(it.x, it.z, s.r * k, y + 1.6); return; }
    const h = s.half, small = e.n === 'cone' || e.n === 'find'; if (s.thin && it.moved || e.n === 'stake') return; // a post on the ground is stepped over
    if (h[0] > h[2] * 1.9 && !small) { const q = e.prop ? it.o.quaternion : q4.setFromRotationMatrix(it.matrix), a = a6.set(1, 0, 0).applyQuaternion(q); const r = atan2(-a.z, a.x); box(it.x, it.z, cos(r), sin(r), h[0] * k, max(.1, h[2] * k), y + (e.n === 'pipe' ? 1.2 : h[1] * 2 * k)); } else round(it.x, it.z, max(h[0], h[2]) * k * .92, y + (s.cy ? s.cy + h[1] : h[1] * 2) * k, { e: small ? e : null });
  }
  // Pushes a point out of everything solid. Sliding along walls comes for free. Also finds what can be stood on.
  clear(p, list, r = R) {
    let floor = -99, hit = null; const y = this.y;
    for (let n = 0; n < 2; n++) for (const o of list) {
      if (o.low !== undefined && y + TALL < o.low) continue; const dx = p.x - o.x, dz = p.z - o.z;
      if (o.r) { const d = hypot(dx, dz), t = o.r + r; if (d >= t) continue; if (o.top <= y + STEP) { if (d < o.r + .1) floor = max(floor, o.top); continue; } const k = d > 1e-4 ? t / d : 1; p.x = o.x + (d > 1e-4 ? dx * k : t); p.z = o.z + dz * k; hit = o; }
      else { const u = dx * o.c - dz * o.s, w = dx * o.s + dz * o.c, pu = o.a + r - abs(u), pw = o.b + r - abs(w); if (pu <= 0 || pw <= 0) continue; if (o.top <= y + STEP) { if (pu > r - .1 && pw > r - .1) floor = max(floor, o.top); continue; } let nu = u, nw = w; if (pu < pw) nu = (o.a + r) * (sign(u) || 1); else nw = (o.b + r) * (sign(w) || 1); p.x = o.x + nu * o.c + nw * o.s; p.z = o.z - nu * o.s + nw * o.c; hit = o; }
    }
    p.floor = floor; p.hit = hit; return p;
  }
  // Is there room to stand here?
  free(x, z, y, skip) { if (max(abs(x), abs(z)) > BOUND || this.water(x, z) > WADE || abs(this.ground(x, z) - y) > 1.3) return false; const p = { x, z }, l = this.solids(x, z).filter(o => o.v !== skip || skip === undefined); this.clear(p, l, .22); return hypot(p.x - x, p.z - z) < .02; }

  /* ---- movement on foot */
  update(dt, inp, view) {
    if (!(dt > 0)) return; this.clock += dt; const was = [this.x, this.z];
    if (this.act) this.perform(dt); else if (!this.foot) { this.ride(dt, inp); return; } else this.walk(dt, inp, view);
    this.moving = this.foot && !this.act ? hypot(this.x - was[0], this.z - was[1]) / dt : 0; if (this.act?.kind !== 'board') this.pose(dt); this.carry(dt);
  }
  walk(dt, inp, view) {
    let mx = 0, mz = 0, go = min(1, hypot(inp.f, inp.t)), fast = inp.run || go > .93 && inp.thumb;
    if (go > .05) { const h = view + PI, a = atan2(-inp.t, inp.f); mx = cos(h + a); mz = -sin(h + a); if (this.going) this.stop(); }
    if (this.going) { const G = this.going, w = G.way[0]; if ((G.t += dt) > 9) { this.g.toast('Cannot reach the door from here'); this.stop(); } else { const dx = w[0] - this.x, dz = w[1] - this.z, d = hypot(dx, dz), last = G.way.length === 1; if (d < (last ? .12 : .5)) { G.way.shift(); if (last) { G.then(); return; } } else { mx = dx / d; mz = dz / d; go = last ? cl(d * 1.6, .3, 1) : 1; fast = !last && d > 2.5; } } }
    const lift = this.item ? .8 : 1; this.depth = max(0, this.water(this.x, this.z)); let top = (fast && !(this.item?.b.R > .5) ? RUN : WALK * min(1, go * 1.1)) * lift * (1 - cl(this.depth / 1.7) * .75); if (go <= .05) top = 0;
    const e = .35, hx = (this.ground(this.x + e, this.z) - this.ground(this.x - e, this.z)) / (2 * e), hz = (this.ground(this.x, this.z + e) - this.ground(this.x, this.z - e)) / (2 * e), rise = hx * mx + hz * mz; if (rise > 0) top *= cl(1.2 - rise * .85, 0, 1); /* 55 degrees is a wall */ else top *= cl(1 + rise * .25, .6, 1);
    const grip = this.air ? 1.2 : top > 2 ? 7 : 9, ax = mx * top - this.vx, az = mz * top - this.vz, al = hypot(ax, az), k = al > 0 ? min(1, grip * dt / al) : 0; this.vx += ax * k; this.vz += az * k;
    const steep = hypot(hx, hz); if (steep > 1.15 && !this.air) { this.vx -= hx / steep * (steep - 1) * 9 * dt; this.vz -= hz / steep * (steep - 1) * 9 * dt; } // loose soil gives way on a steep face
    if (go > .05) this.yaw += turn(this.yaw, atan2(-mz, mx)) * (1 - Math.exp(-dt * (this.speed > 2.4 ? 7 : 10)));
    if (inp.jump && !this.air && this.depth < .5) this.leap(mx, mz);
    if (this.act) return;
    const n = max(1, Math.ceil(hypot(this.vx, this.vz) * dt / .08)), p = { x: this.x, z: this.z }, list = this.solids(this.x, this.z);
    for (let i = 0; i < n; i++) { const ox = p.x, oz = p.z; p.x += this.vx * dt / n; p.z += this.vz * dt / n; this.clear(p, list); const w = this.water(p.x, p.z), up = this.ground(p.x, p.z) - max(this.y, this.ground(ox, oz)); if (max(abs(p.x), abs(p.z)) > BOUND - 1 || w > WADE && w > this.water(ox, oz) || up > STEP) { if (w > WADE && !(this.told > 0)) { this.told = 4; this.g.toast('Too deep to walk'); } p.x = ox; p.z = oz; this.vx *= .2; this.vz *= .2; break; } if (p.hit) this.nudge(p.hit); }
    this.told = (this.told || 0) - dt; if (p.hit) { const rx = (p.x - this.x) / dt, rz = (p.z - this.z) / dt; if (hypot(rx, rz) < hypot(this.vx, this.vz)) { this.vx = mix(this.vx, rx, .5); this.vz = mix(this.vz, rz, .5); } }
    this.x = p.x; this.z = p.z; this.speed = hypot(this.vx, this.vz); this.fall(dt, max(this.ground(p.x, p.z), p.floor));
  }
  fall(dt, gy) {
    if (this.air || this.y > gy + .32 || this.vy > 0) { this.air = true; this.vy -= 9.81 * dt; this.y += this.vy * dt; if (this.y <= gy) { this.g.sound.step?.(min(1, .3 - this.vy * .12), this.depth > .05); this.dip = cl(-this.vy * .045, 0, .32); this.y = gy; this.vy = 0; this.air = false; } }
    else this.y += (gy - this.y) * (1 - Math.exp(-dt * 16));
  }
  // light things get kicked along
  nudge(o) { const L = this.g.loose, sp = hypot(this.vx, this.vz); if (o.e && o.e.n === 'cone' && sp > .8 && !o.e.body) L.hit(o.e, this.vx * .7, this.vz * .7, .4); else if (o.body && !o.body.s.heavy && !o.body.s.big) { o.body.v.x += this.vx * .25; o.body.v.z += this.vz * .25; o.body.still = 0; } }
  // Space: over a fence, bale or barrier when one is in the way, otherwise a small jump.
  leap(mx, mz) {
    const fx = cos(this.yaw), fz = -sin(this.yaw); if (!this.item) for (const d of [.45, .7, .95]) { const x = this.x + fx * d, z = this.z + fz * d, o = this.solids(this.x, this.z).find(o => o.v === undefined && !o.low && o.top < 90 && o.top - this.y > .5 && o.top - this.y < 1.4 && (o.r ? hypot(x - o.x, z - o.z) < o.r + .08 : abs((x - o.x) * o.c - (z - o.z) * o.s) < o.a && abs((x - o.x) * o.s + (z - o.z) * o.c) < o.b + .08)); if (!o) continue;
      for (const far of [1.5, 1.9, 2.4]) { const X = this.x + fx * far, Z = this.z + fz * far, y = this.ground(X, Z); if (!this.free(X, Z, this.y)) continue; this.act = { kind: 'vault', t: 0, long: .62 + far * .16, from: [this.x, this.y, this.z], to: [X, y, Z], top: o.top, at: new V3(this.x + fx * (d + .06) + fz * .22, o.top, this.z + fz * (d + .06) - fx * .22) }; return; } break; }
    // hands on the edge of a bank or trench, and up
    if (!this.item) for (const d of [.5, .75, 1, 1.3]) { const X = this.x + fx * (d + .25), Z = this.z + fz * (d + .25), top = this.ground(X, Z), up = top - this.y; if (up < .5 || up > 1.75) continue; if (abs(this.ground(X + fx * .3, Z + fz * .3) - top) > .3 || this.water(X, Z) > .4) continue; const p = { x: X, z: Z }; this.y += up; this.clear(p, this.solids(X, Z)); this.y -= up; if (hypot(p.x - X, p.z - Z) > .05) continue; this.act = { kind: 'vault', climb: 1, t: 0, long: .6 + up * .5, from: [this.x, this.y, this.z], to: [X, top, Z], top, at: new V3(X - fx * .12, top + .03, Z - fz * .12) }; this.yaw = atan2(-fz, fx); return; }
    this.vy = 3.1; this.air = true; this.y += .02;
  }
  stop() { this.going = null; }

  /* ---- getting in and out */
  // The machine whose side is closest, if it is close enough to walk up to.
  nearest() { let best = 2.6, n = -1; this.g.fleet().forEach((v, i) => { if (v.unlocked === false ) return; const dx = this.x - v.x, dz = this.z - v.z, c = cos(v.yaw), s = sin(v.yaw), [a, b] = SIZE[i], d = hypot(max(0, abs(dx * c - dz * s) - a), max(0, abs(dx * s + dz * c) - b)); if (d < best) { best = d; n = i; } }); this.aside = best; return n; }
  enter(i) {
    const B = BOARD[i], v = this.g.fleet()[i]; if (this.act || abs(v.speed || 0) > .3) return; if (this.item) this.put();
    const door = this.world(i, B.at[0], 0, B.at[1]), y = this.ground(door.x, door.z); if (!this.free(door.x, door.z, v.y, i)) { this.g.toast('The door is blocked'); return; }
    // walk around the machine if it stands between here and the door
    const way = [], c = cos(v.yaw), s = sin(v.yaw), [a, b] = SIZE[i], L = (x, z) => [(x - v.x) * c - (z - v.z) * s, (x - v.x) * s + (z - v.z) * c], W = (u, w) => [v.x + u * c + w * s, v.z - u * s + w * c], me = L(this.x, this.z), to = L(door.x, door.z), A = a + .6, H = b + .6, side = q => q[1] < -b ? 0 : q[0] > a ? 1 : q[1] > b ? 2 : 3, corner = [[A, -H], [A, H], [-A, H], [-A, -H]]; let k = side(me); const end = side(to);
    if (k !== end) { const fwd = (k - end + 4) % 4, dir = fwd === 2 ? (me[0] - to[0] > 0 ? -1 : 1) * (k === 2 ? 1 : -1) : fwd < 2 ? -1 : 1; for (let n = 0; n < 4 && k !== end; n++) { way.push(W(...corner[dir < 0 ? (k + 3) % 4 : k])); k = (k + dir + 4) % 4; } }
    way.push([door.x, door.z]); this.going = { way, t: 0, i, then: () => { this.going = null; this.vx = this.vz = this.speed = 0; this.begin(i, 1, y); } };
  }
  leave() {
    const i = this.sitting, B = BOARD[i], v = this.g.fleet()[i]; if (this.act || i < 0) return false; if (abs(v.speed || 0) > .6 || v.moving > 1) { this.g.toast('Stop first, then get out'); return false; }
    const door = this.world(i, B.at[0], 0, B.at[1]); let spot = [door.x, door.z];
    if (!this.free(door.x, door.z, v.y, i)) { spot = null; for (let r = 2.6; r < 7 && !spot; r += .7) for (let a = 0; a < 6.28; a += .45) { const x = v.x + cos(v.yaw + PI / 2 + a) * r, z = v.z - sin(v.yaw + PI / 2 + a) * r; if (this.free(x, z, v.y)) { spot = [x, z]; break; } } if (!spot) { this.g.toast('No room to get out here'); return false; } }
    this.foot = true; this.begin(i, -1, this.ground(...spot), spot); return true;
  }
  begin(i, dir, y, spot) { const B = BOARD[i], long = .5 + B.rungs.length * .46 + 1.05; this.act = { kind: 'board', i, dir, t: dir > 0 ? 0 : long, long, y, spot, yaw: this.yaw }; this.air = false; this.vy = 0; if (dir > 0) this.g.boarding(i); else this.g.left(); }
  // Straight into a seat, for the Fleet menu, missions and saved games.
  sit(i) { this.act = this.going = null; if (this.item) this.put(); this.door(this.sitting, 0); this.sitting = i; this.foot = false; this.speed = this.moving = this.sink = 0; this.air = false; this.follow(i); }
  stand(x, z, yaw = this.yaw) { this.door(this.sitting, 0); this.act = this.going = null; this.sitting = -1; this.foot = true; Object.assign(this, { x, z, yaw, vx: 0, vz: 0, vy: 0, speed: 0, air: false, sink: 0, dip: 0 }); this.y = this.ground(x, z); }
  // Beside the door of a machine, or wherever there is room near it.
  standBy(i) { const v = this.g.fleet()[i], B = BOARD[i], d = this.world(i, B.at[0], 0, B.at[1] - .5); let s = [d.x, d.z]; if (!this.free(...s, v.y)) for (let r = 2.8, ok = 0; r < 9 && !ok; r += .8) for (let a = 0; a < 6.28; a += .5) { const x = v.x + cos(a) * r, z = v.z + sin(a) * r; if (this.free(x, z, v.y)) { s = [x, z]; ok = 1; break; } } this.stand(...s, this.heading(i) - PI / 2); }
  follow(i) { const v = this.g.fleet()[i]; this.x = v.x; this.z = v.z; this.y = v.y; this.yaw = v.yaw; }
  door(i, k) { if (i < 0 || !BOARD[i].door) return; const f = this.frame(i), d = f.getObjectByName('door_cab'); if (!d) return; d.userData.shut ??= d.rotation.y; d.rotation.y = d.userData.shut + BOARD[i].door * ease(k); }
  perform(dt) {
    const A = this.act; if (A.kind === 'vault') { A.t += dt; const k = A.t / A.long, [x, y, z] = A.from, [X, Y, Z] = A.to, e = mix(k, ease(k), .4); if (A.climb) { const f = ease((k - .35) / .65); this.x = mix(x, X, f); this.z = mix(z, Z, f); this.y = mix(y, Y, ease(k * 1.45)); } else { this.x = mix(x, X, e); this.z = mix(z, Z, e); this.y = mix(y, Y, ease(k)) + sin(PI * cl(k)) * max(.35, A.top - max(y, Y) - .12); } this.speed = 2.2; if (k >= 1) { this.act = null; this.y = Y; this.dip = .1; this.vx = cos(this.yaw) * 1.4; this.vz = -sin(this.yaw) * 1.4; this.g.sound.step?.(.6); } return; }
    if (A.kind === 'pick') { A.t += dt; const k = A.t / A.long; this.speed = 0; this.tDown = k < .5 ? ease(k * 2) : ease(2 - k * 2); if (k > .5 && !A.done) { A.done = 1; A.take(); } if (k >= 1) { this.act = null; this.tDown = 0; } return; }
    this.climb(dt);
  }
  // One pose for every moment of boarding. Getting out plays the same thing backwards, facing the machine as one should.
  climb(dt) {
    const A = this.act, B = BOARD[A.i], N = B.rungs.length, before = A.t; A.t = cl(A.t + dt * A.dir, 0, A.long); const t = A.t, W = (p, o) => this.world(A.i, ...p, o), hy = this.heading(A.i), face = hy - PI / 2;
    const step = cl((t - .5) / .46, 0, N), inK = cl((t - .5 - N * .46) / 1.05), g0 = W([B.at[0], 0, B.at[1]]).setY(A.y); if (A.spot && A.dir < 0) g0.set(A.spot[0], A.y, A.spot[1]);
    // the body: standing at the foot of the ladder, then on each rung, then into the seat
    const level = k => k < 0 ? g0.clone() : W([B.rungs[k][0], B.rungs[k][1], B.rungs[k][2] - .27]), j = min(N - 1, Math.floor(step)), P = N ? level(j - 1).lerp(level(j), ease((step - j - .3) / .7)) : g0.clone();
    const m = ease(inK), sit = N ? ease((inK - .1) / .75) : ease(inK / .5), H = P.clone().setY(P.y + HIP), S = W(B.seat); H.lerp(S, m); H.y += sin(PI * m) * (N ? .05 : -.16); this.wSit = sit;
    // the clips keep the hips above the origin at a height that depends on how far the person has sat down
    const low = mix(HIP, SEAT, sit), sq = this.frame(A.i).getWorldQuaternion(new Q4()).multiply(q1.setFromAxisAngle(UP, PI / 2)), first = A.dir > 0 ? mix(A.yaw, A.yaw + turn(A.yaw, face), ease(t / .4)) : face, stand = new Q4().setFromAxisAngle(UP, first + PI / 2);
    this.root.quaternion.slerpQuaternions(stand, sq, ease((inK - .15) / .8)); a1.set(0, low, 0).applyQuaternion(this.root.quaternion); this.root.position.copy(H).sub(a1); this.x = this.root.position.x; this.y = this.root.position.y; this.z = this.root.position.z; this.yaw = mix(first, first + turn(first, hy), ease(inK)); this.speed = 0;
    this.door(A.i, min(t / .5, (1 - inK) / .3)); this.weights(dt, 0); if (this.b) {
      this.animate(); if (N && step > 0) { this.b.spine.rotateZ(-.10 * (1 - m)); } this.root.updateMatrixWorld(true);
      const out = a1.set(cos(face), 0, -sin(face)).clone(), knee = out.clone().addScaledVector(UP, .25).lerp(new V3(cos(hy), .6, -sin(hy)), m).normalize();
      for (const f of [0, 1]) { // left foot takes the even rungs, right foot the odd ones
        const lat = f ? -.11 : .11, home = W([B.at[0], 0, B.at[1]]).sub(W([0, 0, 0])).add(g0).sub(W([B.at[0], 0, B.at[1]])).add(W([lat, 0, 0])).setY(A.y); let from = home, to = home, k = 0; for (let r = f; r < N; r += 2) { const at = W([B.rungs[r][0], B.rungs[r][1], B.rungs[r][2]]); if (step > r + .5) { from = to = at; k = 0; } else if (step > r) { from = to; to = at; k = (step - r) * 2; } else break; }
        const q = from.clone().lerp(to, ease(k)); q.y += sin(PI * cl(k)) * .10 + .10; const L = this.b.leg[f]; L[2].getWorldQuaternion(q4); const keep = q4.clone(); reach(...L, q, knee, 1 - ease((inK - (f ? .12 : 0)) / .5)); this.aim(L[2], keep);
      }
      for (const f of [0, 1]) { const arm = this.b.arm[f], g = W(B.grab[f ? 0 : 1]), wheel = W(B.hands[f ? 0 : 1]), on = ease((t - .05) / .35) * (1 - ease((inK - (f ? .05 : .22)) / .4)), pole = new V3(0, -1, 0).addScaledVector(out, -.4); if (N && inK <= 0) g.y = min(g.y, this.root.position.y + 1.62); if (on > .01) reach(...arm, g, pole, on * (N || f ? 1 : .8)); const w2 = ease((inK - .72) / .28); if (w2 > .01) reach(...arm, wheel, pole, w2); }
    }
    for (let k = 0; k <= N; k++) { const at = .5 + k * .46; if (before < at !== t < at) this.g.sound.hit(.10, 160 + k * 25); } if (A.dir > 0 && before < .02 || A.dir > 0 && t >= A.long) this.g.sound.hit(.22, 95);
    if (A.dir > 0 && t >= A.long) { this.act = null; this.sitting = A.i; this.foot = false; this.g.seated(A.i); } else if (A.dir < 0 && t <= 0) { this.act = null; this.sitting = -1; this.x = g0.x; this.z = g0.z; this.y = A.y; this.yaw = face; this.vx = this.vz = 0; this.wSit = 0; this.root.updateMatrixWorld(true); }
  }
  // In the driver's seat: moves with the machine, hands on the controls.
  ride(dt, inp) {
    const i = this.sitting, B = BOARD[i]; if (i < 0) return; this.follow(i); this.speed = 0; if (!this.b || !this.root.visible) return; const F = this.frame(i); F.updateWorldMatrix(true, false); this.root.quaternion.copy(F.getWorldQuaternion(q1)).multiply(q2.setFromAxisAngle(UP, PI / 2)); a1.set(0, SEAT, 0).applyQuaternion(this.root.quaternion); this.root.position.copy(this.world(i, ...B.seat)).sub(a1);
    this.wSit = 1; this.weights(dt, 0); this.animate(); const look = this.looking = mix(this.looking || 0, (i ? inp.t : inp.swing) || 0, min(1, dt * 4)); this.b.neck.rotateX(-look * .35); this.root.updateMatrixWorld(true);
    const s = this.wheel = mix(this.wheel || 0, i ? inp.t : 0, min(1, dt * 5)); for (const f of [0, 1]) { const h = B.hands[f ? 0 : 1], c = [...h]; if (i === 0) { c[0] += (f ? -inp.boom : inp.stick) * .06; c[2] += (f ? -inp.bucket : inp.swing) * .06; } else if (i !== 2) { const d = f ? 1 : -1; c[1] += d * -s * .11; c[2] -= d * abs(s) * .05; } else c[0] += (f ? inp.lift : inp.f) * .06; reach(...this.b.arm[f], this.world(i, ...c), a6.set(0, -1, 0).clone(), 1); }
  }

  /* ---- hands */
  // What could be picked up from where the person stands.
  within() {
    if (this.item) return null; let best = 1.25, hit = null; const x = this.x + cos(this.yaw) * .35, z = this.z - sin(this.yaw) * .35, look = (e, px, py, pz) => { const n = e.n || e.kind?.name; if (!(n === 'cone' || n === 'find' || n === 'square-straw-bale') || e.body?.held || e.body?.hand) return; const d = hypot(px - x, pz - z); if (d < best && abs(py - this.y) < 1.4) { best = d; hit = e; } };
    const L = this.g.loose; L.each(x, z, 2, e => look(e, e.o.x, e.prop ? e.o.o.position.y : e.o.y ?? this.y, e.o.z)); for (const b of L.bodies) if (b.e) look(b.e, b.p.x, b.p.y, b.p.z); return hit && (this.g.free() || hit.prop) ? hit : null;
  }
  pick(e) {
    if (this.act || this.item || this.air) return; const px = e.body?.p.x ?? e.o.x, pz = e.body?.p.z ?? e.o.z; this.yaw = atan2(-(pz - this.z), px - this.x); this.vx = this.vz = 0;
    this.act = { kind: 'pick', t: 0, long: 1.5, e, take: () => { const b = this.g.loose.wake(e); if (!b) return; b.hand = true; b.held = null; b.bed = false; b.v.set(0, 0, 0); b.w.set(0, 0, 0); const wide = b.half[2] > b.half[0] ? PI / 2 : 0; this.item = { e, b, k: 0, from: b.p.clone(), q0: b.q.clone(), wide, half: wide ? b.half[2] : b.half[0], deep: wide ? b.half[0] : b.half[2] }; this.g.sound.hit(.12, 140); } };
  }
  // Sets it down in front, tosses it with a push, or lifts it over the side of the truck.
  put(how) {
    const I = this.item; if (!I) return; const b = I.b, T = this.g.M && this.g.fleet()[1]; this.item = null; b.hand = false; b.still = 0; b.age = 0; b.w.set(0, 0, 0);
    if (how === 'truck') { b.p.copy(T.root.localToWorld(a1.set(-1.6, 2.6, 0))); b.v.set(0, -.5, 0); b.bed = true; } else { const s = how === 'throw' ? 3.2 : .7; b.v.set(this.vx + cos(this.yaw) * s, how === 'throw' ? 2.4 : 0, this.vz - sin(this.yaw) * s); }
    this.g.sound.hit(.14, 110);
  }
  byTruck() { const T = this.g.fleet()[1], dx = this.x - T.x, dz = this.z - T.z, u = dx * cos(T.yaw) - dz * sin(T.yaw), w = dx * sin(T.yaw) + dz * cos(T.yaw); return u < 1.6 && u > -4.6 && abs(w) < 2.9; }
  carry(dt) {
    const I = this.item; if (!I) return; if (!this.g.loose.bodies.includes(I.b)) { this.item = null; return; } /* sold or cleared away */ I.k = min(1, I.k + dt * 2.2); const b = I.b, f = .30 + I.deep, h = .98 - this.tDown * .55 + (this.b ? 0 : 0); a1.set(this.x + cos(this.yaw) * f, this.y + this.sink + h, this.z - sin(this.yaw) * f); q1.setFromAxisAngle(UP, this.yaw - PI / 2 + I.wide); b.p.copy(I.from).lerp(a1, ease(I.k)); b.q.slerpQuaternions(I.q0, q1, ease(I.k)); b.v.set(this.vx, 0, this.vz); b.still = 0; b.bed = false; if (this.g.loose.h) this.g.loose.pose(b);
  }

  /* ---- animation */
  weights(dt, s) {
    if (!this.a) return; const k = 1 - Math.exp(-dt * 9), run = cl((s - 1.75) / 1.1), go = cl(s / .7), to = (n, v) => { this[n] += (v - this[n]) * k; }; to('wRun', go * run); to('wWalk', go * (1 - run)); this.rest = s < .1 && this.foot ? this.rest + dt : 0; const t = this.rest % 16; to('wLook', this.rest > 9 && t > 9 && t < 13.2 && !this.item ? 1 : 0);
    const down = this.tDown > .001 ? 1 : 0, A = this.a, up = (1 - this.wSit) * (1 - down), still = max(0, 1 - this.wRun - this.wWalk); A.sit.setEffectiveWeight(this.wSit); A.crouch.setEffectiveWeight(down * (1 - this.wSit)); A.walk.setEffectiveWeight(this.wWalk * up); A.run.setEffectiveWeight(this.wRun * up); A.idle.setEffectiveWeight(still * (1 - this.wLook) * up); A.look.setEffectiveWeight(still * this.wLook * up);
    const g = this.wRun / max(.001, this.wRun + this.wWalk), was = this.phase; this.phase = (this.phase + dt * s / mix(WALK_STEP, RUN_STEP, g)) % 1; for (const n of ['walk', 'run']) A[n].time = (this.phase + this.land[n]) % 1 * A[n].getClip().duration;
    if (s > .3 && !this.air && this.foot) for (const p of [.03, .53]) if (was < p && this.phase >= p || was > this.phase && (was < p || this.phase >= p)) { this.g.sound.step?.(cl(.12 + s * .07), this.depth > .05); this.g.print?.(p < .5 ? 0 : 1); }
    const wave = (n, sp = 1) => { const d = A[n].getClip().duration, x = this.clock * sp % (2 * d); A[n].time = min(d - .001, x < d ? x : 2 * d - x); }; wave('idle'); wave('sit', .8); A.look.time = min(A.look.getClip().duration - .01, max(0, t - 9)); A.crouch.time = 1.0 + this.tDown * 1.75;
  }
  pose(dt) {
    const V = this.act?.kind === 'vault', s = V ? 0 : this.speed; this.wSit = max(0, this.wSit - dt * 4); this.dip = max(0, (this.dip || 0) - dt * .9); this.weights(dt, this.air ? 0 : s); if (!this.b) { this.root.position.set(this.x, this.y, this.z); return; }
    if (this.air || V) { this.a.run.setEffectiveWeight(.75); this.a.idle.setEffectiveWeight(.25); this.a.run.time = .12 * this.a.run.getClip().duration; }
    this.root.quaternion.setFromAxisAngle(UP, this.yaw + PI / 2); this.root.position.set(this.x, this.y - this.dip, this.z); this.animate(); if (s > 2.4 && !this.air) this.b.spine.rotateZ(-.06); this.root.updateMatrixWorld(true);
    const fx = cos(this.yaw), fz = -sin(this.yaw), ahead = new V3(fx, .1, fz);
    // Feet meet the ground where it really is; the hips come down as far as the lower foot needs.
    if (!this.air && !V) {
      const L = this.b.leg, off = [0, 1].map(f => { L[f][2].getWorldPosition(a1); const g = max(this.ground(a1.x, a1.z), this.y - .5); return cl(g - this.y, -.42, .42); }), want = min(0, ...off); this.sink += (want - this.sink) * (1 - Math.exp(-dt * 12)); this.root.position.y += this.sink; this.root.updateMatrixWorld(true);
      for (const f of [0, 1]) { const y = off[f] - this.sink + this.dip; if (abs(y) < .006) continue; L[f][2].getWorldPosition(a1); const q = a1.clone(); q.y += y; const keep = L[f][2].getWorldQuaternion(new Q4()); const e = .12, hx = this.ground(q.x + e, q.z) - this.ground(q.x - e, q.z), hz = this.ground(q.x, q.z + e) - this.ground(q.x, q.z - e); const lift = cl((q.y - y - this.y - .10) / .12); keep.premultiply(q3.setFromUnitVectors(UP, a2.set(-cl(hx, -.2, .2), 2 * e, -cl(hz, -.2, .2)).normalize()).slerp(new Q4(), lift)); reach(...L[f], q, ahead); this.aim(L[f][2], keep); }
    } else this.sink = 0;
    if (V) { const k = this.act.t / this.act.long; for (const f of [0, 1]) { const q = a1.set(this.x - fx * (.16 - f * .3) + fz * (f ? .1 : -.1), this.y + mix(.12, .52, sin(PI * cl(k))), this.z - fz * (.16 - f * .3) - fx * (f ? .1 : -.1)).clone(); reach(...this.b.leg[f], q, ahead, sin(PI * cl(k))); } if (this.act.climb) for (const f of [0, 1]) reach(...this.b.arm[f], this.act.at.clone().add(a1.set(fz * (f ? -.24 : .24), 0, -fx * (f ? -.24 : .24))), new V3(-fx, .2, -fz), ease(k * 5) * (1 - ease((k - .7) / .25))); else reach(...this.b.arm[0], this.act.at, new V3(-fx, .3, -fz), sin(PI * cl(k * 1.25))); }
    const I = this.item, P = this.act?.kind === 'pick' ? this.act.e : null; if (I || P) { const p = I ? I.b.p : P.body?.p || a1.set(P.o.x, this.ground(P.o.x, P.o.z) + .15, P.o.z).clone(), w = I ? 1 : ease(this.tDown * 1.5 - .3), half = I ? min(.34, I.half) : .16; for (const f of [0, 1]) { const d = f ? 1 : -1; reach(...this.b.arm[f], new V3(p.x - fz * d * half - fx * .06, p.y + .01, p.z + fx * d * half - fz * .06), new V3(-fx * .3 - fz * d * .7, -1, -fz * .3 + fx * d * .7), w); } }
  }
  // The mixer only writes a bone when its clip value changes, so last frame's reaching has to be undone first.
  animate() { const L = this.bent ||= [...this.b.leg.flat(), ...this.b.arm.flat(), this.b.spine, this.b.neck].map(b => [b, b.quaternion.clone()]); if (this.posed) for (const [b, q] of L) b.quaternion.copy(q); this.mixer.update(0); for (const [b, q] of L) q.copy(b.quaternion); this.posed = true; }
  aim(bone, q) { bone.parent.getWorldQuaternion(q3).invert(); bone.quaternion.copy(q3).multiply(q); bone.updateWorldMatrix(false, true); }
  // hides the head when the camera looks out of the eyes
  own(on) { if (this.b && this.eyes !== on) { this.eyes = on; this.b.head.scale.setScalar(on ? .001 : 1); } }
}
