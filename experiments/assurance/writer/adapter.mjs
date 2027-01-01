import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { captureNative, runtime } from './native.mjs';
import { digest, extractSlices, versions } from './source.mjs';

export { versions };
export async function runtimeIdentity() { return runtime(); }
const definitions = {
  normal: { fault: 'none', race: 'none', variantMatches: true },
  before_send: { fault: 'before-send', race: 'none', variantMatches: true },
  before_commit: { fault: 'before-commit', race: 'none', variantMatches: true },
  after_commit: { fault: 'after-commit', race: 'none', variantMatches: true },
  wrong_variant: { fault: 'none', race: 'none', variantMatches: false },
  prior_head: { fault: 'none', race: 'before-begin', variantMatches: true },
  after_check: { fault: 'none', race: 'after-check', variantMatches: true },
  prior_head_no_reply: { fault: 'after-decision', race: 'before-begin', variantMatches: true },
};

function fixture(id) {
  assert(Object.hasOwn(definitions, id), '未声明的 Writer 场景 ' + id);
  return { id, input: { ...definitions[id], attempt: 'attempt-' + id, intent: 'working-target' } };
}

function classify(input, mode) {
  const { fault, race, variantMatches } = input;
  const received = fault !== 'before-send';
  let reply = 'actor-unavailable';
  let head = 'old';
  let targetCommits = 0;
  let rivalCommits = 0;
  let acknowledged = false;
  let delayedRival = false;
  const events = [];
  const output = () => ({ facts: { received, reply, head, targetCommits, rivalCommits, acknowledged }, events });
  if (!received) {
    events.push('send-closed');
    return output();
  }
  function publishRival() {
    events.push('rival-commit');
    head = 'rival';
    rivalCommits = 1;
  }
  if (race === 'before-begin') publishRival();
  events.push('receive', 'begin', 'variant-check');
  if (!variantMatches) reply = 'variant-conflict';
  else {
    events.push('head-check');
    if (head !== 'old') reply = 'head-conflict';
    else if (race === 'after-check' && mode === 'deferred') {
      publishRival();
      reply = 'busy-snapshot';
    } else {
      if (race === 'after-check') {
        assert.equal(mode, 'immediate');
        events.push('rival-busy');
        delayedRival = true;
      }
      if (fault === 'before-commit') {
        events.push('target-staged', 'drop-before-commit', 'reply-lost');
        return output();
      }
      head = 'target';
      targetCommits = 1;
      reply = 'ok';
      events.push('target-commit');
    }
  }
  if (fault === 'after-decision' || (fault === 'after-commit' && reply === 'ok')) {
    reply = 'actor-unavailable';
    events.push('drop-after-decision', 'reply-lost');
  } else if (reply === 'ok') {
    acknowledged = true;
    events.push('reply-ok');
  } else {
    events.push('reply-error');
  }
  if (delayedRival) events.push('rival-head-conflict');
  return output();
}

function dependencies(extraction, host, input) {
  // Database seeding uses the selected DDL and SQL helpers even if the client
  // never succeeds in sending its request.
  const transport = ['handleType', 'envelope', 'variantMessage', 'request', 'handleMethod'];
  const seed = ['commit_recipe_in_transaction', 'ensure_photo', 'ensure_commit_absent', 'ensure_commit_owner',
    'ensure_ref_expectation', 'upsert_ref', 'validate_ref_name', 'ensure_active_variant', 'update_active_variant_head',
    ...Object.keys(extraction.report).filter((name) => name.startsWith('table_'))];
  const selected = [...transport, ...seed, ...(input.fault === 'before-send' ? [] : ['commitMethod', 'dispatch'])];
  const launcher = digest(readFileSync(new URL('./native.mjs', import.meta.url)));
  return { slices: Object.fromEntries(selected.map((name) => [name, extraction.report[name].sha256])),
    runtime: host, launcher };
}

export async function extract(revision) {
  const extraction = extractSlices(revision);
  const host = runtime();
  const cases = Object.keys(definitions).map((id) => {
    const { input } = fixture(id);
    return { id, input, predicted: classify(input, extraction.mode), deps: dependencies(extraction, host, input) };
  });
  return { revision, sources: extraction.sources, ir: {
    format: 'sbs.assurance.writer/1', transaction: extraction.mode, loc: extraction.loc,
    slices: extraction.report, checkedHelperTokens: extraction.shape, runtime: host,
    boundaries: {
      writer: ['rust-mpsc-send', 'rust-sync-channel-zero-receive', 'production-dispatch-arm', 'sqlite-transaction', 'response'],
      runtime: ['one request per fixture', 'WAL and zero busy timeout on independent SQLite connections',
        'one explicit competing transaction after a successful CAS read or before the request'],
      known: ['production request, wrapper and dispatch success/error route', 'production transaction body, guards and SQL',
        'read committed head and both target identities via independent connection'],
      controlled: ['fixed valid synthetic domain objects and reduced schema initialization',
        'variants, commit and ref tables use production DDL, photos is a minimal owner table',
        'precommit rollback reached after SQL and before actual commit', 'reply dropped only at fixture-controlled cut',
        'rival gets one post-unlock retry against the original expected head'],
      unknown: ['real application actor loop lifecycle and retries', 'domain recipe validation, codec and digest semantics',
        'actual process crashes and disk durability after power loss', 'production request distribution or arbitrary schedules'],
    },
  }, cases };
}

export async function run(revision, ids) {
  assert(Array.isArray(ids) && new Set(ids).size === ids.length, '原件 ID 须为不重复的列表');
  if (!ids.length) return [];
  const scenarios = ids.map(fixture);
  const { parts } = extractSlices(revision);
  return captureNative(parts, scenarios);
}
