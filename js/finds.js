// Things hidden in the soil. A rare one turns up while digging undisturbed ground, right where the teeth cut.
// It is a normal physical body: half buried at first, then it can be pushed, rolled, lifted, loaded and carried.
import * as THREE from 'three';
import { QUARRY, LAKE2, PLACES, FIELDS, lines } from './land.js';
import { fbm, noise } from './terrain.js';
const { sin, cos, PI, hypot, abs, min, max, random } = Math, V2 = THREE.Vector2, V3 = THREE.Vector3;
export const SHOP = { name: 'Curio shop', x: -128, z: 178, r: 15 };
// weights: how likely each kind is once something is found
export const KINDS = {
  pot: { name: 'Pot of old coins', value: 90 }, lamp: { name: 'Brass oil lamp', value: 80 }, bell: { name: 'Bronze bell', value: 130 }, ammonite: { name: 'Ammonite fossil', value: 170 },
  amethyst: { name: 'Amethyst cluster', value: 230 }, nugget: { name: 'Gold nugget', value: 420 }, meteorite: { name: 'Meteorite', value: 700 },
};
const MIX = { quarry: { ammonite: 4, amethyst: 3, nugget: 2, meteorite: .4 }, water: { pot: 3, nugget: 2, bell: 1.4 }, village: { pot: 4, lamp: 3, bell: 2 }, farm: { pot: 3, lamp: 2, ammonite: 1 }, wild: { ammonite: 3, amethyst: 2, pot: 1.2, meteorite: .5 } };
// chance that one full bucket of untouched ground holds something, by place. About 2 in 100 on average.
const ODDS = { quarry: .032, water: .028, village: .025, wild: .018, farm: .014 };
export const zone = (x, z) => { if (hypot(x - QUARRY.x, z - QUARRY.z) < 60) return 'quarry'; if (lines(x, z).river < 42 || hypot(x - LAKE2.x, z - LAKE2.z) < LAKE2.r + 34 || hypot(x, z + 20) < 40) return 'water'; if (hypot(x + 150, z - 214) < 75 || hypot(x + 290, z - 62) < 40) return 'village'; if (FIELDS.some(f => abs(x - f.x) < f.w / 2 + 6 && abs(z - f.z) < f.l / 2 + 6) || PLACES.some(p => p.id === 'farm' && hypot(x - p.x, z - p.z) < p.r)) return 'farm'; return 'wild'; };
export const chance = (x, z, mine) => ODDS[zone(x, z)] * (lines(x, z).road < lines(x, z).half ? .4 : 1) * (mine ? 2 : 1);

/* ---- models: smooth, dense meshes with baked grain */
const maps = new Map();
function grain(key, px, f, bump = 1.6) { // colour multiplier + normal map from one height function
  if (maps.has(key)) return maps.get(key); const h = new Float32Array(px * px), a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = a.height = b.width = b.height = px; const A = a.getContext('2d'), B = b.getContext('2d'), ia = A.createImageData(px, px), ib = B.createImageData(px, px);
  for (let j = 0, k = 0; j < px; j++) for (let i = 0; i < px; i++, k++) { const o = f(i / px, j / px); h[k] = o[0]; ia.data.set([o[1] * 255, o[2] * 255, o[3] * 255, 255], k * 4); }
  for (let j = 0, k = 0; j < px; j++) for (let i = 0; i < px; i++, k++) { const dx = (h[j * px + (i + 1) % px] - h[j * px + (i + px - 1) % px]) * bump * px / 64, dy = (h[((j + 1) % px) * px + i] - h[((j + px - 1) % px) * px + i]) * bump * px / 64, l = 1 / hypot(dx, dy, 1); ib.data.set([(-dx * l * .5 + .5) * 255, (dy * l * .5 + .5) * 255, (l * .5 + .5) * 255, 255], k * 4); }
  A.putImageData(ia, 0, 0); B.putImageData(ib, 0, 0); const map = new THREE.CanvasTexture(a), normalMap = new THREE.CanvasTexture(b); map.colorSpace = THREE.SRGBColorSpace; for (const t of [map, normalMap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } const r = { map, normalMap }; maps.set(key, r); return r;
}
// two copies faded into each other across the edge: fine, even grain that tiles
const loop = (u, v, s, o) => { const q = (a, b) => fbm(a * s * 2.4 + o, b * s * 2.4 + o * 1.7, 4), e = Math.max(0, u * 5 - 4), f = Math.max(0, v * 5 - 4), m = (a, b, k) => a + (b - a) * k; return m(m(q(u, v), q(u - 1, v), e), m(q(u, v - 1), q(u - 1, v - 1), e), f); };
const metal = (key, c, dirt, rough) => new THREE.MeshStandardMaterial({ ...grain(key, 256, (u, v) => { const n = loop(u, v, 2.2, 4), f = loop(u, v, 9, 11), k = max(0, min(1, (n - .5) * 5 + .3)); return [f * .5 - k * .15, c[0] + (dirt[0] - c[0]) * k + (f - .5) * .1, c[1] + (dirt[1] - c[1]) * k + (f - .5) * .1, c[2] + (dirt[2] - c[2]) * k + (f - .5) * .1]; }, .22), metalness: .85, roughness: rough });
const stone = (key, c, d) => new THREE.MeshStandardMaterial({ ...grain(key, 256, (u, v) => { const n = loop(u, v, 3, 2), f = loop(u, v, 14, 7), k = n * .7 + f * .3; return [k, ...c.map((q, i) => q + (d[i] - q) * max(0, min(1, (k - .3) * 2.4)))]; }, .5), roughness: .92 });
const lathe = (p, m, seg = 72) => { const c = new THREE.SplineCurve(p.map(q => new V2(...q))); return new THREE.Mesh(new THREE.LatheGeometry(c.getPoints(p.length * 7), seg), m); };
const rock = (r, amp, freq, seed, m, pit = 0) => { const g = new THREE.SphereGeometry(r, 96, 72), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const q = v.x * freq + seed, w = v.y * freq + seed * 2, e = v.z * freq; let n = fbm(q + e * .7, w - e * .6, 4) - .5 + (fbm(w + e, q - w * .5, 3) - .5) * .7; if (pit) { const c = noise(q * 1.7 + e, w * 1.7 - e); n -= pit * max(0, c - .5); } v.multiplyScalar(r * (1 + n * amp)); p.setXYZ(i, v.x, v.y * .8, v.z); } g.computeVertexNormals(); return new THREE.Mesh(g, m); };
const BUILD = {
  pot() {
    const G = new THREE.Group(), clay = stone('clay', [.52, .27, .16], [.70, .42, .27]), gold = metal('coin', [.86, .62, .22], [.35, .24, .12], .32); clay.side = THREE.DoubleSide;
    G.add(lathe([[.001, 0], [.09, .002], [.13, .03], [.19, .11], [.205, .18], [.175, .26], [.115, .305], [.105, .325], [.135, .355], [.145, .36], [.135, .35], [.095, .325], [.10, .30], [.15, .25]], clay)); const c = new THREE.CylinderGeometry(.030, .030, .006, 40, 1); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) { const m = new THREE.Mesh(c, gold), a = r() * 6.28, d = Math.sqrt(r()) * .105; m.position.set(cos(a) * d, .272 + r() * .035 + (.1 - d) * .32, sin(a) * d); m.rotation.set((r() - .5) * 1.5, r() * 3, (r() - .5) * 1.5); G.add(m); } return G;
  },
  bell() { const G = new THREE.Group(), m = metal('bronze', [.55, .37, .17], [.20, .36, .29], .42); m.side = THREE.DoubleSide; G.add(lathe([[.20, 0], [.212, .012], [.19, .05], [.155, .13], [.14, .23], [.125, .29], [.08, .325], [.03, .335], [.001, .335]], m, 96)); for (const [y, r] of [[.05, .191], [.075, .178], [.255, .137]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, .006, 14, 96), m); t.rotation.x = PI / 2; t.position.y = y; G.add(t); } const l = new THREE.Mesh(new THREE.TorusGeometry(.042, .013, 18, 48), m); l.position.y = .372; G.add(l); const k = new THREE.Mesh(new THREE.SphereGeometry(.036, 32, 24), m); k.position.y = .03; G.add(k); return G; },
  lamp() { const G = new THREE.Group(), m = metal('brass', [.80, .58, .23], [.30, .25, .13], .34); m.side = THREE.DoubleSide; G.add(lathe([[.001, 0], [.13, 0], [.135, .015], [.10, .035], [.045, .06], [.026, .10], [.045, .13], [.024, .165], [.022, .23], [.04, .255], [.022, .285], [.03, .32], [.09, .335], [.155, .365], [.165, .378], [.145, .372], [.08, .350], [.001, .346]], m, 96)); for (let i = 0; i < 5; i++) { const a = i * 2 * PI / 5, s = new THREE.Mesh(new THREE.SphereGeometry(.032, 28, 18), m); s.scale.set(1.5, .42, .8); s.position.set(cos(a) * .168, .371, sin(a) * .168); s.rotation.y = -a; G.add(s); } G.add(Object.assign(lathe([[.001, .34], [.02, .36], [.012, .41], [.028, .44], [.012, .47], [.001, .50]], m, 48))); return G; },
  ammonite() {
    const m = stone('fossil', [.36, .29, .22], [.68, .58, .44]), N = 760, R = 28, g = new THREE.BufferGeometry(), P = [], U = [], I = []; m.roughness = .62; // a shell that grows by the same factor every turn
    for (let i = 0; i <= N; i++) { const t = i / N, a = t * 4.1 * 2 * PI, k = Math.exp((a - 4.1 * 2 * PI) * .125) * .2, rib = 1 + .055 * Math.pow(abs(sin(a * 7.5)), .7), tube = k * .43 * rib; for (let j = 0; j <= R; j++) { const b = j / R * 2 * PI, q = k * .62 + cos(b) * tube; P.push(cos(a) * q, sin(b) * tube * .82, sin(a) * q); U.push(a * .8, j / R * 2); if (i < N && j < R) { const o = i * (R + 1) + j; I.push(o, o + 1, o + R + 1, o + 1, o + R + 2, o + R + 1); } } }
    const c = P.length / 3; P.push(...P.slice(-3 * (R + 1)).reduce((s, v, i) => { s[i % 3] += v / (R + 1); return s; }, [0, 0, 0])); U.push(0, 0); for (let j = 0; j < R; j++) I.push(c, N * (R + 1) + j + 1, N * (R + 1) + j); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); m.side = THREE.DoubleSide; const G = new THREE.Group(); G.add(new THREE.Mesh(g, m)); return G;
  },
  amethyst() {
    const G = new THREE.Group(), base = rock(.2, .5, 1.6, 3, stone('geode', [.30, .27, .27], [.52, .48, .45])), m = new THREE.MeshPhysicalMaterial({ color: 0x7a3fc0, roughness: .08, metalness: 0, clearcoat: 1, clearcoatRoughness: .05, emissive: 0x2a0a52, emissiveIntensity: .35, vertexColors: true, flatShading: true }); base.scale.y = .55; G.add(base); let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647, up = new V3(0, 1, 0);
    for (let i = 0; i < 64; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * .15, w = .012 + r() * .02 * (1.3 - d * 4), h = w * (3.4 + r() * 3), body = new THREE.CylinderGeometry(w * .94, w, h, 6, 1), tip = new THREE.ConeGeometry(w * .94, w * 1.5, 6, 1); for (const [q, y] of [[body, h / 2], [tip, h + w * .75]]) { q.translate(0, y, 0); const p = q.attributes.position, c = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const e = min(1, max(0, p.getY(k) / (h + w))); c.set([.9 - e * .25, .85 - e * .35, 1], k * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); const o = new THREE.Mesh(q, m); o.position.set(cos(a) * d, .075 - d * d * 2.2, sin(a) * d); o.quaternion.setFromUnitVectors(up, new V3(cos(a) * d * 5 + (r() - .5) * .3, 1, sin(a) * d * 5 + (r() - .5) * .3).normalize()); G.add(o); } } return G;
  },
  nugget() { const G = new THREE.Group(); G.add(rock(.13, .85, 2.3, 6, metal('gold', [.95, .69, .22], [.50, .33, .12], .3), .5)); return G; },
  meteorite() { const G = new THREE.Group(), m = metal('iron', [.20, .18, .17], [.33, .22, .15], .48); G.add(rock(.22, .5, 1.9, 12, m, 1.1)); return G; },
  // story: Harilal's box and the halves of his plan
  box() { const G = new THREE.Group(), m = metal('tin', [.20, .31, .33], [.42, .22, .12], .55), k = metal('brass', [.80, .58, .23], [.30, .25, .13], .34), slab = (w, h, d, r, mat, y) => { const s = new THREE.Shape(), a = w / 2 - r, b = d / 2 - r; s.absarc(a, b, r, 0, PI / 2); s.absarc(-a, b, r, PI / 2, PI); s.absarc(-a, -b, r, PI, 1.5 * PI); s.absarc(a, -b, r, 1.5 * PI, 2 * PI); const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelSize: .008, bevelThickness: .008, bevelSegments: 5, curveSegments: 12 }); g.rotateX(-PI / 2); const o = new THREE.Mesh(g, mat); o.position.y = y; G.add(o); return o; }; slab(.50, .20, .34, .03, m, .01); slab(.515, .055, .355, .035, m, .225); for (const x of [-.15, .15]) { const o = slab(.045, .10, .012, .004, k, .18); o.position.set(x, .18, .183); } const h = new THREE.Mesh(new THREE.TorusGeometry(.075, .010, 16, 48, PI), k); h.position.y = .29; G.add(h); return G; },
  plate() {
    const n = grain('plan', 512, (u, v) => { const c = [.50, .34, .17], d = [.22, .36, .30], w = loop(u, v, 2, 5), k = max(0, min(1, (w - .5) * 5)), x = u - .5, y = v - .5, r = hypot(x - .1, y), line = (q, t) => abs(q) < t ? 1 : 0; let e = line(r - .22, .008) + line(r - .15, .005) + (abs(r - .185) < .03 && cos(Math.atan2(y, x - .1) * 24) > .55 ? .7 : 0) + (x < -.12 ? line(y - .035 - sin(x * 9) * .03, .007) + line(y + .035 - sin(x * 9) * .03, .007) : 0) + (y > .33 && y < .41 && abs(x) < .36 && noise(x * 60 + 3, 4.5) > .45 ? .8 : 0) + line(max(abs(x), abs(y)) - .465, .006); e = min(1, e); return [.6 - e * .6 + loop(u, v, 10, 3) * .12, ...c.map((q, i) => (q + (d[i] - q) * k) * (1 - e * .6))]; }, .45), m = new THREE.MeshStandardMaterial({ ...n, metalness: .8, roughness: .4 }), G = new THREE.Group(), s = new THREE.Shape(); s.moveTo(-.27, -.19); s.lineTo(.25, -.19); for (let i = 0; i <= 24; i++) s.lineTo(.25 + sin(i * 1.9) * .012 + sin(i * .7) * .01, -.19 + i * .38 / 24); s.lineTo(-.27, .19);
    const g = new THREE.ExtrudeGeometry(s, { depth: .035, bevelSize: .006, bevelThickness: .006, bevelSegments: 4 }), p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / .56 + .5, p.getY(i) / .4 + .5); g.rotateX(-PI / 2); G.add(new THREE.Mesh(g, m)); return G;
  },
};
const ROUND = { nugget: 1, meteorite: 1, bell: 1, pot: 1, amethyst: 1 };

export class Finds {
  constructor(g) {
    this.g = g; this.list = []; this.models = {}; this.acc = 0; this.idle = 0; this.at = [0, 0, 0]; this.roll = random;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,236,190,1)'); q.addColorStop(.25, 'rgba(255,205,120,.45)'); q.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); this.glint = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  }
  model(k) { const o = (this.models[k] ||= (() => { const G = new THREE.Group(); G.add(BUILD[k]()); G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return G; })()).clone(); return o; }
  // y is the middle of the thing
  add(kind, x, y, z, q, o = {}) {
    const m = this.model(kind); m.position.set(0, 0, 0); m.updateMatrixWorld(true); const c = new THREE.Box3().setFromObject(m).getCenter(new V3()); if (q) m.quaternion.copy(q); m.position.set(x, y, z).sub(c.applyQuaternion(m.quaternion)); this.g.scene.add(m);
    const e = this.g.loose().addProp('find', { o: m, x, z, loose: true }, ROUND[kind] ? { round: 1 } : {}); const f = { kind, e, o: m, ...o }; if (!f.old) { const s = f.glint = new THREE.Sprite(this.glint); s.scale.setScalar(.01); s.layers.set(1); this.g.scene.add(s); } this.list.push(f); return f;
  }
  remove(f) { const i = this.list.indexOf(f); if (i >= 0) this.list.splice(i, 1); this.g.loose().removeProp(f.e); this.g.scene.remove(f.o); if (f.glint) this.g.scene.remove(f.glint); }
  clear() { for (const f of [...this.list]) this.remove(f); this.acc = 0; }
  held(f) { return !!(f.e.body?.held || f.e.body?.hand); }
  loaded(f) { return !!(f.e.body ? f.e.body.bed : f.e.cargo); }
  // soil the bucket has just cut out of untouched ground, in m³
  dug(firm) { if (firm < 1e-4) return; const t = this.g.M.tip; if (!t) return; this.acc += firm; this.idle = 0; this.at = [t[0], t[1], t[2]]; }
  scoop() {
    const v = min(1, this.acc / .4), [x, , z] = this.at; this.acc = 0; if (v < .25) return null; const st = this.g.open().state; st.scoops = (st.scoops || 0) + 1; if (this.roll() > chance(x, z, this.g.open().mine(x, z)) * v) return null;
    const w = Object.entries(MIX[zone(x, z)]), all = w.reduce((s, q) => s + q[1], 0); let r = random() * all, k = w[0][0]; for (const [n, p] of w) { if ((r -= p) < 0) { k = n; break; } } return this.reveal(k, x, z);
  }
  reveal(k, x, z) { const y = this.g.M.h(x, z), q = new THREE.Quaternion().setFromEuler(new THREE.Euler((random() - .5) * 1.1, random() * 6.28, (random() - .5) * 1.1)), f = this.add(k, x, y + .02, z, q); f.e.gy = y; this.g.sound.chime(); this.g.toast(this.g.tr('Something is in the soil: {0}', this.g.tr(KINDS[k].name))); const s = this.g.open().state; (s.found ||= {})[k] = (s.found[k] || 0) + 1; this.g.open().save(); return f; }
  update(dt) {
    const M = this.g.M; this.time = (this.time || 0) + dt; if (this.acc && (this.idle += dt) > .7) this.scoop();
    for (const f of [...this.list]) {
      if (f.glint) { const p = f.e.body?.p || f.o.position, d = this.g.eye().distanceTo(p), a = max(0, sin(this.time * 2.6)) ** 6; f.glint.position.copy(p); f.glint.position.y += .2; f.glint.scale.setScalar(max(.01, a * min(1.6, .25 + d * .035))); if (this.held(f) || this.loaded(f)) { this.g.scene.remove(f.glint); f.glint = null; if (!f.story) this.g.toast('Take it to the curio shop in Rampur'); } }
      if (f.story) continue; const x = f.e.o.x, z = f.e.o.z, V = this.g.player(); f.sell = hypot(x - SHOP.x, z - SHOP.z) < SHOP.r && hypot(V.x - SHOP.x, V.z - SHOP.z) < 30 && abs(V.speed || V.moving || 0) < .5 ? (f.sell || 0) + dt : 0; if (f.sell > 1.2) { this.remove(f); this.g.open().earn(KINDS[f.kind].value, tr2 => this.g.tr('{0} sold for {1}', this.g.tr(KINDS[f.kind].name), tr2)); }
    }
  }
  carrying() { return this.list.some(f => !f.story && (this.held(f) || this.loaded(f))); }
  save() { return this.list.filter(f => !f.story).map(f => { const p = f.e.body?.p || f.o.localToWorld(f.e.s.mid.clone()), q = f.o.quaternion; return [f.kind, ...[p.x, p.y, p.z, q.x, q.y, q.z, q.w].map(v => +v.toFixed(3)), this.held(f) || this.loaded(f) ? 1 : 0]; }); }
  resume(l) { this.clear(); for (const a of l || []) { if (!KINDS[a[0]]) continue; const f = this.add(a[0], a[1], a[2], a[3], new THREE.Quaternion(...a.slice(4, 8)), { old: a[8] }); if (a[8]) f.e.cargo = true; } }
}
