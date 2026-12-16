---
id: tasksMerged
name: One Tasks
title: One Tasks page with your board columns on top of project tasks
added: 2026-12-16
on: false
reminder: 1ad69767
---

## What it does

Combines this copy's Tasks with the Tasks workspace into one page. Tasks live in the project task store, so agents, the librarian and threads see them, and your board keeps its columns (Backlog, On Deck, Shaping, Building, Observing, Done, Paused, Canceled), which you can rename, add, delete and reorder. Favorites, due times with reminders, photos, Linear and Send to thread carry over. Your old tasks are copied once, after a dry run you check, and the old Tasks keeps working until you switch. Needs Tasks workspace on.

## Lives in

`convex/taskExtras.ts`, `convex/taskForkFields.ts` and `convex/tasksWeb.ts` (the `taskExtras` and `taskBoard` tables, API 160), and `runner/src/tasks-fork.ts`, `tasks-fork-linear.ts` and `tasks-copy.ts`. Every fork addition to Mike's task files is marked `// fork: tasks`. The plan is prds/tasks-merge.md.

## Taking it out

Turn the switch off: the old Tasks and the Tasks workspace work as before. To remove it, delete those files, their tables and the `// fork: tasks` calls. Copied tasks stay in project tasks.
