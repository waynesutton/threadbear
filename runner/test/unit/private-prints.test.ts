// A print's private link, /a/<name> (API 215): the real /a/ routes in
// convex/http.ts against an in-memory database, and the runner's side in
// pages.ts. Signed out, a name that's there must look like one that isn't.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { call, load, memoryBackend, outcome } from '../helpers/convex-memory.ts';
import { Pages, followPrivateLinks, linkPrivately, unlinkPrivately, type PagePublisher } from '../../src/pages.ts';
import { remoteCardShowsAll } from '../../src/tools.ts';
import { inputSummary } from '../../src/sync.ts';
import { isPrivatePrintName } from '../../src/print-name.ts';

const OWNER = 'owner-key';
const TOKEN = 'browser-token';
const SITE = 'https://site.example';
const sync = load('sync');
const { sha256 } = load('lib') as { sha256: (s: string) => Promise<string> };

async function setup() {
  process.env.RUNNER_KEY = OWNER;
  delete process.env.RUNNER_KEY_NEXT;
  process.env.CONVEX_SITE_URL = SITE;
  const b = memoryBackend();
  const now = Date.now();
  await b.ctx.db.insert('tokens', { hash: await sha256(TOKEN), name: 'browser', kind: 'browser', expiresAt: now + 60 * 60_000, createdAt: now });
  const run = (fn: unknown, args: Record<string, unknown>) => {
    const parts = String(fn).split('.');
    return call(b.ctx, load(parts.at(-2)!)[parts.at(-1)!], args);
  };
  type Route = { path?: string; pathPrefix?: string; method: string; handler(ctx: unknown, req: Request): Promise<Response> };
  const routes = load('http').__default.routes as Route[];
  const fetchPath = (method: string, at: string, init: { headers?: Record<string, string>; body?: string } = {}) => {
    const { pathname } = new URL(SITE + at);
    const route = routes.find((r) => r.method === method && r.path === pathname) ?? routes.find((r) => r.method === method && r.pathPrefix && pathname.startsWith(r.pathPrefix));
    return route!.handler({ runQuery: run, runMutation: run }, new Request(SITE + at, { method, ...init }));
  };
  const put = (id: string, name: string, extra: Record<string, unknown> = {}, key = OWNER) =>
    call(b.ctx, sync.setPrivatePrint, { key, runnerId: 'm5', print: { id: `pg_${id}`, name, title: `Secret ${id}`, version: 1, html: '<p>first words</p>', updatedAt: '2026-12-23T10:00:00Z', ...extra } });
  const drop = (id: string) => call(b.ctx, sync.dropPrivatePrint, { key: OWNER, runnerId: 'm5', id: `pg_${id}` });
  const signIn = (slug: string, token = TOKEN) => fetchPath('POST', '/a/auth', { headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }) });
  // What a signed-in browser does: trades its token for a ticket, then loads.
  const open = async (slug: string) => {
    const auth = await signIn(slug);
    if (auth.status !== 204) return { status: auth.status, text: '' };
    const page = await fetchPath('GET', `/a/${slug}`, { headers: { cookie: auth.headers.get('set-cookie')!.split(';')[0]! } });
    return { status: page.status, text: shown(await page.text()) };
  };
  return { ...b, fetchPath, put, drop, signIn, open };
}

// The viewer carries the page in base64 parts; its text with those decoded.
const shown = (html: string) => html + [...html.matchAll(/parts\.push\("([^"]+)"\)/g)].map((m) => Buffer.from(m[1]!, 'base64').toString('utf8')).join('');
// Everything a visitor could compare between two names, less what's random or the name itself.
const seen = async (r: Response, name: string) => ({ status: r.status, headers: [...r.headers].map(([k, v]) => [k, v.replace(/nonce-[^']+/g, 'nonce').replaceAll(name, 'NAME')]), text: (await r.text()).replace(/nonce="[^"]+"/g, 'nonce').replaceAll(name, 'NAME') });

test('signed out, a private link gives nothing away: page, preview, data, access request and sign-in', async () => {
  const s = await setup();
  await s.put('plan', 'weekly-plan');
  const forged = { headers: { cookie: `tb_a=${'a'.repeat(48)}` } };
  const json = { headers: { 'Content-Type': 'application/json' }, body: '{"op":"tables"}' };
  const tries: [string, string, { headers?: Record<string, string>; body?: string }?][] = [
    ['GET', ''], ['GET', '', forged], ['GET', '?owner=1'], ['GET', '/card?v=0'], ['GET', '/card.png?v=0'], ['GET', '/access-status'], ['GET', '/data'],
    ['POST', '/data', json], ['POST', '/access-request', json],
  ];
  for (const [method, suffix, init] of tries) {
    const there = await seen(await s.fetchPath(method, `/a/weekly-plan${suffix}`, init), 'weekly-plan');
    const missing = await seen(await s.fetchPath(method, `/a/nothing-here${suffix}`, init), 'nothing-here');
    assert.deepEqual(there, missing, `${method} ${suffix}`);
    assert.doesNotMatch(JSON.stringify(there), /Secret|first words|og:|twitter:/, `${method} ${suffix}`);
    if (suffix.startsWith('/')) assert.equal(there.status, 404, suffix);
  }
  const gate = await (await s.fetchPath('GET', '/a/weekly-plan')).text();
  assert.match(gate, /const ownerOnly = true;/);
  assert.equal((await s.signIn('weekly-plan', 'wrong')).status, 401);
  assert.equal((await s.signIn('nothing-here', 'wrong')).status, 401);
  // Nor by the names published prints and hosted pages are read by.
  assert.deepEqual(await call(s.ctx, load('prints').view, { slug: 'weekly-plan' }), { state: 'gone' });
  assert.equal(await call(s.ctx, load('prints').preview, { slug: 'weekly-plan' }), null);
  assert.equal(await call(s.ctx, load('prints').ogImageFile, { slug: 'weekly-plan' }), null);
  assert.deepEqual(await call(s.ctx, load('prints').list, { token: TOKEN }), []);
  assert.deepEqual(await call(s.ctx, sync.artifactsList, { key: OWNER }), []);
  assert.equal(s.rows('artifactAccessRequests').length, 0);
});

test('the owner gets the newest version after an update, with a ticket good for one load of one name', async () => {
  const s = await setup();
  await s.put('plan', 'weekly-plan');
  await s.put('other', 'other-plan', { html: '<p>other words</p>' });
  const first = await s.open('weekly-plan');
  assert.match(first.text, /Secret plan/);
  assert.match(first.text, /first words/);
  await s.put('plan', 'weekly-plan', { version: 2, title: 'Plan two', html: '<p>second words</p>', updatedAt: '2026-12-23T11:00:00Z' });
  const second = await s.open('weekly-plan');
  assert.match(second.text, /Plan two/);
  assert.match(second.text, /second words/);
  assert.doesNotMatch(second.text, /first words/);

  const ticket = async (name: string) => ({ headers: { cookie: (await s.signIn(name)).headers.get('set-cookie')!.split(';')[0]! } });
  const once = await ticket('weekly-plan');
  assert.match(shown(await (await s.fetchPath('GET', '/a/weekly-plan', once)).text()), /second words/);
  assert.doesNotMatch(shown(await (await s.fetchPath('GET', '/a/weekly-plan', once)).text()), /second words/);
  assert.doesNotMatch(shown(await (await s.fetchPath('GET', '/a/other-plan', await ticket('weekly-plan'))).text()), /other words/);

  // A revoked sign-in opens nothing, even in its ticket's 30 seconds.
  const held = await ticket('weekly-plan');
  await s.ctx.db.patch(s.rows('tokens')[0]!._id, { revokedAt: Date.now() });
  assert.doesNotMatch(shown(await (await s.fetchPath('GET', '/a/weekly-plan', held)).text()), /second words/);
  assert.equal((await s.open('weekly-plan')).status, 401);
});

test('another name moves the link, and taking it off ends it', async () => {
  const s = await setup();
  await s.put('plan', 'weekly-plan');
  await s.put('plan', 'the-plan');
  assert.equal((await s.open('weekly-plan')).status, 404);
  assert.match((await s.open('the-plan')).text, /first words/);
  await s.drop('plan');
  assert.equal((await s.open('the-plan')).status, 404);
  assert.equal(s.rows('privatePrints').length, 0);
});

test('bad, reserved and taken names, scripts and other keys are refused', async () => {
  const s = await setup();
  const bad = ['auth', 'data', 'card', 'access-request', 'access-status', 'ab', 'Plan', '-plan', 'plan-', 'a_b', 'a/b', 'plan.png', 'a'.repeat(41), 'ab12'.repeat(8), ''];
  for (const name of bad) {
    assert.equal(isPrivatePrintName(name), false, name);
    await assert.rejects(s.put('plan', name), /private link is 3 to 40/, name);
  }
  await s.put('plan', 'weekly-plan');
  await assert.rejects(s.put('other', 'weekly-plan'), /taken/);
  await assert.rejects(s.put('other', 'other-plan', { html: '<script>1</script>' }), /script/);
  assert.equal(await outcome(s.put('other', 'other-plan', {}, 'wrong-key')), 'auth');
  assert.equal(load('runnerAccess').ACCESS.setPrivatePrint, 'owner');
  assert.equal(load('runnerAccess').ACCESS.dropPrivatePrint, 'owner');
  assert.equal(s.rows('privatePrints').length, 1);
});

test('hosted pages and published prints keep their own links beside a private one of the same name', async () => {
  const s = await setup();
  await s.put('plan', 'weekly-plan');
  const url = new URL(await call(s.ctx, load('artifacts').publish, { title: 'Hosted', html: '<p>hosted words</p>' })).pathname;
  assert.match(shown(await (await s.fetchPath('GET', url)).text()), /hosted words/);
  const hidden = await call(s.ctx, load('artifacts').publish, { title: 'Hidden', html: '<p>hidden words</p>', visibility: 'private' });
  const slug = new URL(hidden).pathname.slice('/a/'.length);
  const gate = await (await s.fetchPath('GET', `/a/${slug}`)).text();
  assert.match(gate, /const ownerOnly = false;/);
  assert.match((await s.open(slug)).text, /hidden words/);
  assert.equal((await s.fetchPath('GET', '/a/ab')).status, 404);
  await call(s.ctx, sync.publishPrint, { key: OWNER, runnerId: 'm5', print: { id: 'pg_open', slug: 'random_link_open_abcdef', title: 'Open', kind: 'page', version: 1, summary: '', html: '<p>open words</p>', updatedAt: '2026-12-23T10:00:00Z' } });
  await call(s.ctx, sync.namePrint, { key: OWNER, runnerId: 'm5', id: 'pg_open', name: 'weekly-plan' });
  assert.equal((await call(s.ctx, load('prints').view, { slug: 'weekly-plan' })).title, 'Open');
  assert.match((await s.open('weekly-plan')).text, /first words/);
});

test('the runner sends each new version, tries again what failed, and takes a deleted print down', async () => {
  let clock = Date.parse('2026-12-23T10:00:00Z');
  const store = new Pages(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-private-')), () => clock);
  const sent: { name: string; version: number; title: string; html: string }[] = [];
  const down: string[] = [];
  let offline = false;
  const net = () => { if (offline) throw new Error('offline'); };
  const pub: PagePublisher = {
    problem: () => undefined,
    site: () => SITE,
    publish: async () => assert.fail('a private link never publishes'),
    unpublish: async () => {},
    setPrivate: async (p) => { net(); sent.push(p); },
    dropPrivate: async (id) => { net(); down.push(id); },
  };
  const p = store.create({ title: 'Plan', summary: '', ownerThread: 't', html: '<p>one</p>', projects: [] });
  await assert.rejects(linkPrivately(store, pub, p.id, 'auth'), /private link is 3 to 40/);
  const linked = await linkPrivately(store, pub, p.id, 'weekly-plan');
  assert.equal(linked.privateLink!.name, 'weekly-plan');
  assert.equal(linked.published, undefined);
  await followPrivateLinks(store, pub);
  assert.equal(sent.length, 1, 'nothing to send when the newest is up');

  clock += 1000;
  store.update(p.id, { html: '<p>two</p>' });
  offline = true;
  assert.equal((await followPrivateLinks(store, pub)).length, 1);
  offline = false;
  assert.deepEqual(await followPrivateLinks(store, pub), []);
  assert.deepEqual([sent[1]!.name, sent[1]!.version, sent[1]!.html], ['weekly-plan', 2, '<p>two</p>']);

  store.delete(p.id);
  offline = true;
  await followPrivateLinks(store, pub);
  offline = false;
  // Kept on the record, so a restart in between still takes it down.
  await followPrivateLinks(new Pages(path.dirname(store.dir), () => clock), pub);
  assert.deepEqual(down, [p.id]);

  const live = store.create({ title: 'Live', summary: '', ownerThread: 't', html: '<script>1</script>', live: true, projects: [] });
  await assert.rejects(linkPrivately(store, pub, live.id, 'live-one'), /scripts/);
  const other = store.create({ title: 'Other', summary: '', ownerThread: 't', html: '<p>o</p>', projects: [] });
  await linkPrivately(store, pub, other.id, 'other-plan');
  assert.equal((await unlinkPrivately(store, pub, other.id)).privateLink, undefined);
});

test('name_print_link with private: true asks first, never publishes, and says where the link is', async () => {
  const { buildThreadbearTools } = await import('../../src/threadbear-mcp.ts');
  const store = new Pages(fs.mkdtempSync(path.join(os.tmpdir(), 'tb-private-tool-')));
  const sent: string[] = [];
  const cards: string[] = [];
  let answer: 'allow' | 'deny' = 'deny';
  const pub: PagePublisher = {
    problem: () => undefined,
    site: () => SITE,
    publish: async () => assert.fail('a private link never publishes'),
    unpublish: async () => {},
    name: async () => assert.fail('not a public name'),
    setPrivate: async (p) => void sent.push(p.name),
    dropPrivate: async () => {},
  };
  const thread = { id: 'th1', title: 'Work', cwd: '/tmp', projects: [] };
  const control = {
    list: async () => [thread],
    get: async () => ({ ...thread, permissionMode: 'full' }),
    requestAgentApproval: async (_id: string, req: unknown) => { cards.push(JSON.stringify(req)); return { decision: answer }; },
  } as never;
  const tools = buildThreadbearTools(control, 'th1', Date.now, undefined, undefined, undefined, { pages: () => store, printPublisher: () => pub }) as unknown as { name: string; handler(args: unknown, extra: unknown): Promise<{ content: { text: string }[]; isError?: boolean }> }[];
  const use = async (tool: string, args: unknown) => {
    const r = await tools.find((t) => t.name === tool)!.handler(args, {});
    return { text: r.content[0]!.text, err: r.isError === true };
  };
  const p = store.create({ title: 'Plan', summary: '', ownerThread: 't', html: '<p>one</p>', projects: [] });

  // Forgetting private: true on an unpublished print makes nothing public.
  assert.match((await use('name_print_link', { id: p.id, name: 'weekly-plan' })).text, /private: true/);
  assert.match((await use('name_print_link', { id: p.id, name: 'auth', private: true })).text, /private link is 3 to 40/);
  assert.equal(cards.length, 0);
  assert.equal((await use('name_print_link', { id: p.id, name: 'weekly-plan', private: true })).err, true);
  assert.match(cards[0]!, /site\.example\/a\/weekly-plan/);
  const card = JSON.parse(cards[0]!);
  assert.equal(remoteCardShowsAll(card.name, card.input, '/tmp', card.title), true);
  assert.equal(inputSummary(card.input), `Private: "Plan" (${p.id}) ${SITE}/a/weekly-plan`);
  assert.match(card.title, /future versions/);
  const long = store.create({ title: 'Long '.repeat(23).trim(), summary: '', ownerThread: 't', html: '<p>two</p>', projects: [] });
  await use('name_print_link', { id: long.id, name: 'another-plan', private: true });
  const longCard = JSON.parse(cards[1]!);
  assert.equal(remoteCardShowsAll(longCard.name, longCard.input, '/tmp', longCard.title), false);
  assert.deepEqual(sent, []);
  answer = 'allow';
  assert.match((await use('name_print_link', { id: p.id, name: 'weekly-plan', private: true })).text, /site\.example\/a\/weekly-plan/);
  assert.deepEqual(sent, ['weekly-plan']);
  assert.match((await use('list_prints', {})).text, /private link https:\/\/site\.example\/a\/weekly-plan/);
  assert.equal(store.find(p.id).published, undefined);
  assert.match((await use('name_print_link', { id: p.id, name: null, private: true })).text, /Took the private link off/);
});
