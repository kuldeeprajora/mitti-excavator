// Second worker: prepares ground ahead of the machine so the simulation never waits for it.
import { makeChunk, FRESH, CELLS } from './chunk.js';
const SZ = FRESH.length * CELLS;
onmessage = ({ data }) => { const port = data.port; port.onmessage = ({ data: m }) => {
  const out = new Float32Array(m.list.length * SZ); m.list.forEach(([I, J], n) => makeChunk(I, J, out, n * SZ)); port.postMessage({ org: m.org, epoch: m.epoch, list: m.list, out }, [out.buffer]);
}; };
