// The Connectors gateway's tools, called as the runner itself: Linear
// (linear-tasks.ts), the Fast Lane (fast-lane.ts) and naming where a held
// Slack call goes (gateway-approvals.ts).
//
// The gateway speaks MCP over HTTP: stateless tool calls, with the
// Authorization header the main Claude login's `headersHelper` prints.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { plainShell } from './system-tools.ts';
import { credentialUrlProblem } from './secure-url.ts';

const TIMEOUT_MS = 30_000;

export type CallTool = (name: string, args: Record<string, unknown>) => Promise<string>;

// Calls one of the gateway's tools and gives back its text. The answer is
// JSON or a one-event SSE stream, depending on the gateway's mood.
//
// The headers are the gateway's token: only to https, or plain http to this
// Mac (secure-url.ts), and never a redirect, so a 307 can't send the call on
// somewhere else. The gateway's sign-in pages are links Mike opens in his
// browser, never followed from here.
export function gatewayCaller(opts: { mcpUrl: string; headers: () => Promise<Record<string, string>>; fetch?: typeof fetch }): CallTool {
  const f = opts.fetch ?? fetch;
  const problem = credentialUrlProblem(opts.mcpUrl);
  let id = 0;
  return async (name, args) => {
    if (problem) throw new Error(`The Connectors gateway URL ${problem}.`);
    const res = await f(opts.mcpUrl, {
      method: 'POST',
      headers: { ...(await opts.headers()), 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method: 'tools/call', params: { name, arguments: args } }),
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`the gateway answered ${res.status}`);
    const msg = parseRpc(await res.text());
    if (msg.error) throw new Error(msg.error.message ?? 'the gateway gave an error');
    const text = (msg.result?.content ?? []).filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n');
    if (msg.result?.isError) throw new Error(signInLine(text) ?? (text.slice(0, 300) || 'the gateway gave an error'));
    return text;
  };
}

type RpcMessage = { result?: { content?: { type: string; text?: string }[]; structuredContent?: unknown; isError?: boolean }; error?: { message?: string } };

export function parseRpc(body: string): RpcMessage {
  const t = body.trim();
  if (t.startsWith('{')) return JSON.parse(t) as RpcMessage;
  // SSE: the last `data:` line is the answer.
  const data = t.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim());
  if (!data.length) throw new Error("the gateway's answer wasn't JSON");
  return JSON.parse(data[data.length - 1]!) as RpcMessage;
}

// "Notion needs signing in again..." is worth showing as it is.
function signInLine(text: string): string | undefined {
  const line = text.split('\n').find((l) => /sign(ed)? in|sign_in/i.test(l));
  return line?.trim().slice(0, 300);
}

// The Authorization header the main login's connectors entry gets, from
// its headersHelper (install-clients.sh writes one that reads the token
// from the Keychain). The helper prints a JSON object of headers.
export function helperHeaders(command: string): () => Promise<Record<string, string>> {
  return () =>
    new Promise((resolve, reject) => {
      const [sh, ...shArgs] = plainShell();
      execFile(sh, [...shArgs, command], { timeout: 10_000 }, (err, stdout) => {
        if (err) return reject(new Error('the connectors headers helper failed'));
        try {
          const h = JSON.parse(stdout) as Record<string, unknown>;
          resolve(Object.fromEntries(Object.entries(h).filter((e): e is [string, string] => typeof e[1] === 'string')));
        } catch {
          reject(new Error("the connectors headers helper didn't print JSON"));
        }
      });
    });
}

// The headers helper for another of the gateway's agents. install-clients.sh
// writes one headers.sh that takes the agent id as its last word, so the
// main login's command with that word swapped reads that agent's token.
export function helperForAgent(mainHelper: string, agentId: string): string | undefined {
  if (!/^[a-z0-9-]+$/.test(agentId)) return undefined;
  const m = /^(.*headers\.sh['"]?)\s+\S+\s*$/.exec(mainHelper.trim());
  return m ? `${m[1]} ${agentId}` : undefined;
}

// The gateway's MCP URL and headers helper from the main login's
// ~/.claude.json, as connectors.ts finds its base. runner.json's
// connectors.headersHelper wins for the helper.
export function findGatewayClient(raw: { url?: unknown; enabled?: unknown; headersHelper?: unknown } | undefined, claudeJsonPath: string): { mcpUrl: string; headersHelper: string } | undefined {
  if (raw?.enabled === false) return undefined;
  let entry: { url?: unknown; headersHelper?: unknown } | undefined;
  try {
    entry = (JSON.parse(fs.readFileSync(claudeJsonPath, 'utf8')) as { mcpServers?: Record<string, { url?: unknown; headersHelper?: unknown }> })?.mcpServers?.connectors;
  } catch {
    entry = undefined;
  }
  const url = typeof raw?.url === 'string' && raw.url.trim() ? raw.url.trim() : entry?.url;
  const helper = typeof raw?.headersHelper === 'string' && raw.headersHelper.trim() ? raw.headersHelper.trim() : entry?.headersHelper;
  if (typeof url !== 'string' || typeof helper !== 'string' || !url || !helper) return undefined;
  // Its calls carry the token the helper prints (secure-url.ts).
  if (credentialUrlProblem(url)) return undefined;
  try {
    const u = new URL(url);
    // A bare base (https://host:8443) means its /mcp.
    const mcpUrl = u.pathname === '/' ? new URL('/mcp', u).href : u.href;
    return { mcpUrl, headersHelper: helper };
  } catch {
    return undefined;
  }
}
