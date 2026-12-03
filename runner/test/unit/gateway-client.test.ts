import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpDir } from '../helpers/fakes.ts';
import { downgradeFetch, redirectTrap } from '../helpers/redirect-trap.ts';
import { findGatewayClient, gatewayCaller, parseRpc } from '../../src/gateway-client.ts';

test('the gateway answers as SSE or JSON; a tool error says what the service said', async () => {
  assert.deepEqual(parseRpc('event: message\ndata: {"result":{"content":[{"type":"text","text":"hi"}]},"jsonrpc":"2.0","id":1}\n\n').result?.content?.[0]?.text, 'hi');
  assert.equal(parseRpc('{"error":{"message":"nope"}}').error?.message, 'nope');
  const asked: { url: string; body: unknown; headers: Record<string, string> }[] = [];
  const reply = (body: unknown) => new Response(`event: message\ndata: ${JSON.stringify(body)}\n\n`, { status: 200 });
  let next: unknown = { result: { content: [{ type: 'text', text: '{"ok":1}' }] } };
  const call = gatewayCaller({
    mcpUrl: 'https://mac-mini:8443/mcp',
    headers: async () => ({ Authorization: 'Bearer t' }),
    fetch: (async (url: string, init: RequestInit) => {
      asked.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
      return reply(next);
    }) as typeof fetch,
  });
  assert.equal(await call('linear__get_issue', { id: 'x' }), '{"ok":1}');
  assert.equal(asked[0]!.url, 'https://mac-mini:8443/mcp');
  assert.equal(asked[0]!.headers.Authorization, 'Bearer t');
  assert.deepEqual((asked[0]!.body as { params: unknown }).params, { name: 'linear__get_issue', arguments: { id: 'x' } });
  next = { result: { isError: true, content: [{ type: 'text', text: 'Linear needs signing in again. Ask Alex to open https://mac-mini/admin/connect/linear' }] } };
  await assert.rejects(call('linear__get_issue', { id: 'x' }), /Linear needs signing in again/);
});

test("the gateway client comes from the main login's connectors entry; runner.json can name another helper", () => {
  const dir = tmpDir();
  const cj = path.join(dir, 'claude.json');
  fs.writeFileSync(cj, JSON.stringify({ mcpServers: { connectors: { type: 'http', url: 'https://mac-mini:8443/mcp', headersHelper: '/x/headers.sh claude-main' } } }));
  assert.deepEqual(findGatewayClient(undefined, cj), { mcpUrl: 'https://mac-mini:8443/mcp', headersHelper: '/x/headers.sh claude-main' });
  assert.deepEqual(findGatewayClient({ headersHelper: '/y/h.sh threadbear' }, cj), { mcpUrl: 'https://mac-mini:8443/mcp', headersHelper: '/y/h.sh threadbear' });
  assert.equal(findGatewayClient({ enabled: false }, cj), undefined);
  assert.equal(findGatewayClient(undefined, path.join(dir, 'none.json')), undefined);
});

// The runner sends the gateway's token with every call (src/secure-url.ts).
test('the gateway client is refused for a cleartext URL, from runner.json or the main login', () => {
  const dir = tmpDir();
  const cj = path.join(dir, 'claude.json');
  for (const bad of ['http://mac-mini.tail1234.ts.net:8443/mcp', 'http://127.0.0.1.evil.example/mcp', 'http://127.0.0.1@evil.example/mcp']) {
    fs.writeFileSync(cj, JSON.stringify({ mcpServers: { connectors: { type: 'http', url: bad, headersHelper: '/x/h.sh' } } }));
    assert.equal(findGatewayClient(undefined, cj), undefined, bad);
    fs.writeFileSync(cj, JSON.stringify({ mcpServers: { connectors: { type: 'http', url: 'https://mac-mini:8443/mcp', headersHelper: '/x/h.sh' } } }));
    assert.equal(findGatewayClient({ url: bad }, cj), undefined, bad);
  }
  assert.deepEqual(findGatewayClient({ url: 'http://127.0.0.1:9' }, cj), { mcpUrl: 'http://127.0.0.1:9/mcp', headersHelper: '/x/h.sh' });
});

test("the gateway caller never follows a redirect with the token, and won't send it in the clear", async () => {
  const headers = async () => ({ Authorization: 'Bearer secret-token' });
  const down = downgradeFetch('https://mac-mini:8443/mcp');
  await assert.rejects(gatewayCaller({ mcpUrl: 'https://mac-mini:8443/mcp', headers, fetch: down.fetch })('linear__get_issue', { id: 'x' }));
  assert.equal(down.inits[0]!.redirect, 'error');
  assert.deepEqual(down.leaked, []);
  const t = await redirectTrap();
  try {
    await assert.rejects(gatewayCaller({ mcpUrl: `${t.url}/mcp`, headers })('linear__get_issue', { id: 'x' }));
    assert.deepEqual(t.hits, []);
  } finally {
    await t.close();
  }
  let fetched = 0;
  const fake = (async () => {
    fetched++;
    return new Response('{}');
  }) as unknown as typeof fetch;
  await assert.rejects(gatewayCaller({ mcpUrl: 'http://mac-mini:8443/mcp', headers, fetch: fake })('linear__get_issue', { id: 'x' }), /plain http/);
  assert.equal(fetched, 0);
});
