function flush(draft, dirty, parity) {
  const journal = [];
  if (dirty) {
    journal.push(draft);
  }
  dirty = false;
  parity = !parity;
  return ['OK', [draft, dirty, parity], journal];
}
