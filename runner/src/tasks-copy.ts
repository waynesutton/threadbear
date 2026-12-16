// fork: tasks. The one-time copy of the old Tasks into Mike's store
// (prds/tasks-merge.md, "Copying your real tasks"). planCopy works out every
// task without writing anything; runCopy writes the plan and checks it.
// Nothing in the old tables is changed. A task's new id is made from its old
// one, so running it again after a failure skips what's already there.
import crypto from 'node:crypto';
import { TASK_LINK_TITLE_MAX, TASK_LINK_URL_MAX, TASK_LINKS_MAX, TASK_TEXT_MAX, taskBytes } from './project-task-limits.ts';
import type { ProjectTask, ProjectTaskStore, TaskState } from './project-tasks-store.ts';
import type { TaskActivity } from './task-activity.ts';
import { fitTitle, pieces, type Board, type BoardColumn, type TaskExtras } from './tasks-fork-linear.ts';
import type { NativeTask } from './tasks.ts';

export type OldColumn = { id: string; name: string; status: string; archived?: boolean };
export type OldPrefs = { columns?: OldColumn[]; boardColumnOrder?: string[]; defaultView?: 'list' | 'board' };
export type OldActivity = { id: string; kind: 'comment' | 'event'; body: string; author: { kind: 'user' | 'agent'; name: string }; createdAt: number; source?: 'linear'; externalId?: string };
export type OldTasks = { tasks: NativeTask[]; activity: Map<string, OldActivity[]>; prefs: OldPrefs; projects: { runnerId: string; id: string; title: string }[] };

type CopiedTask = Omit<ProjectTask, 'number' | 'rev'>;
export type ExtrasRow = { taskId: string; copiedFrom: string } & Pick<TaskExtras, 'favorite' | 'remindedFor' | 'linear' | 'linearComments'> & { images?: { storageId: string; title: string }[] };
export type CopyItem = { old: NativeTask; task: CopiedTask; activity: Omit<TaskActivity, 'taskId'>[]; extras: ExtrasRow; notes: string[] };
export type CopyPlan = { board: Pick<Board, 'columns' | 'order'>; items: CopyItem[] };

// The old built-in columns on the new board, and where a column of each old
// status goes when its own is gone.
const COLUMN: Record<string, string> = { backlog: 'backlog', 'on-deck': 'on-deck', doing: 'shaping', todo: 'building', observing: 'observing', done: 'done', paused: 'paused', canceled: 'canceled' };
const STATUS: Record<string, string> = { backlog: 'backlog', todo: 'building', doing: 'shaping', done: 'done' };
const STATE: Record<string, TaskState> = { backlog: 'todo', todo: 'todo', doing: 'doing', done: 'done' };
const DEFAULT_NAME: Record<string, string> = { backlog: 'Backlog', 'on-deck': 'On Deck', shaping: 'Shaping', building: 'Building', observing: 'Observing', done: 'Done', paused: 'Paused', canceled: 'Canceled' };

export const copiedId = (oldId: string) => `t_${crypto.createHash('sha256').update(oldId).digest('hex').slice(0, 12)}`;
const iso = (ms: number) => new Date(ms).toISOString();

// Your columns on the new board: your names for the built-in ones, your own
// columns added, in your order. Names you've since changed here are kept.
export function planBoard(current: Board, prefs: OldPrefs): { board: Pick<Board, 'columns' | 'order'>; columnOf: Map<string, string> } {
  const columns = current.columns.map((c) => ({ ...c }));
  const columnOf = new Map<string, string>();
  for (const old of prefs.columns ?? []) {
    if (old.archived) continue;
    const known = columns.find((c) => c.id === COLUMN[old.id]);
    if (known) {
      if (known.name === DEFAULT_NAME[known.id]) known.name = old.name;
      if (!known.archived) columnOf.set(old.id, known.id);
      continue;
    }
    const id = `old-${old.id.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60)}`;
    if (!columns.some((c) => c.id === id)) {
      const column: BoardColumn = { id, name: old.name, state: STATE[old.status] ?? 'todo', list: old.name };
      // Mike's own list names mean something else to him.
      const taken = (list: string) => columns.some((c) => !c.archived && c.state === column.state && (c.list ?? '').toLowerCase() === list.toLowerCase());
      if (taken(old.name)) column.list = `${old.name} (mine)`.slice(0, 40);
      columns.push(column);
    }
    columnOf.set(old.id, id);
  }
  const active = new Set(columns.filter((c) => !c.archived).map((c) => c.id));
  const order: string[] = [];
  for (const id of [...(prefs.boardColumnOrder ?? []).map((o) => columnOf.get(o)), ...current.order, ...columns.map((c) => c.id)]) if (id && active.has(id) && !order.includes(id)) order.push(id);
  return { board: { columns, order }, columnOf };
}

export function planCopy(o: OldTasks, ctx: { runnerId: string; projectExists: (id: string) => boolean; board: Board }): CopyPlan {
  const { board, columnOf } = planBoard(ctx.board, o.prefs);
  const column = (id: string) => board.columns.find((c) => c.id === id && !c.archived);
  const tasks = o.tasks.filter((t) => !t.deleted).sort((a, b) => a.position - b.position || a.createdAt - b.createdAt);
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const home = (t: NativeTask) => (t.project && t.project.runnerId === ctx.runnerId && ctx.projectExists(t.project.id) ? t.project.id : 'unfiled');
  const items = tasks.map((t, i): CopyItem => {
    const notes: string[] = [];
    const id = copiedId(t.id);
    const place = column(columnOf.get(t.columnId ?? '') ?? '') ?? column(STATUS[t.status] ?? 'building') ?? column('building');
    let state: TaskState = place?.state ?? STATE[t.status] ?? 'todo';
    let list = place?.list;
    // A done task never comes back open because its column went.
    if (t.status === 'done' && state !== 'done' && state !== 'dropped') {
      state = 'done';
      list = undefined;
    }
    const at = { by: 'you' as const, createdAt: iso(t.updatedAt) };
    const extra: Omit<TaskActivity, 'taskId'>[] = [];
    const say = (key: string, body: string) => pieces(body).forEach((part, n) => part.trim() && extra.push({ ...at, id: `copy-${id}-${key}-${n}`, kind: 'comment', body: part }));

    const fit = fitTitle(t.title);
    if (fit.cut) notes.push('Long title: cut to 80 characters, whole in the description');
    const text = [...(fit.cut ? [t.title.trim()] : []), t.notes.trim()].filter(Boolean).join('\n\n');
    // Checked trimmed, as the store keeps it.
    const [details, ...more] = pieces(text, TASK_TEXT_MAX);
    if (more.length) {
      notes.push(`Long notes: the first ${TASK_TEXT_MAX} characters are the description, the rest is in ${more.length} comment${more.length === 1 ? '' : 's'}`);
      more.forEach((part, n) => part.trim() && extra.push({ ...at, id: `copy-${id}-notes-${n}`, kind: 'comment', body: part }));
    }

    const parent = t.parentId ? byId.get(t.parentId) : undefined;
    const projectId = parent ? home(parent) : home(t);
    const own = home(t);
    const tags: string[] = [];
    if (t.project && own === 'unfiled') {
      const name = o.projects.find((p) => p.id === t.project!.id && p.runnerId === t.project!.runnerId)?.title;
      if (name) tags.push(name.slice(0, 40));
      notes.push(`Project ${name ?? t.project.id} isn't on this Mac: no project${name ? ', tagged with its name' : ''}`);
    }

    const links: { title?: string; url: string }[] = [];
    const images: { storageId: string; title: string }[] = [];
    const threadIds: string[] = [];
    const left: string[] = [];
    if (t.thread && t.thread.runnerId === ctx.runnerId) threadIds.push(t.thread.id);
    // Linear's own link first, so it never falls off the end.
    for (const l of [...(t.links ?? [])].sort((a, b) => Number(b.id === 'linear-issue') - Number(a.id === 'linear-issue'))) {
      if (l.kind === 'image' && l.storageId) images.push({ storageId: l.storageId, title: l.title || 'Photo' });
      else if (l.kind === 'thread' && l.thread?.runnerId === ctx.runnerId) {
        if (!threadIds.includes(l.thread.id)) threadIds.push(l.thread.id);
      } else if (l.kind === 'link' && l.url && l.url.length <= TASK_LINK_URL_MAX && links.length < TASK_LINKS_MAX) links.push({ url: l.url, ...(l.title && l.title !== l.url ? { title: l.title.slice(0, TASK_LINK_TITLE_MAX) } : {}) });
      else left.push(`${l.title || l.kind}: ${l.url ?? (l.kind === 'print' ? `Print ${l.printId}` : `thread ${l.thread?.id ?? ''}`)}`);
    }
    if (left.length) {
      notes.push(`${left.length} link${left.length === 1 ? '' : 's'} kept in a comment`);
      say('links', `Links from the old task:\n${left.join('\n')}`);
    }

    const linearComments: string[] = [];
    const history = (o.activity.get(t.id) ?? []).flatMap((a) => {
      if (a.externalId) linearComments.push(a.externalId);
      const who = a.source === 'linear' ? `From Linear, ${a.author.name.replace(/ in Linear$/, '')}: ` : a.author.kind === 'agent' && a.kind === 'comment' ? `${a.author.name}: ` : '';
      return pieces(`${who}${a.body.trim()}`)
        .filter((part) => part.trim())
        .map((part, n) => ({ id: `copy-${id}-${a.id}-${n}`, kind: a.kind === 'comment' ? ('comment' as const) : ('updated' as const), body: part, by: a.author.kind === 'agent' || a.source ? ('agent' as const) : ('you' as const), createdAt: iso(a.createdAt) }));
    });

    const task: CopiedTask = {
      id,
      projectId,
      ...(projectId !== own ? { projectIds: own === 'unfiled' ? [] : [own] } : {}),
      type: 'task',
      title: fit.title,
      state,
      ...(list ? { list } : {}),
      ...(details?.trim() ? { details } : {}),
      ...(t.dueDate ? { due: t.dueTime ? `${t.dueDate}T${t.dueTime}` : t.dueDate } : {}),
      ...(t.priority ? { priority: t.priority === 'normal' ? 'medium' : t.priority } : {}),
      ...(parent ? { parentId: copiedId(parent.id) } : {}),
      ...(tags.length ? { tags } : {}),
      ...(links.length ? { links } : {}),
      threadIds: threadIds.slice(0, 20),
      order: i + 1,
      by: t.createdBy?.kind === 'agent' ? 'agent' : 'you',
      createdAt: iso(t.createdAt),
      updatedAt: iso(t.updatedAt),
      ...(state === 'done' || state === 'dropped' ? { closedAt: iso(t.updatedAt) } : {}),
    };
    return {
      old: t,
      task,
      activity: [...history, ...extra].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      extras: {
        taskId: id,
        copiedFrom: t.id,
        ...(t.favorite ? { favorite: true } : {}),
        ...(t.remindedFor ? { remindedFor: t.remindedFor } : {}),
        ...(images.length ? { images: images.slice(0, 20) } : {}),
        ...(t.linear ? { linear: t.linear } : {}),
        ...(linearComments.length ? { linearComments } : {}),
      },
      notes,
    };
  });
  // Parents first, so a sub-task's parent is there.
  return { board, items: [...items.filter((x) => !x.task.parentId), ...items.filter((x) => x.task.parentId)] };
}

// What the plan does, for you to read before it runs.
export function reportOf(plan: CopyPlan, store: Pick<ProjectTaskStore, 'get'>) {
  const name = (t: CopiedTask) =>
    plan.board.columns.find((c) => !c.archived && c.state === t.state && (c.list ?? '').toLowerCase() === (t.list ?? '').toLowerCase())?.name ?? t.state;
  const columns: Record<string, number> = {};
  for (const id of plan.board.order) columns[plan.board.columns.find((c) => c.id === id)!.name] = 0;
  for (const x of plan.items) columns[name(x.task)] = (columns[name(x.task)] ?? 0) + 1;
  const sum = (f: (x: CopyItem) => number) => plan.items.reduce((n, x) => n + f(x), 0);
  return {
    tasks: plan.items.length,
    already: plan.items.filter((x) => store.get(x.task.id)).length,
    columns,
    subtasks: sum((x) => Number(Boolean(x.task.parentId))),
    history: sum((x) => x.activity.length),
    photos: sum((x) => x.extras.images?.length ?? 0),
    favorites: sum((x) => Number(x.extras.favorite === true)),
    linear: sum((x) => Number(Boolean(x.extras.linear))),
    due: sum((x) => Number(Boolean(x.task.due))),
    bytes: sum((x) => taskBytes(x.task)),
    changed: plan.items.filter((x) => x.notes.length).map((x) => ({ title: x.task.title, notes: x.notes })),
    sample: plan.items.map((x) => ({ from: { title: x.old.title, column: x.old.columnId ?? x.old.status }, to: { title: x.task.title, column: name(x.task), id: x.task.id } })),
  };
}

const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, sorted(x)])) : v);
const same = (a: unknown, b: unknown) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

// Every planned task against what's stored, field by field.
export function checkCopy(items: CopyItem[], store: Pick<ProjectTaskStore, 'get'>, extras: TaskExtras[]): string[] {
  const problems: string[] = [];
  const by = new Map(extras.map((x) => [x.taskId, x]));
  for (const x of items) {
    const got = store.get(x.task.id);
    if (!got) {
      problems.push(`${x.task.title}: not copied`);
      continue;
    }
    for (const key of Object.keys(x.task) as (keyof CopiedTask)[]) if (!same(got[key], x.task[key])) problems.push(`${x.task.title}: ${key} differs`);
    const e = by.get(x.task.id);
    const pictures = e?.images?.map(({ storageId, title }) => ({ storageId, title }));
    for (const key of ['copiedFrom', 'favorite', 'remindedFor', 'linear', 'linearComments'] as const) if (!same(e?.[key], x.extras[key])) problems.push(`${x.task.title}: ${key} differs`);
    if (!same(pictures, x.extras.images)) problems.push(`${x.task.title}: photos differ`);
  }
  return problems;
}

export type CopyDeps = {
  store: Pick<ProjectTaskStore, 'get' | 'importCopied'>;
  extras: () => Promise<TaskExtras[]>;
  setBoard: (board: Pick<Board, 'columns' | 'order'>) => Promise<void>;
  saveExtras: (rows: ExtrasRow[]) => Promise<void>;
  setCopied: () => Promise<void>;
};

// Columns first, then the tasks, then their extras, then the check. Only a
// copy that checks out makes the new board the one Tasks.
export async function runCopy(plan: CopyPlan, deps: CopyDeps): Promise<{ copied: number; skipped: number; problems: string[] }> {
  await deps.setBoard(plan.board);
  const fresh = plan.items.filter((x) => !deps.store.get(x.task.id));
  if (fresh.length) deps.store.importCopied(fresh.map(({ task, activity }) => ({ task, activity })));
  const done = new Set((await deps.extras()).filter((x) => x.copiedFrom).map((x) => x.taskId));
  const rows = plan.items.filter((x) => !done.has(x.task.id));
  for (let i = 0; i < rows.length; i += 50) await deps.saveExtras(rows.slice(i, i + 50).map((x) => x.extras));
  // One copied earlier may have been edited here since, and then only its being
  // there counts. One nobody touched is checked again, so a problem the last
  // run found can't be forgotten.
  const untouched = (x: CopyPlan['items'][number]) => deps.store.get(x.task.id)?.updatedAt === x.task.updatedAt;
  const problems = checkCopy(plan.items.filter(untouched), deps.store, await deps.extras());
  for (const x of plan.items) if (!deps.store.get(x.task.id)) problems.push(`${x.task.title}: missing`);
  if (!problems.length) await deps.setCopied();
  return { copied: fresh.length, skipped: plan.items.length - fresh.length, problems: [...new Set(problems)] };
}
