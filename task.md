# Tasks

## To Do

Status and gap list: prds/prints-status.md

- [ ] Prints: ask once per Print on Codex threads too.
- [ ] Prints: optional HyperFrames share clip for any print. prds/threadbear-pages.md

## In Progress

- [ ] 2026-11-21 02:30 UTC Tasks and Linear (API 105): send, link, import and per-task sync from Linear. Convex, runner (19 unit + 7 local-backend integration tests) and web done; Mac app UI in progress. prds/tasks-linear.md

- [ ] 2026-11-20 18:33 UTC Land approved lint fixes and login-refresh regression coverage on top of the separately approved slot-22 release landing. Preserve its merge resolutions; restore the upstream suppression baseline. Verify .diff links stay in the pane after the app updates. prds/bring-in-2026-11-20-verification.md




- [ ] 2026-11-17 10:57 UTC Tasks interaction refinement verified locally:15 native scenarios/197 steps, backend/browser tests, photo display, Light/Dark and keyboard scrolling pass. Normal landing and coordinated rollout remain. prds/tasks-interaction-refinement.md

- [ ] 2026-11-16 21:53 UTC Desktop CI: Linux's 60-minute budget landed as 7f2ba41e after 12 focused tests and the 505-second quick check passed. Run 43948148837 also passed all Windows specs before its release build hit 60 minutes; give Windows 90 minutes, keeping Linux/Mac at 60. Windows follow-up checks and a complete GitHub run remain required.



- [x] Realtime Tasks local draft (2026-11-16T11:03:00Z): native build and six UI scenarios (77 steps), 14 backend/runner tests, two web draft tests, typechecks and web build pass. Real local-backend browser save/photo and touch drag verified; native card/column drag and light/dark inspected. Not deployed or landed. prds/realtime-tasks.md

- [ ] Land verified Settings review fixes when the Mac is quiet, then verify the installed update.

## Completed Print updates

- [x] 2026-12-16 00:33 UTC. Add web sharing controls to saved Print versions.

## Completed

- [x] 2026-12-21 23:31 UTC. Restore Cursor model discovery and verify switching models in a temporary session.

- [x] 2026-12-20 21:11 UTC. Add the Needs you tab to desktop Tasks and Projects. Verify task details, thread links and returning to the board.

- [x] 2026-12-18 07:30 UTC. Integrate the 18 Dec release in the worktree, move fork APIs to 147–165 and verify all 27 Tasks scenarios.

- [x] 2026-12-17 08:13 UTC. Update both Connectors scenarios for the December release. Both passed all 38 steps.

- [x] 2026-12-16 01:57 UTC. Match the Highlights New Thread button to the project page. Verify both entry points and the dark sidebar.

- [x] 2026-12-16 00:21 UTC. Add project drafts and task controls to Highlights. Verify 43 desktop scenarios with the mock runner.

- [x] 2026-12-09 08:08 UTC. Check for background commands before timing out a quiet Cursor turn.

- 2026-12-06 09:49 UTC. Handle remote rows that disappear during a sidebar update.

- [x] 2026-12-06 05:55 UTC Give Notes a draggable dock tab and compact editor.

- [x] 2026-11-26 01:23 UTC Make Canvas yield to the bottom sidebar panels and Settings. The first click reveals a panel already behind Canvas instead of closing it. Ten Canvas scenarios pass, including six regressions. prds/canvas-sidebar-controls.md

- [x] 2026-11-25 22:55 UTC Land Terminal shortcut fix `2f0ef927f` (216-second landing check) and verify the automatic installation through release metadata, running process and startup log. Shortcut behavior passed in the headless build; no keys were injected into the live release. prds/terminal-shortcut-reopen.md

- [x] 2026-11-26 01:29 UTC Fix desktop backgrounds that stopped short of the page edges at 90% app zoom. Five pages pass screenshot checks at 90% and 125%. prds/desktop-background-fill.md

- [x] 2026-11-25 22:40 UTC Fix repeated Command-J Terminal toggling in `desktop/gpui/src/terminal.rs`; add `features/terminal.feature` regression coverage and update the guide. Verified: 35 Terminal scenarios (664 steps), automation build, Rust formatting, feature pairing, feature TypeScript check and reopened-panel screenshot. Landing and installed verification are separate. prds/terminal-shortcut-reopen.md

- [x] 2026-11-20 18:26 UTC Repair the deploy fixture and duplicate login-refresh RPC after the release merge. Deploy stage passes (34 cases), all 119 focused RPC/account/access tests pass, final runner typecheck/lint and diff checks pass. Earlier full run passed all other stages (5,218 runner tests passed, 53 skipped). Not landed or deployed. prds/bring-in-2026-11-20-verification.md

- [x] 2026-11-19 00:01 UTC Respect owner-specific PR reminder preferences in the automatic Still open card. Product 6765143e landed after the 1600-second required check; automatic runner release 20261118T235248Z-6765143e started at 23:52:58 UTC and was marked good. The real thread card recomputed at 2026-11-18 23:59:03.280 UTC with only unpushed and scheduled entries, confirming the unwanted reminder is omitted while local-work warnings remain. Fourteen focused tests, typecheck, required check and deployment tests pass. prds/loose-end-pr-preferences.md

- [x] 2026-11-18 21:09 UTC Separate Prints/Bears/Tables search, visible selection and bulk archive/delete landed and installed as f405c0de. Native build/typecheck, focus guard, 62 isolated scenarios/865 steps and 570-second landing check pass. Installed desktop tree matches; automatic handover and runner connection confirmed at21:08UTC, with no new panic/hang reports through21:09UTC. Release provenance verified separately from headless interactions. desktop/gpui/src/sidebar_lists.rs, bears_panel.rs, highlights.rs, settings.rs; prds/sidebar-bulk-selection.md

- [x] 2026-11-18 18:50 UTC Deliver Mac polish follow-up87aece50: task first-row gap/Print search, Sans/Mono Notes, Bears/Table Open/Edit/Finder/Copy/Refresh. Required quick check passed582s; installed release desktop tree matches, automatic handover/runner connection confirmed, no panic/hang recorded through18:50:30UTC. Exact landed-source headless verification passed5scenarios/89steps; live controls were not scripted. task.md, prds/mac-polish-followup.md.

- [x] 2026-11-18 11:08 UTC Confirm Mac UI polish installed at GPUI 1eae75ff with desktop tree matching 01feefdd, automatic handover and runner connection logged. Live API87 smoke and runner RPCs pass. Matching isolated headless build passed task properties/sub-tasks/links/activity/calendar/board wrap, Highlights task creation, Print Escape/Return deletion and eighth composer picture opening; screenshots inspected and test app stopped. Live release controls were not directly scripted. prds/mac-tasks-prints-polish.md

- [x] 2026-11-18 10:33 UTC Land both Mac UI batches: Tasks sliders/default view/spacing/board scrolling and detail fields, native Bears & Tables management, Prints selection/links/design/theme, Notes typography and composer picture wrapping. Batch one db62f91d; batch two 01feefdd. Verified: required quick check passed in 650 seconds (4,146 runner tests passed, five skipped), native/type/web checks, and preceding 39 behavior scenarios/513 steps. Installed batch-two verification remains above. prds/mac-tasks-prints-polish.md

- [x] 2026-11-17 16:00 UTC Restore Prints navigation and synchronize embedded Print/Git appearance. Native build, four Prints scenarios (41 steps), manual Chromium light/dark switches without reload, and 573-second landing check passed. Installed d14386f3 visually verified dark Print/Git, rail below Files and Highlights metadata. prds/prints-navigation-and-panel-theme.md

- [x] 2026-11-17 09:25 UTC Scheduled follow-up disclosure1dcad0fb is installed and running. Normal landing check passed689s; native build, actual Show/Hide clicks, edge cases and22 cross-route scenarios pass. Real exported thread: all8 loaded scheduled messages start collapsed, original text is retained, and Show/Hide works. Installed build.json, process19187 and desktop.log09:08:47/09:14:56 confirm1dcad0fb. prds/collapsed-scheduled-followups.md

- [x] 2026-11-17 06:11 UTC Clearer completion landed as ee1e9967..06337397 after the 559-second landing check passed. Installed and running GPUI06337397 and runner06337397 verified; clearerCompletion enabled for Wayne. Actual native partial/complete/off cards, It works and Archive clicks pass; live demo61db70e8 reports completed/pending tasks through the real end_turn tool. Archive remains manual. API85 cloud mirror source and iOS source/model checks are included; no cloud deployment or phone install performed. prds/clearer-thread-completion.md

- [x] 2026-11-17 06:05 UTC Verify Notes voice removal in installed GPUI06337397: build ancestry includes5592339e, running PID9065 and desktop.log confirm this app, and installed binary lacks Use with Notes/settings-voice-notes while retaining thread Voice, Fn dictation and Pause before sending. Matching source has no Notes listener or controls. No new microphone test or visual UI inspection performed. prds/remove-gpui-notes-voice.md
- [x] 2026-11-17 06:07 UTC Tasks list and board refinement landed (8f51b038 through 638c60d3), deployed with matching backend/web, and verified in installed GPUI 06337397. List default and all four statuses confirmed live; Doing create/read and Done update/read passed. Installed list quick-add and four-column board visually inspected. Ten native scenarios/131 steps, backend/web/core checks and required landing check pass. prds/realtime-tasks.md


- [x] 2026-11-17 02:32 UTC Remove GPUI Notes mic, caption, setting and dedicated listener, preserving thread Voice, keyboard dictation and pause settings. Landed5592339e; 61 Voice tests, GPUI check, feature pairing, 787-second landing check and release build pass. Staged binary confirms removed/retained settings; running-app verification tracked above. desktop/core/src/voice.rs, desktop/gpui/src/voice/, notes_page.rs, settings_window/voice.rs. prds/remove-gpui-notes-voice.md

- [x] 2026-11-16 13:50 UTC Five always-on bear improvements landed: one shared unattended worker per bear, memory rules with told.md and tasks/, built-in tidies in Auto for Claude bears, quiet finishes for empty runs, and late answers (experiment). prds/bears-always-on.md. Rebased over 186 main commits; 291 focused tests and ./check.sh --quick passed (539 s); landed as 2876bbc2..897aa777 and pushed with scripts/sync-main.sh. bears.refreshRules ran on all four bears on the live runner (897aa777): personas and bear.json unchanged, one managed block added each, the four tidy routines kept their ids and times. PR #66 already carries the three fixes.

- [x] 2026-11-15 04:22 UTC Collect the bears research links in prds/bears-resources.md, separating user-supplied references from supporting documentation and recording what each informed. Verified against the original planning thread, build history and saved plans; local document links checked.

- [x] 2026-11-15 04:05 UTC Update the end_turn tool-schema assertion for the new quiet field; all 90 threadbear-tools tests pass. The broader always-on bears check was interrupted after sustained high load and remains required before landing. prds/bears-always-on.md

- [x] 2026-11-14 23:46 UTC Fix all three always-on bears review findings: prevent folded mentions escaping a caller's sandbox, preserve explicitly configured routine login/pool/model/effort, and recover a late answer whose message was saved before starting its turn failed. Verified: eight regression cases, 226 affected tests and runner typecheck passed. Committed separately before repeat review; not yet landed. prds/bears-always-on.md

- [x] 2026-11-15 07:28 UTC Fix both Settings review findings: preserve failed Instructions edits for retry, surface errors after the page closes, hold automatic updates while unsaved, and inspect the rendered main-window page in the spec. Automation build, failure/recovery/update-hold and broad navigation/save driver checks, focus guard, spec pairing and syntax checks pass. Full landing check waits for quiet Mac load. prds/gpui-settings-in-main.md

- [x] 2026-11-15 06:30 UTC Port Notes to the GPUI app: the bar button and ⌘6, the page over the main panel, the same encrypted files as the Swift app, Markdown colouring, task boxes, list typing, rename and delete, and Settings > General > Show Notes. Core notes tests (including CryptoKit both ways), all core tests and the GPUI app's 96 unit tests pass; the five Notes scenarios were driven on a mock dev app in dark and light. prds/gpui-notes.md
- [x] 2026-11-15 07:00 UTC Port Voice mode to GPUI with what it's built on, Fn dictation options and the button icons, without the bear avatar. 60 core tests pass (the Swift app's Voice tests, ported); the helper builds and lists microphones; GPUI checks clean. Real microphone and speaker test pending on Wayne's Mac.

- [x] 2026-11-15 05:35 UTC Embed GPUI Settings in the main window, with Back/Esc/Close, section links and sidebar navigation. Verified the original window and thread draft survive, instruction edits save on close/quit, recording stops, and General/Devices controls work. Automation build, direct GPUI driver, focus guard and spec pairing pass; landing and installed verification pending. prds/gpui-settings-in-main.md

- [x] 2026-11-15 04:16 UTC Verify the reviewed Connectors build: the background-outage regression and all broader scripted Connectors flows pass against the rebuilt app. Review round 2 is clean. Landing still waits for quiet load after unrelated runner test timeouts; Cucumber dependencies remain absent.

- [x] 2026-11-15 03:56 UTC Fix Connectors review finding 1: background agents.list failures log and retain the previous list, matching Swift. Added an outage fixture and behavior scenario; reproduced the old error banner and reran five Connectors rule tests plus spec pairing. Rebuilt UI regression and landing remain scheduled for quiet load.

- [x] 2026-11-14 23:55 UTC Port Connectors setup, catalog and custom HTTPS/local servers, outside-agent permissions and masked one-time keys, revoke and hidden rows to GPUI. Swift sources remain frozen. Verified: 1,022 core tests, GPUI automation build, focus guard, spec pairing, and scripted UI checks for setup/add, Grok/Notion/Slack, copy/revoke, hide/restore and pinned local trust. Dark-mode shots in `.fixtures/connectors-port/`. Cucumber dependencies are absent; the same driver was exercised directly.

- [x] 2026-11-14 09:30 UTC A project with tables among its Parts lists each table's bears on its Project tab ("Bears at <table>"). app ProjectPage.swift, Bears.swift (ProjectTable.tables(in:)); docs, bears skill, GPUI PRD. Verified: ProjectTableTests 4, TipsTests, EveryClickShowsTests.

- [x] 2026-11-14 08:55 UTC Tables show their bears: a bear's thread put in a table project seats the bear (Projects.onJoined, Tables.seatFromThread), new tables get the person.3 icon, and the Swift project page has Bears at this table (ProjectTable, TableBearsSection). Also: the done card finds a fork's PR to upstream (8732a6a7). Wayne's Head table now seats Designer and its goals say Head Bear. runner/src/projects.ts, tables.ts, main.ts; app ProjectPage.swift, Project.swift, Bears.swift. Verified: tables 7, loose-ends 10; ProjectTableTests 3, BearPickerTests, TipsTests, EveryClickShowsTests.

- [x] 2026-11-13 21:40 UTC Bears docs sync after the head bear, sidebar tiles and @ picker: guide, protocol, SECURITY, the bears skill and both PRDs say what shipped since 79ab733c and what was observed with a Codex Designer bear (image_gen saves without a card, Auto is Claude only, a pin card that looked missing; corrected later the same day: the card showed and Wayne answered it after the turn ended, so it isn't a bug). `tb bears access` now says Auto works like Ask on a Codex bear. runner/src/cli-bears.ts, docs, prds. Verified: bears 17 tests, typecheck.

- [x] 2026-11-13 18:44 UTC @ bear picker review fixes: no list for a message going to another runner, modified keys stay the composer's, Esc and lost focus keep it shut. app/Sources/Threadbear/Views/BearPicker.swift, ComposerView.swift. Verified: BearPickerTests 5, EveryClickShowsTests, TipsTests; quick check on land (57934753).

- [x] 2026-11-13 18:24 UTC @ bear picker in the Swift composer, from bears.list. BearPicker.swift, ComposerView.swift, AppModel+Bears.swift. Verified: BearPickerTests, EveryClickShowsTests, TipsTests; seen in a debug app against a dev runner (Hey @wr, Tab, Hey @Writer); Wayne confirmed it on his app (debffacf).

- [x] 2026-11-13 17:45 UTC Bear icons and colours in the Swift sidebar: ThreadSummary.bear from the runner, BearTile, and Bear Colour on a bear thread's menu; tb bears set --color. Verified: bears tests, scenarios, sync, Swift tests; Wayne confirmed the crown tile (f69b7232).

- [x] 2026-11-13 17:11 UTC Rename the chief of staff from Momma to head bear everywhere, with tb bears head; Wayne's bear moved to head-bear-d2f8 and his table to Head table. Verified: bears, mentions and tables tests; a case-insensitive grep finds none of the old name (d68c4850).

- [x] 2026-11-13 09:20 UTC Bears build wrap-up: live webhook test on the deployed backend (202, quoted Ask thread with the bolt, repeat 200, unknown 404, over 64 KB 413, Origin 403, revoked 404; hooks revoked and webhooks off after), Head Bear made on Wayne's runner with bears, tables and bear notes on for him, home patch ~/.threadbear/patches/bears.ts, prds/bears-for-mike.md and prds/bears-gpui.md. Verified: swift build -c release in app/ passed; ./check.sh --quick passed on every land. Skipped: the full ./check.sh, as load stayed between 10 and 21 from other threads all night.

- [x] 2026-11-13 08:53 UTC Mentions, tables and bear notes (experiments bears, tables, bearNotes): `@Name` and `tb bears ask` hand a message to a bear in the lower mode and bring its reply back; tables are projects with a `table` marker, a host folder and a reply cap; the librarian never files a thread into a table; opted-in bears leave one cheer or idea in Highlights. prds/bears-and-webhooks.md. runner/src/mentions.ts, tables.ts, librarian.ts, projects.ts, runner.ts, cli-bears.ts. Verified: mentions 8, tables 6, bear-notes 4, projects 61 and guard tests pass; typecheck clean.

- [x] 2026-11-13 08:45 UTC Webhooks (experiment webhooks, backend API 78): POST /hook/<key> starts an Ask or Auto thread in a folder or bear, or messages a thread, with hashed keys, a 64 KB cap, limits, dedupe, batching and scrubbing. Security check run: no confirmed findings; repeats now count against limits and the runner keeps its own hook registry. prds/bears-and-webhooks.md. convex/webhooks.ts, hookHttp.ts, http.ts, schema.ts; runner/src/webhooks.ts, sync.ts. Verified: webhooks 9 and webhooks-backend 13 tests; ./check.sh --quick passed in tb land (f570e343).

- [x] 2026-11-13 08:45 UTC Bears (experiment bears): bear folders with persona, memory, git, faces from open-bot-avatar 0.2.1, a daily memory tidy, quiet hours, access fields in the runner's bears.json, Head Bear as default chief of staff (Wayne asked mid-build), and tb bears for every management action. prds/bears-and-webhooks.md. runner/src/bears.ts, cli-bears.ts, rpc-gate.ts, schedules.ts, new-threads.ts, skills/bears/. Verified: bears 14 tests; ./check.sh --quick passed in tb land (af708f3f).

- [x] 2026-11-12 05:15 UTC Cap the updater's npm unit suite at four workers to reduce contention from Git subprocesses. runner/package.json. Verified: actual npm test script with eight fixture files never exceeded four workers; runner typecheck, 26 probe and deploy-step tests, and 3,091 active unit tests with four workers and no retries. The broader check.sh change was withdrawn after unrelated app and iPhone gates hit time limits. prds/runner-update-probe-tests.md

- [x] 2026-11-12 04:54 UTC Remove network probe tests' wall-clock assumptions using a controlled socket and mock clock. runner/test/unit/net-probe.test.ts. Verified: four focused tests, runner typecheck, and mutation checks rejecting a missing absolute deadline and missing response-size limit. prds/runner-update-probe-tests.md

- [x] 2026-11-11 Prints in Highlights and on the right-hand rail. Highlights lists the Prints a thread made; a Prints button under Files lists every Print, each with its projects or "No project", and opens it in the side pane (`PrintRows`, `PrintRow`, `PrintsList`, `BuiltinPanels.prints`). Wayne decided Prints stays an experiment. Verified: PageTests, TipsTests, EveryClickShowsTests; seen in a debug app against a dev runner with one Print in a project and one in none.

- [x] 2026-11-11 Prints round two. Ask once per Print for updates in Ask before edits (Claude adapter, `printGrants`). A reply's Print card opens in the thread's side pane, which follows new versions (`openPageHere`, `followPageVersions`, `PagePath`). Print cards on the website from `prints:list` (`web/src/print-card.tsx`, `print-fence.ts`). Scheduled refresh in the guide. iPhone parts left out on purpose. Verified: 32 adapter tests; PageTests, TipsTests, EveryClickShowsTests; 95 web tests and web typecheck; the side pane moving v1 to v2 to v3 in a debug app's state against a dev runner.

- [x] 2026-11-11 Only make Prints when I ask: `printsWhenAsked` in runner.json and Settings > General > Prints (shown while Prints is on). With it on, `create_print` after a message that names no print, chart, graph, dashboard or diagram puts an approval card up first; its description tells agents too. runner config.ts, settings.ts, cli.ts, main.ts, threadbear-mcp.ts; app RunnerSettings.swift, RunnerSettingsModel.swift, SettingsView.swift; protocol, guide, features/prints.feature. Verified: runner typecheck; 107 tests in pages, context budget, threadbear tools and experiments; app SettingsTests, TipsTests and EveryClickShowsTests; the switch seen on and off in a debug app against a dev runner. prds/prints-only-when-asked.md

- [x] 2026-11-11 Diagram Prints and read-only published Prints for outside agents landed on main at `b221756c` and pushed to GitHub. Rebased onto the publishing recovery `e8dd6683` (backend API 73, live). Verified: `./check.sh --quick` passed in 2,916 s; runner typecheck and 25 guard tests (context budget, experiments, parity, scenarios, fork view). Three desktop specs stay manual until GPUI has Prints. prds/prints-diagrams-and-agent-reads.md

- [x] 2026-11-10 20:05 UTC Publish a print (opt-in): backend API 73 (`prints` table, sync:publishPrint, sync:unpublishPrint, prints:view, prints:list), runner pages.publish and pages.unpublish with new versions following, publish_print and unpublish_print tools, Publish…, Copy Link, Open on the Web and Unpublish in both Mac menus, and the website's /p/<slug> page in a sandboxed frame. Verified: convex and web typecheck; runner pages.test.ts and runner-access tests; web tests; swift build and focused app tests.

- [x] 2026-11-10 19:41 UTC Pages renamed to Prints (Wayne picked it) in everything people and agents see: tool names (old ones kept as aliases), the ```print block (```page still draws), the app's wording, guide, protocol and experiment docs. Internals, RPC, ids and the experiment id keep "page". runner/src/threadbear-mcp.ts, pages.ts, main.ts, app Page.swift, RichBlock.swift, PageCards.swift, ProjectPage.swift, docs. Verified: tsc; pages.test.ts 16 pass; swift build; PageTests, PageFenceTests, TipsTests, EveryClickShowsTests pass.

- [x] 2026-11-10 18:34 UTC Download as PDF in both page menus (project page and the card in replies), for the newest version and each kept one: the page laid out light at 800 px in the card's locked-down view, captured whole by WebKit, cut into US Letter pages (PagePDF). app Pages.swift, PageSheets.swift, ProjectPage.swift, RichRenderer.swift, ThreadbearCore/Support/PagePDF.swift, a debug-only pagePDF automation command. Verified: swift build; PagePDFTests, PageTests, TipsTests, EveryClickShowsTests pass; a dashboard (2 pages) and a report (1 page) made through a debug app against a dev runner and looked at.

- [x] 2026-11-10 17:12 UTC Page card in replies, look B "Preview on top" (Wayne picked it in review 1df116ab): the top of the page drawn off screen, title, kind, version, age, New version, Open, Refresh and a ⋯ menu; follows new versions. app Transcript/PageCards.swift, PageSheets.swift, RichRenderer.swift, MarkdownRenderer.swift, TextKit.swift, RichBlock.swift (PageFence). Verified: swift build; PageTests, PageFenceTests, TipsTests, EveryClickShowsTests, ProjectsAppTests pass; built card compared with the B mockup in a debug app against a dev runner (~/ThreadbearThreads/page-card-mocks/B-built-in-app.png).

- [x] 2026-11-10 15:53 UTC Page kinds (chart, dashboard, report, doc, bundle), docs you can edit, delete with 7-day restore, versions, download, Refresh and Edit with Agent; a row menu and Recently deleted on the project page; a Pages section in docs/guide.md. prds/threadbear-pages.md. runner/src/pages.ts, runner/src/page-doc.ts, runner/src/threadbear-mcp.ts, runner/src/main.ts, app Page.swift, Pages.swift, ProjectPage.swift, RunnerAPI, docs/protocol.md, docs/guide.md, docs/experiments.md. Verified: `node --test test/unit/pages.test.ts` 14 pass; `swift build` clean; PageTests, TipsTests, EveryClickShowsTests and Projects tests pass; seen in a debug app against a seeded dev runner.
- [x] 2026-11-10 15:53 UTC make-page skill at `~/.claude/skills/make-page` (outside the repo): CSV, TSV, JSON and XLSX in; bar, column, line, segmented and pie charts, tiles and tables out, in a palette checked with the dataviz validator; dashboard and report pages; PDF export. Verified: `node --test test.mjs` 8 pass; dark, light and PDF looked at.

- [x] 2026-11-10 10:19 UTC Pages section on the project page: rows with title, version, age and summary; a click opens the page in a window of its own. prds/threadbear-pages.md. app/Sources/ThreadbearCore/Protocol/Page.swift, app/Sources/Threadbear/Pages.swift, Views/ProjectPage.swift, AppModel, RPCClient, RunnerAPI. Verified: `swift build` clean; `swift test --filter "PageTests|TipsTests|EveryClickShowsTests|ProjectsAppTests|ProjectsLookTests"` pass; seen in a debug app against a seeded dev runner.
- [x] 2026-11-10 09:50 UTC Pages protocol: `pages.list`, `pages.get`, `pages.setProjects`, `pages.updated`. prds/threadbear-pages.md. docs/protocol.md, runner/src/pages.ts, runner/src/runner.ts, runner/src/main.ts. Verified: `node --test test/unit/pages.test.ts` (10 pass), contracts, main, highlights and sync tests pass.
- [x] 2026-11-10 09:45 UTC Bundle report skill at `~/.claude/skills/bundle-report`: `report.mjs` runs the analyzer and builds a Split hero page (Anatomy scale figure, tiles, insights, packages, heaviest functions, Pele import chains). Outside the repo. Verified: `node --test test.mjs` 6 pass; Anatomy `lines.mjs` reports 0 floating line ends; dark, light and 390 px shots checked; both built pages load into the Pages store.
- [x] 2026-11-10 09:10 UTC Pages runner store and agent tools behind the `pages` experiment. prds/threadbear-pages.md. runner/src/pages.ts, runner/src/threadbear-mcp.ts, runner/src/main.ts, runner/src/experiments/pages.md, runner/test/unit/pages.test.ts, docs/experiments.md, docs/on-your-mac.md. Verified: `npx tsc --noEmit` clean; `node --test test/unit/pages.test.ts` 9 pass; experiments, experiment-docs and context-budget tests pass.
