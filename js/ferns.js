import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HALF, baseHeight, disturbed, noise } from './terrain.js';

// Four instanced clumps share one diffuse map and one cutout mask.
export async function plantFerns(scene, count, range) {
  const [model, mask] = await Promise.all([
    new GLTFLoader().loadAsync('assets/fern/fern_02_1k.gltf'),
    new THREE.TextureLoader().loadAsync('assets/fern/fern_02_alpha_1k.jpg')
  ]);
  mask.flipY = false;
  const dummy = new THREE.Object3D(), beds = [];
  const rnd = i => noise(i*11,17);
  for (let i=0; i<count; i++) {
    const x = (rnd(i*3)-.5)*112, z = (rnd(i*3+1)-.5)*112;
    if (disturbed(x,z)>.22 || baseHeight(x,z)<-.3) continue;
    for (let j=0; j<5; j++) {
      const k = 10000+i*41+j*7;
      const X = x+4*rnd(k)-2, Z = z+4*rnd(k+1)-2;
      const y = baseHeight(X,Z);
      if (disturbed(X,Z)>.28 || y<-.32) continue;
      beds.push({X,Z,y,scale:.85+1.95*rnd(k+2),angle:rnd(k+3)*6.28});
    }
  }
  const groups = model.scene.children.map((src,index) => {
    const plants = beds.filter((_,i)=>i%4===index);
    src.material.alphaMap = mask;
    src.material.alphaTest = .43;
    src.material.alphaToCoverage = true;
    const mesh = new THREE.InstancedMesh(src.geometry,src.material,plants.length);
    mesh.receiveShadow = true;
    plants.forEach(({X,Z,y,angle,scale},i)=>{
      dummy.position.set(X,y-.045,Z);
      dummy.rotation.y = angle;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);
      mesh.setColorAt(i,new THREE.Color(.55+.22*noise(X,Z),.66,.42));
    });
    scene.add(mesh);
    return {mesh,plants};
  });
  // Draw only the plants near the camera and shrink them towards the limit,
  // so a site full of ferns costs no more than the patch in view.
  const m4 = new THREE.Matrix4();
  for (const g of groups) { g.all = g.mesh.instanceMatrix.array.slice(); g.tint = g.mesh.instanceColor?.array.slice(); g.mesh.frustumCulled = false; }
  return (ground, eye) => {
    for (const {mesh,plants,all,tint} of groups) {
      if (!plants.length) continue;
      let n = 0;
      plants.forEach(({X,Z,y},i)=>{
        const away = Math.hypot(X-eye.x, Z-eye.z);
        if (away > range) return;
        if (Math.max(Math.abs(X),Math.abs(Z)) < HALF-.3 && (Math.abs(ground.h(X,Z)-y) >= .2 || ground.h(X,Z,3) >= .18)) return;
        m4.fromArray(all, i*16);
        const k = Math.min(1, (range-away)/(range*.25));
        for (let e=0; e<12; e++) m4.elements[e] *= k;
        m4.toArray(mesh.instanceMatrix.array, n*16);
        mesh.instanceColor.array.set(tint.subarray(i*3, i*3+3), n*3);
        n++;
      });
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
  };
}
