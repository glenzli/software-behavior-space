// These are conditional schedules. No assertion that the caller can supply
// a reentrant dependency or a synchronous exception in production.
function trace(steps) {
  let occupied = false;
  const active = new Set(), permitted = new Set();
  const result = [];
  for (const [actor, event] of steps) {
    if (event === 'check') {
      if (!occupied) permitted.add(actor);
    } else if (event === 'register') {
      if (!permitted.delete(actor)) throw new Error('登记前缺少成功检查');
      occupied = true;
      active.add(actor);
    } else if (event === 'release' || event === 'escape') {
      if (!active.delete(actor)) throw new Error('退出前缺少登记');
      if (event === 'release') occupied = false;
    } else throw new Error('未知探针动作');
    result.push({ actor, event, occupied, active: [...active],
      ...(event === 'check' && { admissible: permitted.has(actor) }) });
  }
  return result;
}

function schedules(other) {
  const prefix = [['other', 'check']];
  const enter = ['other', 'register'];
  const probe = ['retry', 'check'];
  const normal = [...prefix, enter, ['other', 'release'], probe];
  const controls = [];
  const calls = rows => (rows ?? []).filter(row => row.kind === 'call');
  const between = calls(other.blockers);
  if (between.length) {
    controls.push({ mode: 'reentry-before-registration', sites: between,
      assumes: ['the call can reenter and leave the first operation pending',
        'the other entrance continues without rechecking, then deletes the shared key'],
      trace: trace([...prefix, ['first', 'check'], ['first', 'register'], enter,
        ['other', 'release'], probe, ['retry', 'register']]) });
  }
  const uncovered = calls(other.protection?.blockers);
  if (uncovered.length) {
    controls.push({ mode: 'throw-before-try', sites: uncovered,
      assumes: ['the call throws before entering the protected block', 'no other cleanup runs'],
      trace: trace([...prefix, enter, ['other', 'escape'], probe]) });
  }
  if (!controls.length) return null;
  return { scope: 'conditional-set-model', reachable: 'UNKNOWN', externalEffects: 'UNKNOWN',
    check: other.check, write: other.write,
    assumes: ['one initially empty native Set', 'same runtime instance and key',
      'specified branches are reachable', 'no other writes', 'the control exits through a same-key deletion'],
    control: trace(normal), controls };
}

export function probes(record, site, proof, related) {
  if (proof.verdict !== 'QUALIFIED' || site?.write?.op !== 'add') return [];
  return related.unqualifiedRegistrations
    .filter(row => {
      const source = record.sites.find(s => s.line === row.check.line && s.column === row.check.column);
      return row.write.op === 'add' && row.check.guard === 'absent' && row.sameKeyHelper === 'same'
        && source?.receiver === 'same' && source.operand === 'same'
        && row.protection?.finallyFirstDelete?.candidate === true
        && !row.protection.blockers.some(block => block.kind === 'unresolved-control-flow');
    })
    .map(schedules).filter(Boolean);
}
