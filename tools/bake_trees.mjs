// Rebuilds assets/trees_col.webp and assets/trees_nor.webp from the 3D tree models.
// Needs a Chrome started with --remote-debugging-port=9333, the site on http://localhost:8123 and Python with Pillow.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const names = ['scots-pine', 'grey-alder', 'plane-tree', 'umbrella-acacia'], t = await (await fetch('http://127.0.0.1:9333/json/new?about:blank', { method: 'PUT' })).json(), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r); let id = 0; const w = {}; ws.onmessage = e => { const m = JSON.parse(e.data); w[m.id]?.(m); };
const send = (method, params = {}) => new Promise(r => { w[++id] = r; ws.send(JSON.stringify({ id, method, params })); }), ev = async x => { const r = await send('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description); return r.result.result.value; };
await send('Page.enable'); await send('Page.navigate', { url: 'http://localhost:8123/tools/bake_trees.html' }); for (let i = 0; i < 100 && !await ev('window.ready||0').catch(() => 0); i++) await new Promise(r => setTimeout(r, 100));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'trees-')), A = [], B = [], size = []; for (const n of names) { const r = await ev(`bake('${n}')`); A.push(Buffer.from(r.col, 'base64')); B.push(Buffer.from(r.nor, 'base64')); size.push([r.rad, r.y0, r.y1].map(v => +v.toFixed(3))); }
fs.writeFileSync(dir + '/c', Buffer.concat(A)); fs.writeFileSync(dir + '/n', Buffer.concat(B)); execFileSync('python3', ['-c', `from PIL import Image
import sys
d=sys.argv[1]
Image.frombytes('RGBA',(2048,2048),open(d+'/c','rb').read()).save('assets/trees_col.webp',quality=86,exact=True,method=6)
Image.frombytes('RGBA',(2048,2048),open(d+'/n','rb').read()).convert('RGB').save('assets/trees_nor.webp',quality=82,method=6)`, dir]); console.log('radius, bottom, top:', JSON.stringify(size)); await fetch('http://127.0.0.1:9333/json/close/' + t.id); ws.close(); process.exit(0);
