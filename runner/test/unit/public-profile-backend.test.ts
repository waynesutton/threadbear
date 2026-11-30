// The public profile page's backend (convex/profile.ts) against an
// in-memory database: only the owner key writes it, a page that isn't
// published is no one's but Mike's, and nothing outside the row's shape
// (a thread title, a folder) can be kept or read back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, load, memoryBackend, outcome } from '../helpers/convex-memory.ts';

const OWNER = 'owner-key';
const BRUCE_KEY = 'bruce-key';
const { sha256 } = load('lib') as { sha256: (s: string) => Promise<string> };
const profile = load('profile');
const sync = load('sync');
const tokens = load('tokens');

const base = { published: true, name: 'Wayne Sutton', bio: 'Builds with agents', links: [{ title: 'GitHub', url: 'https://github.com/waynesutton' }], order: ['numbers', 'activity'] };

async function setup() {
  process.env.RUNNER_KEY = OWNER;
  delete process.env.RUNNER_KEY_NEXT;
  const b = memoryBackend();
  await b.ctx.db.insert('runnerKeys', { runnerId: 'bruce', keyHash: await sha256(BRUCE_KEY), name: 'bruce', createdAt: 1 });
  const publish = (p: Record<string, unknown> | undefined, key = OWNER) => call(b.ctx, profile.publish, { key, ...(p ? { profile: p } : {}) });
  const view = (token?: string) => call(b.ctx, profile.view, { ...(token ? { token } : {}) });
  return { b, publish, view };
}

test('the owner publishes the one page and anyone reads it', async () => {
  const s = await setup();
  assert.equal(await s.view(), null);
  await s.publish({ ...base, numbers: [{ key: 'threads', label: 'Threads this year', value: '12' }], activity: { start: '2026-01-01', counts: [0, 2, 1] } });
  const page = await s.view();
  assert.equal(page.name, 'Wayne Sutton');
  assert.equal(page.preview, false);
  assert.deepEqual(page.activity.counts, [0, 2, 1]);
  assert.equal(page.links[0].url, 'https://github.com/waynesutton');
  // A link from when the page was /@<handle> still opens it.
  assert.equal((await call(s.b.ctx, profile.view, { handle: 'whoever' })).name, 'Wayne Sutton');
  await s.publish({ ...base, handle: 'wayne', name: 'Again' });
  assert.equal(s.b.rows('profile').length, 1);
  assert.ok(!('handle' in s.b.rows('profile')[0]), 'an old runner\'s handle is not kept');
});

test('a runner key can neither write the page nor get an upload address for it', async () => {
  const s = await setup();
  assert.equal(await outcome(s.publish(base, BRUCE_KEY)), 'forbidden');
  assert.equal(await outcome(call(s.b.ctx, profile.uploadUrl, { key: BRUCE_KEY })), 'forbidden');
  assert.equal(await outcome(s.publish(base, 'not-a-key')), 'auth');
  assert.equal(s.b.rows('profile').length, 0);
});

test('a page that is not published is gone to strangers and a preview for Mike', async () => {
  const s = await setup();
  await s.publish({ ...base, published: false });
  assert.equal(await s.view(), null);
  assert.equal(await s.view('made-up-token'), null);
  // A phone's token comes only from a pairing code it claims (API 80).
  const { code } = await call(s.b.ctx, sync.issuePairingCode, { key: OWNER, name: 'browser' });
  const { token } = await call(s.b.ctx, tokens.claim, { code });
  const page = await s.view(token);
  assert.equal(page.preview, true);
  assert.equal(await call(s.b.ctx, profile.card, {}), null);
});

test('fields outside the shape are dropped, strings are cut and lists capped', async () => {
  const s = await setup();
  await s.publish({ ...base, name: 'x'.repeat(500), order: ['numbers', 'threadTitles', 'numbers'], projects: Array.from({ length: 30 }, (_, i) => ({ title: `P${i}`, threads: 3 })) });
  const [row] = s.b.rows('profile');
  assert.equal(row.name.length, 60);
  assert.deepEqual(row.order, ['numbers']);
  assert.equal(row.projects.length, 12);
  assert.ok(!('threadTitles' in row));
});

test('bad links, GitHub names and activity are refused', async () => {
  const s = await setup();
  assert.equal(await outcome(s.publish({ ...base, links: [{ title: 'x', url: 'javascript:alert(1)' }] })), 'badProfile');
  assert.equal(await outcome(s.publish({ ...base, links: Array.from({ length: 5 }, () => ({ title: 'x', url: 'https://a.example' })) })), 'badProfile');
  assert.equal(await outcome(s.publish({ ...base, github: 'not a name' })), 'badProfile');
  assert.equal(await outcome(s.publish({ ...base, activity: { start: 'yesterday', counts: [] } })), 'badProfile');
});

test('a replaced picture is deleted, and unpublishing for good takes the row and its pictures', async () => {
  const s = await setup();
  const one = s.b.file('_storage:one');
  const two = s.b.file('_storage:two');
  const bg = s.b.file('_storage:bg');
  await s.publish({ ...base, pictureId: one, backgroundId: bg, backgroundDim: 4 });
  assert.equal((await s.view()).picture, 'https://files.example/_storage:one');
  assert.equal(s.b.rows('profile')[0].backgroundDim, 0.95);
  await s.publish({ ...base, pictureId: two, backgroundId: bg });
  assert.deepEqual(s.b.deleted, ['_storage:one']);
  await s.publish(undefined);
  assert.equal(s.b.rows('profile').length, 0);
  assert.deepEqual(s.b.deleted.sort(), ['_storage:bg', '_storage:one', '_storage:two']);
  assert.equal(await outcome(s.publish({ ...base, pictureId: '_storage:never' })), 'badProfile');
});

test('the link preview card has the name, bio and picture of a published page', async () => {
  const s = await setup();
  const pic = s.b.file('_storage:pic');
  await s.publish({ ...base, pictureId: pic });
  assert.deepEqual(await call(s.b.ctx, profile.card, {}), { title: 'Wayne Sutton', description: 'Builds with agents', image: 'https://files.example/_storage:pic' });
});

test('the front page shows it only when published with home on', async () => {
  const s = await setup();
  await s.publish({ ...base, home: true });
  assert.equal((await s.view()).home, true);
  assert.equal((await call(s.b.ctx, profile.card, { home: true })).title, 'Wayne Sutton');
  await s.publish({ ...base, home: false });
  assert.equal((await s.view()).home, false);
  assert.equal(await call(s.b.ctx, profile.card, { home: true }), null);
  assert.ok(await call(s.b.ctx, profile.card, {}), '/profile still unfurls');
  await s.publish({ ...base, published: false, home: true });
  assert.equal(s.b.rows('profile')[0].home, false, 'home needs it published');
});

test('the signed-in owner saves the contribution badge snapshot and publish keeps it', async () => {
  const s = await setup();
  const sample = {
    author: 'waynesutton',
    prs: 52,
    issues: 23,
    landed: 20,
    contributions: 75,
    rate: 43,
    merged: 14,
    ported: 6,
    swiftRetired: 13,
    passedOn: 13,
    withdrawn: 4,
    open: 2,
    activeDays: 21,
    busiestDay: 9,
    from: '2026-11-06',
    to: '2026-11-29',
    gridStart: '2026-10-25',
    gridCounts: Array.from({ length: 42 }, (_, i) => (i === 12 ? 9 : 0)),
  };
  await s.publish(base);
  const visitorBefore = await s.view();
  assert.equal(visitorBefore.owner, false);
  assert.equal(visitorBefore.contributions, undefined);

  // Bad or missing token is refused.
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token: 'bad-token', contributions: sample })), 'auth');

  // Owner browser token succeeds.
  const { code } = await call(s.b.ctx, sync.issuePairingCode, { key: OWNER, name: 'browser' });
  const { token } = await call(s.b.ctx, tokens.claim, { code });
  await call(s.b.ctx, profile.saveContributions, { token, contributions: sample });

  const ownerView = await s.view(token);
  assert.equal(ownerView.owner, true);
  assert.equal(ownerView.contributions.rate, 43);
  assert.equal(ownerView.contributions.author, 'waynesutton');
  assert.equal(typeof ownerView.contributions.updatedAt, 'number');

  const visitorAfter = await s.view();
  assert.equal(visitorAfter.owner, false);
  assert.equal(visitorAfter.contributions.landed, 20);

  // Hourly runner publish replaces profile fields without wiping the saved badge.
  await s.publish({ ...base, name: 'Wayne Updated' });
  const afterRepublish = await s.view();
  assert.equal(afterRepublish.name, 'Wayne Updated');
  assert.equal(afterRepublish.contributions.contributions, 75);

  // Bad snapshot payloads are refused.
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: { ...sample, author: 'not valid' } })), 'badProfile');
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: { ...sample, rate: 101 } })), 'badProfile');
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: { ...sample, merged: 99 } })), 'badProfile');
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: { ...sample, from: '2026-12-01', to: '2026-11-01' } })), 'badProfile');
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: { ...sample, gridCounts: [1, 2, 3] } })), 'badProfile');

  // Taking the page down removes the row and its saved snapshot.
  await s.publish(undefined);
  assert.equal(await outcome(call(s.b.ctx, profile.saveContributions, { token, contributions: sample })), 'badProfile');
});
