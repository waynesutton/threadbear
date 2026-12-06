// Tests for Prime Sandboxes in runner/src/cloud-setup.ts and runner/src/prime-cost.ts:
// testConnection, setup, check, cost, rotateKey, remove (bulk-delete + clear env while
// keeping BOX_SEAL_KEY), multi-account keys, and strict key scrubbing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { CloudSetup, type Service } from '../../src/cloud-setup.ts';
import { CallerGate } from '../../src/rpc-gate.ts';
import { estimatePrimeCost, estimatePrimeMonthlyUsd, primeHourlyRate } from '../../src/prime-cost.ts';
import { fakePrime } from '../helpers/fake-prime.ts';

function makeHarness(
  primeOpts: Parameters<typeof fakePrime>[0] = {},
  extra: { primeEnabled?: () => boolean; checkout?: string; exec?: (cmd: string, args: string[]) => Promise<{ ok: boolean; out: string; err: string }> } = {},
) {
  const prime = fakePrime(primeOpts);
  const env = new Map<string, string>();
  const services: Service[] = [];
  const logs: { level: string; msg: string; meta?: unknown }[] = [];
  let nextId = 1;
  let now = Date.UTC(2026, 11, 5, 12, 0, 0);

  const cloud = new CloudSetup({
    on: () => true,
    ...(extra.primeEnabled ? { primeEnabled: extra.primeEnabled } : {}),
    call: async (_kind, fn, args) => {
      if (fn === 'boxes:runnerServices') return services.map((s) => ({ ...s }));
      if (fn === 'boxes:setRunnerService') {
        const idx = args.serviceId ? services.findIndex((s) => s.serviceId === args.serviceId) : -1;
        const row: Service = {
          serviceId: idx >= 0 ? services[idx]!.serviceId : `runnerServices:prime${nextId++}`,
          name: String(args.name),
          provider: String(args.provider),
          image: String(args.image),
          box: args.box as Service['box'],
          ...(args.accountKey !== undefined ? { accountKey: String(args.accountKey) } : {}),
          ...(args.isDefault !== undefined ? { isDefault: Boolean(args.isDefault) } : {}),
          ...(args.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: Number(args.monthlyBudgetUsd) } : {}),
          running: idx >= 0 ? services[idx]!.running : 0,
          asleep: idx >= 0 ? services[idx]!.asleep : 0,
        };
        if (idx >= 0) services[idx] = row;
        else services.push(row);
        return row.serviceId;
      }
      if (fn === 'boxes:removeRunnerService') {
        const idx = services.findIndex((s) => s.serviceId === args.serviceId);
        if (idx >= 0) services.splice(idx, 1);
        return null;
      }
      throw new Error(`unexpected convex call: ${fn}`);
    },
    convex: (args, input) => {
      if (args[0] === 'env' && args[1] === 'list') return { ok: true, out: [...env.keys()].join('\n'), err: '' };
      if (args[0] === 'env' && args[1] === 'get') {
        const v = env.get(args[2]!);
        return v !== undefined ? { ok: true, out: `${v}\n`, err: '' } : { ok: false, out: '', err: 'not found' };
      }
      if (args[0] === 'env' && args[1] === 'set') {
        env.set(args[2]!, input ?? args[3] ?? '');
        return { ok: true, out: '', err: '' };
      }
      if (args[0] === 'env' && args[1] === 'remove') {
        env.delete(args[2]!);
        return { ok: true, out: '', err: '' };
      }
      return { ok: false, out: '', err: `unknown convex args: ${args.join(' ')}` };
    },
    exec: extra.exec ?? (async () => ({ ok: true, out: '', err: '' })),
    fetch: prime.fetch,
    checkout: () => extra.checkout ?? '/tmp',
    log: {
      info: (msg: string, meta?: unknown) => logs.push({ level: 'info', msg, meta }),
      warn: (msg: string, meta?: unknown) => logs.push({ level: 'warn', msg, meta }),
      error: (msg: string, meta?: unknown) => logs.push({ level: 'error', msg, meta }),
      debug: () => {},
    } as never,
    now: () => now,
    primeApi: prime.apiRoot,
    sleep: async () => {},
  });

  return { prime, env, services, logs, cloud, setNow: (t: number) => (now = t) };
}

test('testConnection verifies key before saving, checks scopes/balance best-effort, and handles 403 on tokens/wallet', async () => {
  const h = makeHarness({
    balanceUsd: 18.5,
    tokenScopes: { sandbox: { read: true, write: true }, pods: { read: true, write: true } },
    tokenExpiresAt: '2026-12-10T00:00:00Z',
  });
  const ok = await h.cloud.testConnection({ provider: 'prime', token: h.prime.token });
  assert.equal(ok.ok, true);
  assert.equal(ok.last4, h.prime.token.slice(-4));
  assert.equal(ok.balanceUsd, 18.5);
  assert.ok(ok.warnings.some((w) => w.includes('pods')));
  assert.ok(ok.warnings.some((w) => w.includes('expires')));
  // Nothing saved on backend during testConnection!
  assert.equal(h.env.size, 0);

  // Dashboard sandboxes-only key gets 403 on /tokens/ and /billing/wallet -> still passes cleanly!
  h.prime.tokensForbidden = true;
  h.prime.walletForbidden = true;
  const scopedOnly = await h.cloud.testConnection({ provider: 'prime', token: h.prime.token });
  assert.equal(scopedOnly.ok, true);
  assert.equal(scopedOnly.balanceUsd, undefined);
  assert.equal(scopedOnly.warnings.length, 0);

  // Bad key fails cleanly without leaking the token.
  const badKey = 'pit_bad_key_should_never_leak_9999';
  const bad = await h.cloud.testConnection({ provider: 'prime', token: badKey });
  assert.equal(bad.ok, false);
  assert.ok(bad.error && !bad.error.includes(badKey));
  assert.ok(!JSON.stringify(h.logs).includes(badKey));
});

test('Prime setup saves env vars + BOX_SEAL_KEY, registers runner service, tests & deletes a sandbox, and check reports connected health', async () => {
  const h = makeHarness({ balanceUsd: 42.0 });
  h.cloud.setup({
    provider: 'prime',
    token: h.prime.token,
    name: 'Cloud (Prime)',
    image: 'prime/acme/threadbear-box:v1',
    cpus: 2,
    memoryMb: 4096,
    diskGb: 15,
    monthlyBudgetUsd: 50,
    isDefault: false,
  });
  await h.cloud.wait();

  const st = await h.cloud.status();
  assert.equal(st.job?.error, undefined);
  // Whose job it is, so Settings never draws Prime's steps under a Fly runner.
  assert.equal(st.job?.provider, 'prime');
  assert.ok(st.job?.steps.every((s) => s.state === 'ok' || s.state === 'warn'));
  assert.equal(h.env.get('PRIME_API_KEY'), h.prime.token);
  assert.equal(h.env.get('PRIME_BOX_IMAGE'), 'prime/acme/threadbear-box:v1');
  assert.ok(h.env.get('BOX_SEAL_KEY'));
  // Test sandbox was cleaned up.
  assert.equal(h.prime.live().length, 0);
  // Service registered with 4 GB + 15 GB disk + monthly budget.
  assert.equal(st.services.length, 1);
  assert.equal(st.services[0]!.provider, 'prime');
  assert.equal(st.services[0]!.box.memoryMb, 4096);
  assert.equal(st.services[0]!.box.diskGb, 15);
  assert.equal(st.services[0]!.monthlyBudgetUsd, 50);
  assert.equal(st.health?.[st.services[0]!.serviceId]?.state, 'connected');
  // Token never appears in status or logs.
  assert.ok(!JSON.stringify(st).includes(h.prime.token));
  assert.ok(!JSON.stringify(h.logs).includes(h.prime.token));

  // Check updates health; expired key marks `key_expired`.
  h.prime.token = 'pit_rotated_different_token_7777';
  h.cloud.check({ provider: 'prime', serviceId: st.services[0]!.serviceId });
  await h.cloud.wait();
  const st2 = await h.cloud.status();
  assert.equal(st2.health?.[st.services[0]!.serviceId]?.state, 'key_expired');

  // Rotate key swaps env var without touching BOX_SEAL_KEY.
  const sealBefore = h.env.get('BOX_SEAL_KEY');
  const rotated = await h.cloud.rotateKey({ provider: 'prime', token: 'pit_rotated_different_token_7777' });
  assert.equal(rotated.ok, true);
  assert.equal(h.env.get('PRIME_API_KEY'), 'pit_rotated_different_token_7777');
  assert.equal(h.env.get('BOX_SEAL_KEY'), sealBefore);
});

test('Prime remove enforces archived threads, bulk-deletes labeled sandboxes, and clears PRIME_API_KEY while keeping BOX_SEAL_KEY', async () => {
  const h = makeHarness({ balanceUsd: 25 });
  h.cloud.setup({
    provider: 'prime',
    token: h.prime.token,
    name: 'Cloud (Prime 2)',
    image: 'prime/acme/threadbear-box:v1',
    accountKey: 'team2',
  });
  await h.cloud.wait();
  const svc = h.services[0]!;
  assert.equal(h.env.get('PRIME_API_KEY_TEAM2'), h.prime.token);

  // Simulate an active sandbox tagged for this service.
  h.prime.sandboxes.push({
    id: 'sb0000000000000000000099',
    name: 'leftover',
    dockerImage: 'prime/acme/threadbear-box:v1',
    cpuCores: 2,
    memoryGB: 2,
    diskSizeGB: 10,
    status: 'PAUSED',
    labels: [`tb_service=${svc.serviceId}`],
    secrets: {},
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
    startedAt: '2026-12-05T10:00:00Z',
    terminatedAt: null,
    exitCode: null,
    errorType: null,
    errorMessage: null,
    logs: '',
  });

  // Cannot remove while running > 0.
  svc.running = 1;
  h.cloud.remove({ provider: 'prime', serviceId: svc.serviceId });
  await h.cloud.wait();
  assert.match((await h.cloud.status()).job?.error ?? '', /Archive those threads first/);
  assert.equal(h.services.length, 1);

  // Archive threads -> remove succeeds, bulk-deletes sandbox, removes PRIME_API_KEY_TEAM2, keeps BOX_SEAL_KEY.
  svc.running = 0;
  h.cloud.remove({ provider: 'prime', serviceId: svc.serviceId });
  await h.cloud.wait();
  assert.equal((await h.cloud.status()).job?.error, undefined);
  assert.equal(h.services.length, 0);
  assert.equal(h.prime.live().length, 0);
  assert.equal(h.env.get('PRIME_API_KEY_TEAM2'), undefined);
  assert.ok(h.env.get('BOX_SEAL_KEY'));
});

test('prime-cost calculates hourly rates, monthly estimates, and monthly sandbox spend + wallet balance', async () => {
  // 1 vCPU + 2 GB RAM + 10 GB disk = 0.02 + 0.025 + 0.002 = $0.047/hr.
  assert.ok(Math.abs(primeHourlyRate(1, 2048, 10) - 0.047) < 0.0001);
  assert.ok(estimatePrimeMonthlyUsd(2, 4096, 10, 2) > 5);

  const now = Date.UTC(2026, 11, 5, 12, 0, 0);
  const cost = estimatePrimeCost(
    'default',
    [
      {
        id: 'sb1',
        status: 'RUNNING',
        cpuCores: 2,
        memoryGB: 2,
        diskSizeGB: 10,
        startedAt: new Date(now - 2 * 3_600_000).toISOString(),
        terminatedAt: null,
      },
      {
        id: 'sb2',
        status: 'PAUSED',
        cpuCores: 4,
        memoryGB: 8,
        diskSizeGB: 20,
        startedAt: new Date(now - 10 * 3_600_000).toISOString(),
        terminatedAt: null,
      },
    ],
    now,
    19.5,
  );
  // sb1: 2h * (0.04 + 0.025 + 0.002) = $0.134; sb2 paused: 10h * (20 * 0.0002) = $0.04 -> total ~$0.17
  assert.equal(cost.boxes, 2);
  assert.equal(cost.hours, 2);
  assert.equal(cost.usd, 0.17);
  assert.equal(cost.balanceUsd, 19.5);

  // cloud.cost({ provider: 'prime' }) reads from Prime API + wallet.
  const h = makeHarness({ balanceUsd: 33.25 });
  h.env.set('PRIME_API_KEY', h.prime.token);
  const c = await h.cloud.cost({ provider: 'prime' });
  assert.equal((c as { provider?: string }).provider, 'prime');
  assert.equal((c as { balanceUsd?: number }).balanceUsd, 33.25);

  // Malformed accountKey is rejected in cloud.cost too.
  await assert.rejects(() => h.cloud.cost({ provider: 'prime', accountKey: '../evil' }), /accountKey/);
});

test('primeProvider experiment flag gates setup, testConnection, and rotateKey while keeping check/remove safe', async () => {
  let primeOn = false;
  const h = makeHarness({ balanceUsd: 10 }, { primeEnabled: () => primeOn });

  const stOff = await h.cloud.status();
  assert.equal(stOff.primeEnabled, false);
  await assert.rejects(() => h.cloud.testConnection({ provider: 'prime', token: h.prime.token }), /Experiments/);
  await assert.rejects(() => h.cloud.rotateKey({ provider: 'prime', token: h.prime.token }), /Experiments/);
  assert.throws(
    () => h.cloud.setup({ provider: 'prime', token: h.prime.token, image: 'prime/acme/threadbear-box:v1' }),
    /Experiments/,
  );

  // Turn experiment on -> setup succeeds.
  primeOn = true;
  assert.equal((await h.cloud.status()).primeEnabled, true);
  h.cloud.setup({ provider: 'prime', token: h.prime.token, image: 'prime/acme/threadbear-box:v1' });
  await h.cloud.wait();
  assert.equal((await h.cloud.status()).job?.error, undefined);
  assert.equal(h.services.length, 1);

  // Turning experiment back off never strands an existing Prime runner: check and remove still work.
  primeOn = false;
  h.cloud.check({ provider: 'prime', serviceId: h.services[0]!.serviceId });
  await h.cloud.wait();
  assert.equal((await h.cloud.status()).job?.error, undefined);
});

test('CallerGate blocks agents (even Full access) from calling Prime setup, testConnection, rotateKey, check, or remove', () => {
  const gate = new CallerGate({
    runner: {
      has: () => true,
      get: () => ({ id: 't1', title: 'Agent thread', permissionMode: 'full', outside: false }),
      accessOf: () => 'full',
    } as never,
    schedules: {} as never,
  });

  for (const method of ['cloud.testConnection', 'cloud.rotateKey', 'cloud.setup', 'cloud.check', 'cloud.rebuild', 'cloud.remove']) {
    assert.throws(() => gate.check('t1', method, { provider: 'prime' }), /user's to do/);
  }
  // Read-only status and cost remain allowed.
  assert.deepEqual(gate.check('t1', 'cloud.status', {}), {});
  assert.deepEqual(gate.check('t1', 'cloud.cost', { provider: 'prime' }), { provider: 'prime' });
});

test('whoami detects read-only sandbox keys, broad scopes without tokens:read, and testConnection auto-detects COMPLETED displayRef', async () => {
  const ro = makeHarness({
    tokensForbidden: true,
    whoamiScopes: { sandbox: { read: true, write: false } },
  });
  const bad = await ro.cloud.testConnection({ provider: 'prime', token: ro.prime.token });
  assert.equal(bad.ok, false);
  assert.match(bad.error ?? '', /Sandboxes Read and Write/);

  const broad = makeHarness({
    tokensForbidden: true,
    whoamiScopes: { sandbox: { read: true, write: true }, rft: { read: true, write: true }, images: { read: true, write: true } },
    images: [
      {
        imageName: 'threadbear-box',
        imageTag: 'pending1',
        displayRef: 'prime/tb-owner/threadbear-box:pending1',
        fullImagePath: 'usr_1/p1/rootfs',
        status: 'PENDING',
        createdAt: '2026-12-06T09:00:00Z',
      },
      {
        imageName: 'threadbear-box',
        imageTag: 'good123',
        displayRef: 'prime/tb-owner/threadbear-box:good123',
        fullImagePath: 'usr_1/g1/rootfs',
        status: 'COMPLETED',
        createdAt: '2026-12-06T08:00:00Z',
      },
    ],
  });
  const ok = await broad.cloud.testConnection({ provider: 'prime', token: broad.prime.token });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.images, ['prime/tb-owner/threadbear-box:good123']);
  assert.equal(ok.detectedImage, 'prime/tb-owner/threadbear-box:good123');
  assert.ok(ok.warnings.some((w) => w.includes('rft')));
  assert.ok(!ok.warnings.some((w) => w.includes('images')));

  // Setup without an explicit image auto-picks the COMPLETED displayRef from GET /images.
  broad.cloud.setup({ provider: 'prime', token: broad.prime.token });
  await broad.cloud.wait();
  assert.equal((await broad.cloud.status()).job?.error, undefined);
  assert.equal(broad.services[0]?.image, 'prime/tb-owner/threadbear-box:good123');
});

test('Prime setup never suggests another application image on the account', async () => {
  const h = makeHarness({ images: [{
    imageName: 'other-runner',
    imageTag: 'v1',
    displayRef: 'prime/acme/other-runner:v1',
    fullImagePath: 'usr_1/bld_v1/linux-amd64/rootfs-cas',
    status: 'COMPLETED',
  }] });
  const result = await h.cloud.testConnection({ provider: 'prime', token: h.prime.token });
  assert.equal(result.ok, true);
  assert.deepEqual(result.images, []);
  assert.equal(result.detectedImage, undefined);
});

test('cloud.rebuild({ provider: prime }) builds via Prime Images API without leaking Bearer token to presigned upload', async () => {
  const tmpCheckout = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-prime-checkout-'));
  fs.mkdirSync(path.join(tmpCheckout, 'runner', 'box'), { recursive: true });
  fs.writeFileSync(path.join(tmpCheckout, 'runner', 'box', 'Dockerfile'), 'FROM node:24-trixie-slim\n');
  try {
    const ran: string[] = [];
    const h = makeHarness(
      { balanceUsd: 25 },
      {
        checkout: tmpCheckout,
        exec: async (cmd, args) => {
          ran.push(cmd);
          if (cmd === 'git' && args.includes('rev-parse')) return { ok: true, out: 'abcdef123456\n', err: '' };
          if (cmd === 'git' && args.includes('archive')) {
            const outIdx = args.indexOf('-o');
            if (outIdx >= 0 && args[outIdx + 1]) fs.writeFileSync(args[outIdx + 1]!, 'fake-tar-gz-bytes');
            return { ok: true, out: '', err: '' };
          }
          return { ok: true, out: '', err: '' };
        },
      },
    );
    h.cloud.setup({
      provider: 'prime',
      token: h.prime.token,
      image: 'prime/acme/threadbear-box:v1',
    });
    await h.cloud.wait();
    assert.equal(h.services[0]?.image, 'prime/acme/threadbear-box:v1');

    h.cloud.rebuild({ provider: 'prime', serviceId: h.services[0]!.serviceId });
    await h.cloud.wait();
    const st = await h.cloud.status();
    assert.equal(st.job?.kind, 'rebuild');
    assert.ok(!ran.some((c) => c === 'fly' || c === 'flyctl'), 'a Prime rebuild never runs flyctl');
    assert.equal(st.job?.provider, 'prime', "shows under the Prime runner, not Fly's");
    assert.equal(st.job?.serviceId, h.services[0]!.serviceId);
    assert.equal(st.job?.error, undefined);
    assert.match(h.services[0]!.image, /^prime\/tb-owner\/threadbear-box:abcdef123456-[0-9a-f]{4}$/);
    assert.equal(h.env.get('PRIME_BOX_IMAGE'), h.services[0]!.image);
    // Security invariant: presigned PUT never carried Prime's Authorization header.
    assert.equal(h.prime.uploadHeaders.length, 1);
    assert.equal(h.prime.uploadHeaders[0]?.authorization, undefined);
    assert.equal(h.prime.uploadHeaders[0]?.['content-type'], 'application/octet-stream');
  } finally {
    fs.rmSync(tmpCheckout, { recursive: true, force: true });
  }
});
