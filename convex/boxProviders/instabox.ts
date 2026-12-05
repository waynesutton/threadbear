// InstaBox (https://instabox.sh), a third provider for virtual runners beside
// Fly and Prime. Runs in Convex's default runtime and in the runner's tests
// alike (plain fetch, no Node or Convex imports).
//
// Endpoints read from https://api.instabox.sh/v1/openapi.json and
// https://instabox.sh/docs/api.md on 5 Dec 2026, all under
// https://api.instabox.sh with `X-API-Key: $INSTABOX_API_KEY`:
//   POST   /v1/machines                 create (202, an operation naming machineId)
//   GET    /v1/machines?metadata=k:v    list by tag (repeatable, ANDed; cursor pages)
//   GET    /v1/machines/{id}            one machine's state
//   POST   /v1/machines/{id}/suspend    pause, memory and processes kept (202)
//   POST   /v1/machines/{id}/resume     resume where it left off (202)
//   DELETE /v1/machines/{id}            delete (202), needs X-Confirm-Delete
//   GET    /v1/operations/{id}?wait=25s long poll until a change ends
//
// What InstaBox does differently from Fly, and what this file does about it:
// - A machine can't be made from an OCI image. The image is imported once as
//   a snapshot (`instabox snapshot import`, docs/virtual-runners.md), and a
//   box is made from `snapshotId`. The virtual runner's `image` is that
//   snapshot's id (sn_...), never its name: a name can be given to another
//   snapshot later, an id can't.
// - A machine pauses itself after 30 idle minutes by default, and a quiet
//   outbound connection to Convex can look idle. Every box is made with
//   `autoSuspendAfterSeconds: 0` (off) and `maxRunMinutes: -1` (no cap), so
//   only Threadbear's own sleep pauses it. The free plan refuses 0: a
//   virtual runner needs Pro or higher.
// - Sizes are the plan's fixed list (2 vCPU / 4 GiB is the smallest): any
//   other is refused here rather than rounded up, so what a runner says its
//   boxes are is what's billed. No disk size and no region can be named.
// - Create, pause, resume and delete answer 202 with an operation. Create
//   waits one short long poll, to say why a box that failed at once did.
//   Pause and resume wait for the operation to end.
// - Every lifecycle call needs an `Idempotency-Key`, and a delete needs
//   `X-Confirm-Delete` naming the machine.
// - The image's ENTRYPOINT runs as a systemd unit, which doesn't get the
//   machine's `env`: the box image reads /run/instabox/env/env itself
//   (runner/box/entrypoint.sh).
// - InstaBox documents no variable holding the machine's own id inside it,
//   so `machineIdEnv` is left out, as for Prime.
import { accountEnvSuffix, buildPrimeEgressAllowlist } from './prime';
import { call, IDEMPOTENCY_TAG, isInstaboxPinnedImage, notFound, ProviderError } from './types';
import type { BoxProvider, CreateSpec, Fetch, ListedBox, ProviderBoxState } from './types';

export const INSTABOX_API = 'https://api.instabox.sh';

// The sizes InstaBox sells (https://instabox.sh/docs/machines/sizes): Pro
// has the first three, Builder the fourth as well, Team all five. Which a
// workspace may make is its `allowedSpecs` (GET /v1/orgs).
export const INSTABOX_SPECS: readonly { cpus: number; memoryMb: number }[] = [
  { cpus: 2, memoryMb: 4096 },
  { cpus: 4, memoryMb: 8192 },
  { cpus: 8, memoryMb: 16384 },
  { cpus: 16, memoryMb: 32768 },
  { cpus: 32, memoryMb: 65536 },
];
export const INSTABOX_SMALLEST = INSTABOX_SPECS[0]!;

/** Whether InstaBox sells a machine of exactly this size (on some plan). */
export function isInstaboxSpec(cpus: number, memoryMb: number): boolean {
  return INSTABOX_SPECS.some((s) => s.cpus === cpus && s.memoryMb === memoryMb);
}

export const INSTABOX_SPEC_HELP = 'InstaBox sizes are 2 vCPU / 4 GiB, 4 / 8, 8 / 16, 16 / 32 and 32 / 64 (which ones depends on the plan)';

export type InstaboxOptions = {
  token: string;
  // Pass `null` for no network policy (open egress); omit for the default allowlist.
  egressAllowlist?: string[] | null;
  baseUrl?: string;
  fetch?: Fetch;
  // Each HTTP call's deadline (types.ts call).
  timeoutMs?: number;
  // How long one long poll of an operation waits, in seconds (InstaBox caps
  // it at 30). Default: 25, or less when timeoutMs is shorter. 0: no wait.
  waitSeconds?: number;
  // How long create waits to hear of a failure at once. Default 10 s.
  createWaitSeconds?: number;
  // For tests: the Idempotency-Key of a pause, resume or delete.
  newKey?: () => string;
};

export type InstaboxMachine = {
  id: string;
  name?: string;
  state: string;
  metadata?: Record<string, string>;
  operationId?: string | null;
  autoSuspendAfterSeconds?: number | null;
  maxRunMinutes?: number;
  spec?: { vcpus?: number; memMiB?: number; persistentDiskGiB?: number };
  runtime?: { ready?: boolean; processesPreserved?: boolean; hostUnreachable?: boolean };
};

type InstaboxErrorBody = { code?: string; message?: string; retryable?: boolean; retryAfterSeconds?: number; operationId?: string | null; hint?: string };

export type InstaboxOperation = {
  id: string;
  machineId?: string;
  type?: string;
  state: 'queued' | 'running' | 'succeeded' | 'failed' | string;
  phase?: string;
  error?: InstaboxErrorBody | null;
  machine?: InstaboxMachine | null;
};

type MachineList = { machines?: InstaboxMachine[]; nextCursor?: string | null };

/** An InstaBox refusal, with its `error.code`: branch on that, never the message (their docs). */
export class InstaboxError extends ProviderError {
  code: string;
  operationId?: string;
  constructor(method: string, path: string, status: number, body: string, code: string, operationId?: string) {
    super(method, path, status, body);
    this.code = code;
    if (operationId) this.operationId = operationId;
  }
}

const enc = encodeURIComponent;

/** InstaBox's machine states folded into the three BoxProvider knows. Deleted ones are dropped by list. */
export function instaboxState(state: string): ProviderBoxState {
  if (['creating', 'starting', 'running', 'resuming'].includes(state)) return 'running';
  if (state === 'suspending' || state === 'suspended') return 'paused';
  return 'stopped';
}

const isGone = (state: string): boolean => state === 'deleted' || state === 'deleting';

// A machine's name: 1 to 63 of a-z, 0-9 and dashes, starting with a letter or digit.
export function instaboxName(name: string): string {
  const clean = name
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 63)
    .replace(/-+$/, '');
  return clean || 'tb-box';
}

const DOMAIN = /^(?:\*\.)?[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const CIDR = /^(?:[0-9]{1,3}(?:\.[0-9]{1,3}){3}|[0-9a-f:]+:[0-9a-f:]*)(?:\/[0-9]{1,3})?$/i;

/**
 * An allowlist as InstaBox's `networkPolicy` (https://instabox.sh/docs/machines/sizes,
 * `networkPolicy`): names go to `allowDomains` (at most 100), addresses and
 * ranges to `allowCidrs` (at most 50). Anything else is left out.
 */
export function instaboxNetworkPolicy(allowlist: readonly string[]): { outbound: 'restricted'; allowDomains: string[]; allowCidrs: string[] } {
  const domains = new Set<string>();
  const cidrs = new Set<string>();
  for (const raw of allowlist) {
    const entry = raw.trim().toLowerCase();
    if (!entry) continue;
    if (CIDR.test(entry)) cidrs.add(entry);
    else if (DOMAIN.test(entry)) domains.add(entry);
  }
  return { outbound: 'restricted', allowDomains: Array.from(domains).slice(0, 100), allowCidrs: Array.from(cidrs).slice(0, 50) };
}

function parseEgressEnv(raw: string | undefined): string[] | null | undefined {
  const trimmed = raw?.trim();
  if (!trimmed) return undefined;
  if (trimmed === '*' || trimmed.toLowerCase() === 'off' || trimmed.toLowerCase() === 'none' || trimmed.toLowerCase() === 'open') return null;
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * The InstaBox adapter from a deployment's environment: INSTABOX_API_KEY (or
 * INSTABOX_API_KEY_<ACCOUNT>) and INSTABOX_EGRESS_ALLOWLIST (extra names
 * beside the default ones, or `open` for no network policy).
 */
export function instaboxFromEnv(env: Record<string, string | undefined>, _memoryMb: number, fetchImpl?: Fetch, timeoutMs?: number, accountKey?: string): BoxProvider {
  const suffix = accountEnvSuffix(accountKey);
  const keyName = `INSTABOX_API_KEY${suffix}`;
  const token = env[keyName]?.trim();
  if (!token) throw new Error(`${keyName} must be set on this deployment for an InstaBox virtual runner`);
  const egressAllowlist = parseEgressEnv(env.INSTABOX_EGRESS_ALLOWLIST);
  return instaboxProvider({
    token,
    ...(egressAllowlist !== undefined ? { egressAllowlist } : {}),
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
    ...(timeoutMs ? { timeoutMs } : {}),
  });
}

/** Hides the API key wherever it might show: the key itself, and anything shaped like one (ibk_...). */
export function scrubInstaboxSecret(text: string, token: string): string {
  let out = text;
  if (token && out.includes(token)) out = out.split(token).join('[redacted]');
  return out.replace(/\bib[ka]_[A-Za-z0-9_-]{16,}/g, 'ibk_[redacted]');
}

const BILLING: readonly string[] = ['credit_exhausted', 'spend_limit_reached', 'subscription_required', 'payment_method_required', 'payment_failed', 'early_allowance_ended'];
const CREDENTIAL: readonly string[] = ['missing_key', 'malformed_key', 'invalid_key', 'expired_key', 'revoked_key', 'unauthenticated', 'api_key_expired', 'api_key_revoked'];
export const INSTABOX_SCOPES = 'machines:read, machines:write, machines:delete and images:read';

function errorBody(body: string): InstaboxErrorBody {
  try {
    const parsed = JSON.parse(body) as { error?: InstaboxErrorBody } | null;
    if (parsed && typeof parsed.error === 'object' && parsed.error) return parsed.error;
  } catch {
    // Not JSON: a proxy's page, or nothing.
  }
  return {};
}

// What a refusal means for a virtual runner, in words someone setting one up
// can act on. A refusal InstaBox marks retryable becomes a 503, so the
// service tries it again (types.ts transient), whatever status it came with.
function explain(method: string, path: string, status: number, err: InstaboxErrorBody, raw: string, token: string): InstaboxError {
  const code = err.code ?? '';
  const said = scrubInstaboxSecret((err.message ?? raw).trim(), token).slice(0, 200);
  const at = path.split('?')[0]!;
  const make = (st: number, text: string) => new InstaboxError(method, at, st, text, code, err.operationId ?? undefined);
  if (status === 401 || CREDENTIAL.includes(code)) return make(401, `InstaBox refused the API key (${code || status}): make a new one at https://dashboard.instabox.sh/api-keys and save it in Settings, Runners`);
  if (code === 'missing_scope' || code === 'insufficient_scope') return make(403, `The InstaBox API key is missing a scope it needs (${INSTABOX_SCOPES}): ${said}`);
  if (status === 402 || BILLING.includes(code)) return make(402, `InstaBox's billing stopped this (${code || status}): check the plan and credits at https://dashboard.instabox.sh (${said})`);
  if (code === 'spec_not_allowed') return make(400, `InstaBox doesn't offer that size here: ${INSTABOX_SPEC_HELP}, and a box made from a snapshot can only be the size the snapshot was saved at (${said})`);
  if (code === 'quota_exceeded') return make(429, `An InstaBox limit was reached: ${said}`);
  if (err.retryable === true && status < 500 && status !== 408 && status !== 429) return make(503, `${code}: ${said}`);
  return make(status, code ? `${code}: ${said}` : said);
}

export function instaboxProvider(opts: InstaboxOptions): BoxProvider {
  const base = (opts.baseUrl ?? INSTABOX_API).replace(/\/$/, '');
  const rawFetch: Fetch = opts.fetch ?? ((url, init) => fetch(url, init));
  // Never follow a redirect with the API key in a header.
  const fetchImpl: Fetch = (url, init) => rawFetch(url, { ...init, redirect: 'error' });
  const auth = { 'x-api-key': opts.token };
  const newKey = opts.newKey ?? (() => `tb-${crypto.randomUUID()}`);
  // A long poll must end before the call's own deadline does.
  const roomSeconds = opts.timeoutMs ? Math.floor((opts.timeoutMs - 5_000) / 1000) : 25;
  const waitSeconds = Math.max(0, Math.min(opts.waitSeconds ?? 25, 30, roomSeconds));
  const createWaitSeconds = Math.max(0, Math.min(opts.createWaitSeconds ?? 10, waitSeconds));

  async function api<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    try {
      return await call<T>(fetchImpl, method, base, path, { ...auth, ...headers }, body, opts.timeoutMs);
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      if (e.status === 0) throw new ProviderError(method, path.split('?')[0]!, 0, scrubInstaboxSecret(e.body, opts.token));
      throw explain(method, path, e.status, errorBody(e.body), e.body, opts.token);
    }
  }

  async function machines(tags: Record<string, string>): Promise<InstaboxMachine[]> {
    // `metadata=key:value`, split at the first colon; all terms must match.
    const terms = Object.entries(tags).map(([k, v]) => `metadata=${enc(`${k}:${v}`)}`);
    const out: InstaboxMachine[] = [];
    let cursor: string | null | undefined;
    // A page cap, so a server that keeps naming a next page can't loop this forever.
    for (let page = 0; page < 20; page++) {
      const q = [...terms, ...(cursor ? [`cursor=${enc(cursor)}`] : [])].join('&');
      const res = await api<MachineList>('GET', `/v1/machines${q ? `?${q}` : ''}`);
      for (const m of res?.machines ?? []) {
        if (isGone(m.state)) continue;
        // Filtered here too: a server that ignored a term mustn't hand over someone else's box.
        if (Object.entries(tags).every(([k, v]) => m.metadata?.[k] === v)) out.push(m);
      }
      if (!res?.nextCursor) break;
      cursor = res.nextCursor;
    }
    return out;
  }

  async function machine(id: string): Promise<InstaboxMachine | null> {
    try {
      const m = await api<InstaboxMachine>('GET', `/v1/machines/${enc(id)}`);
      return m && !isGone(m.state) ? m : null;
    } catch (e) {
      if (notFound(e)) return null;
      throw e;
    }
  }

  const operation = (id: string, wait: number) => api<InstaboxOperation>('GET', `/v1/operations/${enc(id)}${wait > 0 ? `?wait=${wait}s` : ''}`);

  function failed(op: InstaboxOperation, method: string, path: string): InstaboxError {
    const err = op.error ?? {};
    // A failed operation carries no HTTP status: its code says whether to try again.
    return explain(method, path, err.retryable ? 503 : 500, err, err.message ?? `the ${op.type ?? 'operation'} failed`, opts.token);
  }

  const toListed = (m: InstaboxMachine): ListedBox => ({ providerBoxId: m.id, state: instaboxState(m.state), tags: { ...(m.metadata ?? {}) } });

  // Pause or resume: ask, then wait for the operation to end. At most three
  // requests (boxService.ts REQUESTS): the ask, a read if it's refused, the wait.
  async function change(id: string, verb: 'suspend' | 'resume', target: ProviderBoxState): Promise<void> {
    const path = `/v1/machines/${enc(id)}/${verb}`;
    let opId: string | undefined;
    try {
      const op = await api<InstaboxOperation>('POST', path, undefined, { 'idempotency-key': newKey() });
      if (op?.state === 'succeeded') return;
      if (op?.state === 'failed') throw failed(op, 'POST', path);
      opId = op?.id;
    } catch (e) {
      // Gone: the caller hears 404. Anything else may be "already there" or
      // "another change is running": the machine itself says which.
      if (notFound(e) || !(e instanceof InstaboxError) || !['operation_conflict', 'machine_not_running', 'idempotency_conflict'].includes(e.code)) throw e;
      const now = await machine(id);
      if (!now) throw new InstaboxError('POST', path, 404, `machine ${id} is gone`, 'not_found');
      if (instaboxState(now.state) === target && !now.operationId) return;
      opId = now.operationId ?? e.operationId;
      if (!opId) throw e;
    }
    if (!opId) throw new ProviderError('POST', path, 502, `InstaBox named no operation for the ${verb}`);
    const done = await operation(opId, waitSeconds);
    if (done.state === 'failed') throw failed(done, 'POST', path);
    // Still going after the wait: the caller tries again, and finds it done or waits on.
    if (done.state !== 'succeeded') throw new ProviderError('POST', path, 408, `the ${verb} of ${id} is still ${done.phase ?? done.state} after ${waitSeconds} s`);
    // Another change's operation ended, not this one's: say so if it left the machine elsewhere.
    if (done.machine && instaboxState(done.machine.state) !== target) throw new ProviderError('POST', path, 503, `machine ${id} is ${done.machine.state} after its ${done.type ?? 'change'}, not ${target}`);
  }

  return {
    name: 'instabox',
    caps: { pause: true, egressAllowlist: true, snapshots: true },

    async create(spec: CreateSpec): Promise<{ providerBoxId: string }> {
      // Only a snapshot named by its id gets a box and its boot token (boxImage.ts).
      if (!isInstaboxPinnedImage(spec.image)) throw new ProviderError('POST', '/v1/machines', 400, `not made: ${spec.image.slice(0, 120)} isn't an InstaBox snapshot id (sn_...). Import the box image as a snapshot and give its id, not its name`);
      if (!isInstaboxSpec(spec.cpus, spec.memoryMb)) throw new ProviderError('POST', '/v1/machines', 400, `not made: ${spec.cpus} vCPU / ${spec.memoryMb} MB isn't a size InstaBox sells. ${INSTABOX_SPEC_HELP}`);
      const idemKey = spec.idempotencyKey.slice(0, 180);
      const idem = { [IDEMPOTENCY_TAG]: idemKey };
      const usable = (found: InstaboxMachine[]): { providerBoxId: string } | undefined => {
        const live = found.find((m) => instaboxState(m.state) !== 'stopped');
        if (live) return { providerBoxId: live.id };
        // An earlier create of this attempt failed and left its machine
        // stopped: the same key would only replay that failure (their docs),
        // so this attempt is over and the reaper takes the machine.
        if (found[0]) throw new ProviderError('POST', '/v1/machines', 409, `an earlier create of this box left machine ${found[0].id} ${found[0].state}`);
        return undefined;
      };
      const existing = usable(await machines(idem));
      if (existing) return existing;

      // The default names and the deployment's own hosts (as for Prime), then any
      // extra ones as given: instaboxNetworkPolicy checks those, wildcards included.
      const allowlist = spec.egressAllowlist !== undefined ? spec.egressAllowlist : opts.egressAllowlist === null ? undefined : [...buildPrimeEgressAllowlist(spec.env.THREADBEAR_SYNC_URL), ...(opts.egressAllowlist ?? [])];
      const body: Record<string, unknown> = {
        name: instaboxName(spec.name),
        snapshotId: spec.image,
        vcpus: spec.cpus,
        memMiB: spec.memoryMb,
        // Off: an outbound connection to Convex that's quiet for a while
        // mustn't be taken for idle. Threadbear's own sleep pauses the box.
        autoSuspendAfterSeconds: 0,
        maxRunMinutes: -1,
        // The key owner's own Vault items have no business in a box.
        vault: false,
        // The boot token works once, for ten minutes (decision 5). The API
        // never returns `env` values, only their names.
        env: spec.env,
        metadata: { ...spec.tags, ...idem },
        ...(allowlist && allowlist.length > 0 ? { networkPolicy: instaboxNetworkPolicy(allowlist) } : {}),
      };
      let op: InstaboxOperation;
      try {
        op = await api<InstaboxOperation>('POST', '/v1/machines', body, { 'idempotency-key': `tb-create-${idemKey}`.replace(/[^\x21-\x7e]/g, '_') });
      } catch (e) {
        // The key was used for another body, or a create of this name is under way: the first one got there.
        if (e instanceof InstaboxError && (e.code === 'idempotency_conflict' || e.code === 'operation_conflict')) {
          const again = usable(await machines(idem));
          if (again) return again;
        }
        if (e instanceof InstaboxError && e.status === 403 && e.code === 'permission_denied') {
          throw new InstaboxError('POST', '/v1/machines', 403, `${e.body} A virtual runner's boxes turn InstaBox's idle pause off, which needs the Pro plan or higher.`, e.code);
        }
        throw e;
      }
      if (!op?.machineId) throw new ProviderError('POST', '/v1/machines', 502, 'InstaBox answered a create without a machine id');
      if (op.state === 'failed') throw failed(op, 'POST', '/v1/machines');
      // One short wait, to say why a box that failed at once did (no room on
      // any host, a size the snapshot can't take). A slow one is left to boot.
      if (op.state !== 'succeeded' && createWaitSeconds > 0 && op.id) {
        const later = await operation(op.id, createWaitSeconds).catch(() => undefined);
        if (later?.state === 'failed') throw failed(later, 'POST', '/v1/machines');
      }
      return { providerBoxId: op.machineId };
    },

    async list(tags: Record<string, string>): Promise<ListedBox[]> {
      return (await machines(tags)).map(toListed);
    },

    async get(id: string): Promise<ListedBox | null> {
      const m = await machine(id);
      return m ? toListed(m) : null;
    },

    pause: (id: string) => change(id, 'suspend', 'paused'),

    resume: (id: string) => change(id, 'resume', 'running'),

    async destroy(id: string): Promise<void> {
      try {
        // X-Confirm-Delete names the machine, so a wrong id deletes nothing.
        await api('DELETE', `/v1/machines/${enc(id)}`, undefined, { 'idempotency-key': newKey(), 'x-confirm-delete': id });
      } catch (e) {
        if (!notFound(e)) throw e;
      }
    },
  };
}
