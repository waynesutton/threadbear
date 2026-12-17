// fork: tasks. Wayne's board columns as a view over Mike's project tasks
// (prds/tasks-merge.md). A column is a task state plus an optional list
// name; renaming one never rewrites a task. Kept apart from Mike's files so
// his releases come in without touching this.
import { v } from 'convex/values';

const linearSync = v.union(v.literal('1h'), v.literal('6h'), v.literal('12h'), v.literal('1d'));
export const taskLinear = v.object({
  state: v.union(v.literal('creating'), v.literal('linked'), v.literal('failed')),
  requestId: v.string(),
  claimedAt: v.number(),
  teamId: v.string(),
  teamName: v.string(),
  projectId: v.optional(v.string()),
  projectName: v.optional(v.string()),
  issueId: v.optional(v.string()),
  identifier: v.optional(v.string()),
  url: v.optional(v.string()),
  status: v.optional(v.string()),
  statusType: v.optional(v.string()),
  sync: v.boolean(),
  issueUpdatedAt: v.optional(v.string()),
  syncedAt: v.optional(v.number()),
  error: v.optional(v.string()),
  waitingUrl: v.optional(v.string()),
  missing: v.optional(v.boolean()),
  last: v.optional(v.object({ title: v.string(), priority: v.number(), dueDate: v.union(v.string(), v.null()), statusType: v.string() })),
  uploads: v.optional(v.array(v.object({ storageId: v.id('_storage'), assetUrl: v.string() }))),
});
export const taskRemindersPrefs = v.object({
  mac: v.boolean(),
  channel: v.union(v.literal('none'), v.literal('email'), v.literal('slack')),
  to: v.string(),
  lead: v.number(),
});
export const taskLinearPrefs = v.object({
  syncEvery: linearSync,
  lastSweepAt: v.optional(v.number()),
  defaults: v.array(v.object({ projectKey: v.string(), teamId: v.string(), projectId: v.optional(v.string()) })),
});

const boardStates = ['todo', 'doing', 'waiting', 'done', 'dropped'] as const;
type BoardState = (typeof boardStates)[number];
export const boardState = v.union(v.literal('todo'), v.literal('doing'), v.literal('waiting'), v.literal('done'), v.literal('dropped'));
export type BoardColumn = { id: string; name: string; state: BoardState; list?: string; archived?: boolean };
export const boardColumn = v.object({ id: v.string(), name: v.string(), state: boardState, list: v.optional(v.string()), archived: v.optional(v.boolean()) });

// Building is a plain todo with no list: where Mike's create, agents and the
// Done card put new work, so it's the column that can't be deleted.
const BOARD_HOME = 'building';
const MAX_BOARD_COLUMNS = 20;
const MAX_COLUMN_NAME = 40;

// Backlog and Up next are Mike's own list names, so his Backlog handling
// and Save to Backlog keep working; On Deck is a label on Up next.
export const defaultBoardColumns: BoardColumn[] = [
  { id: 'backlog', name: 'Backlog', state: 'todo', list: 'Backlog' },
  { id: 'on-deck', name: 'On Deck', state: 'todo', list: 'Up next' },
  { id: 'shaping', name: 'Shaping', state: 'doing', list: 'Shaping' },
  { id: 'building', name: 'Building', state: 'todo' },
  { id: 'observing', name: 'Observing', state: 'doing', list: 'Observing' },
  { id: 'done', name: 'Done', state: 'done' },
  { id: 'paused', name: 'Paused', state: 'waiting', list: 'Paused' },
  { id: 'canceled', name: 'Canceled', state: 'dropped' },
];

const listKey = (list: string | undefined | null) => (list ?? '').trim().toLowerCase();

// The reason a set of columns can't be saved, or undefined when it can.
export function columnsProblem(columns: readonly BoardColumn[]): string | undefined {
  if (columns.length > MAX_BOARD_COLUMNS) return `At most ${MAX_BOARD_COLUMNS} columns`;
  const ids = new Set<string>();
  const places = new Set<string>();
  for (const c of columns) {
    if (!c.id || ids.has(c.id)) return 'Each column needs its own id';
    ids.add(c.id);
    const name = c.name.trim();
    if (!name) return 'Give the column a name';
    if (name.length > MAX_COLUMN_NAME || (c.list ?? '').length > MAX_COLUMN_NAME) return 'Column names are at most 40 characters';
    if (c.archived) continue;
    const place = `${c.state}/${listKey(c.list)}`;
    if (places.has(place)) return `${name} would hold the same tasks as another column`;
    places.add(place);
  }
  const home = columns.find((c) => c.id === BOARD_HOME);
  if (!home || home.archived || home.state !== 'todo' || home.list) return 'Keep the Building column: new tasks go there';
  return undefined;
}

// A saved order with unknown ids dropped and missing columns added at the end.
export function boardOrder(order: readonly string[] | undefined, columns: readonly BoardColumn[]): string[] {
  const known = new Set(columns.filter((c) => !c.archived).map((c) => c.id));
  const out = (order ?? []).filter((id, i, all) => known.has(id) && all.indexOf(id) === i);
  for (const c of columns) if (known.has(c.id) && !out.includes(c.id)) out.push(c.id);
  return out;
}

// The tables: one extras row per task, and the board's saved columns.
export const taskExtrasFields = {
  runnerId: v.string(),
  taskId: v.string(),
  favorite: v.optional(v.boolean()),
  // The due date and time a reminder already went out for, so two Macs
  // never send one twice. A new due time reminds again.
  remindedFor: v.optional(v.string()),
  images: v.optional(v.array(v.object({ storageId: v.id('_storage'), title: v.string() }))),
  // Old Tasks id this task was copied from (the one-time copy), so a rerun
  // skips it.
  copiedFrom: v.optional(v.string()),
  // API 160: the task's Linear issue, in the old Tasks' shape, and the Linear
  // comments already copied here, so a sync never copies one twice.
  linear: v.optional(taskLinear),
  linearComments: v.optional(v.array(v.string())),
  updatedAt: v.number(),
};
export const taskBoardFields = {
  name: v.string(),
  columns: v.array(boardColumn),
  order: v.optional(v.array(v.string())),
  defaultView: v.optional(v.union(v.literal('list'), v.literal('board'))),
  // API 160: when the old Tasks were copied in. From then on this board is
  // the one Tasks, and the old page is put away.
  copiedAt: v.optional(v.number()),
  reminders: v.optional(taskRemindersPrefs),
  linear: v.optional(taskLinearPrefs),
  updatedAt: v.number(),
};

