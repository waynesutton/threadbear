// Opt-in live end-to-end test for Prime Sandboxes, gated behind TB_LIVE_PRIME=1.
//
// Proves the critical live behaviors that cannot be proven against a fake API:
// 1. Creates a Prime sandbox with Threadbear's pinned image, secrets, and allowlist.
// 2. Confirms it reaches RUNNING and stays alive past 30 minutes with NO idle
//    shutdown (validating that omitting idle_timeout_minutes + timeout_minutes=-1
//    keeps an outbound Convex WebSocket box alive).
// 3. Exercises pause -> resume round-trip.
// 4. Deletes the sandbox and confirms it is gone from `list()`.
//
// Usage (costs real Prime credits while running):
//   TB_LIVE_PRIME=1 \
//   PRIME_API_KEY="pit_..." \
//   PRIME_BOX_IMAGE="prime/<owner>/threadbear-box:<tag>" \
//   THREADBEAR_SYNC_URL="https://<your-deployment>.convex.cloud" \
//   PRIME_E2E_HOLD_MINUTES=31 \
//   node runner/box/spike/prime-e2e.ts

export type E2EProvider = {
  create(spec: {
    image: string;
    cpus: number;
    memoryMb: number;
    diskGb?: number;
    env: Record<string, string>;
    name: string;
    tags: Record<string, string>;
    idempotencyKey: string;
  }): Promise<{ providerBoxId: string }>;
  list(tags: Record<string, string>): Promise<{ providerBoxId: string; state: string; tags: Record<string, string> }[]>;
  get?(id: string): Promise<{ providerBoxId: string; state: string; tags: Record<string, string> } | null>;
  pause?(id: string): Promise<void>;
  resume?(id: string): Promise<void>;
  destroy(id: string): Promise<void>;
};

export type PrimeE2EOptions = {
  provider: E2EProvider;
  image: string;
  syncUrl: string;
  bootToken?: string;
  cpus?: number;
  memoryMb?: number;
  diskGb?: number;
  holdMs?: number;
  pollIntervalMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
};

export type PrimeE2EResult = {
  sandboxId: string;
  heldMs: number;
  pollsWhileAlive: number;
  pausedAndResumed: boolean;
  deletedAndAbsent: boolean;
};

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function runPrimeE2E(opts: PrimeE2EOptions): Promise<PrimeE2EResult> {
  const log = opts.log ?? ((line: string) => console.log(`[prime-e2e] ${line}`));
  const sleep = opts.sleep ?? defaultSleep;
  const holdMs = opts.holdMs ?? 31 * 60_000;
  const pollIntervalMs = opts.pollIntervalMs ?? 60_000;
  const runId = `e2e-${Date.now()}`;
  const tags = { tb_service: 'prime-e2e', tb_box: runId, tb_attempt: '1' };

  log(`Creating Prime sandbox from ${opts.image} (hold=${Math.round(holdMs / 1000)}s)...`);
  const { providerBoxId: sandboxId } = await opts.provider.create({
    name: `tb-${runId}`,
    image: opts.image,
    cpus: opts.cpus ?? 1,
    memoryMb: opts.memoryMb ?? 2048,
    diskGb: opts.diskGb ?? 10,
    env: {
      THREADBEAR_SYNC_URL: opts.syncUrl,
      ...(opts.bootToken ? { THREADBEAR_BOX_BOOT: opts.bootToken } : {}),
    },
    tags,
    idempotencyKey: runId,
  });
  log(`Created sandbox ${sandboxId}`);

  let pollsWhileAlive = 0;
  let pausedAndResumed = false;
  const startedAt = Date.now();

  try {
    const initial = await opts.provider.get!(sandboxId);
    if (!initial || initial.state !== 'running') {
      throw new Error(`Expected sandbox ${sandboxId} to be running, got ${initial?.state ?? 'null'}`);
    }

    // Hold past 30 minutes (or configured holdMs) and confirm no idle shutdown happens.
    let elapsed = 0;
    while (elapsed < holdMs) {
      const step = Math.min(pollIntervalMs, holdMs - elapsed);
      await sleep(step);
      elapsed += step;
      const cur = await opts.provider.get!(sandboxId);
      pollsWhileAlive += 1;
      if (!cur || cur.state !== 'running') {
        throw new Error(`Sandbox ${sandboxId} stopped after ${Math.round(elapsed / 1000)}s (state=${cur?.state ?? 'null'}): idle shutdown check failed`);
      }
      log(`Alive after ${Math.round(elapsed / 1000)}s (poll #${pollsWhileAlive})`);
    }

    // Exercise pause and resume.
    log(`Pausing ${sandboxId}...`);
    await opts.provider.pause!(sandboxId);
    const paused = await opts.provider.get!(sandboxId);
    if (!paused || paused.state !== 'paused') {
      throw new Error(`Expected sandbox ${sandboxId} to be paused, got ${paused?.state ?? 'null'}`);
    }
    log(`Resuming ${sandboxId}...`);
    await opts.provider.resume!(sandboxId);
    const resumed = await opts.provider.get!(sandboxId);
    if (!resumed || resumed.state !== 'running') {
      throw new Error(`Expected sandbox ${sandboxId} to be running after resume, got ${resumed?.state ?? 'null'}`);
    }
    pausedAndResumed = true;
  } finally {
    log(`Destroying ${sandboxId}...`);
    await opts.provider.destroy(sandboxId);
  }

  const remaining = await opts.provider.list({ tb_box: runId });
  const deletedAndAbsent = remaining.every((b) => b.providerBoxId !== sandboxId);
  if (!deletedAndAbsent) {
    throw new Error(`Sandbox ${sandboxId} still appeared in list() after destroy`);
  }
  log(`Verified ${sandboxId} is gone from list()`);

  return {
    sandboxId,
    heldMs: Date.now() - startedAt,
    pollsWhileAlive,
    pausedAndResumed,
    deletedAndAbsent,
  };
}

// Direct CLI entrypoint when executed with node.
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.TB_LIVE_PRIME !== '1') {
    console.log('Skipped: set TB_LIVE_PRIME=1, PRIME_API_KEY, and PRIME_BOX_IMAGE to run the live Prime E2E test.');
    process.exit(0);
  }
  const token = process.env.PRIME_API_KEY?.trim();
  const image = process.env.PRIME_BOX_IMAGE?.trim();
  const syncUrl = process.env.THREADBEAR_SYNC_URL?.trim() || 'https://example.convex.cloud';
  if (!token || !image) {
    console.error('PRIME_API_KEY and PRIME_BOX_IMAGE are required when TB_LIVE_PRIME=1.');
    process.exit(1);
  }
  const holdMinutes = Number(process.env.PRIME_E2E_HOLD_MINUTES ?? '31');
  // Load Convex's Prime adapter through the repo's lightweight TS loader so extensionless imports resolve.
  const { load } = await import('../../test/helpers/convex-memory.ts');
  const { primeProvider } = load('boxProviders/prime');
  const provider = primeProvider({
    token,
    ...(process.env.PRIME_TEAM_ID?.trim() ? { teamId: process.env.PRIME_TEAM_ID.trim() } : {}),
    ...(process.env.PRIME_E2E_START_COMMAND?.trim() ? { startCommand: process.env.PRIME_E2E_START_COMMAND.trim() } : {}),
  });
  runPrimeE2E({
    provider,
    image,
    syncUrl,
    bootToken: process.env.THREADBEAR_BOX_BOOT?.trim(),
    holdMs: Math.max(0, holdMinutes) * 60_000,
  }).then(
    (res) => {
      console.log('PASS:', JSON.stringify(res));
      process.exit(0);
    },
    (err) => {
      console.error('FAIL:', err instanceof Error ? err.message : String(err));
      process.exit(1);
    },
  );
}
