import assert from 'node:assert/strict';

const fault = Object.freeze({});

function sameContent(ir, left, right) {
  const project = value => Object.fromEntries(Object.entries(value).filter(([key]) => !ir.comparator.ignoresTopLevel.includes(key)));
  const a = project(left), b = project(right);
  assert.equal(ir.comparator.strategy, 'recursive-json', '本夹具只解释已核定的递归比较器');
  return Object.keys(a).length === Object.keys(b).length
    && Object.keys(a).every(key => Object.hasOwn(b, key) && Object.is(a[key], b[key]));
}

function evaluateWorld(ir, input) {
  let entries = [];
  let cursor = -1;
  let notices = 0;
  let trace = [];
  let mode = 'ok';
  const canUndo = () => cursor > 0;
  const canRedo = () => cursor >= 0 && cursor < entries.length - 1;

  function copy(value) {
    trace.push({ kind: 'clone', args: [value], mode });
    if (mode === 'notify-ok' || mode === 'notify-throw') {
      notices++;
      trace.push({ kind: 'notice' });
    }
    if (mode === 'throw' || mode === 'notify-throw') {
      trace.push({ kind: 'throw', reason: 'injected-clone' });
      throw fault;
    }
    return { ...value };
  }

  function condition(test, value) {
    switch (test) {
      case 'cannotUndo': return !canUndo();
      case 'cannotRedo': return !canRedo();
      case 'overCapacity': return entries.length > ir.storage.maxEntries;
      case 'equivalentAtCursor': {
        if (cursor < 0) return false;
        const args = [entries[cursor], value];
        const equal = sameContent(ir, ...args);
        trace.push({ kind: 'compare', args, equal });
        return equal;
      }
      default: throw Error('未知的历史守卫 ' + test);
    }
  }

  function sequence(body, value, frame) {
    for (const statement of body) {
      switch (statement.op) {
        case 'if': {
          const signal = sequence(condition(statement.test, value) ? statement.then : statement.else, value, frame);
          if (signal) return signal;
          break;
        }
        case 'resetEntries': entries = value === undefined ? [] : [copy(value)]; break;
        case 'setTip': cursor = entries.length - 1; break;
        case 'replaceCurrent': entries[cursor] = copy(value); break;
        case 'truncateFuture': entries = entries.slice(0, cursor + 1); break;
        case 'append': entries.push(copy(value)); break;
        case 'captureClone': frame.copied = copy(value); break;
        case 'appendCaptured':
          assert(Object.hasOwn(frame, 'copied'), '无已求值副本');
          entries.push(frame.copied);
          break;
        case 'trimCapacity': entries = entries.slice(-ir.storage.maxEntries); break;
        case 'moveBack': cursor--; break;
        case 'moveForward': cursor++; break;
        case 'returnSnapshot': return { value: copy(entries[cursor]) };
        case 'returnNull': return { value: null };
        case 'returnVoid': return { value: undefined };
        default: throw Error('未知的历史语句 ' + statement.op);
      }
    }
    return undefined;
  }

  const run = (action, value) => sequence(ir.actions[action].body, value, {})?.value;
  const report = ok => ({ ok, canUndo: canUndo(), canRedo: canRedo(), notices, cursor, length: entries.length,
    eq: trace.find(event => event.kind === 'compare')?.equal ?? null,
    current: entries[cursor], entries: [...entries], trace });
  const [a, b, c] = input.history;
  run('reset', a);
  run('push', b);
  run('push', c);
  assert(run('undo') !== null, '前缀撤销不可用');
  const seeded = report(true);
  const push = next => {
    trace = [];
    mode = next;
    let ok = true;
    try { run('push', input.draft); } catch (error) {
      if (error !== fault) throw error;
      ok = false;
    }
    return report(ok);
  };
  return { id: input.id, seeded, first: push(input.modes[0]), retry: push(input.modes[1]) };
}

export function evaluate(ir, inputs) {
  assert.equal(ir.format, 'sbs.assurance-history-ir/1', '未登记的 History IR');
  return inputs.map(input => evaluateWorld(ir, input));
}
