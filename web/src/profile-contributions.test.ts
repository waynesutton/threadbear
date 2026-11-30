// Upstream contributions badge logic (profile-contributions.ts):
// PR classification, counting, rolling 6-week grid window, date formatting
// and GitHub pagination/error handling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  activityLevel,
  addDays,
  buildContributionSnapshot,
  classifyClosedPr,
  contributionsTrouble,
  formatDateRange,
  nextPageUrl,
  readComments,
  readSearchItems,
  repoCommentsUrl,
  searchIssuesUrl,
  searchPrsUrl,
  type GitHubItem,
} from './profile-contributions.ts';

const pr = (number: number, createdAt: string, opts: { merged?: boolean; open?: boolean } = {}): GitHubItem => ({
  number,
  state: opts.open ? 'open' : 'closed',
  createdAt,
  merged: opts.merged ?? false,
});

const issue = (number: number, createdAt: string): GitHubItem => ({
  number,
  state: 'open',
  createdAt,
  merged: false,
});

test('classifyClosedPr sorts ported, Swift retired, withdrawn and passed on', () => {
  // Real phrases from Mike's comments on #4, #41, #55, #68, #71, #73.
  assert.equal(classifyClosedPr(['I had my agent bring across the bits I wanted by hand rather than merging']), 'ported');
  assert.equal(classifyClosedPr(['I brought it in by hand on top of that one, with you still as the author']), 'ported');
  assert.equal(classifyClosedPr(['I actually brought it in by hand on 11 Nov with you as co-author']), 'ported');
  assert.equal(classifyClosedPr(['My agent spotted it in your fork and landed a fix with the same three changes']), 'ported');
  assert.equal(classifyClosedPr(['My agent brought it across from your fork this morning']), 'ported');
  assert.equal(classifyClosedPr(['I had my agent rebuild it on top of main rather than merging']), 'ported');

  // Swift app retired / frozen (including #63 whose comment says the Swift app is frozen).
  assert.equal(classifyClosedPr(['the Swift app is frozen now so im not taking any more changes for it']), 'swiftRetired');
  assert.equal(classifyClosedPr(['SwiftUI app was frozen while we move to GPUI']), 'swiftRetired');

  // No comments from anyone else means withdrawn by the author.
  assert.equal(classifyClosedPr([]), 'withdrawn');

  // Any other comment from someone else counts as passed on.
  assert.equal(classifyClosedPr(['To be totally honest tho im not sure the extra code is worth it for me']), 'passedOn');
  assert.equal(classifyClosedPr(['Closing this off along with the rest of the stack, see #4 :)']), 'passedOn');
});

test('readComments keeps only other people and maps by issue number', () => {
  const map = readComments(
    [
      { user: { login: 'waynesutton' }, issue_url: 'https://api.github.com/repos/mikecann/threadbear/issues/61', body: 'Closing this myself' },
      { user: { login: 'mikecann' }, issue_url: 'https://api.github.com/repos/mikecann/threadbear/issues/55', body: 'Brought it in with you as co-author' },
      { user: { login: 'mikecann' }, issue_url: 'https://api.github.com/repos/mikecann/threadbear/issues/55', body: 'Thanks again!' },
      { user: { login: 'WayneSutton' }, issue_url: 'https://api.github.com/repos/mikecann/threadbear/issues/55', body: 'No problem' },
      'junk',
    ],
    'waynesutton',
  );
  assert.equal(map.has(61), false);
  assert.deepEqual(map.get(55), ['Brought it in with you as co-author', 'Thanks again!']);
});

test('buildContributionSnapshot computes rate, counts and a rolling 6-week grid', () => {
  const prs: GitHubItem[] = [
    pr(1, '2026-11-06T12:00:00Z', { merged: true }),
    pr(2, '2026-11-06T13:00:00Z', { merged: true }),
    pr(3, '2026-11-10T12:00:00Z'), // ported
    pr(4, '2026-11-12T12:00:00Z'), // swiftRetired
    pr(5, '2026-11-15T12:00:00Z'), // passedOn
    pr(6, '2026-11-20T12:00:00Z'), // withdrawn
    pr(7, '2026-11-29T12:00:00Z', { open: true }),
    pr(7, '2026-11-29T12:00:00Z', { open: true }), // duplicate ignored
  ];
  const issues: GitHubItem[] = [
    issue(10, '2026-11-06T14:00:00Z'),
    issue(11, '2026-11-29T15:00:00Z'),
  ];
  const comments = new Map<number, string[]>([
    [3, ['brought it across with you as co-author']],
    [4, ['the Swift app is frozen now']],
    [5, ['going to pass on this one']],
  ]);

  // Update day: Sunday 2026-11-29 -> update week is Sun Nov 29..Sat Dec 5,
  // so 6 weeks ending in the update week starts on Sunday 2026-10-25 (42 days).
  const snap = buildContributionSnapshot({
    author: 'waynesutton',
    prs,
    issues,
    commentsByIssue: comments,
    today: '2026-11-29',
    toDay: (iso) => iso.slice(0, 10),
  });

  assert.equal(snap.prs, 7);
  assert.equal(snap.issues, 2);
  assert.equal(snap.contributions, 9);
  assert.equal(snap.merged, 2);
  assert.equal(snap.ported, 1);
  assert.equal(snap.swiftRetired, 1);
  assert.equal(snap.passedOn, 1);
  assert.equal(snap.withdrawn, 1);
  assert.equal(snap.open, 1);
  assert.equal(snap.landed, 3);
  // reviewed = 7 - 1 open - 1 withdrawn = 5; 3 / 5 = 60%
  assert.equal(snap.rate, 60);
  assert.equal(snap.activeDays, 6);
  assert.equal(snap.busiestDay, 3); // 2026-11-06 has 2 PRs + 1 issue
  assert.equal(snap.from, '2026-11-06');
  assert.equal(snap.to, '2026-11-29');
  assert.equal(snap.gridStart, '2026-10-25');
  assert.equal(snap.gridCounts.length, 42);
  // Index of 2026-11-06 from 2026-10-25 is 12 days; index of 2026-11-29 is 35 (Sunday of week 6).
  assert.equal(addDays(snap.gridStart, 12), '2026-11-06');
  assert.equal(snap.gridCounts[12], 3);
  assert.equal(addDays(snap.gridStart, 35), '2026-11-29');
  assert.equal(snap.gridCounts[35], 2);
  // Future days in week 6 (Nov 30..Dec 5) are zero.
  assert.deepEqual(snap.gridCounts.slice(36), [0, 0, 0, 0, 0, 0]);
});

test('buildContributionSnapshot handles zero PRs cleanly', () => {
  const snap = buildContributionSnapshot({
    author: 'newdev',
    prs: [],
    issues: [],
    commentsByIssue: new Map(),
    today: '2026-12-02', // Wednesday -> week starts Sun Nov 29 -> 6-week window starts Sun Oct 25
    toDay: (iso) => iso.slice(0, 10),
  });
  assert.equal(snap.rate, 0);
  assert.equal(snap.activeDays, 0);
  assert.equal(snap.busiestDay, 0);
  assert.equal(snap.from, '2026-12-02');
  assert.equal(snap.to, '2026-12-02');
  assert.equal(snap.gridStart, '2026-10-25');
  assert.equal(snap.gridCounts.length, 42);
});

test('activity levels, date ranges, URLs, search items and errors', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 9].map(activityLevel), [0, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(formatDateRange('2026-11-06', '2026-11-29'), 'Nov 6 to Nov 29, 2026');
  assert.equal(formatDateRange('2026-11-06', '2027-01-04'), 'Nov 6, 2026 to Jan 4, 2027');
  assert.equal(formatDateRange('2026-11-29', '2026-11-29'), 'Nov 29, 2026');

  assert.equal(
    searchPrsUrl('waynesutton', 2),
    'https://api.github.com/search/issues?q=repo:mikecann/threadbear+author:waynesutton+is:pr&per_page=100&page=2',
  );
  assert.equal(
    searchIssuesUrl('waynesutton'),
    'https://api.github.com/search/issues?q=repo:mikecann/threadbear+author:waynesutton+is:issue&per_page=100&page=1',
  );
  assert.equal(
    repoCommentsUrl('2026-11-06T09:27:27Z'),
    'https://api.github.com/repos/mikecann/threadbear/issues/comments?since=2026-11-06T09%3A27%3A27Z&per_page=100&page=1',
  );

  assert.equal(nextPageUrl('<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=3>; rel="last"'), 'https://api.github.com/x?page=2');
  assert.equal(nextPageUrl('<https://api.github.com/x?page=1>; rel="prev"'), null);
  assert.equal(nextPageUrl(null), null);

  const items = readSearchItems({
    items: [
      { number: 42, state: 'closed', created_at: '2026-11-10T00:00:00Z', pull_request: { merged_at: '2026-11-11T00:00:00Z' } },
      { number: 43, state: 'open', created_at: '2026-11-12T00:00:00Z', pull_request: { merged_at: null } },
      { number: 'bad', state: 'open', created_at: '2026-11-12T00:00:00Z' },
    ],
  });
  assert.deepEqual(items, [
    { number: 42, state: 'closed', createdAt: '2026-11-10T00:00:00Z', merged: true },
    { number: 43, state: 'open', createdAt: '2026-11-12T00:00:00Z', merged: false },
  ]);

  assert.match(contributionsTrouble(403, '0'), /rate limit/);
  assert.match(contributionsTrouble(429, '5'), /slow down/);
  assert.match(contributionsTrouble(500, null), /couldn’t be loaded/);
});
