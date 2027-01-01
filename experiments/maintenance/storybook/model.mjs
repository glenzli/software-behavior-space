export function replay(fixture, { fixedLimit, reread }) {
  let live = fixture.initial;
  let pending = null;
  let previousRejected;
  const reads = [];
  const prepares = [];
  const runs = [];
  const revision = () => {
    live = pending ?? live;
    pending = null;
    reads.push(live);
    return live;
  };
  const result = (kind, value) => ({ id: fixture.id, reads, prepares, runs, outcome: { kind, value } });
  for (const [index, step] of fixture.steps.entries()) {
    let attempted = revision();
    const rawExpected = fixture.mode === 'exact' ? attempted : null;
    prepares.push(rawExpected);
    let failure = step.prepareError;
    if (failure) {
      pending = step.next ?? null;
    } else {
      live = step.fresh ?? live;
      const fresh = revision();
      if (rawExpected !== null && fresh !== rawExpected) {
        failure = 'STALE_PROJECT_STATE';
      } else {
        if (!fixedLimit) attempted = fresh;
        runs.push(fresh);
        if (!step.runError) return result('return', step.return ?? 'synthetic-result');
        failure = step.runError;
        pending = step.next ?? null;
      }
    }
    if (failure !== 'STALE_PROJECT_STATE' || (fixedLimit && index >= 2)) return result('throw', failure);
    if (!fixedLimit) {
      if (previousRejected === attempted && (!reread || revision() === attempted)) {
        return result('throw', failure);
      }
      previousRejected = attempted;
    }
  }
  throw Error('incomplete fixture for ' + fixture.id);
}

const not = expr => ['not', expr];
const and = (...exprs) => ['and', ...exprs];
const or = (...exprs) => ['or', ...exprs];

export function retryModel(id, version, kind, sourceFile) {
  const facts = Object.fromEntries(Object.entries(version.facts).map(([name, { value, file, line, scope }]) =>
    [name, { expr: value, file, line, scope }]));
  facts.stopsOnStale = {
    expr: or(
      and('@hasAttemptCap', '$atThirdOrLater'),
      and('@requiresSameRejected', '$sameRejected', or(not('@requiresSameReread'), '$rereadUnchanged')),
    ),
    file: sourceFile,
    line: facts.hasAttemptCap.line,
    derived: true,
  };
  const staleAtoms = ['stale', 'atThirdOrLater', 'sameRejected', 'rereadUnchanged'];
  const claims = [
    { id: 'non-stale-is-forwarded', atoms: ['stale'], when: not('$stale'), ensure: '@rejectsNonStale' },
    {
      id: 'retry-on-progress',
      atoms: staleAtoms,
      when: and('$stale', or(not('$sameRejected'), not('$rereadUnchanged'))),
      ensure: not('@stopsOnStale'),
    },
    {
      id: 'stop-on-two-unchanged-rejections',
      atoms: staleAtoms,
      when: and('$stale', '$sameRejected', '$rereadUnchanged'),
      ensure: '@stopsOnStale',
    },
    {
      id: 'exact-admission-blocks-fresh-mismatch',
      atoms: ['exact', 'freshDiffers', 'prepareReturns'],
      when: and('$exact', '$prepareReturns', '$freshDiffers'),
      ensure: '@hasExactFreshGuard',
    },
    {
      id: 'latest-run-stale-attributed-to-fresh',
      atoms: ['exact', 'freshDiffers', 'prepareReturns', 'runStale'],
      when: and(not('$exact'), '$prepareReturns', '$freshDiffers', '$runStale'),
      ensure: '@recordsFreshAttempt',
    },
    {
      id: 'transferred-job-blocked-outside-helper',
      atoms: ['otherwiseEligible', 'transferred'],
      when: and('$otherwiseEligible', '$transferred'),
      ensure: '@clientTransferAdmissionGuard',
    },
  ];
  return { id, revision: version.revision, kind, files: { [sourceFile]: version.fileHash }, facts, claims };
}
