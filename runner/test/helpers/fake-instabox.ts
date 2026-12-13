// A fake InstaBox API as a fetch function (convex/boxProviders/instabox.ts,
// runner/src/cloud-setup.ts), shaped as https://api.instabox.sh/v1/openapi.json
// was on 5 Dec 2026: lifecycle calls answer 202 with an operation, need an
// Idempotency-Key, a delete needs X-Confirm-Delete, lists filter by repeated
// `metadata=key:value`, and errors are `{ error: { code, message, retryable } }`.
// Used by the adapter, service and cloud setup tests with no InstaBox account
// and no network.

export type InstaboxSeen = { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; json?: any };

export type FakeMachine = {
  id: string;
  name: string;
  state: string;
  metadata: Record<string, string>;
  env: Record<string, string>;
  spec: { vcpus: number; memMiB: number; persistentDiskGiB: number };
  snapshotId?: string;
  autoSuspendAfterSeconds: number | null;
  maxRunMinutes: number;
  vault: boolean;
  networkPolicy?: unknown;
  operationId: string | null;
  createdAt: string;
  runtime: { ready: boolean; processesPreserved?: boolean };
};

export type FakeOperation = {
  id: string;
  machineId: string;
  type: string;
  state: 'queued' | 'running' | 'succeeded' | 'failed';
  phase?: string;
  error?: { code: string; message: string; retryable?: boolean } | null;
  // Reads of the operation before it ends.
  pollsLeft: number;
  ends: string;
};

export type FakeSnapshot = { id: string; name: string; status: string; sizeLocked?: boolean; defaultSpec?: { vcpus: number; memMiB: number }; orgId?: string; files?: Record<string, string> };

const TIERS: Record<string, { alwaysOn: boolean; specs: [number, number][]; maxRunning: number; maxMachines: number }> = {
  free: { alwaysOn: false, specs: [[4, 8192]], maxRunning: 1, maxMachines: 1 },
  pro: { alwaysOn: true, specs: [[4, 8192], [2, 4096], [8, 16384]], maxRunning: 100, maxMachines: 500 },
  builder: { alwaysOn: true, specs: [[4, 8192], [2, 4096], [8, 16384], [16, 32768]], maxRunning: 200, maxMachines: 1000 },
};

export function fakeInstabox(
  opts: {
    token?: string;
    tier?: 'free' | 'pro' | 'builder';
    pageSize?: number;
    // Answer a plan's refusal of idle pause off as servers did before `spec_not_allowed` (403 permission_denied).
    olderServer?: boolean;
    // Scopes the key has. Default: everything a virtual runner needs.
    scopes?: string[];
    costUsd?: number;
    creditRemainingUsd?: number;
    snapshots?: FakeSnapshot[];
  } = {},
) {
  const token = opts.token ?? `ibk_${'t'.repeat(52)}`;
  const machines: FakeMachine[] = [];
  const operations: FakeOperation[] = [];
  const seen: InstaboxSeen[] = [];
  const idempotent = new Map<string, { sig: string; status: number; body: unknown }>();
  const failures: { method: string; ends: string; status: number; body: unknown }[] = [];
  let n = 0;
  const id26 = (prefix: string) => `${prefix}_${(++n).toString(36).padStart(26, '0')}`;

  const state = {
    token,
    url: 'https://instabox.test',
    machines,
    operations,
    seen,
    tier: opts.tier ?? 'pro',
    scopes: opts.scopes ?? ['machines:read', 'machines:write', 'machines:delete', 'images:read'],
    snapshots: opts.snapshots ?? [{ id: 'sn_threadbearrunner0000000001', name: 'threadbear-runner', status: 'ready', sizeLocked: true, defaultSpec: { vcpus: 2, memMiB: 4096 }, files: { '/etc/instabox/image.json': JSON.stringify({ reference: 'registry.fly.io/tb-boxes@sha256:' + '1'.repeat(64), digest: 'sha256:' + '1'.repeat(64) }) } }],
    // Refuse a command in a machine (403), whatever the key's scopes.
    execRefused: false,
    costUsd: opts.costUsd ?? 3.21,
    creditRemainingUsd: opts.creditRemainingUsd ?? 16.79,
    // Reads of an operation before it ends (0: it has ended by the first read).
    opPolls: 0,
    // The next create's operation fails with this, as when no host has room.
    failCreateWith: undefined as { code: string; message: string; retryable?: boolean } | undefined,
    // What the exec route answers.
    execResult: { exitCode: 0, stdout: 'threadbear-box-ok\n', stderr: '' } as { exitCode: number; stdout: string; stderr: string },
    /** The next request of this method whose path ends so gets this answer, once. */
    failNext(method: string, ends: string, status: number, body: unknown = {}) {
      failures.push({ method, ends, status, body });
    },
    machine(id: string): FakeMachine | undefined {
      return machines.find((m) => m.id === id);
    },
    fetch: undefined as unknown as (url: string | URL, init?: RequestInit) => Promise<Response>,
  };

  const json = (status: number, body: unknown, headers: Record<string, string> = {}) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
  const err = (status: number, code: string, message: string, extra: Record<string, unknown> = {}) => json(status, { error: { code, message, requestId: 'req_fake', retryable: false, ...extra } });

  function settle(op: FakeOperation): void {
    if (op.state === 'succeeded' || op.state === 'failed') return;
    const m = state.machine(op.machineId);
    if (op.error) {
      op.state = 'failed';
      if (m && op.type === 'create') m.state = 'stopped';
    } else {
      op.state = 'succeeded';
      if (m) {
        m.state = op.ends;
        m.runtime = { ready: op.ends === 'running', ...(op.type === 'resume' ? { processesPreserved: true } : {}) };
        if (op.ends === 'deleted') machines.splice(machines.indexOf(m), 1);
      }
    }
    if (m && m.operationId === op.id) m.operationId = null;
  }

  function begin(m: FakeMachine, type: string, during: string, ends: string, error?: FakeOperation['error']): FakeOperation {
    const op: FakeOperation = { id: id26('op'), machineId: m.id, type, state: 'queued', phase: 'scheduling', pollsLeft: state.opPolls, ends, ...(error ? { error } : {}) };
    operations.push(op);
    m.state = during;
    m.operationId = op.id;
    if (op.pollsLeft <= 0 && !error) settle(op);
    return op;
  }

  const view = (op: FakeOperation) => {
    const m = state.machine(op.machineId);
    return { id: op.id, machineId: op.machineId, type: op.type, state: op.state, phase: op.phase, ...(op.state === 'failed' ? { error: op.error } : {}), ...(op.state === 'succeeded' && m ? { machine: machineView(m) } : {}) };
  };
  // What GET returns: never the env's values, only their names.
  const machineView = (m: FakeMachine) => ({ id: m.id, name: m.name, state: m.state, metadata: m.metadata, envNames: Object.keys(m.env).sort(), spec: m.spec, autoSuspendAfterSeconds: m.autoSuspendAfterSeconds, maxRunMinutes: m.maxRunMinutes, vault: m.vault, operationId: m.operationId, createdAt: m.createdAt, runtime: m.runtime, ...(m.networkPolicy ? { networkPolicy: m.networkPolicy } : {}), ...(m.snapshotId ? { snapshot: { id: m.snapshotId } } : {}) });

  const org = () => {
    const t = TIERS[state.tier]!;
    return {
      id: 'org_fake',
      name: 'wayne',
      kind: 'personal',
      personal: true,
      role: 'owner',
      tier: state.tier,
      allowedSpecs: t.specs.map(([vcpus, memMiB]) => ({ vcpus, memMiB })),
      limits: { alwaysOn: t.alwaysOn, maxRunning: t.maxRunning, maxMachines: t.maxMachines },
      usage: { costUSD: state.costUsd, creditRemainingUSD: state.creditRemainingUsd, allowanceUSD: state.tier === 'free' ? 0 : 20, overageUSD: Math.max(0, state.costUsd - 20), machines: machines.length, running: machines.filter((m) => m.state === 'running').length },
    };
  };

  const needs = (scope: string) => (state.scopes.includes(scope) ? undefined : err(403, 'missing_scope', `this API key lacks the ${scope} scope this route needs`, { requiredScopes: [scope] }));

  state.fetch = async (url, init = {}) => {
    const u = new URL(String(url));
    const method = (init.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init.headers ?? {}) as Record<string, string>)) headers[k.toLowerCase()] = v;
    const body = typeof init.body === 'string' && init.body ? JSON.parse(init.body) : undefined;
    const path = u.pathname;
    seen.push({ method, path, query: u.searchParams, headers, ...(body !== undefined ? { json: body } : {}) });
    if ((init as RequestInit).redirect !== 'error') return err(500, 'internal', 'the adapter must refuse redirects');

    const key = headers['x-api-key'] ?? headers.authorization?.replace(/^Bearer /, '');
    if (!key) return err(401, 'missing_key', 'no API key');
    if (key !== state.token) return err(401, 'invalid_key', 'no such key');

    const f = failures.findIndex((x) => x.method === method && path.endsWith(x.ends));
    if (f >= 0) {
      const [hit] = failures.splice(f, 1);
      return json(hit!.status, hit!.body);
    }

    // Idempotency: the same key and request replays its answer; another request is a conflict.
    const lifecycle = method !== 'GET' && /^\/v1\/machines(\/[^/]+(\/(suspend|resume|start|stop))?)?$/.test(path);
    const idem = headers['idempotency-key'];
    if (lifecycle) {
      if (!idem) return err(400, 'bad_request', 'Idempotency-Key is required');
      const sig = `${method} ${path} ${JSON.stringify(body ?? null)}`;
      const before = idempotent.get(idem);
      if (before) return before.sig === sig ? json(before.status, before.body) : err(409, 'idempotency_conflict', 'the same Idempotency-Key on a different request');
    }
    const remember = (status: number, out: unknown) => {
      if (lifecycle && idem) idempotent.set(idem, { sig: `${method} ${path} ${JSON.stringify(body ?? null)}`, status, body: out });
      return json(status, out);
    };

    if (path === '/v1/orgs' && method === 'GET') return json(200, { orgs: [org()] });
    // Usage per machine this month, filtered by the same metadata tags as the list.
    if (path === '/v1/usage/machines' && method === 'GET') {
      const want = u.searchParams.getAll('metadata').map((kv) => kv.split(':'));
      const rows = machines.filter((m) => want.every(([k, v]) => m.metadata[k!] === v)).map((m) => ({ id: m.id, name: m.name, runningSeconds: 0, computeUSD: 0, diskUSD: 0, egressUSD: 0 }));
      // A page is 100 at most, 20 unless asked (their API reference).
      const limit = Number(u.searchParams.get('limit') ?? 20);
      const offset = Number(u.searchParams.get('offset') ?? 0);
      if (!(limit >= 1 && limit <= 100) || !(offset >= 0)) return err(400, 'bad_request', 'limit is 1 to 100');
      return needs('machines:read') ?? json(200, { machines: rows.slice(offset, offset + limit), total: rows.length });
    }
    if (path === '/v1/snapshots' && method === 'GET') return needs('images:read') ?? json(200, { snapshots: state.snapshots.map(({ files: _files, ...s }) => s) });
    const snapFile = /^\/v1\/snapshots\/([^/]+)\/files$/.exec(path);
    if (snapFile && method === 'GET') {
      const s = state.snapshots.find((x) => x.id === snapFile[1] || x.name === snapFile[1]);
      const content = s?.files?.[u.searchParams.get('path') ?? ''];
      return content === undefined ? err(404, 'not_found', 'no such file') : json(200, { type: 'file', path: u.searchParams.get('path'), content });
    }
    const snap = /^\/v1\/snapshots\/([^/]+)$/.exec(path);
    if (snap && method === 'GET') {
      const s = state.snapshots.find((x) => x.id === snap[1] || x.name === snap[1]);
      if (!s) return err(404, 'not_found', 'no such snapshot');
      const { files: _files, ...rest } = s;
      return needs('images:read') ?? json(200, rest);
    }

    const opRead = /^\/v1\/operations\/([^/]+)$/.exec(path);
    if (opRead && method === 'GET') {
      const op = operations.find((o) => o.id === opRead[1]);
      if (!op) return err(404, 'not_found', 'no such operation');
      if (op.state !== 'succeeded' && op.state !== 'failed') {
        if (op.pollsLeft <= 0) settle(op);
        else {
          op.pollsLeft -= 1;
          op.state = 'running';
          op.phase = 'booting';
        }
      }
      return json(200, view(op));
    }

    if (path === '/v1/machines' && method === 'GET') {
      const denied = needs('machines:read');
      if (denied) return denied;
      const terms = u.searchParams.getAll('metadata').map((t) => [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)] as const);
      const all = machines.filter((m) => terms.every(([k, v]) => m.metadata[k] === v));
      const size = opts.pageSize ?? 100;
      const from = Number(u.searchParams.get('cursor') ?? 0);
      const page = all.slice(from, from + size);
      return json(200, { machines: page.map(machineView), nextCursor: from + size < all.length ? String(from + size) : null });
    }

    if (path === '/v1/machines' && method === 'POST') {
      const denied = needs('machines:write');
      if (denied) return denied;
      const b = body ?? {};
      const known = ['name', 'templateId', 'snapshotId', 'vcpus', 'memMiB', 'metadata', 'env', 'autoSuspendAfterSeconds', 'maxRunMinutes', 'vault', 'secrets', 'failFast', 'networkPolicy', 'deleteAfterSeconds', 'desiredState'];
      const unknown = Object.keys(b).find((k) => !known.includes(k));
      if (unknown) return err(400, 'unknown_field', `unknown field ${unknown}`);
      const t = TIERS[state.tier]!;
      if (b.autoSuspendAfterSeconds === 0 && !t.alwaysOn) return err(403, opts.olderServer ? 'permission_denied' : 'spec_not_allowed', 'the free plan pauses a machine after 30 idle minutes; another autoSuspendAfterSeconds is refused');
      const s = b.snapshotId ? state.snapshots.find((x) => x.id === b.snapshotId || x.name === b.snapshotId) : undefined;
      if (b.snapshotId && !s) return err(404, 'not_found', 'no such snapshot');
      const vcpus = b.vcpus ?? s?.defaultSpec?.vcpus ?? 4;
      const memMiB = b.memMiB ?? s?.defaultSpec?.memMiB ?? 8192;
      if (!t.specs.some(([c, m]) => c === vcpus && m === memMiB)) return err(400, 'spec_not_allowed', `${vcpus} vCPU / ${memMiB} MiB is not a size of your plan`);
      if (s?.sizeLocked && s.defaultSpec && (s.defaultSpec.vcpus !== vcpus || s.defaultSpec.memMiB !== memMiB)) return err(400, 'spec_not_allowed', 'a create from this snapshot takes its own size only');
      if (machines.some((m) => m.name === b.name)) return err(409, 'operation_conflict', `a machine named ${b.name} exists`);
      if (machines.filter((m) => m.state === 'running').length >= t.maxRunning) return err(429, 'quota_exceeded', `your plan runs ${t.maxRunning} machine at once`);
      const m: FakeMachine = {
        id: id26('m'),
        name: b.name ?? `brave-otter-${1000 + n}`,
        state: 'creating',
        metadata: { ...(b.metadata ?? {}) },
        env: { ...(b.env ?? {}) },
        spec: { vcpus, memMiB, persistentDiskGiB: 20 },
        ...(s ? { snapshotId: s.id } : {}),
        autoSuspendAfterSeconds: b.autoSuspendAfterSeconds === 0 ? null : (b.autoSuspendAfterSeconds ?? 1800),
        maxRunMinutes: b.maxRunMinutes ?? (t.alwaysOn ? -1 : 120),
        vault: b.vault ?? true,
        ...(b.networkPolicy ? { networkPolicy: b.networkPolicy } : {}),
        operationId: null,
        createdAt: new Date().toISOString(),
        runtime: { ready: false },
      };
      machines.push(m);
      const failWith = state.failCreateWith;
      state.failCreateWith = undefined;
      const op = begin(m, 'create', 'creating', 'running', failWith);
      return remember(202, view(op));
    }

    const one = /^\/v1\/machines\/([^/]+)(?:\/(suspend|resume|exec))?$/.exec(path);
    if (one) {
      const m = machines.find((x) => x.id === one[1] || x.name === one[1]);
      if (!m) return err(404, 'not_found', 'no such machine');
      const busy = m.operationId ? operations.find((o) => o.id === m.operationId) : undefined;
      if (!one[2] && method === 'GET') return needs('machines:read') ?? json(200, machineView(m));
      if (!one[2] && method === 'DELETE') {
        const denied = needs('machines:delete');
        if (denied) return denied;
        const confirm = headers['x-confirm-delete'];
        if (confirm !== m.id && confirm !== m.name) return err(409, 'delete_confirmation_required', `send X-Confirm-Delete: ${m.id}`);
        if (busy && busy.state === 'running') return err(409, 'operation_conflict', 'another operation runs', { operationId: busy.id, retryable: true });
        if (busy) settle(busy);
        const op = begin(m, 'delete', 'deleting', 'deleted');
        return remember(202, view(op));
      }
      if (one[2] === 'exec' && method === 'POST') return needs('machines:write') ?? (state.execRefused ? err(403, 'permission_denied', 'exec is off for this key') : undefined) ?? (m.state === 'running' ? json(200, state.execResult) : err(409, 'machine_not_running', `machine is ${m.state}; start it first`));
      if ((one[2] === 'suspend' || one[2] === 'resume') && method === 'POST') {
        const denied = needs('machines:write');
        if (denied) return denied;
        // Suspend takes no fields at all; resume takes `vault`.
        if (body && Object.keys(body).some((k) => one[2] === 'suspend' || k !== 'vault')) return err(400, 'unknown_field', 'unknown field');
        if (busy) return err(409, 'operation_conflict', 'another operation runs', { operationId: busy.id, retryable: true });
        if (one[2] === 'suspend') {
          if (m.state !== 'running') return err(409, 'machine_not_running', `machine is ${m.state}`);
          return remember(202, view(begin(m, 'suspend', 'suspending', 'suspended')));
        }
        if (m.state !== 'suspended') return err(409, 'operation_conflict', `machine is ${m.state}, not paused`);
        return remember(202, view(begin(m, 'resume', 'resuming', 'running')));
      }
    }
    return err(404, 'not_found', `${method} ${path}`);
  };

  return state;
}
