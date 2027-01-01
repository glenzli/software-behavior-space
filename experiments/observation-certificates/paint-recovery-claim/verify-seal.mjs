import assert from 'node:assert/strict';
import { readFileSync,readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const F=JSON.parse(readFileSync('MANIFEST.json'));
assert.equal(F.format,'sbs.portable-source-effect-experiment/1');
assert.deepEqual(readdirSync('.').sort(),[...Object.keys(F.files),'MANIFEST.json'].sort());
for(const [f,v] of Object.entries(F.files)){
  const b=readFileSync(f);assert.equal(b.length,v.bytes,f);assert.equal(sha(b),v.sha256,f);
}
const B=JSON.parse(readFileSync('source-boundary.json')),raw=readFileSync('recovery.rs');
assert.equal(sha(raw),B.source_sha256);
const lines=raw.toString().match(/[^\n]*\n|[^\n]+$/g);
for(const r of B.spans){
  const b=Buffer.from(lines.slice(r.start-1,r.end).join(''));
  assert.equal(b.toString(),r.exact_text);assert.equal(sha(b),r.sha256);
}
console.log(JSON.stringify({sealedFiles:Object.keys(F.files).length,binaries:0,sourceBoundarySpans:B.spans.length,integrity:'PASS'},null,2));
