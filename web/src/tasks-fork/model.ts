// fork: tasks. Pure board, column, ordering and filter logic for the combined
// website Tasks page (prds/tasks-merge.md). Kept React-free so node --test
// runs it directly.
import type { ProjectTask, TaskState } from '../project-tasks.ts';

export type BoardState = TaskState;
export type BoardColumn = { id: string; name: string; state: BoardState; list?: string; archived?: boolean };
export type ViewMode = 'board' | 'list' | 'favorites';
export type Priority = 'urgent' | 'high' | 'medium' | 'low';

export type WorkspaceTask = ProjectTask & {
  due?: string;
  priority?: Priority;
  links?: { title?: string; url: string }[];
  createdAt?: string;
  updatedAt?: string;
  closedAt?: string;
};

type TaskImage = { storageId: string; title: string; url?: string };
type TaskLinear = { issueId?: string; identifier?: string; url?: string; teamKey?: string; stateName?: string };
export type TaskExtrasItem = {
  taskId: string;
  favorite?: boolean;
  remindedFor?: string;
  images?: TaskImage[];
  copiedFrom?: string;
  linear?: TaskLinear;
};

export const BOARD_HOME = 'building';
const MAX_BOARD_COLUMNS = 20;
export const MAX_COLUMN_NAME = 40;
export const TASKS_WEB_API = 160;

export const DEFAULT_COLUMNS: BoardColumn[] = [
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

export function columnOf(task: { state: BoardState; list?: string | null }, columns: readonly BoardColumn[]): string {
  const active = columns.filter((c) => !c.archived);
  const exact = active.find((c) => c.state === task.state && listKey(c.list) === listKey(task.list));
  if (exact) return exact.id;
  const plain = active.find((c) => c.state === task.state && !c.list);
  if (plain) return plain.id;
  const same = active.find((c) => c.state === task.state);
  if (same) return same.id;
  return active.find((c) => c.id === BOARD_HOME)?.id ?? active[0]?.id ?? BOARD_HOME;
}

export function placeIn(column: BoardColumn): { state: BoardState; list: string | null } {
  return { state: column.state, list: column.list ?? null };
}

export function orderedColumns(columns: readonly BoardColumn[], order: readonly string[] | undefined): BoardColumn[] {
  const byId = new Map(columns.filter((c) => !c.archived).map((c) => [c.id, c]));
  const out: BoardColumn[] = [];
  const seen = new Set<string>();
  for (const id of order ?? []) {
    const col = byId.get(id);
    if (col && !seen.has(id)) {
      seen.add(id);
      out.push(col);
    }
  }
  for (const col of byId.values()) {
    if (!seen.has(col.id)) out.push(col);
  }
  return out;
}

function deleteTarget(columns: readonly BoardColumn[], id: string): string {
  const gone = columns.find((c) => c.id === id);
  if (gone && (gone.state === 'done' || gone.state === 'dropped')) {
    const keep = columns.find((c) => c.id !== id && !c.archived && c.state === gone.state && !c.list);
    if (keep) return keep.id;
  }
  return BOARD_HOME;
}

function columnsProblem(columns: readonly BoardColumn[]): string | undefined {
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

export function addColumn(
  columns: readonly BoardColumn[],
  order: readonly string[],
  rawName: string,
  state: BoardState,
): { columns: BoardColumn[]; order: string[]; column: BoardColumn } | { error: string } {
  const name = rawName.trim().slice(0, MAX_COLUMN_NAME);
  if (!name) return { error: 'Give the column a name' };
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32) || 'col';
  let id = slug;
  let n = 2;
  while (columns.some((c) => c.id === id)) id = `${slug}-${n++}`;
  let list = name;
  let k = 2;
  while (columns.some((c) => !c.archived && c.state === state && listKey(c.list) === listKey(list))) {
    const suffix = ` ${k++}`;
    list = `${name.slice(0, MAX_COLUMN_NAME - suffix.length)}${suffix}`;
  }
  const column: BoardColumn = { id, name, state, list };
  const nextColumns = [...columns, column];
  const problem = columnsProblem(nextColumns);
  if (problem) return { error: problem };
  const nextOrder = [...orderedColumns(columns, order).map((c) => c.id), id];
  return { columns: nextColumns, order: nextOrder, column };
}

export function renameColumn(columns: readonly BoardColumn[], id: string, rawName: string): { columns: BoardColumn[] } | { error: string } {
  const name = rawName.trim().slice(0, MAX_COLUMN_NAME);
  if (!name) return { error: 'Give the column a name' };
  const next = columns.map((c) => (c.id === id ? { ...c, name } : c));
  const problem = columnsProblem(next);
  if (problem) return { error: problem };
  return { columns: next };
}

export function archiveColumn(columns: readonly BoardColumn[], order: readonly string[], id: string): { columns: BoardColumn[]; order: string[]; targetId: string } | { error: string } {
  if (id === BOARD_HOME) return { error: 'Keep the Building column: new tasks go there' };
  const targetId = deleteTarget(columns, id);
  const next = columns.map((c) => (c.id === id ? { ...c, archived: true } : c));
  const problem = columnsProblem(next);
  if (problem) return { error: problem };
  return { columns: next, order: order.filter((x) => x !== id), targetId };
}

export function moveColumn(order: readonly string[], fromId: string, toId: string): string[] {
  const from = order.indexOf(fromId);
  const to = order.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return [...order];
  const next = order.filter((x) => x !== fromId);
  next.splice(to, 0, fromId);
  return next;
}

/** Order number that places a card before `beforeId` in sorted `peers`, or at the end. */
export function orderAt(peers: readonly { id: string; order: number }[], beforeId?: string): number {
  const idx = beforeId ? peers.findIndex((t) => t.id === beforeId) : -1;
  const at = idx < 0 ? peers.length : idx;
  const high = peers[at]?.order;
  const low = peers[at - 1]?.order;
  if (high === undefined) return (low ?? 0) + 1;
  if (low === undefined) return high - 1;
  return (low + high) / 2;
}

function taskMemberships(task: Pick<WorkspaceTask, 'projectId' | 'projectIds'>): string[] {
  return task.projectIds ?? (task.projectId && task.projectId !== 'unfiled' ? [task.projectId] : []);
}

export function taskLabels(task: Pick<WorkspaceTask, 'projectId' | 'projectIds' | 'tags'>, projects: ReadonlyMap<string, string>): string {
  const names = taskMemberships(task).map((id) => projects.get(id) ?? 'Archived project');
  return [...(names.length ? names : ['No project']), ...(task.tags ?? [])].join(' · ');
}

export function filterTasks(
  tasks: readonly WorkspaceTask[],
  extras: ReadonlyMap<string, TaskExtrasItem>,
  opts: { query: string; filter: string; favoritesOnly?: boolean; projects: ReadonlyMap<string, string> },
): WorkspaceTask[] {
  const q = opts.query.trim().toLowerCase();
  return tasks.filter((t) => {
    if (opts.favoritesOnly && !extras.get(t.id)?.favorite) return false;
    if (q) {
      const linearId = extras.get(t.id)?.linear?.identifier ?? '';
      const hay = [t.title, t.details, taskLabels(t, opts.projects), '#' + t.number, linearId].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (!opts.filter) return true;
    if (opts.filter === 'unfiled') return !taskMemberships(t).length;
    if (opts.filter.startsWith('tag:')) return !!t.tags?.includes(opts.filter.slice(4));
    return taskMemberships(t).includes(opts.filter);
  });
}

const byOrder = (a: WorkspaceTask, b: WorkspaceTask) => a.order - b.order || a.number - b.number;

export function groupByColumns(tasks: readonly WorkspaceTask[], columns: readonly BoardColumn[], order: readonly string[] | undefined): { column: BoardColumn; tasks: WorkspaceTask[] }[] {
  const cols = orderedColumns(columns, order);
  const buckets = new Map<string, WorkspaceTask[]>(cols.map((c) => [c.id, []]));
  for (const t of tasks) {
    const cid = columnOf(t, cols);
    const list = buckets.get(cid);
    if (list) list.push(t);
    else buckets.get(cols[0]?.id ?? BOARD_HOME)?.push(t);
  }
  for (const list of buckets.values()) list.sort(byOrder);
  return cols.map((column) => ({ column, tasks: buckets.get(column.id) ?? [] }));
}

export function splitDue(due: string | undefined): { date: string; time: string } {
  if (!due) return { date: '', time: '' };
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?/.exec(due.trim());
  if (!m) return { date: '', time: '' };
  return { date: m[1] ?? '', time: m[2] ?? '' };
}

export function joinDue(date: string, time: string): string | null {
  const d = date.trim();
  if (!d) return null;
  const t = time.trim();
  return t ? `${d}T${t}` : d;
}

export function isOverdue(due: string | undefined, state: BoardState, nowMs = Date.now()): boolean {
  if (!due || state === 'done' || state === 'dropped') return false;
  const { date, time } = splitDue(due);
  if (!date) return false;
  const target = time ? new Date(`${date}T${time}`) : new Date(`${date}T23:59:59`);
  return !Number.isNaN(target.getTime()) && target.getTime() < nowMs;
}

export function formatDue(due: string | undefined): string {
  if (!due) return '';
  const { date, time } = splitDue(due);
  if (!date) return due;
  return time ? `${date} ${time}` : date;
}
