export const fixture = { workspaceId: 'w0', pageId: 'p0', regionId: 'r0', language: 'fixture', lastModified: 1 };

export const harness = String.raw`
const context = { ...fixture, selectedPageId: fixture.pageId, pages: [{ id: fixture.pageId }] };
const snapshot = { context, project: {} };
const job = { id: 'synthetic', workspaceId: fixture.workspaceId, page: { id: fixture.pageId }, region: { id: fixture.regionId } };
const promoting = { current: new Set() };
const mounted = { current: true };
const liveJobs = { current: [] };
const inflight = { current: new Map() };
const t = key => key;
const readIllustrationSnapshot = () => snapshot;
const getStudioImageRegion = () => ({ id: fixture.regionId });
const getStoryboard = project => project;
const localizeAppError = error => error.message;
let mode, pending, calls, gates, nested, notices;

const live = { enabled: true, apply() {
  calls.apply++;
  if (mode === 'inside-try') throw new Error('fixture apply threw');
} };
const getProps = () => live;
function setNotice(notice) { notices.push(notice.text); }
function setBaselinePending(update) {
  calls.pending++;
  if (mode === 'before-try') throw new Error('fixture pending setter threw');
  pending = update(pending);
}
function getIllustrationBaseline() {
  calls.baselineReader++;
  if (mode === 'getter-reentry' && calls.baselineReader === 1) nested = startPromote();
  return { reference: 'synthetic-prior' };
}
function promoteStudioIllustration() {
  calls.stub++;
  return new Promise(resolve => {
    const gate = { held: true, open() { this.held = false; resolve(); } };
    gates.push(gate);
  });
}

const observe = request => request.then(value => ({ kind: 'returned', value: value ?? null }),
  error => ({ kind: 'threw', message: error.message }));
function startPromote() { calls.promote++; return observe(originalPromote(job, {})); }
function startBaseline() { calls.baseline++; return observe(originalBaseline(fixture.pageId, fixture.regionId, null)); }
function inspect() {
  return { keys: [...promoting.current], pending: [...pending], inFlight: gates.filter(gate => gate.held).length,
    calls: { ...calls }, notices: [...notices] };
}
function begin(name) {
  mode = name;
  promoting.current = new Set();
  pending = [];
  calls = { baseline: 0, promote: 0, stub: 0, pending: 0, apply: 0, baselineReader: 0 };
  gates = [];
  nested = null;
  notices = [];
}

async function heldThenNormal() {
  begin('normal');
  const first = startPromote();
  const held = inspect();
  const blocked = await startBaseline();
  const afterBlocked = inspect();
  gates[0].open();
  const promotion = await first;
  const normal = await startBaseline();
  return { held, blocked, afterBlocked, promotion, normal, end: inspect() };
}

async function failThenPromote(mode) {
  begin(mode);
  const baseline = await startBaseline();
  const afterBaseline = inspect();
  const probe = startPromote();
  const entered = inspect();
  if (gates.length) gates[0].open();
  const promotion = await probe;
  return { baseline, afterBaseline, entered, promotion, end: inspect() };
}

async function getterReentry() {
  begin('getter-reentry');
  const baseline = await startBaseline();
  const afterBaseline = inspect();
  const probe = startPromote();
  const entered = inspect();
  if (!nested || gates.length !== 2) throw new Error('重入夹具未形成两次挂起');
  gates[0].open();
  const reentered = await nested;
  const afterReentered = inspect();
  gates[1].open();
  const promotion = await probe;
  return { baseline, afterBaseline, entered, reentered, afterReentered, promotion, end: inspect() };
}
`;
