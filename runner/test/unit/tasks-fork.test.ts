// fork: tasks. One Tasks on Mike's store (prds/tasks-merge.md): the copy of
// the old Tasks, Linear, reminders and the website's edits, against the real
// Convex functions in memory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { call, load, memoryBackend, outcome } from '../helpers/convex-memory.ts';
import { tmpDir } from '../helpers/tmp.ts';
import { FakeClock } from '../../src/clock.ts';
import { nullLogger } from '../../src/log.ts';
import { ProjectTaskStore } from '../../src/project-tasks-store.ts';
import { TaskReminders } from '../../src/task-reminders.ts';
import { TasksFork } from '../../src/tasks-fork.ts';
import { dueParts, fitTitle, pieces, type TaskExtras } from '../../src/tasks-fork-linear.ts';

const modules: Record<string, Record<string, unknown>> = { taskExtras: load('taskExtras'), tasksWeb: load('tasksWeb'), sync: load('sync') };
const { sha256 } = load('lib');

async function setup() {
  process.env.RUNNER_KEY = 'task-owner';
  delete process.env.RUNNER_KEY_NEXT;
  const b = memoryBackend();
  await b.ctx.db.insert('tokens', { hash: await sha256('phone'), name: 'browser', expiresAt: Date.now() + 60_000 });
  const post = async (_kind: string, name: string, args: Record<string, unknown>) => {
    const [file, fn] = name.split(':') as [string, string];
    return call(b.ctx, modules[file]![fn] as never, args);
  };
  const clock = new FakeClock();
  const home = tmpDir();
  const store = new ProjectTaskStore({ home, clock, log: nullLogger, on: () => true, workspace: () => true, yoursOnTop: () => true, publish: () => {}, source: () => undefined, projectExists: (id) => id === 'p1' || id === 'p2' });
  let changed = 0;
  const deps = { home, store, projectExists: (id: string) => id === 'p1' || id === 'p2', source: () => ({ key: 'task-owner', apiVersion: 193, post }) as never, runnerId: () => 'mac', changed: () => changed++ };
  const fork = new TasksFork(deps);
  const m = fork.methods() as Record<string, (p: Record<string, unknown>) => Promise<unknown>>;
  return { ...b, post, store, fork, deps, m, clock, home };
}

test('long text splits into pieces that join back to the same text', () => {
  const text = `${'word '.repeat(700)}\n${'x'.repeat(2500)}\u{1F600}`.repeat(2);
  const parts = pieces(text);
  assert.equal(parts.join(''), text);
  assert.ok(parts.every((p) => p.length <= 2000));
  assert.equal(pieces(`${'a'.repeat(1999)}\u{1F600}b`)[0], 'a'.repeat(1999), 'an emoji is never cut in half');
  assert.deepEqual(pieces(''), []);
  assert.deepEqual(fitTitle('Short.'), { title: 'Short', cut: false });
  assert.equal(fitTitle('y'.repeat(90)).title.length, 80);
  assert.deepEqual(dueParts('2026-12-04T15:00'), { dueDate: '2026-12-04', dueTime: '15:00' });
  assert.deepEqual(dueParts('2026-12-04'), { dueDate: '2026-12-04' });
});

test('a task you add goes on top, and a card drops between two projects', async () => {
  const b = await setup();
  const first = b.store.create({ projectId: 'p1', title: 'First', by: 'you' });
  const second = b.store.create({ projectId: 'p2', title: 'Second', by: 'you' });
  const agents = b.store.create({ projectId: 'unfiled', title: 'From an agent', by: 'agent' });
  assert.ok(second.order < first.order && agents.order > first.order);
  b.store.update(agents.id, { beforeId: first.id });
  assert.deepEqual(b.store.list().map((t) => t.title), ['Second', 'From an agent', 'First']);
});

const snap = { issueId: 'iss-1', identifier: 'MKT-1', url: 'https://linear.app/x/issue/MKT-1/a', title: 'Ship', priority: 2, dueDate: null as string | null, status: 'Todo', statusType: 'unstarted', updatedAt: '2026-12-16T01:00:00Z' };

test('Linear sends once, syncs only what changed there, and copies a comment once', async () => {
  const b = await setup();
  const t = b.store.create({ projectId: 'p1', title: 'Ship', by: 'you' });
  const { linear, tasks } = b.fork.linear();
  const claim = { id: t.id, requestId: 'request-1', teamId: 'T', teamName: 'Team', sync: true };
  await linear('claim', claim);
  await assert.rejects(linear('claim', { ...claim, requestId: 'request-2' }), /already being sent/);
  await linear('settle', { id: t.id, requestId: 'request-2', issue: snap });
  assert.equal((await b.fork.extras())[0]!.linear!.state, 'creating', 'another claim cannot settle this one');
  await linear('settle', { id: t.id, requestId: 'request-1', issue: snap });
  assert.deepEqual(b.store.get(t.id)!.links, [{ title: 'MKT-1 in Linear', url: snap.url }]);
  assert.deepEqual(await linear('linkedIssues', { issueIds: ['iss-1'] }), [{ issueId: 'iss-1', taskId: t.id, title: 'Ship' }]);
  assert.equal(((await tasks('get', { id: t.id })) as { linear: { identifier: string } }).linear.identifier, 'MKT-1');

  b.store.update(t.id, { title: 'My own words', due: '2026-12-18T10:00' });
  const comments = [{ id: 'c1', body: 'Hello', author: 'Ana', createdAt: '2026-12-16T01:00:00Z' }];
  await linear('apply', { id: t.id, issue: { ...snap, status: 'In Progress', statusType: 'started', dueDate: '2026-12-22', updatedAt: '2026-12-16T02:00:00Z' }, comments });
  const now = b.store.get(t.id)!;
  assert.deepEqual([now.title, now.state, now.list, now.due], ['My own words', 'doing', 'Shaping', '2026-12-22T10:00']);
  await linear('apply', { id: t.id, issue: { ...snap, updatedAt: '2026-12-16T02:00:00Z' }, comments });
  const said = (await b.store.activity({ taskId: t.id })).items.filter((x) => x.kind === 'comment');
  assert.deepEqual(said.map((x) => x.body), ['From Linear, Ana: Hello']);

  assert.equal(((await linear('synced')) as unknown[]).length, 1);
  assert.equal(((await linear('claimSweep')) as { since: number | null }).since, null);
  assert.equal(await linear('claimSweep'), null);
  await linear('missing', { id: t.id, issueId: 'iss-1' });
  assert.equal(((await linear('synced')) as unknown[]).length, 0);
  await linear('unlink', { id: t.id });
  assert.equal((await b.fork.extras())[0]!.linear, undefined);
  assert.equal(b.store.get(t.id)!.links, undefined);
});

test('issues from Linear become tasks, sub-issues under their parent, and never twice', async () => {
  const b = await setup();
  const { linear } = b.fork.linear();
  const item = (s: object, more: object = {}) => ({ issue: { ...snap, ...s }, description: 'Why', teamId: 'T', teamName: 'Team', comments: [], ...more });
  const issues = [item({ statusType: 'backlog' }), item({ issueId: 'iss-2', identifier: 'MKT-2', url: 'https://linear.app/x/issue/MKT-2/b', title: 'z'.repeat(120), statusType: 'completed' }, { parentIssueId: 'iss-1' })];
  assert.deepEqual(await linear('importIssues', { issues, project: { runnerId: 'mac', id: 'p1' }, sync: true }), { created: ['MKT-1', 'MKT-2'], skipped: [] });
  const [parent, child] = b.store.list({ all: true }).sort((x, y) => x.number - y.number);
  assert.deepEqual([parent!.projectId, parent!.list, parent!.priority], ['p1', 'Backlog', 'high']);
  assert.deepEqual([child!.parentId, child!.state, child!.details], [parent!.id, 'done', `${'z'.repeat(120)}\n\nWhy`]);
  assert.deepEqual(await linear('importIssues', { issues, project: null, sync: true }), { created: [], skipped: ['MKT-1', 'MKT-2'] });
});

test('a due time on a project task reminds once', async () => {
  const b = await setup();
  const two = (n: number) => String(n).padStart(2, '0');
  const at = new Date(Date.now() - 60_000);
  const due = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}T${two(at.getHours())}:${two(at.getMinutes())}`;
  const t = b.store.create({ projectId: 'unfiled', title: 'Call Sam', due, by: 'you' });
  b.store.create({ projectId: 'unfiled', title: 'No time', due: due.slice(0, 10), by: 'you' });
  const told: string[] = [];
  const make = () => new TaskReminders({ enabled: () => true, apiVersion: () => 193, call: b.fork.reminderCall, notify: (p) => told.push(p.id), send: () => {} });
  await make().tick();
  await make().tick();
  assert.deepEqual(told, [t.id]);
});

test('the website edits a task from the rev it showed, within the same limits', async () => {
  const b = await setup();
  await b.ctx.db.insert('taskWorkspaces', { runnerId: 'mac' } as never);
  const task = { id: 't_abcdef1234', number: 1, projectId: 'unfiled', projectIds: [], type: 'task', title: 'One', state: 'todo', threadIds: [], order: 1, by: 'you', rev: 1, createdAt: '2026-12-16T00:00:00.000Z', updatedAt: '2026-12-16T00:00:00.000Z' };
  await b.post('', 'sync:putProjectTasks', { key: 'task-owner', runnerId: 'mac', tasks: [{ task }] });
  const edit = (args: Record<string, unknown>) => b.post('', 'tasksWeb:update', { token: 'phone', runnerId: 'mac', taskId: task.id, ...args });
  assert.deepEqual(await edit({ rev: 1, state: 'done', list: null, title: 'Two.', due: '2026-12-20', order: -3 }), { rev: 2 });
  const row = (await b.post('', 'sync:projectTasks', { key: 'task-owner', runnerId: 'mac' }))[0];
  assert.deepEqual([row.title, row.state, row.due, row.order], ['Two', 'done', '2026-12-20', -3]);
  assert.ok(row.closedAt);
  assert.equal(await edit({ rev: 1, title: 'Late' }), null, 'changed elsewhere since');
  assert.deepEqual(await edit({ rev: 2, state: 'doing', list: 'Shaping', due: null }), { rev: 3 });
  const open = (await b.post('', 'sync:projectTasks', { key: 'task-owner', runnerId: 'mac' }))[0];
  assert.deepEqual([open.closedAt, open.due, open.list], [undefined, undefined, 'Shaping']);
  assert.equal(await outcome(edit({ rev: 3, title: 'x'.repeat(81) })), 'badArgs');
  assert.equal(await outcome(b.post('', 'tasksWeb:update', { token: 'nobody', runnerId: 'mac', taskId: task.id, rev: 3, title: 'Hi' })), 'auth');
});

test('photos are checked, kept on the task, and only a browser signed in can reach them', async () => {
  const b = await setup();
  const t = b.store.create({ projectId: 'unfiled', title: 'Pic', by: 'you' });
  assert.equal(await outcome(b.post('', 'taskExtras:uploadUrl', { auth: { token: 'nobody' } })), 'auth');
  assert.equal(await outcome(b.post('', 'taskExtras:setLinear', { auth: { key: 'wrong' }, runnerId: 'mac', taskId: t.id, linear: null })), 'auth');
  await assert.rejects(b.m['tasks.photoAdd']!({ taskId: t.id, base64: Buffer.from('not a picture').toString('base64') }), /PNG, JPEG/);
  await assert.rejects(b.m['tasks.photoAdd']!({ taskId: 't_nothere00', base64: '' }), /no longer exists/);
  const none: TaskExtras[] = await b.fork.extras();
  assert.deepEqual(none, []);
});

test('board settings and Scheduled dueItems read and write on taskBoard', async () => {
  const b = await setup();
  await b.m['tasks.setSettings']!({ reminders: { mac: true, channel: 'none', to: '', lead: 15 }, linear: { syncEvery: '6h', defaults: [] } });
  const settings = (await b.m['tasks.settings']!({})) as { reminders?: { lead: number }; linear?: { syncEvery: string } };
  assert.equal(settings.reminders?.lead, 15);
  assert.equal(settings.linear?.syncEvery, '6h');

  b.store.create({ projectId: 'p1', title: 'Call Sam', due: '2026-12-20T09:30', by: 'you' });
  b.store.create({ projectId: 'unfiled', title: 'Loose', by: 'you' });
  const { items } = b.fork.dueItems();
  assert.equal(items.find((i) => i.title === 'Loose')!.project, null);
  assert.deepEqual(items.find((i) => i.dueDate)!.project, { runnerId: 'mac', id: 'p1' });
});

test('a failed Linear sweep keeps the time the next one asks from', async () => {
  const b = await setup();
  const { linear } = b.fork.linear();
  const file = path.join(b.home, 'task-linear-sweep.json');
  const old = Date.now() - 24 * 3600_000;
  // One from before `done` was kept may have failed, so everything is read again.
  fs.writeFileSync(file, JSON.stringify({ at: old }));
  const first = (await linear('claimSweep', {})) as { since: number | null; at: number };
  assert.equal(first.since, null);
  assert.equal(await linear('claimSweep', {}), null, 'not before the next interval');
  await linear('sweepDone', { at: first.at });
  const at = (done: number) => fs.writeFileSync(file, JSON.stringify({ at: old, done }));
  at(first.at);
  assert.equal(((await linear('claimSweep', {})) as { since: number }).since, first.at);
  // That one never said it was done.
  at((JSON.parse(fs.readFileSync(file, 'utf8')) as { done: number }).done);
  assert.equal(((await linear('claimSweep', {})) as { since: number }).since, first.at);
});
