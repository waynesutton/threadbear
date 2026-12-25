// Before handing out or taking a pending command, check the key or token
// that queued it. Cloud wake and archive checks use the same decision.
import { listOwnerKeys, sha256 } from './lib';
import type { QueryCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';

// A command a runner or the backend queued (relay.ts queueCommand and
// boxes.ts mark theirs from: 'mac'; a box's save is the backend's own), so
// no phone or browser token stands behind it. A phone's args never carry
// `from` (phone.ts's validators), and every phone or browser command keeps
// its token (issuerTokenId): one with neither is a phone's from before that
// (7 Dec 2026), whose sender can't be checked. This copy's own backend
// callers mark theirs: an outside agent's carry `agent` (mcp.ts from, which
// the runner reads in outside-agents.ts), Tasks' and a webhook's carry
// from: { backend } (tasks.ts with a runner key, webhooks.ts).
export function queuedByBackend(c: { kind: string; args?: unknown }): boolean {
  const a = c.args as { from?: unknown; agent?: unknown } | undefined;
  const from = a?.from;
  const agent = a?.agent;
  return from === 'mac' || c.kind === 'save' || (typeof from === 'object' && from !== null && 'backend' in from) || (typeof agent === 'object' && agent !== null && 'keyId' in agent);
}

export const SENDER_GONE_NOTE = 'The phone or browser that sent it was signed out before its runner took it.';
export const SENDER_UNKNOWN_NOTE = "It was sent before Threadbear kept which phone or browser sent what, so it can't be checked: send it again.";

const OWNER_GONE_NOTE = 'The owner key that sent this command is no longer active. Send it again.';
const OWNER_UNKNOWN_NOTE = 'This command predates owner key tracking. Send it again.';

export async function isActiveOwnerHash(hash: string): Promise<boolean> {
  for (const key of listOwnerKeys()) {
    if (key && (await sha256(key)) === hash) return true;
  }
  return false;
}

const AGENT_KEY_GONE_NOTE = 'The outside agent key that sent it was revoked or ran out before its runner took it.';
const WEBHOOK_GONE_NOTE = 'The webhook that sent it was revoked or ran out before its runner took it.';

// This copy's: an outside agent's key and a webhook stand behind their own
// commands, as a phone's token does, and each has its own end (mcp.ts and
// webhooks.ts revoke). Undefined when the command names neither, else whether
// what it names is still good, with the note to fail it with when it isn't.
// Only their two backend callers write these marks (`agent`, and `from` with
// `webhook`), never a request. Not asked of one with an owner key behind it.
export async function ownSender(ctx: Pick<QueryCtx, 'db'>, c: { args?: unknown }): Promise<{ gone?: string } | undefined> {
  const a = c.args as { from?: { backend?: unknown }; agent?: { keyId?: unknown }; webhook?: { hookId?: unknown } } | undefined;
  const good = (row: { revokedAt?: number; expiresAt?: number } | null) =>
    row !== null && row.revokedAt === undefined && (row.expiresAt === undefined || row.expiresAt >= Date.now());
  if (typeof a?.agent?.keyId === 'string') {
    const id = ctx.db.normalizeId('agentKeys', a.agent.keyId);
    return good(id ? await ctx.db.get('agentKeys', id) : null) ? {} : { gone: AGENT_KEY_GONE_NOTE };
  }
  if (a?.from?.backend === 'webhooks' && typeof a.webhook?.hookId === 'string') {
    const id = ctx.db.normalizeId('webhooks', a.webhook.hookId);
    return good(id ? await ctx.db.get('webhooks', id) : null) ? {} : { gone: WEBHOOK_GONE_NOTE };
  }
  return undefined;
}

// A box's own save is the only command without a sender. Never attribute
// an old row to whichever key happens to be current at upgrade time.
export async function senderGone(ctx: Pick<QueryCtx, 'db'>, c: Doc<'commands'>): Promise<string | undefined> {
  if (c.issuerTokenId === undefined) {
    if (c.kind === 'save') return undefined;
    if (!queuedByBackend(c)) return SENDER_UNKNOWN_NOTE;
    if (!c.issuerOwnerHash) {
      const own = await ownSender(ctx, c);
      return own ? own.gone : OWNER_UNKNOWN_NOTE;
    }
    return (await isActiveOwnerHash(c.issuerOwnerHash)) ? undefined : OWNER_GONE_NOTE;
  }
  const id = ctx.db.normalizeId('tokens', c.issuerTokenId);
  const t = id ? await ctx.db.get('tokens', id) : null;
  // As lib.ts checkPhoneToken: good until the moment after it expires.
  return t && !t.revokedAt && t.expiresAt >= Date.now() ? undefined : SENDER_GONE_NOTE;
}
