// The box image's entrypoint (runner/box/entrypoint.sh) on InstaBox, where
// the machine's `env` isn't in a boot service's environment and has to be
// read from InstaBox's file. Run with sh here: nothing past the checks runs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ENTRY = path.resolve(import.meta.dirname, '../../box/entrypoint.sh');

function run(file: string | undefined, env: Record<string, string> = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-entry-'));
  const envFile = path.join(dir, 'env');
  if (file !== undefined) fs.writeFileSync(envFile, file);
  // PATH with no node: were the checks passed, the exec would fail rather than start a runner.
  const r = spawnSync('/bin/sh', [ENTRY], { env: { PATH: '/usr/bin:/bin', THREADBEAR_INSTABOX_ENV_FILE: envFile, ...env }, encoding: 'utf8' });
  fs.rmSync(dir, { recursive: true, force: true });
  return { code: r.status, err: r.stderr };
}

test('with no boot token and no InstaBox file it stops with 64, as on Fly', () => {
  const r = run(undefined);
  assert.equal(r.code, 64);
  assert.match(r.err, /THREADBEAR_BOX_BOOT isn't set/);
});

test("on InstaBox with no boot token it ends clean, so the unit isn't restarted in a loop", () => {
  const r = run('NODE_ENV=production\n');
  assert.equal(r.code, 0);
  assert.match(r.err, /THREADBEAR_BOX_BOOT isn't set/);
  assert.equal(run('NODE_ENV=production\n', { THREADBEAR_BOX_STRICT: '1' }).code, 64);
});

test("the boot token is read from InstaBox's file: plain, exported or quoted", () => {
  // The token alone: the next check (no sync URL) shows it was taken.
  for (const line of ['THREADBEAR_BOX_BOOT=tbt_abc', 'export THREADBEAR_BOX_BOOT=tbt_abc', 'THREADBEAR_BOX_BOOT="tbt_abc"', "THREADBEAR_BOX_BOOT='tbt_abc'"]) {
    const r = run(`OTHER=1\n${line}`);
    assert.equal(r.code, 64, line);
    assert.match(r.err, /THREADBEAR_BOX_BOOT is set but THREADBEAR_SYNC_URL isn't/, line);
  }
});

test('with both read from the file it gets past the checks', () => {
  const r = run('THREADBEAR_BOX_BOOT=tbt_abc\nTHREADBEAR_SYNC_URL=https://x.convex.cloud\n');
  // Past both messages: it fails at the runner's folder, which a Mac doesn't have.
  assert.doesNotMatch(r.err, /isn't set|isn't, so/);
  assert.notEqual(r.code, 64);
  assert.notEqual(r.code, 0);
});

test('the file is read, never run, and only the three names are taken', () => {
  const marker = path.join(os.tmpdir(), `tb-entry-marker-${process.pid}`);
  fs.rmSync(marker, { force: true });
  const r = run(`$(touch ${marker})\nPATH=/nowhere\nIS_SANDBOX=0\nTHREADBEAR_BOX_BOOT=$(touch ${marker})\n`);
  assert.equal(fs.existsSync(marker), false);
  assert.match(r.err, /THREADBEAR_BOX_BOOT is set but THREADBEAR_SYNC_URL isn't/);
});

test('what the machine was started with wins over the file', () => {
  const r = run('THREADBEAR_SYNC_URL=https://file.convex.cloud\n', { THREADBEAR_BOX_BOOT: 'tbt_env' });
  assert.notEqual(r.code, 64);
  assert.doesNotMatch(r.err, /isn't set/);
});

test("on InstaBox a runner that has ended isn't started again by the unit's restart", () => {
  const done = path.join(os.tmpdir(), `tb-entry-done-${process.pid}`);
  fs.writeFileSync(done, 'exit 1\n');
  try {
    const env = 'THREADBEAR_BOX_BOOT=tbt_abc\nTHREADBEAR_SYNC_URL=https://x.convex.cloud\n';
    const r = run(env, { THREADBEAR_BOX_DONE_FILE: done });
    assert.equal(r.code, 0);
    assert.match(r.err, /already run and ended \(exit 1\)/);
    // Off InstaBox (no file) the mark means nothing: Fly stops the machine when the runner exits.
    assert.notEqual(run(undefined, { THREADBEAR_BOX_DONE_FILE: done, THREADBEAR_BOX_BOOT: 'tbt_abc', THREADBEAR_SYNC_URL: 'https://x.convex.cloud' }).code, 0);
  } finally {
    fs.rmSync(done, { force: true });
  }
});
