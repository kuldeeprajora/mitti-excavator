// Attachments for the excavator: a narrow bucket for trenches, a hydraulic breaker and a grab.
import * as THREE from 'three';
import { TOOLS } from './machine.js';
const { min, max, abs, hypot, sin, PI } = Math, V3 = THREE.Vector3;
export const KIT = { std: { name: 'Bucket' }, narrow: { name: 'Narrow bucket', price: 120 }, breaker: { name: 'Breaker', price: 500 }, grab: { name: 'Grab', price: 300 } };
export class Tools {
  // g: M, loose(), rubble(), fx, sound, h
  constructor(g) { this.g = g; this.now = 'std'; this.t = 0; this.beat = 0; }
  dress(P) {
    const M = this.g.M, add = (...n) => { const G = new THREE.Group(); for (const k of n) { const o = P[k].clone(); o.position.set(0, 0, 0); G.add(o); } G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); G.visible = false; M.bucketG.add(G); return G; };
    this.parts = { narrow: add('tnarrow'), breaker: add('tbreaker', 'tchisel'), grab: add('tgrab') }; this.chisel = this.parts.breaker.children[1]; this.chisel.position.set(1.5, .25, 0); this.jaws = [1, -1].map(s => { const G = new THREE.Group(), o = P.tjaw.clone(); o.position.set(0, 0, 0); G.add(o); G.position.set(.66, .25 + s * .24, 0); G.scale.y = s; G.traverse(q => { if (q.isMesh) { q.castShadow = q.receiveShadow = true; if (s < 0) { q.material = q.material.clone(); q.material.side = THREE.DoubleSide; } } }); this.parts.grab.add(G); return G; }); M.coat(this.parts.narrow); this.set(this.now);
  }
  // The bucket itself, standard or Pro, is hidden while something else hangs there.
  set(n) {
    const M = this.g.M; this.now = n; if (!this.parts) return; if (M.toolName !== n) { M.load = M.wat = 0; M.grip = false; } M.tool = TOOLS[n]; M.toolName = n; const own = [M.fill, M.lumps, M.water, ...Object.values(this.parts)]; this.hid ||= []; for (const o of this.hid) o.visible = true; this.hid = [];
    if (n !== 'std') for (const o of M.bucketG.children) if (!own.includes(o) && o.visible) { o.visible = false; this.hid.push(o); } for (const k in this.parts) this.parts[k].visible = k === n;
  }
  // before the standard or the Pro machine is dressed, everything goes back to how it was
  bare() { for (const o of this.hid || []) o.visible = true; this.hid = []; }
  update(dt, driving) {
    const M = this.g.M; if (!this.parts || !M.tip) return; this.t += dt;
    if (this.now === 'grab') { this.open = (this.open ?? 0) + ((M.grip ? this.full ? .55 : 1 : 0) - (this.open ?? 0)) * (1 - Math.exp(-dt * 6)); for (const [i, G] of this.jaws.entries()) G.rotation.z = (i ? -1 : 1) * (.72 - this.open * .62); this.full = this.g.loose().bodies.some(b => b.held); return; }
    if (this.now !== 'breaker') return;
    // the chisel hammers by itself as soon as it presses on something hard
    const [x, y, z] = M.tip, R = this.g.rubble(), G = M.h(x, z) > y - .06 && M.h(x, z, 2) < .05, rock = this.stone(x, y, z), wall = R?.touches(x, y, z, .28), on = driving && (wall || rock || G); this.hit = on; const k = on ? max(0, sin(this.t * 58)) : 0; this.chisel.position.x = 1.5 - .07 + .07 * k; if (!on) return;
    M.vp += Math.sin(this.t * 58) * .012; M.strain = max(M.strain, .7); if ((this.beat -= dt) > 0) return; this.beat = .108; this.g.sound.hammer(); this.g.sound.hit(.12, 210 + Math.random() * 60); this.g.fx.puff(x, y, z, (Math.random() - .5), .5, (Math.random() - .5), .3, .16, .6, .8, 1.8);
    const d = this.dir(); if (wall) R.strike(x, y, z, .34, d.x * 1.1, d.y * 1.1, d.z * 1.1, .3); if (rock) { rock.hurt = (rock.hurt || 0) + .1; if (rock.hurt >= 1) this.g.split(rock); }
  }
  dir() { return new V3(1, 0, 0).transformDirection(this.g.M.bucketG.matrixWorld); }
  stone(x, y, z) { let n = null, m = .32; const L = this.g.loose(); L.each(x, z, 3, e => { if (e.n !== 'rock' && e.n !== 'chunk' && e.kind?.name !== 'granite-boulder' || e.o.dead) return; const b = e.body, o = e.o, k = e.prop ? 1 : o.s || 1, p = b ? b.p : e.prop ? o.o.position : { x: o.x, y: (o.y ?? this.g.h(o.x, o.z)) + .4 * k, z: o.z }, d = hypot(p.x - x, p.y - y, p.z - z) - max(...e.s.half) * k * .8; if (d < m && !(e.n === 'chunk' && max(...e.s.half) < .3)) { m = d; n = e; } }); for (const b of L.bodies) if (b.e && (b.e.n === 'rock' || b.e.kind?.name === 'granite-boulder')) { const d = hypot(b.p.x - x, b.p.y - y, b.p.z - z) - b.long * .8; if (d < m) { m = d; n = b.e; } } return n; }
}
