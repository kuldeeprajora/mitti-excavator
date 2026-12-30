// Lorries that work: a mobile crane whose hook swings on a real rope, and a concrete mixer. Missions bring them along.
import * as THREE from 'three';
import { BOUND, lines } from './land.js';
import { blocked } from './fleet.js';
import { glb } from './places.js';
const { cos, sin, abs, min, max, hypot, atan2, PI } = Math, V3 = THREE.Vector3, UP = new V3(0, 1, 0), cl = (x, a, b) => x < a ? a : x > b ? b : x;
const metal = (c, r = .5, m = .6) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
// A smooth rod that is stretched between two points every frame.
export const rod = (r, mat) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 20).translate(0, .5, 0), mat); o.castShadow = true; o.frustumCulled = false; return o; }; const d0 = new V3(); export const span = (o, a, b) => { o.position.copy(a); d0.copy(b).sub(a); const l = d0.length() || 1e-3; o.scale.set(1, l, 1); o.quaternion.setFromUnitVectors(UP, d0.multiplyScalar(1 / l)); };

class Lorry {
  constructor(scene, ground, o) {
    Object.assign(this, { ground, spec: o, unlocked: false, limits: { reach: o.front + .1, half: .85, climb: .5, drop: .8, pitch: .4 }, eye: new V3(...o.eye) }); this.root = new THREE.Group(); this.root.rotation.order = 'YZX'; this.root.visible = false; scene.add(this.root); this.wheels = []; this.reset({ x: 0, z: 0 });
  }
  reset(p) { Object.assign(this, { yaw: 0, ...p, speed: 0, steer: 0, pitch: 0, roll: 0, moving: 0, spin: 0, phase: [0, 0], rpm: 700, strain: 0, hyd: 0, digging: 0, spilling: 0, load: 0, depth: 0, stuck: false, fuel: 1, last: null }); this.y = this.ground.h(this.x, this.z); this.tip = [this.x, this.y, this.z]; }
  at(f, l = 0) { return [this.x + cos(this.yaw) * f + sin(this.yaw) * l, this.z - sin(this.yaw) * f + cos(this.yaw) * l]; }
  obst(x, y, z) { if (!this.unlocked) return -9; const dx = x - this.x, dz = z - this.z, u = dx * cos(this.yaw) - dz * sin(this.yaw); return u < this.spec.front && u > -this.spec.back && abs(dx * sin(this.yaw) + dz * cos(this.yaw)) < 1.3 ? this.y + this.spec.top - y : -9; }
  inside(on) { if (on === this.seated) return; this.seated = on; this.root.traverse(o => { if (o.isMesh && (o.material.transparent || o.material.name === 'pane')) o.visible = !on; }); }
  roll4(dt, f, t) {
    const S = this.spec, h = (a, l) => this.ground.h(...this.at(a, l)), tar = lines(this.x, this.z).pavedAt < 0; this.depth = this.ground.h(this.x, this.z, 3);
    const want = f * (f > 0 ? tar ? 11 : 6.5 : 3.2), brake = want * this.speed < -.05; this.speed += cl(want - this.speed, -(brake ? 5 : f ? 1.7 : 2.2) * dt, (brake ? 5 : f ? 1.7 : 2.2) * dt); this.steer += cl(t * .62 / (1 + abs(this.speed) * .09) - this.steer, -1.3 * dt, 1.3 * dt);
    const st = this.speed * dt, nx = this.x + cos(this.yaw) * st, nz = this.z - sin(this.yaw) * st; this.stuck = max(abs(nx), abs(nz)) > BOUND || this.ground.h(nx, nz, 3) > .8 || abs(st) > 1e-5 && blocked(this, nx, nz, Math.sign(st), this.limits) || abs(st) > 1e-5 && this.bump?.(nx, nz, this.x, this.z);
    if (this.stuck) { this.speed *= -.08; if (!f) this.stuck = false; } else { this.x = nx; this.z = nz; this.yaw -= st / (S.fa - S.ra) * Math.tan(this.steer); }
    const fl = h(S.fa, -1), fr = h(S.fa, 1), bl = h(S.ra, -1), br = h(S.ra, 1), k = this.last ? 1 - Math.exp(-dt * 9) : 1; this.last = 1; this.y += ((fl + fr + bl + br) / 4 + (this.jack || 0) - this.y) * k; this.pitch += (Math.atan((fl + fr - bl - br) / 2 / (S.fa - S.ra)) - this.pitch) * k; this.roll += (Math.atan((fl + bl - fr - br) / 4) - this.steer * this.speed * .005 - this.roll) * k;
    this.root.position.set(this.x, this.y, this.z); this.root.rotation.set(this.roll, this.yaw, this.pitch, 'YZX'); this.spin -= st / S.r; this.moving = abs(this.speed); this.phase[0] += st; this.strain = abs(f) * .6; this.rpm = 750 + 800 * this.strain + (abs(this.speed) % 4) * 130;
  }
}

const SLEW = -1.5, RING = 1.46, FOOT = [-1.05, 1.42], SEC = 7.6;
export class Crane extends Lorry {
  constructor(scene, ground) {
    super(scene, ground, { front: 5.2, back: 5.1, top: 2.5, fa: 3.42, ra: -3.2, r: .56, eye: [4.35, 1.95, -.55] }); this.scene = scene; this.hold = new THREE.Group(); scene.add(this.hold); this.hold.visible = false;
    this.p = new V3(); this.v = new V3(); this.head = new V3(); this.h0 = new V3(); this.held = null; this.ball = false; this.seat = new THREE.Group(); this.lookYaw = 0;
  }
  dress(P) {
    const part = n => { const o = P[n].clone(); o.position.set(0, 0, 0); return o; }; this.root.add(part('ccar')); for (const x of [3.42, -2.52, -3.9]) for (const s of [-1, 1]) { const g = new THREE.Group(), w = part('cwheel'); if (s < 0) w.rotation.y = PI; g.add(w); g.position.set(x, .56, s * 1.02); this.root.add(g); this.wheels.push({ g, w, s, front: x > 0 }); }
    this.legs = [-4.6, 2.2].flatMap(x => [-1, 1].map(s => { const g = new THREE.Group(), l = part('cleg'), f = part('cfoot'), pole = rod(.055, metal(0xb9bcc0, .25, 1)); g.position.set(x, .9, 0); g.rotation.y = s < 0 ? PI : 0; g.add(l, f, pole); this.root.add(g); return { g, l, f, pole, x, s }; }));
    this.up = new THREE.Group(); this.up.position.set(SLEW, RING, 0); this.root.add(this.up); this.up.add(part('cup'), this.seat); this.boomG = new THREE.Group(); this.boomG.position.set(...FOOT, 0); this.up.add(this.boomG); this.b = ['cb1', 'cb2', 'cb3'].map(n => { const o = part(n); this.boomG.add(o); return o; }); this.ram = [rod(.13, metal(0x23262a, .5, .5)), rod(.085, metal(0xc4c8cc, .18, 1))]; this.up.add(...this.ram);
    this.hookM = part('chook'); this.ballM = part('cball'); this.hold.add(this.hookM, this.ballM); const steel = metal(0x2b2c2e, .6, .7); this.rope = [rod(.014, steel), rod(.014, steel)]; this.sling = [rod(.012, steel), rod(.012, steel)]; this.hold.add(...this.rope, ...this.sling); this.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); this.ready = true; this.pose(0);
  }
  reset(p) { super.reset(p); Object.assign(this, { swing: 0, luff: .06, ext: 0, line: 1.6, w: { swing: 0, luff: 0, ext: 0, line: 0 }, out: 0, jack: 0, held: null, set: false }); if (this.v) this.v.set(0, 0, 0); }
  show(on) { this.unlocked = on; this.root.visible = this.hold.visible = on; }
  get heading() { return this.yaw + this.swing; }
  get radius() { return hypot(this.head.x - this.h0.x, this.head.z - this.h0.z); }
  update(dt, inp, drive, manned = true) {
    if (!this.unlocked || !this.ready) return; const W = this.w, go = drive && this.out < .02; this.roll4(dt, go ? inp.f : 0, go ? inp.t : 0);
    // legs go down before the boom moves and come up before driving
    const still = abs(this.speed) < .05, needs = !drive || hypot(this.swing, 0) > .02 && this.held; this.out = cl(this.out + (!manned ? 0 : needs && still ? 1 : drive ? -1 : 0) * dt / 1.8, 0, 1); this.jack = .07 * this.out; const on = !drive && this.out > .95;
    // the longer the reach, the lighter the load it may carry
    const tons = this.held?.m || (this.ball ? 1.8 : .2), over = tons * this.radius > 82, tgt = { swing: on ? -inp.swing * .42 : 0, luff: on ? inp.boom * .17 : 0, ext: on ? inp.stick * 1.7 : 0, line: on ? inp.bucket * 1.7 : 0 }; if (over) { tgt.luff = max(0, tgt.luff); tgt.ext = min(0, tgt.ext); } this.over = over && on && (inp.boom < 0 || inp.stick > 0);
    const acc = { swing: .5, luff: .35, ext: 3, line: 4 }; let pw = 0; for (const k in W) { W[k] += cl(tgt[k] - W[k], -acc[k] * dt, acc[k] * dt); pw += abs(W[k]); } this.swing += W.swing * dt; const keep = (k, a, b) => { const n = this[k] + W[k] * dt, c = cl(n, a, b); if (c !== n) W[k] = 0; this[k] = c; }; keep('luff', .02, 1.36); keep('ext', 0, 11); keep('line', .7, 24);
    if (drive && still && this.out > 0 || go) { this.swing = atan2(sin(this.swing), cos(this.swing)); if (!this.held) { this.swing += cl(-this.swing, -.5 * dt, .5 * dt); this.luff += cl(.06 - this.luff, -.2 * dt, .2 * dt); this.ext += cl(-this.ext, -2 * dt, 2 * dt); this.line += cl(1.2 - this.line, -2 * dt, 2 * dt); } }
    this.hyd = min(1, pw); this.strain = max(this.strain, .1 + this.hyd * .5); this.rpm = max(this.rpm, 800 + this.hyd * 700); this.pose(dt); this.hang(dt);
  }
  pose(dt) {
    for (const { g, w, s, front } of this.wheels) { g.rotation.y = front ? -this.steer : 0; w.rotation.z = this.spin * (s < 0 ? -1 : 1); } this.up.rotation.y = this.swing; this.boomG.rotation.z = this.luff; const e1 = min(5.6, this.ext * .51), e2 = this.ext - e1; this.b[1].position.x = SEC + e1; this.b[2].position.x = SEC + e1 + e2;
    const a = new V3(.35, .35, 0), r = 3.1, b = new V3(FOOT[0] + cos(this.luff) * r + sin(this.luff) * .5, FOOT[1] + sin(this.luff) * r - cos(this.luff) * .5, 0), m = a.clone().lerp(b, .55); span(this.ram[0], a, m); span(this.ram[1], m, b);
    this.root.updateMatrixWorld(true); this.h0.set(0, 0, 0).applyMatrix4(this.up.matrixWorld); this.head.set(.53, -.16, 0).applyMatrix4(this.b[2].matrixWorld);
    for (const L of this.legs || []) { const o = this.out, z = .15 + min(1, o * 1.8) * 1.35; L.l.position.z = z; const foot = new V3(0, 0, z + 1.0); L.g.localToWorld(foot); const gy = this.ground.h(foot.x, foot.z), down = cl((o - .5) * 2, 0, 1), y = -.18 - down * max(.1, foot.y - gy - .2); L.f.position.set(0, y, z + 1); span(L.pole, new V3(0, .1, z + 1), new V3(0, y, z + 1)); }
  }
  // Rope and pendulum. The rope can only pull; what hangs on it swings, bumps on the ground and drags along it.
  hang(dt) {
    const p = this.p, v = this.v, H = this.head; if (!this.set) { this.set = true; p.copy(H).y -= this.line; v.set(0, 0, 0); this.was = H.clone(); } if (!(dt > 0)) return; const n = max(1, Math.ceil(dt / .006)), h = dt / n, drop = this.held ? 2 + this.held.tall : this.ball ? 1.86 : .6, tip = new V3(), old = new V3();
    for (let i = 1; i <= n; i++) { tip.lerpVectors(this.was, H, i / n); old.copy(p); v.y -= 9.81 * h; v.multiplyScalar(Math.exp(-h * (this.ball ? .10 : this.held ? .42 : .30))); p.addScaledVector(v, h); d0.copy(p).sub(tip); const l = d0.length(); if (l > this.line) p.copy(tip).addScaledVector(d0, this.line / l); const g = (this.deck ? this.deck(p.x, p.z) : this.ground.h(p.x, p.z)) + drop; let rest = false; if (p.y < g) { p.y = g; rest = true; } v.copy(p).sub(old).multiplyScalar(1 / h); if (rest) { v.x *= .9; v.z *= .9; } if (v.length() > 14) v.setLength(14); this.slack = l < this.line - .02; }
    this.was.copy(H); if (!this.slack && !this.ball) { const e = .16 * dt; v.x -= (p.x - H.x) * e; v.z -= (p.z - H.z) * e; }
    this.tip = [p.x, p.y - (this.ball ? 1.28 : .5), p.z]; const lean = d0.copy(H).sub(p).normalize().clone(); if (lean.y < .3) lean.set(0, 1, 0); this.lookYaw = this.heading; const q = new THREE.Quaternion().setFromUnitVectors(UP, lean).multiply(new THREE.Quaternion().setFromAxisAngle(UP, this.heading));
    this.hookM.visible = !this.ball; this.ballM.visible = this.ball; this.hookM.position.copy(p); this.ballM.position.copy(p); this.hookM.quaternion.copy(q); this.ballM.quaternion.copy(q); const off = new V3(0, 0, .07).applyAxisAngle(UP, this.heading); span(this.rope[0], p.clone().add(off), H.clone().add(off)); span(this.rope[1], p.clone().sub(off), H.clone().sub(off));
    const L = this.held; this.sling[0].visible = this.sling[1].visible = !!L; if (L) { L.yaw += atan2(sin(this.aim(L) - L.yaw), cos(this.aim(L) - L.yaw)) * (1 - Math.exp(-dt * 1.6)); L.o.quaternion.setFromUnitVectors(UP, lean).multiply(new THREE.Quaternion().setFromAxisAngle(UP, L.yaw)); L.o.position.copy(p).addScaledVector(lean, -2.0); if (L.off) { L.o.position.add(L.off); L.off.multiplyScalar(Math.exp(-dt * 2.5)); } const k = p.clone().addScaledVector(lean, -.5); for (const s of [0, 1]) span(this.sling[s], k, new V3((s ? 1 : -1) * L.half, 0, 0).applyQuaternion(L.o.quaternion).add(L.o.position)); }
  }
  aim(L) { return L.want ?? this.heading + (L.turn || 0); }
  take(part) { this.held = part; part.turn = part.yaw - this.heading; part.want = null; }
  drop() { const L = this.held; this.held = null; return L; }
}

export class Mixer extends Lorry {
  constructor(scene, ground, renderer, detail) {
    super(scene, ground, { front: 4.9, back: 4.7, top: 3.6, fa: 3.7, ra: -2.2, r: .51, eye: [3.75, 2.36, -.5] }); this.full = 8.4; this.left = this.full; this.flow = 0; this.floor0 = (x, z) => ground.h(x, z); this.floor = this.floor0; this.want = () => glb(renderer, 'cement-mixer-truck-' + (detail ? 0 : 1));
  }
  // the model is only fetched when a mission needs it
  dress() {
    return this.busy ||= this.want().then(g => { const m = g.scene; m.rotation.y = PI / 2; m.traverse(o => { if (!o.isMesh) return; const q = o.material; if (q.transmission || q.name === 'glass') { q.transmission = 0; q.transparent = true; q.opacity = .4; q.color.setRGB(.04, .06, .07); o.layers.set(1); o.renderOrder = 6; } else o.castShadow = true; o.receiveShadow = true; }); this.root.add(m); const N = n => m.getObjectByName(n); if (N('door_L')) N('door_L').name = 'door_cab'; this.drum = N('drum'); this.chute = N('chute'); this.wheels = ['FL', 'FR', 'ML', 'MR', 'RL', 'RR'].map(n => ({ w: N('wheel_' + n), front: n[0] === 'F' })); this.drumQ = this.drum.quaternion.clone(); this.chuteQ = this.chute.quaternion.clone();
      const mat = metal(0x8d8c88, .55, 0); this.stream = new THREE.Mesh(new THREE.BufferGeometry(), mat); this.stream.castShadow = true; this.stream.frustumCulled = false; this.stream.visible = false; this.root.parent.add(this.stream); });
  }
  reset(p) { super.reset(p); this.left = this.full ?? 8.4; this.flow = this.turn = this.fold = 0; }
  show(on) { this.unlocked = on; this.root.visible = on; if (!on && this.stream) this.stream.visible = false; if (on) this.dress().catch(e => console.warn('mixer', e)); }
  // where the end of the chute is
  get mouth() { const [x, z] = this.at(-4.35); return [x, this.y + 1.72 - 4.35 * sin(this.pitch), z]; }
  update(dt, inp, room = 1) {
    if (!this.unlocked) return; this.roll4(dt, inp.f, inp.t); const m = this.mouth; this.tip = [m[0], m[1] - 1, m[2]]; const open = inp.lift > .1 && this.left > 0 && room > 0 && abs(this.speed) < .6; this.flow += ((open ? .24 * inp.lift : 0) - this.flow) * min(1, dt * 3); if (this.flow < .004) this.flow = 0; const q = min(this.left, this.flow * dt); this.left -= q; this.poured = q; this.hyd = this.flow * 2; if (this.flow) { this.strain = max(this.strain, .45); this.rpm = max(this.rpm, 1250); }
    if (!this.drum) return; this.turn += dt * (this.flow ? 2.4 : .5); this.drum.quaternion.copy(this.drumQ).multiply(d1.setFromAxisAngle(ZX, this.flow ? -this.turn : this.turn)); for (const { w, front } of this.wheels) { w.rotation.order = 'YXZ'; w.rotation.y = front ? -this.steer : 0; w.rotation.x = -this.spin; }
    this.stream.visible = this.flow > .01; if (this.stream.visible) this.fall(m);
  }
  // Concrete leaves the chute as one thick rope that bends down and thins out as it speeds up.
  fall([x, y, z]) {
    const g = this.stream.geometry, N = 14, K = 16, dir = this.yaw + PI, a = .105 * Math.sqrt(this.flow / .24), t = performance.now() * .001; let P = g.attributes.position; if (!P) { g.setAttribute('position', P = new THREE.BufferAttribute(new Float32Array((N + 1) * (K + 1) * 3), 3)); const I = []; for (let j = 0; j < N; j++) for (let i = 0; i < K; i++) { const q = j * (K + 1) + i; I.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } g.setIndex(I); }
    const h = max(.1, y - this.floor(x, z)), T = Math.sqrt(2 * h / 9.81); for (let j = 0; j <= N; j++) { const s = j / N * T, X = x + cos(dir) * .55 * s, Z = z - sin(dir) * .55 * s, Y = y - 4.9 * s * s, r = a / Math.sqrt(1 + s * 2.6) * (j === N ? 1.5 : 1); for (let i = 0; i <= K; i++) { const q = i / K * 2 * PI, k = r * (1 + .16 * sin(q * 3 + t * 21 - j * 1.7) + .08 * sin(q * 5 - t * 33 + j)); P.setXYZ(j * (K + 1) + i, X + cos(q) * k, Y, Z + sin(q) * k); } } P.needsUpdate = true; g.computeVertexNormals();
  }
}
const d1 = new THREE.Quaternion(), ZX = new V3(0, 0, 1);
