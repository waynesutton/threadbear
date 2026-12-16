// fork: tasks. What Wayne's Tasks adds on top of Mike's project tasks
// (prds/tasks-merge.md): favorites, photos, reminder claims, the Linear link
// and the board's columns. One row per task, keyed like projectTasks by
// (runnerId, taskId), so Mike's projectTasks validator is never edited.
import { ConvexError, v, type Infer, type ObjectType } from 'convex/values';
import { mutation, query, type MutationCtx, type QueryCtx } from './_generated/server';
import { checkPhoneToken, runnerAuth } from './lib';
import { boardColumn, boardOrder, columnsProblem, defaultBoardColumns, type BoardColumn, taskExtrasFields } from './taskForkFields';

const auth = v.union(v.object({ token: v.string() }), v.object({ key: v.string() }));
type Ctx = QueryCtx | MutationCtx;
async function authenticate(ctx: Ctx, a: Infer<typeof auth>) {
  if ('token' in a) await checkPhoneToken(ctx, a.token);
  else await runnerAuth(ctx, a.key, 'nativeTasks');
}
const MAX_EXTRAS = 4000;
function badArgs(message: string): never {
  throw new ConvexError({ kind: 'badArgs', message });
}

const extrasOut = v.object({
  taskId: v.string(),
  favorite: v.optional(v.boolean()),
  remindedFor: v.optional(v.string()),
  images: v.optional(v.array(v.object({ storageId: v.id('_storage'), title: v.string(), url: v.optional(v.string()) }))),
  copiedFrom: v.optional(v.string()),
});

// Every task's extras on one runner, image URLs filled in.
export const list = query({
  args: { auth, runnerId: v.string() },
  returns: v.array(extrasOut),
  handler: async (ctx, a) => {
    await authenticate(ctx, a.auth);
    const rows = await ctx.db
      .query('taskExtras')
      .withIndex('by_task', (q) => q.eq('runnerId', a.runnerId))
      .take(MAX_EXTRAS);
    return Promise.all(
      rows.map(async ({ taskId, favorite, remindedFor, images, copiedFrom }) => ({
        taskId,
        ...(favorite !== undefined ? { favorite } : {}),
        ...(remindedFor !== undefined ? { remindedFor } : {}),
        ...(copiedFrom !== undefined ? { copiedFrom } : {}),
        ...(images
          ? {
              images: await Promise.all(
                images.map(async (i) => {
                  const url = await ctx.storage.getUrl(i.storageId);
                  return { ...i, ...(url ? { url } : {}) };
                }),
              ),
            }
          : {}),
      })),
    );
  },
});

const row = (ctx: Ctx, runnerId: string, taskId: string) =>
  ctx.db
    .query('taskExtras')
    .withIndex('by_task', (q) => q.eq('runnerId', runnerId).eq('taskId', taskId))
    .unique();

async function patchExtras(ctx: MutationCtx, runnerId: string, taskId: string, patch: Partial<Omit<ObjectType<typeof taskExtrasFields>, 'runnerId' | 'taskId' | 'updatedAt'>>) {
  if (!taskId || taskId.length > 200) badArgs('Give a task id');
  const had = await row(ctx, runnerId, taskId);
  if (had) await ctx.db.patch('taskExtras', had._id, { ...patch, updatedAt: Date.now() });
  else await ctx.db.insert('taskExtras', { runnerId, taskId, ...patch, updatedAt: Date.now() });
}

export const setFavorite = mutation({
  args: { auth, runnerId: v.string(), taskId: v.string(), favorite: v.boolean() },
  returns: v.null(),
  handler: async (ctx, a) => {
    await authenticate(ctx, a.auth);
    await patchExtras(ctx, a.runnerId, a.taskId, { favorite: a.favorite });
    return null;
  },
});

// The first Mac here for a task's due date and time sends its reminder;
// every other one, and the same Mac after a restart, is told no.
export const claimReminder = mutation({
  args: { auth, runnerId: v.string(), taskId: v.string(), due: v.string() },
  returns: v.boolean(),
  handler: async (ctx, a) => {
    await authenticate(ctx, a.auth);
    const had = await row(ctx, a.runnerId, a.taskId);
    if (had?.remindedFor === a.due) return false;
    await patchExtras(ctx, a.runnerId, a.taskId, { remindedFor: a.due });
    return true;
  },
});

const boardRow = (ctx: Ctx) =>
  ctx.db
    .query('taskBoard')
    .withIndex('by_name', (q) => q.eq('name', 'main'))
    .unique();

const boardOut = v.object({ columns: v.array(boardColumn), order: v.array(v.string()), defaultView: v.union(v.literal('list'), v.literal('board')) });

// The board's columns, always a full valid set: the defaults until saved.
export const board = query({
  args: { auth },
  returns: boardOut,
  handler: async (ctx, a) => {
    await authenticate(ctx, a.auth);
    const saved = await boardRow(ctx);
    const columns: BoardColumn[] = saved?.columns ?? defaultBoardColumns;
    return { columns, order: boardOrder(saved?.order, columns), defaultView: saved?.defaultView ?? 'board' };
  },
});

export const setBoard = mutation({
  args: { auth, columns: v.optional(v.array(boardColumn)), order: v.optional(v.array(v.string())), defaultView: v.optional(v.union(v.literal('list'), v.literal('board'))) },
  returns: v.null(),
  handler: async (ctx, { auth: a, ...patch }) => {
    await authenticate(ctx, a);
    const saved = await boardRow(ctx);
    const columns = (patch.columns ?? saved?.columns ?? defaultBoardColumns).map((c) => ({ ...c, name: c.name.trim() }));
    const problem = columnsProblem(columns);
    if (problem) badArgs(problem);
    const next = { columns, order: boardOrder(patch.order ?? saved?.order, columns), defaultView: patch.defaultView ?? saved?.defaultView, updatedAt: Date.now() };
    if (saved) await ctx.db.patch('taskBoard', saved._id, next);
    else await ctx.db.insert('taskBoard', { name: 'main', ...next });
    return null;
  },
});
