import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
const sha=b=>createHash('sha256').update(b).digest('hex');
const m=JSON.parse(readFileSync('MANIFEST.json'));
assert.equal(m.compiled_binaries,0);
function files(d=''){return readdirSync(d||'.',{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(d+e.name+'/'):[d+e.name]);}
assert.deepEqual(files().sort(),[...Object.keys(m.files),'MANIFEST.json'].sort());
for(const [p,f] of Object.entries(m.files)){
 assert(!p.startsWith('/')&&p.split('/').every(v=>v&&v!=='.'&&v!=='..')&&!p.includes('\\'));
 assert(lstatSync(p).isFile());const b=readFileSync(p);assert.equal(b.length,f.bytes);assert.equal(sha(b),f.sha256,p);
}
console.log('PASS manifest '+Object.keys(m.files).length+' sealed files');
