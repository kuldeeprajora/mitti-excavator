// Cheaper light and ground for phones. Measured on a Galaxy S22: the ground took half of every frame, most of it for
// shadow filtering, noise worked out by hand and reflections on dry soil. Each is replaced by something that looks the same.
import * as THREE from 'three';
const S = THREE.ShaderChunk, swap = (n, a, b) => { if (!S[n].includes(a)) { console.warn('lite: shader changed', n); return; } S[n] = S[n].replace(a, b); };
export const lite = { on: false };
export function goLite(U) {
  lite.on = true;
  // four reads, blended by where the point lies between them, instead of seventeen
  swap('shadowmap_pars_fragment', 'if ( frustumTest ) {', `if ( frustumTest ) {
    vec2 p4 = shadowCoord.xy * shadowMapSize - .5, f4 = fract( p4 ), t4 = 1. / shadowMapSize, b4 = ( floor( p4 ) + .5 ) * t4;
    vec2 s4 = mix( vec2( texture2DCompare( shadowMap, b4, shadowCoord.z ), texture2DCompare( shadowMap, b4 + vec2( 0., t4.y ), shadowCoord.z ) ), vec2( texture2DCompare( shadowMap, b4 + vec2( t4.x, 0. ), shadowCoord.z ), texture2DCompare( shadowMap, b4 + t4, shadowCoord.z ) ), f4.x );
    return mix( 1., mix( s4.x, s4.y, f4.y ), shadowIntensity );`);
  // a rough surface mirrors nothing: what it reflects is the light it already gets from all around
  swap('lights_fragment_maps', 'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );', `
    #if defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && defined( RE_IndirectDiffuse )
      if ( material.roughness > .88 ) radiance += iblIrradiance * RECIPROCAL_PI; else
    #endif
    radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
  const n = 256, d = new Uint8Array(n * n); let s = 7; for (let i = 0; i < d.length; i++) { s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0; d[i] = (s ^ s >>> 13) >>> 24; }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.nz = { value: t };
}
// value noise: one read of a picture of random numbers instead of four sums
const VN = /float vn\(vec2 p\)\{[^}]*\}/, QUICK = 'uniform sampler2D nz; float vn(vec2 p){vec2 i=floor(p),f=p-i;f=f*f*(3.-2.*f);return texture2D(nz,(i+f+.5)/256.).r;}';
export const quick = src => lite.on ? src.replace(VN, QUICK) : src;
