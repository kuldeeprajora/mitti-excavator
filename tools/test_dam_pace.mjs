// Can a player close the breach at a realistic pace? One 1.15 m3 bucket every 14 s, with uneven aim.
import { Sim } from '../js/sim.js'; import { GAP } from '../js/terrain.js';
const s = new Sim(); s.reset({ gapOpen: true, lake: -.35 }); let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; const o = []; let n = 0;
while (n < 20 && s.flow > .03) { const cx = GAP.x - .3 + (n % 3 - 1) * .8, cz = (rnd() - .5) * .8; for (let i = 0; i < 14 * 60; i++) { if (i < 60) s.deposit(cx + (rnd() - .5) * .9, cz + (rnd() - .5) * 1.4, 1.15 / 60); s.step(1 / 60); s.metrics(); } n++; o.push(s.flow.toFixed(2)); }
const ok = s.flow <= .05 && n >= 5; console.log(ok ? 'PASS' : 'FAIL', 'breach closed at player pace', n, 'buckets', o.join(' ')); process.exit(ok ? 0 : 1);
