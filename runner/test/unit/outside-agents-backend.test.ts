// Outside agents (Grok Bot) through /mcp: the backend's side (convex/mcp.ts,
// convex/mcpRpc.ts) against an in-memory database. Each attack in the plan's
// security table has a test here: a key used on phone:*, another key's
// threads, a read key writing, guessing keys, floods, revokes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { call, load, memoryBackend, outcome } from '../helpers/convex-memory.ts';

const OWNER = 'owner-key';
const { sha256 } = load('lib') as { sha256: (s: string) => Promise<string> };
const mcp = load('mcp');
const rpc = load('mcpRpc');
const phone = load('phone');
const sync = load('sync');
const tokens = load('tokens');

const NOW = Date.now();

async function setup() {
  process.env.RUNNER_KEY = OWNER;
  delete process.env.RUNNER_KEY_NEXT;
  const b = memoryBackend();
  const issue = (over: Record<string, unknown> = {}) => call(b.ctx, mcp.issueAgentKey, { key: OWNER, name: 'Grok Bot', scope: 'read', readAll: false, ...over });
  // An HTTP request as http.ts makes it, with this key (or none).
  const post = async (secret: string | undefined, body: unknown, opts: { ip?: string; now?: number; origin?: string; method?: string; iconUrl?: string } = {}) => {
    const hash = secret ? await sha256(secret) : '';
    const out = await rpc.handleMcp(
      { method: opts.method ?? 'POST', header: (n: string) => (n === 'origin' ? (opts.origin ?? null) : null), body: typeof body === 'string' ? body : JSON.stringify(body) },
      {
        begin: (tool: string) => call(b.ctx, mcp.begin, { hash, tool, ip: opts.ip ?? '203.0.113.7', now: opts.now ?? NOW }),
        listThreads: (agent: unknown, view: string, projectId?: string) => call(b.ctx, mcp.listThreads, { agent, view, ...(projectId === undefined ? {} : { projectId }) }),
        readThread: (agent: unknown, threadId: string, limit?: number) => call(b.ctx, mcp.readThread, { agent, threadId, limit }),
        listProjects: (agent: unknown) => call(b.ctx, mcp.listProjects, { agent }),
        listPrints: (agent: unknown, limit?: number, cursor?: string) => call(b.ctx, mcp.listPrints, { agent, limit, cursor }),
        readPrint: (agent: unknown, slug: string, offset?: number, limit?: number) => call(b.ctx, mcp.readPrint, { agent, slug, offset, limit }),
        startThread: (agent: unknown, text: string) => call(b.ctx, mcp.startThread, { agent, text }),
        sendMessage: (agent: unknown, threadId: string, text: string) => call(b.ctx, mcp.sendMessage, { agent, threadId, text }),
        ...(opts.iconUrl ? { iconUrl: opts.iconUrl } : {}),
      },
    );
    return { status: out.status, json: out.body ? JSON.parse(out.body) : undefined };
  };
  const tool = (secret: string | undefined, name: string, args: Record<string, unknown> = {}, opts = {}) => post(secret, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, opts);
  const thread = (threadId: string, extra: Record<string, unknown> = {}) => b.ctx.db.insert('threads', { threadId, runnerId: 'm5', title: `T ${threadId}`, status: 'idle', needsYou: false, view: 'inbox', lastActivityAt: 'now', lastActivityMs: 1, cwd: '/Users/secret/folder', accountId: 'claude-main', ...extra });
  const projectHead = (id: string, extra: Record<string, unknown> = {}) =>
    b.ctx.db.insert('projectHeads', {
      runnerId: 'm5',
      id,
      title: `Project ${id}`,
      createdBy: 'you',
      archived: false,
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-10T00:00:00Z',
      threadCount: 1,
      lastActivityAt: '2026-11-10T00:00:00Z',
      icon: { symbol: 'folder', picture: 'icon.png', by: 'you' },
      ...extra,
    });
  const publish = (id: string, extra: Record<string, unknown> = {}) =>
    call(b.ctx, sync.publishPrint, { key: OWNER, runnerId: 'm5', print: { id: `pg_${id}`, slug: `published_link_${id}`, title: `Print ${id}`, kind: 'diagram', version: 1, summary: 'Public diagram', html: '<svg>diagram</svg>', updatedAt: '2026-11-11T01:00:00Z', ...extra } });
  // What the runner does once it has made the thread an agent asked for.
  const land = async (commandId: string, threadId: string) => {
    await thread(threadId);
    // Taken first: Mike's command machine finishes only a taken command.
    await call(b.ctx, sync.takeCommand, { key: OWNER, commandId });
    await call(b.ctx, sync.finishCommand, { key: OWNER, commandId, ok: true, resultThreadId: threadId });
  };
  return { ...b, issue, post, tool, thread, projectHead, land, publish };
}

const result = (r: { json: any }) => r.json.result;
const toolOut = (r: { json: any }) => r.json.result.structuredContent;

test('a key is shown once and stored only as its hash, in agentKeys rather than tokens', async () => {
  const s = await setup();
  const { secret, key } = await s.issue();
  assert.match(secret, /^tba_[0-9a-f]{64}$/);
  const rows = s.rows('agentKeys');
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.hash, await sha256(secret));
  assert.ok(!JSON.stringify(rows).includes(secret));
  assert.equal(s.rows('tokens').length, 0);
  assert.equal(key.scope, 'read');
  assert.equal((await call(s.ctx, mcp.listAgentKeys, { key: OWNER })).length, 1);
});

test('only the main Mac key issues, lists or revokes agent keys', async () => {
  const s = await setup();
  assert.equal(await outcome(call(s.ctx, mcp.issueAgentKey, { key: 'nope', name: 'x', scope: 'write', readAll: true })), 'auth');
  assert.equal(await outcome(call(s.ctx, mcp.listAgentKeys, { key: 'nope' })), 'auth');
  assert.equal(await outcome(call(s.ctx, mcp.revokeAgentKey, { key: 'nope' })), 'auth');
  assert.equal(await outcome(call(s.ctx, mcp.issueAgentKey, { key: OWNER, name: '  ', scope: 'read', readAll: false })), 'badArgs');
  assert.equal(await outcome(call(s.ctx, mcp.issueAgentKey, { key: OWNER, name: 'x', scope: 'read', readAll: false, days: 91 })), 'badArgs');
});

test("an agent key opens none of the phone's functions", async () => {
  const s = await setup();
  const { secret } = await s.issue({ scope: 'write', readAll: true });
  await s.thread('t1');
  assert.equal(await outcome(call(s.ctx, phone.threads, { token: secret, view: 'inbox' })), 'auth');
  assert.equal(await outcome(call(s.ctx, phone.send, { token: secret, threadId: 't1', text: 'hi' })), 'auth');
  assert.equal(await outcome(call(s.ctx, phone.create, { token: secret, text: 'hi' })), 'auth');
  assert.equal(await outcome(call(s.ctx, phone.respond, { token: secret, threadId: 't1', approvalId: 'a', decision: 'allow' })), 'auth');
});

test('no key, a made-up key, an expired or a revoked key all get the same 401', async () => {
  const s = await setup();
  const { secret, key } = await s.issue({ days: 1 });
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } };
  assert.equal((await s.post(secret, init)).status, 200);
  assert.equal((await s.post(undefined, init)).status, 401);
  assert.equal((await s.post('tba_' + '0'.repeat(64), init)).status, 401);
  assert.equal((await s.post(secret, init, { now: NOW + 2 * 24 * 60 * 60_000 })).status, 401);
  await call(s.ctx, mcp.revokeAgentKey, { key: OWNER, id: key.id });
  const after = await s.post(secret, init);
  assert.equal(after.status, 401);
  assert.equal(after.json.error.message, 'unauthorized: a bad, expired or revoked key');
});

test('a phone token is no good at /mcp', async () => {
  const s = await setup();
  // A phone's token comes only from a pairing code it claims (API 80).
  const { code } = await call(s.ctx, sync.issuePairingCode, { key: OWNER, name: 'iphone' });
  const { token } = await call(s.ctx, tokens.claim, { code });
  assert.equal((await s.post(token, { jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401);
});

test('guessing keys gets slow from that address, but never locks the real key out', async () => {
  const s = await setup();
  const { secret } = await s.issue();
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  const bad = (i: number) => 'tba_' + String(i).padStart(64, '0');
  for (let i = 0; i < 20; i++) assert.equal((await s.post(bad(i), list, { ip: '198.51.100.1' })).status, 401);
  // The 21st bad key from there is slowed; another address isn't yet.
  assert.equal((await s.post(bad(99), list, { ip: '198.51.100.1' })).status, 429);
  assert.equal((await s.post(bad(98), list, { ip: '198.51.100.2' })).status, 401);
  // The real key gets in from the same address all the same.
  assert.equal((await s.post(secret, list, { ip: '198.51.100.1' })).status, 200);
  // Ten minutes on, bad keys from the first address are only refused again.
  assert.equal((await s.post(bad(97), list, { ip: '198.51.100.1', now: NOW + 11 * 60_000 })).status, 401);
});

test('a flood of bad keys from everywhere still leaves the real key working', async () => {
  const s = await setup();
  const { secret } = await s.issue();
  const list = { jsonrpc: '2.0', id: 1, method: 'tools/list' };
  for (let i = 0; i < 200; i++) await s.post('tba_' + String(i).padStart(64, '1'), list, { ip: `203.0.113.${i}` });
  assert.equal((await s.post('tba_' + 'f'.repeat(64), list, { ip: '192.0.2.1' })).status, 429);
  assert.equal((await s.post(secret, list, { ip: '192.0.2.1' })).status, 200);
});

test("prune clears an ended key's thread rows before the key, across runs", async () => {
  const s = await setup();
  const { key } = await s.issue({ scope: 'write' });
  for (let i = 0; i < 600; i++) await s.ctx.db.insert('agentThreads', { keyId: key.id, commandId: `commands:${i}`, threadId: `t${i}` });
  await s.ctx.db.patch(key.id, { revokedAt: 1 });
  await call(s.ctx, mcp.prune, {});
  assert.equal(s.rows('agentKeys').length, 1);
  assert.equal(s.rows('agentThreads').length, 100);
  await call(s.ctx, mcp.prune, {});
  assert.equal(s.rows('agentKeys').length, 0);
  assert.equal(s.rows('agentThreads').length, 0);
});

test('browsers, other methods, batches and big bodies are refused before the key is even looked at', async () => {
  const s = await setup();
  const { secret } = await s.issue();
  assert.equal((await s.post(secret, { jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await s.post(secret, '', { method: 'GET' })).status, 405);
  assert.equal((await s.post(secret, 'x'.repeat(64 * 1024 + 1))).status, 413);
  assert.equal((await s.post(secret, '{not json')).status, 400);
  assert.equal((await s.post(secret, [{ jsonrpc: '2.0', id: 1, method: 'ping' }])).status, 400);
  assert.equal(s.rows('agentCalls').length, 0);
});

test('initialize, ping and tools/list answer as MCP says; a read key sees only the read tools', async () => {
  const s = await setup();
  const read = (await s.issue()).secret;
  const write = (await s.issue({ scope: 'write' })).secret;
  const init = await s.post(read, { jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { iconUrl: 'https://bear.waynesutton.ai/icon.png' });
  assert.equal(result(init).protocolVersion, '2025-06-18');
  assert.deepEqual(result(init).capabilities, { tools: { listChanged: false } });
  assert.deepEqual(result(init).serverInfo.icons, [{ src: 'https://bear.waynesutton.ai/icon.png', mimeType: 'image/png', sizes: ['192x192'] }]);
  assert.equal((await s.post(read, { jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '1999-01-01' } })).json.result.protocolVersion, '2025-11-25');
  assert.equal((await s.post(read, { jsonrpc: '2.0', id: 7, method: 'initialize', params: { protocolVersion: '2025-11-25' } })).json.result.serverInfo.icons, undefined);
  assert.equal((await s.post(read, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.deepEqual(result(await s.post(read, { jsonrpc: '2.0', id: 2, method: 'ping' })), {});
  const names = (r: any) => result(r).tools.map((t: any) => t.name);
  assert.deepEqual(names(await s.post(read, { jsonrpc: '2.0', id: 3, method: 'tools/list' })), ['list_threads', 'read_thread', 'list_projects', 'list_prints', 'read_print']);
  assert.deepEqual(names(await s.post(write, { jsonrpc: '2.0', id: 3, method: 'tools/list' })), ['list_threads', 'read_thread', 'list_projects', 'list_prints', 'read_print', 'start_thread', 'send_message']);
  assert.equal((await s.post(read, { jsonrpc: '2.0', id: 4, method: 'resources/list' })).json.error.code, -32601);
});

test('published Prints are read only, require readAll, and reveal no local or runner metadata', async () => {
  const s = await setup();
  const allowed = (await s.issue({ readAll: true })).secret;
  const restricted = (await s.issue()).secret;
  await s.publish('flow');
  assert.deepEqual(toolOut(await s.tool(restricted, 'list_prints')), { prints: [], cursor: null, isDone: true });
  const hidden = result(await s.tool(restricted, 'read_print', { slug: 'published_link_flow' }));
  assert.equal(hidden.isError, true);
  assert.equal(hidden.content[0].text, 'no such print');
  assert.deepEqual(result(await s.tool(restricted, 'read_print', { slug: 'a_missing_link_slug' })), hidden);

  const listed = toolOut(await s.tool(allowed, 'list_prints'));
  assert.equal(listed.prints.length, 1);
  assert.deepEqual(Object.keys(listed.prints[0]).sort(), ['id', 'kind', 'path', 'slug', 'summary', 'title', 'updatedAt', 'version']);
  assert.equal(listed.prints[0].path, '/p/published_link_flow');
  assert.equal(listed.prints[0].html, undefined);
  const read = toolOut(await s.tool(allowed, 'read_print', { slug: 'published_link_flow' }));
  assert.equal(read.html, '<svg>diagram</svg>');
  assert.equal(read.nextOffset, null);
  assert.equal(read.runnerId, undefined);
  assert.equal(read.recipe, undefined);
  assert.equal(read.file, undefined);
  assert.equal(read.source, undefined);
  assert.equal((await s.tool(allowed, 'read_print', { slug: 'local_unpublished' })).json.result.isError, true);
  for (const name of ['create_print', 'update_print', 'publish_print', 'delete_print', 'unpublish_print']) {
    assert.equal((await s.tool(allowed, name, { slug: 'published_link_flow' })).json.error.code, -32602);
  }
  assert.equal(s.rows('commands').length, 0);
});

test('published Print listing paginates newest first with stable cursors, including across deletion', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  for (let i = 0; i < 13; i++) await s.publish(`flow_${i}`);
  const first = toolOut(await s.tool(secret, 'list_prints', { limit: 4 }));
  assert.deepEqual(first.prints.map((p: { id: string }) => p.id), ['pg_flow_12', 'pg_flow_11', 'pg_flow_10', 'pg_flow_9']);
  assert.equal(first.isDone, false);
  assert.equal(typeof first.cursor, 'string');
  await call(s.ctx, sync.unpublishPrint, { key: OWNER, runnerId: 'm5', id: 'pg_flow_9' });
  const second = toolOut(await s.tool(secret, 'list_prints', { limit: 10, cursor: first.cursor }));
  assert.deepEqual(second.prints.map((p: { id: string }) => p.id), Array.from({ length: 9 }, (_, i) => `pg_flow_${8 - i}`));
  assert.equal(second.isDone, true);
  assert.equal(second.cursor, null);
  const capped = toolOut(await s.tool(secret, 'list_prints', { limit: 999 }));
  assert.equal(capped.prints.length, 10);
  const defaults = toolOut(await s.tool(secret, 'list_prints'));
  assert.equal(defaults.prints.length, 5);
});

test('published Print HTML reads are bounded, resumable and stop immediately after unpublish', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  const html = 'x'.repeat(70_000);
  await s.publish('long', { html });
  const first = toolOut(await s.tool(secret, 'read_print', { slug: 'published_link_long' }));
  assert.equal(first.html.length, 16_000);
  assert.equal(first.offset, 0);
  assert.equal(first.nextOffset, 16_000);
  assert.equal(first.totalCharacters, html.length);
  const second = toolOut(await s.tool(secret, 'read_print', { slug: 'published_link_long', offset: first.nextOffset, limit: 100_000 }));
  assert.equal(second.html.length, 32_000);
  assert.equal(second.nextOffset, 48_000);
  const last = toolOut(await s.tool(secret, 'read_print', { slug: 'published_link_long', offset: second.nextOffset, limit: 32_000 }));
  assert.equal(first.html + second.html + last.html, html);
  assert.equal(last.nextOffset, null);
  await call(s.ctx, sync.unpublishPrint, { key: OWNER, runnerId: 'm5', id: 'pg_long' });
  assert.equal(result(await s.tool(secret, 'read_print', { slug: 'published_link_long' })).content[0].text, 'no such print');
  assert.deepEqual(toolOut(await s.tool(secret, 'list_prints')).prints, []);
});

test('published Print calls retain key expiry, revoke and rate checks and count as named tools', async () => {
  const s = await setup();
  const { secret, key } = await s.issue({ readAll: true, days: 1 });
  await s.publish('flow');
  assert.equal((await s.tool(undefined, 'list_prints')).status, 401);
  assert.equal((await s.tool(secret, 'read_print', { slug: 'published_link_flow' }, { now: NOW + 2 * 24 * 60 * 60_000 })).status, 401);
  await s.tool(secret, 'list_prints');
  await s.tool(secret, 'read_print', { slug: 'published_link_flow' });
  assert.deepEqual(s.rows('agentCalls').map((row) => row.tool), ['list_prints', 'read_print']);
  for (let i = 2; i < 30; i++) await s.tool(secret, 'list_prints');
  assert.equal((await s.tool(secret, 'list_prints')).status, 429);
  await call(s.ctx, mcp.revokeAgentKey, { key: OWNER, id: key.id });
  assert.equal((await s.tool(secret, 'read_print', { slug: 'published_link_flow' })).status, 401);
});

test('Print read identifiers and offsets are validated without disclosing an ambiguous slug', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  await s.publish('flow');
  const row = s.rows('prints')[0]!;
  await s.ctx.db.insert('prints', { ...row, _id: undefined, runnerId: 'other', id: 'pg_other' });
  assert.equal(result(await s.tool(secret, 'read_print', { slug: row.slug })).content[0].text, 'no such print');
  for (const args of [{ slug: 1 }, { slug: '' }, { slug: 'x'.repeat(65) }, { slug: row.slug, offset: -1 }, { slug: row.slug, offset: 0.5 }, { slug: row.slug, limit: -1 }, { slug: row.slug, limit: '1' }]) {
    assert.equal(result(await s.tool(secret, 'read_print', args)).isError, true);
  }
  for (const args of [{ limit: 0 }, { limit: 0.5 }, { cursor: 5 }]) assert.equal(result(await s.tool(secret, 'list_prints', args)).isError, true);
});

test("a read key can't start or send; the call isn't logged as made", async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  await s.thread('t1');
  const start = await s.tool(secret, 'start_thread', { text: 'rm -rf ~' });
  assert.equal(result(start).isError, true);
  assert.equal(result(start).content[0].text, 'this key is read only');
  assert.equal(result(await s.tool(secret, 'send_message', { threadId: 't1', text: 'hi' })).isError, true);
  assert.equal(s.rows('commands').length, 0);
});

test('without readAll a key lists and reads only threads it started, and never folders or logins', async () => {
  const s = await setup();
  const { secret } = await s.issue({ scope: 'write' });
  await s.thread('mikes');
  assert.deepEqual(toolOut(await s.tool(secret, 'list_threads')).threads, []);
  assert.equal(result(await s.tool(secret, 'read_thread', { threadId: 'mikes' })).content[0].text, 'no such thread');
  const started = toolOut(await s.tool(secret, 'start_thread', { text: 'Summarise my week' }));
  await s.land(started.startId, 'grok1');
  const rows = toolOut(await s.tool(secret, 'list_threads')).threads;
  assert.deepEqual(rows.map((r: any) => r.threadId), ['grok1']);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['lastActivityAt', 'needsYou', 'projects', 'startedByYou', 'status', 'threadId', 'title']);
  assert.deepEqual(rows[0].projects, []);
  assert.equal(rows[0].startedByYou, true);
});

test('with readAll a key reads every live thread, but not archived ones, and only text messages', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  await s.thread('a');
  await s.thread('gone', { view: 'den', archivedAt: 'yesterday' });
  await s.ctx.db.insert('messages', { threadId: 'a', seq: 1, role: 'user', text: 'hello', at: '1' });
  await s.ctx.db.insert('messages', { threadId: 'a', seq: 2, role: 'tool', text: 'Ran secret command', at: '2' });
  await s.ctx.db.insert('messages', { threadId: 'a', seq: 3, role: 'assistant', text: 'x'.repeat(9_000), at: '3' });
  assert.deepEqual(toolOut(await s.tool(secret, 'list_threads')).threads.map((r: any) => r.threadId), ['a']);
  const read = toolOut(await s.tool(secret, 'read_thread', { threadId: 'a' }));
  assert.deepEqual(read.messages.map((m: any) => m.role), ['user', 'assistant']);
  assert.ok(read.messages[1].text.length < 8_100);
  assert.equal(result(await s.tool(secret, 'read_thread', { threadId: 'gone' })).content[0].text, 'no such thread');
});

test('with readAll, threads archived but still in the inbox never take a live thread\'s place in the list', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  // 30 live threads, then 5 newer ones archived before the runner moved them to the den.
  for (let i = 0; i < 30; i++) await s.thread(`live${i}`, { lastActivityMs: 100 + i });
  for (let i = 0; i < 5; i++) await s.thread(`stale${i}`, { lastActivityMs: 1_000 + i, archivedAt: 'now' });
  const ids = (toolOut(await s.tool(secret, 'list_threads')).threads as { threadId: string }[]).map((r) => r.threadId);
  assert.equal(ids.length, 30);
  assert.ok(ids.every((id: string) => id.startsWith('live')));
});

test("start_thread always asks for Ask mode on the main Mac, with nothing of the agent's choosing but the text", async () => {
  const s = await setup();
  const { secret, key } = await s.issue({ scope: 'write' });
  await s.tool(secret, 'start_thread', { text: 'hi', cwd: '/', permissionMode: 'full', accountId: 'x', model: 'opus' });
  const [c] = s.rows('commands');
  assert.equal(c!.kind, 'create');
  assert.deepEqual(c!.args, { text: 'hi', permissionMode: 'ask', agent: { keyId: key.id, name: 'Grok Bot' } });
});

test("key B can't message key A's thread, nor any thread it didn't start, nor an archived one", async () => {
  const s = await setup();
  const a = await s.issue({ scope: 'write', name: 'A' });
  const bKey = await s.issue({ scope: 'write', readAll: true, name: 'B' });
  const started = toolOut(await s.tool(a.secret, 'start_thread', { text: 'one' }));
  await s.land(started.startId, 'ta');
  await s.thread('mikes');
  const before = s.rows('commands').length;
  assert.equal(result(await s.tool(bKey.secret, 'send_message', { threadId: 'ta', text: 'hijack' })).content[0].text, 'no such thread');
  assert.equal(result(await s.tool(bKey.secret, 'send_message', { threadId: 'mikes', text: 'hijack' })).content[0].text, 'no such thread');
  assert.equal(s.rows('commands').length, before);
  // A's own works, and says who sent it.
  assert.equal(toolOut(await s.tool(a.secret, 'send_message', { threadId: 'ta', text: 'two' })).sent, true);
  assert.deepEqual(s.rows('commands').at(-1)!.args, { text: 'two', agent: { keyId: a.key.id, name: 'A' } });
  await s.ctx.db.patch(s.rows('threads').find((t) => t.threadId === 'ta')!._id, { view: 'den', archivedAt: 'now' });
  assert.equal(result(await s.tool(a.secret, 'send_message', { threadId: 'ta', text: 'three' })).isError, true);
});

test('text is checked: empty or over 4,000 characters is refused', async () => {
  const s = await setup();
  const { secret } = await s.issue({ scope: 'write' });
  assert.equal(result(await s.tool(secret, 'start_thread', { text: '   ' })).isError, true);
  assert.equal(result(await s.tool(secret, 'start_thread', { text: 'x'.repeat(4_001) })).isError, true);
  assert.equal(result(await s.tool(secret, 'start_thread', {})).isError, true);
  assert.equal(s.rows('commands').length, 0);
});

test('limits: 30 calls a minute, 10 starts a day, and a global ceiling', async () => {
  const s = await setup();
  const { secret } = await s.issue({ scope: 'write' });
  for (let i = 0; i < 10; i++) assert.equal(result(await s.tool(secret, 'start_thread', { text: `go ${i}` }, { now: NOW + i * 61_000 })).isError, false);
  assert.equal((await s.tool(secret, 'start_thread', { text: 'eleventh' }, { now: NOW + 11 * 61_000 })).status, 429);
  const other = (await s.issue()).secret;
  for (let i = 0; i < 30; i++) assert.equal((await s.tool(other, 'list_threads', {}, { now: NOW + 5_000_000 })).status, 200);
  assert.equal((await s.tool(other, 'list_threads', {}, { now: NOW + 5_000_000 })).status, 429);
  assert.equal(mcp.AGENT_GLOBAL_PER_MINUTE > mcp.AGENT_CALLS_PER_MINUTE, true);
});

test('each call is logged without its text, and marks the key used', async () => {
  const s = await setup();
  const { secret } = await s.issue({ scope: 'write' });
  await s.tool(secret, 'start_thread', { text: 'my secret plan' });
  assert.ok(!JSON.stringify(s.rows('agentCalls')).includes('secret plan'));
  assert.equal(s.rows('agentCalls')[0]!.tool, 'start_thread');
  assert.equal(s.rows('agentKeys')[0]!.lastUsedAt, NOW);
});

test("revoking cancels that key's commands no runner has taken, and Revoke all ends every key", async () => {
  const s = await setup();
  const a = await s.issue({ scope: 'write' });
  const b2 = await s.issue({ scope: 'write' });
  await s.tool(a.secret, 'start_thread', { text: 'a' });
  await s.tool(b2.secret, 'start_thread', { text: 'b' });
  assert.equal(await call(s.ctx, mcp.revokeAgentKey, { key: OWNER, id: a.key.id }), 1);
  const states = s.rows('commands').map((c) => c.state);
  assert.deepEqual(states, ['failed', 'pending']);
  assert.deepEqual(s.rows('commands')[0]!.args, {});
  assert.equal(await call(s.ctx, mcp.revokeAgentKey, { key: OWNER }), 1);
  assert.equal((await call(s.ctx, mcp.listAgentKeys, { key: OWNER })).length, 0);
});

// Mike's owner key check (25 Dec 2026) asks who stands behind a command. An
// agent's key does behind its own, while it's good.
test("a command waiting for its runner goes only while the agent's key is good", async (t) => {
  t.after(() => { process.env.RUNNER_KEY = OWNER; });
  for (const ended of [undefined, { revokedAt: 1 }, { expiresAt: 1 }]) {
    const s = await setup();
    const { secret, key } = await s.issue({ scope: 'write' });
    await s.tool(secret, 'start_thread', { text: 'a' });
    const commandId = s.rows('commands')[0]!._id;
    process.env.RUNNER_KEY = 'next-owner';
    if (ended) await s.ctx.db.patch('agentKeys', key.id, ended);
    assert.equal(await call(s.ctx, sync.takeCommand, { key: 'next-owner', commandId }), !ended);
    assert.equal(s.rows('commands')[0]!.state, ended ? 'failed' : 'taken');
  }
});

test('an error a tool hits says only what it may: never an internal message', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  const out = await rpc.handleMcp(
    { method: 'POST', header: () => null, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_threads' } }) },
    {
      begin: async () => call(s.ctx, mcp.begin, { hash: await sha256(secret), tool: 'list_threads', ip: 'x', now: NOW }),
      listThreads: async () => {
        throw new Error('database password is hunter2');
      },
      readThread: async () => null,
      listProjects: async () => null,
      listPrints: async () => null,
      readPrint: async () => null,
      startThread: async () => null,
      sendMessage: async () => null,
    },
  );
  assert.ok(!out.body.includes('hunter2'));
  assert.equal(JSON.parse(out.body).error.code, -32603);
});

test('list_threads and read_thread include projects without folders or cwd, defaulting to []', async () => {
  const s = await setup();
  const { secret } = await s.issue({ readAll: true });
  await s.ctx.db.insert('runners', { runnerId: 'm5', name: 'Main', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 2, byOwner: true });
  await s.ctx.db.insert('runners', { runnerId: 'other', name: 'Other', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 1, byOwner: false });
  await s.projectHead('p_launch', { title: 'Launch', runnerId: 'm5' });
  await s.projectHead('p_arch', { title: 'Archived', runnerId: 'm5', archived: true });
  await s.thread('with_proj', {
    lastActivityMs: 30,
    projects: [
      { id: 'p_launch', title: 'Launch' },
      { id: 'p_arch', title: 'Archived' },
    ],
  });
  await s.thread('no_proj', { lastActivityMs: 20 });
  // Another runner claiming the main Mac's project id cannot dress its thread under it.
  await s.thread('spoofed', { runnerId: 'other', lastActivityMs: 10, projects: [{ id: 'p_launch', title: 'Launch' }] });

  const listed = toolOut(await s.tool(secret, 'list_threads')).threads as Record<string, unknown>[];
  assert.deepEqual(
    listed.map((r) => ({ id: r.threadId, projects: r.projects })),
    [
      { id: 'with_proj', projects: [{ id: 'p_launch', title: 'Launch' }] },
      { id: 'no_proj', projects: [] },
      { id: 'spoofed', projects: [] },
    ],
  );
  for (const row of listed) {
    assert.equal(row.cwd, undefined);
    assert.equal(row.folder, undefined);
    assert.equal(row.folders, undefined);
    assert.equal(row.accountId, undefined);
    assert.equal(row.runnerId, undefined);
  }
  assert.ok(!JSON.stringify(listed).includes('/Users/secret/folder'));

  const readWith = toolOut(await s.tool(secret, 'read_thread', { threadId: 'with_proj' }));
  assert.deepEqual(readWith.projects, [{ id: 'p_launch', title: 'Launch' }]);
  assert.equal(readWith.cwd, undefined);
  assert.equal(readWith.folders, undefined);

  const readNone = toolOut(await s.tool(secret, 'read_thread', { threadId: 'no_proj' }));
  assert.deepEqual(readNone.projects, []);
});

test('list_projects reads projectHeads only, requires readAll, hides archived projects, and never returns notes, folders or goals', async () => {
  const s = await setup();
  const allowed = (await s.issue({ readAll: true })).secret;
  const restricted = (await s.issue()).secret;
  await s.ctx.db.insert('runners', { runnerId: 'm5', name: 'Main', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 2, byOwner: true });
  await s.ctx.db.insert('runners', { runnerId: 'other', name: 'Other', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 1, byOwner: false });

  await s.projectHead('p_old', { title: 'Old Active', threadCount: 3, lastActivityAt: '2026-11-05T00:00:00Z' });
  await s.projectHead('p_new', { title: 'New Active', threadCount: 7, lastActivityAt: '2026-11-12T00:00:00Z' });
  await s.projectHead('p_no_act', { title: 'Quiet', threadCount: 0, lastActivityAt: undefined, updatedAt: '2026-11-01T00:00:00Z' });
  await s.projectHead('p_arch', { title: 'Archived Main', threadCount: 5, archived: true });
  // Secondary runner trying to reuse main Mac's archived project id must stay hidden.
  await s.projectHead('p_arch', { runnerId: 'other', title: 'Spoofed Active', threadCount: 1, archived: false });

  // Sensitive data in projects and projectNotes, plus a project missing from projectHeads.
  await s.ctx.db.insert('projects', {
    runnerId: 'm5',
    id: 'p_new',
    title: 'New Active',
    folders: ['/Users/secret/repo'],
    goals: 'Secret goals',
    state: 'Secret state',
    notes: 'Secret inline notes',
    createdBy: 'you',
    archived: false,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-12T00:00:00Z',
    threadCount: 7,
    lastActivityAt: '2026-11-12T00:00:00Z',
  });
  await s.ctx.db.insert('projectNotes', { runnerId: 'm5', id: 'p_new', notes: 'Secret table notes' });
  await s.ctx.db.insert('projects', {
    runnerId: 'm5',
    id: 'p_only_projects',
    title: 'Should Never Show',
    folders: ['/Users/secret/only'],
    goals: 'Hidden',
    state: 'Hidden',
    notes: 'Hidden',
    createdBy: 'you',
    archived: false,
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-11-12T00:00:00Z',
    threadCount: 1,
  });

  // Restricted key gets an empty list (matching list_prints).
  assert.deepEqual(toolOut(await s.tool(restricted, 'list_projects')), { projects: [] });

  const out = toolOut(await s.tool(allowed, 'list_projects'));
  assert.deepEqual(
    out.projects.map((p: { id: string }) => p.id),
    ['p_new', 'p_old', 'p_no_act'],
  );
  assert.deepEqual(Object.keys(out.projects[0]).sort(), ['id', 'lastActivityAt', 'threadCount', 'title']);
  assert.deepEqual(Object.keys(out.projects[2]).sort(), ['id', 'threadCount', 'title']);
  const serialized = JSON.stringify(out);
  for (const forbidden of ['Secret goals', 'Secret state', 'Secret inline notes', 'Secret table notes', '/Users/secret', 'Archived Main', 'Spoofed Active', 'Should Never Show', 'runnerId', 'folders', 'goals', 'notes', 'icon']) {
    assert.ok(!serialized.includes(forbidden), `unexpected leak: ${forbidden}`);
  }
  assert.deepEqual(
    s.rows('agentCalls').map((row) => row.tool),
    ['list_projects', 'list_projects'],
  );
});

test('list_threads projectId filter scopes results, enforces readAll, and hides archived projects and threads', async () => {
  const s = await setup();
  const allowed = (await s.issue({ readAll: true })).secret;
  const restricted = (await s.issue({ scope: 'write', readAll: false })).secret;
  await s.ctx.db.insert('runners', { runnerId: 'm5', name: 'Main', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 4, byOwner: true });
  await s.ctx.db.insert('runners', { runnerId: 'other', name: 'Other', version: '1', lastSeenAt: NOW, startedAt: 'now', draining: false, threadCount: 1, byOwner: false });

  await s.projectHead('p1', { title: 'Alpha' });
  await s.projectHead('p2', { title: 'Beta' });
  await s.projectHead('p_arch', { title: 'Archived', archived: true });

  await s.thread('t1', { lastActivityMs: 100, projects: [{ id: 'p1', title: 'Alpha' }] });
  await s.thread('t2', { lastActivityMs: 200, projects: [{ id: 'p1', title: 'Alpha' }] });
  await s.thread('t_arch', { lastActivityMs: 300, view: 'den', archivedAt: 'now', projects: [{ id: 'p1', title: 'Alpha' }] });
  await s.thread('t_other', { lastActivityMs: 250, projects: [{ id: 'p2', title: 'Beta' }] });
  await s.thread('t_spoof', { runnerId: 'other', lastActivityMs: 400, projects: [{ id: 'p1', title: 'Alpha' }] });
  await s.thread('t_in_arch', { lastActivityMs: 150, projects: [{ id: 'p_arch', title: 'Archived' }] });

  for (const [runnerId, projectId, threadId] of [
    ['m5', 'p1', 't1'],
    ['m5', 'p1', 't2'],
    ['m5', 'p1', 't_arch'],
    ['m5', 'p2', 't_other'],
    ['m5', 'p1', 't_spoof'],
    ['m5', 'p_arch', 't_in_arch'],
  ] as const) {
    await s.ctx.db.insert('projectThreads', { runnerId, projectId, threadId });
  }

  const p1Rows = toolOut(await s.tool(allowed, 'list_threads', { projectId: 'p1' })).threads as { threadId: string }[];
  assert.deepEqual(
    p1Rows.map((r) => r.threadId),
    ['t2', 't1'],
  );
  assert.deepEqual(toolOut(await s.tool(allowed, 'list_threads', { projectId: 'p_arch' })).threads, []);
  assert.deepEqual(toolOut(await s.tool(allowed, 'list_threads', { projectId: 'missing' })).threads, []);

  // Restricted key sees none of the owner's p1 threads, only one it started in p1.
  assert.deepEqual(toolOut(await s.tool(restricted, 'list_threads', { projectId: 'p1' })).threads, []);
  const started = toolOut(await s.tool(restricted, 'start_thread', { text: 'work on alpha' }));
  await s.land(started.startId, 'own_p1');
  const ownRow = s.rows('threads').find((t) => t.threadId === 'own_p1')!;
  await s.ctx.db.patch(ownRow._id, { projects: [{ id: 'p1', title: 'Alpha' }] });
  const restrictedRows = toolOut(await s.tool(restricted, 'list_threads', { projectId: 'p1' })).threads as { threadId: string }[];
  assert.deepEqual(
    restrictedRows.map((r) => r.threadId),
    ['own_p1'],
  );

  // Invalid projectId arguments return tool errors.
  for (const projectId of ['', 42, 'x'.repeat(101)]) {
    assert.equal(result(await s.tool(allowed, 'list_threads', { projectId })).isError, true);
  }
});
