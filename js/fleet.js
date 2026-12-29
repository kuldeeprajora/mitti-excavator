import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// True when the chassis would climb a wall, tip nose-up past its limit or drop off an edge.
// The check only looks in the direction of travel, so the way back always stays open.
export function blocked(v, x, z, dir, {reach, half, climb, drop, pitch}) {
  const c = Math.cos(v.yaw), s = Math.sin(v.yaw), rise = Math.sin(v.pitch)*dir;
  if (v.pitch*dir > pitch) return true;
  let top = -99, low = 99;
  for (const f of [reach, reach-.45]) for (const l of [-half, half]) {
    const d = v.ground.solid(x+c*f*dir+s*l, z-s*f*dir+c*l) - (v.y+f*rise);
    top = Math.max(top, d); low = Math.min(low, d);
  }
  return top > climb || low < -drop;
}

// Stands in for a model that is still downloading. Parts are created on request.
export function placeholder() {
  const group = new THREE.Group(), parts = {};
  group.waiting = true;
  group.getObjectByName = name => {
    if (!parts[name]) group.add(parts[name] = new THREE.Group());
    return parts[name];
  };
  return group;
}

export const FLEET = ['excavator','dump-truck','bulldozer','wheel-loader','road-roller'];
export async function loadFleet(renderer, names = FLEET) {
  const ktx = new KTX2Loader().setTranscoderPath('vendor/addons/libs/basis/').detectSupport(renderer);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).setKTX2Loader(ktx);
  try {
    return await Promise.all(names.map(async name=>{
      const model = (await loader.loadAsync('assets/'+name+'.glb')).scene;
      model.rotation.y = Math.PI/2;
      model.traverse(o=>{
        if (!o.isMesh) return;
        // A transmissive material makes three.js draw the whole scene twice per frame.
        // Plain tinted glass looks the same here and costs nothing extra.
        const m = o.material;
        if (m.transmission > 0) {
          m.transmission = 0;
          if (m.name === 'glass') Object.assign(m, {transparent:true, opacity:.42, depthWrite:false, roughness:.08});
          m.needsUpdate = true;
        }
        o.castShadow = !o.material.transparent;
        o.receiveShadow = true;
      });
      return model;
    }));
  } finally { ktx.dispose(); }
}

// A telescoping pair has two fixed pins on different moving assemblies.
// Rotate each half from its bind direction towards the opposite pin.
export function piston(model, name) {
  const barrel = model.getObjectByName(name+'_barrel'), rod = model.getObjectByName(name+'_rod');
  const direction = (a,b) => a.parent.worldToLocal(b.getWorldPosition(new THREE.Vector3())).sub(a.position).normalize();
  const start = direction(barrel,rod), end = direction(rod,barrel);
  return ()=>{
    barrel.quaternion.setFromUnitVectors(start,direction(barrel,rod));
    rod.quaternion.setFromUnitVectors(end,direction(rod,barrel));
  };
}

export function installFleet([excavator,truck], M,T,P) {
  // Keep the working instrument panels, shovel, linkage and simulated belts.
  const house = excavator.getObjectByName('upper_body');
  for(const child of [...house.children]) if (/^boom/.test(child.name)) child.removeFromParent();
  house.rotation.y = Math.PI/2;
  M.house.add(house);
  M.boomG.traverse(o=>{if(o.material?.name==="paint") o.material.color.setRGB(.91,.52,.076);});
  const cab = [P.house,P.cab,P.cabglass,P.interior,P.tablet,P.monitor,...M.joys,...M.levers];
  const old = [P.truck,P.truckglass,T.swG,T.cb,T.cr,...T.wheels];
  const box = [];
  P.bed.traverse(o=>{ if(o.isMesh && o!==T.fill && o!==T.lumps) box.push(o); });
  T.boxOld=box;
  truck.scale.set(.94,.87,.82);
  truck.position.x=.10;
  T.root.add(truck);
  const bed = truck.getObjectByName('bed'), wheels = [];
  for(const axle of ['F','M','R']) for(const side of ['L','R'])
    wheels.push(truck.getObjectByName('wheel_'+axle+side));
  const hydraulics = ['L','R'].map(s=>piston(truck,'hoist_ram_'+s));
  return (inExcavator,inTruck)=>{
    house.visible = !inExcavator;
    for(const part of cab) part.visible = inExcavator;
    truck.visible = !inTruck;
    for(const part of old) part.visible = inTruck;
    for(const part of box) part.visible = inTruck;
    bed.rotation.x = -T.tip01*.92;
    wheels.forEach((wheel,i)=>{
      wheel.rotation.order='YXZ';
      wheel.rotation.y=i<2 ? -T.steer : 0;
      wheel.rotation.x=T.spin*.84;
    });
    if(!inTruck) for(const update of hydraulics) update();
  };
}
