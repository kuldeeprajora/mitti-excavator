// Flying soil, spray and dust.
import * as THREE from 'three';
import { N, DX, HALF, ORG } from './terrain.js';
import { U, COMMON, clodGeo } from './world.js';
const R = Math.random;
export class FX {
  constructor(scene, q) {
    this.n = q.debris; this.c = []; this.dep = []; this.mesh = new THREE.InstancedMesh(clodGeo(1, 8), new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }), this.n); this.mesh.receiveShadow = this.mesh.castShadow = true; this.mesh.frustumCulled = false; const col = new THREE.Color(); for (let i = 0; i < this.n; i++) this.mesh.setColorAt(i, col.setHSL(.065, .45, .045 + R() * .05)); this.mesh.count = 0; scene.add(this.mesh);
    const m = this.pn = q.points; this.p = []; const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pp = new Float32Array(m * 3), 3)); g.setAttribute('k', new THREE.BufferAttribute(this.pk = new Float32Array(m * 4), 4));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: 'attribute vec4 k; uniform vec2 res; varying vec4 vK; varying float vZ; void main(){vK=k;vec4 m=viewMatrix*vec4(position,1.);vZ=-m.z;gl_Position=projectionMatrix*m;gl_PointSize=min(260.,k.x*projectionMatrix[1][1]*res.y*.5/max(.2,vZ));}',
      fragmentShader: COMMON + 'uniform sampler2D depthTex; uniform vec2 res,nf; varying vec4 vK; varying float vZ; void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float z=texture2D(depthTex,gl_FragCoord.xy/res).r*2.-1.;float sd=2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));float n=vn(p*2.2+vK.w*50.)*.6+vn(p*5.+vK.w*90.)*.4;float a=vK.y*(1.-r)*smoothstep(.15,.7,n+(1.-r)*.45)*clamp((sd-vZ)/(vK.x*.6+.02),0.,1.)*smoothstep(.4,1.2,vZ);vec3 c=mix(vec3(.80,.85,.88),vec3(.34,.25,.17),vK.z)*(sunCol*.27+amb*.42);gl_FragColor=vec4(fogIt(c,vZ),a);}' })); this.pts.frustumCulled = false; this.pts.layers.set(1); this.pts.renderOrder = 4; scene.add(this.pts); this.budget = 0; this.wbud = 0;
  }
  clear() { this.wbud = this.budget = 0; this.c.length = this.p.length = this.dep.length = 0; }
  puff(x, y, z, vx, vy, vz, size, a, brown, life, grow = 1, water = 0) { if (this.p.length < this.pn) this.p.push([x, y, z, vx, vy, vz, size, a, brown, 0, life, R(), grow, water]); else if (water) this.dep.push([x, z, water, 1]); }
  spill(a,b,vol,v,q=.003,wet=0) {
    // The lower corner of a tilted lip sheds first. Nearby grains leave
    // together, producing small rivulets instead of a uniform curtain.
    let left=vol, strand=0, remaining=0;
    const bias=Math.tanh((a[1]-b[1])*5);

    while (left>0) {
      const m=Math.min(left,q*(.18+1.7*R()**2));
      left-=m;
      if(remaining--<=0){
        const u=R();
        strand=u+bias*u*(1-u);
        remaining=1+Math.floor(R()*(3+wet*4));
      }
      const t=Math.min(1,Math.max(0,strand+(R()-.5)*.14)), x=a[0]+(b[0]-a[0])*t, y=a[1]+(b[1]-a[1])*t, z=a[2]+(b[2]-a[2])*t;
      // Merge only with the most recent nearby emission under particle pressure.
      if (this.c.length>=this.n) {
        const last=this.c[this.c.length-1];
        if (Math.hypot(last[0]-x,last[1]-y,last[2]-z)<1.6) {
          last[6]+=m;
          last[7]=Math.cbrt(last[6]*.31);
        }
        else this.dep.push([x,z,m]);
        continue;
      }
      const radius=Math.cbrt(m*.31), scatter=(1-.65*wet)*.68;
      this.c.push([x+(R()-.5)*.12,y+R()*.08,z+(R()-.5)*.12,
        v[0]*.78+(R()-.5)*scatter,v[1]*.75-.18-R()*.48,v[2]*.78+(R()-.5)*scatter,
        m,radius,R()*6,R()*6,3+R()*7,0,wet,.72+.56*R()]);
      const shade=(.72+R()*.55)*(1-.45*wet);
      this.c[this.c.length-1].push(shade);
      if (R()<.045*(1-wet)) this.puff(x,y,z,v[0]*.35,-.6-R(),v[2]*.35,.32,.09,1,.9,1.3);
    }

  }
  pour(p, M, vol, v, p2) { this.wbud += vol; const q = .004; const dx = p2[0] - p[0], dy = p2[1] - p[1], dz = p2[2] - p[2]; let n = 0; while (this.wbud > q && n++ < 40) { this.wbud -= q; const t = R() * 2 - 1; this.puff(p[0] + dx * t, p[1] + dy * t, p[2] + dz * t, v[0] * .5 + (R() - .5) * .3, v[1] * .3 - .3, v[2] * .5 + (R() - .5) * .3, .10 + R() * .10, .5, .12, 3, .4, q); } if (n > 40) { this.dep.push([p[0], p[2], this.wbud, 1]); this.wbud = 0; } }
  update(dt, h, T0, T1, cam, focus, q) {
    const color=new THREE.Color(), m = new THREE.Matrix4(), e = new THREE.Euler(), qt = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(); let k = 0;
    for (const c of this.c) { // Substeps prevent a clod tunnelling through the truck floor at low FPS.
      const steps = Math.max(1,Math.ceil(dt*(Math.abs(c[4])+1)/.09));
      const hdt=dt/steps;
      for(let step=0;step<steps;step++){
        c[4]-=9.81*hdt; c[0]+=c[3]*hdt; c[1]+=c[4]*hdt; c[2]+=c[5]*hdt;
        if(this.catch?.(c)){c[6]=-1;break;}
      }
      if(c[6]<0) continue;
      const g = h(c[0], c[2]), w = h(c[0], c[2], 3) > .05 ? h(c[0], c[2], 1) : -99;
      if (w > c[1] && !c[11]) { c[11] = 1; const n = R() < .5 ? 2 : 1; for (let i = 0; i < n; i++) this.puff(c[0], w + .03, c[2], (R() - .5) * 1.3, 1 + R() * 2.2, (R() - .5) * 1.3, .10 + c[7] * 2.2, .55, .25, .55, 1.5); c[3] *= .3; c[4] *= .3; c[5] *= .3; } if (c[11]) c[4] = Math.max(c[4], -1.6);
      if (c[1] < g+c[7]*.55) {
        // Resolve against the local bank, losing more energy in damp soil.
        const x=c[0],z=c[2],r=.13;
        const nx=h(x-r,z)-h(x+r,z), nz=h(x,z-r)-h(x,z+r);
        const length=Math.hypot(nx,nz,2*r);
        const X=nx/length,Y=2*r/length,Z=nz/length;
        const impact=Math.max(0,-(X*c[3]+Y*c[4]+Z*c[5]));
        const damp=c[11]?1:c[12];
        const grip=.65-.47*damp;
        const bounce=impact*(.17-.15*damp);
        c[3]=(c[3]+impact*X)*grip+X*bounce;
        c[4]=(c[4]+impact*Y)*grip+Y*bounce;
        c[5]=(c[5]+impact*Z)*grip+Z*bounce;
        c[1]=g+c[7]*.55;
        if(!c[11] && impact>3 && R()<.14*(1-damp) && h(x,z,3)<.01)
          this.puff(x,g+.08,z,c[3]*.3,.32,c[5]*.3,.5,.18,1,.85,1.7);
        c[10]*=.49;
        if(c[11] || c[10]<.7 || Math.hypot(c[3],c[4],c[5])<.52){
          this.dep.push([x,z,c[6]]); c[6]=-1; continue;
        }
      }
      const shade=c[14];
      this.mesh.setColorAt(k,color.setRGB(.145*shade,.076*shade,.034*shade));
      c[8] += c[10] * dt; P.set(c[0], c[1], c[2]); m.compose(P, qt.setFromEuler(e.set(c[8], c[9] + c[8] * .6, 0)), S.set(c[7]*c[13],c[7]/c[13],c[7])); this.mesh.setMatrixAt(k++, m); }
    this.c = this.c.filter(c => c[6] >= 0); this.mesh.count = k; if(k) this.mesh.instanceColor.needsUpdate=true; this.mesh.instanceMatrix.needsUpdate = true;
    // spray from fast, broken water
    const site = Math.abs(focus[0]) < 70 && Math.abs(focus[2]) < 70; if (T1) for (let i = 0; i < q.spray; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * 15, x = (site && R() < .6 ? 5 : focus[0]) + Math.cos(a) * r, z = (site && R() < .6 ? 3 : focus[2]) + Math.sin(a) * r, I = Math.floor((x - ORG.x + HALF) / DX), J = Math.floor((z - ORG.z + HALF) / DX); if (I < 1 || J < 1 || I > N - 2 || J > N - 2) continue; const o = (J * N + I) * 4, f = T1[o + 2], u = T1[o], v = T1[o + 1], s = Math.hypot(u, v); if (T0[o + 3] > .05 && f > .35 && s > 1.5 && R() < f * .6) { const b = Math.min(1, T1[o + 3] * 5); this.puff(x, T0[o + 1] + .04, z, u * .7 + (R() - .5), .5 + R() * s * .65, v * .7 + (R() - .5), .12 + R() * .22, .34, b * .6, .5 + R() * .4, 2); if (R() < .12) this.puff(x, T0[o + 1] + .2, z, u * .3, .4, v * .3, .9, .06, b * .3, 1.6, 1.5); } }
    let n = 0; for (const p of this.p) { p[9] += dt; const t = p[9] / p[10]; if (t >= 1) { if (p[13]) this.dep.push([p[0], p[2], p[13], 1]); continue; } const heavy = p[6] < .45; p[4] -= (heavy ? 9.8 : .1) * dt; if (!heavy) { p[3] *= 1 - dt * 1.5; p[5] *= 1 - dt * 1.5; p[4] *= 1 - dt * 1.2; } p[0] += p[3] * dt; p[1] += p[4] * dt; p[2] += p[5] * dt; if (heavy) { const g = Math.max(h(p[0], p[2]), h(p[0], p[2], 3) > .03 ? h(p[0], p[2], 1) : -99); if (p[1] < g) { if (p[13]) { this.dep.push([p[0], p[2], p[13], 1]); p[13] = 0; } p[9] = 1e9; continue; } }
      const i = n++; if (i >= this.pn) break; this.pp[i * 3] = p[0]; this.pp[i * 3 + 1] = p[1]; this.pp[i * 3 + 2] = p[2]; this.pk[i * 4] = p[6] * (1 + p[12] * t); this.pk[i * 4 + 1] = p[7] * (1 - t) * Math.min(1, t * 12 + .3); this.pk[i * 4 + 2] = p[8]; this.pk[i * 4 + 3] = p[11]; }
    this.p = this.p.filter(p => p[9] < p[10]); this.g.setDrawRange(0, n); this.g.attributes.position.needsUpdate = this.g.attributes.k.needsUpdate = true;
  }
}
