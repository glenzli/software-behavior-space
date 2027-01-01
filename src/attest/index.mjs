import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { record } from '../compile/ir.mjs';
import { check } from '../region/check.mjs';
import { format, graphInput, queryInput, same } from '../region/input.mjs';
import { checkLocalEquations, kinds, readRows } from './equation.mjs';

const scopeFields = ['source', 'requirement', 'observations', 'assumptions', 'domain'];
const certificateFields = ['format', 'graph', 'query', 'counts', 'distances', 'blocks', 'coverage', 'projections', 'local'];

function readScope(scope) {
  record(scope, scopeFields, '外部证据锚');
  return Object.fromEntries(scopeFields.map(field => {
    const digest = scope[field];
    assert(typeof digest === 'string' && /^[0-9a-f]{64}$/i.test(digest), '外部证据锚无效 ' + field);
    return [field, digest.toLowerCase()];
  }));
}

function readCertificate(graph, raw, certificate, scope) {
  record(certificate, certificateFields, '证书');
  assert.equal(certificate.format, format);
  const model = graphInput(graph);
  const query = queryInput(model, raw);
  same(certificate.graph, { identity: model.identity, sha256: model.sha256 }, '证书细图绑定不同');
  same(certificate.query, query, '证书问题绑定不同');
  const rows = readRows(model, query.horizon, certificate.distances);
  const counts = { states: rows.length, actions: model.actions.length, fields: model.fields.length,
    edges: model.explicit, missing: model.missing, safe: 0, bad: 0, unknown: 0 };
  for (const row of rows) counts[row.verdict]++;
  same(certificate.counts, counts, '起点计数与距离证书不同');
  const proof = [certificate.blocks, certificate.coverage, certificate.projections, certificate.local];
  return { model, query, scope, rows, proof };
}

function sameProjectionInputs(before, current) {
  const { model, query, rows } = current;
  if (before.rows.length !== rows.length || !isDeepStrictEqual(before.model.fields, model.fields)
      || !isDeepStrictEqual(before.query.observe, query.observe) || !isDeepStrictEqual(before.query.costs, query.costs)) return false;
  return model.rows.every(({ id, values }, index) => {
    const prior = before.model.stateIndex.get(id);
    return prior !== undefined && rows[index].verdict === before.rows[prior].verdict
      && values.every((value, column) => Object.is(value, before.model.rows[prior].values[column]));
  });
}

function fullReason(before, current, rejected) {
  if (!before) return rejected ? 'recovery' : 'initial';
  if (!sameProjectionInputs(before, current)) return 'projection-input';
  // Compare the complete checked evidence. A matching digest, or just a
  // matching list of conclusions, does not establish the original witnesses.
  if (!isDeepStrictEqual(before.proof, current.proof)) return 'projection-proof';
  return null;
}

// The caller establishes what each external anchor says about the new graph.
// This verifier checks the finite mathematical claim within that supplied scope.
export function createVerifier() {
  let previous;
  let rejected = false;
  return (graph, query, certificate, scope) => {
    try {
      const current = readCertificate(graph, query, certificate, readScope(scope));
      const states = current.rows.length;
      const reason = fullReason(previous, current, rejected);
      const full = reason !== null;
      let distances;
      if (full) {
        check(graph, query, certificate);
        distances = Object.fromEntries(kinds.map(terminal => [terminal, { checked: states, reused: 0, rebound: 0 }]));
        current.proof = structuredClone(current.proof);
      } else {
        distances = checkLocalEquations(current, previous);
        current.proof = previous.proof;
      }
      const binding = { changed: scopeFields.filter(field => previous?.scope[field] !== current.scope[field]),
        graphChanged: previous?.model.sha256 !== current.model.sha256,
        queryChanged: previous?.query.sha256 !== current.query.sha256 };
      previous = current;
      rejected = false;
      return { mode: full ? 'full' : 'incremental', reason, binding, distances, states,
        projection: { reused: !full, masksChecked: full ? current.model.masks : 0 } };
    } catch (error) {
      previous = undefined;
      rejected = true;
      throw error;
    }
  };
}
