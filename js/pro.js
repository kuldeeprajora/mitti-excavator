// Upgraded machines for the open world. Each one has its own model (assets/pro.glb, built by
// tools/build_pro.py) and replaces the standard machine once it has been bought.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { dressMaterials } from './machine.js';
export const PRO = {
  0: { id: 'mx300', name: 'MX 300 Pro excavator', price: 1400, about: 'Moves 30 % faster, digs harder and stops sooner. Level hold keeps the teeth at one height' },
  1: { id: 'bt14', name: 'BT 14 Pro truck', price: 1200, about: 'Carries 12 m³, drives faster, tips quicker and grips better on soft soil' },
  2: { id: 'd7', name: 'D7 Pro bulldozer', price: 1300, about: 'Pushes faster and level hold keeps the blade at one height over bumps' },
};
const shown = (list, on) => list.forEach(o => { o.visible = on; });
const own = g => g.isMesh ? [] : g.children.filter(o => o.isMesh);

// Closed belt around three wheels [x, y, radius], as evenly spaced points with a direction.
function belt(w) {
  const S = [], c = w.map((a, i) => { const b = w[(i + 1) % w.length], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy), t = Math.atan2(dy, dx) - Math.asin((b[2] - a[2]) / d) - Math.PI / 2; return { a, b, t, len: Math.sqrt(d * d - (b[2] - a[2]) ** 2) }; });
  c.forEach((e, i) => {   // e.t is the direction from each centre to the contact point
    const p = [e.a[0] + e.a[2] * Math.cos(e.t), e.a[1] + e.a[2] * Math.sin(e.t)], n = c[(i + 1) % c.length]; S.push({ p, dir: e.t + Math.PI / 2, len: e.len });
    let turn = n.t - e.t; while (turn < 0) turn += 2 * Math.PI; S.push({ c: e.b, from: e.t, len: turn * e.b[2], r: e.b[2] });
  });
  const total = S.reduce((s, q) => s + q.len, 0);
  return { total, at(u) { u = ((u % total) + total) % total; for (const q of S) { if (u > q.len) { u -= q.len; continue; } if (q.p) return [q.p[0] + Math.cos(q.dir) * u, q.p[1] + Math.sin(q.dir) * u, q.dir]; const a = q.from + u / q.r; return [q.c[0] + q.r * Math.cos(a), q.c[1] + q.r * Math.sin(a), a + Math.PI / 2]; } return [S[0].p[0], S[0].p[1], S[0].dir]; } };
}

export class Pro {
  constructor(P, tx, M, T) { Object.assign(this, { P, tx, M, T }); this.on = {}; }
  load() { return this.ready ||= new GLTFLoader().loadAsync('assets/pro.glb').then(g => { this.mats = dressMaterials(g.scene, this.tx); const p = this.p = {}; for (const o of [...g.scene.children]) { p[o.name] = o; o.position.set(0, 0, 0); }
    const pane = this.M.parts.cabglass, glass = (pane.isMesh ? pane : pane.children[0]).material; for (const k of ['xcabglass', 'xtruckglass', 'dcabglass']) p[k].traverse(o => { if (o.isMesh) { o.material = glass; o.layers.set(1); o.castShadow = false; o.renderOrder = 6; } }); }); }
  // Turns the bought machines on. Safe to call again after the standard models have arrived.
  async set(ids, D) { if (ids.length) await this.load(); const has = i => ids.includes(PRO[i].id); if (this.p) { this.digger(has(0)); this.truck(has(1)); this.dozer(has(2), D); } }
  digger(on) {
    const { M, P, p } = this; M.pro = on; if (!on) M.keep = null;
    if (!this.arm) {
      const skip = [M.fill, M.lumps, M.water], a = this.arm = { old: [], add: [p.xhouse, p.xcab, p.xcabglass, p.xunder] };
      for (const [g, n] of [[M.boomG, 'xboom'], [M.stickG, 'xstick'], [M.bucketG, 'xbucket'], [P.rocker, 'xrocker'], [P.plink, 'xplink']]) { a.old.push(...own(g).filter(o => !skip.includes(o))); g.add(p[n]); a.add.push(p[n]); }
      M.house.add(p.xhouse, p.xcab, p.xcabglass); M.root.add(p.xunder); M.coat(p.xbucket);
      a.paint = []; for (const o of [P.cab, ...Object.values(M.cyls).flat().map(c => c.b)]) o.traverse(m => { if (m.isMesh && m.material.name === 'paint') a.paint.push([m, m.material]); });
    }
    shown(this.arm.old, !on); shown(this.arm.add, on); for (const [m, was] of this.arm.paint) m.material = on ? this.mats.shell : was;
  }
  truck(on) {
    const { T, P, p } = this; T.upgrade(on);
    if (!this.lorry) {
      const l = this.lorry = { add: [p.xtruck, p.xtruckcab, p.xtruckglass, p.xbed], tyres: [], old: [] }; T.root.add(p.xtruck, p.xtruckcab, p.xtruckglass); T.bed.add(p.xbed);
      for (const w of T.wheels) { const u = w.userData, outer = u.x < 0 && Math.abs(u.z) > 1, inner = u.x < 0 && !outer; l.old.push(...own(u.t)); if (inner) continue; const t = p.xtyre.clone(); t.position.z = outer ? -.17 : 0; u.t.add(t); l.tyres.push([u.t, t]); }
    }
    shown(this.lorry.old, !on); shown(this.lorry.add, on); for (const [g, t] of this.lorry.tyres) { t.visible = on; g.position.y = on ? .07 : 0; } T.swG.position.z = T.eye.z = on ? -.72 : -.58;
  }
  dozer(on, D) {
    const { p } = this; D.pro = on; if (!on) D.keep = null; if (D.model.isPro) { if (!on) D.attach(this.stock); return; } if (!on) return;
    this.stock = D.model;
    if (!this.cat) {
      const g = this.cat = new THREE.Group(), blade = new THREE.Group(), N = 45, path = belt([[-1.36, .36, .325], [1.36, .36, .325], [-.62, 1, .385]]), rams = [-1, 1].map(s => { const b = p.dramB.clone(), r = p.dramR.clone(); g.add(b, r); return { b, r, z: s * .6 }; }), shoes = [];
      blade.name = 'blade'; blade.position.y = .37; blade.add(p.dblade); g.add(p.dbody, p.dcab, p.dcabglass, p.dtrack, blade); g.isPro = true;
      p.dshoe.traverse(o => { if (o.isMesh) { const m = new THREE.InstancedMesh(o.geometry, o.material, N * 2); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); shoes.push(m); } });
      const m = new THREE.Matrix4(), run = [0, 0], a = new THREE.Vector3(), b = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
      g.pose = (d, dt = 0) => {
        blade.rotation.z = Math.asin(Math.max(-.2, Math.min(.5, (d.lift - .07) / 2.65))); run[0] += (d.speed + (d.turn || 0)) * dt; run[1] += (d.speed - (d.turn || 0)) * dt;
        for (const r of rams) { a.set(1.55, 1.35, r.z); b.set(2.31, .6, r.z).applyAxisAngle(new THREE.Vector3(0, 0, 1), blade.rotation.z); b.y += .37; r.b.position.copy(a); r.r.position.copy(b); r.b.quaternion.setFromUnitVectors(X, b.clone().sub(a).normalize()); r.r.quaternion.copy(r.b.quaternion); }
        for (let t = 0; t < 2; t++) for (let i = 0; i < N; i++) { const [x, y, dir] = path.at(i / N * path.total - run[t]); m.makeRotationZ(dir + Math.PI); m.setPosition(x, y, t ? 1 : -1); for (const s of shoes) s.setMatrixAt(t * N + i, m); }
        for (const s of shoes) s.instanceMatrix.needsUpdate = true;
      };
    }
    D.attach(this.cat); this.cat.pose(D);
  }
  // Runs after the standard view switch, once per frame.
  view(inDigger, inTruck) {
    const { M, T, P, p } = this;
    if (M.pro) { const h = M.house.getObjectByName('upper_body'); if (h) h.visible = false; P.house.visible = false; p.xcab.visible = p.xcabglass.visible = !inDigger; }
    if (T.pro) { this.shell ||= T.root.children.find(o => o.getObjectByName?.('wheel_FL')); if (this.shell) this.shell.visible = false; P.truck.visible = P.truckglass.visible = false; for (const o of T.boxOld || []) o.visible = false; for (const w of T.wheels) w.visible = true; T.swG.visible = true; T.cb.visible = T.cr.visible = true; p.xtruckglass.visible = !inTruck; }
  }
}
