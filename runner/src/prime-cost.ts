// Prime Sandboxes monthly cost estimator and wallet reader (runner/src/cloud-setup.ts).
// Prime publishes per-hour sandbox rates (docs.primeintellect.ai/sandboxes/overview):
//   $0.02   / vCPU-hour (running)
//   $0.0125 / GiB RAM-hour (running)
//   $0.0002 / GiB disk-hour (running and paused)
// Paused sandboxes stop billing CPU and RAM and bill disk only.
import { monthStart } from './fly-cost.ts';

export const PRIME_PRICES = {
  vcpuHour: 0.02,
  ramGbHour: 0.0125,
  diskGbHour: 0.0002,
};

export type PrimeSandboxRecord = {
  id: string;
  status?: string;
  cpuCores?: number;
  memoryGB?: number;
  diskSizeGB?: number;
  createdAt?: string;
  startedAt?: string | null;
  terminatedAt?: string | null;
};

export type PrimeCloudCost = {
  provider: 'prime';
  account: string;
  monthStart: number;
  asOf: number;
  usd: number;
  hours: number;
  boxes: number;
  // Populated when the API key has `billing:read` scope.
  balanceUsd?: number;
};

/** Running hourly rate in USD for a Prime sandbox of the given size. */
export function primeHourlyRate(cpus: number, memoryMb: number, diskGb = 10): number {
  const ramGb = memoryMb / 1024;
  return cpus * PRIME_PRICES.vcpuHour + ramGb * PRIME_PRICES.ramGbHour + diskGb * PRIME_PRICES.diskGbHour;
}

/** Rough monthly USD estimate assuming `activeHoursPerDay` active hours/day + 24/7 disk. */
export function estimatePrimeMonthlyUsd(cpus: number, memoryMb: number, diskGb = 10, activeHoursPerDay = 2): number {
  const ramGb = memoryMb / 1024;
  const activeHours = activeHoursPerDay * 30;
  const compute = activeHours * (cpus * PRIME_PRICES.vcpuHour + ramGb * PRIME_PRICES.ramGbHour);
  const disk = 24 * 30 * diskGb * PRIME_PRICES.diskGbHour;
  return Math.round((compute + disk) * 100) / 100;
}

function overlapMs(a: number, b: number, from: number, to: number): number {
  return Math.max(0, Math.min(b, to) - Math.max(a, from));
}

export function estimatePrimeCost(
  account: string,
  sandboxes: PrimeSandboxRecord[],
  now: number,
  balanceUsd?: number,
): PrimeCloudCost {
  const from = monthStart(now);
  let usd = 0;
  let secs = 0;
  let boxes = 0;

  for (const sb of sandboxes) {
    const startMs = Date.parse(sb.startedAt || sb.createdAt || '');
    if (!Number.isFinite(startMs)) continue;
    const status = (sb.status ?? '').toUpperCase();
    const endMs = sb.terminatedAt ? Date.parse(sb.terminatedAt) : status === 'TERMINATED' || status === 'TIMEOUT' ? startMs : now;
    if (!Number.isFinite(endMs) || endMs <= startMs) continue;
    const ms = overlapMs(startMs, endMs, from, now);
    if (ms <= 0) continue;

    boxes += 1;
    const hours = ms / 3_600_000;
    const cpus = sb.cpuCores ?? 1;
    const ramGb = sb.memoryGB ?? 2;
    const diskGb = sb.diskSizeGB ?? 10;
    if (status === 'PAUSED') {
      // Conservative estimate when currently paused: disk billed across the span.
      usd += hours * diskGb * PRIME_PRICES.diskGbHour;
    } else {
      secs += ms / 1000;
      usd += hours * (cpus * PRIME_PRICES.vcpuHour + ramGb * PRIME_PRICES.ramGbHour + diskGb * PRIME_PRICES.diskGbHour);
    }
  }

  return {
    provider: 'prime',
    account,
    monthStart: from,
    asOf: now,
    usd: Math.round(usd * 100) / 100,
    hours: Math.round((secs / 3600) * 10) / 10,
    boxes,
    ...(balanceUsd !== undefined ? { balanceUsd: Math.round(balanceUsd * 100) / 100 } : {}),
  };
}
