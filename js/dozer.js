import * as THREE from 'three';
import {BOUND} from './land.js';
import {piston,blocked} from './fleet.js';
const {sin,cos,abs,min,max}=Math;
const clamp=(x,a,b)=>min(b,max(a,x));

export class Dozer {
  constructor(scene,model,ground) {
    this.ground=ground;
    this.root=new THREE.Group();
    scene.add(this.root);
    this.eye=new THREE.Vector3(-.5,2.42,0);
    this.limits={reach:1.9,half:.9,climb:.62,drop:1,pitch:.52};
    this.attach(model);
    this.reset(false);
  }
  attach(model) {
    if(this.model)this.root.remove(this.model);
    this.model=model;
    this.seated=false;
    this.root.add(model);
    this.blade=model.getObjectByName('blade');
    this.rams=model.waiting||model.isPro?[]:['L','R'].map(side=>piston(model,'blade_ram_'+side));
  }
  // The tinted glass is opaque enough to hide the view from the seat.
  inside(on) {
    if (on === this.seated) return;
    this.seated = on;
    this.model.traverse(o => { if (o.isMesh && o.material.transparent) o.visible = !on; });
  }
  reset(unlocked, grading=false) {
    Object.assign(this,{x:grading?-24:-19,z:grading?9:18,yaw:grading?-Math.PI/2:0,
      lift:.38, speed:0, moving:0, phase:[0,0], strain:0, hyd:0, rpm:800, load:0,
      digging:0, spilling:0, pitch:0, roll:0, cuts:[], stuck:0, depth:0, unlocked, fuel:this.fuel??1});
    this.root.visible=unlocked;
    this.y=this.ground.h(this.x,this.z);
    this.tip=[this.x,this.y,this.z];
  }
  point(f,l) {
    return [this.x+cos(this.yaw)*f+sin(this.yaw)*l,this.z-sin(this.yaw)*f+cos(this.yaw)*l];
  }
  edge() {
    const end=l=>{
      const [x,z]=this.point(2.65,l);
      return [x,this.y+this.lift+2.65*sin(this.pitch)-l*sin(this.roll),z];
    };
    return {a:end(-1.72),b:end(1.72)};
  }
  obst(x,y,z) {
    if(!this.unlocked) return -9;
    const c=cos(this.yaw),s=sin(this.yaw),dx=x-this.x,dz=z-this.z;
    const a=dx*c-dz*s,b=dx*s+dz*c;
    if(abs(b)<1.8 && a>2 && a<2.9) return this.y+this.lift+1.4-y;
    return abs(a)<2.2 && abs(b)<1.35 ? this.y+(abs(a)<1?3.1:1.7)-y : -9;
  }
  trackPts(){
    const points=[];
    for(const side of [-1,1]) for(let j=-7;j<=7;j++) for(const offset of [-.18,.18])
      points.push([...this.point(j*.2,side+offset),this.y]);
    return points;
  }
  update(dt,input) {
    if(!this.unlocked) return;
    const h=(f,l)=>this.ground.h(...this.point(f,l));
    const prev=this.edge(), oldYaw=this.yaw;
    const resistance=clamp(h(2.7,0)-this.tip[1],0,1);
    const up=this.pro?1.35:1;
    let move=input.lift*.65*up;
    if(this.keep!=null){
      if(abs(input.lift)>.05)this.keep=this.tip[1];
      else move=clamp((this.keep-this.tip[1])*9,-1.1,1.1);
    }
    this.lift=clamp(this.lift+move*dt,-.18,1.05);
    this.depth=this.ground.h(this.x,this.z,3);
    const target=input.f*(input.f>0?2.5/(1+(this.pro?1.6:2.4)*resistance):1.85)*up/(1+this.depth);
    this.speed+=clamp(target-this.speed,-dt*2.8,dt*2.8);
    const [nx,nz]=this.point(this.speed*dt,0);
    this.yaw-=input.t*.66*up*dt;
    this.turn=input.t*.66*up;
    this.stuck=max(abs(nx),abs(nz))>BOUND || this.ground.h(nx,nz,3)>1.25 ||
      (abs(this.speed*dt)>1e-5 && blocked(this,nx,nz,Math.sign(this.speed),this.limits)) ||
      this.bump(nx,nz,this.x,this.z,oldYaw);
    if(this.stuck){this.yaw=oldYaw;this.speed=0;}
    else {this.x=nx;this.z=nz;}
    const fl=h(1.35,-1),fr=h(1.35,1),bl=h(-1.35,-1),br=h(-1.35,1);
    const k=1-Math.exp(-dt*11);
    this.y+=((fl+fr+bl+br)/4-this.y)*k;
    this.pitch+=(Math.atan((fl+fr-bl-br)/5.4)-this.pitch)*k;
    this.roll+=(Math.atan((bl+fl-br-fr)/4)-this.roll)*k;
    this.root.position.set(this.x,this.y,this.z);
    this.root.rotation.set(this.roll,this.yaw,this.pitch,'YZX');
    if(this.model.pose) this.model.pose(this,dt);
    else {
      this.blade.rotation.x=-Math.asin((this.lift-.07)/2.6);
      for(const update of this.rams) update();
    }
    const curr=this.edge();
    this.tip=curr.a.map((v,i)=>(v+curr.b[i])/2);
    if(this.speed>.03 && this.lift<.95)
      // soil that slides back behind the edge meets the blade's back and frame and is carried along as well
      for(const o of [0,.4,.8]){const dx=-cos(this.yaw)*o,dz=sin(this.yaw)*o,s=v=>[v[0]+dx,v[1]+o*.05,v[2]+dz],e=q=>({a:s(q.a),b:s(q.b)});this.cuts.push({p:e(prev),c:e(curr),collect:false,push:[cos(this.yaw)*(1.18+o*1.5),-sin(this.yaw)*(1.18+o*1.5)]});}
    this.moving=abs(this.speed)+abs(oldYaw-this.yaw)/dt;
    this.digging=this.speed>0 ? resistance : 0;
    this.phase[0]+=this.speed*dt;
    this.hyd=abs(input.lift);
    this.strain=min(1,.58*abs(input.f)+.5*this.digging+.25*this.hyd);
    this.rpm=810+1050*this.strain;
  }
}
