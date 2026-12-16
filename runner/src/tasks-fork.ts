// fork: tasks. The runner's side of one Tasks (prds/tasks-merge.md): the
// board's columns and each task's extras, kept in this copy's Convex
// (convex/taskExtras.ts). Mike's project task RPCs are untouched; these have
// their own names so his releases never collide with them.
import fs from 'node:fs';
import path from 'node:path';
import type { ProjectTask, ProjectTaskStore } from './project-tasks-store.ts';
import type { DueTask } from './task-reminders.ts';
import { planCopy, reportOf, runCopy, type OldActivity, type OldPrefs, type OldTasks } from './tasks-copy.ts';
import { asNative, dueParts, fitTitle, mergedLinear, type Board, type TaskExtras } from './tasks-fork-linear.ts';
import { imageBytes, imageFile, type NativeTask, type TaskSource } from './tasks.ts';

const TASK_EXTRAS_API = 160;

type Deps = {
  home: string;
  store: ProjectTaskStore;
  projectExists: (id: string) => boolean;
  source: () => TaskSource | undefined;
  runnerId: () => string | undefined;
  enabled: () => boolean;
  changed: () => void;
};

function ready(deps: Deps): TaskSource {
  if (!deps.enabled()) throw new Error('Turn on One Tasks in Settings > Experiments.');
  const source = deps.source();
  if (!source) throw new Error('Tasks needs a connection to your Threadbear backend.');
  if (source.apiVersion !== undefined && source.apiVersion < TASK_EXTRAS_API) throw new Error('Update the Threadbear backend to use the Tasks board.');
  return source;
}

const VIEWS = ['list', 'board'];
const STATES = ['todo', 'doing', 'waiting', 'done', 'dropped'];

// Only the fields the backend takes, so a UI can't slip credentials or
// anything else through.
function columns(v: unknown): Record<string, unknown>[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v)) throw new Error('columns must be a list.');
  return v.map((c: Record<string, unknown>) => {
    if (!c || typeof c.id !== 'string' || typeof c.name !== 'string' || !STATES.includes(c.state as string)) throw new Error('Each column needs an id, a name and a state.');
    if (c.list !== undefined && c.list !== null && typeof c.list !== 'string') throw new Error('A column list is text.');
    return { id: c.id, name: c.name, state: c.state, ...(typeof c.list === 'string' && c.list ? { list: c.list } : {}), ...(c.archived === true ? { archived: true } : {}) };
  });
}

// One Tasks on this runner: its RPCs, and what the reminders and Linear need
// to work on Mike's tasks as they do on the old ones.
export class TasksFork {
  private deps: Deps;
  private copied: boolean;
  private file: string;
  constructor(deps: Deps) {
    this.deps = deps;
    this.file = path.join(deps.home, 'tasks-fork.json');
    this.copied = fs.existsSync(this.file);
  }
  // The old Tasks were copied in, so this is the one Tasks: the old page,
  // its reminders and its agent tools stand down. Kept in a file, so it's
  // known from the start and while the backend can't be reached.
  isPrimary(): boolean {
    return this.copied && this.deps.enabled();
  }
  // The board or a task's extras changed on the website or another Mac.
  private watched?: { key: string; connection?: object; stop: () => void };
  private watch(s: TaskSource): void {
    if (!s.subscribe || (this.watched?.key === s.key && this.watched.connection === s.connection)) return;
    this.stop();
    const auth = { key: s.key };
    const changed = () => this.deps.changed();
    const stops = [s.subscribe('taskExtras:board', { auth }, changed, changed), s.subscribe('taskExtras:list', { auth, runnerId: this.runnerId() }, changed, changed)];
    this.watched = { key: s.key, connection: s.connection, stop: () => stops.forEach((stop) => stop()) };
  }
  stop(): void {
    this.watched?.stop();
    this.watched = undefined;
  }
  private setCopied(on: boolean): void {
    if (on === this.copied) return;
    this.copied = on;
    if (on) fs.writeFileSync(this.file, JSON.stringify({ copied: true }), { mode: 0o600 });
    else fs.rmSync(this.file, { force: true });
  }
  private source(): TaskSource {
    return ready(this.deps);
  }
  private runnerId(): string {
    const id = this.deps.runnerId();
    if (!id) throw new Error('This runner is not connected to your Threadbear backend.');
    return id;
  }
  async board(): Promise<Board> {
    const s = this.source();
    const board = (await s.post('query', 'taskExtras:board', { auth: { key: s.key } })) as Board;
    this.setCopied(board.copied === true);
    this.watch(s);
    return board;
  }
  async extras(): Promise<TaskExtras[]> {
    const s = this.source();
    return (await s.post('query', 'taskExtras:list', { auth: { key: s.key }, runnerId: this.runnerId() })) as TaskExtras[];
  }
  private async write(name: string, args: Record<string, unknown>, runner = true): Promise<void> {
    const s = this.source();
    await s.post('mutation', `taskExtras:${name}`, { auth: { key: s.key }, ...(runner ? { runnerId: this.runnerId() } : {}), ...args });
    this.deps.changed();
  }
  // Reminder and Linear settings stay where they've always been.
  private async preferences(): Promise<OldPrefs & { linear?: { syncEvery?: string }; reminders?: unknown }> {
    const s = this.source();
    return (await s.post('query', 'tasks:preferences', { auth: { key: s.key } })) as OldPrefs;
  }
  private task(id: unknown): string {
    if (typeof id !== 'string' || !this.deps.store.get(id)) throw new Error('That task no longer exists.');
    return id;
  }

  // What TaskReminders asks for (task-reminders.ts), answered from Mike's tasks.
  readonly reminderCall = async (op: string, args: Record<string, unknown> = {}): Promise<unknown> => {
    if (op === 'preferences') return this.preferences();
    if (op === 'claimReminder') {
      const s = this.source();
      return s.post('mutation', 'taskExtras:claimReminder', { auth: { key: s.key }, runnerId: this.runnerId(), taskId: args.id, due: args.key });
    }
    if (op !== 'list') throw new Error('Unknown Tasks operation');
    const extras = new Map((await this.extras()).map((x) => [x.taskId, x]));
    const items = this.deps.store.list().flatMap((t): DueTask[] => {
      const due = dueParts(t.due);
      const open = t.state !== 'done' && t.state !== 'dropped';
      const remindedFor = extras.get(t.id)?.remindedFor;
      return open && due.dueDate && due.dueTime ? [{ id: t.id, title: t.title, status: 'todo', ...due, ...(remindedFor ? { remindedFor } : {}) } as DueTask] : [];
    });
    return { items, next: null };
  };

  linear() {
    return mergedLinear({
      home: this.deps.home,
      store: this.deps.store,
      projectExists: this.deps.projectExists,
      runnerId: () => this.runnerId(),
      extras: () => this.extras(),
      board: () => this.board(),
      save: (taskId, linear, comments) => this.write('setLinear', { taskId, linear, ...(comments ? { comments } : {}) }),
      syncEvery: async () => (await this.preferences()).linear?.syncEvery,
    });
  }

  // The old Tasks' calls that other parts of the apps still make (Scheduled's
  // due tasks, Highlights' project tasks, a project's count), answered from
  // project tasks once this is the one Tasks. Same shapes as tasks.ts gives.
  oldShape(): Record<string, (p: Record<string, unknown>) => unknown> {
    const { store } = this.deps;
    const memberships = (t: ProjectTask) => t.projectIds ?? (t.projectId === 'unfiled' ? [] : [t.projectId]);
    const rows = () => store.list().map((t) => ({ ...asNative(t), project: memberships(t)[0] ? { runnerId: this.runnerId(), id: memberships(t)[0]! } : null }));
    return {
      'tasks.list': () => ({ items: rows(), next: null }),
      'tasks.projectCount': (p) => {
        const id = typeof p.project === 'string' ? p.project : (p.project as { id?: string } | undefined)?.id;
        return { count: store.list().filter((t) => id && memberships(t).includes(id)).length, more: false };
      },
      'tasks.create': (p) => {
        const id = (p.project as { id?: string } | null | undefined)?.id;
        const title = String(p.title ?? '').trim();
        const fit = fitTitle(title);
        const due = typeof p.dueDate === 'string' ? (typeof p.dueTime === 'string' ? `${p.dueDate}T${p.dueTime}` : p.dueDate) : null;
        const priority = p.priority === 'normal' ? 'medium' : ((p.priority as ProjectTask['priority']) ?? null);
        const details = [...(fit.cut ? [title] : []), ...(typeof p.notes === 'string' && p.notes.trim() ? [p.notes] : [])].join('\n\n');
        return asNative(store.create({ projectId: id && this.deps.projectExists(id) ? id : 'unfiled', title: fit.title, state: 'todo', list: null, due, priority, details: details || null, by: 'you' }));
      },
    };
  }

  private async old(): Promise<OldTasks> {
    const s = this.source();
    const ask = (name: string, args: Record<string, unknown> = {}) => s.post('query', `tasks:${name}`, { auth: { key: s.key }, ...args });
    const tasks: NativeTask[] = [];
    let after: string | undefined;
    for (;;) {
      const page = (await ask('list', { limit: 250, ...(after ? { after } : {}) })) as { items: NativeTask[]; next: string | null };
      tasks.push(...page.items);
      if (!page.next) break;
      after = page.next;
    }
    const activity = new Map<string, OldActivity[]>();
    for (let i = 0; i < tasks.length; i += 8) {
      await Promise.all(tasks.slice(i, i + 8).map(async (t) => activity.set(t.id, ((await ask('activity', { id: t.id })) as { items: OldActivity[] }).items)));
    }
    // Photos come with their storage URL, which changes; only the file matters.
    return { tasks, activity, prefs: await this.preferences(), projects: (await ask('projects')) as OldTasks['projects'] };
  }
  private copying = false;
  async copy(dryRun: boolean) {
    if (!this.deps.store.workspace()) throw new Error('Turn on Tasks workspace in Settings > Experiments first.');
    if (this.copying) throw new Error('A copy is already running.');
    this.copying = true;
    try {
      const plan = planCopy(await this.old(), { runnerId: this.runnerId(), projectExists: this.deps.projectExists, board: await this.board() });
      const report = reportOf(plan, this.deps.store);
      if (dryRun) return { dryRun: true, ...report };
      const result = await runCopy(plan, {
        store: this.deps.store,
        extras: () => this.extras(),
        setBoard: (board) => this.write('setBoard', board, false),
        saveExtras: (rows) => this.write('importExtras', { rows }),
        setCopied: async () => {
          await this.write('setCopied', { copied: true }, false);
          this.setCopied(true);
        },
      });
      return { dryRun: false, ...report, ...result };
    } finally {
      this.copying = false;
    }
  }

  methods(): Record<string, (p: Record<string, unknown>) => unknown> {
    return {
      'tasks.board': () => this.board(),
      'tasks.setBoard': async (p) => {
        const cols = columns(p.columns);
        if (p.order !== undefined && !(Array.isArray(p.order) && p.order.every((x) => typeof x === 'string'))) throw new Error('order must be a list of column ids.');
        if (p.defaultView !== undefined && !VIEWS.includes(p.defaultView as string)) throw new Error('defaultView is list or board.');
        await this.write('setBoard', { ...(cols ? { columns: cols } : {}), ...(p.order ? { order: p.order } : {}), ...(p.defaultView ? { defaultView: p.defaultView } : {}) }, false);
        return { ok: true };
      },
      'tasks.extras': () => this.extras(),
      'tasks.favorite': async (p) => {
        if (typeof p.taskId !== 'string' || typeof p.favorite !== 'boolean') throw new Error('Give a taskId and favorite.');
        await this.write('setFavorite', { taskId: p.taskId, favorite: p.favorite });
        return { ok: true };
      },
      // A photo from this Mac (path) or pasted (base64), checked before it goes up.
      'tasks.photoAdd': async (p) => {
        const s = this.source();
        const taskId = this.task(p.taskId);
        const image = p.base64 !== undefined ? imageBytes(p.base64) : imageFile(p.path);
        if (!s.upload) throw new Error('Photo uploads are unavailable on this runner.');
        const url = (await s.post('mutation', 'taskExtras:uploadUrl', { auth: { key: s.key } })) as string;
        const storageId = await s.upload(url, image.bytes, image.mediaType);
        const title = typeof p.path === 'string' ? path.basename(p.path) : typeof p.name === 'string' ? p.name : undefined;
        await this.write('addImage', { taskId, storageId, ...(title ? { title: title.slice(0, 300) } : {}) });
        return { ok: true };
      },
      'tasks.photoRemove': async (p) => {
        if (typeof p.taskId !== 'string' || typeof p.storageId !== 'string') throw new Error('Choose a photo.');
        await this.write('removeImage', { taskId: p.taskId, storageId: p.storageId });
        return { ok: true };
      },
      // Reminder settings, and where Linear sends start (the old Tasks' own row).
      'tasks.settings': async () => {
        const { reminders, linear } = await this.preferences();
        return { runnerId: this.runnerId(), ...(reminders ? { reminders } : {}), ...(linear ? { linear } : {}) };
      },
      'tasks.setSettings': async (p) => {
        const s = this.source();
        await s.post('mutation', 'tasks:setPreferences', { auth: { key: s.key }, ...(p.reminders !== undefined ? { reminders: p.reminders } : {}), ...(p.linear !== undefined ? { linear: p.linear } : {}) });
        this.deps.changed();
        return { ok: true };
      },
      // The one-time copy. Without run: true it only says what it would do.
      'tasks.copy': (p) => this.copy(p.run !== true),
    };
  }
}
