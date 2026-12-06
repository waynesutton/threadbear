// A fake Prime Intellect Sandboxes API as a fetch function (convex/boxProviders/prime.ts),
// matching the live OpenAPI spec shapes (`SandboxResponse` camelCase, `CreateSandboxRequest`
// snake_case, HTTP 202 async pause/resume, repeated `labels` query params, cursor pagination,
// wallet, tokens, and images endpoints). Used by adapter, boxService, and cloud-setup tests
// without any Prime account or network calls.

export type PrimeSeen = {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string>;
  json?: any;
};

export type FakePrimeSandbox = {
  id: string;
  name: string;
  dockerImage: string;
  cpuCores: number;
  memoryGB: number;
  diskSizeGB: number;
  status: string;
  labels: string[];
  secrets: Record<string, string>;
  networkAllowlist?: string[];
  startCommand?: unknown;
  idempotencyKey?: string;
  teamId?: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  terminatedAt: string | null;
  exitCode: number | null;
  errorType: string | null;
  errorMessage: string | null;
  logs: string;
  // Optional async state transition countdown (e.g. stay RUNNING for 1 poll before becoming PAUSED).
  pendingStatus?: { next: string; pollsLeft: number };
};

export function fakePrime(
  opts: {
    token?: string;
    pageSize?: number;
    balanceUsd?: number;
    walletForbidden?: boolean;
    tokensForbidden?: boolean;
    tokenScopes?: Record<string, { read: boolean; write: boolean } | null>;
    whoamiScopes?: Record<string, { read: boolean; write: boolean } | null>;
    tokenExpiresAt?: string | null;
    images?: { imageName: string; imageTag: string; displayRef?: string; fullImagePath: string; status?: string; createdAt?: string }[];
  } = {},
) {
  const token = opts.token ?? 'pit_test_prime_key_1234567890';
  const sandboxes: FakePrimeSandbox[] = [];
  const seen: PrimeSeen[] = [];
  const failures: { method: string; ends: string; status: number; body?: unknown }[] = [];
  const standing: { match: (r: PrimeSeen) => boolean; status: number; body?: unknown }[] = [];
  let n = 0;

  const state = {
    token,
    sandboxes,
    seen,
    conflictOnCreate: false,
    asyncTransitionPolls: 0,
    balanceUsd: opts.balanceUsd ?? 25.0,
    walletForbidden: opts.walletForbidden ?? false,
    tokensForbidden: opts.tokensForbidden ?? false,
    tokenScopes: opts.tokenScopes ?? { sandbox: { read: true, write: true } },
    whoamiScopes: opts.whoamiScopes,
    tokenExpiresAt: opts.tokenExpiresAt ?? null,
    images: opts.images ?? [
      {
        imageName: 'threadbear-box',
        imageTag: 'v1',
        displayRef: 'prime/acme/threadbear-box:v1',
        fullImagePath: 'usr_1/bld_v1/linux-amd64/rootfs-cas',
        status: 'COMPLETED',
        createdAt: '2026-12-05T10:00:00Z',
      },
    ],
    builds: new Map<string, { id: string; imageName: string; imageTag: string; displayRef: string; status: string; uploaded: boolean }>(),
    uploadHeaders: [] as Record<string, string>[],
    failNext(method: string, ends: string, status: number, times = 1, body?: unknown) {
      for (let i = 0; i < times; i++) failures.push({ method, ends, status, body });
    },
    failWhile(match: (r: PrimeSeen) => boolean, status: number, body?: unknown) {
      const rule = { match, status, body };
      standing.push(rule);
      return { stop: () => standing.splice(standing.indexOf(rule), 1) };
    },
    live: () => sandboxes.filter((s) => s.status !== 'TERMINATED' && s.status !== 'TIMEOUT'),
    byId: (id: string) => sandboxes.find((s) => s.id === id),
    lose(id: string) {
      const i = sandboxes.findIndex((s) => s.id === id);
      if (i >= 0) sandboxes.splice(i, 1);
    },
    calls: (method: string, ends: string) => seen.filter((r) => r.method === method && r.path.endsWith(ends)).length,
  };

  const reply = (status: number, body?: unknown) =>
    new Response(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: body !== undefined && typeof body !== 'string' ? { 'content-type': 'application/json' } : {},
    });

  // Never returns `secrets` (matching Prime API's guarantee).
  const toPublic = (s: FakePrimeSandbox) => ({
    id: s.id,
    name: s.name,
    dockerImage: s.dockerImage,
    cpuCores: s.cpuCores,
    memoryGB: s.memoryGB,
    diskSizeGB: s.diskSizeGB,
    status: s.status,
    labels: s.labels,
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    startedAt: s.startedAt,
    terminatedAt: s.terminatedAt,
    exitCode: s.exitCode,
    errorType: s.errorType,
    errorMessage: s.errorMessage,
    ...(s.networkAllowlist ? { network_allowlist: s.networkAllowlist } : {}),
  });

  function advancePending(s: FakePrimeSandbox) {
    if (!s.pendingStatus) return;
    if (s.pendingStatus.pollsLeft <= 0) {
      s.status = s.pendingStatus.next;
      s.updatedAt = new Date().toISOString();
      s.pendingStatus = undefined;
    } else {
      s.pendingStatus.pollsLeft -= 1;
    }
  }

  async function handle(r: PrimeSeen): Promise<Response> {
    // Presigned build-context upload target (must NOT carry Prime Bearer token)
    if (r.method === 'PUT' && r.path.startsWith('/upload/')) {
      const buildId = r.path.slice('/upload/'.length);
      state.uploadHeaders.push(r.headers);
      const b = state.builds.get(buildId);
      if (!b) return reply(404, { detail: 'unknown build upload' });
      if (r.headers.authorization) return reply(403, { detail: 'presigned upload must not include Authorization header' });
      if (r.headers['content-type'] !== 'application/octet-stream') return reply(403, { detail: 'SignatureDoesNotMatch: expected application/octet-stream' });
      b.uploaded = true;
      return reply(200, '');
    }
    if (r.headers.authorization !== `Bearer ${state.token}`) {
      return reply(401, { detail: 'Invalid API key' });
    }
    const always = standing.find((x) => x.match(r));
    if (always) return reply(always.status, always.body ?? { detail: 'injected failure' });
    const fi = failures.findIndex((x) => x.method === r.method && r.path.endsWith(x.ends));
    if (fi >= 0) {
      const f = failures.splice(fi, 1)[0]!;
      return reply(f.status, f.body ?? { detail: 'injected failure' });
    }

    // User whoami endpoint (exposes token scopes even without tokens:read)
    if (r.method === 'GET' && r.path === '/api/v1/user/whoami') {
      if (!state.whoamiScopes) return reply(404, { detail: 'not configured in mock' });
      return reply(200, {
        data: {
          id: 'usr_1',
          slug: 'tb-owner',
          scope: state.whoamiScopes,
        },
      });
    }

    // Tokens endpoint
    if (r.method === 'GET' && (r.path === '/api/v1/tokens' || r.path === '/api/v1/tokens/')) {
      if (state.tokensForbidden) return reply(403, { detail: 'Missing tokens permission' });
      return reply(200, {
        data: [
          {
            id: 'tok_1',
            name: 'Threadbear',
            tokenPrefix: state.token.slice(0, 8),
            scope: state.tokenScopes,
            isEnabled: true,
            createdAt: '2026-12-01T00:00:00Z',
            expiresAt: state.tokenExpiresAt,
          },
        ],
      });
    }

    // Billing wallet endpoint
    if (r.method === 'GET' && r.path === '/api/v1/billing/wallet') {
      if (state.walletForbidden) return reply(403, { detail: 'Missing billing read scope' });
      return reply(200, {
        balance_usd: state.balanceUsd,
        sandbox_credits_remaining_usd: 0,
        recent_billings: [],
      });
    }

    // Images list and cloud build lifecycle
    if (r.method === 'GET' && r.path === '/api/v1/images') {
      return reply(200, { data: state.images });
    }
    if (r.method === 'POST' && r.path === '/api/v1/images/build') {
      const id = `bld_${++n}`;
      const imageName = String(r.json?.image_name ?? 'threadbear-box');
      const imageTag = String(r.json?.image_tag ?? 'dev');
      const displayRef = `prime/tb-owner/${imageName}:${imageTag}`;
      state.builds.set(id, { id, imageName, imageTag, displayRef, status: 'PENDING', uploaded: false });
      return reply(201, {
        build_id: id,
        upload_url: `https://fake-prime.test/upload/${id}`,
        fullImagePath: displayRef,
        visibility: 'PRIVATE',
      });
    }
    const buildStartMatch = r.path.match(/^\/api\/v1\/images\/build\/([^/]+)\/start$/);
    if (r.method === 'POST' && buildStartMatch) {
      const b = state.builds.get(decodeURIComponent(buildStartMatch[1]!));
      if (!b) return reply(404, { detail: 'Build not found' });
      if (!b.uploaded) return reply(400, { detail: 'Context not uploaded' });
      b.status = 'COMPLETED';
      state.images.unshift({
        imageName: b.imageName,
        imageTag: b.imageTag,
        displayRef: b.displayRef,
        fullImagePath: `usr_1/${b.id}/linux-amd64/rootfs-cas`,
        status: 'COMPLETED',
        createdAt: new Date().toISOString(),
      });
      return reply(200, { id: b.id, imageName: b.imageName, imageTag: b.imageTag, status: 'BUILDING' });
    }
    const buildGetMatch = r.path.match(/^\/api\/v1\/images\/build\/([^/]+)$/);
    if (r.method === 'GET' && buildGetMatch) {
      const b = state.builds.get(decodeURIComponent(buildGetMatch[1]!));
      if (!b) return reply(404, { detail: 'Build not found' });
      return reply(200, { id: b.id, imageName: b.imageName, imageTag: b.imageTag, displayRef: b.displayRef, status: b.status });
    }

    // Batch status (matches live Prime API array response shape)
    if (r.method === 'POST' && r.path === '/api/v1/sandbox/status:batchGet') {
      const ids: string[] = r.json?.sandbox_ids ?? [];
      const statuses: { sandbox_id: string; status: string; error_type: string | null; error_message: string | null; pending_image_build_id: null }[] = [];
      for (const id of ids) {
        const sb = sandboxes.find((x) => x.id === id);
        if (sb) {
          advancePending(sb);
          statuses.push({
            sandbox_id: id,
            status: sb.status,
            error_type: sb.errorType,
            error_message: sb.errorMessage,
            pending_image_build_id: null,
          });
        }
      }
      return reply(200, { statuses, errors: [] });
    }

    // Sandbox collection: GET list, POST create, DELETE bulk
    if (r.path === '/api/v1/sandbox' || r.path === '/api/v1/sandbox/') {
      if (r.method === 'GET') {
        const isActive = r.query.get('is_active') === 'true';
        const reqLabels = r.query.getAll('labels');
        const teamId = r.query.get('team_id');
        const matched = sandboxes.filter((s) => {
          if (isActive && (s.status === 'TERMINATED' || s.status === 'TIMEOUT')) return false;
          if (teamId && s.teamId !== teamId) return false;
          return reqLabels.every((l) => s.labels.includes(l));
        });
        const pageSize = opts.pageSize ?? Number(r.query.get('per_page') || 1000);
        const start = Number(r.query.get('cursor') || 0);
        const slice = matched.slice(start, start + pageSize);
        const next = start + slice.length;
        const hasNext = next < matched.length;
        return reply(200, {
          sandboxes: slice.map(toPublic),
          total: matched.length,
          page: Math.floor(start / Math.max(1, pageSize)) + 1,
          per_page: pageSize,
          has_next: hasNext,
          next_cursor: hasNext ? String(next) : null,
        });
      }

      if (r.method === 'POST') {
        if (state.balanceUsd <= 0) {
          return reply(402, { detail: 'Insufficient balance' });
        }
        const idemKey = r.json?.idempotency_key as string | undefined;
        if (idemKey) {
          const existing = sandboxes.find((s) => s.idempotencyKey === idemKey && s.status !== 'TERMINATED');
          if (existing) return reply(201, toPublic(existing));
        }
        const now = new Date().toISOString();
        const id = `sb${String(++n).padStart(22, '0')}`;
        const made: FakePrimeSandbox = {
          id,
          name: r.json.name,
          dockerImage: r.json.docker_image,
          cpuCores: r.json.cpu_cores,
          memoryGB: r.json.memory_gb,
          diskSizeGB: r.json.disk_size_gb,
          status: 'RUNNING',
          labels: Array.isArray(r.json.labels) ? [...r.json.labels] : [],
          secrets: r.json.secrets ? { ...r.json.secrets } : {},
          networkAllowlist: r.json.network_allowlist,
          startCommand: r.json.start_command,
          idempotencyKey: idemKey,
          teamId: r.json.team_id,
          createdAt: now,
          updatedAt: now,
          startedAt: now,
          terminatedAt: null,
          exitCode: null,
          errorType: null,
          errorMessage: null,
          logs: '',
        };
        sandboxes.push(made);
        if (state.conflictOnCreate) return reply(409, { detail: 'idempotency conflict' });
        return reply(201, toPublic(made));
      }

      if (r.method === 'DELETE') {
        const targetLabels: string[] = r.json?.labels ?? [];
        const targetIds: string[] = r.json?.sandbox_ids ?? [];
        const succeeded: string[] = [];
        for (const s of sandboxes) {
          if (s.status === 'TERMINATED') continue;
          const byLabel = targetLabels.length > 0 && targetLabels.every((l) => s.labels.includes(l));
          const byId = targetIds.length > 0 && targetIds.includes(s.id);
          if (byLabel || byId) {
            s.status = 'TERMINATED';
            s.terminatedAt = new Date().toISOString();
            succeeded.push(s.id);
          }
        }
        return reply(200, { succeeded, failed: [] });
      }
    }

    // Individual sandbox routes
    const m = r.path.match(/^\/api\/v1\/sandbox\/([^/]+)(\/[a-z-]+)?$/);
    if (m) {
      const sb = sandboxes.find((x) => x.id === m[1]);
      if (!sb) return reply(404, { detail: 'Sandbox not found' });
      const action = m[2];
      if (r.method === 'GET' && !action) {
        advancePending(sb);
        return reply(200, toPublic(sb));
      }
      if (r.method === 'POST' && action === '/pause') {
        if (sb.status === 'PAUSED') return reply(409, { detail: 'Already paused' });
        if (sb.status !== 'RUNNING') return reply(409, { detail: `Cannot pause from ${sb.status}` });
        if (state.asyncTransitionPolls > 0) {
          sb.pendingStatus = { next: 'PAUSED', pollsLeft: state.asyncTransitionPolls };
        } else {
          sb.status = 'PAUSED';
        }
        sb.updatedAt = new Date().toISOString();
        return reply(202, { id: sb.id, status: sb.status, checkpointId: `chk_${sb.id}` });
      }
      if (r.method === 'POST' && action === '/resume') {
        if (state.balanceUsd <= 0) return reply(402, { detail: 'Insufficient balance' });
        if (sb.status === 'RUNNING') return reply(409, { detail: 'Already running' });
        if (sb.status !== 'PAUSED') return reply(409, { detail: `Cannot resume from ${sb.status}` });
        if (state.asyncTransitionPolls > 0) {
          sb.pendingStatus = { next: 'RUNNING', pollsLeft: state.asyncTransitionPolls };
        } else {
          sb.status = 'RUNNING';
        }
        sb.updatedAt = new Date().toISOString();
        return reply(202, { id: sb.id, status: sb.status });
      }
      if (r.method === 'DELETE' && !action) {
        if (sb.status === 'TERMINATED') return reply(404, { detail: 'Already terminated' });
        sb.status = 'TERMINATED';
        sb.terminatedAt = new Date().toISOString();
        return reply(200, { ok: true });
      }
      if (r.method === 'GET' && action === '/logs') {
        return reply(200, { logs: sb.logs });
      }
      if (r.method === 'GET' && action === '/error-context') {
        return reply(200, { status: sb.status, errorType: sb.errorType, errorMessage: sb.errorMessage });
      }
    }

    return reply(404, { detail: `no fake for ${r.method} ${r.path}` });
  }

  const fetchFn = async (url: string | URL, init: RequestInit = {}): Promise<Response> => {
    const u = new URL(String(url));
    const headers = Object.fromEntries(
      Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]),
    );
    const body = typeof init.body === 'string' ? init.body : '';
    const r: PrimeSeen = {
      method: init.method ?? 'GET',
      path: u.pathname,
      query: u.searchParams,
      headers,
      ...(body ? { json: JSON.parse(body) } : {}),
    };
    seen.push(r);
    return handle(r);
  };

  return Object.assign(state, {
    fetch: fetchFn as typeof fetch,
    url: 'https://prime.test/api/v1/sandbox',
    apiRoot: 'https://prime.test/api/v1',
  });
}
