// The Prime Sandboxes adapter for virtual runners (convex/boxProviders/prime.ts)
// tested against a fake Prime HTTP API matching the live OpenAPI schema: never
// the real API.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../helpers/convex-memory.ts';
import { fakePrime } from '../helpers/fake-prime.ts';
import { runPrimeE2E } from '../../box/spike/prime-e2e.ts';

const {
  primeProvider,
  primeFromEnv,
  primeState,
  encodePrimeLabels,
  decodePrimeLabels,
  buildPrimeEgressAllowlist,
  PRIME_DEFAULT_DISK_GB,
  PRIME_DEFAULT_START_COMMAND,
} = load('boxProviders/prime');
const { ProviderError, transient, notFound, isPinnedImageFor } = load('boxProviders/types');

const spec = {
  image: 'prime/acme/threadbear-box:v1',
  cpus: 2,
  memoryMb: 4096,
  env: {
    THREADBEAR_SYNC_URL: 'https://bold-bear-123.convex.cloud',
    THREADBEAR_BOX_BOOT: `tbt_${'a'.repeat(64)}`,
  },
  name: 'tb-box1-1',
  tags: { tb_box: 'box1', tb_attempt: '1', tb_service: 'svc1' },
  idempotencyKey: 'box1-1',
};

const make = (prime: ReturnType<typeof fakePrime>, extra: Record<string, unknown> = {}) =>
  primeProvider({
    token: prime.token,
    baseUrl: prime.url,
    fetch: prime.fetch,
    pollMs: 5,
    pollTimeoutMs: 500,
    ...extra,
  });

test('create sends exact Prime OpenAPI shape: explicit disk, timeout -1, no idle timeout, secrets, start_command, allowlist', async () => {
  const prime = fakePrime();
  const p = make(prime);
  const { providerBoxId } = await p.create(spec);
  assert.ok(providerBoxId.startsWith('sb'));

  const post = prime.seen.find((r) => r.method === 'POST' && r.path === '/api/v1/sandbox')!;
  assert.ok(post);
  const b = post.json;
  assert.equal(b.name, 'tb-box1-1');
  assert.equal(b.docker_image, 'prime/acme/threadbear-box:v1');
  assert.equal(b.cpu_cores, 2);
  assert.equal(b.memory_gb, 4);
  assert.equal(b.disk_size_gb, PRIME_DEFAULT_DISK_GB);
  assert.equal(b.timeout_minutes, -1);
  // Outbound Convex WebSocket does not count as Prime activity: never send idle_timeout_minutes.
  assert.equal('idle_timeout_minutes' in b, false);
  assert.equal('environment_vars' in b, false);
  assert.deepEqual(b.secrets, spec.env);
  assert.equal(b.idempotency_key, 'box1-1');
  assert.deepEqual(b.start_command, PRIME_DEFAULT_START_COMMAND);
  assert.deepEqual(b.labels, ['tb_attempt=1', 'tb_box=box1', 'tb_idem=box1-1', 'tb_service=svc1']);
  // Default egress allowlist includes both .convex.cloud and sibling .convex.site + developer APIs.
  assert.ok(Array.isArray(b.network_allowlist));
  assert.ok(b.network_allowlist.includes('bold-bear-123.convex.cloud'));
  assert.ok(b.network_allowlist.includes('bold-bear-123.convex.site'));
  assert.ok(b.network_allowlist.includes('api.anthropic.com'));
  assert.ok(b.network_allowlist.includes('github.com'));
  assert.equal(p.machineIdEnv, undefined);
  assert.deepEqual(p.caps, { pause: true, egressAllowlist: true, snapshots: true });
});

test('create refuses unpinned images (:latest or plain tags) and accepts immutable Prime tags or OCI digests', async () => {
  const prime = fakePrime();
  const p = make(prime);
  assert.equal(isPinnedImageFor('prime', 'prime/acme/threadbear-box:latest'), false);
  assert.equal(isPinnedImageFor('prime', 'ubuntu:22.04'), false);
  assert.equal(isPinnedImageFor('prime', 'prime/acme/threadbear-box:2026-12-05'), true);
  assert.equal(isPinnedImageFor('prime', `docker.io/acme/box@sha256:${'a'.repeat(64)}`), true);
  // Fly remains strictly digest-only.
  assert.equal(isPinnedImageFor('fly', 'prime/acme/threadbear-box:v1'), false);

  await assert.rejects(
    p.create({ ...spec, image: 'prime/acme/threadbear-box:latest' }),
    (e: Error & { status?: number }) => e instanceof ProviderError && e.status === 400,
  );
  await assert.rejects(
    p.create({ ...spec, image: 'ubuntu:24.04' }),
    (e: Error & { status?: number }) => e instanceof ProviderError && e.status === 400,
  );
  assert.equal(prime.live().length, 0);
});

test('idempotent create returns the same sandbox on retry and on 409 conflict', async () => {
  const prime = fakePrime();
  const p = make(prime);
  const first = await p.create(spec);
  const second = await p.create({ ...spec, name: 'retry-name' });
  assert.equal(first.providerBoxId, second.providerBoxId);
  assert.equal(prime.live().length, 1);

  prime.conflictOnCreate = true;
  const third = await p.create({ ...spec, idempotencyKey: 'box1-2' });
  assert.ok(third.providerBoxId);
  assert.equal(prime.live().length, 2);
});

test('list uses repeated labels query params, paginates cursors, and filters accurately', async () => {
  const prime = fakePrime({ pageSize: 2 });
  const p = make(prime);
  const ids: string[] = [];
  for (let i = 1; i <= 5; i++) {
    const r = await p.create({
      ...spec,
      idempotencyKey: `idem-${i}`,
      tags: { tb_service: 'svc1', tb_box: `box${i}`, tb_attempt: '1' },
    });
    ids.push(r.providerBoxId);
  }
  await p.create({
    ...spec,
    idempotencyKey: 'other-svc',
    tags: { tb_service: 'svc2', tb_box: 'box9', tb_attempt: '1' },
  });

  const listed = await p.list({ tb_service: 'svc1' });
  assert.equal(listed.length, 5);
  assert.deepEqual(
    listed.map((x: { providerBoxId: string }) => x.providerBoxId),
    ids,
  );
  const listReqs = prime.seen.filter((r) => r.method === 'GET' && r.path === '/api/v1/sandbox' && r.query.getAll('labels').includes('tb_service=svc1'));
  // 5 items with pageSize 2 -> 3 paginated requests.
  assert.equal(listReqs.length, 3);
  assert.equal(listReqs[0]!.query.get('is_active'), 'true');
  assert.equal(listReqs[1]!.query.get('cursor'), '2');

  const multi = await p.list({ tb_service: 'svc1', tb_box: 'box3' });
  assert.equal(multi.length, 1);
  assert.equal(multi[0]!.tags.tb_box, 'box3');
});

test('pause and resume poll async 202 transitions, stay idempotent on 409, and surface 402 balance errors', async () => {
  const prime = fakePrime();
  prime.asyncTransitionPolls = 2;
  const p = make(prime);
  const { providerBoxId: id } = await p.create(spec);

  await p.pause!(id);
  assert.equal(prime.byId(id)!.status, 'PAUSED');
  assert.deepEqual(await p.get!(id), {
    providerBoxId: id,
    state: 'paused',
    tags: { ...spec.tags, tb_idem: 'box1-1' },
  });
  // Second pause hits 409 and returns cleanly because status is already PAUSED.
  await p.pause!(id);

  // Resume with empty balance throws 402 with billing link.
  prime.balanceUsd = 0;
  await assert.rejects(
    p.resume!(id),
    (e: Error & { status?: number }) => e instanceof ProviderError && e.status === 402 && /billing/.test(e.message) && !transient(e),
  );

  // Refill balance and resume succeeds after async polling.
  prime.balanceUsd = 10;
  await p.resume!(id);
  assert.equal(prime.byId(id)!.status, 'RUNNING');
  // Second resume hits 409 and returns cleanly because status is already RUNNING.
  await p.resume!(id);
});

test('get returns null on 404, TERMINATED, and TIMEOUT; destroy is idempotent', async () => {
  const prime = fakePrime();
  const p = make(prime);
  const { providerBoxId: id } = await p.create(spec);

  await p.destroy(id);
  assert.equal(await p.get!(id), null);
  // Deleting again (404) is a clean no-op.
  await p.destroy(id);
  assert.equal(await p.get!('sb0000000000000000000999'), null);

  const { providerBoxId: id2 } = await p.create({ ...spec, idempotencyKey: 'timeout-box' });
  prime.byId(id2)!.status = 'TIMEOUT';
  assert.equal(await p.get!(id2), null);
});

test('state mapping, batchStatus, bulkDeleteByLabels, logs, and errorContext work cleanly', async () => {
  assert.equal(primeState('PENDING'), 'running');
  assert.equal(primeState('PROVISIONING'), 'running');
  assert.equal(primeState('RUNNING'), 'running');
  assert.equal(primeState('PAUSED'), 'paused');
  assert.equal(primeState('ERROR'), 'stopped');
  assert.equal(primeState('TERMINATED'), 'stopped');
  assert.equal(primeState('TIMEOUT'), 'stopped');

  const labels = encodePrimeLabels({ tb_box: 'b1', tb_service: 's1' });
  assert.deepEqual(decodePrimeLabels(labels), { tb_box: 'b1', tb_service: 's1' });

  const prime = fakePrime();
  const p = make(prime);
  const a = await p.create({ ...spec, idempotencyKey: 'k1', tags: { tb_service: 'svc-bulk', tb_box: 'b1' } });
  const b = await p.create({ ...spec, idempotencyKey: 'k2', tags: { tb_service: 'svc-bulk', tb_box: 'b2' } });
  prime.byId(a.providerBoxId)!.logs = `boot ok ${prime.token}`;
  prime.byId(b.providerBoxId)!.status = 'ERROR';
  prime.byId(b.providerBoxId)!.errorType = 'OOM';
  prime.byId(b.providerBoxId)!.errorMessage = `killed with ${prime.token}`;

  const statuses = await p.batchStatus([a.providerBoxId, b.providerBoxId]);
  assert.equal(statuses[a.providerBoxId]!.state, 'running');
  assert.equal(statuses[b.providerBoxId]!.state, 'stopped');
  assert.equal(statuses[b.providerBoxId]!.errorType, 'OOM');
  assert.ok(!statuses[b.providerBoxId]!.errorMessage!.includes(prime.token));

  const logs = await p.logs(a.providerBoxId);
  assert.ok(logs.includes('[redacted]'));
  assert.ok(!logs.includes(prime.token));

  // VM sandboxes on Prime return 404 on /logs; adapter returns empty string cleanly.
  prime.failNext('GET', `/${a.providerBoxId}/logs`, 404, 1, { detail: 'Logs are not available for VM sandboxes' });
  assert.equal(await p.logs(a.providerBoxId), '');

  const ec = await p.errorContext(b.providerBoxId);
  assert.equal(ec.errorType, 'OOM');
  assert.ok(!ec.errorMessage!.includes(prime.token));

  const bulk = await p.bulkDeleteByLabels({ tb_service: 'svc-bulk' });
  assert.equal(bulk.deleted, 2);
  assert.equal(prime.live().length, 0);
});

test('errors classify transient vs permanent and never leak the API key', async () => {
  const prime = fakePrime();
  const p = make(prime);

  prime.failNext('GET', '/sandbox', 429, 1, { detail: `slow down ${prime.token}` });
  await assert.rejects(
    p.list({ tb_service: 's1' }),
    (e: Error & { status?: number }) => e instanceof ProviderError && e.status === 429 && transient(e) && !e.message.includes(prime.token),
  );

  prime.failNext('GET', '/sandbox', 503, 1, { detail: 'upstream unavailable' });
  await assert.rejects(p.list({ tb_service: 's1' }), (e: Error & { status?: number }) => e instanceof ProviderError && transient(e));

  prime.failNext('GET', '/sandbox', 401, 1, { detail: `bad key ${prime.token}` });
  await assert.rejects(
    p.list({ tb_service: 's1' }),
    (e: Error & { status?: number }) =>
      e instanceof ProviderError &&
      e.status === 401 &&
      !transient(e) &&
      !notFound(e) &&
      !e.message.includes(prime.token) &&
      /sandbox permissions/.test(e.message),
  );
});

test('primeFromEnv resolves default and multi-account keys and egress allowlist overrides', async () => {
  const prime = fakePrime({ token: 'pit_team_key_999' });
  assert.throws(() => primeFromEnv({}, 2048), /PRIME_API_KEY/);
  assert.throws(() => primeFromEnv({ PRIME_API_KEY: 'pit_default' }, 2048, undefined, undefined, 'team2'), /PRIME_API_KEY_TEAM2/);

  const p = primeFromEnv(
    {
      PRIME_API_KEY_TEAM2: 'pit_team_key_999',
      PRIME_TEAM_ID_TEAM2: 'team_xyz',
      PRIME_DISK_GB: '20',
      PRIME_EGRESS_ALLOWLIST: '*',
    },
    4096,
    prime.fetch,
    10_000,
    'team2',
  );
  // Point to fake URL via create options test on buildPrimeEgressAllowlist too:
  assert.ok(p.caps.pause);
  const hosts = buildPrimeEgressAllowlist('https://demo.convex.site', ['custom.example.com']);
  assert.ok(hosts.includes('demo.convex.site'));
  assert.ok(hosts.includes('demo.convex.cloud'));
  assert.ok(hosts.includes('custom.example.com'));
});

test('prime-e2e harness completes create -> 31m hold -> pause -> resume -> destroy -> list absent', async () => {
  const prime = fakePrime();
  const p = make(prime);
  const res = await runPrimeE2E({
    provider: p,
    image: 'prime/acme/threadbear-box:v1',
    syncUrl: 'https://bold-bear-123.convex.cloud',
    holdMs: 31 * 60_000,
    pollIntervalMs: 10 * 60_000,
    sleep: async () => {},
    log: () => {},
  });
  assert.equal(res.pollsWhileAlive, 4);
  assert.equal(res.pausedAndResumed, true);
  assert.equal(res.deletedAndAbsent, true);
  assert.equal(prime.live().length, 0);
});

test('prime security: redirect error enforced, bad accountKey and egress entries rejected, pit_ scrubbed', async () => {
  const seenRedirects: (string | undefined)[] = [];
  const prime = fakePrime({ token: 'pit_super_secret_token_9876543210' });
  const wrappedFetch = async (url: string, init?: RequestInit) => {
    seenRedirects.push(init?.redirect);
    return prime.fetch(url, init);
  };
  const p = primeProvider({ token: prime.token, fetch: wrappedFetch });
  await p.list({ tb_service: 'svc1' });
  assert.deepEqual(seenRedirects, ['error']);

  // Malformed account keys are refused before resolving env vars.
  assert.throws(() => primeFromEnv({ PRIME_API_KEY: 'pit_ok' }, 2048, undefined, undefined, '../BAD'), /accountKey/);
  assert.throws(() => primeFromEnv({ PRIME_API_KEY: 'pit_ok' }, 2048, undefined, undefined, 'bad key'), /accountKey/);

  // Malformed egress entries (whitespace, control chars) are dropped.
  const hosts = buildPrimeEgressAllowlist('https://demo.convex.site', ['good.example.com', 'bad host\nwith spaces']);
  assert.ok(hosts.includes('good.example.com'));
  assert.ok(!hosts.some((h: string) => h.includes('bad host')));

  // Any pit_ token echoed back in an error body is scrubbed even if different from opts.token.
  prime.failNext('GET', '/sandbox', 500, 1, { detail: 'leaked pit_another_secret_token_1234567890 in trace' });
  await assert.rejects(
    () => p.list({ tb_service: 'svc1' }),
    (e: Error & { status?: number }) => e instanceof ProviderError && !String(e.message).includes('pit_another_secret_token_1234567890'),
  );
});
