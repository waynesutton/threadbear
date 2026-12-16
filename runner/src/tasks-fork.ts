// fork: tasks. The runner's side of one Tasks (prds/tasks-merge.md): the
// board's columns and each task's extras, kept in this copy's Convex
// (convex/taskExtras.ts). Mike's project task RPCs are untouched; these have
// their own names so his releases never collide with them.
import type { TaskSource } from './tasks.ts';

const TASK_EXTRAS_API = 159;

type Deps = {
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

export function taskForkMethods(deps: Deps): Record<string, (p: Record<string, unknown>) => unknown> {
  const runner = () => {
    const id = deps.runnerId();
    if (!id) throw new Error('This runner is not connected to your Threadbear backend.');
    return id;
  };
  return {
    'tasks.board': () => {
      const s = ready(deps);
      return s.post('query', 'taskExtras:board', { auth: { key: s.key } });
    },
    'tasks.setBoard': async (p) => {
      const s = ready(deps);
      const cols = columns(p.columns);
      const order = p.order === undefined ? undefined : Array.isArray(p.order) && p.order.every((x) => typeof x === 'string') ? p.order : (() => { throw new Error('order must be a list of column ids.'); })();
      if (p.defaultView !== undefined && !VIEWS.includes(p.defaultView as string)) throw new Error('defaultView is list or board.');
      await s.post('mutation', 'taskExtras:setBoard', { auth: { key: s.key }, ...(cols ? { columns: cols } : {}), ...(order ? { order } : {}), ...(p.defaultView ? { defaultView: p.defaultView } : {}) });
      deps.changed();
      return { ok: true };
    },
    'tasks.extras': () => {
      const s = ready(deps);
      return s.post('query', 'taskExtras:list', { auth: { key: s.key }, runnerId: runner() });
    },
    'tasks.favorite': async (p) => {
      const s = ready(deps);
      if (typeof p.taskId !== 'string' || typeof p.favorite !== 'boolean') throw new Error('Give a taskId and favorite.');
      await s.post('mutation', 'taskExtras:setFavorite', { auth: { key: s.key }, runnerId: runner(), taskId: p.taskId, favorite: p.favorite });
      deps.changed();
      return { ok: true };
    },
  };
}
