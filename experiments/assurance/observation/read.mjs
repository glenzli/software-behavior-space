import assert from 'node:assert/strict';
import { readJSON, published, verifyBundle } from '../engine.mjs';

try {
  const pins = readJSON(new URL('./pins.json', import.meta.url));
  const bundles = {};
  for (const track of ['history', 'writer']) {
    const expected = pins[track];
    for (const phase of ['plan', 'run', 'audit']) {
      assert.match(expected?.[phase], /^[a-f0-9]{64}$/, `${track} 缺独立公布的 ${phase} 摘要`);
    }
    bundles[track] = verifyBundle(published(track), track, expected);
  }
  process.stdout.write(JSON.stringify(bundles));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
