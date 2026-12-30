import * as THREE from 'three';
import { HALF, ORG } from './terrain.js';

// Fine relief lives separately from the 20 cm soil grid. R stores tread depth,
// G the elevation at contact, so cuts and fresh fill hide old impressions.
export class Trails {
  constructor(size) {
    this.size = size;
    this.scale = size / (2 * HALF);
    this.data = new Uint8Array(size * size * 2);
    this.map = new THREE.DataTexture(this.data, size, size, THREE.RGFormat);
    this.map.wrapS = this.map.wrapT = THREE.RepeatWrapping;
    this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
    this.reset();
  }
  reset() {
    this.data.fill(0);
    this.map.needsUpdate = true;
    this.previous = new Map();
    this.pending = false;
    this.nextUpload = 0;
  }
  // The map wraps around, so moving the window only has to clear the strips that come into view.
  shift(ox, oz) {
    const n = this.size, s = this.scale, wipe = (a, b, row) => { for (let q = Math.floor(a*s); q < b*s; q++) { const m = (q%n+n)%n; if (row) this.data.fill(0, m*n*2, (m+1)*n*2); else for (let j = 0; j < n; j++) this.data[(j*n+m)*2] = 0; } };
    const dx = ox-ORG.x, dz = oz-ORG.z;
    if (Math.abs(dx) >= 2*HALF || Math.abs(dz) >= 2*HALF) this.data.fill(0);
    else { if (dx) wipe(dx > 0 ? ORG.x+HALF : ox-HALF, dx > 0 ? ox+HALF : ORG.x-HALF); if (dz) wipe(dz > 0 ? ORG.z+HALF : oz-HALF, dz > 0 ? oz+HALF : ORG.z-HALF, true); }
    this.map.needsUpdate = true;
  }
  stamp(x, z, yaw, tyre, ground) {
    const s = this.scale, n = this.size, c = Math.cos(yaw), d = Math.sin(yaw);
    const u = x * s, v = z * s, r = Math.ceil(s * (tyre ? .23 : .37));
    for (let j = Math.floor(v)-r; j <= v+r; j++) {
      for (let i = Math.floor(u)-r; i <= u+r; i++) {
        const dx = (i+.5-u)/s, dz = (j+.5-v)/s;
        const a = Math.abs(dx*d + dz*c), b = dx*c - dz*d;
        if (a > (tyre ? .17 : .32) || Math.abs(b) > .105) continue;
        const groove = tyre ? Math.abs(b + .55*a - .05) < .043 : Math.abs(b) < .042;
        const k = 2*(((j%n+n)%n)*n+(i%n+n)%n);
        this.data[k] = groove ? 245 : 86;
        this.data[k+1] = THREE.MathUtils.clamp(Math.round((ground.h(x+dx,z+dz)+6)*20),0,255);
      }
    }
  }
  // one boot: a sole and a heel, about 30 cm long
  boot(x, z, yaw, ground) {
    if (Math.abs(x-ORG.x) > HALF-1 || Math.abs(z-ORG.z) > HALF-1) return;
    const s = this.scale, n = this.size, c = Math.cos(yaw), d = Math.sin(yaw), u = x*s, v = z*s, r = Math.ceil(s*.18);
    for (let j = Math.floor(v)-r; j <= v+r; j++) for (let i = Math.floor(u)-r; i <= u+r; i++) {
      const dx = (i+.5-u)/s, dz = (j+.5-v)/s, a = Math.abs(dx*d + dz*c), b = dx*c - dz*d;
      if (a > .062 || Math.abs(b) > .155) continue;
      const k = 2*(((j%n+n)%n)*n+(i%n+n)%n);
      this.data[k] = b < -.03 && b > -.075 ? 60 : 170;
      this.data[k+1] = THREE.MathUtils.clamp(Math.round((ground.h(x+dx,z+dz)+6)*20),0,255);
    }
    this.pending = true;
  }
  follow(key, vehicle, forward, lateral, steer, ground) {
    if (Math.abs(vehicle.x-ORG.x) > HALF-4 || Math.abs(vehicle.z-ORG.z) > HALF-4) { this.previous.delete(key); return false; }
    const {x,z,yaw} = vehicle, c = Math.cos(yaw), s = Math.sin(yaw);
    const X = x + forward*c + lateral*s, Z = z - forward*s + lateral*c;
    const prev = this.previous.get(key) || [X,Z];
    const length = Math.hypot(X-prev[0], Z-prev[1]);
    if (length < .207) { this.previous.set(key,prev); return false; }
    if (length > 6) { this.previous.set(key,[X,Z]); return false; }
    const steps = Math.floor(length/.207);
    for (let i=1; i<=steps; i++) {
      const t = i*.207/length;
      const px = prev[0]+(X-prev[0])*t, pz = prev[1]+(Z-prev[1])*t;
      if (Math.abs(ground.h(px,pz) - (vehicle.y + forward*Math.sin(vehicle.pitch) - lateral*Math.sin(vehicle.roll))) < .32)
        this.stamp(px,pz,yaw+steer,vehicle.wheels !== undefined,ground);
      if (i===steps) this.previous.set(key,[px,pz]);
    }
    return true;
  }
  update(machine,truck,dozer,loader) {
    let dirty = false;
    for (const side of [-1,1]) {
      // Both ends follow actual chassis motion, including turns in place.
      for (const end of [-1,1])
        dirty = this.follow(side*10+end,machine,end*1.75,side*1.2,0,machine) || dirty;
    }
    if(dozer.unlocked) for(const side of [-1,1]) for(const end of [-1,1])
      dirty=this.follow(100+side*10+end,dozer,end*1.42,side,0,machine)||dirty;
    for (const wheel of truck.wheels) {
      const {x,z,steer} = wheel.userData;
      dirty = this.follow(wheel,truck,x,z,steer ? -truck.steer : 0,machine) || dirty;
    }
    if(loader.unlocked) for(const end of [-1,1]) for(const side of [-1,1])
      dirty=this.follow(200+side*10+end,loader,end*1.7,side*1.02,end>0 ? loader.steer : 0,machine)||dirty;
    // Batch the axles into one upload, even at high driving speed.
    this.pending ||= dirty;
    const now = performance.now();
    if (this.pending && now >= this.nextUpload) {
      this.map.needsUpdate = true;
      this.pending = false;
      this.nextUpload = now + 90;
    }
  }
}
