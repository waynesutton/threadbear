import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, load, memoryBackend, THREAD_BASICS } from '../helpers/convex-memory.ts';

const OWNER = 'owner-key';
const TOKEN = 'phone-token';
const LAPTOP = 'laptop000001';
const DAY = 24 * 60 * 60_000;

const { sha256 } = load('lib') as { sha256: (s: string) => Promise<string> };
const sync = load('sync');
const share = load('share');
const rekey = load('shareRekey');
const http = load('http').__default as { routes: { pathPrefix: string; method: string; handler: (ctx: unknown, request: Request) => Promise<Response> }[] };
const getRoute = (prefix: string) => http.routes.find(r => r.pathPrefix === prefix && r.method === 'GET')!.handler;

async function setup() {
  process.env.RUNNER_KEY = OWNER;
  delete process.env.RUNNER_KEY_NEXT;
  process.env.CONVEX_SITE_URL = 'https://site.example';
  const b = memoryBackend();
  const now = Date.now();
  await b.ctx.db.insert('tokens', { hash: await sha256(TOKEN), name: 'iphone', kind: 'phone', expiresAt: now + 100 * DAY, createdAt: now });
  await b.ctx.db.insert('runners', { runnerId: LAPTOP, name: 'Laptop', version: 'v', startedAt: 'x', draining: false, threadCount: 1, lastSeenAt: now, byOwner: true });
  const sharedAs = (threadId: string, slug: string, access: 'link' | 'off', pictures?: boolean) =>
    call(b.ctx, sync.upsertThreads, { key: OWNER, threads: [{ threadId, runnerId: LAPTOP, ...THREAD_BASICS, title: 'T', view: 'inbox', needsYou: false, share: { slug, access, ...(pictures === undefined ? {} : { pictures }) } }] });
  await sharedAs('T', 'slug-one', 'link');
  await sharedAs('U', 'slug-other', 'link');
  await call(b.ctx, sync.appendMessages, { key: OWNER, messages: [{ threadId: 'T', seq: 1, role: 'assistant', text: 'look', at: 'now' }] });
  await call(b.ctx, sync.addShareImage, { key: OWNER, threadId: 'T', seq: 1, path: '/a.png', storageId: b.file('pic'), mediaType: 'image/png' });
  await call(b.ctx, sync.addShareImage, { key: OWNER, threadId: 'U', seq: 1, path: '/b.png', storageId: b.file('other'), mediaType: 'image/svg+xml' });
  const id = b.rows('shareImages').find((r) => r.threadId === 'T')!._id as string;
  const otherId = b.rows('shareImages').find((r) => r.threadId === 'U')!._id as string;
  return { ...b, sharedAs, id, otherId };
}

test('a shared link and its unfurl omit owner pictures, even with the old slug', async () => {
  const s = await setup();
  const page = await call(s.ctx, share.view, { slug: 'slug-one' });
  assert.deepEqual(page.images, []);
  assert.equal((await call(s.ctx, share.preview, { slug: 'slug-one' })).image, undefined);
  const mine = await call(s.ctx, share.view, { slug: 'slug-one', token: TOKEN });
  assert.deepEqual(mine.images.map((i: { url: string }) => i.url), [`https://site.example/private/image/shareImages/${encodeURIComponent(s.id)}`]);
});

test('a custom website keeps private picture credentials on the paired Convex site', async (t) => {
  const s = await setup();
  const old = process.env.CONVEX_CLOUD_URL;
  t.after(() => {
    if (old === undefined) delete process.env.CONVEX_CLOUD_URL;
    else process.env.CONVEX_CLOUD_URL = old;
  });
  process.env.CONVEX_CLOUD_URL = 'https://paired-test.convex.cloud';
  const mine = await call(s.ctx, share.view, { slug: 'slug-one', token: TOKEN });
  assert.equal(new URL(mine.images[0].url).origin, 'https://paired-test.convex.site');
  assert.equal((share.commandPictureUrl as (id: string) => string)('file'), 'https://paired-test.convex.site/private/image/commandFiles/file');
  assert.equal((share.siteUrl as () => string)(), 'https://site.example');
});

test('sharing without pictures hides them at once from the page, the card and the route, for the owner too, and says where one was', async () => {
  const s = await setup();
  await call(s.ctx, sync.appendMessages, { key: OWNER, messages: [{ threadId: 'T', seq: 2, role: 'user', text: 'and these', pictures: 2, at: 'now' }] });
  const before = await call(s.ctx, share.view, { slug: 'slug-one' });
  assert.equal(before.pictures, undefined);
  assert.equal(before.messages[1].pictures, undefined);
  await s.sharedAs('T', 'slug-one', 'link', false);
  assert.ok(s.rows('shareImages').some((r) => r.threadId === 'T'), "the runner's cleanup hasn't run");
  for (const token of [undefined, TOKEN]) {
    const page = await call(s.ctx, share.view, { slug: 'slug-one', ...(token ? { token } : {}) });
    assert.deepEqual([page.images, page.pictures], [[], false]);
    assert.equal(page.messages[1].pictures, 2);
    assert.deepEqual(page.manage, token ? { threadId: 'T', shared: true, pictures: false } : undefined);
  }
  const card = await call(s.ctx, share.preview, { slug: 'slug-one' });
  assert.deepEqual([card.title, card.image], ['T', undefined]);
  // Stopped and shared again by a runner that says nothing of pictures (it
  // went back to an older release): still out, under a new link too.
  await s.sharedAs('T', 'slug-one', 'off');
  await s.sharedAs('T', 'slug-two', 'link');
  const mine = () => call(s.ctx, share.view, { slug: 'slug-two', token: TOKEN });
  assert.deepEqual((await mine()).images, []);
  await s.sharedAs('T', 'slug-two', 'link', true);
  assert.equal((await mine()).images.length, 1);
  assert.deepEqual((await call(s.ctx, share.view, { slug: 'slug-two' })).images, [], 'a link alone never shows them');
});

test("a picture on its way up when they're turned off isn't kept", async () => {
  const s = await setup();
  await s.sharedAs('T', 'slug-one', 'link', false);
  const had = s.rows('shareImages').length;
  await call(s.ctx, sync.addShareImage, { key: OWNER, threadId: 'T', seq: 1, path: '/late.png', storageId: s.file('late'), mediaType: 'image/png' });
  assert.equal(s.rows('shareImages').length, had);
});

test("the phone's and the website's picture switch is refused for a runner that would ignore it", async () => {
  const s = await setup();
  const phone = load('phone');
  const ask = (pictures?: boolean) => call(s.ctx, phone.share, { token: TOKEN, threadId: 'T', ...(pictures === undefined ? { access: 'link' } : { pictures }) });
  await assert.rejects(ask(false), /too old to leave the pictures out/);
  await ask();
  await s.sharedAs('T', 'slug-one', 'link', true);
  await ask(false);
  assert.deepEqual(s.rows('commands').map((c) => c.args), [{ access: 'link' }, { pictures: false }]);
});

test("a late write under a retired link doesn't put the current link's pictures back", async () => {
  const s = await setup();
  const key = 'tbr_laptop';
  await s.sharedAs('T', 'slug-two', 'link', false);
  await s.ctx.db.insert('runnerKeys', { runnerId: LAPTOP, keyHash: await sha256(key), name: 'Laptop', createdAt: 1 });
  await call(s.ctx, sync.upsertThreads, { key, threads: [{ threadId: 'T', runnerId: LAPTOP, ...THREAD_BASICS, title: 'T', view: 'inbox', needsYou: false, share: { slug: 'slug-one', access: 'link', pictures: true } }] });
  assert.deepEqual(s.rows('threads').find((r) => r.threadId === 'T')!.share, { slug: 'slug-two', access: 'link', pictures: false });
});

test('each image read requires a current owner session and a real picture row', async () => {
  const s = await setup();
  const url = `https://site.example/private/image/shareImages/${encodeURIComponent(s.id)}`;
  let reads = 0;
  const serve = (token?: string, target = url) => getRoute('/private/image/')({
    runQuery: (_: unknown, args: Record<string, unknown>) => call(s.ctx, share.privatePicture, args),
    storage: { get: async (id: string) => { reads++; assert.equal(id, 'pic'); return new Blob(['pixels']); } },
  }, new Request(target, { headers: token ? { Authorization: 'Bearer ' + token } : {} }));
  assert.equal((await getRoute('/share/image/')({}, new Request('https://site.example/share/image/slug-one/' + s.id))).status, 404);
  assert.equal((await serve()).status, 401);
  assert.equal((await serve(undefined, url + '?token=' + TOKEN)).status, 401);
  assert.equal((await serve(crypto.randomUUID())).status, 404);
  assert.equal((await serve(TOKEN, url.replace('shareImages/', 'tokens/'))).status, 404);
  assert.equal((await serve(TOKEN, url + '/extra')).status, 404);
  assert.equal(reads, 0);
  const res = await serve(TOKEN);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.match(res.headers.get('cache-control') ?? '', /no-store/);
  assert.equal(await res.text(), 'pixels');
  await later(101 * DAY, async () => { assert.equal((await serve(TOKEN)).status, 404); });
  await s.ctx.db.patch(s.rows('tokens')[0]!._id as string, { revokedAt: Date.now() });
  assert.equal((await serve(TOKEN)).status, 404);
  assert.equal(reads, 1);
});

// The storage URLs a shared page handed out before /share/image (15 Nov)
// kept working after sharing stopped until the runner's cleanup deleted the
// file. A one-off job copies each shared picture to a new file and deletes
// the old one (convex/shareRekey.ts), so every URL from before is dead,
// shared or not, and the pages go on as they were.
async function runRekey(s: Awaited<ReturnType<typeof setup>>) {
  const fns: Record<string, any> = { rekeyPage: rekey.rekeyPage, rekeySwap: rekey.rekeySwap, rekeyDone: rekey.rekeyDone, rekeyProgress: rekey.rekeyProgress, rekeyShareImages: rekey.rekeyShareImages };
  const byRef = (ref: unknown) => fns[String(ref).split('.').pop()!];
  let next: Record<string, unknown> | undefined = { cursor: null };
  const ctx = {
    runQuery: (ref: unknown, args: Record<string, unknown>) => call(s.ctx, byRef(ref), args),
    runMutation: (ref: unknown, args: Record<string, unknown>) => call(s.ctx, byRef(ref), args),
    storage: { get: async (id: string) => (s.hasFile(id) ? new Blob([`bytes of ${id}`]) : null), store: (b: Blob) => (s.ctx as any).storage.store(b), delete: (id: string) => (s.ctx as any).storage.delete(id) },
    scheduler: { runAfter: async (_ms: number, _fn: unknown, args: Record<string, unknown>) => void (next = args) },
  };
  for (let runs = 0; next && runs < 100; runs++) {
    const args = next;
    next = undefined;
    await call(ctx, rekey.rekeyShareImages, args);
  }
  assert.equal(next, undefined, 'it finished');
}

// The limits migration has run (the rekey waits for it).
const limitsDone = async (s: Awaited<ReturnType<typeof setup>>) => {
  for (const name of ['limits-2026-11-07', 'limits-2026-11-07-done']) await s.ctx.db.insert('backendMarks', { name });
};

test("the first heartbeat after the deploy ends every shared picture's storage URL from before, once, and the pages go on as before", async () => {
  const s = await setup();
  await limitsDone(s);
  // Thirty more on T, past one page of the job.
  for (let i = 0; i < 30; i++) await call(s.ctx, sync.addShareImage, { key: OWNER, threadId: 'T', seq: 2 + i, path: `/p${i}.png`, storageId: s.file(`p${i}`), mediaType: 'image/png' });
  // A runner key's upload record moves with its file.
  await s.ctx.db.insert('storageOwners', { storageId: 'p0', runnerId: 'cb921b2447ea', at: 1, bytes: 65536, attachedAt: 1 });
  const before = { pic: await s.ctx.storage.getUrl('pic'), other: await s.ctx.storage.getUrl('other') };
  assert.ok(before.pic && before.other);
  s.scheduled.length = 0;
  const beat = () => call(s.ctx, sync.heartbeat, { key: OWNER, runner: { runnerId: LAPTOP, name: 'laptop', version: 'v', startedAt: 'x', draining: false, threadCount: 1 } });
  await beat();
  assert.equal(s.scheduled.filter((j) => String((j as { fn: string }).fn).endsWith('rekeyShareImages')).length, 1);
  // Not before the limits migration has finished.
  const s2 = await setup();
  s2.scheduled.length = 0;
  await call(s2.ctx, sync.heartbeat, { key: OWNER, runner: { runnerId: LAPTOP, name: 'laptop', version: 'v', startedAt: 'x', draining: false, threadCount: 1 } });
  assert.equal(s2.scheduled.filter((j) => String((j as { fn: string }).fn).endsWith('rekeyShareImages')).length, 0);
  await beat();
  assert.equal(s.scheduled.filter((j) => String((j as { fn: string }).fn).endsWith('rekeyShareImages')).length, 1, 'once');
  await runRekey(s);
  assert.ok(s.rows('backendMarks').some((m) => m.name === 'share-rekey-2026-11-16-done'));
  s.scheduled.length = 0;
  await later(3 * 60 * 60_000, beat);
  assert.equal(s.scheduled.length, 0, 'finished, so never again');
  // The old files have gone, so the URLs handed out for them are dead,
  // the shared thread's and the one no longer shared alike.
  for (const id of ['pic', 'other', 'p0', 'p29']) assert.equal(await s.ctx.storage.getUrl(id), null, id);
  // Each row names a new file of the same bytes; the route and Mike's page still show them.
  const row = s.rows('shareImages').find((r) => r._id === s.id)!;
  assert.notEqual(row.storageId, 'pic');
  assert.equal(s.hasFile(row.storageId), true);
  assert.equal((await call(s.ctx, share.privatePicture, { token: TOKEN, table: 'shareImages', id: s.id })).storageId, row.storageId);
  const mikes = await call(s.ctx, share.view, { slug: 'slug-one', token: TOKEN });
  assert.equal(mikes.images.length, 31);
  assert.ok(mikes.images.every((i: { url: string }) => !/files\.example\/(pic|p\d+)$/.test(i.url)));
  const p0row = s.rows('shareImages').find((r) => r.path === '/p0.png')!;
  assert.deepEqual(s.rows('storageOwners').filter((o) => o.runnerId === 'cb921b2447ea').map((o) => o.storageId), [p0row.storageId]);
  assert.equal(s.rows('shareImages').length, 32);
});

test("a file the owner also put on a reply row moves to the copy with it, so the old one goes; a row gone meanwhile leaves no copy", async () => {
  const s = await setup();
  await call(s.ctx, sync.addReplyImage, { key: OWNER, threadId: 'T', seq: 1, path: '/a.png', storageId: 'pic', mediaType: 'image/png' });
  await runRekey(s);
  assert.equal(s.hasFile('pic'), false, 'the old URL is dead');
  const fresh = s.rows('shareImages').find((r) => r._id === s.id)!.storageId;
  assert.equal(s.rows('replyImages').find((r) => r.threadId === 'T')!.storageId, fresh, 'the reply row names the copy');
  // Stopping sharing then leaves the copy for the reply row.
  assert.equal(await call(s.ctx, sync.dropShareImages, { key: OWNER, threadId: 'T' }), 1);
  assert.equal(s.hasFile(fresh), true);
  // A swap for a row that's gone deletes its copy.
  const copy = s.file('copy');
  assert.equal(await call(s.ctx, rekey.rekeySwap, { id: 'shareImages:999999', old: 'other', fresh: copy }), false);
  assert.equal(s.hasFile('copy'), false);
});

test('a run that stops partway goes on from where it got to, once it has got no further for two hours', async () => {
  const s = await setup();
  await limitsDone(s);
  for (let i = 0; i < 12; i++) await call(s.ctx, sync.addShareImage, { key: OWNER, threadId: 'T', seq: 2 + i, path: `/p${i}.png`, storageId: s.file(`p${i}`), mediaType: 'image/png' });
  const beat = () => call(s.ctx, sync.heartbeat, { key: OWNER, runner: { runnerId: LAPTOP, name: 'laptop', version: 'v', startedAt: 'x', draining: false, threadCount: 1 } });
  const runs = () => (s.scheduled.filter((j) => String((j as { fn: string }).fn).endsWith('rekeyShareImages')) as { args: Record<string, unknown> }[]);
  s.scheduled.length = 0;
  await beat();
  assert.deepEqual(runs().map((j) => j.args), [{ cursor: null }]);
  // One page goes, then the run dies (a storage failure on the next).
  await call(s.ctx, rekey.rekeyProgress, { cursor: 'page-2' });
  s.scheduled.length = 0;
  await later(60 * 60_000, beat);
  assert.equal(runs().length, 0, 'an hour on: still its turn');
  await later(3 * 60 * 60_000, beat);
  assert.deepEqual(runs().map((j) => j.args), [{ cursor: 'page-2' }], 'goes on from where it got to');
  await runRekey(s);
  assert.equal(s.hasFile('pic'), false);
});

async function later<T>(ms: number, fn: () => Promise<T>): Promise<T> {
  const realNow = Date.now;
  Date.now = () => realNow() + ms;
  try {
    return await fn();
  } finally {
    Date.now = realNow;
  }
}

test('private rotation verifies bytes and preserves every chat reference before removing a file', async () => {
  const s = await setup();
  const row = await s.ctx.db.insert('replyImages', { threadId: 'T', seq: 1, src: 'picture:1', path: '/a.png', storageId: 'pic', mediaType: 'image/png' });
  const held = await s.ctx.db.insert('heldPictures', { threadId: 'T', seq: 1, index: 0, storageId: 'pic', mediaType: 'image/png', at: Date.now() });
  const old = 'pic';
  const metadata = (id: string, hash: string) => s.file(id, { size: 1024, contentType: 'image/png', sha256: hash });
  metadata(old, 'same');
  const swap = (fresh: string) => call(s.ctx, rekey.rotatePicture, { id: row, old, fresh });
  assert.equal(await swap(metadata('wrong', 'different')), 'mismatch');
  assert.ok(s.hasFile(old));
  assert.ok(!s.hasFile('wrong'));
  assert.equal(await swap(metadata('copy', 'same')), 'rotated');
  for (const id of [row, held, s.id]) assert.equal((await s.ctx.db.get(id))?.storageId, 'copy');
  assert.equal(s.hasFile(old), false);
  assert.equal(await swap(metadata('late', 'same')), 'changed');
  assert.equal(s.hasFile('late'), false);
  assert.equal(s.hasFile('copy'), true);
});

test('rotation defaults to a read-only scan and skips copies newer than the cutoff', async () => {
  const s = await setup();
  const cutoff = Date.now() - 100;
  s.file('pic', { size: 11, contentType: 'image/png', _creationTime: cutoff - 1 });
  s.file('other', { size: 17, contentType: 'image/png', _creationTime: cutoff + 1 });
  const summary = await call({
    runQuery: (_: unknown, args: Record<string, unknown>) => call(s.ctx, rekey.privatePage, args),
  }, rekey.rotatePrivatePage, { table: 'shareImages', cursor: null, cutoff });
  assert.deepEqual(summary, { candidates: 1, bytes: 11, rotated: 0, changed: 0, next: null });
  assert.ok(s.hasFile('pic') && s.hasFile('other'));
});

test('phone pictures, pinned images and tool screenshots use paired URLs', async () => {
  const s = await setup();
  await s.ctx.db.insert('replyImages', { threadId: 'T', seq: 1, path: '/screen.png', pinned: true, storageId: s.file('pinned'), mediaType: 'image/png' });
  await s.ctx.db.insert('heldPictures', { threadId: 'T', seq: 1, index: 0, storageId: s.file('held'), mediaType: 'image/png', at: Date.now() });
  const phone = load('phone');
  const session = { token: TOKEN, threadId: 'T' };
  const images = await call(s.ctx, phone.images, { ...session, from: 0 });
  const held = await call(s.ctx, phone.heldPicture, { ...session, seq: 1, index: 0 });
  assert.equal(images.length, 2);
  for (const { url } of [...images, held]) {
    assert.ok(url.startsWith('https://site.example/private/image/'));
    assert.ok(!url.includes(TOKEN));
    const [, , , table, encoded] = new URL(url).pathname.split('/');
    const id = decodeURIComponent(encoded);
    assert.ok(await call(s.ctx, share.privatePicture, { table, id, token: TOKEN }));
    assert.equal(await call(s.ctx, share.privatePicture, { table, id, token: crypto.randomUUID() }), null);
  }
});

test('applying one page rotates a duplicate once and a repeat with the same cutoff does nothing', async () => {
  const s = await setup();
  const cutoff = Date.now() - 100;
  const original = new Blob(['photo'], { type: 'image/png' });
  const digest = async (b: Blob) => Buffer.from(await crypto.subtle.digest('SHA-256', await b.arrayBuffer())).toString('hex');
  s.file('pic', { size: original.size, contentType: original.type, sha256: await digest(original), _creationTime: cutoff - 10 });
  for (const seq of [2, 3]) {
    await s.ctx.db.insert('replyImages', { threadId: 'T', seq, path: '/a.png', storageId: 'pic', mediaType: original.type });
  }
  const ctx = {
    runQuery: (_: unknown, args: Record<string, unknown>) => call(s.ctx, rekey.privatePage, args),
    runMutation: (_: unknown, args: Record<string, unknown>) => call(s.ctx, rekey.rotatePicture, args),
    storage: {
      get: async (id: string) => s.hasFile(id) ? original : null,
      store: async (b: Blob) => s.file('replacement', { size: b.size, contentType: b.type, sha256: await digest(b), _creationTime: Date.now() }),
    },
  };
  const apply = () => call(ctx, rekey.rotatePrivatePage, { table: 'replyImages', cursor: null, cutoff, apply: true });
  assert.equal((await apply()).rotated, 1);
  assert.equal(await s.ctx.storage.getUrl('pic'), null);
  assert.equal((await apply()).candidates, 0);
  assert.ok(s.rows('replyImages').every(row => row.storageId === 'replacement'));
});
