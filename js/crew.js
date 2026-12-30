// The hired hand. He waits by the truck; for a few Pana he shovels it full or drives the load where the job wants it.
import * as THREE from 'three';
import { Human, reach } from './human.js';
import { ROADS } from './land.js';
import { ORG, HALF } from './terrain.js';
const { abs, min, max, hypot, cos, sin, atan2, PI, random } = Math, V3 = THREE.Vector3, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, ease = x => (x = cl(x)) * x * (3 - 2 * x), turn = (a, b) => atan2(sin(b - a), cos(b - a)), mix = (a, b, k) => a + (b - a) * k;
export const PAY = { load: 25, drive: 15 }, HEAP = 3; // Pana; m³ shovelled for one payment
const Z = () => ({ swing: 0, boom: 0, stick: 0, bucket: 0, track: [0, 0], f: 0, t: 0, lift: 0 }), SIDE = 3.05, OUT = 1.25;

/* ---- the way along the roads: every bend is a node, road ends are tied to the road they meet */
let nodes = null;
function net() { if (nodes) return nodes; nodes = []; const link = (a, b) => { const d = hypot(a.x - b.x, a.z - b.z); a.to.push([b, d]); b.to.push([a, d]); }; const lists = ROADS.map(r => { const l = r.line.map(([x, z]) => ({ x, z, to: [], half: r.half, r })); l.forEach((n, i) => { nodes.push(n); if (i) link(l[i - 1], n); }); return l; }); lists.forEach((l, i) => { for (const e of [l[0], l.at(-1)]) { let b = 14, n = null; lists.forEach((o, j) => { if (i !== j) for (const q of o) { const d = hypot(q.x - e.x, q.z - e.z); if (d < b) { b = d; n = q; } } }); if (n) link(e, n); } }); return nodes; }
export function route(a, b) {
  const N = net(), close = p => N.reduce((m, n) => hypot(n.x - p[0], n.z - p[1]) < hypot(m.x - p[0], m.z - p[1]) ? n : m), s = close(a), e = close(b); if (hypot(a[0] - b[0], a[1] - b[1]) < 45) return [b];
  const D = new Map([[s, 0]]), from = new Map(), open = new Set([s]), done = new Set(); while (open.size) { let c = null; for (const n of open) if (!c || D.get(n) < D.get(c)) c = n; open.delete(c); if (c === e) break; done.add(c); for (const [n, d] of c.to) { if (done.has(n)) continue; const v = D.get(c) + d; if (v < (D.get(n) ?? 1e9)) { D.set(n, v); from.set(n, c); open.add(n); } } }
  if (s !== e && !from.has(e)) return [b]; const p = []; for (let n = e; n; n = from.get(n)) p.push(n); p.reverse(); // keep to the left
  const o = p.map((n, i) => { const q = p[min(p.length - 1, i + 1)], r = p[max(0, i - 1)], dx = q.x - r.x, dz = q.z - r.z, l = hypot(dx, dz) || 1, k = n.r.paved ? 1.6 : .6; return [n.x + dz / l * k, n.z - dx / l * k]; }); o.push(b); return o;
}

// Off the road he plans like a driver: arcs the wheels can follow, forwards and in reverse, with room all round.
// from [x, z, yaw]; clear(x, z): metres to the nearest solid thing; there(x, z, yaw): arrived. Returns [[x, z, dir], ...].
const SPAN = [-2.4, -.8, .9, 2.7], ROOM = 1.62, LOCK = .46;
export function shunt(from, goal, clear, there, limit = 9000) {
  const N = 24, key = (x, z, y) => (Math.round(x / .8) + 2000) * 4096 * N + (Math.round(z / .8) + 2000) * N + ((Math.round(y / (2 * PI) * N) % N) + N) % N, room = (x, z, y, r) => { const c = cos(y), s = sin(y); let m = 9; for (const d of SPAN) m = min(m, clear(x + c * d, z - s * d)); return m; };
  const heap = [], best = new Map(), put = n => { n.f = n.g + 1.15 * hypot(n.x - goal[0], n.z - goal[1]); let i = heap.push(n) - 1; while (i) { const q = i - 1 >> 1; if (heap[q].f <= n.f) break; heap[i] = heap[q]; i = q; } heap[i] = n; }, pop = () => { const o = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].f < heap[c].f) c++; if (heap[c].f >= v.f) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return o; };
  put({ r: room(...from), x: from[0], z: from[1], y: from[2], g: 0, d: 0, st: 0, up: null }); let n = 0, near = null, nd = 1e9;
  while (heap.length && n++ < limit) {
    const c = pop(); if (c.up && there(c.x, c.z, c.y)) { near = c; nd = 0; break; } const h = hypot(c.x - goal[0], c.z - goal[1]); if (h < nd) { nd = h; near = c; }
    const HOP = c.g < 7 ? .8 : 1.6; for (const d of [1, -1]) for (const st of [0, 1, -1]) { let y = c.y, x = c.x, z = c.z, ok = true, m = 9; for (let q = 0; q < 2; q++) { x += cos(y) * d * HOP / 2; z -= sin(y) * d * HOP / 2; y -= d * HOP / 2 / 4.5 * Math.tan(st * LOCK); const r = room(x, z, y); m = min(m, r); if (r < ROOM && !(c.g < 14 && (r >= 1.42 || r >= c.r - .02))) { ok = false; break; } } if (!ok) continue; const g = c.g + HOP * (d > 0 ? 1 : 1.6) + (c.d && c.d !== d ? 4 : 0) + (st !== c.st ? .35 : 0) + max(0, 2.4 - m) * .5, k = key(x, z, y); if (g >= (best.get(k) ?? 1e9) - 1e-3) continue; best.set(k, g); put({ x, z, y, g, d, st, r: m, up: c }); }
  }
  if (nd > 0) return null; const o = []; for (let c = near; c.up; c = c.up) o.push([c.x, c.z, c.d]); return o.reverse();
}

function shovel() {
  const G = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x9a7446, roughness: .72 }), iron = new THREE.MeshStandardMaterial({ color: 0x4a4b4d, roughness: .5, metalness: .8, side: THREE.DoubleSide }), rod = new THREE.Mesh(new THREE.CylinderGeometry(.016, .019, 1.02, 20), wood); rod.position.y = .51; const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.015, .11, 8, 16), wood); grip.rotation.z = PI / 2; grip.position.y = 1.03; const neck = new THREE.Mesh(new THREE.CylinderGeometry(.021, .026, .2, 20), iron); neck.position.y = -.02;
  const b = new THREE.PlaneGeometry(.24, .31, 16, 20), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = cl((-y - .02) / .135), w = 1 - .72 * k * k * k; p.setXYZ(i, x * w, y - .24 - .02 * cos(x * 12), .035 * (x / .12) ** 2 * w - .02 - .03 * (1 - cl((y + .155) / .31)) + .02); } b.computeVertexNormals(); G.add(rod, grip, neck, new THREE.Mesh(b, iron));
  const e = new THREE.SphereGeometry(.11, 28, 18), q = e.attributes.position; for (let i = 0; i < q.count; i++) { const n = 1 + .16 * sin(q.getX(i) * 61 + q.getY(i) * 47) * cos(q.getZ(i) * 53); q.setXYZ(i, q.getX(i) * n, q.getY(i) * n * 1.2, max(-.02, q.getZ(i)) * n * .75); } e.computeVertexNormals(); const heap = new THREE.Mesh(e, new THREE.MeshStandardMaterial({ color: 0x4d3521, roughness: 1 })); heap.position.set(0, -.25, .01); G.add(heap); G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return { G, heap };
}

export class Crew extends Human {
  // g adds: open(), fx, input to pay, people()
  constructor(g) { super({ ...g, toast: () => 0, boarding: () => 0, left: () => 0, seated: () => 0, print: null }, 'assets/people/farmer.glb'); this.G = g; this.d = { id: 'raju', name: 'Raju, labourer', short: 'Raju', says: [] }; this.task = null; this.inp = Z(); this.dig = []; this.held = 0; const s = shovel(); this.tool = s.G; this.heap = s.heap; s.G.visible = false; g.scene.add(s.G); }
  get T() { return this.g.fleet()[1]; }
  get driving() { return this.sitting === 1 && !this.act; }
  loc(u, w) { const T = this.T, c = cos(T.yaw), s = sin(T.yaw); return [T.x + u * c + w * s, T.z - u * s + w * c]; }
  say(t, ...a) { const n = this.G.tr('Raju: "{0}"', this.G.tr(t, ...a)); this.G.toast(n); }

  /* ---- what he offers */
  talk() {
    const { tr } = this.G, P = this.G.folk(), o = this.G.open(), T = this.T, bye = [tr('Goodbye'), () => P.hush()], b = [], order = (k, f) => { P.hush(); if (o.state.coins < PAY[k]) { this.G.toast(tr('You need {0}. Finish contracts to earn it', o.price(PAY[k]))); return; } o.state.coins -= PAY[k]; f(); };
    if (this.task) { P.show(this, tr(this.task.kind === 'load' ? 'I am at it. The truck holds {0} m³ now.' : 'I am on the road with the truck.', T.load.toFixed(1)), [[tr('Carry on'), () => P.hush()], [tr('Stop work'), () => { P.hush(); this.stopWork(); }]]); return; }
    const z = T.zone; if (z && T.load > .5) b.push([tr('Drive the load there. {0}', o.price(PAY.drive)), () => order('drive', () => this.start({ kind: 'drive', leg: 'go' }))]); if (T.load < T.cap - .5) b.push([tr('Shovel {0} m³ into the truck. {1}', HEAP, o.price(PAY.load)), () => order('load', () => this.start({ kind: 'load', left: HEAP, n: 0 }))]);
    P.show(this, tr(b.length ? z ? 'Good day! Shall I drive, or shall I load?' : 'Good day! I can fill the truck. Once you take a haul job I can drive it there as well.' : 'The truck is full. Take a haul job and I will drive it there.'), [...b, bye]);
  }
  start(t) { this.task = t; this.clock2 = 0; if (t.kind === 'drive') { this.T.stuckFor = 0; t.home = [this.T.x, this.T.z]; t.try = 0; } }
  stopWork() { this.task = null; this.inp = Z(); this.tool.visible = false; this.held = 0; this.beat = 0; if (this.sitting === 1 && !this.act) { if (!this.leave()) this.halt = 1; } }
  // the player wants the truck himself
  giveUp() { if (this.task?.kind === 'drive' || this.sitting === 1) { this.task = null; this.inp = Z(); const [x, z] = this.loc(1.8, -3); this.stand(x, z); this.root.visible = true; } }

  step(dt) {
    const T = this.T, on = this.g.free(); if (!on || !this.b) { this.root.visible = this.tool.visible = false; if (!on) { this.task = null; this.posted = this.post = 0; } return; } this.root.visible = true; this.inp = Z(); this.tool.visible = false;
    if (this.g.active() === 1 && this.task?.kind === 'drive') this.giveUp();
    if (this.halt) { if (abs(T.speed) < .5) { this.halt = 0; this.leave(); } }
    if (this.task?.kind === 'drive') this.drive(dt); else if (this.task?.kind === 'load') { if (this.foot && !this.act) this.dig1(dt); }
    else if (this.foot && !this.act) { const [x, z] = this.postAt(), d = hypot(this.x - x, this.z - z); this.lag = d > 2.2 && this.going ? (this.lag || 0) + dt : 0; if (!this.posted || d > 30 || this.lag > 15) { this.posted = 1; this.lag = 0; this.stand(x, z, T.yaw + PI / 2); } else if (d > 2.2 && !this.going && abs(T.speed) < .3 && !this.met) this.walkTo(x, z); }
    this.met = this.G.folk()?.with === this; if (this.met) { const p = this.G.player(); this.going = null; this.yaw += turn(this.yaw, atan2(-(p.z - this.z), p.x - this.x)) * min(1, dt * 5); }
    this.update(dt, this.driving ? this.inp : Z(), 0); if (this.shift) { this.shift = false; this.work(dt); }
  }
  // He waits beside the truck, on a side where no other machine can swing into him or has him in front of its cab.
  postAt() {
    const T = this.T, near = p => min(...this.g.fleet().filter(v => v !== T && v.unlocked !== false).map(v => hypot(v.x - p[0], v.z - p[1]))), flat = p => abs(this.g.M.h(p[0], p[1], 2) - this.g.M.h(T.x, T.z, 2)) < .7;
    if (this.post) { const p = this.loc(...this.post); if (near(p) > 5.5 && flat(p)) return p; }
    const L = [[-1.2, 3.3], [-1.2, -3.3], [-6.5, 1.5], [-6.5, -1.5], [6.5, -2], [6.5, 2], [-9.5, 0], [9.5, 0]], ok = L.filter(q => flat(this.loc(...q))); this.post = ok.find(q => near(this.loc(...q)) > 6) || (ok.length ? ok : L).reduce((a, b) => near(this.loc(...b)) > near(this.loc(...a)) ? b : a); return this.loc(...this.post);
  }
  walkTo(x, z, then) { this.going = { way: [[x, z]], t: 0, then: () => { this.going = null; this.vx = this.vz = this.speed = 0; then?.(); } }; }

  /* ---- shovelling: bend, push in, lift, turn, throw. What leaves the ground is what lands in the bed. */
  dig1(dt) {
    const t = this.task, T = this.T; if (t.left <= .02 || T.load >= T.cap - .1) { this.say('Done. {0} m³ in the truck.', T.load.toFixed(1)); this.stopWork(); return; } if (abs(T.speed) > .4 || max(abs(this.x - ORG.x), abs(this.z - ORG.z)) > HALF - 8) { this.beat = 0; return; }
    if (!t.spot || t.n > 7) { t.k = ((t.k ?? -1) + 1); t.n = 0; const u = [-2.6, -1.7, -.8, .1][t.k % 4], w = SIDE + (t.k >> 3) * 0, s = (t.k >> 2) % 2 ? -1 : 1; t.spot = [u, s * w, s]; this.beat = 0; }
    const [x, z] = this.loc(t.spot[0], t.spot[1]); if (hypot(this.x - x, this.z - z) > .35) { if (!this.going) { if ((t.tries = (t.tries || 0) + 1) > 3) { this.stand(x, z); t.tries = 0; } else this.walkTo(x, z); } return; } t.tries = 0; this.shift = true;
  }
  work(dt) {
    const t = this.task, T = this.T; if (!t?.spot || this.going) return; const s = t.spot[2], long = 2.2, was = this.beat || 0, k = this.beat = (was + dt / long) % 1, at = v => was < v && k >= v, out = T.yaw - s * PI / 2, spot = this.loc(t.spot[0], s * (SIDE + OUT)), h = this.ground(...spot);
    const push = ease(k / .16) * (1 - ease((k - .22) / .2)), lift = ease((k - .24) / .3) * (1 - ease((k - .78) / .2)), sw = ease((k - .3) / .26) * (1 - ease((k - .74) / .24)), toss = ease((k - .54) / .09) * (1 - ease((k - .66) / .1)); this.yaw = out + s * sw * 2.5; const fx = cos(this.yaw), fz = -sin(this.yaw);
    if (at(.16)) { const e = (d, y) => { const c = cos(out), n = -sin(out), m = [this.x + c * d, y, this.z + n * d]; return { a: [m[0] + n * .16, y, m[2] - c * .16], b: [m[0] - n * .16, y, m[2] + c * .16] }; }; this.dig.push({ p: e(OUT + .22, h + .03), c: e(OUT - .42, h - .26), push: [0, 0] }); this.g.sound.hit(.12, 210); }
    // body
    this.root.updateMatrixWorld(true); const bend = .62 * push + .3 * (1 - lift) * (1 - push) + .08; this.b.spine.rotateZ(bend * .85); this.root.position.y -= .12 * bend; this.root.updateMatrixWorld(true); const side = new V3(-fz, 0, fx);
    // the blade's point and the hand on the grip; the lower hand lies on the shaft between them
    const tip = new V3(this.x + fx * mix(mix(OUT, .95, 1 - push), 1.15, lift), mix(mix(h + .22, h - .1, push), this.y + 1.18 + toss * .95, lift), this.z + fz * mix(mix(OUT, .95, 1 - push), 1.15, lift)), top = new V3(this.x + fx * mix(.22, .12, lift), this.y + mix(mix(1.12, .92, push), .98 - toss * .1, lift), this.z + fz * mix(.22, .12, lift)).addScaledVector(side, -.16), ax = top.clone().sub(tip).normalize();
    this.tool.position.copy(tip).addScaledVector(ax, .38); const zz = new V3(0, 1, 0).addScaledVector(ax, -ax.y).normalize(), xx = ax.clone().cross(zz); this.tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, ax, zz)); this.tool.visible = true; const q = this.tool.position; for (const f of [0, 1]) reach(...this.b.arm[f], (f ? q.clone().addScaledVector(ax, .96) : q.clone().addScaledVector(ax, .34)), new V3(-fx * .4, -1, -fz * .4).addScaledVector(side, f ? .5 : -.5), 1);
    this.heap.visible = this.held > .003; const m = cl(Math.cbrt(this.held / .03), .4, 1.25); this.heap.scale.setScalar(m);
    if (at(.6) && this.held > 0) { const [bx, bz] = this.loc(-1.0 + (random() - .5) * 1.6, 0), a = tip.clone(), tt = .72, y = T.y + 2.7, v = [(bx - a.x) / tt / .78, ((y - a.y + 4.905 * tt * tt) / tt + .42) / .75, (bz - a.z) / tt / .78], w = [a.x + side.x * .1, a.y, a.z + side.z * .1]; this.G.fx.spill([a.x - side.x * .1, a.y, a.z - side.z * .1], w, this.held, v, .0024); t.left -= this.held; this.held = 0; t.n++; this.g.sound.hit(.07, 120); }
  }
  got(v) { this.held += v; if (this.task && v < .002) this.task.n += 3; }

  /* ---- driving */
  // metres of room at a point, looked up once per half metre
  room(x, z) {
    const k = Math.round(x * 2) * 8192 + Math.round(z * 2), was = this.seen.get(k); if (was !== undefined) return was; const g = this.g, T = this.T; let m = g.places()?.gap(x, z) ?? 9; if (g.M.h(x, z, 3) > .4) m = 0; g.trees.near(x, z, t => { if (!t.fall && !t.dead && t.s > .35) m = min(m, hypot(t.x - x, t.z - z) - .25 * t.s); }); g.fleet().forEach(v => { if (v === T || v.unlocked === false) return; const c = cos(v.yaw), s = sin(v.yaw), u = cl((x - v.x) * c - (z - v.z) * s, -1.9, 1.9); m = min(m, hypot(x - v.x - c * u, z - v.z + s * u) - 1.55); });
    const e = 1.2, steep = max(abs(g.M.h(x + e, z) - g.M.h(x - e, z)), abs(g.M.h(x, z + e) - g.M.h(x, z - e))) / (2 * e); if (steep > .42) m = min(m, 0); this.seen.set(k, m); return m;
  }
  plan(goal, there) {
    const T = this.T, me = [T.x, T.z, T.yaw], roads = route([T.x, T.z], goal), look = (x, z) => this.room(x, z); this.seen = new Map(); if (roads.length < 4) return shunt(me, goal, look, there) || [[...goal, 1]];
    let i = 0; const first = roads[1], dir = atan2(-(roads[2][1] - roads[0][1]), roads[2][0] - roads[0][0]), head = shunt(me, first, look, (x, z, y) => hypot(x - first[0], z - first[1]) < 4 && abs(turn(y, dir)) < .6), k = roads.length - 2, n = roads[k], m = roads[k - 1], y1 = atan2(-(n[1] - m[1]), n[0] - m[0]), tail = shunt([...n, y1], goal, look, there); if (!head) return null; return [...head, ...roads.slice(2, k + 1).map(p => [...p, 1, 1]), ...(tail || [[...goal, 1]])];
  }
  drive(dt) {
    const t = this.task, T = this.T; if (this.foot) { if (!this.act && !this.going) { if (t.leg === 'end') { this.task = null; return; } if ((t.try += 1) > 3) this.sit(1); else { this.enter(1); if (!this.going && !this.act) this.walkTo(...this.loc(1.86, -2.4)); } } return; } if (this.act) return; const I = this.inp;
    if (!T.zone && t.leg === 'go') { this.say('The job is gone, so I am stopping here.'); t.leg = 'park'; }
    if (t.leg === 'go') { const off = (x, z, y) => hypot(x - cos(y) * 3.7 - T.zone.x, z + sin(y) * 3.7 - T.zone.z), over = (...p) => off(...p) < 1.1; t.path ||= this.plan([T.zone.x, T.zone.z], over); if (!t.path) this.lost(t); else if (off(T.x, T.z, T.yaw) < (t.path.length < 2 ? 2 : 1)) { t.leg = 'tip'; t.path = null; t.over = 0; } else if (t.path.length < 2 && hypot(t.path[0][0] - T.x, t.path[0][1] - T.z) < 1) t.path = null; else this.steer(dt, t); }
    else if (t.leg === 'tip') { if (abs(T.speed) < .2 || t.over) { I.lift = 1; if (T.tip01 > .75) { t.over += dt; if (T.load > .1 && t.over > 6) I.f = .12; } if (T.load < .06 && T.tip01 > .5 || t.over > 30) { t.leg = 'down'; this.say('Load delivered. I am bringing the truck back.'); } } }
    else if (t.leg === 'down') { I.lift = -1; if (T.tip01 < .02) t.leg = 'back'; }
    else if (t.leg === 'back') { const home = (x, z) => hypot(x - t.home[0], z - t.home[1]) < 2.5; if (home(T.x, T.z)) { t.leg = 'park'; return; } t.path ||= this.plan(t.home, home); if (!t.path) this.lost(t); else this.steer(dt, t); }
    else if (t.leg === 'park' && abs(T.speed) < .25) { t.leg = 'end'; this.leave(); if (this.foot) this.say('The truck is back where you left it.'); }
  }
  // Follows the plan: d is the direction of travel, road points allow more speed.
  steer(dt, t) {
    const T = this.T, I = this.inp, P = t.path, fx = cos(T.yaw), fz = -sin(T.yaw); if (!P.length) return;
    while (P.length > 1) { const [x, z, d, r] = P[0], u = (x - T.x) * fx + (z - T.z) * fz, gone = u * d < (P[1][2] !== d ? .15 : r ? 3 : .8); if (!gone) break; if (P[1][2] !== d && abs(T.speed) > .5) { I.f = 0; return; } P.shift(); }
    const d = P[0][2]; let j = 0, far = 0; const ahead = P[0][3] ? 6 + abs(T.speed) * .7 : 2.8; while (j + 1 < P.length && P[j + 1][2] === d && hypot(P[j][0] - T.x, P[j][1] - T.z) < ahead) j++; for (let i = 0; i + 1 < P.length && P[i + 1][2] === d && far < 30; i++) far += hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]); far += hypot(P[0][0] - T.x, P[0][1] - T.z);
    const e = turn(T.yaw + (d < 0 ? PI : 0), atan2(-(P[j][1] - T.z), P[j][0] - T.x)); I.t = cl(-e * d * 2.6, -1, 1); const top = P[0][3] ? cl(1.1 - abs(e) * 1.3, .22, 1) : .34; I.f = d > 0 ? min(top, max(.14, far * .06)) : -min(.75, max(.3, far * .2));
    for (const c of [...this.g.traffic(), this.G.player(), ...this.g.people().filter(p => p.root?.visible)]) { if (c === T || c === this) continue; const dx = c.x - T.x, dz = c.z - T.z, u = (dx * fx + dz * fz) * d, w = abs(dx * fz - dz * fx); if (u > 2 && u < 6 + abs(T.speed) * 1.3 + (c.len || 0) / 2 && w < 2.1 && !(c.root === this.g.M.root && c !== this.G.player())) { I.f = 0; t.held = (t.held || 0) + dt; } }
    if (abs(T.speed) < .2 && I.f) { if ((t.slow = (t.slow || 0) + dt) > 3) { t.slow = 0; t.path = null; if ((t.bad = (t.bad || 0) + 1) > 3) this.lost(t); } } else if (abs(T.speed) > .8) { t.slow = 0; if ((t.far = (t.far || 0) + abs(T.speed) * dt) > 40) t.far = t.bad = 0; }
  }
  // No way out: out of sight the truck is simply set on the road, otherwise he says so and gives the money back.
  lost(t) {
    const T = this.T, p = this.G.player(); t.bad = 0; if (hypot(p.x - T.x, p.z - T.z) > 60) { const g = t.leg === 'go' ? [T.zone.x, T.zone.z] : t.home, r = route([T.x, T.z], g), n = r[1] || r[0], q = r[2] || g; this.G.put(T, n[0], n[1], atan2(-(q[1] - n[1]), q[0] - n[0])); t.path = null; return; }
    this.say('I cannot get the truck out of here. Please make some room.'); this.G.open().state.coins += PAY.drive; this.stopWork();
  }
}
