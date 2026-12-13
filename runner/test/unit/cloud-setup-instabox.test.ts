// InstaBox in runner/src/cloud-setup.ts and runner/src/instabox-cost.ts: the
// key test, setup (plan, snapshot, backend, runner, test box), check,
// rebuild (a new import), cost, key rotation and remove. A fake InstaBox API
// and a fake instabox CLI: no account, no key, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CloudSetup, instaboxKeyEnv, looksLikeInstaboxToken, type Run, type Service } from '../../src/cloud-setup.ts';
import { CallerGate } from '../../src/rpc-gate.ts';
import { estimateInstaboxMonthly, instaboxCost, instaboxHourlyRate } from '../../src/instabox-cost.ts';
import { fakeInstabox } from '../helpers/fake-instabox.ts';

const SNAPSHOT = 'sn_threadbearrunner0000000001';
const FLY_IMAGE = `registry.fly.io/tb-boxes@sha256:${'2'.repeat(64)}`;

function harness(ibOpts: Parameters<typeof fakeInstabox>[0] = {}, extra: { instaboxEnabled?: () => boolean; cli?: boolean } = {}) {
  const ib = fakeInstabox(ibOpts);
  const env = new Map<string, string>();
  const services: Service[] = [];
  const logs: { level: string; msg: string; meta?: unknown }[] = [];
  const execs: { cmd: string; args: string[]; env?: NodeJS.ProcessEnv; input?: string }[] = [];
  let nextId = 1;
  const cloud = new CloudSetup({
    on: () => true,
    ...(extra.instaboxEnabled ? { instaboxEnabled: extra.instaboxEnabled } : {}),
    call: async (_kind, fn, args) => {
      if (fn === 'boxes:runnerServices') return services.map((s) => ({ ...s }));
      if (fn === 'boxes:setRunnerService') {
        const idx = args.serviceId ? services.findIndex((s) => s.serviceId === args.serviceId) : -1;
        const row: Service = {
          serviceId: idx >= 0 ? services[idx]!.serviceId : `svc${nextId++}`,
          name: String(args.name),
          provider: String(args.provider),
          image: String(args.image),
          box: args.box as Service['box'],
          ...(args.accountKey !== undefined ? { accountKey: String(args.accountKey) } : {}),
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
    convex: (args, input): Run => {
      if (args[0] === 'env' && args[1] === 'list') return { ok: true, out: [...env.keys()].join('\n'), err: '' };
      if (args[0] === 'env' && args[1] === 'get') {
        const v = env.get(args[2]!);
        return v !== undefined ? { ok: true, out: `${v}\n`, err: '' } : { ok: false, out: '', err: 'not found' };
      }
      if (args[0] === 'env' && args[1] === 'set') return (env.set(args[2]!, input ?? ''), { ok: true, out: '', err: '' });
      if (args[0] === 'env' && args[1] === 'remove') return (env.delete(args[2]!), { ok: true, out: '', err: '' });
      return { ok: false, out: '', err: `unknown convex args: ${args.join(' ')}` };
    },
    // A fake instabox CLI: `snapshot import` makes the snapshot it was asked for.
    exec: async (cmd, args, opts): Promise<Run> => {
      execs.push({ cmd, args, ...(opts?.env ? { env: opts.env } : {}), ...(opts?.input !== undefined ? { input: opts.input } : {}) });
      if (cmd === 'instabox' && extra.cli === false) return { ok: false, out: '', err: 'command not found: instabox' };
      if (cmd === 'instabox' && args[0] === 'snapshot' && args[1] === 'import') {
        const name = args[args.indexOf('--name') + 1]!;
        ib.snapshots.push({ id: `sn_imported${String(ib.snapshots.length).padStart(18, '0')}`, name, status: 'ready', sizeLocked: true, defaultSpec: { vcpus: 4, memMiB: 8192 } });
        return { ok: true, out: '{"ok":true}', err: '' };
      }
      if (cmd === 'fly' && args[0] === 'auth' && args[1] === 'token') return { ok: true, out: 'fm2_flyctls_own_sign_in_token\n', err: '' };
      return { ok: true, out: '1.0.0', err: '' };
    },
    fetch: ib.fetch as never,
    checkout: () => '/tmp',
    log: { info: (msg: string, meta?: unknown) => logs.push({ level: 'info', msg, meta }), warn: (msg: string, meta?: unknown) => logs.push({ level: 'warn', msg, meta }), error: (msg: string, meta?: unknown) => logs.push({ level: 'error', msg, meta }), debug: () => {} } as never,
    now: () => Date.UTC(2026, 11, 5, 12, 0, 0),
    instaboxApi: ib.url,
    sleep: async () => {},
  });
  const run = async (start: () => unknown) => {
    start();
    await cloud.wait();
    return (await cloud.status()).job!;
  };
  const stepOf = (job: Awaited<ReturnType<typeof run>>, id: string) => job.steps.find((s) => s.id === id)!;
  return { ib, env, services, logs, execs, cloud, run, stepOf };
}

test('an InstaBox key is tested before anything is saved: workspace, plan, sizes and credits', async () => {
  const h = harness();
  assert.equal(looksLikeInstaboxToken(h.ib.token), true);
  assert.equal(looksLikeInstaboxToken('pit_not_an_instabox_key_1234567890'), false);
  const res = await h.cloud.testConnection({ provider: 'instabox', token: `  ${h.ib.token}\n` });
  assert.equal(res.ok, true);
  assert.equal(res.provider, 'instabox');
  assert.equal(res.last4, h.ib.token.slice(-4));
  assert.equal(res.workspace, 'wayne');
  assert.equal(res.plan, 'pro');
  assert.equal(res.alwaysOn, true);
  assert.equal(res.balanceUsd, 16.79);
  assert.deepEqual(res.sizes, [
    { cpus: 2, memoryMb: 4096, hourUsd: 0.017 },
    { cpus: 4, memoryMb: 8192, hourUsd: 0.034 },
    { cpus: 8, memoryMb: 16384, hourUsd: 0.068 },
  ]);
  assert.equal(h.env.size, 0, 'nothing saved by a test');
  assert.equal(JSON.stringify(res).includes(h.ib.token), false);
  // What setup would pick with the form left empty, for the form to fill in.
  assert.deepEqual(res.snapshot, { id: SNAPSHOT, name: 'threadbear-runner', cpus: 2, memoryMb: 4096 });
  assert.equal(res.importImage, undefined);

  await assert.rejects(h.cloud.testConnection({ provider: 'instabox', token: 'nope' }), /doesn't look like an InstaBox API key/);
  const wrong = await h.cloud.testConnection({ provider: 'instabox', token: `ibk_${'w'.repeat(52)}` });
  assert.equal(wrong.ok, false);
  assert.match(wrong.error!, /refused the API key \(invalid_key\)/);
});

test('the free plan and a key missing scopes are named for what they are', async () => {
  const free = harness({ tier: 'free' });
  const res = await free.cloud.testConnection({ provider: 'instabox', token: free.ib.token });
  assert.equal(res.ok, true);
  assert.equal(res.alwaysOn, false);
  assert.match(res.warnings.join(' '), /can't turn that off, so a cloud runner needs Pro/);

  const scoped = harness({ scopes: ['images:read'] });
  const noRead = await scoped.cloud.testConnection({ provider: 'instabox', token: scoped.ib.token });
  assert.equal(noRead.ok, false);
  assert.match(noRead.error!, /machines:read, machines:write, machines:delete and images:read/);
});

test('setup with a snapshot: checks the plan, takes the snapshot\'s size, saves the backend, adds the runner, and proves a box', async () => {
  const h = harness();
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, image: 'threadbear-runner', monthlyBudgetUsd: 40 }));
  assert.equal(job.error, undefined, job.error ?? "");
  assert.deepEqual(job.steps.map((s) => [s.id, s.state]), [['instaboxKey', 'ok'], ['instaboxPlan', 'ok'], ['instaboxSnapshot', 'ok'], ['backend', 'ok'], ['service', 'ok'], ['test', 'ok']]);
  assert.match(h.stepOf(job, 'instaboxPlan').detail!, /wayne, pro plan, \$16\.79 of this month's credits left/);
  // The name was resolved to the id, which is what a box boots: with where the image came from.
  assert.match(h.stepOf(job, 'instaboxSnapshot').detail!, /threadbear-runner \(sn_threadbearrunner0000000001\), 2 vCPU \/ 4 GiB at \$0\.017 an hour, from registry\.fly\.io\/tb-boxes@sha256:111111111111/);
  assert.equal(h.env.get('INSTABOX_API_KEY'), h.ib.token);
  assert.equal(h.env.get('INSTABOX_SNAPSHOT_ID'), SNAPSHOT);
  assert.ok(h.env.get('BOX_SEAL_KEY'));
  assert.equal(h.env.has('INSTABOX_EGRESS_ALLOWLIST'), false);
  assert.deepEqual(h.services.map((s) => [s.name, s.provider, s.image, s.box, s.monthlyBudgetUsd]), [['Cloud (InstaBox)', 'instabox', SNAPSHOT, { cpus: 2, memoryMb: 4096 }, 40]]);

  // The test box was made as the backend makes one, looked into, and deleted.
  const post = h.ib.seen.find((r) => r.method === 'POST' && r.path === '/v1/machines')!;
  assert.equal(post.json.snapshotId, SNAPSHOT);
  assert.equal(post.json.autoSuspendAfterSeconds, 0);
  assert.equal(post.json.maxRunMinutes, -1);
  assert.equal(post.json.deleteAfterSeconds, 900, 'it deletes itself if this Mac never does');
  assert.deepEqual(post.json.metadata, { tb_test: '1' });
  assert.ok(h.ib.seen.some((r) => r.method === 'POST' && r.path.endsWith('/exec')));
  const del = h.ib.seen.find((r) => r.method === 'DELETE')!;
  assert.ok(del.headers['x-confirm-delete']);
  assert.equal(h.ib.machines.length, 0);
  assert.match(h.stepOf(job, 'test').detail!, /idle pause off, the runner is in it, and it was deleted/);
  assert.equal((await h.cloud.status()).health?.svc1?.state, 'connected');
  // The key never reaches the job, the log or the status.
  assert.equal(JSON.stringify([await h.cloud.status(), h.logs]).includes(h.ib.token), false);

  // A second run changes nothing, and needs no key pasted again.
  const again = await h.run(() => h.cloud.setup({ provider: 'instabox' }));
  assert.equal(again.error, undefined, again.error ?? "");
  assert.equal(h.stepOf(again, 'backend').detail, 'already set');
  assert.equal(h.stepOf(again, 'service').detail, 'Cloud (InstaBox), updated');
  assert.equal(h.services.length, 1);
});

test('setup stops at the plan on InstaBox Free, before anything is saved', async () => {
  const h = harness({ tier: 'free' });
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, image: SNAPSHOT }));
  assert.equal(h.stepOf(job, 'instaboxKey').state, 'ok');
  assert.equal(h.stepOf(job, 'instaboxPlan').state, 'fail');
  assert.match(job.error!, /needs Pro \(\$20 a month, with \$20 of usage included\) or higher/);
  assert.equal(h.stepOf(job, 'backend').state, 'skipped');
  assert.equal(h.env.size, 0);
  assert.equal(h.services.length, 0);
});

test('a snapshot locks its size: another size is refused with what to do, and a size the plan lacks is named', async () => {
  const h = harness();
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, image: SNAPSHOT, cpus: 4, memoryMb: 8192 }));
  assert.equal(h.stepOf(job, 'instaboxSnapshot').state, 'fail');
  assert.match(job.error!, /saved from a 2 vCPU \/ 4 GiB machine, and InstaBox makes a box from it at that size only/);
  assert.equal(h.services.length, 0);

  const big = harness({ snapshots: [{ id: 'sn_bigone00000000000000000001', name: 'threadbear-runner', status: 'ready', sizeLocked: true, defaultSpec: { vcpus: 16, memMiB: 32768 } }] });
  const j2 = await big.run(() => big.cloud.setup({ provider: 'instabox', token: big.ib.token }));
  assert.match(j2.error!, /plan doesn't offer 16 vCPU \/ 32 GiB/);

  // Sizes and settings InstaBox doesn't have are refused before a job starts.
  assert.throws(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, cpus: 1, memoryMb: 2048 }), /There is no smaller one/);
  assert.throws(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, diskGb: 40 }), /no disk size to give/);
  assert.throws(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, sourceImage: '--registry-password-stdin' }), /registry image reference/);
  assert.throws(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, egress: 'open; rm -rf' }), /Outbound network must be/);
});

test('with no snapshot it imports the Fly runner\'s own image through the instabox CLI, key in the environment only', async () => {
  const h = harness({ snapshots: [] });
  h.services.push({ serviceId: 'flysvc', name: 'Cloud (Fly)', provider: 'fly', image: FLY_IMAGE, box: { cpus: 1, memoryMb: 2048 }, running: 0, asleep: 0 });
  // The key test names the image setup would import, for the form to show.
  const tested = await h.cloud.testConnection({ provider: 'instabox', token: h.ib.token });
  assert.equal(tested.snapshot, undefined);
  assert.equal(tested.importImage, FLY_IMAGE);
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  assert.equal(job.error, undefined, job.error ?? "");
  const imp = h.execs.find((e) => e.cmd === 'instabox' && e.args[1] === 'import')!;
  assert.deepEqual(imp.args, ['snapshot', 'import', FLY_IMAGE, '--name', 'threadbear-runner-222222222222', '--json', '--registry-username', 'x', '--registry-password-stdin']);
  assert.equal(imp.env?.INSTABOX_API_KEY, h.ib.token);
  // Fly's registry takes flyctl's own sign-in, given on stdin, never as an argument.
  assert.equal(imp.input, 'fm2_flyctls_own_sign_in_token');
  assert.equal(imp.args.join(' ').includes(h.ib.token), false);
  // The import's machine was 4 / 8, so that's the size the runner's boxes are.
  const svc = h.services.find((s) => s.provider === 'instabox')!;
  assert.deepEqual(svc.box, { cpus: 4, memoryMb: 8192 });
  assert.match(svc.image, /^sn_imported/);
  assert.equal(h.env.get('INSTABOX_SNAPSHOT_ID'), svc.image);

  // The same image again: its snapshot is found by name, and nothing is imported twice.
  h.execs.length = 0;
  await h.run(() => h.cloud.rebuild({ provider: 'instabox' }));
  assert.equal(h.execs.some((e) => e.args[1] === 'import'), false);
});

test('with no snapshot and nothing to import, or no CLI, setup says exactly what to run', async () => {
  const none = harness({ snapshots: [] });
  const j1 = await none.run(() => none.cloud.setup({ provider: 'instabox', token: none.ib.token }));
  assert.match(j1.error!, /instabox snapshot import <registry>\/<image>@sha256:<digest> --name threadbear-runner/);
  assert.equal(none.services.length, 0);

  const noCli = harness({ snapshots: [] }, { cli: false });
  const j2 = await noCli.run(() => noCli.cloud.setup({ provider: 'instabox', token: noCli.ib.token, sourceImage: 'ghcr.io/me/threadbear-box:v1' }));
  assert.match(j2.error!, /npm install -g instabox/);
  assert.match(j2.error!, /instabox snapshot import ghcr\.io\/me\/threadbear-box:v1 --name threadbear-runner/);
});

test('the outbound network: left alone unless asked, opened, extended, and put back to the default', async () => {
  const h = harness();
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, egress: 'open' }));
  assert.equal(h.env.get('INSTABOX_EGRESS_ALLOWLIST'), 'open');
  await h.run(() => h.cloud.setup({ provider: 'instabox' }));
  assert.equal(h.env.get('INSTABOX_EGRESS_ALLOWLIST'), 'open', 'a run that says nothing leaves it');
  await h.run(() => h.cloud.setup({ provider: 'instabox', egress: 'crates.io, *.crates.io' }));
  assert.equal(h.env.get('INSTABOX_EGRESS_ALLOWLIST'), 'crates.io, *.crates.io');
  await h.run(() => h.cloud.setup({ provider: 'instabox', egress: 'default' }));
  assert.equal(h.env.has('INSTABOX_EGRESS_ALLOWLIST'), false);
});

test('a test box whose image lacks the runner fails setup, and one that cannot be looked into only warns', async () => {
  const h = harness();
  h.ib.execResult = { exitCode: 1, stdout: '', stderr: '' };
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  assert.equal(h.stepOf(job, 'test').state, 'fail');
  assert.match(job.error!, /runner isn't in it: the snapshot wasn't imported from the box image/);
  assert.equal(h.ib.machines.length, 0, 'the test box is deleted either way');

  const scoped = harness();
  scoped.ib.execRefused = true;
  const j2 = await scoped.run(() => scoped.cloud.setup({ provider: 'instabox', token: scoped.ib.token }));
  assert.equal(scoped.stepOf(j2, 'test').state, 'warn');
  assert.equal(j2.error, undefined);
  assert.equal(scoped.ib.machines.length, 0);
});

test('a test box that fails to start says why, and is cleaned up', async () => {
  const h = harness();
  h.ib.failCreateWith = { code: 'no_capacity', message: 'no host has room', retryable: true };
  const job = await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  assert.match(job.error!, /The test box didn't start: no host has room/);
  assert.equal(h.ib.machines.length, 0);
});

test('check reads everything back and changes nothing: key, plan, snapshot, backend, runner', async () => {
  const h = harness();
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  const before = JSON.stringify([[...h.env], h.services]);
  h.ib.seen.length = 0;
  const job = await h.run(() => h.cloud.check({ provider: 'instabox' }));
  assert.equal(job.error, undefined, job.error ?? "");
  assert.ok(job.steps.every((s) => s.state === 'ok'));
  assert.equal(JSON.stringify([[...h.env], h.services]), before);
  assert.equal(h.ib.seen.every((r) => r.method === 'GET'), true, 'only reads');
  assert.match(h.stepOf(job, 'backend').detail!, /outbound network kept to the default allowlist/);

  // The snapshot deleted on InstaBox: no new box could start, and check says so.
  h.ib.snapshots.length = 0;
  const gone = await h.run(() => h.cloud.check({ provider: 'instabox' }));
  assert.match(gone.error!, /is gone from InstaBox, so no new box can start/);
  assert.equal((await h.cloud.status()).health?.svc1?.state, 'error');

  // A revoked key shows as that.
  h.env.set('INSTABOX_API_KEY', `ibk_${'r'.repeat(52)}`);
  await h.run(() => h.cloud.check({ provider: 'instabox' }));
  assert.equal((await h.cloud.status()).health?.svc1?.state, 'key_expired');
});

test('rotateKey tests the new key first, and refuses one whose plan cannot keep a box awake', async () => {
  const h = harness();
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  await assert.rejects(h.cloud.rotateKey({ provider: 'instabox', token: `ibk_${'w'.repeat(52)}` }), /refused the API key/);
  assert.equal(h.env.get('INSTABOX_API_KEY'), h.ib.token);
  const next = `ibk_${'n'.repeat(52)}`;
  h.ib.token = next;
  const res = await h.cloud.rotateKey({ provider: 'instabox', token: next });
  assert.equal(res.last4, 'nnnn');
  assert.equal(h.env.get('INSTABOX_API_KEY'), next);
  h.ib.tier = 'free';
  await assert.rejects(h.cloud.rotateKey({ provider: 'instabox', token: next }), /can't turn idle pause off/);
  // A second account's key goes to its own variable.
  assert.equal(instaboxKeyEnv('team-2'), 'INSTABOX_API_KEY_TEAM_2');
});

test('remove wants the threads archived, deletes only this runner\'s machines, and clears the key but never the seal key', async () => {
  const h = harness();
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token, egress: 'open' }));
  const svc = h.services[0]!;
  svc.running = 1;
  const busy = await h.run(() => h.cloud.remove({ provider: 'instabox' }));
  assert.match(busy.error!, /Archive those threads first/);
  assert.equal(h.services.length, 1);

  svc.running = 0;
  // One machine of this runner left behind, and one that's someone else's.
  for (const [name, tb_service] of [['tb-left', svc.serviceId], ['not-ours', 'other']] as const) {
    await h.ib.fetch(`${h.ib.url}/v1/machines`, { method: 'POST', redirect: 'error', headers: { 'x-api-key': h.ib.token, 'idempotency-key': name, 'content-type': 'application/json' }, body: JSON.stringify({ name, snapshotId: SNAPSHOT, vcpus: 2, memMiB: 4096, metadata: { tb_service } }) });
  }
  const seal = h.env.get('BOX_SEAL_KEY');
  const job = await h.run(() => h.cloud.remove({ provider: 'instabox' }));
  assert.equal(job.error, undefined, job.error ?? "");
  assert.deepEqual(h.ib.machines.map((m) => m.name), ['not-ours']);
  assert.match(h.stepOf(job, 'instaboxCleanup').detail!, /deleted 1 machine\. The snapshot sn_threadbearrunner0000000001 is kept/);
  assert.equal(h.services.length, 0);
  assert.equal(h.env.has('INSTABOX_API_KEY'), false);
  assert.equal(h.env.has('INSTABOX_SNAPSHOT_ID'), false);
  assert.equal(h.env.has('INSTABOX_EGRESS_ALLOWLIST'), false);
  assert.equal(h.env.get('BOX_SEAL_KEY'), seal);
});

test("remove reads every page of the runner's machines, and waits out a change that's still running on one", async () => {
  const h = harness({ pageSize: 1 });
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  const svc = h.services[0]!;
  for (const name of ['tb-a', 'tb-b', 'tb-c']) {
    await h.ib.fetch(`${h.ib.url}/v1/machines`, { method: 'POST', redirect: 'error', headers: { 'x-api-key': h.ib.token, 'idempotency-key': name, 'content-type': 'application/json' }, body: JSON.stringify({ name, snapshotId: SNAPSHOT, vcpus: 2, memMiB: 4096, metadata: { tb_service: svc.serviceId } }) });
  }
  // A change is still running on the last one: its delete is a 409 naming the operation, then goes through.
  const last = h.ib.machines[h.ib.machines.length - 1]!;
  const op = h.ib.operations[h.ib.operations.length - 1]!;
  h.ib.failNext('DELETE', last.id, 409, { error: { code: 'operation_conflict', message: 'another operation runs', retryable: true, operationId: op.id } });
  const job = await h.run(() => h.cloud.remove({ provider: 'instabox' }));
  assert.equal(job.error, undefined, job.error ?? '');
  assert.equal(h.ib.machines.length, 0);
  assert.match(h.stepOf(job, 'instaboxCleanup').detail!, /deleted 3 machines/);
  assert.ok(h.ib.seen.some((r) => r.method === 'GET' && r.path === `/v1/operations/${op.id}`), 'the running change was waited on');
});

test('cost: InstaBox\'s published prices, the plan\'s credits, and this month from InstaBox\'s own usage', async () => {
  // The numbers the research page was checked against.
  assert.equal(instaboxHourlyRate(2, 4096), 0.017);
  assert.equal(instaboxHourlyRate(4, 8192), 0.034);
  // One box always on: $12.24 of compute, inside Pro's $20 of credits, so $20 for the month.
  assert.deepEqual(estimateInstaboxMonthly({ cpus: 2, memoryMb: 4096 }), { computeUsd: 12.24, planUsd: 20, overageUsd: 0, totalUsd: 20 });
  // Three always on: $36.72, not $20.
  assert.deepEqual(estimateInstaboxMonthly({ cpus: 2, memoryMb: 4096, boxes: 3 }), { computeUsd: 36.72, planUsd: 20, overageUsd: 16.72, totalUsd: 36.72 });
  assert.equal(estimateInstaboxMonthly({ cpus: 2, memoryMb: 4096, boxes: 5 }).totalUsd, 61.2);
  assert.equal(estimateInstaboxMonthly({ cpus: 2, memoryMb: 4096, boxes: 5, activeHoursPerDay: 8 }).totalUsd, 20.4);
  // Three threads four hours a day: $6.12 of compute, so the plan's $20.
  assert.deepEqual(estimateInstaboxMonthly({ cpus: 2, memoryMb: 4096, boxes: 3, activeHoursPerDay: 4 }), { computeUsd: 6.12, planUsd: 20, overageUsd: 0, totalUsd: 20 });

  const now = Date.UTC(2026, 11, 5, 12);
  const c = instaboxCost('default', [{ id: 'm_1', runningSeconds: 7200, computeUSD: 0.034, diskUSD: 0.01 }, { id: 'm_2', runningSeconds: 1800, computeUSD: 0.0085, egressUSD: 0.02, deletedAt: '2026-12-02T00:00:00Z' }], now, { costUSD: 3.21, creditRemainingUSD: 16.79, overageUSD: 0 }, 'pro');
  assert.deepEqual({ usd: c.usd, hours: c.hours, boxes: c.boxes, plan: c.plan, workspaceUsd: c.workspaceUsd, balanceUsd: c.balanceUsd, overageUsd: c.overageUsd }, { usd: 0.07, hours: 2.5, boxes: 2, plan: 'pro', workspaceUsd: 3.21, balanceUsd: 16.79, overageUsd: 0 });

  const h = harness();
  await h.run(() => h.cloud.setup({ provider: 'instabox', token: h.ib.token }));
  h.ib.failNext('GET', '/v1/usage/machines', 200, { machines: [{ id: 'm_1', runningSeconds: 3600, computeUSD: 0.017 }], total: 1 });
  const month = await h.cloud.cost({ provider: 'instabox' });
  assert.equal(month.provider, 'instabox');
  assert.equal(month.usd, 0.02);
  assert.equal(month.hours, 1);
  assert.equal(month.balanceUsd, 16.79);
  const usage = h.ib.seen.find((r) => r.path === '/v1/usage/machines')!;
  assert.deepEqual(usage.query.getAll('metadata'), ['tb_service:svc1'], "only this runner's machines");
  assert.deepEqual((await h.cloud.status()).instaboxCost?.usd, 0.02);
});

test('the instaboxProvider experiment gates setup, the key test and rotation; check and remove stay', async () => {
  const off = harness({}, { instaboxEnabled: () => false });
  assert.throws(() => off.cloud.setup({ provider: 'instabox', token: off.ib.token }), /InstaBox is an experimental provider and is off/);
  await assert.rejects(off.cloud.testConnection({ provider: 'instabox', token: off.ib.token }), /experimental provider and is off/);
  await assert.rejects(off.cloud.rotateKey({ provider: 'instabox', token: off.ib.token }), /experimental provider and is off/);
  assert.throws(() => off.cloud.rebuild({ provider: 'instabox' }), /experimental provider and is off/);
  assert.equal((await off.cloud.status()).instaboxEnabled, false);
  // What's already there can still be checked and taken away.
  assert.deepEqual(off.cloud.remove({ provider: 'instabox' }), { started: true });
  await off.cloud.wait();
  assert.equal((await harness().cloud.status()).instaboxEnabled, true);
});

test('an agent thread, even on Full access, cannot set up, test, rotate, rebuild or remove an InstaBox runner', () => {
  const gate = new CallerGate({
    runner: {
      has: () => true,
      get: () => ({ id: 't1', title: 'Agent thread', permissionMode: 'full', outside: false }),
      accessOf: () => 'full',
    } as never,
    schedules: {} as never,
  });
  for (const method of ['cloud.testConnection', 'cloud.rotateKey', 'cloud.setup', 'cloud.check', 'cloud.rebuild', 'cloud.remove']) {
    assert.throws(() => gate.check('t1', method, { provider: 'instabox' }), /user's to do/, method);
  }
  // Reading the status and the month's cost stays allowed.
  assert.deepEqual(gate.check('t1', 'cloud.cost', { provider: 'instabox' }), { provider: 'instabox' });
});
