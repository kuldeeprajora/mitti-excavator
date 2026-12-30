// Nothing is sent to the GPU unless it can change the picture:
//  frustum    instances outside the camera's view are left out, unless their shadow falls into it
//  occlusion  things completely behind a hill or a building are left out
//  backface   closed models draw only the side that faces the camera (see closed())
//  distance   small parts are left out once they are thinner than a fraction of a pixel
// Portals are for rooms seen through doorways. This is an open landscape without rooms, so there are none.
import * as THREE from 'three';
import { HALF, ORG, N, DX } from './terrain.js';
const { abs, min, max, hypot, sqrt, atan2, asin, sin, cos, PI, tan } = Math, V3 = THREE.Vector3, planes = Array.from({ length: 6 }, () => new Float64Array(4)), pm = new THREE.Matrix4(), fr = new THREE.Frustum(), t1 = new V3(), t2 = new V3();
const eye = new V3(), sun = new V3(), focus = new V3(), was = { p: new V3(1e6, 0, 0), q: new THREE.Quaternion(), f: 0 }; let ground = () => 0, pace = 0, LIGHT = 31; // half the diagonal of the square that the sun's shadow map covers
export const cull = { wide: null /* the wide, coarse shadow map for everything further away: { cam, at, r } */, on: true, stats: { all: 0, drawn: 0, hidden: 0 } };
const later = new Uint16Array(65536), middle = new Uint16Array(65536);
export const occluders = [], flocks = new Set();

/* ---- tests. The view is a little wider than the screen, so that turning the camera never shows a gap. */
const SLACK = 1.2;
function seen(x, y, z, r) { for (let i = 0; i < 6; i++) { const p = planes[i]; if (p[0] * x + p[1] * y + p[2] * z + p[3] < -r - SLACK) return false; } return true; }
function lit(x, y, z, r) { const a = x - focus.x, b = y - focus.y, c = z - focus.z, d = a * sun.x + b * sun.y + c * sun.z; return hypot(a - sun.x * d, b - sun.y * d, c - sun.z * d) < LIGHT + r; }
// Follows the shadow down to the ground and asks whether any of it could be on screen.
function broad(x, y, z, r) { const w = cull.wide; return w && hypot(x - w.at.x, z - w.at.z) < w.r + r; }
function shades(x, y, z, r) { if (!lit(x, y, z, r) && !broad(x, y, z, r)) return false; const far = min(70, (y + r - ground(x, z) + 3) / max(.12, sun.y)), st = max(1.5, r); for (let t = 0; t <= far + st; t += st) if (seen(x - sun.x * t, y - sun.y * t, z - sun.z * t, r * 1.2)) return true; return false; }
function behindLand(x, y, z, r, d) {
  const top = y + r, dx = (x - eye.x) / d, dz = (z - eye.z) / d, end = d - r - 2.5, step = max(3, d / 18);
  for (const s of [0, -1, 1]) { const X = x - dz * r * s, Z = z + dx * r * s; let hid = false; for (let t = min(12, d * .3); t < end; t += step) { const k = t / d, h = ground(eye.x + (X - eye.x) * k, eye.z + (Z - eye.z) * k); if (h - .5 > eye.y + (top - eye.y) * k) { hid = true; break; } } if (!hid) return false; }
  return true;
}
function behindHouse(x, y, z, r, d) {
  const a = atan2(z - eye.z, x - eye.x), w = asin(min(1, r / d)), near = d - r, up = y + r - eye.y, need = up / (up > 0 ? near : d + r);
  for (const o of occluders) { if (o.off) continue; if (o.far + 1 > near) continue; const m = atan2(sin(a - o.mid), cos(a - o.mid)); if (m - w > o.lo && m + w < o.hi && need < o.rise) return true; }
  return false;
}
export function hidden(x, y, z, r, slack = 1.2 + pace * .3) { r += slack; const d = hypot(x - eye.x, z - eye.z); return d > 30 + r && (behindHouse(x, y, z, r, d) || behindLand(x, y, z, r, d)); }
function faceHouses() { // where each building stands as seen from here: its narrowest outline and its lowest roof line
  for (const o of occluders) { const dx = o.x - eye.x, dz = o.z - eye.z, d = hypot(dx, dz); o.off = d > 220 || d < hypot(o.a, o.b) + 1.5; if (o.off) continue; o.mid = atan2(dz, dx); o.lo = 9; o.hi = -9; o.far = 0; let n = 1e9; for (const s of [-1, 1]) for (const t of [-1, 1]) { const X = dx + o.a * s * o.c + o.b * t * o.s, Z = dz - o.a * s * o.s + o.b * t * o.c, q = atan2(Z, X), e = atan2(sin(q - o.mid), cos(q - o.mid)), h = hypot(X, Z); o.lo = min(o.lo, e); o.hi = max(o.hi, e); o.far = max(o.far, h); n = min(n, h); } const up = o.top - eye.y; o.rise = up / (up > 0 ? o.far : n); }
}
export const building = (x, z, r, a, b, base, h) => occluders.push({ x, z, c: cos(r), s: sin(r), a: a * .8, b: b * .8, top: base + h * .55 });

/* ---- many copies of one model */
export class Flock {
  constructor(meshes, cap) { this.meshes = meshes; this.all = new Float32Array(cap * 16); this.balls = new Float32Array(cap * 4); this.shown = new Uint16Array(cap); this.n = this.k = 0; this.items = []; this.turn = 0; this.shadow = meshes.some(m => m.castShadow); const s = new THREE.Sphere(); let R = 0; const c = new V3(), box = new THREE.Box3(); for (const m of meshes) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox); } box.getCenter(c); for (const m of meshes) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) R = max(R, t1.fromBufferAttribute(p, i).distanceTo(c)); } this.c = c; this.R = R; this.dark = 0; if (this.shadow) for (const m of meshes) { m.onBeforeShadow = (a, b, c, d) => { m.count = d === cull.wide?.cam ? this.broad : this.dark; }; m.onAfterShadow = () => { m.count = this.k; }; } this.tris = meshes.reduce((t, m) => t + (m.geometry.index?.count || m.geometry.attributes.position.count) / 3, 0); flocks.add(this); }
  put(i, matrix, item) { matrix.toArray(this.all, i * 16); this.items[i] = item; const e = matrix.elements, c = this.c, b = i * 4, B = this.balls; B[b] = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]; B[b + 1] = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]; B[b + 2] = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]; B[b + 3] = this.R * sqrt(max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])) + .1; }
  done(n) { this.n = n; this.fresh = true; }
  // occlusion is looked up for a few copies at a time and remembered
  scan(budget) { let n = min(this.n, budget); for (let q = 0; q < n; q++) { const i = this.turn = (this.turn + 1) % this.n, b = i * 4, B = this.balls, it = this.items[i], v = hidden(B[b], B[b + 1], B[b + 2], B[b + 3]); if (it && it.hid !== v) { it.hid = v; this.fresh = true; } } return n; }
  // whatever is left out has to come back at once when the view opens up
  recheck() { if (!this.items[0]) return; const B = this.balls; for (let i = 0; i < this.n; i++) { const it = this.items[i], b = i * 4; if (it.hid && !hidden(B[b], B[b + 1], B[b + 2], B[b + 3], .6)) { it.hid = false; this.fresh = true; } } }
  // copies that reach into the shadow map come first, so that the shadow pass can stop after them
  update(moved) {
    if (!moved && !this.fresh) return; const B = this.balls, rest = later, mid = middle; let k = 0, l = 0, n = 0, same = !this.fresh; this.fresh = false;
    for (let i = 0; i < this.n; i++) { const b = i * 4, x = B[b], y = B[b + 1], z = B[b + 2], r = B[b + 3]; if (cull.on && !((!this.items[i]?.hid && seen(x, y, z, r)) || this.shadow && shades(x, y, z, r))) continue; if (cull.on && this.shadow && !lit(x, y, z, r)) { if (broad(x, y, z, r)) mid[n++] = i; else rest[l++] = i; continue; } if (this.shown[k] !== i) { this.shown[k] = i; same = false; } k++; }
    const dark = k; for (let q = 0; q < n; q++, k++) if (this.shown[k] !== mid[q]) { this.shown[k] = mid[q]; same = false; } this.broad = k; for (let q = 0; q < l; q++, k++) if (this.shown[k] !== rest[q]) { this.shown[k] = rest[q]; same = false; }
    this.dark = dark; if (same && k === this.k) return; this.k = k;
    for (const m of this.meshes) { const to = m.instanceMatrix.array; for (let i = 0; i < k; i++) { const a = this.shown[i] * 16; for (let q = 0; q < 16; q++) to[i * 16 + q] = this.all[a + q]; } m.count = k; m.visible = k > 0; if (k) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, k * 16); m.instanceMatrix.needsUpdate = true; } }
  }
}

/* ---- grass and clods. The shader wraps them around a moving centre, so they are sorted into cells that wrap the same way. */
export function wrapped(R, cells, count, base, make) {
  const list = []; for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) { const n = Math.floor(count / cells / cells), r = new Float32Array(n * 4); for (let k = 0; k < n; k++) { r[k * 4] = (i + Math.random()) / cells; r[k * 4 + 1] = (j + Math.random()) / cells; r[k * 4 + 2] = Math.random(); r[k * 4 + 3] = Math.random(); } const g = new THREE.InstancedBufferGeometry(); for (const a in base.attributes) g.setAttribute(a, base.attributes[a]); g.index = base.index; g.setAttribute('rnd', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new V3(), 1e6); const o = make(g); o.frustumCulled = true; list.push({ o, i: (i + .5) / cells, j: (j + .5) / cells }); }
  const half = R / cells / 2;
  // tall: how far the ground may rise or fall inside one cell. keep(x, z, half) can leave out cells with nothing in them.
  return { list, follow(cx, cz, tall, keep) { for (const c of list) { const w = (f, c0) => { const q = f - c0 / R; return c0 + (q - Math.floor(q) - .5) * R; }, x = w(c.i, cx), z = w(c.j, cz), s = c.o.geometry.boundingSphere, dx = max(0, abs(x - cx) - half), dz = max(0, abs(z - cz) - half); c.x = x; c.z = z; s.center.set(x, ground(x, z), z); s.radius = cull.on ? half * 1.4143 + tall : 1e6; c.o.visible = !cull.on || dx * dx + dz * dz < R * R / 4 && (!keep || keep(x, z, half)); } } };
}
// Is there any loose soil here for clods to lie on?
export function soilIn(T0, x, z, half) { if (!T0) return true; const a = max(0, Math.floor((x - half - ORG.x + HALF) / DX)), b = min(N - 1, Math.ceil((x + half - ORG.x + HALF) / DX)), c = max(0, Math.floor((z - half - ORG.z + HALF) / DX)), d = min(N - 1, Math.ceil((z + half - ORG.z + HALF) / DX)); for (let j = c; j <= d; j += 2) for (let i = a; i <= b; i += 2) if (T0[(j * N + i) * 4 + 2] > .015) return true; return false; }

/* ---- machines, props and traffic: too small to see, or behind something */
const kept = new WeakMap(); let turn = 0;
function show(o, on) { let k = kept.get(o); if (!k) { if (on) return; kept.set(o, k = { mask: o.layers.mask, off: false }); } if (on === !k.off) return; if (on) { o.layers.mask = k.mask; k.off = false; } else { k.mask = o.layers.mask; o.layers.mask = 0; k.off = true; } }
function size(g) { if (g.userData.thin === undefined) { g.computeBoundingBox(); const v = g.boundingBox.getSize(new V3()).toArray().sort((a, b) => a - b); g.userData.thin = v[1]; g.userData.long = v[2]; } return g.userData; }
function part(root, px) {
  root.getWorldPosition(t1); const d = t1.distanceTo(eye), far = d - 12, own = root.userData; if (own.reach === undefined || own.kids !== root.children.length) { own.kids = root.children.length; let r = 0; root.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const s = o.geometry.boundingSphere; r = max(r, t2.copy(s.center).applyMatrix4(o.matrixWorld).distanceTo(t1) + s.radius * o.matrixWorld.getMaxScaleOnAxis()); } }); own.reach = min(r || 6, 16); }
  const gone = cull.on && d > 45 && !lit(t1.x, t1.y, t1.z, own.reach + 4) && hidden(t1.x, t1.y, t1.z, own.reach); if (gone) cull.stats.hidden++;
  root.traverse(o => { if (!o.isMesh) return; if (gone) return show(o, false); if (!cull.on || far < 15 || o.isInstancedMesh || o.isSkinnedMesh || !o.geometry.attributes.position) return show(o, true); const s = size(o.geometry), k = o.matrixWorld.getMaxScaleOnAxis() * px / far; show(o, s.long * k > 1.4 && s.thin * k > .3); });
}

/* ---- once per frame, after the camera has moved */
let last = 0, lap = 0;
export function update(dt, cam, light, target, h, high, roots) {
  ground = h; eye.copy(cam.position); sun.copy(light).normalize(); focus.copy(target); cam.updateMatrixWorld(); fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); fr.planes.forEach((p, i) => { const q = planes[i]; q[0] = p.normal.x; q[1] = p.normal.y; q[2] = p.normal.z; q[3] = p.constant; });
  const step = was.p.distanceTo(eye); if (dt > 0) pace = min(30, max(pace * .97, step > 20 ? 0 : step / dt)); const moved = step > .02 || 1 - abs(was.q.dot(cam.quaternion)) > 1e-7 || was.f !== cam.fov || was.on !== cull.on || was.x !== focus.x || was.z !== focus.z; if (moved) { was.p.copy(eye); was.q.copy(cam.quaternion); was.f = cam.fov; was.on = cull.on; was.x = focus.x; was.z = focus.z; }
  if (moved && cull.on) { faceHouses(); for (const f of flocks) f.recheck(); }
  if ((lap -= dt) <= 0) { lap = .2; cull.stats.hidden = 0; const px = high / 2 / tan(cam.fov * PI / 360); for (const r of roots()) if (r?.visible) part(r, px); }
  let left = 90; const L = [...flocks]; if (cull.on) for (let i = 0; i < L.length && left > 0; i++) { const f = L[last = (last + 1) % L.length]; if (f.n && f.items[0] && f.tris * f.n > 1500) left -= f.scan(min(left, 45)); }
  let all = 0, drawn = 0; for (const f of flocks) { f.update(moved); all += f.n; drawn += f.k; } cull.stats.all = all; cull.stats.drawn = drawn;
}

// True when a model is a set of closed shells that all face outwards. Then the far side can never be seen.
export function closed(g) {
  const p = g.attributes.position, ix = g.index; if (!ix || ix.count > 90000) return false; const ids = new Map(), id = new Uint32Array(p.count); for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 2000)},${Math.round(p.getY(i) * 2000)},${Math.round(p.getZ(i) * 2000)}`; let v = ids.get(k); if (v === undefined) ids.set(k, v = ids.size); id[i] = v; }
  const n = ids.size, up = Uint32Array.from({ length: n }, (_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, edge = new Map(); for (let i = 0; i < ix.count; i += 3) { const t = [id[ix.getX(i)], id[ix.getX(i + 1)], id[ix.getX(i + 2)]]; if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue; for (let q = 0; q < 3; q++) { const a = t[q], b = t[(q + 1) % 3], k = min(a, b) * n + max(a, b); edge.set(k, (edge.get(k) || 0) + (a < b ? 1 : -1)); up[root(a)] = root(b); } } for (const v of edge.values()) if (v) return false;
  const vol = new Map(), a = new V3(), b = new V3(), c = new V3(); for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)); b.fromBufferAttribute(p, ix.getX(i + 1)); c.fromBufferAttribute(p, ix.getX(i + 2)); const r = root(id[ix.getX(i)]); vol.set(r, (vol.get(r) || 0) + a.dot(b.cross(c))); } for (const v of vol.values()) if (v < -1e-7) return false; return true;
}
