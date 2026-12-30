// Excavator: hydraulics, kinematics, ground contact, bucket load.
import * as THREE from 'three';
import { N, DX, HALF, ORG } from './terrain.js';
import { BRIDGE, BOUND } from './land.js';
import { FAR, farWater } from './far.js';
import { U, COMMON, SKYF, patch, clodGeo } from './world.js';
const { sin, cos, max, min, abs, hypot, atan2, PI } = Math, cl = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const FOOT = [.35, 1.7], LB = 5.7, LS = 2.9, BW = 1.4, VMAX = 1.3;
export const LIM = { boom: [-.62, 1.08], stick: [-2.62, -.62], bucket: [-2.65, .62] };
const PROF = [[.27, -.04], [.16, .12], [.13, .38], [.26, .63], [.52, .79], [.86, .76], [1.14, .58], [1.38, .29], [1.52, .02]];
const SHELL = [[.10, .45], [.26, .70], [.52, .83], [.86, .80], [1.16, .62], [1.40, .32]];
const rot = (a, x, y) => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
const area = p => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - b[0] * a[1]; } return abs(s) / 2; };
const clip = (p, ux, uy, c) => { const o = [], cut = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = a[0] * ux + a[1] * uy - c, db = b[0] * ux + b[1] * uy - c; if (da <= 0) o.push(a); if ((da < 0) !== (db < 0)) { const t = da / (da - db), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; o.push(q); cut.push(q); } } return { poly: o, cut }; };

const DIRT = { paint: .42, worn: .5, steel: .45, dark: .35, track: .85, trim: .06, shell: .34, grey: .08, concrete: 0 };
// What can hang on the arm. w: width, e: half length of the cutting edge, s: how far out the sides are felt.
// tip: the working point. A breaker and a grab carry no soil.
export const TOOLS = {
  std: { w: BW, e: .72, s: .68, tip: [1.66, -.02], shell: SHELL }, narrow: { w: .72, e: .36, s: .33, tip: [1.66, -.02], shell: SHELL },
  breaker: { w: 0, e: .05, s: 0, tip: [2.2, .25], shell: [[.3, .25], [.8, .25], [1.4, .25], [2.0, .25]] }, grab: { w: 0, e: .3, s: .3, tip: [1.62, .25], shell: [[.3, .25], [.75, .25], [1.2, .25]] },
};
export function dressMaterials(root, tx) {
  const done = {};
  root.traverse(o => { if (!o.isMesh) return; const s = o.material, n = s.name; o.castShadow = o.receiveShadow = true;
    if (!done[n]) { const m = done[n] = new THREE.MeshStandardMaterial({ name: n, color: s.color, metalness: s.metalness, roughness: s.roughness, envMapIntensity: n === 'chrome' ? 1.3 : .95 });
      if (n === 'lamp') { m.emissive.set(0xfff4d8); m.emissiveIntensity = .35; } if (n === 'orangeglow') { m.emissive.set(0xff5a08); m.emissiveIntensity = .7; }
      if (n === 'concrete') { m.color.set(0xffffff); patch(m, 'conc', 'varying vec3 vO,vOn;', null, '#include <begin_vertex>\nvO=position;vOn=normal;', 'varying vec3 vO,vOn; uniform sampler2D tC;', 'vec3 aw=pow(abs(vOn),vec3(4.));aw/=aw.x+aw.y+aw.z;vec3 cc=texture2D(tC,vO.zy*.4).rgb*aw.x+texture2D(tC,vO.xz*.4).rgb*aw.y+texture2D(tC,vO.xy*.4).rgb*aw.z;diffuseColor.rgb=cc*mix(1.25,.8,vn(vO.xy*1.3+vO.z)*.6);'); const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.uniforms.tC = { value: tx.cd }; }; tx.cd.wrapS = tx.cd.wrapT = THREE.RepeatWrapping; }
      else if (DIRT[n]) patch(m, 'dirt' + n, 'varying vec3 vO,vWn;', null, '#include <begin_vertex>\nvO=position;vWn=normal;', 'varying vec3 vO,vWn; float dirt;',
        `{vec2 q=abs(vWn.y)>.6?vO.xz:abs(vWn.x)>.6?vO.zy:vO.xy; float a=vn(q*3.1+vO.z*2.)*.55+vn(q*11.)*.3+vn(q*41.)*.15; dirt=smoothstep(${(1 - DIRT[n]).toFixed(2)},1.,a+.28*max(0.,vWn.y)+.12); float st=smoothstep(.62,.8,vn(vec2(q.x*26.,q.y*2.2)));
          diffuseColor.rgb*=.86+.28*vn(q*1.7); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.15,.095,.055)*(.7+.6*vn(q*23.)),dirt*.85+st*.10); ${n === 'worn' || n === 'steel' ? 'diffuseColor.rgb*=.7+.6*vn(vec2(q.x*4.,q.y*60.));' : ''}
          ${n === 'paint' ? 'float ch=smoothstep(.86,.90,vn(q*31.)*.62+vn(q*83.)*.45);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.085,.08),ch*.75);' : ''}}`,
        'float roughnessFactor=clamp(roughness+dirt*.45+(vn(vO.xy*30.+vO.z*20.)-.5)*.16,.05,1.);'); }
    o.material = done[n]; });
  return done;
}

// Keep the coating on the bucket only. Paint and steel are shared with the boom.
function coatBucket(bucket, wet) {
  const film = { value: wet || new THREE.Vector2() };
  bucket.traverse(o => {
    if (!o.isMesh || !DIRT[o.material.name]) return;
    const base = o.material, mat = o.material = base.clone();
    mat.customProgramCacheKey = () => 'bucket-' + base.name;
    mat.onBeforeCompile = shader => {
      base.onBeforeCompile(shader);
      shader.uniforms.film = film;
      shader.fragmentShader = 'uniform vec2 film;\n' + shader.fragmentShader.replace(
        '#include <metalnessmap_fragment>', `
        #include <metalnessmap_fragment>
        vec2 uvMud = vec2(vO.x+.38*vO.y, vO.z+.17*vO.y);
        float grain = vn(uvMud*7.)*.55 + vn(uvMud*28.)*.3 + vn(uvMud*104.)*.15;
        float edge = smoothstep(.26,1.58,vO.x+grain*.53);
        float mud = smoothstep(.55,.71,grain+film.x*.46*edge)*film.x*edge;
        float damp = film.y*smoothstep(.0,.78,vO.x+grain*.4);
        diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.13,.073,.038)*(.55+grain),mud);
        diffuseColor.rgb *= 1.-damp*.36;
        metalnessFactor *= 1.-mud;
        roughnessFactor = mix(mix(roughnessFactor,.93,mud),.19+.18*grain,damp);
        `);
    };
  });
  return film.value;
}

export class Machine {
  coat(bucket) { coatBucket(bucket, this.film); }
  constructor(scene, parts, tx) { this.tool = TOOLS.std; this.toolName = 'std'; this.grip = false;
    this.film = coatBucket(parts.bucket); this.parts = parts; const g = () => new THREE.Group(); this.root = g(); this.root.rotation.order = 'YZX'; scene.add(this.root); this.house = g(); this.root.add(parts.under, this.house);
    this.house.add(parts.house, parts.cab, parts.interior, parts.boom); this.boomG = parts.boom; this.boomG.position.set(...FOOT, 0); this.stickG = parts.stick; this.boomG.add(this.stickG); this.stickG.position.set(LB, 0, 0); this.bucketG = parts.bucket; this.stickG.add(this.bucketG); this.bucketG.position.set(LS, 0, 0);
    this.stickG.add(parts.rocker, parts.plink); parts.rocker.position.set(2.45, .02, 0);
    this.cyls = {}; for (const [k, par, zs] of [['cylBoom', this.house, [-.365, .365]], ['cylStick', this.boomG, [0]], ['cylBucket', this.stickG, [0]]]) this.cyls[k] = zs.map(z => { const b = parts[k + 'B'].clone(), r = parts[k + 'R'].clone(); par.add(b, r); return { b, r, z }; });
    // glass
    const gl = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: U, vertexShader: 'varying vec3 vW,vN;varying vec3 vO;void main(){vO=position;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;gl_Position=projectionMatrix*viewMatrix*w;}', fragmentShader: COMMON + SKYF + 'varying vec3 vW,vN,vO;void main(){vec3 V=normalize(cameraPosition-vW),n=normalize(vN);if(dot(n,V)<0.)n=-n;float F=.035+.9*pow(1.-dot(n,V),5.);vec3 d=reflect(-V,n);vec3 c=skyc(d,3.);float s=smoothstep(.45,1.,vn(vO.zy*5.)*.6+vn(vO.zy*21.)*.5)*.05+.012;gl_FragColor=vec4((c*F+vec3(.55,.48,.4)*s)/(F+s),clamp(F+s,0.,.8));}' });
    parts.cabglass.traverse(o => { if (o.isMesh) { o.material = gl; o.layers.set(1); o.castShadow = false; o.renderOrder = 6; } }); this.house.add(parts.cabglass);
    // controls
    this.levers = [-1, 1].map(s => { const l = parts.lever.clone(); l.position.set(1.12, 1.26, -.9 + s * .115); this.house.add(l); return l; }); this.joys = [-1.18, -.62].map(z => { const j = parts.joy.clone(); j.position.set(.5, 1.845, z); this.house.add(j); return j; });
    const eye = new THREE.Vector3(.36, 2.40, -.9); this.eye = eye;
    this.screens = {}; for (const [n, w, h, pw, ph, p] of [['tablet', 384, 512, .185, .247, [1.18, 2.02, -.60]], ['monitor', 320, 384, .128, .1536, [.93, 1.86, -.585]]]) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const o = parts[n], X = new THREE.Vector3(...p).sub(eye).normalize(), Z = X.clone().cross(new THREE.Vector3(0, 1, 0)).normalize(), Y = Z.clone().cross(X); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z)); o.position.set(...p); const s = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: t, color: 0xd8d8d8 })); s.rotation.y = -PI / 2; s.position.set(n === 'tablet' ? -.0125 : -.0165, .012, 0); o.add(s); this.house.add(o); this.screens[n] = { c, x: c.getContext('2d'), t }; }
    // track shoes
    this.NS = 48; this.shoes = []; parts.shoe.traverse(o => { if (o.isMesh) { const m = new THREE.InstancedMesh(o.geometry, o.material, this.NS * 2); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.root.add(m); this.shoes.push(m); } }); this.phase = [0, 0];
    // load in the bucket
    this.nx = 13; this.nz = 9; const fg = this.fillGeo = new THREE.PlaneGeometry(1, 1, this.nx - 1, this.nz - 1); this.fillMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide });
    patch(this.fillMat, 'fill', 'varying vec3 vO;', null, '#include <begin_vertex>\nvO=position;', 'varying vec3 vO; uniform highp sampler2DArray tD;', 'diffuseColor.rgb=texture(tD,vec3(vO.xz*.8,2.)).rgb*(.6+.8*vn(vO.xz*9.));'); this.fill = new THREE.Mesh(fg, this.fillMat); this.fill.frustumCulled = false; this.fill.receiveShadow = true; this.bucketG.add(this.fill);
    this.lumps = new THREE.InstancedMesh(clodGeo(0, 5), new THREE.MeshStandardMaterial({ color: 0x5d4330, roughness: 1 }), 110); this.lumps.castShadow = this.lumps.receiveShadow = true; this.lumps.frustumCulled = false; this.bucketG.add(this.lumps); this.lr = Array.from({ length: 110 }, () => [Math.random(), Math.random(), .02 + .055 * Math.random() ** 3, Math.random() * 6, Math.random() * 6]);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x4a4334, roughness: .08, metalness: 0, transparent: false })); this.bucketG.add(this.water);
    this.M = new THREE.Matrix4(); this.v = new THREE.Vector3(); this.reset({ x: 0, z: 0, yaw: 0 });
  }
  reset({ x, z, yaw }) { Object.assign(this, { x, z, yaw, y: 1.2, pitch: 0, roll: 0, vy: 0, vp: 0, vr: 0, swing: 0, boom: .62, stick: -1.75, bucket: -.9, w: { swing: 0, boom: 0, stick: 0, bucket: 0 }, tv: [0, 0], load: 0, wat: 0, rpm: 800, strain: 0, jack: 0, digs: [], edge: null, digging: 0, spilling: 0, hyd: 0, fuel: this.fuel ?? 1, stuck: 0, depth: 0, collided: false }); this.moisture = this.discharge = this.cutDepth = this.digRate = 0; this.film.set(0,0); this.warm = 0; }
  plane(boom = this.boom, stick = this.stick, bucket = this.bucket) { const a = boom, b = a + stick, c = b + bucket, p = [FOOT[0] + LB * cos(a), FOOT[1] + LB * sin(a)], q = [p[0] + LS * cos(b), p[1] + LS * sin(b)]; return { a, b, c, p, q, at: (x, y) => { const r = rot(c, x, y); return [q[0] + r[0], q[1] + r[1]]; } }; }
  houseMatrix(swing = this.swing) { this.root.position.set(this.x, this.y, this.z); this.root.rotation.set(this.roll, this.yaw, this.pitch, 'YZX'); this.root.updateMatrix(); return this.M.copy(this.root.matrix).multiply(new THREE.Matrix4().makeRotationY(swing)); }
  h(x, z, ch = 0) {
    const T = this.T0; if (!T) return 0;
    if (ch !== 2 && Math.abs(x - BRIDGE.x) < BRIDGE.half && Math.abs(z - BRIDGE.z) < BRIDGE.wide) { if (ch === 0) return BRIDGE.y; if (ch === 3) return 0; }
    if (Math.abs(x - ORG.x) > HALF - .3 || Math.abs(z - ORG.z) > HALF - .3) { if (ch === 2) return 0; const g = FAR.h(x, z); if (!ch) return g; const w = farWater(x, z, g); return ch === 3 ? w : w > 0 ? g + w : g - .25; }
    const gx = cl((x - ORG.x + HALF) / DX - .5, 0, N - 1.01), gz = cl((z - ORG.z + HALF) / DX - .5, 0, N - 1.01), i = gx | 0, j = gz | 0, a = gx - i, b = gz - j, k = (j * N + i) * 4 + ch, s = N * 4; return (T[k] * (1 - a) + T[k + 4] * a) * (1 - b) + (T[k + s] * (1 - a) + T[k + s + 4] * a) * b; }
  pen(boom, stick, bucket, swing) { const f = this.plane(boom, stick, bucket), M = this.houseMatrix(swing), v = this.v, ob = this.obst; let m = -9; const t = (p, z, s = 1) => { v.set(p[0], p[1], z).applyMatrix4(M); m = max(m, this.h(v.x, v.z) - s * this.h(v.x, v.z, 2) - v.y); if (ob) m = max(m, ob(v.x, v.y, v.z)); }; const K = this.tool; for (const s of K.shell) for (const z of K.s ? [-K.s, 0, K.s] : [0]) t(f.at(...s), z); t(f.q, 0); t([f.p[0], f.p[1]], 0); return m; }
  capacity(ux, uy) { let m = 0; for (const t of [-.5, -.25, 0, .25, .5]) m = max(m, this.level(...rot(t, ux, uy))); return m; }
  level(ux, uy) { const lip = min(PROF[0][0] * ux + PROF[0][1] * uy, PROF[8][0] * ux + PROF[8][1] * uy), a = area(clip(PROF, ux, uy, lip).poly) * this.tool.w, up = max(0, -uy); return min(this.vmax, a + .42 * up * up * this.tool.w / BW); }
  get vmax() { return VMAX * this.tool.w / BW; }
  // the most the bucket takes in while digging
  get room() { return this.tool.w ? 1.34 * this.tool.w / BW - this.load : 0; }
  update(dt, inp, fx) {
    this.warm += dt; const w = this.w; // ---- hydraulics
    const ed = this.edge, wantDig = this.cutDepth || 0, up = this.pro ? 1.3 : 1, slow = up / (1 + wantDig * (this.pro ? 1.2 : 1.7) + (this.digRate = (this.digRate || 0) * Math.exp(-dt * 4)) * .55), heavy = 1 - .16 * (this.load / VMAX);
    const tgt = { swing: -inp.swing * .82 * (this.pro ? 1.2 : 1) * (wantDig > .15 ? .35 : 1), boom: inp.boom * (inp.boom > 0 ? .40 * heavy : .46) * slow, stick: inp.stick * .62 * slow, bucket: inp.bucket * 1.2 * Math.sqrt(slow) }; this.hold(inp, tgt, dt); const acc = { swing: 1.15, boom: 2.6, stick: 3, bucket: 5.5 };
    let pw = 0; for (const k in w) { const a = (this.pro ? 1.9 : 1) * acc[k] * (tgt[k] === 0 && k !== 'swing' ? 1.6 : 1); w[k] += cl(tgt[k] - w[k], -a * dt, a * dt); pw += abs(w[k]) * (k === 'swing' ? .4 : .8); }
    let jack = 0; const cur = { boom: this.boom, stick: this.stick, bucket: this.bucket, swing: this.swing }; let p0 = this.pen(cur.boom, cur.stick, cur.bucket, cur.swing); this.collided = false;
    for (const k of ['boom', 'stick', 'bucket', 'swing']) { if (abs(w[k]) < 1e-5) continue; const n = { ...cur }; n[k] += w[k] * dt; if (LIM[k]) { const c = cl(n[k], ...LIM[k]); if (c !== n[k]) { n[k] = c; w[k] = 0; } } const p1 = this.pen(n.boom, n.stick, n.bucket, n.swing); if (p1 > .09 && p1 > p0 + 1e-5) { if (k === 'boom' && w.boom < 0) jack = 1; if (k === 'stick' || k === 'bucket') jack = max(jack, .4); if (abs(w[k]) > .25) this.collided = true; w[k] *= -.05; pw += .6; } else { cur[k] = n[k]; p0 = p1; } }
    Object.assign(this, cur); this.jack += (jack - this.jack) * min(1, dt * 3);
    // ---- tracks
    const wet = this.h(this.x, this.z, 3), drag = 1 / (1 + max(0, wet - .3)); this.depth = wet;
    for (let i = 0; i < 2; i++) { const t = inp.track[i] * 1.5 * drag * (this.fuel <= 0 ? .35 : 1); this.tv[i] += cl(t - this.tv[i], -2.2 * dt, 2.2 * dt); }
    // Shoes move at belt speed. Loose material and standing water reduce
    // travel independently on each side, producing a pull into softer soil.
    const travel = side => {
      const x = this.x + sin(this.yaw)*side*1.2, z = this.z + cos(this.yaw)*side*1.2;
      const loose = min(.65,this.h(x,z,2)), depth = min(.8,this.h(x,z,3));
      const slip = min(.44,loose*(.38+.35*depth)+.12*depth);
      return this.tv[side<0 ? 0 : 1]*(1-slip);
    };
    const leftSpeed = travel(-1), rightSpeed = travel(1);
    const F = (leftSpeed + rightSpeed) / 2, dy = (rightSpeed - leftSpeed) / 2.4 * .75, fxv = cos(this.yaw), fzv = -sin(this.yaw); let nx = this.x + fxv * F * dt, nz = this.z + fzv * F * dt; const s = Math.sign(F) || 1;
    const ahead = max(this.solid(nx + fxv * 2.1 * s - fzv * 1.1, nz + fzv * 2.1 * s + fxv * 1.1), this.solid(nx + fxv * 2.1 * s + fzv * 1.1, nz + fzv * 2.1 * s - fxv * 1.1)), edgeY = this.y + 2.1 * s * sin(this.pitch); this.stuck = 0;
    if (abs(F) > .02 && (ahead > edgeY + .75 || max(abs(nx), abs(nz)) > BOUND || (this.pitch * s > .52) || this.h(nx + fxv * 2 * s, nz + fzv * 2 * s, 3) > 1.7 || (this.bump && this.bump(nx, nz, this.x, this.z)))) { nx = this.x; nz = this.z; this.stuck = 1; }
    this.moving = hypot(nx - this.x, nz - this.z) / dt + abs(dy) * .8; this.x = nx; this.z = nz; this.yaw += dy * dt; pw += (abs(this.tv[0]) + abs(this.tv[1])) * .35;
    // ---- ground contact: fit a plane through the support under both tracks
    const H = [[], []]; for (let t = 0; t < 2; t++) for (let i = -3; i <= 3; i++) { const a = i * .6, b = t ? 1.2 : -1.2; H[t].push(this.solid(this.x + fxv * a + sin(this.yaw) * b, this.z + fzv * a + cos(this.yaw) * b)); }
    const av = q => q.reduce((a, b) => a + b, 0) / 7, rest = q => lerp(av(q), max(...q), .35), hl = rest(H[0]), hr = rest(H[1]); let sl = 0; for (let i = 0; i < 7; i++) sl += (i - 3) * .6 * (H[0][i] + H[1][i]) / 2; sl /= .36 * 28;
    // weight shift from the arm, digging reaction and jacking
    const pl = this.plane(), reach = pl.q[0] + .5, lean = (reach * (.012 + .010 * this.load) + this.jack * -.055), sw = this.swing, tp = Math.atan(sl) - lean * cos(sw) * .22 + (wantDig > .05 ? -.006 * wantDig * cos(sw) : 0), tr = Math.atan((hl - hr) / 2.4) - lean * sin(sw) * .3, ty = (hl + hr) / 2 + this.jack * .05;
    const kick = w.swing - (this.pw || 0); this.pw = w.swing; const kb = w.boom - (this.pb || 0); this.pb = w.boom;
    const sub = 3, h = dt / sub; for (let i = 0; i < sub; i++) { this.vy += ((ty - this.y) * 130 - this.vy * 17) * h; this.vp += ((tp - this.pitch) * 95 - this.vp * 7) * h; this.vr += ((tr - this.roll) * 95 - this.vr * 7) * h; this.y += this.vy * h; this.pitch += this.vp * h; this.roll += this.vr * h; }
    this.vp += -kb * .10 + (this.collided ? .02 : 0); this.vr += kick * .05; if (this.warm < .5) { this.y = ty; this.pitch = tp; this.roll = tr; this.vy = this.vp = this.vr = 0; }
    // ---- cutting edge
    const M = this.houseMatrix(), f = this.plane(), W = (p, z) => { const v = new THREE.Vector3(p[0], p[1], z).applyMatrix4(M); return [v.x, v.y, v.z]; }, e = { a: W(f.at(...this.tool.tip), -this.tool.e), b: W(f.at(...this.tool.tip), this.tool.e) }, o = W(f.at(0, 0), 0), ax = W(f.at(1, 0), 0).map((v, i) => v - o[i]), ay = W(f.at(0, 1), 0).map((v, i) => v - o[i]);
    this.tip = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2, (e.a[2] + e.b[2]) / 2]; this.mid = W(f.at(.8, .3), 0); this.up = [ax[1], ay[1]]; const L = hypot(...this.up) || 1; const ux = this.up[0] / L, uy = this.up[1] / L;
    this.cap = this.capacity(ux, uy); let dep = 0, sol = 0; for (const p of [e.a, this.tip, e.b]) { dep += max(0, this.h(p[0], p[2]) - p[1]) / 3; sol += this.h(p[0], p[2], 2) < .05 ? 1 / 3 : 0; }
    const v = ed ? [0, 1, 2].map(i => ((e.a[i] + e.b[i]) - (ed.a[i] + ed.b[i])) / 2 / dt) : [0, 0, 0], sp = hypot(...v); this.tipV = v; this.cutDepth = min(1.2, dep) * (.55 + .45 * sol);
    if (ed && this.tool.w && this.warm > .6 && dep > .003 && sp > .02) { const c = -(v[0] * ay[0] + v[1] * ay[1] + v[2] * ay[2]) + .45 * (v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]) > .02, hs = hypot(v[0], v[2]) || 1; this.digs.push({ teeth:true, p: ed, c: e, collect: c, push: [v[0] / hs * .55, v[2] / hs * .55] }); this.digging = min(1, sp * (.4 + dep)); } else this.digging *= .9;
    this.edge = e; this.shell = []; for (const s of this.tool.shell) for (const z of [-1, -.5, 0, .5, 1]) this.shell.push(W(f.at(...s), z * (this.tool.s - .03)));
    // ---- load: spills when the bucket can no longer hold it at this angle
    const wh = this.h(this.mid[0], this.mid[2], 1), under = this.h(this.mid[0], this.mid[2], 3) > .15 && this.mid[1] < wh; this.scoop = under && this.tool.w && this.load + this.wat < this.cap - .05 ? [this.mid[0], this.mid[2], min(.9 * dt, this.cap - this.load - this.wat)] : null;
    const immersed = under || (this.h(this.tip[0],this.tip[2],3)>.03 &&
      this.tip[1]<this.h(this.tip[0],this.tip[2],1));
    this.film.x = cl(this.film.x + dt*(min(1,dep*6)*2.8 - (immersed ? 1.5 : .008)),0,1);
    this.film.y = immersed ? 1 : this.film.y*Math.exp(-dt*.105);
    this.spilling *= .85; let ex = this.load + this.wat - max(this.cap, dep > .06 ? this.vmax : 0); const low = PROF[0][0] * ux + PROF[0][1] * uy < 1.6 * ux ? [.2, -.08] : [1.62, -.02];
    if (this.wat > 0 && !under) { const q = min(this.wat, (max(0, this.load + this.wat - this.level(ux, uy)) * 5 + .035) * dt); this.wat -= q; ex -= q; fx.pour(W(f.at(...low), 0), M, q, v, W(f.at(...low), .7)); }
    // Granular flow builds up over a short interval. Wet soil sticks longer,
    // releases in larger clumps and creates much less airborne dust.
    if (immersed && this.load > 0) this.moisture = min(1,this.moisture+dt*2);
    const wetLoad = this.moisture;
    const excess = min(this.load,max(0,ex));
    const flow = excess > 0 ? (.22+2.9*Math.sqrt(excess))*(1-.46*wetLoad) : 0;
    this.discharge += (flow-this.discharge)*(1-Math.exp(-dt/(.08+.14*wetLoad)));
    if (excess > 0) {
      const surge=1+(.11+.22*wetLoad)*sin(19*this.warm)*cos(7*this.warm);
      const amount = min(excess,this.discharge*dt*surge);
      this.load -= amount;
      this.spilling = min(1,this.spilling+amount*12);
      const sign = low[0] > 1 ? 1 : -1;
      const velocity = v.map((speed,i)=>cl(speed,-6,6)+ax[i]*sign*Math.sqrt(excess)*.85);
      fx.spill(W(f.at(...low),.06-this.tool.e),W(f.at(...low),this.tool.e-.06),amount,velocity,.0017+.003*wetLoad,wetLoad);
    }
    if (this.load<=0) this.moisture=0;
    this.strain += ((min(1, pw * .8 + this.digging * .5 + jack * .5)) - this.strain) * min(1, dt * 5); this.hyd += (min(1, pw) - this.hyd) * min(1, dt * 7); this.rpm += (1640 - this.strain * 190 + sin(this.warm * 9) * 4 - this.rpm) * min(1, dt * 2.5); 
    this.pose(dt, inp, f, ux, uy);
  }
  // Level hold: the boom follows the stick and bucket so that the teeth stay at one height.
  hold(inp, tgt, dt) {
    if (this.keep == null || !this.tip) return;
    if (abs(inp.boom) > .05 || abs(this.w.boom) > .3 && !this.held) { this.keep = this.tip[1]; this.held = false; return; }
    if (!(abs(inp.stick) > .05 || abs(inp.bucket) > .05)) { this.held = false; return; }
    const f = this.plane(), t = f.at(...this.tool.tip), r = max(1.2, t[0] - FOOT[0]), ds = (t[0] - f.p[0]) / r, db = (t[0] - f.q[0]) / r, err = (this.keep - this.tip[1]) / r;
    // When the boom cannot keep up, the arm and bucket slow down instead of leaving the line.
    const need = abs(tgt.stick * ds + tgt.bucket * db), k = min(1, .42 / (need + 1e-6)) / (1 + 7 * max(0, abs(err) * r - .05)); tgt.stick *= k; tgt.bucket *= k;
    tgt.boom = cl(err * 7 - this.w.stick * ds - this.w.bucket * db, -.6, .6); this.held = true;
  }
  solid(x, z) { return this.h(x, z) - min(.12, this.h(x, z, 2) * .3); }
  pose(dt, inp, f, ux, uy) {
    this.house.rotation.y = this.swing; this.boomG.rotation.z = this.boom; this.stickG.rotation.z = this.stick; this.bucketG.rotation.z = this.bucket;
    const cyl = (k, a, b) => { const t = atan2(b[1] - a[1], b[0] - a[0]); for (const c of this.cyls[k]) { c.b.position.set(a[0], a[1], c.z); c.r.position.set(b[0], b[1], c.z); c.b.rotation.z = c.r.rotation.z = t; } };
    const ba = rot(this.boom, 2.35, .72); cyl('cylBoom', [.95, 1.3], [FOOT[0] + ba[0], FOOT[1] + ba[1]]); const ho = rot(this.stick, -.75, .12); cyl('cylStick', [2.5, 1.38], [LB + ho[0], ho[1]]);
    const R = [2.45, .02], qr = rot(this.bucket, -.08, .42), Q = [LS + qr[0], qr[1]], dx = Q[0] - R[0], dy = Q[1] - R[1], d = cl(hypot(dx, dy), .05, .975), al = (.25 - .2304 + d * d) / (2 * d), hh = Math.sqrt(max(0, .25 - al * al)), J = [R[0] + dx / d * al - dy / d * hh, R[1] + dy / d * al + dx / d * hh];
    this.parts.rocker.rotation.z = atan2(J[1] - R[1], J[0] - R[0]); this.parts.plink.position.set(J[0], J[1], 0); this.parts.plink.rotation.z = atan2(Q[1] - J[1], Q[0] - J[0]); cyl('cylBucket', [.25, .55], J);
    // shoes
    const r = .405, S = 3.7, P = 2 * S + 2 * PI * r, m = this.tmp || (this.tmp = new THREE.Matrix4()), q = new THREE.Matrix4(); for (let t = 0; t < 2; t++) { this.phase[t] = (this.phase[t] + this.tv[t] * dt + P) % P; for (let i = 0; i < this.NS; i++) { let u = (i / this.NS * P + this.phase[t]) % P, x, y, a; if (u < S) { x = -1.85 + u; y = .47 + r - (u > .6 && u < 3.1 ? .012 : 0); a = 0; } else if (u < S + PI * r) { a = -(u - S) / r; x = 1.85 + r * sin(-a); y = .47 + r * cos(a); } else if (u < 2 * S + PI * r) { x = 1.85 - (u - S - PI * r); y = .47 - r; a = PI; } else { a = PI - (u - 2 * S - PI * r) / r; x = -1.85 - r * sin(PI - a); y = .47 - r * cos(PI - a); } m.makeRotationZ(a); m.setPosition(x, y, t ? 1.2 : -1.2); for (const s of this.shoes) s.setMatrixAt(t * this.NS + i, m); } } for (const s of this.shoes) s.instanceMatrix.needsUpdate = true;
    // joysticks and levers
    const k = min(1, dt * 12), sm = (o, a, v) => o.rotation[a] += (v - o.rotation[a]) * k; sm(this.joys[0], 'z', -inp.stick * .22); sm(this.joys[0], 'x', inp.swing * .22); sm(this.joys[1], 'z', inp.boom * .22); sm(this.joys[1], 'x', inp.bucket * .22 * -1); for (let i = 0; i < 2; i++) sm(this.levers[i], 'z', -inp.track[i] * .24);
    this.fillMesh(ux, uy);
  }
  fillMesh(ux, uy) {
    const tot = this.load + this.wat, show = this.load > .012 && this.tool.w > 0; this.fill.visible = this.lumps.visible = show; this.water.visible = this.wat > .03; if (!show && !this.water.visible) return;
    const surf = (vol, k) => { let x = ux * k, y = uy * k - (1 - k), l = hypot(x, y) || 1; x /= l; y /= l; let a = -2, b = 2; const A = min(vol / this.tool.w, .7); for (let i = 0; i < 16; i++) { const c = (a + b) / 2; area(clip(PROF, x, y, c).poly) < A ? a = c : b = c; } const c = clip(PROF, x, y, a).cut; return c.length < 2 ? null : { x, y, a: c[0], b: c[c.length - 1] }; };
    if (show) { const s = surf(this.load, .55 + .29*this.spilling*(1-.4*this.moisture)); if (!s) { this.fill.visible = this.lumps.visible = false; } else { const p = this.fillGeo.attributes.position, { nx, nz } = this, crown = .10 + .30 * max(0, this.load - .6), at = (u, w) => { const t = u, hp = crown * 4 * t * (1 - t) * (1 - (w * 2 - 1) ** 4 * .8) + .05 * sin(u * 17 + w * 9 + this.spilling*sin(this.warm*13)) * cos(w * 14 - u * 5) * min(1, this.load * 2); return [lerp(s.a[0], s.b[0], t) + s.x * hp, lerp(s.a[1], s.b[1], t) + s.y * hp, (w - .5) * (this.tool.w - .02)]; };
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) p.setXYZ(j * nx + i, ...at(i / (nx - 1), j / (nz - 1))); p.needsUpdate = true; this.fillGeo.computeVertexNormals(); const m = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), k = min(1, this.load * 2.5); this.lr.forEach((l, i) => { const a = at(.06 + l[0] * .88, .04 + l[1] * .92), z = l[2] * k; m.compose(new THREE.Vector3(...a), q.setFromEuler(e.set(l[3], l[4], 0)), new THREE.Vector3(z, z, z)); this.lumps.setMatrixAt(i, m); }); this.lumps.instanceMatrix.needsUpdate = true; } }
    if (this.water.visible) { const s = surf(tot, 1); if (!s) { this.water.visible = false; return; } const p = this.water.geometry.attributes.position, z = this.tool.w / 2 - .01, A = s.a[0] < s.b[0] ? s.a : s.b, B = s.a[0] < s.b[0] ? s.b : s.a; p.setXYZ(0, A[0], A[1], z); p.setXYZ(1, B[0], B[1], z); p.setXYZ(2, A[0], A[1], -z); p.setXYZ(3, B[0], B[1], -z); p.needsUpdate = true; this.water.material.side = THREE.DoubleSide; this.water.geometry.computeVertexNormals(); }
  }
  trackPts() { const o = [], fx = cos(this.yaw), fz = -sin(this.yaw); for (const b of [-1.2, 1.2]) for (let i = -9; i <= 9; i++) for (const c of [-.2, 0, .2]) o.push([this.x + fx * i * .2 + sin(this.yaw) * (b + c), this.z + fz * i * .2 + cos(this.yaw) * (b + c), this.y]); return o; }
}
