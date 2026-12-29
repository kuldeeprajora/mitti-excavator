// Fresh ground for the moving window, one 3.2 m tile (16 x 16 cells) at a time.
import { DX, baseHeight, looseHeight, disturbed, noise } from './terrain.js';
import { lines, standing, plotShape } from './land.js';
export const CT = 16, CS = CT * DX, FRESH = ['B', 'S', 'W', 'dist', 'comp', 'str'], CELLS = CT * CT;
export function makeChunk(I, J, out, o) {
  for (let b = 0, k = o; b < CT; b++) for (let a = 0; a < CT; a++, k++) {
    const x = (I * CT + a + .5) * DX, z = (J * CT + b + .5) * DX, B = baseHeight(x, z, false) + plotShape(x, z), S = looseHeight(x, z), wl = standing(x, z), n = lines(x, z), tar = n.paved && n.road < n.half;
    out[k] = B; out[k + CELLS] = S; out[k + 2 * CELLS] = Math.max(0, wl - B - S);
    out[k + 3 * CELLS] = Math.max(disturbed(x, z), S > .02 ? 1 : 0); out[k + 4 * CELLS] = tar ? 1 : 0; out[k + 5 * CELLS] = (.65 + .9 * noise(x * 1.7 + 50, z * 1.7)) * (tar ? 1.5 : 1);
  }
}
