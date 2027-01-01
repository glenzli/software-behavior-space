import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';
const repo=process.env.SBS_REPO_ROOT??'/Users/g4i/lab/code-formalization';
const arc=process.env.SBS_RETRY_ARCHIVE??'/tmp/sbs-sol-shadow-retry-jan1.6Tx2gkhj';
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const raw=fs.readFileSync(arc+'/artifact.json'),a=JSON.parse(raw),auth=a.evidenceMap.authority;
const {jsonDigest}=await import(pathToFileURL(repo+'/src/transfer/challenge.mjs').href);
for(const [p,h] of Object.entries(auth.repoFiles))assert.equal(sha(fs.readFileSync(repo+'/'+p)),h);
const plan=fs.readFileSync(repo+'/experiments/retry/shadow/plan.json'),evidence=fs.readFileSync(repo+'/experiments/retry/shadow/evidence.json');
const p=JSON.parse(plan),e=JSON.parse(evidence);
for(const [o,expected] of [[p,auth.planSeal],[e,auth.evidenceSeal]]){const {seal,...rest}=o;assert.equal(seal,expected);assert.equal(jsonDigest(rest),seal)}
assert.equal(jsonDigest(p.models.controller),auth.controllerIR);assert.equal(e.plan,p.seal);
assert.equal(jsonDigest(a.evidenceMap),a.cases[0].graph.identity);
for(const c of a.cases)assert.equal(jsonDigest(c.graph),c.graphDigest);
console.log(JSON.stringify({status:'ARCHIVED_CANONICAL_HASH_BINDING',artifact_sha256:sha(raw),plan_sha256:sha(plan),native_evidence_sha256:sha(evidence),plan_seal:p.seal,evidence_seal:e.seal,controller_ir:auth.controllerIR,evidence_map_digest:jsonDigest(a.evidenceMap)},null,2));
