import { git, hash } from '../blind/native.mjs';
import assert from 'node:assert/strict';
export const name = 'semantic_search_controller';
const files = [name + '.cpp', name + '.hpp', 'backend/semantic_search_types.hpp'];
const root = 'apps/desktop/src/';
const end = 'cbc18af56eeef1a584e92fabc4081fe6d8af2423';
export function revisions() {
  const chain = git('rev-list', '--reverse', '--first-parent', end).split('\n');
  const refs = new Set([
    ...git('rev-list', '--first-parent', end, '--', ...files.map((f) => root + f)).split('\n'),
    end,
  ]);
  const rows = chain.flatMap((sha, i) => (refs.has(sha) ? [{ sha, n: i + 1 }] : []));
  assert.deepEqual(
    rows.map((r) => r.n),
    [352, 353, 493, 559, 651],
  );
  return rows;
}
export function sources({ sha }) {
  assert.match(sha, /^[a-f0-9]{40}$/);
  return Object.fromEntries(files.map((f) => [f, git('show', sha + ':' + root + f) + '\n']));
}

// Only admit the value types used by this pinned controller. In particular
// a QObject, live future or callable is not a restorable value.
export function schema(header) {
  const fields = {},
    excluded = [];
  const names = header.match(/enum class State \{([^}]+)}/)[1].match(/\w+/g);
  const members = header.slice(header.indexOf('    Runner runner_'));
  for (const [, type, key] of members.matchAll(/^    (\S+) (\w+_)(?:\s*=.*)?;/gm)) {
    if (
      ['Runner', 'ImageRunner', 'Begin', 'Cancel', 'QFutureWatcher<SemanticSearchTaskResult>'].includes(
        type,
      )
    )
      excluded.push(key);
    else {
      assert.ok(
        ['bool', 'std::uint64_t', 'QString', 'State', 'BackendSemanticSearchReport'].includes(type),
        type,
      );
      fields[key] = type;
    }
  }
  assert.equal(
    Object.keys(fields).length + excluded.length,
    members.split('\n').filter((l) => l.startsWith('    ')).length,
  );
  return { fields, names, excluded };
}
export function access({ fields, names }) {
  const read = [],
    write = [];
  for (const [key, type] of Object.entries(fields)) {
    const left = 'c.' + key,
      right = 'o["' + key + '"]';
    if (type === 'State') {
      read.push('switch (' + left + ') {');
      for (const e of names) {
        read.push('case Controller::State::' + e + ': ' + right + '="' + e + '";break;');
        write.push('if (' + right + '=="' + e + '") ' + left + '=Controller::State::' + e + ';');
      }
      read.push('}');
    } else {
      const [pack, unpack] = {
        bool: [left, right + '.toBool()'],
        QString: [left, right + '.toString()'],
        'std::uint64_t': ['qint64(' + left + ')', right + '.toInteger()'],
        BackendSemanticSearchReport: ['pack(' + left + ')', 'unpack(' + right + '.toObject())'],
      }[type];
      read.push(right + '=' + pack + ';');
      write.push('if(o.contains("' + key + '")) ' + left + '=' + unpack + ';');
    }
  }
  return [
    'struct StateAccess {static QJsonObject capture(const Controller& c) {QJsonObject o;',
    ...read,
    'return o;}',
    'static void restore(Controller& c,QJsonObject o){',
    ...write,
    '}};',
  ].join('\n');
}
export function catalog(texts) {
  const src = texts[files[0]],
    header = texts[files[1]];
  const methods = {};
  const remainder = src.replace(/^void SemanticSearchController::(\w+)\(.*?^\}/gms, (block, key) => {
    methods[key] = hash(block);
    return '';
  });
  for (const k of ['search', 'finishSearch', 'clearSessionResults', 'retranslateUi']) assert.ok(methods[k]);
  return {
    files: Object.fromEntries(files.map((k) => [k, hash(texts[k])])),
    schema: schema(header),
    methods,
    projection: hash(remainder + header),
  };
}
