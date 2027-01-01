const modes = ['ok', 'notify-ok', 'throw', 'notify-throw'];
const project = (name, body) => ({ project_name: name, global_script: body });

export function inputs() {
  return [true, false].flatMap(equal => modes.flatMap(firstMode => modes.map(retryMode => ({
    id: [equal ? 'same' : 'changed', firstMode, retryMode].join('.'),
    history: ['A', 'B', 'C'].map(name => project(name, name)),
    draft: project('X', equal ? 'B' : 'X'),
    modes: [firstMode, retryMode],
  }))));
}
