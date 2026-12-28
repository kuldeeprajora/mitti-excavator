import { Sim } from '../js/sim.js'; import { N, GAP } from '../js/terrain.js';
let ok = true; const check = (n, c, v) => { console.log(c ? 'PASS' : 'FAIL', n, v); ok &&= c; };
const s = new Sim(); console.log('flow at start', s.flow.toFixed(2)); let v0 = s.soilVolume(), w0 = s.waterVolume(); let t = performance.now(); const n = 60 * 20;
let mx = 0; for (let i = 0; i < n; i++) { s.step(1 / 60); } t = (performance.now() - t) / n;
const m = s.metrics(); for (let i = 0; i < 60; i++) s.metrics(); let nan = 0, um = 0; for (let k = 0; k < N * N; k++) { if (!(s.W[k] >= 0) || !isFinite(s.H[k])) nan++; um = Math.max(um, Math.abs(s.U[k]), Math.abs(s.V[k])); }
check('no NaN / negative depth', nan === 0, nan); check('step faster than real time (16.7 ms)', t < 16.7, t.toFixed(2) + ' ms');
const sv = s.soilVolume(), dv = sv - v0; check('soil conserved', Math.abs(dv) < 1.5, dv.toFixed(3) + ' m3');
const wv = s.waterVolume(), bal = wv - (w0 + s.added - s.drained); check('water conserved', Math.abs(bal) < 1.5, bal.toFixed(3) + ' m3 of ' + wv.toFixed(0));
check('breach flows', s.flow > .8, s.flow.toFixed(2) + ' m3/s'); console.log('max speed', um.toFixed(2), 'lake', s.metrics().lake.toFixed(2), 'pit', s.metrics().pit.toFixed(2), 'added', s.added.toFixed(1), 'drained', s.drained.toFixed(1), 'pond', s.metrics().pond.toFixed(2), 'grade', s.metrics().grade.toFixed(2));
// player dumps soil in the gap: about 1 m3 every 1.5 s
let used = 0; while (used < 90 && !(s.flow < .02 && used > 5)) { for (let i = 0; i < 90; i++) { for (let q = 0; q < 2; q++) { const vol = 1 / 180; s.deposit(GAP.x + (Math.random() - .5) * 4.4, -1 + (Math.random() - .5) * 2.4, vol); } s.step(1 / 60); s.metrics(); } used += 1; }
check('gap can be closed with soil', s.flow < .05, `flow ${s.flow.toFixed(3)} after ${used} m3`);
// digging: volume in bucket equals volume removed
v0 = s.soilVolume(); const out = { got: 0, shoved: 0, firm: 0 }; let p = { a: [-6, 1.4, 7.6], b: [-6, 1.4, 9.0] };
for (let i = 0; i < 40; i++) { const c = { a: p.a.map((q, n) => q - (n ? 0 : .05)), b: p.b.map((q, n) => q - (n ? 0 : .05)) }; s.dig(p, c, 1.2 - out.got, true, [-1, 0], out); p = c; }
check('dig conserves', Math.abs(v0 - s.soilVolume() - out.got) < .3 && out.got > .2, `bucket ${out.got.toFixed(2)} removed ${(v0 - s.soilVolume()).toFixed(2)}`);
process.exit(ok ? 0 : 1);
