// The people of Rampur. They walk between the well, the shop and their doors, keep out of the way of machines,
// turn to whoever comes up to them, talk, and hand out work.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lines } from './land.js';
const { abs, min, max, hypot, cos, sin, atan2, PI, random } = Math, V3 = THREE.Vector3, cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, turn = (a, b) => atan2(sin(b - a), cos(b - a));
// metres and seconds covered by one round of each walking clip
const PACE = { stroll: [1.204, 1.467], fwalk: [1.457, 1.2], frun: [2.631, .833], run: [2.357, .8] };
const HE = { walk: 'stroll', run: 'run', stand: ['stand'], talk: ['talk1', 'talk2', 'talk3'], listen: 'listen', wave: 'wave' }, SHE = { walk: 'fwalk', run: 'frun', stand: ['fstand'], talk: ['ftalk1', 'ftalk2'], listen: 'flisten', wave: 'fwave' };
// says: first the news, then small talk. jobs: what this person asks for, in this order.
export const FOLK = [
  { id: 'ramesh', name: 'Ramesh, village head', short: 'Ramesh', model: 'kurta', set: HE, pace: .85, at: [-152, 204], jobs: ['house', 'build1', 'build2', 'level'], says: ['Rampur grows when people like you put their backs into it.', 'The council counts every finished job. Keep going and you will see new houses here.', 'My father dug the first well by hand. You have it easy with that machine.'] },
  { id: 'kamla', name: 'Kamla', short: 'Kamla', model: 'salwar', set: SHE, pace: 1.1, at: [-158, 196], jobs: ['pond', 'flood'], says: ['The well is low again. We need every drop we can keep.', 'Mind the children when you drive through the lane.', 'After rain the soil is heavy. It sticks to the bucket, does it not?'] },
  { id: 'imran', name: 'Imran, shopkeeper', short: 'Imran', model: 'youth', set: HE, pace: 1, at: [-146, 190], jobs: ['road', 'trench', 'demolish'], says: ['If you dig up anything old, the curio shop pays good Pana for it.', 'More people in the village means more customers for me.', 'A lorry got stuck behind the hole in the road again this morning.'] },
  { id: 'dayaram', name: 'Dayaram, farmer', short: 'Dayaram', model: 'elder', set: HE, pace: .72, at: [-163, 220], jobs: ['tow', 'slide', 'stone'], says: ['My father worked for Harilal, who never left a job half done.', 'When the clouds come from the hills, park your machine on high ground.', 'Once upon a time four bullocks moved what your bucket lifts in one go.'] },
];
const P0 = { x: -218, z: 160, w: 108, l: 112 }; // the part of the village they walk in, one metre per cell

export class Person {
  constructor(g, d) { this.g = g; this.d = d; this.root = new THREE.Group(); this.root.visible = false; g.scene.add(this.root); Object.assign(this, { x: d.at[0], z: d.at[1], y: 0, yaw: random() * 6, speed: 0, path: [], wait: 2 + random() * 6, now: null, a: {}, foot: true, told: 0, called: 20 + random() * 20 }); }
  dress(gltf, clips) {
    const m = this.body = gltf.scene; m.traverse(q => { if (!q.isMesh) return; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; for (const t of [q.material.map, q.material.normalMap]) if (t) t.anisotropy = 4; if (/opacity/.test(q.material.name)) Object.assign(q.material, { transparent: false, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, depthWrite: true }); });
    this.root.add(m); this.mixer = new THREE.AnimationMixer(m); this.clips = clips; const B = n => m.getObjectByName('Bip01_' + n), limb = (s, ...n) => n.map(x => B(s + '_' + x)); this.b = { neck: B('Neck'), head: B('Head'), spine: B('Spine2'), low: B('Spine'), hip: B('Pelvis'), arm: [limb('L', 'UpperArm', 'Forearm', 'Hand'), limb('R', 'UpperArm', 'Forearm', 'Hand')], leg: [limb('L', 'Thigh', 'Calf', 'Foot'), limb('R', 'Thigh', 'Calf', 'Foot')] }; this.play(this.d.set.stand[0], 0);
  }
  play(n, fade = .35, once) { if (this.now === n || !this.clips) return; const c = this.clips[n]; if (!c) return; const a = this.a[n] ||= this.mixer.clipAction(c); a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); a.clampWhenFinished = true; if (!PACE[n] && !once) a.time = random() * c.duration; a.play(); if (fade) a.fadeIn(fade); if (this.now) this.a[this.now].fadeOut(fade); this.now = n; }
  any(l) { return l[Math.floor(random() * l.length)]; }
  // Walks along the path. Returns true on arrival.
  go(dt, top) {
    const w = this.path[0]; let want = 0, dir = this.yaw; if (w) { const dx = w[0] - this.x, dz = w[1] - this.z, d = hypot(dx, dz); if (d < (this.path.length > 1 ? .45 : .2)) { this.path.shift(); return !this.path.length; } dir = atan2(-dz, dx); want = top * cl(1.3 - abs(turn(this.yaw, dir)) * 1.1, .1, 1) * (this.path.length > 1 ? 1 : cl(d * 1.4, .3, 1)); }
    this.yaw += turn(this.yaw, dir) * (1 - Math.exp(-dt * (top > 2 ? 9 : 5))); this.speed += cl(want - this.speed, -3.5 * dt, 2.2 * dt); this.x += cos(this.yaw) * this.speed * dt; this.z -= sin(this.yaw) * this.speed * dt; return false;
  }
  face(x, z, dt, k = 5) { this.yaw += turn(this.yaw, atan2(-(z - this.z), x - this.x)) * (1 - Math.exp(-dt * k)); }
  // Bones that were bent by hand last frame go back first: the mixer only writes values that change.
  animate(dt, look) {
    if (!this.mixer) return; const s = this.d.set, p = PACE[this.now]; if (p) this.a[this.now].timeScale = cl(this.speed / (p[0] / p[1]), .3, 2.2); if (this.bent) for (const [b, q] of this.bent) b.quaternion.copy(q); this.mixer.update(dt);
    this.bent ||= [this.b.neck, this.b.spine, this.b.low, ...this.b.arm.flat(), ...this.b.leg.flat()].filter(Boolean).map(b => [b, b.quaternion.clone()]); for (const [b, q] of this.bent) q.copy(b.quaternion);
    const l = this.lookK = (this.lookK || 0) + ((look ? cl(turn(this.yaw, atan2(-(look.z - this.z), look.x - this.x)), -1.1, 1.1) : 0) - (this.lookK || 0)) * (1 - Math.exp(-dt * 5)); if (abs(l) > .01) this.b.neck.rotateX(l * .7);
  }
  place(dt) { const y = this.g.h(this.x, this.z); this.y = this.set ? this.y + (y - this.y) * (1 - Math.exp(-dt * 14)) : y; this.set = 1; this.root.position.set(this.x, this.y, this.z); this.root.rotation.y = this.yaw + PI / 2; }
}

export class People {
  // g: scene, h(x,z,c), player(), boxes(), places(), sky, sound, tr, toast, open(), on(), talking(bool)
  constructor(g) { this.g = g; this.all = []; this.said = {}; this.ready = this.load().catch(e => console.warn('people', e)); }
  async load() {
    const L = new GLTFLoader(), [c, w] = await Promise.all([L.loadAsync('assets/people/clips.glb'), L.loadAsync('assets/worker.glb')]); this.clips = Object.fromEntries([...w.animations, ...c.animations].map(a => [a.name, a])); PACE.run[1] = this.clips.run.duration;
    for (const d of FOLK) { const p = new Person(this.g, d); this.all.push(p); p.dress(await L.loadAsync(`assets/people/${d.model}.glb`), this.clips); await new Promise(r => setTimeout(r, 50)); }
  }
  async extra(d) { await this.ready; const p = new Person(this.g, d); p.dress(await new GLTFLoader().loadAsync(`assets/people/${d.model}.glb`), this.clips); return p; }

  /* ---- where one can walk: a one metre grid of the village, read once from the houses, trees and roads */
  map() {
    const pl = this.g.places(); if (this.grid || !pl?.done) return this.grid; const { x, z, w, l } = P0, G = this.grid = new Uint8Array(w * l); for (let j = 0; j < l; j++) for (let i = 0; i < w; i++) { const X = x + i + .5, Z = z + j + .5, n = lines(X, Z); G[j * w + i] = pl.gap(X, Z) < .8 || this.g.h(X, Z, 3) > .1 ? 0 : n.pavedAt < .4 ? 9 : n.road < 1.5 ? 1 : 2; }
    this.g.trees.near(-150, 214, () => 0); for (const t of this.g.trees.list) { const i = Math.floor(t.x - x), j = Math.floor(t.z - z); if (i >= 0 && j >= 0 && i < w && j < l) G[j * w + i] = 0; }
    this.spots = [[-158.6, 187.6], [-151, 178.5], [-163, 222.5], [-133.5, 206], [-176, 218], [-197, 206], [-133, 232], [-155, 214]].map(p => this.free(...p)).filter(Boolean); for (const k of pl.kinds) if (/^(adobe|village)-house$/.test(k.name)) for (const it of k.items) { if (it.dead) continue; const a = -(it.r || 0) + PI / 2, q = this.free(it.x + cos(a) * 7, it.z + sin(a) * 7); if (q) this.spots.push(q); } for (const p of this.all) { const q = this.free(p.x, p.z), k = this.cell(p.x, p.z); if (q && k >= 0 && !G[k]) [p.x, p.z] = q; } return G;
  }
  cell(X, Z) { const i = Math.floor(X - P0.x), j = Math.floor(Z - P0.z); return i < 1 || j < 1 || i >= P0.w - 1 || j >= P0.l - 1 ? -1 : j * P0.w + i; }
  free(X, Z) { for (let r = 0; r < 7; r += 1) for (let a = 0; a < 6.28; a += r ? 1 / r : 7) { const x = X + cos(a) * r, z = Z + sin(a) * r, k = this.cell(x, z); if (k >= 0 && this.grid[k] && this.grid[k] < 9) return [x, z]; } return null; }
  sight(a, b) { const d = hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d / .5); for (let i = 1; i < n; i++) { const k = this.cell(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); if (k < 0 || !this.grid[k] || this.grid[k] === 9) return false; } return true; }
  way(a, b) {
    const G = this.map(); if (!G) return null; const ka = this.cell(...a), kb = this.cell(...b); if (ka >= 0 && !G[ka]) a = this.free(...a) || a; if (kb >= 0 && !G[kb]) b = this.free(...b) || b; const s = this.cell(...a), e = this.cell(...b); if (!G || s < 0 || e < 0) return null; const n = G.length, C = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), heap = [[0, s]], W = P0.w, ex = e % W, ez = e / W | 0; C[s] = 0;
    const push = v => { let i = heap.push(v) - 1; while (i) { const q = i - 1 >> 1; if (heap[q][0] <= v[0]) break; heap[i] = heap[q]; i = q; } heap[i] = v; }, pop = () => { const o = heap[0], v = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= v[0]) break; heap[i] = heap[c]; i = c; } heap[i] = v; } return o; };
    while (heap.length) { const [, k] = pop(); if (k === e) break; const i = k % W, j = k / W | 0; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { if (!p && !q) continue; const u = i + p, v = j + q, m = v * W + u; if (u < 1 || v < 1 || u >= W - 1 || v >= P0.l - 1 || !G[m] || p && q && (!G[k + p] || !G[k + q * W])) continue; const c = C[k] + G[m] * (p && q ? 1.414 : 1); if (c < C[m]) { C[m] = c; from[m] = k; push([c + hypot(u - ex, v - ez), m]); } } }
    if (from[e] < 0) return null; const o = [b]; for (let k = from[e]; k >= 0 && k !== s; k = from[k]) o.push([P0.x + k % W + .5, P0.z + (k / W | 0) + .5]); o.push(a); o.reverse(); const r = []; let i = 0; while (i < o.length - 1) { let j = min(o.length - 1, i + 14); while (j > i + 1 && !this.sight(o[i], o[j])) j--; r.push(o[j]); i = j; } return r;
  }

  /* ---- every frame */
  update(dt) {
    if (!this.all.length) return; const on = this.g.on(), me = this.g.player(), eye = this.g.eye(), H = this.g.sky.hour, night = H > 21 || H < 5.2;
    for (const p of this.all) {
      const d = hypot(p.x - eye.x, p.z - eye.z), dm = hypot(p.x - me.x, p.z - me.z); if (p.home === undefined) p.home = night; if (p.home !== night && (d > 45 || !p.root.visible)) p.home = night; // nobody is seen to vanish
      const show = on && p.body && !p.home && d < 170; p.root.visible = show; if (!on || p.home) continue; if (d > 230) { p.set = 0; continue; }
      this.mind(p, dt, me, dm, d); if (!show) continue; p.place(dt); if (d < 90 || (p.skip = (p.skip || 0) + dt) > .1) { p.animate(d < 90 ? dt : p.skip, dm < 9 && !p.scared ? me : null); p.skip = 0; }
    }
    if (this.with && (hypot(this.with.x - me.x, this.with.z - me.z) > 4.5 || !me.foot || !on)) this.hush();
  }
  mind(p, dt, me, dm, d) {
    const s = p.d.set; p.told -= dt; p.called -= dt;
    // out of the way of anything that moves
    let run = null; if (d < 80) for (const o of this.g.boxes()) { const ax = p.x - o.x, az = p.z - o.z, r = hypot(ax, az) || 1; if (o.go < .25 && r > o.R + .4 || r > o.R + 1.2 + min(10, o.go * 1.6)) continue; const u = ax * o.c - az * o.s, w = ax * o.s + az * o.c, ahead = o.go > .25 ? (ax * o.vx + az * o.vz) / (hypot(o.vx, o.vz) || 1) > -1 : abs(u) < o.a + .3 && abs(w) < o.b + .3; if (ahead && abs(w) < o.b + 1.5) run = [o.s * (Math.sign(w) || 1), o.c * (Math.sign(w) || 1)]; }
    if (run) { p.scared = 1.2; const nx = p.x + run[0] * 2, nz = p.z + run[1] * 2; if ((this.g.places()?.gap(nx, nz) ?? 9) > .4) p.path = [[nx, nz]]; }
    if (p.scared > 0) { p.scared -= dt; p.go(dt, 3.2); p.play(p.speed > 1.6 ? s.run : p.speed > .2 ? s.walk : s.stand[0], .2); if (p.scared <= 0) { p.path = []; p.wait = 3; } return; }
    if (this.with === p) { p.path = []; p.speed = 0; p.face(me.x, me.z, dt); p.act = (p.act || 0) - dt; if (p.act < 0) { p.act = 7; p.play(p.talks-- > 0 ? p.any(s.talk) : s.listen, .4); } return; }
    // calls out to someone on foot when there is work to give
    if (me.foot && dm < 13 && dm > 2.4 && p.called < 0 && !this.with && this.job(p)) { p.called = 100; p.hail = 1; p.wave = 2.4; p.play(s.wave, .25, true); this.g.toast(this.g.tr('{0}: "Come here a moment, I have work for you!"', p.d.short)); this.g.sound.call?.(p.d.set === SHE, max(.15, 1 - dm / 16)); }
    if (p.wave > 0) { p.wave -= dt; p.speed = 0; p.face(me.x, me.z, dt); return; }
    if (p.hail) { if (dm < 1.9 || dm > 18 || !me.foot || (p.hail += dt) > 14) { p.hail = 0; p.path = []; p.wait = 14; } else { if ((p.think = (p.think || 0) - dt) < 0) { p.think = .8; const e = [me.x, me.z]; p.path = this.map() && this.cell(p.x, p.z) >= 0 && this.sight([p.x, p.z], e) ? [e] : this.way([p.x, p.z], e) || []; } p.go(dt, p.d.pace * 1.25); p.play(p.speed > .15 ? s.walk : s.stand[0]); } return; }
    if (dm < 2.6 && me.foot) { p.speed = 0; p.path = []; p.wait = max(p.wait, 3); p.face(me.x, me.z, dt, 3); p.play(s.listen, .5); return; }
    if (p.path.length) { let block = false; for (const o of [me, ...this.all]) if (o !== p && (o.foot || o === me)) { const dx = o.x - p.x, dz = o.z - p.z, f = dx * cos(p.yaw) - dz * sin(p.yaw); if (f > 0 && f < 1.1 && abs(dx * sin(p.yaw) + dz * cos(p.yaw)) < .5) block = true; } if (block && (p.held = (p.held || 0) + dt) < 2.5) { p.speed = 0; p.play(s.stand[0]); return; } if (!block) p.held = 0; if (p.go(dt, p.d.pace)) p.wait = 8 + random() * 22; p.play(p.speed > .12 ? s.walk : s.stand[0]); return; }
    p.speed = 0; p.play(s.stand[0], .5); if ((p.wait -= dt) < 0) { p.wait = 6; if (this.map() && this.spots.length) { if (this.cell(p.x, p.z) < 0 || !this.grid[this.cell(p.x, p.z)]) { const f = this.free(p.x, p.z) || this.spots[0]; p.x = f[0]; p.z = f[1]; } const to = p.any(this.spots); if (this.all.every(o => o === p || hypot(o.x - to[0], o.z - to[1]) > 2.5)) p.path = this.way([p.x, p.z], to) || []; } }
    // two who stand together chat
    const o = this.all.find(o => o !== p && !o.path.length && hypot(o.x - p.x, o.z - p.z) < 3.2); if (o) { p.face(o.x, o.z, dt, 2); if ((p.act = (p.act || 0) - dt) < 0) p.act = 6 + random() * 4; p.play(p.d.id < o.d.id === p.act > 4 ? s.talk[0] : s.listen, .6); }
  }

  /* ---- talking */
  near(me) { let b = 2.3, n = null; for (const p of [...this.all, ...(this.guests || [])]) { if (!p.root.visible) continue; const d = hypot(p.x - me.x, p.z - me.z); if (d < b) { b = d; n = p; } } return n; }
  job(p) { const o = this.g.open(); return p.d.jobs && !o.job ? o.offers().filter(j => p.d.jobs.includes(j.id)).sort((a, b) => p.d.jobs.indexOf(a.id) - p.d.jobs.indexOf(b.id))[0] : null; }
  talk(p) {
    this.with = p; p.act = 0; p.talks = 2; p.hail = 0; p.talks = 2; if (p.talk) return p.talk(); const { tr, open } = this.g, o = open(), j = this.job(p), T = p.d.says; let line;
    if (o.job && p.d.jobs.includes(o.job.id)) line = tr('How is it going? {0}', o.text(o.job)); else if (j) line = o.text(j); else { const k = this.said[p.d.id] = ((this.said[p.d.id] ?? -1) + 1) % T.length; line = tr(T[k]); }
    this.show(p, line, j ? [[tr('I will do it. {0}', o.price(j.pay)), () => { this.hush(); o.take(j, true); }], [tr('Not now'), () => this.hush()]] : [[tr('Goodbye'), () => this.hush()]]);
  }
  show(p, line, buttons) { const q = s => document.querySelector(s); q('#talkN').textContent = this.g.tr(p.d.name); q('#talkP').textContent = line; this.acts = buttons.map(b => b[1]); q('#talkB').innerHTML = ''; buttons.forEach(([t, f], i) => { const b = document.createElement('button'); b.textContent = t; if (i) b.className = 'ghost'; b.onclick = f; q('#talkB').append(b); }); q('#talk').hidden = false; }
  first() { this.acts?.[0]?.(); }
  hush() { if (!this.with) return; const p = this.with; this.with = null; this.acts = null; p.wait = 4; p.called = 100; p.met = false; document.querySelector('#talk').hidden = true; }
}
