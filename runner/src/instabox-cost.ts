// What an InstaBox cloud runner costs (runner/src/cloud-setup.ts). The unit
// prices and plans are InstaBox's published ones
// (https://instabox.sh/docs/account/pricing, read 5 Dec 2026):
//   $0.004   / vCPU-hour, while running, by the second
//   $0.00225 / GiB of memory an hour, while running
//   $0.00011 / GiB of disk an hour, beyond what the plan includes
// A paused or stopped machine costs only its disk. A paid plan's monthly fee
// comes with the same amount in credits, which usage comes out of first.
// This month's real numbers come from InstaBox itself (GET /v1/usage/machines
// filtered by the runner's tag, and the workspace's usage on GET /v1/orgs),
// so nothing here guesses at a bill: the estimates are for the size picker.
import { monthStart } from './fly-cost.ts';

export const INSTABOX_PRICES = { vcpuHour: 0.004, ramGbHour: 0.00225, diskGbHour: 0.00011, egressGb: 0.02 };

// Fee, the credits it comes with, and the disk it includes across the workspace.
export const INSTABOX_PLANS: Record<string, { feeUsd: number; creditsUsd: number; includedDiskGb: number }> = {
  pro: { feeUsd: 20, creditsUsd: 20, includedDiskGb: 200 },
  builder: { feeUsd: 100, creditsUsd: 100, includedDiskGb: 1024 },
  team: { feeUsd: 500, creditsUsd: 500, includedDiskGb: 5120 },
};

const cents = (n: number) => Math.round(n * 100) / 100;

/** A running machine's price an hour: 2 vCPU / 4 GiB is $0.017. */
export function instaboxHourlyRate(cpus: number, memoryMb: number): number {
  return Math.round((cpus * INSTABOX_PRICES.vcpuHour + (memoryMb / 1024) * INSTABOX_PRICES.ramGbHour) * 1e6) / 1e6;
}

export type InstaboxEstimate = {
  // vCPU and memory at list prices for the month (30 days).
  computeUsd: number;
  // The plan's fee: charged whatever runs.
  planUsd: number;
  // Compute beyond the plan's credits.
  overageUsd: number;
  // What the month comes to: the fee, and compute past the credits.
  totalUsd: number;
};

/**
 * A month of `boxes` machines awake `activeHoursPerDay` hours a day, on a
 * plan. Disk isn't counted: a plan includes far more than a few boxes use,
 * and InstaBox doesn't publish a machine's default disk size.
 */
export function estimateInstaboxMonthly(o: { cpus: number; memoryMb: number; boxes?: number; activeHoursPerDay?: number; plan?: string }): InstaboxEstimate {
  const plan = INSTABOX_PLANS[o.plan ?? 'pro'] ?? INSTABOX_PLANS.pro!;
  const hours = Math.max(0, Math.min(24, o.activeHoursPerDay ?? 24)) * 30 * Math.max(0, o.boxes ?? 1);
  const compute = hours * instaboxHourlyRate(o.cpus, o.memoryMb);
  const overage = Math.max(0, compute - plan.creditsUsd);
  return { computeUsd: cents(compute), planUsd: plan.feeUsd, overageUsd: cents(overage), totalUsd: cents(plan.feeUsd + overage) };
}

// One machine's usage this month, as GET /v1/usage/machines gives it.
export type InstaboxMachineUsage = { id: string; runningSeconds?: number; computeUSD?: number; diskUSD?: number; egressUSD?: number; deletedAt?: string; free?: boolean };

// The workspace's own numbers (GET /v1/orgs, `usage`): what it's billed after the plan's credits.
export type InstaboxOrgUsage = { costUSD?: number; creditRemainingUSD?: number; allowanceUSD?: number; overageUSD?: number; running?: number; machines?: number };

export type InstaboxCloudCost = {
  provider: 'instabox';
  account: string;
  monthStart: number;
  asOf: number;
  // This runner's boxes this month at list prices, before the plan's credits.
  usd: number;
  hours: number;
  boxes: number;
  plan?: string;
  // The whole workspace this month, other machines included.
  workspaceUsd?: number;
  // What's left of the month's credits.
  balanceUsd?: number;
  // Usage past the credits so far: what's billed on top of the plan's fee.
  overageUsd?: number;
};

export function instaboxCost(account: string, machines: InstaboxMachineUsage[], now: number, org?: InstaboxOrgUsage, plan?: string): InstaboxCloudCost {
  let usd = 0;
  let secs = 0;
  for (const m of machines) {
    usd += (m.computeUSD ?? 0) + (m.diskUSD ?? 0) + (m.egressUSD ?? 0);
    secs += m.runningSeconds ?? 0;
  }
  const num = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? cents(n) : undefined);
  const workspaceUsd = num(org?.costUSD);
  const balanceUsd = num(org?.creditRemainingUSD);
  const overageUsd = num(org?.overageUSD);
  return {
    provider: 'instabox',
    account,
    monthStart: monthStart(now),
    asOf: now,
    usd: cents(usd),
    hours: Math.round((secs / 3600) * 10) / 10,
    boxes: machines.length,
    ...(plan ? { plan } : {}),
    ...(workspaceUsd !== undefined ? { workspaceUsd } : {}),
    ...(balanceUsd !== undefined ? { balanceUsd } : {}),
    ...(overageUsd !== undefined ? { overageUsd } : {}),
  };
}
