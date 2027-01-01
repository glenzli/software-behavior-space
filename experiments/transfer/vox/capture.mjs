import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fixtures } from './fixtures.mjs';
import { certificate, domainFailure } from './proof.mjs';

const exec = promisify(execFile);
const sha256 = content => createHash('sha256').update(content).digest('hex');
export const paths = {
  vox: [
    'crates/vox-core/src/project/dubbing.rs',
    'crates/vox-core/src/project/dubbing/tests.rs',
    'crates/vox-core/src/domain/audio.rs',
    'crates/vox-core/src/audio.rs',
  ],
  wave: [
    'crates/echo-desktop-bridge/src/vox_dubbing/protocol.rs',
    'crates/echo-desktop-bridge/src/vox_dubbing/tests.rs',
    'crates/echo-domain/src/assembly/dubbing.rs',
    'crates/echo-domain/src/assembly.rs',
  ],
};
const complete = parts => parts.join('\n') + '\n';

function selected(source, opening, indent = '') {
  const start = source.indexOf('\n' + indent + opening);
  const end = source.indexOf('\n' + indent + '}\n', start + 1);
  assert.ok(start >= 0 && end > start && source.lastIndexOf('\n' + indent + opening) === start, opening);
  return source.slice(start + 1, end + indent.length + 2);
}

function includes(source, lines) {
  for (const line of lines) assert.ok(source.includes(line), 'source shape changed: ' + line);
}

const compact = code => code.replace(/\/\/[^\n]*/g, '').replace(/\s/g, '');

function selectBudget(vox, wave) {
  const [provider, producerTests, valueContract, pcm] = vox;
  const [consumer, consumerTests, placement, assembly] = wave;
  const round = selected(provider, 'fn rounded_duration(');
  const check = selected(provider, 'fn check_budget(');
  const validate = selected(consumer, 'pub fn validate_budget(', '    ');
  const roundingStatement = 'let duration = ((frames * 1000 + u64::from(rate) / 2) / u64::from(rate)).max(1);';
  includes(consumer, [roundingStatement, 'const MAX_AUDIO_BYTES: u64 = 128 * 1024 * 1024;',
    'let audio = read_bounded(&path.with_file_name("voice.wav"), MAX_AUDIO_BYTES)?;',
    'pub frames: u64,', 'pub sample_rate_hz: u32,', '!(8000..=384_000).contains(&rate)',
    'let align = usize::from(channels) * 2;', 'if data == 0 || data % align != 0']);
  includes(provider, ['const MAX_AUDIO_BYTES: u64 = 128 * 1024 * 1024;',
    'const MAX_TIMELINE_MS: u64 = 4 * 60 * 60 * 1000;', 'pub start_ms: u64,', 'pub end_ms: u64,',
    'let bytes = read_bounded(&wav, MAX_AUDIO_BYTES)?;', '!(1..=2).contains(&contract.channels)',
    '!(8000..=384_000).contains(&contract.sample_rate_hz)', 'range.start_ms >= range.end_ms']);
  includes(valueContract, ['pub frame_count: u64,', 'pub sample_rate_hz: u32,']);
  includes(pcm, ['let expected_block_align = channels.checked_mul(2).ok_or_else(invalid_audio)?;',
    'block_align != expected_block_align', 'bits_per_sample != 16',
    'data_bytes.len() / usize::from(format.block_align)', 'data_bytes.is_empty()']);
  includes(placement, ['_ => self.start_ms >= self.end_ms,',
    'self.end_ms > assembly.duration_millis()']);
  includes(assembly, ['pub const MAX_ASSEMBLY_DURATION_MILLIS: u64 = 4 * 60 * 60 * 1_000;']);
  includes(producerTests, ['fn replacement_budget_uses_frames_and_cancellation_blocks_delivery()',
    'start_ms: 1000,', 'f.request(DubbingMode::Replace, 1250)',
    'accepted_recording(&project, 6001)', 'wave.push_pcm(24_000, 1,', '"dubbing_over_budget"']);
  includes(consumerTests, ['fn stale_cancelled_mismatched_and_over_budget_returns_never_admit_media()',
    'f.task(DubbingMode::Replace, 1000, 2000)', 'f.publish(&too_long, 24001)',
    'let audio = wav(24000, 1, frames, true);', '.contains("longer")']);
  assert.equal(compact(round),
    compact('fn rounded_duration(contract: &AudioValueContract) -> u64 { let rate = u64::from(contract.sample_rate_hz); ((contract.frame_count * 1000 + rate / 2) / rate).max(1) }'));
  assert.equal(compact(check),
    compact('fn check_budget(request: &DubbingRequest, contract: &AudioValueContract) -> Result<()> { if request.mode == DubbingMode::Replace && u128::from(contract.frame_count) * 1000 > u128::from(request.target.end_ms - request.target.start_ms) * u128::from(contract.sample_rate_hz) { return Err(Error::new("dubbing_over_budget")); } Ok(()) }'));
  assert.equal(compact(validate),
    compact('pub fn validate_budget(&self, mode: DubbingMode, start_ms: u64, end_ms: u64,) -> Result<(), String> { if mode == DubbingMode::Replace && self.manifest.frames * 1000 > end_ms.saturating_sub(start_ms) * u64::from(self.manifest.sample_rate_hz) { return Err("Vox voice is longer than the replacement range; shorten or regenerate it".into(),); } Ok(()) }'));
  const forms = {
    vox: { gate: 'Replace', rejectComparison: '>', productBits: 128, subtract: 'ordered-u64' },
    wave: { gate: 'Replace', rejectComparison: '>', productBits: 64, subtract: 'saturating-u64' },
  };
  return { round, check, validate, roundingStatement, forms };
}

function makeRust({ round, check, validate, roundingStatement }) {
  const cases = fixtures.filter(input => !domainFailure(input)).map(
    ({ id, frames, rate, start, end, mode }) =>
      '    run("' + id + '", DubbingMode::' + mode + ', ' + [frames, rate, start, end].join(', ') + ');');
  return complete([
    '#[derive(Clone, Copy, PartialEq, Eq)] enum DubbingMode { Overlay, Replace, Insert }',
    'struct AudioValueContract { sample_rate_hz: u32, frame_count: u64 }',
    'struct DubbingTarget { start_ms: u64, end_ms: u64 }',
    'struct DubbingRequest { mode: DubbingMode, target: DubbingTarget }',
    'struct Error { code: &\'static str }',
    'impl Error { fn new(code: &\'static str) -> Self { Self { code } } }',
    'type Result<T, E = Error> = std::result::Result<T, E>;',
    'struct ResultManifest { sample_rate_hz: u32, frames: u64 }',
    'struct Candidate { manifest: ResultManifest }',
    round, check, 'impl Candidate {', validate, '}',
    'fn wave_display(frames: u64, rate: u32) -> u64 {', '    ' + roundingStatement, '    duration', '}',
    'fn rounded_mutant(mode: DubbingMode, start: u64, end: u64, duration: u64) -> bool {',
    '    mode != DubbingMode::Replace || duration <= end.saturating_sub(start)',
    '}',
    'fn run(id: &str, mode: DubbingMode, frames: u64, rate: u32, start: u64, end: u64) {',
    '    let contract = AudioValueContract { sample_rate_hz: rate, frame_count: frames };',
    '    let request = DubbingRequest { mode, target: DubbingTarget { start_ms: start, end_ms: end } };',
    '    let candidate = Candidate { manifest: ResultManifest { sample_rate_hz: rate, frames } };',
    '    let vox = check_budget(&request, &contract).err().map(|error| error.code).unwrap_or("OK");',
    '    let vox_display = rounded_duration(&contract);',
    '    let wave = candidate.validate_budget(mode, start, end).err().unwrap_or_else(|| "OK".into());',
    '    let wave_display = wave_display(frames, rate);',
    '    let mutant = rounded_mutant(mode, start, end, vox_display);',
    '    println!("{id}\\t{vox}\\t{wave}\\t{vox_display}\\t{wave_display}\\t{mutant}");',
    '}',
    'fn main() {', ...cases, '}',
  ]);
}

function mirSummary(mir) {
  const vox = selected(mir, 'fn check_budget(');
  const validate = mir.match(/^fn ([^\n]+::validate_budget\()/m)?.[1];
  assert.ok(validate, 'Candidate MIR method');
  const wave = selected(mir, 'fn ' + validate);
  includes(vox, ['const check_budget::promoted[0]', 'MulWithOverflow(', 'SubWithOverflow(', 'Gt(', 'u128']);
  includes(wave, ['const Candidate::validate_budget::promoted[0]', 'MulWithOverflow(', '::saturating_sub(', 'Gt(', 'u64']);
  includes(selected(mir, 'const check_budget::promoted[0]:'), ['DubbingMode::Replace;']);
  includes(selected(mir, 'const ' + validate.slice(0, -1) + '::promoted[0]:'), ['DubbingMode::Replace;']);
  for (const method of [vox, wave]) assert.equal(method.match(/MulWithOverflow\(/g)?.length, 2);
  return {
    vox: { checkedMultiply: true, checkedSubtract: true, saturatingSubtract: false, strictGreater: true },
    wave: { checkedMultiply: true, checkedSubtract: false, saturatingSubtract: true, strictGreater: true },
  };
}

async function sourceFiles(repo, revision, names) {
  return Promise.all(names.map(async path => {
    const { stdout } = await exec('git',
      ['--no-optional-locks', '--no-replace-objects', '-C', repo, 'show',
        '--no-ext-diff', '--no-textconv', revision + ':' + path],
      { encoding: 'buffer', env: { ...process.env, GIT_NO_LAZY_FETCH: '1' } });
    return stdout;
  }));
}

export async function captureNative(spec, { repo, work }) {
  assert.ok(isAbsolute(repo) && isAbsolute(work));
  assert.deepEqual(await readdir(work), [], 'capture needs empty work directory');
  work = await realpath(work);
  const [vox, wave] = await Promise.all([
    sourceFiles(repo, spec.before, paths.vox),
    sourceFiles(resolve(repo, '../' + spec.peerRepo), spec.after, paths.wave),
  ]);
  const fromBuffer = bytes => bytes.toString('utf8');
  const selected = selectBudget(vox.map(fromBuffer), wave.map(fromBuffer));
  const generated = makeRust(selected);
  await writeFile(join(work, 'budget.rs'), generated);
  const command = ['rustc', '--edition=2021', '-C', 'overflow-checks=yes', '-C', 'codegen-units=1',
    '--emit=link,mir', '--out-dir', '.', 'budget.rs'];
  const env = { ...process.env, TMPDIR: work, TMP: work, TEMP: work, RUST_BACKTRACE: '0' };
  await exec(command[0], command.slice(1), { cwd: work, env, timeout: 30000 });
  const [{ stdout }, rust, mir] = await Promise.all([
    exec(join(work, 'budget'), [], { cwd: work, env, timeout: 10000 }),
    exec('rustc', ['--version'], { cwd: work, env, timeout: 10000 }),
    readFile(join(work, 'budget.mir'), 'utf8'),
  ]);
  const rows = stdout.trim().split('\n').map(line => {
    const [id, vox, wave, voxDisplay, waveDisplay, mutant, ...extra] = line.split('\t');
    assert.ok(id && vox && wave && ['true', 'false'].includes(mutant) && extra.length === 0);
    return { id, status: 'observed', vox, wave, voxDisplay: Number(voxDisplay), waveDisplay: Number(waveDisplay),
      roundedAccepted: mutant === 'true' };
  });
  const records = fixtures.map(input => {
    const unknown = domainFailure(input);
    if (unknown !== null) return { id: input.id, status: 'unknown', reason: unknown };
    const row = rows.shift();
    assert.equal(row?.id, input.id);
    return row;
  });
  assert.deepEqual(rows, []);
  return {
    endpoints: {
      vox: { repo: spec.repo, revision: spec.before },
      wave: { repo: spec.peerRepo, revision: spec.after },
    },
    originals: Object.fromEntries(Object.entries({ vox, wave }).map(([endpoint, files]) =>
      [endpoint, Object.fromEntries(files.map((bytes, index) => [paths[endpoint][index], sha256(bytes)]))])),
    projectedSource: sha256(generated),
    mir: { sha256: sha256(mir), checks: mirSummary(mir) },
    command,
    rustc: rust.stdout.trim(),
    fixtures,
    records,
    normalizedForms: selected.forms,
    certificate: certificate(),
  };
}
