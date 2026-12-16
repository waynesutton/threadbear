// fork: tasks. Full editing of a project task from the website while the Mac
// sleeps (prds/tasks-merge.md). phone:setTaskState only ticks one off; this
// follows the same rules for every field the board edits: the row is written
// here, its rev goes up, and the runner follows the table and takes it
// (project-tasks-store.ts). A task changed elsewhere since answers null and
// the page shows the newer one.
import { ConvexError, v } from 'convex/values';
import { mutation } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { checkPhoneToken } from './lib';
import { countLimits, hasTaskWorkspace, limitKeys, SEND_LIMITS, withinLimits } from './phone';
import { countTasks, recordPhoneActivity, storedTask } from './sync';
import { boardState } from './taskForkFields';
import { badProjectTask, taskBytes } from '../runner/src/project-task-limits';

const orNull = <T extends ReturnType<typeof v.string>>(x: T) => v.optional(v.union(x, v.null()));
const priority = v.union(v.literal('urgent'), v.literal('high'), v.literal('medium'), v.literal('low'));
const STATE_NAMES = { todo: 'To do', doing: 'In progress', waiting: 'Waiting', done: 'Done', dropped: 'Dropped' } as const;
const bad = (message: string) => new ConvexError({ kind: 'badArgs', message });

type Row = Doc<'projectTasks'>;
// What changed, in the words the Mac's own history uses.
function changesOf(was: Row, next: Omit<Row, '_id' | '_creationTime'>): string[] {
  const out: string[] = [];
  if (was.state !== next.state) out.push(`${STATE_NAMES[was.state]} → ${STATE_NAMES[next.state]}`);
  if (was.title !== next.title) out.push(`Renamed “${was.title}” to “${next.title}”`);
  for (const key of ['priority', 'list', 'due'] as const) if (was[key] !== next[key]) out.push(`${key} ${was[key] ?? 'none'} → ${next[key] ?? 'none'}`);
  if (was.details !== next.details) out.push('Changed description');
  if (!out.length && was.order !== next.order) out.push('Changed order');
  return out;
}

export const update = mutation({
  args: {
    token: v.string(),
    runnerId: v.string(),
    taskId: v.string(),
    rev: v.number(),
    title: v.optional(v.string()),
    details: orNull(v.string()),
    state: v.optional(boardState),
    list: orNull(v.string()),
    due: orNull(v.string()),
    priority: v.optional(v.union(priority, v.null())),
    // The page has every task, so it works out where a dragged card goes.
    order: v.optional(v.number()),
  },
  returns: v.union(v.object({ rev: v.number() }), v.null()),
  handler: async (ctx, { token, runnerId, taskId, rev, ...patch }) => {
    const me = await checkPhoneToken(ctx, token);
    if (!(await hasTaskWorkspace(ctx, runnerId))) throw bad('Tasks is off on that runner.');
    const limits = limitKeys('taskState', me.id, SEND_LIMITS);
    await withinLimits(ctx, limits, 'Too many task changes');
    const row = await ctx.db
      .query('projectTasks')
      .withIndex('by_runner_id', (q) => q.eq('runnerId', runnerId).eq('id', taskId))
      .unique();
    if (!row) throw new ConvexError({ kind: 'notFound', message: 'That task is gone.' });
    if (row.rev !== rev) return null;
    const now = new Date().toISOString();
    const { _id, _creationTime, ...next } = row;
    if (patch.title !== undefined) next.title = patch.title.replace(/\s+/g, ' ').trim().replace(/\.$/, '');
    if (patch.order !== undefined) next.order = patch.order;
    if (patch.details !== undefined) next.details = patch.details?.trim() || undefined;
    if (patch.list !== undefined) next.list = patch.list?.replace(/\s+/g, ' ').trim() || undefined;
    if (patch.priority !== undefined) next.priority = patch.priority ?? undefined;
    if (patch.due !== undefined) {
      if (patch.due !== null && Number.isNaN(Date.parse(patch.due))) throw bad('Use a date like 2026-12-20.');
      next.due = patch.due ?? undefined;
    }
    if (patch.state !== undefined && patch.state !== row.state) {
      next.state = patch.state;
      next.closedAt = patch.state === 'done' || patch.state === 'dropped' ? now : undefined;
    }
    const changes = changesOf(row, next);
    if (!changes.length) return { rev };
    next.updatedAt = now;
    next.rev = rev + 1;
    const { runnerId: _r, ...task } = next;
    const problem = badProjectTask(task);
    if (problem) throw bad(`${problem.charAt(0).toUpperCase()}${problem.slice(1)}.`);
    await ctx.db.replace('projectTasks', _id, next);
    await countTasks(ctx, runnerId, 0, taskBytes(task) - taskBytes(storedTask(row)));
    await recordPhoneActivity(ctx, runnerId, taskId, 'updated', changes.join(' · ').slice(0, 2000));
    await countLimits(ctx, limits);
    return { rev: rev + 1 };
  },
});
