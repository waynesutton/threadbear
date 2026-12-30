# Runner protocol: Patches

Part of the runner protocol. [docs/protocol.md](../protocol.md) has the rules for all of it and which file each section is in.

## Patches

A thread can have panels (shown beside the transcript) and actions (chips above
the composer). Nearly all of them come from plugins ([plugins.md](plugins.md)),
and a few are built in (below). The runner works them out (`src/patches.ts`,
`src/plugin-panels.ts`), nothing is stored, and they come in the summary's
`panels` and `actions`, so a client learns of them like any other change. Each
says where it's from in `patch`: `plugin:<plugin id>`, or the name of what's
built in.

The word is what's left of patches: files in a repo's `.threadbear/patches` that
Threadbear imported and ran. They went on 29 Dec 2026, when plugins could do
their work. The runner never imports or runs one now, or goes by what's in one,
wherever it is and whatever its repo was trusted for (their bytes still count in
the `.threadbear` folder's fingerprint, [trust.md](trust.md)). Plugins says where any are left
([plugins.md](plugins.md), "Old patches"). What still has the name in the
protocol:

- **`patches`** in the summary: what of the thread's folder has a say of its
  own. The repo's `.threadbear/worktree.json` (`worktree-setup`, found by walking
  up from the thread's folder to, not including, the home folder), the folder's
  Claude Code settings while they wait (`claude-settings`), and what's built in.
  An app shows the first two, waiting, broken or in use, as Setup and hooks.
- **`patches.trust`** and **`patches.untrust`**: saying yes to one of those two,
  and taking it back ([trust.md](trust.md)).
- **`patch`** on a panel, an action and an `action.run`: where it's from.

The runner reads the folder again in the background when it changes and otherwise
every 15 seconds at most (on the next summary it sends), and what a plugin reads
as often as that says ([plugins.md](plugins.md), "A read"). It sends a new summary
if anything differs, so a `.env.local` that `convex dev` has just written shows up
within seconds. A worktree.json that comes to wait, or can't be used, after the
first read is said in the transcript as a `system.note`.

Panels that would share a title, like the Convex dashboards of two of a project's
folders, each get their folder's name after it (`Convex · web`, or
`Convex · apps/web` when the folder names are the same too), so their tabs and
rail buttons say which is which.

A client shows what it can: a `url` panel in a web view, an `image` panel
by asking `panels.render` now and then while it's on screen, a `list`
panel the same way (when it's shown and every 15 seconds while it is),
and an unknown `kind` as a page if it has a `url`. A link in a `url` panel's page
to another site (another scheme, host or port) opens as a link from a
highlight does, not over the page, and the app pauses a web panel's sound
and video while it's out of sight. An action with a `url` is a page the app opens
in the browser, with nothing added to the transcript.

**Built in**, from the thread's folder and its projects' folders:

| `patch` | when | what |
|---|---|---|
| `convex` | a folder with `convex/` and a `package.json` or `convex.json` beside it (a bare folder called `convex` isn't enough) | `convex.dashboard`, a `url` panel: `https://dashboard.convex.dev/d/<name>` for the `CONVEX_DEPLOYMENT` in `.env.local` (then `.env`), `http://127.0.0.1:6790` for an anonymous local deployment, the dashboard's front page with no deployment yet. A cloud deployment's panel also has `convex`, with the deployment's URL from the `.env.local` (then `.env`) line ending `CONVEX_URL` (`CONVEX_URL`, `VITE_CONVEX_URL`, ...). Only those lines of the file are read, and a file over 64 KB is skipped as if it weren't there |
| `xcode` | a folder with an `.xcodeproj` or `.xcworkspace` | `xcode.simulator`, an `image` panel drawn by `panels.render` |
| `worktree` | a thread with a worktree of its own (see Worktrees) | no panel: the action `worktree.land`, "Land", which runs `tb land` |
| `council` | a thread waiting on the user with a choice while the `council` experiment is on, with no council running (threads.md, "A council") | no panel: on a card with a choice, `council.ask`, "Ask the council", whose message asks the thread's agent to put the open question to the council |

### The Convex panel

Convex's own dashboard wants Mike's Convex login, a browser session the
panel's web view doesn't have. So a client that can shows Convex's
[embedded dashboard](https://docs.convex.dev/platform-apis/embedded-dashboard)
instead, `https://dashboard-embedded.convex.dev`, which takes a deployment
and a deploy key rather than a login: the deployment's pages (data,
functions, files, schedules, logs, history, settings), without the team's.
The client gets the key with `panels.convexKey` and answers the page's
`dashboard-credentials-request` message with `{ type:
"dashboard-credentials", adminKey, deploymentUrl, deploymentName }`. The
Mac app does it from a script in that web view alone, which only answers
on that origin, with a website data store that isn't saved to disk. Open
in browser opens the selected deployment's full dashboard.

The Mac panel's deployment menu lists the configured deployment plus
Development and Production from `panels.convexDeployments`, showing both
the label and deployment name, after the Convex project's name when the
panel has one. It remembers the choice on this Mac by
the configured deployment, so threads in the same project share it.
Switching changes only the panel; `.env.local` and the runner's mirror
settings stay as they are. Older runners without the listing method
keep showing the configured deployment.

A deploy key is admin of its one deployment, so it never goes into a
thread's events, the summary, the log or the Convex mirror: only
`panels.convexKey`'s answer, on the local connection. The runner makes
one per deployment, named `threadbear-panel-<host>-<6 hex>` (names are unique on a deployment), and Mike can revoke
it in the deployment's settings on the Convex dashboard (the runner notices
the next time the panel opens and makes another; the panel's "New deploy
key" button does it at once).

A local deployment (`CONVEX_DEPLOYMENT=local:...`, a project's own
deployment that `convex dev` runs on this Mac) gets the embedded dashboard
too, as `Local` in the menu beside the project's Development and
Production. Before 11 Dec 2026 it got `dashboard.convex.dev` in a plain web
panel, which asked for a sign-in the panel can't finish: Continue with
Google went to the browser and failed there. Its key is the admin key the
Convex CLI keeps beside the deployment's data (the project's
`.convex/local/default/config.json`), read when the panel asks and never
copied or renewed, and its address is only ever `http://127.0.0.1:<port>`.
The project's folder may be a stranger's clone, so only the CLI's own file
counts: a plain file, not a link or through a linked folder, naming this
deployment (`local-...`, as the CLI names every one) and this port, with a
key in the deployment's name. The runner hands the key over only while the
backend at that address says it's that deployment (`/instance_name`), so
with `convex dev` stopped, or another project's backend on the port, the
panel says so and how to start it, and the menu still has the cloud ones.
Chromium asks before a public page talks to this Mac, so the Mac app
answers yes for this one page: the embedded dashboard's own origin, a local
deployment's key, the loopback permission and nothing else.

The runner's Convex CLI is signed in once by setup, but a login can be
missing (a fresh Mac, another runner) or expire. Then `panels.convexKey`
fails with `-32040` and the Mac panel offers Sign in to Convex instead of
the CLI's error: it calls `panels.convexLogin`, opens the `url` it answers
with, shows the `code`, and polls with `check` until it's done, then loads
the dashboard. The app opens `url` only if it's Convex's own device page
(`https://auth.convex.dev/device`, no other port or user name): a runner,
maybe another Mac's, sends it, and any other answer, first or on a later
`check`, stops the sign-in with that said rather than opening it. `-32041` (the login can't reach the deployment) gets Sign in
as someone else, the same with `force`. No terminal either way.

### The Git panel

The `git` built-in's panel is a page the runner serves from its own
port, the one `/rpc` is on, under `/git/` (`src/git-panel.ts`, its page
`src/git-panel/page.html`). No new port, and nothing in the app: a client
shows it as any `url` panel. Its address is

```
http://127.0.0.1:<port>/git/?repo=<the repo's folder>&k=<key>
```

where `key` is an HMAC-SHA256 of `git-panel\0<folder>` under the
runner's token, base64url: only the runner can make one, and it opens
that one repo. The panel is in the summary, which only goes to clients
on the local connection (it isn't part of the mirror). The runner
answers `/git/` only:

- from the loopback address, with a `Host` of `127.0.0.1:<port>` or
  `localhost:<port>`, so a runner listening on the tailnet doesn't serve
  it there and a page can't reach it by DNS rebinding;
- for a repo a thread of this runner has had the panel for since it
  started, with that repo's key;
- for the API, with the key in an `X-Threadbear-Git` header, and a POST
  only as `application/json` and from no other `Origin`, which another
  page can't send without a preflight the runner never answers.

The page itself (`GET /git/`) is sent with a Content-Security-Policy that
lets it talk only to its own origin. The API, under `/git/api/`:

| call | body | does |
|---|---|---|
| `GET state?repo=` | | the branch, upstream, remote, ahead and behind (as of the last fetch), commits no remote has, the staged, changed and conflicting files, the last 8 commits (a pushed one with its web link), a rebase or merge in progress, when it last fetched, `push` (`{ ok }` or `{ ok: false, why }`) and whether `generate` is there. `{ problem }` instead for a repo the panel won't read |
| `POST stage`, `unstage` | `{ repo, files }` or `{ repo, all: true }` | `git add` or `git restore --staged` (`git rm --cached` before the first commit). A file is a path in the repo: one that's absolute or has `..` is dropped |
| `POST commit` | `{ repo, message }` | commits what's staged, with the repo's hooks |
| `POST push` | `{ repo }` | pushes to the upstream, or publishes the branch to its remote with `-u` |
| `POST sync` | `{ repo }` | fetch, `pull --rebase --autostash`, then push. On a clash it aborts the rebase and lists the files |
| `POST fetch` | `{ repo }` | `fetch --prune` |
| `POST generate` | `{ repo }` | `{ ok, text }`: a commit message for the staged diff (the first 60,000 characters) and the last 12 subjects, from the runner's Models (`generate`, Haiku on the pool, feature `git-panel`), never for a private folder |

Each answers `{ ok, message }`. Git runs with `execFile`, never a shell,
and paths after `--`. What the runner reads by itself (state, the chips'
and badge's counts, the diff for generate) runs with `liveCommandEnv`'s
settings (Shell allowlist), so the repo's own config can't make it run a
hook, fsmonitor or anything else, and not at all in a repo whose own
config sets a `filter`, `diff` or `merge` driver. What's pressed runs as
git in a terminal would, hooks and all, with no prompt or editor. Nothing
force-pushes or passes `--no-verify`.

A push (and Sync's) goes only to a remote whose owner, from its URL, is
allowed: `runner.json`'s `gitPanel.pushOwners` (case aside; `"*"` for
any), or with none set, the GitHub login `gh config get user -h
github.com` names, for a `github.com` remote. Anything else is refused
with why, and the chips' prompts tell the agent the same rule and to ask
first. `gitPanel.chips` is `"when-needed"` (the default), `"always"` or
`"off"`.

## Plans as files

Each Plan first `plan.proposed` (see Plan first) is also saved as
`plans/<YYYY-MM-DD>-<project or folder>.md` in the thread's folder (`-2`,
`-3` for more the same day), under a short header, pinned in Highlights
with `show` (so the app opens it in the side pane), with a `system.note`
"Saved the plan in [plans/…](<path>)." whose link opens it there. A
revision before Go ahead overwrites the same file ("Updated the plan in
…"; `planFile` on the thread record); after Go ahead the next plan is a
new file. A note with a Markdown link stays out of its turn's folded work.

## Skills

Agent skills (a folder with a `SKILL.md`, as Claude Code and Codex read
them) that Threadbear keeps for every thread, on every login, whatever the
folder. The runner owns them (`src/skills.ts`); the app's Skills page lists,
imports and changes them through `skills.*`.

```ts
type Skill = {
  name: string          // the SKILL.md's `name` (lower case, digits, -): its slash command, /name
  description: string   // the SKILL.md's description
  always: boolean       // true: agents use it whenever it fits; false: only /name runs it
  source: { kind: "github", repo: string /* owner/name */, ref?: string, path?: string, url: string }
        | { kind: "builtin" }  // shipped in the runner (runner/skills/)
        | { kind: "custom" }   // written in the app (skills.save); commit "local-<hash 7>"
  commit: string        // what it's pinned to: a git sha, or "builtin-<runner version>"
  dir: string           // its folder in the store, absolute
  addedAt: string
}
type SuggestedSkill = { id: string, name: string, description: string, url?: string }
```

**The store** is `<data dir>/skills/`: `skills.json` (the list), each
skill's files in `<name>@<commit 7>/` exactly as fetched, and `plugin/`,
made from them. A new version of a skill is a new folder; the old one goes
once nothing points at it.

**Claude.** `plugin/` is a Claude Code plugin (`.claude-plugin/plugin.json`,
name `threadbear`) with one folder per skill under `skills/`: its
`SKILL.md` copied with `disable-model-invocation: true` added when `always`
is false, and every other file a link into the store. The copy keeps only
the frontmatter keys that describe the skill (`SKILL_KEYS_KEPT` in
`src/skills.ts`: name, description, when_to_use, argument-hint, license,
metadata and the like); `hooks`, `allowed-tools`, `mcpServers`,
`permissionMode` and anything else are left out, in every spelling, as
the plugin is outside folder trust (Trusting a folder's Claude Code
hooks). Frontmatter that isn't plain YAML with one key to a line (a quoted
key, a flow mapping, an anchor, alias or tag) or that never closes is
replaced by just its name and description. Every Claude session
gets it (the SDK's `plugins`, i.e. `--plugin-dir`), whichever login and
`CLAUDE_CONFIG_DIR` it runs on, so a skill reaches every login. `/name`
and `/threadbear:name` both run it.

**Codex.** Codex reads `$CODEX_HOME/skills/<name>`, one home per login,
so the runner links each skill's plugin folder there for every Codex login
(that folder also has an `agents/openai.yaml` with
`policy.allow_implicit_invocation: false` when `always` is false). It only
ever adds, changes or removes links that point into its own store; a real
folder or someone else's link of the same name is left alone and the
skill is skipped for that login (said in the log).

**Importing** resolves the link to a repo, a ref and a path: the ref to a
commit through `api.github.com/repos/<repo>/commits/<ref>`, then
`codeload.github.com/<repo>/tar.gz/<commit>`, unpacked to a temp folder.
A path with a `SKILL.md` is one skill; otherwise every `SKILL.md` under it
(at most three folders deep, `.git` and `node_modules` skipped) is one each.
Nothing it fetches is run. A page that isn't GitHub is read for an
`npx skills add owner/repo` line or a `github.com/owner/repo` link.

**Built-in skills** live in `runner/skills/<name>/`: Pele, make-print and bundle-report (the Prints recipes; make-print keeps its saved style in `~/.config/threadbear/print-style.json`, outside its folder). Adding one copies it
into the store and, if it has a `package-lock.json`, runs `npm ci
--omit=dev --ignore-scripts` there. **Suggested** are the built-in ones plus
a short list in `src/skills.ts` (Anatomy), each until it's added.

**Mentions.** Mike's `/name` for one of them anywhere in a message is
made to work in the thread's CLI before the agent gets it
(`src/skill-mentions.ts`; the transcript keeps what he typed): Claude Code
runs a slash command only as a message's first word, so one later on gets
a line after the message asking the agent to use that skill through its
Skill tool. For a store skill with `always` false that tool runs only a name
the message has as `/name` between spaces, so the line has `/name` and
`/threadbear:name` that way, and the skill's file in case it's refused; Codex names
skills as `$name`, so `/name` becomes `$name`. Nothing for the store's
own while it's off. Skills the CLI finds itself (`~/.claude/skills`, the
folder's, plugins') count too, as the command list (`threads.commands`,
`folders.commands`) last found them for the thread's login and folder
(`listedSkills` in `src/runner/commands.ts`), except ones that run only
as the first word (`userOnly`). The app asks for that list when a
thread's box opens, so it's there before the first message.

A change reaches running threads too: every live CLI is given a fresh one
before its next message (the same conversation, resumed, with the new
skills), and an idle one with nothing running in the background is let
go straight away, as for a CLI update.

The Skills store's skills reach Claude as the `threadbear` plugin, which
Claude names `threadbear:<name>`, and Codex, through the links in its
`skills/`, names them the same way. Both lists have them as `<name>` with
`scope: "store"` (both names run them), unless another command already
has that name, and then they keep the prefix. Another plugin's skills keep
theirs. Codex loads a skill only by its own name, so a store skill a Codex
message names goes to Codex as `$threadbear:<name>`, and one picked as a
command is sent as a skill item under that name. The ACP agents (Cursor,
OpenCode, Grok, Antigravity) have no skills of their own to load the
store's as: their list has the store's skills too, as `<name>` with
`scope: "store"` and the file as `path`, then the user's own from
`<claude folder>/skills` (`scope: "user"`) under any other name. A message
naming one, as its first word or later, reaches the agent with a line
sending it to that SKILL.md to read and follow, and a new session starts
with the Always ones listed (name, the start of the description, file),
so the agent uses one that fits unasked. A command of the agent's own with
the same name stays the agent's, and the skill is left out of its list.

A change to the store empties the runner's kept lists, and a thread whose
CLI is due a fresh start for it is listed afresh rather than by that CLI,
so a palette opened after the change has the new skills. Listing a folder's commands
loads the plugin as a session does, so they're in the list whether or not
the thread has a CLI running. In a mention, `/threadbear:<name>` means
the store skill `<name>`, and `/plugin:name` names a plugin's skill.
