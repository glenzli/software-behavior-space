export const schedules = ['held', 'returned'];
export const inputs = [...'ABCDX!'];
// '!' is a bounded service window. Request or clear opens an obligation.
// Generate legal scripts without reading any controller data.
export function suite(depth = 3) {
  const paths = [];
  function grow(word, owed) {
    if (word.length === depth) {
      const script = owed ? word + '!' : word;
      for (const schedule of schedules) paths.push({ script, schedule });
      return;
    }
    for (const action of inputs) {
      if (action === '!' && !owed) continue;
      grow(word + action, action !== '!');
    }
  }
  grow('', false);
  return paths;
}
export const contracts = suite();
export function expand({ script, schedule }) {
  const steps = [...script].map((op) => (op === '!' ? 'PFPFP' : op + (schedule === 'returned' ? 'F' : '')));
  return { ops: steps.join(''), steps };
}
