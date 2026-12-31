# Runner protocol: Highlights, panels and connectors

Part of the runner protocol. [docs/protocol.md](../protocol.md) has the rules for all of it and which file each section is in.

## Highlights

The Mac app's right-hand rail (like VS Code's secondary side bar) has a
button per panel, the plugins' panels that are in no thread at its foot, and Highlights at its head: what a
thread has made, shared and pinned for Mike, so it doesn't scroll away
with the transcript.

```ts
type HighlightKind = "file" | "link" | "pr" | "commit"
type Highlight = {
  id: string            // "<kind>:<path, url or sha>"
  kind: HighlightKind
  title: string         // the file's name, a link's text (else host and
                        // path), "owner/repo#12", a commit's first line.
                        // Never GitHub's title for a PR (see Pull requests)
  url?: string          // link, pr
  path?: string         // file: absolute
  how: "pinned" | "written" | "opened" | "mentioned" | "created" | "committed"
  note?: string         // a pin's reason, in the agent's words
  show?: true           // no longer sent: an older runner's pin asked to be shown
  sha?: string          // commit: short sha
  branch?: string       // commit
  pushed?: true         // commit: a later git push in the thread sent its branch
  watched?: true        // pr: its auto-fix wand is on
  seq: number           // the event it was first seen in (a pin: lastSeq then)
  lastSeq: number       // the latest event that mentioned it
  at: string            // when it was first seen
}
type ThreadHighlights = {
  highlights: Highlight[] // pins first, then the rest newest first: at
                        // most 80 (pins are always kept)
  edited: string[]      // files the thread edited, absolute, newest first,
                        // at most 200
  brief?: { text: string; at: string } // the librarian's line on where
                        // the thread is up to (see Projects)
  completion?: ThreadCompletion // the agent's task ledger (Clearer
                        // completion), while that experiment is on: the
                        // same list the done card shows, kept after Mike
                        // replies and after archiving, for the Tasks section
  runs?: CiRun[]        // GitHub Actions runs its pushes, dispatches or re-runs set off
}
type CiRun = {
  id: string            // "run:<GitHub's run id>"
  workflow: string
  status: "queued" | "running" | "passed" | "failed" | "cancelled" | "skipped"
  url: string
  sha: string           // short
  branch?: string
  event?: string        // push, pull_request, workflow_dispatch...
  at: string            // when GitHub made it
}
```

The runner finds them in the thread's events, with no model, the first
time a client asks and then from where it got to:

- **Files written**: a `Write` (or Codex file change) of something Mike
  would look at rather than code: `.md`, `.html`, `.pdf`, images, video,
  `.csv`, `.txt`. Code goes in `edited`.
- **Opened**: each file or URL a command passed to `open` (`open -a App`
  skips the app). A relative path is taken from the thread's folder and
  must exist.
- **Mentioned**: links in an `assistant.text` (Markdown links and bare
  URLs) and absolute or `~/` paths of files that exist (in a link or in
  backticks). A GitHub pull request's URL is a `pr`. A URL over 2,000
  characters isn't one.
- **PRs created**: pull request URLs in the output of a command that ran
  `gh pr create`.
- **Commits**: the `[branch sha] message` line `git commit` prints. A
  later `git push` that prints `a..b branch -> branch` (or `[new branch]`)
  marks that branch's commits `pushed`.

**Pins.** An agent pins with the `pin` tool: `{ path? | url?, title?,
note?, show? }` (a path relative to its folder is fine; it must exist;
a url is at most 2,000 characters).
A pin of something already found is the same item, now pinned. `show`
asks the app to open it in the pane, so an agent shows Mike a mockup
there instead of running `open`. It's a `panelRequest` (see Showing
panels) with `panel: "highlights"` and `highlight` naming the pin, so it
opens when Mike is looking at the thread, now or later, and every pin
with `show` asks again: the same page pinned after an edit comes up
again. (It was a `show` flag on the item until 8 Nov 2026, which the app
only acted on the first time it saw it, and never for a thread it hadn't
fetched yet.) The app opens the pin as a file panel beside Highlights, fetching
the thread's highlights first if it hasn't got that one, then calls
`threads.panelShown`; one that's gone opens Highlights. The tool waits
up to 2 seconds for that, as `show_panel` does, and says which. Only the pane: a file shown this
way never opens in its app (a project file included), and a link only
opens by itself if it's a web page, where a click on it would go. `unpin { id }` takes one off
again. The tools' descriptions say when to use them.

The Windows desktop app refuses network shares and device paths before
probing a local file, including a hover card or file search. Its resolver
checks each link or junction without following it, refuses mapped network
drives, and holds checked names against replacement while
resolving. It normalizes dot segments before following links and refuses
ambiguous names ending in a dot or space. Local links to local files keep
working. Windows reads its local file previews and folder listings under
this guard, without asking the runner to resolve the raw path again; unsafe
child links remain visible by name without probing their targets. Local
pictures are decoded from a guarded byte snapshot in the background. Reads,
directory enumeration and editor saves reuse checked handles; ordinary
writers can keep a log or document open while it is previewed.
Folder thumbnails use guarded bytes too, and omit rows whose size couldn't
be checked. A Windows drag also checks the volume and file ID, so a hard
link swapped in at the same path isn't the file that was grabbed.

**The brief.** The librarian's look (see Projects) also answers with a
line or two on where the thread itself is up to, kept on the thread and
sent as `brief`. No extra model call: it's the same look.

### Worktrees

A repo can ask for each new thread to get a git worktree of its own
(docs/thread-worktrees.md has the why and the details). Its
`.threadbear/worktree.json` says so:

```json
{
  "setup": "./scripts/setup.sh",
  "check": "./check.sh --quick",
  "teardown": "./scripts/teardown.sh",
  "keep": [".build"]
}
```

- `setup` runs in the new worktree before the first turn; optional (one script
  and plain words: see "Trusting a repo's worktree setup").
- `check` is run by `tb land` before main moves; optional.
- `teardown` runs in the worktree's root when the thread is archived or deleted,
  before the cleanup; optional (as setup).
- `keep` is folders inside the repo (relative, no `..`) kept between threads, so a
  build cache survives; optional (see below).

The nearest one in the thread's own folder chain wins; one in the home folder
and project folders' never count. The repo is the
git toplevel of the folder holding `.threadbear/`, and its main checkout
is the one with `main` checked out. A malformed one (not an object,
a `setup`, `check` or `teardown` that isn't a command, or a `keep` that isn't a non-empty list of relative folders inside the repo) is the file's `error`.

A new thread in such a repo (from `threads.create`, `create_thread` or a
schedule, unless `worktree: false`) gets, before its first turn starts:
`git worktree add -b thread/<id8> <parent>/<repo>-threads/<id8> main` from
the main checkout (`<id8>` is the thread id's first 8 characters; with `keep`, a spare is reused or a new `<repo>-threads/slot-<n>` is made, which outlives the thread, as docs/thread-worktrees.md says), a `cwd`
in the same subfolder of it, `setup` run in its root (an `action.run` with
`trigger: "worktree.setup"`, under the first turn; a failure is shown and
the turn goes on; on Windows its agent is asked to run it instead, see
"Trusting a repo's worktree setup"), and a few lines in the agent's appended system prompt
saying where it is and that `tb land` puts it on main. If the worktree
can't be made (a leftover folder or branch of that name, no checkout on
`main`), a `system.note` says why and the thread starts in the folder
asked for. The summary carries `worktree` from then on.

`tb land` rebases first (refusing straight away on a conflict), then takes
an OS lock at `threadbear-land.lock` in the repo's common git directory,
rebases again on the main it finds, and holds the lock through the check
and fast-forward. The CLI reads worktree.json's check after rebasing.
Other landings of that repo wait, even from
other CLI processes; exiting releases it. Those waiting are queued in
`threadbear-land-queue/` there, and the next holder checks them all
together with its own and lands them at once (docs/thread-worktrees.md,
"Landing together"). A failed grouped check prints its exit code and the
last 40 lines of output (up to 8,000 characters) before retrying smaller
groups; it only refuses an individual landing if that landing's own check
fails. A worktree.json that can't be used,
or a check that changes the branch or leaves changed or untracked files,
stops the landing.
The Land command action has an hour for its wait and check, rather than
the usual ten-minute command limit. The fast-forward names the checked
commit, so it cannot pick up a later, unchecked branch tip.

Hand-merges from borrowed worktrees also take this same lock before
rebasing and checking, and keep it through the fast-forward. A plain git
merge does not take the lock; it can invalidate a queued landing's check.
Rebased combinations always need validation again, even if the changed
files do not overlap. See docs/thread-worktrees.md for the command.

`tb land`, in the worktree, refuses with uncommitted changes, rebases on
main (a conflict aborts and names the files), runs `check`, then
`git merge --ff-only` in the main checkout (refused, and nothing changed,
if main's own uncommitted changes are in the way) and prints what landed.
It pushes only in a repo listed in runner.json's `pushAfterLanding`
(docs/thread-worktrees.md, "Syncing main with GitHub"). `--dry-run` stops
before main moves.

When the thread is archived or deleted, `teardown` runs first in the
worktree's root, whether or not the branch landed (an `action.run` with
`trigger: "worktree.teardown"`, outside any turn; for a deleted thread only
a notice if it didn't run or failed). It has the action timeout, past
which it's ended (SIGKILL if SIGTERM doesn't do it), and a failure is
shown but doesn't stop the cleanup. It runs once per archive, and only
while the folder is still the thread's own worktree on its branch, not a
link to somewhere else. Then a
worktree whose branch is on main
(or has nothing of its own) is removed with its branch; otherwise both stay,
with a `system.note` saying how to land or drop them. A thread whose
worktree was removed gets a fresh one with its next message, made from main
as a new thread's is (same branch name, its setup run), with a note;
only if none can be made (no worktree.json asks for one, or making it fails, which
is said) does it carry on in the main checkout. One whose
worktree stayed carries on in it, and its next turn says (to Mike and the
agent) that the teardown ran, so what setup made may be gone.

## Showing panels

An agent puts one of the app's panels in front of Mike with the
`show_panel` tool, `{ panel, where? }`, when what he should look at is a
panel rather than a file or a link (those are `pin` with `show`). It opens
the panel, or brings it to the front wherever Mike put it. It never moves
or resizes a panel that's open: Mike's layout is his.

`panel` is `highlights`, `browser` (`threadbear.browser`) or `patches` (Setup and hooks, only when
the thread's folder has either), one of the thread's `panels` by id or title (any case),
or `usage`, `updates` or `connectors` (the app's Usage and Updates
panels, and Settings > Connectors, which was a panel until 11 Dec 2026).
`reload: true` loads a
web panel's page afresh as it's shown, for an agent that has just changed
it (a page served from its folder, say). `where`
says where a closed one opens: `tab` (a tab beside the thread, which
closes again when the main panel moves on, as a review's does), `left`,
`right`, `top` or `bottom` (along that side of the window), or `window`
(a window of its own). Without it, a closed panel opens where the app
would put it: a thread's panels beside its other open ones, else down
the right; Usage, Updates and Connectors under the threads list. An open panel
ignores `where`.

```ts
type PanelRequest = {
  id: string            // the request's own id
  panel: string         // "highlights", "patches" (Setup and hooks), "usage", "updates", "connectors", or one of the thread's panels' ids
  title: string         // the panel's name: "Highlights", "Convex"
  where?: "tab" | "left" | "right" | "top" | "bottom" | "window"
  highlight?: string    // pin with show: the pin to open (panel is "highlights")
  reload?: true         // show_panel's reload: a url panel's page is loaded
                        // afresh (from its own address) as it's shown
  at: string            // when the agent asked
}
```

The runner checks the name (an unknown one is the tool's error, listing
what the thread has), keeps the request on the thread as `panelRequest`,
replacing an older one, and sends the summary. The app shows it once Mike
is looking at the thread: the app is in front and the thread is the one
in the main panel (a thread open in a panel of its own doesn't count, as
the side panels follow the main one). That's straight away if he already
is, or else when he next opens the thread or comes back to the app. Then
the app calls `threads.panelShown`, which clears it. A message from Mike
(typed, or from his phone; not a runner, schedule or agent message)
clears it too: he has seen the reply it went with. The tool waits up to 2
seconds for `threads.panelShown`, so its answer says whether Mike has the
panel in front of him now or will when he next looks.

A request naming a pin waits for a successful highlights answer requested
for that pin before a missing pin falls back to Highlights. Other pane or
thread updates and failed fetches leave the request waiting; later fetches
from a busy turn do not hold back the answer it needed.
Transient fetch errors are retried while Mike is looking at that thread.

During a handover the request stays with the thread on the runner that
has it, and the primary passes `threads.panelShown` on as it does any
thread's request.

`tb show-panel <threadId> <panel> --json` exposes this to local tools through
the authenticated `threads.showPanel` RPC. The primary checks the Mac app's
connection before forwarding to a draining runner. An unavailable app leaves
no request. An accepted request can be pending without changing the selected
thread, and its `shown` field says whether the app already acknowledged it.
The Mac app advertises `browserPanel: true` in `hello`, as does the GPUI app
on a Mac; a Browser request
returns unavailable for older apps that cannot promise this handoff path.

BrowserBear uses this only for `handoff` of a page in the agents' browser, which
has no in-page pill: the page's window comes to the front and the Browser panel
shows it marked Your turn with Done, including when the panel wasn't previously
open. The Mac app also opens Browser when its selected thread has a tab marked
Your turn. That waiting tab survives the one-shot request being cleared by a
message, so a later return to the thread still shows the handoff.

### The Browser panel

The desktop app's Browser panel (`desktop/gpui/src/agent_browser.rs`) uses BrowserBear's existing private Unix socket
(`~/Library/Application Support/BrowserBear/browserbear.sock`). It lists the
pages a thread is using, each with a still and, when the page has a window, a
Show window button. It doesn't stream pages or send input to them (since 8 Nov
2026): the page is used in its own real window, in one of the user's Chrome
profiles or in the agents' browser (Helium) when that has windows.

- `panelState` reports connected Chrome profiles and the pages in them that
  ordinary BrowserBear commands associated with threads. Pages in the agents'
  browser come from `agent/tabs.json` in BrowserBear's folder, which also names
  the browser (`browser`).
- `panelShow` and `panelPick` take an optional `place` in `args`
  (`{left, top, width, height}`, screen points from the main screen's top
  left): where the app would like the page's window, beside its own, sent only
  with Settings > General > Browser's switch on (`browserBeside` in
  desktop-settings.json) and only for the agents' browser. BrowserBear keeps a
  window the user has moved where they put it. An older BrowserBear ignores it.
- A page with `windowless: true` has no window to bring forward (the agents'
  browser runs without any unless `browserbear agent-window on`), so its row has
  no Show window. False or missing, as from an older BrowserBear, keeps it.
- `{cmd:"panelStill",thread,args:{tab,profile,width}}` returns
  `{data,at}`: a small base64 JPEG of the page, or `data: null` when there's
  none just now. BrowserBear refreshes it at most every 3 s in the agents'
  browser and every 20 s in a Chrome profile (its debugger keeps Chrome's
  "started debugging" bar up), and never takes one of a page handed to the user
  in their own Chrome.
- `{cmd:"panelShow",thread,args:{tab,profile}}` brings the page's real window
  to the front.
- `{cmd:"panelPick",thread,args:{tab,profile,captureId,mode}}` starts an Add
  from page pick in that tab's real window, pinned to `thread` and keyed by an
  idempotent `captureId`. `{cmd:"panelPickLook",thread,args:{captureId}}` polls
  its state (`picking`, `done` with sanitized `capture`, `cancelled`, `gone`,
  `replaced`, `abandoned`, `timeout`, `failed`), and
  `{cmd:"panelPickCancel",thread,args:{captureId}}` cancels and cleans up. Only
  one pick runs at a time, agents wait or are refused on that tab while it runs,
  unclaimed user tabs are refused without claiming them, token-bearing query
  parameters are stripped from the source URL, and screenshots land in the
  pinned thread's composer through `media.import` for review before Send.
- `markDone {tab}` is the Done button for a page waiting on `handoff --wait`.

BrowserBear checks that the thread owns the page in that exact profile (the agents'
browser is `agent-chrome`), as the same tab number can be in two. Replies use
`{id,ok,result|error}`. No cookies, passwords, OAuth tokens or browser profile
files are read or imported, and stills stay in memory on this Mac. Both sides
ignore fields they don't know.

## Profile page

A public page about Mike at `<site>/profile`, and at `<site>/` for
visitors when `home` is on, on his own Convex deployment's site. A
deployment is one person's, so there's no handle (one sent by an older app
is ignored, and old `/@<name>` links open the page) (`runner/src/public-profile.ts`, `convex/profile.ts`,
`web/src/profile.tsx`). The app's Customize panel (Librarian page) edits
it, saving a moment after each change (a change made while one is on its
way goes once it lands); the runner keeps it in `profile.json` in its data
dir and writes the backend's one `profile` row with the owner key, at once
on an update and then whenever what it would send has changed, checked
hourly. A runner
key can't write it.

| Method | Params | Result |
|---|---|---|
| `profilePage.get` | `{}` | `ProfilePageStatus` |
| `profilePage.update` | `ProfilePageSettings` | `ProfilePageStatus`. Saved and sent now. `-32602` for more than 4 links or one that isn't http(s); `-32000` with the reason when there's no backend or it refused |
| `profilePage.remove` | `{}` | `ProfilePageStatus`. Deletes the row and its pictures from the backend, and forgets the settings |

```ts
ProfilePageSettings = {
  published: boolean      // false: only Mike's signed-in browser sees it
  home: boolean           // visitors at the site's front page see it; only while published
  name: string; bio: string
  links: { title: string; url: string }[]   // at most 4
  show: ("picture" | "background" | "activity" | "github" | "numbers" | "projects" | "memberSince" | "changelog")[]
  numbers: ("threads" | "activeDays" | "streak" | "projects" | "models")[]
  projectIds: string[]    // at most 12
  order: ("numbers" | "activity" | "github" | "projects")[]  // the page's cards, top to bottom
  picturePath?: string; backgroundPath?: string; backgroundDim?: number  // files on this Mac
  githubUser?: string
  changelogRepo?: string  // "owner/repo" on GitHub; the changelog needs it and githubUser
}
ProfilePageStatus = { profile: ProfilePageSettings | null; url?: string /* <site>/profile, or <site>/ with home */; sentAt?: string; problem?: string }
```

Only parts in `show` are sent. Activity is the count of threads started
each local day for 372 days; numbers are counts; a project is its title,
SF Symbol and thread count. Thread titles, prompts, replies, folders and
project goals, state and notes are never sent, and threads in a private
folder (`models.privateFolders`) aren't counted. The changelog sends only
`{ repo, author }`: the visitor's browser lists that author's commits on the
repo's default branch from GitHub's public API, so only public commits can
show and nothing about them is stored. Both sides ignore fields
they don't know; an older runner answers `-32601` and the app says to
update.

## Pull requests

A github.com PR link clicked in a reply or in Highlights opens as a dock
panel beside Highlights (panel id `threadbear.pr:<canonical url>`) rather
than in the browser. Un-moved PR panels follow their thread (closing on
switch and returning with the thread); dragging one to another group or a
window of its own keeps it open across threads. The runner reads it with
the gh CLI (`runner/src/github-pr.ts`), signed in as whoever `gh auth` is
on this Mac: `github.pr` runs `gh pr view` and `gh pr diff` with `-R
owner/repo`, and one `gh api graphql` (owner, repo and number passed as
variables) for the repo's merge settings and who wrote each comment and
review (avatar, and whether it's a bot), all from the temp folder, never
inside a checkout, so no repo's git config or hooks run. If that GraphQL
read fails, the PR still shows, with no merge methods (so no Merge) and no
`bot` or `avatar` on its activity.

```ts
type PrView = {
  url, owner, repo: string; number: number; title, author: string;
  state: 'open' | 'draft' | 'merged' | 'closed';
  head, base: string; additions, deletions, changedFiles: number;
  body: string;            // markdown, as written
  createdAt: string; mergedAt?: string; closedAt?: string; mergedBy?: string;
  review: '' | 'approved' | 'changes' | 'required';
  mergeable: 'yes' | 'conflicts' | 'unknown';
  canMerge: boolean;       // gh's account has write access and it's open
  mergeMethods: ('rebase' | 'squash' | 'merge')[];   // what the repo allows
  checks: { name: string; state: 'passed' | 'failed' | 'running' | 'pending' | 'skipped'; url?: string; seconds?: number }[];  // failed first
  activity: { kind: 'comment' | 'review' | 'line'; author, body, at: string; review?: 'approved' | 'changes' | 'commented';
              bot?: boolean;     // written by a GitHub App or bot account
              avatar?: string;   // the author's avatars.githubusercontent.com picture
              id?: string;       // GitHub's node id, for an edit or a reaction
              url?: string;      // the entry's own address
              mine?: boolean;    // gh's account wrote it
              reactions?: { content: 'THUMBS_UP' | 'THUMBS_DOWN' | 'LAUGH' | 'HOORAY' | 'CONFUSED' | 'HEART' | 'ROCKET' | 'EYES'; count: number; mine: boolean }[];
              code?: PrCode;       // where on the code a 'line' entry is
              replies?: Activity[]; // said under a 'line' entry, oldest first (no code or replies of their own)
            }[];  // oldest first
  files: { path: string; from?: string; additions, deletions: number; hunks: Hunk[]; binary?: boolean }[];
  filesError?: string;     // the diff couldn't be read
  filesCut?: number;       // lines left out past 20,000
  filesLater?: boolean;    // asked for with files: false
  attach?: boolean;        // gh is 2.99.0 or later, so a comment can take pictures
  linesError?: string;     // some or all of the comments on code couldn't be read, or came too late
  linesCut?: number;       // threads on code left out, past the newest 100
};
type PrCode = {
  thread: string;          // GitHub's node id for the thread, for reply and resolve
  path: string; line?: number; startLine?: number;  // no line: about the whole file
  outdated?, resolved?: boolean;
  canReply, canResolve: boolean;   // canResolve: may resolve it, or open it again
  hunk?: Hunk;             // the lines it's about, or the 4 up to its one line
  more?: number;           // replies past the first 100
};
```

`bot` and `avatar` are joined onto each entry by its author's login, so
both are missing for a login the GraphQL read didn't see (its last and
first 100 comments and reviews). An app reading an older runner, with
neither, draws every entry as a person's, with a letter for the picture.
The app fetches an `avatar` only where it fetches a PR's own pictures
(`pr_pictures.rs`).

`url`, `mine` and `reactions` are joined by the entry's `id`. An app reading
an older runner has none of them, nor `attach`, and leaves out what needs
them (Copy link, Edit, reactions, pictures).

A comment on a line of code (GitHub's review threads) is one entry of kind
`line`, from a GraphQL read of its own (`runner/src/pr-line-comments.ts`), at
the time its first comment was published. Comments in a review nobody's
submitted are left out. An older app draws one as an ordinary comment, without
its code or replies.

`github.prAct` does one thing to the PR and answers `{}`:

| `action` | With | Does |
| --- | --- | --- |
| `merge` | `method` | Merges it |
| `close`, `reopen`, `ready` | | As named |
| `comment` | `body`, `images?` | Comments. `images` are paths `media.import` answered with; any other file is refused. `gh pr comment --attach` uploads them, under plain names. `body` may be empty with pictures |
| `approve`, `requestChanges` | `body` | Reviews it, without pictures |
| `reply` | `thread`, `body` | Replies on a line of code, without pictures. Answers `{ pending: true }` when gh's account has a review begun on GitHub, as GitHub puts the reply in that until it's submitted |
| `resolve` | `thread`, `on` | Resolves a comment on code, or opens it again with `on: false` |
| `edit` | `id`, `body` | Changes a comment, a review or a comment on code |
| `react` | `id`, `content`, `on` | Adds a reaction, or takes it off with `on: false` |

`github.prDraft` (`{ url, text?, replyTo?, threadId? }`) writes a comment for
the user to edit and answers `{ text, read: 'thread' | 'pr', note? }`. It
posts nothing. `text` is what's in the box, which steers it; `replyTo` is an
entry's or a reply's `id`, or the last comment by someone else without one; `threadId` is
the thread it may read as well as the PR. That's the thread's last messages
and replies, never its tools, and never a thread in a private folder (`note`
says so). It can take 90 seconds. `~/.threadbear/pr-reply.md`, when it's
there, says how the user writes (`runner/src/pr-draft.ts`).

A big PR's diff is the slowest read (two seconds for 600 KB), so the app
asks `github.pr` with `files: false` and `github.prFiles` together, and
shows the PR while its files are on their way. A runner older than that
ignores `files` and answers `github.prFiles` with `-32601`, and the app
keeps the files the first answer brought.

`github.prStates` gives the state and title of each PR link in a transcript, for its pill or mark,
one `gh pr list` per repo (its latest 300), kept a minute, and where that list
is full one `gh api graphql` call for the older PRs asked about (up to 40);
`github.prAct` forgets that repo's states so the icons catch up. A PR it can't
read (no `gh`, signed out, offline, someone else's private repo) is left out
of the answer, which isn't an error, and the app asks about it again after 10
minutes at the soonest. Every PR title the runner reads is somebody else's
text, so it's sent as one line of at most 256 characters with no control,
zero-width or direction-changing ones, and shown as plain text.

A link to a PR whose own title only says which PR it is (`owner/repo#84`,
"PR #84", its address, or `github.com`, which a project's link added without a
title gets) is shown with GitHub's title from that same answer: a pinned `pr`
highlight, with `owner/repo#84` where its address was, and a project's link.
The app does this as it draws. The highlight and the project keep the title
they have, so a title changed meanwhile is never overwritten, and an agent, a
tool or the librarian reading them never gets GitHub's words as the user's.
No other link's page is read for a title. The phones and the website show
neither Highlights nor a project's links.

`github.repoPrs` lists a project's open (or all) pull requests across the GitHub repos resolved from
its folders (through `safe-git.ts`'s `untrustedGitRunSync`, never executing
repo hooks, and `gh pr list -R owner/repo` from the temp folder), cached 45
seconds per repo and cleared on `github.prAct`; clicking one opens the normal
PR tab. None of these is in a
thread key's reads (rpc-gate.ts): a thread can't merge or comment through
the app's connection. Another runner's thread still opens its PRs through
this Mac's gh.

Highlights lists a thread's PRs (its `pr` highlights that aren't pinned) under
Pull requests, above Links, which no longer lists them. While that shows, the
app asks `github.prStatus` for them: one `gh api graphql` call for up to 40 PRs,
each answer kept 30 seconds (`PrStatus`: `title`, `state`, `ci`, `review`,
`mergeable`, `unresolved`, `updatedAt`). Each open PR row has an auto-fix wand
(`prWatch.set`, `prWatch.list`, kept in `pr-watch.json`). While any PR is
watched, the runner checks GitHub for the ones due a look (a minute apart for
a PR's first quiet hour, 5 minutes up to a day, 15 up to a week, hourly
after; quiet is since it last changed on GitHub, its wand went on or a
message was sent for it) and sends the thread a message for new problems (conflict, failing CI, unresolved review threads, changes
requested, or new non-bot reviews/comments), asks whether to merge once
approved, and snoozes for a day while all watched PRs wait for review. The
message has the thread fix what's obvious and ask about the rest. An archived
thread is sent it too (which brings it back), told to archive itself after.

A PR a thread opens (a `gh pr create` tool call whose result is ok and prints
its link) is watched for that thread from then on, marked `auto`, while
`Settings.prAutoFix` is on (runner.json `prAutoFix`, on unless false). Once,
as it's opened: a wand turned off stays off, and a PR another thread watches
stays with it. An `auto` watch leaves out review threads, reviews and comments
whose author can't push to the repo (`authorAssociation` other than `OWNER`,
`MEMBER` or `COLLABORATOR`, and not a bot or you), and never snoozes its
thread. With the setting off, the next look drops the `auto` watches.

An `auto` watch is only kept in a repo whose owner is the login `gh` is signed
in as, or one `Settings.prAutoFixAlso` names, and never in one
`Settings.prAutoFixNever` names (an owner, `owner/repo`, or `*`; `owner/*`
is the owner). A PR opened where the login of the last look, or
`prAutoFixAlso`, says it may be is watched at once; anywhere else `gh` is
asked who it is first, and the PR is watched only if that makes the repo its
own (so not at all when `gh` can't say). Every look re-checks the watches
against the login and both lists before anything is sent, so a change to
either, or `gh auth switch`, takes effect at the next look. An `auto` watch
is also let go once its PR has been quiet for 30 days, or GitHub has left
it out three looks running with nothing known to have happened on it for
that long (a repo deleted). A wand turned on by hand is kept
in any repo, for as long as the PR is open, and clicking the wand of an
`auto` watch on makes it one. A thread's watched PRs are looked at together,
at the pace of its least quiet one. In a hand-edited `runner.json` an entry
of either list that isn't an owner or a repo is ignored, the rest kept.

## Connectors

Mike's agents get MCP services from his Connectors gateway on Bruce
(~/dev/me/connectors) and from claude.ai's connectors on each login.
Either can need signing in again. The runner watches the gateway so the
app can show what's signed in, and turns a sign-in error in a thread into
an ask (below).

**Where the gateway is.** runner.json's `connectors.url` (any URL on it;
the base is used), else the `connectors` MCP server's `url` in the main
login's `~/.claude.json` (only that field is read). `connectors.url: ""`
or `connectors.enabled: false` turns it off, as does
`THREADBEAR_CONNECTORS_URL=off` (tests); `THREADBEAR_CONNECTORS_URL`
set to a URL wins over both. Its calls carry the gateway's token, so the
URL must be `https:`, or plain `http:` only to this machine (`localhost`,
`127.0.0.0/8`, `[::1]`), with no name or password in it
(`runner/src/secure-url.ts`). One that isn't is not used, and doesn't
fall back on the next place: the gateway stays off, `connectors.status`
says why (`error` with state `off`) and so does the log. Every request to
it (`/health` too) refuses redirects, so a 307 can't pass the call on.

**Local services.** With Local connectors on and the gateway on this
Mac, the runner reads the ids of the `type: "stdio"` upstreams in
plugbear's `config/upstreams.json` (or the example it falls back to; only
`id` and `type`), as `/health` doesn't say. Those services carry `local:
true` and never a `connectUrl` (there's nothing to sign in to); one in
`error`, `connecting` or `unknown` carries `stateNote`, the catalog's
line for it or a plain "Not running". The app shows no Connect button for
them. Older apps ignore both.

**Status.** The runner asks the gateway's open `GET <base>/health` every
3 minutes, and when the app passes `refresh` to `connectors.status`
(the panel opening, or its refresh button). One ask at a time, 5
seconds at most. The app never calls the gateway itself.

```ts
type ConnectorsStatus = {
  // off: no gateway set up. checking: no answer yet. unreachable: the
  // last ask failed, and error says how in a few words.
  state: "ok" | "unreachable" | "off" | "checking"
  url?: string          // the gateway's base, https://host:port
  checkedAt?: string    // when the last ask finished
  error?: string
  version?: string      // the gateway's, from /health
  release?: string
  services: ConnectorService[]   // empty unless ok
}

type ConnectorService = {
  id: string            // "notion"
  title: string         // "Notion"; from the id when the gateway sends none
  // unknown: a state word the runner doesn't know (message says more).
  state: "connected" | "signed_out" | "connecting" | "error" | "disabled" | "unknown"
  message?: string
  connectUrl?: string   // where Mike signs it in; set on anything not connected or disabled
}
```

`/health` is read leniently: `upstreams` may be a map of id to state
word (the first gateway: `ready`, `needs_sign_in`, `idle`, `connecting`,
`error`, `disabled`) or a list of `{ id, title?, state, message?,
connectUrl? }`, and unknown fields are ignored. A service with no
`connectUrl` of its own gets `<base>/admin/connect/<id>`. A relative one
is made absolute against the base; anything but http(s) is dropped.

The app's Settings > Connectors lists the services with their state and a
Connect button (Reconnect for one in `error`) that opens `connectUrl` in
the browser. Its icon in the activity bar gets the accent dot while a
service is `signed_out` (only Mike can fix that), and a grey dot while the
gateway is unreachable or a service is connecting or in error (those
usually sort themselves out).

**Sign-in errors in a thread.** A sign-in problem comes from where a tool
result came from and whether the call failed, never from what the result
says: what a connector reads (an email, a Notion page) is anyone's words,
and an email saying "Gmail needs signing in again" made an ask until 5
Nov. So (`connectors.ts`, `signInSignal`):

- claude.ai's: a failed call to one of that server's own tools
  (`mcp__claude_ai_Gmail__*`) whose result starts with the CLI's auth
  error, `MCP server "claude.ai Gmail" needs you to sign in again`
  (optionally after `Error:`). The service is the name without
  `claude.ai`; the page is `https://claude.ai/settings/connectors`,
  signed in as the thread's login. A result that worked never counts.
- the gateway's: a call to a signed-out service's stub tool
  `mcp__connectors__<prefix>__sign_in`, or a failed call to any of a
  service's tools (`mcp__connectors__<prefix>__*`, not the gateway's own
  `connectors__*`). That only names candidates: the prefix, and the id in
  any `/admin/connect/<id>` link in the result (a prefix can differ from
  its id, `cf` for `cloudflare`). The runner then asks the gateway's
  `/health` afresh, and only a candidate it lists as `signed_out` is a
  problem, with `/health`'s title for it and its connect page. No gateway
  set up, or no answer from `/health`: no problem, and the agent's own
  reply is all Mike sees.

When the thread's agent calls `end_turn` and the turn so far has a
sign-in problem that no ask covers (an ask covers it when one of its
links is the page, or its action or why names the service), `end_turn`
is refused once that turn, with an error result that starts `Not ended
yet: this turn ran into`, names each service and its page, and asks for
an ask with that page as a link if the work needs it. Called again, it's
taken as it is. Nothing new reaches the app: the ask is an ordinary one.

### Shared MCP connections

Desktop-only `connectors.shared` returns `state` (available, starting, running,
remote, unavailable, error), optional `origin`, `managed` or `error`, `offered`, `services`
(id, title, enabled, state, message?, tools?, setup?) and `matches` (id, service,
provider, action, evidence, applied). Older runners return method-not-found.
`connectors.status` still covers a separate gateway. `connectors.configure`
returns fresh status for `action` dismiss, enable/disable/open with a service
`id`, apply/undo with a match `id`, or reload. Owner-only reload applies the
on-disk settings without restarting the runner. It takes no path or credentials,
waits up to 30 s for local calls to finish, and refuses if any are still
running then or remote connector sessions are active. Long polls (Gmail's
`wait_for_mail` with a `historyId`) don't hold it up: it ends them early, each
answering as if its wait ran out. Open starts sign-in on the host.
Changes affect new sessions.

`setup: "agent"` marks a built-in service that only works through an app the
user makes for themselves (Slack; Google Drive, Docs and Sheets, which share
one app and sign-in and are added together) and has no keys for it yet. Enable refuses
it. `connectors.configure` `action: "setup"` with its `id` starts a thread
that walks the user through making the app, and returns status plus
`threadId` and `thread` (a thread summary) for the app to open. The thread
saves the app's keys with `connectors.saveClient` (`id`, `clientIdFile` or
`clientId`, `secretFile`): the files are `ask_secret` answers that thread
asked for, the only files it reads (by name in the answers folder), and are
deleted once saved. A client ID must look like the service's own (Slack's
digits, a dot, digits; Google's end in `.apps.googleusercontent.com`), so a
secret can't pass as one. It writes `secrets/clients/<id>.json`
(`google-drive.json` for Google's three), adds the service and returns `id`, `state` and
`opened`. Auto and Full threads may call it, only the thread `setup` last
started for that service (kept in `choices.json` as `setups`, until its
save succeeds), and only while nobody has signed in to that service; their user then clicks Connect, as a thread
never opens the sign-in (that hands the browser a connector admin session).
The app, or `tb` outside a thread, may also pass `clientSecret`, opens the
sign-in, and may replace a signed-in service's app, which signs it out.
Only a catalog entry for the service's own server (Slack's
`https://mcp.slack.com/mcp`, Google's `https://drivemcp.googleapis.com/mcp/v1self`
and its docs and sheets twins) takes keys. `connectors.serviceStatus` (`id`) returns that
service's `id`, `state` and `message?`, for any thread. A client that doesn't
know `setup` shows the row with Add, which then says to set it up first. Local held calls use thread approval cards.

Only the connector agent that uploaded a file through `POST /uploads` can
attach it in Gmail. The host passes the authenticated agent ID to the built-in
Google helper on each call. A missing or different owner gives the same
response as an expired upload. A thread can reuse its own file until expiry.

On a Tailscale host the gateway checks that the client end of the loopback
connection belongs to Tailscale Serve before accepting its login on
`/admin`, `/admin/*` and `/oauth/*`. An unknown peer gets a 403.
The public host, login allowlist and form checks still apply. The local
mode sign-in code and cookie work as before.

On hosts with provider limits,
each session gets only services allowed for its provider and its runner.
Clients with `sendProvider` set include the provider ID in the signed `tb1`
claim. Omit it for older hosts. Missing or unlisted providers get no services
on a restricted host. See [setup](../shared-connectors.md).

A managed host keeps Add and Remove in its existing profile. Show each
service once when its ID and host origin match the gateway monitor.
A remote `connectors.shared` response lists enabled services for the enrolled
runner. An older host may return only its origin. Remote `open` opens that
service's sign-in page on the configured host. Add and Remove stay on the host.

The private HTTPS host accepts signed POSTs at `/runner/connectors` for
`status`. These use a separate signature over the whole request including
its origin and expiry. MCP grants cannot sign them. The host checks
enrollment on each request and lists only the services that runner may use.
Older runners also send `pending` and `decide`, from when the host held
calls for approval; the host answers those 401, which they read as nothing
waiting.

**The host's own tools.** Beside each service's tools (`<prefix>__<tool>`) a
session's MCP grant lists the host's: `connectors__status` and, for a
session with at least one service, `connectors__search` and
`connectors__open` (`connectors_search` and so on for a client on the `_`
naming). They come with the grant, so a thread on
another runner has them with nothing more to send
(`connector-engine/src/gateway.ts`, `search.ts`). A session that listed
tools before approvals were removed may still call
`connectors__await_approval`: it answers an error saying approvals were
removed and nothing waiting ran.

- `connectors__search` takes `query`, and optionally `keywords` (strings),
  `since` and `until` (`YYYY-MM-DD`, the host's time zone), `sources`
  (service prefixes) and `limit` (per service, 4 unless given, 10 at most).
  Unknown arguments are ignored. It answers in plain text: a `Keywords:`
  line, a `## <service>` heading per service with one `- title · who · when
  [<ref>]` line and an indented snippet per result, then `Nothing found in:`
  and `Couldn't search:` lines, then one line naming the open tool and the
  time zone, and one saying to search again with other words if the thing
  isn't there.
- `connectors__open` takes a `ref` and optionally `find`, `offset` and
  `maxChars` (6000 unless given, 20000 at most). It answers with a header
  line (title, length, the range shown and the offset to go on from), an
  empty line, then the text.
- A ref is `<prefix>:<id>`: a mail thread id, a calendar event id, a Notion
  page id, Slack's `<channel>/<ts>`, a chat's `<chatId>@<sentAt>` (split on
  the last `@`, as a chat id can hold one), or the id a `context_search`
  service gave.
- Each call either tool makes gets the policy decision and the call log row
  a direct call would. One the policy denies is skipped, and a service the
  session can't use is never called.
  The whole search or open counts as one call against the per-agent limit.

### Gateway approvals

A call the gateway holds for approval (its policy says `ask`: a Slack
post, an email) gets a card in the thread that made it, when the gateway is
on this Mac (`gatewayIsLocal`) and has `/api/approvals` (plugbear's local
mode; its `/health` says `"approvalsApi": 1`). The runner reads the key from
the gateway's `secrets/approvals-key` itself, sends it only to that loopback
address, and never gives it to an agent (gateway-approvals.ts). Without the
API or the key, nothing changes: the gateway's own page is the only way.

- Which thread: when a thread calls a gateway tool
  (`mcp__connectors__<service>__<tool>`, not `connectors__*`), the runner
  reads `GET /api/approvals` every 1.5 seconds for up to 60 (the gateway
  holds a call 45 seconds before answering), and a waiting call with the
  same tool and arguments (a string the `tool.call` cut at 16 KB matches by
  its start) is that thread's. An approval id in a tool result, in a link on
  the gateway's own address (the "Waiting for ..." text), is matched too.
  Each gateway approval gets at most one card.
- The card is an ordinary `approval.requested`: `approvalId` `gw-<id>`,
  `name` the tool, `title` "Slack: send message", `input` the call's
  arguments whole, `options: ["allow", "deny"]`, and a `reason` saying the
  gateway is holding it, after where it goes when the service can say
  ("Goes to #general (C03NM8C7Z)."). For Slack, a channel id is named from
  the gateway's own `slack_read_channel` (one message, only its
  `Channel: #name (id)` line is used) as the runner, and a user or DM id is
  called a direct message without reading anything; a lookup that fails or
  takes over 3 seconds leaves it out. Clients head it from the tool's name ("Slack: send
  message?"), never from `title`. It isn't the agent's own call (its CLI
  isn't waiting on Threadbear), so a message from Mike leaves it open, and
  it outlives the turn, as a subagent's card does.
- `approvals.respond` with `allow` approves it at the gateway and sends it
  there and then (`POST /api/approvals/<id>` with `"run": true`: the gateway
  runs it as the agent that made it, once, so an Allow after the agent
  stopped waiting still sends, and an agent that checks later gets the same
  result); `deny` declines it. The card stays until the gateway answers (up
  to a minute for a send), and an error (`-32000`) leaves it up to try
  again. It closes with `allow` and "Approved and sent.", or "Approved, but
  sending it failed: <the result's first line>", or, from a gateway without
  `run`, "Approved. It sends when the agent picks it up." Mac
  only: `remote` is refused, even Deny, as the phone's answer would come
  through the backend.
- Decided on the gateway's page, or expired there, the card closes with
  `allow`, `deny` or `expired` at the next read. A runner restart closes it
  (`expired`) and leaves the call waiting at the gateway, for its page.

### Outside agents

An experiment (`outsideAgents`). An agent that runs in the cloud, like
Grok Bot, reaches Threadbear as a remote MCP server on the backend:
`POST https://<deployment>.convex.site/mcp` (docs/convex-backend.md,
"Outside agents"). Its key comes from `agents.connect` and lives in the
backend's `agentKeys`, never `tokens`, so it opens no `phone:*` function.

Its commands reach the runner as `create` and `send` with
`args.agent: { keyId, name }`, which the backend sets. The runner
(`runner/src/outside-agents.ts`) takes nothing else from an agent, and
checks again: the experiment on here; a `create` always starts on `ask`
with the default folder, login and model, and `startedBy: { kind: "tool",
label: <name>, why: "started from <name>" }`; a `send` only to a thread
that key started (`<home>/runner/agent-threads.json`) that's still on
`ask`. The text arrives with `origin: "runner"`, quoted under a first line
starting `[Sent by an outside agent, ` (`OUTSIDE_AGENT_PREFIX`), so it
never counts as Mike's (`sentByAgent`). A command with a malformed
`agent` is refused, never run as his. Turning the experiment off revokes
every key.

`AgentKey`: `{ id, name, scope: "read" | "write", readAll, createdAt,
expiresAt, lastUsedAt?, expired }`.

Outside-agent `list_prints { limit?, cursor? }` and `read_print { slug, offset?, limit? }` read only published Prints, and only for keys with `readAll: true`. A restricted key gets an empty list and not-found reads. Listing returns public metadata and a cursor in newest creation order; reading returns public metadata and a bounded HTML slice as data, with a next offset when truncated. Slugs identify a published Print across runners. No local source file, recipe or path is mirrored or returned. The existing key checks, expiry, revoke and rate limits apply, including for discovery; there are no Print write tools. Unpublish or delete ends access on the next call.

Outside-agent `list_threads` and `read_thread` include each thread's active `projects` (`[{ id, title }]`, defaulting to `[]`, excluding archived or cross-runner spoofed project IDs, and never folders or `cwd`), and `list_threads` accepts an optional `projectId` filter. `list_projects` returns active projects from `projectHeads` only (`id`, `title`, `threadCount`, `lastActivityAt?`), never reading `projects` or `projectNotes` and never returning archived projects, folders, goals, state, notes, icons or runner IDs. It requires `readAll: true`; restricted keys get an empty list.

### Bears

**Late tool answers** (separate `lateAnswers` experiment, off by default).
`approvals.respond` also accepts allow/deny for a tool card whose latest
resolution is `expired` within the last 24 hours. `allowAlways` means one
allow here. The runner queues the original request and the user's answer
as a runner-origin message, then resolves the card. It does not replay the
call, save an allow rule or widen the thread's mode. Already answered,
rewound, unknown and older cards are refused. Questions, secrets, plan
cards and cross-runner start requests keep their existing handling.
Remote allow retains the card's visibility checks; a card with no item id
can only be allowed on its owning Mac. The event log supplies the original
request and expiry across restarts. GPUI's deliberate late-answer control
is tracked in prds/bears-gpui.md; this also handles a click already in flight.

**Always-on runs.** With `bears` on, routines, folder webhooks and mentions
share a busy unattended thread for the bear. Running, starting, waiting,
queued and background work count; a chat the user started does not. Work
queues after the current turn. Modes and working folders must match when folding work; a
routine retries, a webhook holds its delivery, and a mention asks the
caller to retry when the running job has different access or a different folder. A mention's
reply is handed back when that mention's own queued turn finishes. Repeating routines skip while their preceding run is still busy.

Folding a mention checks the sender's saved authority against the worker's
current authority, including sandbox confinement, as direct messages do.
A routine also waits when its explicit account, pool, model or effort
differs from the worker's settings; a pinned account never folds into a
pooled thread. A late-answer retry counts as delivered only when queued or
when `turn.started` exists. If only its user message was saved, retry starts
the turn using that same row and original input, including across restarts.

`end_turn { needs: "nothing", quiet: true }` marks a bear's unattended run
as having nothing new to report. Once the turn is finished, the runner's
loose-end check may archive it. Questions, suggested follow-ups, unfinished
work, user messages, answered cards, stars and manual unarchives keep it
visible. The `quietInbox` experiment need not be on. Other threads ignore
`quiet`, and a useful bear report without it stays visible.

`bears.refreshRules { bear? }` (all unarchived bears when omitted) refreshes
only the marked always-on block in CLAUDE.md and AGENTS.md, and recognized
built-in memory tidy routines. It returns `{ bears: string[] }`. It needs
Full access and is refused from any bear's folder. `tb bears refresh-rules
[bear]` is the CLI. User text and custom routines stay intact. New and
refreshed bears read `memory/told.md`, record dated summaries of what they
told the user, and keep unfinished tasks in `memory/tasks/`, linked from
`memory/summary.md`. Directly created Claude memory tidies use Auto; Codex and agent-created bears use Ask. An authorized refresh moves built-in Claude tidies to Auto. The
tidy changes memory files only and drops completed task files.

An experiment (`bears`, `runner/src/bears.ts`). A bear is a folder,
`<defaults.cwd>/Bears/<id>/` (`~/ThreadbearThreads/Bears` when the default
folder is the home folder). The id (`researcher-7f3a`) never changes. The
folder holds `CLAUDE.md` and `AGENTS.md` (the persona, written once), a
git repo, `memory/summary.md` with `memory/{people,facts,projects}/`, and
`bear.json`, the fields its own agent may change:

```
{ name, icon?, does?, personality?, model?, effort?, avatar?, color?,
  quietHours? ("19:30-08:30"), notes? ("off"|"cheers"|"ideas"|"both") }
```

`avatar` is an Open Bot Avatar definition (`open-bot-avatar`), checked
with `validateAvatar`. `Bears/memory/` is shared by every bear. What
widens a bear, and Mike's arrangement of the list, live in the runner's
`<data dir>/runner/bears.json`, keyed by id: `permissionMode`, `poolId`,
`runner`, `pinned`, `order`, `awayUntil`, `archivedAt`, `projects`, plus
the top-level `head` (the chief of staff's id) and `seeded`.

A new thread in a bear's folder takes the bear's model and effort, and its
pool and mode from `bears.json`, where the call didn't say. One nobody is
watching (a schedule, or one with `startedBy`) starts in Ask unless
`bears.json` says otherwise. It joins the bear's `projects`. A schedule
whose folder is an away or archived bear's skips its run, and a one-off
time a bear's thread books in its quiet hours moves to their end.

| Method | Params | Result |
|---|---|---|
| `bears.list` | `{ archived?, faces? }` | `{ on, root?, bears: Bear[] }`. Makes Head Bear the first time, once. Each bear has its fields, `id`, `folder`, `state` (its `bears.json` row), `head`, `away`, `archived`, `routines` (schedules aimed at its folder, with `nextRunAt`) and `faces` (`idle`, `thinking`, `happy` SVG stills) |
| `bears.get` | `{ bear }` (id or name) | `{ bear }` |
| `bears.faces` | `{}` | `{ faces: { id, color, avatar, faces }[] }`, the presets |
| `bears.create` | `{ name, does?, personality?, icon?, model?, effort?, avatar? \| preset?, color?, quietHours?, tidy? }` | `{ bear }` |
| `bears.update` | `{ bear, ...bear.json fields }` (null clears one) | `{ bear }`; an access field is `-32602` |
| `bears.setAccess` | `{ bear, permissionMode?, poolId?, runner? }` | `{ bear }`; `-32060` from any bear's own thread |
| `bears.setHead` | `{ bear \| null }` | `{ bears }`; `-32060` from a bear's thread |
| `bears.pin`, `bears.move`, `bears.hibernate`, `bears.archive`, `bears.setProjects` | `{ bear, pinned? \| index \| until \| archived? \| add?, remove? }` | `{ bear }` (`move`: `{ bears }`). Archive pauses its routines, revokes its webhooks and takes it from its tables |
| `bears.delete` | `{ bear }` | `{ trashed }`: the folder's place in `<data dir>/trash`. Its routines are deleted and its threads archived |
| `bears.mention` | `{ bear, text, fromThreadId? }` | `{ threadId?, bear, note? }` (`note`: it's away) |

While bears are on, a thread in a bear's folder has `bear: { id, name,
icon?, color?, head? }` on its summary, for the sidebar's tile: the bear's
SF Symbol (a crown for the head bear when it has none) in white on its
colour. `bears.update` and `bears.setHead` send those threads' summaries
again, so the tile follows. The Mac app's Bear Colour menu on a bear's
thread row calls `bears.update { bear, color }`. Its composer's @ list
calls `bears.list { faces: false }` on this Mac's own connection, at most
every 20 seconds, and offers the unarchived bears (head bear first) only
for a message going to this Mac's runner: another runner resolves a
mention against its own bears. Picking one writes `@<name> `; nothing new
goes on the wire.

**Codex bears** (observed 13 Nov 2026). `permissionMode: "auto"` is
Claude Code's; a Codex thread set to it runs as Ask, so `tb bears access
--auto` on a Codex bear says so rather than refusing. Codex's built-in
`image_gen` writes into `~/.codex/generated_images` with no approval
request, in any mode (SECURITY.md).

A thread's connection (A thread's own key) may call the reads and
`create`, `update`, `pin`, `move`, `hibernate`, `setProjects` and
`mention` below Full access; the gate adds its id as `_caller`.

**Mentions** (`runner/src/mentions.ts`). A message Mike sends (no
`origin`, or `phone`) naming `@<bear name>` or `@bear:<id>` asks up to
three bears, and gets a `[Threadbear: Asked ...]` line added for the
agent. Each ask makes a thread in the bear's folder in the lower of the
bear's mode and the asking thread's, joined to the asking thread's
projects, with `startedBy { kind: "thread", label: "Mentioned by <title>" }`.
A bear with an unattended thread still running gets the next ask queued
there when access matches. When that queued turn ends, its reply goes to
that turn's askers as a message
starting `[Bear: <name> replied in thread:<id>. It's a bear's answer,
not Wayne's words.]`, quoted. A bear's own thread may ask another bear
only from a table they share, or when it's the head bear.

### Tables

An experiment (`tables`, needs `bears`; `runner/src/tables.ts`). A table
is a project with `table: { bears: string[], maxTurns? }` (projects.json,
`Project.table`), never sent to the Convex mirror. Its first folder,
`<bears root>/../Tables/<slug>-<hex>/`, has the host's `CLAUDE.md`. Its
brief has a `Bears:` line. A table with a `parentId` is a Part. The
librarian is shown a table only for a thread already in it. A thread in a
bear's folder that joins a table (`changeMembership`, `Projects.onJoined`)
seats that bear; leaving doesn't unseat it. `tables.create` sets the
project's icon to the `person.3` symbol, as the user's.

| Method | Params | Result |
|---|---|---|
| `tables.list` | `{ archived? }` | `{ on, tables: Project[] }` |
| `tables.create` | `{ title, goal?, bears?, parent?, maxTurns? }` | `{ table }` |
| `tables.seat` | `{ table, add?, remove?, maxTurns? }` | `{ table }` |

A mention from a table's thread must name a bear at it, and each of Mike's
messages there allows `maxTurns` (default 6) of them; past that it's
refused until he writes again.

### Webhooks

An experiment (`webhooks`; `convex/webhooks.ts`, `convex/hookHttp.ts`,
`runner/src/webhooks.ts`, API 99). `POST <site>/hook/tbh_<64 hex>` takes a
delivery: 405 for another method, 403 with an `Origin` header, 413 past
64 KB, 404 for a key that's unknown, revoked or expired, 429 with
`Retry-After` past 30 a minute or 50 a day per hook (repeats count), 120 a
minute in all, or 20 bad keys from one address in ten minutes. 202 takes
it; 200 `{ duplicate: true }` drops a repeat `Idempotency-Key` or
`X-GitHub-Delivery` within a day. Deliveries within the hook's
`batchSeconds` (default 10) go as one command, `create` (folder) or
`send` (thread), with `args.webhook: { hookId, name }` and
`args.payloads: { at, contentType, body }[]`, bodies scrubbed.

The runner takes such a command only for a hook in its own
`<data dir>/runner/webhooks.json`, aimed where that says, with the
experiment on. A folder run starts in Ask, or Auto if both the record and
the command say so, with `startedBy { kind: "tool", icon: "bolt.horizontal" }`.
A thread run needs that thread on Ask or Auto. The text starts
`[Webhook: "<name>"]` and says it's data, then quotes each payload,
pretty-printed, 16 KB in all. A bear that's away holds them in
`webhook-held.json` until it's back.

| Method | Params | Result |
|---|---|---|
| `webhooks.list` | `{}` | `{ on, reason?, url?, hooks }` |
| `webhooks.create` | `{ name, bear? \| cwd? \| threadId?, permissionMode? ("ask"\|"auto"), batchSeconds?, days? }` | `{ hook, url }`, the URL shown once |
| `webhooks.revoke` | `{ id? }` (none: all) | `{ revoked }` |

`webhooks.create` and `revoke` need Full access from a thread. Turning the
experiment off revokes every hook.

## Prints

The pages experiment (`runner/src/pages.ts`). People and agents call these **Prints** since 10 Nov 2026 (Wayne picked the name, in the app's sewing-box vocabulary: threads, patches, pins, pocket). Only the words changed: the methods, the notification, the `Page` type, the `pg_` ids, the experiment's id and the `pages` folder keep "page", so an app and a runner from either side of the rename work together. A Print is a named, versioned page an agent makes for the user (a bundle size report, a progress card) that outlives the reply it was posted in. The runner keeps it, not a folder, so it can be in zero, one or several projects whatever folder its thread ran in.

```ts
type Page = {
  id: string            // "pg_bundle_size"
  title: string
  summary: string       // at most 280 characters, for lists and other apps
  ownerThread: string   // the thread that made it
  projects: { id: string; by: "mike" | "agent" | "librarian"; pinned?: boolean }[]
  version: number       // 1 up; each content change is a new version
  bytes: number
  live: boolean         // scripts allowed, run only after Run them in the side pane
  source?: string       // what made it ("bundle-analyzer summary"), so a rerun updates it
  kind?: "page" | "chart" | "dashboard" | "report" | "doc" | "diagram" | "bundle" | "todo" | "board"  // absent: "page"
  recipe?: string       // how to make it again, for Refresh; an agent follows it
  editedBy?: "agent" | "user"  // who wrote the newest version
  published?: { slug: string; at: string; version: number }  // while published: its link's slug, and the version last sent
  privateLink?: { name: string; sent: string }  // its private link, /a/<name>, and the updatedAt last sent
  deletedAt?: string    // while deleted
  createdAt: string
  updatedAt: string
}
```

- **Stored** in `<home>/pages/`: `index.json`, and each version as a folder `<id>/v<n>/` holding `index.html` and the assets it names (`.css .svg .png .jpg .webp .gif .mp4 .webm .woff2`). The last 10 versions are kept. Nothing about a print goes to Convex unless the user publishes it or gives it a private link.
- **Published** (opt-in, per print, API 98): `pages.publish` puts the newest `index.html` (only that file, static, at most 700,000 characters) in the backend's `prints` table. `prints:view { slug }` answers the website's `/p/<slug>` page for anyone with the link; it draws the HTML in a frame with an empty `sandbox` behind the same Content-Security-Policy as a page in a reply (`web/src/print-doc.ts`), so it can't run, load or go anywhere. `prints:list { token }` gives the phone and website the published ones without their HTML. The Mac asks before publishing; an agent's `publish_print` always asks the user.
- **Private links** (opt-in, per print, API 222): `name_print_link` with `private: true` keeps the newest version at `/a/<name>` for the user alone. `sync:setPrivatePrint { print: { id, name, title, version, html, updatedAt } }` writes the `privatePrints` table and `sync:dropPrivatePrint { id }` clears it, both owner key only. The print isn't published, and the table is apart from `prints` and `artifacts` so nothing that lists, previews or shares those can reach it. `GET /a/<name>` without a ticket answers the sign-in page and looks nothing up, so a name that isn't there answers the same. A signed-in browser trades its token for the one-use ticket a private hosted page uses (`POST /a/auth` with the name as `slug`; 404 there if the name is gone) and loads again. `/a/<name>/access-request`, `/access-status`, `/card` and `/data` are 404 for every name: they take a hosted page's random slug only. `isPrivatePrintName` (`runner/src/print-name.ts`) says which names are allowed: `/p/` names, less `auth`, `data`, `card`, `access-request`, `access-status` and anything shaped like a random slug. The runner sends each new version after any change and every five minutes tries again what failed (`followPrivateLinks` in `pages.ts`).
- **Static by default.** A page whose HTML has `<script` is refused unless it was made `live`. Links, `.js` and `.json` files are refused in a page folder. `index.html` is at most 1 MB and the folder 25 MB.
- **Projects.** Made with no `projects`, a page joins its thread's project when the thread is pinned to exactly one; `[]` means none.
- **Docs.** A page given as `markdown` is a doc: the runner draws it (`runner/src/page-doc.ts`, a small escaped subset: headings, lists, task lists, tables, quotes, code, http(s) and mailto links; no HTML passes through) and keeps the text as `source.md` beside it, so the user can edit it (`pages.saveDoc`) and the next agent starts from their words.
- **Diagrams.** A Print given as `mermaid` is a diagram. The runner renders static SVG with the app's pinned Pele bundle, keeps `source.mmd`, and returns it from `pages.get` and `read_print`. Edit Text saves through `pages.saveDiagram`. Source and generated HTML are size-limited; rendering has a timeout. Source is never executed as code. Restore and export keep the Mermaid source. Only the resulting static HTML goes to Convex when published.
- **Todo lists and boards.** `create_print` with `markdown` and `kind: "todo"` or `"board"` (`runner/src/page-list.ts`). A todo list is GitHub task-list markdown (`- [ ] item`, `- [x] done`) under optional headings; a board is one `#`, `##` or `###` heading per column with a list item per card. The runner draws them static, like a doc, with each box and each card's move a link: `threadbear-print:toggle?v=<version>&item=<n>` and `threadbear-print:move?v=<version>&card=<n>&to=<column>`, counted in source order from 0. The Mac app catches those links in a Print's view (nothing else follows them) and calls `pages.toggleItem { pageId, version, item }` or `pages.moveCard { pageId, version, card, to }`, which change that line of the source and save a new version marked edited by the user (so Versions undoes a click). A `version` that isn't the newest is refused (`-32602`, saying it changed). Editing the text keeps the kind, and restoring an old version draws it again so its links name the new version. Published or downloaded, the links go nowhere.
- **Deleted** pages are kept 7 days (`pages.restore`), then removed with their files when the store next loads.
- **Agent tools:** `create_print` (`kind`, `markdown`, `mermaid`, `recipe`), `update_print` (`markdown`, `mermaid`, `recipe`, `restoreVersion`), `list_prints` (`deleted`), `read_print` (`version`; shows the recipe, kept versions and Markdown or Mermaid source), `delete_print`, `restore_print`, `export_print`, `publish_print` (always asks the user), `unpublish_print`, `name_print_link` (a short /p/<name> link beside the random one, only when the user asks for one, always asks; `null` takes it off; with `private: true`, the private link /a/<name> instead), `add_print_to_project`, `remove_print_from_project`, only while the experiment is on. `list_prints` and `read_print` never ask. The older arguments still work, and so does each tool's name from before the rename (`create_page` and the rest), for sessions that loaded them.
- **Only when asked.** With `Settings.printsWhenAsked` on, `create_print`'s description says to make a Print only when the user asks for one, and the runner checks: when the thread's latest `user.message` doesn't name a print, chart, graph, dashboard or diagram (whole words, either number), the call puts an approval card up first ("Make the print "<title>"? You asked to approve Prints you didn't ask for."). Deny makes nothing and tells the agent so. Other Print tools act on one that exists and don't ask.
- **Progress prints.** With `Settings.progressPrints` false (runner.json `progressPrints: false`; true when absent), `create_print`'s description says progress prints are off and to start work without asking, and a call whose `source` starts with `progress:` (the make-print skill's progress print) makes nothing and answers, not as an error, that it wasn't made and to carry on. No card, so a long task never waits on it. Other Prints are made as usual.
- **Updates ask once.** In Ask before edits, a Claude session that was allowed one `update_print` (or `update_page`) on a Print id lets later updates to that id through without a card (`printGrants` in `adapters/claude/adapter.ts`), for as long as the session lives. Only an Allow counts; a Deny asks again next time. Other Prints, and other Print tools, still ask. Codex threads ask every time.
- **Skills.** `make-print` builds charts, dashboards and reports from CSV, TSV, JSON or XLSX through a spec, and exports PDFs; `bundle-report` is its recipe for Convex bundle size. Both live in the user's skills folder, not the repo.
- **In a reply**, an agent shows a print with a ```` ```print <id> ```` block (```` ```page ````, its name before the rename, still works; the id in the info string, or alone on the fence's one line; `PageFence`). The Mac app draws it as a card (`PageCardCell`, "Preview on top", Wayne picked it on 10 Nov 2026): the top of the newest version's `index.html` from `pages.get`, drawn off screen under the html block's lockdown at 1080 by 470 and scaled down, over a footer with the kind, title, version and age and Open, Refresh and a ⋯ menu. It follows `pages.updated`, so every card naming a page shows its newest version; a version newer than the first made in the last 15 minutes is marked "New version". With the experiment off, or in an app that doesn't know pages, the block shows as code.
- **In the Mac app's Highlights and rail** (app-side only, from `pages.list` and `pages.updated`): Highlights has a Prints section for the thread's own (`ownerThread`), and the rail's built-in `threadbear.prints` panel lists every Print with its projects. Neither is a patch panel, and another runner's thread doesn't show the rail button.
- **On the website**, the same block is a card too (`print-card.tsx`, read with the Mac's rules in `web/src/print-fence.ts`). Its title, kind, version and summary come from `prints:list` (API 98), and Open goes to the Print's `/p/<slug>` page. A Print that isn't published has no row, so its card says it's kept on the Mac that made it. It never reads the Mac's files, and a shared page (`/s/`) has no list, so its cards all say that. The iPhone app still shows the block as code.
