// The site pickup: the quick way around the open world.
import * as THREE from 'three';
import { BOUND } from './land.js';
import { blocked } from './fleet.js';
import { lines } from './land.js';
import { glb } from './places.js';
const cl = (x, a, b) => Math.max(a, Math.min(b, x)), { cos, sin, abs } = Math;
// The model is one welded body, so the driver's door is cut out of it along the lines of the real door and hung on a hinge.
function cutDoor(root, model) {
  const planes = [[0, 1, .012], [0, -1, -1.012], [1, 1, .53], [1, -1, -1.245], [2, -1, .6]], hinge = new THREE.Group(); hinge.name = 'door_cab'; hinge.position.set(1.0, 0, -.93); root.add(hinge); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), found = []; model.traverse(o => { if (o.isMesh && /^(body_[1236]|glass_side_L)/.test(o.name)) found.push(o); });
  for (const o of found) {
    const g = o.geometry, names = Object.keys(g.attributes), sizes = names.map(n => g.attributes[n].itemSize), M = inv.clone().multiply(o.matrixWorld), v = new THREE.Vector3(), glass = /^glass/.test(o.name), cut = glass ? planes.slice(0, 1) : planes, out = [[], []], P = names.indexOf('position');
    const vert = i => { const a = []; names.forEach((n, k) => { for (let c = 0; c < sizes[k]; c++) a.push(g.attributes[n].getComponent(i, c)); }); let at = 0; for (let k = 0; k < P; k++) at += sizes[k]; v.set(a[at], a[at + 1], a[at + 2]).applyMatrix4(M); a.w = [v.x, v.y, v.z]; return a; };
    const between = (a, b, k) => { const c = a.map((x, i) => x + (b[i] - x) * k); c.w = a.w.map((x, i) => x + (b.w[i] - x) * k); return c; }, fan = (p, to) => { for (let i = 2; i < p.length; i++) to.push(p[0], p[i - 1], p[i]); };
    const n = g.index ? g.index.count : g.attributes.position.count; for (let i = 0; i < n; i += 3) { let p = [0, 1, 2].map(k => vert(g.index ? g.index.getX(i + k) : i + k)); for (const [axis, dir, at] of cut) { const d = p.map(q => q.w[axis] * dir - at), yes = [], no = []; p.forEach((q, k) => { const m = (k + 1) % p.length; (d[k] >= 0 ? yes : no).push(q); if (d[k] >= 0 !== d[m] >= 0) { const e = between(q, p[m], d[k] / (d[k] - d[m])); yes.push(e); no.push(e); } }); if (no.length > 2) fan(no, out[0]); p = yes; if (p.length < 3) break; } if (p.length > 2) fan(p, out[1]); }
    const build = list => { const h = new THREE.BufferGeometry(); let at = 0; names.forEach((q, k) => { const f = new Float32Array(list.length * sizes[k]); list.forEach((a, j) => { for (let c = 0; c < sizes[k]; c++) f[j * sizes[k] + c] = a[at + c]; }); h.setAttribute(q, new THREE.BufferAttribute(f, sizes[k])); at += sizes[k]; }); return h; };
    if (!out[1].length) continue; const mat = o.material.clone(); mat.side = THREE.DoubleSide; const door = new THREE.Mesh(build(out[1]), mat); door.name = 'door_' + o.name; door.castShadow = o.castShadow; door.receiveShadow = true; door.renderOrder = o.renderOrder; door.layers.mask = o.layers.mask; M.clone().premultiply(new THREE.Matrix4().makeTranslation(-1.0, 0, .93)).decompose(door.position, door.quaternion, door.scale); hinge.add(door); o.geometry = build(out[0]);
  }
  const card = new THREE.Mesh(new THREE.BoxGeometry(.95, .6, .05), new THREE.MeshStandardMaterial({ color: 0x1c1c1d, roughness: .85 })); card.position.set(-.5, .87, .10); card.receiveShadow = true; hinge.add(card); const pull = new THREE.Mesh(new THREE.BoxGeometry(.3, .05, .06), new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: .6 })); pull.position.set(-.62, 1.02, .14); hinge.add(pull); model.attach(hinge);
}
export class Car {
  constructor(scene, ground, renderer, detail) {
    this.ground = ground; this.root = new THREE.Group(); scene.add(this.root); this.eye = new THREE.Vector3(-.12, 1.42, -.42); this.limits = { reach: 2.4, half: .7, climb: .5, drop: .9, pitch: .5 }; this.wheels = []; this.unlocked = true;
    glb(renderer, 'pickup-truck-' + (detail ? 0 : 1)).then(g => { const m = g.scene; m.rotation.y = Math.PI / 2; m.traverse(o => { if (!o.isMesh) return; const q = o.material; if (q.transmission) { q.transmission = 0; q.transparent = true; q.opacity = .4; q.color.setRGB(.04, .06, .07); o.layers.set(1); o.renderOrder = 6; } else o.castShadow = true; o.receiveShadow = true; if (/^paint/.test(q.name)) q.color.setRGB(.62, .16, .02); }); this.root.add(m); this.model = m; try { cutDoor(this.root, m); } catch (e) { console.warn('door', e); } this.wheels = ['FL', 'FR', 'RL', 'RR'].map(n => { const w = m.getObjectByName('wheel_' + n); return { w, rest: w.quaternion.clone(), front: n[0] === 'F' }; }); }).catch(e => console.warn('pickup', e));
    this.reset({ x: 8, z: 47, yaw: 1.2 });
  }
  reset(p) { Object.assign(this, { yaw: 0, ...p, speed: 0, steer: 0, pitch: 0, roll: 0, moving: 0, spin: 0, phase: [0, 0], rpm: 800, strain: 0, hyd: 0, digging: 0, spilling: 0, load: 0, depth: 0, stuck: false, fuel: this.fuel ?? 1, last: null }); this.y = this.ground.h(this.x, this.z); this.tip = [this.x, this.y, this.z]; }
  inside(on) { if (on === this.seated || !this.model) return; this.seated = on; this.model.traverse(o => { if (o.isMesh && o.material.transparent) o.visible = !on; }); }
  obst(x, y, z) { const dx = x - this.x, dz = z - this.z; return abs(dx * cos(this.yaw) - dz * sin(this.yaw)) < 2.6 && abs(dx * sin(this.yaw) + dz * cos(this.yaw)) < 1.05 ? this.y + 1.8 - y : -9; }
  update(dt, inp) {
    const c = cos(this.yaw), s = sin(this.yaw), h = (f, l) => this.ground.h(this.x + c * f + s * l, this.z - s * f + c * l), n = lines(this.x, this.z), tar = n.pavedAt < 0; this.depth = this.ground.h(this.x, this.z, 3);
    const top = (tar ? 24 : 13) / (1 + this.depth * 3), want = inp.f > 0 ? inp.f * top : inp.f * 6, brake = want * this.speed < -.05; this.speed += cl(want - this.speed, -(brake ? 9 : inp.f ? 4.2 : 2.4) * dt, (brake ? 9 : inp.f ? 4.2 * (1 - abs(this.speed) / 34) : 2.4) * dt); this.steer += cl(inp.t * .58 / (1 + abs(this.speed) * .11) - this.steer, -1.9 * dt, 1.9 * dt);
    const st = this.speed * dt, nx = this.x + c * st, nz = this.z - s * st; this.stuck = Math.max(abs(nx), abs(nz)) > BOUND || this.ground.h(nx, nz, 3) > .7 || (abs(st) > 1e-5 && blocked(this, nx, nz, Math.sign(st), this.limits)) || this.bump?.(nx, nz, this.x, this.z);
    if (this.stuck) { this.crash = abs(this.speed); this.speed *= -.12; if (!inp.f) this.stuck = false; } else { this.crash = 0; this.x = nx; this.z = nz; this.yaw -= st / 3.2 * Math.tan(this.steer); }
    const fl = h(1.55, -.8), fr = h(1.55, .8), bl = h(-1.55, -.8), br = h(-1.55, .8), k = this.last ? 1 - Math.exp(-dt * 12) : 1; this.last = 1; this.y += ((fl + fr + bl + br) / 4 - this.y) * k; const squat = cl((want - this.speed) * .004, -.03, .025); this.pitch += (Math.atan((fl + fr - bl - br) / 6.2) + (inp.f ? squat : 0) - this.pitch) * k; this.roll += (Math.atan((fl + bl - fr - br) / 3.2) - this.steer * this.speed * .006 - this.roll) * k;
    this.root.position.set(this.x, this.y, this.z); this.root.rotation.set(this.roll, this.yaw, this.pitch, 'YZX'); this.spin += st / .4; const qs = new THREE.Quaternion(), qr = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), this.spin); for (const { w, rest, front } of this.wheels) { qs.setFromAxisAngle(new THREE.Vector3(0, 1, 0), front ? -this.steer : 0); w.quaternion.copy(qs).multiply(qr).multiply(rest); }
    this.moving = abs(this.speed); this.phase[0] += st; this.strain = abs(inp.f) * .5; this.rpm = 850 + 900 * this.strain + (abs(this.speed) % 7) * 150; this.tip = [this.x + c * 2, this.y, this.z - s * 2];
  }
}
