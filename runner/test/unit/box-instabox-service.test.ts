// InstaBox through the service (convex/boxService.ts, convex/boxes.ts): a
// thread's whole life on an InstaBox virtual runner (create, boot exchange,
// save, sleep as a pause, wake as a resume, archive and delete), and Fly
// beside it, untouched. Fake HTTP APIs only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, claimAndFinish, load, outcome } from '../helpers/convex-memory.ts';
import { boxBackend, OWNER } from '../helpers/box-backend.ts';
import { fakeFly } from '../helpers/fake-fly.ts';
import { fakeInstabox } from '../helpers/fake-instabox.ts';

const boxes = load('boxes');
const service = load('boxService');
const sync = load('sync');

const SNAPSHOT = 'sn_threadbearrunner0000000001';
const FLY_IMAGE = `registry.fly.io/threadbear-box@sha256:${'1'.repeat(64)}`;
const ENV = ['INSTABOX_API_KEY', 'INSTABOX_API_KEY_TEAM2', 'INSTABOX_SNAPSHOT_ID', 'INSTABOX_EGRESS_ALLOWLIST', 'FLY_API_TOKEN', 'FLY_APP', 'CONVEX_CLOUD_URL'] as const;

async function setup(opts: { accountKey?: string; snapshotEnv?: boolean } = {}) {
  const b = await boxBackend();
  const ib = fakeInstabox();
  const fly = fakeFly({ apps: ['tb-boxes'] });
  const prev = Object.fromEntries(ENV.map((k) => [k, process.env[k]]));
  for (const k of ENV) delete process.env[k];
  process.env[opts.accountKey ? 'INSTABOX_API_KEY_TEAM2' : 'INSTABOX_API_KEY'] = ib.token;
  if (opts.snapshotEnv) process.env.INSTABOX_SNAPSHOT_ID = SNAPSHOT;
  process.env.FLY_API_TOKEN = 'fly-token';
  process.env.FLY_APP = 'tb-boxes';
  process.env.CONVEX_CLOUD_URL = 'https://unit.convex.cloud';
  // Each provider's host goes to its own fake, so both run in one test.
  const origFetch = globalThis.fetch;
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    const s = String(url);
    if (s.startsWith('https://api.instabox.sh/')) return ib.fetch(s.replace('https://api.instabox.sh', ib.url), init);
    if (s.startsWith('https://api.machines.dev/')) return fly.fetch(s.replace('https://api.machines.dev', 'https://fly.test'), init);
    return origFetch(url, init);
  }) as typeof fetch;
  const cleanup = () => {
    globalThis.fetch = origFetch;
    for (const k of ENV) {
      if (prev[k] === undefined) delete process.env[k];
      else process.env[k] = prev[k];
    }
  };
  return { ...b, ib, fly, cleanup };
}

const addService = (s: Awaited<ReturnType<typeof setup>>, extra: Record<string, unknown> = {}) =>
  call(s.ctx, boxes.setRunnerService, { key: OWNER, name: 'Cloud (InstaBox)', provider: 'instabox', image: SNAPSHOT, box: { cpus: 2, memoryMb: 4096 }, ...extra });

test('an InstaBox runner takes a snapshot id and an InstaBox size, and nothing InstaBox would refuse', async () => {
  const s = await setup();
  try {
    assert.equal(service.pauseSupported('instabox', 4096), true);
    assert.equal(service.pauseSupported('instabox', 16384), true);
    assert.equal(service.pauseSupported('fly', 4096), false);
    const refused = async (extra: Record<string, unknown>) => outcome(addService(s, extra));
    // A snapshot's name, or an OCI image: neither is something a box boots here.
    assert.equal(await refused({ image: 'threadbear-runner' }), 'badArgs');
    assert.equal(await refused({ image: FLY_IMAGE }), 'badArgs');
    // No 2 GiB machine on InstaBox, and never an in-between size.
    assert.equal(await refused({ box: { cpus: 1, memoryMb: 2048 } }), 'badArgs');
    assert.equal(await refused({ box: { cpus: 2, memoryMb: 8192 } }), 'badArgs');
    assert.equal(await refused({ region: 'sjc' }), 'badArgs');
    assert.equal(await refused({ box: { cpus: 2, memoryMb: 4096, diskGb: 40 } }), 'badArgs');
    // No image and no INSTABOX_SNAPSHOT_ID: there's nothing to default to.
    assert.equal(await refused({ image: undefined }), 'badArgs');
    const id = await addService(s);
    const rows = await call(s.ctx, boxes.runnerServices, { key: OWNER });
    const row = rows.find((r: { serviceId: string }) => r.serviceId === id);
    assert.equal(row.provider, 'instabox');
    assert.equal(row.image, SNAPSHOT);
    assert.deepEqual(row.box, { cpus: 2, memoryMb: 4096 });
    // A provider is a runner's for life.
    assert.equal(await outcome(call(s.ctx, boxes.setRunnerService, { key: OWNER, serviceId: id, name: 'x', provider: 'fly', image: FLY_IMAGE, box: { cpus: 1, memoryMb: 2048 } })), 'badArgs');
  } finally {
    s.cleanup();
  }
});

test('with INSTABOX_SNAPSHOT_ID set, a runner made without an image uses it', async () => {
  const s = await setup({ snapshotEnv: true });
  try {
    const id = await addService(s, { image: undefined });
    const row = (await call(s.ctx, boxes.runnerServices, { key: OWNER })).find((r: { serviceId: string }) => r.serviceId === id);
    assert.equal(row.image, SNAPSHOT);
  } finally {
    s.cleanup();
  }
});

test('a thread on InstaBox: create, boot, sleep pauses, wake resumes, archive deletes', async () => {
  const s = await setup();
  try {
    const serviceId = await addService(s);
    const started = await call(s.a, boxes.startThread, { key: OWNER, serviceId, threadId: 'ib-thread-1', repo: { origin: 'https://github.com/acme/app', subfolder: '', baseBranch: 'main' }, login: 'me@example.com', text: 'hello from instabox' });
    const box = s.rows('boxes').find((r) => r.threadId === 'ib-thread-1')!;
    assert.equal(box.provider, 'instabox');
    assert.equal(box.boxState.kind, 'creating');

    await call(s.a, service.createBox, { boxId: box._id });
    assert.equal(s.ib.machines.length, 1);
    const m = s.ib.machines[0]!;
    assert.equal(m.snapshotId, SNAPSHOT);
    assert.deepEqual({ vcpus: m.spec.vcpus, memMiB: m.spec.memMiB }, { vcpus: 2, memMiB: 4096 });
    assert.equal(m.autoSuspendAfterSeconds, null, 'idle pause off');
    assert.equal(m.maxRunMinutes, -1);
    assert.ok(m.env.THREADBEAR_BOX_BOOT?.startsWith('tbt_'));
    assert.equal(m.env.THREADBEAR_SYNC_URL, 'https://unit.convex.cloud');
    // No variable in an InstaBox machine is known to hold its id, so none is named.
    assert.equal('THREADBEAR_MACHINE_ID_ENV' in m.env, false);
    assert.equal(m.metadata.tb_box, box._id);
    assert.equal(m.metadata.tb_service, serviceId);
    assert.match(m.name, /^tb-[a-z0-9-]+-1$/);

    const ex = await call(s.a, boxes.exchange, { bootToken: m.env.THREADBEAR_BOX_BOOT });
    assert.equal(ex.threadId, 'ib-thread-1');
    assert.equal(ex.runnerId, started.runnerId);

    const save = async (boxKey: string, name: string) => {
      const uploadUrl: string = await call(s.ctx, sync.iconUploadUrl, { key: boxKey });
      const ticket = new URL(uploadUrl).searchParams.get('ticket');
      assert.equal(await claimAndFinish(s.ctx, sync.claimUpload, sync.finishUpload, { ticket, storageId: s.file(name), bytes: 5000 }), true);
      await call(s.ctx, boxes.boxSaved, { key: boxKey, storageId: name, bytes: 5000 });
    };
    await call(s.ctx, boxes.report, { threadId: 'ib-thread-1', event: { type: 'IDLE', attempt: 1 } });
    await save(ex.boxKey, 'ib-save-1');
    await call(s.a, service.sleepBox, { boxId: box._id });
    assert.equal(s.ib.machine(m.id)!.state, 'suspended', 'a 4 GiB box pauses, memory kept');

    await call(s.ctx, boxes.report, { threadId: 'ib-thread-1', event: { type: 'WAKE' } });
    await call(s.a, service.wakeBox, { boxId: box._id });
    assert.equal(s.ib.machine(m.id)!.state, 'running');
    assert.equal(s.ib.machines.length, 1, 'the same machine, not a new one');

    await call(s.ctx, boxes.archiveBox, { key: OWNER, threadId: 'ib-thread-1' });
    await save(ex.boxKey, 'ib-save-2');
    await call(s.a, service.destroyBox, { boxId: box._id });
    assert.equal(s.ib.machines.length, 0);
    const del = s.ib.seen.find((r) => r.method === 'DELETE')!;
    assert.equal(del.headers['x-confirm-delete'], m.id);
  } finally {
    s.cleanup();
  }
});

test('a second account reads its own key, and Fly beside InstaBox is untouched', async () => {
  const s = await setup({ accountKey: 'team2' });
  try {
    const ibService = await addService(s, { accountKey: 'team2' });
    const flyService = await call(s.ctx, boxes.setRunnerService, { key: OWNER, name: 'Cloud (Fly)', provider: 'fly', image: FLY_IMAGE, box: { cpus: 1, memoryMb: 2048 } });
    const repo = { origin: 'https://github.com/acme/app', subfolder: '', baseBranch: 'main' };
    await call(s.a, boxes.startThread, { key: OWNER, serviceId: ibService, threadId: 'ib-thread-2', repo, login: 'me@example.com', text: 'on instabox' });
    await call(s.a, boxes.startThread, { key: OWNER, serviceId: flyService, threadId: 'fly-thread-2', repo, login: 'me@example.com', text: 'on fly' });
    const ibBox = s.rows('boxes').find((r) => r.threadId === 'ib-thread-2')!;
    const flyBox = s.rows('boxes').find((r) => r.threadId === 'fly-thread-2')!;
    await call(s.a, service.createBox, { boxId: ibBox._id });
    await call(s.a, service.createBox, { boxId: flyBox._id });
    assert.equal(s.ib.machines.length, 1);
    assert.equal(s.ib.machines[0]!.metadata.tb_box, ibBox._id);
    const flyPosts = s.fly.seen.filter((r) => r.method === 'POST' && /\/machines$/.test(r.path));
    assert.equal(flyPosts.length, 1);
    assert.equal(flyPosts[0].json.config.image, FLY_IMAGE);
    // The reaper lists each runner's own provider, by its own tag.
    await call(s.a, service.reapService, { serviceId: ibService });
    assert.equal(s.ib.machines.length, 1, 'its own box is kept');
  } finally {
    s.cleanup();
  }
});
