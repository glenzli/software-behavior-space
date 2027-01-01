import assert from 'node:assert/strict';
import { execute } from '../../src/behavior/ir.mjs';
import { distance, edgeCases, maskDomain, storeDomain } from './domains.mjs';

export const max = '18446744073709551615';
const positions = {
  P: [0, 1],
  Q: [0.5, 0.25],
  J: [NaN, 0],
  T: [1, Infinity],
  H: [1.01, 1],
  G: [-0.1, 1],
  Y: [0, -0.1],
  Z: [0, 1.01],
};
const point = (key) => {
  const [x, y] = positions[key];
  return { x, y, polarity: key === 'Q' ? 'Background' : 'Foreground' };
};
const points = (xs) =>
  xs
    .map((p) => {
      const key = p.x === 0 ? 'P' : 'Q';
      assert.deepEqual(p, point(key));
      return key;
    })
    .join('');

export function maskAction(s, key, early = false, watched = '1') {
  if (Object.hasOwn(positions, key)) return ['append_point', point(key)];
  if ('ANB0M'.includes(key)) {
    const id = { B: '2', 0: '0', M: max }[key] ?? '1';
    return early ? ['begin_request', id] : ['begin_request', id, key !== 'N'];
  }
  if ('FDWV'.includes(key)) {
    const id = key === 'F' ? (s['@active_request_']?.job_token ?? '1') : key === 'W' ? '2' : '1';
    return ['complete_request', id, key === 'D' ? watched : key === 'V' ? '2' : s['@generation_']];
  }
  const method = {
    U: 'undo_point',
    K: 'clear_points',
    X: 'reset_context',
    C: 'cancel_active_request',
    I: 'invalidate_selection',
  }[key];
  if (!method) throw Error('unknown mask key ' + key);
  return [method];
}
export function storeAction(key, revision = '0') {
  if (key === 'Z') return ['captureAutosaveSnapshot', revision];
  if ('Oo'.includes(key)) return ['queuePhotoOpen', { photo_id: key }];
  if ('SsLl'.includes(key)) return ['Ss'.includes(key) ? 'queueVersionSave' : 'queueVersionLoad', key];
  if (key === 'M') return ['captureAutosaveSnapshot', max];
  const method = {
    R: 'requestAutosave',
    C: 'clearAutosaveRequest',
    A: 'requestApplicationClose',
    a: 'cancelApplicationClose',
    P: 'requestPhotoClose',
    p: 'clearPhotoClose',
    X: 'clearPendingPhotoOpen',
    T: 'takePendingPhotoOpen',
    B: 'clearPendingVersionLoad',
    D: 'clearPendingVersionActions',
    V: 'takePendingVersionLoad',
    U: 'takePendingVersionSave',
    0: 'resetAutosaveSnapshot',
  }[key];
  if (!method) throw Error('unknown store key ' + key);
  return [method];
}
const reads = [
  'autosaveRequested',
  'closeAfterAutosave',
  'closePhotoAfterAutosave',
  'hasPendingPhotoOpen',
  'hasPendingVersionSave',
  'hasPendingVersionLoad',
  'hasDeferredCompletionAction',
];
export function compute(program, state, [name, ...args], cover) {
  const result = execute(program, state, name, args, cover);
  if (result.kind !== 'computed') throw Error(name + ' ' + JSON.stringify(result));
  return result;
}
export function trace(ir, subject, word, cover, revision = '0') {
  const store = subject === 'store';
  let state = ir.initial;
  const read = (name) => compute(ir, state, [name], cover).out;
  let frames = '';
  for (const k of word) {
    const call = store
      ? storeAction(k, revision)
      : maskAction(state, k, subject === 'early', ir.initial['@generation_']);
    const step = compute(ir, state, call, cover);
    state = step.state;
    let answer = step.out ?? '-';
    if (store) {
      if (typeof answer === 'boolean') answer = Number(answer);
      answer = answer.photo_id ?? answer;
      frames +=
        answer +
        ':' +
        reads.map((name) => Number(read(name))).join('') +
        ':' +
        read('autosaveSnapshotRevision') +
        ';';
    } else {
      if (typeof answer === 'object')
        answer = [answer.job_token, answer.generation, points(answer.points)].join('/');
      frames +=
        [
          answer,
          read('generation'),
          read('active_job_token') ?? '-',
          Number(read('busy')),
          points(read('points')),
        ].join(':') + ';';
    }
  }
  return frames;
}

// Workloads and caller-side exclusions do not consult the IR.
function words(alphabet, n, allowed = () => true) {
  let layer = [''];
  for (let i = 0; i < n; i++)
    layer = layer.flatMap((p) => Array.from(alphabet, (a) => p + a).filter(allowed));
  return layer;
}
export const timers = ['+!', '+-!', '++!', '+!+!', '+-+!'];
export function cases(subject) {
  if (subject === 'mutant') return ['AF', 'AFAD', 'AXAD', 'ACAD', 'AWF', 'AFXAD'];
  if (Object.hasOwn(distance, subject)) {
    return [
      ...new Set([
        ...edgeCases(maskDomain(distance[subject])),
        'AFAD',
        'AFXAD',
        'AFBCFAD',
        'AXAD',
        'ACAD',
        'XP',
        'I',
        'PCUK',
        'P'.repeat(17) + 'UK',
        'XXXXAICDF',
        'XXXXP',
      ]),
    ];
  }
  if (subject === 'store') {
    function legal(w) {
      let slot = '';
      for (const k of w) {
        if ('SL'.includes(k)) {
          if (slot && slot !== k) return false;
          slot = k;
        }
        if (k === 'D' || (k === 'U' && slot === 'S') || (k === 'V' && slot === 'L')) slot = '';
      }
      return true;
    }
    return [
      ...new Set([
        ...words('RCAPOSLDUVT', 4, legal),
        'AaPp',
        'OOoTTX',
        'OX',
        'SsUU',
        'LlVV',
        'LLBB',
        'LBSD',
        'RM0C',
        'APOLDRTpCa',
        ...edgeCases(storeDomain()),
      ]),
    ];
  }
  const extra = [
    'AFAD',
    'AFXAD',
    'AFBCFAD',
    'PAFAV',
    'PACAVF',
    'PXAN',
    'ACAD',
    'AXAD',
    'AI',
    'AJ',
    'N',
    'A',
    'D',
    'PQMFX',
    'PQ'.repeat(8) + 'PJUKK',
    'JTHGYZ',
    '0P0',
    'PPNUFC',
    'PACBCX',
    'PAQX',
    'PMF',
    'PVWPQK',
  ];
  const alphabet = subject === 'early' ? 'ABPUKCXDFNW' : 'ABPUKCXDFNI';
  return [
    ...new Set([...words(alphabet, 4), ...extra.filter((w) => subject !== 'early' || !w.includes('I'))]),
  ];
}
