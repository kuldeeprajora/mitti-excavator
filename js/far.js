// The whole 1.1 km world at 1 m resolution: heights, roads and trees baked by tools/bake_world.mjs.
// The simulated window is cut out of it; ground the player changed is written back when the window moves on.
import * as THREE from 'three';
import { HALF, DX, ORG } from './terrain.js';
import { WL, standing, RIVERLINE, LAKE2, lines } from './land.js';
import { U } from './world.js';
export const FS = 1120;
let H, bare, nor;
export const FAR = { trees: null, h(x, z) { if (!H) return 0; const a = Math.max(0, Math.min(FS - 1.01, x + FS / 2 - .5)), b = Math.max(0, Math.min(FS - 1.01, z + FS / 2 - .5)), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * FS + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + FS] * (1 - u) + H[k + FS + 1] * u) * v; }, bare: (x, z) => bare[Math.max(0, Math.min(FS - 1, Math.floor(z + FS / 2))) * FS + Math.max(0, Math.min(FS - 1, Math.floor(x + FS / 2)))] / 255 };
export async function loadFar() {
  const r = await fetch('assets/world/land.bin'); if (!r.ok) throw new Error('land ' + r.status); let b = await r.arrayBuffer(); const m = new Uint8Array(b, 0, 2);
  if (m[0] === 0x1f && m[1] === 0x8b) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const [S, nt] = new Uint32Array(b, 0, 2), n = S * S; let o = 8; const take = l => { const a = new Uint8Array(b, o, l); o += l; return a; }, d = take(n * 2); bare = take(n).slice(); const away = take(n), side = take(n), dash = take(n), field = take(n);
  FAR.trees = new Int16Array(b.slice(o, o + nt * 10)); H = new Float32Array(n); let row = 0;
  for (let j = 0, k = 0; j < S; j++) { let v = 0; for (let i = 0; i < S; i++, k++) { const q = (d[k] | d[k + n] << 8) << 16 >> 16; if (!i) { v = j ? row + q : q; row = v; } else v += q; v = v << 16 >> 16; H[k] = v / 200; } }
  const tex = (a, f, t, lin) => { const x = new THREE.DataTexture(a, S, S, f, t); x.minFilter = lin ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter; x.magFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; x.generateMipmaps = !!lin; if (lin) x.anisotropy = 4; x.needsUpdate = true; return x; };
  const f1 = new Uint8Array(n * 4); nor = new Uint8Array(n * 4); for (let k = 0; k < n; k++) { f1[k * 4] = away[k]; f1[k * 4 + 1] = side[k] + 128 & 255; f1[k * 4 + 2] = dash[k] + 128 & 255; f1[k * 4 + 3] = field[k]; }
  shade(0, 0, S, S); U.F0.value = tex(H, THREE.RedFormat, THREE.FloatType); U.F1.value = tex(f1, THREE.RGBAFormat, THREE.UnsignedByteType, 1); U.F2.value = tex(nor, THREE.RGBAFormat, THREE.UnsignedByteType, 1); FAR.H = H; FAR.f1 = f1; const h0 = H.slice(), b0 = bare.slice(); let touched = false; FAR.touch = () => touched = true; FAR.fresh = () => { if (!touched) return; touched = false; H.set(h0); bare.set(b0); shade(0, 0, S, S); U.F0.value.needsUpdate = U.F2.value.needsUpdate = true; };
}
function shade(i0, j0, i1, j1) { const S = FS; for (let j = Math.max(0, j0); j < Math.min(S, j1); j++) for (let i = Math.max(0, i0); i < Math.min(S, i1); i++) { const k = j * S + i, x = H[i ? k - 1 : k] - H[i < S - 1 ? k + 1 : k], z = H[j ? k - S : k] - H[j < S - 1 ? k + S : k], l = 1 / Math.hypot(x, 2, z); nor[k * 4] = 127.5 + 127 * x * l; nor[k * 4 + 1] = 127.5 + 127 * z * l; nor[k * 4 + 2] = bare[k]; nor[k * 4 + 3] = 255; } }
// Tiles left behind by the window: [I, J, firm + loose, disturbed]
export function keepEdits(list) {
  for (const [I, J, bs, ds] of list) { const x0 = I * 3.2 + FS / 2, z0 = J * 3.2 + FS / 2; for (let j = Math.ceil(z0 - .5); j + .5 < z0 + 3.2; j++) for (let i = Math.ceil(x0 - .5); i + .5 < x0 + 3.2; i++) { if (i < 0 || j < 0 || i >= FS || j >= FS) continue; const c = Math.min(15, ((j + .5 - z0) / DX) | 0) * 16 + Math.min(15, ((i + .5 - x0) / DX) | 0), k = j * FS + i; H[k] = bs[c] + bs[c + 256]; bare[k] = ds[c] * 255; } shade(Math.floor(x0) - 1, Math.floor(z0) - 1, Math.floor(x0) + 6, Math.floor(z0) + 6); }
  if (list.length) FAR.touch(); if (list.length) U.F0.value.needsUpdate = U.F2.value.needsUpdate = true;
}
// Tars a dirt road, or takes the tar off again, in the picture of the distant land.
export function tarRoad(r, on) {
  if (!!r.paved === on) return; r.paved = +on; if (!FAR.f1) return; const f1 = FAR.f1, S = FS, cl = (v, a, b) => Math.max(a, Math.min(b, v));
  for (const [X, Z] of r.line) for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const a = Math.floor(X + S / 2) + i, b = Math.floor(Z + S / 2) + j; if (a < 0 || b < 0 || a >= S || b >= S) continue; const k = b * S + a, L = lines(a - S / 2 + .5, b - S / 2 + .5), f = 3.2 / L.halfTar; f1[k * 4] = cl(L.tar * f / 6, 0, 1) * 255; f1[k * 4 + 1] = Math.trunc(cl(L.tar * f * L.sgn / 2, -1, 1) * 127) + 128; f1[k * 4 + 2] = (L.tar < 6 ? Math.trunc(Math.cos(L.along * Math.PI / 4) * 127) : 0) + 128; }
  U.F1.value.needsUpdate = true;
}
// Standing water outside the simulated window.
export const farWater = (x, z, h) => h < WL && standing(x, z) > -50 ? WL - h : 0;

// Nested grid around the window. Its lines lie on fixed world positions, so nothing swims when the window moves.
export function farGrid() {
  const out = [HALF - .7, HALF - .3], add = (to, st) => { while (out[out.length - 1] < to - .01) out.push(out.length === 2 ? 56 : out[out.length - 1] + st); }; add(64, 1); add(96, 2); add(160, 4); add(352, 8); add(1056, 16);
  const mid = []; for (let i = 1; i < 54; i++) mid.push(-out[0] + 2 * out[0] * i / 54); const c = [...out.slice().reverse().map(v => -v), ...mid, ...out], M = c.length, a = out.length - 1, b = a + 54, p = new Float32Array(M * M * 3), sk = new Float32Array(M * M);
  for (let j = 0, k = 0; j < M; j++) for (let i = 0; i < M; i++, k++) { p[k * 3] = c[i]; p[k * 3 + 2] = c[j]; sk[k] = i >= a && i <= b && j >= a && j <= b ? 1 : 0; }
  const pos = new THREE.BufferAttribute(p, 3), ska = new THREE.BufferAttribute(sk, 1), nr = new THREE.BufferAttribute(new Float32Array(M * M * 3), 3), cut = [0, a - 32, a, b, b + 32, M - 1], G = [];
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { if (x === 2 && y === 2) continue; const ix = []; for (let j = cut[y]; j < cut[y + 1]; j++) for (let i = cut[x]; i < cut[x + 1]; i++) { const k = j * M + i; ix.push(k, k + M, k + 1, k + 1, k + M, k + M + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', pos); g.setAttribute('normal', nr); g.setAttribute('skirt', ska); g.setIndex(ix); const x0 = c[cut[x]], x1 = c[cut[x + 1]], z0 = c[cut[y]], z1 = c[cut[y + 1]]; g.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, 40, (z0 + z1) / 2), Math.hypot(x1 - x0, z1 - z0) / 2 + 60); G.push(g); }
  return G;
}
// River ribbon, the south lake and the site lake as plain surfaces. vel: how the water looks to be moving.
export function waterGeo() {
  const p = [], v = [], ix = [], R = RIVERLINE, W = [-19, -9, 0, 9, 19]; R.forEach((q, i) => { const a = R[Math.max(0, i - 1)], b = R[Math.min(R.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / l, dz = (b[1] - a[1]) / l; for (const w of W) { p.push(q[0] - dz * w, WL, q[1] + dx * w); const s = .75 * (1 - (w / 19) ** 2); v.push(dx * s, dz * s); } if (i) for (let k = 0; k < 4; k++) { const o = (i - 1) * 5 + k; ix.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); } });
  const disc = (x, z, rx, rz, y) => { const o = p.length / 3; p.push(x, y, z); v.push(0, 0); for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.2832; p.push(x + Math.cos(a) * rx, y, z + Math.sin(a) * rz); v.push(0, 0); if (i) ix.push(o, o + i, o + i + 1); } }; disc(LAKE2.x, LAKE2.z, LAKE2.r + 14, LAKE2.r + 14, WL); disc(2, -20, 34, 17, -.35);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('vel', new THREE.Float32BufferAttribute(v, 2)); g.setIndex(ix); return g;
}
export { ORG };
