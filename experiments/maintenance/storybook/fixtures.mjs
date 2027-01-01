const stale = 'STALE_PROJECT_STATE';
const runStale = next => ({ runError: stale, ...(next && { next }) });
const prepStale = next => ({ prepareError: stale, ...(next && { next }) });
const success = { return: 'synthetic-result' };
const schedule = (id, steps, mode = 'exact') => ({ id, mode, initial: 'R0', steps });

export const fixtures = [
  schedule('more-than-three-run', ['R1', 'R2', 'R3', 'R4'].map(runStale).concat(success)),
  schedule('more-than-three-prepare', ['R1', 'R2', 'R3', 'R4'].map(prepStale).concat(success)),
  schedule('stall-run', [runStale(), runStale(), runStale()]),
  schedule('stall-prepare', [prepStale(), prepStale(), prepStale()]),
  schedule('repeat-then-reread-moves', [runStale(), runStale('R1'), success]),
  schedule('non-stale-run', [{ runError: 'SYNTHETIC_ERROR' }, success]),
  schedule('non-stale-prepare', [{ prepareError: 'SYNTHETIC_ERROR' }, success]),
  schedule('exact-detects-fresh-mismatch', [{ fresh: 'R1' }, success]),
  schedule('latest-fresh-attempt-identity', [
    { fresh: 'R1', runError: stale, next: 'R2' },
    { fresh: 'R1', runError: stale },
    success,
  ], 'latest'),
  ...Array.from({ length: 7 }, (_, m) => schedule('staircase-' + m,
    Array.from({ length: m + 1 }, (_, group) => [runStale(),
      runStale(group < m ? 'R' + (group + 1) : undefined)]).flat().concat(runStale()))),
];

export function controlsFor(fixture) {
  return ['repeat-then-reread-moves', 'staircase-0', 'staircase-1', 'staircase-2'].includes(fixture.id);
}

export async function exercise(probe, fixture) {
  let revision = fixture.initial;
  let nextRead = null;
  let active;
  const reads = [];
  const prepares = [];
  const runs = [];
  const live = {
    async prepareGeneration(workspace, expected) {
      if (workspace !== 'fixture-workspace') throw new Error('SBS_INVALID_WORKSPACE');
      active = fixture.steps[prepares.length];
      prepares.push(expected ?? null);
      if (!active) throw new Error('SBS_FIXTURE_EXHAUSTED');
      if (active.prepareError) {
        nextRead = active.next ?? null;
        throw new Error(active.prepareError);
      }
      revision = active.fresh ?? revision;
    },
  };
  const getProps = () => live;
  const readTarget = editor => {
    if (editor !== live) throw new Error('SBS_INVALID_EDITOR');
    revision = nextRead ?? revision;
    nextRead = null;
    reads.push(revision);
    return { context: { workspaceId: 'fixture-workspace', lastModified: revision } };
  };
  const run = (editor, fresh) => {
    if (editor !== live) throw new Error('SBS_INVALID_EDITOR');
    runs.push(fresh.context.lastModified);
    if (active.runError) {
      nextRead = active.next ?? null;
      // A native rejection may carry the sentinel as a raw string.
      throw active.runError;
    }
    return active.return ?? 'synthetic-result';
  };

  let outcome;
  try {
    outcome = { kind: 'return', value: await probe(getProps, readTarget, run, fixture.mode) };
  } catch (error) {
    outcome = { kind: 'throw', value: error instanceof Error ? error.message : error };
  }
  return { id: fixture.id, reads, prepares, runs, outcome };
}
