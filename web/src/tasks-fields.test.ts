import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanUrl, dueLabel, matchesTaskQuery, monthGrid, overdue, priorityName, quickDues, quickFields, quickSummary, shiftMonth, subTaskProgress } from './tasks-fields.ts';

// The same cases as desktop/core/src/task_dates.rs's quick_tests: Wed 2 Dec 2026, 10:00.
test('quick add: words at the end set the priority and due date', () => {
  const now = new Date(2026, 11, 2, 10, 0);
  const q = quickFields('Book the venue fri 3pm p1', now);
  assert.deepEqual(q, { title: 'Book the venue', priority: 'urgent', dueDate: '2026-12-04', dueTime: '15:00' });
  assert.match(quickSummary(q), /^due Fri, Dec 4 at 3:00\s?PM, Urgent priority$/);
  assert.deepEqual(quickFields('Call Sam due next mon at 9:30am !high', now), { title: 'Call Sam', priority: 'high', dueDate: '2026-12-14', dueTime: '09:30' });
  assert.equal(quickFields('Ship it tomorrow', now).dueDate, '2026-12-03');
  assert.equal(quickFields('Ship it wed', now).dueDate, '2026-12-02');
  assert.equal(quickFields('Ship it 17:30', now).dueTime, '17:30');
  assert.equal(quickFields('Stand-up noon', now).dueDate, '2026-12-02');
  assert.equal(quickFields('Stand-up 9am', now).dueDate, '2026-12-03');
  for (const title of ['Fix the Monday report', 'Review p1 bugs', 'Plan for 3 people', 'tomorrow', 'fri 3pm', 'Meet at 3', 'Meet at 13pm']) {
    assert.deepEqual(quickFields(title, now), { title, priority: null, dueDate: null, dueTime: null }, title);
  }
  assert.equal(quickFields('Fix the Monday report p2', now).title, 'Fix the Monday report');
  assert.equal(quickFields('Two p1 p2', now).title, 'Two p1');
});

test('due shortcuts: end of this week is the coming Sunday, or today on a Sunday', () => {
  const wednesday = new Date(2026, 10, 18);
  assert.deepEqual(quickDues(wednesday).map((q) => q.day), ['2026-11-18', '2026-11-19', '2026-11-22', '2026-11-25']);
  const sunday = new Date(2026, 10, 22);
  assert.equal(quickDues(sunday)[2]!.day, '2026-11-22');
  // Month and year ends roll over.
  assert.deepEqual(quickDues(new Date(2026, 11, 31)).map((q) => q.day), ['2026-12-31', '2027-01-01', '2027-01-03', '2027-01-07']);
});

test('due labels read as words near today and as dates otherwise', () => {
  const now = new Date(2026, 10, 18);
  assert.equal(dueLabel('2026-11-18', now), 'Today');
  assert.equal(dueLabel('2026-11-19', now), 'Tomorrow');
  assert.equal(dueLabel('2026-11-17', now), 'Yesterday');
  assert.equal(dueLabel('2026-12-02', now), 'Dec 2');
  assert.equal(dueLabel('2027-01-02', now), 'Jan 2, 2027');
  assert.equal(overdue('2026-11-17', now), true);
  assert.equal(overdue('2026-11-18', now), false);
});

test('the month grid starts on a Monday and holds the whole month', () => {
  const grid = monthGrid('2026-11');
  assert.equal(grid.length, 42);
  assert.equal(grid[0]!.day, '2026-10-26');
  assert.equal(grid.filter((d) => d.inMonth).length, 30);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('priority names, sub-task progress and links', () => {
  assert.equal(priorityName(null), 'No priority');
  assert.equal(priorityName('urgent'), 'Urgent');
  assert.equal(subTaskProgress([]), null);
  assert.equal(subTaskProgress([{ status: 'done' }, { status: 'todo' }]), '1/2');
  assert.equal(cleanUrl('example.com/a'), 'https://example.com/a');
  assert.equal(cleanUrl('http://x.test'), 'http://x.test');
  assert.equal(cleanUrl('javascript:alert(1)'), null);
  assert.equal(cleanUrl('not a link'), null);
});

test('task search matches every word across title, notes, project, Linear key and sub-tasks', () => {
  const fields = ['Reward Cal Hacks winners', 'Send gift cards Friday', 'Threadbear', 'ENG-42', 'Confirm address'];
  assert.equal(matchesTaskQuery('', fields), true);
  assert.equal(matchesTaskQuery('   ', fields), true);
  assert.equal(matchesTaskQuery('cal friday', fields), true);
  assert.equal(matchesTaskQuery('eng-42 address', fields), true);
  assert.equal(matchesTaskQuery('cal nonexistent', fields), false);
});
