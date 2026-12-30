import { Sim } from './sim.js';
import { N, ORG } from './terrain.js';
import { FRESH, CELLS } from './chunk.js';
import { ROADS } from './land.js';
let sim, acc = 0, gen, moving = null, left = [], tick = 0, late = [], forms = []; const pool = [];
const mk = () => ({ T0: new Float32Array(N * N * 4), T1: new Float32Array(N * N * 4), T2: new Uint8Array(N * N * 4) });
function arrived({ data: g }) {
  if (g.epoch !== sim.epoch || !moving) return;
  const fresh = new Map(g.list.map(([I, J], n) => [I + ',' + J, { out: g.out, off: n * FRESH.length * CELLS }]));
  left.push(...sim.move(g.org[0], g.org[1], fresh)); moving = null; form(); late = late.filter(d => !(sim.near(d[0], d[1], 1) && sim.deposit(d[0], d[1], d[2]))); // tipped out while the player was elsewhere
}
const form = () => { forms = forms.filter(o => !(sim.near(o.x, o.z, Math.hypot(o.a, o.b) + 4) && (sim.shape(o), true))); };
onmessage = ({ data: m }) => {
  if (m.type === 'port') { gen = m.port; gen.onmessage = arrived; return; }
  if (m.type === 'move') { if (moving || !sim) return; moving = m.org; const list = sim.need(...m.org); if (!list.length || !gen) arrived({ data: { epoch: sim.epoch, org: m.org, list: [], out: null } }); else gen.postMessage({ org: m.org, epoch: sim.epoch, list }); return; }
  if (m.type === 'dump') { postMessage({ dump: sim.dump(), id: m.id }); return; }
  if (m.type === 'job') { sim.job = m.job; return; }
  if (m.type === 'lane') { ROADS.find(r => r.name === 'Village lane').paved = +m.on; return; }
  if (m.type === 'shape') { forms.push(...m.list); form(); return; }
  if (m.type === 'reset') { late = []; forms = []; sim ? sim.reset(m.opts) : sim = new Sim(m.opts); acc = 0; moving = null; left = m.save ? sim.restore(m.save) : []; if (!pool.length) pool.push(mk()); send({ reset: m.id }, true); return; }
  if (m.buf) pool.push(m.buf);
  if (m.type !== 'step') return;
  const t0 = performance.now(), out = { got: 0, shoved: 0, firm: 0 }; let water = 0;
  if (m.lake !== undefined) sim.lakeTarget = m.lake;
  for (const d of m.deposits) if (d[3]) sim.addWater(d[0], d[1], d[2]); else if (!sim.near(d[0], d[1], 1)) late.push(d); else sim.deposit(d[0], d[1], d[2]);
  for (const d of m.digs) sim.dig(d.p, d.c, Math.max(0, m.room - out.got), d.collect, d.push, out, d.teeth);
  const loaded={got:0,shoved:0,firm:0};
  for(const d of m.loader||[])sim.dig(d.p,d.c,Math.max(0,m.loaderRoom-loaded.got),true,d.push,loaded);
  for(const row of m.drum||[])sim.roll(row);
  const hand = m.crew ? { got: 0, shoved: 0, firm: 0 } : null; for (const d of m.crew || []) sim.dig(d.p, d.c, Math.max(0, .06 - hand.got), true, d.push, hand);
  if (m.shove) sim.shove(m.shove.pts, m.shove.vx, m.shove.vz);
  if (m.scoop) water = sim.scoopWater(...m.scoop);
  if (m.track) sim.track(m.track);
  acc = Math.min(acc + m.dt, .05); const h = 1 / 60; while (acc >= h) { sim.step(h); acc -= h; }
  sim.settleMisc(m.dt, m.rain);
  send({ loaded, hand, dug: out, water, ms: performance.now() - t0 }, false);
};
function send(o, force) { const b = pool.pop() || mk(); sim.pack(b.T0, b.T1, b.T2); o.buf = b; o.org = [ORG.x, ORG.z]; if (left.length) { o.left = left; left = []; } o.metrics = sim.metrics(); postMessage(o, [b.T0.buffer, b.T1.buffer, b.T2.buffer]); }
