// Checks that the canal and pad missions can really be finished with the digging rules of the game.
import { Sim } from '../js/sim.js'; import { PAD, POND } from '../js/terrain.js';
let ok = true; const check = (n, c, v) => { console.log(c ? 'PASS' : 'FAIL', n, v); ok &&= c; };
const s = new Sim(); s.reset({ gapOpen: false, lake: -.35 }); for (let i = 0; i < 120; i++) s.step(1 / 60);
let m = s.metrics(); check('pond starts dry', m.pond < 5, m.pond.toFixed(1)); check('pad starts uneven', m.grade < .6, m.grade.toFixed(2)); console.log('mean pad height', s.H ? (() => { let a = 0, n = 0; for (let z = PAD.z0; z < PAD.z1; z += .2) for (let x = PAD.x0; x < PAD.x1; x += .2) { a += s.H[s.idx(x, z)]; n++; } return (a / n).toFixed(3); })() : '', 'target', PAD.y);
const dug = { v: 0 }, pass = (x, z0, z1, y, hw = .75) => { let p = null; const n = Math.ceil(Math.abs(z1 - z0) / .08); for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, c = { a: [x - hw, y, z], b: [x + hw, y, z] }; if (p) { const o = { got: 0, shoved: 0, firm: 0 }; s.dig(p, c, 9, true, [0, 0], o); dug.v += o.got; } p = c; } };
let scoops = 0; for (let y = .9; y >= -1.2; y -= .3) for (const x of [28]) { pass(x, 5, -2.5, y); scoops++; for (let i = 0; i < 20; i++) s.step(1 / 60); }
let t = 0; while (t < 180 && s.metrics().pond < 70) { for (let i = 0; i < 60; i++) s.step(1 / 60); t++; } check('lake fills the pond through a 1.5 m wide channel', s.metrics().pond >= 70, `${s.metrics().pond.toFixed(0)} m3 after ${t} s, ${dug.v.toFixed(1)} m3 dug`);
// pad: cut the high spots at target height, put that soil in the low spots
let bucket = 0; for (let r = 0; r < 14 && s.metrics().grade < .7; r++) { for (let z = PAD.z0 + .5; z < PAD.z1; z += .9) { let p = null; for (let x = PAD.x1; x >= PAD.x0; x -= .08) { const c = { a: [x, PAD.y + .02, z - .7], b: [x, PAD.y + .02, z + .7] }; if (p) { const o = { got: 0, shoved: 0, firm: 0 }; s.dig(p, c, 9, true, [-1, 0], o); bucket += o.got; } p = c; } }
  for (let z = PAD.z0 + .3; z < PAD.z1; z += .4) for (let x = PAD.x0 + .3; x < PAD.x1; x += .4) { const d = PAD.y - s.H[s.idx(x, z)]; if (d > .05 && bucket > 0) { const v = Math.min(bucket, d * .16); s.deposit(x, z, v); bucket -= v; } } for (let i = 0; i < 40; i++) s.step(1 / 60); }
check('pad can be levelled with its own soil', s.metrics().grade >= .7, `${(s.metrics().grade * 100).toFixed(0)} %, ${bucket.toFixed(1)} m3 left over`);
process.exit(ok ? 0 : 1);
