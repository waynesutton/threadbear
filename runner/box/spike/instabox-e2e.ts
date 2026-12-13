// Opt-in live end-to-end test for InstaBox, gated behind TB_LIVE_INSTABOX=1.
//
// It answers what a fake API can't:
// 1. A machine made the way the backend makes one (idle pause off, no run
//    limit) reaches running from the Threadbear snapshot.
// 2. How InstaBox writes /run/instabox/env/env, which runner/box/entrypoint.sh
//    parses to find its boot token. Only known names and quote style are printed.
// 3. It stays running past 30 quiet minutes (InstaBox's default idle pause).
// 4. Suspend and resume round trip on the same machine.
// 5. Delete, and the machine is gone from the list.
//
// Usage (spends real InstaBox credits while it runs, one or two cents for 31 minutes, by the snapshot's size):
//   TB_LIVE_INSTABOX=1 \
//   INSTABOX_API_KEY="ibk_..." \
//   INSTABOX_SNAPSHOT_ID="sn_..." \
//   THREADBEAR_SYNC_URL="https://<your-deployment>.convex.cloud" \
//   INSTABOX_E2E_HOLD_MINUTES=31 \
//   node runner/box/spike/instabox-e2e.ts
import type { E2EProvider } from './prime-e2e.ts';

export type InstaboxE2EOptions = {
  provider: E2EProvider;
  snapshotId: string;
  syncUrl: string;
  bootToken?: string;
  cpus?: number;
  memoryMb?: number;
  holdMs?: number;
  pollIntervalMs?: number;
  // Runs a command in the machine and returns its stdout, for the env file look. Optional: skipped without it.
  exec?: (id: string, cmd: string) => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  log?: (line: string) => void;
};

export type InstaboxE2EResult = {
  machineId: string;
  heldMs: number;
  pollsWhileAlive: number;
  envFile?: string;
  pausedAndResumed: boolean;
  deletedAndAbsent: boolean;
};

// Print only the two expected assignments. Unknown lines may contain multiline secrets.
export const ENV_FILE_LOOK = String.raw`sed -nE "s/^((export )?THREADBEAR_(SYNC_URL|BOX_BOOT)=)(['\"]?).*/\1\4.../p" /run/instabox/env/env`;

export async function runInstaboxE2E(opts: InstaboxE2EOptions): Promise<InstaboxE2EResult> {
  const log = opts.log ?? ((line: string) => console.log(`[instabox-e2e] ${line}`));
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const holdMs = opts.holdMs ?? 31 * 60_000;
  const pollIntervalMs = opts.pollIntervalMs ?? 60_000;
  const runId = `e2e-${Date.now()}`;
  const expect = async (id: string, want: string, when: string) => {
    // A machine passes through starting, suspending or resuming: give it a minute to settle.
    let state = 'null';
    for (let i = 0; i < 12; i++) {
      state = (await opts.provider.get!(id))?.state ?? 'null';
      if (state === want) return;
      await sleep(5_000);
    }
    throw new Error(`Expected machine ${id} to be ${want} ${when}, got ${state}`);
  };

  log(`Creating a machine from ${opts.snapshotId} (hold ${Math.round(holdMs / 1000)} s)`);
  const { providerBoxId: machineId } = await opts.provider.create({
    name: `tb-${runId}`,
    image: opts.snapshotId,
    cpus: opts.cpus ?? 2,
    memoryMb: opts.memoryMb ?? 4096,
    env: { THREADBEAR_SYNC_URL: opts.syncUrl, ...(opts.bootToken ? { THREADBEAR_BOX_BOOT: opts.bootToken } : {}) },
    tags: { tb_service: 'instabox-e2e', tb_box: runId, tb_attempt: '1' },
    idempotencyKey: runId,
  });
  log(`Created ${machineId}`);

  let pollsWhileAlive = 0;
  let pausedAndResumed = false;
  let envFile: string | undefined;
  const startedAt = Date.now();
  try {
    await expect(machineId, 'running', 'after create');
    if (opts.exec) {
      envFile = await opts.exec(machineId, ENV_FILE_LOOK).catch((e) => `could not read it: ${e instanceof Error ? e.message : String(e)}`);
      log(`/run/instabox/env/env (values masked):\n${envFile}`);
    }

    let elapsed = 0;
    while (elapsed < holdMs) {
      const step = Math.min(pollIntervalMs, holdMs - elapsed);
      await sleep(step);
      elapsed += step;
      const cur = await opts.provider.get!(machineId);
      pollsWhileAlive += 1;
      if (!cur || cur.state !== 'running') throw new Error(`Machine ${machineId} was ${cur?.state ?? 'gone'} after ${Math.round(elapsed / 1000)} s: the idle pause check failed`);
      log(`Running after ${Math.round(elapsed / 1000)} s (poll ${pollsWhileAlive})`);
    }

    log(`Suspending ${machineId}`);
    await opts.provider.pause!(machineId);
    await expect(machineId, 'paused', 'after suspend');
    log(`Resuming ${machineId}`);
    await opts.provider.resume!(machineId);
    await expect(machineId, 'running', 'after resume');
    pausedAndResumed = true;
  } finally {
    log(`Deleting ${machineId}`);
    await opts.provider.destroy(machineId);
  }

  const left = await opts.provider.list({ tb_box: runId });
  const deletedAndAbsent = left.every((b) => b.providerBoxId !== machineId);
  if (!deletedAndAbsent) throw new Error(`Machine ${machineId} was still listed after delete`);
  log(`${machineId} is gone from the list`);
  return { machineId, heldMs: Date.now() - startedAt, pollsWhileAlive, ...(envFile !== undefined ? { envFile } : {}), pausedAndResumed, deletedAndAbsent };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.env.TB_LIVE_INSTABOX !== '1') {
    console.log('Skipped: set TB_LIVE_INSTABOX=1, INSTABOX_API_KEY and INSTABOX_SNAPSHOT_ID to run the live InstaBox test.');
    process.exit(0);
  }
  const token = process.env.INSTABOX_API_KEY?.trim();
  const snapshotId = process.env.INSTABOX_SNAPSHOT_ID?.trim();
  if (!token || !snapshotId) {
    console.error('INSTABOX_API_KEY and INSTABOX_SNAPSHOT_ID are required when TB_LIVE_INSTABOX=1.');
    process.exit(1);
  }
  const { load } = await import('../../test/helpers/convex-memory.ts');
  const { instaboxProvider, INSTABOX_API } = load('boxProviders/instabox');
  const exec = async (id: string, cmd: string) => {
    const res = await fetch(`${INSTABOX_API}/v1/machines/${encodeURIComponent(id)}/exec`, { method: 'POST', redirect: 'error', headers: { 'x-api-key': token, 'content-type': 'application/json' }, body: JSON.stringify({ cmd }) });
    if (!res.ok) throw new Error(`InstaBox answered ${res.status}`);
    return String(((await res.json()) as { stdout?: string }).stdout ?? '');
  };
  // A snapshot made by an import starts only at the size it was saved at
  // (4 vCPU / 8 GiB for an import, InstaBox's default), so the machine takes the snapshot's own.
  const snap = (await fetch(`${INSTABOX_API}/v1/snapshots/${encodeURIComponent(snapshotId)}`, { redirect: 'error', headers: { 'x-api-key': token } })
    .then((r) => (r.ok ? r.json() : undefined))
    .catch(() => undefined)) as { defaultSpec?: { vcpus?: number; memMiB?: number } | null } | undefined;
  const size = snap?.defaultSpec?.vcpus && snap.defaultSpec.memMiB ? { cpus: snap.defaultSpec.vcpus, memoryMb: snap.defaultSpec.memMiB } : undefined;
  console.log(`[instabox-e2e] Size: ${size ? `${size.cpus} vCPU / ${size.memoryMb / 1024} GiB, the snapshot's own` : '2 vCPU / 4 GiB (the snapshot names none)'}`);
  runInstaboxE2E({
    ...(size ?? {}),
    // Open outbound network here: the test is about the machine's life, not the allowlist.
    provider: instaboxProvider({ token, egressAllowlist: null }),
    snapshotId,
    syncUrl: process.env.THREADBEAR_SYNC_URL?.trim() || 'https://example.convex.cloud',
    ...(process.env.THREADBEAR_BOX_BOOT?.trim() ? { bootToken: process.env.THREADBEAR_BOX_BOOT.trim() } : {}),
    exec,
    holdMs: Math.max(0, Number(process.env.INSTABOX_E2E_HOLD_MINUTES ?? '31')) * 60_000,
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
