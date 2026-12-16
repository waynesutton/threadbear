// fork: tasks. The combined Tasks website page on Mike's projectTasks,
// taskExtras and tasksWeb (prds/tasks-merge.md). Works while the Mac sleeps:
// edits write to Convex with rev checks and the runner picks them up when it
// wakes.
import { useMemo, useRef, useState } from 'react';
import { useConvex, useMutation, useQuery } from 'convex/react';
import type { FunctionReturnType } from 'convex/server';
import type { Id } from '../../../convex/_generated/dataModel';
import { api } from '../../../convex/_generated/api';
import { useLiveQuery } from '../live';
import { useInbox } from '../inbox';
import { errorText } from '../command';
import { Pop } from '../menu';
import { go, threadPath } from '../route';
import { cleanTitle, isClosed, statusOf, TASK_TITLE_MAX, threadLive } from '../project-tasks';
import * as Icon from '../icons';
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
  MAX_COLUMN_NAME,
  moveColumn,
  orderAt,
  orderedColumns,
  placeIn,
  renameColumn,
  splitDue,
  taskLabels,
  TASKS_WEB_API,
  type BoardColumn,
  type BoardState,
  type Priority,
  type TaskExtrasItem,
  type ViewMode,
  type WorkspaceTask,
} from './model';

type RunnerCtx = { token: string; runnerId: string };
type Projects = Map<string, string>;
type HistoryPage = FunctionReturnType<typeof api.phone.taskActivity>;

const STATE_CHOICES: { value: BoardState; label: string }[] = [
  { value: 'todo', label: 'To do' },
  { value: 'doing', label: 'In progress' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'done', label: 'Done' },
  { value: 'dropped', label: 'Dropped' },
];

const PRIORITY_CHOICES: { value: '' | Priority; label: string }[] = [
  { value: '', label: 'No priority' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

/** Whether this account supports the combined Tasks page and has copied over. */
export function useTasksMerged(token: string): { supported: boolean; copied: boolean; hasWorkspace: boolean } {
  const me = useQuery(api.phone.me, { token });
  const runners = useLiveQuery(api.phone.runners, { token });
  const supported = (me?.apiVersion ?? 0) >= TASKS_WEB_API;
  const hasWorkspace = !!runners?.some((r) => r.taskWorkspace);
  const board = useLiveQuery(api.taskExtras.board, supported ? { auth: { token } } : 'skip');
  return { supported, copied: !!board?.copied, hasWorkspace };
}

export function MergedTasksPage({ token, initialFilter = '' }: { token: string; initialFilter?: string }) {
  const enabled = useLiveQuery(api.phone.runners, { token })?.filter((r) => r.taskWorkspace);
  const [chosen, choose] = useState('');
  if (!enabled) return <div className="muted pad">Loading…</div>;
  const runner = enabled.find((r) => r.runnerId === chosen) ?? enabled.find((r) => r.main) ?? enabled[0];
  if (!runner) return <div className="muted pad">Turn on Tasks in Settings &gt; Experiments on your Mac to use this page.</div>;
  return (
    <main className="workspace tasks-fork">
      {enabled.length > 1 ? (
        <select title="Whose tasks to show" aria-label="Runner" value={runner.runnerId} onChange={(e) => choose(e.target.value)}>
          {enabled.map((r) => (
            <option key={r.runnerId} value={r.runnerId}>
              {r.name}
            </option>
          ))}
        </select>
      ) : null}
      <RunnerBoard key={runner.runnerId} token={token} runnerId={runner.runnerId} initialFilter={initialFilter} />
    </main>
  );
}

type TaskPatch = {
  title?: string;
  details?: string | null;
  state?: BoardState;
  list?: string | null;
  due?: string | null;
  priority?: Priority | null;
  order?: number;
};

function RunnerBoard({ token, runnerId, initialFilter }: RunnerCtx & { initialFilter: string }) {
  const live = useLiveQuery(api.phone.allTasks, { token, runnerId }) as WorkspaceTask[] | undefined;
  const projects = useLiveQuery(api.phone.projects, { token });
  const extrasRows = useLiveQuery(api.taskExtras.list, { auth: { token }, runnerId });
  const board = useLiveQuery(api.taskExtras.board, { auth: { token } });
  const threads = (useInbox() ?? []).filter((t) => t.runnerId === runnerId);

  const updateTask = useMutation(api.tasksWeb.update);
  const createTask = useMutation(api.phone.createTask);
  const setFavorite = useMutation(api.taskExtras.setFavorite);
  const setBoard = useMutation(api.taskExtras.setBoard);

  const [selected, select] = useState<string>();
  const [view, setView] = useState<ViewMode | null>(null);
  const [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState('');
  const [problem, setProblem] = useState('');
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState('');
  const [newColState, setNewColState] = useState<BoardState>('todo');
  const [colBusy, setColBusy] = useState(false);
  const [renamingCol, setRenamingCol] = useState<{ id: string; name: string } | null>(null);
  const [drag, setDrag] = useState<{ kind: 'task' | 'col'; id: string } | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [optimisticFav, setOptimisticFav] = useState<Record<string, boolean>>({});
  const [busyTasks, setBusyTasks] = useState<Record<string, boolean>>({});
  const [quickTitle, setQuickTitle] = useState('');
  const [quickProject, setQuickProject] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const activeView: ViewMode = view ?? board?.defaultView ?? 'board';

  const extrasMap = useMemo(() => {
    const m = new Map<string, TaskExtrasItem>();
    for (const row of extrasRows ?? []) m.set(row.taskId, row);
    for (const [taskId, fav] of Object.entries(optimisticFav)) {
      const prev = m.get(taskId);
      m.set(taskId, { ...(prev ?? { taskId }), favorite: fav });
    }
    return m;
  }, [extrasRows, optimisticFav]);

  const threadById = useMemo(() => new Map(threads.map((t) => [t.threadId, t])), [threads]);

  if (!live || !projects || !board) return <div className="muted pad">Loading…</div>;

  const projectNames: Projects = new Map(projects.filter((p) => p.runnerId === runnerId).map((p) => [p.id, p.title]));
  const tags = [...new Set(live.flatMap((t) => t.tags ?? []))].sort();
  const columns = board.columns.length ? board.columns : DEFAULT_COLUMNS;
  const cols = orderedColumns(columns, board.order);
  const colOrder = cols.map((c) => c.id);
  const shown = filterTasks(live, extrasMap, { query: search, filter, favoritesOnly: activeView === 'favorites', projects: projectNames });
  const groups = groupByColumns(shown, columns, board.order);
  const selectedTask = live.find((t) => t.id === selected);
  const openCount = shown.filter((t) => !isClosed(t.state)).length;

  const liveStatus = (t: WorkspaceTask) =>
    statusOf(t, (id) => {
      const r = threadById.get(id);
      return r ? threadLive(r) : undefined;
    });

  const needsYouTasks = shown.filter((t) => !isClosed(t.state) && liveStatus(t) === 'needsYou');

  const patchTask = async (t: WorkspaceTask, patch: TaskPatch): Promise<boolean> => {
    setProblem('');
    setBusyTasks((b) => ({ ...b, [t.id]: true }));
    try {
      const res = await updateTask({ token, runnerId, taskId: t.id, rev: t.rev, ...patch });
      if (res === null) {
        setProblem(`#${t.number} changed elsewhere, showing the newer one.`);
        return false;
      }
      return true;
    } catch (error) {
      setProblem(`Could not update #${t.number}: ${errorText(error)}`);
      return false;
    } finally {
      setBusyTasks((b) => {
        const next = { ...b };
        delete next[t.id];
        return next;
      });
    }
  };

  const toggleDone = async (t: WorkspaceTask) => {
    if (busyTasks[t.id]) return;
    const nextState: BoardState = isClosed(t.state) ? 'todo' : 'done';
    await patchTask(t, { state: nextState, list: null });
  };

  const toggleFav = async (t: WorkspaceTask) => {
    const next = !extrasMap.get(t.id)?.favorite;
    setProblem('');
    setOptimisticFav((m) => ({ ...m, [t.id]: next }));
    try {
      await setFavorite({ auth: { token }, runnerId, taskId: t.id, favorite: next });
    } catch (error) {
      setProblem(`Could not update favorite: ${errorText(error)}`);
    } finally {
      setOptimisticFav((m) => {
        const copy = { ...m };
        delete copy[t.id];
        return copy;
      });
    }
  };

  const moveTaskToColumn = async (t: WorkspaceTask, col: BoardColumn, beforeId?: string) => {
    const peers = (groups.find((g) => g.column.id === col.id)?.tasks ?? []).filter((p) => p.id !== t.id);
    const nextOrder = orderAt(peers, beforeId);
    const { state, list } = placeIn(col);
    await patchTask(t, { state, list, order: nextOrder });
  };

  const saveQuickAdd = async () => {
    const title = cleanTitle(quickTitle);
    if (!title || quickBusy) return;
    setQuickBusy(true);
    setProblem('');
    const projectIds = quickProject ? [quickProject] : filter && filter !== 'unfiled' && !filter.startsWith('tag:') ? [filter] : [];
    try {
      const made = await createTask({ token, runnerId, projectId: projectIds[0] ?? 'unfiled', projectIds, title });
      setQuickTitle('');
      select(made.id);
    } catch (error) {
      setProblem(`Could not add task: ${errorText(error)}`);
    } finally {
      setQuickBusy(false);
    }
  };

  const saveDefaultView = async (next: 'list' | 'board') => {
    setView(next);
    if (board.defaultView === next) return;
    try {
      await setBoard({ auth: { token }, defaultView: next });
    } catch (error) {
      setProblem(errorText(error));
    }
  };

  const saveNewColumn = async () => {
    if (colBusy) return;
    const res = addColumn(columns, colOrder, newColName, newColState);
    if ('error' in res) {
      setProblem(res.error);
      return;
    }
    setColBusy(true);
    setProblem('');
    try {
      await setBoard({ auth: { token }, columns: res.columns, order: res.order });
      setNewColName('');
      setAddingCol(false);
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setColBusy(false);
    }
  };

  const saveRenameColumn = async (id: string, name: string) => {
    if (colBusy) return;
    const res = renameColumn(columns, id, name);
    if ('error' in res) {
      setProblem(res.error);
      return;
    }
    setColBusy(true);
    setProblem('');
    try {
      await setBoard({ auth: { token }, columns: res.columns });
      setRenamingCol(null);
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setColBusy(false);
    }
  };

  const saveMoveColumn = async (fromId: string, toId: string) => {
    if (fromId === toId || colBusy) return;
    const nextOrder = moveColumn(colOrder, fromId, toId);
    setColBusy(true);
    setProblem('');
    try {
      await setBoard({ auth: { token }, order: nextOrder });
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setColBusy(false);
    }
  };

  const handleDeleteColumn = async (col: BoardColumn) => {
    if (col.id === BOARD_HOME || colBusy) return;
    const res = archiveColumn(columns, colOrder, col.id);
    if ('error' in res) {
      setProblem(res.error);
      return;
    }
    const targetCol = columns.find((c) => c.id === res.targetId);
    if (!targetCol) return;
    setColBusy(true);
    setProblem('');
    try {
      const inCol = live.filter((t) => columnOf(t, cols) === col.id);
      const dest = placeIn(targetCol);
      for (const t of inCol) {
        await updateTask({ token, runnerId, taskId: t.id, rev: t.rev, state: dest.state, list: dest.list });
      }
      await setBoard({ auth: { token }, columns: res.columns, order: res.order });
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setColBusy(false);
    }
  };

  return (
    <div className={`workspace-panes tasks-fork-panes${selectedTask ? ' has-detail' : ''}`}>
      <section className="workspace-list tasks-fork-main">
        <header className="tasks-fork-head">
          <h1>Tasks</h1>
          <span className="muted">{openCount} open</span>
          <div className="tasks-fork-views" role="group" aria-label="Task view">
            <button title="Show tasks in columns" aria-pressed={activeView === 'board'} disabled={colBusy} onClick={() => void saveDefaultView('board')}>
              <Icon.Boards /> Board
            </button>
            <button title="Show tasks as a list" aria-pressed={activeView === 'list'} disabled={colBusy} onClick={() => void saveDefaultView('list')}>
              <Icon.Checklist /> List
            </button>
            <button title="Show starred tasks" aria-pressed={activeView === 'favorites'} onClick={() => setView('favorites')}>
              <Icon.Star /> Favorites
            </button>
          </div>
          <select title="Filter by project or tag" aria-label="Filter tasks" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">All tasks</option>
            <option value="unfiled">No project</option>
            <optgroup label="Projects">
              {[...projectNames].map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </optgroup>
            <optgroup label="Tags">
              {tags.map((tag) => (
                <option key={tag} value={`tag:${tag}`}>
                  {tag}
                </option>
              ))}
            </optgroup>
          </select>
          <input
            type="search"
            title="Search by title, number, details, project, tag or Linear id"
            aria-label="Search tasks"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks"
          />
          {activeView === 'board' ? (
            <button title="Add a column to the board" onClick={() => setAddingCol((v) => !v)}>
              <Icon.Plus /> Column
            </button>
          ) : null}
        </header>

        {problem ? (
          <div className="tasks-problem" role="alert">
            <span>{problem}</span>
            <button className="clear" title="Dismiss message" aria-label="Dismiss message" onClick={() => setProblem('')}>
              <Icon.Close />
            </button>
          </div>
        ) : null}

        {addingCol ? (
          <form
            className="tasks-fork-add-col"
            onSubmit={(e) => {
              e.preventDefault();
              void saveNewColumn();
            }}
          >
            <input
              type="text"
              value={newColName}
              maxLength={MAX_COLUMN_NAME}
              placeholder="Column name"
              aria-label="New column name"
              title="Name for the new column"
              disabled={colBusy}
              onChange={(e) => setNewColName(e.target.value)}
            />
            <select title="Underlying status for tasks in this column" aria-label="Column status" value={newColState} disabled={colBusy} onChange={(e) => setNewColState(e.target.value as BoardState)}>
              {STATE_CHOICES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
            <button className="save-task" disabled={!newColName.trim() || colBusy} title="Create column">
              {colBusy ? <span className="spinner" /> : 'Add column'}
            </button>
            <button type="button" title="Cancel adding column" onClick={() => setAddingCol(false)}>
              Cancel
            </button>
          </form>
        ) : null}

        <form
          className="capture-task tasks-fork-quick"
          onSubmit={(e) => {
            e.preventDefault();
            void saveQuickAdd();
          }}
        >
          <div>
            <Icon.Plus />
            <input
              title="Add a task to Building. Press Return to save."
              aria-label="Quick add task"
              placeholder="Add a task to Building…"
              disabled={quickBusy}
              value={quickTitle}
              maxLength={TASK_TITLE_MAX}
              onChange={(e) => setQuickTitle(e.target.value)}
            />
            {quickTitle ? (
              <select title="Project for the new task" aria-label="New task project" value={quickProject} disabled={quickBusy} onChange={(e) => setQuickProject(e.target.value)}>
                <option value="">No project</option>
                {[...projectNames].map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            ) : null}
            <button className="save-task" title="Add to Building" disabled={!cleanTitle(quickTitle) || quickBusy}>
              {quickBusy ? <span className="spinner" /> : 'Add'}
            </button>
          </div>
        </form>

        {needsYouTasks.length > 0 ? (
          <div className="tasks-fork-needs-you" aria-label="Tasks that need you">
            <span className="tasks-fork-strip-label">Needs you ({needsYouTasks.length})</span>
            <div className="tasks-fork-strip-items">
              {needsYouTasks.map((t) => (
                <button key={t.id} type="button" className="tasks-fork-pill" title={`Open #${t.number} ${t.title}`} onClick={() => select(t.id)}>
                  #{t.number} {t.title}
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {activeView === 'board' ? (
          <div className="tasks-fork-board">
            {groups.map(({ column, tasks: colTasks }, idx) => (
              <section
                key={column.id}
                className={`tasks-fork-col${dropTarget === `col:${column.id}` ? ' drop-over' : ''}`}
                onDragOver={(e) => {
                  if (!drag) return;
                  e.preventDefault();
                  setDropTarget(`col:${column.id}`);
                }}
                onDragLeave={() => setDropTarget((d) => (d === `col:${column.id}` ? null : d))}
                onDrop={(e) => {
                  e.preventDefault();
                  const d = drag;
                  setDrag(null);
                  setDropTarget(null);
                  if (!d) return;
                  if (d.kind === 'col') {
                    void saveMoveColumn(d.id, column.id);
                  } else {
                    const dragged = live.find((x) => x.id === d.id);
                    if (dragged) void moveTaskToColumn(dragged, column);
                  }
                }}
              >
                <header
                  className="tasks-fork-col-head"
                  draggable
                  onDragStart={() => setDrag({ kind: 'col', id: column.id })}
                  onDragEnd={() => {
                    setDrag(null);
                    setDropTarget(null);
                  }}
                >
                  {renamingCol?.id === column.id ? (
                    <form
                      className="tasks-fork-rename"
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveRenameColumn(column.id, renamingCol.name);
                      }}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={renamingCol.name}
                        maxLength={MAX_COLUMN_NAME}
                        aria-label="Rename column"
                        title="Press Return to save the column name"
                        onChange={(e) => setRenamingCol({ id: column.id, name: e.target.value })}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setRenamingCol(null);
                        }}
                      />
                      <button type="submit" className="save-task" title="Save column name" disabled={colBusy}>
                        Save
                      </button>
                    </form>
                  ) : (
                    <>
                      <span className="tasks-fork-col-name">{column.name}</span>
                      <span className="count">{colTasks.length}</span>
                      <Pop title={`Column options for ${column.name}`} icon={<Icon.More />}>
                        {(close) => (
                          <>
                            <button
                              title="Rename this column"
                              onClick={() => {
                                setRenamingCol({ id: column.id, name: column.name });
                                close();
                              }}
                            >
                              <Icon.Pencil /> Rename
                            </button>
                            {idx > 0 ? (
                              <button
                                title="Move column left"
                                disabled={colBusy}
                                onClick={() => {
                                  void saveMoveColumn(column.id, cols[idx - 1]!.id);
                                  close();
                                }}
                              >
                                <Icon.Back /> Move left
                              </button>
                            ) : null}
                            {idx < cols.length - 1 ? (
                              <button
                                title="Move column right"
                                disabled={colBusy}
                                onClick={() => {
                                  void saveMoveColumn(column.id, cols[idx + 1]!.id);
                                  close();
                                }}
                              >
                                <Icon.TurnDownRight /> Move right
                              </button>
                            ) : null}
                            {column.id !== BOARD_HOME ? (
                              <button
                                title="Delete this column and move its tasks"
                                disabled={colBusy}
                                onClick={() => {
                                  void handleDeleteColumn(column);
                                  close();
                                }}
                              >
                                <Icon.Close /> Delete column
                              </button>
                            ) : null}
                          </>
                        )}
                      </Pop>
                    </>
                  )}
                </header>

                <div className="tasks-fork-cards">
                  {colTasks.map((t) => {
                    const ex = extrasMap.get(t.id);
                    const status = liveStatus(t);
                    const overdue = isOverdue(t.due, t.state);
                    const done = isClosed(t.state);
                    return (
                      <article
                        key={t.id}
                        draggable
                        className={`tasks-fork-card${selected === t.id ? ' chosen' : ''}${done ? ' done' : ''}${dropTarget === `task:${t.id}` ? ' drop-before' : ''}`}
                        onDragStart={(e) => {
                          e.stopPropagation();
                          setDrag({ kind: 'task', id: t.id });
                        }}
                        onDragEnd={() => {
                          setDrag(null);
                          setDropTarget(null);
                        }}
                        onDragOver={(e) => {
                          if (drag?.kind !== 'task' || drag.id === t.id) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDropTarget(`task:${t.id}`);
                        }}
                        onDrop={(e) => {
                          if (drag?.kind !== 'task' || drag.id === t.id) return;
                          e.preventDefault();
                          e.stopPropagation();
                          const dragged = live.find((x) => x.id === drag.id);
                          setDrag(null);
                          setDropTarget(null);
                          if (dragged) void moveTaskToColumn(dragged, column, t.id);
                        }}
                      >
                        <div className="tasks-fork-card-top">
                          <button
                            type="button"
                            className="task-tick"
                            disabled={!!busyTasks[t.id]}
                            title={done ? `Reopen #${t.number}` : `Mark #${t.number} done`}
                            aria-label={done ? `Reopen ${t.title}` : `Mark ${t.title} done`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleDone(t);
                            }}
                          >
                            {done ? <Icon.CircleCheck /> : <Icon.Circle />}
                          </button>
                          <button type="button" className="tasks-fork-card-title" title={`Open #${t.number} ${t.title}`} onClick={() => select(t.id)}>
                            {t.title}
                          </button>
                          <button
                            type="button"
                            className={`tasks-fork-star${ex?.favorite ? ' on' : ''}`}
                            disabled={t.id in optimisticFav}
                            title={ex?.favorite ? 'Remove from favorites' : 'Add to favorites'}
                            aria-label={ex?.favorite ? 'Remove from favorites' : 'Add to favorites'}
                            onClick={(e) => {
                              e.stopPropagation();
                              void toggleFav(t);
                            }}
                          >
                            {ex?.favorite ? <Icon.Star /> : <Icon.StarOff />}
                          </button>
                        </div>
                        <div className="tasks-fork-card-meta">
                          <span className="muted">#{t.number}</span>
                          {status === 'needsYou' && !done ? <span className="tasks-fork-badge needs">Needs you</span> : null}
                          {status === 'doing' && !done && t.threadIds.some((id) => { const r = threadById.get(id); return r && threadLive(r) === 'running'; }) ? (
                            <span className="tasks-fork-badge running">Running</span>
                          ) : null}
                          {t.priority ? <span className={`tasks-fork-badge prio-${t.priority}`}>{t.priority}</span> : null}
                          {t.due ? <span className={`tasks-fork-badge${overdue ? ' overdue' : ''}`}>{formatDue(t.due)}</span> : null}
                          {ex?.linear?.identifier && ex.linear.url ? (
                            <a className="tasks-fork-badge linear" href={ex.linear.url} target="_blank" rel="noreferrer" title={`Open ${ex.linear.identifier} in Linear`} onClick={(e) => e.stopPropagation()}>
                              {ex.linear.identifier}
                            </a>
                          ) : null}
                          {ex?.images?.length ? <span className="tasks-fork-badge">{ex.images.length} photo{ex.images.length === 1 ? '' : 's'}</span> : null}
                        </div>
                        <div className="tasks-fork-card-sub muted">{taskLabels(t, projectNames)}</div>
                      </article>
                    );
                  })}
                  {colTasks.length === 0 ? <p className="muted tasks-fork-empty">No tasks</p> : null}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="tasks-fork-list">
            {shown.length === 0 ? (
              <p className="muted">{activeView === 'favorites' ? 'Star a task to see it here.' : live.length ? 'No matching tasks.' : 'Add a task above to get started.'}</p>
            ) : activeView === 'favorites' ? (
              <ul className="task-list">
                {shown.map((t) => (
                  <ListRow
                    key={t.id}
                    task={t}
                    extras={extrasMap.get(t.id)}
                    columns={cols}
                    projects={projectNames}
                    selected={selected === t.id}
                    busy={!!busyTasks[t.id]}
                    onSelect={() => select(t.id)}
                    onTick={() => void toggleDone(t)}
                    onFav={() => void toggleFav(t)}
                    onMove={(col) => void moveTaskToColumn(t, col)}
                  />
                ))}
              </ul>
            ) : (
              groups
                .filter((g) => g.tasks.length > 0)
                .map(({ column, tasks: colTasks }) => (
                  <div key={column.id} className="task-group">
                    <div className="task-group-head">
                      <span className="tasks-heading">{column.name}</span>
                      <span className="count">{colTasks.length}</span>
                    </div>
                    <ul className="task-list">
                      {colTasks.map((t) => (
                        <ListRow
                          key={t.id}
                          task={t}
                          extras={extrasMap.get(t.id)}
                          columns={cols}
                          projects={projectNames}
                          selected={selected === t.id}
                          busy={!!busyTasks[t.id]}
                          onSelect={() => select(t.id)}
                          onTick={() => void toggleDone(t)}
                          onFav={() => void toggleFav(t)}
                          onMove={(col) => void moveTaskToColumn(t, col)}
                        />
                      ))}
                    </ul>
                  </div>
                ))
            )}
          </div>
        )}
      </section>

      {selectedTask ? (
        <TaskDrawer
          key={`${selectedTask.id}:${selectedTask.rev}`}
          token={token}
          runnerId={runnerId}
          task={selectedTask}
          extras={extrasMap.get(selectedTask.id)}
          columns={cols}
          projects={projectNames}
          onPatch={(patch) => patchTask(selectedTask, patch)}
          onFav={() => void toggleFav(selectedTask)}
          close={() => select(undefined)}
        />
      ) : null}
    </div>
  );
}

function ListRow({
  task: t,
  extras,
  columns,
  projects,
  selected,
  busy,
  onSelect,
  onTick,
  onFav,
  onMove,
}: {
  task: WorkspaceTask;
  extras?: TaskExtrasItem;
  columns: BoardColumn[];
  projects: Projects;
  selected: boolean;
  busy: boolean;
  onSelect: () => void;
  onTick: () => void;
  onFav: () => void;
  onMove: (col: BoardColumn) => void;
}) {
  const done = isClosed(t.state);
  const colId = columnOf(t, columns);
  const overdue = isOverdue(t.due, t.state);
  return (
    <li className={`task-row tasks-fork-row${selected ? ' chosen' : ''}${done ? ' done' : ''}`}>
      <button type="button" className="task-tick" disabled={busy} title={done ? `Reopen #${t.number}` : `Mark #${t.number} done`} onClick={onTick}>
        {done ? <Icon.CircleCheck /> : <Icon.Circle />}
      </button>
      <button type="button" className={`tasks-fork-star${extras?.favorite ? ' on' : ''}`} title={extras?.favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={onFav}>
        {extras?.favorite ? <Icon.Star /> : <Icon.StarOff />}
      </button>
      <button type="button" className="task-body" title={`Open #${t.number} ${t.title}`} onClick={onSelect}>
        <span className="task-title">{t.title}</span>
        <span className="muted">
          #{t.number} · {taskLabels(t, projects)}
        </span>
      </button>
      {t.due ? <span className={`tasks-fork-badge${overdue ? ' overdue' : ''}`}>{formatDue(t.due)}</span> : null}
      {t.priority ? <span className={`tasks-fork-badge prio-${t.priority}`}>{t.priority}</span> : null}
      <select
        title="Move task to another column"
        aria-label={`Column for ${t.title}`}
        value={colId}
        disabled={busy}
        onChange={(e) => {
          const next = columns.find((c) => c.id === e.target.value);
          if (next) onMove(next);
        }}
      >
        {columns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </li>
  );
}

function TaskDrawer({
  token,
  runnerId,
  task,
  extras,
  columns,
  projects,
  onPatch,
  onFav,
  close,
}: RunnerCtx & {
  task: WorkspaceTask;
  extras?: TaskExtrasItem;
  columns: BoardColumn[];
  projects: Projects;
  onPatch: (patch: TaskPatch) => Promise<boolean>;
  onFav: () => void;
  close: () => void;
}) {
  const args = { token, runnerId, taskId: task.id };
  const latest = useLiveQuery(api.phone.taskActivity, args);
  const convex = useConvex();
  const comment = useMutation(api.phone.commentTask);
  const uploadUrl = useMutation(api.taskExtras.uploadUrl);
  const addImage = useMutation(api.taskExtras.addImage);
  const removeImage = useMutation(api.taskExtras.removeImage);

  const [title, setTitle] = useState(task.title);
  const [details, setDetails] = useState(task.details ?? '');
  const initialDue = splitDue(task.due);
  const [dueDate, setDueDate] = useState(initialDue.date);
  const [dueTime, setDueTime] = useState(initialDue.time);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const [earlier, setEarlier] = useState<HistoryPage[]>([]);
  const [busy, setBusy] = useState<'loading' | 'saving'>();
  const [problem, setProblem] = useState('');
  const [body, setBody] = useState('');
  const [commentsOnly, setCommentsOnly] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const colId = columnOf(task, columns);
  const before = (earlier[0] ?? latest)?.before;
  const all = [...earlier.flatMap((p) => p.items), ...(latest?.items ?? [])];
  const items = [...new Map(all.map((item) => [item.id, item])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const saveTitle = async () => {
    const clean = cleanTitle(title);
    if (!clean || clean === task.title) {
      setTitle(task.title);
      return;
    }
    setSaving(true);
    await onPatch({ title: clean });
    setSaving(false);
  };

  const saveDetails = async () => {
    const clean = details.trim();
    if (clean === (task.details ?? '').trim()) return;
    setSaving(true);
    await onPatch({ details: clean || null });
    setSaving(false);
  };

  const saveDue = async (nextDate: string, nextTime: string) => {
    setDueDate(nextDate);
    setDueTime(nextTime);
    const joined = joinDue(nextDate, nextTime);
    if ((joined ?? '') === (task.due ?? '')) return;
    setSaving(true);
    await onPatch({ due: joined });
    setSaving(false);
  };

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file || uploading) return;
    setUploading(true);
    setProblem('');
    try {
      const url = await uploadUrl({ auth: { token } });
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': file.type || 'image/png' }, body: file });
      if (!res.ok) throw new Error('Upload failed');
      const { storageId } = (await res.json()) as { storageId: Id<'_storage'> };
      await addImage({ auth: { token }, runnerId, taskId: task.id, storageId, title: file.name || 'Photo' });
    } catch (error) {
      setProblem(`Could not upload photo: ${errorText(error)}`);
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const handleRemovePhoto = async (storageId: string) => {
    if (removingPhoto) return;
    setRemovingPhoto(storageId);
    setProblem('');
    try {
      await removeImage({ auth: { token }, runnerId, taskId: task.id, storageId: storageId as Id<'_storage'> });
    } catch (error) {
      setProblem(`Could not remove photo: ${errorText(error)}`);
    } finally {
      setRemovingPhoto(null);
    }
  };

  const saveComment = async () => {
    if (!body.trim() || busy) return;
    setBusy('saving');
    setProblem('');
    try {
      await comment({ ...args, body: body.trim() });
      setBody('');
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(undefined);
    }
  };

  const loadOlder = async () => {
    if (!before || busy) return;
    setBusy('loading');
    setProblem('');
    try {
      const page = await convex.query(api.phone.taskActivity, { ...args, before });
      setEarlier([page, ...(earlier.length || !latest ? earlier : [latest])]);
    } catch (error) {
      setProblem(errorText(error));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <aside className="task-history tasks-fork-drawer">
      <header>
        <span className="muted">
          #{task.number} · {taskLabels(task, projects)}
        </span>
        <button type="button" className={`tasks-fork-star${extras?.favorite ? ' on' : ''}`} title={extras?.favorite ? 'Remove from favorites' : 'Add to favorites'} onClick={onFav}>
          {extras?.favorite ? <Icon.Star /> : <Icon.StarOff />}
        </button>
        <button type="button" title="Close task" aria-label="Close task" onClick={close}>
          <Icon.Close />
        </button>
      </header>

      <input
        className="tasks-fork-drawer-title"
        type="text"
        value={title}
        maxLength={TASK_TITLE_MAX}
        disabled={saving}
        aria-label="Task title"
        title="Edit title. Press Return or leave the field to save."
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => void saveTitle()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void saveTitle();
          }
        }}
      />

      <div className="tasks-fork-fields">
        <label>
          <span>Column</span>
          <select
            title="Move task to a column"
            value={colId}
            disabled={saving}
            onChange={(e) => {
              const col = columns.find((c) => c.id === e.target.value);
              if (col) void onPatch(placeIn(col));
            }}
          >
            {columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Priority</span>
          <select
            title="Set task priority"
            value={task.priority ?? ''}
            disabled={saving}
            onChange={(e) => {
              const v = e.target.value as '' | Priority;
              void onPatch({ priority: v || null });
            }}
          >
            {PRIORITY_CHOICES.map((p) => (
              <option key={p.value || 'none'} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Due date</span>
          <input type="date" title="Set due date" value={dueDate} disabled={saving} onChange={(e) => void saveDue(e.target.value, dueTime)} />
        </label>

        <label>
          <span>Due time</span>
          <div className="tasks-fork-due-time">
            <input type="time" title="Set due time" value={dueTime} disabled={saving || !dueDate} onChange={(e) => void saveDue(dueDate, e.target.value)} />
            {dueDate ? (
              <button type="button" disabled={saving} title="Clear due date" onClick={() => void saveDue('', '')}>
                Clear
              </button>
            ) : null}
          </div>
        </label>
      </div>

      <div className="tasks-fork-details">
        <textarea
          rows={4}
          value={details}
          disabled={saving}
          aria-label="Task description"
          title="Edit task description"
          placeholder="Add details…"
          onChange={(e) => setDetails(e.target.value)}
        />
        {details.trim() !== (task.details ?? '').trim() ? (
          <button type="button" className="save-task" disabled={saving} title="Save description" onClick={() => void saveDetails()}>
            {saving ? <span className="spinner" /> : 'Save details'}
          </button>
        ) : null}
      </div>

      {task.answer ? <p className="tasks-fork-answer">{task.answer}</p> : null}

      <div className="tasks-fork-links">
        {task.threadIds.map((id, i) => (
          <a
            key={id}
            title="Open linked thread"
            href={threadPath(id)}
            onClick={(e) => {
              e.preventDefault();
              go(threadPath(id));
            }}
          >
            Thread {i + 1} ↗
          </a>
        ))}
        {extras?.linear?.identifier && extras.linear.url ? (
          <a href={extras.linear.url} target="_blank" rel="noreferrer" title={`Open ${extras.linear.identifier} in Linear`}>
            Linear {extras.linear.identifier} ↗
          </a>
        ) : null}
      </div>

      <div className="tasks-fork-photos">
        <div className="tasks-fork-photos-head">
          <span>Photos</span>
          <input
            ref={fileInput}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            hidden
            onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
          />
          <button type="button" disabled={uploading} title="Attach a PNG, JPEG, WebP or GIF photo" onClick={() => fileInput.current?.click()}>
            {uploading ? <span className="spinner" /> : <><Icon.Photo /> Add photo</>}
          </button>
        </div>
        {extras?.images?.length ? (
          <div className="tasks-fork-photo-grid">
            {extras.images.map((img) => (
              <div key={img.storageId} className="tasks-fork-photo">
                {img.url ? (
                  <button type="button" className="tasks-fork-photo-btn" title={`View ${img.title}`} onClick={() => setLightbox(img.url ?? null)}>
                    <img src={img.url} alt={img.title} />
                  </button>
                ) : (
                  <span className="muted">{img.title}</span>
                )}
                <button type="button" className="tasks-fork-photo-rm" disabled={removingPhoto === img.storageId} title={`Remove ${img.title}`} aria-label={`Remove ${img.title}`} onClick={() => void handleRemovePhoto(img.storageId)}>
                  <Icon.Close />
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </div>

      {lightbox ? (
        <div className="tasks-fork-lightbox" role="dialog" aria-label="Photo preview" onClick={() => setLightbox(null)}>
          <img src={lightbox} alt="Task attachment" />
        </div>
      ) : null}

      <header className="history-filter">
        <button type="button" title="Show comments and changes" aria-pressed={!commentsOnly} onClick={() => setCommentsOnly(false)}>
          Activity
        </button>
        <button type="button" title="Only show comments" aria-pressed={commentsOnly} onClick={() => setCommentsOnly(true)}>
          Comments
        </button>
      </header>
      {before ? (
        <button type="button" title="Load older activity" disabled={!!busy} onClick={() => void loadOlder()}>
          {busy === 'loading' ? <span className="spinner" /> : 'Show older'}
        </button>
      ) : null}
      {!latest ? <span className="spinner" /> : null}
      {items
        .filter((item) => !commentsOnly || item.kind === 'comment')
        .map((item) => (
          <article key={item.id} className={item.kind}>
            <strong>{item.by === 'you' ? 'You' : item.by === 'agent' ? 'Agent' : 'Librarian'}</strong>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString()}</time>
            {item.threadId ? (
              <a
                href={threadPath(item.threadId)}
                title="Open the source thread"
                onClick={(e) => {
                  e.preventDefault();
                  go(threadPath(item.threadId!));
                }}
              >
                {' '}
                ↗
              </a>
            ) : null}
            <p>{item.body}</p>
          </article>
        ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveComment();
        }}
      >
        <textarea
          rows={3}
          maxLength={2000}
          disabled={busy === 'saving'}
          title="Leave a comment without starting a thread"
          aria-label="Comment"
          placeholder="Write a comment…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button className="save-task" disabled={!body.trim() || !!busy} title="Add comment">
          {busy === 'saving' ? <span className="spinner" /> : 'Comment'}
        </button>
      </form>
      {problem ? (
        <p role="alert" className="tasks-problem">
          {problem}
        </p>
      ) : null}
    </aside>
  );
}
