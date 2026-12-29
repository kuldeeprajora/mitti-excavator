import * as THREE from 'three';
import { HALF } from './terrain.js';
import { piston } from './fleet.js';
import {clodGeo} from './world.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const {sin,cos,abs}=Math;

export class YardMachine {
  constructor(scene,model,ground,roller=false) {
    this.roller=roller;
    this.ground=ground;
    this.root=new THREE.Group();
    scene.add(this.root);
    this.root.add(model);
    const part=name=>model.getObjectByName(name);
    this.wheels=(roller?['drum_F','drum_R']:['wheel_FL','wheel_FR','wheel_RL','wheel_RR']).map(part);
    this.front=part('front_frame');
    if(!roller){
      this.arms=part('lift_arms');
      this.bucket=part('bucket');
      this.rams=['lift_ram_L','lift_ram_R','tilt_ram'].map(name=>piston(model,name));
      this.soil=new THREE.Mesh(clodGeo(3,4),new THREE.MeshStandardMaterial({color:0x69432a,roughness:1}));
      this.soil.position.set(0,.45,.45);
      this.soil.receiveShadow=this.soil.castShadow=true;
      this.bucket.add(this.soil);
    }
    this.reset(false);
  }
  reset(unlocked){
    Object.assign(this,{unlocked,x:this.roller?-14:24,z:this.roller?-45:32,yaw:0,
      speed:0,steer:0,moving:0,pitch:0,roll:0,lift:0,tilt:0,load:0,cuts:[],marks:[],
      moisture:0,hyd:0,spilling:0,digging:0,strain:0,phase:[0,0],rpm:800,stuck:false});
    this.root.visible=unlocked;
    this.y=this.ground.h(this.x,this.z);
    this.tip=[this.x,this.y,this.z];
    this.last=null;
  }
  point(f,l){
    return [this.x+cos(this.yaw)*f+sin(this.yaw)*l,this.z-sin(this.yaw)*f+cos(this.yaw)*l];
  }
  obst(x,y,z){
    if(!this.unlocked)return -9;
    const dx=x-this.x,dz=z-this.z;
    return abs(dx*cos(this.yaw)-dz*sin(this.yaw))<2.9 && abs(dx*sin(this.yaw)+dz*cos(this.yaw))<1.45 ? this.y+3-y:-9;
  }
  update(dt,input,fx){
    if(!this.unlocked)return;
    const h=(f,l)=>this.ground.h(...this.point(f,l));
    this.steer+=clamp(-input.t*.48-this.steer,-dt,dt);
    const target=input.f*(this.roller?3.4:4.6)/(1+this.load*.23);
    this.speed+=clamp(target-this.speed,-dt*3.6,dt*3.6);
    const step=this.speed*dt,[x,z]=this.point(step,0);
    this.stuck=Math.max(abs(x),abs(z))>HALF-5||this.ground.h(x,z,3)>.85||this.bump(x,z,this.x,this.z);
    if(this.stuck)this.speed=0;
    else {this.x=x;this.z=z;this.yaw+=step*Math.tan(this.steer)/3.4;}
    const fl=h(1.7,-1),fr=h(1.7,1),bl=h(-1.7,-1),br=h(-1.7,1);
    const k=this.last?1-Math.exp(-dt*14):1;
    this.y+=((fl+fr+bl+br)/4-this.y)*k;
    this.pitch+=(Math.atan((fl+fr-bl-br)/6.8)-this.pitch)*k;
    this.roll+=(Math.atan((fl+bl-fr-br)/4)-this.roll)*k;
    this.root.position.set(this.x,this.y,this.z);
    this.root.rotation.set(this.roll,this.yaw,this.pitch,'YZX');
    this.front.rotation.y=this.steer;
    this.moving=abs(this.speed);
    for(const wheel of this.wheels)wheel.rotation.x+=this.speed*dt/(this.roller?.6:.82);
    this.strain=abs(input.f)*.7;
    this.rpm=800+1100*this.strain;
    this.phase[0]+=this.speed*dt;
    if(this.roller){
      const [tx,tz]=this.point(1.72,0);
      this.tip=[tx,this.y,tz];
      if(this.moving>.03)for(const wheel of this.wheels)for(let i=-5;i<=5;i++){
        const v=wheel.localToWorld(new THREE.Vector3(i*.17,0,0));
        this.marks.push([v.x,v.z,v.y-.6]);
      }
      this.last=this.tip;
      return;
    }
    this.lift=clamp(this.lift+input.lift*dt*.52,-.105,1.17);
    this.tilt=clamp(this.tilt+input.bucket*dt*1.12,-.55,1.24);
    this.arms.rotation.x=-this.lift;
    this.bucket.rotation.x=this.lift+this.tilt;
    this.hyd=Math.max(abs(input.lift),abs(input.bucket));
    for(const ram of this.rams)ram();
    const lip=x=>this.bucket.localToWorld(new THREE.Vector3(x,-.46,1.26)).toArray();
    const edge={a:lip(-1.35),b:lip(1.35)};
    this.tip=lip(0);
    if(this.last && this.speed>.03 && this.tilt<.3 && this.lift<.5)
      this.cuts.push({p:this.last,c:edge,collect:true,push:[cos(this.yaw),-sin(this.yaw)]});
    this.last=edge;
    this.spilling=0;
    if(this.tilt>.34 && this.load>0){
      const flow=Math.min(this.load,(this.tilt-.34)*dt*3);
      this.load-=flow;
      this.spilling=1;
      fx.spill(edge.a,edge.b,flow,[(this.speed+.7)*cos(this.yaw),-.25,-(this.speed+.7)*sin(this.yaw)],.0026,this.moisture);
    }
    this.soil.visible=this.load>.01;
    this.soil.scale.set(1.32,.54*this.load/2,.65);
  }
}
