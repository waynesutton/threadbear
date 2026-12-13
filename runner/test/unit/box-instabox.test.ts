// The InstaBox adapter for virtual runners (convex/boxProviders/instabox.ts)
// against a fake InstaBox HTTP API shaped as its OpenAPI document: never the
// real API, and no account or key.
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from '../helpers/convex-memory.ts';
import { fakeInstabox } from '../helpers/fake-instabox.ts';

const { instaboxProvider, instaboxFromEnv, instaboxState, instaboxName, instaboxNetworkPolicy, isInstaboxSpec, scrubInstaboxSecret, InstaboxError } = load('boxProviders/instabox');
const { ProviderError, transient, notFound, isPinnedImageFor, PROVIDERS } = load('boxProviders/types');

const SNAPSHOT = 'sn_threadbearrunner0000000001';
const spec = {
  image: SNAPSHOT,
  cpus: 2,
  memoryMb: 4096,
  env: { THREADBEAR_SYNC_URL: 'https://bold-bear-123.convex.cloud', THREADBEAR_BOX_BOOT: `tbt_${'a'.repeat(64)}` },
  name: 'tb-box1-1',
  tags: { tb_box: 'box1', tb_attempt: '1', tb_service: 'svc1' },
  idempotencyKey: 'box1-1',
};

const make = (ib: ReturnType<typeof fakeInstabox>, extra: Record<string, unknown> = {}) => instaboxProvider({ token: ib.token, baseUrl: ib.url, fetch: ib.fetch, waitSeconds: 0, ...extra });

test('instabox is a provider, and only a snapshot id is a pinned image for it', () => {
  assert.ok(PROVIDERS.includes('instabox'));
  assert.equal(isPinnedImageFor('instabox', SNAPSHOT), true);
  assert.equal(isPinnedImageFor('instabox', 'im_0123456789abcdef'), true);
  // A name can be given to another snapshot later, and an OCI image can't boot at all.
  assert.equal(isPinnedImageFor('instabox', 'threadbear-runner'), false);
  assert.equal(isPinnedImageFor('instabox', `registry.fly.io/tb@sha256:${'1'.repeat(64)}`), false);
  // And a snapshot id is no image for the others.
  assert.equal(isPinnedImageFor('fly', SNAPSHOT), false);
  assert.equal(isPinnedImageFor('prime', SNAPSHOT), false);
});

test('create sends the snapshot, the size, idle pause off, no run cap, the tags and the boot env', async () => {
  const ib = fakeInstabox();
  const { providerBoxId } = await make(ib).create(spec);
  assert.match(providerBoxId, /^m_/);
  const post = ib.seen.find((r) => r.method === 'POST' && r.path === '/v1/machines')!;
  const b = post.json;
  assert.equal(b.name, 'tb-box1-1');
  assert.equal(b.snapshotId, SNAPSHOT);
  assert.equal(b.vcpus, 2);
  assert.equal(b.memMiB, 4096);
  // A quiet connection to Convex mustn't be paused as idle: Threadbear's own sleep does it.
  assert.equal(b.autoSuspendAfterSeconds, 0);
  assert.equal(b.maxRunMinutes, -1);
  assert.equal(b.vault, false);
  assert.deepEqual(b.env, spec.env);
  assert.deepEqual(b.metadata, { ...spec.tags, tb_idem: 'box1-1' });
  // Never fields InstaBox refuses: a region, a disk size, an OCI image.
  for (const k of ['region', 'persistentDiskGiB', 'rootDiskGiB', 'image', 'templateId']) assert.equal(k in b, false, k);
  assert.equal(post.headers['x-api-key'], ib.token);
  assert.equal(post.headers['idempotency-key'], 'tb-create-box1-1');
  const m = ib.machine(providerBoxId)!;
  assert.equal(m.autoSuspendAfterSeconds, null);
  assert.equal(m.maxRunMinutes, -1);
});

test('create allows only the default names and the Convex host out, unless told the network is open', async () => {
  const ib = fakeInstabox();
  await make(ib).create(spec);
  const policy = ib.seen.find((r) => r.method === 'POST')!.json.networkPolicy;
  assert.equal(policy.outbound, 'restricted');
  for (const host of ['github.com', 'api.anthropic.com', 'bold-bear-123.convex.cloud', 'bold-bear-123.convex.site']) assert.ok(policy.allowDomains.includes(host), host);
  assert.deepEqual(policy.allowCidrs, []);

  const open = fakeInstabox();
  await make(open, { egressAllowlist: null }).create(spec);
  assert.equal('networkPolicy' in open.seen.find((r) => r.method === 'POST')!.json, false);

  const more = fakeInstabox();
  await make(more, { egressAllowlist: ['*.example.com', '140.82.112.0/20', 'not a host', 'HTTPS://bad.example/path'] }).create(spec);
  const p = more.seen.find((r) => r.method === 'POST')!.json.networkPolicy;
  assert.ok(p.allowDomains.includes('*.example.com'));
  assert.deepEqual(p.allowCidrs, ['140.82.112.0/20']);
  assert.equal(p.allowDomains.some((d: string) => d.includes(' ') || d.includes('/')), false);
});

test('instaboxNetworkPolicy keeps to 100 names and 50 ranges', () => {
  const many = Array.from({ length: 150 }, (_, i) => `h${i}.example.com`).concat(Array.from({ length: 60 }, (_, i) => `203.0.${i}.0/24`));
  const p = instaboxNetworkPolicy(many);
  assert.equal(p.allowDomains.length, 100);
  assert.equal(p.allowCidrs.length, 50);
});

test('instaboxNetworkPolicy leaves out the ranges InstaBox refuses a create for', () => {
  // Private, loopback, link-local, shared, reserved, and everything at once: one of them is a 400 for the whole box.
  const refused = ['10.0.0.0/8', '172.16.5.0/24', '192.168.1.1', '127.0.0.1', '169.254.169.254', '100.64.0.0/10', '0.0.0.0/0', '224.0.0.1', '::1', 'fd00::/8', 'fe80::1', '::/0', '999.1.1.1'];
  const p = instaboxNetworkPolicy([...refused, '203.0.113.7', '198.51.100.0/24', '2606:4700::/32', 'github.com']);
  assert.deepEqual(p.allowCidrs, ['203.0.113.7', '198.51.100.0/24', '2606:4700::/32']);
  assert.deepEqual(p.allowDomains, ['github.com']);
});

test('create again finds the first machine rather than making a second', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  const a = await p.create(spec);
  const b = await p.create(spec);
  assert.equal(a.providerBoxId, b.providerBoxId);
  assert.equal(ib.machines.length, 1);
  assert.equal(ib.seen.filter((r) => r.method === 'POST' && r.path === '/v1/machines').length, 1);
});

test('a create whose key was already used finds the machine the first one made', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  // The listing misses it once (as a create racing another), so the POST is sent again.
  const first = await p.create(spec);
  ib.failNext('GET', '/v1/machines', 200, { machines: [], nextCursor: null });
  ib.failNext('POST', '/v1/machines', 409, { error: { code: 'idempotency_conflict', message: 'the same Idempotency-Key on a different request' } });
  const again = await p.create(spec);
  assert.equal(again.providerBoxId, first.providerBoxId);
  assert.equal(ib.machines.length, 1);
});

test('create refuses a snapshot name, an OCI image and a size InstaBox does not sell, before any request', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  await assert.rejects(p.create({ ...spec, image: 'threadbear-runner' }), /isn't an InstaBox snapshot id/);
  await assert.rejects(p.create({ ...spec, image: `registry.fly.io/tb@sha256:${'1'.repeat(64)}` }), /isn't an InstaBox snapshot id/);
  // 1 vCPU / 2 GB is Fly's size: InstaBox has no 2 GiB machine, and none is made a size up unasked.
  await assert.rejects(p.create({ ...spec, cpus: 1, memoryMb: 2048 }), /isn't a size InstaBox sells/);
  assert.equal(ib.seen.length, 0);
  assert.equal(isInstaboxSpec(2, 4096), true);
  assert.equal(isInstaboxSpec(4, 8192), true);
  assert.equal(isInstaboxSpec(2, 8192), false);
});

test('the free plan cannot turn idle pause off: create says a virtual runner needs Pro', async () => {
  const ib = fakeInstabox({ tier: 'free' });
  const e = await make(ib).create({ ...spec, cpus: 4, memoryMb: 8192 }).catch((x: unknown) => x);
  assert.ok(e instanceof InstaboxError);
  assert.equal(e.status, 403);
  assert.match(e.message, /idle pause off, which needs Pro or higher/);
  assert.equal(transient(e), false);
  assert.equal(ib.machines.length, 0);
  // A server from before `spec_not_allowed` says permission_denied: the same advice.
  const old = await make(fakeInstabox({ tier: 'free', olderServer: true })).create({ ...spec, cpus: 4, memoryMb: 8192 }).catch((x: unknown) => x);
  assert.ok(old instanceof InstaboxError);
  assert.equal(old.status, 403);
  assert.match(old.message, /Pro plan or higher/);
});

test('create selects no Org Secrets and asks to be refused at once when no host has room', async () => {
  const ib = fakeInstabox();
  await make(ib).create(spec);
  const body = ib.seen.find((r) => r.method === 'POST' && r.path === '/v1/machines')!.json as Record<string, unknown>;
  assert.deepEqual(body.secrets, []);
  assert.equal(body.vault, false);
  assert.equal(body.failFast, true);
});

test('a size the plan or the snapshot does not take is explained, not retried', async () => {
  const ib = fakeInstabox();
  // The snapshot is locked to 2 / 4: a 4 / 8 box from it is refused.
  const e = await make(ib).create({ ...spec, cpus: 4, memoryMb: 8192 }).catch((x: unknown) => x);
  assert.ok(e instanceof InstaboxError);
  assert.equal(e.code, 'spec_not_allowed');
  assert.match(e.message, /only be the size the snapshot was saved at/);
  assert.equal(transient(e), false);
});

test('a create whose operation fails at once says why, and a full host is worth another try', async () => {
  const ib = fakeInstabox();
  ib.failCreateWith = { code: 'no_capacity', message: 'no host has room', retryable: true };
  const e = await make(ib, { waitSeconds: 25 }).create(spec).catch((x: unknown) => x);
  assert.ok(e instanceof InstaboxError);
  assert.equal(e.code, 'no_capacity');
  assert.equal(transient(e), true);
  // The same attempt again: its machine was left stopped, so the attempt is over (the reaper takes it).
  const again = await make(ib, { waitSeconds: 25 }).create(spec).catch((x: unknown) => x);
  assert.ok(again instanceof ProviderError);
  assert.match(again.message, /left machine m_\S+ stopped/);
  assert.equal(transient(again), false);
});

test('a slow create is not waited for: the box boots on its own', async () => {
  const ib = fakeInstabox();
  ib.opPolls = 5;
  // A clock that has run out by the first answer: the fake answers at once, where InstaBox holds a poll open.
  let t = 0;
  const { providerBoxId } = await make(ib, { waitSeconds: 25, now: () => (t += 60_000) }).create(spec);
  assert.equal(ib.machine(providerBoxId)!.state, 'creating');
  // One look at the operation, no more.
  assert.equal(ib.seen.filter((r) => r.path.startsWith('/v1/operations/')).length, 1);
  assert.equal(ib.seen.find((r) => r.path.startsWith('/v1/operations/'))!.query.get('wait'), '10s');
});

test('list filters by every tag, pages through, and leaves out machines being deleted', async () => {
  const ib = fakeInstabox({ pageSize: 2 });
  const p = make(ib);
  for (let i = 1; i <= 5; i++) await p.create({ ...spec, name: `tb-box${i}-1`, tags: { tb_box: `box${i}`, tb_attempt: '1', tb_service: i === 5 ? 'other' : 'svc1' }, idempotencyKey: `box${i}-1` });
  const mine = await p.list({ tb_service: 'svc1' });
  assert.equal(mine.length, 4);
  assert.deepEqual(mine.map((b: { tags: Record<string, string> }) => b.tags.tb_box).sort(), ['box1', 'box2', 'box3', 'box4']);
  const listing = ib.seen.filter((r) => r.method === 'GET' && r.path === '/v1/machines' && r.query.getAll('metadata').includes('tb_service:svc1'));
  assert.equal(listing.length, 2, 'two pages');
  const one = await p.list({ tb_service: 'svc1', tb_box: 'box2' });
  assert.equal(one.length, 1);
  assert.equal(one[0].state, 'running');
  ib.machines[0]!.state = 'deleting';
  assert.equal((await p.list({ tb_service: 'svc1' })).length, 3);
});

test('a listing that ignores the filter never hands over another box', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  await p.create(spec);
  ib.failNext('GET', '/v1/machines', 200, { machines: [{ id: 'm_someoneelse', state: 'running', metadata: { tb_service: 'theirs' } }], nextCursor: null });
  assert.deepEqual(await p.list({ tb_service: 'svc1' }), []);
});

test('pause and resume ask with an Idempotency-Key and wait for the operation to end', async () => {
  const ib = fakeInstabox();
  // The clock runs out after one poll (the fake answers at once, where InstaBox holds a poll open).
  let t = 0;
  const p = make(ib, { waitSeconds: 25, now: () => (t += 60_000) });
  const { providerBoxId: id } = await p.create(spec);
  ib.opPolls = 1;
  ib.seen.length = 0;
  ib.operations[ib.operations.length - 1]!.pollsLeft = 0;
  // The wait ends with the operation still running once: a try that timed out, worth another.
  const first = await p.pause(id).catch((x: unknown) => x);
  assert.ok(first instanceof ProviderError);
  assert.equal(first.status, 408);
  assert.equal(transient(first), true);
  // The second try finds the suspend under way and waits on that same operation.
  await p.pause(id);
  assert.equal(ib.machine(id)!.state, 'suspended');
  assert.equal((await p.get(id))!.state, 'paused');
  const suspends = ib.seen.filter((r) => r.method === 'POST' && r.path.endsWith('/suspend'));
  assert.equal(suspends.length, 2);
  assert.ok(suspends.every((r) => r.headers['idempotency-key']));
  assert.equal(ib.seen.find((r) => r.path.startsWith('/v1/operations/'))!.query.get('wait'), '25s');

  ib.opPolls = 0;
  await p.resume(id);
  assert.equal(ib.machine(id)!.state, 'running');
  assert.equal((await p.get(id))!.state, 'running');
});

test('a long poll that answers at each change of phase is asked again until the operation ends', async () => {
  // InstaBox answers a poll as soon as the phase moves, not only at the end
  // (GET /v1/operations/{id}): one wait must see a pause through its phases.
  const ib = fakeInstabox();
  const p = make(ib, { waitSeconds: 25, now: () => 0 });
  const { providerBoxId: id } = await p.create(spec);
  ib.opPolls = 4;
  ib.seen.length = 0;
  await p.pause(id);
  assert.equal(ib.machine(id)!.state, 'suspended');
  assert.equal(ib.seen.filter((r) => r.path.startsWith('/v1/operations/')).length, 5);
  // And never without end: a server that keeps answering with nothing new is given up on.
  ib.opPolls = 500;
  ib.seen.length = 0;
  const e = await p.resume(id).catch((x: unknown) => x);
  assert.ok(e instanceof ProviderError);
  assert.equal(e.status, 408);
  assert.equal(ib.seen.filter((r) => r.path.startsWith('/v1/operations/')).length, 12);
});

test('a second pause of a paused box, and a second resume of a running one, are fine', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  const { providerBoxId: id } = await p.create(spec);
  await p.pause(id);
  await p.pause(id);
  assert.equal(ib.machine(id)!.state, 'suspended');
  await p.resume(id);
  await p.resume(id);
  assert.equal(ib.machine(id)!.state, 'running');
});

test('a pause or resume uses three requests at most, as the service budgets', async () => {
  const ib = fakeInstabox();
  const p = make(ib, { waitSeconds: 25 });
  const { providerBoxId: id } = await p.create(spec);
  ib.opPolls = 1;
  ib.seen.length = 0;
  await p.pause(id).catch(() => undefined);
  assert.ok(ib.seen.length <= 3, `first try made ${ib.seen.length}`);
  ib.seen.length = 0;
  await p.pause(id);
  assert.ok(ib.seen.length <= 3, `second try made ${ib.seen.length}`);
});

test('a box that is gone: get is null, pause and resume say 404, destroy is fine', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  assert.equal(await p.get('m_nosuchmachine'), null);
  assert.equal(notFound(await p.pause('m_nosuchmachine').catch((x: unknown) => x)), true);
  assert.equal(notFound(await p.resume('m_nosuchmachine').catch((x: unknown) => x)), true);
  await p.destroy('m_nosuchmachine');
});

test('destroy names the machine in X-Confirm-Delete, and a second destroy is fine', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  const { providerBoxId: id } = await p.create(spec);
  await p.destroy(id);
  const del = ib.seen.find((r) => r.method === 'DELETE')!;
  assert.equal(del.headers['x-confirm-delete'], id);
  assert.ok(del.headers['idempotency-key']);
  assert.equal(ib.machines.length, 0);
  assert.equal(await p.get(id), null);
  await p.destroy(id);
});

test('a delete refused while another change runs is tried again, not given up', async () => {
  const ib = fakeInstabox();
  const p = make(ib);
  const { providerBoxId: id } = await p.create(spec);
  ib.failNext('DELETE', id, 409, { error: { code: 'operation_conflict', message: 'another operation runs', retryable: true, operationId: 'op_x' } });
  const e = await p.destroy(id).catch((x: unknown) => x);
  assert.ok(e instanceof InstaboxError);
  assert.equal(transient(e), true);
  await p.destroy(id);
  assert.equal(ib.machines.length, 0);
});

test('errors are explained by their code, and never carry the key', async () => {
  const ib = fakeInstabox();
  const bad = instaboxProvider({ token: `ibk_${'w'.repeat(52)}`, baseUrl: ib.url, fetch: ib.fetch, waitSeconds: 0 });
  const e = await bad.list({}).catch((x: unknown) => x);
  assert.ok(e instanceof InstaboxError);
  assert.equal(e.status, 401);
  assert.match(e.message, /refused the API key/);
  assert.equal(e.message.includes('wwww'), false);

  const scoped = fakeInstabox({ scopes: ['machines:read'] });
  const noWrite = await make(scoped).create(spec).catch((x: unknown) => x);
  assert.ok(noWrite instanceof InstaboxError);
  assert.match(noWrite.message, /missing a scope/);

  const p = make(ib);
  ib.failNext('GET', '/v1/machines', 402, { error: { code: 'credit_exhausted', message: 'credits ran out' } });
  assert.match((await p.list({}).catch((x: Error) => x)).message, /billing stopped this/);
  ib.failNext('GET', '/v1/machines', 429, { error: { code: 'rate_limited', message: 'slow down', retryable: true, retryAfterSeconds: 5 } });
  assert.equal(transient(await p.list({}).catch((x: unknown) => x)), true);
  ib.failNext('GET', '/v1/machines', 503, { error: { code: 'host_unavailable', message: `host down for ${ib.token}`, retryable: true } });
  const leaked = await p.list({}).catch((x: Error) => x);
  assert.equal(leaked.message.includes(ib.token), false);
  assert.equal(scrubInstaboxSecret(`key ibk_${'z'.repeat(52)} here`, 'other'), 'key ibk_[redacted] here');
});

test('states, names and the environment', () => {
  for (const s of ['creating', 'starting', 'running', 'resuming']) assert.equal(instaboxState(s), 'running', s);
  for (const s of ['suspending', 'suspended']) assert.equal(instaboxState(s), 'paused', s);
  for (const s of ['stopping', 'stopped', 'error']) assert.equal(instaboxState(s), 'stopped', s);
  assert.equal(instaboxName('tb-J57abcDEF_x-3'), 'tb-j57abcdef-x-3');
  assert.equal(instaboxName('-'.repeat(80)), 'tb-box');
  assert.ok(instaboxName('a'.repeat(100)).length <= 63);

  assert.throws(() => instaboxFromEnv({}, 4096), /INSTABOX_API_KEY must be set/);
  assert.throws(() => instaboxFromEnv({ INSTABOX_API_KEY: 'k' }, 4096, undefined, undefined, 'team2'), /INSTABOX_API_KEY_TEAM2 must be set/);
  assert.throws(() => instaboxFromEnv({ INSTABOX_API_KEY: 'k' }, 4096, undefined, undefined, 'bad key!'), /accountKey/);
  const p = instaboxFromEnv({ INSTABOX_API_KEY_TEAM2: 'k' }, 4096, undefined, undefined, 'team2');
  assert.equal(p.name, 'instabox');
  assert.deepEqual(p.caps, { pause: true, egressAllowlist: true, snapshots: true });
  // InstaBox documents no variable with the machine's own id.
  assert.equal(p.machineIdEnv, undefined);
});

test('INSTABOX_EGRESS_ALLOWLIST adds names, or opens the network', async () => {
  const ib = fakeInstabox();
  await instaboxFromEnv({ INSTABOX_API_KEY: ib.token, INSTABOX_EGRESS_ALLOWLIST: 'open' }, 4096, ((u: string, i?: RequestInit) => ib.fetch(u.replace('https://api.instabox.sh', ib.url), i)) as never).create(spec);
  assert.equal('networkPolicy' in ib.seen.find((r) => r.method === 'POST')!.json, false);
  const more = fakeInstabox();
  await instaboxFromEnv({ INSTABOX_API_KEY: more.token, INSTABOX_EGRESS_ALLOWLIST: 'crates.io, static.crates.io' }, 4096, ((u: string, i?: RequestInit) => more.fetch(u.replace('https://api.instabox.sh', more.url), i)) as never).create(spec);
  const names = more.seen.find((r) => r.method === 'POST')!.json.networkPolicy.allowDomains;
  assert.ok(names.includes('crates.io') && names.includes('github.com'));
});

test('a custom site address is allowed out, so a box can upload its save', async () => {
  // Seen on a real box (13 Dec 2026): CONVEX_SITE_URL pointed at a custom
  // domain, the save's upload went there, the policy refused it and the box never slept.
  const via = (ib: ReturnType<typeof fakeInstabox>) => ((u: string, i?: RequestInit) => ib.fetch(u.replace('https://api.instabox.sh', ib.url), i)) as never;
  const ib = fakeInstabox();
  await instaboxFromEnv({ INSTABOX_API_KEY: ib.token, CONVEX_SITE_URL: 'https://Bear.Example.com/' }, 4096, via(ib)).create(spec);
  const names = ib.seen.find((r) => r.method === 'POST')!.json.networkPolicy.allowDomains;
  assert.ok(names.includes('bear.example.com') && names.includes('bold-bear-123.convex.cloud') && names.includes('github.com'));
  const open = fakeInstabox();
  await instaboxFromEnv({ INSTABOX_API_KEY: open.token, INSTABOX_EGRESS_ALLOWLIST: 'open', CONVEX_SITE_URL: 'https://bear.example.com' }, 4096, via(open)).create(spec);
  assert.equal('networkPolicy' in open.seen.find((r) => r.method === 'POST')!.json, false);
  const { withSiteHost } = load('boxProviders/prime');
  assert.deepEqual(withSiteHost(['crates.io'], { CONVEX_SITE_URL: 'https://bear.example.com' }), ['crates.io', 'bear.example.com']);
  assert.deepEqual(withSiteHost(undefined, { CONVEX_SITE_URL: 'not a url' }), undefined);
  assert.equal(withSiteHost(null, { CONVEX_SITE_URL: 'https://bear.example.com' }), null);
});

test('the live test script: create, env file look, 31 quiet minutes, suspend, resume, delete, gone from the list', async () => {
  const { runInstaboxE2E, ENV_FILE_LOOK } = await import('../../box/spike/instabox-e2e.ts');
  const ib = fakeInstabox();
  const cmds: string[] = [];
  const res = await runInstaboxE2E({
    provider: make(ib, { egressAllowlist: null }),
    snapshotId: 'sn_threadbearrunner0000000001',
    syncUrl: 'https://bold-bear-123.convex.cloud',
    holdMs: 31 * 60_000,
    pollIntervalMs: 10 * 60_000,
    exec: async (_id: string, cmd: string) => (cmds.push(cmd), 'THREADBEAR_SYNC_URL=...'),
    sleep: async () => {},
    log: () => {},
  });
  assert.equal(res.pollsWhileAlive, 4);
  assert.equal(res.envFile, 'THREADBEAR_SYNC_URL=...');
  assert.deepEqual(cmds, [ENV_FILE_LOOK]);
  assert.equal(res.pausedAndResumed, true);
  assert.equal(res.deletedAndAbsent, true);
  assert.equal(ib.machines.length, 0);
  // Made as the backend makes one: idle pause off, and here with the network open.
  const post = ib.seen.find((r) => r.method === 'POST' && r.path === '/v1/machines')!;
  assert.equal(post.json.autoSuspendAfterSeconds, 0);
  assert.equal('networkPolicy' in post.json, false);
});

test('env inspection reports assignment syntax without logging any value or continuation', async () => {
  const { ENV_FILE_LOOK } = await import('../../box/spike/instabox-e2e.ts');
  const cmd = ENV_FILE_LOOK.replace(' /run/instabox/env/env', '');
  const input = ['THREADBEAR_SYNC_URL=private', 'export THREADBEAR_BOX_BOOT="private', 'continuation"', 'OTHER=private'].join('\n');
  assert.equal(execFileSync('sh', ['-c', cmd], { input, encoding: 'utf8' }), 'THREADBEAR_SYNC_URL=...\nexport THREADBEAR_BOX_BOOT="...\n');
});
