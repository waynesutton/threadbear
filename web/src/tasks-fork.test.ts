import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addColumn,
  archiveColumn,
  BOARD_HOME,
  columnOf,
  DEFAULT_COLUMNS,
  filterTasks,
  formatDue,
  groupByColumns,
  isOverdue,
  joinDue,
  moveColumn,
  orderAt,
  orderedColumns,
  placeIn,
  renameColumn,
  splitDue,
  type TaskExtrasItem,
  type WorkspaceTask,
} from './tasks-fork/model.ts';

const task = (over: Partial<WorkspaceTask> & { id: string; title: string }): WorkspaceTask => ({
  number: 1,
  type: 'task',
  state: 'todo',
  threadIds: [],
  order: 1,
  rev: 1,
  ...over,
});

describe('tasks-fork model', () => {
  it('maps tasks into the eight default columns', () => {
    assert.equal(columnOf({ state: 'todo', list: 'Backlog' }, DEFAULT_COLUMNS), 'backlog');
    assert.equal(columnOf({ state: 'todo', list: 'Up next' }, DEFAULT_COLUMNS), 'on-deck');
    assert.equal(columnOf({ state: 'doing', list: 'Shaping' }, DEFAULT_COLUMNS), 'shaping');
    assert.equal(columnOf({ state: 'todo' }, DEFAULT_COLUMNS), BOARD_HOME);
    assert.equal(columnOf({ state: 'doing', list: 'Observing' }, DEFAULT_COLUMNS), 'observing');
    assert.equal(columnOf({ state: 'done' }, DEFAULT_COLUMNS), 'done');
    assert.equal(columnOf({ state: 'waiting', list: 'Paused' }, DEFAULT_COLUMNS), 'paused');
    assert.equal(columnOf({ state: 'dropped' }, DEFAULT_COLUMNS), 'canceled');
    // Plain doing falls back to the first doing column (Shaping).
    assert.equal(columnOf({ state: 'doing' }, DEFAULT_COLUMNS), 'shaping');
  });

  it('places tasks in columns and handles column add/rename/archive/reorder', () => {
    const building = DEFAULT_COLUMNS.find((c) => c.id === BOARD_HOME)!;
    assert.deepEqual(placeIn(building), { state: 'todo', list: null });

    const added = addColumn(DEFAULT_COLUMNS, DEFAULT_COLUMNS.map((c) => c.id), 'Review', 'doing');
    assert.ok('columns' in added);
    assert.equal(added.column.list, 'Review');
    assert.equal(added.order.at(-1), added.column.id);

    const renamed = renameColumn(added.columns, added.column.id, 'Code Review');
    assert.ok('columns' in renamed);
    assert.equal(renamed.columns.find((c) => c.id === added.column.id)?.name, 'Code Review');
    // Renaming never rewrites list.
    assert.equal(renamed.columns.find((c) => c.id === added.column.id)?.list, 'Review');

    const badDelete = archiveColumn(renamed.columns, added.order, BOARD_HOME);
    assert.ok('error' in badDelete);

    const archived = archiveColumn(renamed.columns, added.order, added.column.id);
    assert.ok('columns' in archived);
    assert.equal(archived.targetId, BOARD_HOME);
    assert.ok(!orderedColumns(archived.columns, archived.order).some((c) => c.id === added.column.id));

    const moved = moveColumn(['a', 'b', 'c'], 'c', 'a');
    assert.deepEqual(moved, ['c', 'a', 'b']);
  });

  it('computes drag order midpoints and end positions', () => {
    const peers = [
      { id: 't1', order: 1 },
      { id: 't2', order: 3 },
      { id: 't3', order: 5 },
    ];
    assert.equal(orderAt(peers, 't1'), 0);
    assert.equal(orderAt(peers, 't2'), 2);
    assert.equal(orderAt(peers), 6);
    assert.equal(orderAt([]), 1);
  });

  it('filters by query, project, tag, Linear id and favorites', () => {
    const t1 = task({ id: 't1', number: 1, title: 'Ship web', projectIds: ['p1'], tags: ['web'] });
    const t2 = task({ id: 't2', number: 2, title: 'Fix sync', projectId: 'unfiled' });
    const extras = new Map<string, TaskExtrasItem>([
      ['t1', { taskId: 't1', favorite: true, linear: { issueId: 'l1', identifier: 'THR-42', url: 'https://linear.app/x' } }],
    ]);
    const projects = new Map([['p1', 'Threadbear']]);

    assert.deepEqual(filterTasks([t1, t2], extras, { query: 'thr-42', filter: '', projects }).map((t) => t.id), ['t1']);
    assert.deepEqual(filterTasks([t1, t2], extras, { query: '', filter: 'unfiled', projects }).map((t) => t.id), ['t2']);
    assert.deepEqual(filterTasks([t1, t2], extras, { query: '', filter: 'tag:web', projects }).map((t) => t.id), ['t1']);
    assert.deepEqual(filterTasks([t1, t2], extras, { query: '', filter: '', favoritesOnly: true, projects }).map((t) => t.id), ['t1']);
  });

  it('groups tasks into ordered columns sorted by order then number', () => {
    const a = task({ id: 'a', number: 2, title: 'Second', order: 2 });
    const b = task({ id: 'b', number: 1, title: 'First', order: 1 });
    const c = task({ id: 'c', number: 3, title: 'Done one', state: 'done', order: 1 });
    const groups = groupByColumns([a, b, c], DEFAULT_COLUMNS, ['done', 'building']);
    assert.equal(groups[0]?.column.id, 'done');
    assert.deepEqual(groups[0]?.tasks.map((t) => t.id), ['c']);
    assert.equal(groups[1]?.column.id, 'building');
    assert.deepEqual(groups[1]?.tasks.map((t) => t.id), ['b', 'a']);
  });

  it('parses, joins and checks overdue due dates', () => {
    assert.deepEqual(splitDue('2026-12-20T14:30'), { date: '2026-12-20', time: '14:30' });
    assert.deepEqual(splitDue('2026-12-20'), { date: '2026-12-20', time: '' });
    assert.equal(joinDue('2026-12-20', '09:00'), '2026-12-20T09:00');
    assert.equal(joinDue('2026-12-20', ''), '2026-12-20');
    assert.equal(joinDue('', '09:00'), null);
    assert.equal(formatDue('2026-12-20T09:00'), '2026-12-20 09:00');
    const now = new Date('2026-12-20T12:00:00').getTime();
    assert.equal(isOverdue('2026-12-20T09:00', 'todo', now), true);
    assert.equal(isOverdue('2026-12-20T09:00', 'done', now), false);
    assert.equal(isOverdue('2026-12-21', 'todo', now), false);
  });
});
