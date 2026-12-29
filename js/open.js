// Open world: contracts, money, fuel, map, fast travel and the save file.
import * as THREE from 'three';
import { baseHeight, HAUL, ORG } from './terrain.js';
import { PLACES, QUARRY, LAKE2, lines, WL, FIELDS } from './land.js';
import { tr } from './i18n.js';
import { FAR, FS } from './far.js';
import { U } from './world.js';
const $ = s => document.querySelector(s), rs = n => '₹' + Math.round(n).toLocaleString('en-IN'), cl = (x, a, b) => Math.max(a, Math.min(b, x));
const box = (x, z, w, l) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - l / 2, z1: z + l / 2, x, z });
// need: share of the area (or m³) that finishes the job. deep: metres below the surrounding ground.
export const JOBS = [
  { id: 'house', name: 'House foundation', who: 'Rampur village', kind: 'dig', ...box(-196, 176, 8, 6), deep: 1.1, need: .85, pay: 26000, unit: '%', text: 'Dig the marked 8 × 6 m foundation 1.1 m deep. Green ground is at the right depth.', use: 'Excavator' },
  { id: 'stone', name: 'Stone for the school', who: 'School plot', kind: 'haul', x: -290, z: 80, need: 8, pay: 24000, unit: 'm³', text: 'Load the truck at the quarry (or anywhere) and tip 8 m³ at the marked spot beside the school.', use: 'Excavator + truck' },
  { id: 'level', name: 'Warehouse plot', who: 'Warehouse plot', kind: 'grade', ...box(392, 30, 14, 10), deep: 0, need: .8, pay: 34000, unit: '%', text: 'Level the uneven plot. Red is too high, blue is too low.', use: 'Bulldozer or excavator' },
  { id: 'pond', name: 'Farm pond', who: 'River bank', kind: 'water', ...box(171, 176, 12, 12), need: 45, pay: 38000, unit: 'm³', text: 'The empty pond beside the river needs water. Dig a channel from the pond to the river.', use: 'Excavator' },
  { id: 'road', name: 'Road repair', who: 'Village road', kind: 'pave', ...box(-130, 236, 4.6, 4.6), deep: 0, need: .8, pay: 42000, unit: '%', text: 'Rain washed a hole in the village road. Fill it with soil to road level, then compact it with the roller until the tar is back.', use: 'Truck or loader, then roller' },
  { id: 'trench', name: 'Water line trench', who: 'School plot', kind: 'dig', ...box(-250, 60, 1.6, 14), deep: 1, need: .85, pay: 22000, unit: '%', text: 'Dig a straight 14 m trench, 1 m deep, for the new water pipe.', use: 'Excavator' },
];
const SITES = [['Rampur village', -176, 240], ['Fuel station yard', -36, 124], ['Machine depot', 280, 26], ['Farm', 48, 206], ['Lake camp', 300, 300]];
export const PRICE = { 2: 45000, 3: 60000, 4: 40000 };
const SPOTS = [{ name: 'Dam site', x: -3.7, z: 0, home: 1 }, ...PLACES.filter(p => !/^plot/.test(p.id)).map(p => ({ name: p.name, x: p.x, z: p.z })), { name: 'Quarry', x: QUARRY.x, z: QUARRY.z + 62 }, { name: 'River bridge', x: 160, z: 106 }];

/* terrain edits live in IndexedDB because they can be several megabytes */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('mitti', 1); r.onupgradeneeded = () => r.result.createObjectStore('world'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const q = f(d.transaction('world', mode).objectStore('world')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { d.close(); } };

export class Open {
  constructor(g) {
    this.g = g; this.state = { money: 15000, done: {}, owned: [], hauls: 0, ...g.store.get('open', {}) }; this.job = null; this.ticks = 0; this.map = null; this.sel = null;
    const beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float time;void main(){float a=pow(1.-u.y,2.2)*.42*(.8+.2*sin(time*2.5-u.y*9.));gl_FragColor=vec4(vec3(1.5,.62,.08),a);}' })); beam.layers.set(1); beam.renderOrder = 5; beam.visible = false; g.scene.add(beam);
    $('#mapList').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.pick(+b.dataset.i); }); $('#bigmap').addEventListener('click', e => { const r = e.target.getBoundingClientRect(), w = Math.min(r.width, r.height), x = (e.clientX - r.left - r.width / 2) / w * FS, z = (e.clientY - r.top - r.height / 2) / w * FS; let b = 45, n = -1; this.items().forEach((q, i) => { const d = Math.hypot(q.x - x, q.z - z); if (d < b) { b = d; n = i; } }); if (n >= 0) this.pick(n); });
    $('#mapGo').onclick = () => { const q = this.sel; this.close(); if (q) { if (q.job) this.take(q.job); this.travel(q); } }; $('#mapTake').onclick = () => { const q = this.sel; this.close(); if (q?.job) this.take(q.job); }; $('#mapClose').onclick = () => this.close(); $('#map').onclick = () => this.open();
    $('#bigmap').width = $('#bigmap').height = 1120;
  }
  get on() { return this.g.mission() === 'free'; }
  /* ------------------------------------------------------------- contracts */
  offers() { const L = JOBS.filter(j => !this.state.done[j.id]), s = SITES[this.state.hauls % SITES.length], d = Math.hypot(s[1] - QUARRY.x, s[2] - QUARRY.z); L.push({ id: 'order' + this.state.hauls, name: 'Soil order', who: s[0], kind: 'haul', x: s[1], z: s[2], need: 8, pay: Math.round((9000 + d * 22) / 500) * 500, unit: 'm³', text: '{0} needs 8 m³ of soil or gravel. Fill the truck anywhere and tip it at the marked spot.', use: 'Excavator + truck', again: 1 }); return L; }
  text(j) { return tr(j.text, tr(j.who)); }
  take(j) {
    this.job = { ...j }; this.v = 0; this.hold = 0; const g = this.g; g.T.zone = j.kind === 'haul' ? { x: j.x, z: j.z, r: 4.2 } : null; g.T.delivered = 0; const y = this.job.y = j.kind === 'water' ? WL : baseHeight(j.x, j.z, false) - (j.deep || 0);
    U.grade.value = j.kind === 'dig' || j.kind === 'grade' ? 1 : 0; U.plotR.value.set(j.x0 ?? 0, j.x1 ?? 0, j.z0 ?? 0, j.z1 ?? 0); U.plotY.value = y; g.worker.postMessage({ type: 'job', job: j.kind === 'haul' ? null : { id: j.id, kind: j.kind, x0: j.x0, x1: j.x1, z0: j.z0, z1: j.z1, y } });
    this.g.toast(j.name); this.panel(); this.save();
  }
  drop() { this.job = null; this.g.T.zone = null; U.grade.value = 0; this.beam.visible = false; this.g.worker.postMessage({ type: 'job', job: null }); this.panel(); }
  panel() { const j = this.job; $('#mName').textContent = tr(j ? j.name : 'Open world'); $('#brief').textContent = j ? this.text(j) : tr('Dig, drive and build anywhere. Contracts pay for new machines.'); $('#tip').textContent = j ? tr('Use: {0}', tr(j.use)) : tr('Press N or tap the map to choose a job.'); $('#prog').hidden = !j; $('#obj').classList.remove('small'); clearTimeout(this.sm); this.sm = setTimeout(() => $('#obj').classList.add('small'), 12000); }
  /* ---------------------------------------------------------------- travel */
  // Finds room for the whole fleet around a point: level, dry, off the road and clear of walls and trees.
  travel(q, only) {
    const g = this.g, j = q.job, L = only || g.fleet().filter(v => v.unlocked !== false), used = [], cur = g.current(); L.sort((a, b) => (b === cur) - (a === cur));
    const ok = (x, z, r) => { const h = FAR.h(x, z), n = lines(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 460 || h < -.2 || n.road - n.half < 2.6 || n.river < 21) return false; if (j?.x0 !== undefined && x > j.x0 - r && x < j.x1 + r && z > j.z0 - r && z < j.z1 + r) return false; if (j?.kind === 'haul' && Math.hypot(x - j.x, z - j.z) < 7) return false; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (Math.abs(FAR.h(x + a, z + b) - h) > .75) return false; if (g.places.gap(x, z) < 3.4 || FIELDS.some(f => Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2) < 3)) return false; let tree = false; g.trees.near(x, z, t => { if (Math.hypot(t.x - x, t.z - z) < 3.6) tree = true; }); return !tree && used.every(u => Math.hypot(u[0] - x, u[1] - z) > 7.6); };
    if (q.home) { g.home(); g.toast(q.name); return; }
    for (const v of L) { let s = null; for (let r = j ? 8 : 4; r < 90 && !s; r += 3) for (let a = 0; a < 6.28; a += 2.4 / r * 1.6) { const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; if (ok(x, z, 5)) { s = [x, z]; break; } } if (!s) continue; used.push(s); const yaw = Math.atan2(-(q.z - s[1]), q.x - s[0]); g.put(v, s[0], s[1], yaw); }
    g.arrived(); g.toast(q.name);
  }
  /* ------------------------------------------------------------------ map */
  items() { return [...this.offers().map(j => ({ job: j, name: j.name, x: j.x, z: j.z, pay: j.pay })), ...SPOTS]; }
  paint() {
    if (this.map) return this.map; const S = 560, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S), H = FAR.H, d = im.data;
    for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o += 4) { const k = (j * 2) * FS + i * 2, h = H[k], X = i * 2 - 559, Z = j * 2 - 559, b = FAR.bare(X, Z), f = FAR.f1[k * 4 + 3], sh = cl(1 + (h - (H[k - FS * 2 - 2] ?? h)) * .22, .6, 1.4); let r = 96 - b * -52, g = 122 - b * 14, u = 66 + b * 8; if (f > 200) { r = 205; g = 176; u = 92; } else if (f > 60) { r = 98; g = 140; u = 58; } r *= sh; g *= sh; u *= sh; if (FAR.f1[k * 4] < 133) { r = 62; g = 64; u = 68; } if ((h < WL && lines(X, Z).river < 30) || Math.hypot(X - LAKE2.x, Z - LAKE2.z) < LAKE2.r && h < WL || (Math.abs(X) < 34 && Z < -4 && Z > -36 && h < -.35)) { r = 62; g = 124; u = 152; } d[o] = r; d[o + 1] = g; d[o + 2] = u; d[o + 3] = 255; }
    x.putImageData(im, 0, 0); x.fillStyle = 'rgba(30,58,26,.55)'; for (const t of this.g.trees.list) x.fillRect((t.x + 560) / 2 - 1, (t.z + 560) / 2 - 1, 2.4, 2.4); return this.map = c;
  }
  open() { if (!this.on) return; this.g.freeze(true); $('#mapView').hidden = false; this.sel = null; this.draw(); $('#mapList').innerHTML = this.items().map((q, i) => `<button data-i="${i}"><b>${tr(q.name)}</b><span>${q.job ? rs(q.pay) : Math.round(Math.hypot(q.x - this.g.current().x, q.z - this.g.current().z)) + ' m'}</span></button>`).join(''); this.pick(-1); }
  close() { $('#mapView').hidden = true; this.g.freeze(false); }
  pick(i) { const q = this.items()[i]; this.sel = q || null; [...$('#mapList').children].forEach((b, n) => b.classList.toggle('on', n === i)); $('#mapInfo').innerHTML = q ? `<b>${tr(q.name)}</b>${q.job ? `<p>${this.text(q.job)}</p><p>${tr(q.job.use)} · ${rs(q.pay)}</p>` : `<p>${tr('Move every machine you own to this place.')}</p>`}` : `<b>${rs(this.state.money)}</b><p>${tr('Choose a contract or a place, on the map or in the list.')}</p>`; $('#mapGo').hidden = !q; $('#mapTake').hidden = !q?.job; $('#mapGo').textContent = tr(q?.job ? 'Take job and go there' : 'Go there'); this.draw(); }
  draw() {
    const x = $('#bigmap').getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(this.paint(), 0, 0, 1120, 1120); const T = (t, a, b, c = '#fff', s = 24) => { x.font = `700 ${s}px "Barlow Condensed", system-ui`; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(10,14,12,.75)'; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    for (const s of SPOTS) { x.fillStyle = '#fff'; x.beginPath(); x.arc(s.x + 560, s.z + 560, 6, 0, 7); x.fill(); T(tr(s.name), s.x + 560, s.z + 546); }
    for (const j of this.offers()) { const a = j.x + 560, b = j.z + 560, on = this.sel?.job?.id === j.id || this.job?.id === j.id; x.fillStyle = on ? '#fff' : '#ef6c1a'; x.strokeStyle = '#141814'; x.lineWidth = 4; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 13, b - 22); x.arc(a, b - 28, 15, 2.6, .54); x.closePath(); x.fill(); x.stroke(); x.fillStyle = on ? '#ef6c1a' : '#fff'; x.font = '800 20px system-ui'; x.textAlign = 'center'; x.fillText('₹', a, b - 21); }
    for (const v of this.g.fleet()) if (v.unlocked !== false) this.arrow(x, v.x + 560, v.z + 560, v.yaw, v === this.g.current(), 2);
  }
  arrow(x, a, b, yaw, me, k = 1) { x.save(); x.translate(a, b); x.rotate(-yaw); x.scale(k, k); x.fillStyle = me ? '#ffb03a' : '#fff'; x.strokeStyle = '#111'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(7, 0); x.lineTo(-5, 4.6); x.lineTo(-2.4, 0); x.lineTo(-5, -4.6); x.closePath(); x.fill(); x.stroke(); x.restore(); }
  mini() {
    const x = $('#map').getContext('2d'), V = this.g.current(), S = 156, k = .8, X = a => 78 + (a - V.x) * k, Z = a => 78 + (a - V.z) * k; x.fillStyle = '#1c2a1e'; x.fillRect(0, 0, S, S); const w = S / k / 2; x.drawImage(this.paint(), (V.x + 560) / 2 - w / 2, (V.z + 560) / 2 - w / 2, w, w, 0, 0, S, S);
    for (const c of this.g.cars()) { x.fillStyle = '#dfe7ea'; x.fillRect(X(c.x) - 2, Z(c.z) - 2, 4, 4); } for (const v of this.g.fleet()) if (v.unlocked !== false && v !== V) this.arrow(x, X(v.x), Z(v.z), v.yaw, false);
    const pin = (px, pz, col) => { let a = X(px) - 78, b = Z(pz) - 78; const m = Math.max(Math.abs(a), Math.abs(b)); if (m > 70) { a *= 70 / m; b *= 70 / m; } x.fillStyle = col; x.strokeStyle = '#111'; x.lineWidth = 1.5; x.beginPath(); x.arc(78 + a, 78 + b, 5, 0, 7); x.fill(); x.stroke(); }; if (this.job) pin(this.job.x, this.job.z, '#ff7a1a'); else for (const j of this.offers()) if (Math.hypot(j.x - V.x, j.z - V.z) < 90) pin(j.x, j.z, '#ff7a1a'); this.arrow(x, 78, 78, V.yaw, true, 1.25);
  }
  /* ------------------------------------------------------------- every frame */
  update(dt, metrics) {
    const g = this.g, V = g.current(), j = this.job, s = this.state; if ((this.ticks -= dt) < 0) { this.ticks = .15; this.mini(); const h = g.sky.hour, H = Math.floor(h), sp = Math.round(Math.abs(V.speed || (V.moving || 0)) * 3.6); $('#stat').textContent = `${rs(s.money)}   ${String(H).padStart(2, '0')}:${String(Math.floor((h - H) * 6) * 10).padStart(2, '0')}${g.sky.rain > .1 ? '  ' + tr('Rain') : ''}   ${sp} km/h   ${tr('Fuel')} ${Math.round((V.fuel ?? 1) * 100)}%`; $('#lakeBox').hidden = Math.max(Math.abs(V.x), Math.abs(V.z)) > 56; }
    if ('fuel' in V) V.fuel = Math.max(0, V.fuel - dt * (.00012 + (V.strain || 0) * .0007)); // about half an hour of hard work
    if (V.fuel < .98 && Math.hypot(V.x + 52, V.z - 116) < 14 && Math.abs(V.speed || V.moving || 0) < .4) { const q = Math.min(1 - V.fuel, dt * .12, s.money / 4000); V.fuel += q; s.money -= q * 4000; this.pump = 1; } else if (this.pump) { this.pump = 0; g.toast('Tank filled'); }
    if (V.fuel < .1 && !this.low) { this.low = 1; g.toast('Low fuel. Fill up at the fuel station'); } if (V.fuel > .2) this.low = 0;
    if (j) {
      const v = j.kind === 'haul' ? g.T.delivered : metrics.job?.id === j.id ? metrics.job.v : this.v; this.v = v; const f = cl(v / j.need, 0, 1), d = Math.hypot(V.x - j.x, V.z - j.z); $('#pbar i').style.width = f * 100 + '%'; $('#pval').textContent = d > 45 ? tr('{0} m away', Math.round(d)) : j.unit === '%' ? `${Math.round(v * 100)} / ${Math.round(j.need * 100)} %` : `${v.toFixed(1)} / ${j.need} m³`;
      const r = j.kind === 'haul' ? 4.2 : Math.hypot(j.x1 - j.x0, j.z1 - j.z0) / 2 + .5; this.beam.visible = d > r + 10; this.beam.position.set(j.x, g.M.h(j.x, j.z) + (d > 60 ? 16 : 2.5), j.z); this.beam.scale.set(d > 60 ? 1.6 : r, d > 60 ? 34 : 6, d > 60 ? 1.6 : r);
      this.hold = f >= 1 ? (this.hold || 0) + dt : 0; if (this.hold > 1) { s.money += j.pay; if (j.again) s.hauls++; else s.done[j.id] = 1; g.sound.chime(); g.toast(tr('{0} finished. {1} earned', tr(j.name), rs(j.pay))); this.drop(); this.save(true); }
    }
    if ((this.auto = (this.auto ?? 25) - dt) < 0) { this.auto = 25; this.save(true); }
  }
  buy(i) { const s = this.state, p = PRICE[i]; if (s.money < p) { this.g.toast(tr('You need {0}. Finish contracts to earn it', rs(p))); return false; } s.money -= p; s.owned.push(i); this.save(); return true; }
  /* ------------------------------------------------------------------ save */
  save(ground) { if (!this.on || !this.live) return; const g = this.g, s = this.state; s.hour = g.sky.hour; s.at = g.fleet().map(v => [+v.x.toFixed(2), +v.z.toFixed(2), +v.yaw.toFixed(3), +(v.fuel ?? 1).toFixed(3)]); s.act = g.fleet().indexOf(g.current()); s.job = this.job?.id || null; g.store.set('open', s); if (ground) g.worker.postMessage({ type: 'dump', id: 1 }); }
  dumped(list) { idb('readwrite', o => o.put(list, 'edits')).catch(e => console.warn('save', e)); }
  edits() { return idb('readonly', o => o.get('edits')).catch(() => null); }
  async wipe() { this.live = false; this.g.store.set('open', {}); await idb('readwrite', o => o.delete('edits')).catch(() => 0); location.reload(); }
  // Puts the player back where the last session ended.
  resume() { const s = this.state; this.live = true; for (const i of s.felled || []) { const t = this.g.trees.list[i]; if (t && !t.fall) t.dead = true; } if (s.at) this.g.fleet().forEach((v, i) => { const p = s.at[i]; if (!p) return; this.g.put(v, p[0], p[1], p[2]); v.fuel = p[3]; }); const j = this.offers().find(q => q.id === s.job); if (j) this.take(j); else this.drop(); return s.act || 0; }
}
export { rs, HAUL, ORG };
