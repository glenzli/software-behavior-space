export const synthetic = [
  {
    id: 'insert-after-trim-default', name: 'lookup',
    base: "function lookup(x: string) { const k = x.trim() || 'plain'; return 'old' }",
    target: "function lookup(x: string) { const k = x.trim() || 'plain'; if (k === 'blue') return 'new'; return 'old' }",
    seeds: ['', 'BLUE'], matched: 1, changed: true, certificate: 'guard-insertion',
  },
  {
    id: 'unchanged-key-changed-branch', name: 'lookup',
    base: "function lookup(x: string) { if (x === 'blue') return 1; return 0 }",
    target: "function lookup(x: string) { if (x === 'blue') return 2; return 0 }",
    seeds: ['plain'], matched: 0, certificate: null,
  },
  {
    id: 'unreachable-duplicate', name: 'lookup',
    base: "function lookup(x: string) { if (x === 'blue') return 1; return 0 }",
    target: "function lookup(x: string) { if (x === 'blue') return 1; if (x === 'blue') return 2; return 0 }",
    seeds: ['plain'], matched: 0, certificate: 'guard-insertion', expectedRefusal: 'minimal-input-does-not-reach-guard',
  },
  {
    id: 'covered-by-normalized-old-seed', name: 'lookup',
    base: "function lookup(x: string) { const k = x.trim(); return 0 }",
    target: "function lookup(x: string) { const k = x.trim(); if (k === 'blue') return 1; return 0 }",
    seeds: [' BLUE ', ' blue '], matched: 0, certificate: 'guard-insertion', expectedRefusal: 'already-covered-by-old-seeds',
  },
  {
    id: 'impossible-trim-literal', name: 'lookup',
    base: "function lookup(x: string) { const k = x.trim(); return 0 }",
    target: "function lookup(x: string) { const k = x.trim(); if (k === ' blue ') return 1; return 0 }",
    seeds: ['plain'], matched: 0, certificate: 'guard-insertion',
    expectedRefusal: 'normalization-has-no-certified-minimal-preimage',
  },
  {
    id: 'remove-strict-equality', name: 'lookup',
    base: "function lookup(x: string) { if ('blue' === x) return 1; return 0 }",
    target: "function lookup(x: string) { return 0 }",
    seeds: ['BLUE'], matched: 1, changed: true, certificate: 'guard-deletion',
  },
  {
    id: 'missing-argument-follows-default', name: 'lookup',
    base: "function lookup(x: string = 'blue') { return 0 }",
    target: "function lookup(x: string = 'blue') { if (x === 'blue') return 1; return 0 }",
    seeds: [undefined], matched: 0, certificate: 'guard-insertion', expectedRefusal: 'already-covered-by-old-seeds',
  },
  {
    id: 'falsey-string-shortest-key-preimage', name: 'lookup',
    base: "function lookup(x: string) { const k = x || 'plain'; return 0 }",
    target: "function lookup(x: string) { const k = x || 'plain'; if (k === 'plain') return 1; return 0 }",
    seeds: ['PLAIN'], matched: 1, changed: true, certificate: 'guard-insertion', expectedInput: '',
  },
];
