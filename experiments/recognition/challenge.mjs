import assert from 'node:assert/strict';

// Independent projection check. Use concrete encodings on basis pairs, not
// the issuer's set-inclusion test. Does not validate the source frontend.
function basisCheck(answer, leftKey, rightKey, domain) {
  const violates = (x, y) => leftKey(x) === leftKey(y) && rightKey(x) !== rightKey(y);
  const base = Object.fromEntries(domain.map(({ path, type }) =>
    [path, type === 'optional-string' ? null : 'ordinary']));
  const broken = [];
  for (const { path } of domain) {
    if (violates(base, { ...base, [path]: '' })) broken.push(path);
  }
  assert.deepEqual([...answer.missing].sort(), broken.sort(), '单坐标扰动与前提差集不符');
  if (!broken.length) {
    assert.equal(answer.verdict, 'PROVED');
    assert.equal(answer.witness, null);
    return;
  }
  assert.equal(answer.verdict, 'COUNTEREXAMPLE');
  const { left, right, field } = answer.witness;
  for (const point of [left, right]) {
    assert.deepEqual(Object.keys(point).sort(), Object.keys(base).sort());
    for (const { path, type } of domain) {
      assert(typeof point[path] === 'string' || (type === 'optional-string' && point[path] === null));
    }
  }
  assert.deepEqual(Object.keys(base).filter(key => left[key] !== right[key]), [field]);
  assert(violates(left, right), '给出的见证不能区分两个投影');
}

export function challenge(records, contract, certificates) {
  const counts = { proved: 0, refuted: 0, unknown: 0, pairs: 0 };
  for (const [i, record] of records.entries()) {
    const certificate = certificates[i];
    assert.equal(certificate.id, record.id);
    for (const [j, proof] of certificate.sites.entries()) {
      const site = record.sites?.[j];
      const eligible = proof.verdict === 'QUALIFIED' && site?.fields?.length
        && site.fields.every(path => contract.domain.some(d => d.path === path))
        && new Set(site.fields).size === site.fields.length
        && (site.encoding === 'json-tuple' || (site.encoding === 'direct' && site.fields.length === 1));
      assert.equal(proof.views.length, contract.views.length);
      for (const [k, view] of contract.views.entries()) {
        const item = proof.views[k];
        assert.equal(item.id, view.id);
        const answers = [item.observationImpliesKey, item.keyImpliesObservation];
        if (!eligible) {
          for (const answer of answers) assert.equal(answer.verdict, 'UNKNOWN');
          counts.unknown += 2;
          continue;
        }
        const observe = point => JSON.stringify(view.fields.map(path => point[path]));
        const physical = point => site.encoding === 'direct'
          ? point[site.fields[0]] : JSON.stringify(site.fields.map(path => point[path]));
        basisCheck(answers[0], observe, physical, contract.domain);
        basisCheck(answers[1], physical, observe, contract.domain);
        counts.pairs += 2 * contract.domain.length;
        for (const answer of answers) counts[answer.verdict === 'PROVED' ? 'proved' : 'refuted']++;
      }
    }
  }
  return counts;
}
