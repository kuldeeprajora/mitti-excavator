// Coupled soil + shallow-water simulation on a height grid.
// Water : shallow-water equations on a staggered grid (velocity on cell faces, volume conserving upwind fluxes).
// Soil  : firm layer + loose layer, slope failure at the angle of repose, hydraulic erosion, transport and settling.
import { N, DX, HALF, ORG, baseHeight, looseHeight, padCut, disturbed, noise, fbm, ss, LAKE, GAP, POND, PAD, DRAIN } from './terrain.js';
import { makeChunk, FRESH, CELLS } from './chunk.js';
import { lines, LAKE2, WL } from './land.js';
const G = 9.81, A = DX * DX, T = 16, NT = N / T, EPS = 1e-3;
const KEEP = ['B', 'S', 'W', 'dist', 'comp', 'str', 'wet', 'M'];
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Sim {
  constructor(opts = {}) {
    const f = () => new Float32Array(N * N);
    this.B = f(); this.S = f(); this.H = f(); this.W = f(); this.U = f(); this.V = f(); this.U2 = f(); this.V2 = f();
    this.M = f(); this.F = f(); this.F2 = f(); this.FX = f(); this.FZ = f(); this.dW = f(); this.dM = f(); this.K = f();
    this.wet = f(); this.dist = f(); this.comp = f(); this.str = f();
    this.act = new Uint8Array(NT * NT); this.tch = new Uint8Array(NT * NT); this.stand = new Uint8Array(N * N); this.spare = f(); this.store = new Map(); this.epoch = 0; this.r0 = new Int16Array(N); this.r1 = new Int16Array(N);
    this.reset(opts);
  }
  reset({ gapOpen = true, lake = LAKE.level, filled = false } = {}) {
    ORG.x = ORG.z = 0; this.store.clear(); this.epoch++; this.tch.fill(1); this.stand.fill(0); this.job = null;
    const { B, S, H, W, dist, str } = this;
    for (const a of [this.U, this.V, this.M, this.F, this.comp, this.wet]) a.fill(0);
    this.lakeTarget = lake; this.tick = 0; this.flow = 0; this.drained = 0; this.added = 0;
    const LS = ['B', 'S', 'H', 'W', 'U', 'V', 'M', 'F', 'wet', 'dist', 'comp', 'str', 'act'], snap = (this.snaps ||= {})[gapOpen];
    if (snap) { for (const n of LS) this[n].set(snap[n]); this.flow = snap.flow; this.ranges(); this.lost = this.added = this.drained = 0; return; }
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      const x = -HALF + (i + .5) * DX, z = -HALF + (j + .5) * DX;
      B[k] = baseHeight(x, z, gapOpen) - padCut(x, z); S[k] = looseHeight(x, z);
      dist[k] = Math.max(disturbed(x, z), S[k] > .02 ? 1 : 0); str[k] = .65 + .9 * noise(x * 1.7 + 50, z * 1.7);
      H[k] = B[k] + S[k]; W[k] = 0;
    }
    this.act.fill(90); for (let n = 0; n < 90; n++) this.slump();
    // fill the reservoir by flood fill from its centre, stopping at the dam axis
    const st = [this.idx(LAKE.x, LAKE.z)], seen = new Uint8Array(N * N); seen[st[0]] = 1;
    const jDam = Math.floor((HALF + (gapOpen ? 2.5 : -1.5)) / DX);
    while (st.length) { const k = st.pop(); if (H[k] >= lake) continue; W[k] = lake - H[k]; const i = k % N, j = (k / N) | 0;
      if (i > 0 && !seen[k - 1]) { seen[k - 1] = 1; st.push(k - 1); } if (i < N - 1 && !seen[k + 1]) { seen[k + 1] = 1; st.push(k + 1); }
      if (j > 0 && !seen[k - N]) { seen[k - N] = 1; st.push(k - N); } if (j < jDam && !seen[k + N]) { seen[k + N] = 1; st.push(k + N); } }
    for (let k = 0; k < N * N; k++) { this.wet[k] = W[k] > 0 ? 1 : 0; if (H[k] < lake + .12 && W[k] > 0) dist[k] = 1; }
    this.ranges(); this.flow = 0;
    if (gapOpen) { for (let n = 0; n < 260; n++) { this.sources(1 / 60); this.water(1 / 60); if (n % 6 === 0) this.slump(); } for (let n = 0; n < 60; n++) this.metrics(); }
    this.lost = this.added = this.drained = 0;
    this.snaps[gapOpen] = Object.fromEntries([...LS.map(n => [n, this[n].slice()]), ['flow', this.flow]]);
  }
  idx(x, z) { return clamp(Math.floor((z - ORG.z + HALF) / DX), 0, N - 1) * N + clamp(Math.floor((x - ORG.x + HALF) / DX), 0, N - 1); }
  wake(k) { const q = ((k / N | 0) >> 4) * NT + ((k % N) >> 4); this.act[q] = 50; this.tch[q] = 2; }
  near(x, z, m = 2) { return Math.abs(x - ORG.x) < HALF - m && Math.abs(z - ORG.z) < HALF - m; }
  ranges() { const { W, r0, r1 } = this; for (let j = 0; j < N; j++) { let a = N, b = -1, o = j * N; for (let i = 0; i < N; i++) if (W[o + i] > 0) { a = i; break; } if (a < N) for (let i = N - 1; i >= a; i--) if (W[o + i] > 0) { b = i; break; } r0[j] = a; r1[j] = b; } }

  /* ------------------------------------------------------- moving window */
  // Tiles have fixed world numbers. The window always covers NT x NT of them.
  first() { return [Math.round((ORG.x - HALF) / (T * DX)), Math.round((ORG.z - HALF) / (T * DX))]; }
  // Tiles a new window position needs that nobody has made yet.
  need(ox, oz) {
    const [a, b] = this.first(), c = Math.round((ox - HALF) / (T * DX)), d = Math.round((oz - HALF) / (T * DX)), L = [];
    for (let j = d; j < d + NT; j++) for (let i = c; i < c + NT; i++) if ((i < a || j < b || i >= a + NT || j >= b + NT) && !this.store.has(i + ',' + j)) L.push([i, j]);
    return L;
  }
  saveTile(t) { const i0 = t % NT * T, j0 = (t / NT | 0) * T, o = new Float32Array(CELLS * KEEP.length); for (let l = 0; l < KEEP.length; l++) { const A = this[KEEP[l]]; for (let j = 0; j < T; j++) o.set(A.subarray((j0 + j) * N + i0, (j0 + j) * N + i0 + T), (l * T + j) * T); } return o; }
  // Player edits, plus the ring of tiles their slopes may have slid into.
  edited(t) { const i = t % NT, j = t / NT | 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = i + a, y = j + b; if (x >= 0 && y >= 0 && x < NT && y < NT && this.tch[y * NT + x] === 2) return true; } return false; }
  // Moves the window. fresh: Map of tile key to generated layers. Returns the edited ground left behind.
  move(ox, oz, fresh) {
    const [a, b] = this.first(), si = Math.round((ox - ORG.x) / DX), sj = Math.round((oz - ORG.z) / DX), ti = si / T, tj = sj / T, left = [];
    for (let t = 0; t < NT * NT; t++) { const i = t % NT - ti, j = (t / NT | 0) - tj; if (i >= 0 && j >= 0 && i < NT && j < NT) continue; const e = this.edited(t); if (!e && !this.tch[t]) continue; const d = this.saveTile(t), I = a + t % NT, J = b + (t / NT | 0); this.store.set(I + ',' + J, { d, e: e ? 2 : 1 }); if (e) left.push([I, J, d.slice(0, CELLS * 2), d.slice(CELLS * 3, CELLS * 4)]); }
    for (const n of ['B', 'S', 'H', 'W', 'U', 'V', 'M', 'F', 'wet', 'dist', 'comp', 'str']) { const A = this[n], D = this.spare; D.fill(0); const i0 = Math.max(0, -si), i1 = Math.min(N, N - si); if (i1 > i0) for (let j = Math.max(0, -sj); j < Math.min(N, N - sj); j++) D.set(A.subarray((j + sj) * N + i0 + si, (j + sj) * N + i1 + si), j * N + i0); this[n] = D; this.spare = A; }
    const oa = this.act.slice(), ot = this.tch.slice(); ORG.x = ox; ORG.z = oz; const [c, d] = this.first();
    for (let t = 0; t < NT * NT; t++) {
      const i = t % NT, j = t / NT | 0, p = i + ti, q = j + tj; if (p >= 0 && q >= 0 && p < NT && q < NT) { this.act[t] = oa[q * NT + p]; this.tch[t] = ot[q * NT + p]; continue; }
      const key = (c + i) + ',' + (d + j), s = this.store.get(key), names = s ? KEEP : FRESH; let src = s?.d, off = 0; if (!s) { const g = fresh.get(key); if (g) { src = g.out; off = g.off; } else { src = new Float32Array(CELLS * FRESH.length); makeChunk(c + i, d + j, src, 0); } }
      for (let l = 0; l < names.length; l++) { const A = this[names[l]]; for (let y = 0; y < T; y++) { const o = off + (l * T + y) * T; A.set(src.subarray(o, o + T), (j * T + y) * N + i * T); } }
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const k = (j * T + y) * N + i * T + x; this.H[k] = this.B[k] + this.S[k]; if (!s && this.W[k] > 0) this.wet[k] = 1; }
      if (s) this.store.delete(key); this.tch[t] = s ? s.e : 0; this.act[t] = s ? 3 : 14;
    }
    this.markStanding(); this.ranges(); return left;
  }
  // Cells of the river and the big lake keep their level, however much is drawn from them.
  markStanding() { const st = this.stand; st.fill(0); for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { if (this.W[k] <= .3) continue; const x = ORG.x - HALF + (i + .5) * DX, z = ORG.z - HALF + (j + .5) * DX; if ((x > 100 && lines(x, z).river < 10) || Math.hypot(x - LAKE2.x, z - LAKE2.z) < LAKE2.r - 24) st[k] = 1; } }
  // Everything the player changed, for the save file.
  dump() { const o = []; for (const [k, v] of this.store) if (v.e === 2) o.push([k, v.d]); const [a, b] = this.first(); for (let t = 0; t < NT * NT; t++) if (this.edited(t)) o.push([(a + t % NT) + ',' + (b + (t / NT | 0)), this.saveTile(t)]); return o; }
  // Puts a save back. Only valid right after a reset. Returns the tiles that lie outside the window.
  restore(list) { const [a, b] = this.first(), far = []; for (const [k, d] of list) { const [I, J] = k.split(',').map(Number), i = I - a, j = J - b; if (i >= 0 && j >= 0 && i < NT && j < NT) { KEEP.forEach((n, l) => { for (let y = 0; y < T; y++) this[n].set(d.subarray((l * T + y) * T, (l * T + y) * T + T), (j * T + y) * N + i * T); }); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const q = (j * T + y) * N + i * T + x; this.H[q] = this.B[q] + this.S[q]; } this.tch[j * NT + i] = 2; } else { this.store.set(k, { d, e: 2 }); far.push([I, J, d.slice(0, CELLS * 2), d.slice(CELLS * 3, CELLS * 4)]); } } this.ranges(); return far; }

  /* ---------------------------------------------------------------- water */
  water(dt) {
    const { B, S, H, W, U, V, U2, V2, M, F, F2, FX, FZ, dW, dM, K, r0, r1, wet } = this, dg = G * dt / DX, vmax = .45 * DX / dt, dd = dt / DX;
    this.ranges();
    let j0 = N, j1 = -1; for (let j = 0; j < N; j++) if (r1[j] >= 0) { if (j < j0) j0 = j; j1 = j; } if (j1 < 0) return;
    j0 = Math.max(1, j0 - 1); j1 = Math.min(N - 2, j1 + 1);
    const lo = this.lo || (this.lo = new Int16Array(N)), hi = this.hi || (this.hi = new Int16Array(N));
    lo.fill(1); hi.fill(0);
    for (let j = j0; j <= j1; j++) { lo[j] = Math.max(1, Math.min(r0[j - 1], r0[j], r0[j + 1]) - 1); hi[j] = Math.min(N - 2, Math.max(r1[j - 1], r1[j], r1[j + 1]) + 1); }
    // 1. semi-Lagrangian advection of face velocities and foam
    for (let j = j0; j <= j1; j++) for (let i = lo[j], k = j * N + i; i <= hi[j]; i++, k++) {
      if (W[k] <= EPS && W[k - 1] <= EPS && W[k - N] <= EPS) { U2[k] = U[k]; V2[k] = V[k]; F2[k] = 0; continue; }
      const u = U[k], v = V[k];
      let vv = .25 * (v + V[k + N] + V[k - 1] + V[k + N - 1]), uu = .25 * (u + U[k + 1] + U[k - N] + U[k - N + 1]);
      U2[k] = samp(U, i - u * dd, j - vv * dd); V2[k] = samp(V, i - uu * dd, j - v * dd);
      F2[k] = samp(F, i - .5 * (u + U[k + 1]) * dd, j - .5 * (v + V[k + N]) * dd);
    }
    // 2. pressure gradient, friction, and upwind flux
    for (let j = j0; j <= j1; j++) for (let i = lo[j], k = j * N + i; i <= hi[j]; i++, k++) {
      const hk = H[k], wk = W[k], ek = hk + wk;
      for (let d = 0; d < 2; d++) {
        const q = d ? k - N : k - 1, hq = H[q], wq = W[q], eq = hq + wq; let vel = 0, fl = 0;
        if ((wk > EPS && ek > hq) || (wq > EPS && eq > hk)) {
          vel = (d ? V2 : U2)[k] - dg * clamp(ek - eq, -.6, .6);
          const top = hk > hq ? hk : hq, hf = vel > 0 ? eq - top : ek - top;
          if (hf > 0) { const hh = hf < .03 ? .03 : hf; vel /= 1 + dt * .012 * Math.abs(vel) / (hh * Math.cbrt(hh)); vel = clamp(vel, -vmax, vmax); fl = vel * hf * dd; } else vel = 0;
        }
        if (d) { V[k] = vel; FZ[k] = fl; } else { U[k] = vel; FX[k] = fl; }
      }
    }
    // 3. limit outflow so depth never goes negative
    for (let j = j0; j <= j1; j++) for (let i = lo[j], k = j * N + i; i <= hi[j]; i++, k++) {
      const o = Math.max(0, -FX[k]) + Math.max(0, FX[k + 1]) + Math.max(0, -FZ[k]) + Math.max(0, FZ[k + N]);
      K[k] = o > W[k] ? (o > 0 ? W[k] / o : 0) : 1; dW[k] = 0; dM[k] = 0;
    }
    // 4. transport water and suspended soil
    for (let j = j0; j <= j1; j++) for (let i = lo[j], k = j * N + i; i <= hi[j]; i++, k++) {
      for (let d = 0; d < 2; d++) {
        let f = d ? FZ[k] : FX[k]; if (f === 0) continue; const q = d ? k - N : k - 1, s = f > 0 ? q : k; if (W[s] <= 0) continue;
        f *= K[s]; const m = f * M[s] / W[s]; dW[k] += f; dW[q] -= f; dM[k] += m; dM[q] -= m;
      }
    }
    // 5. integrate, erosion / settling, foam
    let kill = 0; const fdec = Math.exp(-dt * .8);
    for (let j = j0; j <= j1; j++) for (let i = lo[j], k = j * N + i; i <= hi[j]; i++, k++) {
      let w = W[k] + dW[k], m = M[k] + dM[k]; dW[k] = dM[k] = 0; if (m < 0) m = 0;
      if (w < 1e-5) { kill += w; W[k] = 0; F[k] = 0; if (m > 0) { S[k] += m; H[k] += m; } M[k] = 0; continue; }
      W[k] = w; if (w > .01) wet[k] = 1;
      const uc = .5 * (U[k] + U[k + 1]), vc = .5 * (V[k] + V[k + N]), sp = Math.sqrt(uc * uc + vc * vc);
      const cap = .028 * sp * Math.sqrt(sp) * (w < .5 ? w : .5);
      if (m < cap) {
        let e = 0; if (S[k] > 0) { if (sp > .8) { e = Math.min(S[k], .0036 * (sp - .8) * dt, cap - m); S[k] -= e; } }
        else if (sp > 1.1) { e = Math.min(.0007 * (sp - 1.1) * dt / this.str[k], cap - m); B[k] -= e; }
        if (e > 0) { H[k] -= e; m += e; if (e > 2e-5) { const q = (j >> 4) * NT + (i >> 4); this.act[q] = 40; if (!this.tch[q]) this.tch[q] = 1; } }
      } else { const s = (m - cap) * Math.min(1, dt * .12 / Math.max(.15, w)); m -= s; S[k] += s; H[k] += s; }
      M[k] = m;
      const ex = H[k + 1] + W[k + 1] - H[k - 1] - W[k - 1], ez = H[k + N] + W[k + N] - H[k - N] - W[k - N];
      const drop = W[k + 1] > EPS && W[k - 1] > EPS && W[k + N] > EPS && W[k - N] > EPS ? Math.sqrt(ex * ex + ez * ez) / (2 * DX) : 0;
      let f = F2[k] * fdec + dt * 3 * Math.max(0, drop - .15) * sp + dt * .9 * Math.max(0, sp - 2.1);
      F[k] = f > 1 ? 1 : f;
    }
    this.lost = (this.lost || 0) + kill * A;
  }
  sources(dt) {
    const { W, H, M } = this;
    // spring feeding the reservoir keeps it near its target level
    if (this.near(LAKE.x - 14, LAKE.z - 4)) { const k = this.idx(LAKE.x - 14, LAKE.z - 4), eta = H[k] + W[k], q = clamp((this.lakeTarget - eta) * 30, 0, 3.2) * dt;
    if (q > 0) { const r = 8, a = q / (r * 2 + 1) ** 2 / A; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) W[k + j * N + i] += a; this.added += q; } }
    // culvert drain
    if (!this.near(DRAIN.x, DRAIN.z)) return;
    const c = this.idx(DRAIN.x, DRAIN.z), sink = -3.15;
    for (let j = -4; j <= 4; j++) for (let i = -5; i <= 5; i++) { const n = c + j * N + i, w = W[n]; if (w <= 0) continue; const o = Math.min(w, Math.max(0, H[n] + w - sink) * dt * 2.2); this.drained += o * A; M[n] -= M[n] * o / w; W[n] = w - o; }
  }

  /* ----------------------------------------------------------------- soil */
  slump() {
    const { act } = this, flip = this.tick++ & 1; let any = false;
    for (let t = 0; t < NT * NT; t++) {
      const n = flip ? NT * NT - 1 - t : t; if (!act[n]) continue; act[n]--; any = true;
      const ti = n % NT, tj = n / NT | 0; let moved = 0;
      const i0 = Math.max(1, ti * T), i1 = Math.min(N - 2, ti * T + T - 1), j0 = Math.max(1, tj * T), j1 = Math.min(N - 2, tj * T + T - 1);
      for (let jj = j0; jj <= j1; jj++) { const j = flip ? j0 + j1 - jj : jj; for (let ii = i0; ii <= i1; ii++) { const i = flip ? i0 + i1 - ii : ii, k = j * N + i; moved = Math.max(moved, this.pair(k, k + 1, DX), this.pair(k, k + N, DX), this.pair(k, k + N + 1, DX * 1.414), this.pair(k, k + N - 1, DX * 1.414)); } }
      if (moved > 8e-4) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const x = ti + a, y = tj + b; if (x >= 0 && y >= 0 && x < NT && y < NT) { const q = y * NT + x; if (act[q] < 12) act[q] = 12; } }
    }
    return any;
  }
  pair(a, b, L) {
    const { B, S, H, W, M, dist, str } = this; const d = H[a] - H[b], ad = d < 0 ? -d : d; if (ad < .3 * L) return 0;
    const hi = d > 0 ? a : b, lo = d > 0 ? b : a, sub = W[hi] > .08;
    let mv = 0; // Damp fines cohere, saturated banks slump, wheel packing resists shear.
    const moisture=this.wet[hi];
    const ml = (sub ? .42 : .68+.17*moisture*(1-moisture)*4+.09*this.comp[hi]) * L;
    if (S[hi] > 0 && ad > ml) { mv = Math.min(S[hi], (ad - ml) * .22); S[hi] -= mv; }
    else if (S[hi] <= .01) { const mf = (sub ? 1.15 : 2.1) * str[hi] * L; if (ad > mf) { mv = (ad - mf) * .16; B[hi] -= mv; } }
    if (mv <= 0) return 0;
    H[hi] -= mv; S[lo] += mv; H[lo] += mv;
    if (mv > 2e-4) { dist[hi] = Math.min(1, dist[hi] + mv * 25); dist[lo] = Math.min(1, dist[lo] + mv * 25); if (!this.tar(lo)) this.comp[lo] *= .9; }
    return mv;
  }
  deposit(x, z, vol) {
    const fx = (x - ORG.x + HALF) / DX - .5, fz = (z - ORG.z + HALF) / DX - .5, i = Math.round(fx), j = Math.round(fz);
    if (i < 3 || j < 3 || i > N - 4 || j > N - 4) return 0; const h = vol / A / 16;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = (j + b) * N + i + a; let q = h * (a ? 1 : 2) * (b ? 1 : 2);
      if (this.W[k] > .05) { const s = q * .1; this.M[k] += s; q -= s; this.F[k] = Math.min(1, this.F[k] + .12); this.U[k] += a * .10; this.V[k] += b * .10; }
      this.S[k] += q; this.H[k] += q; this.dist[k] = 1; if (!this.tar(k)) this.comp[k] = 0;
    }
    this.wake(j * N + i); return vol;
  }
  addWater(x, z, vol) { if (!this.near(x, z)) return; const k = this.idx(x, z), i = k % N, j = k / N | 0; if (i < 3 || j < 3 || i > N - 4 || j > N - 4) return; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { this.W[k + b * N + a] += vol / 9 / A; this.F[k + b * N + a] = Math.min(1, this.F[k + b * N + a] + .1); } }
  // sweep the cutting edge p->c (each {a:[x,y,z], b:[x,y,z]}). Soil above the edge is cut.
  dig(p, c, room, collect, push, out, teeth=false) {
    const { B, S, H, W, dist, comp } = this; let got = 0, shoved = 0, firm = 0;
    const mv = Math.max(Math.hypot(c.a[0] - p.a[0], c.a[1] - p.a[1], c.a[2] - p.a[2]), Math.hypot(c.b[0] - p.b[0], c.b[1] - p.b[1], c.b[2] - p.b[2]));
    if (mv > 1.5) return; const nt = Math.max(1, Math.ceil(mv / (DX * .5))), wd = Math.hypot(c.a[0] - c.b[0], c.a[2] - c.b[2]), nw = Math.ceil(wd / (DX * .5));
    // Limit penetration once per cell per sweep, independent of edge sampling density.
    if (mv < 1e-6) return;
    const remaining = new Map();
    for (let t = 1; t <= nt; t++) for (let w = 0; w <= nw; w++) {
      const s = t / nt, q = w / nw; const L = n => { const a = p.a[n] + (c.a[n] - p.a[n]) * s, b = p.b[n] + (c.b[n] - p.b[n]) * s; return a + (b - a) * q; };
      // Five teeth bite deeper than the cutting bar between them.
      const recess=teeth ? .047*Math.min(1,Math.abs((q-.5)*5-Math.round((q-.5)*5))*3) : 0;
      const x = L(0), y = L(1)+recess, z = L(2), i = Math.floor((x - ORG.x + HALF) / DX), j = Math.floor((z - ORG.z + HALF) / DX); if (i < 4 || j < 4 || i > N - 5 || j > N - 5) continue;
      const k = j * N + i; let cut = H[k] - y; if (cut <= 0) continue; const resistance = this.str[k]*(1+.65*comp[k])*(1-.2*this.wet[k]);
      const budget = remaining.get(k) ?? (mv*(S[k]>.06 ? (push && !collect ? 13 : 3.4) : push && !collect && comp[k] > .95 ? 0 : 1.9/resistance)) /* a blade is a wall for loose soil, and slides over tar */;
      cut = Math.min(cut,budget);
      if (cut<=0) continue;
      remaining.set(k,budget-cut);
      const l = Math.min(S[k], cut), f = cut - l; S[k] -= l; B[k] -= f; H[k] -= cut; dist[k] = 1; if (f > 0 || !this.tar(k)) comp[k] = 0; this.wake(k);
      const v = cut * A; firm += f * A; const take = collect ? Math.min(v, room - got) : 0; got += take;
      out.moist=(out.moist||0)+take*Math.min(1,this.wet[k]+W[k]*5);
      const rest = v - take;
      if (rest > 0) { shoved += rest; const r = .35 + .45 * Math.random();
        if (!this.deposit(x + push[0]*r,z + push[1]*r,rest)) this.deposit(x,z,rest); }
      if (W[k] > .02) this.F[k] = Math.min(1,this.F[k]+.04);
    }
    out.got += got; out.shoved += shoved; out.firm += firm;
  }
  // shell of the bucket pushing loose material out of the way. pts: [x,y,z] on the outer skin, vel: [vx,vz]
  shove(pts, vx, vz) {
    const { S, H, W, U, V, F } = this, sp = Math.hypot(vx, vz), nx = sp > .05 ? vx / sp : 0, nz = sp > .05 ? vz / sp : 0;
    for (const [x, y, z] of pts) {
      const i = Math.floor((x - ORG.x + HALF) / DX), j = Math.floor((z - ORG.z + HALF) / DX); if (i < 4 || j < 4 || i > N - 5 || j > N - 5) continue; const k = j * N + i;
      const over = Math.min(S[k], H[k] - y, .06); if (over > .004) { S[k] -= over; H[k] -= over; this.dist[k] = 1; const a = Math.random() * 6.28, r = .25; this.deposit(x + nx * .4 + Math.cos(a) * r, z + nz * .4 + Math.sin(a) * r, over * A); this.wake(k); }
      if (W[k] > .02 && H[k] + W[k] > y) { U[k] += (vx - U[k]) * .25; V[k] += (vz - V[k]) * .25; if (sp > .8) F[k] = Math.min(1, F[k] + .02 * sp); }
    }
  }
  scoopWater(x, z, vol) { if (!this.near(x, z)) return 0; const k = this.idx(x, z); let got = 0; for (let b = -2; b <= 2; b++) for (let a = -3; a <= 3; a++) { const n = k + b * N + a, t = Math.min(this.W[n] * .5, vol / 35 / A); this.W[n] -= t; got += t * A; } return got; }
  // Whole tar stays whole under loose soil and shows again once it is swept clean.
  tar(k) { if (this.comp[k] < .95) return false; const n = lines((k % N + .5) * DX - HALF + ORG.x, ((k / N | 0) + .5) * DX - HALF + ORG.z); return n.paved && n.road < n.half; }
  track(pts) { const { S, B, H, comp, dist, tch } = this; for (const [x, z, y] of pts) { if (!this.near(x, z, 1)) continue; const k = this.idx(x, z), tq = ((k / N | 0) >> 4) * NT + ((k % N) >> 4); if (S[k] > .01 && tch[tq] < 2) tch[tq] = 2; const s = Math.min(S[k], .012); S[k] -= s; B[k] += s * .55; H[k] -= s * .45; if (S[k] > .15 && H[k] > y - .05) this.deposit(x, z + (Math.random() < .5 ? -.5 : .5), s * .45 * A); else S[k] += s * .45, H[k] += s * .45; if (comp[k] < .7) comp[k] = Math.min(.7, comp[k] + .25); dist[k] = Math.min(1, dist[k] + .06); } }

  // One contact line of a roller drum. About three passes reach full density.
  // It also evens the surface under the drum, moving soil without losing any.
  roll(row) {
    const { S, B, H, comp, dist } = this, cells = new Set();
    let mean = 0;
    for (const [x, z, y] of row) { const k = this.idx(x, z); if (!cells.has(k) && Math.abs(H[k] - y) < .3) { cells.add(k); mean += H[k]; } }
    if (!cells.size) return; mean /= cells.size;
    for (const k of cells) {
      const d = (mean - H[k]) * .12;
      if (d >= 0) B[k] += d; else { const s = Math.min(S[k], -d); S[k] -= s; B[k] += d + s; }
      H[k] += d;
      this.tch[((k / N | 0) >> 4) * NT + ((k % N) >> 4)] = 2; const firm = S[k] * .3; S[k] -= firm; B[k] += firm;
      comp[k] = Math.min(1, comp[k] + .07); dist[k] = Math.min(1, dist[k] + .04);
    }
  }

  step(dt) { this.sources(dt); this.water(dt); if ((this.sc = (this.sc || 0) + 1) & 1) this.slump(); }
  settleMisc(dt, rain = 0) { const { wet, W, F, H, stand } = this, d = dt / 70; if (rain > .05) { const g = dt * rain * .35; for (let k = this.rc = ((this.rc || 0) + 1) % 8; k < N * N; k += 8) wet[k] = Math.min(1, wet[k] + g); } for (let k = this.mc = ((this.mc || 0) + 1) % 8; k < N * N; k += 8) { if (stand[k]) { W[k] = Math.max(.001, W[k] + (WL - H[k] - W[k]) * Math.min(1, dt * 4)); continue; } if (W[k] <= .003) { wet[k] = Math.max(0, wet[k] - d * 8); if (W[k] <= 0) F[k] = 0; else W[k] = Math.max(0, W[k] - dt * .002); } } }

  /* -------------------------------------------------------------- readout */
  metrics() {
    const { V, H, W } = this; let q = 0; if (!this.near(GAP.x, 0, 12)) { this.flow *= .95; return { flow: this.flow, pond: 0, grade: 0, gradeErr: 0, lake: this.lakeTarget, pit: 0, job: this.measure() }; } const j = this.idx(0, 0) / N | 0;
    for (let i = this.idx(GAP.x - 9, 0) % N, e = this.idx(GAP.x + 9, 0) % N; i <= e; i++) { const k = j * N + i, v = V[k]; if (v > 0) { const hf = H[k - N] + W[k - N] - Math.max(H[k], H[k - N]); if (hf > 0) q += v * hf * DX; } }
    this.flow += (q - this.flow) * .08;
    let pv = 0, pt = 0, pn = 0, bad = 0;
    for (let z = POND.z - 7; z < POND.z + 7; z += DX) for (let x = POND.x - 7; x < POND.x + 7; x += DX) if (Math.hypot(x - POND.x, z - POND.z) < 6.6) pv += W[this.idx(x, z)] * A;
    for (let z = PAD.z0 + .5; z < PAD.z1 - .4; z += .4) for (let x = PAD.x0 + .5; x < PAD.x1 - .4; x += .4) { const d = H[this.idx(x, z)] - PAD.y; pn++; if (Math.abs(d) < .16) pt++; bad += Math.abs(d); }
    const lk = this.idx(LAKE.x, LAKE.z), pk = this.idx(8, 16);
    return { flow: this.flow, pond: pv, grade: pt / pn, gradeErr: bad / pn, lake: H[lk] + W[lk], pit: H[pk] + W[pk], job: this.measure() };
  }
  // Changes the ground at the start of a mission: a heap of soil, a levelled place, a pit or a mud hole.
  shape(o) {
    const c = Math.cos(o.r || 0), s = Math.sin(o.r || 0), R = Math.hypot(o.a, o.b) + (o.k === 'flat' ? 3 : 1), { B, S, H, W } = this;
    for (let z = o.z - R; z < o.z + R; z += DX) for (let x = o.x - R; x < o.x + R; x += DX) {
      const u = (x - o.x) * c - (z - o.z) * s, v = (x - o.x) * s + (z - o.z) * c, k = this.idx(x, z), q = Math.hypot(u / o.a, v / o.b), out = Math.max(Math.abs(u) - o.a, Math.abs(v) - o.b);
      if (o.k === 'heap') { if (q >= 1) continue; const h = o.h * (1 - q * q) ** 1.5 * (.75 + .5 * noise(x * .9, z * .9)) + (q < .9 ? .05 * noise(x * 4, z * 4) : 0); S[k] += h; H[k] += h; }
      else if (o.k === 'mud') { if (q >= 1.1) continue; const d = o.h * ss(1.1, .55, q) * (.8 + .4 * noise(x * 1.1, z * 1.1)); B[k] -= d; H[k] = B[k] + S[k]; if (q < .8) { W[k] = Math.max(0, d - o.h * .72); } this.wet[k] = 1; }
      else { if (o.k === 'cut' ? out > 0 : out > 3) continue; const w = o.k === 'cut' ? 1 : ss(3, 0, out), y = H[k] + (o.y - H[k]) * w; S[k] = 0; B[k] = H[k] = y; if (o.k === 'flat') this.comp[k] = Math.max(this.comp[k], .5 * w); }
      this.dist[k] = 1; this.wake(k);
    }
  }
  // Progress of the open-world contract: share of cells at (or below) the wanted height, or the water collected.
  measure() {
    const j = this.job; if (!j || !this.near(j.x0, j.z0, 0) || !this.near(j.x1, j.z1, 0)) return null; let n = 0, ok = 0, v = 0;
    if (j.kind === 'clear') { if (!j.cells) { j.cells = []; for (let z = j.z0; z < j.z1; z += DX) for (let x = j.x0; x < j.x1; x += DX) { const l = lines(x, z); if (l.road < l.half - .1) j.cells.push([x, z]); } j.max = 0; } for (const [x, z] of j.cells) v += Math.max(0, this.S[this.idx(x, z)] - .07) * A; j.max = Math.max(j.max, v); return j.max > 3 ? { id: j.id, v: 1 - v / j.max } : null; }
    for (let z = j.z0 + .1; z < j.z1; z += DX) for (let x = j.x0 + .1; x < j.x1; x += DX) { const k = this.idx(x, z), d = this.H[k] - j.y; n++; v += this.W[k] * A; if (j.kind === 'dig' ? d < .14 : j.kind === 'pave' ? Math.abs(d) < .3 && this.comp[k] > .75 : Math.abs(d) < .17) ok++; }
    return { id: j.id, v: j.kind === 'water' ? v : ok / n };
  }
  pack(T0, T1, T2) {
    const { H, S, W, U, V, F, M, wet, dist, comp } = this;
    this.ranges(); const { r0, r1 } = this;
    for (let j = 0, k = 0; j < N; j++) { const a = Math.max(0, j - 1), b = Math.min(N - 1, j + 1), lo = Math.min(r0[a], r0[j], r0[b]) - 1, hi = Math.max(r1[a], r1[j], r1[b]) + 1; for (let i = 0; i < N; i++, k++) {
      const h = H[k], w = W[k], o = k * 4; let e = h + w, uc = 0, vc = 0, fo = 0, tu = 0;
      if (w > .004) { if (i < N - 1 && j < N - 1) { uc = .5 * (U[k] + U[k + 1]); vc = .5 * (V[k] + V[k + N]); } fo = F[k]; tu = M[k] / (w > .05 ? w : .05); }
      else if (j && j < N - 1 && i >= lo && i <= hi && i && i < N - 1) { // extend the surface under dry shore cells for a clean waterline
        let s = 0, n = 0, t = 0; for (let d = 0; d < 8; d++) { const q = k + NB[d]; if (W[q] > .004) { s += H[q] + W[q]; t += M[q] / Math.max(.05, W[q]); n++; } }
        if (n) { e = Math.min(s / n, h - .02); tu = t / n; } else e = h - .25;
      } else e = h - .25;
      T0[o] = h; T0[o + 1] = e; T0[o + 2] = S[k]; T0[o + 3] = w; T1[o] = uc; T1[o + 1] = vc; T1[o + 2] = fo; T1[o + 3] = tu;
      T2[o] = wet[k] * 255; T2[o + 1] = dist[k] * 255; T2[o + 2] = comp[k] * 255; T2[o + 3] = 255;
    } }
  }
  soilVolume() { let s = 0; for (let k = 0; k < N * N; k++) s += this.B[k] + 10 + this.S[k] + this.M[k]; return s * A; }
  waterVolume() { let s = 0; for (let k = 0; k < N * N; k++) s += this.W[k]; return s * A; }
}
const NB = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];
function samp(f, x, y) { x = x < 0 ? 0 : x > N - 1.001 ? N - 1.001 : x; y = y < 0 ? 0 : y > N - 1.001 ? N - 1.001 : y; const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * N + i; return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + N] * (1 - a) + f[k + N + 1] * a) * b; }
