import {YardMachine} from './yard.js';
import {Dozer} from './dozer.js';
import {loadFleet,installFleet,placeholder,FLEET} from './fleet.js';
import { Trails } from './trails.js';
import { plantFerns } from './ferns.js';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ORG } from './terrain.js';
import { BOUND, STEP, PLACES } from './land.js';
import { FAR, loadFar, keepEdits } from './far.js';
import { Sky } from './sky.js';
import { tr, setLang, onLang, lang, LANGS } from './i18n.js';
import { Places } from './places.js';
import { Loose } from './loose.js';
import { Traffic } from './traffic.js';
import { Car } from './car.js';
import { Human, BOARD } from './human.js';
import { Crew } from './crew.js';
import { People } from './people.js';
import { update as cullScene, cull, soilIn } from './cull.js';
import { Open, PRICE, rs } from './open.js';
import { Finds } from './finds.js';
import { STORY } from './story.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { N, HALF, LAKE, GAP, POND, PAD, HAUL, DRAIN, STOCK, LANE, DX, baseHeight } from './terrain.js';
import { U, buildWorld, loadTextures, dataTextures } from './world.js';
import { Pipeline } from './render.js';
import { Machine, dressMaterials, LIM } from './machine.js';
import { Truck } from './truck.js';
import { Pro, PRO } from './pro.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
const $ = s => document.querySelector(s), cl = (x, a, b) => Math.max(a, Math.min(b, x));
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem('mitti.' + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem('mitti.' + k, JSON.stringify(v)); } catch { } } };
// Phones report which graphics chip they have. The fast ones start on Medium, the rest on Low; Settings can change it.
function strongPhone() { try { const g = document.createElement('canvas').getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'), n = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return /Adreno.*\b(6[6-9]\d|7[3-9]\d|8\d\d)|Xclipse|Mali-G(7[189]|6[1-9]\d|7\d\d|9\d\d)|Immortalis|Apple/i.test(n); } catch { return false; } }
const phone = matchMedia('(pointer:coarse)').matches, requested = new URLSearchParams(location.search).get('q') || store.get('q', phone ? (strongPhone() ? 'medium' : 'low') : navigator.hardwareConcurrency <= 4 ? 'medium' : 'high');
const level=['high','medium','low'].includes(requested)?requested:'medium';
const presets = { high: { ferns: 30, grass: 38000, clods: 20000, trees: 11000, treesNear: 4200, treeRange: 430, rain: 1700, reach: 1, detail: 2, cars: 14, msaa: 4, ao: true, shadow: 4096, ssr: 1, debris: 1500, points: 2400, spray: 90, max: 1.25, pixels: 1.8e6 }, medium: { ferns: 24, grass: 24000, clods: 14000, trees: 8000, treesNear: 2600, treeRange: 330, rain: 1100, reach: .8, detail: 1, cars: 10, msaa: 4, ao: true, shadow: 2048, ssr: 1, debris: 900, points: 1500, spray: 55, max: 1, pixels: 1.2e6 }, low: { ferns: 18, grass: 9000, clods: 6000, trees: 5000, treesNear: 1300, treeRange: 230, rain: 500, reach: .55, detail: 0, cars: 7, msaa: 2, ao: false, shadow: 1024, ssr: 0, debris: 500, points: 700, spray: 25, max: 1, pixels: .8e6 } };
const Q={...presets[level]};
const preferences=store.get('video.'+level,{});
Q.shadow=preferences.shadow||Q.shadow;
Q.ao=preferences.ao??Q.ao;
Q.ssr=preferences.ssr??Q.ssr;
Q.half = phone; // phones redraw the sun's shadow every second frame
U.ssr.value = Q.ssr;
const trails = new Trails(Q.ao ? 2048 : 1024);
U.trails = { value: trails.map };
let refreshFerns, foliageTimer = 0;

const wins=()=>Object.keys(store.get('done',{})).length;
let compacted=0;
const MISSIONS = {
  free: { name: 'Open world', brief: 'Dig, drive and build anywhere. Contracts pay for new machines.', tip: 'Press N or tap the map to choose a job.', start: { x: -3.7, z: 0, yaw: 0 }, opts: {}, tab: 'DEPTH', target: 0 },
  dam: { name: 'Stop the leak', brief: 'The dam has broken. Scoop soil from the piles beside you and fill the gap until the water stops.', tip: 'Take full buckets and drop them on the upstream side. Fast water washes thin layers away.', start: { x: -3.7, z: 0, yaw: 0 }, opts: {}, hold: 5, unit: m => `${m.flow.toFixed(2)} m³/s`, prog: m => 1 - cl(m.flow / 1.9, 0, 1), done: m => m.flow < .03, tab: 'ADD SOIL', target: .5 },
  haul: { name: 'Load and haul', brief: 'Fill the dump truck with the excavator, drive it to the marked area on the west side and tip out 8 m³.', tip: 'Press T, or tap the orange button, to change between the excavator and the truck.', start: { x: -3.7, z: 0, yaw: 0 }, truck: { x: -11.6, z: 1.1, yaw: Math.PI }, opts: { gapOpen: false }, hold: .5, unit: () => `${T.delivered.toFixed(1)} / 8 m³`, prog: () => cl(T.delivered / 8, 0, 1), done: () => T.delivered >= 8, tab: 'LOAD TRUCK', target: 2.6 },
  canal: { name: 'Dig the canal', brief: 'The pond on the east side is dry. Dig out the bank left in the half-finished canal so the lake can fill it.', tip: 'Dig the middle first and open the lake side last. The channel must be lower than the lake.', start: { x: 20.6, z: .4, yaw: 0 }, truck: { x: 11.5, z: 0, yaw: Math.PI }, opts: { gapOpen: false }, hold: 1, unit: m => `${m.pond.toFixed(0)} / 70 m³`, prog: m => cl(m.pond / 70, 0, 1), done: m => m.pond >= 70, tab: 'DIG CHANNEL', target: -1.2 },
  pad: { name: 'Level the pad', brief: 'Prepare the ground for a site office. Green is at the right height, red is too high, blue is too low.', tip: 'Drag the bucket flat across the high spots and push that soil into the low ones. Spare soil can go in the truck.', start: { x: -14.6, z: 15.4, yaw: Math.PI }, opts: { gapOpen: false }, hold: 1, unit: m => `${(m.grade * 100).toFixed(0)} / 70 %`, prog: m => cl(m.grade / .7, 0, 1), done: m => m.grade >= .7, tab: 'GRADE PAD', target: PAD.y },
  quarry:{name:'Quarry cut',brief:'Collect 0.65 m³ in a single bucket in the northwest pit.',tip:'Lower the teeth into the mound, then curl and pull toward the cab.',start:{x:-43,z:-35,yaw:0},opts:{gapOpen:false},hold:.4,unit:()=>M.load.toFixed(2)+' m³',prog:()=>Math.min(1,M.load/.65),done:()=>M.load>=.65,tab:'SCOOP',target:-1},
  stock:{name:'Stockyard lift',requires:2,vehicle:3,brief:'Use the wheel loader to move 6 m³ from the mounds to the staked area south of them.',tip:'Lower with ↓ and drive into the mound. Curl with ←, lift with ↑, carry it over and dump with →. Right stick on touch.',start:{x:16,z:23,yaw:0},opts:{gapOpen:false},hold:1,unit:()=>Math.max(0,loader.delivered).toFixed(1)+' / 6 m³',prog:()=>cl(loader.delivered/6,0,1),done:()=>loader.delivered>=6,tab:'LIFT',target:1.5},
  pave:{name:'North road',requires:3,vehicle:4,brief:'Compact 80% of the staked lane on the north haul road. Each strip needs about three passes.',tip:'The lane is two drums wide. Go up one side, reverse back, then do the other. Green ground is done.',start:{x:-19,z:-39,yaw:0},opts:{gapOpen:false},hold:.5,unit:()=>Math.round(compacted*100)+' / 80%',prog:()=>Math.min(1,compacted/.8),done:()=>compacted>=.8,tab:'COMPACT',target:1.3},
};

let renderer; try { renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: false, powerPreference: 'high-performance' }); } catch (e) { fail('This browser could not start WebGL 2. Try the latest Chrome, Edge or Safari.'); throw e; }
renderer.setPixelRatio(1); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
if (!renderer.extensions.has('EXT_color_buffer_float') && !renderer.extensions.has('EXT_color_buffer_half_float')) fail('This device cannot render the HDR lighting this game needs.');
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .08, 1400); scene.add(cam); scene.fog = new THREE.FogExp2(0xffffff, .0026); scene.fog.color.copy(U.fogCol.value);
const sun = new THREE.DirectionalLight(0xffffff, 1); sun.color.copy(U.sunCol.value); sun.castShadow = true; sun.shadow.mapSize.setScalar(Q.shadow); Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 130 }); sun.shadow.bias = -.00024; sun.shadow.normalBias = .024; sun.shadow.radius = 2.2; scene.add(sun, sun.target);
const pipe = new Pipeline(renderer, Q), sound = new Sound(); sound.muted = store.get('mute', false);
function fail(t) { $('#load p').textContent = tr(t); $('#load').classList.add('err'); }

let people = null, crew = null, human, footCam = 0, boarding = false, pro, car, places, traffic, open, sky, shifting = 0, loader,roller,D, fleetView, W, M, T, active = 0, fx, input, worker, buf = null, back = null, busy = false, resetId = 0, ready = false, metrics = { flow: 0, pond: 0, grade: 0, lake: LAKE.level }, simMs = 0;
let mode = 'menu', mission = 'free', time = 0, holdT = 0, played = 0, won = false, paused = false, camMode = 0, scale = 1, lake = LAKE.level, simDt = 0, deps = [], props = [], looseProps = null, loose = null, finds = null, moved = 0;
const look = { yaw: 0, pitch: 0, oy: -2.3, op: .36, dist: 11.5, fy: 2.4, fp: .32, fd: 8.5, idle: 0, wy: 0, wp: .16, wd: 3.6 }, sm = { yaw: -.1, pitch: -.2, pos: new THREE.Vector3(), tgt: new THREE.Vector3(), init: false };

async function boot() {
  let n = 0; const total = 18, tick = () => { $('#bar i').style.width = `${Math.min(100, ++n / total * 100)}%`; };
  // Says in the log what is still missing when loading takes unusually long.
  const waiting = new Set(), mark = (name, p) => { waiting.add(name); return p.finally(() => waiting.delete(name)); }, watch = setInterval(() => console.warn('Still loading: ' + [...waiting].join(', ')), 20000);
  dataTextures();
  plantFerns(scene, [700, 500, 300][['high', 'medium', 'low'].indexOf(level)], Q.ferns).then(f => { refreshFerns = f; foliageTimer = 0; }).catch(console.warn);
  // Build the site in the worker while the files download.
  worker = new Worker('js/worker.js', { type: 'module' }); worker.onerror = e => fail('The physics engine could not start: ' + (e.message || 'worker error'));
  const ground = new Worker('js/gen.js', { type: 'module' }), link = new MessageChannel(); ground.postMessage({ port: link.port1 }, [link.port1]); worker.postMessage({ type: 'port', port: link.port2 }, [link.port2]);
  worker.postMessage({ type: 'reset', id: -1, opts: {} });
  // Machines that are still locked arrive in the background.
  const early = wins() ? FLEET : FLEET.slice(0, 2);
  const [fleet, tx, gltf, hdr] = await Promise.all([mark('machines', loadFleet(renderer, early)), mark('pictures', loadTextures(tick)), mark('site', new GLTFLoader().loadAsync('assets/models.glb').then(g => (tick(), g))), mark('sky', new HDRLoader().setDataType(THREE.FloatType).loadAsync('assets/sky.hdr').then(h => (tick(), h))), mark('land', loadFar().then(tick))]);
  tick();
  sky = new Sky(renderer, scene, sun, hdr, Q); W = buildWorld(scene, tx, Q); const mats = dressMaterials(gltf.scene, tx), parts = {}; for (const o of [...gltf.scene.children]) { parts[o.name] = o; o.position.set(0, 0, 0); }
  buildProps(parts); M = new Machine(scene, parts, tx); T = new Truck(scene, parts, M); D = new Dozer(scene,fleet[2]||placeholder(),M); loader=new YardMachine(scene,fleet[3]||placeholder(),M); roller=new YardMachine(scene,fleet[4]||placeholder(),M,true); car=new Car(scene,M,renderer,Q.detail); fleetView = installFleet(fleet,M,T,parts); pro = new Pro(parts, tx, M, T); fx = new FX(scene, Q); fx.catch = c => T.catch(c); M.obst = (x, y, z) => Math.max(T.obst(x,y,z),D.obst(x,y,z),loader.obst(x,y,z),roller.obst(x,y,z)); const pts = (o, x, z, k) => k.map(d => [x + Math.cos(o.yaw) * d, z - Math.sin(o.yaw) * d]), clash = (A, ka, B, kb, rr) => (nx, nz, ox, oz) => { const b = pts(B, B.x, B.z, kb), near = (x, z) => Math.min(...pts(A, x, z, ka).flatMap(p => b.map(q => Math.hypot(p[0] - q[0], p[1] - q[1])))); const n = near(nx, nz); return n < rr && n < near(ox, oz); }; const km = [-1.2, 0, 1.2], kt = [-2.4, -.8, .9, 2.7]; const office = (o, k, r) => (nx, nz, ox, oz) => { const d = (x, z) => Math.min(...pts(o, x, z, k).map(p => Math.hypot(Math.max(0, Math.abs(p[0] + 32.6) - 1.3), Math.max(0, Math.abs(p[1] - 5) - 3.1)))), n = d(nx, nz); return n < r && n < d(ox, oz); }, bm = [clash(M, km, T, kt, 3.0), office(M, km, 1.8)], bt = [clash(T, kt, M, km, 3.0), office(T, kt, 1.45)]; M.bump = (...a) => bm.some(f => f(...a)); T.bump = (...a) => bt.some(f => f(...a));
  const kd=[-1.7,0,1.65,2.35];
  bm.push((...args)=>D.unlocked && clash(M,km,D,kd,3.08)(...args));
  bt.push((...args)=>D.unlocked && clash(T,kt,D,kd,2.93)(...args));
  const bd=[clash(D,kd,M,km,3.08),clash(D,kd,T,kt,2.93),office(D,kd,1.7)];
  const bucketContact=(v,k)=>(nx,nz,ox,oz)=>{
    if(!M.tip || M.tip[1]>v.y+3.1)return false;
    const distance=(x,z)=>Math.min(...pts(v,x,z,k).map(([px,pz])=>Math.hypot(px-M.tip[0],pz-M.tip[2])));
    return distance(nx,nz)<2 && distance(nx,nz)<distance(ox,oz);
  };
  bd.push(bucketContact(D,kd));
  bt.push(bucketContact(T,kt));
  D.bump=(...args)=>bd.some(test=>test(...args));
  const ky=[-2,0,2];
  for(const v of [loader,roller]){
    for(const [other,points,list] of [[M,km,bm],[T,kt,bt],[D,kd,bd]])
      list.push((...a)=>v.unlocked && clash(other,points,v,ky,3.15)(...a));
    const other=v===loader?roller:loader;
    const tests=[clash(v,ky,M,km,3.1),clash(v,ky,T,kt,3),office(v,ky,1.8),bucketContact(v,ky),
      (...a)=>D.unlocked && clash(v,ky,D,kd,3.15)(...a),(...a)=>other.unlocked && clash(v,ky,other,ky,3.1)(...a)];
    v.bump=(...args)=>tests.some(f=>f(...args));
  }
  const fleetAll=[M,T,D,loader,roller,car], spans=[km,kt,kd,ky,ky,[-1.7,0,1.7]], wide=[1.55,1.4,1.75,1.4,1.3,1.02], heavy=[1,0,1,1,1,0];
  M.unlocked=T.unlocked=true;
  fleetAll.forEach((v,i)=>{
    const old=i<5?v.bump:null, others=fleetAll.map((o,j)=>i!==j&&(i===5||j===5)?clash(v,spans[i],o,spans[j],wide[i]+wide[j]):null);
    v.bump=(nx,nz,ox,oz)=>{
      if(old?.(nx,nz,ox,oz))return true;
      if(others.some((f,j)=>f&&mission==='free'&&fleetAll[j].unlocked!==false&&f(nx,nz,ox,oz)))return true;
      if(mission!=='free')return false;
      const c=Math.cos(v.yaw),s=Math.sin(v.yaw);
      for(const d of spans[i]){
        const ax=nx+c*d,az=nz-s*d,bx=ox+c*d,bz=oz-s*d;
        if(places){const g=places.gap(ax,az,v.y+.4);if(g<wide[i]&&g<places.gap(bx,bz,v.y+.4))return true;}
        let hit=false;W.trees.near(ax,az,t=>{if(hit||t.fall)return;const r=wide[i]+.22*t.s,g=Math.hypot(t.x-ax,t.z-az);if(g>r||g>=Math.hypot(t.x-bx,t.z-bz))return;if(heavy[i]&&t.s>.35){t.fall=.02;t.dir=Math.atan2(t.z-bz,t.x-bx);falling.push(t);(open.state.felled||=[]).push(W.trees.list.indexOf(t));sound.hit(.5,50);}else if(t.s>.35)hit=true;});
        if(hit)return true;
        if(loose.blocks(i,ax,az,bx,bz,wide[i]))return true;
        for(const q of traffic?.cars||[]){if(Math.abs(q.x-ax)+Math.abs(q.z-az)>24)continue;const e=Math.cos(q.yaw),f=-Math.sin(q.yaw),l=q.len/2-.9,g=(x,z)=>{const k=cl((x-q.x)*e+(z-q.z)*f,-l,l);return Math.hypot(x-q.x-e*k,z-q.z-f*k)-1.15;},n=g(ax,az);if(n<wide[i]&&n<g(bx,bz))return true;}
      }
      return false;
    };
  });
  const reachOf=M.obst;M.obst=(x,y,z)=>Math.max(reachOf(x,y,z),mission==='free'?Math.max(places?places.obst(x,y,z):-9,car.obst(x,y,z)):-9);
  loose = new Loose({ scene, M, T, sound, detail: Q.detail, reach: Q.reach, state: () => open?.state || {}, fleet: () => fleetAll, traffic: () => traffic?.cars || [], places: () => places, player: current, eye: () => cam.position, free: () => mission === 'free', lamps: () => places?.lamps || [] }); for (const [n, p] of looseProps || []) loose.addProp(n, p);
  finds = new Finds({ scene, M, sound, toast, tr, loose: () => loose, open: () => open, player: current, eye: () => cam.position });
  open = new Open({ finds, loose, scene, store, worker, M, T, sky, sound, toast, trees: W.trees, get places() { return places; }, mission: () => mission, fleet: () => fleetAll, cars: () => traffic?.cars || [], current, put, arrived, seat: () => active, walker: () => human.foot && !human.busy ? [human.x, human.z, human.yaw].map(v => +v.toFixed(2)) : 0, home() { fleetAll.forEach((v, i) => put(v, ...HOME[i])); arrived(true); }, freeze(v) { paused = v; } });
  human = new Human({ scene, M, loose, sound, toast, tr, trees: W.trees, fleet: () => fleetAll, places: () => places, traffic: () => traffic?.cars || [], people: () => people ? [...people.all, ...(people.guests || [])] : [], free: () => mission === 'free',
    boarding(i) { boarding = true; use(i, true); boarding = false; }, seated(i) { sm.init = camMode !== 0; look.yaw = look.pitch = 0; showKeep(); hints(); toast(['Excavator','Dump truck','Bulldozer','Wheel loader','Road roller','Pickup'][i]); }, left() { if (input.drive) setDrive(false, true); look.wy = human.yaw + 2.4; look.wp = .2; hints(); },
    print(f) { const p = human.b?.leg[f][2].getWorldPosition(v1); if (p && human.depth < .05) trails.boot(p.x + Math.cos(human.yaw) * .07, p.z - Math.sin(human.yaw) * .07, human.yaw, M); } });
  people = new People({ scene, h: (x, z, c) => M.h(x, z, c), player: current, eye: () => cam.position, boxes: () => loose.boxes, places: () => places, trees: W.trees, sky, sound, tr, toast, open: () => open, on: () => mission === 'free' && ready });
  crew = new Crew({ ...human.g, G: 0, open: () => open, folk: () => people, player: current, active: () => active === 1 && !human.foot ? 1 : 0, fx, toast, put }); people.guests = [crew];
  human.sit(0);
  input = new Input($('#c'), onInput); document.body.classList.toggle('touch', input.touch); addEventListener('touchstart', () => document.body.classList.add('touch'), { once: true, passive: true });
  worker.onmessage = onSim;
  applyVideo(); addEventListener('resize', resize); await mark('ground', load('free')); clearInterval(watch); booted = true; tick(); $('#load').classList.add('gone'); renderCards(); requestAnimationFrame(frame);
  places = new Places(scene, renderer, Q.reach, Q.detail, W.trees); places.loose = loose; traffic = new Traffic(scene, renderer, Q.cars, Q.detail);
  if (early.length < FLEET.length) loadFleet(renderer, FLEET.slice(2)).then(late => [D, loader, roller].forEach((v, i) => v.attach(late[i]))).then(refit).catch(console.warn);
  window.__game = { cull, human, people, crew, get footCam() { return footCam; }, set footCam(v) { footCam = v; }, act, car, open, get loose() { return loose; }, get finds() { return finds; }, get places() { return places; }, get traffic() { return traffic; }, sky, ORG, FAR, W, follow, get M() { return M; }, get T() { return T; }, get D() {return D;},loader,roller, get active(){return active;}, use,  get metrics() { return metrics; }, U, input, look, cam, fx, renderer, pipe, stats, start, load, setCam: i => camMode = i, get sim() { return simMs; }, get buf() { return buf; }, set scale(v) { scale = v; fixed = true; resize(); }, get state() { return { mode, mission, won, holdT, scale }; }, step: d => tickGame(d) };
}
let fixed = false; const stats = { fps: 0 };
function buildProps(P) {
  const add = (n, x, z, ry = 0, f = {}) => { const o = P[n].clone(); o.position.set(x, baseHeight(x, z, false), z); o.rotation.y = ry; scene.add(o); const p = { o, x, z, ...f }; props.push(p); (looseProps ||= []).push([n, p]); return o; };
  for(const [x,z,r] of [[30,38,.45],[31,39.6,.4],[-32,-28,-.4]]) add('pipe',x,z,r,{up:.62});
  for(const [x,z] of [[28,29],[25,33],[-30,-30],[-28,-32]]) add('barrier',x,z,.5);
  for (const side of [-1,1]) for (let i=-30;i<=30;i+=10) {
    add('stake',i,side*48.5);
    add('stake',side*48.5,i);
  }
  for(let x=LANE.x0;x<=LANE.x1;x+=5)for(const z of [LANE.z0-.35,LANE.z1+.35])add('stake',x,z);
  for(let i=0;i<8;i++)add('stake',STOCK.x+Math.cos(i*.785+.39)*(STOCK.r+.3),STOCK.z+Math.sin(i*.785+.39)*(STOCK.r+.3));
  add('culvert', DRAIN.x, DRAIN.z + 1.0, -Math.PI / 2, { fixed: -5.0 + 1.15 }); add('pipe', -17.2, 2.9, .35, { up: .62 }); add('pipe', -16.6, 4.4, .30, { up: .62 }); add('pipe', -19.4, 3.6, .33, { up: .62 }); add('cabin', -32.6, 5, Math.PI / 2, { fixed: null, up: -.05 });
  for (const [x, z] of [[-1.6, 3.4], [-2.2, -3.0], [-12, 12.6], [-17.5, 9.5], [15, 3.2], [20.5, 5.4]]) add('cone', x, z, x); for (const [x, z, r] of [[-27.4, 8.4, 1.5], [-20.3, 9.5, 1.62], [-31.5, 10, .2]]) add('barrier', x, z, r);
  for (const [x, z] of [[PAD.x0, PAD.z0], [PAD.x1, PAD.z0], [PAD.x0, PAD.z1], [PAD.x1, PAD.z1], [26, 3.2], [30, 3.2], [26, -3.4], [30, -3.4], ...[...Array(8).keys()].map(i => [HAUL.x + Math.cos(i * .785 + .39) * HAUL.r, HAUL.z + Math.sin(i * .785 + .39) * HAUL.r])]) add('stake', x, z);
}
const eu = new THREE.Vector3(0, 1, 0), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
function placeProps(dt) { for (const p of props) { if (p.loose) continue; if (typeof p.fixed === 'number') { p.o.position.y = p.fixed; continue; } const g = M.h(p.x, p.z) - .02 + (p.up || 0), k = dt > .2 ? 1 : Math.min(1, dt * 6); p.vy = (p.vy || 0); if (p.o.position.y > g + .02) { p.vy += 9.8 * dt; p.o.position.y = Math.max(g, p.o.position.y - p.vy * dt); } else { p.vy = 0; p.o.position.y += (g - p.o.position.y) * k; } const e = .5, n = new THREE.Vector3(M.h(p.x - e, p.z) - M.h(p.x + e, p.z), 2 * e, M.h(p.x, p.z - e) - M.h(p.x, p.z + e)).normalize(); qa.setFromUnitVectors(eu, n); qb.setFromAxisAngle(eu, p.o.rotation0 ??= p.o.rotation.y); p.o.quaternion.slerp(qa.multiply(qb), k); } }

let resetDone = null, booted = false;
async function load(id) { if (open?.live) open.save(true); const saved = id === 'free' && open && booted ? await open.edits() : null; if (open) open.live = false; if (id !== 'free') { FAR.fresh(); sky.set(10); } T.zone = null; trails.reset(); foliageTimer = 0; mission = id; finds?.clear(); loose?.reset(); const m = MISSIONS[id]; lake = LAKE.level; $('#lake').value = lake; $('#lakeV').textContent = lake.toFixed(1) + ' m'; won = false; holdT = played = 0; deps = []; M.reset(m.start); T.reset(m.truck || TRUCK0); human?.sit(0); if (active) use(0, true); fx.clear(); sm.init = false; U.grade.value = id === 'pad' ? 1 : id === 'pave' ? 2 : id === 'stock' ? 3 : 0; ready = false; busy = true; resetId++; Object.assign(look, { yaw: 0, pitch: 0 }); worker.postMessage({ type: 'job', job: null }); worker.postMessage({ type: 'reset', id: resetId, opts: m.opts, save: saved }); return new Promise(r => resetDone = r); }
function onSim({ data: d }) {
  if (d.dump) { open.dumped(d.dump); return; }
  if (d.reset !== undefined) { if (d.reset !== resetId) { back = d.buf; return; } ready = true; shifting = 0; } else if (!ready) { back = d.buf; return; }
  if (d.left) keepEdits(d.left);
  if (d.org[0] !== ORG.x || d.org[1] !== ORG.z) { trails.shift(...d.org); [ORG.x, ORG.z] = d.org; U.org.value.set(...d.org); W.far.position.set(d.org[0], 0, d.org[1]); W.shift(...d.org); wetT = 0; shifting = 0; foliageTimer = 0; }
  busy = false; if (buf) back = buf; buf = d.buf; metrics = d.metrics; simMs += ((d.ms || 0) - simMs) * .1; U.T0.value.image.data = buf.T0; U.T1.value.image.data = buf.T1; U.T2.value.image.data = buf.T2; U.T0.value.needsUpdate = U.T1.value.needsUpdate = U.T2.value.needsUpdate = true; M.T0 = buf.T0; if (W && --wetT < 0) { wetT = 8; W.wet(buf.T0); }
  if (d.hand) crew.got(d.hand.got);
  if(d.loaded?.got){loader.moisture=(loader.moisture*loader.load+d.loaded.moist)/(loader.load+d.loaded.got);loader.load+=d.loaded.got;if(loader.inZone())loader.delivered-=d.loaded.got;}
  if(mission==='pave' && !ORG.x && !ORG.z){
    const cell=v=>Math.round((v+HALF)/DX);
    let count=0,all=0;
    for(let j=cell(LANE.z0);j<cell(LANE.z1);j++) for(let i=cell(LANE.x0);i<cell(LANE.x1);i++){all++;if(buf.T2[(j*N+i)*4+2]>=LANE.done*255)count++;}
    compacted=count/all;
  }
  if (d.dug?.got > 0 && mission === 'free') finds.dug(d.dug.firm);
  if (d.dug) { if (d.dug.got > 0) M.moisture = (M.load*M.moisture+Math.max(d.dug.moist||0,d.dug.got*M.film.y))/(M.load+d.dug.got); M.load += d.dug.got; M.wat = Math.max(0, M.wat + d.water); M.digRate = Math.min(4, (M.digRate || 0) + (d.dug.got + d.dug.shoved) * 4); if (d.dug.firm > .02 && Math.random() < .4) sound.hit(Math.min(.5, d.dug.firm * 6), 60 + Math.random() * 40); }
  if (d.reset !== undefined) { M.reset(MISSIONS[mission].start); T.reset(MISSIONS[mission].truck || TRUCK0); const own = i => mission === 'free' && open?.state.owned.includes(i); D.reset(wins()>0||own(2),mission==='pad');
    loader.reset(wins()>=2||own(3));roller.reset(wins()>=3||own(4));car.reset({x:HOME[5][0],z:HOME[5][1],yaw:HOME[5][2]});car.root.visible=mission==='free';
    placeProps(1); resetDone && resetDone(); }
}
function pump(dt) { simDt += dt; if (busy || !ready) return; busy = true; const m = { type: 'step', dt: Math.min(.05, simDt), loader:loader.cuts, loaderRoom:Math.max(0,2-loader.load),drum:roller.marks, digs: M.digs.concat(D.cuts), deposits: deps.concat(fx.dep), room: Math.max(0, 1.34 - M.load), lake, rain: sky.rain }; if (crew?.dig.length) { m.crew = crew.dig; crew.dig = []; } if (M.shell && Math.hypot(...(M.tipV || [0])) > .03) m.shove = { pts: M.shell, vx: M.tipV[0], vz: M.tipV[2] }; if (M.scoop) m.scoop = M.scoop; if (M.moving > .05 || (moved++ & 31) === 0) m.track = M.trackPts(); if (T.moving > .02) m.track = (m.track || []).concat(T.trackPts()); if(D.moving>.02) m.track=(m.track||[]).concat(D.trackPts()); loader.cuts=[];roller.marks=[];D.cuts=[]; M.digs = []; deps = []; fx.dep = []; simDt = 0; const tr = []; if (back) { m.buf = back; tr.push(back.T0.buffer, back.T1.buffer, back.T2.buffer); back = null; } worker.postMessage(m, tr); }
// Keeps the simulated ground around whatever is being driven, leading a little in the direction of travel.
function follow(V) {
  if (shifting && performance.now() - shifting < 9000) return; const v = (V.speed || 0) * 1.3, x = V.x + Math.cos(V.yaw) * v, z = V.z - Math.sin(V.yaw) * v; if (Math.max(Math.abs(x - ORG.x), Math.abs(z - ORG.z)) < (mission === 'free' ? 22 : 47)) return;
  const o = [Math.round(x / STEP) * STEP, Math.round(z / STEP) * STEP]; if (o[0] === ORG.x && o[1] === ORG.z) return; shifting = performance.now(); worker.postMessage({ type: 'move', org: o });
}

// Fits the upgraded machines that have been bought. Missions always use the standard ones.
function refit() { return pro.set(mission === 'free' && open ? open.state.owned : [], D).then(showKeep); }
function start(id) { if(wins()<(MISSIONS[id].requires||0))return Promise.resolve(); return load(id).then(refit).then(() => { mode = 'play'; if(MISSIONS[id].vehicle)use(MISSIONS[id].vehicle,true); paused = false; if (id === 'free') { sky.hour = open.state.hour ?? 10; const a = open.resume(); loose.resume(); use(a, true); arrived(); const w = open.state.me; if (w) { human.stand(...w); look.wy = w[2] + Math.PI; sm.init = false; follow(human); } } document.body.classList.add('play'); $('#menu').hidden = true; $('#win').hidden = $('#pause').hidden = true; if (id !== 'free') { $('#mName').textContent = tr(MISSIONS[id].name); $('#brief').textContent = tr(MISSIONS[id].brief); $('#tip').textContent = tr(MISSIONS[id].tip); $('#prog').hidden = false; } $('#stat').hidden = $('#lakeBox').hidden = $('#map').hidden = id !== 'free'; $('#obj').classList.remove('small'); clearTimeout(start.t); start.t = setTimeout(() => $('#obj').classList.add('small'), 14000); hints(); $('#obj').classList.toggle('idle', id === 'free' && !open.job); if (!store.get('seen', false)) { $('#help').hidden = false; store.set('seen', true); } }); }
function arrived(all) { if (all && human.foot) { human.standBy(active); look.wy = human.yaw + Math.PI; } sm.init = false; treeAt = [1e6, 0]; foliageTimer = 0; shifting = 0; follow(current()); }
function menu() { open.save(true); mode = 'menu'; paused = false; document.body.classList.remove('play'); $('#menu').hidden = false; $('#win').hidden = $('#pause').hidden = $('#help').hidden = true; renderCards(); }
const objectives = {
  dam: 'Seal the breach with soil',
  haul: 'Deliver 8 m³ to the drop zone',
  canal: 'Connect the lake to the pond',
  pad: 'Grade the site for a new office',
  quarry:'Scoop 0.65 m³ from the pit',
  stock:'Move 6 m³ with the loader',
  pave:'Compact the north lane',
  free: 'Villages, roads, contracts and 1 km of land'
};
function renderCards() { const d = store.get('done', {}); $('#cards').innerHTML = Object.entries(MISSIONS).map(([k, m], i) => `<button class="card" ${wins()<m.requires?'disabled':''} data-m="${k}"><small>${k==='free'?'∞':'0'+i}</small><b>${tr(m.name)}</b><em>${d[k] ? '✓ '+fmt(d[k]) : '›'}</em><span>${wins()<m.requires?tr('Unlock after {0} missions',m.requires):tr(objectives[k])}</span></button>`+(k==='free'?`<button class="card story" data-m="story"><small>★</small><b>${tr('Story: The Water Promise')}</b><em>${open.state.story>=STORY.length?'✓':open.state.story+' / '+STORY.length}</em><span>${tr('Finish what your grandfather started')}</span></button>`:'')).join(''); }
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, CAMS = ['Cab view', 'Outside view', 'Bucket view'];
function toast(t) { const e = $('#toast'); e.textContent = tr(t); e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 1800); }
const HOME = [[-3.7, 0, 0], [-11.6, 1.1, Math.PI], [-24, -4, 0], [16, 23, 0], [-19, -39, 0], [8, 45.5, 0]];
const TRUCK0 = { x: -11.6, z: 1.1, yaw: Math.PI };
function current(){return human?.foot ? human : [M,T,D,loader,roller,car][active];}
const driving=()=>[M,T,D,loader,roller,car][active];
function use(i,quiet){
  if(i===5 && mission!=='free'){toast('The pickup is for the open world');return;}
  if((i===3||i===4) && ![loader,roller][i-3].unlocked){if(mission==='free')showFleet();else toast(tr('Complete {0} missions to unlock',i-1));return;}
  document.body.classList.toggle('loader',i===3);
  if(i===2 && !D.unlocked){if(mission==='free'){showFleet();return;}toast('Complete one mission to unlock the bulldozer');return;}
  active=i;
  if(!boarding)human?.sit(i);
  document.body.classList.toggle('truck',!!i);
  document.body.classList.toggle('dozer',i===2);
  document.querySelector('.liftLabel').textContent=tr(i===3?'Lift · ← curl → dump':i===4?'Roll':i===2?'Blade':'Tip bed');
  if(input.drive) setDrive(false,true);
  sm.init=false; look.yaw=look.pitch=0;
  if(i>=2) {if(camMode===2)camMode=1;look.oy=2.64;look.op=.42;look.dist=10;}
  if(mission!=='free')$('#tip').textContent=tr(i===2?'Lower the blade to skim the surface, then drive forward to push soil.':MISSIONS[mission].tip);
  $('#bSwitch').textContent=tr(i?'Excavator':'Truck');
  $('#stickR .t.tr').textContent=tr(i===3?'Lift':i===4?'':i===2?'Blade up':'Bed up');
  $('#stickR .b.tr').textContent=tr(i===3?'Lower':i===4?'':i===2?'Blade down':'Bed down');
  showKeep();hints();
  if(!quiet) toast(['Excavator','Dump truck','Bulldozer','Wheel loader','Road roller','Pickup'][i]);
}
function showFleet(){
  document.querySelectorAll('#fleetMenu [data-vehicle]').forEach(b=>{const i=+b.dataset.vehicle,v=[M,T,D,loader,roller,car][i],need=i-1,free=mission==='free';b.hidden=i===5&&!free;b.classList.toggle('ghost',i!==active);b.querySelector('span').textContent=i===active?tr('Driving now'):v.unlocked===false?(free?tr(need>1?'Buy for {0} or finish {1} missions':'Buy for {0} or finish 1 mission',rs(PRICE[i]),need):tr(need>1?'Finish {0} missions':'Finish 1 mission',need)):'';});
  document.querySelectorAll('#fleetMenu [data-pro]').forEach(b=>{const q=PRO[b.dataset.pro],got=mission==='free'&&open.state.owned.includes(q.id);b.hidden=mission!=='free';b.classList.add('ghost');b.querySelector('span').textContent=got?tr('Yours'):tr('Buy for {0}',rs(q.price))+'. '+tr(q.about);});
  $('#fleetMoney').textContent=mission==='free'?tr('You have {0}',rs(open.state.coins)):'';$('#fleetMenu').hidden=false;
}
function buyPro(i){
  const q=PRO[i],v=[M,T,D][i];
  if(open.state.owned.includes(q.id)){$('#fleetMenu').hidden=true;if(i!==active)use(i);return;}
  if(v.unlocked===false){toast('Get the standard bulldozer first');return;}
  if(!open.buy(0,q.price,q.id))return;
  refit().then(()=>{$('#fleetMenu').hidden=true;if(i!==active)use(i,true);sound.chime();toast(tr('{0} is yours',tr(q.name)));});
}
// Level hold on the upgraded excavator and bulldozer.
function keepLevel(){if(human.foot)return;const v=current();if(!v.pro||active>2||active===1)return;v.keep=v.keep==null&&v.tip?v.tip[1]:null;showKeep();toast(v.keep==null?'Level hold off':'Level hold on. The edge stays at this height');}
// Only buttons that do something right now are on screen. One switch button is enough: Fleet once there is a choice.
function dock(){const fleet=loader.unlocked||mission==='free',b=$('#bDozer'),t=tr(fleet?'Fleet':active===2?'Truck':'Dozer');$('#bSwitch').hidden=fleet;document.body.classList.toggle('foot',human.foot);$('#bOut').hidden=human.foot;{const c=human.foot&&!human.going?choice():null,b=$('#act');b.hidden=!c;if(c){const n=(input.touch||document.body.classList.contains('touch')?'':'E · ')+tr(c.say,c.name&&tr(c.name));if(b.textContent!==n)b.textContent=n;}}$('#obj').classList.toggle('empty',human.foot||active!==2&&M.load<.05&&T.load<.05&&loader.load<.05);b.hidden=!fleet&&!D.unlocked;if(b.textContent!==t)b.textContent=t;}
// Key hints and stick labels show for a while, then leave the view clear. They return with a new machine.
function hints(){document.body.classList.remove('calm');clearTimeout(hints.t);hints.t=setTimeout(()=>document.body.classList.add('calm'),16000);}
function showKeep(){const v=current(),b=$('#bKeep');if(!b||!v)return;b.hidden=!v.pro||active===1||!!v.foot;b.setAttribute('aria-pressed',v.keep!=null);}
function pickFleet(i){
  const v=[M,T,D,loader,roller,car][i];
  if(v.unlocked===false){if(mission!=='free'||!open.buy(i)){if(mission!=='free')use(i);return;}v.unlocked=true;open.travel({x:current().x,z:current().z,name:'Delivered'},[v]);}
  $('#fleetMenu').hidden=true;if(i!==active)use(i);
}
// Puts the current machine back on level ground close by.
function recover(){if(human.busy)return;open.travel({x:current().x,z:current().z,name:'Back on level ground'},[current()]);}
function put(v,x,z,yaw){Object.assign(v,{x,z,yaw,pitch:0,roll:0,vy:0,moving:0,stuck:false});if('speed' in v)v.speed=0;v.y=M.h(x,z);if(v.last)v.last=null;if(v.root)v.root.position.set(x,v.y,z);}
// What the person on foot can do right here. The same answer names the button and runs it.
function choice(){
  if(!human.foot)return {say:'Get out',run:()=>human.leave()};
  if(human.busy)return null;
  if(human.item){if(human.byTruck()&&(mission==='free'||T.root.visible))return {say:'Put it in the truck',run:()=>human.put('truck')};return human.speed>2?{say:'Throw',run:()=>human.put('throw')}:{say:'Put down',run:()=>human.put()};}
  const p=mission==='free'&&people.near(human);if(p)return people.with===p?null:{say:'Talk to {0}',name:p.d.short,run:()=>people.talk(p)};
  const e=human.within();if(e)return {say:'Pick up',run:()=>human.pick(e)};
  const i=human.nearest();return i>=0?{say:'Get in: {0}',name:BOARD[i].name,run:()=>human.enter(i)}:null;
}
function act(){if(people?.with&&!paused){people.first();return;}if(mode==='play'&&!paused)choice()?.run();}
function cycleCam(){
  if(human.foot){footCam^=1;sm.init=false;toast(footCam?'Through your own eyes':'Outside view');return;}
  camMode=(camMode+1)%3;
  sm.init=false;
  toast(active>=2 && camMode===2?'Tool view':CAMS[camMode]);
}
function setDrive(v, quiet) { input.drive = v; document.body.classList.toggle('drive', v); $('#bDrive').setAttribute('aria-pressed', v); if (!quiet) toast(v ? 'Driving: left stick moves the tracks' : 'Digging controls'); }
function setPause(v) { if (mode !== 'play' || won===true || !$('#story').hidden) return; if (!$('#mapView').hidden) { open.close(); if (!v) return; } paused = v; const again = $('#bRetry'); delete again.dataset.sure; again.textContent = tr(mission === 'free' ? 'Start the world again' : 'Restart mission'); if (v) open.save(true); $('#pause').hidden = !v; }
function onInput(t, a, b) {
  if(!$('#settings').hidden){if(a==='Escape') closeSettings();return;}
  if(paused && a!=='Escape') return;
  if (t === 'look') { const k = .0042; look.idle = 0; if (mode !== 'play') return; if (human.foot) { look.wy -= a * k; look.wp = cl(look.wp + b * k * (footCam ? 1 : 1), footCam ? -1.2 : -.35, 1.3); look.still = 0; } else if (camMode === 0) { look.yaw = cl(look.yaw - a * k, -2.6, 2.6); look.pitch = cl(look.pitch - b * k, -.9, .8); } else if (camMode === 1) { look.oy -= a * k; look.op = cl(look.op + b * k, -.05, 1.4); } else { look.fy -= a * k; look.fp = cl(look.fp + b * k, .02, 1.4); } }
  else if (t === 'zoom') { if (human.foot) look.wd = cl(look.wd + a * .8, 1.6, 9); else if (camMode === 1) look.dist = cl(look.dist + a * 1.5, 6, 32); else if (camMode === 2) look.fd = cl(look.fd + a * 1.5, 3, 24); else fovAdd = cl(fovAdd + a * 6, -28, 16); }
  else if (t === 'key' && mode === 'play') { if (a === 'Escape' && people.with) people.hush(); else if (a === 'KeyC' || a === 'KeyV') cycleCam(); else if (a === 'KeyE') act(); else if (a === 'Space') human.hop = human.foot; else if(a==='Digit4')use(3); else if(a==='Digit5')use(4); else if(a==='Digit6')use(active===5?0:5); else if(a==='KeyN')open.open(); else if(a==='KeyG')keepLevel(); else if(a==='KeyB') use(active===2?0:2); else if (a === 'KeyT') use(active?0:1); else if (a === 'KeyF') { look.yaw = look.pitch = 0; } else if (a === 'KeyH') $('#help').hidden = !$('#help').hidden; else if (a === 'KeyR') { if (mission === 'free') recover(); else start(mission); } else if (a === 'KeyM') toggleMute(); else if (a === 'Escape') { if (!$('#help').hidden) $('#help').hidden = true; else setPause(!paused); } }
}
// Android back button: close what is open, then pause, then the mission list. False leaves the app.
window.__back = () => {
  if (!$('#settings').hidden) closeSettings();
  else if (!$('#fleetMenu').hidden) $('#fleetMenu').hidden = true;
  else if (!$('#help').hidden) $('#help').hidden = true;
  else if (!$('#mapView').hidden) open.close();
  else if (mode !== 'play') return false;
  else if (paused || !$('#win').hidden) menu();
  else setPause(true);
  return true;
};
let fovAdd = 0; const toggleMute = () => { sound.mute(!sound.muted); store.set('mute', sound.muted); $('#bSound').setAttribute('aria-pressed', !sound.muted); toast(sound.muted ? 'Sound off' : 'Sound on'); };
document.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sound.start(); b.blur(); if(b.dataset.vehicle)pickFleet(+b.dataset.vehicle); if(b.dataset.pro)buyPro(+b.dataset.pro); if(b.id==='bKeep')keepLevel(); if (b.dataset.m === 'story') start('free').then(() => { $('#help').hidden = true; open.begin(); }); else if (b.dataset.m) start(b.dataset.m); switch (b.id) { case 'bCam': cycleCam(); break; case 'act': case 'bOut': act(); break; case 'jump': human.hop = human.foot; break; case 'bDozer': if(mission!=='free'&&wins()<2)use(active===2?1:2);else showFleet(); break; case 'closeFleet': $('#fleetMenu').hidden=true; break;  case 'bSwitch': use(active?0:1); break; case 'bDrive': setDrive(!input.drive); break; case 'bPause': setPause(true); break; case 'bSound': toggleMute(); break; case 'bHelp': case 'bHelp2': $('#help').hidden = false; break; case 'bHelpX': $('#help').hidden = true; break; case 'bResume': setPause(false); break; case 'bRetry': if (mission === 'free') { if (b.dataset.sure) open.wipe(); else { b.dataset.sure = 1; b.textContent = tr('Tap again to erase the world'); } break; } case 'bAgain': start(mission); break; case 'bMenu': case 'bMenu2': menu(); break; case 'bNext': start({ dam: 'haul', haul: 'canal', canal: 'pad', pad:'quarry',quarry:wins()>=2?'stock':'free',stock:wins()>=3?'pave':'free',pave:'free' }[mission]); break; case 'bStay': won = 'stay'; $('#win').hidden = true; break; } });
$('#obj').onclick = () => $('#obj').classList.toggle('small');
$('#lake').oninput = e => { lake = +e.target.value; $('#lakeV').textContent = lake.toFixed(1) + ' m'; };
function fields(q) {
  $('#shadows').value=q.shadow;
  $('#ao').checked=q.ao;
  $('#reflections').checked=!!q.ssr;
  $('#exposure').value=q.exposure??1;
  $('#resolution').value=q.sharp??0;
}
function openSettings(){
  $('#settings').hidden=false;
  $('#quality').value=level;
  $('#quality').disabled=mode==='play';
  $('#settingsNote').textContent=tr(mode==='play'?'Change the overall preset from the mission list. Other settings apply immediately.':'Changing the overall preset reloads the site.');
  fields({...Q,...preferences});
  $('#shadows').focus();
}
function closeSettings(){
  $('#settings').hidden=true;
  $(mode==='play'?'#pauseSettings':'#settingsOpen').focus();
}
function applyVideo(){
  fixed=!!preferences.sharp;
  scale=preferences.sharp?wanted():finest();
  tempo.top=9;
  pipe.fin.uniforms.exposure.value=preferences.exposure??1;
  pipe.cp.uniforms.aoOn.value=Q.ao?1:0;
  U.ssr.value=Q.ssr;
  if(sun.shadow.mapSize.x!==Q.shadow){
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    sun.shadow.mapSize.setScalar(Q.shadow);
  }
  resize();
}
// Language: English unless the player picks another one. It changes at once, everywhere.
$('#langs').innerHTML=Object.entries(LANGS).map(([k,l])=>`<option value="${k}">${l.name}</option>`).join('');
$('#langs').onchange=e=>{store.set('lang',e.target.value);setLang(e.target.value);};
onLang(()=>{$('#langs').value=lang();if(!M||!open)return;renderCards();boarding=human?.foot;use(active,true);boarding=false;if(mission==='free'){open.panel();if(open.told)open.tell(...open.told);open.post();}else{$('#mName').textContent=tr(MISSIONS[mission].name);$('#brief').textContent=tr(MISSIONS[mission].brief);}if(!$('#settings').hidden)$('#settingsNote').textContent=tr(mode==='play'?'Change the overall preset from the mission list. Other settings apply immediately.':'Changing the overall preset reloads the site.');$('#bRetry').textContent=tr(mission==='free'?'Start the world again':'Restart mission');});
setLang(store.get('lang','en'));
$('#settingsOpen').onclick=$('#pauseSettings').onclick=openSettings;
$('#cancelSettings').onclick=closeSettings;
$('#quality').onchange=e=>fields(presets[e.target.value]);
$('#applySettings').onclick=()=>{
  const next=$('#quality').value;
  const settings={shadow:+$('#shadows').value,ao:$('#ao').checked,ssr:+$('#reflections').checked,
    exposure:+$('#exposure').value,sharp:+$('#resolution').value};
  store.set('video.'+next,settings);
  store.set('q',next);
  if(next!==level){
    const url=new URL(location.href);url.searchParams.set('q',next);location.replace(url);return;
  }
  Object.assign(preferences,settings);
  Object.assign(Q,settings);
  applyVideo();closeSettings();
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { setPause(true); sound.x && sound.x.suspend(); } else if (sound.x) sound.x.resume(); });
// scale counts drawn pixels per CSS pixel. A phone has about 3 real pixels per CSS pixel, so the limit has to come from
// the real screen: each preset has a budget of pixels, and the picture is then enlarged to the full screen (see FSR in render.js).
function finest() { return Math.min(devicePixelRatio, Math.max(Q.max, Math.sqrt(Q.pixels / (innerWidth * innerHeight)))); }
function wanted() { return devicePixelRatio > 1.5 ? devicePixelRatio * Math.min(1, preferences.sharp) : preferences.sharp; }
function resize() { const w = innerWidth, h = innerHeight; scale = fixed ? wanted() : Math.min(scale, finest()); const full = tempo.plain && !fixed ? scale : Math.max(scale, Math.min(devicePixelRatio, Math.sqrt(3.2e6 / (w * h)))), W = Math.round(w * full), H = Math.round(h * full); if (renderer.domElement.width !== W || renderer.domElement.height !== H) renderer.setSize(W, H, false); pipe.size(w * scale, h * scale, W, H); cam.aspect = w / h; cam.updateProjectionMatrix(); }

/* ------------------------------------------------------------- cameras */
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), qh = new THREE.Quaternion(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
function camera(dt) {
  const afoot = mode === 'play' && human.foot, inside = mode === 'play' && camMode === 0 && !human.foot, ar = cam.aspect; M.house.updateWorldMatrix(true, false); const V = current(), tip = V.tip || [M.x + 5, 0, M.z]; human.own(false); if (human.body) human.root.visible = !inside;
  let fov = 58; if (afoot && footCam && human.act?.kind !== 'board') {
    fov = (ar < 1 ? 78 : 66) + fovAdd; human.own(true); const bob = Math.sin(human.phase * 12.566) * Math.min(.035, human.speed * .011), f = human.act?.kind === 'pick' ? human.tDown : 0; cam.position.set(human.x + Math.cos(human.yaw) * (.10 + f * .3), human.y + human.sink - (human.dip || 0) + 1.66 + bob - f * .7, human.z - Math.sin(human.yaw) * (.10 + f * .3)); eul.set(-look.wp - f * .5, look.wy + Math.PI / 2, 0); cam.quaternion.setFromEuler(eul); sm.init = false;
  } else if (afoot) {
    // Over the shoulder. The camera comes closer rather than going into a wall, a machine or the ground.
    const y = look.wy, p = look.wp, d = look.wd * (ar < 1 ? 1.25 : 1), side = .32 * Math.min(1, d / 3.6); fov = 56; v1.set(human.x + Math.sin(y) * -side, human.y + human.sink * .5 + 1.42 - (human.tDown || 0) * .35, human.z - Math.cos(y) * side); const k = sm.init ? 1 - Math.exp(-dt * 14) : 1; sm.tgt.lerp(v1, k);
    const dx = Math.cos(y) * Math.cos(p), dy = Math.sin(p), dz = -Math.sin(y) * Math.cos(p); let free = d; const list = human.act?.kind === 'board' || human.going ? [] : human.solids(human.x, human.z).filter(o => !o.rail && !(o.r < .5)); for (let q = .4; q <= d; q += .2) { const X = sm.tgt.x + dx * q, Y = sm.tgt.y + dy * q, Z = sm.tgt.z + dz * q; if (Y < M.h(X, Z) + .22 || list.some(o => { if (Y > o.top + .15 || o.low !== undefined && Y < o.low) return false; const a = X - o.x, b = Z - o.z; return o.r ? Math.hypot(a, b) < o.r + .2 : Math.abs(a * o.c - b * o.s) < o.a + .2 && Math.abs(a * o.s + b * o.c) < o.b + .2; })) { free = Math.max(.7, q - .25); break; } }
    look.now = sm.init ? look.now + (free - look.now) * (free < look.now ? 1 - Math.exp(-dt * 25) : 1 - Math.exp(-dt * 4)) : free; cam.position.set(sm.tgt.x + dx * look.now, sm.tgt.y + dy * look.now, sm.tgt.z + dz * look.now); const g = M.h(cam.position.x, cam.position.z) + .2; if (cam.position.y < g) cam.position.y = g; cam.lookAt(sm.tgt); sm.pos.copy(cam.position); sm.init = true;
  } else if (inside && active >= 2) {
    fov = (ar < 1 ? 80 : 68) + fovAdd; V.root.updateWorldMatrix(true, false); cam.position.copy(V.root.localToWorld(v2.copy(V.eye))); cam.position.y += Math.sin(time * 67) * .0009 * (1 + V.strain * 2); V.root.getWorldQuaternion(qh); eul.set(-.24 + look.pitch, look.yaw - Math.PI / 2, 0); cam.quaternion.copy(qh).multiply(new THREE.Quaternion().setFromEuler(eul));
  } else if (inside && active) {
    fov = (ar < 1 ? 80 : 66) + fovAdd; cam.position.copy(T.root.localToWorld(v2.copy(T.eye))); cam.position.y += Math.sin(time * 63) * .0008 * (1 + T.strain * 2); T.root.getWorldQuaternion(qh); const back = T.speed < -.4 || (T.tip01 > .02 && T.w !== 0); eul.set(-.13 + look.pitch, look.yaw - T.steer * .35 - Math.PI / 2, 0); cam.quaternion.copy(qh).multiply(new THREE.Quaternion().setFromEuler(eul));
  } else if (inside) {
    fov = (ar < 1 ? 78 : 64) + fovAdd; v1.set(...tip); M.house.worldToLocal(v1); const by = cl(Math.atan2(-(v1.z + .9), Math.max(1.5, v1.x - .36)), -.42, .1), bp = cl(Math.atan2(v1.y - 2.4, Math.max(2, v1.x - .36)), -.75, .35), k = 1 - Math.exp(-dt * 2.4); sm.yaw += (by * .75 - .04 - sm.yaw) * k; sm.pitch += (bp * .62 - .10 - sm.pitch) * k;
    cam.position.copy(M.house.localToWorld(v2.copy(M.eye))); const j = .0009 * (1 + M.strain * 2); cam.position.y += Math.sin(time * 71) * j; M.house.getWorldQuaternion(qh); eul.set(sm.pitch + look.pitch, sm.yaw + look.yaw - Math.PI / 2, 0); cam.quaternion.copy(qh).multiply(new THREE.Quaternion().setFromEuler(eul));
  } else {
    let yaw, p, d, t; if (mode !== 'play') { yaw = 2.08 + .24*Math.cos(time*.085); p = .22; fov = 44;
      d = ar < 1 ? 13.8/ar : Math.max(13.8, 21/ar);
      const heading = M.yaw + M.swing;
      yaw += heading;
      t = v1.set(M.x + 2.25*Math.cos(heading), M.y + 2.37, M.z - 2.25*Math.sin(heading)); } else if (camMode === 1) { yaw = look.oy + V.yaw + (active ? -.5 : M.swing * .6); p = look.op; d = look.dist * (ar < 1 ? 1.35 : 1); t = v1.set(V.x * .55 + tip[0] * .45, V.y * .55 + tip[1] * .45 + 1.1, V.z * .55 + tip[2] * .45); } else { yaw = look.fy; p = look.fp; d = look.fd * (ar < 1 ? 1.3 : 1); t = v1.set(tip[0], cl(tip[1], -2.5, 5), tip[2]); }
    const k = sm.init ? 1 - Math.exp(-dt * 5) : 1; sm.tgt.lerp(t, k); v2.set(Math.cos(yaw) * Math.cos(p), Math.sin(p), -Math.sin(yaw) * Math.cos(p)).multiplyScalar(d).add(sm.tgt); sm.pos.lerp(v2, sm.init ? 1 - Math.exp(-dt * 9) : 1); sm.init = true; const g = Math.max(M.h(sm.pos.x, sm.pos.z), M.h(sm.pos.x, sm.pos.z, 3) > .02 ? M.h(sm.pos.x, sm.pos.z, 1) : -99); sm.pos.y = Math.max(sm.pos.y, g + .55); cam.position.copy(sm.pos); cam.lookAt(sm.tgt);
  }
  const lift = mode === 'menu' && ar < 1 && innerWidth <= 760 ? .435 : 0;
  const shift = mode === 'menu' && ar > 1 ? -Math.min(6.4, 10/ar) : 0;
  if (Math.abs(cam.fov - fov) > .1 || cam.filmOffset !== shift || cam.projectionMatrix.elements[9] !== -lift) {
    cam.filmOffset = shift;
    cam.fov = fov;
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[9] = -lift;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  cam.updateMatrixWorld(); for (const v of [D, loader, roller, car]) v.inside(inside && V === v); fleetView(inside && !active,inside && active===1); pro.view(inside && !active, inside && active === 1);
}

/* ------------------------------------------------------- cab instruments */
let scrT = 0; const F = (x, s, w = 700) => { x.font = `${w} ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`; };
function drawScreens() {
  MISSIONS.free.target = open?.job?.y ?? 0; MISSIONS.free.name = open?.job?.name || 'Open world'; const { tablet: T, monitor: Mo } = M.screens, x = T.x, w = 384, h = 512, ms = MISSIONS[mission], tip = M.tip; if (!tip) return; const dirx = Math.cos(M.yaw + M.swing), dirz = -Math.sin(M.yaw + M.swing);
  x.fillStyle = '#0b0d10'; x.fillRect(0, 0, w, h); const gr = x.createLinearGradient(0, 34, 0, 270); gr.addColorStop(0, '#c9d6de'); gr.addColorStop(1, '#e8ebe6'); x.fillStyle = gr; x.fillRect(0, 34, w, 236); F(x, 20); x.fillStyle = '#e9ecef'; x.textAlign = 'left'; x.fillText(ms.name, 12, 24); x.textAlign = 'right'; x.fillText(fmt(played), w - 12, 24);
  const S = 27, ox = 62, oy = 178, gy = M.y, X = d => ox + d * S, Y = y => oy - (y - gy) * S; x.save(); x.beginPath(); x.rect(0, 34, w, 236); x.clip(); x.beginPath(); x.moveTo(0, 270); for (let d = -2.3; d < 12.2; d += .2) x.lineTo(X(d), Y(M.h(M.x + dirx * d, M.z + dirz * d))); x.lineTo(w, 270); x.closePath(); x.fillStyle = '#6d4c33'; x.fill();
  x.fillStyle = 'rgba(38,120,190,.75)'; for (let d = -2.2; d < 12.2; d += .1) { const a = M.x + dirx * d, b = M.z + dirz * d, dp = M.h(a, b, 3); if (dp > .03) x.fillRect(X(d), Y(M.h(a, b, 1)), S * .1 + 1, dp * S); } if (mission !== 'free') { x.strokeStyle = '#0f8f3c'; x.setLineDash([9, 6]); x.lineWidth = 3; x.beginPath(); x.moveTo(0, Y(ms.target)); x.lineTo(w, Y(ms.target)); x.stroke(); x.setLineDash([]); }
  const p = M.plane(), pt = q => [X(q[0]), Y(gy + q[1])]; x.fillStyle = '#23262b'; x.fillRect(X(-2.1), Y(gy + .85), 4.1 * S, .85 * S); x.fillStyle = '#d9480f'; x.fillRect(X(-2.5), Y(gy + 2.2), 2 * S, 1.1 * S); x.fillStyle = '#33383f'; x.fillRect(X(-.4), Y(gy + 2.9), 1.7 * S, 1.8 * S); x.lineCap = x.lineJoin = 'round'; x.strokeStyle = '#d9480f'; x.lineWidth = 11; const bm = [.35 + 2.75 * Math.cos(p.a) - .9 * Math.sin(p.a), 1.7 + 2.75 * Math.sin(p.a) + .9 * Math.cos(p.a)]; x.beginPath(); x.moveTo(...pt([.35, 1.7])); x.lineTo(...pt(bm)); x.lineTo(...pt(p.p)); x.stroke(); x.lineWidth = 8; x.beginPath(); x.moveTo(...pt(p.p)); x.lineTo(...pt(p.q)); x.stroke(); x.fillStyle = '#3d444d'; x.beginPath(); for (const q of [[0, 0], [.13, .4], [.52, .82], [.9, .78], [1.4, .3], [1.66, 0]]) x.lineTo(...pt(p.at(...q))); x.fill(); x.restore();
  const hh = tip[1] - ms.target; x.textAlign = 'left'; F(x, 30); x.fillStyle = '#e9ecef'; x.fillText(ms.tab, 18, 312); F(x, 92); x.fillStyle = Math.abs(hh) < .16 ? '#43d17a' : '#4aa8ee'; const s = (hh >= 0 ? '+' : '−') + Math.abs(hh).toFixed(2); x.fillText(s, 14, 398); const tw = x.measureText(s).width; F(x, 38, 500); x.fillText('m', 22 + tw, 398); F(x, 24, 500); x.fillStyle = '#9aa4ae'; x.fillText('Teeth above target level', 18, 430); if (ms.prog) { const g = ms.prog(metrics); x.fillStyle = '#242a31'; x.fillRect(18, 448, w - 36, 16); x.fillStyle = '#43d17a'; x.fillRect(18, 448, (w - 36) * g, 16); F(x, 26); x.fillStyle = '#e9ecef'; x.fillText(ms.unit(metrics), 18, 494); } else { F(x, 26); x.fillStyle = '#e9ecef'; x.fillText(`Lake ${metrics.lake.toFixed(2)} m`, 18, 476); } T.t.needsUpdate = true;
  const y = Mo.x; y.fillStyle = '#090a0c'; y.fillRect(0, 0, 320, 384); y.textAlign = 'left'; F(y, 22); y.fillStyle = '#9aa4ae'; y.fillText('ENGINE', 16, 32); y.fillText('LOAD', 190, 32); F(y, 58); y.fillStyle = '#f2f4f5'; y.fillText(String(Math.round(M.rpm / 10) * 10), 16, 84); y.fillText((M.load * 1.65 + M.wat).toFixed(2), 186, 84); F(y, 22, 500); y.fillText('t', 292, 84); y.fillStyle = '#ef7a1a'; y.fillRect(16, 98, 130 * cl(M.rpm / 1900, 0, 1), 5); y.fillRect(186, 98, 116 * cl(M.load / 1.3, 0, 1), 5);
  [['Fuel', M.fuel, Math.round(M.fuel * 100) + ' %'], ['Coolant', .62 + M.strain * .1, Math.round(78 + M.strain * 6) + ' °C'], ['Hydraulics', .2 + M.hyd * .75, Math.round(60 + M.hyd * 250) + ' bar'], ['Reach', cl((M.plane().q[0]) / 10, 0, 1), M.plane().q[0].toFixed(1) + ' m']].forEach(([a, b, c], i) => { const v = 150 + i * 48; F(y, 25, 600); y.fillStyle = '#c4cbd2'; y.textAlign = 'left'; y.fillText(a, 16, v); y.textAlign = 'right'; y.fillText(c, 304, v); y.fillStyle = '#242a31'; y.fillRect(16, v + 9, 288, 7); y.fillStyle = '#d6dadd'; y.fillRect(16, v + 9, 288 * cl(b, 0, 1), 7); }); y.textAlign = 'left'; F(y, 25); const warn = M.depth > 1.1; y.fillStyle = warn ? '#ff5b3a' : input.drive ? '#ffb020' : '#43d17a'; y.fillText(warn ? 'DEEP WATER' : input.drive ? 'TRAVEL MODE' : 'DIGGING BUCKET', 16, 360); Mo.t.needsUpdate = true;
}

/* ---------------------------------------------------------------- loop */
let falling = [], wetT = 0;
function tickGame(dt) {
  const on = mode === 'play' && !paused; if (!ready || !M.T0) return; const inp = on ? input.read() : { swing: 0, boom: 0, stick: 0, bucket: 0, track: [0, 0], f: 0, t: 0, lift: 0 }; if (input.override) Object.assign(inp, input.override);
  if (!paused) { time += dt; U.time.value = time; const Z = { swing: 0, boom: 0, stick: 0, bucket: 0, track: [0, 0], f: 0, t: 0, lift: 0 }; const at = human.foot ? -1 : active; M.update(dt, at ? Z : inp, fx); T.update(dt, at===1 ? inp : crew?.driving ? crew.inp : Z, fx); D.update(dt,at===2 ? inp : Z);
    loader.update(dt,at===3?inp:Z,fx);roller.update(dt,at===4?inp:Z,fx);if(mission==='free'){car.update(dt,at===5?inp:Z);if(car.crash>3)sound.hit(Math.min(1,car.crash/12),70);}
    if (human.foot) { look.wy -= (inp.bucket || 0) * dt * 2; look.still = (look.still || 0) + dt; if (input.touch && look.still > 1.2 && human.speed > .6 && !footCam) { const q = Math.atan2(Math.sin(human.yaw + Math.PI - look.wy), Math.cos(human.yaw + Math.PI - look.wy)); look.wy += q * Math.min(1, dt * 1.1) * (Math.abs(q) < 2.4 ? 1 : 0); } if (footCam && human.speed < .1 && !human.act) { const q = Math.atan2(Math.sin(look.wy + Math.PI - human.yaw), Math.cos(look.wy + Math.PI - human.yaw)); if (Math.abs(q) > .5) human.yaw += (q - Math.sign(q) * .5) * Math.min(1, dt * 6); } }
    inp.jump = human.hop; human.hop = false; human.update(dt, inp, look.wy);
    trails.update(M,T,D,loader);
    if (falling.length) { for (const t of falling) { t.fall = Math.min(1.52, t.fall + dt * (.15 + t.fall * 1.6)); if (t.fall >= 1.52) t.gone = (t.gone || 0) + dt; } falling = falling.filter(t => (t.gone || 0) < .5); W.trees.write(); }
    places?.update(dt, cam.position, (x, z, c) => M.h(x, z, c), Math.min(1, Math.max(0, (sky.dark - .3) * 2.2)), current()); if (mission === 'free') traffic?.update(dt, cam.position, (x, z, c) => M.h(x, z, c), [M,T,D,loader,roller,car,...human.foot ? [human] : []].filter(v => v.unlocked !== false), d => d < 60 && sound.horn(1 - d / 60)); if (on && mission === 'free') { open.update(dt, metrics); finds.update(dt); }
    people?.update(dt); crew?.step(dt); dock();
    foliageTimer -= dt;
    if (foliageTimer <= 0) { refreshFerns?.(M, cam.position); foliageTimer = .25; }
    follow(current()); const aim = human.foot ? AIM[6] : AIM[active]; aim.yaw = current().yaw + (active || human.foot ? 0 : M.swing); sky.update(dt, mode === 'play' && mission === 'free', current(), aim); if (Math.hypot(cam.position.x - treeAt[0], cam.position.z - treeAt[1]) > 7 || W.trees.changed) { W.trees.changed = false; treeAt = [cam.position.x, cam.position.z]; W.trees.refresh(...treeAt); }
    fx.update(dt, (x, z, c) => M.h(x, z, c), buf.T0, buf.T1, cam, M.tip, Q); loose.update(dt, (x, z, c) => M.h(x, z, c)); placeProps(dt); pump(dt); }
    if (on) { played += dt; $('#load2').textContent = active===5 ? tr('Pickup') : active===3 ? tr('Loader {0} / 2 m³',loader.load.toFixed(2)) : active===4 ? tr('Roller {0} km/h',Math.abs(roller.speed*3.6).toFixed(1)) : active===2 ? tr('Blade {0} cm · {1} km/h',(D.lift*100).toFixed(0),Math.abs(D.speed*3.6).toFixed(1)) : active ? tr('Truck {0} / {1} m³',T.load.toFixed(1),T.cap) + ((mission === 'haul' || T.zone) && T.load > .1 ? (() => { const d = Math.hypot(T.tip[0] - (T.zone || HAUL).x, T.tip[2] - (T.zone || HAUL).z); return d < (T.zone || HAUL).r ? tr('. Tip here') : tr('. Rear is {0} m from the marked area',d.toFixed(0)); })() : '') : tr('Bucket {0} m³, truck {1} m³',M.load.toFixed(1),T.load.toFixed(1)); const M_ = current(); const m = MISSIONS[mission]; if (m.prog) { const g = m.prog(metrics); $('#pbar i').style.width = g * 100 + '%'; $('#pval').textContent = m.unit(metrics); holdT = played > 3 && m.done(metrics) ? holdT + dt : 0; if (holdT > m.hold && !won) { won = true; sound.chime(); const d = store.get('done', {}); if (!d[mission] || played < d[mission]) { d[mission] = played; store.set('done', d); }
      const unlockedNow=!D.unlocked;
      const prize=!loader.unlocked && wins()>=2?'Wheel loader':!roller.unlocked && wins()>=3?'Road roller':'';
      if(wins()>=2 && !loader.unlocked)loader.reset(true);
      if(wins()>=3 && !roller.unlocked)roller.reset(true);
      if(unlockedNow)D.reset(true);
      $('#winT').textContent = tr(MISSIONS[mission].name); $('#winS').textContent = tr('Finished in {0}. Best {1}.',fmt(played),fmt(d[mission]))+(unlockedNow?tr(' Bulldozer unlocked. Press B or tap Dozer.'):prize?tr(' {0} unlocked in Fleet.',tr(prize)):''); $('#win').hidden = false; } }
    if (M_.stuck && (stuckT += dt) > .8) { toast(M_.depth > .9 ? 'Too deep to drive further' : 'The way is blocked. Turn, or level the ground first'); stuckT = -4; } else if (!M_.stuck) stuckT = Math.min(0, stuckT + dt); }
  const near = 1 / (1 + Math.max(0, cam.position.distanceTo(v1.set(GAP.x, -.5, 2)) - 4) * .09); sound.update(dt, human.foot ? { rpm: 0, strain: 0, hyd: 0, digging: 0, spilling: 0, moving: 0, off: 1 } : active ? { ...current(), digging: Math.max(D.digging,M.digging), spilling: Math.max(T.spilling, M.spilling) } : M, paused ? 0 : metrics.flow, near, camMode === 0 && mode === 'play' && !human.foot);
}
let treeAt = [1e6, 0]; const AIM = [{ yaw: 0, f: 1.2, up: 3.2 }, { yaw: 0, f: 3.9, up: 1.3 }, { yaw: 0, f: 2.2, up: 2 }, { yaw: 0, f: 2.6, up: 2.2 }, { yaw: 0, f: 2.6, up: 1.8 }, { yaw: 0, f: 2.6, up: 1 }, { yaw: 0, f: .25, up: 1.74 }];
let stuckT = 0, last = 0, ft = 16;
// Resolution follows what the device can hold. The 75th percentile of 60 frames decides, the screen's own refresh rate is
// taken into account, and a step up that did not hold is not tried again for two minutes, so the picture does not keep changing.
const tempo = { a: [], skip: 40, good: 0, top: 9, tried: 0, screen: 16.7, dark: 0 };
function adapt(raw, now) {
  const m = tempo; if (document.hidden) { m.skip = 20; m.a = []; return; } if (m.skip > 0) { m.skip -= raw > 60 ? 7 : 1; return; } m.a.push(raw); m.sum = (m.a.length > 1 ? m.sum : 0) + raw;
  if (m.a.length < 60 && !(m.a.length > 7 && m.sum > 2000)) return; // a very slow device is not left waiting for 60 frames
  const s = m.a.sort((a, b) => a - b), slow = s[Math.floor(s.length * .74)], hi = finest(), lo = Math.max(.5, hi * (slow > 34 || scale < hi * .54 ? .27 : .55)); m.a = [];
  if (slow > 50 && !m.plain) { m.plain = true; scale = Math.max(lo, scale * .6); m.closed = now; m.good = 0; m.skip = 20; return resize(); } // far too slow: also leave out the enlarging pass
  if (slow > 21 && scale > lo) { if (now - m.tried < 9000) m.top = scale * .99; m.closed = now; scale = Math.max(lo, scale * Math.max(.78, Math.min(.93, Math.sqrt(17 / slow)))); m.good = 0; m.skip = 20; resize(); }
  else if (slow < 18.2 && s[Math.floor(s.length * .94)] < 25) { if (now - (m.closed || 0) > 120000) m.top = 9; const next = Math.min(hi, scale * 1.1); if (++m.good > 3 && next > scale * 1.01 && next < m.top) { m.plain = false; m.good = 0; m.tried = now; m.skip = 20; scale = next; resize(); } } else m.good = 0;
}
// Phones with a 120 Hz screen draw every second refresh: an even 60, half the heat, and so no slowing down after ten minutes.
let beat = 0; const beats = [];
function early(t) { if (!phone) return false; const d = t - beat; beat = t; if (d > 2 && d < 60) { beats.push(d); if (beats.length > 40) beats.shift(); } if (beats.length > 20 && !(tempo.look = ((tempo.look || 0) + 1) % 20)) tempo.screen = [...beats].sort((a, b) => a - b)[10]; return tempo.screen < 10 && t - last < 12.5; }
function frame(t) {
  requestAnimationFrame(frame); if (early(t)) return; const raw = Math.min(250, t - last || 16); last = t; const dt = Math.min(.05, raw / 1000); tickGame(dt); camera(dt); scrT -= dt; if (scrT < 0 && mode === 'play' && !paused) { scrT = camMode ? .5 : .12; drawScreens(); }
  U.eye.value.copy(cam.position); const FV = current(); if (FV.tip) U.focus.value.set(...FV.tip); const f = v1.set(FV.x * .5 + (FV.tip ? FV.tip[0] : FV.x) * .5, FV.y - 1, FV.z * .5 + (FV.tip ? FV.tip[2] : FV.z) * .5), tx = 42 / Q.shadow * 4; f.x = Math.round(f.x / tx) * tx; f.z = Math.round(f.z / tx) * tx; sun.target.position.copy(f); sun.position.copy(U.sunDir.value).multiplyScalar(60).add(f);
  const land = (x, z) => M.T0 ? M.h(x, z) : 0; cullScene(dt, cam, U.sunDir.value, f, land, pipe.h, () => !ready || !car ? [] : [...[M, T, D, loader, roller, car].map(v => v.root), ...(traffic?.cars || []).map(c => c.o), ...props.map(p => p.o)]);
  W.grass.follow(cam.position.x, cam.position.z, 5); W.clods.follow(U.focus.value.x, U.focus.value.z, 2.5, (x, z, r) => soilIn(buf.T0, x, z, r));
  renderer.info.reset(); const quick = Math.abs(FV.speed || 0) > 3; tempo.dark = !quick && Q.half && !tempo.dark; pipe.render(scene, cam, sun, tempo.dark); stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles;
  ft += (raw - ft) * .05; stats.fps = 1000 / ft; if (!fixed) adapt(raw, t);
}
$('#bSound').setAttribute('aria-pressed', !sound.muted);
boot().catch(e => { console.error(e); fail('The game could not load. Check your connection and reload the page.'); });
