import { loadPaint } from '../load.mjs';
import { controlledIO } from '../port.mjs';
import { driver } from '../driver.mjs';
import { observePath } from './selection.mjs';
import { normalStudy, recoveryStudy } from './study.mjs';
import { environment, createArchive, getMasks } from './archive.mjs';

const api = await loadPaint();
const archive = createArchive(environment(api.evidence));
const record = (replay) => async (name, collect) => {
  const data = await collect(replay);
  archive.save(name, data);
  return data;
};
const normal = await controlledIO((select) =>
  normalStudy(record((path) => observePath(api, select, path))),
);
const recovery = await controlledIO((select) => recoveryStudy(record(driver(api, select)), getMasks));
for (const [k, v] of Object.entries({ ...normal, ...recovery }))
  archive.save(k, v, ['selection', 'cases', 'probes'].includes(k));
api.checkSources();
console.log(
  JSON.stringify(
    {
      ...archive.close(),
      learned: normal.normal.learned.selected,
      plusUndo: normal.horizon.two.fit.selected,
      nine: normal.horizon.frozen,
      controls: Object.fromEntries(Object.entries(recovery.controls.hits).map(([k, v]) => [k, v.total])),
      cases: recovery.transfer.total,
      triples: recovery.transfer.triples,
    },
    null,
    2,
  ),
);
