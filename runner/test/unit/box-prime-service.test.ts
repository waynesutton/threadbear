// Service-level integration tests for Prime Sandboxes through convex/boxService.ts
// and convex/boxes.ts: full lifecycle (create -> exchange -> save -> sleep/pause ->
// wake/resume -> archive/destroy) AND Fly + Prime running side by side without
// touching Fly's behavior.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, claimAndFinish, load, outcome } from '../helpers/convex-memory.ts';
import { boxBackend, OWNER } from '../helpers/box-backend.ts';
import { fakeFly } from '../helpers/fake-fly.ts';
import { fakePrime } from '../helpers/fake-prime.ts';

const boxes = load('boxes');
const service = load('boxService');
const sync = load('sync');

const PRIME_IMAGE = 'prime/acme/threadbear-box:2026-12-05';
const FLY_IMAGE = `registry.fly.io/threadbear-box@sha256:${'1'.repeat(64)}`;

async function setupPrimeService(opts: { memoryMb?: number; accountKey?: string; diskGb?: number } = {}) {
  const b = await boxBackend();
  const prime = fakePrime();
  const fly = fakeFly({ apps: ['tb-boxes'] });
  const prev = {
    PRIME_API_KEY: process.env.PRIME_API_KEY,
    PRIME_API_KEY_TEAM2: process.env.PRIME_API_KEY_TEAM2,
    PRIME_BOX_IMAGE: process.env.PRIME_BOX_IMAGE,
    FLY_API_TOKEN: process.env.FLY_API_TOKEN,
    FLY_APP: process.env.FLY_APP,
    CONVEX_CLOUD_URL: process.env.CONVEX_CLOUD_URL,
  };
  process.env.PRIME_API_KEY = prime.token;
  process.env.PRIME_API_KEY_TEAM2 = prime.token;
  process.env.PRIME_BOX_IMAGE = PRIME_IMAGE;
  process.env.FLY_API_TOKEN = 'fly-token';
  process.env.FLY_APP = 'tb-boxes';
  process.env.CONVEX_CLOUD_URL = 'https://unit.convex.cloud';

  // Route fetch by host so both Fly and Prime run side by side in the same test.
  const origFetch = globalThis.fetch;
  globalThis.fetch = ((url: string | URL, init?: RequestInit) => {
    const s = String(url);
    if (s.startsWith('https://api.primeintellect.ai/')) return prime.fetch(s.replace('https://api.primeintellect.ai', 'https://prime.test'), init);
    if (s.startsWith('https://api.machines.dev/')) return fly.fetch(s.replace('https://api.machines.dev', 'https://fly.test'), init);
    return origFetch(url, init);
  }) as typeof fetch;

  const primeServiceId = await call(b.ctx, boxes.setRunnerService, {
    key: OWNER,
    name: 'Cloud (Prime)',
    provider: 'prime',
    image: PRIME_IMAGE,
    box: { cpus: 2, memoryMb: opts.memoryMb ?? 4096, ...(opts.diskGb ? { diskGb: opts.diskGb } : {}) },
    ...(opts.accountKey ? { accountKey: opts.accountKey } : {}),
    monthlyBudgetUsd: 50,
  });

  const cleanup = () => {
    globalThis.fetch = origFetch;
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  };

  return { ...b, prime, fly, primeServiceId, cleanup };
}

test('Prime service allows >2 GB pauseable boxes, enforces immutable tags, and runs full create -> pause -> resume -> destroy lifecycle', async () => {
  const s = await setupPrimeService({ memoryMb: 4096, diskGb: 16 });
  try {
    // Prime supports pausing at >2 GB; Fly still refuses >2 GB.
    assert.equal(service.pauseSupported('prime', 4096), true);
    assert.equal(service.pauseSupported('fly', 4096), false);
    assert.equal(service.pauseSupported('fly', 2048), true);

    // Unpinned Prime image (:latest) is rejected by setRunnerService.
    assert.equal(
      await outcome(
        call(s.ctx, boxes.setRunnerService, {
          key: OWNER,
          name: 'Bad Prime',
          provider: 'prime',
          image: 'prime/acme/threadbear-box:latest',
          box: { cpus: 2, memoryMb: 2048 },
        }),
      ),
      'badArgs',
    );

    // Start a thread on Prime -> createBox creates a Prime sandbox with secrets & explicit disk.
    const started = await call(s.a, boxes.startThread, {
      key: OWNER,
      serviceId: s.primeServiceId,
      threadId: 'prime-thread-1',
      repo: { origin: 'https://github.com/acme/app', subfolder: '', baseBranch: 'main' },
      login: 'me@example.com',
      text: 'build prime support',
    });
    const box = s.rows('boxes').find((r) => r.threadId === 'prime-thread-1')!;
    assert.equal(box.provider, 'prime');
    assert.equal(box.boxState.kind, 'creating');

    await call(s.a, service.createBox, { boxId: box._id });
    assert.equal(s.prime.live().length, 1);
    const sb = s.prime.live()[0]!;
    assert.equal(sb.memoryGB, 4);
    assert.equal(sb.diskSizeGB, 16);
    assert.ok(sb.secrets.THREADBEAR_BOX_BOOT?.startsWith('tbt_'));
    assert.equal(sb.secrets.THREADBEAR_SYNC_URL, 'https://unit.convex.cloud');

    // Box exchanges its boot token (with no machineId because Prime doesn't document one).
    const ex = await call(s.a, boxes.exchange, { bootToken: sb.secrets.THREADBEAR_BOX_BOOT });
    assert.equal(ex.threadId, 'prime-thread-1');
    assert.equal(ex.runnerId, started.runnerId);
    assert.ok(ex.boxKey.startsWith('tbb_'));

    // Idle -> save -> sleep pauses the 4 GB Prime sandbox rather than destroying it.
    const save = async (boxKey: string, name: string) => {
      const uploadUrl: string = await call(s.ctx, sync.iconUploadUrl, { key: boxKey });
      const ticket = new URL(uploadUrl).searchParams.get('ticket');
      assert.equal(await claimAndFinish(s.ctx, sync.claimUpload, sync.finishUpload, { ticket, storageId: s.file(name), bytes: 5000 }), true);
      await call(s.ctx, boxes.boxSaved, { key: boxKey, storageId: name, bytes: 5000 });
    };
    await call(s.ctx, boxes.report, { threadId: 'prime-thread-1', event: { type: 'IDLE', attempt: 1 } });
    await save(ex.boxKey, 'prime-save-1');
    await call(s.a, service.sleepBox, { boxId: box._id });
    assert.equal(s.prime.byId(sb.id)!.status, 'PAUSED');

    // Wake resumes the paused Prime sandbox cleanly.
    await call(s.ctx, boxes.report, { threadId: 'prime-thread-1', event: { type: 'WAKE' } });
    await call(s.a, service.wakeBox, { boxId: box._id });
    assert.equal(s.prime.byId(sb.id)!.status, 'RUNNING');

    // Archive -> save -> destroy removes the Prime sandbox.
    await call(s.ctx, boxes.archiveBox, { key: OWNER, threadId: 'prime-thread-1' });
    await save(ex.boxKey, 'prime-save-2');
    await call(s.a, service.destroyBox, { boxId: box._id });
    assert.equal(s.prime.live().length, 0);
  } finally {
    s.cleanup();
  }
});

test('Fly and Prime virtual runners coexist side by side and route independently', async () => {
  const s = await setupPrimeService({ memoryMb: 2048, accountKey: 'team2' });
  try {
    // Ensure Fly runner service exists alongside Prime.
    const flyServiceId = await call(s.ctx, boxes.setRunnerService, {
      key: OWNER,
      name: 'Cloud (Fly 2)',
      provider: 'fly',
      image: FLY_IMAGE,
      box: { cpus: 2, memoryMb: 2048 },
    });

    const listed = await call(s.ctx, boxes.runnerServices, { key: OWNER });
    const primeSvc = listed.find((x: { serviceId: string }) => x.serviceId === s.primeServiceId);
    const flySvc = listed.find((x: { serviceId: string }) => x.serviceId === flyServiceId);
    assert.equal(primeSvc.provider, 'prime');
    assert.equal(primeSvc.accountKey, 'team2');
    assert.equal(primeSvc.monthlyBudgetUsd, 50);
    assert.equal(flySvc.provider, 'fly');

    // Start one thread on Fly and one on Prime.
    await call(s.a, boxes.startThread, {
      key: OWNER,
      serviceId: flyServiceId,
      threadId: 'fly-side-1',
      repo: { origin: 'https://github.com/acme/app', subfolder: '', baseBranch: 'main' },
      login: 'me@example.com',
      text: 'run on fly',
    });
    await call(s.a, boxes.startThread, {
      key: OWNER,
      serviceId: s.primeServiceId,
      threadId: 'prime-side-1',
      repo: { origin: 'https://github.com/acme/app', subfolder: '', baseBranch: 'main' },
      login: 'me@example.com',
      text: 'run on prime',
    });

    const flyBox = s.rows('boxes').find((r) => r.threadId === 'fly-side-1')!;
    const primeBox = s.rows('boxes').find((r) => r.threadId === 'prime-side-1')!;
    await call(s.a, service.createBox, { boxId: flyBox._id });
    await call(s.a, service.createBox, { boxId: primeBox._id });

    assert.equal(s.fly.live().length, 1);
    assert.equal(s.prime.live().length, 1);

    // Reaper runs cleanly on Prime service.
    await call(s.a, service.reapService, { serviceId: s.primeServiceId });
    assert.equal(s.prime.live().length, 1);
  } finally {
    s.cleanup();
  }
});
