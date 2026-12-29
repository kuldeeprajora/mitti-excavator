// Time of day, weather and the light that comes with them.
import * as THREE from 'three';
import { U, SKYF, COMMON } from './world.js';
const cl = (x, a, b) => Math.max(a, Math.min(b, x)), ss = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const C = (r, g, b) => new THREE.Color(r, g, b);
//            sun or moon            ambient              fog                 environment
const DAY = [C(3.6, 3.25, 2.75), C(.55, .66, .80), C(.62, .72, .83), 1], GOLD = [C(3.3, 1.75, .78), C(.40, .39, .47), C(.78, .56, .42), .62], NIGHT = [C(.52, .68, 1.0), C(.145, .19, .30), C(.042, .062, .105), .36], GREY = [C(.50, .52, .54), C(.52, .57, .63), C(.36, .39, .41), .62];
export class Sky {
  constructor(renderer, scene, sun, hdr, q) {
    this.r = renderer; this.scene = scene; this.sun = sun; this.hour = 10; this.wet = 0; this.rain = 0; this.target = 0; this.pm = new THREE.PMREMGenerator(renderer); this.key = ''; this.flash = 0;
    const { width: w, height: h, data: d } = hdr.image; let b = 0, bi = 0; for (let i = 0; i < w * h; i++) { const l = d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]; if (l > b) { b = l; bi = i; } }
    this.u0 = (bi % w + .5) / w; this.el0 = (.5 - ((bi / w | 0) + .5) / h) * Math.PI; for (let i = 0; i < w * h * 4; i++) d[i] = Math.min(9, d[i]); hdr.image.data = Uint16Array.from(d, THREE.DataUtils.toHalfFloat); hdr.type = THREE.HalfFloatType; // many phones cannot filter 32-bit float textures and show black
    hdr.wrapS = THREE.RepeatWrapping; hdr.needsUpdate = true; this.hdr = hdr;
    this.want = Math.atan2(.62, -.55);
    this.rt = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false }); this.rt.texture.mapping = THREE.EquirectangularReflectionMapping; this.rt.texture.wrapS = THREE.RepeatWrapping;
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { ...U, hdr: { value: hdr }, ground: { value: C(.2, .155, .105) } }, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: COMMON + SKYF + 'uniform sampler2D hdr; uniform vec3 ground; varying vec2 vU; void main(){float a=(vU.x-.5)*6.2831853,e=(vU.y-.5)*3.1415927;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));vec3 c=texture2D(hdr,vec2(vU.x+skyO.x,vU.y)).rgb*skyW.x;vec3 o=vec3(0.);if(skyW.y>.003){vec3 q=textureLod(tS1,vec2(vU.x+skyO.y,vU.y),2.).rgb;o+=(q+pow(q,vec3(5.))*4.)*skyW.y;}if(skyW.z>.003)o+=textureLod(tS2,vec2(vU.x+skyO.z,vU.y),3.).rgb*skyW.z;if(skyW.w>.003)o+=textureLod(tS3,vec2(vU.x+skyO.w,vU.y),3.).rgb*1.3*skyW.w;gl_FragColor=vec4(mix(c+o,ground,smoothstep(0.,.07,-(vU.y-.5))),1.);}' })); this.quad.frustumCulled = false;
    this.s2 = new THREE.Scene(); this.s2.add(this.quad); this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.lamp = new THREE.SpotLight(0xffe6bd, 0, 60, .62, .55, 1.6); scene.add(this.lamp, this.lamp.target);
    this.streaks(q.rain); this.apply();
  }
  streaks(n) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const r = new Float32Array(n * 4); for (let i = 0; i < r.length; i++) r[i] = Math.random(); g.setAttribute('rnd', new THREE.InstancedBufferAttribute(r, 4)); g.instanceCount = n;
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: COMMON + 'attribute vec4 rnd; uniform vec3 eye; uniform float rain; varying float vA,vZ; void main(){vec3 R=vec3(26.,15.,26.);vec3 q=rnd.xyz;q.y=fract(q.y-time*(.62+.2*rnd.w));q.xz=fract(q.xz-(eye.xz-vec2(1.6,.7)*q.y)/R.xz);vec3 p=vec3(eye.x+(q.x-.5)*R.x,eye.y-6.+q.y*R.y,eye.z+(q.z-.5)*R.z);float dd=distance(p.xz,eye.xz);vec3 s=normalize(cross(p-eye,vec3(.1,1.,.05)));p+=s*position.x*(.0045+dd*.0009)+vec3(.05,.62,.02)*position.y;vA=smoothstep(1.7,3.,dd)*smoothstep(13.,8.,dd)*step(rnd.w,rain)*(1.-position.y*.8);vec4 mv=viewMatrix*vec4(p,1.);vZ=-mv.z;gl_Position=projectionMatrix*mv;}', fragmentShader: COMMON + 'varying float vA,vZ;void main(){if(vA<.01)discard;gl_FragColor=vec4(amb*1.15+sunCol*.05,vA*.3);}' });
    this.drops = new THREE.Mesh(g, m); this.drops.frustumCulled = false; this.drops.layers.set(1); this.drops.renderOrder = 7; this.drops.visible = false; this.scene.add(this.drops);
  }
  get dark() { return U.skyW.value.z + U.skyW.value.y * .35 + U.skyW.value.w * .18; }
  // The panorama turns with the sun, so its painted sun always sits where the light comes from.
  apply() {
    const h = this.hour, up = Math.sin(Math.PI * (h - 5.9) / 12.7), t = cl(this.cloud ?? this.rain * 1.3, 0, 1), nightness = 1 - ss(-.10, .02, up), day = ss(.20, .33, up), gold = (1 - nightness) * (1 - day), W = U.skyW.value;
    const w = [day * (1 - t), gold * (1 - t), nightness * (1 - t * .85), t * (1 - nightness * .96)]; W.set(...w.map(v => v / (w[0] + w[1] + w[2] + w[3])));
    const moon = up < -.035, az = this.want + (h - 10) * .22 + (moon ? 1.9 : 0), el = moon ? .62 : Math.max(.06, Math.sin(this.el0) / Math.sin(Math.PI * 4.1 / 12.7) * Math.max(up, .02)), dim = moon ? ss(-.035, -.12, up) : ss(-.035, .10, up);
    const e = Math.asin(Math.min(.93, el)); U.sunDir.value.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).normalize();
    const mix = (k, o) => { o.setRGB(0, 0, 0); [DAY, GOLD, NIGHT, GREY].forEach((s, i) => { const f = [W.x, W.y, W.z, W.w][i]; o.r += s[k].r * f; o.g += s[k].g * f; o.b += s[k].b * f; }); return o; };
    mix(0, U.sunCol.value).multiplyScalar(dim); mix(1, U.amb.value); mix(2, U.fogCol.value); U.fogD.value = .0016 + t * .0026 + gold * .0006; this.sun.color.copy(U.sunCol.value); this.scene.fog.color.copy(U.fogCol.value); this.scene.fog.density = U.fogD.value * .82;
    const f = az / 6.2831853; U.skyO.value.set(this.u0 - f - .5, Math.atan2(.25783, -.96225) / 6.2831853 - f, Math.atan2(.78489, .45315) / 6.2831853 - f, .1 + h * .004);
    this.scene.environmentIntensity = .85 * (W.x * DAY[3] + W.y * GOLD[3] + W.z * NIGHT[3] * 2.4 + W.w * GREY[3]);
    const key = [W.x, W.y, W.z, W.w].map(v => Math.round(v * 14)).join() + Math.round(f * 14); if (key !== this.key) { this.key = key; const r = this.r, rt = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.s2, this.oc); r.setRenderTarget(rt); const old = this.env; this.env = this.pm.fromEquirectangular(this.rt.texture); this.scene.environment = this.env.texture; old?.dispose(); }
  }
  set(hour, rain = 0) { this.hour = hour; this.rain = this.target = rain; this.cloud = rain ? 1 : 0; this.wet = rain; this.apply(); this.drops.visible = false; U.rain.value = rain; U.wetG.value = rain; }
  // V: the machine being driven. Headlights follow it.
  update(dt, running, V, aim) {
    if (running) { this.hour = (this.hour + dt * (this.hour > 20 || this.hour < 5 ? 1 / 28 : 1 / 60)) % 24; this.next = (this.next ?? 260) - dt; if (this.next < 0) { this.target = this.target ? 0 : .35 + Math.random() * .65; this.next = this.target ? 90 + Math.random() * 80 : 280 + Math.random() * 240; } }
    this.cloud = (this.cloud ?? 0) + cl((this.target ? 1 : 0) - (this.cloud ?? 0), -dt / 22, dt / 16); this.rain += cl((this.cloud > .75 ? this.target : 0) - this.rain, -dt / 8, dt / 10); this.wet += (this.rain > .05 ? this.rain * dt / 30 : -dt / 110); this.wet = cl(this.wet, 0, 1); U.rain.value = this.rain; U.wetG.value = this.wet; this.drops.visible = this.rain > .02;
    if ((this.wait = (this.wait || 0) - dt) < 0) { this.wait = .25; this.apply(); }
    const on = cl((this.dark - .3) * 2.2, 0, 1), c = Math.cos(aim.yaw), s = -Math.sin(aim.yaw), x = V.x + c * aim.f, z = V.z + s * aim.f, y = V.y + aim.up; U.lampP.value.set(x, y, z, on * 3.4); U.lampD.value.set(c * .97, -.16, s * .97).normalize(); this.lamp.intensity = on * 210; this.lamp.position.set(x, y, z); this.lamp.target.position.set(x + c * 14, y - 2.3, z + s * 14);
  }
}
