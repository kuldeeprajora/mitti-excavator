import { Sim } from './sim.js';
import { N } from './terrain.js';
let sim, acc = 0; const pool = [];
const mk = () => ({ T0: new Float32Array(N * N * 4), T1: new Float32Array(N * N * 4), T2: new Uint8Array(N * N * 4) });
onmessage = ({ data: m }) => {
  if (m.type === 'reset') { sim ? sim.reset(m.opts) : sim = new Sim(m.opts); acc = 0; if (!pool.length) pool.push(mk()); send({ reset: m.id }, true); return; }
  if (m.buf) pool.push(m.buf);
  if (m.type !== 'step') return;
  const t0 = performance.now(), out = { got: 0, shoved: 0, firm: 0 }; let water = 0;
  if (m.lake !== undefined) sim.lakeTarget = m.lake;
  for (const d of m.deposits) d[3] ? sim.addWater(d[0], d[1], d[2]) : sim.deposit(d[0], d[1], d[2]);
  for (const d of m.digs) sim.dig(d.p, d.c, Math.max(0, m.room - out.got), d.collect, d.push, out, d.teeth);
  const loaded={got:0,shoved:0,firm:0};
  for(const d of m.loader||[])sim.dig(d.p,d.c,Math.max(0,m.loaderRoom-loaded.got),true,d.push,loaded);
  for(const row of m.drum||[])sim.roll(row);
  if (m.shove) sim.shove(m.shove.pts, m.shove.vx, m.shove.vz);
  if (m.scoop) water = sim.scoopWater(...m.scoop);
  if (m.track) sim.track(m.track);
  acc = Math.min(acc + m.dt, .05); const h = 1 / 60; while (acc >= h) { sim.step(h); acc -= h; }
  sim.settleMisc(m.dt);
  send({ loaded, dug: out, water, ms: performance.now() - t0 }, false);
};
function send(o, force) { const b = pool.pop() || mk(); sim.pack(b.T0, b.T1, b.T2); o.buf = b; o.metrics = sim.metrics(); postMessage(o, [b.T0.buffer, b.T1.buffer, b.T2.buffer]); }
