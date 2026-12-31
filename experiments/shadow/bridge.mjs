import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prepare, temporary, next, root, hash } from './native.mjs';

const service = 'crates/shadow-desktop-bridge/src/export_queue_service';
export function linkTest(cwd) {
  // Only used on the private archive, after the production tree was identified.
  const probe = readFileSync(new URL('bridge.rs', import.meta.url));
  writeFileSync(join(cwd, service, 'sbs.rs'), probe, { flag: 'wx' });
  appendFileSync(join(cwd, service + '.rs'), '\n#[cfg(all(test, unix))]\nmod sbs;\n');
  return hash(probe);
}
export function bridge() {
  return temporary((dir) => {
    const { cwd, sources } = prepare(next, dir);
    const shadow = resolve(process.env.SHADOW_ROOT ?? join(root, '../shadow'));
    const cpp = execFileSync(
      'git',
      ['-C', shadow, 'archive', '--format=tar', next, '--', 'cpp/shadow-image'],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    execFileSync('tar', ['-xf', '-', '-C', cwd], { input: cpp });
    const probe = linkTest(cwd);
    const output = join(cwd, 'observations.json');
    const env = {
      ...process.env,
      CARGO_PROFILE_TEST_DEBUG: '0',
      CARGO_INCREMENTAL: '0',
      SHADOW_ENABLE_METAL: '0',
      SBS_RESULT: output,
    };
    execFileSync(
      'cargo',
      [
        'test',
        '--locked',
        '--offline',
        '--quiet',
        '-p',
        'shadow-desktop-bridge',
        '--lib',
        '--jobs',
        '5',
        '--target-dir',
        join(cwd, 'target'),
        '--',
        '--exact',
        'export_queue_service::sbs::sbs_cross_layer',
      ],
      { cwd, env, stdio: 'inherit' },
    );
    const rows = JSON.parse(readFileSync(output, 'utf8'));
    if (rows.length !== 288) throw Error('incomplete bridge run');
    return { sources: { ...sources, cpp: hash(cpp), probe }, rows };
  });
}
