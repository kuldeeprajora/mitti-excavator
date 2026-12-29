// Shared world definition: used by the worker (simulation) and the page (far terrain, props).
export const N = 544, DX = 0.2, HALF = N * DX / 2;
import { noise, fbm, ss } from './noise.js';
import { worldHeight, worldBare, QUARRY } from './land.js';
export { noise, fbm, ss };
// Centre of the simulated window. Each thread keeps its own copy and moves it when the window moves.
export const ORG = { x: 0, z: 0 };
const mix = (a, b, t) => a + (b - a) * t;
export const LAKE = { level: -0.35, x: 2, z: -20 };
export const GAP = { x: 5 };
export const POND = { x: 28, z: 12, r: 6.5 };
export const PAD = { x0: -28, x1: -20, z0: 12, z1: 19, y: 0.68 };
export const HAUL = { x: -26.5, z: -.6, r: 4.2 };
// Set-down area for the wheel loader, and the lane the roller compacts (metres).
export const STOCK = { x: 24, z: 41, r: 3.4 };
export const LANE = { x0: -15, x1: 15, z0: -46.6, z1: -43.4, done: .8 };
export const DRAIN = { x: 9, z: 33.6 };

// A graded ring road with ramps from both ends of the dam.
export function roadDistance(x,z) {
  const radius = Math.hypot(Math.max(0,Math.abs(x)-33),Math.max(0,Math.abs(z)-33));
  return Math.min(Math.abs(radius-12), Math.hypot(z,Math.max(0,32-Math.abs(x))));
}
export function baseHeight(x, z, gapOpen = true) {
  const e = Math.max(Math.abs(x), Math.abs(z)); if (e <= 56) return siteHeight(x, z, gapOpen);
  const h = worldHeight(x, z); return e >= 100 ? h : mix(siteHeight(x, z, gapOpen), h, Math.max(ss(56, 100, e), ss(7, 3.4, Math.abs(x)) * ss(0, 1, z) * ss(56, 62, e)));
}
function siteHeight(x, z, gapOpen = true) {
  const n1 = fbm(x * .06 + 11, z * .06 + 5, 4) - .5, n2 = fbm(x * .35, z * .35, 4) - .5;
  let h = .65 + n1 * .7 + n2 * .16;
  // hills outside of the work area
  const ox = Math.max(0, Math.abs(x) - 35), oz = Math.max(0, Math.abs(z) - 35), d = Math.hypot(ox, oz);
  if (d > 0) {
    const north = ss(20, -60, z);
    h += ss(0, 90, d) * (5 + 20 * fbm(x * .013 + 3, z * .013 + 9, 4) * (0.5 + .8 * north)) + ss(0, 14, d) * (fbm(x * .09, z * .09, 3) * 2.4);
  }
  // work yard flattening
  const yard = ss(-36, -31, x) * ss(16, 6, Math.abs(z - 9)) * ss(4, -2, x);
  h = mix(h, .62 + n2 * .12, yard * .85);
  // dam crest
  const crest = ss(5.5, 2.6, Math.abs(z)) * ss(-34, -28, x) * ss(38, 34, x);
  h = mix(h, .85 + n2 * .14, crest * .9);
  // reservoir
  const wob = (fbm(x * .12 + 40, z * .12, 3) - .5) * .28;
  const ex = (x - LAKE.x) / 32, ez = (z - LAKE.z) / 15.6;
  const rl = Math.pow(Math.pow(Math.abs(ex), 3) + Math.pow(Math.abs(ez), 3), 1 / 3) + wob * ss(-6, -14, z);
  h = mix(-3.1 + n2 * .7, h, ss(.7, 1.0, rl));
  // work pit and stream towards the culvert
  const pw = mix(10.5, 5.2, ss(12, 32, z)), pc = mix(8.5, DRAIN.x, ss(8, 28, z)) + (fbm(z * .15, 3, 2) - .5) * 3;
  const pitD = Math.max(Math.abs(x - pc) - pw, 4.2 - z, z - 34.6) + n2 * 1.3;
  h = mix(-2.5 - .028 * z + n2 * .55, h, ss(-2.4, .5, pitD));
  // dry pond on the east side
  const pr = Math.hypot(x - POND.x, (z - POND.z) * 1.05) + n2 * 1.2;
  h = mix(-2.3 + n2 * .3, h, ss(POND.r - 2.6, POND.r + .2, pr));
  // half-finished canal: an inlet from the lake and a short cut from the pond, with a bank left between them
  const cx = Math.abs(x - POND.x + Math.sin(z * .7) * .2) + n2 * .8, inlet = Math.max(ss(1.0, 2.3, cx), ss(-2.0, -.6, z), ss(-15, -17, z)), cut = Math.max(ss(1.0, 2.3, cx), ss(4.6, 3.4, z), ss(8, 9, z));
  h = Math.min(h, mix(-1.35 + n2 * .3, h, inlet), mix(-1.5 + n2 * .3, h, cut));
  // breach through the dam
  if (gapOpen) {
    const g = Math.abs(x - GAP.x + Math.sin(z * .5) * .35) + n2 * 1.2;
    h = Math.min(h, mix(-1.05 - ss(0, 5, z) * .5 + n2 * .3, h, Math.max(ss(1.1, 2.7, g), ss(6.5, 9, Math.abs(z)))));
  }
  const edge = Math.max(Math.abs(x),Math.abs(z));
  if (edge>32) {
    const yard = Math.hypot(x-35,z-34);
    h = mix(h,.94+n2*.15,ss(13,9,yard));
    // A benched clay pit with an open south ramp.
    const pit = Math.hypot(x+36,(z+35)*.96);
    const cut = ss(8,2,x+36)*ss(-23,-31,z);
    const ramp = ss(-26,-39,z);
    const bench = .9-1.1*ss(10,8,pit)-1.2*ss(6,4,pit);
    h = mix(h,mix(bench,.9-2.3*ramp,cut*ss(4,1,Math.abs(x+36)))+n2*.3,ss(13,10,pit));
    h = mix(h,.86+.44*ss(33,45,edge)+n2*.16,ss(5.3,3.1,roadDistance(x,z)));
  }
  return h;
}
const PILES = [[33,32,4,2.7],[38,37,3.1,1.7],[-36,-35,2.8,1.4],[-6.6, 8.4, 3.7, 2.4], [-12.5, 7.6, 3.2, 1.9], [-4.6, 13, 2.6, 1.3], [17.5, 1.2, 2.4, 1.3], [-24, 26, 4.5, 2.5], [QUARRY.x-12, QUARRY.z-10, 5, 3], [QUARRY.x+10, QUARRY.z-14, 4.5, 2.6], [QUARRY.x-30, QUARRY.z+8, 4, 2.4], [276,62,5,2.9], [286,66,4,2.2]];
export function looseHeight(x, z, mission) {
  let s = 0;
  for (const [px, pz, r, hh] of PILES) { if (Math.abs(x - px) > r + 1 || Math.abs(z - pz) > r + 1) continue; const d = Math.hypot(x - px, z - pz) + (noise(x * 1.1, z * 1.1) - .5) * .8; s = Math.max(s, hh * (1 - d / r)); }
  // rough mounds on the pad to be graded
  const px = ss(PAD.x0 - 1, PAD.x0 + 1.5, x) * ss(PAD.x1 + 1, PAD.x1 - 1.5, x) * ss(PAD.z0 - 1, PAD.z0 + 1.5, z) * ss(PAD.z1 + 1, PAD.z1 - 1.5, z);
  s = Math.max(s, px * Math.max(0, fbm(x * .33 + 5, z * .33, 3) - .49) * 2.1);
  return Math.max(0, s);
}
export function padCut(x, z) { // hollow part of the pad that needs filling
  const px = ss(PAD.x0, PAD.x0 + 1.2, x) * ss(PAD.x1, PAD.x1 - 1.2, x) * ss(PAD.z0, PAD.z0 + 1.2, z) * ss(PAD.z1, PAD.z1 - 1.2, z);
  return px * Math.max(0, .5 - fbm(x * .33 + 5, z * .33, 3)) * 3.2;
}
export function disturbed(x, z) { // 1 = bare earth, 0 = grass
  const e = Math.max(Math.abs(x), Math.abs(z)); if (e <= 56) return siteBare(x, z);
  const w = worldBare(x, z); return e >= 80 ? w : Math.max(w, siteBare(x, z) * ss(80, 60, e));
}
function siteBare(x, z) {
  const n = fbm(x * .22, z * .22, 4) - .5;
  let d = ss(6.5, 4.4, Math.abs(z) + n * 3) * ss(-35, -30, x + n * 5) * ss(37, 33, x + n * 5);
  d = Math.max(d, ss(-34, -30, x + n * 6) * ss(25, 21.5, x + n * 5) * ss(-6, -3, z) * ss(29, 23, z + n * 7));
  d = Math.max(d, ss(9.6, 7.6, Math.hypot(x - POND.x, z - POND.z) + n * 3));
  d = Math.max(d, ss(.64, .7, fbm(x * .05 + 9, z * .05, 3)));
  d = Math.max(d,ss(3.9,3.1,roadDistance(x,z)+n*.75),
    ss(12,9,Math.hypot(x-35,z-34)),ss(13,10,Math.hypot(x+36,z+35)));
  return d;
}
