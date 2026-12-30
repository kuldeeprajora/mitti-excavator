// An old brick house that comes down piece by piece. Every wall is cracked in advance into jagged pieces that lean on
// each other. A piece that is struck, or that nothing carries any more, becomes a loose body (see loose.js): it falls,
// tumbles, can be pushed, lifted with the grab and carried in the truck.
import * as THREE from 'three';
import { patch } from './world.js';
import { HEAVY } from './loose.js';
const { cos, sin, abs, min, max, hypot, PI } = Math, V3 = THREE.Vector3, T = .24, UP = new V3(0, 1, 0);
const rand = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

export class Rubble {
  // g: scene, loose, fx, sound, h(x,z)
  constructor(g, x, z, yaw = 0) {
    Object.assign(this, { g, x, z, yaw, all: [], left: 0 }); this.y = min(...[[-3.5, -2.5], [3.5, -2.5], [3.5, 2.5], [-3.5, 2.5]].map(([a, b]) => g.h(x + a, z + b))) - .12; this.build();
  }
  build() {
    const r = rand(4211), geos = [], W = 7, D = 5, H = 3; this.list = [];
    // one side: a grid of cells whose lines are shaken, with holes for the door and windows
    const side = (L, holes, at, tag) => {
      const nu = Math.round(L / .86), nv = 4, U = [...Array(nu + 1)].map((_, i) => i / nu * L - L / 2), S = [0, .85, 1.25, 2.1, H].slice(0, nv + 1), node = U.map((u, i) => S.map((v, j) => [i && i < nu ? u + (r() - .5) * .34 : u, j && j < nv ? v + (r() - .5) * .3 : v])), edge = new Map();
      const line = (a, b, key, rough) => { let p = edge.get(key); if (!p) { p = []; const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1; for (let i = 0; i < 6; i++) { const t = i / 6, o = i && rough ? (r() - .5) * .10 : 0; p.push([a[0] + dx * t - dy / l * o, a[1] + dy * t + dx / l * o]); } p.push(b); edge.set(key, p); } return p; }, cells = {};
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        if (holes.some(h => i >= h[0] && i < h[1] && j >= h[2] && j < h[3])) continue; const n = (a, b) => node[a][b], hz = (a, b) => line(n(a, b), n(a + 1, b), `h${a},${b}`, b && b < nv), vt = (a, b) => line(n(a, b), n(a, b + 1), `v${a},${b}`, a && a < nu);
        const loop = [...hz(i, j).slice(0, -1), ...vt(i + 1, j).slice(0, -1), ...[...hz(i, j + 1)].reverse().slice(0, -1), ...[...vt(i, j)].reverse().slice(0, -1)]; cells[i + ',' + j] = this.piece(loop, at, geos, { tag, i, j, nu, ground: j === 0 });
      }
      for (const k in cells) { const [i, j] = k.split(',').map(Number), c = cells[k]; for (const [a, b, cost] of [[i, j - 1, .15], [i - 1, j, 1], [i + 1, j, 1], [i, j + 1, 1.6]]) { const o = cells[a + ',' + b]; if (o) c.near.push([o, cost]); } } return cells;
    };
    const long = (s, flip) => (u, v, w) => [flip ? -u : u, v, s * (D / 2 - T / 2) + (flip ? -w : w)], short = s => (u, v, w) => [s * (W / 2 - T / 2) + s * w, v, s > 0 ? -u : u];
    const A = side(W, [[3, 4, 0, 3], [1, 2, 1, 3], [6, 7, 1, 3]], long(1, false), 'a'), B = side(W, [[2, 3, 1, 3], [5, 6, 1, 3]], long(-1, true), 'b'), C = side(D - 2 * T, [[2, 3, 1, 3]], short(1), 'c'), E = side(D - 2 * T, [], short(-1), 'd');
    // corners hold the walls together
    const ends = c => { const m = Math.max(...Object.keys(c).map(k => +k.split(',')[0])); return [c, m]; }, tie = (p, i, q, k) => { for (let j = 0; j < 4; j++) { const a = p[i + ',' + j], b = q[k + ',' + j]; if (a && b) { a.near.push([b, 1.1]); b.near.push([a, 1.1]); } } }, [, na] = ends(A), [, nb] = ends(B), [, nc] = ends(C), [, nd] = ends(E); tie(A, na, C, 0); tie(B, 0, C, nc); tie(A, 0, E, nd); tie(B, nb, E, 0);
    // the flat roof: slabs that rest on the walls and on each other
    const nu = 7, nv = 4, roof = {}, node = [...Array(nu + 1)].map((_, i) => [...Array(nv + 1)].map((_, j) => [(i / nu - .5) * (W + .5) + (i && i < nu ? (r() - .5) * .3 : 0), (j / nv - .5) * (D + .5) + (j && j < nv ? (r() - .5) * .3 : 0)])), edge = new Map(), line = (a, b, key, rough) => { let p = edge.get(key); if (!p) { p = []; const dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy); for (let i = 0; i < 6; i++) { const t = i / 6, o = i && rough ? (r() - .5) * .1 : 0; p.push([a[0] + dx * t - dy / l * o, a[1] + dy * t + dx / l * o]); } p.push(b); edge.set(key, p); } return p; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const hz = b => line(node[i][b], node[i + 1][b], `h${i},${b}`, b && b < nv), vt = a => line(node[a][j], node[a][j + 1], `v${a},${j}`, a && a < nu); roof[i + ',' + j] = this.piece([...hz(j).slice(0, -1), ...vt(i + 1).slice(0, -1), ...[...hz(j + 1)].reverse().slice(0, -1), ...[...vt(i)].reverse().slice(0, -1)], (u, v, w) => [u, H + .09 - w * .75, v], geos, { tag: 'r', i, j, roof: 1 }); }
    const tops = [A, B, C, E].flatMap(c => Object.values(c)).filter(c => c.j === 3); for (const k in roof) { const [i, j] = k.split(',').map(Number), c = roof[k]; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const o = roof[a + ',' + b]; if (o) c.near.push([o, .95]); } for (const t of tops) if (hypot(t.c.x - c.c.x, t.c.z - c.c.z) < .95) { c.near.push([t, .15]); t.near.push([c, 1.8]); } }
    // all pieces share one draw call
    let nv0 = 0, ni = 0; for (const g of geos) { nv0 += g.attributes.position.count; ni += g.index.count; } const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .93, side: THREE.FrontSide }); patch(mat, 'brick', 'attribute vec4 spot0; varying vec4 vB;', null, '#include <begin_vertex>\nvB=spot0;', 'varying vec4 vB;', `{ vec3 p=vB.xyz; float roof=step(2.96,p.y)*step(.5,vB.w); float n=vn(p.xy*2.3+p.z*1.7)*.5+vn(p.zy*7.+p.x*3.)*.3+vn((p.xy+p.zz)*29.)*.2;
      vec2 q=abs(fract(p.x*.5)-.5)>2.?p.xy:vec2(p.x+p.z,p.y); float row=floor(q.y/.075); vec2 b=vec2(q.x/.23+mod(row,2.)*.5,q.y/.075); vec2 f=fract(b); float mortar=1.-smoothstep(.03,.07,min(f.x,1.-f.x)*3.)*smoothstep(.08,.16,min(f.y,1.-f.y)); vec3 brick=mix(vec3(.30,.105,.06),vec3(.42,.17,.09),vn(floor(b)*3.7))*(.7+.6*n); brick=mix(brick,vec3(.40,.37,.32)*(.7+.5*n),mortar);
      vec3 plaster=mix(vec3(.60,.52,.38),vec3(.69,.65,.55),n); float worn=smoothstep(.60,.66,vn(p.xy*.9+p.z*1.3)*.65+vn((p.xy+p.zz)*4.1)*.35+.16*smoothstep(.7,0.,p.y)); plaster*=1.-.35*smoothstep(.75,0.,p.y)*n; plaster=mix(plaster,brick,worn); float crack=smoothstep(.012,.0,abs(vn(p.xy*1.7+p.zz*2.1)-.5)); plaster*=1.-.45*crack;
      vec3 slab=vec3(.36,.35,.33)*(.65+.7*n); diffuseColor.rgb=mix(mix(brick,plaster,step(.5,vB.w)),slab,max(roof,step(1.5,vB.w))); }`);
    const M = this.mesh = new THREE.BatchedMesh(geos.length, nv0, ni, mat); M.castShadow = M.receiveShadow = true; M.frustumCulled = false; M.perObjectFrustumCulled = false; M.sortObjects = false; const m = this.base = new THREE.Matrix4().makeRotationY(this.yaw).setPosition(this.x, this.y, this.z), q0 = new THREE.Quaternion().setFromAxisAngle(UP, this.yaw);
    geos.forEach((g, k) => { const c = this.list[k]; c.geo = g; c.id = M.addInstance(M.addGeometry(g)); c.p = c.c.clone().applyMatrix4(m); c.q = q0.clone(); this.put(c, c.p, c.q); }); this.g.scene.add(M); this.left = this.total = this.list.length;
  }
  // Extrudes an outline into a slab of wall around its own middle.
  piece(loop, at, geos, o) {
    let cu = 0, cv = 0; for (const [u, v] of loop) { cu += u / loop.length; cv += v / loop.length; } const mid = new V3(...at(cu, cv, 0)), P = [], N = [], O = [], I = [], n = loop.length, v3 = (u, v, w) => new V3(...at(u, v, w)), push = (p, nr, k) => { P.push(p.x - mid.x, p.y - mid.y, p.z - mid.z); N.push(nr.x, nr.y, nr.z); O.push(p.x, p.y, p.z, k); return P.length / 3 - 1; }, tri = (a, b, c, k) => { const nr = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); I.push(push(a, nr, k), push(b, nr, k), push(c, nr, k)); };
    const skin = o.roof ? 2 : 1, hand = v3(1, 0, 0).sub(v3(0, 0, 0)).cross(v3(0, 1, 0).sub(v3(0, 0, 0))).dot(v3(0, 0, 1).sub(v3(0, 0, 0))) > 0, q = (a, b, c, k) => hand ? tri(a, b, c, k) : tri(a, c, b, k);
    for (let i = 0; i < n; i++) { const a = loop[i], b = loop[(i + 1) % n], f = (p, w) => v3(p[0], p[1], w); q(v3(cu, cv, T / 2), f(a, T / 2), f(b, T / 2), skin); q(v3(cu, cv, -T / 2), f(b, -T / 2), f(a, -T / 2), skin); q(f(a, -T / 2), f(b, -T / 2), f(b, T / 2), o.roof ? 2 : 0); q(f(a, -T / 2), f(b, T / 2), f(a, T / 2), o.roof ? 2 : 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('spot0', new THREE.Float32BufferAttribute(O, 4)); g.setIndex(I); g.computeBoundingBox(); const h = g.boundingBox.getSize(new V3()).multiplyScalar(.5), c = { ...o, c: mid, near: [], h, R: hypot(h.x, h.y, h.z), up: true, hurt: 0 }; geos.push(g); this.list.push(c); this.all.push(c); return c;
  }
  put(c, p, q) { m0.compose(p, q, ONE); this.mesh.setMatrixAt(c.id, m0); }
  /* ---- standing pieces as obstacles */
  local(x, z) { const a = x - this.x, b = z - this.z, c = cos(this.yaw), s = sin(this.yaw); return [a * c - b * s, a * s + b * c]; }
  // how far a point is from the nearest standing piece of wall, seen from above
  gap(x, z) { const [u, w] = this.local(x, z); if (max(abs(u) - 3.5, abs(w) - 2.5) > 9) return 9; let m = 9; for (const c of this.list) { if (!c.up || c.roof || c.j > 1) continue; const a = abs(u - c.c.x) - c.h.x, b = abs(w - c.c.z) - c.h.z; m = min(m, a > 0 && b > 0 ? hypot(a, b) : max(a, b)); } return m; }
  solids(out) { const c = cos(this.yaw), s = sin(this.yaw); for (const q of this.list) if (q.up) out.push({ x: q.p.x, z: q.p.z, c, s, a: q.h.x, b: q.h.z, top: q.p.y + q.h.y, low: q.p.y - q.h.y }); }
  // Hits everything within r of a point. Fast and heavy things break more. Returns how many pieces came loose.
  strike(x, y, z, r, vx, vy, vz, power) {
    let n = 0; const [u, w] = this.local(x, z), Y = y - this.y, sp = hypot(vx, vy, vz); for (const c of this.list) { if (!c.up) continue; const a = max(0, abs(u - c.c.x) - c.h.x), b = max(0, abs(Y - c.c.y) - c.h.y), d = max(0, abs(w - c.c.z) - c.h.z), l = hypot(a, b, d); if (l > r) continue; c.hurt += power * (1 - .5 * l / r); if (c.hurt < 1) continue; const k = .55 + .3 * Math.random(); this.free(c, vx * k, vy * k + min(1, sp * .1), vz * k); n++; }
    if (n) { this.g.sound.hit(min(1, .4 + n * .15), 48 + Math.random() * 20); this.g.sound.step?.(min(1, .3 + n * .1)); this.settle(); } return n;
  }
  touches(x, y, z, r) { const [u, w] = this.local(x, z), Y = y - this.y; return this.list.some(c => c.up && hypot(max(0, abs(u - c.c.x) - c.h.x), max(0, abs(Y - c.c.y) - c.h.y), max(0, abs(w - c.c.z) - c.h.z)) < r); }
  free(c, vx = 0, vy = 0, vz = 0) {
    if (!c.up) return; c.up = false; this.left--; const o = new THREE.Mesh(c.geo); o.position.copy(c.p); o.quaternion.copy(c.q); const e = c.e = this.g.loose.addProp('chunk', { o, x: c.p.x, z: c.p.z }), b = this.g.loose.wake(e); b.v.set(vx, vy, vz); b.w.set((Math.random() - .5) * 1.6 + vz * .25, (Math.random() - .5) * .8, (Math.random() - .5) * 1.6 - vx * .25);
    const R = Math.random; for (let i = 0; i < 3; i++) this.g.fx.puff(c.p.x + (R() - .5), c.p.y + (R() - .5) * .6, c.p.z + (R() - .5), vx * .3 + (R() - .5), .3 + R() * .5, vz * .3 + (R() - .5), .8 + R() * .8, .20, .55, 1.6 + R() * 1.6, 2.4); b.dust = 1;
  }
  // What still stands must have a way down to the ground that is not too long sideways.
  settle() {
    const Q = []; for (const c of this.list) { c.d = c.up && c.ground ? 0 : 99; if (!c.d) Q.push(c); } while (Q.length) { const c = Q.shift(); for (const o of this.list) { if (!o.up) continue; for (const [n, cost] of o.near) if (n === c && c.d + cost < o.d - 1e-6) { o.d = c.d + cost; Q.push(o); } } } for (const c of this.list) if (c.up && (c.d > (c.roof ? 2.9 : 2.6) || c.roof && this.hangs(c))) c.wait ??= .05 + Math.random() * .45;
  }
  // A slab holds when it lies on a wall, right beside one that does, or between two that do.
  rests(c) { return c.near.some(([o]) => !o.roof && o.up && o.d < 99); }
  hangs(c) {
    if (this.rests(c)) return false; const G = this.slabs ||= new Map(this.list.filter(o => o.roof).map(o => [o.i + ',' + o.j, o])), look = (a, b) => { for (let n = 1; n < 8; n++) { const o = G.get((c.i + a * n) + ',' + (c.j + b * n)); if (!o?.up) return 9; if (this.rests(o)) return n; } return 9; }, l = look(-1, 0), r = look(1, 0), u = look(0, -1), d = look(0, 1);
    return !(l < 9 && r < 9 || u < 9 && d < 9 || min(l, r, u, d) === 1);
  }
  // The arm and the cab of the excavator break what they are pushed through.
  shove(M, dt) {
    if (M.unlocked === false || hypot(M.x - this.x, M.z - this.z) > 13) return; const p = this.pt ||= new V3(), at = (o, x, y) => { p.set(x, y, 0).applyMatrix4(o.matrixWorld); this.strike(p.x, p.y, p.z, .5, 0, .4, 0, dt * 5); };
    at(M.boomG, 1.6, .5); at(M.boomG, 3.2, .8); at(M.boomG, 4.8, .4); at(M.stickG, .4, 0); if (M.y + 2.9 > this.y + 2.8) { p.set(M.x, 0, M.z); this.strike(p.x, M.y + 2.7, p.z, 1, 0, .2, 0, dt * 5); }
  }
  update(dt) {
    let fell = false; for (const c of this.list) { if (c.up) { if (c.wait !== undefined && (c.wait -= dt) < 0) { delete c.wait; this.free(c, (Math.random() - .5) * .4, 0, (Math.random() - .5) * .4); fell = true; } continue; }
      const b = c.e.body; if (b) { c.p.copy(b.p); c.q.copy(b.q); const o = c.e.o.o; this.put(c, o.position, o.quaternion); c.live = 1; const sp = b.v.length(); if (b.dust && c.fast > 2.5 && sp < c.fast * .55) { b.dust = 0; const g = this.g.h(b.p.x, b.p.z), R = Math.random; this.g.sound.hit(min(.7, c.fast * .1), 60 + R() * 50); this.g.sound.crash(min(.7, c.fast * .1)); for (let i = 0; i < 4; i++) this.g.fx.puff(b.p.x, g + .15, b.p.z, (R() - .5) * 2.4, .35, (R() - .5) * 2.4, .9, .20, .6, 1.8 + R(), 2.6); } c.fast = max(sp, (c.fast || 0) * .97); } else if (c.live) { c.live = 0; const o = c.e.o.o; this.put(c, o.position, o.quaternion); } }
    if (fell) this.settle();
    // machines: heavy ones break through, the arm knocks bricks out
    for (const o of this.g.loose.boxes) { if (o.i > 7 || !HEAVY[o.i] || o.go < .35 || hypot(o.x - this.x, o.z - this.z) > 12) continue; const s = Math.sign(o.vx * o.c - o.vz * o.s) || 1; for (const l of [-.75, 0, .75]) { const x = o.x + o.c * o.a * s + o.s * l * o.b, z = o.z - o.s * o.a * s + o.c * l * o.b; this.strike(x, o.y + 1, z, .55, o.vx, 0, o.vz, dt * 3.4 * min(1.6, o.go)); } }
  }
  get down() { return 1 - this.left / this.total; }
  clear() { for (const c of this.list) { if (c.e) this.g.loose.removeProp(c.e); c.geo.dispose(); } this.g.scene.remove(this.mesh); this.mesh.dispose(); this.mesh.material.dispose(); this.list = []; }
}
const m0 = new THREE.Matrix4(), ONE = new V3(1, 1, 1);
