// Bakes the 1.1 km world into assets/world/land.bin. Run again after changing js/land.js or js/terrain.js.
import { gzipSync } from 'node:zlib'; import { writeFileSync } from 'node:fs';
import { baseHeight, disturbed, ORG, noise } from '../js/terrain.js';
import { lines, FIELDS, forest, plotShape } from '../js/land.js';
const S = 1120, n = S * S, H = new Float32Array(n), h = new Int16Array(n), bare = new Uint8Array(n), away = new Uint8Array(n), side = new Int8Array(n), dash = new Int8Array(n), field = new Uint8Array(n);
let r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647, cl = (x, a, b) => Math.max(a, Math.min(b, x));
for (let j = 0, k = 0; j < S; j++) for (let i = 0; i < S; i++, k++) {
  const x = i + .5 - S / 2, z = j + .5 - S / 2; H[k] = baseHeight(x, z, false) + plotShape(x, z); h[k] = cl(Math.round(H[k] * 200), -32767, 32767); bare[k] = disturbed(x, z) * 255;
  const L = lines(x, z, true), f = 3.2 / L.halfTar; away[k] = cl(L.tar * f / 6, 0, 1) * 255; side[k] = cl(L.tar * f * L.sgn / 2, -1, 1) * 127; dash[k] = L.tar < 6 ? Math.cos(L.along * Math.PI * 2 / 8) * 127 : 0;
  for (const c of FIELDS) if (Math.abs(x - c.x) < c.w / 2 && Math.abs(z - c.z) < c.l / 2) field[k] = c.crop === 'wheat' ? 255 : 128;
}
const trees = []; const seen = new Map(), key = (x, z) => Math.floor(x / 3) + ',' + Math.floor(z / 3);
// 0 pine (hills), 1 alder, 2 plane, 3 acacia (dry open ground)
const kind = (r, x, z) => { const hill = Math.max(Math.abs(x), Math.abs(z)) > 380; return r < (hill ? .45 : .06) ? 0 : r < .62 ? 1 : r < .80 ? 2 : 3; };
for (let t = 0; t < 90000 && trees.length < 11000 * 5; t++) { const x = (rnd() - .5) * 1090, z = (rnd() - .5) * 1090, f = forest(x, z), e = Math.max(Math.abs(x), Math.abs(z)); if (rnd() > f * (e > 440 ? 1 : .8) || seen.has(key(x, z))) continue; seen.set(key(x, z), 1); const edge = f < .5; trees.push(Math.round(x * 50), Math.round(z * 50), Math.round((edge && rnd() < .5 ? .3 + rnd() * .35 : .7 + rnd() * .55) * 1000), kind(rnd(), x, z), Math.floor(rnd() * 628)); }
const delta = a => { const d = new Int16Array(a.length); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i; d[k] = a[k] - (i ? a[k - 1] : j ? a[k - S] : 0); } const u = new Uint8Array(d.buffer), o = new Uint8Array(u.length); for (let i = 0; i < d.length; i++) { o[i] = u[i * 2]; o[i + d.length] = u[i * 2 + 1]; } return o; };
const tr = new Int16Array(trees), head = new Uint32Array([S, trees.length / 5]), out = Buffer.concat([head, delta(h), bare, away, side, dash, field, tr].map(a => Buffer.from(a.buffer, a.byteOffset, a.byteLength))), z = gzipSync(out, { level: 9 });
writeFileSync(new URL('../assets/world/land.bin', import.meta.url), z); console.log('trees', trees.length / 5, 'raw', (out.length / 1e6).toFixed(1), 'MB, packed', (z.length / 1e6).toFixed(2), 'MB');
