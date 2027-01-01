const entry = (path, name, lastOpened) => ({ path, name, lastOpened });
const remember = (path, name, lastOpened) => ({ op: 'remember', path, name, lastOpened });
const forget = path => ({ op: 'forget', path });
const settings = recentProjects => ({ theme: 'fixture-theme', detail: { levels: [1, 3] }, recentProjects });

export const fixtures = [
  {
    id: 'mixed',
    files: ['book.scproj'],
    aliases: { 'alias.scproj': 'book.scproj' },
    initial: settings([
      entry('alias.scproj', 'Historical alias', 1),
      entry('missing.scproj', 'Missing book', 2),
      entry('book.scproj', 'Historical target', 3),
    ]),
    actions: [
      remember('book.scproj', 'Open target', 4),
      remember('alias.scproj', 'Open alias', 5),
      forget('alias.scproj'),
      forget('book.scproj'),
    ],
  },
  ...['book', 'alias'].map(spelling => ({
    id: spelling + '-history',
    files: ['book.scproj'],
    aliases: { 'alias.scproj': 'book.scproj' },
    initial: settings([entry(spelling + '.scproj', 'Same book', 1)]),
    actions: [forget('book.scproj')],
  })),
  {
    id: 'capacity-and-fallback',
    files: [],
    aliases: {},
    initial: settings(Array.from({ length: 11 }, (_, index) =>
      entry('item-' + index + '.scproj', 'Item ' + index, index))),
    actions: [remember('missing.scproj', 'Fallback', 12), remember('missing.scproj', 'Again', 13)],
  },
];
