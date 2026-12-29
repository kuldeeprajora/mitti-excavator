// Cars, buses and lorries that keep to the left lane and stop for whatever stands in their way.
import * as THREE from 'three';
import { ROADS } from './land.js';
import { bake, glb } from './places.js';
const PAINT = [[.55, .02, .02], [.75, .75, .74], [.02, .08, .3], [.03, .03, .035], [.6, .35, .02], [.1, .25, .2]];
export class Traffic {
  constructor(scene, renderer, n, detail) { this.detail = detail; this.renderer = renderer; this.cars = []; this.scene = scene; this.load(renderer, n).catch(e => console.warn('traffic', e)); }
  async load(renderer, n) {
    const T = [['estate-car', 4.7, 13], ['delivery-van', 5.9, 12], ['city-bus', 12.4, 10], ['cement-mixer-truck', 9.5, 9.5], ['semi-truck', 20, 9.5], ['estate-car', 4.7, 14], ['delivery-van', 5.9, 11], ['estate-car', 4.7, 12]], cache = {};
    for (let i = 0; i < n; i++) { const [name, len, v] = T[i % T.length]; const o = new THREE.Group(), paint = PAINT[i % PAINT.length]; const dress = async l => { const parts = await (cache[name + l] ||= glb(renderer, name + '-' + l).then(g => bake(g))), q = new THREE.Group(); for (const { g, m } of parts) { let mat = m; if (/^paint/.test(m.name)) { mat = m.clone(); mat.color.setRGB(...paint); } const b = new THREE.Mesh(g, mat); b.castShadow = !m.transparent && l < 2; b.receiveShadow = true; if (m.transparent) b.layers.set(1); q.add(b); } o.add(q); return q; }; const far = await dress(2); o.visible = false; this.scene.add(o); // shown once update() has put it on its road
      const road = ROADS[[0, 0, 2, 0, 0, 1, 3, 2][i % 8]], c = { o, len, v, cur: 0, road, dir: i & 1 ? 1 : -1, s: road.len * ((i * .37 + .1) % 1), far, dress, y: 0, p: 0, x: 1e5, z: 1e5, yaw: 0 }; this.cars.push(c); await new Promise(r => setTimeout(r, 60)); }
  }
  at(road, s) { const L = road.line; let i = 1; s = Math.max(0, Math.min(road.len - .01, s)); for (; i < L.length - 1; i++) { const d = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); if (s <= d) break; s -= d; } const a = L[i - 1], b = L[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, s / d); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, (b[0] - a[0]) / d, (b[1] - a[1]) / d]; }
  spot(c, s) { const [x, z, dx, dz] = this.at(c.road, s), o = 1.65 * c.dir; return [x + dz * o, z - dx * o]; }
  update(dt, eye, h, machines, honk) {
    for (const c of this.cars) {
      const lim = c.road.name === 'Highway' ? 45 : 8, end = c.road.len - lim; let want = c.v; const F = c.s + c.dir * (c.len / 2 + 2), fx = Math.cos(c.yaw), fz = -Math.sin(c.yaw);
      for (const m of [...machines, ...this.cars]) { if (m === c) continue; const dx = m.x - c.x, dz = m.z - c.z, a = dx * fx + dz * fz, b = Math.abs(dx * fz - dz * fx), g = a - c.len / 2 - (m.len ? m.len / 2 : 3.4); if (a > 0 && g < 16 && b < (m.len ? 1.6 : 3.4)) { want = Math.min(want, Math.max(0, (g - 2) * .8)); if (!m.len && g < 7 && (c.horn = (c.horn || 0) - dt) < 0) { c.horn = 5 + Math.random() * 5; honk?.(Math.hypot(c.x - eye.x, c.z - eye.z)); } } }
      // lift off the throttle in bends
      const [, , ax, az] = this.at(c.road, c.s), [, , bx, bz] = this.at(c.road, c.s + c.dir * 14); want *= .45 + .55 * Math.max(0, ax * bx + az * bz) ** 6; c.cur += Math.max(-7 * dt, Math.min(2 * dt, want - c.cur)); c.s += c.dir * c.cur * dt;
      if (c.s > end || c.s < lim) { c.dir *= -1; c.s = Math.max(lim, Math.min(end, c.s)); }
      const f = this.spot(c, c.s + c.dir * c.len * .3), r = this.spot(c, c.s - c.dir * c.len * .3), hf = h(...f), hr = h(...r); c.x = (f[0] + r[0]) / 2; c.z = (f[1] + r[1]) / 2; c.yaw = Math.atan2(-(f[1] - r[1]), f[0] - r[0]); c.speed = c.cur;
      const d = Math.hypot(c.x - eye.x, c.z - eye.z); c.o.visible = d < 420; if (!c.o.visible) continue; const close = d < (this.detail ? 48 : 26); if (close && !c.asked) { c.asked = 1; c.dress(this.detail > 1 && c.len < 13 ? 0 : 1).then(q => c.near = q).catch(e => console.warn(e)); } if (c.near) { c.near.visible = close; c.far.visible = !close; } const k = c.set ? 1 - Math.exp(-dt * 9) : 1; c.set = 1; c.y += ((hf + hr) / 2 - c.y) * k; c.p += (Math.atan2(hf - hr, c.len * .6) - c.p) * k; c.o.position.set(c.x, c.y, c.z); c.o.rotation.set(-c.p, c.yaw + Math.PI / 2, 0, 'YXZ');
    }
  }
}
