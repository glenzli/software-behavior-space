// Narrow compiler adapter for a linearized checked AtomicU64 allocator.
// Accept all statements of four MIR bodies or decline the entire summary.
// This is an explicit model of the library calls, not an atomicity proof.
import { analyze } from './ir.mjs';

export function allocatorSlice(mir) {
  const bodies = mir.match(/^fn next_token(?:\(|::\{closure#\d+\}\()[\s\S]*?^\}$/gm) ?? [];
  if (bodies.length !== 4) throw Error('expected function and three closures');
  return bodies.join('\n\n') + '\n';
}
const clean = (s) => s.trim().replace(/\s+/g, ' ');
function parse(body, header) {
  const lines = body.split('\n');
  const head = lines.shift();
  if (!header.test(head) || lines.pop() !== '}') throw Error('unsupported MIR signature');
  const blocks = [];
  for (const raw of lines) {
    const s = clean(raw);
    if (!s) continue;
    if (!blocks.length && /^(debug [^;]+ => _\d+;|let (mut )?_\d+: [^;]+;)$/.test(s)) continue;
    if (s === 'bb' + blocks.length + ': {') {
      blocks.push([]);
      continue;
    }
    if (s === '}') continue;
    if (!blocks.length) throw Error('missing MIR entry');
    blocks.at(-1).push(s);
  }
  return { head, blocks };
}
function check(x, why) {
  if (!x) throw Error('unsupported allocator MIR: ' + why);
}
function allocate(source) {
  const bodies = source.trim().split(/\n\n(?=fn )/);
  const main = parse(
    bodies[0],
    /^fn next_token\(_1: &Atomic<u64>\) -> Result<u64, SubjectMaskServiceError> \{$/,
  );
  const locs = bodies.slice(1).map((s, k) => {
    const m = s
      .split('\n')[0]
      .match(
        /^fn next_token::\{closure#(\d+)\}\(_1: (&mut )?(\{closure@next_token\.rs:(\d+):\d+: \d+:\d+\}), _2: u64\) -> (\S+) \{$/,
      );
    check(
      m &&
        Number(m[1]) === k &&
        !!m[2] === (k === 0) &&
        m[5] === ['Option<u64>', 'u64', 'SubjectMaskServiceError'][k],
      'closure ' + k,
    );
    return { name: m[3], line: Number(m[4]), blocks: parse(s, /^fn /).blocks };
  });
  const [update, success, error] = locs;
  const expect = (a, b, label) => check(JSON.stringify(a) === JSON.stringify(b), label);
  // Match the value flow, ordering, closure identity and normal exits.
  expect(
    main.blocks,
    [
      [
        '_4 = std::sync::atomic::Ordering::SeqCst;',
        '_5 = std::sync::atomic::Ordering::SeqCst;',
        '_3 = Atomic::<u64>::fetch_update::<' +
          update.name +
          '>(copy _1, move _4, move _5, const ZeroSized: ' +
          update.name +
          ') -> [return: bb1, unwind continue];',
      ],
      [
        '_2 = Result::<u64, u64>::map::<u64, ' +
          success.name +
          '>(move _3, const ZeroSized: ' +
          success.name +
          ') -> [return: bb2, unwind continue];',
      ],
      [
        '_0 = Result::<u64, u64>::map_err::<SubjectMaskServiceError, ' +
          error.name +
          '>(move _2, const ZeroSized: ' +
          error.name +
          ') -> [return: bb3, unwind continue];',
      ],
      ['return;'],
    ],
    'atomic chain',
  );
  const k = update.blocks[0]?.[0]?.match(/checked_add\(copy _2, const (\d+)_u64\)/)?.[1];
  const j = success.blocks[0]?.[0]?.match(/AddWithOverflow\(copy _2, const (\d+)_u64\)/)?.[1];
  check(k && j && BigInt(j) <= BigInt(k) && BigInt(k) < 1n << 64n, 'increment or possible mapped overflow');
  expect(
    update.blocks,
    [
      [
        '_0 = core::num::<impl u64>::checked_add(copy _2, const ' +
          k +
          '_u64) -> [return: bb1, unwind continue];',
      ],
      ['return;'],
    ],
    'update',
  );
  expect(
    success.blocks,
    [
      [
        '_3 = AddWithOverflow(copy _2, const ' + j + '_u64);',
        'assert(!move (_3.1: bool), "attempt to compute `{} + {}`, which would overflow", copy _2, const ' +
          j +
          '_u64) -> [success: bb1, unwind continue];',
      ],
      ['_0 = move (_3.0: u64);', 'return;'],
    ],
    'map',
  );
  expect(error.blocks, [['_0 = SubjectMaskServiceError::TokenExhausted;', 'return;']], 'error');
  const a = update.line,
    b = success.line;
  return [
    { line: a, op: 'copy', dst: '%old', args: ['@sequence'] },
    { line: a, op: 'checkedAdd64', dst: '%next', args: ['%old', { v: k }] },
    { line: a, op: 'present', dst: '%ok', args: ['%next'] },
    { line: a, op: 'branch', args: ['%ok'], no: 7 },
    { line: a, op: 'copy', dst: '@sequence', args: ['%next'] },
    { line: b, op: 'add64', dst: '%value', args: ['%old', { v: j }] },
    { line: b, op: 'return', args: ['%value'] },
    { line: error.line, op: 'return', args: [{ v: null }] },
  ];
}
export function lowerAllocator(mir) {
  const method = { params: [], signature: '&Atomic<u64> → Result<u64, SubjectMaskServiceError>' };
  try {
    method.code = allocate(allocatorSlice(mir));
  } catch (e) {
    method.unknown = e.message;
  }
  return analyze({
    format: 'sbs.behavior/1',
    owner: 'AtomicU64',
    initial: { '@sequence': '0' },
    opaque: {},
    methods: { next_token: method },
  });
}
