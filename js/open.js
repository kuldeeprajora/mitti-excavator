// Open world: contracts, money, fuel, map, fast travel and the save file.
import * as THREE from 'three';
import { baseHeight, HAUL, ORG } from './terrain.js';
import { PLACES, QUARRY, LAKE2, lines, WL, FIELDS } from './land.js';
import { tr } from './i18n.js';
import { FAR, FS } from './far.js';
import { U } from './world.js';
import { STORY } from './story.js';
import { KINDS, SHOP, zone } from './finds.js';
const $ = s => document.querySelector(s), rs = n => '◆ ' + Math.floor(n + 1e-6).toLocaleString('en-US') + ' Pana', cl = (x, a, b) => Math.max(a, Math.min(b, x));
const box = (x, z, w, l) => ({ x0: x - w / 2, x1: x + w / 2, z0: z - l / 2, z1: z + l / 2, x, z });
// need: share of the area (or m³) that finishes the job. deep: metres below the surrounding ground.
export const JOBS = [
  { id: 'house', name: 'House foundation', who: 'Rampur village', kind: 'dig', ...box(-196, 176, 8, 6), deep: 1.1, need: .85, pay: 260, unit: '%', text: 'Dig the marked 8 × 6 m foundation 1.1 m deep. Green ground is at the right depth.', use: 'Excavator' },
  { id: 'stone', name: 'Stone for the school', who: 'School plot', kind: 'haul', x: -290, z: 80, need: 8, pay: 240, unit: 'm³', text: 'Load the truck at the quarry (or anywhere) and tip 8 m³ at the marked spot beside the school.', use: 'Excavator + truck' },
  { id: 'level', name: 'Warehouse plot', who: 'Warehouse plot', kind: 'grade', ...box(392, 30, 14, 10), deep: 0, need: .8, pay: 340, unit: '%', text: 'Level the uneven plot. Red is too high, blue is too low.', use: 'Bulldozer or excavator' },
  { id: 'pond', name: 'Farm pond', who: 'River bank', kind: 'water', ...box(171, 176, 12, 12), need: 45, pay: 380, unit: 'm³', text: 'The empty pond beside the river needs water. Dig a channel from the pond to the river.', use: 'Excavator' },
  { id: 'road', name: 'Road repair', who: 'Village road', kind: 'pave', ...box(-130, 236, 4.6, 4.6), deep: 0, need: .8, pay: 420, unit: '%', text: 'Rain washed a hole in the village road. Fill it with soil to road level, then compact it with the roller until the tar is back.', use: 'Truck or loader, then roller' },
  { id: 'trench', name: 'Water line trench', who: 'School plot', kind: 'dig', ...box(-250, 60, 1.6, 14), deep: 1, need: .85, pay: 220, unit: '%', text: 'Dig a straight 14 m trench, 1 m deep, for the new water pipe.', use: 'Excavator' },
];
const SITES = [['Rampur village', -176, 240], ['Fuel station yard', -36, 124], ['Machine depot', 280, 26], ['Farm', 48, 206], ['Lake camp', 300, 300]];
export const PRICE = { 2: 450, 3: 600, 4: 400 };
// Ground for sale. day: what it earns every morning. Empty land hides more old things for its owner.
export const LAND = [
  { id: 'west', name: 'West wheat field', x: -30, z: 170, w: 56, l: 58, price: 500, day: 45 }, { id: 'corn', name: 'Corn field', x: 62, z: 158, w: 44, l: 50, price: 430, day: 38 }, { id: 'south', name: 'South wheat field', x: -66, z: 262, w: 60, l: 70, price: 620, day: 56 },
  { id: 'farm', name: 'Rampur farm', x: 26, z: 205, w: 52, l: 34, price: 1500, day: 140 }, { id: 'pump', name: 'Fuel station', x: -52, z: 116, w: 34, l: 30, price: 2200, day: 170, note: 'Fuel is free for its owner.' },
  { id: 'river', name: 'Riverside land', x: 150, z: 130, w: 34, l: 40, price: 320, day: 0 }, { id: 'pit', name: 'Quarry edge', x: -36, z: -336, w: 40, l: 44, price: 480, day: 0 }, { id: 'lake', name: 'Lakeside land', x: 262, z: 300, w: 38, l: 42, price: 400, day: 0 }, { id: 'hill', name: 'Hill land', x: 392, z: -30, w: 46, l: 46, price: 260, day: 0 },
];
const TANK = { id: 'tank', name: "Harilal Sagar", x: 141, z: 262, w: 36, l: 36, day: 60 };
const SPOTS = [{ name: 'Dam site', x: -3.7, z: 0, home: 1 }, ...PLACES.filter(p => !/^plot/.test(p.id)).map(p => ({ name: p.name, x: p.x, z: p.z })), { name: 'Quarry', x: QUARRY.x, z: QUARRY.z + 62 }, { name: 'River bridge', x: 160, z: 106 }, { name: SHOP.name, x: SHOP.x, z: SHOP.z, shop: 1 }];

/* terrain edits live in IndexedDB because they can be several megabytes */
const db = () => new Promise((ok, no) => { const r = indexedDB.open('mitti', 1); r.onupgradeneeded = () => r.result.createObjectStore('world'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const idb = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const q = f(d.transaction('world', mode).objectStore('world')); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { d.close(); } };

function board(name, sub) {
  const G = new THREE.Group(), c = document.createElement('canvas'), x = (c.width = 512, c.height = 256, c.getContext('2d')); x.fillStyle = '#e9dfc4'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(90,64,34,${Math.random() * .08})`; x.fillRect(Math.random() * 512, Math.random() * 256, 20 + Math.random() * 120, 1 + Math.random() * 2); } x.strokeStyle = '#8c2f1b'; x.lineWidth = 10; x.strokeRect(14, 14, 484, 228); x.fillStyle = '#8c2f1b'; x.textAlign = 'center'; let f = 64; do x.font = `800 ${f}px "Barlow Condensed", system-ui`; while (x.measureText(name).width > 440 && (f -= 3) > 20); x.fillText(name, 256, 128); x.fillStyle = '#3a2c1c'; x.font = '600 38px "Barlow Condensed", system-ui'; x.fillText(sub, 256, 194);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const wood = new THREE.MeshStandardMaterial({ color: 0x5b4027, roughness: .9 }), face = new THREE.MeshStandardMaterial({ map: t, roughness: .75 }); for (const s of [-.62, .62]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.045, .055, 2.1, 20), wood); p.position.set(s, 1.05, 0); G.add(p); const k = new THREE.Mesh(new THREE.SphereGeometry(.047, 20, 12), wood); k.position.set(s, 2.1, 0); G.add(k); } const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, .75, .045), [wood, wood, wood, wood, face, face]); b.position.set(0, 1.6, .06); G.add(b); G.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); return G;
}

export class Open {
  constructor(g) {
    this.g = g; this.state = { coins: 150, done: {}, owned: [], hauls: 0, story: 0, land: [], found: {}, tasks: {}, tools: [], ...g.store.get('open', {}) }; { const n = Object.keys(g.store.get('done', {})).length; if (n) { for (const i of [2, 3, 4]) if (n >= i - 1 && !this.state.owned.includes(i)) this.state.owned.push(i); g.store.set('open', this.state); g.store.set('done', {}); } } this.job = null; this.ticks = 0; this.map = null; this.sel = null;
    const beam = this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: U.time }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;uniform float time;void main(){float a=pow(1.-u.y,2.2)*.42*(.8+.2*sin(time*2.5-u.y*9.));gl_FragColor=vec4(vec3(1.5,.62,.08),a);}' })); beam.layers.set(1); beam.renderOrder = 5; beam.visible = false; g.scene.add(beam);
    this.signs = []; this.tab = 'jobs'; $('#mapTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { this.tab = b.dataset.tab; this.sel = null; this.fill(); this.pick(-1); } }); $('#storyGo').onclick = () => { const f = this.then; this.hush(); f?.(); }; $('#storyLater').onclick = () => this.hush();
    $('#mapList').addEventListener('click', e => { const b = e.target.closest('button'); if (b) this.pick(+b.dataset.i); }); $('#bigmap').addEventListener('click', e => { const r = e.target.getBoundingClientRect(), w = Math.min(r.width, r.height), x = (e.clientX - r.left - r.width / 2) / w * FS, z = (e.clientY - r.top - r.height / 2) / w * FS; let b = 45, n = -1; this.items().forEach((q, i) => { const d = Math.hypot(q.x - x, q.z - z); if (d < b) { b = d; n = i; } }); if (n >= 0) { const q = this.items()[n]; this.tab = q.job ? 'jobs' : q.land ? 'land' : 'places'; this.fill(); this.pick(n); } });
    $('#mapGo').onclick = () => { const q = this.sel; this.close(); if (q) { if (q.job) this.take(q.job); this.travel(q); } }; $('#mapTake').onclick = () => { const q = this.sel; if (q?.land) { this.buyLand(q.land); return; } this.close(); if (q?.job) this.take(q.job); }; $('#mapClose').onclick = () => this.close(); $('#map').onclick = () => this.open();
    $('#bigmap').width = $('#bigmap').height = 1120;
  }
  get on() { return this.g.mission() === 'free'; }
  /* ------------------------------------------------------------- contracts */
  chapter() { const c = STORY[this.state.story]; return c && { ...c, story: this.state.story + 1 }; }
  offers() { const c = this.chapter(), L = [...(c ? [c] : []), ...JOBS.filter(j => !this.state.done[j.id])], s = SITES[this.state.hauls % SITES.length], d = Math.hypot(s[1] - QUARRY.x, s[2] - QUARRY.z); L.push({ id: 'order' + this.state.hauls, name: 'Soil order', who: s[0], kind: 'haul', x: s[1], z: s[2], need: 8, pay: Math.round((90 + d * .22) / 5) * 5, unit: 'm³', text: '{0} needs 8 m³ of soil or gravel. Fill the truck anywhere and tip it at the marked spot.', use: 'Excavator + truck', again: 1 }); return L; }
  price(n) { return rs(n); }
  text(j) { return tr(j.text, tr(j.who)); }
  take(j, told) {
    if (j.story && !told) { this.tell(j, 0); return; } this.lose(); if (j.gives && !this.state.owned.includes(j.gives)) { this.state.owned.push(j.gives); const v = this.g.fleet()[j.gives]; if (v.unlocked === false) { v.unlocked = true; const c = this.g.current(); this.travel({ x: c.x, z: c.z, name: j.name }, [v]); } }
    this.job = { ...j }; this.v = 0; this.hold = 0; const g = this.g; g.T.zone = j.kind === 'haul' ? { x: j.x, z: j.z, r: 4.2 } : null; g.T.delivered = 0; const y = this.job.y = j.kind === 'water' ? WL : baseHeight(j.x, j.z, false) - (j.deep || 0);
    U.grade.value = j.kind === 'dig' || j.kind === 'grade' ? 1 : 0; U.plotR.value.set(j.x0 ?? 0, j.x1 ?? 0, j.z0 ?? 0, j.z1 ?? 0); U.plotY.value = y; g.worker.postMessage({ type: 'job', job: j.kind === 'haul' || j.kind === 'find' ? null : { id: j.id, kind: j.kind, x0: j.x0, x1: j.x1, z0: j.z0, z1: j.z1, y } });
    this.g.toast(j.name); this.panel(); this.save();
  }
  // what a chapter hides is only in the world while the chapter is being played
  lose() { if (this.box) { this.g.finds.remove(this.box); this.box = null; } }
  /* ---------------------------------------------------------------- story */
  tell(c, end) {
    const last = end && c.story === STORY.length, next = end && !last ? this.chapter() : null; this.g.freeze(true); $('#storyK').textContent = tr(last ? 'The end' : end ? 'Chapter {0} complete' : 'Chapter {0} of {1}', c.story, STORY.length); $('#storyT').textContent = tr(c.name);
    $('#storyP').innerHTML = (end ? c.close : c.open).map(p => `<p>${tr(p)}</p>`).join('') + `<p class="pay">${end ? tr('You earned {0}', rs(c.pay)) : this.text(c)}</p>`; this.told = [c, end];
    $('#storyGo').textContent = tr(last ? 'Keep playing' : end ? 'Next chapter' : 'Start chapter'); $('#storyLater').hidden = !!last; $('#storyLater').textContent = tr(end ? 'Explore first' : 'Later'); this.then = last ? null : end ? () => this.tell(next, 0) : () => { this.take(c, true); const V = this.g.current(); if (Math.hypot(V.x - c.x, V.z - c.z) > 45) this.travel({ job: c, name: c.name, x: c.x, z: c.z }); }; $('#story').hidden = false;
  }
  hush() { this.told = null; $('#story').hidden = true; this.g.freeze(false); }
  begin() { const c = this.chapter(); if (c) this.tell(c, 0); else this.tell({ ...STORY.at(-1), story: STORY.length }, 1); }
  /* ----------------------------------------------------------------- land */
  lands() { return this.state.land.includes('tank') ? [...LAND, TANK] : LAND; }
  mine(x, z) { return this.lands().some(l => this.state.land.includes(l.id) && Math.abs(x - l.x) < l.w / 2 && Math.abs(z - l.z) < l.l / 2); }
  buyLand(l) { const s = this.state; if (s.land.includes(l.id)) return; if (s.coins < l.price) { this.g.toast(tr('You need {0}. Finish contracts to earn it', rs(l.price))); return; } s.coins -= l.price; s.land.push(l.id); this.g.sound.chime(); this.g.toast(tr('{0} is yours', tr(l.name))); this.post(); this.save(); this.fill(); this.pick(this.items().findIndex(q => q.land === l)); }
  // Everything finished so far. The village grows with it.
  get work() { const s = this.state; return Object.keys(s.done).length + s.hauls + s.story + Object.keys(s.tasks || {}).length; }
  earn(n, say) { this.state.coins += n; this.g.sound.chime(); this.g.toast(say(rs(n))); this.save(); }
  // a painted board stands on every piece of ground the player owns
  post() {
    const L = this.g.loose; for (const s of this.signs) { L.removeProp(s.e); this.g.scene.remove(s.o); } this.signs = [];
    for (const l of this.lands()) { if (!this.state.land.includes(l.id)) continue; let at = null; for (const [i, j] of [[-1, 1], [1, 1], [1, -1], [-1, -1], [0, 1], [0, -1]]) { const x = l.x + i * (l.w / 2 - 2), z = l.z + j * (l.l / 2 - 2), n = lines(x, z); if (n.road - n.half > 2 && n.river > 24 && this.g.places.gap(x, z) > 1.5) { at = [x, z]; break; } } if (!at) continue; const o = board(tr(l.name), tr('Private land')); o.position.set(at[0], FAR.h(...at) - .35, at[1]); o.rotation.y = .5; this.g.scene.add(o); this.signs.push({ o, e: L.addProp('sign', { o, x: at[0], z: at[1] }) }); }
  }
  drop() { this.lose(); this.job = null; this.g.T.zone = null; U.grade.value = 0; this.beam.visible = false; this.g.worker.postMessage({ type: 'job', job: null }); this.panel(); }
  panel() { const j = this.job; $('#mName').textContent = tr(j ? j.name : 'Open world'); $('#brief').textContent = j ? this.text(j) : tr('Dig, drive and build anywhere. Contracts pay for new machines.'); $('#tip').textContent = j ? tr('Use: {0}', tr(j.use)) : tr('Press N or tap the map to choose a job.'); $('#prog').hidden = !j; $('#obj').classList.toggle('idle', !j); $('#obj').classList.remove('small'); clearTimeout(this.sm); this.sm = setTimeout(() => $('#obj').classList.add('small'), 12000); }
  /* ---------------------------------------------------------------- travel */
  // Finds room for the whole fleet around a point: level, dry, off the road and clear of walls and trees.
  travel(q, only) {
    const g = this.g, j = q.job, L = only || g.fleet().filter(v => v.unlocked !== false), used = [], cur = g.current(); L.sort((a, b) => (b === cur) - (a === cur));
    const ok = (x, z, r) => { const h = FAR.h(x, z), n = lines(x, z); if (Math.max(Math.abs(x), Math.abs(z)) > 460 || h < -.2 || n.road - n.half < 2.6 || n.river < 21) return false; if (j?.x0 !== undefined && x > j.x0 - r && x < j.x1 + r && z > j.z0 - r && z < j.z1 + r) return false; if (j?.kind === 'haul' && Math.hypot(x - j.x, z - j.z) < 7) return false; for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) if (Math.abs(FAR.h(x + a, z + b) - h) > .75) return false; if (g.places.gap(x, z) < 4.6 || FIELDS.some(f => Math.max(Math.abs(x - f.x) - f.w / 2, Math.abs(z - f.z) - f.l / 2) < 3)) return false; let tree = false; g.trees.near(x, z, t => { if (Math.hypot(t.x - x, t.z - z) < 4.8) tree = true; }); return !tree && used.every(u => Math.hypot(u[0] - x, u[1] - z) > 7.6); };
    // a heading with open ground in front, so that nothing is parked boxed in
    const face = (x, z, y) => { for (const d of [0, .5, -.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) { const c = Math.cos(y + d), s = -Math.sin(y + d); let ok = true; for (let u = 5; u < 15 && ok; u += 1.5) { const a = x + c * u, b = z + s * u; ok = g.places.gap(a, b) > 2.2 && Math.abs(FAR.h(a, b) - FAR.h(x, z)) < 1.6 && used.every(q => q[0] === x && q[1] === z || Math.hypot(q[0] - a, q[1] - b) > 4.5); if (ok) g.trees.near(a, b, t => { if (Math.hypot(t.x - a, t.z - b) < 2.6) ok = false; }); } if (ok) return y + d; } return null; };
    const cargo = only ? [] : g.loose.load(); if (q.home) { g.home(); g.loose.unload(cargo); g.toast(q.name); return; }
    for (const v of L) { let s = null; for (let r = j ? 8 : 4; r < 90 && !s; r += 3) for (let a = 0; a < 6.28; a += 2.4 / r * 1.6) { const x = q.x + Math.cos(a) * r, z = q.z + Math.sin(a) * r; if (ok(x, z, 5)) { const y = face(x, z, Math.atan2(-(q.z - z), q.x - x)); if (y === null) continue; s = [x, z, y]; break; } } if (!s) continue; used.push(s); g.put(v, ...s); }
    g.loose.unload(cargo); g.arrived(!only); g.toast(q.name);
  }
  /* ------------------------------------------------------------------ map */
  items() { return [...this.offers().map(j => ({ job: j, name: j.name, x: j.x, z: j.z, pay: j.pay })), ...SPOTS, ...this.lands().map(l => ({ land: l, name: l.name, x: l.x, z: l.z }))]; }
  fill() { document.querySelectorAll('#mapTabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === this.tab)); const s = this.state, V = this.g.current(), row = (i, n, v, c = '') => `<button data-i="${i}" class="${c}"><b>${n}</b><span>${v}</span></button>`; $('#mapList').innerHTML = this.tab === 'finds' ? Object.entries(KINDS).map(([k, q]) => `<div class="${s.found[k] ? '' : 'no'}"><b>${s.found[k] ? tr(q.name) : '?'}</b><span>${s.found[k] ? '× ' + s.found[k] + '  ' + rs(q.value) : tr('Not found yet')}</span></div>`).join('') : this.items().map((q, i) => q.job && this.tab === 'jobs' ? row(i, (q.job.story ? '★ ' : '') + tr(q.name), rs(q.pay), q.job.story ? 'gold' : '') : q.land && this.tab === 'land' ? row(i, tr(q.name), s.land.includes(q.land.id) ? tr('Yours') : rs(q.land.price), s.land.includes(q.land.id) ? 'gold' : '') : !q.job && !q.land && this.tab === 'places' ? row(i, tr(q.name), Math.round(Math.hypot(q.x - V.x, q.z - V.z)) + ' m') : '').join(''); }
  paint() {
    if (this.map) return this.map; const S = 560, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S), H = FAR.H, d = im.data;
    for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o += 4) { const k = (j * 2) * FS + i * 2, h = H[k], X = i * 2 - 559, Z = j * 2 - 559, b = FAR.bare(X, Z), f = FAR.f1[k * 4 + 3], sh = cl(1 + (h - (H[k - FS * 2 - 2] ?? h)) * .22, .6, 1.4); let r = 96 - b * -52, g = 122 - b * 14, u = 66 + b * 8; if (f > 200) { r = 205; g = 176; u = 92; } else if (f > 60) { r = 98; g = 140; u = 58; } r *= sh; g *= sh; u *= sh; if (FAR.f1[k * 4] < 133) { r = 62; g = 64; u = 68; } if ((h < WL && lines(X, Z).river < 30) || Math.hypot(X - LAKE2.x, Z - LAKE2.z) < LAKE2.r && h < WL || (Math.abs(X) < 34 && Z < -4 && Z > -36 && h < -.35)) { r = 62; g = 124; u = 152; } d[o] = r; d[o + 1] = g; d[o + 2] = u; d[o + 3] = 255; }
    x.putImageData(im, 0, 0); x.fillStyle = 'rgba(30,58,26,.55)'; for (const t of this.g.trees.list) x.fillRect((t.x + 560) / 2 - 1, (t.z + 560) / 2 - 1, 2.4, 2.4); return this.map = c;
  }
  open() { if (!this.on) return; this.g.freeze(true); $('#mapView').hidden = false; this.sel = null; this.draw(); this.fill(); this.pick(-1); }
  close() { $('#mapView').hidden = true; this.g.freeze(false); }
  pick(i) { const q = this.items()[i]; this.sel = q || null; for (const b of $('#mapList').children) b.classList.toggle('on', b.dataset.i === String(i)); const own = q?.land && this.state.land.includes(q.land.id); $('#mapInfo').innerHTML = q ? `<b>${tr(q.name)}</b>${q.job ? `<p>${this.text(q.job)}</p><p>${tr(q.job.use)} · ${rs(q.pay)}</p>` : q.land ? `<p>${q.land.day ? tr('Earns {0} every morning.', rs(q.land.day)) : tr('Empty land. Dig what you like. Finds turn up twice as often on your own land.')}${q.land.note ? ' ' + tr(q.land.note) : ''}</p>` : q.shop ? `<p>${tr('Bring old things here in the truck or the bucket to sell them.')}</p>` : `<p>${tr('Move every machine you own to this place.')}</p><p>${tr('Rare finds: {0}', tr({ quarry: 'most often', water: 'often', village: 'often', wild: 'sometimes', farm: 'seldom' }[zone(q.x, q.z)]))}</p>`}` : `<b>${rs(this.state.coins)}</b><p>${this.tab === 'finds' ? tr('Rare things turn up when you dig untouched ground. Lift them out and take them to the curio shop.') : this.tab === 'land' ? tr('Buy fields that earn every morning, or empty land to dig.') : tr('Choose a contract or a place, on the map or in the list.')}</p>`; $('#mapGo').hidden = !q; $('#mapTake').hidden = !q?.job && !(q?.land && !own); $('#mapTake').textContent = q?.land ? tr('Buy for {0}', rs(q.land.price || 0)) : tr('Take job'); $('#mapGo').textContent = tr(q?.job ? 'Take job and go there' : 'Go there'); this.draw(); }
  draw() {
    const x = $('#bigmap').getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(this.paint(), 0, 0, 1120, 1120); const T = (t, a, b, c = '#fff', s = 24) => { x.font = `700 ${s}px "Barlow Condensed", system-ui`; x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = 'rgba(10,14,12,.75)'; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    for (const l of this.lands()) { const own = this.state.land.includes(l.id), on = this.sel?.land === l; if (!own && !on && this.tab !== 'land') continue; x.lineWidth = on ? 6 : 4; x.strokeStyle = own ? '#ffd257' : '#fff'; x.fillStyle = own ? 'rgba(255,210,87,.25)' : 'rgba(255,255,255,.12)'; x.fillRect(l.x - l.w / 2 + 560, l.z - l.l / 2 + 560, l.w, l.l); x.strokeRect(l.x - l.w / 2 + 560, l.z - l.l / 2 + 560, l.w, l.l); }
    for (const s of SPOTS) { x.fillStyle = '#fff'; x.beginPath(); x.arc(s.x + 560, s.z + 560, 6, 0, 7); x.fill(); T(tr(s.name), s.x + 560, s.z + 546); }
    for (const j of this.offers()) { const a = j.x + 560, b = j.z + 560, on = this.sel?.job?.id === j.id || this.job?.id === j.id; x.fillStyle = on ? '#fff' : j.story ? '#f2b52c' : '#ef6c1a'; x.strokeStyle = '#141814'; x.lineWidth = 4; x.beginPath(); x.moveTo(a, b); x.lineTo(a - 13, b - 22); x.arc(a, b - 28, 15, 2.6, .54); x.closePath(); x.fill(); x.stroke(); x.fillStyle = on ? '#ef6c1a' : '#fff'; x.font = '800 20px system-ui'; x.textAlign = 'center'; x.fillText(j.story ? '★' : '◆', a, b - 21); }
    for (const v of this.g.fleet()) if (v.unlocked !== false) this.arrow(x, v.x + 560, v.z + 560, v.yaw, v === this.g.current(), 2);
    { const v = this.g.current(); if (v.foot) this.arrow(x, v.x + 560, v.z + 560, v.yaw, true, 2); }
  }
  arrow(x, a, b, yaw, me, k = 1) { x.save(); x.translate(a, b); x.rotate(-yaw); x.scale(k, k); x.fillStyle = me ? '#ffb03a' : '#fff'; x.strokeStyle = '#111'; x.lineWidth = 1.4; x.beginPath(); x.moveTo(7, 0); x.lineTo(-5, 4.6); x.lineTo(-2.4, 0); x.lineTo(-5, -4.6); x.closePath(); x.fill(); x.stroke(); x.restore(); }
  mini() {
    const x = $('#map').getContext('2d'), V = this.g.current(), S = 156, k = .8, X = a => 78 + (a - V.x) * k, Z = a => 78 + (a - V.z) * k; x.fillStyle = '#1c2a1e'; x.fillRect(0, 0, S, S); const w = S / k / 2; x.drawImage(this.paint(), (V.x + 560) / 2 - w / 2, (V.z + 560) / 2 - w / 2, w, w, 0, 0, S, S);
    for (const c of this.g.cars()) { x.fillStyle = '#dfe7ea'; x.fillRect(X(c.x) - 2, Z(c.z) - 2, 4, 4); } for (const v of this.g.fleet()) if (v.unlocked !== false && v !== V) this.arrow(x, X(v.x), Z(v.z), v.yaw, false);
    const pin = (px, pz, col) => { let a = X(px) - 78, b = Z(pz) - 78; const m = Math.max(Math.abs(a), Math.abs(b)); if (m > 70) { a *= 70 / m; b *= 70 / m; } x.fillStyle = col; x.strokeStyle = '#111'; x.lineWidth = 1.5; x.beginPath(); x.arc(78 + a, 78 + b, 5, 0, 7); x.fill(); x.stroke(); }; if (this.job) pin(this.job.x, this.job.z, '#ff7a1a'); else for (const j of this.offers()) if (Math.hypot(j.x - V.x, j.z - V.z) < 90) pin(j.x, j.z, '#ff7a1a'); if (this.g.finds.carrying()) pin(SHOP.x, SHOP.z, '#ffd257'); this.arrow(x, 78, 78, V.yaw, true, 1.25);
  }
  /* ------------------------------------------------------------- every frame */
  update(dt, metrics) {
    const g = this.g, V = g.current(), j = this.job, s = this.state; if ((this.ticks -= dt) < 0) { this.ticks = .15; this.mini(); const h = g.sky.hour, H = Math.floor(h), sp = Math.round(Math.abs(V.speed || (V.moving || 0)) * 3.6); const fl = V.fuel ?? 1, line = [rs(s.coins), `${String(H).padStart(2, '0')}:${String(Math.floor((h - H) * 6) * 10).padStart(2, '0')}`, g.sky.rain > .1 && tr('Rain'), g.active && sp > 1 && `${sp} km/h`, fl < .3 && `${tr('Fuel')} ${Math.round(fl * 100)}%`].filter(Boolean).join('   '); if ($('#stat').textContent !== line) $('#stat').textContent = line; $('#stat').classList.toggle('low', fl < .15); $('#lakeBox').hidden = Math.max(Math.abs(V.x), Math.abs(V.z)) > 56; }
    if (this.last > 20 && g.sky.hour < 4) { const n = this.lands().reduce((a, l) => a + (s.land.includes(l.id) ? l.day : 0), 0); if (n) this.earn(n, t => tr('Your land earned {0} today', t)); } this.last = g.sky.hour;
    if ('fuel' in V) V.fuel = Math.max(0, V.fuel - dt * (.00012 + (V.strain || 0) * .0007)); // about half an hour of hard work
    if (V.fuel < .98 && Math.hypot(V.x + 52, V.z - 116) < 14 && Math.abs(V.speed || V.moving || 0) < .4) { const q = Math.min(1 - V.fuel, dt * .12, s.land.includes('pump') ? 1 : s.coins / 40); V.fuel += q; if (!s.land.includes('pump')) s.coins -= q * 40; this.pump = 1; } else if (this.pump) { this.pump = 0; g.toast('Tank filled'); }
    if (V.fuel < .1 && !this.low) { this.low = 1; g.toast('Low fuel. Fill up at the fuel station'); } if (V.fuel > .2) this.low = 0;
    if (j) {
      const v = j.kind === 'find' ? this.search(j, dt) : j.kind === 'haul' ? g.T.delivered : metrics.job?.id === j.id ? metrics.job.v : this.v; this.v = v; const f = cl(v / j.need, 0, 1), d = Math.hypot(V.x - j.x, V.z - j.z); $('#pbar i').style.width = f * 100 + '%'; $('#pval').textContent = d > 45 ? tr('{0} m away', Math.round(d)) : j.kind === 'find' ? tr(this.box ? 'Lift it out' : 'Signal {0} %', Math.round(v * 100)) : j.unit === '%' ? `${Math.round(v * 100)} / ${Math.round(j.need * 100)} %` : `${v.toFixed(1)} / ${j.need} m³`;
      const r = j.kind === 'haul' ? 4.2 : Math.hypot(j.x1 - j.x0, j.z1 - j.z0) / 2 + .5; this.beam.visible = d > r + 10; this.beam.position.set(j.x, g.M.h(j.x, j.z) + (d > 60 ? 16 : 2.5), j.z); this.beam.scale.set(d > 60 ? 1.6 : r, d > 60 ? 34 : 6, d > 60 ? 1.6 : r);
      if (this.force) { this.force = 0; this.hold = 9; } else this.hold = f >= 1 ? (this.hold || 0) + dt : 0; if (this.hold > 1) { s.coins += j.pay; if (j.again) s.hauls++; else if (j.story) s.story = j.story; else s.done[j.id] = 1; if (j.story === STORY.length) { s.land.push('tank'); this.post(); g.sky.target = .7; g.sky.next = 120; } g.sound.chime(); g.toast(tr('{0} finished. {1} earned', tr(j.name), rs(j.pay))); this.drop(); this.save(true); if (j.story) this.tell(j, 1); }
    }
    if ((this.auto = (this.auto ?? 25) - dt) < 0) { this.auto = 25; this.save(true); }
  }
  // How close the bucket is to what lies in the soil. Once the ground above it is gone, the real thing is there.
  search(j) {
    const g = this.g, t = g.M.tip, tops = this.state.tops ||= {}; if (!t) return 0;
    // The box lies at a fixed depth below the ground as it was on arrival, spoil heaps included.
    if (tops[j.id] === undefined && Math.hypot(g.M.x - j.hx, g.M.z - j.hz) < 30) tops[j.id] = +g.M.h(j.hx, j.hz).toFixed(2);
    const y0 = (tops[j.id] ?? baseHeight(j.hx, j.hz, false)) - j.depth;
    if (!this.box && g.M.h(j.hx, j.hz) < y0 + .34) { this.box = g.finds.add(j.find, j.hx, y0, j.hz, new THREE.Quaternion().setFromEuler(new THREE.Euler(.12, 2.1, -.16)), { story: 1 }); this.box.e.gy = g.M.h(j.hx, j.hz); g.sound.chime(); g.toast('There it is. Lift it out with the bucket'); }
    if (this.box) return g.finds.held(this.box) || g.finds.loaded(this.box) ? 1 : .95; return .94 * cl(1 - Math.hypot(t[0] - j.hx, t[2] - j.hz) / 9 - Math.max(0, t[1] - y0) * .06, 0, 1);
  }
  buy(i, cost, name) { const s = this.state, p = cost || PRICE[i]; if (s.coins < p) { this.g.toast(tr('You need {0}. Finish contracts to earn it', rs(p))); return false; } s.coins -= p; s.owned.push(name || i); this.save(); return true; }
  /* ------------------------------------------------------------------ save */
  save(ground) { if (!this.on || !this.live) return; const g = this.g, s = this.state; s.hour = g.sky.hour; s.at = g.fleet().map(v => [+v.x.toFixed(2), +v.z.toFixed(2), +v.yaw.toFixed(3), +(v.fuel ?? 1).toFixed(3)]); s.act = g.seat(); s.me = g.walker(); s.job = this.job?.id || null; s.finds = g.finds.save(); g.store.set('open', s); if (ground) g.worker.postMessage({ type: 'dump', id: 1 }); }
  dumped(list) { idb('readwrite', o => o.put(list, 'edits')).catch(e => console.warn('save', e)).then(() => { this.saved?.(); this.saved = null; }); }
  // Saves and waits until the ground is really stored, so that it can be read again at once.
  flush() { return new Promise(ok => { this.saved = ok; this.save(true); setTimeout(ok, 4000); }); }
  edits() { return idb('readonly', o => o.get('edits')).catch(() => null); }
  async wipe() { this.live = false; this.g.store.set('open', {}); await idb('readwrite', o => o.delete('edits')).catch(() => 0); location.reload(); }
  // Puts the player back where the last session ended.
  resume() { const s = this.state; this.live = true; for (const i of s.felled || []) { const t = this.g.trees.list[i]; if (t && !t.fall) t.dead = true; } if (s.at) this.g.fleet().forEach((v, i) => { const p = s.at[i]; if (!p) return; this.g.put(v, p[0], p[1], p[2]); v.fuel = p[3]; }); this.g.finds.resume(s.finds); this.post(); this.last = undefined; const j = this.offers().find(q => q.id === s.job); if (j) this.take(j, true); else this.drop(); return s.act || 0; }
}
export { rs, HAUL, ORG };
