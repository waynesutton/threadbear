// fork: tasks. Linear on Mike's project tasks (prds/tasks-merge.md). The
// Linear side is linear-tasks.ts, unchanged: it asks for tasks and tells what
// it learned through two functions. For the old Tasks those go to
// convex/tasksLinear.ts; here they read and write Mike's store, with the
// issue kept on the task's extras. One runner owns its project tasks, so the
// claim that stops two sends is this process's, backed by the saved state.
import fs from 'node:fs';
import path from 'node:path';
import type { Post, Subscribe, Upload } from './sync.ts';
import type { LinearDeps } from './linear-tasks.ts';
import type { ProjectTask, ProjectTaskStore, TaskEdit, TaskState } from './project-tasks-store.ts';
import { TASK_LINKS_MAX, TASK_TEXT_MAX, TASK_TITLE_MAX } from './project-task-limits.ts';

export type TaskSource = {
  post: Post;
  subscribe?: Subscribe;
  key: string;
  apiVersion?: number;
  connection?: object;
  upload?: Upload;
};
export type TaskPriority = 'urgent' | 'high' | 'normal' | 'low';
export type TaskLink = { id: string; kind: 'link' | 'print' | 'image' | 'thread'; title: string; url?: string; printId?: string; thread?: { runnerId: string; id: string }; storageId?: string; imageUrl?: string };
export type NativeTask = {
  id: string;
  title: string;
  notes: string;
  status: 'backlog' | 'todo' | 'doing' | 'done';
  columnId?: string;
  project: { runnerId: string; id: string } | null;
  position: number;
  createdAt: number;
  updatedAt: number;
  deleted: boolean;
  priority?: TaskPriority | null;
  dueDate?: string | null;
  dueTime?: string | null;
  remindedFor?: string;
  parentId?: string | null;
  links?: TaskLink[];
  commentCount?: number;
  favorite?: boolean;
  linear?: {
    state: 'creating' | 'linked' | 'failed';
    requestId: string;
    claimedAt: number;
    teamId: string;
    teamName: string;
    projectId?: string;
    projectName?: string;
    issueId?: string;
    identifier?: string;
    url?: string;
    status?: string;
    statusType?: string;
    sync: boolean;
    issueUpdatedAt?: string;
    syncedAt?: number;
    error?: string;
    waitingUrl?: string;
    missing?: boolean;
  };
};

type Linear = NonNullable<NativeTask['linear']> & {
  missing?: boolean;
  last?: { title: string; priority: number; dueDate: string | null; statusType: string };
  uploads?: { storageId: string; assetUrl: string }[];
};
export type TaskExtras = {
  taskId: string;
  favorite?: boolean;
  remindedFor?: string;
  copiedFrom?: string;
  images?: { storageId: string; title: string; url?: string }[];
  linear?: Linear;
  linearComments?: string[];
};
type BoardColumn = { id: string; name: string; state: TaskState; list?: string; archived?: boolean };
export type Board = {
  columns: BoardColumn[];
  order: string[];
  defaultView: 'list' | 'board';
  copied?: boolean;
  reminders?: { mac: boolean; channel: 'none' | 'email' | 'slack'; to: string; lead: number };
  linear?: { syncEvery: '1h' | '6h' | '12h' | '1d'; lastSweepAt?: number; defaults: { projectKey: string; teamId: string; projectId?: string }[] };
};

type Snap = { issueId: string; identifier: string; url: string; title: string; priority: number; dueDate: string | null; status: string; statusType: string; updatedAt: string };
type Comment = { id: string; body: string; author: string; createdAt: string };

const STALE_CLAIM_MS = 10 * 60_000;
const SYNC_MS: Record<string, number> = { '1h': 3600_000, '6h': 6 * 3600_000, '12h': 12 * 3600_000, '1d': 24 * 3600_000 };

// A title within Mike's limit. What doesn't fit stays whole in the details.
export function fitTitle(title: string): { title: string; cut: boolean } {
  const t = title.replace(/\s+/g, ' ').trim().replace(/\.$/, '') || 'Untitled';
  return t.length <= TASK_TITLE_MAX ? { title: t, cut: false } : { title: `${t.slice(0, TASK_TITLE_MAX - 1).trimEnd()}…`, cut: true };
}

// Text in pieces Mike's fields can hold, cut at a line or a space when
// there's one near the end. Joined up, they're the text again.
export function pieces(text: string, max = TASK_TEXT_MAX): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const part = rest.slice(0, max);
    const line = part.lastIndexOf('\n');
    const space = part.lastIndexOf(' ');
    let at = line > max / 2 ? line + 1 : space > max / 2 ? space + 1 : max;
    // Never between the two halves of one character.
    if (/[\uD800-\uDBFF]/.test(rest[at - 1]!)) at--;
    out.push(rest.slice(0, at));
    rest = rest.slice(at);
  }
  if (rest) out.push(rest);
  return out;
}

// A due date, and its time when it has one, in this Mac's time zone.
export function dueParts(due: string | undefined): { dueDate?: string; dueTime?: string } {
  if (!due) return {};
  if (/^\d{4}-\d{2}-\d{2}$/.test(due)) return { dueDate: due };
  const local = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?$/.exec(due);
  if (local) return { dueDate: local[1], dueTime: local[2] };
  const at = new Date(due);
  if (Number.isNaN(at.getTime())) return {};
  const two = (n: number) => String(n).padStart(2, '0');
  return { dueDate: `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`, dueTime: `${two(at.getHours())}:${two(at.getMinutes())}` };
}

const toOldPriority = (p: ProjectTask['priority']): TaskPriority | null => (p === 'medium' ? 'normal' : (p ?? null));
const fromLinearPriority = (n: number): ProjectTask['priority'] | null => (n === 1 ? 'urgent' : n === 2 ? 'high' : n === 3 ? 'medium' : n === 4 ? 'low' : null);
const cleanDue = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
const closed = (t: ProjectTask) => t.state === 'done' || t.state === 'dropped';

// A project task in the old Tasks' shape, as linear-tasks.ts reads one.
export function asNative(t: ProjectTask, x?: TaskExtras): NativeTask {
  const due = dueParts(t.due);
  return {
    id: t.id,
    title: t.title,
    notes: t.details ?? '',
    status: closed(t) ? 'done' : t.state === 'doing' ? 'doing' : 'todo',
    project: null,
    position: t.order,
    createdAt: Date.parse(t.createdAt),
    updatedAt: Date.parse(t.updatedAt),
    deleted: false,
    priority: toOldPriority(t.priority),
    dueDate: due.dueDate ?? null,
    dueTime: due.dueTime ?? null,
    ...(t.parentId ? { parentId: t.parentId } : {}),
    links: [
      ...(t.links ?? []).filter((l) => l.url !== x?.linear?.url).map((l, i) => ({ id: `link-${i}`, kind: 'link' as const, title: l.title ?? l.url, url: l.url })),
      ...(x?.images ?? []).map((i) => ({ id: `image-${i.storageId}`, kind: 'image' as const, title: i.title, storageId: i.storageId, ...(i.url ? { imageUrl: i.url } : {}) })),
    ],
    ...(x?.linear ? { linear: x.linear } : {}),
    ...(x?.remindedFor ? { remindedFor: x.remindedFor } : {}),
  };
}

// Where a Linear status puts a task on the board.
function placeOf(statusType: string, columns: BoardColumn[], current?: ProjectTask): { state: TaskState; list: string | null } {
  if (statusType === 'completed') return { state: 'done', list: null };
  if (statusType === 'canceled') return { state: 'dropped', list: null };
  if (statusType === 'started') return current?.state === 'doing' ? { state: 'doing', list: current.list ?? null } : { state: 'doing', list: columns.find((c) => !c.archived && c.state === 'doing')?.list ?? null };
  if (statusType === 'unstarted') return { state: 'todo', list: null };
  return { state: 'todo', list: 'Backlog' };
}

export type MergedLinearDeps = {
  home: string;
  store: Pick<ProjectTaskStore, 'get' | 'list' | 'create' | 'update'>;
  projectExists: (id: string) => boolean;
  runnerId: () => string;
  extras: () => Promise<TaskExtras[]>;
  board: () => Promise<Board>;
  save: (taskId: string, linear: Linear | null, comments?: string[]) => Promise<void>;
  syncEvery: () => Promise<string | undefined>;
  now?: () => number;
};

// The two functions linear-tasks.ts is given.
export function mergedLinear(deps: MergedLinearDeps): Pick<LinearDeps, 'tasks' | 'linear'> {
  const now = () => (deps.now ?? Date.now)();
  const sweepFile = path.join(deps.home, 'task-linear-sweep.json');
  const task = (id: unknown): ProjectTask => {
    const t = typeof id === 'string' ? deps.store.get(id) : undefined;
    if (!t) throw new Error('Task no longer exists');
    return t;
  };
  const sweepTimes = (): { at?: number; done?: number } => {
    try {
      const { at, done } = JSON.parse(fs.readFileSync(sweepFile, 'utf8')) as { at?: unknown; done?: unknown };
      return { ...(typeof at === 'number' ? { at } : {}), ...(typeof done === 'number' ? { done } : {}) };
    } catch {
      return {}; // The first sweep.
    }
  };
  const extrasOf = async (id: string) => (await deps.extras()).find((x) => x.taskId === id);
  const edit = (id: string, e: TaskEdit) => deps.store.update(id, { ...e, by: 'agent' });
  const fields = (s: Snap) => ({
    issueId: s.issueId,
    identifier: s.identifier,
    url: s.url,
    status: s.status,
    statusType: s.statusType,
    issueUpdatedAt: s.updatedAt,
    syncedAt: now(),
    last: { title: s.title, priority: s.priority, dueDate: cleanDue(s.dueDate), statusType: s.statusType },
  });
  // In the task's links too, so the phone can open it without the extras.
  const addLink = (t: ProjectTask, s: Snap) => {
    const links = t.links ?? [];
    if (links.length < TASK_LINKS_MAX && !links.some((l) => l.url === s.url)) edit(t.id, { links: [...links, { title: `${s.identifier} in Linear`, url: s.url }] });
  };
  const owner = async (issueId: string) => (await deps.extras()).find((x) => x.linear?.issueId === issueId && deps.store.get(x.taskId));
  // Comments not copied yet, oldest first. The ids to remember come back.
  const addComments = (id: string, seen: string[], comments: Comment[]) => {
    const known = new Set(seen);
    let added = 0;
    for (const c of comments.slice(0, 100)) {
      if (!c.id || known.has(c.id) || !c.body.trim()) continue;
      for (const part of pieces(`From Linear, ${c.author.trim().slice(0, 60) || 'someone'}: ${c.body.trim()}`)) if (part.trim()) edit(id, { comment: part });
      known.add(c.id);
      added++;
    }
    return { added, ids: [...known] };
  };
  const mine = async (p: Record<string, unknown>) => {
    const x = await extrasOf(String(p.id));
    return deps.store.get(String(p.id)) && x?.linear?.requestId === p.requestId && x?.linear?.state === 'creating' ? x.linear : undefined;
  };
  const claiming = new Set<string>();

  const ops: Record<string, (p: Record<string, unknown>) => Promise<unknown>> = {
    claim: async (p) => {
      const t = task(p.id);
      if (closed(t)) throw new Error('This task is done: reopen it to send it to Linear');
      if (claiming.has(t.id)) throw new Error('This task is already being sent to Linear');
      claiming.add(t.id);
      try {
        const was = (await extrasOf(t.id))?.linear;
        if (was?.state === 'linked') throw new Error(`Already in Linear as ${was.identifier ?? 'an issue'}`);
        if (was?.state === 'creating' && now() - was.claimedAt < STALE_CLAIM_MS) throw new Error('This task is already being sent to Linear');
        await deps.save(t.id, {
          state: 'creating',
          requestId: String(p.requestId),
          claimedAt: now(),
          teamId: String(p.teamId),
          teamName: String(p.teamName),
          ...(p.projectId ? { projectId: String(p.projectId), projectName: String(p.projectName ?? '') } : {}),
          sync: p.sync === true,
          ...(was?.uploads ? { uploads: was.uploads } : {}),
        });
        return { uploads: was?.uploads ?? [] };
      } finally {
        claiming.delete(t.id);
      }
    },
    uploaded: async (p) => {
      const l = await mine(p);
      if (l) await deps.save(String(p.id), { ...l, uploads: [...(l.uploads ?? []).filter((u) => u.storageId !== p.storageId), { storageId: String(p.storageId), assetUrl: String(p.assetUrl) }].slice(-20) });
      return null;
    },
    waiting: async (p) => {
      const l = await mine(p);
      if (l) await deps.save(String(p.id), { ...l, waitingUrl: String(p.url), claimedAt: now() });
      return null;
    },
    settle: async (p) => {
      const l = await mine(p);
      if (!l) return null;
      const id = String(p.id);
      const { waitingUrl: _w, error: _e, ...base } = l;
      const s = p.issue as Snap | undefined;
      const other = s && (await owner(s.issueId));
      if (!s || (other && other.taskId !== id)) {
        const error = s ? `${s.identifier} already belongs to another task` : String(p.error ?? 'Linear gave an error').slice(0, 500);
        await deps.save(id, { ...base, state: 'failed', error });
        return null;
      }
      await deps.save(id, { ...base, state: 'linked', ...fields(s) });
      addLink(task(id), s);
      return null;
    },
    link: async (p) => {
      const t = task(p.id);
      const was = (await extrasOf(t.id))?.linear;
      if (was?.state === 'linked') throw new Error(`Already linked to ${was.identifier ?? 'an issue'}`);
      if (was?.state === 'creating' && now() - was.claimedAt < STALE_CLAIM_MS) throw new Error('This task is being sent to Linear');
      const s = p.issue as Snap;
      const other = await owner(s.issueId);
      if (other && other.taskId !== t.id) throw new Error(`${s.identifier} is already linked to “${task(other.taskId).title}”`);
      await deps.save(t.id, {
        state: 'linked',
        requestId: `link-${s.issueId}`.slice(0, 100),
        claimedAt: now(),
        teamId: String(p.teamId),
        teamName: String(p.teamName),
        ...(p.projectId ? { projectId: String(p.projectId), projectName: String(p.projectName ?? '') } : {}),
        sync: p.sync === true,
        ...fields(s),
      });
      addLink(t, s);
      return null;
    },
    importIssues: async (p) => {
      const items = p.issues as { issue: Snap; description: string; parentIssueId?: string; teamId: string; teamName: string; projectId?: string; projectName?: string; comments: Comment[] }[];
      const project = p.project as { id: string; runnerId?: string } | null;
      const projectId = project && (!project.runnerId || project.runnerId === deps.runnerId()) && deps.projectExists(project.id) ? project.id : 'unfiled';
      const { columns } = await deps.board();
      const made = new Map<string, string>();
      const created: string[] = [];
      const skipped: string[] = [];
      for (const item of items) {
        const s = item.issue;
        if (made.has(s.issueId) || (await owner(s.issueId))) {
          skipped.push(s.identifier);
          continue;
        }
        const fit = fitTitle(s.title);
        const [details, ...more] = pieces([...(fit.cut ? [s.title] : []), item.description.trim()].filter(Boolean).join('\n\n'));
        const parentId = item.parentIssueId ? (made.get(item.parentIssueId) ?? (await owner(item.parentIssueId))?.taskId) : undefined;
        const parent = parentId ? deps.store.get(parentId) : undefined;
        const place = placeOf(s.statusType, columns);
        const t = deps.store.create({
          projectId,
          title: fit.title,
          state: place.state,
          list: place.list,
          details: details ?? null,
          priority: fromLinearPriority(s.priority),
          due: cleanDue(s.dueDate),
          links: [{ title: `${s.identifier} in Linear`, url: s.url }],
          ...(parent && parent.projectId === projectId && !parent.parentId ? { parentId: parent.id } : {}),
          by: 'agent',
        });
        made.set(s.issueId, t.id);
        for (const part of more) if (part.trim()) edit(t.id, { comment: part });
        const { ids } = addComments(t.id, [], item.comments);
        await deps.save(
          t.id,
          {
            state: 'linked',
            requestId: `import-${s.issueId}`.slice(0, 100),
            claimedAt: now(),
            teamId: item.teamId,
            teamName: item.teamName,
            ...(item.projectId ? { projectId: item.projectId, projectName: item.projectName ?? '' } : {}),
            sync: p.sync === true,
            ...fields(s),
          },
          ids,
        );
        created.push(s.identifier);
      }
      return { created, skipped };
    },
    // Only what changed in Linear since the last sync changes here, and only
    // with sync on, so an edit made here stays until Linear changes that field.
    apply: async (p) => {
      const id = String(p.id);
      const x = await extrasOf(id);
      const was = x?.linear;
      const s = p.issue as Snap;
      const t = deps.store.get(id);
      if (!t || !was || was.state !== 'linked' || was.issueId !== s.issueId) return { changed: [] };
      const fresh = !was.issueUpdatedAt || s.updatedAt > was.issueUpdatedAt;
      const changed: string[] = [];
      const e: TaskEdit = {};
      if (fresh && was.sync && was.last) {
        if (s.title !== was.last.title && s.title.trim()) {
          e.title = fitTitle(s.title).title;
          changed.push('title');
        }
        if (s.priority !== was.last.priority) {
          e.priority = fromLinearPriority(s.priority);
          changed.push('priority');
        }
        const due = cleanDue(s.dueDate);
        if (due !== was.last.dueDate) {
          const time = dueParts(t.due).dueTime;
          e.due = due && time ? `${due}T${time}` : due;
          changed.push('due date');
        }
        if (s.statusType !== was.last.statusType) {
          Object.assign(e, placeOf(s.statusType, (await deps.board()).columns, t));
          changed.push('status');
        }
      }
      if (changed.length) edit(id, e);
      const { missing: _m, ...base } = was;
      const got = was.sync && p.comments ? addComments(id, x.linearComments ?? [], p.comments as Comment[]) : undefined;
      await deps.save(id, fresh ? { ...base, ...fields(s) } : { ...base, syncedAt: now() }, got?.ids);
      if (got?.added) changed.push(`${got.added} comment${got.added === 1 ? '' : 's'}`);
      return { changed };
    },
    missing: async (p) => {
      const l = (await extrasOf(String(p.id)))?.linear;
      if (!l || l.issueId !== p.issueId || l.missing) return null;
      await deps.save(String(p.id), { ...l, missing: true, sync: false, syncedAt: now() });
      return null;
    },
    setSync: async (p) => {
      const l = (await extrasOf(String(p.id)))?.linear;
      if (!l || l.state !== 'linked' || l.sync === p.sync) return null;
      const { missing, ...rest } = l;
      await deps.save(String(p.id), { ...rest, sync: p.sync === true, ...(missing && p.sync !== true ? { missing } : {}) });
      return null;
    },
    unlink: async (p) => {
      const t = task(p.id);
      const l = (await extrasOf(t.id))?.linear;
      if (!l) return null;
      if (l.state === 'creating' && now() - l.claimedAt < STALE_CLAIM_MS && !l.waitingUrl) throw new Error('Wait for the send to finish first');
      await deps.save(t.id, null);
      if (t.links?.some((x) => x.url === l.url)) edit(t.id, { links: t.links.filter((x) => x.url !== l.url) });
      return null;
    },
    synced: async () =>
      (await deps.extras()).flatMap(({ taskId, linear: l }) =>
        l?.state === 'linked' && l.sync && l.issueId && deps.store.get(taskId) ? [{ id: taskId, issueId: l.issueId, identifier: l.identifier ?? '', teamId: l.teamId, ...(l.issueUpdatedAt ? { issueUpdatedAt: l.issueUpdatedAt } : {}) }] : [],
      ),
    linkedIssues: async (p) => {
      const wanted = new Set(p.issueIds as string[]);
      return (await deps.extras()).flatMap((x) => {
        const t = x.linear?.issueId && wanted.has(x.linear.issueId) ? deps.store.get(x.taskId) : undefined;
        return t ? [{ issueId: x.linear!.issueId!, taskId: t.id, title: t.title }] : [];
      });
    },
    // This runner is the only one with these tasks, so when it last looked is a file of its own.
    // `at` is the last try, `done` the last that worked: changes are asked for
    // since `done`, so a sweep that failed leaves nothing out of the next one.
    claimSweep: async (p) => {
      const { at: last, done } = sweepTimes();
      const every = SYNC_MS[(await deps.syncEvery().catch(() => undefined)) ?? '1h'] ?? SYNC_MS['1h']!;
      if (last !== undefined && now() - last < (p.force === true ? 60_000 : every)) return null;
      const at = now();
      fs.writeFileSync(sweepFile, JSON.stringify({ at, ...(done === undefined ? {} : { done }) }), { mode: 0o600 });
      return { since: done ?? null, at };
    },
    sweepDone: async (p) => {
      if (typeof p.at === 'number') fs.writeFileSync(sweepFile, JSON.stringify({ at: sweepTimes().at ?? p.at, done: p.at }), { mode: 0o600 });
      return null;
    },
  };

  return {
    tasks: async (op, args = {}) => {
      if (op === 'get') {
        const t = deps.store.get(String(args.id));
        return t ? asNative(t, await extrasOf(t.id)) : null;
      }
      if (op === 'list') return { items: deps.store.list({ all: true }).map((t) => asNative(t)), next: null };
      throw new Error('Unknown Tasks operation');
    },
    linear: async (op, args = {}) => {
      const run = ops[op];
      if (!run) throw new Error('Unknown Linear operation');
      return run(args);
    },
  };
}
