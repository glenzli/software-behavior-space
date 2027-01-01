const bookFile = 'app/src/components/studio/useIllustrationQueue.ts';

export const sources = [
  { id: 'book0', repo: 'storybook-co-editor', revision: '4e02c4ba73f99f635909b29bf05b0863659f4d12',
    file: bookFile, blob: '4bfd1a6b4f1413883f4f74695fd0099df407b7be',
    sha256: '29b75c634eeea5f604973b5ca2522fd9cb03b15dda09c1d7d7a3bba2c6ab9dbe' },
  { id: 'book1', repo: 'storybook-co-editor', revision: '20acd8960ae4be26166aeda07c6f507dee2dc8bd',
    file: bookFile, blob: 'c005b076c6e1a9ef022a931ddbf4c5df8c5b4ff4',
    sha256: 'c927dcbea3af0fbe242312c239e7a3377be30ce37212cee1592588b68550638c' },
  { id: 'book2', repo: 'storybook-co-editor', revision: '9e3353d39418f1577248dfe74d986099ebd4e16f',
    file: bookFile, blob: '9d3ec6cd19b918790cc14124407c6bd29838075d',
    sha256: 'c9d93aa7c5fb32ca10fa59034d977f6964ad77ceee0ac772d58ddc5994fa1e50' },
  { id: 'midi', repo: 'rhythm', revision: '9483e6be8068c418273ae5a27abfb9c343f49894',
    file: 'src/music/midiImport.ts', blob: '39069422c4bf93cf898ab7fa5a73b96b93e41e55',
    sha256: '51c2373c704ec850afb8723708f4d31cbeeb099fbaaa22b108980624b002b63f' },
];

export const compiler = { version: '6.0.3', sha256: '569177652966bd528c319171c7dd22860dbf72bde116cbc4f644f1d02bb12e39' };

function job(id, page, region, workspaceId = 'w0') {
  return { id, page: { id: page }, workspaceId, ...(region === null ? {} : { region: { id: region } }) };
}

const pairs = [
  { id: 'same-page-same-region', first: job('a', 'p0', 'r0'), second: job('b', 'p0', 'r0') },
  { id: 'same-page-different-region', first: job('a', 'p0', 'r0'), second: job('b', 'p0', 'r1') },
  { id: 'different-page-same-region', first: job('a', 'p0', 'r0'), second: job('b', 'p1', 'r0') },
  { id: 'same-page-same-region-cross-workspace', first: job('a', 'p0', 'r0'), second: job('b', 'p0', 'r0', 'w1') },
  { id: 'neither-has-region', first: job('a', 'p0', null), second: job('b', 'p0', null) },
  { id: 'missing-versus-empty-region', first: job('a', 'p0', null), second: job('b', 'p0', '') },
  { id: 'separator-strings', first: job('a', 'p|x', 'r"\\'), second: job('b', 'p', 'x|r"\\') },
];

const gridNote = (start, end, velocity) => ({ start, end, pitch: 48, velocity });
const rhythm = [
  { id: 'same-key', notes: [gridNote(0, 4, 27), gridNote(0, 4, 89)] },
  { id: 'same-pitch-different-tail', notes: [gridNote(0, 4, 27), gridNote(0, 3, 89)] },
  { id: 'same-pitch-different-start', notes: [gridNote(0, 4, 27), gridNote(2, 6, 89)] },
];

export const fixtures = { pairs, rhythm, splitStore: { channel: 2, value: 7, settings: [35, 70] } };
