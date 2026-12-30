// Two shadow maps for one sun: a sharp one around the machine and a wide one for the land behind it. The wide one is redrawn
// a few times a second. A second light carries it, but adds no light: every material asks both maps about the same sun.
import * as THREE from 'three';
import { cull } from './cull.js';
const C = THREE.ShaderChunk.lights_fragment_begin, a = C.indexOf('#pragma unroll_loop_start', C.indexOf('DirectionalLight directionalLight;')), b = C.indexOf('#pragma unroll_loop_end', a);
const tap = i => `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, directionalLightShadows[ ${i} ].shadowIntensity, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
const ONE = `
  directionalLight = directionalLights[ 0 ];
  getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0. ) {
    float sunny = 1.;
  #if NUM_DIR_LIGHT_SHADOWS > 1
    vec2 q0 = abs( vDirectionalShadowCoord[ 0 ].xy / vDirectionalShadowCoord[ 0 ].w - .5 ), q1 = abs( vDirectionalShadowCoord[ 1 ].xy / vDirectionalShadowCoord[ 1 ].w - .5 );
    float w0 = smoothstep( .49, .43, max( q0.x, q0.y ) ), w1 = smoothstep( .495, .40, max( q1.x, q1.y ) );
    if ( w0 < 1. && w1 > 0. ) sunny = mix( 1., ${tap(1)}, w1 );
    if ( w0 > 0. ) sunny = mix( sunny, ${tap(0)}, w0 );
  #else
    sunny = ${tap(0)};
  #endif
    directLight.color *= sunny;
  }
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
`;
export class Wide {
  constructor(scene, size, half) {
    THREE.ShaderChunk.lights_fragment_begin = C.slice(0, a) + ONE + C.slice(b + 23); const L = this.light = new THREE.DirectionalLight(0, 0); L.castShadow = true; L.shadow.mapSize.setScalar(size); Object.assign(L.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 420 }); L.shadow.bias = -.0006; L.shadow.normalBias = .16; L.shadow.radius = 1.4; L.shadow.autoUpdate = false; scene.add(L, L.target);
    this.half = half; this.tx = half * 2 / size * 8; this.n = 0; this.d = new THREE.Vector3(); cull.wide = { cam: L.shadow.camera, at: new THREE.Vector3(1e6, 0, 0), r: half * 1.1 };
  }
  // every: how many frames one picture lasts
  update(cam, sun, y, every) {
    if (this.n-- > 0) return; this.n = every - 1; const L = this.light, d = cam.getWorldDirection(this.d), l = Math.hypot(d.x, d.z) || 1, at = cull.wide.at, k = this.half * .62, s = v => Math.round(v / this.tx) * this.tx; at.set(s(cam.position.x + d.x / l * k), s(y), s(cam.position.z + d.z / l * k));
    L.target.position.copy(at); L.position.copy(sun).multiplyScalar(210).add(at); L.shadow.needsUpdate = true;
  }
}
