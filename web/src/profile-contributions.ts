// Upstream contributions badge data (profile.tsx, convex/profile.ts):
// reads an author's public PRs, issues and review comments on
// mikecann/threadbear in the signed-in owner's browser when refresh is
// pressed, classifies closed unmerged PRs, and builds the fixed-size
// snapshot saved to Convex.

export const UPSTREAM_REPO = 'mikecann/threadbear';
export const PAGE_SIZE = 100;
export const GRID_WEEKS = 6;
export const GRID_DAYS = GRID_WEEKS * 7;
const MAX_PAGES = 10;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export type ClosedPrOutcome = 'ported' | 'swiftRetired' | 'withdrawn' | 'passedOn';

export type GitHubItem = {
  number: number;
  state: string;
  createdAt: string;
  merged: boolean;
};

export type ContributionDraft = {
  author: string;
  prs: number;
  issues: number;
  landed: number;
  contributions: number;
  rate: number;
  merged: number;
  ported: number;
  swiftRetired: number;
  passedOn: number;
  withdrawn: number;
  open: number;
  activeDays: number;
  busiestDay: number;
  from: string;
  to: string;
  gridStart: string;
  gridCounts: number[];
};

export type ContributionSnapshot = ContributionDraft & {
  updatedAt: number;
};

// Comments showing Mike reimplemented or hand-ported the PR while keeping the
// contributor as author or co-author.
const PORTED_RE = /\b(?:co-?author|brought\s+(?:it\s+)?in|brings?\s+(?:it\s+)?across|brought\s+(?:it\s+)?across|with\s+you\s+(?:still\s+)?as|landed\s+a\s+fix|rebuild\s+it)\b/i;

// Comments closing a PR because the Swift app is frozen or retired.
const SWIFT_RETIRED_RE = /\b(?:swift(?:ui)?(?:\s+(?:app|version))?\s+(?:is|was|has\s+been)\s+frozen|frozen\s+(?:the\s+)?swift(?:\s+app)?|swift\s+app\s+(?:is\s+)?retired)\b/i;

export function searchPrsUrl(author: string, page = 1): string {
  return `https://api.github.com/search/issues?q=repo:${UPSTREAM_REPO}+author:${encodeURIComponent(author)}+is:pr&per_page=${PAGE_SIZE}&page=${page}`;
}

export function searchIssuesUrl(author: string, page = 1): string {
  return `https://api.github.com/search/issues?q=repo:${UPSTREAM_REPO}+author:${encodeURIComponent(author)}+is:issue&per_page=${PAGE_SIZE}&page=${page}`;
}

export function repoCommentsUrl(since: string, page = 1): string {
  return `https://api.github.com/repos/${UPSTREAM_REPO}/issues/comments?since=${encodeURIComponent(since)}&per_page=${PAGE_SIZE}&page=${page}`;
}

/** Next page URL from GitHub's Link header, if any. */
export function nextPageUrl(link: string | null): string | null {
  if (!link) return null;
  const m = /<([^>]+)>;\s*rel="next"/.exec(link);
  return m?.[1] ?? null;
}

type RawSearchItem = {
  number?: unknown;
  state?: unknown;
  created_at?: unknown;
  pull_request?: { merged_at?: unknown } | null;
};

type RawComment = {
  body?: unknown;
  issue_url?: unknown;
  user?: { login?: unknown } | null;
};

/** Parses GitHub search API response items, dropping malformed rows. */
export function readSearchItems(json: unknown): GitHubItem[] {
  const raw = json && typeof json === 'object' && Array.isArray((json as { items?: unknown }).items) ? ((json as { items: unknown[] }).items as RawSearchItem[]) : [];
  const out: GitHubItem[] = [];
  for (const item of raw) {
    const number = typeof item?.number === 'number' && Number.isSafeInteger(item.number) && item.number > 0 ? item.number : 0;
    const state = typeof item?.state === 'string' ? item.state : '';
    const createdAt = typeof item?.created_at === 'string' ? item.created_at : '';
    if (!number || !state || !createdAt) continue;
    const merged = typeof item.pull_request?.merged_at === 'string' && item.pull_request.merged_at.length > 0;
    out.push({ number, state, createdAt, merged });
  }
  return out;
}

/** Collects comments written by people other than `author`, keyed by issue/PR number. */
export function readComments(json: unknown, author: string, target = new Map<number, string[]>()): Map<number, string[]> {
  if (!Array.isArray(json)) return target;
  const self = author.toLowerCase();
  for (const c of json as RawComment[]) {
    const login = typeof c?.user?.login === 'string' ? c.user.login.toLowerCase() : '';
    if (!login || login === self) continue;
    const issueUrl = typeof c?.issue_url === 'string' ? c.issue_url : '';
    const m = /\/issues\/(\d+)$/.exec(issueUrl);
    if (!m) continue;
    const num = Number(m[1]);
    const body = typeof c?.body === 'string' ? c.body : '';
    const list = target.get(num);
    if (list) list.push(body);
    else target.set(num, [body]);
  }
  return target;
}

/** Classifies a closed, unmerged PR from comments written by others. */
export function classifyClosedPr(otherComments: readonly string[]): ClosedPrOutcome {
  if (otherComments.length === 0) return 'withdrawn';
  const text = otherComments.join('\n');
  if (PORTED_RE.test(text)) return 'ported';
  if (SWIFT_RETIRED_RE.test(text)) return 'swiftRetired';
  return 'passedOn';
}

export function localDayFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function localDay(iso: string): string | undefined {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return localDayFromDate(d);
}

export function addDays(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const t = new Date(y, m - 1, d + delta, 12);
  return localDayFromDate(t);
}

/** 0 = Sunday .. 6 = Saturday. */
export function dayOfWeek(day: string): number {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d, 12).getDay();
}

/** Activity heat level 0..4, matching the badge palette. */
export function activityLevel(count: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0) return 0;
  if (count === 1) return 1;
  if (count <= 3) return 2;
  if (count <= 5) return 3;
  return 4;
}

/** Formats "Nov 6 to Nov 29, 2026" (or across years when needed). */
export function formatDateRange(from: string, to: string): string {
  const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
  const fMonth = MONTHS[fm - 1] ?? '';
  const tMonth = MONTHS[tm - 1] ?? '';
  if (from === to) return `${fMonth} ${fd}, ${fy}`;
  if (fy === ty) return `${fMonth} ${fd} to ${tMonth} ${td}, ${ty}`;
  return `${fMonth} ${fd}, ${fy} to ${tMonth} ${td}, ${ty}`;
}

function dedupeByNumber(items: readonly GitHubItem[]): GitHubItem[] {
  const seen = new Set<number>();
  const out: GitHubItem[] = [];
  for (const item of items) {
    if (seen.has(item.number)) continue;
    seen.add(item.number);
    out.push(item);
  }
  return out;
}

/** Computes counts, PR outcomes and the rolling 6-week activity window. */
export function buildContributionSnapshot(opts: {
  author: string;
  prs: readonly GitHubItem[];
  issues: readonly GitHubItem[];
  commentsByIssue: ReadonlyMap<number, readonly string[]>;
  today: string;
  toDay?: (iso: string) => string | undefined;
}): ContributionDraft {
  const toDay = opts.toDay ?? localDay;
  const prs = dedupeByNumber(opts.prs);
  const issues = dedupeByNumber(opts.issues);

  let merged = 0;
  let open = 0;
  let ported = 0;
  let swiftRetired = 0;
  let withdrawn = 0;
  let passedOn = 0;

  for (const pr of prs) {
    if (pr.merged) {
      merged++;
    } else if (pr.state === 'open') {
      open++;
    } else {
      const outcome = classifyClosedPr(opts.commentsByIssue.get(pr.number) ?? []);
      if (outcome === 'ported') ported++;
      else if (outcome === 'swiftRetired') swiftRetired++;
      else if (outcome === 'withdrawn') withdrawn++;
      else passedOn++;
    }
  }

  const landed = merged + ported;
  const reviewed = prs.length - open - withdrawn;
  const rate = reviewed > 0 ? Math.round((landed / reviewed) * 100) : 0;
  const contributions = prs.length + issues.length;

  const dayCounts = new Map<string, number>();
  for (const item of [...prs, ...issues]) {
    const day = toDay(item.createdAt);
    if (!day) continue;
    dayCounts.set(day, (dayCounts.get(day) ?? 0) + 1);
  }

  const days = [...dayCounts.keys()].sort();
  const activeDays = days.length;
  let busiestDay = 0;
  for (const c of dayCounts.values()) if (c > busiestDay) busiestDay = c;

  const from = days[0] ?? opts.today;
  const lastActivity = days.at(-1) ?? opts.today;
  const to = lastActivity > opts.today ? lastActivity : opts.today;

  const weekStart = addDays(opts.today, -dayOfWeek(opts.today));
  const gridStart = addDays(weekStart, -(GRID_WEEKS - 1) * 7);
  const gridCounts: number[] = [];
  for (let i = 0; i < GRID_DAYS; i++) {
    gridCounts.push(dayCounts.get(addDays(gridStart, i)) ?? 0);
  }

  return {
    author: opts.author,
    prs: prs.length,
    issues: issues.length,
    landed,
    contributions,
    rate,
    merged,
    ported,
    swiftRetired,
    passedOn,
    withdrawn,
    open,
    activeDays,
    busiestDay,
    from,
    to,
    gridStart,
    gridCounts,
  };
}

/** Human-readable error message for a failed GitHub API request. */
export function contributionsTrouble(status: number, rateLeft: string | null): string {
  if ((status === 403 || status === 429) && rateLeft === '0') {
    return 'GitHub’s unauthenticated rate limit for this browser is used up. Try again in a few minutes.';
  }
  if (status === 403 || status === 429) {
    return 'GitHub asked this browser to slow down. Try again in a minute.';
  }
  return 'Contributions couldn’t be loaded from GitHub.';
}

async function fetchPaginated(firstUrl: string, fetchImpl: typeof fetch): Promise<unknown[]> {
  const pages: unknown[] = [];
  let url: string | null = firstUrl;
  let count = 0;
  while (url && count < MAX_PAGES) {
    count++;
    const res = await fetchImpl(url, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) {
      throw new Error(contributionsTrouble(res.status, res.headers.get('x-ratelimit-remaining')));
    }
    pages.push(await res.json());
    url = nextPageUrl(res.headers.get('link'));
  }
  return pages;
}

/** Fetches PRs, issues and repo comments from GitHub and builds a fresh snapshot. */
export async function fetchContributions(author: string, fetchImpl: typeof fetch = fetch, now = new Date()): Promise<ContributionDraft> {
  const prPages = await fetchPaginated(searchPrsUrl(author), fetchImpl);
  const prs = prPages.flatMap(readSearchItems);

  const issuePages = await fetchPaginated(searchIssuesUrl(author), fetchImpl);
  const issues = issuePages.flatMap(readSearchItems);

  const commentsByIssue = new Map<number, string[]>();
  const earliest = prs
    .map((p) => p.createdAt)
    .sort()
    .at(0);
  if (earliest) {
    const commentPages = await fetchPaginated(repoCommentsUrl(earliest), fetchImpl);
    for (const page of commentPages) readComments(page, author, commentsByIssue);
  }

  return buildContributionSnapshot({
    author,
    prs,
    issues,
    commentsByIssue,
    today: localDayFromDate(now),
  });
}
