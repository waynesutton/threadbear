// Short print links (/p/<name>, API 142): convex/sync.ts namePrint and
// convex/prints.ts view, against an in-memory database.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { call, load, memoryBackend, outcome } from '../helpers/convex-memory.ts';

const OWNER = 'owner-key';
const sync = load('sync');
const prints = load('prints');

async function setup() {
  process.env.RUNNER_KEY = OWNER;
  delete process.env.RUNNER_KEY_NEXT;
  const b = memoryBackend();
  const publish = (id: string, extra: Record<string, unknown> = {}) =>
    call(b.ctx, sync.publishPrint, { key: OWNER, runnerId: 'm5', print: { id: `pg_${id}`, slug: `random_link_${id}_abcdef`, title: `Print ${id}`, kind: 'page', version: 1, summary: '', html: '<p>hi</p>', updatedAt: '2026-12-05T20:00:00Z', ...extra } });
  const name = (id: string, value: string | null, key = OWNER) => call(b.ctx, sync.namePrint, { key, runnerId: 'm5', id: `pg_${id}`, name: value });
  const view = async (slug: string) => {
    const r = await call(b.ctx, prints.view, { slug });
    return r.state === 'ok' ? r.title : 'gone';
  };
  return { ...b, publish, name, view };
}

test('a short link opens the print beside its random one, and a new version keeps it', async () => {
  const s = await setup();
  await s.publish('cafes');
  assert.equal(await s.view('cafebyaura'), 'gone');
  await s.name('cafes', 'cafebyaura');
  assert.equal(await s.view('cafebyaura'), 'Print cafes');
  assert.equal(await s.view('random_link_cafes_abcdef'), 'Print cafes');
  await s.publish('cafes', { version: 2, title: 'Cafes v2' });
  assert.equal(await s.view('cafebyaura'), 'Cafes v2');
  // Renamed: the old name stops working.
  await s.name('cafes', 'best-cafes-sf');
  assert.equal(await s.view('cafebyaura'), 'gone');
  assert.equal(await s.view('best-cafes-sf'), 'Cafes v2');
});

test('null takes the short link off, and unpublishing drops it', async () => {
  const s = await setup();
  await s.publish('cafes');
  await s.name('cafes', 'cafebyaura');
  await s.name('cafes', null);
  assert.equal(await s.view('cafebyaura'), 'gone');
  assert.equal(await s.view('random_link_cafes_abcdef'), 'Print cafes');
  await s.name('cafes', 'cafebyaura');
  await call(s.ctx, sync.unpublishPrint, { key: OWNER, runnerId: 'm5', id: 'pg_cafes' });
  assert.equal(await s.view('cafebyaura'), 'gone');
  await s.publish('cafes');
  assert.equal(await s.view('cafebyaura'), 'gone');
});

test('a name is one print\'s, never another print\'s random link, and well formed', async () => {
  const s = await setup();
  await s.publish('a');
  await s.publish('b');
  await s.name('a', 'cafebyaura');
  await assert.rejects(s.name('b', 'cafebyaura'), /taken/);
  // The same name again on its own print is fine.
  await s.name('a', 'cafebyaura');
  await s.publish('c', { slug: 'lowercase-random-link-x' });
  await assert.rejects(s.name('a', 'lowercase-random-link-x'), /taken/);
  for (const bad of ['ab', 'Cafe', 'cafe_aura', '-cafe', 'cafe-', 'café', 'a'.repeat(41), '']) {
    await assert.rejects(s.name('b', bad), /short link/, bad);
  }
  await assert.rejects(s.name('nope', 'fine-name'), /publish the print first/);
});

test('only the print\'s own runner names it', async () => {
  const s = await setup();
  await s.publish('cafes');
  assert.equal(await outcome(s.name('cafes', 'cafebyaura', 'wrong-key')), 'auth');
  assert.equal(await s.view('cafebyaura'), 'gone');
});

test('the phone list says which runner made each print, when two share an id', async () => {
  const s = await setup();
  const token = 'phone-token';
  const now = Date.now();
  await s.ctx.db.insert('tokens', { hash: createHash('sha256').update(token).digest('hex'), name: 'phone', kind: 'phone', expiresAt: now + 60_000, createdAt: now });
  await s.publish('plan');
  await call(s.ctx, sync.publishPrint, { key: OWNER, runnerId: 'book', print: { id: 'pg_plan', slug: 'random_link_other_abcdef', title: 'Plan', kind: 'doc', version: 1, summary: '', html: '<p>hi</p>', updatedAt: '2026-12-06T20:00:00Z' } });
  const rows = (await call(s.ctx, prints.list, { token })) as { runnerId: string; id: string }[];
  assert.deepEqual(rows.map((r) => [r.runnerId, r.id]), [['book', 'pg_plan'], ['m5', 'pg_plan']]);
  assert.equal(Object.hasOwn(rows[0]!, 'html'), false);
});
