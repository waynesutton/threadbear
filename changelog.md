# Changelog

## Unreleased

### Changed

- **New Thread** in Highlights now starts in the project and folder you picked, even in a second tab. Drafts in other tabs keep their own projects.

- A phone app's model picker can ask a Mac for its newest models when it opens (`phone:refreshModels`, API 226). They used to wait for that Mac's hourly read.

- Opening the model picker on another Mac's thread now fetches that Mac's newest models, Cursor's included.

- New Cursor models show in the model picker within a minute of opening it. Cursor adds models on its side with no CLI update, so they used to wait for the hourly read.

- Removed Bears, Tables and Bear Notes. Existing folders stay on disk and routines continue as ordinary schedules.

- Photos from a second Mac's threads reach your phone again. Each of your other Macs could keep 150 MB of photos in Convex, and once one was full no new photo went up. The limit is now 5 GB, which needs a paid Convex plan. Photos still waiting go up within ten minutes, unless that Mac's runner restarts first.

- Say when a Mac has stopped updating itself, and how to fix it, in Updates and `tb status`. One running a version built from uncommitted edits, or whose last update failed, crashed or never started, used to say it was up to date. Your main Mac's Updates icon shows it for your other Macs too.

- Show the project's name on threads from your other Macs, in the sidebar, above the open thread and on Watch Tower. The Projects list puts them under On other machines instead of Not in a project.

- Bring in the 25 Dec release. Commands queued with an old owner key stop when you replace the key, and passwords and keys are hidden from the notes that go with a thread to another login. Tasks is a table you sort by clicking a heading, number keys pick an answer on a question card, ⌘W closes the side panel you're in, and Plugins finds or makes a plugin from what you type. Your board columns, search, Favorites and Needs you tab stay. The table keeps the order you dragged tasks into until you pick a sort, and a heading's third click gives it back.

- Bring in the 24 Dec release. A file one agent uploads through Connectors can no longer be attached in Gmail by another agent. Ask the librarian about an open task, show tasks from views you pick in the Inbox, hide or show sections in the threads list, answer comments on lines of code in a pull request, and press ⌥⇧⌘↓ for the next thread waiting on you. The grey reason under a follow-up on the Done card is gone, as in Mike's. Project sections, the Tasks board and cloud runners stay. An Inbox task on the website opens on the Tasks page.

- Bring in the 23 Dec release. Private Live pages check access before reading anything, connector settings stay closed to other people on a shared computer, and a cloud box asks before running a repo's patches. Pull requests take replies from their panel, Tasks filters by due date, and Needs you is a badge beside a task's status. Your board columns, Favorites, photos and Linear link stay. Plugins has no shortcut here, as Tasks keeps ⌘7.

- Show the picked folder and its project in Highlights and Files beside a new thread, before the first message is sent.

- Give Needs you its own tab in desktop Tasks and Projects. Each row shows its projects and links to the conversations waiting for a reply.

- Bring in the 18 Dec release. Keep typed due times and board columns alongside the new Tasks menu. Moving a thread to another computer now resets it to Ask before edits. Claude shells no longer run in a sandbox forced by Threadbear.

- Check the local gateway name in the Connectors timeout message and use the current refresh button in tests.

- Cloud runners are Fly only again, as in Mike's Threadbear. Prime and InstaBox are out of Settings, `tb cloud`, Runs on and Experiments, and their code is kept on the `parked/prime-instabox-runners` branch. Remove a Prime or InstaBox runner before updating to this, then delete the key and cancel the plan at the provider yourself.
- Use the project page’s compact New Thread button in Highlights.

### Added

- Show only public pages or only Prints on the Live pages page. Its list has your Prints too, each once.
- Type `#` and part of a project's name to put that project in a message. The agent is told which project to read, and clicking the sent chip opens its page.
- Start a project thread, view open tasks and add a synced task at the top of Highlights.
- Mike's 16 Dec release is in. His new Tasks experiment (off by default) shows as Workspace on the left bar and at /work on the website, so your Tasks keeps its button, ⌘7 and /tasks.

### Fixed

- Cursor models from a second Mac show up on your main Mac and phone. The list had grown past the 8 KB a login could keep in Convex, so it was left out.

- Restore Cursor model choices when Cursor requires workspace trust. Keep the saved model and show its name in the picker.

- A task's due alert no longer comes up behind an open print, web panel, PDF or video. It moves beside it, and only if there's no room does the page go out of sight until you dismiss the alert.
- Mike's Tasks and your Tasks share request names; each now reaches its own store, and your task history no longer goes to Mike's.

## Added

- Check and change the sharing settings of a saved HTML copy in a Print’s Versions menu.

- A published Print's link now unfurls in Slack, X and iMessage with its title, summary and picture. Put an `og.png` (or `og.jpg`, `og.webp`, up to 5 MB) beside the print's `index.html` and it goes up with the print, served at `<site>/print/image/<slug>`. Unpublish takes the picture down too.

- Adding an InstaBox cloud runner fills the form in for you. After Test connection, Snapshot takes the box image snapshot found in your workspace, or with none, Image to import takes your Fly runner's box image, and Machine size goes to Same as the snapshot. A workspace on the Free plan is named in red under Test connection, with what to do, before you press Add.

- The Runners panel lists your cloud runners after your Macs, in the same text sizes as the Mac cards: each one's provider, its machines running and asleep, this month's cost, and the threads running on it.

- Add a cloud runner's provider cards say when each price was checked (6 Dec 2026) and link to the provider's own price list. Fly's estimate is now about $0.018 an hour for 2 GB, from Fly's $13.39 a month.

- Memory is a part of the customized Librarian page, so Dismiss and Approve for a waiting rule change no longer need Customize turned off. Place it under Layout like any other part. It sits above Settings until moved, and comes back while a rule change waits even when hidden, so the blue dot can always be cleared.

## Changed

- InstaBox cloud runners (the `instaboxProvider` experiment) were checked against InstaBox's current API reference, which changed eleven things before any real machine ran. Sleep and wake wait through every phase of InstaBox's change instead of giving up at the first. A box whose runner ended isn't restarted in a loop. A plan that can't keep a box awake is named as that, not as a wrong size. Remove deletes every leftover machine, not the first page. This month's cost reads InstaBox's usage 100 rows at a time. Setup asks for a Restricted key, and says an imported snapshot runs at 4 vCPU / 8 GB ($0.034 an hour). `docs/virtual-runners.md` has the list and how logins reach a box.

- Connectors panel now uses upstream's Connectors list and status view without the custom setup forms, catalog, Slack paste form, hide toggles, or local stdio server support, while keeping Grok Bot (Agents that use Threadbear) and in-thread approval cards.

## Fixed

- A cloud box on InstaBox or Prime can save and sleep when your backend's website is on your own domain (`CONVEX_SITE_URL`). The box's allowed network left that address out, so its save upload failed and an InstaBox box stayed awake, and billed, instead of sleeping after 10 idle minutes. Boxes made before this keep their old list: archive or delete their threads.

- Add a cloud runner's provider cards wrap their "Estimate, checked" line, so the Pricing link no longer runs over the next card in a narrow window.

- The left bar's Skills, Notes and Tasks buttons have their names under them like the others, and the bar counts them when it decides whether the window is tall enough for names.

- A Connectors gateway running on this Mac is called "This Mac" again in Settings › Connectors, instead of "127".

- Push relay registration now derives the deployment's `.convex.site` host from `CONVEX_CLOUD_URL` when `CONVEX_SITE_URL` is overridden to a custom domain, so custom HTTP Actions domains work without breaking phone push notifications.

- Settings > Pools: the Backup checkbox shows one tooltip that wraps, instead of a second one running off the window's edge. A long check result on a login row, like "Gemini doesn't report its usage", ends in an ellipsis with the full text on hover, instead of running under the Backup box.

- Check for a running background command before stopping Cursor after 20 minutes of silence.

- A project's notes draft keeps the cursor when you visit another project and come back, so typing and Command-Return carry on where you left off.

- Deleting an archived thread that was already deleted (a cloud thread whose machine and save had gone, or one deleted on another device) no longer shows "Thread not found". The sidebar refreshes and the row goes.

- Cloud threads no longer fail with "There's an issue with the selected model" when the model picker still has a Cursor or other non-Claude model: they start on the login's Claude model instead.

- Rebuild on a cloud runner in Settings > Runners rebuilds only that runner. Prime's Rebuild no longer shows Fly's steps, and with two Fly runners only the one you pressed moves to the new image. While it runs, only that runner's card shows the spinner; the others wait without looking busy.

- Settings > Runners shows each cloud runner, and the Logins and models block, as its own card with space between them.

- Fill the Prime box image field from the account and let users copy the exact image path.

- Refresh the sidebar when Archive finds a missing thread and prevent late remote updates from creating an Untitled row.

## Prints

How Prints work today, what's missing and what's next: [Prints status](https://github.com/waynesutton/threadbear/blob/main/prds/prints-status.md).

## Tasks

How the Tasks section works today (an experiment: turn it on in Settings > Experiments, then Command-7). The full how-tos are [How tasks work](https://github.com/waynesutton/threadbear/blob/main/docs/guide.md#how-tasks-work) and [How tasks work with Linear](https://github.com/waynesutton/threadbear/blob/main/docs/guide.md#how-tasks-work-with-linear).

- **Adding tasks:** type in the box at the top and press Return. Words at the end set fields: `Book the venue fri 3pm p1` is due Friday at 3 PM with Urgent priority. Paste a Markdown list to add many at once; indented items become sub-tasks.
- **List and Board:** the list groups tasks by column; the board has eight columns (Backlog, On Deck, Shaping, Building, Observing, Done, Paused, Canceled) that you can rename, reorder, add to or delete, except Building, where new tasks land. Group by project, sort, wrap columns and set a background photo.
- **A task's page:** status, priority, due date and time, project, sub-tasks, links, pictures, attached Prints, comments and activity, plus the project's recent threads and Prints. J and K step through tasks.
- **Reminders:** a task due at a time sends a Mac notification, and optionally an email or Slack message. Due tasks also show in Scheduled.
- **Send to Thread:** starts a thread from the task's title and note in its project's folder, with a link back. Agents can read and change tasks with their task tools.
- **Favorites:** Option-F, the star on a task's page or the ⋯ menu. A favorite shows at the top of the list and as the board's first column, and stays in its own column too.
- **Keys:** on the list and board, C adds a task; S, P and Shift-D open the status, priority and due date pickers; Command-Shift-D removes the due date, Command-Delete deletes, Shift-R renames, Control-Shift-I edits the description, Command-Z takes back the last change (moving a task to Done by any route, deleting, unlinking). The app's own shortcuts always win.
- **Linear (optional):** with Linear connected in Connectors, the Tasks toolbar has a Linear menu for both directions, including a list of open tasks to send without opening them. Send to Linear makes an issue in the team and project you pick, Add from Linear brings issues in as tasks, and Link to Linear issue ties a task to an existing one. Synced tasks copy status, priority, due date, title and comments from Linear every 1, 6, 12 or 24 hours, with no tokens spent. Without Linear, none of it shows.
- **Web:** your private `/tasks` page shows and edits the same tasks, with Linear chips and favorite stars.

## [Unreleased]

### Added

- Press ⌘, again (or click the gear again) while Settings is open to close it and go back to where you were, the same as Back. GPUI app.
- InstaBox (instabox.sh) is a third cloud runner provider beside Fly and Prime, as an experiment that is off by default (`instaboxProvider` in Settings > General > Experiments, with `virtualRunners`). Settings > Runners > Add a cloud runner has an InstaBox card with a six-step guide, links to its API keys and plans pages, Test connection, snapshot, machine size and outbound network, and a copy button on the one terminal command. The runner's row adds Update image, Rotate key and this month's cost. `tb cloud setup|test|check|rebuild|cost|rotate|remove --provider instabox` does the same from a terminal. It needs an InstaBox workspace on Pro or higher, because the free plan pauses an idle machine after 30 minutes. Tested against a fake InstaBox API only so far, not a real account. Setup steps are in docs/virtual-runners.md.
- On an options review board, ⌘+ and ⌘- zoom in and out round the middle of the window, and ⌘0 shows every option again. The hint under the board mentions the keys. GPUI app.
- Drag the Notes tab beside a thread or into its own window. Notes remembers where you put it.

- Updates now lists Terminal tabs with a running foreground program under Running terminals (and in the right-click popover when an update is ready), with each row opening that terminal on click. Choosing Restart to Update asks first before stopping running terminal programs. GPUI app.
- Code blocks in replies have a save icon beside Copy. It opens the save dialog in Downloads with a name from the block (the file name the agent gave, or `untitled` plus the language's extension, like `untitled.tsx`), saves the code as it reads and shows it in the Finder. GPUI app.
- Notes: the bin beside a note's title is now a … menu with Save as Markdown (⌘⇧S), Copy as Markdown, Save All Notes to a Folder, Keep a Markdown Copy and Delete Note. Keep a Markdown Copy asks first, then keeps a readable .md file of every note in ~/Documents/Threadbear Notes (or a folder you pick) as you type, renaming and removing files with their notes. Notes are still only kept encrypted unless you turn it on. GPUI app.
- Tasks' quick-add box reads words at the end of a title as fields: a day (`today`, `tomorrow`, `fri`, `next mon`), a time (`3pm`, `9:30am`, `15:00`, `noon`) and a priority (`p1` to `p4`, or `!urgent`, `!high`, `!normal`, `!low`). `Book the venue fri 3pm p1` adds "Book the venue", due Friday at 3 PM, Urgent. A line under the box says what Return will set first. Only words at the very end count, so "Fix the Monday report" keeps its Monday. On the Mac and the web `/tasks` page.

- The new-thread box's + menu has a Project section under Folder: your busiest projects, the picked one first, and All projects… when there are more than five. Picking one starts the thread in that project and its first folder, with the "In" chip, as New Thread on the project's page does, and keeps what you've typed. Picking it again takes the thread back out. Only for new threads on this Mac.
- Brought in Mike's release of 28 November (`release/2026-11-28`). Files, folders and pull requests now open as dock tabs beside Highlights, with your Replace, Replace All and folder search kept on top. Highlights shows project progress, open tasks, GitHub checks and pull request reviews. Security fixes catch deploy and admin keys by name even without digits, cap tool image size and work, and require approval before a limited thread steers a thread with more access. This copy's own backend API numbers moved from 106 to 117 up to 114 to 125, after Mike's 106 to 113, and bear tables now stand on their own without project parts.
- Show Panels (`togglePanels`) is back on Mike's default shortcut `⌥⌘P` in the desktop app (Collapse Sidebar stays on `⌥⇧⌘B`).
- Brought in Mike's release of 27 November. It adds project coordinators as an experiment: a project gets one agent that keeps its goals, state and notes current, hands routine work to helpers you don't see in the inbox, and shows tasks and decisions on a project home with Conversation, Activity, Tasks and Threads tabs. It also brings a model picker grouped by pool and provider, sidebar sections you can drag into your own order, code reviews shown as checklists, smoother scrolling on ProMotion screens, and a Usage hint when a reset would give you more room. Its security fixes stop a compromised cloud box from turning off other threads on its login, put small size limits on public relay requests, and stop a limited thread on Windows from making itself a runner's owner.
- Project coordinators is on for you in Settings > General > Experiments. Open a project's page and choose Add a coordinator to try it. The print "Coordinators and bears, side by side" compares it with bears and tables, feature by feature.
- With Mike's release, the review board and end_turn up front are standard, so their switches are gone, and the Canvas page is taken out. This copy's own backend API numbers moved from 100 to 111 to 106 to 117, after Mike's 100 to 105.

- Settings > General has a search bar at the top, above Appearance, that filters sections and rows by name, description and choices, including Experiments toggles such as Clearer completion and fork settings such as New thread box.
- Removed the Plan board experiment from the app and Settings, and parked its commits on `plan-board-parked` (`plan-board-final`).
- Settings > General > Appearance has a Theme row with three pictures: Stock, Harbor and Squall. Stock is the usual look and stays the default. Harbor is charcoal with blue-slate code blocks and a sea-blue accent, light or dark. Squall is blue-grey with a steel-blue accent and always dark. A theme colours the window, cards, menus, code and the Terminal, and the first accent dot becomes the theme's own accent. The website's gear menu has the same three. The choice is saved as `palette` in `desktop-settings.json`.
- Settings > Runners has a Cloud runners section. Add a cloud runner… sets up Fly from one org token, or from flyctl's own sign-in: it makes the Fly app, saves the token and keys to your backend, builds the box image, makes the runner and tries a test box, showing each step as it goes. Afterwards the section lists each cloud runner's box size and threads, with Check again, Rebuild and Edit…. `tb cloud setup`, `check` and `rebuild` do the same from a terminal. Needs the `virtualRunners` experiment and flyctl.
- Fixed: Use flyctl's sign-in in Add a cloud runner failed at Fly token works with a 401, because the runner cut the token flyctl made to 300 characters. It now keeps the whole token.
- The Add a cloud runner sheet no longer shows Daytona and E2B as later providers. It sets up Fly only.
- Fixed: Use flyctl's sign-in in Add a cloud runner looked like it did nothing: it only greyed the token field and waited for Add. It's now Set up with flyctl's sign-in, and one press starts the setup.
- Fixed: a cloud runner's setup failed at Test box with "manifest unknown" right after building the image, because Fly takes a few seconds to see a new image. It now waits for it, up to a minute. Image follows main also stopped warning that flyctl couldn't make the image's own token: an org token can't make tokens, so flyctl's own sign-in makes it.
- The Add a cloud runner window starts with Before you start: the two commands to run in Terminal (brew install flyctl, fly auth login) when flyctl isn't on the Mac or signed in.
- Fixed: cloud runner setup's Image follows main step now sets the GitHub settings on your checkout's own repo (its origin). In a fork with Mike's repo as a second remote, gh could pick his. A second Save no longer makes another Fly token when they're already set.
- Settings > Runners shows each month's Fly cost under Cloud runners: This month, how long the boxes ran and the amount, with a refresh button. The runner works it out from Fly's record of each box's starts and stops at Fly's list price, because Fly has no billing API. It asks Fly once when the tab opens or you press refresh, and never uses an agent.
- Fixed: a cloud box never went to sleep, so it ran (and cost) until archived. Its save stops every process the thread started first, and it counted Linux's own kernel workers among them; they can't be stopped, so every save was refused with 'processes wouldn't stop'. Kernel threads are now left out.
- Fixed: a cloud machine started for a thread whose last machine stopped before saving never slept. It had nothing to restore, so every save it was asked for failed with "The box's thread isn't here", and it ran until its 8 hours for the day were up. It now makes the thread again under its title, with a note that its earlier messages are gone, saves it and sleeps; the next message carries on from there. Cloud machines get this after the next Rebuild in Settings > Runners.
- Fixed: archiving a cloud thread on mobile whose machine was already put away (shelved, archiving, destroying, gone or expired) left the archive command pending and brought the thread back into the mobile inbox after 30 seconds. The backend now finishes that archive command and moves any stale mirror row out of the inbox, `archiveBox` moves it too, and `deleteThread` deletes a box that is already put away even when its mirror row is still inbox.
- A cloud thread's chips under the message box now say where it runs and on which login: Runs on reads "Cloud (Fly)" rather than the machine's id (e82d4d91b721d8), the sidebar row says Cloud (Fly) too, and the login menu shows the login its cloud token is for, with that login's full model list, rather than "No accounts yet".
- An archived thread on a cloud runner can now be deleted from the app: its trash button and Delete… in the row menu work, and the dialog says it removes the chat, its saved copy and its cloud machine. Before, Delete was greyed out with "Delete it on Cloud (Fly)", which isn't a Mac, so the thread sat in Archived for 28 days. A cloud thread that isn't archived yet says "Archive it first, then delete it." An archived one whose unarchive failed (its machine couldn't start) can be deleted too. Deleting one straight after archiving it works too: its machine stays up for a minute after Archive, and Delete said "Archive it first" until it went. Delete now puts the machine away itself.
- The cloud folder warning under the new-thread box now names the folder and why it can't be used, and points at the + menu, the one place to change it, with the "Starts in <folder>" line kept above it: "waynesuttonai isn't a git repo, but waynesutton-ai inside it is. Press + and pick that folder." The Choose folder… and Use This Mac buttons under it are gone.
- Fixed: a thread on a cloud runner started its box, cloned the repo and ran, but its replies never showed: the box tried to send this Mac's list of logins to the backend, which a box's key may not do, and that refusal held its messages back behind it. A box now sends only its own thread.
- Fixed: Edit… and Save on a cloud runner rebuilt the box image every time, and failed at Box image when Fly's builder dropped the connection ("read: operation timed out"). Setting up again now skips the build when the image is already on Fly (Rebuild still makes a new one), and a build that loses the connection tries again twice before saying it's Fly's side.
- A new thread set to run on Cloud (Fly) from a folder that isn't a GitHub repo now says so under the message box before you send, in yellow: "Cloud (Fly) works in a folder that's a GitHub repo. Pick one in the folder menu, or switch Runs on to This Mac." Send waits until the folder or Runs on changes, and the Runs on menu adds "needs a GitHub repo folder" beside it. Before, the thread failed after sending.
- Settings > Runners can remove a cloud runner: Remove… asks first, then takes it out of Runs on and clears the Fly token and app from your backend. Its threads must be archived first. The Fly app stays on Fly unless you tick Also delete the Fly app, which deletes it with its boxes and image. `tb cloud remove [--delete-app]` does the same from a terminal.
- Tasks have Favorites: add a task from its ⋯ menu, the star on its page or Option-F, and it shows under Favorites at the top of the list and as the board's first column while staying in its own column. The list and board also take Linear's keys for what tasks have: C for a new task, S, P and Shift-D for status, priority and due date pickers (type to filter or press a number), Command-Shift-D, Command-Delete, Shift-R and Control-Shift-I. The app's own shortcuts always win.
- Tasks can go to Linear when Linear is connected in Connectors. Send to Linear makes one issue in the team and project you pick, with sub-tasks as a checklist and the task's pictures uploaded. Add from Linear brings issues in as tasks, and Link to Linear issue ties a task to one that exists. Tasks you keep in sync copy status, priority, due date, title and comments from Linear every hour (or 6, 12 or 24 hours), with no tokens spent. Without Linear, Tasks is unchanged.

### Fixed

- Settings > Runners > Cloud runners now shows each cloud runner as its own block, with its threads, this month's cost, its last check and its buttons. A setup that didn't finish for another provider (for example adding Prime without an image) shows under its own heading with Try again… and Dismiss, instead of putting red steps and "Needs a look" on a Fly runner that was fine. A new Logins and models block explains how a cloud thread gets its Claude login, cloud token and model. GPUI app.
- The Cloud runners section in Settings > Runners no longer goes missing when you open it just after the runner starts or reconnects. It now keeps checking every few seconds while the tab is open, instead of staying hidden until you reopen Settings. GPUI app.
- Reopen Terminal with Command-J after hiding it, keeping the same shell running.

- Fill desktop backgrounds to the page edges at any app zoom.

- Restore sign-in discovery alongside Usage refresh after the 20 November merge, and include new deployment helpers in the isolated deploy tests.

- make-print's screenshot check captures the whole print, not just its first chart.

- Clicking a file link that shows it in Finder no longer crashes the GPUI app.

- Automatic Still open cards can omit PR reminders for selected GitHub owners while retaining local-work warnings.

- Task list sections leave a gap before the first row so its hover area stays clear of the toggle.

- Composer pictures wrap within the Mac message box and scroll after three rows, keeping later attachments reachable.
- Tasks boards scroll horizontally between sidebars; list completion controls have more room, and board task entry fields are taller. Print web links open in the browser, and delete confirmation accepts Return or Escape.
- Embedded Print and Git pages follow the app appearance, including changes while the panel is open without reloading.

### Removed

- Late answers experiment. It was never turned on and no tool card ever expired, so an expired card is simply closed again.
- GPUI Notes microphone and Use with Notes setting. Thread Voice, keyboard dictation and Pause before sending remain available.

### Added

- Tasks boards start on eight columns: Backlog, On Deck, Shaping, Building, Observing, Done, Paused and Canceled. Rename or delete any but Building, where new tasks land; a deleted column's tasks move to one that means the same.
- A bear's photo shows on its threads' tiles in the sidebar too (GPUI app).
- Bears & Tables makes bears and tables itself: **New** in each section, with a photo, the bears at a table and the project it's part of. Right-click adds Change in a Thread…, Tables & Projects… or Bears & Project…, and Set Photo… (GPUI app).

### Changed

- Prints, Bears and Tables sidebars each have search, visible selection controls and bulk Archive/Delete actions. Prints archived on this Mac can be restored without changing their files or shared links.

- Tasks appearance controls use an icon, photo sliders and an explicit List/Board default. Wrap Columns keeps every board column on the page.
- Notes offers Sans and Mono text with size controls and line numbers. Existing Serif choices fall back to Sans.
- Generated Prints uses updated light/dark dashboard and report layouts, metric changes and compact charts. Published Prints offers System, Light and Dark themes.
- Scheduled follow-ups in the GPUI transcript start collapsed, with Show details and Hide details. Expanded instructions use selectable, left-aligned Markdown; the agent still receives the original message.
- Tasks adds keyboard navigation, deletion confirmation, renamed and custom columns, and Send to thread with a link back to the created thread. Boards scroll within narrow windows and phones. Appearance uses Light/Dark with matching text; native photos are read by the picker’s app before upload and downloaded for display. The project-page Tasks tab matches Project typography. Requires backend API 86.

- Desktop CI has 60 minutes on Linux and Mac, and 90 on Windows, to finish tests, the release build and artifact upload.
- Tasks opens on a quick-add list: type a task, press Return, tick it off. Done tasks leave the list with Undo. The board gains a Doing column, title-only cards and drag to reorder columns, list sections and project groups. Each task has a ⋯ menu to add a note, move it to a project or change its status. The web photo picker is a real button now. Focusing a task field returns keyboard control from web panels to the app.
- GPUI Settings opens inside the main window. Back, Esc or Close returns to the previous view with its thread draft intact.

### Added

- Tasks with a due date show in the Mac app's Scheduled view under Tasks due, soonest first, with overdue in red and today in amber. Click one to open it in Tasks while the Scheduled list stays beside it. The Scheduled page lists the five soonest under Upcoming tasks and adds Tasks due, Tasks due today and Tasks overdue tiles.

- Search Prints by title when attaching one to a task. Bears & Tables menus add Open, Edit, Show in Finder, Copy Folder Path and Refresh.

- Task detail pages with priorities, due dates, sub-tasks, links, image attachments and activity/comments, backed by API 87. Project-related threads and Prints appear in the detail page; Highlights can add a task.
- Native Bears & Tables management with rename, right-click actions and multi-selection deletion. Prints supports multi-selection for project assignment and confirmed deletion.
- GPUI desktop: ⌘Z brings back archived threads, newest first, up to the last seven, outside a text box or in an empty message box. The Archived note has an x and goes away with a sideways trackpad swipe.
- Clearer thread completion experiment: task progress across turns on the composer card, separate runner loose-end checks, and neutral action buttons with an amber left edge. Archive remains manual. Mirror support requires backend API 85.
- GPUI Voice waits 1.5 seconds before sending, so a short pause mid-sentence doesn't cut you off; Settings > Voice & Audio > Pause before sending changes it.

- Tasks experiment: account-synced tasks with a quick-add list, four-column board, explicit default view, projects and backgrounds on desktop (⌘7) and the authenticated web page. Deployed and verified in the installed desktop app.

- Customize in the GPUI app: Settings > General > Look turns on Customize for the Librarian and Scheduled pages and a background photo behind the main window, as in the Swift app. The Librarian panel has the greeting, your picture or none, a background photo you drag into place and fade, the quote of the day, the layout, the title parts, the numbers, and the GitHub and Threadbear activity calendars. What you set in the Swift app comes across the first time, with its pictures.
- Notes in the GPUI app: the bar's Notes button and ⌘6 open your notes over the main window, the same encrypted notes the Swift app keeps. New Note, rename, delete, coloured Markdown, task boxes you tick with a click, and lists that carry on when you press Return. Settings > General > Show Notes hides them and keeps them.
- Voice in the GPUI app, behind the voiceMode experiment: a microphone button beside Send to talk with a thread out loud and hear its replies, spoken yes or no for plain command cards, hold Fn (or Shift Fn, Fn Space, Fn Control) to dictate into any text box, and Settings > Voice & Audio for the icon, keys, voice, speed, language and microphone. No bear avatar.
- The GPUI Connectors panel can set up a gateway, add services, connect outside agents with masked key fields, hide and restore rows, and review pinned local-server commands before adding them.
- Bears share one unattended worker across routines, webhooks and mentions, with a separate reply for each mention. Memory rules track prior reports and unfinished tasks; `tb bears refresh-rules` updates existing bears without replacing their personas.
- Built-in Claude memory tidies use Auto after direct creation or an authorized refresh; Codex and agent-created bears keep Ask. Empty runs can request a quiet finish without hiding useful reports or unfinished work.
- Late answers, an experiment: answering a tool card within a day of expiry resumes the work once, without replaying the call or widening access. The deliberate late-answer button remains planned for GPUI.
- A background picture can be an animated GIF, in the main window (Settings > General > Look) and behind the Librarian, Scheduled and Projects pages. It plays, and holds still with Reduce Motion on. Swift Mac app only.
- A project with tables among its Parts lists each table's bears on its own Project tab.
- A table's project page lists the bears at it, a bear's thread put in a table seats that bear, and new tables get a three-people icon.
- `tb bears access --auto` on a bear that runs on Codex says Auto works like Ask there.
- Typing @ in the message box lists your bears as you type; picking one writes its name, so the message goes to that bear too.
- A bear's threads show its icon on its colour in the sidebar, and Bear Colour on a bear thread's right-click menu picks the colour.
- Bears, an experiment: named teammates like Researcher or Writer, each a folder with its own persona, memory, face and routines. Head Bear is made first, as chief of staff for the rest. Manage them with `tb bears`.
- `@Name` in a message, or `tb bears ask`, hands the message to a bear, and its reply comes back to the thread that asked. A bear never gets more access than the thread that asked it.
- Tables, an experiment: a group of bears around one goal, talking in one thread you can read, with a cap of 6 bear replies per message.
- Webhooks, an experiment: a secret URL on your own backend that starts a thread in a folder or bear (Ask or Auto, never Full access) or messages a thread. Bursts become one run, and repeats are dropped.
- Bear notes, an experiment: a bear you opt in can leave one short cheer or idea in Highlights when it's earned.

### Fixed

- Failed Instructions saves remain visible after leaving GPUI Settings, keep the edit for retry while the app is open, and hold automatic restarts until saved.

- A temporary outside-agent list failure in the GPUI app keeps the last list and logs the error without repeatedly showing a banner.
- Shared bear workers now enforce a mention sender's sandbox boundary and preserve routines' explicit login, pool, model and effort choices. Late answers retry a partially saved turn without losing the answer or duplicating its message.
- Network probe checks no longer fail runner updates just because a busy Mac delays test execution.
- Runner updates run at most four unit-test files at once, reducing contention on busy machines.

### Added

- Show in Finder on every Print menu, and the whole Print menu, Delete included, on a right-click in Highlights and the rail's Prints list.
- Todo list and kanban board Prints: click an item to tick it, or a card's arrow to move it to the next column. Each click saves a new version, and Edit Text edits the Markdown underneath.
- Only make Prints when I ask, in Settings > General > Prints. Prints stay on, but a thread asks before making one your message didn't ask for.
- Open on a reply's Print card opens it in the thread's side pane, which moves to each new version as it's saved.
- Print cards in replies on the website: published ones open their page, the rest say they're kept on the Mac.
- The guide covers keeping a Print fresh on a schedule.
- A Prints section in a thread's Highlights, and a Prints button on the right-hand rail under Files that lists every Print with the projects it's in.
- A Convex insights report: ask for one and make-print turns `npx convex insights` into a dashboard of write conflicts and read-limit warnings from the last 72 hours, or an all-clear report when there are none.
- A Convex API map: "map my Convex API" turns `npx convex function-spec` into a dashboard of every function and HTTP route, public or internal, with missing validators first.

### Fixed

- Wide diagram Prints stay readable: past the page's width a diagram uses the whole window and scrolls sideways, never drawn below 70% of its size.
- The built-in make-print's commands ran but did nothing once installed under Application Support. They work from any folder now.

### Changed

- Prints have a new look in dark and light: neutral near-black and white, larger titles, calmer type, dotted links and quieter borders, using the system font so nothing extra loads. The bundle report lost its gradient.
- make-print and bundle-report ship with Threadbear as built-in skills, so every install can make Prints. The saved Print style moved to `~/.config/threadbear/print-style.json`, so a skill update keeps it.
- In Ask before edits, a thread asks once per Print for updates instead of every time (Claude threads).

## 2026-11-11

Landed on main at `b221756c` and pushed to GitHub. Prints are still the `pages` experiment, off by default.

### Added

- Create diagram Prints from Mermaid source, edit their text, keep versions and download the source and SVG.
- Let outside-agent keys with read-all access list and read published Prints in bounded pages, without access to local unpublished Prints or any Print write operations.
- Behavior specs for diagram editing, invalid edits and project assignment in `features/prints.feature`, run by hand until the GPUI port has Prints.

### Changed

- Print cards use a solid native surface without a preview fade; diagram previews follow Threadbear's light and dark palettes.
- Prints were rebased onto Mike's 2026-11-11 release, keeping his new menu icons.

### Fixed

- Publishing, the Return key on the oldest waiting card and the Print wording in tool replies came back on main (`e8dd6683`) after they were lost when main was replaced with GitHub's merge of Mike's release.

## 2026-11-10

### Added

- Prints (called Pages until this day): stored, named, versioned pages a thread makes, in a project or none. Kinds: chart, dashboard, report, doc and bundle.
- A Print card in replies that follows the newest version.
- Prints on the project page, with Refresh, Edit with Agent, Edit Text for docs, Download, Versions, Projects and Delete with a 7-day restore.
- Download as PDF for the newest and each kept version.
- Publish a Print to your own Convex backend (API 77), opening it on the phone, the website's `/p/<slug>` page and for anyone with the link. Unpublish takes it down.
- The make-print and bundle-report skills.

### Changed

- Pages renamed to Prints everywhere people and agents see it. The old tool names and the page fence still work.
