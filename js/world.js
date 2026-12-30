// Everything that is drawn outdoors: ground, water, grass, clods, trees, sky.
import { lite, quick } from './lite.js';
import * as THREE from 'three';
import { wrapped } from './cull.js';
import { LANE, STOCK, N, DX, HALF, noise } from './terrain.js';
import { farGrid, waterGeo, FAR } from './far.js';
const SPAN = N * DX;
export const U = { // uniforms shared by every material
  time: { value: 0 }, T0: { value: null }, T1: { value: null }, T2: { value: null }, tD: { value: null }, tN: { value: null }, tW: { value: null }, tSky: { value: null }, 
  sunDepth: {value:null}, sunMatrix: {value:new THREE.Matrix4()},
  sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(3.6, 3.25, 2.75) }, amb: { value: new THREE.Color(.55, .66, .8) }, fogCol: { value: new THREE.Color(.62, .72, .83) }, fogD: { value: .0032 },
  sceneTex: { value: null }, depthTex: { value: null }, res: { value: new THREE.Vector2() }, proj: { value: new THREE.Matrix4() }, projI: { value: new THREE.Matrix4() }, vMat: { value: new THREE.Matrix4() }, nf: { value: new THREE.Vector2(.08, 900) },
  focus: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, F0: { value: null }, F1: { value: null }, F2: { value: null }, org: { value: new THREE.Vector2() }, rain: { value: 0 }, wetG: { value: 0 }, tS1: { value: null }, tS2: { value: null }, tS3: { value: null }, skyW: { value: new THREE.Vector4(1, 0, 0, 0) }, skyO: { value: new THREE.Vector4() }, lampP: { value: new THREE.Vector4() }, lampD: { value: new THREE.Vector3(1, 0, 0) }, plotR: { value: new THREE.Vector4() }, plotY: { value: 0 }, glow: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0)) }, grade: { value: 0 }, ssr: { value: 1 },
};
export const COMMON = /* glsl */`
uniform float time; uniform sampler2D T0, T1, T2; uniform vec3 sunDir, sunCol, amb, fogCol; uniform float fogD; uniform vec2 org; uniform highp sampler2D F0; uniform vec4 lampP; uniform vec3 lampD;
const float SPAN=${SPAN.toFixed(4)}, HALF=${HALF.toFixed(4)}, DX=${DX.toFixed(4)}; const int GN=${N};
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
vec4 bil(sampler2D t, vec2 w){ vec2 g=clamp((w-org+HALF)/DX-.5,vec2(0.),vec2(float(GN)-1.001)); ivec2 i=ivec2(g); vec2 f=g-vec2(i);
 return mix(mix(texelFetch(t,i,0),texelFetch(t,i+ivec2(1,0),0),f.x),mix(texelFetch(t,i+ivec2(0,1),0),texelFetch(t,i+ivec2(1,1),0),f.x),f.y);}
float fh(vec2 w){ vec2 g=clamp(w+559.5,vec2(0.),vec2(1118.99)); ivec2 i=ivec2(g); vec2 f=g-vec2(i); return mix(mix(texelFetch(F0,i,0).r,texelFetch(F0,i+ivec2(1,0),0).r,f.x),mix(texelFetch(F0,i+ivec2(0,1),0).r,texelFetch(F0,i+ivec2(1,1),0).r,f.x),f.y); }
bool inWin(vec2 w,float m){ vec2 d=abs(w-org); return max(d.x,d.y)<HALF-m; }
vec3 lamp(vec3 p){ if(lampP.w<.01)return vec3(0.); vec3 d=p-lampP.xyz; float l=length(d); return vec3(1.,.9,.72)*lampP.w*smoothstep(.72,.93,dot(d/l,lampD))*min(1.,46./(l*l+6.)); }
vec3 fogIt(vec3 c,float d){return mix(fogCol,c,exp(-pow(d*fogD,1.35)));}
`;
const GROUND = /* glsl */`
uniform highp sampler2DArray tD, tN; uniform float grade;
struct G{vec3 col;vec3 off;float rough;float ao;};
// Every layer is read only where it shows. Reads inside branches need their gradients handed in.
void lay(vec2 uv,vec2 dx,vec2 dy,float l,out vec3 c,out vec3 n){c=textureGrad(tD,vec3(uv,l),dx,dy).rgb;n=textureGrad(tN,vec3(uv,l),dx,dy).rgb;n.xy=n.xy*2.-1.;}
void lay2(vec2 uv,vec2 dx,vec2 dy,float l,float k,out vec3 c,out vec3 n){vec3 c2,n2;c=vec3(0.);n=vec3(0.,0.,1.);if(k<.995)lay(uv,dx,dy,l,c,n);if(k>.005){lay(vec2(uv.y,-uv.x)*.37+.31,vec2(dx.y,-dx.x)*.37,vec2(dy.y,-dy.x)*.37,l,c2,n2);c=mix(c,c2,k);n=mix(n,vec3(-n2.y,n2.x,n2.z),k);}}
G ground(vec3 p,vec3 N,float loose,float dist,float wet,float comp){
  G g; float big=vn(p.xz*.13),med=vn(p.xz*.7+9.),k=smoothstep(.40,.60,vn(p.xz*.31+3.)); vec3 c0=vec3(0.),n0=vec3(0.,0.,1.),c1=c0,n1=n0,c2=c0,n2=n0,px=dFdx(p),py=dFdy(p);
  float steep=smoothstep(.80,.62,N.y+med*.08-.04), turf=clamp((1.-dist)*(1.-steep),0.,1.)+(med-.5)*.3, gr=0.;
  if(turf>0.){ lay2(p.xz/5.5,px.xz/5.5,py.xz/5.5,0.,k,c0,n0); gr=smoothstep(.25,.75,turf+(n0.z-.5)*.5); }
  bool soil=gr<.995;
  if(soil&&loose<.28)lay2(p.xz/2.6,px.xz/2.6,py.xz/2.6,1.,k*.6,c1,n1);
  if(soil&&loose>-.04)lay2(p.xz/1.9,px.xz/1.9,py.xz/1.9,2.,k*.6,c2,n2);
  float lum=dot(c0,vec3(.3,.6,.1)); c0=mix(c0,vec3(lum)*vec3(.80,1.18,.36),.72)*mix(.85,1.25,big); 
  float clay=vn(p.xz*.24+med*.42);
  c1*=mix(vec3(.62,.61,.59),vec3(1.14,1.05,.96),smoothstep(.21,.76,clay));
  c1*=mix(vec3(.80,.72,.62),vec3(1.0,.88,.74),big); c2*=vec3(1.18,1.0,.86);
  float ls=smoothstep(.02,.22,loose+(n2.z-.5)*.12);
  vec3 c=mix(c1,c2,ls),n=mix(n1,n2,ls);
  c=mix(c,c*vec3(.72,.70,.68),comp*.75); n.xy*=mix(1.,.55,comp);
  vec3 off=vec3(n.x,0.,-n.y)*1.05;
  if(soil&&steep>.01){ vec3 a=abs(N); a=pow(a,vec3(4.)); a/=a.x+a.z+1e-4; vec3 cx,nx,cz,nz; lay(vec2(p.z,-p.y)/3.2,vec2(px.z,-px.y)/3.2,vec2(py.z,-py.y)/3.2,3.,cx,nx); lay(vec2(p.x,-p.y)/3.2,vec2(px.x,-px.y)/3.2,vec2(py.x,-py.y)/3.2,3.,cz,nz);
    vec3 cs=(cx*a.x+cz*a.z)*mix(vec3(.62,.58,.55),vec3(.95,.86,.78),med)*mix(.75,1.12,smoothstep(-.3,.6,sin(p.y*9.+big*14.+med*3.))); vec3 os=vec3(nz.x*a.z,nx.y*a.x+nz.y*a.z,nx.x*a.x)*1.5;
    float s2=steep*(1.-ls*.75); c=mix(c,cs,s2); off=mix(off,os,s2); n.z=mix(n.z,nx.z*a.x+nz.z*a.z,s2);}
  c=mix(c,c0,gr); off=mix(off,vec3(n0.x,0.,-n0.y)*.8,gr); n.z=mix(n.z,n0.z,gr);
  float w=clamp(wet*1.3+(med-.5)*.5*wet,0.,1.); g.col=c*mix(1.,.46,w*(1.-gr*.5)); g.rough=mix(.95,mix(.42,.75,n.z),w); g.off=off*mix(1.,.8,w); g.ao=mix(.55,1.08,smoothstep(.1,.75,n.z)); 
  return g; }
uniform sampler2D F1,F2; uniform float wetG; uniform vec4 glow[6];
void extras(vec3 p,vec3 N,float tar,inout G g){
  vec4 r=texture(F1,(p.xz+560.)/1120.); float d=r.r*6.,s=(r.g*255.-128.)*.01575,fw=max(fwidth(d),.004);
  if(r.a>.2&&g.rough>.0){float f=smoothstep(.2,.45,r.a)*(1.-tar);float row=sin(p.x*7.85);g.off.x+=cos(p.x*7.85)*.34*f;g.col*=1.+.16*row*f;}
  float m=tar*(1.-smoothstep(3.12-fw,3.3+fw,d+(vn(p.xz*2.7)-.5)*.3));
  if(m>.005){ float ag=vn(p.xz*31.)*.6+vn(p.xz*73.)*.4,old=vn(p.xz*.33+4.); vec3 a=mix(vec3(.048,.049,.052),vec3(.098,.094,.088),old)*(.72+.56*ag); float cr=smoothstep(.055,.0,abs(vn(p.xz*.9)-.5))*step(.62,vn(p.xz*.21+8.)); a*=1.-.55*cr;
    float wearIn=smoothstep(.5,.0,abs(abs(s)-1.5))*0.; float line=max((1.-smoothstep(.055,.075+fw*1.4,abs(s)))*step(d,1.2)*step(.5,r.b),1.-smoothstep(.05,.07+fw*1.4,abs(d-2.78))); line*=smoothstep(.28,.5,vn(p.xz*5.)+.18)*.85; a=mix(a,vec3(.60,.58,.52),line); a=mix(a,vec3(.17,.12,.075),.55*smoothstep(2.3,3.2,d+vn(p.xz*.7)*.9));
    g.col=mix(g.col,a,m); g.off=mix(g.off,vec3(vn(p.xz*46.)-.5,0.,vn(p.zx*46.)-.5)*.34,m); g.rough=mix(g.rough,.86,m); g.ao=mix(g.ao,1.,m); }
  if(wetG>.01){ float q=smoothstep(.55,.8,vn(p.xz*.55+2.)*.65+vn(p.xz*1.9)*.35+wetG*.25-(1.-N.y)*6.)*wetG; g.col*=mix(1.,.62,wetG*.8); g.rough=mix(mix(g.rough,.55,wetG*.7),.07,q); g.off*=1.-q; g.col*=1.-q*.35; }
  for(int i=0;i<6;i++) if(glow[i].w>.01){ vec3 q=glow[i].xyz-p; float l=dot(q,q); g.col+=g.col*vec3(1.,.72,.38)*glow[i].w*4.5/(1.+l*.09); }
}
`;
const VDISP = /* glsl */`
ivec2 gi=ivec2(uv*float(GN)); vec4 s0=texelFetch(T0,gi,0); ivec2 mx=ivec2(GN-1);
float hl=texelFetch(T0,max(gi-ivec2(1,0),ivec2(0)),0).r,hr=texelFetch(T0,min(gi+ivec2(1,0),mx),0).r,hd=texelFetch(T0,max(gi-ivec2(0,1),ivec2(0)),0).r,hu=texelFetch(T0,min(gi+ivec2(0,1),mx),0).r;
float rgh=smoothstep(.02,.3,s0.b); float rim=float(gi.x==0||gi.y==0||gi.x==GN-1||gi.y==GN-1); vec3 pp=vec3(position.x+org.x,s0.r+(h21(vec2(gi))-.5)*.05*rgh-rim,position.z+org.y);`;

function gridGeo() {
  const g = new THREE.BufferGeometry(), p = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), ix = new Uint32Array((N - 1) * (N - 1) * 6);
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) { p[k * 3] = -HALF + (i + .5) * DX; p[k * 3 + 2] = -HALF + (j + .5) * DX; uv[k * 2] = (i + .5) / N; uv[k * 2 + 1] = (j + .5) / N; }
  for (let j = 0, q = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i; if ((i + j) & 1) ix.set([a, a + N, a + 1, a + 1, a + N, a + N + 1], q); else ix.set([a, a + N, a + N + 1, a, a + N + 1, a + 1], q); q += 6; }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * N * 3).fill(0), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}
export function patch(mat, key, vsHead, vsNormal, vsPos, fsHead, fsColor, fsRough, fsNormal) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON + vsHead).replace('#include <beginnormal_vertex>', vsNormal || '#include <beginnormal_vertex>').replace('#include <begin_vertex>', vsPos || '#include <begin_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + quick(COMMON) + fsHead);
    if (fsColor) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', fsColor);
    if (fsRough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', fsRough);
    if (fsNormal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', fsNormal);
  };
  mat.customProgramCacheKey = () => key; return mat;
}
const depthMat = (vsHead, vsPos) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + COMMON + vsHead).replace('#include <begin_vertex>', vsPos); }; m.customProgramCacheKey = () => vsPos + vsHead; return m; };

export async function loadTextures(load) {
  const img = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => { load(); ok(i); }; i.onerror = () => no(new Error('image ' + u)); i.src = u; });
  const L = 5, S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S; const cx = cv.getContext('2d', { willReadFrequently: true });
  const arr = async (suf, srgb) => { const im = await Promise.all([...Array(L).keys()].map(i => img(`assets/t${i}_${suf}.jpg`))), d = new Uint8Array(S * S * 4 * L);
    im.forEach((m, i) => { cx.drawImage(m, 0, 0, S, S); d.set(cx.getImageData(0, 0, S, S).data, i * S * S * 4); });
    const t = new THREE.DataArrayTexture(d, S, S, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = lite.on ? 2 : 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  [U.tD.value, U.tN.value] = await Promise.all([arr('d', true), arr('n', false)]);
  const tex = async (u, srgb) => { const t = new THREE.Texture(await img(u)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; return t; };
  const [sky, s1, s2, s3, tc, tn, cd, cn] = await Promise.all([tex('assets/sky.jpg', true), tex('assets/world/sky-golden-hour.jpg', true), tex('assets/world/sky-moonlit-night.jpg', true), tex('assets/world/sky-overcast.jpg', true), tex('assets/trees_col.webp', true), tex('assets/trees_nor.webp'), tex('assets/t5_d.jpg', true), tex('assets/t5_n.jpg')]);
  for (const t of [sky, s1, s2, s3]) t.wrapS = THREE.RepeatWrapping; U.tSky.value = sky; U.tS1.value = s1; U.tS2.value = s2; U.tS3.value = s3; U.tW.value = waterTex(); return { tc, tn, cd, cn };
}
function waterTex() { // R bubbles, G soft noise, BA ripple slope; tileable
  const S = 512, d = new Uint8Array(S * S * 4), h = new Float32Array(S * S), r = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const waves = []; for (let n = 0; n < 46; n++) { const m = 3 + Math.floor(r() * r() * 26), a = r() * 6.283; waves.push([Math.round(Math.cos(a) * m), Math.round(Math.sin(a) * m), r() * 6.283, 1 / Math.pow(m, 1.15)]); }
  const cs = []; for (const [n, w] of [[9, .5], [20, .32], [44, .2]]) { const p = []; for (let i = 0; i < n * n; i++) p.push([r(), r()]); cs.push([n, w, p]); }
  const tau = 2 * Math.PI / S;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let s = 0; for (const [a, b, p, w] of waves) s += Math.sin((a * x + b * y) * tau + p) * w; h[y * S + x] = s;
    let f = 0; for (const [n, w, p] of cs) { const u = x / S * n, v = y / S * n, iu = u | 0, iv = v | 0; let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = p[((iv + j + n) % n) * n + (iu + i + n) % n], e = Math.hypot(iu + i + q[0] - u, iv + j + q[1] - v); if (e < a) { b = a; a = e; } else if (e < b) b = e; } f += w * Math.max(0, 1 - (b - a) * 2.6); }
    d[(y * S + x) * 4] = Math.min(255, f * 255);
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const k = (y * S + x) * 4, gx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], gy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]; d[k + 1] = Math.max(0, Math.min(255, 128 + h[y * S + x] * 60)); d[k + 2] = Math.max(0, Math.min(255, 128 + gx * 400)); d[k + 3] = Math.max(0, Math.min(255, 128 + gy * 400)); }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function dataTextures() { const f = (a, t) => { const x = new THREE.DataTexture(a, N, N, THREE.RGBAFormat, t); if (t === THREE.UnsignedByteType) x.minFilter = x.magFilter = THREE.LinearFilter; x.needsUpdate = true; return x; }; U.T0.value = f(new Float32Array(N * N * 4), THREE.FloatType); U.T1.value = f(new Float32Array(N * N * 4), THREE.FloatType); U.T2.value = f(new Uint8Array(N * N * 4), THREE.UnsignedByteType); }

// The window's grid cut into 8 x 8 tiles that share one set of points.
function tileGeo(geo) {
  const M = Math.round(Math.sqrt(geo.attributes.position.count)), P = geo.attributes.position, out = [], C = 8, at = k => Math.round(k * (M - 1) / C);
  for (let b = 0; b < C; b++) for (let a = 0; a < C; a++) { const i0 = at(a), i1 = at(a + 1), j0 = at(b), j1 = at(b + 1), ix = new Uint32Array((i1 - i0) * (j1 - j0) * 6); let o = 0; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) { const k = j * M + i; ix[o++] = k; ix[o++] = k + M; ix[o++] = k + 1; ix[o++] = k + 1; ix[o++] = k + M; ix[o++] = k + M + 1; }
    const g = new THREE.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(new THREE.BufferAttribute(ix, 1)); const p = j0 * M + i0, q = j1 * M + i1, x = (P.getX(p) + P.getX(q)) / 2, z = (P.getZ(p) + P.getZ(q)) / 2; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, 0, z), 32); const f = v => Math.min(N - 1, Math.round(v * N / (M - 1))); out.push({ g, x, z, i: f(i0), i1: f(i1), j: f(j0), j1: f(j1) }); }
  return out;
}
export function buildWorld(scene, tx, q) {
  const geo = gridGeo(), W = {};
  /* ground inside the simulation */
  const vH = 'varying vec3 vP; varying vec3 vNw; varying vec4 vS; varying vec2 vUv2;', gm = patch(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .75 }), 'ground', vH,
    VDISP + 'vec3 objectNormal=normalize(vec3(hl-hr,2.*DX,hd-hu));', 'vec3 transformed=pp; vP=pp; vNw=objectNormal; vS=s0; vUv2=uv;',
    vH + GROUND + 'uniform sampler2D trails,tW; uniform vec4 plotR; uniform float plotY; G gg;',
    `{vec4 t2=texture2D(T2,vUv2); vec3 nn=normalize(vNw); float tar=smoothstep(.78,.92,t2.b)*(1.-smoothstep(.01,.05,vS.b)); gg=ground(vP,nn,vS.b,t2.g,t2.r,t2.b); extras(vP,nn,tar,gg); vec3 c=gg.col;
      vec2 uvTrack=vP.xz/SPAN;
      vec2 mark=texture2D(trails,uvTrack).rg;
      float contact=1.-smoothstep(.09,.23,abs(mark.g*12.75-6.-vS.r));
      float press=mark.r*contact;
      vec2 texel=1./vec2(textureSize(trails,0));
      vec2 slope=vec2(texture2D(trails,uvTrack+vec2(texel.x,0.)).r-texture2D(trails,uvTrack-vec2(texel.x,0.)).r,
                      texture2D(trails,uvTrack+vec2(0.,texel.y)).r-texture2D(trails,uvTrack-vec2(0.,texel.y)).r);
      gg.off.xz+=slope*.48*contact;
      gg.rough=mix(gg.rough,.52,press);
      c*=1.-press*.53;
      float dp=vS.g-vP.y; if(vS.a>.01&&dp>.01){float ca=pow(texture2D(tW,vP.xz*.16+vec2(time*.03,time*.021)).g*texture2D(tW,vP.xz*.19-vec2(time*.027,-time*.018)).g*3.2,3.);c*=.80+ca*.45*smoothstep(0.,.3,dp)*exp(-dp*.5);}
      if(grade>1.5&&grade<2.5&&vP.x>${LANE.x0.toFixed(1)}&&vP.x<${LANE.x1.toFixed(1)}&&vP.z>${LANE.z0.toFixed(1)}&&vP.z<${LANE.z1.toFixed(1)}){float q=texture(T2,(vP.xz-org+HALF)/SPAN).b;vec3 t=q>${(LANE.done-.02).toFixed(2)}?vec3(.05,.6,.12):mix(vec3(.8,.12,.03),vec3(.85,.6,.05),q);c=mix(c,t,.28);}
      if(grade>2.5){float r=length(vP.xz-vec2(${STOCK.x.toFixed(1)},${STOCK.z.toFixed(1)}));if(r<${STOCK.r.toFixed(1)})c=mix(c,vec3(.9,.45,.04),r>${(STOCK.r-.25).toFixed(2)}?.7:.16);}
      if(grade>.5&&grade<1.5&&vP.x>plotR.x&&vP.x<plotR.y&&vP.z>plotR.z&&vP.z<plotR.w){float e=vP.y-plotY;vec3 t=abs(e)<.16?vec3(.05,.6,.12):e>0.?vec3(.8,.12,.03):vec3(.05,.25,.9);vec2 gl=abs(fract(vP.xz)-.5);c=mix(c,t,.30+.35*step(.47,max(gl.x,gl.y)));}
      diffuseColor.rgb=c*gg.ao;}`, 'float roughnessFactor=gg.rough;', 'normal=normalize((viewMatrix*vec4(normalize(normalize(vNw)+gg.off),0.)).xyz);');
  const depth = depthMat('', VDISP + 'vec3 transformed=pp;'), tiles = W.tiles = tileGeo(geo);
  for (const t of tiles) { const o = new THREE.Mesh(t.g, gm); o.renderOrder = 3; /* the costly ground is drawn after what stands on it */ o.receiveShadow = o.castShadow = true; o.customDepthMaterial = depth; scene.add(o); }
  // Tiles are culled against the view, so they have to follow the window; water is drawn only where there is some.
  W.shift = (x, z) => { for (const t of tiles) { t.g.boundingSphere.center.set(t.x + x, 0, t.z + z); t.g.boundingSphere.radius = 32; } };
  W.wet = T0 => { for (const t of tiles) { { let a = 1e9, b = -1e9; for (let j = t.j; j <= t.j1; j += 3) for (let i = t.i; i <= t.i1; i += 3) { const k = (j * N + i) * 4, h = T0[k]; a = Math.min(a, h); b = Math.max(b, h, T0[k + 1]); } const s = t.g.boundingSphere; s.center.y = (a + b) / 2; s.radius = Math.hypot(10.2, (b - a) / 2 + 1.5); } let w = false; for (let j = t.j; j <= t.j1 && !w; j += 3) for (let i = t.i; i <= t.i1; i += 3) if (T0[(j * N + i) * 4 + 3] > .004) { w = true; break; } if (t.water) t.water.visible = w; } };

  /* far terrain */
  { const h = 'varying vec3 vP;', head = 'attribute float skirt;' + h, m = patch(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .75, side: THREE.DoubleSide }), 'far2', head, null,
      'vec2 wt=position.xz+org,w0=clamp(wt,vec2(-559.),vec2(559.)); float hh=inWin(w0,-.2)?bil(T0,w0).r:fh(w0),be=distance(wt,w0); if(be>0.)hh=hh*(1.+be*.0012)+smoothstep(0.,260.,be)*(vn(wt*.006)*70.+vn(wt*.02)*16.-12.); vec3 transformed=vec3(position.x,hh-skirt*1.2,position.z); vP=vec3(wt.x,hh,wt.y);', h + GROUND + 'G gg; vec3 fN;',
      '{vec4 f2=texture(F2,(vP.xz+560.)/1120.); vec2 s=f2.rg*2.-1.; fN=normalize(vec3(s.x,sqrt(max(.05,1.-dot(s,s))),s.y)); gg=ground(vP,fN,0.,f2.b,wetG*.6,0.); extras(vP,fN,1.,gg); diffuseColor.rgb=gg.col*gg.ao;}', 'float roughnessFactor=gg.rough;', 'normal=normalize((viewMatrix*vec4(normalize(fN+gg.off),0.)).xyz);');
    W.far = new THREE.Group(); for (const g of farGrid()) { const o = new THREE.Mesh(g, m); o.renderOrder = 4; o.receiveShadow = true; W.far.add(o); } scene.add(W.far); }

  /* grass tufts, wrapped around the camera */
  { const cnt = q.grass, p = [], nb = 6, seg = 3, ix = [], side = []; for (let b = 0; b < nb; b++) { const a = b / nb * 6.28 + b, ox = Math.cos(a * 2.3) * .09, oz = Math.sin(a * 1.7) * .09, le = .35 + .5 * ((b * 37 % 10) / 10), ht = .6 + .4 * ((b * 53 % 10) / 10); const o0 = p.length / 3; for (let s = 0; s <= seg; s++) { const t = s / seg, w = .0125 * (1 - t * .92); for (const e of s === seg ? [0] : [-1, 1]) { p.push(ox + Math.cos(a) * le * t * t * .35 + Math.sin(a) * w * e, ht * t * (1 - .18 * t), oz + Math.sin(a) * le * t * t * .35 - Math.cos(a) * w * e); side.push(t); } } for (let s = 0; s < seg - 1; s++) { const k = o0 + s * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } ix.push(o0 + seg * 2 - 2, o0 + seg * 2 - 1, o0 + seg * 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tt', new THREE.Float32BufferAttribute(side, 1)); g.setIndex(ix);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: U, vertexShader: COMMON + `attribute vec4 rnd; attribute float tt; uniform vec3 eye; uniform sampler2D F2; varying vec3 vC; varying float vDist;
      void main(){ const float R=${(q.lawn || 56).toFixed(1)}; vec2 c=eye.xz; vec2 w=c+(fract(rnd.xy-c/R)-.5)*R; float dc=distance(w,c); float h,ds,dep=0.; 
        if(inWin(w,.3)){vec4 a=bil(T0,w);h=a.r;vec4 b=texture(T2,(w-org+HALF)/SPAN);ds=max(b.g,smoothstep(0.,.05,a.b));dep=a.a;}else{h=fh(w);ds=textureLod(F2,(w+560.)/1120.,0.).b;}
        float patchy=vn(w*.35)*.7+vn(w*1.3)*.4; float s=(1.-smoothstep(.25,.6,ds))*smoothstep(R*.5,R*.36,dc)*step(dep,.05)*(.24+.55*patchy*rnd.z)*smoothstep(.18,.4,patchy);
        float a=rnd.w*6.283; vec3 p=position; p.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*p.xz*(1.2+rnd.z*.8); float wd=sin(time*1.7+w.x*.45+w.y*.3)*.5+sin(time*3.1+w.x*1.3)*.22; p.x+=wd*tt*tt*.16; p.z+=wd*tt*tt*.07;
        if(s<.02) p*=0.; vec4 wp=vec4(w.x+p.x*s*1.6,h+p.y*s-.02,w.y+p.z*s*1.6,1.);
        vec3 base=mix(vec3(.030,.052,.010),vec3(.075,.085,.018),rnd.z),tip=mix(vec3(.13,.20,.035),vec3(.27,.26,.075),rnd.w*rnd.w*.8+.25*vn(w*.2)); vC=mix(base,tip,tt); vec3 V=normalize(cameraPosition-wp.xyz);
        float tr=pow(max(0.,dot(-V,sunDir)),3.)*.9; vC=vC*(sunCol*(.30+.32*tt+tr*tt)+amb*(.28+.45*tt)+lamp(wp.xyz)*(.3+.5*tt)); vec4 mv=viewMatrix*wp; vDist=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: COMMON + 'varying vec3 vC; varying float vDist; void main(){gl_FragColor=vec4(fogIt(vC,vDist),1.);}' }); W.grass = wrapped(q.lawn || 56, 6, cnt, g, g => { const o = new THREE.Mesh(g, m); scene.add(o); return o; }); }

  /* loose clods around the bucket */
  const rock = W.rock = clodGeo(0, 3); { const cnt = q.clods, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', rock.attributes.position); g.setAttribute('normal', rock.attributes.normal); g.index = rock.index;
    const vh = `attribute vec4 rnd; uniform vec3 focus; varying vec3 vCc; mat3 rotq(vec3 a){vec3 c=cos(a),s=sin(a);return mat3(c.z,s.z,0,-s.z,c.z,0,0,0,1)*mat3(c.y,0,-s.y,0,1,0,s.y,0,c.y)*mat3(1,0,0,0,c.x,s.x,0,-s.x,c.x);}
      vec3 place(vec3 q,out vec3 col,out mat3 M){const float R=24.;vec2 w=focus.xz+(fract(rnd.xy-focus.xz/R)-.5)*R;vec4 a=bil(T0,w);vec4 b=texture(T2,(w-org+HALF)/SPAN);float k=(inWin(w,.3)?1.:0.)*smoothstep(.02,.28,a.b)*(1.-b.b*.8)*smoothstep(R*.5,R*.4,distance(w,focus.xz));float sz=(.016+.062*pow(rnd.z,5.)+.024*rnd.w)*k; if(k<.05)sz=0.;M=rotq(rnd.xyz*40.);col=mix(vec3(.21,.135,.082),vec3(.10,.060,.036),rnd.w)*mix(1.,.5,b.r);return vec3(w.x,a.r+sz*.25,w.y)+M*q*sz;}`;
    const m = patch(new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .7 }), 'clod', vh, 'mat3 M3;vec3 cc;vec3 p3=place(position,cc,M3);vCc=cc;vec3 objectNormal=M3*normal;', 'vec3 transformed=p3;', 'varying vec3 vCc;', 'diffuseColor.rgb=vCc;');
    const depth = depthMat(vh, 'mat3 M3;vec3 cc;vec3 transformed=place(position,cc,M3);'); W.clods = wrapped(24, 4, cnt, g, g => { const o = new THREE.Mesh(g, m); o.receiveShadow = o.castShadow = true; o.customDepthMaterial = depth; scene.add(o); return o; }); }

  /* trees: thousands exist; the closest are full 3D models, the rest are pictures of the same models (tools/bake_trees.mjs) */
  { const src = FAR.trees, all = src.length / 5, step = q.trees / 11000, L = []; for (let i = 0, a = 0; i < all; i++) { a += step; if (a < 1) continue; a--; const o = i * 5, x = src[o] / 50, z = src[o + 1] / 50, s = src[o + 2] / 1000; L.push({ x, z, y: FAR.h(x, z) - (s < .4 ? .3 : .15), s, t: src[o + 3], r: src[o + 4] / 100, fall: 0, dir: 0, dead: false }); }
    const SIZE = [[6.472, -0.3, 20.629], [5.552, -0.04, 11.141], [10.225, -0.221, 22.344], [6.7, -0.2, 7.616]];
    const cap = q.treesNear, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); const A = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); g.setAttribute('tp', A); g.setAttribute('tq', B); g.instanceCount = 0;
    const cells = new Map(); for (const t of L) { const k = Math.floor(t.x / 8) * 4096 + Math.floor(t.z / 8); (cells.get(k) || cells.set(k, []).get(k)).push(t); }
    W.trees = { list: L, cells, near(x, z, f) { const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of cells.get((i + a) * 4096 + j + b) || []) if (!t.dead) f(t); },
      solid: [], // per kind: 3D levels as { range, meshes } nearest first, filled in by places.js
      refresh(cx, cz) {
        const R = q.treeRange, l = [], S = W.trees.solid, near = W.trees.close = []; for (const t of L) { if (t.dead) continue; const d = (t.x - cx) ** 2 + (t.z - cz) ** 2; if (d >= R * R) continue; const m = S[t.t]?.find(e => d < e.range * e.range); if (m) near.push([d, t, m]); else l.push([d, t]); }
        near.sort((a, b) => a[0] - b[0]); if (l.length > cap) { l.sort((a, b) => a[0] - b[0]); l.length = cap; } W.trees.shown = l.map(e => e[1]); W.trees.write(); g.instanceCount = l.length; },
      write() {
        W.trees.shown.forEach((t, i) => { A.array.set([t.x, t.y, t.z, t.s], i * 4); B.array.set([t.t, t.r, t.fall, t.dir], i * 4); }); A.needsUpdate = B.needsUpdate = true;
        for (const k of W.trees.solid) for (const e of k || []) e.n = 0; for (const [, t, e] of W.trees.close || []) { if (e.n >= e.cap) continue; mt.makeRotationY(t.r); if (t.fall) mt.premultiply(mf.makeRotationAxis(ax.set(Math.sin(t.dir), 0, -Math.cos(t.dir)), t.fall)); mt.scale(ax.setScalar(t.s)).setPosition(t.x, t.y, t.z); e.flock.put(e.n, mt, null); e.n++; }
        for (const k of W.trees.solid) for (const e of k || []) e.flock.done(e.n);
      } };
    const mt = new THREE.Matrix4(), mf = new THREE.Matrix4(), ax = new THREE.Vector3();
    const vs = COMMON + `attribute vec4 tp; attribute vec4 tq; uniform vec3 dim[4]; varying vec2 vU; varying vec3 vR,vF; varying float vDist,vT,vH,vKind; varying vec3 vW; void main(){ vec3 d=cameraPosition-tp.xyz; d.y=0.; d=normalize(d); vF=d; vR=vec3(d.z,0.,-d.x); float az=atan(d.x,d.z)-tq.y; float k=mod(floor(az/.785398+.5)+16.,8.);
      vec3 up=vec3(cos(tq.w)*sin(tq.z),cos(tq.z),sin(tq.w)*sin(tq.z)); vec3 q=dim[int(tq.x+.5)]; vec3 w=tp.xyz+(vR*position.x*2.*q.x+up*mix(q.y,q.z,position.y+.5))*tp.w; w.x+=sin(time*.9+tp.x)*.06*(position.y+.5); vH=position.y+.5; vKind=tq.x; vU=vec2((k+uv.x*.98+.01)/8.,1.-(tq.x+1.-uv.y)/4.); vT=fract(tq.y*7.3); vW=w; vec4 mv=viewMatrix*vec4(w,1.); vDist=-mv.z; gl_Position=projectionMatrix*mv; }`;
    const uu = { ...U, dim: { value: SIZE.map(a => new THREE.Vector3(...a)) }, tc: { value: tx.tc }, tn: { value: tx.tn } };
    const m = new THREE.ShaderMaterial({ uniforms: uu, side: THREE.DoubleSide, vertexShader: vs, alphaToCoverage: true, fragmentShader: COMMON + `uniform sampler2D tc,tn; varying vec2 vU; varying vec3 vR,vF; varying float vDist,vT,vH,vKind; varying vec3 vW; void main(){ vec4 c=texture2D(tc,vU); float a=clamp((c.a-.38)/max(fwidth(c.a),.0001)+.5,0.,1.); if(a<.05)discard; vec3 col=c.rgb*mix(vec3(.82,.88,.78),vec3(1.14,1.08,1.),vT); if(vKind>2.5&&col.g>.12)col*=vec3(.50,.66,.42); vec3 n=texture2D(tn,vU).xyz*2.-1.; vec3 N=normalize(vR*n.x+vec3(0,1,0)*n.y+vF*max(n.z,.15));
      float lx=fract(vU.x*8.)*2.-1.; N=normalize(mix(N,normalize(vR*lx+vec3(0.,.35+vH*.6,0.)+vF*.45),.6)); float df=max(0.,dot(N,sunDir))*.75+.22*max(0.,dot(N,sunDir)*.5+.5)+pow(max(0.,dot(-vF,sunDir)),2.)*.25; gl_FragColor=vec4(fogIt(col*mix(vec3(.60,.72,.50),vec3(.80,.80,.62),vT)*mix(.5,1.,smoothstep(.02,.8,vH))*(sunCol*df*.92+amb*(.45+.45*N.y)+lamp(vW)*1.6),vDist),a); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.castShadow = false; o.customDepthMaterial = new THREE.ShaderMaterial({ uniforms: uu, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: '#include <packing>\nuniform sampler2D tc; varying vec2 vU; void main(){if(texture2D(tc,vU).a<.4)discard;gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}' }); scene.add(o); }

  /* sky */
  { const m = new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false, vertexShader: 'varying vec3 vD; void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}', fragmentShader: COMMON + SKYF + 'varying vec3 vD; void main(){vec3 d=normalize(vD);gl_FragColor=vec4(skyc(d,0.)+sunCol*smoothstep(.99988,.99995,dot(d,sunDir))*12.*skyW.x,1.);}' });
    const o = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o); }

  /* water */
  { const mk = far => new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide, transparent: true, depthWrite: true, vertexShader: COMMON + (far ? `attribute vec2 vel; varying vec3 vP,vN; varying float vVz,vDep; varying vec2 vUv2; void main(){vP=position;vN=vec3(0.,1.,0.);vUv2=vel;vDep=1.;vec4 mv=viewMatrix*vec4(vP,1.);vVz=-mv.z;gl_Position=projectionMatrix*mv;}` : `varying vec3 vP; varying vec3 vN; varying float vVz,vDep; varying vec2 vUv2; void main(){ ivec2 g=ivec2(uv*float(GN)); vec4 s=texelFetch(T0,g,0); vP=vec3(position.x+org.x,s.g,position.z+org.y); ivec2 mx=ivec2(GN-1);
      vec4 l=texelFetch(T0,max(g-ivec2(1,0),ivec2(0)),0),r=texelFetch(T0,min(g+ivec2(1,0),mx),0),d=texelFetch(T0,max(g-ivec2(0,1),ivec2(0)),0),u=texelFetch(T0,min(g+ivec2(0,1),mx),0);
      float hl=l.a>.004?l.g:s.g,hr=r.a>.004?r.g:s.g,hd=d.a>.004?d.g:s.g,hu=u.a>.004?u.g:s.g; vN=normalize(vec3(hl-hr,2.*DX,hd-hu)); vDep=s.a; vUv2=uv; vec4 mv=viewMatrix*vec4(vP,1.); vVz=-mv.z; gl_Position=projectionMatrix*mv; }`),
    fragmentShader: quick(COMMON) + SKYF + (far ? '#define FAR' : '') + `
#include <packing>
    uniform sampler2D sunDepth;
    uniform mat4 sunMatrix;
    float waterSun(vec3 point){
      vec3 p=(sunMatrix*vec4(point,1.)).xyz;
      vec2 delta=1./vec2(textureSize(sunDepth,0));
      float border=min(min(p.x,p.y),min(1.-p.x,1.-p.y));
      if(border<=0.)return 1.;
      float light=0.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)
        light+=step(p.z-.0005,unpackRGBAToDepth(texture2D(sunDepth,p.xy+vec2(i,j)*delta)));
      return mix(1.,light/9.,smoothstep(0.,.065,border));
    }
    uniform sampler2D sceneTex,depthTex,tW; uniform vec2 res,nf; uniform mat4 proj,vMat; uniform float ssr; varying vec3 vP,vN; varying float vVz;
#ifndef FAR
 varying float vDep;
#endif
 varying vec2 vUv2;
      float lin(float d){float z=d*2.-1.;return 2.*nf.x*nf.y/(nf.y+nf.x-z*(nf.y-nf.x));}
      vec4 flow(vec2 p,vec2 v,float sc){float t=time*1.1+h21(floor(p*0.))+vn(p*.6)*.7;float a=fract(t),b=fract(t+.5);vec4 x=texture2D(tW,(p-v*(a-.5)*.9)*sc),y=texture2D(tW,(p-v*(b-.5)*.9)*sc+.37);return mix(x,y,abs(1.-2.*a));}
      void main(){
#ifdef FAR
 if(inWin(vP.xz,.3))discard; vec4 s1=vec4(vUv2,.03,.012); float vDep=max(0.,vP.y-fh(vP.xz)); if(vDep<.004)discard;
#else
 vec4 s1=bil(T1,vP.xz);
#endif
 vec2 v=s1.xy; float sp=length(v),foam=s1.z,turb=clamp(s1.w*7.,0.,1.);
        vec3 V=normalize(cameraPosition-vP); vec2 uv=gl_FragCoord.xy/res; float lod=1./(1.+vVz*.03);
        vec4 f1=flow(vP.xz,v,.23),f2=flow(vP.xz+7.,v*.8,.071); vec2 wind=vec2(time*.05,time*.032); vec4 f3=texture2D(tW,vP.xz*.11+wind),f4=texture2D(tW,vP.zx*.27-wind*1.4);
        float calm=smoothstep(.02,.5,vDep),am=(.055+.36*min(sp,3.))*lod; vec2 sl=(f1.ba-.5)*am*1.6+(f2.ba-.5)*am+((f3.ba-.5)*.18+(f4.ba-.5)*.14)*calm*mix(.45,1.,lod);
        vec3 N=normalize(normalize(vN)+vec3(-sl.x,0.,-sl.y)); if(dot(N,V)<0.) N=normalize(N-V*dot(N,V)*1.05);
        float sd=lin(texture2D(depthTex,uv).r),th=max(0.,sd-vVz); vec3 Nv=(vMat*vec4(N-normalize(vN),0.)).xyz; vec2 ru=uv+Nv.xy*vec2(res.y/res.x,1.)*min(th,1.2)*.22/(.4+vVz*.12); float d2=lin(texture2D(depthTex,ru).r); if(d2<vVz) {ru=uv;d2=sd;} th=max(0.,d2-vVz);
        vec3 bed=texture2D(sceneTex,ru).rgb; float vdep=max(.05,abs(V.y)); float opt=min(th,vDep/vdep*1.6+.4);
        vec3 ext=mix(vec3(.95,.52,.50),vec3(2.6,3.2,4.2),turb)*(.55+turb*2.4); vec3 light=sunCol*max(.15,sunDir.y)*.32+amb*.5; vec3 scat=mix(vec3(.016,.054,.049),vec3(.150,.098,.058),turb)*light*1.5;
        vec3 body=mix(scat,bed,exp(-ext*opt));
        float F=.02+.98*pow(1.-max(0.,dot(N,V)),5.); vec3 R=reflect(-V,N); R.y=abs(R.y); vec3 refl=skyc(R,2.5);
        if(ssr>.5){ vec3 p=vP; float st=.35; vec3 hit=vec3(-1.); for(int i=0;i<18;i++){p+=R*st;st*=1.28;vec4 c=proj*vMat*vec4(p,1.);vec2 q=c.xy/c.w*.5+.5;if(c.w<0.||q.x<0.||q.x>1.||q.y>1.||q.y<0.)break;float z=lin(texture2D(depthTex,q).r);if(z<c.w&&c.w-z<st*1.6+.4&&z>nf.x*1.02+1.5){hit=vec3(q,1.);break;}} if(hit.z>0.){vec2 e=smoothstep(vec2(0.),vec2(.12),hit.xy)*smoothstep(vec2(0.),vec2(.12),1.-hit.xy);refl=mix(refl,min(texture2D(sceneTex,hit.xy).rgb,vec3(3.)),e.x*e.y*.78);} }
        vec3 H=normalize(V+sunDir); float nh=max(0.,dot(N,H)),a2=.0012+.004*(1.-lod); float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)); 
        vec3 c=mix(body,refl,F)+sunCol*min(D*.02,6.)*max(0.,dot(N,sunDir))*F*4.;
        float steep=1.-normalize(vN).y; float fm=clamp(foam*1.15+steep*sp*.35,0.,1.); vec4 g1=flow(vP.xz,v,.31),g2=flow(vP.xz+3.,v,.83); float pat=g1.r*.62+g2.r*.45+(g2.g-.5)*.3; float fo=smoothstep(1.02-fm*.78,1.5-fm*.72,pat+.12*fm)*smoothstep(.0,.12,fm); fo=max(fo,smoothstep(.5,1.,fm)*.30*(g1.g+g2.r)); fo*=.55+.45*smoothstep(.25,.6,g2.g+g1.r*.4);
        vec3 fc=mix(vec3(.80,.84,.85),vec3(.50,.40,.30),turb*.75)*(sunCol*(.24+.10*max(0.,dot(N,sunDir)))+amb*.38); c=mix(c,fc*(.78+.35*g1.r),clamp(fo,0.,.88));
        c*=mix(vec3(.59,.65,.73),vec3(1.),waterSun(vP));
        float edge=smoothstep(0.,.05,max(0.,sd-vVz)); c=mix(texture2D(sceneTex,uv).rgb,fogIt(c,vVz),edge); if(vDep<=0.0005) discard; gl_FragColor=vec4(c,1.); }` });
    const wm = mk(0); for (const t of W.tiles) { const o = t.water = new THREE.Mesh(t.g, wm); o.layers.set(1); o.renderOrder = 1; scene.add(o); } { const o = new THREE.Mesh(waterGeo(), mk(1)); o.frustumCulled = false; o.layers.set(1); o.renderOrder = 1; scene.add(o); } }
  return W;
}
export const SKYF = `uniform sampler2D tSky,tS1,tS2,tS3; uniform vec4 skyW,skyO; vec3 skyc(vec3 d,float b){vec2 u=vec2(atan(d.z,d.x)*.1591549+.5,asin(clamp(d.y,-1.,1.))*.3183099+.5);vec3 c=vec3(0.),q;
 if(skyW.x>.003){q=textureLod(tSky,u+vec2(skyO.x,0.),b).rgb;c+=(q*1.25+pow(q,vec3(6.))*1.6)*skyW.x;} if(skyW.y>.003){q=textureLod(tS1,u+vec2(skyO.y,0.),b).rgb;c+=(q+pow(q,vec3(6.))*2.5)*skyW.y;} if(skyW.z>.003)c+=textureLod(tS2,u+vec2(skyO.z,0.),b).rgb*.55*skyW.z; if(skyW.w>.003)c+=textureLod(tS3,u+vec2(skyO.w,0.),b).rgb*skyW.w;
 return mix(fogCol,c,smoothstep(-.02,.10,d.y));}\n`;
export function clodGeo(detail, seed) { const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .68 + .55 * noise(x * 1.7 + seed * 9 + 20, y * 1.7 + z * 2.3 + 20); p.setXYZ(i, x * k, y * k * .8, z * k); } g.computeVertexNormals(); return g; }
