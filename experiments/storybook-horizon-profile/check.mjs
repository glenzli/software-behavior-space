// Fixed archived History model / horizon profile. No source recapture, new
// qualifier, app, policy solver or actual runtime authority.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('./', import.meta.url));
const ROOT = realpathSync(resolve(HERE, '../..'));
const PREFIX = 'experiments/storybook-horizon-profile/';
const PLAN_SHA = '94f20a52cde0ac351fe48be6711ec30debb58d0ece2a5e86d3bf0812d8f48f1a';
const PINS_SHA = '16851deb8de8dfe41e975fbc92db9df74a39f3d73cfdd55a82befa602ea145be';
const H = b => createHash('sha256').update(b).digest('hex');
const need = (ok, why) => assert(ok, why);
need(process.argv.length === 2, 'HISTORY_PROFILE_FIXED_ENTRY');

function bytes(relative, limit = 8 * 1024 * 1024) {
  need(typeof relative === 'string' && /^[A-Za-z0-9_./-]+$/.test(relative) &&
    relative.split('/').every(x => x && x !== '.' && x !== '..'), 'HISTORY_PROFILE_FIXED_PATH');
  const path = join(ROOT, relative), st = lstatSync(path);
  need(st.isFile() && !st.isSymbolicLink() && st.size > 0 && st.size <= limit &&
    realpathSync(path) === path, 'HISTORY_PROFILE_FIXED_FILE');
  const b = readFileSync(path);
  need(b.length === st.size && b.length <= limit, 'HISTORY_PROFILE_FIXED_FILE_SIZE');
  return b;
}
function fixed(path, sha) {
  const b = bytes(path);
  need(H(b) === sha, 'HISTORY_PROFILE_PIN:' + path);
  return b;
}
function manifest(raw, count, prefix = '') {
  const out = {};
  for (const line of raw.toString('utf8').trimEnd().split('\n')) {
    const m = /^([a-f0-9]{64})  ([A-Za-z0-9_./-]+)$/.exec(line);
    need(m && !Object.hasOwn(out, prefix + m[2]), 'HISTORY_PROFILE_PIN_FORMAT');
    fixed(prefix + m[2], m[1]);
    out[prefix + m[2]] = m[1];
  }
  need(Object.keys(out).length === count, 'HISTORY_PROFILE_PIN_COUNT');
  return out;
}
function pins() {
  const plan = manifest(fixed(PREFIX + 'PLAN_MANIFEST.sha256', PLAN_SHA), 5, PREFIX);
  const prior = manifest(fixed(PREFIX + 'READ_PINS.sha256', PINS_SHA), 43);
  need(!Object.keys(plan).some(k => Object.hasOwn(prior, k)), 'HISTORY_PROFILE_PIN_OVERLAP');
  return { ...prior, ...plan, [PREFIX + 'PLAN_MANIFEST.sha256']: PLAN_SHA };
}
const load = path => JSON.parse(bytes(path).toString('utf8'));

const tools = pins(), checkerSHA = H(bytes(PREFIX + 'check.mjs'));
const { canonicalJSON, jsonDigest } = await import('../../src/transfer/challenge.mjs');
const { historyContext, historyGraph } = await import('../region/history/model.mjs');
const { monitor } = await import('../../src/region/compile.mjs');
const { solve, replay } = await import('../../src/region/solve.mjs');
const { check } = await import('../../src/region/check.mjs');
const { graphInput, queryInput, verdict } = await import('../../src/region/input.mjs');
const same = (a, b, why) => assert.equal(canonicalJSON(a), canonicalJSON(b), why);
const GOALS = load(PREFIX + 'GOALS.json'), ORACLE = load(PREFIX + 'ORACLE.json'), SCOPE = load(PREFIX + 'SCOPE.json');
const X = GOALS.positions;
same(X, [0,1,2,3,4,5,6], 'HISTORY_PROFILE_CARRIER');
need(GOALS.fixedActionMenuNotPolicyOptimization && GOALS.environmentNotUserControllable &&
  GOALS.currentReadOrGateAuthority === false && GOALS.goalIds.length === 3 &&
  GOALS.requirements.length === 3 && GOALS.menus.length === 2, 'HISTORY_PROFILE_DEMAND');
const id = i => 'n7i' + i;
const byId = rows => {
  const m = new Map(rows.map(x => [x.id, x]));
  need(m.size === rows.length && m.size === X.length && X.every(i => m.has(id(i))),
    'HISTORY_PROFILE_ROW_ROSTER');
  return m;
};
const totals = { sourceModelGraphs: 0, monitorEvaluations: 0, distanceSolves: 0, distanceChecks: 0,
  sourceSlots: 0, rankEntries: 0, horizonPartitions: 0, finiteNativeWitnesses: 0, finiteOracleWitnesses: 0,
  equalRankDiscriminators: 0, differentRankSeparations: 0 };

function archiveCalibration(plan, previousNative, previousRegion) {
  const { seal, ...body } = plan;
  need(seal === SCOPE.planSeal && jsonDigest(body) === seal, 'HISTORY_PROFILE_PLAN_SEAL');
  const v = plan.versions.find(v => v.revision === GOALS.revision);
  need(v && jsonDigest(v.ir) === SCOPE.irDigest, 'HISTORY_PROFILE_IR');
  same(v.sources, SCOPE.source.files, 'HISTORY_PROFILE_ARCHIVE_SOURCE');
  same(v.ir.tool, SCOPE.source.tool, 'HISTORY_PROFILE_ARCHIVE_TOOL');
  for (const key of ['boundary','storage','observations']) same(v.ir[key], SCOPE.source[key], 'HISTORY_PROFILE_IR_PORT');
  for (const move of ['undo','redo','reset','push'])
    same(v.ir.actions[move], SCOPE.source[move], 'HISTORY_PROFILE_IR_ACTION');
  for (const [p, h] of Object.entries({...plan.program.core, ...plan.program.adapter}))
    need(tools[p] === h, 'HISTORY_PROFILE_OLD_PROGRAM_PIN');
  need(tools['experiments/refinement/history.mjs'] === SCOPE.bridgeSha256, 'HISTORY_PROFILE_BRIDGE');
  const { seal: oldSeal, ...oldBody } = previousNative;
  need(oldSeal === SCOPE.oldRefinement.seal && jsonDigest(oldBody) === oldSeal &&
    previousNative.historyPlan === seal, 'HISTORY_PROFILE_OLD_REFINEMENT_SEAL');
  const old = previousNative.versions.find(v => v.revision === GOALS.revision);
  same(old.sources, SCOPE.source.files, 'HISTORY_PROFILE_NATIVE_SOURCE');
  const steps = old.cases.flatMap(c => c.steps);
  const observedN7 = steps.filter(s => s.start.n === 7 || s.observed.n === 7).length;
  const observedNav = [...new Set(steps.filter(s => ['undo','redo'].includes(s.action)).map(s => s.start.n))].sort((a,b) => a-b);
  need(old.cases.length === SCOPE.oldRefinement.caseCount && steps.length === SCOPE.oldRefinement.observedTargetSteps &&
    observedN7 === SCOPE.oldRefinement.n7TargetSteps && observedN7 === 0, 'HISTORY_PROFILE_OLD_REFINEMENT_SCOPE');
  same(observedNav, SCOPE.oldRefinement.navigationStartLengths, 'HISTORY_PROFILE_OLD_REFINEMENT_LENGTHS');
  need(jsonDigest(previousRegion) === SCOPE.oldRegion.archiveCanonicalDigest, 'HISTORY_PROFILE_OLD_REGION_SEAL');
  const region = previousRegion.native;
  same(region.source, SCOPE.oldRegion.source, 'HISTORY_PROFILE_OLD_REGION_SOURCE');
  need(region.status === 'verified' && region.mismatches.length === 0 &&
    region.steps === SCOPE.oldRegion.observedSteps, 'HISTORY_PROFILE_OLD_REGION_STATUS');
  const frames = region.probes.flatMap(p => p.frames);
  need(frames.length === region.steps && frames.filter(f => f.before.n === 7 || f.after.n === 7).length === 0 &&
    SCOPE.oldRegion.n7TargetSteps === 0, 'HISTORY_PROFILE_OLD_REGION_SCOPE');
  same([...new Set(region.probes.map(p => p.initial.n))].sort((a,b) => a-b),
    SCOPE.oldRegion.initialHistoryLengths, 'HISTORY_PROFILE_OLD_REGION_LENGTHS');
  same(region.probes.map(p => ({id:p.id,wordLength:p.word.length,finalFrame:p.frames.at(-1)})),
    SCOPE.oldRegion.finalFrames, 'HISTORY_PROFILE_NATIVE_CALIBRATION_FRAMES');
  return { sourceArchivePlanSeal: seal, archivedSourceSHA: v.sources[0].sha256,
    archivedIRSHA: SCOPE.irDigest, oldRefinementCases:old.cases.length, oldRefinementTargetSteps:steps.length,
    oldRegionObservedSteps:frames.length, actualN7ObservedTargetRows:0,
    historicalCalibrationOnly:true, newSourceQualification:false };
}
const oldPlan = load('experiments/assurance/evidence/history/plan.json');
const oldNative = load('experiments/refinement/native.json');
const oldRegion = load('experiments/region/evidence/buttons.json');
const calibration = archiveCalibration(oldPlan, oldNative, oldRegion);

function sourceCut(menu) {
  // historyContext uses the old externally sealed plan (verifyPlan) and
  // admitted historyMachine. It never calls readSource/extract/capture.
  const context = historyContext({ revision:GOALS.revision, moves:GOALS.moves,
    environments:menu.environments });
  same(context.source, SCOPE.oldRegion.source, 'HISTORY_PROFILE_CONTEXT_SOURCE');
  need(context.machine.capacity === 50, 'HISTORY_PROFILE_CAPACITY');
  const selected = context.machine.states.filter(s => s.n === GOALS.initialLength);
  same(selected, X.map(i => ({n:7,i})), 'HISTORY_PROFILE_SELECTED_CARRIER');
  // Declare the closed slice prior to any monitor; bind actual frame/menu to
  // the existing raw graph identity. No state is removed by a goal verdict.
  const source = { ...context.source, selectedCut:{...SCOPE.initialCut,
      environmentPremiseAppliedOnlyToKnownResponses:true,
      opaqueResponseContract:menu.environments.includes('opaque')?'OPEN_IF_CLONE_REQUIRED_NO_KNOWN_CONTINUATION':'NOT_IN_MENU'},
    authority:'ARCHIVED_SOURCE_DERIVED_CONDITIONAL_MODEL_ONLY',
    environments:[...menu.environments], menu:menu.id,
    clock:{unit:'attempted declared history command',knownResponseCompleteBoundary:1,
      openResponseCompleteBoundary:null,confirmedPrefixBeforeImmediateOpen:0},
    environmentNotUserControllable:true, actualRuntime:'UNKNOWN', actualN7ObservedTargetRows:0 };
  const graph = historyGraph({ ...context, source, machine:{...context.machine, states:selected} });
  // Old historyGraph derives the ordered known/OPEN responses using its
  // admitted model and binds source + all cells; not an assumed lower receipt.
  same(graph.identity, jsonDigest({source,actions:graph.actions,states:graph.states}),
    'HISTORY_PROFILE_GRAPH_ID');
  totals.sourceModelGraphs++;
  return {source,scopeRef:jsonDigest(source),graph};
}

function rawRows(cut, expected) {
  const g = cut.graph;
  same(g.identity,jsonDigest({source:cut.source,actions:g.actions,states:g.states}), 'HISTORY_PROFILE_RAW_SCOPE');
  same(cut.scopeRef,jsonDigest(cut.source),'HISTORY_PROFILE_SOURCE_SCOPE');
  same(g.actions, expected.actions, 'HISTORY_PROFILE_FULL_ACTIONS');
  const state = byId(g.states), rows = [], slotRefs = [];
  for (const row of g.states) {
    const { n,i,canUndo,canRedo } = row.fields;
    need(n === 7 && row.id === id(i) && X.includes(i) &&
      typeof canUndo === 'boolean' && typeof canRedo === 'boolean', 'HISTORY_PROFILE_PRE_STATE');
    same(row.edges.map(e => e.action), g.actions, 'HISTORY_PROFILE_FULL_SLOTS');
    const edges = row.edges.map(e => {
      const [move,environment] = e.action.split('.');
      need(GOALS.moves.includes(move) && cut.source.environments.includes(environment), 'HISTORY_PROFILE_ACTION');
      const clone = move === 'undo' ? canUndo : canRedo;
      const base = {from:row.id,action:e.action,move,externalEnvironment:environment,before:row.fields,
        attemptedCommandCost:1,cloneRequiredByArchivedGuard:clone };
      let port;
      if (e.kind === 'unknown') {
        // Existing owner gives only an unresolved attempted action slot;
        // no invented pre-clone partial boundary, after-state or response.
        need(clone && environment === 'opaque' && !Object.hasOwn(e,'to') &&
          !Object.hasOwn(e,'facts') && typeof e.reason === 'string', 'HISTORY_PROFILE_OPEN_PORT');
        port = {...base,kind:'OPEN',to:null,after:null,facts:null,completedBoundaryClock:null,
          knownCompletedPrefixWithinCall:0,modelLowerResponse:false,modelUpperResponseComplete:false};
      } else {
        need(!Object.hasOwn(e,'kind') && state.has(e.to) && e.facts &&
          ['ok','throw','blocked'].includes(e.facts.exit), 'HISTORY_PROFILE_KNOWN_PORT');
        // Complete method exits include direct thrown exception and null on
        // blocked. Closure is under fixed source/frame+caller assumptions.
        need(e.facts.calls === (clone ? 1 : 0) &&
          (clone ? e.facts.exit === (environment === 'fail' ? 'throw' : 'ok') && environment !== 'opaque'
                 : e.facts.exit === 'blocked'), 'HISTORY_PROFILE_RESPONSE_PHASE');
        port = {...base,kind:'KNOWN_CONDITIONAL',to:e.to,after:state.get(e.to).fields,
          facts:e.facts,completedBoundaryClock:1,knownCompletedPrefixWithinCall:1,
          modelLowerResponse:true,modelUpperResponseComplete:true};
      }
      const slotRef = jsonDigest({format:'sbs.archived-history-model-slot/1',scopeRef:cut.scopeRef,
        graphIdentity:g.identity,from:row.id,edge:e});
      slotRefs.push({from:row.id,action:e.action,slotRef,
        conditionalModelResponseRef:port.modelLowerResponse?slotRef:null,
        actualOccurrenceRef:null});
      return port;
    });
    rows.push({id:row.id,fields:row.fields,L:i,R:n-1-i,edges});
  }
  const expectedRaw = expected.rows.map(r => ({...r,edges:r.edges.map(({monitor:unused,...rest}) => rest)}));
  same(rows, expectedRaw, 'HISTORY_PROFILE_RAW_ORACLE');
  need(new Set(slotRefs.map(s => s.slotRef)).size === rows.length*g.actions.length, 'HISTORY_PROFILE_SLOT_ID');
  return {rows,slotRefs};
}

function traceWord(cut, annotated, monitored, start, word) {
  if (word === null) return null;
  need(Array.isArray(word) && word.length > 0 && word.length <= 100, 'HISTORY_PROFILE_WORD');
  const model = byId(annotated.rows), checked = byId(monitored.states);
  const slots = new Map(annotated.slotRefs.map(s => [s.from+'|'+s.action,s]));
  need(model.has(start), 'HISTORY_PROFILE_WITNESS_START');
  let current = start, confirmed = 0, label = 'pass';
  const frames = [];
  for (let ordinal=1; ordinal<=word.length; ordinal++) {
    const action = word[ordinal-1], s = model.get(current);
    const edge = s.edges.find(e => e.action === action), m = checked.get(current).edges.find(e => e.action === action);
    const slot = slots.get(current+'|'+action);
    need(edge && m && slot && ['pass','bad','unknown'].includes(m.kind), 'HISTORY_PROFILE_WITNESS_SLOT');
    label = m.kind;
    const before = confirmed;
    if (edge.kind === 'OPEN') {
      need(label === 'unknown' && edge.completedBoundaryClock === null &&
        slot.conditionalModelResponseRef === null, 'HISTORY_PROFILE_WITNESS_OPEN');
    } else {
      need(edge.completedBoundaryClock === 1 && slot.conditionalModelResponseRef === slot.slotRef,
        'HISTORY_PROFILE_WITNESS_COMPLETION');
      confirmed++;
    }
    frames.push({from:current,action,sourceSlotRef:slot.slotRef,
      conditionalModelResponseRef:slot.conditionalModelResponseRef,
      to:edge.to,exit:edge.facts?.exit??null,monitorLabel:label,
      commandAttemptOrdinal:ordinal,confirmedCompletedBefore:before,confirmedCompletedAfter:confirmed,
      qualifiedCompletedBoundaryClock:edge.completedBoundaryClock,actualOccurrenceRef:null});
    if (label !== 'pass') {
      need(ordinal === word.length, 'HISTORY_PROFILE_WORD_HAS_EARLIER_TERMINAL');
      break;
    }
    need(edge.kind === 'KNOWN_CONDITIONAL' && m.to === edge.to && model.has(m.to),
      'HISTORY_PROFILE_CONTINUATION_GLUE');
    current = m.to;
  }
  return { start,word,frames,answer:label,attemptedCommands:frames.length,confirmedCompletedCalls:confirmed,
    actualRuntime:'UNKNOWN',scopeRef:cut.scopeRef };
}

function assessGoal(cut, annotated, expected, req, q) {
  const rawRef = jsonDigest(cut.graph);
  const monitored = monitor(cut.graph, req);
  totals.monitorEvaluations++;
  const m = byId(monitored.states);
  for (const row of annotated.rows) for (const edge of row.edges) {
    const a = m.get(row.id).edges.find(x => x.action === edge.action);
    const exp = expected.rows.find(x => x.id === row.id).edges.find(x => x.action === edge.action).monitor[q];
    need(a && a.kind === exp &&
      (a.kind !== 'pass' || a.to === edge.to), 'HISTORY_PROFILE_MONITOR_ORACLE');
    (edge.monitor ??= {})[q] = a.kind;
  }
  const cert = solve(monitored, GOALS.existingRegionSolverQuery);
  totals.distanceSolves++;
  need(check(monitored, GOALS.existingRegionSolverQuery, cert) === true, 'HISTORY_PROFILE_DISTANCE_CHECK');
  totals.distanceChecks++;
  const distance = byId(cert.distances);
  const expGoal = expected.goals.find(x => x.goal === q), expRanks = byId(expGoal.ranks);
  const ranks = [], witnesses = [];
  for (const row of annotated.rows) {
    const d = distance.get(row.id), e = expRanks.get(row.id);
    const bad = d.bad, unknown = d.unknown;
    const risk = bad === null ? unknown : unknown === null ? bad : Math.min(bad,unknown);
    const paths = {};
    for (const [kind,rank,oracleWord] of [['bad',bad,e.knownBadWitnessWord],
      ['unknown',unknown,e.unknownWitnessWord]]) {
      const nativeWord = replay(monitored, cert, row.id, kind);
      need((rank === null) === (nativeWord === null) && (rank === null) === (oracleWord === null),
        'HISTORY_PROFILE_WITNESS_ABSENCE');
      if (rank === null) {
        paths[kind] = {native:null,oracle:null};
        continue;
      }
      const actual = traceWord(cut, annotated, monitored, row.id, nativeWord);
      const independent = traceWord(cut, annotated, monitored, row.id, oracleWord);
      for (const t of [actual, independent])
        need(t.answer === kind && t.attemptedCommands === rank &&
          t.confirmedCompletedCalls === rank-(kind==='unknown'?1:0) &&
          t.frames.at(-1).qualifiedCompletedBoundaryClock === (kind==='unknown'?null:1),
          'HISTORY_PROFILE_WITNESS_RANK_CLOCK');
      paths[kind] = {native:actual,oracle:independent};
      totals.finiteNativeWitnesses++; totals.finiteOracleWitnesses++;
    }
    const rank = {id:row.id,L:row.L,R:row.R,nearestKnownConditionalBad:bad,nearestUnknownAttempt:unknown,
      firstRiskAttempt:risk,knownBadWitnessWord:paths.bad.oracle?.word??null,
      knownBadWitnessCompletedBoundaries:paths.bad.native?.confirmedCompletedCalls??null,
      unknownWitnessWord:paths.unknown.oracle?.word??null,
      unknownWitnessConfirmedCompletedPrefix:paths.unknown.native?.confirmedCompletedCalls??null,
      maximumCertifiedCommandAttemptHorizon:risk===null?null:risk-1};
    same(rank,e,'HISTORY_PROFILE_RANK_ORACLE');
    ranks.push(rank); witnesses.push({id:row.id,...paths});
  }
  const horizons = GOALS.horizons.map(horizon => {
    const bucket = {horizon,safe:[],bad:[],unknown:[],reachableUnknownEvenIfBad:[]};
    for (const r of ranks) {
      // Only threshold readout, not another graph solve.
      bucket[verdict(r.nearestKnownConditionalBad,r.nearestUnknownAttempt,horizon)].push(r.L);
      if (r.nearestUnknownAttempt !== null && r.nearestUnknownAttempt <= horizon) bucket.reachableUnknownEvenIfBad.push(r.L);
    }
    return bucket;
  });
  same(horizons,expGoal.horizons,'HISTORY_PROFILE_HORIZON_ORACLE');
  totals.rankEntries += ranks.length; totals.horizonPartitions += horizons.length;
  need(jsonDigest(cut.graph) === rawRef,'HISTORY_PROFILE_RAW_GRAPH_MUTATION');
  return {goal:q,requirement:req,requirementRef:jsonDigest(req),scopeRef:cut.scopeRef,
    monitoredGraph:monitored,certificate:cert,checked:true,ranks,horizons,witnesses};
}

const results = [];
for (const menu of GOALS.menus) {
  const expected = ORACLE.menus.find(x => x.id === menu.id), cut = sourceCut(menu);
  const annotated = rawRows(cut, expected);
  totals.sourceSlots += annotated.slotRefs.length;
  const goals = GOALS.requirements.map((req, i) => assessGoal(cut,annotated,expected,req,GOALS.goalIds[i]));
  same(annotated.rows,expected.rows,'HISTORY_PROFILE_FULL_ORACLE');
  results.push({ menu:menu.id, ...cut, ...annotated, goals });
}
const closed = results[0], extended = results[1];
function portGroups(result) {
  const all = new Map(result.rows.flatMap(r => r.edges.map(e => [e.from+'|'+e.action,e])));
  const known = [...all.values()].filter(e => e.kind==='KNOWN_CONDITIONAL');
  const open = [...all.values()].filter(e => e.kind==='OPEN');
  return {all,known,open};
}
const a = portGroups(closed), b = portGroups(extended);
for (const [k,port] of a.all) same(b.all.get(k),port,'HISTORY_PROFILE_RETAINED_KNOWN_CELLS');
need(closed.scopeRef!==extended.scopeRef && closed.graph.identity!==extended.graph.identity &&
  new Set([...closed.slotRefs,...extended.slotRefs].map(x=>x.slotRef)).size===70,
  'HISTORY_PROFILE_DISTINCT_MENU_SCOPE');
function profile(result) {
  const classes = new Map();
  for (const i of X) {
    const signature = result.goals.map(q => {
      const r = q.ranks.find(r => r.L === i);
      return [r.nearestKnownConditionalBad,r.nearestUnknownAttempt];
    });
    const key = canonicalJSON(signature);
    if (!classes.has(key)) classes.set(key, {signature,members:[]});
    classes.get(key).members.push(i);
  }
  return [...classes.values()];
}
for (const result of results) same(profile(result).map(c=>c.members),ORACLE.queryProfile.allThreeGoalsAllHorizonClasses,
  'HISTORY_PROFILE_READOUT_CLASSES');
const q1 = closed.goals.find(q=>q.goal==='Q1'), eqPairs = [];
for (const control of ORACLE.queryProfile.equalRankQ1DistinguishingWords) {
  const [i,j] = control.L;
  const left = traceWord(closed,closed,q1.monitoredGraph,id(i),control.word);
  const right = traceWord(closed,closed,q1.monitoredGraph,id(j),control.word);
  same([left.answer,right.answer],control.answers,'HISTORY_PROFILE_LANGUAGE_CONTROL');
  need(left.answer!==right.answer,'HISTORY_PROFILE_LANGUAGE_DISTINCT');
  eqPairs.push({members:control.L,left,right});
  totals.equalRankDiscriminators++;
}
const crossPairs = [];
for (let i=0; i<X.length; i++) for (let j=i+1; j<X.length; j++) {
  const x=q1.ranks[i], y=q1.ranks[j];
  if (x.nearestKnownConditionalBad===y.nearestKnownConditionalBad) continue;
  const [shorter,longer]=x.nearestKnownConditionalBad<y.nearestKnownConditionalBad?[x,y]:[y,x];
  const word=shorter.knownBadWitnessWord;
  const left=traceWord(closed,closed,q1.monitoredGraph,shorter.id,word);
  const right=traceWord(closed,closed,q1.monitoredGraph,longer.id,word);
  need(left.answer==='bad' && right.answer==='pass','HISTORY_PROFILE_DIFFERENT_RANK_LANGUAGE');
  crossPairs.push({members:[i,j],shorter:shorter.L,left,right}); totals.differentRankSeparations++;
}
need(new Set([...eqPairs,...crossPairs].map(p=>canonicalJSON(p.members))).size===21,
  'HISTORY_PROFILE_ALL_STATE_PAIRS');
const eqControl = ORACLE.queryProfile.sameHorizonProfileDoesNotImplyTransitionCongruence;
const successor = eqControl.members.map(i => closed.rows[i].edges.find(e => e.action===eqControl.action).after.i);
const ranksNext = successor.map(i => q1.ranks[i].nearestKnownConditionalBad);
same(successor,eqControl.successors,'HISTORY_PROFILE_CONGRUENCE_SUCCESSOR');
same(ranksNext,eqControl.successorQ1Ranks,'HISTORY_PROFILE_CONGRUENCE_RANK');
need(ranksNext[0]!==ranksNext[1],'HISTORY_PROFILE_FALSE_CONGRUENCE');

const center = r => r.goals.find(q=>q.goal==='Q1').ranks.find(x=>x.L===3);
const oldCenter=center(closed),newCenter=center(extended);
const extension = {
  closedRows:a.all.size,enabledNormal:a.known.filter(e=>e.facts.exit==='ok').length,
  enabledDirectThrow:a.known.filter(e=>e.facts.exit==='throw').length,blockedResponses:a.known.filter(e=>e.facts.exit==='blocked').length,
  extendedRows:b.all.size,knownRowsRetained:a.known.length,newKnownBlockedResponses:b.known.length-a.known.length,
  newOpenActionSlots:b.open.length,totalExtendedKnown:b.known.length,independentPointLocalEvidenceWithdrawal:false,
  center:{L:3,R:3,goal:'Q1',oldRiskBad:[oldCenter.firstRiskAttempt,oldCenter.nearestKnownConditionalBad],
    newRiskBad:[newCenter.firstRiskAttempt,newCenter.nearestKnownConditionalBad],
    unknownFirstAttempt:newCenter.nearestUnknownAttempt,confirmedCompletedCallsBeforeUnknown:newCenter.unknownWitnessConfirmedCompletedPrefix},
  unknownMenuChangesScope:true,noActualBadWitnessClaim:true};
same(extension,ORACLE.environmentExtension,'HISTORY_PROFILE_ENVIRONMENT_ORACLE');

// Data-only controls; do not invoke another source model, monitor, solve or
// certificate check. A changed candidate remains unqualified, not actual BAD.
const controls = {};
const rejects = f => {try{f();return false;}catch{return true;}};
const changedRaw = (result, mutate) => {
  const graph = structuredClone(result.graph);
  mutate(graph);
  // Recompute the candidate graph digest so oracle comparison also catches
  // changed typed semantics, not merely stale hash.
  graph.identity=jsonDigest({source:result.source,actions:graph.actions,states:graph.states});
  return {...result,graph};
};
const e0=ORACLE.menus[0],e1=ORACLE.menus[1];
controls.omittedRawActionSlot=rejects(()=>rawRows(changedRaw(closed,g=>g.states[0].edges.pop()),e0));
controls.omittedRawState=rejects(()=>rawRows(changedRaw(closed,g=>g.states.pop()),e0));
controls.crossCarrierTarget=rejects(()=>rawRows(changedRaw(closed,g=>g.states[1].edges[0].to='n8i0'),e0));
controls.throwRollback=rejects(()=>rawRows(changedRaw(closed,g=>g.states[1].edges[1].to='n7i1'),e0));
controls.openCannotBecomeKnownPass=rejects(()=>rawRows(changedRaw(extended,g=>{
  const e=g.states[3].edges[2];
  Object.assign(e,{to:'n7i2',facts:{exit:'ok',calls:1,notices:0,evicted:false}});delete e.kind;delete e.reason;
}),e1));
controls.absentBlockedNotQualifiedNoop=rejects(()=>rawRows(changedRaw(closed,g=>g.states[0].edges[0]={action:'undo.normal',kind:'unknown',reason:'missing'}),e0));
const missing=structuredClone(q1.monitoredGraph);missing.states[0].edges.shift();
const missingInput=graphInput(missing);
controls.missingMonitoredSlotBecomesUnknown=missingInput.missing===1 && missingInput.rows[0].edges[0].kind==='unknown' &&
  missingInput.rows[0].edges[0].missing===true;
controls.futureOutcomeNotEntryField=rejects(()=>queryInput(graphInput(q1.monitoredGraph),{horizon:1,observe:['outcome.value']}));
controls.distinctScopeNotBorrowedSlot=rejects(()=>same(closed.slotRefs[0].slotRef,extended.slotRefs[0].slotRef,'wrong-menu-slot'));
controls.scopeHashNotTransfer=rejects(()=>rawRows({...closed,scopeRef:extended.scopeRef},e0));
const fake=structuredClone(extended.rows);fake[3].edges[2].completedBoundaryClock=1;
controls.openNotCompletedMethod=rejects(()=>same(fake,e1.rows,'unqualified-clock'));
const closedProfileKey=i=>canonicalJSON(profile(closed).find(c=>c.members.includes(i)).signature);
controls.profileNotExecutableQuotient=rejects(()=>{
  same(closedProfileKey(eqControl.members[0]),closedProfileKey(eqControl.members[1]),'same-profile');
  same(closedProfileKey(successor[0]),closedProfileKey(successor[1]),'not-congruent');
});
const wrongNative=structuredClone(oldRegion);wrongNative.native.probes[0].initial.n=7;
controls.oldNativeCannotBeN7Witness=rejects(()=>archiveCalibration(oldPlan,oldNative,wrongNative));
controls.alphabetExtensionNotCenterWithdrawal=rejects(()=>same({...extension,independentPointLocalEvidenceWithdrawal:true},ORACLE.environmentExtension,'different-scope'));
need(Object.keys(controls).length===14 && Object.values(controls).every(x=>x===true),'HISTORY_PROFILE_NEGATIVE_CONTROLS');
same(totals,{sourceModelGraphs:2,monitorEvaluations:6,distanceSolves:6,distanceChecks:6,sourceSlots:70,
  rankEntries:42,horizonPartitions:36,finiteNativeWitnesses:49,finiteOracleWitnesses:49,
  equalRankDiscriminators:7,differentRankSeparations:14},'HISTORY_PROFILE_EXACT_TOTALS');
same(pins(),tools,'HISTORY_PROFILE_FINAL_PINS');
need(H(bytes(PREFIX+'check.mjs'))===checkerSHA,'HISTORY_PROFILE_CHECKER_DRIFT');
const body={format:'sbs.storybook-history-horizon-profile-experiment/1',checked:true,oracleMatched:true,
  planManifestSHA:PLAN_SHA,checkerSHA,tools,calibration,results,environmentExtension:extension,
  queryProfile:{closed:profile(closed),opaqueExtension:profile(extended),exactClosedQ1WordLanguageClasses:7,
    querySummaryIsNotExecutableQuotient:true,congruenceCounterexample:{...eqControl,actualSuccessors:successor,actualSuccessorRanks:ranksNext},
    equalRankDiscriminators:eqPairs,differentRankSeparations:crossPairs},
  controls,totals,freshSourceQualificationCalls:0,nativeApplicationCalls:0,
  authority:'ARCHIVED_SOURCE_DERIVED_CONDITIONAL_MODEL_ONLY',actualN7ObservedTargetRows:0,
  actualRuntime:'UNKNOWN',mayPromoteLive:false,actualGateAuthorized:false};
console.log(canonicalJSON({...body,seal:jsonDigest(body)}));
