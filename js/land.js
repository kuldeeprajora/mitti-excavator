// The open world around the dam site: layout, roads, river and the height field built from them.
// Pure functions of position, shared by the page and both workers. Units are metres, north is -z.
import { noise, fbm, ss } from './noise.js';
const mix = (a, b, t) => a + (b - a) * t;
export const BOUND = 470;          // vehicles stop here
export const WL = -1.0;            // level of the river and the south lake
export const STEP = 32;            // the simulated window moves in steps of this size

export const RIVER = [[150,-560],[175,-360],[140,-240],[165,-120],[205,-20],[206,88],[210,180],[170,290],[120,380],[150,560]];
export const LAKE2 = { x: 330, z: 370, r: 62 };
export const BRIDGE = { x: 206, z: 90, half: 27.6, wide: 4.2, y: 1.25 };
export const QUARRY = { x: 40, z: -340, r: 48, deep: 8 };
// half: half width of the carriageway
export const ROADS = [
  { name: 'Highway', paved: 1, half: 3.6, p: [[-560,126],[-360,112],[-230,84],[-110,92],[0,92],[110,96],[170,90],[242,90],[340,74],[560,60]] },
  { name: 'North road', paved: 1, half: 3.2, p: [[-230,84],[-252,-40],[-212,-160],[-110,-232],[10,-256],[40,-282]] },
  { name: 'Village road', paved: 1, half: 3, p: [[-110,92],[-126,160],[-130,262],[-60,334],[50,326],[96,240],[110,96]] },
  { name: 'Hill road', paved: 1, half: 3.2, p: [[340,74],[352,-60],[330,-200],[262,-300]] },
  { name: 'Lake road', paved: 0, half: 2.8, p: [[340,74],[352,190],[312,292]] },
  { name: 'Site road', paved: 0, half: 3, p: [[0,45],[0,70],[0,92]] },
  { name: 'Village lane', paved: 0, half: 2.2, p: [[-128,214],[-176,222],[-206,206]] },
  { name: 'Farm track', paved: 0, half: 2.2, p: [[-60,334],[-20,270],[26,226],[96,240]] },
];
// Levelled ground. bare: how much of the grass is gone.
export const PLACES = [
  { id: 'village', name: 'Rampur village', x: -150, z: 214, r: 58, bare: .25 },
  { id: 'fuel', name: 'Fuel station', x: -52, z: 116, r: 20, bare: .9 },
  { id: 'depot', name: 'Machine depot', x: 288, z: 44, r: 34, bare: .9 },
  { id: 'farm', name: 'Farm', x: 26, z: 200, r: 30, bare: .5 },
  { id: 'school', name: 'School plot', x: -290, z: 62, r: 30, bare: .2 },
  { id: 'plotA', name: 'House plot', x: -196, z: 176, r: 17, bare: 1 },
  { id: 'plotB', name: 'Warehouse plot', x: 392, z: 30, r: 26, bare: 1 },
  { id: 'camp', name: 'Lake camp', x: 300, z: 296, r: 18, bare: .5 },
  { id: 'tank', name: "Harilal's tank", x: 139, z: 262, r: 21, bare: .35 },
];
// Crops grow here, on ploughed soil.
export const FIELDS = [
  { x: -30, z: 170, w: 56, l: 58, crop: 'wheat' }, { x: 62, z: 158, w: 44, l: 50, crop: 'corn' },
  { x: -66, z: 262, w: 60, l: 70, crop: 'wheat' }, { x: 30, z: 282, w: 50, l: 48, crop: 'corn' }, { x: -230, z: 262, w: 60, l: 60, crop: 'wheat' },
];

const CELL = 48, grid = new Map();
const put = (seg, m) => { const [a, b] = [seg.a, seg.b]; for (let i = Math.floor((Math.min(a[0], b[0]) - m) / CELL); i <= Math.floor((Math.max(a[0], b[0]) + m) / CELL); i++) for (let j = Math.floor((Math.min(a[1], b[1]) - m) / CELL); j <= Math.floor((Math.max(a[1], b[1]) + m) / CELL); j++) { const k = i * 4096 + j; (grid.get(k) || grid.set(k, []).get(k)).push(seg); } };
// Rounded corners: every polyline is resampled with a Catmull-Rom curve once.
export const curve = (p, step = 9) => { const o = []; for (let i = 0; i < p.length - 1; i++) { const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let k = 0; k < n; k++) { const t = k / n, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); o.push([f(0), f(1)]); } } o.push(p[p.length - 1]); return o; };
for (const r of ROADS) { r.line = curve(r.p); for (let i = 0; i + 1 < r.line.length; i++) put({ a: r.line[i], b: r.line[i + 1], road: r, s: r.len = (r.len || 0) + (i ? Math.hypot(r.line[i][0] - r.line[i - 1][0], r.line[i][1] - r.line[i - 1][1]) : 0) }, 30); }
export const RIVERLINE = curve(RIVER, 12); for (let i = 0; i + 1 < RIVERLINE.length; i++) put({ a: RIVERLINE[i], b: RIVERLINE[i + 1], river: 1 }, 75);
const near = { tar: 99, halfTar: 3.2, sgn: 1, along: 0, road: 99, half: 3, paved: 0, pavedAt: 99, river: 199 };
// Distance to the closest road edge line and to the middle of the river. Reuses one result object.
export function lines(x, z) {
  near.road = near.pavedAt = near.tar = 99; near.halfTar = 3.2; near.sgn = 1; near.river = 199; near.half = 3; near.paved = 0;
  const L = grid.get(Math.floor(x / CELL) * 4096 + Math.floor(z / CELL)); if (!L) return near;
  for (const s of L) { const ax = s.a[0], az = s.a[1], dx = s.b[0] - ax, dz = s.b[1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (s.river) { if (d < near.river) near.river = d; } else { if (d - s.road.half < near.road - near.half) { near.road = d; near.half = s.road.half; near.paved = s.road.paved; } if (s.road.paved && d - s.road.half < near.pavedAt) { near.pavedAt = d - s.road.half; near.tar = d; near.halfTar = s.road.half; near.sgn = (x - ax) * dz - (z - az) * dx > 0 ? 1 : -1; near.along = s.s + t * Math.hypot(dx, dz); } } }
  return near;
}
// Slow, smooth relief. Roads and levelled places sit directly on it, so they stay gentle.
export function relief(x, z) { return 1.5 + 21 * Math.max(0, fbm(x * .0042 + 7.3, z * .0042 + 3.1, 2) - .43); }
const smoothRelief = (x, z, river) => mix(relief(x, z), 1.15, ss(85, 30, river));
const PY = PLACES.map(p => { const n = lines(p.x, p.z); return smoothRelief(p.x, p.z, n.river); });

export function worldHeight(x, z) {
  const n = lines(x, z), river = n.river, road = n.road - n.half, e = Math.pow(x ** 6 + z ** 6, 1 / 6);
  const smooth = smoothRelief(x, z, river);
  let h = smooth + (fbm(x * .028 + 4, z * .028, 4) - .5) * 5 * ss(24, 80, river) + (fbm(x * .35, z * .35, 3) - .5) * .16;
  if (e > 360) h += ss(365, 560, e) * (55 + 95 * fbm(x * .009, z * .009, 4)) * ss(8, 230, road) * ss(18, 210, river);
  for (let i = 0; i < PLACES.length; i++) { const p = PLACES[i], dx = x - p.x, dz = z - p.z; if (Math.abs(dx) > p.r + 20 || Math.abs(dz) > p.r + 20) continue; h = mix(h, PY[i] + (h - smooth) * .05, ss(p.r + 18, p.r, Math.hypot(dx, dz))); }
  for (const f of FIELDS) { const d = Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2); if (d < 10) h = mix(h, smooth + .1, ss(10, 0, d)); }
  // open-cast quarry with two benches and a haul ramp from the north road
  const qx = x - QUARRY.x, qz = z - QUARRY.z, qd = Math.hypot(qx, qz);
  if (qd < 90) { const w = qd + (fbm(x * .16, z * .16, 3) - .5) * 5, top = mix(h, smoothRelief(QUARRY.x, QUARRY.z, 199), ss(80, 56, qd)), bench = -QUARRY.deep * (.5 * ss(QUARRY.r, QUARRY.r - 5, w) + .5 * ss(28, 23, w));
    const along = qz, ramp = -QUARRY.deep * Math.max(0, Math.min(1, (56 - along) / 46)); h = top + (along > 0 ? mix(bench, Math.max(ramp, -QUARRY.deep), ss(7.5, 5, Math.abs(qx))) : bench); }
  if (road < 16 && qd > 52) h = mix(h, smooth + .06, ss(13, 1.2, road) * ss(17, 24, river));
  if (river < 34) { const r = river + (fbm(x * .07, z * .07, 3) - .5) * 5; h = Math.min(h, mix(-3.6 + (h - smooth) * .4, h, ss(6, 16.5, r))); }
  const ld = Math.hypot(x - LAKE2.x, z - LAKE2.z); if (ld < LAKE2.r + 50) { const l = ld + (fbm(x * .04, z * .04, 3) - .5) * 26; h = mix(h, 1.1 + (h - smooth) * .15, ss(LAKE2.r + 44, LAKE2.r + 8, l)); h = Math.min(h, mix(-4.2, h, ss(LAKE2.r - 22, LAKE2.r + 4, l))); }
  return h;
}
// Level of standing water that belongs here, or -99.
export function standing(x, z) { return lines(x, z).river < 30 || Math.hypot(x - LAKE2.x, z - LAKE2.z) < LAKE2.r + 24 ? WL : -99; }
export function worldBare(x, z) {
  const n = lines(x, z), d = n.road - n.half, w = fbm(x * .3, z * .3, 3) - .5; let b = 0;
  if (!n.paved) b = ss(.7, -.3, d + w * 1.6); else b = .75 * ss(1.5, .4, d + w * 1.2);
  for (const p of PLACES) { const q = Math.hypot(x - p.x, z - p.z); if (q < p.r + 6) b = Math.max(b, p.bare * ss(p.r + 4, p.r - 4, q + w * 8)); }
  for (const f of FIELDS) if (Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2) < w * 1.2) b = 1;
  const q = Math.hypot(x - QUARRY.x, z - QUARRY.z); b = Math.max(b, ss(62, 52, q + w * 10));
  b = Math.max(b, ss(21, 16, n.river + w * 6), ss(LAKE2.r + 9, LAKE2.r, Math.hypot(x - LAKE2.x, z - LAKE2.z) + (fbm(x * .04, z * .04, 3) - .5) * 26));
  return Math.max(b, .85 * ss(.66, .72, fbm(x * .05 + 9, z * .05, 3)));
}
// 0..1 chance of forest. Nothing grows on roads, plots, fields or water.
export function forest(x, z) {
  const e = Math.max(Math.abs(x), Math.abs(z)); if (e < 56) return 0;
  const n = lines(x, z); if (n.road - n.half < 5 || n.river < 21) return 0;
  for (const p of PLACES) if (Math.hypot(x - p.x, z - p.z) < p.r + 3) return 0;
  for (const f of FIELDS) if (Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2) < 4) return 0;
  if (Math.hypot(x - QUARRY.x, z - QUARRY.z) < 62 || Math.hypot(x - LAKE2.x, z - LAKE2.z) < LAKE2.r + 14) return 0;
  return Math.min(1, .05 + ss(.46, .62, fbm(x * .013 + 20, z * .013, 3) + ss(-40, -90, z) * .08));
}

// Uneven ground on the plots that wait for a contractor.
export function plotShape(x, z) {
  const q = Math.max(Math.abs(x - 392) - 8, Math.abs(z - 30) - 6); if (q < 1.5) return (fbm(x * .22 + 5, z * .22, 3) - .5) * 2.6 * ss(1.5, -.5, q);
  const p = Math.hypot((x + 130) * .8, z - 236); if (p < 2.6) return -.75 * ss(2.4, .8, p); // washed-out hole in the village road
  const w = Math.hypot(x - 171, z - 176) + (noise(x * .8, z * .8) - .5); if (w < 7) return -3.3 * ss(6.8, 3.8, w); // empty farm pond by the river
  const t = Math.hypot(x - 141, z - 262) + (noise(x * .6 + 3, z * .6) - .5) * 1.4; if (t < 10) return -3.4 * ss(9.6, 6, t); // Harilal's dry tank
  return 0;
}
