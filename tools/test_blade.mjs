import assert from 'node:assert/strict';
import {Sim} from '../js/sim.js';
import {DX,HALF,roadDistance} from '../js/terrain.js';

const sim=new Sim({gapOpen:false});
assert(HALF>=54);
for (const [x,z] of [[0,-45],[45,0],[-45,0],[0,45]]) {
  assert(roadDistance(x,z)<.1);
  assert(Math.abs(sim.H[sim.idx(x,z)]-1.3)<.15);
}
const sum=()=>sim.H.reduce((v,h,i)=>v+(h+sim.M[i])*DX*DX,0);
const initial=sum();
const edge=z=>({a:[-25.7,.63,z],b:[-22.3,.63,z]});
const out={got:0,shoved:0,firm:0};
for (let i=0;i<100;i++) sim.dig(edge(11+i*.08),edge(11.08+i*.08),1,false,[0,1.18],out);
assert.equal(out.got,0);
assert(out.shoved>.1);
assert(Math.abs(sum()-initial)<.001);
console.log('PASS graded road and volume-conserving blade pass',out);

const wet={got:0,shoved:0,firm:0};
const sweep=x=>({a:[x,-3.6,-20.6],b:[x,-3.6,-19.4]});
sim.dig(sweep(0),sweep(.18),1,true,[.55,0],wet);
assert(wet.got>0);
assert(Math.abs(sum()+wet.got-initial)<.001);
console.log('PASS underwater cut conserves sediment and load',wet);
