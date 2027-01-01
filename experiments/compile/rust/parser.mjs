import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdir, mkdtemp, readdir, readFile, writeFile, access } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const pinned = ['syn-2.0.119', 'proc-macro2-1.0.113', 'quote-1.0.47', 'unicode-ident-1.0.27'];
const manifest = `[package]
name = "sbs-syn-front-end"
version = "0.0.0"
edition = "2021"

[dependencies]
syn = { path = "vendor/syn-2.0.119", default-features = false, features = ["full", "parsing", "printing"] }
proc-macro2 = { path = "vendor/proc-macro2-1.0.113", default-features = false, features = ["span-locations"] }
quote = { path = "vendor/quote-1.0.47", default-features = false }

[patch.crates-io]
proc-macro2 = { path = "vendor/proc-macro2-1.0.113" }
quote = { path = "vendor/quote-1.0.47" }
unicode-ident = { path = "vendor/unicode-ident-1.0.27" }
`;
const sources = new URL('../../../runs/compile/rust/', import.meta.url);
const source = new URL('./parser.rs', import.meta.url);
const target = process.arch === 'arm64' && process.platform === 'darwin' ? 'aarch64-apple-darwin'
  : process.arch === 'x64' && process.platform === 'darwin' ? 'x86_64-apple-darwin' : null;

export function toolchain() {
  const path = process.env.SBS_RUST_TOOLCHAIN ?? (target && join(homedir(), '.rustup', 'toolchains', '1.96.0-' + target));
  assert(path && isAbsolute(path), '需要已安装的绝对 Rust 工具链目录');
  return { rustc: join(path, 'bin', 'rustc'), cargo: join(path, 'bin', 'cargo') };
}

export async function lowPriority(command, args, { cwd, input, timeout = 30_000, env = process.env }) {
  // execFile has no input option. Feed only generated scalar fixtures to a spawned child.
  if (input !== undefined) {
    const { spawn } = await import('node:child_process');
    return await new Promise((resolve, reject) => {
      const child = spawn('nice', ['-n', '12', command, ...args], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
      const out = [];
      const err = [];
      const timer = setTimeout(() => child.kill(), timeout);
      child.stdout.on('data', (chunk) => out.push(chunk));
      child.stderr.on('data', (chunk) => err.push(chunk));
      child.on('error', (error) => { clearTimeout(timer); reject(error); });
      child.stdin.on('error', reject);
      child.on('close', (code, signal) => {
        clearTimeout(timer);
        if (code === 0) resolve({ stdout: Buffer.concat(out).toString(), stderr: Buffer.concat(err).toString() });
        else reject(Error(`isolated runner exited ${code ?? signal}`));
      });
      child.stdin.end(input);
    });
  }
  return exec('nice', ['-n', '12', command, ...args], { cwd, env, timeout, maxBuffer: 8 * 1024 * 1024 });
}

async function cached() {
  const registry = join(homedir(), '.cargo', 'registry', 'src');
  for (const name of (await readdir(registry)).sort()) {
    const directory = join(registry, name);
    const found = await Promise.allSettled(pinned.map(async (item) => access(join(directory, item, 'Cargo.toml'))));
    if (found.every(({ status }) => status === 'fulfilled')) return directory;
  }
  throw Error('离线源缓存缺少四项固定 Rust parser 依赖');
}

async function build() {
  const { rustc, cargo } = toolchain();
  await mkdir(sources, { recursive: true });
  const work = await mkdtemp(fileURLToPath(new URL('syntax-', sources)));
  const vendor = await cached();
  await mkdir(join(work, 'vendor'));
  for (const item of pinned) await cp(join(vendor, item), join(work, 'vendor', item), { recursive: true });
  await mkdir(join(work, 'src'));
  await writeFile(join(work, 'Cargo.toml'), manifest, { flag: 'wx' });
  await writeFile(join(work, 'src', 'main.rs'), await readFile(source), { flag: 'wx' });
  await lowPriority(cargo, ['build', '--offline', '--jobs', '1', '--quiet', '--target-dir', join(work, 'target')], {
    cwd: work,
    env: { PATH: process.env.PATH ?? '', CARGO_HOME: join(work, 'cargo-home'), CARGO_NET_OFFLINE: 'true',
      CARGO_INCREMENTAL: '0', RUSTC: rustc, RUSTFLAGS: '-C debuginfo=0' },
    timeout: 60_000,
  });
  return join(work, 'target', 'debug', 'sbs-syn-front-end');
}

let parser;
export async function parseFile(path, entry, work) {
  parser ??= build().catch((error) => {
    parser = undefined;
    throw error;
  });
  const { stdout } = await lowPriority(await parser, [path, entry], { cwd: work });
  return JSON.parse(stdout);
}
