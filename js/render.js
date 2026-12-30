// Frame pipeline: opaque (MSAA, HDR) -> ambient occlusion -> water/particles that read colour+depth -> bloom -> grade.
import * as THREE from 'three';
import { U } from './world.js';
const VS = 'varying vec2 vU; void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}';
// AMD FidelityFX Super Resolution 1.0 (MIT): edge-adaptive enlarging (EASU) and sharpening (RCAS) in one pass, after the
// mobile version by atyuwen (MIT, see vendor/FSR_LICENSE), with the reads written out because WebGL 2 has no textureGather.
const FSR = `uniform sampler2D c; uniform vec2 inp,outp; uniform float time;
  float lum(vec3 v){return v.r*.5+v.g;}
  void tap(inout vec3 s,inout float w,vec2 o,vec2 d,vec2 l,float lob,float clp,vec3 v){vec2 q=vec2(dot(o,d),dot(o,vec2(-d.y,d.x)))*l;float e=min(dot(q,q),clp),b=.4*e-1.,a=lob*e-1.;b=1.5625*b*b-.5625;float k=b*a*a;s+=v*k;w+=k;}
  vec3 at(ivec2 p){return texelFetch(c,clamp(p,ivec2(0),ivec2(inp)-1),0).rgb;}
  vec3 fsr(){vec2 r=inp/outp,pp=gl_FragCoord.xy*r-.5,e=1./inp,tc=(pp+.5)*e;
    vec3 C=texture2D(c,tc).rgb,A=texture2D(c,tc-vec2(0.,e.y)).rgb,B=texture2D(c,tc-vec2(e.x,0.)).rgb,D=texture2D(c,tc+vec2(e.x,0.)).rgb,E=texture2D(c,tc+vec2(0.,e.y)).rgb;
    vec3 mn=min(min(A,B),min(D,E)),mx=max(max(A,B),max(D,E)),l3=max(-mn/max(4.*mx,vec3(1e-4)),(1.-mx)/min(4.*mn-4.,vec3(-1e-4)));
    float lobe=max(-.1875,min(max(l3.r,max(l3.g,l3.b)),0.))*r.x,rl=1./(4.*lobe+1.);vec3 ring=(A+B+D+E)*lobe*rl;
    float a=lum(A),b=lum(B),m=lum(C),d=lum(D),f=lum(E),dx=d-b,dy=f-a,lx=clamp(abs(dx)/max(max(abs(d-m),abs(m-b)),1e-4),0.,1.),ly=clamp(abs(dy)/max(max(abs(f-m),abs(m-a)),1e-4),0.,1.),len=lx*lx+ly*ly;
    vec2 dir=vec2(dx,dy);float n=dot(dir,dir);if(n<1e-5)return ring+C*rl;
    dir*=inversesqrt(n);len*=.5;len*=len;float st=1./max(abs(dir.x),abs(dir.y));vec2 l2=vec2(1.+(st-1.)*len,1.-.5*len);float lob=.5-.29*len,clp=1./lob;
    vec2 fl=floor(pp),q=pp-fl;ivec2 p=ivec2(fl);vec3 s=vec3(0.);float w=0.;vec3 F=at(p),G=at(p+ivec2(1,0)),J=at(p+ivec2(0,1)),K=at(p+ivec2(1,1));
    tap(s,w,-q,dir,l2,lob,clp,F);tap(s,w,vec2(1.,0.)-q,dir,l2,lob,clp,G);tap(s,w,vec2(0.,1.)-q,dir,l2,lob,clp,J);tap(s,w,vec2(1.)-q,dir,l2,lob,clp,K);
    tap(s,w,vec2(0.,-1.)-q,dir,l2,lob,clp,at(p+ivec2(0,-1)));tap(s,w,vec2(1.,-1.)-q,dir,l2,lob,clp,at(p+ivec2(1,-1)));tap(s,w,vec2(-1.,0.)-q,dir,l2,lob,clp,at(p+ivec2(-1,0)));tap(s,w,vec2(2.,0.)-q,dir,l2,lob,clp,at(p+ivec2(2,0)));
    tap(s,w,vec2(-1.,1.)-q,dir,l2,lob,clp,at(p+ivec2(-1,1)));tap(s,w,vec2(2.,1.)-q,dir,l2,lob,clp,at(p+ivec2(2,1)));tap(s,w,vec2(0.,2.)-q,dir,l2,lob,clp,at(p+ivec2(0,2)));tap(s,w,vec2(1.,2.)-q,dir,l2,lob,clp,at(p+ivec2(1,2)));
    vec3 v=clamp(s/w,min(min(F,G),min(J,K)),max(max(F,G),max(J,K)));return ring+v*rl;}
  void main(){vec3 v=fsr();v+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(v,1.);}`;
export class Pipeline {
  constructor(r, q) {
    this.r = r; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.fsq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.fsq.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.fsq);
    const HF = { type: THREE.HalfFloatType }, dt = () => { const d = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); return d; };
    const samples = this.smooth(q.msaa, HF, dt); this.A = new THREE.WebGLRenderTarget(4, 4, { ...HF, samples, depthTexture: dt() }); this.B = new THREE.WebGLRenderTarget(4, 4, { ...HF, depthBuffer: true });
    this.O = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.bl = [0, 1, 2, 3, 4].map(() => new THREE.WebGLRenderTarget(4, 4, { ...HF, depthBuffer: false }));
    const M = (u, f, o = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 vU;' + f, depthTest: false, depthWrite: false, ...o });
    const LIN = 'uniform vec2 nf; float lin(float d){float z=d*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}';
    this.ao = M({ d: { value: null }, nf: U.nf, projI: U.projI, proj: U.proj, res: U.res }, LIN + `uniform sampler2D d; uniform mat4 projI,proj; uniform vec2 res; // the position always belongs to the pixel whose depth was read, or slanted walls get stripes
      vec3 vp(vec2 u){ivec2 q=clamp(ivec2(u*res),ivec2(0),ivec2(res)-1);float l=lin(texelFetch(d,q,0).r);return vec3(((vec2(q)+.5)/res*2.-1.)*vec2(projI[0][0],projI[1][1])*l,-l);}
      void main(){ vec2 o0=(floor(gl_FragCoord.xy)*2.+.5)/res; float z0=texture2D(d,o0).r; if(z0>.99999){gl_FragColor=vec4(1.);return;} vec3 p=vp(o0); if(p.z<-75.){gl_FragColor=vec4(1.);return;} vec2 e=1./res; vec3 r1=vp(o0+vec2(e.x,0.))-p,r2=p-vp(o0-vec2(e.x,0.)),u1=vp(o0+vec2(0.,e.y))-p,u2=p-vp(o0-vec2(0.,e.y)); vec3 n=normalize(cross(abs(r1.z)<abs(r2.z)?r1:r2,abs(u1.z)<abs(u2.z)?u1:u2));
      float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831; float rad=-p.z<2.2?.10:.55,o=0.,wide=0.; for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,a=ig+float(i)*2.39996;float rr=rad*f/-p.z*proj[1][1]*.5;vec3 q=vp(o0+vec2(cos(a)*res.y/res.x,sin(a))*rr)-p;float l=length(q);o+=max(0.,dot(n,q)/max(l,1e-4)-.12)*smoothstep(rad*1.6,rad*.4,l);}
      ${q.fine ? 'if(-p.z>2.2)for(int i=0;i<10;i++){float f=(float(i)+.5)/10.,a=ig+float(i)*2.39996+1.2;vec3 q=vp(o0+vec2(cos(a)*res.y/res.x,sin(a))*(2.4*f/-p.z*proj[1][1]*.5))-p;float l=length(q);wide+=max(0.,dot(n,q)/max(l,1e-4)-.16)*smoothstep(3.6,.9,l);} // wide, soft shade under machines, trees and walls' : ''}
      gl_FragColor=vec4(vec3(mix(pow(clamp(1.-o/10.*1.9,0.,1.),1.4)*(1.-min(.55,wide/10.*1.3)),1.,smoothstep(35.,75.,-p.z))),1.);}`);
    this.cp = M({ c: { value: null }, d: { value: null }, o: { value: null }, nf: U.nf, res: U.res, aoOn: { value: q.ao ? 1 : 0 } }, LIN + `uniform sampler2D c,d,o; uniform vec2 res; uniform float aoOn; void main(){float z=texture2D(d,vU).r;vec3 col=texture2D(c,vU).rgb;if(aoOn>.5&&lin(z)<75.){float l=lin(z),s=0.,w=0.;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 u=vU+(vec2(x,y)-.5)*2./res;float k=1./(1.+abs(lin(texture2D(d,u).r)-l)*6./(.2+l*.05));s+=texture2D(o,u).r*k;w+=k;}col*=s/w;}gl_FragColor=vec4(col,1.);gl_FragDepth=z;}`, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    this.dn = M({ c: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } }, `uniform sampler2D c; uniform vec2 px; uniform float first; vec3 t(vec2 o){vec3 v=min(texture2D(c,vU+o*px).rgb,vec3(24.));return first>.5?v*smoothstep(1.1,3.,max(v.r,max(v.g,v.b))):v;} void main(){gl_FragColor=vec4((t(vec2(0.))*4.+t(vec2(-1,-1))+t(vec2(1,-1))+t(vec2(-1,1))+t(vec2(1,1)))/8.,1.);}`);
    this.up = M({ c: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D c; uniform vec2 px; void main(){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854;s+=texture2D(c,vU+vec2(cos(a),sin(a))*px*1.5).rgb;}gl_FragColor=vec4(s/8.,1.);}', { blending: THREE.AdditiveBlending, transparent: true });
    this.fin = M({ c: { value: null }, b: { value: null }, res: U.res, time: U.time, exposure: { value: 1 }, crisp: { value: 1 } }, `uniform sampler2D c,b; uniform vec2 res; uniform float time,exposure,crisp;
      vec3 aces(vec3 x){const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777),o=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);x=a*x;x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);return clamp(o*x,0.,1.);}
      void main(){vec2 e=1./res;vec3 m=texture2D(c,vU).rgb;if(crisp>.5){vec3 n=(texture2D(c,vU+vec2(e.x,0.)).rgb+texture2D(c,vU-vec2(e.x,0.)).rgb+texture2D(c,vU+vec2(0.,e.y)).rgb+texture2D(c,vU-vec2(0.,e.y)).rgb)*.25;m=max(vec3(0.),m+clamp((m-n)*.12,-.12*m-.01,.12*m+.01));}m+=texture2D(b,vU).rgb*.05;vec2 q=vU-.5;m*=1.-dot(q,q)*.55;m=aces(m*exposure*1.85);m=mix(vec3(dot(m,vec3(.2126,.7152,.0722))),m,1.01);m=mix(m*12.92,1.055*pow(max(m,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,m));if(crisp>.5)m+=(fract(sin(dot(gl_FragCoord.xy+time,vec2(12.9898,78.233)))*43758.5453)-.5)/160.;gl_FragColor=vec4(m,1.);}`);
    this.L = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.big = M({ c: { value: this.L.texture }, inp: { value: new THREE.Vector2() }, outp: { value: new THREE.Vector2() }, time: U.time }, FSR);
  }
  // Some graphics chips accept a smoothed HDR target with a readable depth and then leave it empty.
  // Draw one square, read colour and depth back, and use the first setting that really works.
  smooth(want, HF, dt) {
    const r = this.r, px = new Uint8Array(4), out = new THREE.WebGLRenderTarget(8, 8, { depthBuffer: false });
    const paint = new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.25,.5,1.,1.);}' });
    const look = new THREE.ShaderMaterial({ uniforms: { c: { value: null }, d: { value: null } }, vertexShader: VS, fragmentShader: 'varying vec2 vU;uniform sampler2D c,d;void main(){gl_FragColor=vec4(texture2D(c,vU).rg,texture2D(d,vU).r,1.);}', depthTest: false, depthWrite: false });
    const near = (a, b) => Math.abs(a - b) < 12, list = [...new Set([want || 0, 0])]; let use = 0;
    for (const n of list) {
      const t = new THREE.WebGLRenderTarget(8, 8, { ...HF, samples: n, depthTexture: dt() }); r.autoClear = true;
      this.pass(paint, t); look.uniforms.c.value = t.texture; look.uniforms.d.value = t.depthTexture; this.pass(look, out); r.readRenderTargetPixels(out, 4, 4, 1, 1, px); t.depthTexture.dispose(); t.dispose();
      const ok = near(px[0], 64) && near(px[1], 128) && near(px[2], 128); if (!ok) console.warn(`Render target check: ${n} samples gave ${px.join()}`); if (ok) { use = n; break; }
    }
    r.setRenderTarget(null); out.dispose(); paint.dispose(); look.dispose(); return this.samples = use;
  }
  // w, h: size the world is drawn at. W, H: size of the canvas. The picture is enlarged when the canvas is clearly bigger.
  size(w, h, W = w, H = h, plain = false) { w = Math.max(2, w >> 1 << 1); h = Math.max(2, h >> 1 << 1); this.grow = !plain && W > w * 1.04; this.fin.uniforms.crisp.value = this.grow ? 0 : 1; if (this.grow) this.L.setSize(w, h); this.big.uniforms.inp.value.set(w, h); this.big.uniforms.outp.value.set(W, H); this.w = w; this.h = h; this.A.setSize(w, h); this.B.setSize(w, h); this.O.setSize(w >> 1, h >> 1); this.bl.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1)))); U.res.value.set(w, h); }
  // Clearing first tells a phone's tile-based GPU not to load the old picture back from memory. load keeps it, for blending.
  pass(m, t, load = false) { this.r.autoClear = !load; this.fsq.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam, sun, still = false) {
    const r = this.r; U.proj.value.copy(cam.projectionMatrix); U.projI.value.copy(cam.projectionMatrixInverse); U.vMat.value.copy(cam.matrixWorldInverse); U.nf.value.set(cam.near, cam.far);
    r.autoClear = true; r.shadowMap.autoUpdate = !still || !sun.shadow.map; cam.layers.set(0); r.setRenderTarget(this.A); r.render(scene, cam);
    U.sunDepth.value=sun.shadow.map.texture;
    U.sunMatrix.value.copy(sun.shadow.matrix);
    r.shadowMap.autoUpdate = false;
    if (this.q.ao) { this.ao.uniforms.d.value = this.A.depthTexture; this.pass(this.ao, this.O); }
    const c = this.cp.uniforms; c.c.value = this.A.texture; c.d.value = this.A.depthTexture; c.o.value = this.O.texture; this.pass(this.cp, this.B);
    U.sceneTex.value = this.A.texture; U.depthTex.value = this.A.depthTexture; cam.layers.set(1); r.setRenderTarget(this.B); r.autoClear = false; scene.matrixWorldAutoUpdate = false; r.render(scene, cam); scene.matrixWorldAutoUpdate = true; cam.layers.set(0); const gl = r.getContext(); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    let src = this.B.texture, sw = this.w, sh = this.h; for (let i = 0; i < 5; i++) { this.dn.uniforms.c.value = src; this.dn.uniforms.px.value.set(1 / sw, 1 / sh); this.dn.uniforms.first.value = i ? 0 : 1; this.pass(this.dn, this.bl[i]); src = this.bl[i].texture; sw = this.bl[i].width; sh = this.bl[i].height; }
    for (let i = 4; i > 0; i--) { this.up.uniforms.c.value = this.bl[i].texture; this.up.uniforms.px.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.pass(this.up, this.bl[i - 1], true); }
    this.fin.uniforms.c.value = this.B.texture; this.fin.uniforms.b.value = this.bl[0].texture; this.pass(this.fin, this.grow ? this.L : null); if (this.grow) this.pass(this.big, null); r.shadowMap.autoUpdate = true;
  }
}
