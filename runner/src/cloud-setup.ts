// Setting up a Fly virtual runner from the Mac (docs/virtual-runners.md,
// "Setting one up"; docs/protocol/keys.md, "Cloud setup"): one Fly token in,
// or flyctl's own sign-in, and every step the forking notes list by hand
// done here. Each step checks first and does only what's missing, so a
// second run changes nothing, and the same steps answer Check again.
//
// What it writes is what Mike's backend already reads: FLY_API_TOKEN,
// FLY_APP and FLY_ORG as Convex env vars (convex/boxProviders/fly.ts
// flyFromEnv), BOX_SEAL_KEY only when it isn't set (a new one would make
// every sealed cloud token unreadable, convex/boxes.ts), the box image
// built here and pushed as registry.fly.io/<app>:latest, and a
// runnerServices row through boxes:setRunnerService naming that image by
// its digest. A box only boots an image pinned by digest (Mike's
// convex/boxImage.ts, 25 Nov 2026 release): a row left on :latest follows
// main, which boots only what main's box-image workflow promoted, and this
// Mac can't promote. So the row is pinned to the digest this Mac pushed,
// and Rebuild pins it to the new one. Nothing in convex/ changes for it.
//
// The Fly token goes to the backend's env, to flyctl's environment for the
// build, and nowhere else: not to disk, the log or an error. It's handed to
// the transcript scrubber the moment it's seen (rememberToken).
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Logger } from './log.ts';
import { ErrorCode, RpcError } from './protocol.ts';
import { rememberToken } from './year-token.ts';
import { estimate, type CloudCost, type FlyMachine } from './fly-cost.ts';
import { estimatePrimeCost, type PrimeCloudCost, type PrimeSandboxRecord } from './prime-cost.ts';
import { instaboxCost, instaboxHourlyRate, type InstaboxCloudCost, type InstaboxMachineUsage, type InstaboxOrgUsage } from './instabox-cost.ts';

const FLY_API = 'https://api.machines.dev/v1';
const PRIME_API_ROOT = 'https://api.primeintellect.ai/api/v1';
// A registry digest, as boxProviders/types.ts PINNED_IMAGE wants after the @.
const IMAGE_DIGEST = /^sha256:[0-9a-f]{64}$/;
const PRIME_PINNED = /^prime\/[a-z0-9][a-z0-9._-]{0,63}\/[a-z0-9][a-z0-9._/-]{0,127}:(?!latest$)[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/;
const OCI_PINNED = /^[a-z0-9.-]+(?::[0-9]{1,5})?\/[a-z0-9._/-]{1,200}@sha256:[0-9a-f]{64}$/;
const PRIME_TOKEN = /^[\x21-\x7e]{16,1000}$/;
const ACCOUNT_KEY = /^[a-zA-Z0-9_-]{1,32}$/;
const INSTABOX_API = 'https://api.instabox.sh';
// An InstaBox API key: ibk_ and 52 characters (https://instabox.sh/docs/api.md), with room for a longer one.
const INSTABOX_TOKEN = /^ibk_[A-Za-z0-9_-]{20,200}$/;
// A snapshot's id, the only thing a box boots from (convex/boxProviders/types.ts INSTABOX_PINNED_IMAGE).
const INSTABOX_SNAPSHOT_ID = /^(?:sn|im)_[a-z0-9]{8,64}$/;
const INSTABOX_SNAPSHOT_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
// The sizes InstaBox sells (convex/boxProviders/instabox.ts INSTABOX_SPECS).
const INSTABOX_SIZES: readonly (readonly [number, number])[] = [[2, 4096], [4, 8192], [8, 16384], [16, 32768], [32, 65536]];
// The scopes a restricted key needs: read and change machines, delete them, read snapshots.
const INSTABOX_SCOPES = 'machines:read, machines:write, machines:delete and images:read';
// The name the docs' import command gives the snapshot; setup looks for it when no id is given.
const INSTABOX_SNAPSHOT_PREFIX = 'threadbear-runner';
// An import pulls the image, lays it over a machine, restarts it and saves it: InstaBox's own default bound is 30 minutes.
const IMPORT_MS = 35 * 60_000;
/** The app's image named by digest, the only form a box boots (convex/boxImage.ts). */
function pinned(app: string, digest: string): string {
  return `registry.fly.io/${app}@${digest}`;
}

function isPrimeImagePinned(image: string): boolean {
  return PRIME_PINNED.test(image) || OCI_PINNED.test(image);
}

function primeAccountSuffix(accountKey?: string): string {
  const trimmed = accountKey?.trim();
  if (!trimmed) return '';
  if (!ACCOUNT_KEY.test(trimmed)) {
    throw bad('accountKey must be 1 to 32 letters, numbers, underscores or dashes.');
  }
  return `_${trimmed.toUpperCase().replace(/-/g, '_')}`;
}

export type Run = { ok: boolean; out: string; err: string; code?: number | null };

export type StepId =
  | 'flyctl'
  | 'token'
  | 'app'
  | 'backend'
  | 'image'
  | 'updates'
  | 'service'
  | 'test'
  | 'archived'
  | 'unlist'
  | 'unset'
  | 'flyApp'
  | 'primeKey'
  | 'primeScopes'
  | 'primeBalance'
  | 'primeImage'
  | 'primeCleanup'
  | 'instaboxKey'
  | 'instaboxPlan'
  | 'instaboxSnapshot'
  | 'instaboxCleanup';
type StepState = 'todo' | 'doing' | 'ok' | 'warn' | 'fail' | 'skipped';
export type Step = { id: StepId; title: string; state: StepState; detail?: string };

export type CloudProvider = 'fly' | 'prime' | 'instabox';
type KeyProvider = 'prime' | 'instabox';

// What InstaBox's API answers with, as far as setup reads it (https://api.instabox.sh/v1/openapi.json).
type InstaboxOrg = {
  id?: string;
  name?: string;
  tier?: string;
  disabledAt?: string;
  allowedSpecs?: { vcpus?: number; memMiB?: number }[];
  limits?: { alwaysOn?: boolean; maxRunning?: number; spendCapUSD?: number | null };
  billing?: { status?: string };
  usage?: InstaboxOrgUsage;
};
type InstaboxSnapshot = { id: string; name?: string; status?: string; sizeLocked?: boolean; defaultSpec?: { vcpus?: number; memMiB?: number } | null; createdAt?: string; error?: string };
type InstaboxMachineInfo = { id: string; state?: string; autoSuspendAfterSeconds?: number | null; maxRunMinutes?: number };
type InstaboxOp = { id: string; machineId?: string; state: string; phase?: string; error?: { code?: string; message?: string } | null; machine?: InstaboxMachineInfo | null };

export type SetupParams = {
  provider?: CloudProvider;
  // A pasted token, or none to mint one with flyctl's own sign-in (`fly auth login`).
  token?: string;
  useFlyctl?: boolean;
  org?: string;
  app?: string;
  name?: string;
  serviceId?: string;
  cpus?: number;
  memoryMb?: number;
  // Prime-specific optional settings
  image?: string;
  diskGb?: number;
  teamId?: string;
  accountKey?: string;
  monthlyBudgetUsd?: number;
  isDefault?: boolean;
  // InstaBox only. `image` is the snapshot's id or name; with none, the OCI
  // image to import as one (the instabox CLI does it). And the boxes'
  // outbound network: 'default' (the allowlist), 'open', or extra names, comma separated.
  sourceImage?: string;
  egress?: string;
};

export type TestConnectionParams = {
  provider: KeyProvider;
  token: string;
  teamId?: string;
};

export type TestConnectionResult = {
  ok: boolean;
  provider: KeyProvider;
  last4: string;
  balanceUsd?: number;
  expiresAt?: string | null;
  // Newest COMPLETED pinned threadbear-box image found on the Prime account, if any.
  detectedImage?: string;
  images?: string[];
  warnings: string[];
  error?: string;
  // InstaBox: the key's workspace, its plan, whether the plan can turn idle
  // pause off (a cloud runner needs it), and the sizes it may make.
  workspace?: string;
  plan?: string;
  alwaysOn?: boolean;
  sizes?: { cpus: number; memoryMb: number; hourUsd: number }[];
  // InstaBox, for filling the form in: the newest ready snapshot of the box
  // image in the workspace (what setup would pick with Snapshot left empty),
  // and with none, the image setup would import (the Fly runner's own).
  snapshot?: { id: string; name: string; cpus?: number; memoryMb?: number };
  importImage?: string;
};

export type RotateKeyParams = {
  provider: KeyProvider;
  token: string;
  accountKey?: string;
  teamId?: string;
};

export type ServiceHealth = {
  state: 'connected' | 'key_expired' | 'no_balance' | 'error';
  checkedAt: number;
  detail?: string;
  balanceUsd?: number;
  last4?: string;
};

export type Service = {
  serviceId: string;
  name: string;
  provider: string;
  image: string;
  box: { cpus: number; memoryMb: number; diskGb?: number };
  accountKey?: string;
  isDefault?: boolean;
  monthlyBudgetUsd?: number;
  running: number;
  asleep: number;
};

export type CloudStatus = {
  // The last setup, check or rebuild this runner ran, or is running.
  /** `provider` and `serviceId` say whose job it is, so Settings draws its steps under that runner and not under another one. */
  job?: { kind: 'setup' | 'check' | 'rebuild' | 'remove'; provider: CloudProvider; serviceId?: string; running: boolean; steps: Step[]; startedAt: number; endedAt?: number; error?: string };
  services: Service[];
  // The last cloud.cost this runner worked out, if any since it started.
  cost?: CloudCost;
  primeCost?: PrimeCloudCost;
  instaboxCost?: InstaboxCloudCost;
  health?: Record<string, ServiceHealth>;
  // Whether the primeProvider experiment is enabled on this runner.
  primeEnabled?: boolean;
  // Whether the instaboxProvider experiment is.
  instaboxEnabled?: boolean;
};

export type CloudDeps = {
  // The virtualRunners experiment on, a backend of API 94 and the owner key.
  on(): boolean;
  // Whether the primeProvider experiment is enabled (defaults true when omitted in unit tests).
  primeEnabled?(): boolean;
  // Whether the instaboxProvider experiment is (the same default).
  instaboxEnabled?(): boolean;
  call(kind: 'action' | 'query' | 'mutation', fn: string, args: Record<string, unknown>): Promise<unknown>;
  // The Convex CLI on this Mac's deploy key (runner-keys.ts convexCli): env get, set.
  convex(args: string[], input?: string): Run;
  // flyctl and gh. The token comes in env, never in args.
  exec(cmd: string, args: string[], opts?: { env?: NodeJS.ProcessEnv; input?: string; cwd?: string; timeoutMs?: number }): Promise<Run>;
  fetch(url: string, init?: RequestInit): Promise<Response>;
  // The Threadbear checkout the runner came from (release.ts ownCheckout): the image builds from its runner/.
  checkout(): string;
  log: Logger;
  now(): number;
  flyApi?: string;
  primeApi?: string;
  instaboxApi?: string;
  sleep?(ms: number): Promise<void>;
};

const TITLES: Record<StepId, string> = {
  flyctl: 'flyctl installed',
  token: 'Fly token works',
  app: 'App for the boxes',
  backend: 'Token and keys saved to your backend',
  image: 'Box image',
  updates: 'Image follows main (GitHub)',
  service: 'Cloud runner',
  test: 'Test box: start, check, delete',
  archived: 'Its threads are archived',
  unlist: 'Cloud runner removed',
  unset: 'Token and app cleared from your backend',
  flyApp: 'Fly app',
  primeKey: 'Prime API key works',
  primeScopes: 'Prime key permissions',
  primeBalance: 'Prime billing balance',
  primeImage: 'Prime box image',
  primeCleanup: 'Prime sandboxes cleaned up',
  instaboxKey: 'InstaBox API key works',
  instaboxPlan: 'Plan can keep a box awake',
  instaboxSnapshot: 'Box image snapshot',
  instaboxCleanup: 'InstaBox machines cleaned up',
};

export type RemoveParams = { serviceId?: string; deleteApp?: boolean; provider?: CloudProvider };
export type CheckParams = { provider?: CloudProvider; serviceId?: string };
export type RebuildParams = { provider?: CloudProvider; serviceId?: string; sourceImage?: string };
export type CostParams = { provider?: CloudProvider; serviceId?: string; accountKey?: string };

const SETUP: StepId[] = ['flyctl', 'token', 'app', 'backend', 'image', 'updates', 'service', 'test'];
const CHECK: StepId[] = ['flyctl', 'token', 'app', 'backend', 'service'];
const PRIME_SETUP: StepId[] = ['primeKey', 'primeScopes', 'primeBalance', 'primeImage', 'backend', 'service', 'test'];
const PRIME_CHECK: StepId[] = ['primeKey', 'primeBalance', 'backend', 'service'];
const PRIME_REBUILD: StepId[] = ['primeKey', 'primeImage', 'backend', 'service'];
const PRIME_REMOVE: StepId[] = ['archived', 'unlist', 'primeCleanup', 'unset'];
const INSTABOX_SETUP: StepId[] = ['instaboxKey', 'instaboxPlan', 'instaboxSnapshot', 'backend', 'service', 'test'];
const INSTABOX_CHECK: StepId[] = ['instaboxKey', 'instaboxPlan', 'instaboxSnapshot', 'backend', 'service'];
const INSTABOX_REBUILD: StepId[] = ['instaboxKey', 'instaboxSnapshot', 'service'];
const INSTABOX_REMOVE: StepId[] = ['archived', 'unlist', 'instaboxCleanup', 'unset'];

// Fly's names: lower case letters, digits and dashes.
const APP_NAME = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;
const ORG_SLUG = /^[a-z0-9][a-z0-9-]{0,62}$/;
// A token from `fly tokens create` (FlyV1 fm2_…) or an older personal one (fo1_…).
const FLY_TOKEN = /^(?:FlyV1 [A-Za-z0-9_+/=,.-]{20,}|fo1_[A-Za-z0-9_-]{20,})$/;

const MB_STEP = 256;
const FLY_SUSPEND_MAX_MB = 2048;
// The image build: Claude Code's download and npm ci on Fly's remote builder.
const BUILD_MS = 20 * 60_000;
const BUILD_TRIES = 3;
// flyctl's words when the builder or the network let go, not when the build is wrong.
const NETWORK_BLIP = /timed out|timeout|code = Unavailable|connection reset|broken pipe|unexpected EOF|i\/o timeout|502 Bad Gateway|503 Service Unavailable|no route to host/i;
const REGISTRY_ACCEPT = 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json';
// The smoke box: no boot token, so the runner says why and exits 64 (runner/box/smoke.sh).
const NO_BOOT_EXIT = 64;

const bad = (m: string) => new RpcError(ErrorCode.badParams, m);

export function cleanToken(raw: string): string {
  // A paste keeps `FlyV1 ` and loses any newlines and surrounding space.
  const t = raw.replace(/[\r\n]+/g, '').trim();
  return t.startsWith('FlyV1') ? `FlyV1 ${t.slice(5).trim()}` : t.replace(/\s+/g, '');
}

export function looksLikeFlyToken(t: string): boolean {
  return FLY_TOKEN.test(t);
}

function looksLikePrimeToken(t: string): boolean {
  return PRIME_TOKEN.test(t);
}

export function looksLikeInstaboxToken(t: string): boolean {
  return INSTABOX_TOKEN.test(t);
}

/** The Convex env var an InstaBox account's key is kept in: INSTABOX_API_KEY, or INSTABOX_API_KEY_<ACCOUNT>. */
export function instaboxKeyEnv(accountKey?: string): string {
  return `INSTABOX_API_KEY${primeAccountSuffix(accountKey)}`;
}

/** The default app name: tb-boxes- and something of this Mac's user, made safe for Fly. */
export function defaultAppName(user = os.userInfo().username): string {
  const tail = user.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'me';
  return `tb-boxes-${tail}`;
}

// Hide a token wherever it might show: in flyctl's, Fly's, or Prime's own words.
function scrub(s: string, token: string | undefined): string {
  let out = s;
  if (token) {
    out = out.split(token).join('[REDACTED]');
    const bare = token.replace(/^FlyV1 /, '');
    if (bare.length > 12) out = out.split(bare).join('[REDACTED]');
  }
  return out
    .replace(/FlyV1 [A-Za-z0-9_+/=,.-]{20,}/g, 'FlyV1 [REDACTED]')
    .replace(/\bfo1_[A-Za-z0-9_-]{20,}/g, 'fo1_[REDACTED]')
    .replace(/\bpit_[A-Za-z0-9_-]{16,}/g, 'pit_[REDACTED]')
    .replace(/\bib[ka]_[A-Za-z0-9_-]{16,}/g, 'ibk_[REDACTED]');
}

/** owner/repo from a GitHub remote URL (https or ssh), else undefined. */
export function githubRepo(url: string): string | undefined {
  const m = /github\.com[:/]([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/.exec(url.trim());
  return m?.[1];
}

function lastLine(s: string): string {
  const lines = s.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  return (lines[lines.length - 1] ?? '').slice(0, 300);
}

// The token flyctl prints, whole: an org token runs to hundreds of characters,
// so it mustn't go through lastLine's cut.
function tokenLine(s: string): string {
  const lines = s.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  return lines[lines.length - 1] ?? '';
}

export class CloudSetup {
  private job: CloudStatus['job'];
  private lastCost: CloudCost | undefined;
  private lastPrimeCost: PrimeCloudCost | undefined;
  private lastInstaboxCost: InstaboxCloudCost | undefined;
  private serviceHealth: Record<string, ServiceHealth> = {};
  private going: Promise<void> | undefined;
  private deps: CloudDeps;
  constructor(deps: CloudDeps) {
    this.deps = deps;
  }

  private mustBeOn(): void {
    if (!this.deps.on()) throw bad("Cloud runners aren't on for this runner (the virtualRunners experiment, a backend of API 94 and the main Mac's key).");
  }

  private isPrimeEnabled(): boolean {
    return this.deps.primeEnabled ? this.deps.primeEnabled() : true;
  }

  private mustHavePrime(): void {
    if (!this.isPrimeEnabled()) {
      throw bad('Prime Sandboxes is an experimental provider and is off. Turn on "Prime Sandboxes cloud runner" in Settings > Experiments first.');
    }
  }

  private isInstaboxEnabled(): boolean {
    return this.deps.instaboxEnabled ? this.deps.instaboxEnabled() : true;
  }

  private mustHaveInstabox(): void {
    if (!this.isInstaboxEnabled()) {
      throw bad('InstaBox is an experimental provider and is off. Turn on "InstaBox cloud runner" in Settings > Experiments first.');
    }
  }

  private api(): string {
    return (this.deps.flyApi ?? FLY_API).replace(/\/$/, '');
  }

  private primeApiRoot(): string {
    return (this.deps.primeApi ?? PRIME_API_ROOT).replace(/\/$/, '');
  }

  private async fly<T>(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json?: T; text: string }> {
    const res = await this.deps.fetch(`${this.api()}${p}`, {
      method,
      headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await res.text();
    let json: T | undefined;
    try {
      json = text ? (JSON.parse(text) as T) : undefined;
    } catch {
      json = undefined;
    }
    return { status: res.status, json, text: scrub(text, token).slice(0, 300) };
  }

  private async prime<T>(token: string, method: string, p: string, body?: unknown): Promise<{ status: number; json?: T; text: string }> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 30_000);
    let res: Response;
    let text: string;
    try {
      res = await this.deps.fetch(`${this.primeApiRoot()}${p}`, {
        method,
        // Never follow redirects when sending an Authorization: Bearer header.
        redirect: 'error',
        signal: abort.signal,
        headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await res.text();
    } catch (e) {
      const msg = abort.signal.aborted ? 'Prime did not answer within 30s' : scrub(String((e as Error)?.message ?? e), token);
      throw new RpcError(ErrorCode.other, `Prime request failed: ${msg.slice(0, 300)}`);
    } finally {
      clearTimeout(timer);
    }
    let json: T | undefined;
    try {
      json = text ? (JSON.parse(text) as T) : undefined;
    } catch {
      json = undefined;
    }
    return { status: res.status, json, text: scrub(text, token).slice(0, 300) };
  }

  /** cloud.status: the last job and the virtual runners, never a token. */
  async status(): Promise<CloudStatus> {
    this.mustBeOn();
    const hasHealth = Object.keys(this.serviceHealth).length > 0;
    return {
      ...(this.job ? { job: { ...this.job, steps: this.job.steps.map((s) => ({ ...s })) } } : {}),
      services: await this.services(),
      ...(this.lastCost ? { cost: { ...this.lastCost } } : {}),
      ...(this.lastPrimeCost ? { primeCost: { ...this.lastPrimeCost } } : {}),
      ...(this.lastInstaboxCost ? { instaboxCost: { ...this.lastInstaboxCost } } : {}),
      ...(hasHealth ? { health: Object.fromEntries(Object.entries(this.serviceHealth).map(([k, v]) => [k, { ...v }])) } : {}),
      primeEnabled: this.isPrimeEnabled(),
      instaboxEnabled: this.isInstaboxEnabled(),
    };
  }

  /**
   * cloud.testConnection: verifies a pasted Prime API key with a harmless read
   * (`GET /api/v1/sandbox?per_page=1`) before anything is saved. Never logs or
   * returns the key. Best-effort checks scopes and balance when the key allows.
   */
  async testConnection(p: TestConnectionParams): Promise<TestConnectionResult> {
    this.mustBeOn();
    if (p.provider === 'instabox') {
      this.mustHaveInstabox();
      return this.testInstaboxKey(p.token ?? '');
    }
    if (p.provider !== 'prime') throw bad('testConnection supports the providers "prime" and "instabox".');
    this.mustHavePrime();
    return this.testPrimeKey(p.token ?? '', p.teamId);
  }

  private async testPrimeKey(rawToken: string, teamId?: string): Promise<TestConnectionResult> {
    const token = cleanToken(rawToken);
    if (!looksLikePrimeToken(token)) throw bad("That doesn't look like a Prime API key.");
    rememberToken(token);
    const last4 = token.slice(-4);
    const warnings: string[] = [];
    const teamQ = teamId?.trim() ? `&team_id=${encodeURIComponent(teamId.trim())}` : '';
    const ping = await this.prime<{ sandboxes?: unknown[] }>(token, 'GET', `/sandbox?per_page=1${teamQ}`);
    if (ping.status === 401 || ping.status === 403) {
      this.deps.log.warn('cloud prime connection test rejected', { status: ping.status, last4 });
      return { ok: false, provider: 'prime', last4, warnings, error: 'Prime rejected the API key. Check that you copied the full key and granted Sandboxes Read and Write permissions.' };
    }
    if (ping.status >= 300) {
      this.deps.log.warn('cloud prime connection test failed', { status: ping.status, last4 });
      return { ok: false, provider: 'prime', last4, warnings, error: `Prime answered ${ping.status}: ${ping.text}` };
    }

    // Best-effort scope check via /user/whoami (works without tokens:read scope).
    let scopeChecked = false;
    const whoRes = await this.prime<{ data?: { scope?: Record<string, { read?: boolean; write?: boolean } | null> } }>(token, 'GET', '/user/whoami').catch(() => undefined);
    const whoScope = whoRes?.status === 200 ? whoRes.json?.data?.scope : undefined;
    if (whoScope && typeof whoScope === 'object') {
      scopeChecked = true;
      if (whoScope.sandbox && whoScope.sandbox.write === false) {
        this.deps.log.warn('cloud prime key missing sandbox write scope', { last4 });
        return {
          ok: false,
          provider: 'prime',
          last4,
          warnings,
          error: 'This Prime key only has Sandboxes Read permission. Enable Sandboxes Read and Write at app.primeintellect.ai/dashboard/tokens.',
        };
      }
      const broad = Object.entries(whoScope)
        .filter(([k, v]) => k !== 'sandbox' && k !== 'billing' && k !== 'images' && v && (v.read || v.write))
        .map(([k]) => k);
      if (broad.length) {
        warnings.push(`This key also has permissions beyond Sandboxes (${broad.join(', ')}). A Sandboxes-only key is safer.`);
      }
    }

    // Best-effort token expiry + fallback scope check (dashboard keys may not include `tokens` permission -> skip cleanly on 401/403).
    let expiresAt: string | null | undefined;
    const tokRes = await this.prime<{ data?: { tokenPrefix?: string; scope?: Record<string, { read?: boolean; write?: boolean } | null>; expiresAt?: string | null }[] }>(token, 'GET', '/tokens/').catch(() => undefined);
    if (tokRes && tokRes.status === 200 && Array.isArray(tokRes.json?.data)) {
      const match = tokRes.json.data.find((t) => t.tokenPrefix && token.startsWith(t.tokenPrefix)) ?? tokRes.json.data[0];
      if (match) {
        expiresAt = match.expiresAt ?? null;
        if (!scopeChecked) {
          const broad = Object.entries(match.scope ?? {})
            .filter(([k, v]) => k !== 'sandbox' && k !== 'billing' && k !== 'images' && v && (v.read || v.write))
            .map(([k]) => k);
          if (broad.length) {
            warnings.push(`This key also has permissions beyond Sandboxes (${broad.join(', ')}). A Sandboxes-only key is safer.`);
          }
        }
        if (expiresAt) {
          const leftDays = Math.floor((Date.parse(expiresAt) - this.deps.now()) / 86_400_000);
          if (Number.isFinite(leftDays) && leftDays <= 14) {
            warnings.push(`This key expires in ${Math.max(0, leftDays)} days (${expiresAt.slice(0, 10)}).`);
          }
        }
      }
    }

    // Best-effort billing balance check (only works if `billing:read` was enabled; skip cleanly on 401/403).
    let balanceUsd: number | undefined;
    const walletRes = await this.prime<{ balance_usd?: number; sandbox_credits_remaining_usd?: number }>(token, 'GET', '/billing/wallet').catch(() => undefined);
    if (walletRes && walletRes.status === 200 && walletRes.json) {
      const bal = (walletRes.json.balance_usd ?? 0) + (walletRes.json.sandbox_credits_remaining_usd ?? 0);
      if (Number.isFinite(bal)) {
        balanceUsd = Math.round(bal * 100) / 100;
        if (balanceUsd <= 0) {
          warnings.push('Your Prime balance is $0.00. Add funds at https://app.primeintellect.ai/dashboard/billing before starting boxes.');
        } else if (balanceUsd < 2) {
          warnings.push(`Your Prime balance is low ($${balanceUsd.toFixed(2)}).`);
        }
      }
    }

    // Best-effort auto-detect of the newest COMPLETED pinned threadbear-box image on this account.
    const images = await this.listPrimeBoxImages(token);
    const detectedImage = images[0];

    this.deps.log.info('cloud prime connection test ok', { last4, ...(balanceUsd !== undefined ? { balanceUsd } : {}), ...(detectedImage ? { detectedImage } : {}) });
    return {
      ok: true,
      provider: 'prime',
      last4,
      ...(balanceUsd !== undefined ? { balanceUsd } : {}),
      ...(expiresAt !== undefined ? { expiresAt } : {}),
      images,
      ...(detectedImage ? { detectedImage } : {}),
      warnings,
    };
  }

  /**
   * cloud.rotateKey: tests a new Prime API key and swaps it on the Convex
   * backend without touching running boxes or BOX_SEAL_KEY.
   */
  async rotateKey(p: RotateKeyParams): Promise<{ ok: true; last4: string; warnings: string[] }> {
    this.mustBeOn();
    if (p.accountKey !== undefined && !ACCOUNT_KEY.test(p.accountKey)) throw bad('accountKey must be 1 to 32 letters, numbers, underscores or dashes.');
    if (p.provider === 'instabox') {
      this.mustHaveInstabox();
      const checked = await this.testInstaboxKey(p.token ?? '');
      if (!checked.ok) throw new RpcError(ErrorCode.badParams, checked.error ?? 'InstaBox refused the new API key.');
      // A key of a plan that can't keep a box awake would break every new box.
      if (checked.alwaysOn === false) throw new RpcError(ErrorCode.badParams, `That key's workspace is on the ${checked.plan ?? 'free'} plan, which can't turn idle pause off. A cloud runner needs Pro or higher.`);
      const keyEnv = instaboxKeyEnv(p.accountKey);
      this.envSet(keyEnv, cleanToken(p.token));
      this.deps.log.info('cloud instabox key rotated', { env: keyEnv, last4: checked.last4 });
      return { ok: true, last4: checked.last4, warnings: checked.warnings };
    }
    if (p.provider !== 'prime') throw bad('rotateKey supports the providers "prime" and "instabox".');
    this.mustHavePrime();
    const tested = await this.testConnection({ provider: 'prime', token: p.token, ...(p.teamId ? { teamId: p.teamId } : {}) });
    if (!tested.ok) throw new RpcError(ErrorCode.badParams, tested.error ?? 'Prime rejected the new API key.');
    const token = cleanToken(p.token);
    rememberToken(token);
    const suffix = primeAccountSuffix(p.accountKey);
    const keyEnv = `PRIME_API_KEY${suffix}`;
    this.envSet(keyEnv, token);
    if (p.teamId !== undefined) {
      const teamEnv = `PRIME_TEAM_ID${suffix}`;
      if (p.teamId.trim()) this.envSet(teamEnv, p.teamId.trim());
    }
    this.deps.log.info('cloud prime key rotated', { env: keyEnv, last4: tested.last4 });
    return { ok: true, last4: tested.last4, warnings: tested.warnings };
  }

  /**
   * cloud.cost: this month's cost of the boxes. Fly reads Machine events;
   * Prime reads sandbox runtimes plus optional wallet balance.
   */
  async cost(): Promise<CloudCost>;
  async cost(p: CostParams & { provider: 'prime' }): Promise<PrimeCloudCost>;
  async cost(p: CostParams & { provider: 'instabox' }): Promise<InstaboxCloudCost>;
  async cost(p?: CostParams): Promise<CloudCost | PrimeCloudCost | InstaboxCloudCost>;
  async cost(p: CostParams = {}): Promise<CloudCost | PrimeCloudCost | InstaboxCloudCost> {
    this.mustBeOn();
    let provider: CloudProvider | undefined = p.provider;
    let accountKey = p.accountKey;
    if (!provider && p.serviceId) {
      const svc = (await this.services()).find((x) => x.serviceId === p.serviceId);
      if (svc?.provider === 'prime' || svc?.provider === 'instabox') {
        provider = svc.provider;
        accountKey ??= svc.accountKey;
      }
    }
    if (provider === 'instabox') return this.instaboxMonth(accountKey, p.serviceId);
    if (provider === 'prime') {
      const suffix = primeAccountSuffix(accountKey);
      const keyEnv = `PRIME_API_KEY${suffix}`;
      const teamEnv = `PRIME_TEAM_ID${suffix}`;
      const token = this.envGet(keyEnv);
      if (!token) throw new RpcError(ErrorCode.badParams, `There is no Prime API key (${keyEnv}) set on your backend yet.`);
      rememberToken(token);
      const teamId = this.envGet(teamEnv);
      const teamQ = teamId ? `&team_id=${encodeURIComponent(teamId)}` : '';
      const r = await this.prime<{ sandboxes?: PrimeSandboxRecord[] }>(token, 'GET', `/sandbox?per_page=1000${teamQ}`);
      if (r.status >= 300 || !Array.isArray(r.json?.sandboxes)) throw new RpcError(ErrorCode.other, `Prime answered ${r.status}: ${r.text}`);
      let balanceUsd: number | undefined;
      const w = await this.prime<{ balance_usd?: number; sandbox_credits_remaining_usd?: number }>(token, 'GET', '/billing/wallet').catch(() => undefined);
      if (w && w.status === 200 && w.json) {
        const b = (w.json.balance_usd ?? 0) + (w.json.sandbox_credits_remaining_usd ?? 0);
        if (Number.isFinite(b)) balanceUsd = b;
      }
      this.lastPrimeCost = estimatePrimeCost(accountKey || 'default', r.json.sandboxes, this.deps.now(), balanceUsd);
      return { ...this.lastPrimeCost };
    }
    const token = this.envGet('FLY_API_TOKEN');
    const app = this.envGet('FLY_APP');
    if (!token || !app) throw new RpcError(ErrorCode.badParams, 'There is no cloud runner on Fly yet: set one up first.');
    rememberToken(token);
    const r = await this.fly<FlyMachine[]>(token, 'GET', `/apps/${encodeURIComponent(app)}/machines?include_deleted=true`);
    if (r.status >= 300 || !Array.isArray(r.json)) throw new RpcError(ErrorCode.other, `Fly answered ${r.status}: ${r.text}`);
    this.lastCost = estimate(app, r.json, this.deps.now());
    return { ...this.lastCost };
  }

  private async services(): Promise<Service[]> {
    try {
      const rows = (await this.deps.call('query', 'boxes:runnerServices', {})) as Service[];
      return (rows ?? []).map((r) => ({
        serviceId: r.serviceId,
        name: r.name,
        provider: r.provider,
        image: r.image,
        box: r.box,
        ...(r.accountKey !== undefined ? { accountKey: r.accountKey } : {}),
        ...(r.isDefault !== undefined ? { isDefault: r.isDefault } : {}),
        ...(r.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: r.monthlyBudgetUsd } : {}),
        running: r.running ?? 0,
        asleep: r.asleep ?? 0,
      }));
    } catch (e) {
      this.deps.log.warn('cloud: listing virtual runners failed', { error: String((e as Error)?.message ?? e) });
      return [];
    }
  }

  /** cloud.setup: starts in the background; cloud.status follows it. */
  setup(p: SetupParams): { started: true } {
    this.mustBeOn();
    if (p.provider === 'prime') {
      this.mustHavePrime();
      const params = this.checkPrimeParams(p);
      return this.start('setup', PRIME_SETUP, (steps) => this.runPrimeSetup(params, steps), { provider: 'prime', serviceId: (params as { serviceId?: unknown }).serviceId });
    }
    if (p.provider === 'instabox') {
      this.mustHaveInstabox();
      const params = this.checkInstaboxParams(p);
      return this.start('setup', INSTABOX_SETUP, (steps) => this.runInstaboxSetup(params, steps), { provider: 'instabox', serviceId: (params as { serviceId?: unknown }).serviceId });
    }
    const params = this.checkParams(p);
    return this.start('setup', SETUP, (steps) => this.runSetup(params, steps));
  }

  /** cloud.check: the same checks, nothing changed. */
  check(p: CheckParams = {}): { started: true } {
    this.mustBeOn();
    if (p.provider === 'prime') {
      return this.start('check', PRIME_CHECK, (steps) => this.runPrimeCheck(p, steps), { provider: 'prime', serviceId: p.serviceId });
    }
    if (p.provider === 'instabox') {
      return this.start('check', INSTABOX_CHECK, (steps) => this.runInstaboxCheck(p, steps), { provider: 'instabox', serviceId: p.serviceId });
    }
    return this.start('check', CHECK, (steps) => this.runCheck(steps), { provider: 'fly', serviceId: p.serviceId });
  }

  /** cloud.rebuild: the box image again, from this Mac's checkout. */
  rebuild(p: RebuildParams = {}): { started: true } {
    this.mustBeOn();
    if (p.provider === 'prime') {
      this.mustHavePrime();
      return this.start('rebuild', PRIME_REBUILD, (steps) => this.runPrimeRebuild(p, steps), { provider: 'prime', serviceId: p.serviceId });
    }
    if (p.provider === 'instabox') {
      this.mustHaveInstabox();
      return this.start('rebuild', INSTABOX_REBUILD, (steps) => this.runInstaboxRebuild(p, steps), { provider: 'instabox', serviceId: p.serviceId });
    }
    if (p.serviceId !== undefined && typeof p.serviceId !== 'string') throw bad('serviceId must be a string.');
    // Tagged with the runner Rebuild was pressed on, so only that Fly runner moves to the new image and shows the steps.
    return this.start('rebuild', ['flyctl', 'token', 'image', 'service'], (steps) => this.runRebuild(p, steps), { provider: 'fly', serviceId: p.serviceId });
  }

  /**
   * cloud.remove: the cloud runner out of Threadbear. Its threads must be
   * archived. Clears provider env vars (never BOX_SEAL_KEY), and cleans up
   * provider resources when asked.
   */
  remove(p: RemoveParams = {}): { started: true } {
    this.mustBeOn();
    if (p.serviceId !== undefined && typeof p.serviceId !== 'string') throw bad('serviceId must be a string.');
    if (p.provider === 'prime') {
      return this.start('remove', PRIME_REMOVE, (steps) => this.runPrimeRemove(p, steps), { provider: 'prime', serviceId: p.serviceId });
    }
    if (p.provider === 'instabox') {
      return this.start('remove', INSTABOX_REMOVE, (steps) => this.runInstaboxRemove(p, steps), { provider: 'instabox', serviceId: p.serviceId });
    }
    return this.start('remove', ['archived', 'unlist', 'unset', 'flyApp'], (steps) => this.runRemove(p, steps), { provider: 'fly', serviceId: p.serviceId });
  }

  /** For tests and tb cloud: the job running now, if any. */
  wait(): Promise<void> {
    return this.going ?? Promise.resolve();
  }

  private checkParams(p: SetupParams): Required<Pick<SetupParams, 'org' | 'app' | 'name'>> & SetupParams {
    const token = p.token ? cleanToken(p.token) : undefined;
    if (token && !looksLikeFlyToken(token)) throw bad("That doesn't look like a Fly token (FlyV1 fm2_… from fly tokens create, or fo1_…).");
    if (token) rememberToken(token);
    const org = (p.org ?? 'personal').trim();
    if (!ORG_SLUG.test(org)) throw bad(`${JSON.stringify(org)} isn't a Fly organization name (lower case letters, digits and dashes).`);
    const app = (p.app ?? defaultAppName()).trim();
    if (!APP_NAME.test(app)) throw bad(`${JSON.stringify(app)} can't be a Fly app name: 3 to 63 lower case letters, digits and dashes, not starting or ending with a dash.`);
    const name = (p.name ?? 'Cloud (Fly)').trim();
    if (!name || name.length > 60) throw bad('Give the cloud runner a name of 1 to 60 characters.');
    const cpus = p.cpus ?? 1;
    const memoryMb = p.memoryMb ?? FLY_SUSPEND_MAX_MB;
    if (!Number.isSafeInteger(cpus) || cpus < 1 || cpus > 16) throw bad('CPUs must be a whole number from 1 to 16.');
    if (!Number.isSafeInteger(memoryMb) || memoryMb % MB_STEP || memoryMb < 1024 || memoryMb > FLY_SUSPEND_MAX_MB) throw bad(`Memory must be a multiple of 256 MB from 1024 to ${FLY_SUSPEND_MAX_MB} (Fly can't pause a bigger box).`);
    return { ...p, ...(token ? { token } : { token: undefined }), org, app, name, cpus, memoryMb };
  }

  private start(kind: 'setup' | 'check' | 'rebuild' | 'remove', ids: StepId[], body: (steps: Step[]) => Promise<void>, of: { provider?: CloudProvider; serviceId?: unknown } = {}): { started: true } {
    if (this.job?.running) throw new RpcError(ErrorCode.other, `A cloud ${this.job.kind} is already running. It shows in Settings, Runners.`);
    const steps: Step[] = ids.map((id) => ({ id, title: TITLES[id], state: 'todo' }));
    const serviceId = typeof of.serviceId === 'string' && of.serviceId ? of.serviceId : undefined;
    const job: NonNullable<CloudStatus['job']> = { kind, provider: of.provider ?? 'fly', ...(serviceId ? { serviceId } : {}), running: true, steps, startedAt: this.deps.now() };
    this.job = job;
    this.going = body(steps)
      .catch((e: unknown) => {
        const message = String((e as Error)?.message ?? e);
        job.error = message;
        for (const s of steps) if (s.state === 'doing') Object.assign(s, { state: 'fail', detail: s.detail ?? message });
        this.deps.log.warn(`cloud ${kind} stopped`, { error: message });
      })
      .finally(() => {
        for (const s of steps) if (s.state === 'todo') s.state = 'skipped';
        job.running = false;
        job.endedAt = this.deps.now();
      });
    return { started: true };
  }

  private step(steps: Step[], id: StepId): Step {
    const s = steps.find((x) => x.id === id);
    if (!s) throw new Error(`no step ${id}`);
    return s;
  }

  // Runs one step: a thrown error marks it failed and stops the rest.
  private async doStep(steps: Step[], id: StepId, body: (s: Step) => Promise<void>): Promise<void> {
    const s = this.step(steps, id);
    s.state = 'doing';
    delete s.detail;
    try {
      await body(s);
      if (s.state === 'doing') s.state = 'ok';
    } catch (e) {
      s.state = 'fail';
      s.detail = String((e as Error)?.message ?? e);
      throw new Error(`${s.title}: ${s.detail}`);
    }
  }

  private async flyctl(s: Step): Promise<void> {
    const r = await this.deps.exec('fly', ['version'], { timeoutMs: 15_000 });
    if (!r.ok) throw new Error('flyctl isn\'t installed on this Mac. Install it with: brew install flyctl');
    s.detail = lastLine(r.out).replace(/^fly(?:ctl)?\s+/, '');
  }

  // A token from flyctl's own sign-in: an org token named for Threadbear, a year long.
  private async mint(org: string): Promise<string> {
    const signedIn = await this.deps.exec('fly', ['auth', 'whoami'], { timeoutMs: 20_000 });
    if (!signedIn.ok) throw new Error('flyctl isn\'t signed in. Run fly auth login in a terminal, then try again, or paste a token.');
    const r = await this.deps.exec('fly', ['tokens', 'create', 'org', org, '--name', 'threadbear-boxes', '--expiry', '8760h'], { timeoutMs: 30_000 });
    const t = cleanToken(tokenLine(r.out));
    if (!r.ok || !looksLikeFlyToken(t)) throw new Error(`flyctl couldn't make a token for ${org}: ${scrub(lastLine(r.err) || 'no answer', t)}`);
    rememberToken(t);
    return t;
  }

  private async checkToken(token: string, org: string): Promise<void> {
    const r = await this.fly<{ total_apps?: number }>(token, 'GET', `/apps?org_slug=${encodeURIComponent(org)}`);
    if (r.status === 401 || r.status === 403) throw new Error(`Fly refused the token for ${org} (${r.status}). It needs to be an org token for that organization.`);
    if (r.status >= 300) throw new Error(`Fly answered ${r.status}: ${r.text}`);
  }

  private async ensureApp(token: string, org: string, app: string, s: Step, make: boolean): Promise<void> {
    const got = await this.fly(token, 'GET', `/apps/${encodeURIComponent(app)}`);
    if (got.status === 200) {
      s.detail = app;
      return;
    }
    if (got.status !== 404) throw new Error(`Fly answered ${got.status}: ${got.text}`);
    if (!make) throw new Error(`There's no app ${app} on Fly.`);
    const made = await this.fly(token, 'POST', '/apps', { app_name: app, org_slug: org });
    if (made.status === 422 || made.status === 409) throw new Error(`The name ${app} is taken on Fly. Pick another name.`);
    if (made.status >= 300) throw new Error(`Fly couldn't make ${app} (${made.status}): ${made.text}`);
    s.detail = `${app}, made`;
  }

  private envGet(name: string): string | undefined {
    const r = this.deps.convex(['env', 'get', name]);
    if (!r.ok) return undefined;
    const v = r.out.trim();
    return v || undefined;
  }

  private envSet(name: string, value: string): void {
    const r = this.deps.convex(['env', 'set', name], value);
    if (!r.ok) throw new Error(`Setting ${name} on your backend failed: ${scrub(r.err || 'no answer', value)}`);
  }

  private saveBackend(token: string, org: string, app: string, s: Step): void {
    // Only this Mac's deploy key can set them: a runner without one can't.
    const probe = this.deps.convex(['env', 'list']);
    if (!probe.ok) throw new Error(`This Mac can't change your backend's settings (${scrub(lastLine(probe.err) || 'no deploy key', token)}). Run the setup from the Mac that set Threadbear up.`);
    const done: string[] = [];
    if (this.envGet('FLY_API_TOKEN') !== token) (this.envSet('FLY_API_TOKEN', token), done.push('token'));
    if (this.envGet('FLY_APP') !== app) (this.envSet('FLY_APP', app), done.push('app'));
    if (this.envGet('FLY_ORG') !== org) (this.envSet('FLY_ORG', org), done.push('org'));
    // Never replaced: every sealed cloud token is under the one there.
    if (!this.envGet('BOX_SEAL_KEY')) (this.envSet('BOX_SEAL_KEY', crypto.randomBytes(32).toString('base64')), done.push('a new seal key'));
    s.detail = done.length ? `set ${done.join(', ')}` : 'already set';
  }

  // The digest registry.fly.io has for the app's :latest (sha256:...), or
  // none. The registry takes flyctl's own sign-in (an org token is refused
  // there), so that's tried after the token. Anything unclear is none, and
  // the image is built.
  private async imageDigest(token: string, app: string): Promise<string | undefined> {
    const ask = async (t: string): Promise<{ status: number; digest?: string }> => {
      try {
        const res = await this.deps.fetch(`https://registry.fly.io/v2/${app}/manifests/latest`, {
          method: 'HEAD',
          headers: { authorization: `Basic ${Buffer.from(`x:${t}`).toString('base64')}`, accept: REGISTRY_ACCEPT },
          signal: AbortSignal.timeout(15_000),
        });
        const digest = res.headers.get('docker-content-digest')?.trim();
        return { status: res.status, ...(digest && IMAGE_DIGEST.test(digest) ? { digest } : {}) };
      } catch {
        return { status: 0 };
      }
    };
    const first = await ask(token);
    if (first.status !== 401) return first.status === 200 ? first.digest : undefined;
    const own = await this.deps.exec('fly', ['auth', 'token'], { timeoutMs: 20_000 });
    const t = own.ok ? tokenLine(own.out).trim() : '';
    if (!t) return undefined;
    const second = await ask(t);
    return second.status === 200 ? second.digest : undefined;
  }

  // The image step: :latest's digest, built first when there's none. Throws
  // when the registry won't name a digest even after a build, as no box
  // boots a tag (convex/boxImage.ts).
  private async pinnedImage(token: string, app: string, s: Step, build: boolean): Promise<string> {
    let digest = build ? undefined : await this.imageDigest(token, app);
    if (digest) s.detail = `registry.fly.io/${app}:latest is there already (Rebuild makes a new one)`;
    else {
      await this.build(token, app, s);
      digest = await this.imageDigest(token, app);
    }
    // Fly's registry lets in flyctl's own sign-in, not an org token.
    if (!digest) throw new Error(`Fly's registry didn't give the digest of registry.fly.io/${app}:latest, and a box only boots an image pinned by digest. Sign flyctl in (fly auth login) and try again.`);
    return pinned(app, digest);
  }

  // The image from this Mac's checkout on Fly's remote builder, the same build CI runs (box-image.yml).
  private async build(token: string, app: string, s: Step): Promise<void> {
    const runnerDir = path.join(this.deps.checkout(), 'runner');
    if (!fs.existsSync(path.join(runnerDir, 'box', 'Dockerfile'))) throw new Error(`There's no runner/box/Dockerfile in ${this.deps.checkout()}, so the image can't be built here.`);
    const commit = (await this.deps.exec('git', ['-C', runnerDir, 'rev-parse', 'HEAD'], { timeoutMs: 10_000 })).out.trim() || 'unknown';
    // flyctl wants a config: the app's name, and nothing else of it is deployed.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-fly-'));
    const config = path.join(dir, 'fly.toml');
    fs.writeFileSync(config, `app = ${JSON.stringify(app)}\n`);
    try {
      // Fly's builder sometimes drops the connection part way (a read timing
      // out, "Unavailable"): that's Fly's side, so it tries again before failing.
      for (let tryNo = 1; ; tryNo++) {
        s.detail = tryNo === 1 ? `building ${commit.slice(0, 9)} on Fly's builder` : `Fly's builder dropped the connection, trying again (${tryNo} of ${BUILD_TRIES})`;
        const r = await this.deps.exec(
          'fly',
          ['deploy', '--build-only', '--push', '--remote-only', '--image-label', 'latest', '--config', config, '--dockerfile', path.join(runnerDir, 'box', 'Dockerfile'), '--build-arg', `COMMIT=${commit}`, '--build-arg', `BUILT_AT=${new Date(this.deps.now()).toISOString()}`, '-a', app, runnerDir],
          { env: { FLY_API_TOKEN: token }, cwd: runnerDir, timeoutMs: BUILD_MS },
        );
        if (r.ok) break;
        const why = scrub(lastLine(r.err) || lastLine(r.out) || 'no answer', token);
        if (tryNo < BUILD_TRIES && NETWORK_BLIP.test(`${r.err}\n${r.out}`)) {
          await (this.deps.sleep ?? ((ms: number) => new Promise((res) => setTimeout(res, ms))))(10_000);
          continue;
        }
        throw new Error(NETWORK_BLIP.test(`${r.err}\n${r.out}`) ? `Fly's builder kept dropping the connection (${why}). That's on Fly's side or this network: try again in a few minutes.` : `The build failed: ${why}`);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    s.detail = `registry.fly.io/${app}:latest from ${commit.slice(0, 9)}`;
  }

  // So the image follows main: what box-image.yml reads, on the checkout's GitHub repo. Optional.
  private async github(token: string, app: string, s: Step): Promise<void> {
    const cwd = this.deps.checkout();
    const auth = await this.deps.exec('gh', ['auth', 'status'], { cwd, timeoutMs: 15_000 });
    if (!auth.ok) {
      s.state = 'warn';
      s.detail = 'gh isn\'t signed in here, so the image updates only when you press Rebuild.';
      return;
    }
    // The checkout's own GitHub repo, named: a fork's checkout has Mike's as
    // a second remote, and gh alone would ask which, or pick his.
    const origin = (await this.deps.exec('git', ['-C', cwd, 'remote', 'get-url', 'origin'], { timeoutMs: 10_000 })).out.trim();
    const repo = githubRepo(origin);
    if (!repo) {
      s.state = 'warn';
      s.detail = `This checkout's origin (${origin || 'none'}) isn't on GitHub, so the image updates only when you press Rebuild.`;
      return;
    }
    // Already set on that repo: nothing to make, so no new token each Save.
    const vars = await this.deps.exec('gh', ['variable', 'get', 'FLY_BOX_APP', '-R', repo], { cwd, timeoutMs: 20_000 });
    const secrets = await this.deps.exec('gh', ['secret', 'list', '-R', repo], { cwd, timeoutMs: 20_000 });
    if (vars.ok && vars.out.trim() === app && secrets.ok && /^FLY_BOX_IMAGE_TOKEN\b/m.test(secrets.out)) {
      s.detail = `already set on ${repo}; each push to main builds and checks an image there, and Rebuild moves the cloud runner onto a new one`;
      return;
    }
    // An org token can't make other tokens (Fly: "Not authorized to access
    // createlimitedaccesstoken"), so flyctl's own sign-in makes it when there
    // is one, and the org token is only the fallback.
    const args = ['tokens', 'create', 'deploy', '-a', app, '--name', 'threadbear-box-image', '--expiry', '8760h'];
    let deploy = await this.deps.exec('fly', args, { timeoutMs: 30_000 });
    if (!deploy.ok || !looksLikeFlyToken(cleanToken(tokenLine(deploy.out)))) deploy = await this.deps.exec('fly', args, { env: { FLY_API_TOKEN: token }, timeoutMs: 30_000 });
    const narrow = cleanToken(tokenLine(deploy.out));
    if (!deploy.ok || !looksLikeFlyToken(narrow)) {
      s.state = 'warn';
      s.detail = `flyctl couldn't make the image's own token, so the image updates only when you press Rebuild. Sign flyctl in (fly auth login), then press Edit… and Save. ${scrub(lastLine(deploy.err) || 'No answer', token)}`;
      return;
    }
    rememberToken(narrow);
    const v = await this.deps.exec('gh', ['variable', 'set', 'FLY_BOX_APP', '--body', app, '-R', repo], { cwd, timeoutMs: 20_000 });
    const sec = await this.deps.exec('gh', ['secret', 'set', 'FLY_BOX_IMAGE_TOKEN', '-R', repo], { cwd, input: narrow, timeoutMs: 20_000 });
    if (!v.ok || !sec.ok) {
      s.state = 'warn';
      s.detail = `GitHub refused: ${scrub(lastLine(v.err) || lastLine(sec.err), narrow)}`;
      return;
    }
    s.detail = `FLY_BOX_APP and FLY_BOX_IMAGE_TOKEN set on ${repo}; each push to main builds and checks an image there, and Rebuild moves the cloud runner onto a new one`;
  }

  private async saveService(p: SetupParams & { name: string }, image: string, s: Step): Promise<void> {
    const existing = (await this.services()).find((x) => (p.serviceId ? x.serviceId === p.serviceId : x.provider === 'fly'));
    const id = (await this.deps.call('mutation', 'boxes:setRunnerService', {
      ...(existing ? { serviceId: existing.serviceId } : {}),
      name: p.name,
      provider: 'fly',
      image,
      box: { cpus: p.cpus ?? existing?.box.cpus ?? 1, memoryMb: p.memoryMb ?? existing?.box.memoryMb ?? FLY_SUSPEND_MAX_MB },
    })) as string;
    s.detail = existing ? `${p.name}, updated` : `${p.name}, added`;
    this.deps.log.info('cloud runner saved', { serviceId: id });
  }

  // A box from the image with no boot token: its runner starts, finds none and exits 64. Then it's deleted.
  private async testBox(token: string, app: string, image: string, s: Step): Promise<void> {
    const sleep = this.deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const body = {
      name: `tb-test-${crypto.randomBytes(3).toString('hex')}`,
      config: { image, guest: { cpu_kind: 'shared', cpus: 1, memory_mb: 1024 }, restart: { policy: 'no' }, auto_destroy: false, metadata: { tb_test: '1' } },
    };
    let made = await this.fly<{ id: string }>(token, 'POST', `/apps/${encodeURIComponent(app)}/machines`, body);
    // A just-pushed image can take a little while to reach the machines' side
    // of Fly's registry: it answers "manifest unknown" until then.
    for (let i = 0; i < 12 && made.status === 400 && /MANIFEST_UNKNOWN|manifest unknown/i.test(made.text); i++) {
      s.detail = 'waiting for Fly to see the new image';
      await sleep(5000);
      made = await this.fly<{ id: string }>(token, 'POST', `/apps/${encodeURIComponent(app)}/machines`, body);
    }
    if (made.status >= 300 || !made.json?.id) throw new Error(`Fly couldn't start a test box (${made.status}): ${made.text}`);
    const id = made.json.id;
    try {
      let exit: number | undefined;
      for (let i = 0; i < 40 && exit === undefined; i++) {
        await sleep(3000);
        const m = await this.fly<{ state: string; events?: { type: string; request?: { exit_event?: { exit_code?: number } } }[] }>(token, 'GET', `/apps/${encodeURIComponent(app)}/machines/${encodeURIComponent(id)}`);
        if (m.json?.state === 'stopped' || m.json?.state === 'failed') exit = m.json.events?.find((e) => e.type === 'exit')?.request?.exit_event?.exit_code ?? -1;
      }
      if (exit === undefined) throw new Error('The test box didn\'t finish in 2 minutes.');
      if (exit !== NO_BOOT_EXIT) throw new Error(`The test box's runner exited ${exit}, not ${NO_BOOT_EXIT} (no boot token). Its logs are in Fly's dashboard.`);
      s.detail = 'the image starts and its runner answers';
    } finally {
      const gone = await this.fly(token, 'DELETE', `/apps/${encodeURIComponent(app)}/machines/${encodeURIComponent(id)}?force=true`).catch(() => undefined);
      if (!gone || gone.status >= 300) this.deps.log.warn('cloud: the test box was left on Fly', { app, machine: id });
    }
  }

  private async runSetup(p: SetupParams & { org: string; app: string; name: string }, steps: Step[]): Promise<void> {
    let token = p.token;
    await this.doStep(steps, 'flyctl', (s) => this.flyctl(s));
    await this.doStep(steps, 'token', async (s) => {
      // A new paste wins; else the one already saved; else flyctl's sign-in makes one.
      token ??= this.envGet('FLY_API_TOKEN');
      if (token) rememberToken(token);
      if (!token && p.useFlyctl) token = await this.mint(p.org);
      if (!token) throw new Error('No Fly token: paste one, or use flyctl\'s sign-in.');
      await this.checkToken(token, p.org);
      s.detail = `org ${p.org}`;
    });
    const t = token as string;
    await this.doStep(steps, 'app', (s) => this.ensureApp(t, p.org, p.app, s, true));
    await this.doStep(steps, 'backend', async (s) => this.saveBackend(t, p.org, p.app, s));
    // Setting up again (Edit… and Save) needn't build: the image is there.
    // Rebuild is the button for a new one.
    let image = '';
    await this.doStep(steps, 'image', async (s) => {
      image = await this.pinnedImage(t, p.app, s, false);
    });
    await this.doStep(steps, 'updates', (s) => this.github(t, p.app, s));
    await this.doStep(steps, 'service', (s) => this.saveService(p, image, s));
    await this.doStep(steps, 'test', (s) => this.testBox(t, p.app, image, s));
    this.deps.log.info('cloud runner set up', { app: p.app, org: p.org });
  }

  // What's on the backend now, read back: nothing is made or changed.
  private async saved(): Promise<{ token?: string; app?: string; org: string }> {
    const token = this.envGet('FLY_API_TOKEN');
    if (token) rememberToken(token);
    return { ...(token ? { token } : {}), ...(this.envGet('FLY_APP') ? { app: this.envGet('FLY_APP') } : {}), org: this.envGet('FLY_ORG') ?? 'personal' };
  }

  private async runCheck(steps: Step[]): Promise<void> {
    await this.doStep(steps, 'flyctl', (s) => this.flyctl(s)).catch(() => undefined);
    const now = await this.saved();
    await this.doStep(steps, 'token', async (s) => {
      if (!now.token) throw new Error('FLY_API_TOKEN isn\'t set on your backend.');
      await this.checkToken(now.token, now.org);
      s.detail = `org ${now.org}`;
    });
    await this.doStep(steps, 'app', async (s) => {
      if (!now.app) throw new Error('FLY_APP isn\'t set on your backend.');
      await this.ensureApp(now.token as string, now.org, now.app, s, false);
    });
    await this.doStep(steps, 'backend', async (s) => {
      if (!this.envGet('BOX_SEAL_KEY')) throw new Error('BOX_SEAL_KEY isn\'t set on your backend.');
      s.detail = 'FLY_API_TOKEN, FLY_APP and BOX_SEAL_KEY set';
    });
    await this.doStep(steps, 'service', async (s) => {
      const fly = (await this.services()).filter((x) => x.provider === 'fly');
      if (!fly.length) throw new Error('There\'s no Fly cloud runner yet.');
      s.detail = fly.map((x) => `${x.name}: ${x.running} running, ${x.asleep} asleep`).join('; ');
    });
  }

  private async runRemove(p: RemoveParams, steps: Step[]): Promise<void> {
    const now = await this.saved();
    const fly = (await this.services()).filter((x) => x.provider === 'fly');
    const svc = p.serviceId ? fly.find((x) => x.serviceId === p.serviceId) : fly[0];
    if (p.serviceId && !svc) throw new Error('There is no such cloud runner.');
    await this.doStep(steps, 'archived', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        s.detail = 'no cloud runner listed';
        return;
      }
      if (svc.running + svc.asleep > 0) throw new Error(`${svc.name} has ${svc.running} running and ${svc.asleep} asleep. Archive those threads first, then remove it.`);
      s.detail = 'none running or asleep';
    });
    await this.doStep(steps, 'unlist', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        return;
      }
      try {
        await this.deps.call('mutation', 'boxes:removeRunnerService', { serviceId: svc.serviceId });
      } catch (e) {
        const m = String((e as Error)?.message ?? e);
        if (/Could not find (public )?function|not found.*removeRunnerService|removeRunnerService.*not found/i.test(m)) throw new Error('Your backend is too old to remove a cloud runner. It updates with the runner; try again after that.');
        throw e;
      }
      s.detail = svc.name;
    });
    await this.doStep(steps, 'unset', async (s) => {
      const gone: string[] = [];
      for (const name of ['FLY_API_TOKEN', 'FLY_APP', 'FLY_ORG']) {
        if (!this.envGet(name)) continue;
        const r = this.deps.convex(['env', 'remove', name]);
        if (!r.ok) throw new Error(`Clearing ${name} on your backend failed: ${scrub(r.err || 'no answer', now.token ?? '')}`);
        gone.push(name);
      }
      s.detail = gone.length ? `cleared ${gone.join(', ')}; the seal key stays` : 'nothing was set';
    });
    await this.doStep(steps, 'flyApp', async (s) => {
      if (!now.app) {
        s.state = 'skipped';
        s.detail = 'no Fly app was set';
        return;
      }
      if (!p.deleteApp || !now.token) {
        s.detail = `${now.app} is still on Fly, with nothing running. Delete it with: fly apps destroy ${now.app}`;
        return;
      }
      const r = await this.fly(now.token, 'DELETE', `/apps/${encodeURIComponent(now.app)}`);
      if (r.status === 404) s.detail = `${now.app} was already gone`;
      else if (r.status >= 300) throw new Error(`Fly couldn't delete ${now.app} (${r.status}): ${r.text}. Delete it with: fly apps destroy ${now.app}`);
      else s.detail = `${now.app} deleted, with its boxes and image`;
    });
    this.lastCost = undefined;
  }

  private async runRebuild(p: RebuildParams, steps: Step[]): Promise<void> {
    await this.doStep(steps, 'flyctl', (s) => this.flyctl(s));
    const now = await this.saved();
    await this.doStep(steps, 'token', async (s) => {
      if (!now.token || !now.app) throw new Error('Set up a cloud runner first: FLY_API_TOKEN and FLY_APP aren\'t set.');
      await this.checkToken(now.token, now.org);
      s.detail = `org ${now.org}`;
    });
    let image = '';
    await this.doStep(steps, 'image', async (s) => {
      image = await this.pinnedImage(now.token as string, now.app as string, s, true);
    });
    // New boxes boot the new image: the cloud runner's row is pinned to it.
    await this.doStep(steps, 'service', async (s) => {
      const fly = (await this.services()).filter((x) => x.provider === 'fly');
      const existing = p.serviceId ? fly.find((x) => x.serviceId === p.serviceId) : fly[0];
      if (!existing) {
        if (p.serviceId) throw new Error('That Fly cloud runner is gone. Check again to refresh Settings.');
        s.detail = 'no cloud runner to move onto it yet; Save sets one up';
        return;
      }
      await this.saveService({ serviceId: existing.serviceId, name: existing.name, cpus: existing.box.cpus, memoryMb: existing.box.memoryMb }, image, s);
      s.detail = `${existing.name}, now on ${image.slice(image.indexOf('@') + 1, image.indexOf('@') + 20)}`;
    });
  }

  // ------------------------------------------------------------ Prime Sandboxes setup, check & remove

  private checkPrimeParams(p: SetupParams): Required<Pick<SetupParams, 'name' | 'cpus' | 'memoryMb' | 'diskGb'>> & SetupParams {
    const token = p.token ? cleanToken(p.token) : undefined;
    if (token && !looksLikePrimeToken(token)) throw bad("That doesn't look like a Prime API key.");
    if (token) rememberToken(token);
    const name = (p.name ?? 'Cloud (Prime)').trim();
    if (!name || name.length > 60) throw bad('Give the cloud runner a name of 1 to 60 characters.');
    const cpus = p.cpus ?? 2;
    const memoryMb = p.memoryMb ?? 2048;
    const diskGb = p.diskGb ?? 10;
    if (!Number.isSafeInteger(cpus) || cpus < 1 || cpus > 16) throw bad('CPUs must be a whole number from 1 to 16.');
    if (!Number.isSafeInteger(memoryMb) || memoryMb % MB_STEP || memoryMb < 1024 || memoryMb > 65536) {
      throw bad('Memory must be a multiple of 256 MB from 1024 to 65536.');
    }
    if (!Number.isSafeInteger(diskGb) || diskGb < 1 || diskGb > 500) throw bad('Disk size must be a whole number from 1 to 500 GB.');
    if (p.accountKey !== undefined && p.accountKey.trim() && !ACCOUNT_KEY.test(p.accountKey.trim())) {
      throw bad('Account key must be 1 to 32 letters, numbers, underscores or dashes.');
    }
    if (p.monthlyBudgetUsd !== undefined && (!Number.isFinite(p.monthlyBudgetUsd) || p.monthlyBudgetUsd <= 0 || p.monthlyBudgetUsd > 100_000)) {
      throw bad('Monthly budget must be a positive dollar amount up to 100000.');
    }
    const image = p.image?.trim();
    if (image && !isPrimeImagePinned(image)) {
      throw bad('Choose a tagged image from Test connection or leave Box image empty for automatic setup. Templates and :latest cannot be used.');
    }
    return {
      ...p,
      ...(token ? { token } : { token: undefined }),
      ...(image ? { image } : {}),
      ...(p.accountKey?.trim() ? { accountKey: p.accountKey.trim() } : { accountKey: undefined }),
      ...(p.teamId?.trim() ? { teamId: p.teamId.trim() } : { teamId: undefined }),
      name,
      cpus,
      memoryMb,
      diskGb,
    };
  }

  private async runPrimeSetup(
    p: Required<Pick<SetupParams, 'name' | 'cpus' | 'memoryMb' | 'diskGb'>> & SetupParams,
    steps: Step[],
  ): Promise<void> {
    const suffix = primeAccountSuffix(p.accountKey);
    const keyEnv = `PRIME_API_KEY${suffix}`;
    const teamEnv = `PRIME_TEAM_ID${suffix}`;
    let token = p.token;
    let tested: TestConnectionResult | undefined;

    await this.doStep(steps, 'primeKey', async (s) => {
      token ??= this.envGet(keyEnv);
      if (token) rememberToken(token);
      if (!token) throw new Error(`No Prime API key: paste one from app.primeintellect.ai/dashboard/tokens.`);
      tested = await this.testConnection({ provider: 'prime', token, ...(p.teamId ? { teamId: p.teamId } : {}) });
      if (!tested.ok) throw new Error(tested.error ?? 'Prime rejected the API key.');
      s.detail = `key ending in ...${tested.last4}`;
    });

    const t = token as string;
    await this.doStep(steps, 'primeScopes', async (s) => {
      const scopeWarnings = (tested?.warnings ?? []).filter((w) => !w.includes('balance'));
      if (scopeWarnings.length) {
        s.state = 'warn';
        s.detail = scopeWarnings.join(' ');
      } else {
        s.detail = 'sandbox access verified';
      }
    });

    await this.doStep(steps, 'primeBalance', async (s) => {
      if (tested?.balanceUsd === undefined) {
        s.state = 'skipped';
        s.detail = 'key has no billing read scope (fine for sandboxes-only keys)';
        return;
      }
      if (tested.balanceUsd <= 0) {
        throw new Error('Prime balance is $0.00. Add funds at https://app.primeintellect.ai/dashboard/billing.');
      }
      s.detail = `$${tested.balanceUsd.toFixed(2)} available`;
    });

    let image = p.image ?? '';
    await this.doStep(steps, 'primeImage', async (s) => {
      if (!image) image = this.envGet('PRIME_BOX_IMAGE') ?? '';
      if (!image) {
        const auto = (await this.listPrimeBoxImages(t))[0];
        if (auto) {
          image = auto;
          s.detail = `${image} (found on your Prime account)`;
          return;
        }
      }
      if (!image || !isPrimeImagePinned(image)) {
        const runnerDir = path.join(this.deps.checkout(), 'runner');
        if (!image && fs.existsSync(path.join(runnerDir, 'box', 'Dockerfile'))) {
          image = await this.buildPrimeImage(t, p.teamId, s);
          return;
        }
        throw new Error('Provide a pinned Prime image (prime/<owner>/<image>:<tag>, never :latest) or set PRIME_BOX_IMAGE.');
      }
      const listRes = await this.prime<{ data?: { displayRef?: string; fullImagePath?: string; full_image_path?: string; status?: string }[] }>(t, 'GET', '/images').catch(() => undefined);
      if (listRes && listRes.status === 200 && Array.isArray(listRes.json?.data)) {
        const matched = listRes.json.data.find((x) => x.displayRef === image || x.fullImagePath === image || x.full_image_path === image);
        if (matched && matched.status && matched.status.toUpperCase() !== 'COMPLETED') {
          s.state = 'warn';
          s.detail = `${image} (status: ${matched.status})`;
        } else {
          s.detail = matched ? `${image} (verified)` : `${image} (not in private list; assuming public or team image)`;
        }
      } else {
        s.detail = image;
      }
    });

    await this.doStep(steps, 'backend', async (s) => {
      const probe = this.deps.convex(['env', 'list']);
      if (!probe.ok) {
        throw new Error(`This Mac can't change your backend's settings (${scrub(lastLine(probe.err) || 'no deploy key', t)}). Run setup from the Mac that set Threadbear up.`);
      }
      const done: string[] = [];
      if (this.envGet(keyEnv) !== t) (this.envSet(keyEnv, t), done.push(keyEnv));
      if (p.teamId && this.envGet(teamEnv) !== p.teamId) (this.envSet(teamEnv, p.teamId), done.push(teamEnv));
      if (this.envGet('PRIME_BOX_IMAGE') !== image) (this.envSet('PRIME_BOX_IMAGE', image), done.push('PRIME_BOX_IMAGE'));
      if (!this.envGet('BOX_SEAL_KEY')) {
        this.envSet('BOX_SEAL_KEY', crypto.randomBytes(32).toString('base64'));
        done.push('BOX_SEAL_KEY');
      }
      s.detail = done.length ? `set ${done.join(', ')}` : 'already set';
    });

    let savedId = '';
    await this.doStep(steps, 'service', async (s) => {
      const existing = (await this.services()).find((x) =>
        p.serviceId ? x.serviceId === p.serviceId : x.provider === 'prime' && (x.accountKey ?? '') === (p.accountKey ?? ''),
      );
      savedId = (await this.deps.call('mutation', 'boxes:setRunnerService', {
        ...(existing ? { serviceId: existing.serviceId } : {}),
        name: p.name,
        provider: 'prime',
        image,
        box: { cpus: p.cpus, memoryMb: p.memoryMb, diskGb: p.diskGb },
        ...(p.accountKey ? { accountKey: p.accountKey } : {}),
        ...(p.isDefault !== undefined ? { isDefault: p.isDefault } : {}),
        ...(p.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: p.monthlyBudgetUsd } : {}),
      })) as string;
      s.detail = existing ? `${p.name}, updated` : `${p.name}, added`;
      this.deps.log.info('cloud prime runner saved', { serviceId: savedId, accountKey: p.accountKey ?? 'default' });
    });

    await this.doStep(steps, 'test', (s) => this.primeTestBox(t, image, p.teamId, s));

    if (savedId) {
      this.serviceHealth[savedId] = {
        state: 'connected',
        checkedAt: this.deps.now(),
        ...(tested?.balanceUsd !== undefined ? { balanceUsd: tested.balanceUsd } : {}),
        last4: tested?.last4,
      };
    }
    this.deps.log.info('cloud prime runner set up', { serviceId: savedId, accountKey: p.accountKey ?? 'default' });
  }

  private async primeTestBox(token: string, image: string, teamId: string | undefined, s: Step): Promise<void> {
    const sleep = this.deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
    const body: Record<string, unknown> = {
      name: `tb-test-${crypto.randomBytes(3).toString('hex')}`,
      docker_image: image,
      cpu_cores: 1,
      memory_gb: 1,
      disk_size_gb: 5,
      timeout_minutes: 5,
      start_command: { executable: '/usr/local/bin/threadbear-box', args: [] },
      labels: ['tb_test=1'],
      ...(teamId ? { team_id: teamId } : {}),
    };
    const made = await this.prime<{ id?: string; status?: string; exitCode?: number | null }>(token, 'POST', '/sandbox', body);
    if (made.status === 402) {
      throw new Error('Prime balance is empty: add funds at https://app.primeintellect.ai/dashboard/billing.');
    }
    if (made.status >= 300 || !made.json?.id) {
      throw new Error(`Prime couldn't start a test sandbox (${made.status}): ${made.text}`);
    }
    const id = made.json.id;
    try {
      let ok = false;
      for (let i = 0; i < 30; i++) {
        const cur = await this.prime<{ status?: string; exitCode?: number | null; errorMessage?: string | null }>(token, 'GET', `/sandbox/${encodeURIComponent(id)}`);
        const st = (cur.json?.status ?? '').toUpperCase();
        if (st === 'RUNNING' || st === 'TERMINATED') {
          if (st === 'TERMINATED' && cur.json?.exitCode !== null && cur.json?.exitCode !== undefined && cur.json.exitCode !== NO_BOOT_EXIT && cur.json.exitCode !== 0) {
            throw new Error(`The test sandbox exited ${cur.json.exitCode}, expected ${NO_BOOT_EXIT} (no boot token).`);
          }
          ok = true;
          break;
        }
        if (st === 'ERROR' || st === 'TIMEOUT') {
          throw new Error(`The test sandbox entered ${st}: ${scrub(cur.json?.errorMessage ?? 'unknown error', token)}`);
        }
        await sleep(2000);
      }
      if (!ok) throw new Error("The test sandbox didn't start in 1 minute.");
      s.detail = 'sandbox started, checked, and deleted';
    } finally {
      const gone = await this.prime(token, 'DELETE', `/sandbox/${encodeURIComponent(id)}`).catch(() => undefined);
      if (!gone || (gone.status >= 300 && gone.status !== 404)) {
        this.deps.log.warn('cloud: test sandbox was left on Prime', { sandboxId: id });
      }
    }
  }

  private async runPrimeCheck(p: CheckParams, steps: Step[]): Promise<void> {
    const allPrime = (await this.services()).filter((x) => x.provider === 'prime');
    const target = p.serviceId ? allPrime.find((x) => x.serviceId === p.serviceId) : allPrime[0];
    const suffix = primeAccountSuffix(target?.accountKey);
    const keyEnv = `PRIME_API_KEY${suffix}`;
    const teamEnv = `PRIME_TEAM_ID${suffix}`;
    const token = this.envGet(keyEnv);
    const teamId = this.envGet(teamEnv);
    let tested: TestConnectionResult | undefined;

    await this.doStep(steps, 'primeKey', async (s) => {
      if (!token) {
        if (target) this.serviceHealth[target.serviceId] = { state: 'error', checkedAt: this.deps.now(), detail: `${keyEnv} not set` };
        throw new Error(`${keyEnv} isn't set on your backend.`);
      }
      rememberToken(token);
      tested = await this.testPrimeKey(token, teamId);
      if (!tested.ok) {
        if (target) this.serviceHealth[target.serviceId] = { state: 'key_expired', checkedAt: this.deps.now(), detail: tested.error, last4: tested.last4 };
        throw new Error(tested.error ?? 'Prime rejected the API key.');
      }
      s.detail = `key ending in ...${tested.last4}`;
    });

    await this.doStep(steps, 'primeBalance', async (s) => {
      if (tested?.balanceUsd === undefined) {
        s.state = 'skipped';
        s.detail = 'billing scope not enabled on this key';
        return;
      }
      if (tested.balanceUsd <= 0) {
        if (target) this.serviceHealth[target.serviceId] = { state: 'no_balance', checkedAt: this.deps.now(), detail: 'Balance is $0.00', balanceUsd: 0, last4: tested.last4 };
        throw new Error('Prime balance is $0.00. Add funds at https://app.primeintellect.ai/dashboard/billing.');
      }
      s.detail = `$${tested.balanceUsd.toFixed(2)} available`;
    });

    await this.doStep(steps, 'backend', async (s) => {
      if (!this.envGet('BOX_SEAL_KEY')) throw new Error("BOX_SEAL_KEY isn't set on your backend.");
      s.detail = `${keyEnv} and BOX_SEAL_KEY set`;
    });

    await this.doStep(steps, 'service', async (s) => {
      if (!allPrime.length) throw new Error("There's no Prime cloud runner yet.");
      s.detail = allPrime.map((x) => `${x.name}: ${x.running} running, ${x.asleep} asleep`).join('; ');
      for (const svc of target ? [target] : allPrime) {
        this.serviceHealth[svc.serviceId] = {
          state: 'connected',
          checkedAt: this.deps.now(),
          ...(tested?.balanceUsd !== undefined ? { balanceUsd: tested.balanceUsd } : {}),
          last4: tested?.last4,
        };
      }
    });
  }

  private async runPrimeRemove(p: RemoveParams, steps: Step[]): Promise<void> {
    const primeServices = (await this.services()).filter((x) => x.provider === 'prime');
    const svc = p.serviceId ? primeServices.find((x) => x.serviceId === p.serviceId) : primeServices[0];
    if (p.serviceId && !svc) throw new Error('There is no such Prime cloud runner.');
    const suffix = primeAccountSuffix(svc?.accountKey);
    const keyEnv = `PRIME_API_KEY${suffix}`;
    const teamEnv = `PRIME_TEAM_ID${suffix}`;
    const token = this.envGet(keyEnv);
    const teamId = this.envGet(teamEnv);
    if (token) rememberToken(token);

    await this.doStep(steps, 'archived', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        s.detail = 'no Prime cloud runner listed';
        return;
      }
      if (svc.running + svc.asleep > 0) {
        throw new Error(`${svc.name} has ${svc.running} running and ${svc.asleep} asleep. Archive those threads first, then remove it.`);
      }
      s.detail = 'none running or asleep';
    });

    await this.doStep(steps, 'unlist', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        return;
      }
      await this.deps.call('mutation', 'boxes:removeRunnerService', { serviceId: svc.serviceId });
      delete this.serviceHealth[svc.serviceId];
      s.detail = svc.name;
    });

    await this.doStep(steps, 'primeCleanup', async (s) => {
      if (!svc || !token) {
        s.state = 'skipped';
        s.detail = 'no Prime key set to clean up sandboxes';
        return;
      }
      const res = await this.prime<{ succeeded?: string[]; failed?: unknown[] }>(token, 'DELETE', '/sandbox', {
        labels: [`tb_service=${svc.serviceId}`],
        ...(teamId ? { team_id: teamId } : {}),
      });
      if (res.status >= 300 && res.status !== 404) {
        throw new Error(`Prime bulk delete returned ${res.status}: ${res.text}`);
      }
      const count = res.json?.succeeded?.length ?? 0;
      s.detail = count ? `deleted ${count} sandbox${count === 1 ? '' : 'es'}` : 'no leftover sandboxes';
    });

    await this.doStep(steps, 'unset', async (s) => {
      const otherSameAccount = primeServices.some((x) => x.serviceId !== svc?.serviceId && (x.accountKey ?? '') === (svc?.accountKey ?? ''));
      if (otherSameAccount) {
        s.state = 'skipped';
        s.detail = `kept ${keyEnv} because another Prime runner uses it`;
        return;
      }
      const gone: string[] = [];
      for (const name of [keyEnv, teamEnv]) {
        if (!this.envGet(name)) continue;
        const r = this.deps.convex(['env', 'remove', name]);
        if (!r.ok) throw new Error(`Clearing ${name} on your backend failed: ${scrub(r.err || 'no answer', token ?? '')}`);
        gone.push(name);
      }
      s.detail = gone.length ? `cleared ${gone.join(', ')}; the seal key stays` : 'nothing was set';
    });

    this.lastPrimeCost = undefined;
    this.deps.log.info('cloud prime runner removed', { serviceId: svc?.serviceId, keyEnv });
  }

  // Returns the newest COMPLETED pinned threadbear-box image (`displayRef`) on this Prime account, if any.
  private async listPrimeBoxImages(token: string): Promise<string[]> {
    const res = await this.prime<{
      data?: { imageName?: string; displayRef?: string; fullImagePath?: string; full_image_path?: string; status?: string; createdAt?: string }[];
    }>(token, 'GET', '/images').catch(() => undefined);
    if (!res || res.status !== 200 || !Array.isArray(res.json?.data)) return [];
    const ready = res.json.data
      .filter((x) => x.status?.toUpperCase() === 'COMPLETED')
      .map((x) => ({
        ref: x.displayRef ?? x.fullImagePath ?? x.full_image_path ?? '',
        at: Date.parse(x.createdAt ?? '') || 0,
      }))
      .filter((x) => isPrimeImagePinned(x.ref))
      .sort((a, b) => b.at - a.at);
    return [...new Set(ready.map((x) => x.ref).filter((ref) => ref.includes('/threadbear-box:')))];
  }

  // Builds and publishes runner/box/Dockerfile directly on Prime's cloud builder (no prime CLI needed).
  private async buildPrimeImage(token: string, teamId: string | undefined, s: Step): Promise<string> {
    const runnerDir = path.join(this.deps.checkout(), 'runner');
    if (!fs.existsSync(path.join(runnerDir, 'box', 'Dockerfile'))) {
      throw new Error(`There's no runner/box/Dockerfile in ${this.deps.checkout()}, so the Prime box image can't be built here.`);
    }
    const shaOut = await this.deps.exec('git', ['-C', runnerDir, 'rev-parse', '--short=12', 'HEAD'], { timeoutMs: 10_000 });
    const shortSha = /^[0-9a-f]{7,12}$/i.test(shaOut.out.trim()) ? shaOut.out.trim().toLowerCase() : `dev-${crypto.randomBytes(3).toString('hex')}`;
    const tag = `${shortSha}-${crypto.randomBytes(2).toString('hex')}`;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-prime-build-'));
    const ctxPath = path.join(dir, 'context.tar.gz');
    try {
      s.detail = `packaging build context (${tag})`;
      const packed = await this.deps.exec('git', ['-C', this.deps.checkout(), 'archive', '--format=tar.gz', '-o', ctxPath, 'HEAD:runner', 'box/Dockerfile', 'box/debs.lock', 'box/debs.ts', 'box/entrypoint.sh', 'package.json', 'package-lock.json', '.npmrc', 'bin', 'src'], {
        timeoutMs: 60_000,
      });
      if (!packed.ok || !fs.existsSync(ctxPath)) {
        throw new Error(`Packaging the Prime build context failed: ${scrub(lastLine(packed.err) || 'tar failed', token)}`);
      }
      const initRes = await this.prime<{ build_id?: string; id?: string; upload_url?: string; fullImagePath?: string; full_image_path?: string }>(
        token,
        'POST',
        '/images/build',
        {
          image_name: 'threadbear-box',
          image_tag: tag,
          dockerfile_path: 'box/Dockerfile',
          platform: 'linux/amd64',
          ...(teamId ? { teamId } : {}),
        },
      );
      if (initRes.status >= 300 || !initRes.json) {
        throw new Error(`Prime couldn't start the image build (${initRes.status}): ${initRes.text}`);
      }
      const buildId = initRes.json.build_id ?? initRes.json.id;
      const uploadUrl = initRes.json.upload_url;
      const fullPath = initRes.json.fullImagePath ?? initRes.json.full_image_path ?? '';
      if (!buildId || !uploadUrl) throw new Error('Prime image build initiate returned no build_id or upload_url.');

      // Never send Prime's Bearer token to the presigned storage URL; require HTTPS outside local tests.
      let parsedUpload: URL;
      try {
        parsedUpload = new URL(uploadUrl);
      } catch {
        throw new Error('Prime returned an invalid upload URL for the image build context.');
      }
      const localTest = this.primeApiRoot().startsWith('http://127.0.0.1') || this.primeApiRoot().startsWith('http://localhost');
      if (parsedUpload.protocol !== 'https:' && !localTest) {
        throw new Error('Refusing non-HTTPS image upload URL from Prime.');
      }

      s.detail = `uploading context to Prime (${tag})`;
      const bytes = fs.readFileSync(ctxPath);
      const upAbort = new AbortController();
      const upTimer = setTimeout(() => upAbort.abort(), 120_000);
      try {
        const up = await this.deps.fetch(uploadUrl, {
          method: 'PUT',
          redirect: 'error',
          signal: upAbort.signal,
          headers: { 'content-type': 'application/octet-stream' },
          body: bytes,
        });
        if (!up.ok) {
          const errText = scrub((await up.text()).slice(0, 200), token);
          throw new Error(`Uploading Prime build context failed (${up.status}): ${errText}`);
        }
      } finally {
        clearTimeout(upTimer);
      }

      const started = await this.prime(token, 'POST', `/images/build/${encodeURIComponent(buildId)}/start`, { context_uploaded: true });
      if (started.status >= 300) {
        throw new Error(`Prime refused to start image build ${buildId} (${started.status}): ${started.text}`);
      }

      const sleep = this.deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      let resolvedRef = fullPath;
      for (let i = 0; i < 90; i++) {
        const cur = await this.prime<{ status?: string; errorMessage?: string | null; fullImagePath?: string; full_image_path?: string; displayRef?: string }>(
          token,
          'GET',
          `/images/build/${encodeURIComponent(buildId)}`,
        );
        const st = (cur.json?.status ?? '').toUpperCase();
        s.detail = `building threadbear-box:${tag} on Prime (${st || 'WAITING'})`;
        if (st === 'COMPLETED' || st === 'SUCCEEDED' || st === 'READY') {
          const candidate = [cur.json?.displayRef, resolvedRef, cur.json?.fullImagePath, cur.json?.full_image_path].find((ref) => ref && isPrimeImagePinned(ref) && ref.endsWith(`/threadbear-box:${tag}`));
          resolvedRef = candidate ?? '';
          if (!isPrimeImagePinned(resolvedRef)) {
            const detected = (await this.listPrimeBoxImages(token)).find((ref) => ref.endsWith(`:${tag}`));
            if (detected) resolvedRef = detected;
          }
          if (!isPrimeImagePinned(resolvedRef)) {
            throw new Error(`Prime finished build ${buildId}, but did not return a pinned image reference.`);
          }
          s.detail = `${resolvedRef} (built)`;
          return resolvedRef;
        }
        if (st === 'FAILED' || st === 'ERROR' || st === 'CANCELLED') {
          throw new Error(`Prime image build ${buildId} ${st.toLowerCase()}: ${scrub(cur.json?.errorMessage ?? cur.text, token)}`);
        }
        await sleep(10_000);
      }
      throw new Error(`Prime image build ${buildId} did not finish in 15 minutes.`);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  private async runPrimeRebuild(p: RebuildParams, steps: Step[]): Promise<void> {
    const allPrime = (await this.services()).filter((x) => x.provider === 'prime');
    const target = p.serviceId ? allPrime.find((x) => x.serviceId === p.serviceId) : allPrime[0];
    const suffix = primeAccountSuffix(target?.accountKey);
    const keyEnv = `PRIME_API_KEY${suffix}`;
    const teamEnv = `PRIME_TEAM_ID${suffix}`;
    const token = this.envGet(keyEnv);
    const teamId = this.envGet(teamEnv);

    await this.doStep(steps, 'primeKey', async (s) => {
      if (!token) throw new Error(`Set up a Prime cloud runner first: ${keyEnv} isn't set.`);
      rememberToken(token);
      const tested = await this.testPrimeKey(token, teamId);
      if (!tested.ok) throw new Error(tested.error ?? 'Prime rejected the API key.');
      s.detail = `key ending in ...${tested.last4}`;
    });

    let image = '';
    await this.doStep(steps, 'primeImage', async (s) => {
      image = await this.buildPrimeImage(token as string, teamId, s);
    });

    await this.doStep(steps, 'backend', async (s) => {
      if (this.envGet('PRIME_BOX_IMAGE') !== image) this.envSet('PRIME_BOX_IMAGE', image);
      s.detail = `PRIME_BOX_IMAGE=${image}`;
    });

    await this.doStep(steps, 'service', async (s) => {
      if (!target) {
        s.detail = 'no Prime cloud runner to move onto it yet; Save sets one up';
        return;
      }
      await this.deps.call('mutation', 'boxes:setRunnerService', {
        serviceId: target.serviceId,
        name: target.name,
        provider: 'prime',
        image,
        box: { cpus: target.box.cpus, memoryMb: target.box.memoryMb, ...(target.box.diskGb !== undefined ? { diskGb: target.box.diskGb } : {}) },
        ...(target.accountKey ? { accountKey: target.accountKey } : {}),
        ...(target.isDefault !== undefined ? { isDefault: target.isDefault } : {}),
        ...(target.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: target.monthlyBudgetUsd } : {}),
      });
      s.detail = `${target.name}, now on ${image}`;
    });
  }

  // ------------------------------------------------------------ InstaBox setup, check, rebuild & remove
  //
  // InstaBox (https://instabox.sh) boots a machine from a snapshot, not an
  // OCI image, so the box image is imported once as a snapshot and the cloud
  // runner names that snapshot by id (convex/boxProviders/instabox.ts). What
  // setup writes: INSTABOX_API_KEY (or INSTABOX_API_KEY_<ACCOUNT>) and
  // INSTABOX_SNAPSHOT_ID as Convex env vars, INSTABOX_EGRESS_ALLOWLIST when
  // asked, BOX_SEAL_KEY only when it isn't set, and a runnerServices row.
  // The API key goes to the backend's env and, for an import, to the
  // instabox CLI's environment, and nowhere else.

  private instaboxApi(): string {
    return (this.deps.instaboxApi ?? INSTABOX_API).replace(/\/$/, '');
  }

  // One call to InstaBox: the status, the JSON, and what an error said (its code and message, the key scrubbed).
  private async ib<T>(token: string, method: string, p: string, body?: unknown, o: { headers?: Record<string, string>; timeoutMs?: number } = {}): Promise<{ status: number; json?: T; text: string; code?: string }> {
    const abort = new AbortController();
    const ms = o.timeoutMs ?? 30_000;
    const timer = setTimeout(() => abort.abort(), ms);
    let res: Response;
    let text: string;
    try {
      res = await this.deps.fetch(`${this.instaboxApi()}${p}`, {
        method,
        // Never follow a redirect with the API key in a header.
        redirect: 'error',
        signal: abort.signal,
        headers: { 'x-api-key': token, ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(o.headers ?? {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      text = await res.text();
    } catch (e) {
      const msg = abort.signal.aborted ? `InstaBox did not answer within ${Math.round(ms / 1000)}s` : scrub(String((e as Error)?.message ?? e), token);
      throw new RpcError(ErrorCode.other, `InstaBox request failed: ${msg.slice(0, 300)}`);
    } finally {
      clearTimeout(timer);
    }
    let json: T | undefined;
    try {
      json = text ? (JSON.parse(text) as T) : undefined;
    } catch {
      json = undefined;
    }
    const err = res.status >= 300 ? (json as { error?: { code?: string; message?: string } } | undefined)?.error : undefined;
    return { status: res.status, json, text: scrub(err?.message ?? text, token).slice(0, 300), ...(err?.code ? { code: err.code } : {}) };
  }

  private async instaboxOrg(token: string): Promise<{ status: number; text: string; code?: string; org?: InstaboxOrg }> {
    // A key lists only its own workspace (https://instabox.sh/docs/api.md).
    const r = await this.ib<{ orgs?: InstaboxOrg[] }>(token, 'GET', '/v1/orgs');
    return { status: r.status, text: r.text, ...(r.code ? { code: r.code } : {}), ...(r.json?.orgs?.[0] ? { org: r.json.orgs[0] } : {}) };
  }

  private async testInstaboxKey(rawToken: string): Promise<TestConnectionResult> {
    const token = cleanToken(rawToken);
    if (!looksLikeInstaboxToken(token)) throw bad("That doesn't look like an InstaBox API key (ibk_ and 52 characters, from dashboard.instabox.sh/api-keys).");
    rememberToken(token);
    const last4 = token.slice(-4);
    const warnings: string[] = [];
    const fail = (error: string, status: number): TestConnectionResult => {
      this.deps.log.warn('cloud instabox connection test failed', { status, last4 });
      return { ok: false, provider: 'instabox', last4, warnings, error };
    };
    const got = await this.instaboxOrg(token);
    if (got.status === 401) return fail(`InstaBox refused the API key (${got.code ?? 401}). Copy the whole key again, or make a new one at dashboard.instabox.sh/api-keys.`, got.status);
    if (got.status >= 300 || !got.org) return fail(`InstaBox answered ${got.status}: ${got.text}`, got.status);
    const org = got.org;
    if (org.disabledAt) return fail(`The workspace ${org.name ?? ''} is disabled on InstaBox (its plan ended). Subscribe again at dashboard.instabox.sh.`, got.status);

    // A restricted key: reading machines and snapshots is checked here. Making
    // and deleting one is what the test box at the end of setup checks.
    const read = await this.ib(token, 'GET', '/v1/machines?limit=1');
    if (read.status === 403) return fail(`The key can't read machines. A restricted key needs the scopes ${INSTABOX_SCOPES}.`, read.status);
    if (read.status >= 300) return fail(`InstaBox answered ${read.status}: ${read.text}`, read.status);
    const snaps = await this.ib<{ snapshots?: InstaboxSnapshot[] }>(token, 'GET', '/v1/snapshots');
    if (snaps.status === 403) return fail(`The key can't read snapshots. A restricted key needs the scopes ${INSTABOX_SCOPES}.`, snaps.status);

    const plan = org.tier ?? 'free';
    const alwaysOn = org.limits?.alwaysOn ?? plan !== 'free';
    if (!alwaysOn) warnings.push(`The ${plan} plan pauses a machine after 30 idle minutes and can't turn that off, so a cloud runner needs Pro ($20 a month, with $20 of usage included) or higher.`);
    if (org.billing?.status === 'past_due') warnings.push('A charge failed on this workspace, and InstaBox pauses its machines until it is paid.');
    if (org.limits?.spendCapUSD === 0) warnings.push("This workspace's spend cap is $0 beyond its credits, so its boxes stop when the month's credits run out.");
    const left = org.usage?.creditRemainingUSD;
    const balanceUsd = typeof left === 'number' && Number.isFinite(left) ? Math.round(left * 100) / 100 : undefined;
    if (alwaysOn && balanceUsd !== undefined && balanceUsd <= 0) warnings.push("This month's included credits are used up: more usage is billed at InstaBox's unit prices.");
    const sizes = (org.allowedSpecs ?? [])
      .filter((x): x is { vcpus: number; memMiB: number } => typeof x.vcpus === 'number' && typeof x.memMiB === 'number' && INSTABOX_SIZES.some(([c, m]) => c === x.vcpus && m === x.memMiB))
      .map((x) => ({ cpus: x.vcpus, memoryMb: x.memMiB, hourUsd: instaboxHourlyRate(x.vcpus, x.memMiB) }))
      .sort((a, b) => a.cpus - b.cpus);
    // What setup would use with the form left empty, so the form can show it.
    const found = newestBoxSnapshot(snaps.json?.snapshots ?? []);
    const snapshot = found ? { id: found.id, name: found.name ?? found.id, ...(typeof found.defaultSpec?.vcpus === 'number' && typeof found.defaultSpec.memMiB === 'number' ? { cpus: found.defaultSpec.vcpus, memoryMb: found.defaultSpec.memMiB } : {}) } : undefined;
    const importImage = snapshot ? undefined : (await this.services().catch(() => [])).find((x) => x.provider === 'fly' && OCI_PINNED.test(x.image))?.image;
    this.deps.log.info('cloud instabox connection test ok', { last4, plan });
    return { ok: true, provider: 'instabox', last4, ...(balanceUsd !== undefined ? { balanceUsd } : {}), warnings, ...(org.name ? { workspace: org.name } : {}), plan, alwaysOn, ...(sizes.length ? { sizes } : {}), ...(snapshot ? { snapshot } : {}), ...(importImage ? { importImage } : {}) };
  }

  private checkInstaboxParams(p: SetupParams): SetupParams & { name: string } {
    const token = p.token ? cleanToken(p.token) : undefined;
    if (token && !looksLikeInstaboxToken(token)) throw bad("That doesn't look like an InstaBox API key (ibk_ and 52 characters).");
    if (token) rememberToken(token);
    const name = (p.name ?? 'Cloud (InstaBox)').trim();
    if (!name || name.length > 60) throw bad('Give the cloud runner a name of 1 to 60 characters.');
    if ((p.cpus === undefined) !== (p.memoryMb === undefined)) throw bad('Give both CPUs and memory, or neither to take the snapshot\'s own size.');
    if (p.cpus !== undefined && !INSTABOX_SIZES.some(([c, m]) => c === p.cpus && m === p.memoryMb)) throw bad('InstaBox sizes are 2 vCPU / 4 GiB, 4 / 8, 8 / 16, 16 / 32 and 32 / 64. There is no smaller one.');
    if (p.diskGb !== undefined) throw bad("InstaBox sets a machine's disk from its size and snapshot, so there is no disk size to give.");
    if (p.accountKey !== undefined && p.accountKey.trim() && !ACCOUNT_KEY.test(p.accountKey.trim())) throw bad('Account key must be 1 to 32 letters, numbers, underscores or dashes.');
    if (p.monthlyBudgetUsd !== undefined && (!Number.isFinite(p.monthlyBudgetUsd) || p.monthlyBudgetUsd <= 0 || p.monthlyBudgetUsd > 100_000)) throw bad('Monthly budget must be a positive dollar amount up to 100000.');
    const image = p.image?.trim();
    if (image && !INSTABOX_SNAPSHOT_ID.test(image) && !INSTABOX_SNAPSHOT_NAME.test(image)) throw bad('Give the snapshot by its id (sn_...) or its name.');
    const sourceImage = this.checkSourceImage(p.sourceImage);
    const egress = p.egress?.trim().toLowerCase();
    if (egress && egress !== 'default' && egress !== 'open' && !/^[a-z0-9.*:/_-]+(?:\s*,\s*[a-z0-9.*:/_-]+)*$/.test(egress)) throw bad('Outbound network must be "default", "open", or extra host names separated by commas.');
    return {
      ...p,
      ...(token ? { token } : { token: undefined }),
      ...(image ? { image } : { image: undefined }),
      ...(sourceImage ? { sourceImage } : { sourceImage: undefined }),
      ...(egress ? { egress } : { egress: undefined }),
      ...(p.accountKey?.trim() ? { accountKey: p.accountKey.trim() } : { accountKey: undefined }),
      name,
    };
  }

  // An image to import is handed to the instabox CLI as an argument: an image
  // reference and nothing that could pass for a flag.
  private checkSourceImage(raw: string | undefined): string | undefined {
    const image = raw?.trim();
    if (!image) return undefined;
    if (!/^[a-z0-9][\x21-\x7e]{0,299}$/.test(image)) throw bad('The image to import must be a registry image reference, like ghcr.io/you/threadbear-box@sha256:...');
    return image;
  }

  private async findSnapshot(token: string, ref: string): Promise<InstaboxSnapshot | undefined> {
    if (INSTABOX_SNAPSHOT_ID.test(ref)) {
      const r = await this.ib<InstaboxSnapshot>(token, 'GET', `/v1/snapshots/${encodeURIComponent(ref)}`);
      if (r.status === 404) return undefined;
      if (r.status >= 300 || !r.json?.id) throw new Error(`InstaBox answered ${r.status}: ${r.text}`);
      return r.json;
    }
    return (await this.listSnapshots(token)).find((x) => x.name === ref);
  }

  private async listSnapshots(token: string): Promise<InstaboxSnapshot[]> {
    const r = await this.ib<{ snapshots?: InstaboxSnapshot[] }>(token, 'GET', '/v1/snapshots');
    if (r.status >= 300) throw new Error(`InstaBox answered ${r.status}: ${r.text}`);
    return r.json?.snapshots ?? [];
  }

  // Where a snapshot's image came from, as InstaBox records it in the
  // snapshot (/etc/instabox/image.json): for show, so anything unclear is nothing.
  private async snapshotOrigin(token: string, id: string): Promise<string | undefined> {
    try {
      const r = await this.ib<{ content?: unknown }>(token, 'GET', `/v1/snapshots/${encodeURIComponent(id)}/files?path=${encodeURIComponent('/etc/instabox/image.json')}`);
      if (r.status !== 200 || typeof r.json?.content !== 'string') return undefined;
      const rec = JSON.parse(r.json.content) as Record<string, unknown>;
      const ref = [rec.reference, rec.ref, rec.image].find((x): x is string => typeof x === 'string' && x.length > 0);
      const digest = typeof rec.digest === 'string' && IMAGE_DIGEST.test(rec.digest) ? rec.digest : undefined;
      if (!ref && !digest) return undefined;
      const name = (ref ?? '').replace(/@sha256:[0-9a-f]{64}$/, '').slice(0, 80);
      return `${name}${digest ? `${name ? '@' : ''}${digest.slice(0, 19)}` : ''}`;
    } catch {
      return undefined;
    }
  }

  // The image as a new snapshot, by the instabox CLI on this Mac: InstaBox
  // has no API call for an import (its CLI pulls the image in a throwaway
  // machine and saves that). With no image named it's the Fly cloud runner's
  // own pinned one, so both providers boot the same build.
  private async importSnapshot(token: string, sourceImage: string | undefined, s: Step): Promise<InstaboxSnapshot> {
    const image = sourceImage ?? (await this.services()).find((x) => x.provider === 'fly' && OCI_PINNED.test(x.image))?.image;
    const byHand = (img: string) => `instabox snapshot import ${img} --name ${INSTABOX_SNAPSHOT_PREFIX}`;
    if (!image) {
      throw new Error(`There's no snapshot of the box image on InstaBox yet, and no image to import. Push the box image (runner/box/Dockerfile, linux/amd64) to a registry, run "${byHand('<registry>/<image>@sha256:<digest>')}", and give its snapshot id here.`);
    }
    const digest = /@sha256:([0-9a-f]{64})$/.exec(image)?.[1];
    const name = `${INSTABOX_SNAPSHOT_PREFIX}-${digest ? digest.slice(0, 12) : new Date(this.deps.now()).toISOString().replace(/[-:]/g, '').slice(0, 13).toLowerCase()}`;
    // The same image imported before: that snapshot is it.
    const before = await this.findSnapshot(token, name);
    if (before && before.status !== 'failed') return before;
    const cli = await this.deps.exec('instabox', ['--version'], { timeoutMs: 15_000 });
    if (!cli.ok) throw new Error(`There's no snapshot of the box image yet, and the instabox CLI isn't on this Mac to import one. Install it (npm install -g instabox) and try again, or run "${byHand(image)}" yourself and give its snapshot id here.`);
    let password: string | undefined;
    if (image.startsWith('registry.fly.io/')) {
      // Fly's registry takes flyctl's own sign-in, not an org token (imageDigest).
      const own = await this.deps.exec('fly', ['auth', 'token'], { timeoutMs: 20_000 });
      password = own.ok ? tokenLine(own.out).trim() : '';
      if (!password) throw new Error("The box image is in Fly's registry, which takes flyctl's own sign-in. Run fly auth login in a terminal, then try again.");
      rememberToken(password);
    }
    s.detail = `importing ${image.replace(/@sha256:([0-9a-f]{12})[0-9a-f]+$/, '@sha256:$1…')} as ${name} (a few minutes)`;
    const r = await this.deps.exec('instabox', ['snapshot', 'import', image, '--name', name, '--json', ...(password ? ['--registry-username', 'x', '--registry-password-stdin'] : [])], {
      env: { INSTABOX_API_KEY: token },
      ...(password ? { input: password } : {}),
      timeoutMs: IMPORT_MS,
    });
    if (!r.ok) {
      const said = scrub(scrub(lastLine(r.err) || lastLine(r.out) || 'no answer', token), password);
      // An import saves a snapshot at its end, which a key with only images:read can't.
      const scope = /missing_scope|images:write/.test(`${r.err}\n${r.out}`) ? ` The key needs the images:write scope to save the snapshot: add it at dashboard.instabox.sh/api-keys, or run "${byHand(image)}" yourself with the instabox tool signed in, and give its snapshot id here.` : '';
      throw new Error(`The import failed: ${said}${scope}`);
    }
    const made = await this.findSnapshot(token, name);
    if (!made) throw new Error(`The import finished, but there's no snapshot named ${name} in this key's workspace.`);
    return made;
  }

  // The snapshot a box boots from, and the size its boxes are: the one named,
  // else the one saved on the backend, else the newest the import command
  // names, else a new import.
  private async instaboxSnapshot(token: string, p: { image?: string; sourceImage?: string; cpus?: number; memoryMb?: number }, allowed: { cpus: number; memoryMb: number }[] | undefined, s: Step, fresh = false): Promise<{ id: string; cpus: number; memoryMb: number }> {
    const ref = fresh ? undefined : (p.image ?? this.envGet('INSTABOX_SNAPSHOT_ID'));
    let snap: InstaboxSnapshot | undefined;
    if (ref) {
      snap = await this.findSnapshot(token, ref);
      if (!snap) throw new Error(`There's no snapshot ${ref} in this key's workspace. See them with: instabox snapshot ls`);
    } else if (!fresh) {
      snap = newestBoxSnapshot(await this.listSnapshots(token));
    }
    snap ??= await this.importSnapshot(token, p.sourceImage, s);
    if (snap.status === 'pending') throw new Error(`The snapshot ${snap.name ?? snap.id} is still being saved. Try again in a minute.`);
    if (snap.status === 'failed') throw new Error(`The snapshot ${snap.name ?? snap.id} failed: ${scrub(snap.error ?? 'no reason given', token).slice(0, 200)}`);
    const fmt = (x: { cpus: number; memoryMb: number }) => `${x.cpus} vCPU / ${x.memoryMb / 1024} GiB`;
    const own = snap.defaultSpec && typeof snap.defaultSpec.vcpus === 'number' && typeof snap.defaultSpec.memMiB === 'number' ? { cpus: snap.defaultSpec.vcpus, memoryMb: snap.defaultSpec.memMiB } : undefined;
    const asked = p.cpus !== undefined && p.memoryMb !== undefined ? { cpus: p.cpus, memoryMb: p.memoryMb } : undefined;
    let size: { cpus: number; memoryMb: number };
    if (snap.sizeLocked && own) {
      // InstaBox makes a machine from such a snapshot at the size it was saved from, and no other.
      if (asked && (asked.cpus !== own.cpus || asked.memoryMb !== own.memoryMb)) throw new Error(`The snapshot was saved from a ${fmt(own)} machine, and InstaBox makes a box from it at that size only. Pick ${fmt(own)}, or import the image again from a machine of the size you want.`);
      size = own;
    } else size = asked ?? { cpus: 2, memoryMb: 4096 };
    if (!INSTABOX_SIZES.some(([c, m]) => c === size.cpus && m === size.memoryMb)) throw new Error(`The snapshot's size, ${fmt(size)}, isn't one a cloud runner can use.`);
    if (allowed?.length && !allowed.some((x) => x.cpus === size.cpus && x.memoryMb === size.memoryMb)) throw new Error(`This workspace's plan doesn't offer ${fmt(size)} (it has ${allowed.map(fmt).join(', ')}).`);
    const from = await this.snapshotOrigin(token, snap.id);
    s.detail = `${snap.name ?? snap.id} (${snap.id}), ${fmt(size)} at $${instaboxHourlyRate(size.cpus, size.memoryMb).toFixed(3)} an hour${from ? `, from ${from}` : ''}`;
    return { id: snap.id, ...size };
  }

  // A box from the snapshot made exactly as the backend makes one (idle
  // pause off, no run cap), looked into, and deleted: so the plan, the
  // key's write and delete scopes, the snapshot and the size are all proven
  // before a thread depends on them. It deletes itself after 15 minutes if
  // this Mac never gets to.
  private async instaboxTestBox(token: string, snap: { id: string; cpus: number; memoryMb: number }, s: Step): Promise<void> {
    const tag = crypto.randomBytes(4).toString('hex');
    const made = await this.ib<InstaboxOp>(
      token,
      'POST',
      '/v1/machines',
      { name: `tb-test-${tag}`, snapshotId: snap.id, vcpus: snap.cpus, memMiB: snap.memoryMb, autoSuspendAfterSeconds: 0, maxRunMinutes: -1, vault: false, secrets: [], deleteAfterSeconds: 900, metadata: { tb_test: '1' } },
      { headers: { 'idempotency-key': `tb-test-${tag}` } },
    );
    if (made.status === 402) throw new Error(`InstaBox's billing stopped the test box (${made.code ?? 402}): check the plan and credits at dashboard.instabox.sh.`);
    // 403 spec_not_allowed (permission_denied from an older server): the plan has no always-on, or doesn't sell the snapshot's size.
    if (made.status === 403 && made.code !== 'missing_scope') throw new Error(`InstaBox's plan refused the test box (${made.text}). A box with idle pause off needs Pro or higher, and the plan must sell the snapshot's size (${snap.cpus} vCPU / ${snap.memoryMb / 1024} GiB).`);
    if (made.status === 503 || made.code === 'no_capacity') throw new Error(`InstaBox has no host with room for the test box right now (${made.code ?? made.status}). Nothing was made: try again in a few minutes.`);
    if (made.status >= 300 || !made.json?.machineId) throw new Error(`InstaBox couldn't start a test box (${made.status}${made.code ? ` ${made.code}` : ''}): ${made.text}`);
    const id = made.json.machineId;
    try {
      let op = made.json;
      // A read answers as soon as the operation's phase changes, or after 25 s
      // with none: asked again for four minutes (and 60 times at most).
      const until = this.deps.now() + 240_000;
      for (let i = 0; i < 60 && this.deps.now() < until && op.state !== 'succeeded' && op.state !== 'failed'; i++) {
        s.detail = `starting a test box (${op.phase ?? op.state})`;
        const r = await this.ib<InstaboxOp>(token, 'GET', `/v1/operations/${encodeURIComponent(op.id)}?wait=25s`, undefined, { timeoutMs: 40_000 });
        if (r.status >= 300 || !r.json) throw new Error(`InstaBox answered ${r.status}: ${r.text}`);
        op = r.json;
      }
      if (op.state === 'failed') throw new Error(`The test box didn't start: ${scrub(op.error?.message ?? op.error?.code ?? 'no reason given', token).slice(0, 200)}`);
      if (op.state !== 'succeeded') throw new Error("The test box didn't start in 4 minutes.");
      const m = op.machine ?? (await this.ib<InstaboxMachineInfo>(token, 'GET', `/v1/machines/${encodeURIComponent(id)}`)).json;
      if (m?.autoSuspendAfterSeconds) throw new Error(`InstaBox left idle pause on for the test box (${m.autoSuspendAfterSeconds} s), so a quiet thread would be paused under Threadbear. Check the workspace's plan.`);
      const ex = await this.ib<{ exitCode?: number; stdout?: string }>(token, 'POST', `/v1/machines/${encodeURIComponent(id)}/exec`, { cmd: 'test -x /usr/local/bin/threadbear-box && test -d /opt/threadbear/runner/src && echo threadbear-box-ok', noHistory: true, timeoutSeconds: 30 }, { timeoutMs: 45_000 });
      if (ex.status >= 300) {
        s.state = 'warn';
        s.detail = `a box started with idle pause off and was deleted, but a command couldn't be run in it to look at the image (${ex.status}${ex.code ? ` ${ex.code}` : ''})`;
      } else if (!ex.json?.stdout?.includes('threadbear-box-ok')) {
        throw new Error("The test box started, but Threadbear's runner isn't in it: the snapshot wasn't imported from the box image (runner/box/Dockerfile).");
      } else s.detail = 'a box starts from the snapshot with idle pause off, the runner is in it, and it was deleted';
    } finally {
      const gone = await this.instaboxDelete(token, id, `tb-test-del-${tag}`).catch(() => undefined);
      if (!gone || (gone.status >= 300 && gone.status !== 404)) this.deps.log.warn('cloud: the test box was left on InstaBox (it deletes itself within 15 minutes)', { machine: id });
    }
  }

  // Deletes one machine by its own id. A machine with a change still running
  // answers 409 operation_conflict naming the operation (only a queued one is
  // replaced), so that's waited on once and the delete asked again.
  private async instaboxDelete(token: string, id: string, key: string): Promise<{ status: number; text: string; code?: string }> {
    const del = (k: string) => this.ib<{ error?: { operationId?: string | null } }>(token, 'DELETE', `/v1/machines/${encodeURIComponent(id)}`, undefined, { headers: { 'idempotency-key': k, 'x-confirm-delete': id } });
    const first = await del(key);
    if (first.status !== 409 || first.code !== 'operation_conflict') return first;
    const opId = first.json?.error?.operationId;
    if (opId) await this.ib(token, 'GET', `/v1/operations/${encodeURIComponent(opId)}?wait=25s`, undefined, { timeoutMs: 40_000 }).catch(() => undefined);
    return del(`${key}-2`);
  }

  // The plan step, shared by setup and check: a cloud runner needs a plan that can keep a box awake.
  private instaboxPlanStep(tested: TestConnectionResult | undefined, s: Step): void {
    if (tested?.alwaysOn === false) throw new Error(`The ${tested.plan ?? 'free'} plan pauses a machine after 30 idle minutes and can't turn that off. A cloud runner needs Pro ($20 a month, with $20 of usage included) or higher: upgrade at dashboard.instabox.sh.`);
    const rest = (tested?.warnings ?? []).filter((w) => !w.includes('30 idle minutes'));
    if (rest.length) s.state = 'warn';
    const credits = tested?.balanceUsd !== undefined ? `, $${tested.balanceUsd.toFixed(2)} of this month's credits left` : '';
    s.detail = `${tested?.workspace ? `${tested.workspace}, ` : ''}${tested?.plan ?? 'paid'} plan${credits}${rest.length ? `. ${rest.join(' ')}` : ''}`;
  }

  private async runInstaboxSetup(p: SetupParams & { name: string }, steps: Step[]): Promise<void> {
    const keyEnv = instaboxKeyEnv(p.accountKey);
    let token = p.token;
    let tested: TestConnectionResult | undefined;
    await this.doStep(steps, 'instaboxKey', async (s) => {
      token ??= this.envGet(keyEnv);
      if (!token) throw new Error('No InstaBox API key: make one at dashboard.instabox.sh/api-keys and paste it.');
      tested = await this.testInstaboxKey(token);
      if (!tested.ok) throw new Error(tested.error ?? 'InstaBox refused the API key.');
      s.detail = `key ending in ...${tested.last4}`;
    });
    const t = cleanToken(token as string);
    await this.doStep(steps, 'instaboxPlan', async (s) => this.instaboxPlanStep(tested, s));
    let snap = { id: '', cpus: 2, memoryMb: 4096 };
    await this.doStep(steps, 'instaboxSnapshot', async (s) => {
      snap = await this.instaboxSnapshot(t, p, tested?.sizes, s);
    });
    await this.doStep(steps, 'backend', async (s) => {
      const probe = this.deps.convex(['env', 'list']);
      if (!probe.ok) throw new Error(`This Mac can't change your backend's settings (${scrub(lastLine(probe.err) || 'no deploy key', t)}). Run setup from the Mac that set Threadbear up.`);
      const done: string[] = [];
      if (this.envGet(keyEnv) !== t) (this.envSet(keyEnv, t), done.push(keyEnv));
      if (this.envGet('INSTABOX_SNAPSHOT_ID') !== snap.id) (this.envSet('INSTABOX_SNAPSHOT_ID', snap.id), done.push('INSTABOX_SNAPSHOT_ID'));
      // Left as it is unless asked: 'default' takes it away (the allowlist), anything else is saved.
      if (p.egress === 'default' && this.envGet('INSTABOX_EGRESS_ALLOWLIST')) {
        const r = this.deps.convex(['env', 'remove', 'INSTABOX_EGRESS_ALLOWLIST']);
        if (!r.ok) throw new Error(`Clearing INSTABOX_EGRESS_ALLOWLIST on your backend failed: ${scrub(r.err || 'no answer', t)}`);
        done.push('the default network allowlist');
      } else if (p.egress && p.egress !== 'default' && this.envGet('INSTABOX_EGRESS_ALLOWLIST') !== p.egress) (this.envSet('INSTABOX_EGRESS_ALLOWLIST', p.egress), done.push(p.egress === 'open' ? 'an open network' : 'extra allowed hosts'));
      // Never replaced: every sealed cloud token is under the one there.
      if (!this.envGet('BOX_SEAL_KEY')) (this.envSet('BOX_SEAL_KEY', crypto.randomBytes(32).toString('base64')), done.push('a new seal key'));
      s.detail = done.length ? `set ${done.join(', ')}` : 'already set';
    });
    let savedId = '';
    await this.doStep(steps, 'service', async (s) => {
      const existing = (await this.services()).find((x) => (p.serviceId ? x.serviceId === p.serviceId : x.provider === 'instabox' && (x.accountKey ?? '') === (p.accountKey ?? '')));
      savedId = (await this.deps.call('mutation', 'boxes:setRunnerService', {
        ...(existing ? { serviceId: existing.serviceId } : {}),
        name: p.name,
        provider: 'instabox',
        image: snap.id,
        box: { cpus: snap.cpus, memoryMb: snap.memoryMb },
        ...(p.accountKey ? { accountKey: p.accountKey } : {}),
        ...(p.isDefault !== undefined ? { isDefault: p.isDefault } : {}),
        ...(p.monthlyBudgetUsd !== undefined ? { monthlyBudgetUsd: p.monthlyBudgetUsd } : {}),
      })) as string;
      s.detail = existing ? `${p.name}, updated` : `${p.name}, added`;
    });
    await this.doStep(steps, 'test', (s) => this.instaboxTestBox(t, snap, s));
    if (savedId) this.serviceHealth[savedId] = { state: 'connected', checkedAt: this.deps.now(), ...(tested?.balanceUsd !== undefined ? { balanceUsd: tested.balanceUsd } : {}), last4: tested?.last4 };
    this.deps.log.info('cloud instabox runner set up', { serviceId: savedId, accountKey: p.accountKey ?? 'default' });
  }

  private async runInstaboxCheck(p: CheckParams, steps: Step[]): Promise<void> {
    const all = (await this.services()).filter((x) => x.provider === 'instabox');
    const target = p.serviceId ? all.find((x) => x.serviceId === p.serviceId) : all[0];
    const keyEnv = instaboxKeyEnv(target?.accountKey);
    const token = this.envGet(keyEnv);
    let tested: TestConnectionResult | undefined;
    const health = (h: Omit<ServiceHealth, 'checkedAt'>) => {
      if (target) this.serviceHealth[target.serviceId] = { ...h, checkedAt: this.deps.now() };
    };
    await this.doStep(steps, 'instaboxKey', async (s) => {
      if (!token) {
        health({ state: 'error', detail: `${keyEnv} not set` });
        throw new Error(`${keyEnv} isn't set on your backend.`);
      }
      tested = await this.testInstaboxKey(token);
      if (!tested.ok) {
        health({ state: 'key_expired', detail: tested.error, last4: tested.last4 });
        throw new Error(tested.error ?? 'InstaBox refused the API key.');
      }
      s.detail = `key ending in ...${tested.last4}`;
    });
    await this.doStep(steps, 'instaboxPlan', async (s) => {
      try {
        this.instaboxPlanStep(tested, s);
      } catch (e) {
        health({ state: 'error', detail: String((e as Error).message), last4: tested?.last4 });
        throw e;
      }
    });
    await this.doStep(steps, 'instaboxSnapshot', async (s) => {
      const ref = target?.image ?? this.envGet('INSTABOX_SNAPSHOT_ID');
      if (!ref) throw new Error("There's no snapshot saved: set the cloud runner up first.");
      const snap = await this.findSnapshot(token as string, ref);
      if (!snap || snap.status !== 'ready') {
        const why = snap ? `The snapshot ${ref} is ${snap.status}.` : `The snapshot ${ref} is gone from InstaBox, so no new box can start. Import the box image again (Rebuild).`;
        health({ state: 'error', detail: why, last4: tested?.last4 });
        throw new Error(why);
      }
      s.detail = `${snap.name ?? snap.id} (${snap.id}) is ready`;
    });
    await this.doStep(steps, 'backend', async (s) => {
      if (!this.envGet('BOX_SEAL_KEY')) throw new Error("BOX_SEAL_KEY isn't set on your backend.");
      const net = this.envGet('INSTABOX_EGRESS_ALLOWLIST');
      s.detail = `${keyEnv} and BOX_SEAL_KEY set; outbound network ${!net ? 'kept to the default allowlist' : net.toLowerCase() === 'open' ? 'open' : 'kept to the allowlist and your extra hosts'}`;
    });
    await this.doStep(steps, 'service', async (s) => {
      if (!all.length) throw new Error("There's no InstaBox cloud runner yet.");
      s.detail = all.map((x) => `${x.name}: ${x.running} running, ${x.asleep} asleep`).join('; ');
      health({ state: 'connected', ...(tested?.balanceUsd !== undefined ? { balanceUsd: tested.balanceUsd } : {}), last4: tested?.last4 });
    });
  }

  // The box image imported again as a new snapshot, and the cloud runner moved onto it: new boxes boot it, and ones already made carry on as they are.
  private async runInstaboxRebuild(p: { serviceId?: string; sourceImage?: string }, steps: Step[]): Promise<void> {
    const all = (await this.services()).filter((x) => x.provider === 'instabox');
    const target = p.serviceId ? all.find((x) => x.serviceId === p.serviceId) : all[0];
    const sourceImage = this.checkSourceImage(p.sourceImage);
    const token = this.envGet(instaboxKeyEnv(target?.accountKey));
    let tested: TestConnectionResult | undefined;
    await this.doStep(steps, 'instaboxKey', async (s) => {
      if (!token || !target) throw new Error('Set up an InstaBox cloud runner first.');
      tested = await this.testInstaboxKey(token);
      if (!tested.ok) throw new Error(tested.error ?? 'InstaBox refused the API key.');
      s.detail = `key ending in ...${tested.last4}`;
    });
    let snap = { id: '', cpus: 2, memoryMb: 4096 };
    await this.doStep(steps, 'instaboxSnapshot', async (s) => {
      snap = await this.instaboxSnapshot(token as string, { ...(sourceImage ? { sourceImage } : {}) }, tested?.sizes, s, true);
    });
    await this.doStep(steps, 'service', async (s) => {
      const svc = target as Service;
      if (svc.image === snap.id) {
        s.detail = `${svc.name} is on that snapshot already: the image hasn't changed`;
        return;
      }
      await this.deps.call('mutation', 'boxes:setRunnerService', { serviceId: svc.serviceId, name: svc.name, provider: 'instabox', image: snap.id, box: { cpus: snap.cpus, memoryMb: snap.memoryMb } });
      if (!svc.accountKey) this.envSet('INSTABOX_SNAPSHOT_ID', snap.id);
      s.detail = `${svc.name}, now on ${snap.id}. The old snapshot ${svc.image} is kept: delete it with instabox snapshot rm once no box needs it`;
    });
  }

  private async runInstaboxRemove(p: RemoveParams, steps: Step[]): Promise<void> {
    const all = (await this.services()).filter((x) => x.provider === 'instabox');
    const svc = p.serviceId ? all.find((x) => x.serviceId === p.serviceId) : all[0];
    if (p.serviceId && !svc) throw new Error('There is no such InstaBox cloud runner.');
    const keyEnv = instaboxKeyEnv(svc?.accountKey);
    const token = this.envGet(keyEnv);
    if (token) rememberToken(token);
    await this.doStep(steps, 'archived', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        s.detail = 'no InstaBox cloud runner listed';
        return;
      }
      if (svc.running + svc.asleep > 0) throw new Error(`${svc.name} has ${svc.running} running and ${svc.asleep} asleep. Archive those threads first, then remove it.`);
      s.detail = 'none running or asleep';
    });
    await this.doStep(steps, 'unlist', async (s) => {
      if (!svc) {
        s.state = 'skipped';
        return;
      }
      await this.deps.call('mutation', 'boxes:removeRunnerService', { serviceId: svc.serviceId });
      delete this.serviceHealth[svc.serviceId];
      s.detail = svc.name;
    });
    await this.doStep(steps, 'instaboxCleanup', async (s) => {
      if (!svc || !token) {
        s.state = 'skipped';
        s.detail = 'no InstaBox key set to look for leftover machines';
        return;
      }
      // Only machines carrying this runner's own tag, each deleted by its own id.
      // Every page of them (twenty at most), so none is left running and billed.
      const left: { id: string; metadata?: Record<string, string> }[] = [];
      let cursor: string | null | undefined;
      for (let page = 0; page < 20; page++) {
        const listed = await this.ib<{ machines?: { id: string; state?: string; metadata?: Record<string, string> }[]; nextCursor?: string | null }>(token, 'GET', `/v1/machines?metadata=${encodeURIComponent(`tb_service:${svc.serviceId}`)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
        if (listed.status >= 300) throw new Error(`InstaBox answered ${listed.status}: ${listed.text}`);
        left.push(...(listed.json?.machines ?? []).filter((m) => m.metadata?.tb_service === svc.serviceId && m.state !== 'deleted' && m.state !== 'deleting'));
        cursor = listed.json?.nextCursor;
        if (!cursor) break;
      }
      let gone = 0;
      for (const m of left) {
        const r = await this.instaboxDelete(token, m.id, `tb-remove-${m.id}`);
        if (r.status >= 300 && r.status !== 404) throw new Error(`InstaBox couldn't delete ${m.id} (${r.status}): ${r.text}`);
        gone += 1;
      }
      s.detail = `${gone ? `deleted ${gone} machine${gone === 1 ? '' : 's'}` : 'no leftover machines'}. The snapshot ${svc.image} is kept: delete it with instabox snapshot rm ${svc.image}`;
    });
    await this.doStep(steps, 'unset', async (s) => {
      const others = all.filter((x) => x.serviceId !== svc?.serviceId);
      const names = [...(others.some((x) => (x.accountKey ?? '') === (svc?.accountKey ?? '')) ? [] : [keyEnv]), ...(others.length ? [] : ['INSTABOX_SNAPSHOT_ID', 'INSTABOX_EGRESS_ALLOWLIST'])];
      const gone: string[] = [];
      for (const name of names) {
        if (!this.envGet(name)) continue;
        const r = this.deps.convex(['env', 'remove', name]);
        if (!r.ok) throw new Error(`Clearing ${name} on your backend failed: ${scrub(r.err || 'no answer', token ?? '')}`);
        gone.push(name);
      }
      s.detail = gone.length ? `cleared ${gone.join(', ')}; the seal key stays` : names.length ? 'nothing was set' : `kept ${keyEnv}: another InstaBox runner uses it`;
    });
    this.lastInstaboxCost = undefined;
    this.deps.log.info('cloud instabox runner removed', { serviceId: svc?.serviceId, keyEnv });
  }

  // This month on InstaBox: what this runner's boxes used at list prices
  // (InstaBox's own per-machine usage, filtered by the runner's tag), and
  // the workspace's credits. Nothing estimated here.
  private async instaboxMonth(accountKey: string | undefined, serviceId: string | undefined): Promise<InstaboxCloudCost> {
    const keyEnv = instaboxKeyEnv(accountKey);
    const token = this.envGet(keyEnv);
    if (!token) throw new RpcError(ErrorCode.badParams, `There is no InstaBox API key (${keyEnv}) set on your backend yet.`);
    rememberToken(token);
    const mine = (await this.services()).filter((x) => x.provider === 'instabox' && (serviceId ? x.serviceId === serviceId : (x.accountKey ?? '') === (accountKey ?? '')));
    const machines: InstaboxMachineUsage[] = [];
    for (const svc of mine) {
      // Pages of 100 (the most InstaBox gives), until its own count is reached (twenty pages at most).
      for (let offset = 0; offset < 2000; offset += 100) {
        const r = await this.ib<{ machines?: InstaboxMachineUsage[]; total?: number }>(token, 'GET', `/v1/usage/machines?metadata=${encodeURIComponent(`tb_service:${svc.serviceId}`)}&limit=100&offset=${offset}`);
        if (r.status >= 300 || !Array.isArray(r.json?.machines)) throw new RpcError(ErrorCode.other, `InstaBox answered ${r.status}: ${r.text}`);
        machines.push(...r.json.machines);
        if (!r.json.machines.length || offset + r.json.machines.length >= (r.json.total ?? 0)) break;
      }
    }
    const got = await this.instaboxOrg(token).catch(() => undefined);
    this.lastInstaboxCost = instaboxCost(accountKey || 'default', machines, this.deps.now(), got?.org?.usage, got?.org?.tier);
    return { ...this.lastInstaboxCost };
  }
}

/** The newest ready snapshot named as an import of the box image names one (threadbear-runner, threadbear-runner-...). */
function newestBoxSnapshot(all: InstaboxSnapshot[]): InstaboxSnapshot | undefined {
  return all
    .filter((x) => x.status === 'ready' && typeof x.name === 'string' && (x.name === INSTABOX_SNAPSHOT_PREFIX || x.name.startsWith(`${INSTABOX_SNAPSHOT_PREFIX}-`)))
    .sort((a, b) => Date.parse(b.createdAt ?? '') - Date.parse(a.createdAt ?? '') || 0)[0];
}

/** flyctl, gh and git, run with a time limit, their output kept in memory. The env given is added to this one's. */
export function realExec(cmd: string, args: string[], opts: { env?: NodeJS.ProcessEnv; input?: string; cwd?: string; timeoutMs?: number } = {}): Promise<Run> {
  return new Promise((resolve) => {
    const env: NodeJS.ProcessEnv = { ...process.env, ...opts.env };
    for (const k of Object.keys(env)) if (k.startsWith('THREADBEAR_') || k.startsWith('THREADBARE_')) delete env[k];
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(cmd, args, { cwd: opts.cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) {
      resolve({ ok: false, out: '', err: String((e as Error).message) });
      return;
    }
    let out = '';
    let err = '';
    const cap = (s: string, more: string) => (s.length > 200_000 ? s : s + more);
    child.stdout?.on('data', (d: Buffer) => (out = cap(out, d.toString())));
    child.stderr?.on('data', (d: Buffer) => (err = cap(err, d.toString())));
    const timer = setTimeout(() => child.kill('SIGTERM'), opts.timeoutMs ?? 60_000);
    child.on('error', (e) => {
      clearTimeout(timer);
      resolve({ ok: false, out, err: err || String(e.message) });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ ok: code === 0, out, err, code });
    });
    if (opts.input !== undefined) child.stdin?.end(opts.input);
    else child.stdin?.end();
  });
}
