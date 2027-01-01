const input = (id, frames, rate, start, end, mode = 'Replace') =>
  ({ id, frames, rate, start, end, mode });

export const fixtures = [
  input('vox-one-under', 5999, 24000, 1000, 1250),
  input('vox-exact', 6000, 24000, 1000, 1250),
  input('vox-upstream-over', 6001, 24000, 1000, 1250),
  input('vox-display-last-over', 6011, 24000, 1000, 1250),
  input('vox-display-first-long', 6012, 24000, 1000, 1250),
  input('wave-exact', 24000, 24000, 1000, 2000),
  input('wave-upstream-over', 24001, 24000, 1000, 2000),
  input('nondivisible-fit', 749, 44100, 1000, 1017),
  input('nondivisible-over', 750, 44100, 1000, 1017),
  input('strictly-short-display', 5900, 24000, 1000, 1250),
  input('overlay-budget-bypass', 6001, 24000, 1000, 1250, 'Overlay'),
  input('insert-budget-bypass', 24001, 24000, 1000, 1000, 'Insert'),
  input('arithmetic-envelope', 67108864, 384000, 0, 14400000),
  input('zero-range-replace-slice', 1, 8000, 1000, 1000),
  input('frame-floor', 1, 384000, 0, 1),
  input('outside-order', 6000, 24000, 1250, 1000),
];
