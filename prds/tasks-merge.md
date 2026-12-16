# One Tasks: Wayne's features on Mike's Tasks

Status: approved 16 Dec. Wayne picked option A (his eight columns over Mike's tasks), cut all the proposed cuts, and Paused becomes Mike's Waiting. Stage 1 is the backend: `convex/taskExtras.ts`, `convex/taskForkFields.ts`, API 159.

Also keep: Highlights shows a project's tasks and lets you add one (thread aff4bb34, upstream issue #182). That moves to Mike's rows in stage 7, with the old Tasks.

## Context

Since Mike's 16 Dec release landed on main (6ccdf75d9), this fork has two task systems side by side.

- **Wayne's Tasks** (experiment `tasks`, Command-7, web `/tasks`). Cloud-owned rows in Wayne's Convex: `tasks`, `taskActivity`, `taskPreferences`. Eight columns, drag order, due times and reminders, Linear, favorites, task shortcuts, photos, Send to thread, full editing on the website with the Mac off. Fork API 144 to 154.
- **Mike's Tasks** (experiments `taskWorkspace`, `projectTasks`, `taskReady`; shown as "Workspace" and `/work` here). Runner-owned rows in `projectTasks` and `projectTaskActivity`, mirrored to Convex. Status groups, List, Board and Changes views, tasks in several projects or none, tags, activity by you, agent or librarian, thread links, Shift-Command-N capture, Done card next items to Backlog, ready hints, the librarian's cleanup, and the `list_tasks` and `update_tasks` agent tools.

Both answer `tasks.list`, `tasks.create`, `tasks.update` and `tasks.activity`. `runner/src/main.ts` and `mock-runner/server.mjs` route them by whether an `id` (Wayne's) or `taskId` (Mike's) is sent.

The goal: one Tasks, built on Mike's, with Wayne's features moved into it, and future releases of Mike's still easy to bring in.

## Decisions this plan makes

- **Mike's store is the one store.** Tasks live in `projectTasks` and `projectTaskActivity`. Agents use `list_tasks` and `update_tasks`. The librarian, thread links, ready hints and the Done card all work with no fork code.
- **Wayne's additions sit on top, in files of their own.** A new Convex table `taskExtras` holds what Mike's rows don't have. Fork UI goes in new Rust and web files that Mike's files call at a few marked points (`// fork: tasks`). Mike's validators and files change as little as possible.
- **Your eight columns stay** (option A in the mockups). They become a view layer over Mike's state and list fields, so renaming or reordering a column never rewrites a task.
- **Your tasks move once, through the runner**, after a dry run you check. The old tables stay until you say delete.
- **Command-7 opens the combined page.** "Workspace" and `/work` go away; the one entry is called Tasks, web `/tasks`.

## How your columns map onto Mike's statuses

Mike's rows have a `state` (todo, doing, waiting, done, dropped) and a free-text `list`. His code already treats `todo` plus list `Backlog` or `Up next` as their own groups. Each of your columns becomes a pair of state and list:

| Your column | Mike's state | Mike's list | Shows in Mike's own view as |
| --- | --- | --- | --- |
| Backlog | todo | Backlog | Backlog |
| On Deck | todo | Up next | Up next |
| Shaping | doing | Shaping | In progress |
| Building | todo | (none) | To do |
| Observing | doing | Observing | In progress |
| Done | done | (none) | Done |
| Paused | waiting | Paused | Waiting |
| Canceled | dropped | (none) | Dropped |

Why this way:
- Building keeps its rule, "new tasks land here", because Mike's create makes a plain `todo` with no list. Agents and the Done card put work in the same place you do.
- Backlog and On Deck reuse Mike's own list names, so his Backlog cleanup skip and Done card "Save to Backlog" just work. "On Deck" is a label on Mike's "Up next".
- Paused moves from your `backlog` status to Mike's `waiting`. It's work you parked, not work you haven't started, and the librarian's stale cleanup already leaves waiting work alone.

Live status from threads stays Mike's: a task whose thread needs you or is running gets a **Needs you** or **Running** pill on its card and shows in a **Needs you** strip at the top of the board. The card doesn't jump columns.

### Column editing and drag order

- Columns are stored in a new fork table, `taskBoard`: id, name, state, list, archived, plus the column order and default view. The defaults are the table above. It's apart from `taskPreferences` so the old tables can be deleted later.
- **Rename** changes the name only. Tasks keep their list value.
- **Add a column** picks a state and gets a new list value.
- **Delete** moves its tasks to Building (or to Done if the column was a done one), as today, then archives the column. Building can't be deleted.
- **Column order and default view** are in `taskBoard` too.
- **Card order** uses Mike's `order` field, through `tasks.update`. Dragging a card across columns sets state, list and order in one update.

## Where each of your features goes

| Feature | Where it lives after | Notes |
| --- | --- | --- |
| Quick-add list | Mike's List view plus a fork quick-add row at the top | Return adds to Building |
| Board, columns, drag | Fork column layer over Mike's Board view | `task_columns.rs` |
| Due date and time | Mike's `due`, which already takes an ISO date or date and time | No new field |
| Reminders | `runner/src/task-reminders.ts` reads Mike's `due`; `taskExtras.remindedFor` stops two Macs reminding twice | Mac notifications as today |
| Favorites and the Favorites view | `taskExtras.favorite` | Star on cards and in the drawer |
| Task shortcuts | `task_keys.rs`, pointed at Mike's rows | Command-7 opens Tasks; Shift-Command-N stays Mike's capture |
| Photos on a task | `taskExtras.images` (Convex storage ids) | Shown in the drawer, sent to Linear |
| Send to thread | Fork button in Mike's drawer; the new thread goes in the task's `threadIds` | Mike's activity then records the thread's work |
| Comments and activity | Mike's `projectTaskActivity` | Linear comments come in as comments marked "From Linear" |
| Linear send, link, import, sync | `taskExtras.linear`; `linear-tasks.ts` and `tasksLinear.ts` repointed | Same approval rules in Connectors |
| Priority | Mike's `priority` (normal becomes medium) | |
| Sub-tasks | Mike's `parentId` | Mike's allows deeper nesting; the UI keeps one level |
| Projects | Mike's `projectIds` | A task can now be in several projects or none |
| Board background colour, photo, fade, theme | Proposed cut, see below | |

`taskExtras` is one row per task: `runnerId`, `taskId`, `favorite?`, `remindedFor?`, `images?`, `linear?`, `copiedFrom?`. It has its own Convex file (`convex/taskExtras.ts`) and its own fork API number, so Mike's `projectTaskFields` validator is never edited.

## Copying your real tasks

One copy, done by the runner so numbering, activity and the Convex mirror stay consistent.

1. **Dry run.** `tb tasks-copy --dry-run` reads every row in `tasks` and `taskActivity` and writes a report: how many tasks per column and project, which ones map where, comments and events, photos, Linear links, anything it can't map (with the reason), and whether the total fits Mike's per-runner cap (4,000 tasks, 4 MB).
2. **You check it.** The report is a print with counts and a sample of 20 tasks old beside new.
3. **Copy.** `tb tasks-copy` creates each task through Mike's store, with its activity, extras and the old id in `taskExtras.copiedFrom`. Running it again skips tasks already copied, so a failure halfway is safe to rerun.
4. **Verify.** A check compares counts and every field per task, and lists any difference. Deleted tasks are not copied.
5. **Keep the old tables.** `tasks`, `taskActivity` and `taskPreferences` stay. Your old Tasks keeps working until you say the new one is right. Deleting the old tables is a separate step you ask for.

What changes in the move:
- Your task ids are replaced by Mike's ids and per-project numbers. The old id is kept in `copiedFrom`.
- Tasks for a project on another runner go in as unfiled with a tag naming that project.
- "Normal" priority becomes "medium".

## Website and iPhone

- **Website.** `/tasks` shows the combined page on Mike's data. Today Mike's web can only add, tick off and comment while the Mac sleeps. A fork file `convex/tasksWeb.ts` adds the rest, following the rev pattern of `phone:setTaskState`: edit title and details, move between columns, reorder, set due and priority, favorite, add photos. The runner takes these up when it wakes, like Mike's phone edits. `/work` redirects to `/tasks`.
- **iPhone.** Mike's `ProjectTasks.swift` reads `projectTasks`, so your copied tasks show there with no fork work. Your column names don't show on the phone in this build: it shows Mike's groups (see the "Shows in Mike's own view as" column above).

## Keeping Mike's releases easy to bring in

- New files over edits. Fork code goes in `task_columns.rs`, `task_extras.rs`, `convex/taskExtras.ts`, `convex/tasksWeb.ts`, `web/src/tasks-fork/`, `runner/src/tasks-fork.ts`. Mike's files only get short calls into them, each marked `// fork: tasks`.
- No changes to Mike's validators, RPC shapes or protocol files. Fork RPCs get their own names (`tasks.extras`, `tasks.columns`, `tasks.copy`), so the `id` or `taskId` routing in `main.ts` goes away once the old Tasks is removed.
- A spec in `features/` and a scenario in `scenarios.test.ts` for every fork addition, so a release that breaks one fails in the check, not in your hands.
- `docs/forking.md` lists every `// fork: tasks` point, so a bring-in thread knows where to look.

## What can be cut

Proposed, each needs your yes:
- **Board background colour, photo, fade and theme.** Lots of code in `tasks_page.rs` and the web, used only on the board. Cut.
- **Wayne's own agent task tools and the add-task skill's old calls.** Mike's `list_tasks` and `update_tasks` replace them. The add-task skill gets pointed at them and keeps its column words ("add to building").
- **Group by project and the newest, oldest and title sorts.** Mike's project filter and Changes view cover these. Cut unless you use them daily.
- **The old Tasks page and its Convex functions**, about 9,000 lines (`tasks_page.rs`, `task_detail.rs`, `web/src/tasks.tsx`, `convex/tasks.ts`, `runner/src/tasks.ts`), once you confirm the copy. The tables go later still.

Kept: everything else in the feature table above.

## Stages

Each lands with `tb land` and its specs. Your old Tasks keeps working until stage 7.

1. **Turn on Mike's Tasks for you** beside the old one. Add `taskExtras` and the `taskBoard` table for columns (its own table, not `taskPreferences`, so the old tables can go later). A new experiment `tasksMerged` (on for you) gates every fork addition.
2. **Columns** on Mike's Board and List: your eight, rename, add, delete, order, drag cards across columns.
3. **Extras**: due time, reminders, favorites, shortcuts, photos, Send to thread, quick-add row.
4. **Linear** repointed at Mike's rows.
5. **Website** `/tasks` on Mike's data, with full editing while the Mac sleeps.
6. **Copy**: dry run, your check, copy, verify.
7. **Switch**: Command-7 opens the combined page, the old one is hidden. After you've used it for a few days and say so, the old code is removed. Old tables are deleted only when you ask.

## Open questions

1. Option A (your eight columns over Mike's rows) or option B (Mike's groups, your names inside them)? The mockups show both. A is recommended.
2. Paused as Mike's Waiting: right, or should it stay in Backlog's group?
3. Are the cuts above right? The board background is the one with the most code behind it.
4. Should tasks keep their old numbers anywhere (for example in Linear descriptions), or are Mike's new numbers fine?
