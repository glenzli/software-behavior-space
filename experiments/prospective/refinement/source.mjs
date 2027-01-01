import assert from 'node:assert/strict';
import { baseRevision, mainFile, printFile, read, sameTokens, sha, supportedSource, tokens } from '../deck/source.mjs';

export const targetRevision = 'bfdcdf914f69473b860e6779c2a73344c19c6219';

const values = source => tokens(source).map(token => token.value);
const canonical = source => JSON.stringify(values(source));
const local = ['grid', 'select_copies'];
const support = ['Result', 'Failure', 'display', 'error', 'fail'];
const fields = ['columns', 'rows', 'content', 'card_id', 'copies'];

function uses(subject, parameter) {
  const body = subject.tokens.indexOf('{');
  assert.ok(body > 0);
  const signature = subject.tokens.slice(0, body);
  const position = signature.indexOf(parameter);
  assert.ok(position >= 0);
  const typed = signature.slice(position, position + 4);
  assert.deepEqual(typed, [parameter, ':', '&', parameter === 'imposition' ? 'Imposition' : 'CardKitRequest']);
  assert.equal(signature.filter(token => token === parameter).length, 1);

  const found = [];
  for (let i = body; i < subject.tokens.length; i++) {
    if (subject.tokens[i] !== parameter) continue;
    assert.equal(subject.tokens[i + 1], '.', 'parameter passed, re-bound, destructured or otherwise escaped');
    const field = subject.tokens[i + 2];
    assert.match(field, /^[a-zA-Z_]\w*$/);
    found.push(field);
  }
  return found.sort();
}

function members(subject) {
  const head = subject.tokens.indexOf('{');
  const types = {};
  for (let i = head; i < subject.tokens.length - 4; i++) {
    if (subject.tokens[i] !== 'pub' || subject.tokens[i + 2] !== ':') continue;
    const end = subject.tokens.indexOf(',', i + 3);
    assert.ok(end > i);
    types[subject.tokens[i + 1]] = subject.tokens.slice(i + 3, end).join('');
  }
  return types;
}

function anchor(source, fragment) {
  const start = source.indexOf(fragment);
  assert.ok(start >= 0 && source.lastIndexOf(fragment) === start, 'expected unique source anchor');
  return { file: printFile, line: source.slice(0, start).split('\n').length, sha256: sha(fragment) };
}

function upperTail(source) {
  const opening = '\nfn imposed_job(';
  const begin = source.indexOf(opening);
  const end = source.indexOf('\n}\n', begin);
  assert.ok(begin >= 0 && end > begin && source.lastIndexOf(opening) === begin);
  const method = source.slice(begin + 1, end + 2);
  const geometry = [
    'let dimensions = grid(imposition)?;',
    'if let Some((columns, rows)) = dimensions { options.fit_grid(composition, columns, rows)?; }',
    'let (columns, rows) = match dimensions { Some(grid) => grid, None => options.grid_dimensions(composition)?, };',
  ].join('\n');
  const select = 'let copies = select_copies(composition, imposition, columns * rows)?;';
  const guard = 'if copies.len().div_ceil(columns * rows) > 256 {\n'
    + '        return Err(fail(\n'
    + '            "print_pages",\n'
    + '            "card_print.page_limit: too many copies or pages",\n'
    + '        ));\n'
    + '    }';
  const count = 'let mut selected_quantities = BTreeMap::<String, u16>::new();\n'
    + '    for (id, _) in &copies {\n'
    + '        *selected_quantities.entry(id.clone()).or_default() += 1;\n'
    + '    }';
  const startTail = method.indexOf(select);
  const returnStart = method.indexOf('    Ok(ImposedJob {', startTail);
  assert.ok(startTail > 0 && returnStart > startTail);
  const bodyStart = method.indexOf('{', method.indexOf('-> Result<ImposedJob>')) + 1;
  assert.equal(canonical(method.slice(bodyStart, startTail)), canonical(geometry));
  const raw = method.slice(startTail, returnStart);
  assert.equal(canonical(raw), canonical([select, guard, count].join('\n')));
  const selection = 'selected_quantities.into_iter().collect()';
  assert.ok(method.includes('selection: ' + selection + ','));
  assert.ok(source.includes('let job = imposed_job(&composition, options, &imposition)?;'));
  assert.ok(source.includes('project.plan_card_print_job_request('));
  assert.ok(source.indexOf('project.plan_card_print_job_request(') >
    source.indexOf('let job = imposed_job(&composition, options, &imposition)?;'));

  const withoutGuard = raw.replace(guard, '');
  assert.notEqual(withoutGuard, raw);
  return {
    original: raw + 'Ok(' + selection + ')',
    without: withoutGuard + 'Ok(' + selection + ')',
    originalAnchor: anchor(source, raw),
    guardAnchor: anchor(source, guard),
    aggregationAnchor: anchor(source, count),
    methodSha256: sha(method),
  };
}

export async function inspect(repo) {
  const versions = [];
  for (const revision of [baseRevision, targetRevision]) {
    const source = await read(repo, revision, printFile);
    const main = await read(repo, revision, mainFile);
    const subjects = supportedSource({ [printFile]: source, [mainFile]: main });
    versions.push({ revision, subjects, source, printSha256: sha(source), mainSha256: sha(main),
      fields: members(subjects.Imposition) });
  }
  const [base, target] = versions;
  assert.ok([...support, 'Content', 'grid'].every(name => sameTokens(base.subjects[name], target.subjects[name])));
  assert.ok(fields.every(name => base.fields[name] && base.fields[name] === target.fields[name]));
  assert.deepEqual(Object.keys(base.fields).sort(), [...fields].sort());
  const useFacts = [];
  for (const version of versions) {
    const gridReads = uses(version.subjects.grid, 'imposition');
    const selectReads = uses(version.subjects.select_copies, 'imposition');
    const compositionReads = uses(version.subjects.select_copies, 'composition');
    assert.deepEqual(gridReads, ['columns', 'rows']);
    assert.deepEqual(selectReads, ['card_id', 'content', 'content', 'copies']);
    assert.deepEqual(compositionReads, ['cards', 'cards']);
    useFacts.push({ revision: version.revision, gridReads, selectReads, compositionReads,
      localSources: Object.fromEntries(local.map(name => [name, {
        file: printFile, line: version.subjects[name].line, sha256: version.subjects[name].source,
      }])), fieldTypes: fields.map(name => [name, version.fields[name]]) });
  }
  const removed = '|| copies.len().div_ceil(capacity) > 256';
  assert.equal(base.subjects.select_copies.code.split(removed).length, 2);
  assert.equal(canonical(base.subjects.select_copies.code.replace(removed, '')),
    canonical(target.subjects.select_copies.code));
  const oldPlan = 'let mut plan = serde_json::to_value(project.plan_card_print_request(source, &options)?)?;';
  const oldCapacity = 'let capacity = columns * rows;';
  const oldSelect = 'let copies = select_copies(&composition, &imposition, capacity)?;';
  const legacyUpper = [oldPlan, oldCapacity, oldSelect].map(fragment => anchor(base.source, fragment));
  assert.ok(legacyUpper[0].line < legacyUpper[1].line && legacyUpper[1].line < legacyUpper[2].line);
  const targetUpper = [
    'let job = imposed_job(&composition, options, &imposition)?;',
    'let plan = project.plan_card_print_job_request(',
  ].map(fragment => anchor(target.source, fragment));
  assert.ok(targetUpper[0].line < targetUpper[1].line);
  const tail = upperTail(target.source);
  const sourceProof = {
    versions: versions.map(({ revision, printSha256, mainSha256 }) => ({ revision, printSha256, mainSha256 })),
    uses: useFacts,
    addedFields: Object.keys(target.fields).filter(name => !fields.includes(name)),
    legacyCap: anchor(base.source, removed),
    legacyUpper, targetUpper,
    targetTail: tail.originalAnchor,
    targetGuard: tail.guardAnchor,
    aggregation: tail.aggregationAnchor,
    methodSha256: tail.methodSha256,
  };
  return { versions, tail, fields, sourceProof };
}

export function countFootprint() {
  const capacities = [...new Set(Array.from({ length: 8 }, (_, i) =>
    Array.from({ length: 8 }, (_, j) => (i + 1) * (j + 1))).flat())].sort((a, b) => a - b);
  const cells = domain => domain.reduce((sum, capacity) => sum + Math.max(0, 4096 - 256 * capacity), 0);
  return {
    allCapacitiesOneTo64: cells(Array.from({ length: 64 }, (_, i) => i + 1)),
    explicitGridDistinctCapacities: capacities,
    explicitGridCells: cells(capacities),
  };
}
