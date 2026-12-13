// Prime Intellect Sandboxes (https://docs.primeintellect.ai/sandboxes/overview),
// the second provider for virtual runners beside Fly. Runs in Convex's default
// runtime and in the runner's tests alike (plain fetch, no Node or Convex imports).
//
// Endpoints verified against https://api.primeintellect.ai/api/v1/sandbox/openapi.json,
// all under https://api.primeintellect.ai/api/v1/sandbox with
// `Authorization: Bearer $PRIME_API_KEY`:
//   POST   /                       create sandbox (201, native idempotency_key)
//   GET    /                       list sandboxes (?is_active=true&per_page=1000&labels=k=v&cursor=...)
//   GET    /{sandbox_id}           one sandbox's status
//   POST   /{sandbox_id}/pause     async pause (202 -> poll GET until PAUSED)
//   POST   /{sandbox_id}/resume    async resume (202 -> poll GET until RUNNING)
//   DELETE /{sandbox_id}           delete sandbox
//   DELETE /                       bulk delete by labels or sandbox_ids
//   POST   /status:batchGet        batch status (up to 100 sandbox_ids)
//   GET    /{sandbox_id}/logs      sandbox logs
//   GET    /{sandbox_id}/error-context  error details
//
// Critical Prime behaviors baked in here:
// - `disk_size_gb` is always sent explicitly (overview docs say 5 GiB default,
//   OpenAPI schema says 32 GiB default).
// - `timeout_minutes` is set to `-1` (negative disables lifetime deadline;
//   paused time otherwise counts toward timeout).
// - `idle_timeout_minutes` is NEVER sent: outbound WebSockets to Convex do not
//   count as Prime activity and would be reaped if idle timeout were enabled.
// - Boot token and sync URL go in `secrets` (encrypted at rest, never returned
//   by GET/LIST), not `environment_vars`.
// - `start_command` launches `/usr/local/bin/threadbear-box` as a one-shot
//   process so the sandbox runs the runner at boot and stops if it exits
//   (matching Fly's `restart: no`).
// - `machineIdEnv` is omitted: Prime does not document a sandbox-ID env var
//   inside the container; Threadbear's box service handles absent machineIdEnv.
import { call, IDEMPOTENCY_TAG, isPrimePinnedImage, notFound, ProviderError } from './types';
import type { BoxProvider, CreateSpec, Fetch, ListedBox, ProviderBoxState } from './types';

export const PRIME_API = 'https://api.primeintellect.ai/api/v1/sandbox';
export const PRIME_DEFAULT_DISK_GB = 10;
export const PRIME_MEMORY_STEP_MB = 128;
export const PRIME_MAX_CPUS = 16;
export const PRIME_MAX_MEMORY_MB = 65536;
export const PRIME_DEFAULT_START_COMMAND = { executable: '/usr/local/bin/threadbear-box', args: [] as string[] };

// Default outbound allowlist for Prime sandboxes: Convex deployment host is
// added dynamically from THREADBEAR_SYNC_URL at create time.
export const PRIME_BASE_EGRESS_ALLOWLIST: readonly string[] = [
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'codeload.github.com',
  'api.anthropic.com',
  'claude.ai',
  'platform.claude.com',
  'api.openai.com',
  'registry.npmjs.org',
  'pypi.org',
  'files.pythonhosted.org',
];

export type PrimeStartCommand = { executable: string; args?: string[] } | string | null;

export type PrimeOptions = {
  token: string;
  teamId?: string;
  diskGb?: number;
  // Pass `null` to omit `network_allowlist` (unrestricted egress); omit for default allowlist.
  egressAllowlist?: string[] | null;
  // Override the boot command; omit for `/usr/local/bin/threadbear-box`, pass `null` to omit.
  startCommand?: PrimeStartCommand;
  baseUrl?: string;
  fetch?: Fetch;
  // Each HTTP call's deadline (types.ts call).
  timeoutMs?: number;
  // Poll interval and overall deadline while waiting for async 202 pause/resume.
  pollMs?: number;
  pollTimeoutMs?: number;
};

export type PrimeSandboxStatus = 'PENDING' | 'PROVISIONING' | 'RUNNING' | 'PAUSED' | 'ERROR' | 'TERMINATED' | 'TIMEOUT';

export type PrimeSandboxResponse = {
  id: string;
  name?: string;
  dockerImage?: string;
  cpuCores?: number;
  memoryGB?: number;
  diskSizeGB?: number;
  status: string;
  labels?: string[];
  createdAt?: string;
  updatedAt?: string;
  startedAt?: string | null;
  terminatedAt?: string | null;
  exitCode?: number | null;
  errorType?: string | null;
  errorMessage?: string | null;
};

type PrimeListResponse = {
  sandboxes: PrimeSandboxResponse[];
  total?: number;
  page?: number;
  per_page?: number;
  has_next?: boolean;
  next_cursor?: string | null;
};

type PrimeBatchStatusEntry = {
  sandbox_id?: string;
  sandboxId?: string;
  status: string;
  error_type?: string | null;
  errorType?: string | null;
  error_message?: string | null;
  errorMessage?: string | null;
};

type PrimeBatchStatusResponse = {
  // Live Prime API returns an array of `{ sandbox_id, status, error_type, error_message }`.
  // Support a record map too for older mocks/shapes.
  statuses: PrimeBatchStatusEntry[] | Record<string, PrimeBatchStatusEntry>;
};

export interface PrimeBoxProvider extends BoxProvider {
  batchStatus(ids: string[]): Promise<Record<string, { state: ProviderBoxState; rawStatus: string; errorType?: string | null; errorMessage?: string | null }>>;
  bulkDeleteByLabels(tags: Record<string, string>): Promise<{ deleted: number; failed: number }>;
  logs(id: string): Promise<string>;
  errorContext(id: string): Promise<{ status: string; errorType?: string | null; errorMessage?: string | null }>;
}

const enc = encodeURIComponent;

/** Prime's sandbox statuses folded into the three states BoxProvider knows. */
export function primeState(status: string): ProviderBoxState {
  const s = status.toUpperCase();
  if (s === 'PENDING' || s === 'PROVISIONING' || s === 'RUNNING') return 'running';
  if (s === 'PAUSED') return 'paused';
  return 'stopped';
}

/** Encodes Threadbear key/value tags into Prime `string[]` labels (`k=v`). */
export function encodePrimeLabels(tags: Record<string, string>): string[] {
  return Object.keys(tags)
    .sort()
    .map((k) => `${k}=${tags[k]}`);
}

/** Decodes Prime `k=v` labels back into a tag record, ignoring non-pair labels. */
export function decodePrimeLabels(labels: string[] | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const label of labels ?? []) {
    const eq = label.indexOf('=');
    if (eq <= 0) continue;
    out[label.slice(0, eq)] = label.slice(eq + 1);
  }
  return out;
}

const ACCOUNT_KEY_RE = /^[a-zA-Z0-9_-]{1,32}$/;
const EGRESS_ENTRY_RE = /^[a-z0-9._:/-]{1,253}$/i;

/**
 * Builds the default Prime egress allowlist by combining the base developer
 * domains with the Convex deployment host(s) derived from `syncUrl`.
 */
export function buildPrimeEgressAllowlist(syncUrl?: string, extra?: readonly string[]): string[] {
  const hosts = new Set<string>(PRIME_BASE_EGRESS_ALLOWLIST);
  if (syncUrl) {
    try {
      const host = new URL(syncUrl).hostname.toLowerCase();
      if (host && EGRESS_ENTRY_RE.test(host)) {
        hosts.add(host);
        // Include sibling .convex.site / .convex.cloud host for HTTP actions & uploads.
        if (host.endsWith('.convex.cloud')) hosts.add(host.replace(/\.convex\.cloud$/, '.convex.site'));
        else if (host.endsWith('.convex.site')) hosts.add(host.replace(/\.convex\.site$/, '.convex.cloud'));
      }
    } catch {
      // Unparseable URL: keep base allowlist.
    }
  }
  for (const h of extra ?? []) {
    const clean = h.trim().toLowerCase();
    if (clean && EGRESS_ENTRY_RE.test(clean)) hosts.add(clean);
  }
  return Array.from(hosts);
}

/**
 * The extra names from a provider's own allowlist variable, with the host of
 * the deployment's CONVEX_SITE_URL added. A box uploads its save to a ticket
 * URL on that address (sync:iconUploadUrl), so with a custom HTTP Actions
 * domain there the upload is refused by the box's network policy, no save
 * ever lands and the box never sleeps (seen on InstaBox, 13 Dec 2026).
 * `null` (an open network) stays null.
 */
export function withSiteHost(extra: string[] | null | undefined, env: Record<string, string | undefined>): string[] | null | undefined {
  if (extra === null) return null;
  let host: string | undefined;
  try {
    host = env.CONVEX_SITE_URL?.trim() ? new URL(env.CONVEX_SITE_URL.trim()).hostname.toLowerCase() : undefined;
  } catch {
    host = undefined;
  }
  if (!host || !EGRESS_ENTRY_RE.test(host) || extra?.includes(host)) return extra;
  return [...(extra ?? []), host];
}

// Normalizes an optional account key into an env-var suffix (e.g. "2" -> "_2").
// Rejects malformed keys so arbitrary strings can never resolve unexpected env vars.
export function accountEnvSuffix(accountKey?: string): string {
  const trimmed = accountKey?.trim();
  if (!trimmed) return '';
  if (!ACCOUNT_KEY_RE.test(trimmed)) {
    throw new Error('accountKey must be 1 to 32 letters, numbers, underscores or dashes');
  }
  return `_${trimmed.toUpperCase().replace(/-/g, '_')}`;
}

function parseEgressEnv(raw: string | undefined): string[] | null | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed === '*' || trimmed.toLowerCase() === 'off' || trimmed.toLowerCase() === 'none') return null;
  return trimmed
    .split(',')
    .map((s) => s.trim())
    .filter((s) => Boolean(s) && EGRESS_ENTRY_RE.test(s));
}

/** The Prime adapter from a deployment's environment: PRIME_API_KEY (or PRIME_API_KEY_<ACCOUNT>), PRIME_TEAM_ID, PRIME_DISK_GB, PRIME_EGRESS_ALLOWLIST. */
export function primeFromEnv(
  env: Record<string, string | undefined>,
  _memoryMb: number,
  fetchImpl?: Fetch,
  timeoutMs?: number,
  accountKey?: string,
): PrimeBoxProvider {
  const suffix = accountEnvSuffix(accountKey);
  const keyName = `PRIME_API_KEY${suffix}`;
  const teamName = `PRIME_TEAM_ID${suffix}`;
  const token = env[keyName]?.trim() || (suffix ? undefined : env.PRIME_API_KEY?.trim());
  if (!token) throw new Error(`${keyName} must be set on this deployment for a Prime virtual runner`);
  const teamId = env[teamName]?.trim() || (!suffix ? env.PRIME_TEAM_ID?.trim() : undefined) || undefined;
  const rawDisk = Number(env.PRIME_DISK_GB);
  const diskGb = Number.isFinite(rawDisk) && rawDisk >= 1 ? rawDisk : undefined;
  const egressAllowlist = withSiteHost(parseEgressEnv(env.PRIME_EGRESS_ALLOWLIST), env);
  return primeProvider({
    token,
    ...(teamId ? { teamId } : {}),
    ...(diskGb !== undefined ? { diskGb } : {}),
    ...(egressAllowlist !== undefined ? { egressAllowlist } : {}),
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
    ...(timeoutMs ? { timeoutMs } : {}),
  });
}

function scrubSecret(text: string, token: string): string {
  let out = text;
  if (token && out.includes(token)) out = out.split(token).join('[redacted]');
  return out.replace(/\bpit_[A-Za-z0-9_-]{16,}/g, 'pit_[redacted]');
}

function friendlyPrimeError(e: unknown, token: string): unknown {
  if (!(e instanceof ProviderError)) return e;
  const cleanBody = scrubSecret(e.body, token);
  let detail = cleanBody;
  try {
    const parsed = JSON.parse(cleanBody) as { detail?: unknown; message?: unknown; error?: unknown };
    const picked = parsed.detail ?? parsed.message ?? parsed.error;
    if (typeof picked === 'string' && picked.trim()) detail = scrubSecret(picked.trim(), token);
  } catch {
    // Plain text error body.
  }
  if (e.status === 401 || e.status === 403) {
    return new ProviderError(
      'PRIME',
      'auth',
      e.status,
      `Prime API key was rejected or lacks sandbox permissions (${detail.slice(0, 160)})`,
    );
  }
  if (e.status === 402) {
    return new ProviderError(
      'PRIME',
      'billing',
      402,
      `Prime balance is empty: add funds at https://app.primeintellect.ai/dashboard/billing (${detail.slice(0, 160)})`,
    );
  }
  if (cleanBody !== e.body) {
    return new ProviderError('PRIME', 'api', e.status, detail);
  }
  return e;
}

const isGoneStatus = (status: string): boolean => {
  const s = status.toUpperCase();
  return s === 'TERMINATED' || s === 'TIMEOUT';
};

export function primeProvider(opts: PrimeOptions): PrimeBoxProvider {
  const base = (opts.baseUrl ?? PRIME_API).replace(/\/$/, '');
  const rawFetch: Fetch = opts.fetch ?? ((url, init) => fetch(url, init));
  // Never follow 3xx redirects when carrying an Authorization: Bearer token.
  const fetchImpl: Fetch = (url, init) => rawFetch(url, { ...init, redirect: 'error' });
  const headers = { authorization: `Bearer ${opts.token}` };
  const pollMs = opts.pollMs ?? 500;
  const pollTimeoutMs = opts.pollTimeoutMs ?? Math.min(opts.timeoutMs ?? 30_000, 35_000);

  async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
    try {
      return await call<T>(fetchImpl, method, base, path, headers, body, opts.timeoutMs);
    } catch (e) {
      throw friendlyPrimeError(e, opts.token);
    }
  }

  async function getRaw(id: string): Promise<PrimeSandboxResponse | null> {
    try {
      return await api<PrimeSandboxResponse>('GET', `/${enc(id)}`);
    } catch (e) {
      if (notFound(e)) return null;
      throw e;
    }
  }

  async function listRaw(tags: Record<string, string>): Promise<PrimeSandboxResponse[]> {
    const labelPairs = encodePrimeLabels(tags);
    const out: PrimeSandboxResponse[] = [];
    let cursor: string | null | undefined = undefined;
    // Cap pages defensively so a misbehaving server cannot loop forever.
    for (let page = 0; page < 50; page++) {
      const params: string[] = ['is_active=true', 'per_page=1000'];
      if (opts.teamId) params.push(`team_id=${enc(opts.teamId)}`);
      for (const l of labelPairs) params.push(`labels=${enc(l)}`);
      if (cursor) params.push(`cursor=${enc(cursor)}`);
      const res = await api<PrimeListResponse>('GET', `?${params.join('&')}`);
      for (const sb of res.sandboxes ?? []) {
        if (isGoneStatus(sb.status)) continue;
        const decoded = decodePrimeLabels(sb.labels);
        if (Object.entries(tags).every(([k, v]) => decoded[k] === v)) out.push(sb);
      }
      if (!res.has_next || !res.next_cursor) break;
      cursor = res.next_cursor;
    }
    return out;
  }

  async function pollForStatus(id: string, target: 'PAUSED' | 'RUNNING'): Promise<void> {
    const deadline = Date.now() + pollTimeoutMs;
    while (true) {
      const sb = await getRaw(id);
      if (!sb) throw new ProviderError('GET', `/${enc(id)}`, 404, `sandbox ${id} disappeared while waiting for ${target}`);
      const s = sb.status.toUpperCase();
      if (s === target) return;
      if (s === 'ERROR' || s === 'TERMINATED' || s === 'TIMEOUT') {
        const reason = sb.errorMessage || sb.errorType || s;
        throw new ProviderError('GET', `/${enc(id)}`, 500, `sandbox ${id} entered ${s} while waiting for ${target}: ${scrubSecret(reason, opts.token)}`);
      }
      if (Date.now() >= deadline) {
        throw new ProviderError('GET', `/${enc(id)}`, 408, `sandbox ${id} did not reach ${target} within ${pollTimeoutMs} ms (still ${s})`);
      }
      await new Promise((r) => setTimeout(r, Math.min(pollMs, Math.max(10, deadline - Date.now()))));
    }
  }

  const toListed = (sb: PrimeSandboxResponse): ListedBox => ({
    providerBoxId: sb.id,
    state: primeState(sb.status),
    tags: decodePrimeLabels(sb.labels),
  });

  return {
    name: 'prime',
    caps: { pause: true, egressAllowlist: true, snapshots: true },
    // Prime does not expose a documented sandbox-ID env var inside the box.

    async create(spec: CreateSpec): Promise<{ providerBoxId: string }> {
      if (!isPrimePinnedImage(spec.image)) {
        throw new ProviderError(
          'POST',
          '/',
          400,
          `not made: Prime image ${spec.image.slice(0, 120)} must use an immutable tag (prime/<owner>/<image>:<tag>, never :latest) or @sha256 digest`,
        );
      }
      const idemKey = spec.idempotencyKey.slice(0, 128);
      const idemTags = { [IDEMPOTENCY_TAG]: idemKey };
      const existing = await listRaw(idemTags);
      if (existing[0]) return { providerBoxId: existing[0].id };

      // Build network allowlist unless explicitly disabled (`egressAllowlist: null`).
      const allowlist =
        spec.egressAllowlist !== undefined
          ? spec.egressAllowlist
          : opts.egressAllowlist === null
            ? undefined
            : buildPrimeEgressAllowlist(spec.env.THREADBEAR_SYNC_URL, opts.egressAllowlist);

      const startCommand = opts.startCommand === undefined ? PRIME_DEFAULT_START_COMMAND : opts.startCommand;

      const body: Record<string, unknown> = {
        name: spec.name.slice(0, 100),
        docker_image: spec.image,
        cpu_cores: Math.max(1, Math.trunc(spec.cpus)),
        memory_gb: Number((spec.memoryMb / 1024).toFixed(3)),
        // Always set disk_size_gb explicitly because Prime docs and OpenAPI defaults disagree (5 vs 32 GiB).
        disk_size_gb: spec.diskGb ?? opts.diskGb ?? PRIME_DEFAULT_DISK_GB,
        // Negative timeout disables Prime's lifetime deadline (paused time otherwise counts toward timeout).
        // idle_timeout_minutes is intentionally omitted so outbound Convex WebSockets are never killed as idle.
        timeout_minutes: -1,
        // Encrypted at rest and never returned in GET/LIST responses.
        secrets: spec.env,
        labels: encodePrimeLabels({ ...spec.tags, ...idemTags }),
        idempotency_key: idemKey,
        ...(startCommand !== null ? { start_command: startCommand } : {}),
        ...(allowlist && allowlist.length > 0 ? { network_allowlist: allowlist } : {}),
        ...(opts.teamId ? { team_id: opts.teamId } : {}),
      };

      try {
        const created = await api<PrimeSandboxResponse>('POST', '', body);
        return { providerBoxId: created.id };
      } catch (e) {
        if (e instanceof ProviderError && e.status === 409) {
          const again = await listRaw(idemTags);
          if (again[0]) return { providerBoxId: again[0].id };
        }
        throw e;
      }
    },

    async list(tags: Record<string, string>): Promise<ListedBox[]> {
      return (await listRaw(tags)).map(toListed);
    },

    async get(id: string): Promise<ListedBox | null> {
      const sb = await getRaw(id);
      if (!sb || isGoneStatus(sb.status)) return null;
      return toListed(sb);
    },

    async pause(id: string): Promise<void> {
      try {
        await api('POST', `/${enc(id)}/pause`);
      } catch (e) {
        if (e instanceof ProviderError && e.status === 409) {
          const current = await getRaw(id);
          if (current?.status.toUpperCase() === 'PAUSED') return;
        }
        throw e;
      }
      await pollForStatus(id, 'PAUSED');
    },

    async resume(id: string): Promise<void> {
      try {
        await api('POST', `/${enc(id)}/resume`);
      } catch (e) {
        if (e instanceof ProviderError && e.status === 409) {
          const current = await getRaw(id);
          if (current?.status.toUpperCase() === 'RUNNING') return;
        }
        throw e;
      }
      await pollForStatus(id, 'RUNNING');
    },

    async destroy(id: string): Promise<void> {
      try {
        await api('DELETE', `/${enc(id)}`);
      } catch (e) {
        if (!notFound(e)) throw e;
      }
    },

    async batchStatus(ids: string[]) {
      const out: Record<string, { state: ProviderBoxState; rawStatus: string; errorType?: string | null; errorMessage?: string | null }> = {};
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        if (!chunk.length) continue;
        const res = await api<PrimeBatchStatusResponse>('POST', '/status:batchGet', { sandbox_ids: chunk });
        const entries: [string, PrimeBatchStatusEntry][] = Array.isArray(res.statuses)
          ? res.statuses
              .map((info) => [info.sandbox_id ?? info.sandboxId ?? '', info] as [string, PrimeBatchStatusEntry])
              .filter(([id]) => Boolean(id))
          : Object.entries(res.statuses ?? {});
        for (const [id, info] of entries) {
          const errorType = info.error_type ?? info.errorType ?? null;
          const errorMessage = info.error_message ?? info.errorMessage ?? null;
          out[id] = {
            state: primeState(info.status),
            rawStatus: info.status,
            errorType,
            errorMessage: errorMessage ? scrubSecret(errorMessage, opts.token) : null,
          };
        }
      }
      return out;
    },

    async bulkDeleteByLabels(tags: Record<string, string>) {
      const labels = encodePrimeLabels(tags);
      if (!labels.length) throw new ProviderError('DELETE', '/', 400, 'refusing bulk delete with empty labels');
      const res = await api<{ succeeded?: string[]; failed?: unknown[] }>('DELETE', '', {
        labels,
        ...(opts.teamId ? { team_id: opts.teamId } : {}),
      });
      return { deleted: res?.succeeded?.length ?? 0, failed: res?.failed?.length ?? 0 };
    },

    async logs(id: string): Promise<string> {
      try {
        const res = await api<{ logs?: string }>('GET', `/${enc(id)}/logs`);
        return scrubSecret(res?.logs ?? '', opts.token);
      } catch (e) {
        // Prime VM sandboxes return 404 ("Logs are not available for VM sandboxes").
        if (notFound(e)) return '';
        throw e;
      }
    },

    async errorContext(id: string) {
      const res = await api<{ status: string; errorType?: string | null; errorMessage?: string | null }>('GET', `/${enc(id)}/error-context`);
      return {
        status: res.status,
        errorType: res.errorType ?? null,
        errorMessage: res.errorMessage ? scrubSecret(res.errorMessage, opts.token) : null,
      };
    },
  };
}
