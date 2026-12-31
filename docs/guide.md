# Using Threadbear

<!-- Each `## ` section is also a page on the website, at
     threadbear.mikecann.app/docs/<slug>, named by the slug comment on the
     line under its heading (site/scripts/docs.mjs builds them). The Mac
     app links to some of those pages (site/app-doc-slugs.json lists them),
     so keep a section's slug when you rename its heading. -->

Threadbear is an open-source desktop app for Mac, Windows and Linux for running
AI coding agent threads. It drives the official Claude Code and Codex command
line tools on your own logins, and also runs Grok, Cursor, OpenCode and Gemini
(on a Google AI plan) threads. A small program called the runner keeps every
agent going in the background, so quitting or updating the app never stops a
thread. Your threads are also copied to a Convex deployment of your own, which
is how the iPhone and Android apps and the website can follow along.

This guide is for using it. `INSTALL.md` covers setting it up, and `docs/`
has how it all works inside.

## Threads
<!-- slug: threads -->

<!-- picture: /clips/inbox.mp4 alt: Your threads down the left, the one you picked in the middle, and its Highlights on the right -->

A thread is one conversation with an agent, working in one folder on your
Mac. You say what you want done, the agent does it (reading files, running
commands, making changes) and replies. You can have as many threads going as
you like, and each one remembers its whole conversation, so you can come
back to it days later and carry on.

### The list

The threads view has four sections. Inbox holds the threads for you, with
the ones that need you at the top. The number in brackets beside Inbox
matches the count on the Threads icon in the left-hand rail. Starred
threads sit under Starred and don't count towards that total. Each icon
in that rail has its name under it. In a window too short for all of them,
the names go and the icons stay, with their names in their tooltips.
Right-click an icon in the rail to choose when it shows: **Always Show**,
**Only When It Needs Me** (while its blue dot or star is lit, for the
icons that have one) or **Hide**. Right-click the rail itself, or Threads
or Settings (which always show), or choose **Edit Left Bar…**, to set them
all at once and bring a hidden one back. A hidden page still opens from
its shortcut or ⌘K, and its icon shows while it's open.
To give the whole rail's room to your threads, turn on **Settings >
Appearance > Hide the left bar until hover**: it's out of sight until you
move the pointer to the window's left edge, below the title bar, and goes
again when you move off it. You can't see its counts and dots while it's
hidden.
The arrows at the end of the Inbox heading
sort it newest first or oldest first instead, which is handy for working
through a long inbox from the bottom up. With Tasks on, **Priority first**
goes by the task linked to each thread: urgent, overdue or due today first,
then high, then due in the next three days, then medium. Threads with a
low-priority task or none keep the Needs you first order below them. A
subtask with no priority or due date of its own takes its parent's. A thread
whose task has a priority or due date shows it as a small pill at the start
of its second line (priority bars or a red **!**, the task's number, and the
day it's due, amber today and red when late); click it to open the task.
Right-click a thread for **Priority** to change its task's (a heading per
task when it has several), or **Track as Task…** on one with no task, which
opens New task with the thread's title, linked to it when you save. Whatever the order, a thread that's
stopped mid-turn on a card for you (a password, a question, a permission)
stays at the top, as the card closes if nobody answers it. The icon left
of the arrows groups the Inbox by project, folder or machine (machine once
you have more than one): each group sits where its first thread would, so
the group with the most urgent thread still leads. Groups start folded,
with a blue dot on one holding a thread that needs you; click one to open
it, or shift-click (or ⌘- or ⌥-click) to open or fold them all. A thread in two projects goes under its first. Threads in no
project go last, unless one of them needs you. ⌥⌘↓ (Go > Next Inbox Thread)
opens the thread below the open one in the Inbox, or the Inbox's first if
the open one is somewhere else; past the last one, a note says you're
caught up. ⌥⇧⌘↓ (Go > Next Thread That Needs You) goes to the next thread
waiting on your answer instead, in Starred or the Inbox, and back to the top
after the last; it sends nothing, and a note says when no other thread is
waiting. Once you've clicked the list, the up and down arrows move through
the threads, and Esc in the Scheduled, Projects or Librarian view goes back
to the Inbox. The list scrolls to keep the open thread's row in sight,
whether you got there by the arrows, ⌥⌘↓ or a thread named in a reply. When your threads pass 100, and each thousand after (archived ones
count), a note says so once, the next time you're at the app, with a burst of confetti. Running holds threads whose agent is
working now, and one you've just sent a message to: while your message
still has its spinner (a busy Mac can take a while to pick it up), the
thread has already left the Inbox. If the message can't go, it comes back. A thread that
asks you something keeps its place in the inbox, wake-up or not, and so does
one that has left a job running while it waits for you (a preview server
you need, a job watching for you to do the step): a small grey
arc turning by its time says the job is still going, and hovering it says what it is. Sub-agents are
different: while they're working the thread stays in Running, even if it has
asked you something, as what they find can change what it asks. It comes to
the inbox when they're done, and you can still open it and answer early.
The same goes for a job the thread is itself waiting on, like a landing or a
build: the agent is asked which kind its job is when it has a question for
you with one still running, and if the job has to finish first, the thread
stays in Running until it has.
Hibernating and Archived, at the foot, hold the threads that are put away
(see [Hibernate and archive](#hibernate-and-archive)). They start folded,
showing only how many; click a heading to open or fold it. A thread whose agent
is waiting on its own work stays under Running too, with a grey spinner and
what it's waiting for: on other threads to finish (a fix it needs, a review of
its change), for something it's watching for while its commits aren't on
main yet ("Waiting to land"), for your app to restart onto what it landed, or
for something else it started, such as an upload or a render ("Waiting for the
YouTube upload"). Its card says that rather than Done, as the job isn't over
until it is, and for an upload or a render how often it's checked. A thread
waiting on someone else, such as a PR review, is under Hibernating. Hibernating also
has the threads that have booked a message to themselves for later (an
agent saying "I'll check again in 20 minutes") and have nothing for you
until then. Each row says when it wakes, soonest first. When the time comes
one of these runs again, and lands in the inbox when it's done.

Your runner decides which of these a thread is in, so the Mac, the iPhone,
Android and the website all sort it the same way, and so does another Mac
looking at this one's threads. A thread still asking you something counts in
the badge until you've done it, whether or not you've read it. One whose login
has run out of usage stays in the inbox and counts too, as you may want to move
it to another login; it carries on by itself when the limit resets.

To keep a thread at the very top, star it: hover its row and press the star,
or use its right-click or ... menu. Starred threads sit in a Starred section
at the top by default (above Inbox), whatever they're doing,
hibernating ones too, in the order you starred them, so they don't jump around.
Archiving one moves it to Archived; bring it back and it's starred again.
You can drag any section heading up or down to rearrange the sidebar's
sections; open sections fold while you drag and reopen in the new order when
you drop, and Threadbear remembers your order. To leave a section out of the
list altogether, right-click the list's background or any section heading and
untick it; a heading's menu starts with **Hide** and its name. The number by
each section is how much it holds, and **Show All Sections** brings
them all back. A plugin can add a section of its own, below Running until you
move it ([Plugins](#plugins)). Search still finds threads in a hidden section, the number on
the Threads icon still counts a hidden Inbox, and Show Hibernating or Show
Archived in the Go menu brings that one back until you fold it. While scrolling through a long
section, its heading pins to the top of the list (click it to fold the section
and snap back to the top, or press the up arrow on the right to scroll to the
top without folding), alongside a fading overlay scrollbar; clicking the
Threads icon in the left rail while already on Threads also jumps back to the
top, and at the top it folds the list away. Folding Archived resets its list back to the newest 20 rows.

To group a project's active threads in a section of their own, choose Show
section in Threads from the project's menu or page. It pulls only that
project's Inbox and Running threads (never Hibernating or Archived, and Starred
still wins), hides itself when the project has no active threads, and drags up
or down like any other section heading.
With Tasks on, the Inbox can list tasks too, above its threads.
On desktop, right-click the list, open **Tasks in the Inbox** and tick the views whose
open tasks you want there, or right-click a view in Tasks and choose **Show in
Inbox**. None are ticked to begin with. A task in several of those views is
listed once, and one that a thread in the Inbox is already working on isn't
listed again when it's that thread's most pressing task: that thread's row
shows the task's number and due date instead. The most pressing
come first, past the first few there's a line to show the rest, and they
count in the Inbox's number. Click a task to open it beside the thread, click
its circle to mark it done, or right-click it for its menu.

The iPhone and Android apps and the website list the same tasks in their
Inboxes, from the views you ticked on desktop. On a phone, tap one to open it, tap
its circle or swipe it left to mark it done, or hold it for its menu. On the
website, click one to open it on the Tasks page, or its circle to mark it done.

The search box at the top, beside the New thread button, looks through
every thread, the put-away ones too. Type part of a title, or of a thread's
last reply, and each section shows only the threads that match, with folded
ones opened. It also matches a few search words the librarian gives each
thread, so "dentist" finds a thread called "Wisdom tooth meeting location".
The x clears it.

On the iPhone, Android and the website the search box also finds threads by a
word in any message, yours or the agent's, and by an agent's one-line tool
calls (not what the tools printed). It takes whole words, or the start of the
last one. Threads that match by name come first, and there's always room for
ten more found only by a message. On the website those are at the end, under
**Inside threads**, archived ones too: each has up to two lines of what was
said, who said it and when, with your words marked, and a click opens the thread
at that message. Offline, Android and the website search the
threads they have loaded and say older messages weren't searched.

The iPhone has **Inside threads** too, and says the same offline. Tap one and
the thread opens at that message, with a bar beside it and your words marked.
In a long thread it says "Finding the message" while the older part loads. After
about 600 messages it stops and says "This is further back", and **Keep
looking** goes back through as many again. Scrolling, tapping, typing or closing
that note stops it. New messages don't move you unless the end of the thread is
on screen: **Go to latest** takes you there.

Android has **Inside threads** as well, and opens a thread at the message in the
same way. It looks back through about 2,000 messages before it stops, and
**Load older** goes on from there.

On the Mac, with the [Thread search](#experiments) experiment on, the search
also looks inside this computer's threads. Under the threads that match by
name, **Inside threads** lists those where your words were said, archived ones
too: when it was said, who said it (you, the agent or a tool) and the line
itself, your words marked. It starts from three letters. Click one, or press
Return for the first, and the thread opens at that message with a bar beside
it; the up and down arrows go through the rows. In a long thread it says
"Finding the message" while the older part loads, and if that's a lot it stops
and asks whether to keep looking. **Go to latest** takes you back to the end.
When a search runs out of time it says there may be more, and when the messages
couldn't be searched and no name matches, it says that. The ⌘P box looks at
names only.

With the same experiment on, agents can search every word of this computer's
threads, tool output included, with `search_threads`, and open what they find
with `read_thread`. Ask one "find the thread where we fixed the land queue" and
it looks there. Text is scrubbed of secrets first, and threads in a folder
marked private are left out. With Convex connected, turning it on yourself also
sends that text to your own Convex, tool output included, so your other
computers can be searched too: secrets are masked, which can miss one, and
private folders stay out. Each computer has its own: turn it off there and that
computer stops sending, and what it sent is in no search. An update never starts
sending. If `tb status` on a computer says its threads aren't sent, turn it off
and on again there. On the main Mac
agents search all
your computers, asleep or not, and the answer names each one that wasn't
searched (`tb runner archive` lists them). On your other computers they do too,
once you turn Thread search on there: it's the one switch, for sending that
computer's threads and for searching the rest. A thread started by an email or
another tool doesn't get `search_threads`.

### What a row tells you

Each row has the thread's title, with its project under it (or its folder,
when it's in none). Hover that line to see the last thing you said to it
(for a thread you didn't start, who started it and why).
The tile before the title shows the project too. Your phone's list shows the
same line. A title in bold needs you or has a reply you haven't read.

A thread you didn't start has a small mark before its project: a ladybug
or other tool symbol for a tool such as Sentry, a clock for a schedule, a
pawprint for another thread's agent, books for the librarian. Hover the line
to see who started it and why.

Before the title, in the gap at the left:

- **A blue dot**: the thread has finished and is waiting on you, with a
  reply you haven't read yet. It stays near the top of the inbox.
- **A row tinted in your accent color**: the thread, in Starred or the
  Inbox, still needs an answer or a step from you. Opening it takes the dot
  away but not the tint, which stays until you answer, tick everything it
  asked, or put the thread away. The open thread has its own highlight
  instead. A thread with others folded under it is tinted while one of
  those needs you; a folded folder, project or machine group keeps its dot.
- **A tick**: the thread has finished and said there's nothing needed
  from you. It shows until you open the thread, so you can see at a
  glance what got done while you were away.

At the right of the row:

- **Working**, with a spinner and a timer: the agent is busy. In the
  Running section the spinner and timer are enough, so the word is left
  off.
- A grey spinner with something like "2 sub-agents": the turn has ended
  but helpers or jobs it started are still going.
- A small dot with "In line 57m", "Working 9m" or "Gone quiet 34m": the turn
  has ended, and that's what the job it left running is doing. In line (grey)
  means waiting for its turn on a shared build machine or to land. Working
  (blue) means it's writing output or using the computer. Gone quiet (amber)
  means neither for half an hour, so it may have hung. With several jobs it
  counts them, "6 working 20m", with the longest one's time. Hover it to see
  each job. When Threadbear can't tell, it says "1 job".
- The blue dot, with an approval card at the end of the thread and no
  grey line: a sub-agent is waiting on your answer. It waits as long as it
  takes, whatever the agent does in the meantime, and carries on when you
  answer. Stop closes the card and stops that sub-agent.
- A time: the thread is idle, or the blue dot on the left says it's
  waiting on you. After a while Threadbear stops an idle
  thread's agent to save memory, and your next message starts it again
  where it left off.
- **Failed**: the last turn ended with an error. Read the thread to see why,
  and send a message to try again.
- **Waiting for connection** (on the Mac and the iPhone): its turn failed
  because your internet, or its provider's API, went.
  It carries on by itself once the connection is back, so there's no need
  to tell it to continue. A thread in a pool whose provider's API is still
  down two minutes later moves to a login of another provider in the pool
  that answers, and carries on there. Logins of the same provider aren't
  tried, as they share the API that's down. A thread pinned to one login,
  or on a model you picked yourself, only waits. If your own internet is
  down, no API answers and nothing moves. A thread cut off mid-turn because the Mac or
  Threadbear restarted carries on by itself too, once it's back up.
  Threadbear asks the agent to check what already happened before trying
  again. If it can't tell whether an action went through and a duplicate
  could matter, it should ask you first.
- **Stopped**: the runner restarted while the thread was busy.
- **Waiting for room**, with a time (on the Mac and the iPhone): every login it could use has hit its
  limit (see [Accounts, pools and Usage](#accounts)). It carries on by
  itself when one has room again. A box at the top of the message field
  says so, with Continue now, which opens the model picker on the login
  with the most room, and Carry on by itself (Yes or No) to have it wait
  for you instead.

Your messages from the phone app have a small phone beside the words or
pictures. Hover or click it to see where the message came from.

### Reading a reply

When an agent finishes a piece of work, its reply is the message it
writes at the end: what it did and what it found. While it's being
written, each new piece fades in as it arrives. Everything it did to
get there, its notes, thinking, commands and edits, is one line above the
reply, "Worked for 2m 13s": click it to open it. Pictures it made stay
out, as they're often the answer. When the agent carries on by itself
after that (to check its change once the app restarts, say), the
follow-up joins the same line, so there's still one reply to read. When
it picks up again because a sub-agent or a background job finished, a
pill with a clock between its messages says how long it waited and what
finished ("6 min later · Mine the repo finished"), or what Threadbear told
it when its own message started the turn ("5 min later · Codex answered");
on the desktop, click it to see everything that finished.
The iPhone and Android apps and the website draw the same line. When
it needs something from you, a card under the reply asks, and each answer
says what happens if you pick it. If you'd rather have a few short
bullets in place of the agent's message, ask a thread to turn off One
reply (`"oneReply": false` in runner.json). A link with ↑ after it goes
to the step it's about: click
it and the work opens there, with that step lit up. A link to another
thread opens that thread.

A message from a schedule or from another thread's agent shows as one
line on the desktop, the iPhone, the Android app and the website: the schedule's name or the sending thread, then what
the schedule's check found (its words, not the raw fields after them) or the message's first sentence. On the desktop a
schedule's line is a pill with a calendar, like Threadbear's own notes (an agent can
give its message a subject, which then comes first). Click the line
to read the whole message, and click its top line to fold it again. The
message a thread starts with stays open, since it says what the thread is
for.

What Threadbear did to a thread between replies (put it to sleep, woke it,
archived it, moved it to another login or folder) shows as a small pill on a line across the thread: an icon in that kind's colour, a
few words and the time, in amber when something went wrong. Click it and
the line opens into a box with the whole sentence, what it names (when,
who asked, which login) and buttons for what you can do about it now, such
as Wake now while the thread is still asleep or Should've shown me while
Quiet inbox still has it archived. The iPhone and Android apps and the
website draw the same pills and boxes, except that on the phones a pill
that opens leaves its time out, to fit more words, and shows it in the box. On the website a box has Wake now,
Should've shown me, Show schedules (on a schedule's note or message) and Open
Usage (on a login's note) too, and on the iPhone and Android Wake now and
Should've shown me. They show only the notes that sync (a login or folder move, a saved message,
putting a thread to sleep, waking or archiving it), and a thread on an
older runner shows its notes as plain pills with the sentence.

To find something said earlier, press ⌘F (Ctrl-F on Windows and Linux): a
find bar comes up over the thread and counts the
matches as you type. Return or ⌘G goes to the next one and Shift-Return or
⇧⌘G to the one before, going round at either end; Escape or Done closes it.
It finds words in the work too, so a match in a command's output, a
thought or a folded message opens that line, and the "Worked for" line it's folded into, and
folds them again when you move on. Matches in a reply are marked in its
words, and a bar beside the row says which one you're on. It searches the
part of the thread that's loaded: going back past the first match loads
the earlier part. With a file showing in the pane and clicked into, ⌘F
finds in the file instead.

An agent can draw a diagram or a small page in its reply: a ```` ```mermaid ````
block shows as the diagram (drawn with [Pele](https://pele.run/), in
Threadbear's colours, light or dark), and an ```` ```html ```` block as the
page. On the desktop app the box's controls stay out of the way until the
pointer is over it: then a small toolbar appears over its top-right corner
with the language, and the zoom pill and resize handle show. Its Diagram / Source
switch (Preview / Source for a page) flips it to the code, the copy button
copies the code, the horizontal arrows widen the box past the reading column
(or fit it back), and the diagonal arrows open it full size in a window of its
own. Inside the box, drag to pan, pinch or ⌘-scroll (or use the floating zoom
pill) to zoom, click to scroll a tall page with the trackpad, and drag the
bottom handle to resize its height (dragging taller also widens it past the
reading column; double-click the handle to reset). A diagram that can't be
drawn says why above its code. A page is only shown,
never run: its scripts are off, it can't reach the internet or your files,
and it can't open anything, so only its own styles, SVG and `data:`
pictures appear. Your phone draws up to four rich blocks per message; further blocks show their source. The phone captures each preview into a static image and releases its browser within three seconds, with at most two drawing at once. Embedded raster pictures pass the phone’s size and frame checks and become still thumbnails; embedded fonts use the system font. The arrows open a preview full screen. The new desktop app draws
them with Chromium, which it downloads the first time one needs it: the box
asks "Show this diagram? It needs the web runtime, a 141 MB download, once."
with Install web runtime and Not now, and shows the code until then (or
after Not now, until the app restarts). Settings > Advanced > Web runtime
says where it's got to and installs it too. If Chromium doesn't start, a
web panel and that row say why, with Try again, or Restart Threadbear when
only a new run of the app can try again (Chromium starts once per run);
the window and what you've typed stay. Its own log is `web-runtime.log` in
the `web-runtime` folder of Threadbear's data folder.

For something that moves or that you can turn around (a 3D model, an
animation, a small simulation), an agent can show a **live page**: one
self-contained HTML file it puts in its reply like a picture,
`![Garden lights](/path/garden.html)`. On the Mac the reply shows a compact
bar with its title and filename; clicking it opens (or focuses) the page in
the side pane beside the thread, where you can widen it and open or share a
web copy. On the iPhone the thread shows it as a card with Run (it goes up
the way pictures in replies do, at most 10 MB; the Android app and the
website don't run them yet). It stays sealed off: it can't reach the internet
or read any file but its own. On the Mac, clicking a web link in it shows the
whole address and asks before opening it; on the iPhone links in it
don't open (use **Open on web**). On the Mac its
scripts run only once the web runtime is inside the app, where macOS seals
Chromium off from your files too: the app puts it there at its next update
after you install the runtime, and until then the side pane says so. A page
an agent only pins stays on the Mac.

The installed Mac runner checks the web runtime's CEF pin daily while a
runtime is installed. Updates and
`tb status` warn if it is two weeks behind stable, or the check has failed
for three days, when an agent can update it. While it's only waiting on
cef-rs, the Rust bindings Threadbear needs for the newer CEF, that's a quiet
line in the Updates panel, with nothing flagged. Bringing in a Threadbear update carries a newer pin when
one is available. When an update moves the pin, the app downloads the new
build by itself if you'd installed the runtime before, rather than ask
again. Chromium's sandbox is on once the
runtime is inside the app's own bundle, which the app's updates do, but its
browser process isn't sandboxed, so keep these updates current.

Text an agent writes for you to send somewhere else (a Slack message, an
email) comes in a ```` ```slack ````, ```` ```email ```` or
```` ```draft ```` block. It shows in a box the way it'll go out: every
line where the agent put it (the rest of a reply joins single lines up,
as Markdown does), and a Slack draft's `*bold*`, `_italic_`, `~strike~`
and `<url|label>` links drawn as Slack draws them. Copy, at the box's
top right, puts it on the clipboard with its links and bold, so it
pastes into Slack or Mail as it looks. The phone and the website show it
the same way.

To change a draft before the agent sends it for you, press Edit beside
Copy, change the words and press Done (or ⌘Return). The box says
"edited" and shows your version, and Undo puts the agent's back. Your
version goes on the end of your next message to that thread (an answer
on its card counts, from the thread or a project page), with a line
asking the agent to use your words, so picking "Post and close" posts
what you wrote. Until then a chip over the message box says so ("Your
edited email · 2 lines changed"): View shows the draft in its reply,
and × puts the agent's back, as Undo does. Once sent, your message
shows the same chip under your words in place of that line, and Show
opens the draft you sent; the website and the phone show it that way
too. The change is kept on your Mac, in the desktop app.

A reply that needs nothing from you ends with a Done card at the bottom
of the transcript, with an Archive button to put the thread away. Like a
Needs you card, it scrolls naturally with the transcript so follow-ups
and loose ends don't crowd the reply above it; once it scrolls out of
view, a slim sticky bar appears over the message box with a Jump ↓ button
and Archive (and any follow-ups you've ticked show as chips over the box
so nothing goes unseen). While a
job or sub-agent it started is still going in the background, the card
says Still running instead, with no Archive, and turns into Done when the
work is over. When something it talked about is
still worth doing (a piece it didn't get to, a check that's due), the
card lists them under "Or carry on". Click any of them to tick them
(click again to untick), add anything you like in the message box, and
send: the ticked ones go to the agent together, with your words. When
the follow-ups are mutually exclusive directions rather than independent
steps, the card shows them under "Or pick one" with radio buttons (and
a Recommended badge if the agent recommends one) so clicking one picks
just that direction. Each follow-up has a faint ⋯ at its right (always
there on a phone) with the rest of what you can do with it: **Add to my
next message** (the same as clicking the row), **Start it in a new
thread**, **Save as a task**, and **Ask what this means**. Start it in a
new thread hands that follow-up to a fresh thread of its own, in the same
folder (a fresh worktree, if the repo uses them), login, model and
projects, with a line pointing back at this thread so the agent can read
it for context. You stay where you are, so you can start two or three,
and this thread gets a note for each. Click or tap the note to open the new one, on any Mac, the phone or the website. The follow-up itself says "Started in a new thread" from then on, and that opens it too. Asking again for the same follow-up opens the thread it already started. Not sure what one means?
Ask what this means toggles the same way as ticking, so you can ask about
several, tick others, and send them all together. A PR, thread or task a follow-up
names is a chip in its words, as in your own messages: click the chip to
open it (a PR opens beside the thread), and the row stays as it was.

Before you archive, the Done card says what's still open, so you don't
have to ask the agent first. Threadbear checks it itself: commits on the
thread's worktree branch that aren't on main, files in its worktree that
aren't committed (or, for a thread with no worktree of its own, files it
changed that aren't committed and commits it made that aren't pushed),
work it pushed that isn't on main yet (naming the PR when one is open on
GitHub, as a chip that opens it), threads it started that are still working or waiting for you,
and a background job it's still running (archiving would stop it). The
agent adds the things only it knows, like a reply it's waiting on from
someone. They're listed under "Still open": a thread opens from its line,
and Land is the chip above the message box. A check-in it booked shows
under "Coming back", as the thread comes back by itself when it runs. If
nothing is left, the card just says Done, so Archive is safe. It checks
again when you open the thread, after an action like Land, and when a
thread it started finishes. The phone's and the website's Done cards
show the same list, and so does this Mac for a thread on another Mac.

When
the reply does need you, a Needs you card sits at the bottom of the
transcript, outlined, listing what to do; the same list is near the top of the
thread's [Highlights](#highlights), with a box to tick off beside each
one. Its heading says what's wanted ("Decisions needed" when every ask
has answers to pick). When there are several asks and they'd take a lot
of room, the card shows one at a time, with ‹ 1 of 3 › by the heading;
picking an answer moves on to the next ask still waiting for one. The card
scrolls naturally with the transcript so you have the full screen to read
the reply above it; once it scrolls out of view, a slim sticky bar appears
over the message box with a Jump ↓ button to take you back down (and any
answers you've already picked show as chips over the box so nothing goes
unseen). On a done card, the chevron at the top right collapses it to its
heading and brings it back; ⇧⌘E (Thread > Collapse Card) does the same from
the keyboard. Once you reply, the card goes.

With the **Clearer thread completion** experiment on (Settings > General >
Experiments), the agent can report progress on every task in your request.
The card shows how many are completed and which are pending or blocked,
including work carried across turns. "Reported by the agent" labels that
list. The card goes once you reply, but the list stays in the thread's
[Highlights](#highlights) under **Task list**, so you can look at it again
without asking. Threadbear checks loose ends separately; only a successful empty
check says "No loose ends found". An unavailable check makes no such claim.
To omit automatic PR reminders for particular GitHub repository owners,
set `looseEndsIgnoredPrOwners` in runner.json to their owner names. This
keeps unpushed commits and other local-work warnings. The preference applies
when the runner next starts; agents should also respect it in their replies.
An agent that worked on something and left the list out is reminded once
before its turn ends, whichever model it is.
Action buttons such as It works and Archive keep their neutral fill with
a thin amber left edge. Archive stays manual. A thread without reported
tasks keeps its usual card; turning the experiment off restores that view.
In the desktop app, a done card with tasks, loose ends or follow-ups has the
same chevron beside Archive: it folds the card to its heading line until the
next card comes.

Each answer on a Needs you card has its own row. The line underneath
explains what happens if you pick it. Older cards may have only the answer.
Click a row to tick it. Your picks go with your next message. To answer an ask in your own
words, click Something else under it and write in the box that opens
there. You can paste or drop screenshots in that box too, or use its
picture button, and each goes in where the cursor is as a chip, as in
the composer. Each ask can have a box of its own. Return in a box takes
you on to the next ask that hasn't got an answer yet (a box left empty
doesn't count as one; Shift-Return adds a line), and once they all have one it sends the lot as one message, with
anything you wrote in the message box at the end. Return in an empty
message box does the same with your picks. To send with some left
unanswered, press ⌘Return.

If the agent finishes another turn before you've sent what you wrote, your words
stay. When the new card asks the same thing, even as "Still open: ..." or
with other answers to pick, they're in that ask's box. Any whose question
has gone move to the message box, each on its own line after what you'd
typed there. One that would start the message with ! or / gets its question
on the line above, so it isn't run as a command. Your words stay too if you
send something else while that other turn is still running, and go once
you've replied to the card, here or on your phone. An answer you only ticked isn't kept, so tick it again if it's
still right.

You can answer with the number keys too. While the message box is empty and
the card's on screen, each answer shows its number: press it to pick that
answer, or 0 for Something else, then Return to send. With several asks the
numbers are on the one that's next. Once there's something in the box,
numbers type as usual.

When an ask is about pictures the agent put up to compare, its button can
open the review pane straight from the card.

A reply can have buttons partway through it, beside the line they're
about, so you can set jobs off as you read without typing: one starts a
new thread with a brief the agent wrote ("Fill in the form"), another
sends a message to a thread that's already going, and a third opens a
web panel from another folder's plugin beside the thread (the Daily brief's
"Go through comments" opens the YouTube panel), as often as you like. Hover over a button to
see the brief and where it runs. Nothing happens until you press it, and
it only runs once: after that it turns green and opens the thread it
started. The agent hears which you pressed with your next
message, so a go ahead in your reply doesn't set the same job off twice. It works the same on your phone and the website, except a panel button, which only works on the Mac. A thread
without Full access can't make a button that does more than it could
itself, and that's checked again when you press it.

On the iPhone and the Android app, tap Reviews in the thread's top bar, or a
review link in a reply. You see one option at a time, as in the Mac's pane: its
pictures one under the other, with the agent's marks drawn on them and its notes
underneath. Swipe sideways, or tap a small picture along the bottom, for the next
option, and tap a picture to see it full screen and zoom in. Tap the ring on a
small picture to pick that option, write a reply if you like, then Send. A star
is the agent's pick. Reference options are there to compare and can't be picked.
The pen at the top hides the agent's marks, and then tapping a note shows just its
own. When the thread runs on a Mac, an HTML option's still is the page once its
scripts have run and its fades have finished. Videos and sounds play in place, up
to 10 MB each. On iPhone, a delivered HTML option has **Interact**: it opens full
screen in the sealed offline view, with **Stop** at the top. Android keeps HTML
static. Bigger media shows its still, so open it on the Mac.

The mark button at the top puts a circle, a highlight or a pin on a picture and
its number in your reply, as on the Mac. The thread's Mac has to be on to load
the review and take the answer, and it sends the stills, videos, sounds and
single HTML files only once you open the review, so they can take a moment to
turn up. Pictures pasted into an answer on the Mac stay with it, though the phone
doesn't show them, and so do marks made on the Mac: yours from the phone are added
to them, up to 20 in all. Reviews need your backend on API 86 or newer; marks,
videos and sounds need API 106 or newer. If the review changes on the Mac while
you're answering, your answer stays in the sheet while it reloads, ready for you
to check and send again.

The website has the same pane over the whole window: click Reviews in the thread's
header, a review link in a reply, or the card's button. In a wide window it's laid
out as on the Mac, and in a narrow one as on the phone. ← and → go between
options, and ⌘Return sends. Your answer stays while the review is closed, until
you reload the page.

In the thread, a review's card shows the agent's lead and each option's
small picture and name. Click one to open the review pane on that
option, or the card's button to start at the beginning. Reviews from threads on
other runners (API 131+) load and answer in the same pane through Convex.

On the desktop, a review opens in the pane beside the thread, which widens to
fit a page and restores the widths when you send a reply or close it. You see
one option at a time: its pictures, pages, clips and sounds one under the other,
with the agent's notes under each. On macOS 14+, HTML pages run live (sealed
offline); one that freezes the review, or keeps the Mac's processor or memory
busy, is stopped within a few seconds and shows its picture with a line saying
why. Clips play in place and sounds have a play bar; once you've clicked in
the pane, Space plays or pauses the clip or sound you're on. Pinch or
⌘-scroll a picture to zoom in on it, drag or scroll with two fingers to move
around it once it's zoomed, and double-click for actual size and back; once
you've clicked it, ⌘=, ⌘- and ⌘0 zoom it too. A live page zooms the same way,
but while it's zoomed a click doesn't reach it: pinch back out, double-click or
press ⌘0, and you can use the page again. Another option starts fitted. On Windows and
Linux, pictures, marks and notes render natively in the pane and clips, sounds
and pages open in their own apps. A note with a small coloured ring points at
part of the picture, circled there in the same colour; the pen on the pane's bar
hides those marks, and then one shows only while you point at its note. Along
the bottom is a small picture of every option, with a star and Recommended on
the agent's pick: click one to see it, and tick the ones you want. Ticks show as
chips over the message box, each with × to take it back, and your next message
(or Return with nothing typed) sends them as the review's answer with whatever
you wrote or pasted. Another chip names the option you're looking at, the
picture, and how far into a clip: your next message tells the agent, so it knows
which one you mean, and × leaves it out. A message sent with nothing ticked is
an ordinary message, as before.

An agent can also ask several visual questions in one review. On desktop, a review with two questions or more has an answer
tray along the bottom of the pane (one with a single question shows as an
ordinary review), with a row for each question: the question and its answer so far on the left, then a
small picture of each of its options. Click a picture to look at that option
above; click the ring on its corner to pick it (a new pick replaces the old
one for that question). The **⋯** at the end of a row offers **None of these**,
which tells the agent none of them work, and **Decide later**, which keeps that
question for a new review while you send the rest (both for local reviews).
Once you've clicked a picture, ← and → move between that question's options
and Return picks the one on show. Under the rows, write a note for the agent
if you like; **Send** says how many questions are left and sends every answer
and the note together once each has a pick, None or Decide later. The thread's
own message box stays an ordinary one: a message sent there leaves the review
waiting, and says your picks so far rather than the option on show. On the phone,
and on the website in a narrow window, you go through the questions one at a time:
the numbers along the bottom go between them, with a tick on the ones you've
answered, and the **⋯** beside them has None of these and Decide later (both need
your backend on API 189 or newer).

Short tables in replies stay aligned with the prose and as wide as their words
need. Wide tables, wide Mermaid diagrams, and wide or expanded HTML pages grow
symmetrically past the reading column when the window has room, and wide tables
scroll sideways inside the reply on narrower panes (with a visible horizontal
scrollbar, edge fades, two-finger trackpad swipes, Shift-scroll, and dragging
with the middle mouse button held) so words don't snap mid-word. List items
have space between their lines.

Inside a thread, rest the pointer on a link for a moment, in a reply or on a
Needs you card's buttons, to see where it goes: a picture of the file, or
the page's address. On a Mac a local PDF shows its first page and a video
its first frame. A PDF over 16 MB or a file that can't be previewed keeps
its file symbol. Click it to open it (the middle mouse button works
too). A file the side pane can draw opens there: Markdown, text, a page, a
picture, a PDF, a video or sound file on a Mac, data and logs (JSON, YAML, TOML, CSV, `.log`) and code
(TypeScript, Python, Rust, shell scripts and the rest), data and code
coloured. Anything else opens in its own app, and ⌘-click opens any file
there. A path with lines after it, in a link or in a reply's code
(`server.ts:12` or `server.ts:121-125`), opens with those lines tinted,
marked beside their numbers and scrolled to. If an agent already has that page
open in Chrome through [BrowserBear](https://github.com/mikecann/browserbear)
(say, a sign-in page it wants you to use), the click brings the agent's tab
into your Chrome window rather than opening a second one. When Chrome is
your browser, you have BrowserBear, and Chrome has more than one window
open, a web link's right-click menu has **Open in Chrome**. It lists every
window by its profile's name, with the icons of the tabs open in it, so the
page opens as a new tab in the one you pick. The windows stay in the same
order whichever you used last. A link to a file
without its whole path (`shorts-plan/candidates.md`) is looked for from the
thread's folder, as a path in a reply's code is. Web addresses written in
inline code are links too, still drawn as code: `github.com/owner/repo`
opens as HTTPS. Common web endings count without a scheme; file names
such as `readme.md` stay files. On the phone and the web,
links to files on the Mac only say so. A link that isn't a web page (one
that would open Slack, System Settings or another app) asks before it opens,
naming the app, on the Mac and the phone, and so does a file that isn't a
plain document (a `.command`, an app, a kind Threadbear can't place).
For a kind it can't place, the question names the app it opens in and
offers to always open that kind there ("Always open .tandem in Tandem"),
so your own apps' files stop asking. To take that back, remove the entry
from `trustedOpeners` in `desktop-links.json` in the data folder and restart the app.
Another Mac's program never opens here, and its replies never show
pictures from this Mac: a picture in one comes from that Mac, through your
Convex backend. If it couldn't be got, its place says so, and a click tries
again.

On a Mac, selected words offer Look Up, Translate, Services and, where the
Mac supports it, Writing Tools. The app menu's Services uses the selection
in the focused text box, or the selected words in a reply. Passwords and
one-time codes stay out of these menus. A Service can replace an unchanged
selection in a text box, and Undo restores it. Replies, picture selections,
multiple cursors and an active input-method composition are copy-only.
Control-Command-D looks up selected words. Writing Tools opens the Mac's
native commands, including Show Writing Tools, Proofread and Rewrite.

On Windows, file links and their hover cards only read local drives. A UNC
share, mapped network drive or device path is refused, including through a
local symbolic link or junction. A local link to another local file works.
WSL's `\\wsl$` and `\\wsl.localhost` paths count as shares too. Files on
ordinary disk and CD/DVD volumes work; third-party virtual drives such as
VeraCrypt and RAM disks are refused until the app can verify them. An open
Terminal shell holds off an automatic update restart on Windows: the app
cannot yet tell whether PowerShell is waiting or running a command. On
Windows, for now, a plugin's buttons run when you click them, but its checks
after a turn wait as a button, and a panel filled by a command stays empty.
A repo's worktree teardown doesn't run either, even once you've trusted it.
A new worktree's setup is run by the thread's agent instead, as its first
step and with the access the thread has, so on Ask before edits you approve
it like any other command. A folder's Claude Code hooks and the settings
that run commands stay off too. Setup and hooks says so beside each one it
affects, and a new worktree's thread says who runs its setup, or why it
didn't run. A schedule's check doesn't run in a repo's folder either.

The Browser panel, the globe on a thread's right-hand rail, lists the pages a
thread's agents have open through [BrowserBear](https://github.com/mikecann/browserbear):
in the agents' own browser ([Helium](https://helium.computer), which runs with
no window) or in one of your Chrome profiles. Each page has a still of how it
looks and what the agent is doing in it, and Select on page (Add from page).
One with a window also has Show window, which brings it to the front. The panel
doesn't draw the live page or take clicks for it: you use the page in its own
window. `browserbear agent-window on` gives the agents' browser real windows,
which open behind yours without taking the focus.
An address typed at the top opens a new page in the agents' browser.

You don't need Helium. Without it the agents' browser is Google Chrome with a
folder and sign-ins of its own, apart from your profiles, and it needs no
extension. If BrowserBear isn't running, the open pane starts it. If that fails
the pane says so, with Try again. The pane can only start a BrowserBear whose
`scripts/install.sh` has written `browserbear-service`, so an older install
needs it run once more.

Settings > General > Browser has Open pages beside Threadbear, off to begin
with. With it on, Show window and Select on page put the page's window next to
Threadbear's, on whichever side of the screen has more room, and after a pick
(or Escape in the page) Threadbear comes back to the front on the thread you
picked for. Move or resize the page's window and it opens that way from then
on. If Threadbear's window leaves no room (it fills the screen, say), it's
made narrower, its left edge staying where it is, and the page takes the space
that opens up on the right; Threadbear's window isn't widened again after. On a
screen too small for both, or when Threadbear is full screen, the page's window
stays where it is. Only windows in the agents' own browser are moved, never
your own Chrome's.

Select on page pins the current thread, brings that page's real window forward,
and turns on a temporary picker overlay in the page. Hover outlines an element,
click picks it without navigating or submitting forms, scrolling keeps working
including inside nested containers, and Escape cancels cleanly. A small bar at
the top of the page also switches to Region (drag a box to crop what is visible,
including over cross-origin frames or closed controls) or Text (highlight text
and press Return to attach a quote). While you are picking, agents cannot click,
snap, evaluate or navigate that tab, and unclaimed tabs in your own Chrome stay
read-only. The capture lands as a preview in the pinned thread's message box
with the cropped screenshot, title, sanitized address (token parameters
removed), optional quote, collapsed element details, a reminder to check the
image for visible secrets, and Discard. Nothing is sent until you press Send.

When the agent needs you to do something in a page (sign in, approve, pay),
handoff brings that page's window to the front. For a page in the agents'
browser, when that has windows, it also opens this thread's Browser panel, with the page first in the
list, marked with an amber dot, and a Done button, even if the panel was closed; your selected thread
stays yours. The agent waits for Done or for the page to settle after your step.
Normal browsing by the agent doesn't open the panel.

A file or folder link clicked in a reply or Highlights opens as a normal panel
tabbed beside Highlights (with its controls, Reveal and Open buttons in the
panel bar), rather than replacing Highlights. Un-moved file and folder panels
follow their thread: they close when you switch threads and come back when you
return or relaunch, while dragging one into another split or a window of its
own keeps it open across threads.

A link to a folder opens a folder panel that works like a Finder
window (a link to an app, such as `/Applications/Bearmail.app`, launches it instead). Double-click a folder to go in, or a file to open it in its own tab.
Press the space bar to open the picked file in the pane, or use the path along the bottom
to go up. Its back and forward arrows take you back to where you were and on again, and
after going up, the folders you came from stay in faint grey after the one you're in, to
click to go back down. ⌘↑ goes up too, and ⌘⇧.
shows hidden files. The button in the bar, or Show as in the right-click menu, swaps the list for
icons, with thumbnails of pictures, and the list sorts by whichever column
you click. Right-click the empty space under the list to open the folder in
Finder or copy its path. It works for folders on your other Macs too, though only this
Mac's pictures have thumbnails.

When a reply names a file or folder that isn't on this Mac, clicking it looks on your
other computers. If one has it, the folder opens with that computer's name on its tab
("YouTube on bruce"). A file there opens its folder with the file picked, as its
contents stay on that computer. If none has it, the thread says where it looked.

A file open in the pane has the same path along its bottom, ending with the file's
folder. Click a folder in it and the tab shows that folder with the file picked, and the
file in faint grey at the end of the path; the back arrow takes you back to the file. If
that folder already has a tab, it comes to the front instead.

On a Mac, Office and iWork documents in the pane show a read-only Quick Look
thumbnail. Videos and sound files (WAV, MP3, M4A, AIFF, CAF, FLAC, AAC) have
playback controls, and PDFs can be read and scrolled.
The thumbnail cannot follow links or run document actions. Open the document
in its own app to work on it. Files from another Mac stay on that machine.
Documents over 256 MB can be opened in their own app instead.

Files, the folder on a thread's right-hand rail, opens the thread's own
folder that way, without a link to it. Click it again to close it.

A folder on this Mac has a search box at the top that looks inside its
files: type, and the list gives way to every line with those words, file
by file, with line numbers. Folders like `.git`, `node_modules` and build
output are left out, and so are big files and anything that isn't text.
Click a line to open the file there with the words picked out, and the
back arrow brings you back to the same results. Clear the box for the
folder again.

A file you open in the side pane stays open until you close it with the
back arrow. Going to Highlights or another panel and back, or to another
thread and back, finds it where you left it, scrolled to the same place.

Code and plain text in the side pane open ready to type in, with line
numbers down the side; the check mark in its bar puts the file away to
read, and the pencil brings it back. Nothing is written until you type.
Lines a link named lose their tint as soon as you do. What you type is
saved a moment after you stop, and ⌘S saves it straight away. The
magnifying glass in the bar, or ⌘F in the file, finds words in it,
lighting up every match and counting them, with arrows for the next and
the one before. While you're editing, the same bar has Replace and All,
to change one match or every one. If the file changes on disk while you have unsaved edits (an agent
rewrote it), nothing is written over: a bar asks whether to take the
file's version or keep yours.

A `.patch` or `.diff` file opens in Unified. Each file shows how many
lines were added and removed. Click its name to fold it or open it again.
The two columns of numbers refer to the old and new files. ⌘F searches
the changes and their surrounding lines, even in folded files. Pick Raw
in the tab bar to see the patch itself or edit a local copy. Editing
the patch doesn't apply it. A link to a specific patch line opens in Raw.
Large patches (400,000 bytes or more, or over 20,000 lines) and patches
Threadbear can't read as changes open as text.

A Markdown file opens drawn, as a page to read: headings, lists, tables,
code and pictures, with the lines kept to a comfortable width. In place
of the pencil, a menu in its bar switches between Preview (drawn) and
Markdown (the raw text, ready to type in, saved as above), and the next
Markdown file you open shows the way you last picked.

An HTML file opens in the side pane with the styles,
pictures, fonts and media beside it that its markup names. Script files,
SVGs and other pages beside it don't load, so a mockup made of several
HTML or JS files shows only its main page. It's kept off the internet
too, so a font or picture from the web is left out, and its links don't
open. Inline scripts run straight away inside that same offline seal once
the web runtime is inside the app itself, where macOS seals Chromium off
from your files too: the app puts it there at its next update after you
install it, and until then a page with scripts stays static with a bar
saying "Can't run yet". Open the file in your browser to see it with
everything. The GPUI app shows these pages with its web runtime: until
that's installed, the pane asks for it where the page would be.

When your Threadbear deployment is connected, opening a local HTML preview
uploads it automatically to your deployment's file storage (UTF-8, up
to 10 MB) as a **Private** link that only you can open when signed in to
Threadbear in your browser (if you open it in a browser that isn't signed in
yet, **Owner? Sign in with Threadbear** opens an approval modal in Threadbear
on your Mac and signs you straight back into the page). If you send a private
link to someone else, they can click **Request access** (with an optional name);
Threadbear alerts you on your Mac, phone, and web with a one-click **Make
public** or **Ignore** button, and their page opens automatically once you make
it public. Choose **Open on web** to open it in your browser,
**Copy link** to copy the address, or switch the visibility menu between
**Private** and **Anyone with link** when you want to share it. The menu also
lets you **Update web copy** after local edits or **Remove web copy** to take
the link down. The hosted page keeps inline styles, embedded media and inline
scripts inside a sandbox isolated from your Threadbear sign-in, with background
requests, subresources, forms and WebRTC blocked. Frames inside the page (an
`<iframe>`, even one with `srcdoc`) and declarative shadow roots
(`<template shadowrootmode>`) don't work there: the page has them taken out.
Files beside the page stay on your Mac.

When you paste an **Anyone with link** URL into a chat, the chat app can
show the page title, a short description and a picture with the Threadbear
bear. Switching back to **Private** stops new previews. A chat app may
still show a copy it saved earlier.

#### Pages with data

A hosted page can keep data of its own, such as RSVPs, votes or a running
log, in tables stored in your deployment apart from Threadbear's own data.
Declare them once in the page:

```html
<script id="threadbear-tables" type="application/json">
{ "rsvps": { "access": "public-write", "maxRows": 200,
             "fields": { "name": "string", "coming": "boolean" } } }
</script>
```

and the page's scripts get `window.threadbear.data` on the web copy:
`list(table, {limit, order})`, `add(table, data, {id})`, `update(table, id,
patch)` and `remove(table, id)`, each a promise. `list` returns the newest 100 rows unless `limit` (up to 200) and `order: 'asc'` say otherwise, with a `cursor` when there are more: pass it back as `cursor` for the next page. An `id` makes a repeated add
a no-op, and works on tables the caller can list; `null` in a patch clears
that field. `window.threadbear` is missing in the app's own preview, so a
page should check for it.

Each table has an `access`: `owner` (only you), `public-read` (anyone with
the link can list), `public-write` (anyone can add, only you can list) or
`public-read-write`. Anyone else only reaches a table while the page is
**Anyone with link**; you always can. On a public page, **Owner sign-in** in
its header opens it with your access, for reading the RSVPs, say. A table
holds at most `maxRows` rows (500 unless set, 1000 at most) of up to 8 KB
each, and `fields`, when given, fixes each row's fields and their types
(`string`, `number`, `boolean` or `any`). So one visitor can't fill a table,
changes from anyone without your access are limited: one place can hold a
tenth of a table's rows (at least 5, never more than half) and make 30
changes every ten minutes (100 a day), and a page takes 200 changes every
ten minutes and 400 a day. Past that the
call fails with status 429 and says how long to wait. Yours don't count
against those, and deleting rows makes room again. So a page's own scripts
can't flood your deployment either, your writes through the page stop at 1000
every ten minutes (5000 a day; the Data view in the app never counts), reads
at 1200 every ten minutes from each place (3000 across pages, 6000 for a
page, yours apart),
and the page itself sends at most 4 requests at once, about 2 a second after
a first 40, each given up after 20 seconds. Taking a table out of the
declaration deletes its rows, but only when the page names `threadbear-tables` in just that one declaration (or nowhere): anything less clear keeps the stored tables and says why. **Remove web copy** deletes them all.

In the Mac app, a page with tables gets a **Data** button beside **Copy link**, with how many rows it holds. It swaps the page for its saved rows: a tab per table, newest first, **Export CSV** (every row, to Downloads), **Refresh**, and the bin on a row to delete it (a second click confirms). While it's open, new rows show up by themselves within a second or so; if you've loaded older rows with **Load more**, only the counts update, so you don't lose your place, and **Refresh** brings in the newest.

To share a file somewhere else, drag it out of the app: a file link in a
reply, a picture in the transcript, a file in Highlights, a row in a folder
in the side pane, or the picture showing there. It drops as the file itself, so you can
drag a clip straight into a post on X, or onto the Finder.
To paste a picture instead, right-click it in the transcript, or once it's
open over the window, and choose Copy image, or in the side pane and choose Copy Image. Reveal in Finder is
in the panel's bar.

On the desktop, a picture on its own line in a reply (or several, one per
line) shows full size, with a thin frame that lights up under the pointer. Click it and it
grows to fill the window; press Escape and it goes back to its place. When you open a picture from a grid,
use the arrows or the left and right keys to see the others in the grid.

In the viewer or the side pane, pinch
or ⌘-scroll to zoom in on the point under your fingers, up to eight times
the fitted size (or the picture's actual size, if that's bigger). Once it's
zoomed in, drag or scroll with two fingers to move around it. Double-click
goes between fitting and actual size, and ⌘=, ⌘- and ⌘0 zoom in, out and
back to fitting while the picture has the keys (click the side pane's
picture first; everywhere else they zoom the app's text). A new picture
starts fitted. Fitted, dragging the side pane's picture still drags out the
file.

#### The quilt

The desktop app keeps two quilts for you, with 16 felt squares to earn on each.
On the first: your 100th, 1,000th, 5,000th and 10,000th thread, a thread every
day for 30 or 100 days, one started at 3 am, and so on. Ones you managed before
you had the quilt are already there. The second starts empty and counts from
the day you get it: ask the council, finish 100 tasks, take a whole day off.
Switch between them at the top.

A new square is a small note at the top, and **Quilt** shows in the left bar
with a blue dot. Open it and the square drops in and is sewn on, with confetti.
With more than one waiting they go on one after another. Click to skip along,
and Esc closes it: any you didn't get to are still there next time. 1,000
threads and up doesn't wait for you to open it, and takes the window over once
you're at the app and have stopped typing.

**Quilt** goes from the left bar once every new square is sewn on. Right-click
it and pick **Always Show** to keep it there. The rest of the time it's in ⌘K as
**Quilt and achievements**. Point at a square and a tag on a thread says what
it's for and how far along you are. It starts on the one closest to done.

**Share** plays that quilt's squares going on one by one, with the ones you
haven't earned greyed out. **Copy video** copies it as a video to paste into X,
Slack or a message. **Copy picture** copies the finished picture, **Save video**
puts the video in Downloads, and **Post on X** copies the video and opens a post
for you to paste it into. On Linux, copying the video puts it in Downloads too,
as a browser there often can't read it anywhere else. Nothing leaves your
computer until you paste it somewhere.

Deleting threads or missing a day never takes a square away. The iPhone app, the
Android app and the website don't have the quilt.

#### Live pages

The app keeps one list of every HTML page an agent has shown you in a reply or
pinned, and every one you've opened, so you can find a page again without
remembering its thread. **Live pages** in the left bar (⌘9) shows it where the
threads usually are. The overview counts all your pages and projects, even while
you search. It also shows how many pages are shared, have private links, use data
tables or only have a web copy. Click **Live pages** again to return to it.
The overview has no picture; turn on Show the green bear in Settings ›
Appearance › Look to put it back here and on Tasks.

Your Prints are on the list too, each once, with its kind and version.
**All**, **Public** and **Prints** under the search box pick what shows. Public
is what anyone with the link can open: shared pages and published Prints. The
choice is remembered. Right-click a Print for its usual menu.

The most recently opened, shown or saved page comes first.
The project name sits below the title when Threadbear knows it. Hover over
a row for sharing details, its file and the threads it came from. Search by
title or use the filter beside the search box to hide one-offs.

Click a page to use it in Threadbear. If the file is missing or on another
Mac, Threadbear loads the saved web copy into the same viewer. Use **Open on
web** to open it in your browser, including when you want to use the page's
online data. **Copy link** copies the address. For pages linked to a file,
the visibility menu lets you share the page, make it private or remove the
web copy. If both copies are gone, you can remove the row from the list.

When a Live page on the web offers a file, its name and size appear at the
bottom of the window. Choose **Save** or **Dismiss** for each file. Only
save files you recognise. The tray holds up to eight files (32 MiB each,
64 MiB together). Reloading the page clears it.

On the iPhone, **Live pages** in the bar at the bottom of the Inbox lists the
pages that have a web copy, newest first. On Android it's the window button at
the top of the Inbox. Each shows its project, as on the Mac. Search by title, and tap a page to run it on the phone,
with no internet. A page that saves data says so: **Open on web** opens it with
its data. Share sends its link, and someone opening a private page's link has to
ask you first. Pages you've never opened on the Mac have no web copy, so they
aren't on the phone.

A project's Live pages panel opens local files beside the thread. A page
with only a web copy opens in the main area. Open Anything (⌘K) finds a
page by title too.

Looking at a page from the list doesn't count as opening it, so a page you
opened once stays hidden by the filter however often you check on it there.
The list is kept by the runner on your Mac. Only the web copies come from your
deployment. Local files are recorded from the time you upgrade on (older local
files appear once you open or pin them again); hosted web copies from before
show up straight away.

## Full access or Ask before edits
<!-- slug: full-access -->

<!-- picture: /docs-img/full-access.webp alt: Ask before edits: the agent waits for Allow, Always allow or Deny before it runs a command -->

Read this before your first thread. Every thread runs in one of four modes,
shown on the composer (the box you type in) and changed by clicking it.

- **Full access**: the agent edits files and runs commands
  without asking. It can do anything your Mac user account can do, in any
  folder, including deleting files. This is how Threadbear is meant to be
  used day to day, and it's fine for a folder you trust it with.
- **Ask before edits**: the agent stops for your OK before it edits a file
  or runs a command. A card shows in the thread with Allow, Always allow and
  Deny. Always allow only lasts for that thread. Return allows the card
  showing ⏎, from an empty message box or after a click in the thread;
  with several cards waiting that's the oldest, and Return again takes the
  next. A Codex thread in this mode
  can read files but not change them unless you agree. It also asks before
  it does anything to Threadbear itself: messaging or starting another
  thread, changing this one, schedules, projects, pins and panels.
  Reading threads, asking you for a secret and ending its turn
  never ask. When a Claude agent sends several things that ask at once
  (say four edits), they come on one card, each with a tick and a cross:
  Allow lets through the ticked ones and refuses the rest, and Deny all
  refuses them all. The iPhone shows the first and asks about the rest one
  at a time.
- **Auto**: on Claude threads this is Claude Code's own auto mode: its
  safety check approves or blocks each action, and a card shows only when it
  can't decide. The card says
  why it couldn't, in the check's own words, and an action it stops
  outright leaves a note in the thread saying why. It's for work on
  text you didn't write, like an error report or a web page. It catches a lot
  but it's no guarantee. On Codex, Gemini, Grok, OpenCode and Cursor threads there is
  no built-in safety check, so tools still ask Threadbear first.
  Before a card reaches you in an Auto thread (Claude's safety check unsure,
  a Codex command, a Gemini, Grok, OpenCode or Cursor command, MCP call or edit with
  its full change, an edit to a file Threadbear runs as code, a message to a
  thread with more access, a project's brief), a reviewer looks at it first on
  your small-jobs pool (Opus when Claude has room, falling back to the pool's
  next small-job provider otherwise, with no tools), shown the card in full
  and what the thread was asked to do. If it fits the task and can't do real
  harm, it goes ahead and the thread says "Allowed by the reviewer" with its
  reason. If the reviewer has doubts, or can't run (no pool, a private folder,
  a card or brief too long to read whole), the card comes to you after a note
  with its reason. If it ran out of time or failed, the note says just that. It treats everything it reads as data, and text trying to
  tell it what to answer is a reason to hand you the card. Cards that hand out
  access lasting past the one action (switching a thread to more access,
  starting a thread with more, a schedule, moving a thread, changing its
  logins, or Codex's turn permissions) always come to you, and so do cards
  whose full action isn't shown (Codex's file change and `writeStdin` cards,
  or an ACP edit without its change).
- **Plan first**: the agent looks around and writes a plan, but changes
  nothing yet. The plan shows as a card with Go ahead and Send back. Go
  ahead (or Return in an empty message box) lets it start, back in the mode
  the thread had before (Ask before edits for a thread that started in Plan
  first). Send back, or just writing what you'd change, has
  it plan again. Once it's working, the same card ticks off its steps.
  While it plans, your saved Always allow rules don't apply and its cards
  offer no Always allow, and only you take it out of Plan first (Go ahead,
  or changing its mode): the agent can't switch itself, or another thread.
  On the iPhone app the plan shows as a card in the thread: tap it to read
  the whole plan, copy it, or share it as a Markdown file (Save to Files,
  Notes, AirDrop). Typing what should change sends it back. Go ahead is
  on the Mac.

In Ask before edits and Auto, an edit to a file Threadbear runs by itself
(a repo's setup for new threads, a script it uses, a plugin's files, or Claude
Code's settings) always asks, with no Always allow, and the card says
Threadbear runs the file as code. Even once you allow it, a setup from a repo
you haven't trusted waits for you in [Setup and hooks](#plugins).

Threadbear doesn't sandbox the shell commands of a thread in Ask before
edits, Auto or Plan first: they run as your Mac user account, as they do in
Full access. In Auto, Claude's safety check is told that Threadbear's keys and
the files it runs or trusts by itself (its settings, releases, records and
`.threadbear` folders) are off limits, so it blocks the agent's own
attempts to read or change them, while running `tb` and reading Threadbear's
logs and threads stay allowed. A secret you type into an agent's card is
saved in a folder of its own beside Threadbear's data folder, so the agent's
commands can use it in every mode (where that folder can't be made yours
alone, it's kept with Threadbear's keys, and only Full access can use it).
Claude's check sees each action that your saved rules don't already allow,
so a command an Always allow rule covers runs without it.
Threadbear itself also refuses a command or file tool that names its secrets,
and an edit to its files or a `.threadbear` folder. None of this stops a program or
script the agent runs from reaching them, just as it could reach your SSH
keys: Auto is a check on what the agent does, not isolation. To sandbox shell
commands, turn on Claude Code's own sandbox in your Claude `settings.json`
(`~/.claude/settings.json`, or that login's own config folder if it isn't
linked); Threadbear leaves it as you set it. For work you don't trust at all,
use a separate machine or a cloud runner. Auto mode also guards extra folders
outside the thread's folder: add them to `permissions.additionalDirectories`
in Claude's settings, or switch the thread to Full access.

The mode belongs to one thread. On the Mac a new thread starts on the
mode you last picked for one, as it does the model (Plan first aside, which
is for one task), so if you're unsure about a task, switch it to Ask before
edits before you send. Until you've picked one it's your default mode. On a
new install the default is Auto; an install from before 9 Nov 2026 keeps
Full access. Threads you start from the phone, the website, `tb new` or a
schedule with no mode of its own start on the default. It's `"defaults": { "permissionMode": "auto" }` in `runner.json`
in the data folder (`"full"`, `"ask"` or `"auto"`; none is Full access), so
ask any thread to change it. It applies once the runner next restarts. The
threads Threadbear starts by itself, to bring in Mike's releases or fix a
failed update, start on it too, so on Ask before edits (or Auto on Codex,
which asks before edits) they wait for you to allow what they need. Deleting
a thread is one thing an agent always has to ask about, whatever the mode.

An agent in Ask before edits or Auto can't give itself more room, with its tools or with `tb`: `tb` in a thread signs in with that thread's own key and gets what the thread can do, and anything more is refused with a pointer to the tool that can ask you on a card. Switching
any thread or schedule to more access, starting a thread with more access
than its own (the threads it starts get its mode), messaging or moving a
thread that has more, changing the brief of a project such a thread is in,
lowering a thread that has more access, adding a schedule check, or deleting,
lowering, moving to another login, model or time zone, or taking the check off a
schedule that has one or whose runs have more access all show a card for that one call, with
no Always allow. The card shows the whole message or brief, and the
folder where it really is. On a Codex thread, Always allow on a command allows that
exact command again in that folder, not anything that starts the same way,
and it's only offered for simple commands like `ls` or `grep`: one that
runs the repo's own code (`npm test`, `make`, `cargo run`) asks every
time, as the repo can change what it runs. On any thread, an always-allowed
command asks again if a file or folder it names has become a link since
(a pull can do that), so it can't be pointed at a file outside the folder.

What such a thread wrote for another thread to read later stays at the
access it was allowed at. If you raise the other thread before it arrives
(a report from a thread it started, a reply from a thread it started on
another Mac, a schedule it set up for that thread), its agent doesn't get
it: the thread comes to Needs you with a note saying what wasn't passed on
and where to read it, and a repeating schedule pauses until you resume it
(resuming it, or Run now, is your OK). A project's brief works the same way:
what such a thread changed in it with no card (no thread with more access
was in the project then) isn't put in the instructions of a thread with
more access, one you raise or put in the project later. That thread is told
the brief as it last stood at its access, with what you and threads with
that access changed since, and a line saying `read_project` has the newer
one. Once you've rewritten in the app what the other thread wrote, every
thread is told the brief whole again. And a thread you lower
while it's starting a thread or setting up a schedule makes neither.

A card shows the whole command. On the phone, one that's too long to read
there in full, one with anything but plain ASCII in it (an accent, an
emoji, an invisible or text-reversing character), one asking for more
access, or any file edit (the phone shows only its path) has only Deny:
allow it in the Threadbear app on the machine the thread runs on (the
card names it), which shows every line an edit writes and writes an
invisible character out by name (like `⟨U+2028⟩`). On a machine with no
Threadbear app of its own (none has connected in two weeks), such a card
couldn't be allowed anywhere, so it isn't put up: the agent is told to
do it another way, and a note in the thread says so.

A thread on another machine shows its real access in the composer
(Auto, Ask before edits and so on), or "Access unknown" while that
machine runs a Threadbear from before 18 Nov 2026. Click it on your main
computer to switch the thread to Full access, Auto or Ask before edits. The
other machine has to be online. Only you can: an agent asking is refused,
whatever its own access. Plan first is still picked on that machine, and so
is Full access while an email or other outside content holds the thread
back, as that's where you can see why.

### When an agent needs a password or a key

An agent that needs a secret (your Mac's administrator password for a
`sudo` command, an API key, a token) asks for it in a card in the thread
instead of in its reply. Type it into the card and click Save securely, or
Decline. You can answer it on your phone too, where it's sealed so only your
Mac can read it on the way through. The phone only sends secrets to Macs
it learned about from a pairing code, so if it says it doesn't know this
Mac yet, answer on the Mac, or pair the phone again from the code in that
Mac's Settings > Phone & browser.

It never goes into the chat: the agent gets a private file holding it,
which its commands can read for 24 hours, and then it's deleted. That's
not the same as hiding it from the agent. A command that prints the file
would put it in the transcript, so only give a secret to a thread you'd
trust with it.

If a key does end up in a thread's words, Threadbear takes out what it can
recognise before the text reaches your phone or the website, which show
`[REDACTED]` there; the Mac keeps every word. It goes by the shapes keys
usually have and the values in your `.env` files, so it won't catch
everything, and it can't read pictures. Treat a key that showed up in a
thread as leaked and replace it, since the AI provider has seen it too.
`tb status` says what this runner does.

## Your first thread
<!-- slug: first-thread -->

<!-- picture: /clips/decisions.mp4 alt: A thread ends with what it needs from you, and one tap answers each -->

Press ⌘N, or click New thread (the pencil beside the search at the top of
the list), type a message and press Return.

When the pane is narrow, the cards below the box show one pool at a time.
Click its name to change pools, or **+N** to see the other logins in that
pool. Clicking a login pins this thread to it.

The activity chart starts collapsed. Click the summary at the bottom to
open it. In a narrow pane, click the chart type to change it and **…** to
choose the time interval or breakdown. Threadbear remembers whether you
left the chart open or clicked **Hide**. If a long draft pushes the chart
below the window, scroll the page beside the message box to reach it.

New threads start in the `ThreadbearThreads` folder in your home folder
(`~/ThreadbearThreads`), which setup makes for you. You can pick another folder for
one thread from the composer's + menu, or change the default in Settings
(⌘,). If a thread's folder is deleted later, its next message moves it to the
default folder and the transcript says so; the agent is told it's in a different
folder, and nothing that was in the old one comes with it. It doesn't move, and
asks you to pick a folder, when the folder was its own worktree, is on a disk
that isn't plugged in, or the default folder is inside a git checkout. A thread
whose agent is still running when the folder goes carries on there until it
stops for being idle; the move comes with the message after that.

The agent starts while you write that first message, so its first reply
comes about half a second sooner. If you change the folder, login, model,
effort or mode before sending, it starts again to match, and if you don't send
within ten minutes it stops. This is for Claude threads in a folder as it is;
one that gets a worktree, or a thread started in a project, starts when you send.

A safe first message is one that only reads, such as "What's in this
folder?" or "Explain what you can do for me here." When you're ready for it
to make something, try "Make a file called hello.txt that says hi" and watch
it appear in `~/ThreadbearThreads`.

Return sends and Shift-Return (or Option-Return) adds a new line. In a list, Shift-Return
starts the next item ("2. " after "1. milk", "- " after "- milk"), and
Shift-Return on an empty item ends the list. On a Mac, ↑ on the box's first
line goes to the start of what you've typed and ↓ on its last line to the
end, as in other Mac apps. You can paste or drop images
into the composer, or add them with + (⇧⌘A). Each one goes in where the cursor
is as a small chip, "Picture 1", "Picture 2", with
its thumbnail, which drops into a strip over your words as the box opens
for it, and the agent gets each picture right there in your words.
+ > Attach images or Markdown… also takes `.md` files: each
goes in as its path, as a dropped file does, and the agent reads it from
there.
Choosing, dropping or pasting an SVG file adds both its path and a PNG
picture of it, so the agent can see the design and edit the file. The SVG
itself stays on your computer: an agent on another computer needs access to
the original to edit it. If the picture can't be drawn, you can still send the
path. This can happen with SVGs over 4 MB or ones containing text or embedded
pictures.
Let go of a file over the box's words and it goes in right there. You can
also let go of it anywhere else over the thread: the thread's outlined while
it'll take it, and the file goes in where the cursor is. A picture or file
dragged out of the app itself (a picture in the transcript, a Highlights
file) only goes in when you let go over the box, so a drag out that changes
its mind doesn't land in your message.
So "this one [Picture 1] should look like this one [Picture 2]" says which
is which. Thumbnails wrap to the box's width; after three
rows, their strip scrolls so the words stay in view.
The thumbnails show over the text too; the cross on one takes it
and its chip out. Hover a chip to see its picture, in the composer or once
it's sent. Click a chip or a thumbnail, in the composer or in the thread,
to open the picture, with the arrows to step through the others.
On the Mac, screenshots dragged from the floating thumbnail, pictures dragged
from a browser, HEIC pastes and photos copied from Photos work here too.
Threadbear keeps image data and temporary screenshots before the source can
take them back. It opens and copies ordinary files in the background, showing
a loading chip while it waits. Keep those files in place until their
pictures finish loading.
A picture being copied from another app or fetched from a web URL shows a dim
chip while it arrives. Send spins until the picture is ready. If a running
thread's draft contains only a loading picture, Stop stays available instead.
The Stop keyboard shortcut still works. A web URL
is fetched by Threadbear without the browser's cookies or sign-in, using public
internet addresses only. For a picture on a local or private-network server,
copy the picture itself.
Any other file you paste or drop in (a video, a PDF, a folder) goes in as
its full path where you drop it, for the agent to open where it is.
Nothing's copied, so a big one is fine. On the Mac app it shows as a chip
with the file's name and a small dot, which means it isn't uploaded: only
an agent on that Mac can open it. Click the chip to open the file.

Shift-Tab in the message box turns **Plan first** on and off. Plan first
is the access menu's Plan first: the agent reads and plans, changes
nothing, and puts its plan to you on a card with Go ahead and Send back.
Threadbear also saves each plan in the thread's folder as
`plans/<date>-<project>.md` (the folder's name if the thread isn't in a
project), opens it in the panel beside the thread, and pins it in
Highlights; a revised plan updates the same file until you say Go ahead.
Turning Plan first off puts back the access the thread had, or Ask before
edits if Threadbear can't tell what that was (after a restart). Settings
(⌘,) > General can give Shift-Tab back to the message box.

Your messages show basic Markdown as replies do: start lines with "- " or
"1. " for a list, and use **bold**, *italics*, `code`, [links](https://example.com),
"# " headings and "> " quotes. Your line breaks are kept as you typed them,
and a message with none of that in it shows exactly as you wrote it.

Paste a thread's id (Copy thread id in its ... menu or its right-click
menu in the sidebar), or drag its row from the sidebar onto the open
thread, and it goes in as a chip with that thread's title. Dragging a row
left still archives it; any other way drags the thread. The agent gets a `thread:<id>` link it can
read the thread from, and clicking the chip once it's sent opens that
thread. An id that isn't one of your threads pastes as plain text.

Or type `#` at the start of a word and a list of your other threads opens
above the message box, the latest first. What you type after the `#`
narrows it by title or folder, or by the start of a thread's id (a number
is only looked for in titles until it's six digits long), and archived
threads show once you've typed something, after the rest. Up and
Down move, Return, Tab or a click puts the thread in as its chip, and Esc
closes the list until you start another `#`. The search can have spaces in
it, as titles do (`#photo sync`), and while it matches something, Return
picks from the list rather than sending. A Markdown heading, a space after a
number (`#27 `) or a search with no matches leaves it shut.

Projects are in the same list once you type part of a name: `#photo` finds
Photo sync. One whose name starts with what you typed comes first, above the
threads, and archived ones come last. A bare `#` leaves projects out. The one
you pick goes in as its chip, and the agent is told which project to read. It
doesn't put the thread in that project. Once the message is sent, click the
chip to open the project's page. Desktop app only.

With **Tasks** on, the same list includes tasks. Type `#27` or part of a
title like `#upload`, then press Return or Tab, or click a result. An exact
number comes first. Check the project beside the status if two tasks have the
same number. The pill keeps the ID of the task you chose. To send a plain
`#27` instead, press Esc to close the list, then Return. `issue #27` stays
plain text. On desktop, a blue ring turns beside the task number while the
task is in progress.

Pull requests are in the list too, by the start of their number or part of
their title or repo: the ones this thread links to first, then any others
the app has come across since it opened. Type `PR #638` to see only pull
requests, or `PR #` for this thread's latest. The one you pick goes in as its chip, a link the agent can open. A
bare `#` leaves them out. Desktop app only.

On the desktop app, type `:` and the start of an emoji's name, like `:hea`,
and a list of the emoji it could be opens above the message box. Up and Down
move, Return, Tab or a click puts one in, and Esc leaves what you typed as it
is. If you know the whole name, close it with a second colon (`:tada:`) and it
turns into the emoji by itself; undo turns it back. The names are the ones
Slack and GitHub use, and the emoji you pick most come first. It stays out of
the way inside backticks and code blocks.

When an agent's reply links another of your threads (one it started, say, or
one it's waiting on), a small copy of that thread's tile sits just before the
link and shows how it's getting on, changing as it does: a turning ring while
it works, an orange dot when it needs you, a red one if it failed, and a tick
once it's done. Rest the pointer on it for the words, or drag the link into the
message box to put that thread in as a chip. The Mac app shows these;
the phone and the website show the link alone.
Stop (⌘.) ends a turn that's running.
If you stop before the agent starts reading your message, Threadbear saves
it and its pictures and leaves a note under that turn's Worked for line.
They go with your next message, including after you switch models or restart
Threadbear. Stop on its own doesn't retry them. Clearing the conversation
discards them. Moving the thread to another runner keeps the original messages
in its history, but you need to send the stopped request again there.

The caret stays visible after ten seconds without editing or moving it,
and starts blinking again when you continue typing or refocus the box.

On a Mac the composer checks your spelling as the Mac's own text boxes do. A
misspelled word gets a red wavy line once you've finished typing it. Words
aren't changed for you: Correct Spelling Automatically is off to start with,
whatever your Mac's Keyboard settings say (right-click the box, then Spelling
and Grammar, to turn it on). With it on, the Mac's correction goes in as you
start the next word, as your text replacements do either way (those start
as your Mac's Keyboard settings have them); ⌘Z puts back what you typed. A
correction you
take back (⌘Z straight after it, or deleting into the word and typing it
your way again) isn't made again while the app runs, and the word stops
being marked. "Threadbear" is never marked or corrected. Right-click a marked
word for the Mac's guesses, Ignore Spelling and Learn Spelling. (A
right-click on a text box brings up only that box's menu; a panel's Hide
Title menu is on its title or an empty part of it.) The same
menu has Spelling and Grammar (a green line under grammar, off until you
turn it on), Substitutions (smart quotes and dashes, off to start with, and
text replacement), Transformations (upper case, lower case or capitalized,
for the selection or the word the cursor's in) and Speech, which reads the
selection, or the whole message, aloud. Edit > Paste and Match Style (⌥⇧⌘V)
pastes only the words, leaving out any picture or file that was copied with
them. Windows and Linux have no spell checker here.

A message shows in the thread as soon as you send it, faded, with a
spinner beside it until the runner has it (a busy Mac can hold the runner
up for a few seconds). A clock instead means it's waiting for the turn
that's running to finish, and it starts its own turn then. Either way the
thread moves out of the Inbox to Running at once. If it can't be
sent, it goes and its text is back in the composer. Starting a new thread
keeps your message in the composer, greyed, with a spinner in place of
Send, until the thread exists.

### Going back to an earlier message

Hover over one of your own messages and click the pencil to change it. Its
text goes into the composer; send it and the thread goes back to that
point. The agent forgets that message and everything after it, the
changes it made to files since then are put back, and your new version is
sent as if the rest had never happened. A turn that's running is stopped
first. What was cut is gone from the thread, and a line where it was says
how many files were put back.

Going back stops anything the agent left running in the background (an
upload, a long build), even if it started it before the message you're
changing. When something is, the app asks first and says what: Cancel
keeps it running, and you can send your change as a new message instead.

Files changed by commands the agent ran (a script, `git`, `npm install`)
aren't put back, only ones it edited or wrote itself. If you've changed one
of its files yourself since, that file may be left as it is, and the line
says so. A message you sent while the agent was working went into that
turn, so edit the message that started it instead.

### Slash commands

A message that starts with a command, like `/compact`, runs it rather
than going to the agent as words. In a Claude thread Claude Code runs its
own commands and your skills (`/compact`, `/context`, `/cost`, `/clear`,
`/code-review`). A Codex thread runs `/compact`, `/review` (the
uncommitted changes, or what you write after it), `/clear` or `/new`,
`/status`, and `/` with the name of one of your Codex skills.

Two are Threadbear's own, on both: `/model` and `/effort` change the
thread's model and effort level, the same as the menus under the message
box, so the change sticks. On their own they say what the thread is on and
what you can pick. `/clear` starts the agent on a fresh session; the
transcript above stays for you to read.

Type `/` in a thread's message box, a new thread's included, and a
palette opens above it with every command the thread can run: Threadbear's, the CLI's and your
skills, with Recent for the ones you picked lately. What you type narrows
it, and the one picked is described on the right: how to use it, its
other names, what `/model` and `/effort` are set to now, and where it
comes from (yours, this folder's, a plugin's) with its file and an Open
button that shows the file beside the thread.
Up and Down move, Left and Right step through the categories (All,
Threadbear, the CLI's, Skills, Recent), Return or Tab puts it in the box
(Return again sends it, so a new thread never starts by surprise), and
Esc closes the palette. The Run button sends it at once; to have Return
do that too, turn on Settings > General > Slash commands > Return sends
a command right away. While the command list is still loading, Return leaves
your words in the box. Clicking a category shows only those;
double-clicking a command does what Return does.
Click the search field along the palette's top to find a skill or
command by any word in its name or description. The arrows, Return and
Esc work there too, the X at its right closes the palette, and clicking back in the message box carries on
typing there.
Drag the palette's top edge or sides to make it bigger or smaller (the
border lights up where it will drag), as wide as the window, and the
lines between its columns to size them. It keeps the sizes for next
time. Right-click it for its default size or column widths, or
double-click a line to put that column back.

Type `/` partway through a message ("then use /td") and the palette
lists the skills the agent can run when it reads one named there. Return
or Tab puts the skill in your words, and nothing is sent until you send
the message. Claude Code's own commands, and skills set to run only when
you type them (`disable-model-invocation: true`), work only at the start
of a message, so they aren't listed there. If you'd rather have the
small list above the message box for these, turn off Use full palette for
skills inside a message in Settings > General > Slash commands. Only one
of the two shows.

The iPhone app has it too: type `/` in a thread's reply box and a list of
its commands opens above it, with the categories as buttons along the top.
Tap one to put it in the box, then send it (add details first if it takes
any). It comes from the thread's Mac, so with that Mac asleep it says so,
and a command typed in full still runs.

A command waits for a running turn to finish rather than going into it.
Commands that only make sense in a CLI's terminal (`/resume`, `/rewind`,
`/login`) get a line saying how to do that here. Anything else starting
with a slash, such as a file path, goes to the agent as words.

## Hibernate and archive
<!-- slug: hibernate-and-archive -->

<!-- picture: /docs-img/archive.webp alt: An archived thread, still there to read, search and pick up again -->

To put a thread away for a while, hibernate it: hover its row and press
the moon, or use the Thread menu or the ... menu. Pick when it should
come back: in an hour, this evening, tomorrow, next Monday, or a day on a calendar and a
time of your own. Pick a time on the calendar and the desktop app keeps
it in the Hibernate menu until it passes. You can wake several threads
together without opening the calendar again. If it matches a fixed
choice such as Tomorrow, 9 am, that choice appears only once.

A hibernating thread leaves the list, its agent stops, and it comes back marked unread
when the time comes. In the GPUI app a bear's thread also has Until needed, at the top: no
time at all, so it sleeps until something sends it a message (you, a
schedule or another thread), and its row says Until needed. Its row says Woke up until you open it, and the
thread says how long it was away, beside a bear that's only just got up. Hibernating threads wait in the Hibernating section at
the foot of the list, soonest to wake first. Hibernate the thread you have
open and its page sinks into the moon on that heading as the next thread
comes in.

To have it back sooner if you clear everything else first, hover a time
in the menu and click the inbox icon at the end of its line: it comes back
then or when your Inbox empties, whichever is first. The Inbox has to stay
empty for 10 seconds, and starred threads don't count. Put away the last
thread in your Inbox this way and it waits for the Inbox to fill and empty
again, rather than coming straight back. With several waiting, the one put
away longest ago comes back first, and the next waits for the Inbox to
empty again. The icon is there for threads on the Mac you're using.

Or pick Wake when… and say it in your own words: "tomorrow morning",
"Friday 9am", "at the weekend", "in a few weeks", "next time I talk about
woodworking". Plain times are worked out locally right away, even with no
model room left; topics and fuzzy phrases go to the model (the row says
Thinking… for a few seconds) and the thread says what it settled on. A
topic waits for you to bring it up: when the librarian sees you talking
about it in another thread, it wakes this one and says where. Give it a
limit as well ("or Saturday at the latest") and, if you haven't brought it
up by then, it comes back saying so. Waiting on a person works too ("until
Sam replies about the fence, or Friday"): with the
[Email watcher](#email-watcher) on, their email or message wakes it, and
Friday is only the latest it waits (a week if you give no limit and none
fits). An agent that ends a turn waiting on someone hibernates its thread
the same way, and at the latest time it checks for itself. A thread in a
private folder isn't listened out for at all, so it comes back at the limit,
or in a week.

A thread waiting on a person ends in a card that says so: "Waiting for Sam
to say what the fence costs", with what wakes it and the latest it waits.
Edit changes the words and Wake now brings it back. If nothing is watching
for the reply (the email watcher is off, or the thread is in a private
folder), the card says that too. In the list its row says the same, with
"by Fri" where the time goes. When Sam writes, the card gives way to what
they said, with the app it came from and a link to it, the thread moves to
the Inbox saying "Sam replied", and its agent gets on with it. If it's the
wrong message, press "Not it, keep waiting" under it: the agent stops and
the thread goes back to waiting for the same thing. A Codex thread shows
the message, but its agent doesn't start on it until you write. The phone
and the website show the message and its link the same way; "Not it, keep
waiting" is only on the Mac.

Whenever a thread is hibernated, woken, archived or brought back, a grey
line in it says who did it (you, an agent or Threadbear), when, and why
if there's more to say: "Hibernated by you on Tue 24 Nov, 3:32 pm, until
Wed 25 Nov, 9:00 am." A thread that's done with a check-in booked moves
under Hibernating by itself, with no snooze, and its line says so and
names the check-in; it goes back to the Inbox, saying so, if the check-in
is deleted or paused. A thread Quiet inbox archived says so, with the
model's reason, and hovering the line says what Quiet inbox is; one brought
back because Quiet inbox shouldn't have hidden it says that, and whether you
or an agent brought it back. These lines never fold into the turn's work
above them. The phone app shows them too, and so does another Mac.

When a thread is done, archive it: press ⌘E, hover its row and press the
box, or swipe the row left with two fingers on the trackpad (right with
natural scrolling off), or drag it left with the mouse, and let go once the
space behind it turns blue (a quick flick works too). However it's archived (⌘E, a button, or an agent
or your phone doing it), its row slides off the same way. Archive the
thread you have open and its page drops into the Archived heading as the
next thread comes in. If it was the last one in the Inbox (archived or
hibernated), confetti pops from the empty Inbox. When you archive one, a note saying so floats at
the top of the thread panel for a few seconds (longer while the pointer's
on it): Undo puts the thread back, and a click anywhere else on it opens
the thread. Hibernating a thread that was awake shows the same note, saying
Hibernated, and its Undo wakes it. Its x, or a sideways two-finger swipe on it, puts the note
away early. In the desktop app on a Mac, ⌘Z brings back the last thread you
archived or hibernated, then the one before, up to seven, even after the note has
gone. It works outside a text box or in an empty message box; while
there's typing in the box to undo (words, or ones you've just cleared),
⌘Z undoes that first. The Archived section at the foot of the list has
them, most recently archived first, with the older ones behind Show more
(the search at the top finds any of them). Unarchive, or the same swipe
there, puts one back.
To get rid of one for good, hover it there and click the trash, or
right-click it and choose Delete…; after you confirm, it goes to the
runner's trash folder, with no Undo in the app. Another Mac's thread can
only be deleted on that Mac, so there the trash is greyed out and its tip
names the Mac.

To rename a thread, click its title in the panel's bar, or choose Rename
from its ... menu or by right-clicking its row: that asks for the new name
in a small box and leaves you on whatever you were reading. Return saves
and Escape cancels; the new name shows straight away.

**Regenerate title**, under Rename in the same menus, has a small model
write a new title from the thread's first and latest messages, which takes
a few seconds. It replaces a title you typed too, and then counts as yours,
so nothing else renames the thread. It's only there for threads on this
computer.

A thread another thread's agent started archives itself when it finishes
with nothing left for you: nothing asked, no follow-ups suggested, nothing
uncommitted, unlanded or unmerged, no background job running and no
check-in booked. If threads it started itself are still going, it waits for
them first. A note in the thread says why it went, and it shows as archived
under "Threads it started" in the Highlights of the thread that started it.
It stays in the inbox if you've written in it, starred it or brought it back
out of the archive, and so does one that failed or was stopped. So does one
you asked for as its own thread, rather than as part of the work that
started it: the reply is often what you wanted to read. Threads you
started, and ones a tool or a schedule started, don't archive this way,
unless you turn on Settings > Notifications > Quiet inbox (`"quietInbox": true`
in `runner.json`, off by default).

Any thread, yours too, can archive itself when another thread messages it
that its work is done or handled there and it has nothing left for you: the
thread that fixed what a Sentry thread was asking about tells it so, and it
goes. Not over a reply to your own message you haven't read yet: that one
stays in the inbox, with a note saying why.

With Quiet inbox on, one of your own threads that finishes with nothing for
you is archived too when a strong model (Opus, or Codex when your pool's
Claude logins are out of room) judges you didn't need to read the reply, with
a note in the thread giving its reason. One that asked you something is judged
the same way once you've settled everything it asked in another thread. Not one with anything left
open, a design review waiting for you, a pinned preview or visuals made in the
turn (diagrams, HTML previews, generated or embedded images), one you've starred, one you had open
as it finished, one holding an earlier reply to your last message you haven't read yet
(say another lab's review woke it after it answered you), one you've brought back out of the archive before, one you
asked for as its own thread, or a reminder you set yourself (a thread an X
bookmark started). Right-click an archived thread and pick Should Have Shown
Me (or run `tb unarchive <id> --wrong-hide`) to bring it straight back to your
inbox and record that Quiet inbox got that one wrong. Its decisions,
corrections and revives (when you write to an archived or hibernating thread)
are written to `inbox-guess.jsonl` in the runner's data folder.

Back and Forward (⌘[ and ⌘], in the Go menu, or the ‹ and › beside the share
icon at the top right of a thread) step through the threads and
pages you've had open, as a browser does. Hover either arrow to see which
thread it goes to. With Settings, Skills or Notes open over the thread, Back
puts that page away first. A mouse's side buttons do the same,
and so does a trackpad swipe, as in Safari: with natural scrolling right for
Back and left for Forward, and the other way round without it. A card in the
middle of the window says which thread or page you'll land on, and fills the
way your fingers go, turning blue once letting go will go. With nowhere to go
that way, it says so. A swipe that starts mostly up or down is a scroll, so a long thread still
scrolls. It follows Swipe between pages in System Settings > Trackpad (two or
three fingers). Over a thread's row a swipe left still archives it, and over a
wide table that still has room to scroll that way, the swipe scrolls the table
first. A thread
you start takes the place of the new-thread screen, so Back from it goes to
wherever you were before you pressed New thread.

Hibernating or archiving a thread that's partway through a turn stops
that turn. It also stops any background jobs that thread's agent left running,
including shell jobs waiting their turn in a queue. From the row's hover buttons,
Threadbear asks first. A scheduled message can bring the agent back later,
but it does not keep those jobs alive. To let a job finish, leave its thread
awake; the agent can end its reply while the job carries on. A Claude agent that
only needs to wait for something (a merge, CI, another thread) is stopped
from doing it with a background job, and uses a scheduled check instead,
so its thread can still hibernate. Codex threads aren't checked for this.

You can also ask a thread to do it to itself ("hibernate this until
Thursday", "archive this when you're done"). It finishes its reply first,
then goes, with a note in the thread saying when it'll be back. A time
works, or words like "until the phone arrives", read the same way as Wake
when…. When the words are something to happen ("until the new
release ships"), the librarian wakes it once another thread shows
it has, not just when it's talked about (a second, stronger model checks
that thread's messages against the wait first, so an unrelated thread
can't wake it), and the thread gets a turn to
check for itself: if it hasn't really happened, it goes back to sleep.
While it checks it isn't marked unread and nothing notifies you or your
phone, so a wrong guess passes unnoticed. It comes to your inbox, unread,
only if it doesn't go back to sleep: the thing has happened and it has
carried on, or its agent needs you.
Such a wait often has a latest time too ("or Sunday 9:30 am at the
latest"). When that comes with no sign of the thing, the thread doesn't
land in your inbox: it gets the same turn to check, says in a line what's
still missing and sleeps again, for at least twice as long as last time (a
week at most). After three of those checks in a row without a word from
you, the next latest time brings it to your inbox with a note saying what
it's waiting for, how long it has waited and that it's yours to decide:
chase it, give up, or tell it to keep waiting. Its agent is told why it
woke, so you can ask it. It won't put itself away while it's waiting on you. A thread
whose next step waits on other threads hibernates by itself until they
finish, then wakes with what they said and carries on; its row says
Waiting on and which. If it was given more access while it slept, and
one of them has less, it wakes for you instead, with a note, and what
they said isn't passed on until you send a message. It can also say what it's waiting for a thread to
do ("until it reports the I/O saving"), and then the librarian reads
what that thread says from then on (not what it said before) after each
of its turns, and wakes it once it has. On the
iPhone and the website a hibernating row starts "Until …" when it waits
for more than a time. A thread can also hibernate until the runner
updates to a new release (a restart on the same one leaves it asleep).
One that has landed a change to the app and is waiting to check it
hibernates by itself when it's done for now, and wakes once the app has
restarted onto a build with the change. One waiting on a job that will message it does the
same until the message comes. Either way it has a time it comes back
anyway, a day unless it says otherwise.

## Panels
<!-- slug: panels -->

<!-- picture: /docs-img/panels.webp alt: A panel beside the thread: this one lists a project's previews -->

The window is made of panels you can move around: the list of threads,
the thread you're reading, Highlights, a project's panels, and
the ones you open from the left-hand rail, such as Usage and Updates. Each
panel has a bar along its top with its title, and panels that share a
space show as tabs in it. To begin with there are three side by side:
the list, the thread and Highlights. Highlights, Files and a
project's panels each show their own content wherever they are, so you can
keep Files open beside Highlights; a file opened from one opens over that
one.

To move a panel, press and hold on it for a moment, then drag. That works
on its title, one of its tabs or the empty part of its bar, and on its
background too if you turn on Settings > Appearance > Move panels by their
background (a panel with its title hidden always moves from its
background). On a title or tab a plain drag works too. A quick drag on the empty part of a
bar moves the whole window instead, as there's no title bar, and a
double-click there zooms it (another puts it back). While you drag, the panel shrinks under the
pointer and shows where it will go when you let go:

- Over another panel's bar, a tab with its name shows there: let go to
  add it as a tab.
- Near one side of another panel, that side lights up: let go to split
  that panel's space in half.
- In the middle of another panel, a compass shows. Drop on one of its
  arrows to dock above, below, left or right of it, in the middle to add
  it as a tab, on Swap to change places, or on Window to give it a
  window of its own.
- Along the window's own edge, it docks across that whole side.
- Past the edge of the window, it opens in a window of its own. Right-click
  a panel's title for Open in New Window too, and Put Back in Main Window
  to bring it home.

Escape, or letting go anywhere else, puts it back where it was. Drag the
line between two panels to resize them, and click × on a tab to close it.
⌘W closes the panel you're in: the one you last clicked in or are typing in.
In the main thread or the Threads list it closes the window, which quits
the app.
Right-click a title for Hide Title, which leaves the panel without a bar
while it's on its own; a thin strip along its top still lets you drag it.

The icons down the right edge of the window open and close the thread's own
panels: Highlights at the top, one for each panel its plugins add, the
Browser while it has pages for the thread, and Files. At the foot are the ones
that are there whatever's open, which plugins add too (see [Plugins](#plugins)),
so they stay put as you go from thread to thread. To open a thread
in a panel of its own, beside the one you're reading, right-click it in the
list and pick Open in New Panel. To add a thread as a tab in the main panel's group, right-click it
and pick Open as Tab. Press the + button in a panel's bar, or ⌘T
(Thread > New Tab), to open a fresh empty New thread tab beside the tabs
you already have; press it as many times as you like for several empty
tabs at once, and each turns into its new thread's tab when you send.
Whichever tab you are on in the main panel's group, clicking a thread in
the list switches that tab to it (or brings its tab to the front if it is
already open), and switching between tabs highlights that tab's thread in
the list and switches Highlights, Files, and the right sidebar rail to
that tab's thread (or, on an empty New thread tab, to the folder it will
start in). Thread tabs stay open across switches, drag and split like any
other panel, close with ×, and Move to Main Panel, on the right-click menu,
brings one back to the main panel. Open as Tab and New Tab are in the new
desktop app only.

Open in New Tab, under it on the same menu, opens the thread as a tab in
the main panel's group instead, so threads sit behind one another like a
browser's tabs rather than side by side. ⌘T (File > New Tab, Ctrl-T on
Windows and Linux) does it for the thread you're reading: it moves to a tab
of its own and the main panel comes to the front on a new thread, the
cursor in its message box. Click a tab to go back to its thread, or drag it
out to put it beside the others.

Right-click a tab and choose Close Other Tabs to keep that tab and close
its neighbours, or Close All Tabs to clear the group. Both leave pinned
panels and the main thread open. You can still close a pinned panel with its ×.

A plugin's panel, or a built-in one, follows the thread you pick, and steps
aside for a thread that doesn't have it. To keep one in view while you work
in another thread (one project's Convex dashboard while you're in another
project's thread, say), right-click its tab and choose Pin. It stays where
it is, with a pin on its tab, showing the thread it was pinned from
whichever thread you pick; hover over the tab to see which. That thread's
button on the rail brings it to the front. Unpin, on the same menu, puts the
ordinary panel back.

Drag the views in the bar of icons on the left (Threads, Tasks, Scheduled
and the rest) up or down to put them in your own order. Each keeps its ⌘ key
wherever it sits, and Threadbear remembers the order.

The View menu has the rest: Show or Hide Threads (⌃⌘S, or ⌘B in the new desktop app) for the list,
Collapse or Expand Threads (⌘/), which folds the list away while the bar
of icons on the left stays, gives its room to the thread, and brings it
back at the same width. The icons in that bar do it too: click the one
that's lit to fold its list away, and any of them to bring the list back.
If you've scrolled down Threads or opened something from the list, the
first click goes back to the top or closes it, and the next one folds.
Then there's Collapse or Expand Sidebar
(⌥⇧⌘B), which folds the whole left sidebar away,
the list and any of Runners, Connectors, Updates, Usage or Setup under it,
and brings it all back the same way (any icon in the bar brings it back too),
Show or Hide Sidebar Panels (⇧⌘B), which closes
whichever of Updates, Usage or Setup are open and
keeps the list, then brings the same ones back,
Show or Hide Panels (⌥⌘P) for the panels beside the thread, Show or Hide
Terminal (⌘J), and Reset Panel Layout, which puts everything back how it
started. Threadbear remembers your layout between launches.

### Terminal
<!-- slug: terminal -->

⌘J (or ⌘`) opens a terminal under the thread, and the same key again hides it.
Press it again to return to the same running shell. Each thread (and each project)
remembers whether its Terminal is open or closed: switching to a thread where you
did not open the Terminal hides the panel automatically, and switching back to a
thread where it was open brings it back with its running tabs and split panes
intact. It's a real one, with your login shell, its colours and full-screen programs
like vim or htop, and it takes the keyboard as it opens. Each thread has a shell
of its own, started in the thread's folder (its worktree, when it has
one), and it keeps running while you look at other threads, so going back
finds it as you left it. A thread on another Mac or the cloud gets a shell
on this Mac in your home folder, with a line saying so, and so do an
archived thread (its worktree may be another thread's by now) and the
new-thread page. Click + above it for another shell in the same folder,
so a dev server can keep running in one while you work in the next; click the
split icon beside + (or press ⌘\ or ⌘D) to split the active terminal side by
side. When a thread has more than one terminal, a compact rail on the right
groups split panes with tree connectors and lists standalone terminals below.
Drag the divider between split panes to resize them (double-click to equalize),
or drag tabs and rail items to join splits, swap pane order, reorder groups, or
unsplit a pane into its own tab. Each tab shows an ✕ to close it and end its
shell, and the trash icon beside split deletes the active terminal (hiding the
panel when it's the last one). `exit` closes that tab or split pane, and in the last one New Shell starts
another. Double-click a tab or rail item, or right-click it and choose Rename…,
to give it a name of your own (like Dev server); an empty name goes back to the
shell's own. A shell only starts when you ask for one, with ⌘J, a click on the
empty panel or a command's play icon (below), so looking through threads starts
nothing. A thread's shell stops when the thread is archived or deleted, and they
all stop when you quit Threadbear. The Terminal is a panel like the others: drag
it beside the thread, into a tab, or out into a window of its own.

It has Terminal.app's keys, except where Threadbear already uses one:

| Key | What it does |
|---|---|
| ⌘⌫ | Deletes back to the start of the line |
| ⌘← / ⌘→ | Start and end of the line (Home and End in vim and other full-screen programs) |
| ⌥-click | Moves the cursor there on the line you're typing |
| ⌥-drag | Selects a rectangle |
| ⌘L | Clears everything above the prompt, scrollback too (⌘K is Open Anything) |
| ⌥⌘K | Clears only the scrollback |
| ⌥⌘R | Resets the terminal after a program leaves it in a mess |
| ⌘F, ⌘G, ⇧⌘G | Find, then the match above or below. Return and Shift-Return do the same in the Find field, Escape closes it |
| ⌘↑ / ⌘↓ | Jumps to the command before or after, each line you pressed Return on |
| ⌘Home / ⌘End | Top or bottom of the scrollback |
| ⌘T | Another shell in a new tab |
| ⌘\ / ⌘D | Split the current terminal side by side |
| ⌥⌘← / ⌥⌘→ | Focus the previous or next split pane |
| ⌃Tab / ⌃⇧Tab | The next or previous tab |
| ⌃⌘V | Pastes the clipboard escaped for the shell, as one word |

Right-click (or Control-click) for a menu with the same: Open Link, Copy,
Paste, Paste Escaped Text, Find, the clears and New Shell. Drop files on
the Terminal to type their paths, escaped. When a program rings the bell,
the Terminal flashes, and a tab you aren't looking at gets a dot until you
go to it. Closing a tab with a program still running in it (a dev server,
vim) asks first. When you quit, each tab's last 1,000 lines are kept, and
the next time you open that thread's Terminal its tabs come back with that
text above a new prompt, once, within 14 days.

A project's page has a shell of its own too, started in the project's
folder, or in the first of its folders that's on this Mac when it has
several. It keeps running while you look at a thread or another project.
When none of them is here, or the project has no folder or is archived,
you get the shell in your home folder, with a line saying why. A
project's shell stops when you archive or delete the project, or merge
it into another.

⌘-click a web address, a file path or a labelled link printed in the
Terminal to open it (Ctrl-click on Windows and Linux). Web addresses underline under the pointer, with a tip showing how to open them. Programs and links
that start another app ask first, as they do elsewhere in Threadbear.

Every code block in a reply has a save icon beside its copy icon, in the
GPUI app. It opens the Mac's save dialog in Downloads with a name filled
in: the file name the agent gave (```` ```tsx title="Hero.tsx" ```` or a
first line like `// src/Hero.tsx`), or `untitled` with the language's
extension (`untitled.tsx`, `untitled.md`, `untitled.sh`), or `.txt` for a
language it doesn't know. The block is saved exactly as it reads, then
shown in the Finder.

A shell command an agent gives you (a ```` ```bash ````, `sh`, `zsh` or
`shell` block, or a one-line block with no language) has a play icon and a copy icon at its top right. Play
opens the Terminal with the command typed at the prompt and the keyboard
there, and you press Return, so you see it before it runs. Pressing play
on another block while one is still waiting copies it instead, so run or
clear the first. If something is already running in that shell (or the
shell has become another program, as `exec ssh` does), or you've typed on
its prompt, nothing gets added: the command goes on the clipboard and a
bubble says so (a shell without bracketed paste, like macOS's old bash,
always copies). Pasting lines (or a Tab) into a shell like that asks
first, as each line would run as soon as it arrived. A paste leaves out control
characters (anything but Tab and line breaks), so copied text with a
hidden one in it can't run itself. Play isn't there on a thread
on another Mac or the cloud, or an archived one, as this Mac's shell
wouldn't be in the right place; Copy still is. Nor is it on a thread open
in a panel of its own, as the Terminal shows the main panel's thread's
shell: open the thread in the main panel to use it. It's in the desktop app only, not on the phone or the website.
A block with control or invisible characters in it has no play icon.

A message that starts with `!` is a command for the Terminal, not the
agent, as in Claude Code's bash mode. Type `!npm test` in the message box
and press Return: the Terminal opens, the command runs in the thread's
shell straight away, and the keyboard goes there. The agent never sees it,
and a card of questions waiting for you stays as it was. Only what you type
yourself runs like this: a command from a reply's play icon still waits for
your Return. If the shell is busy, or another command is waiting there for
Return, the command goes back in the box and the bar at the top says why.
It works where the play icon does (a thread on this Mac, open in the main
panel); anywhere else the words stay in the box and the bar says so. A
message with a picture in it, or one that starts with a markdown picture
(`![...](...)`), goes to the agent as usual.

Pointing at a web address in the Terminal, like a dev server's
`http://localhost:5173/`, underlines it. A link in the Terminal (one a
program prints, or a path you ⌘-click) opens the way a link in a reply does: a web page in your browser, a document in
its app, and anything that would run something, or start another app,
only once you've said yes.

## Files and Terminal

**Files** on the rail down the right, below the folder's own panels
(such as Worktrees), lists the thread's folder, to go into folders and
open files in the panel (a thread on another Mac lists that Mac's
folder). Turn on Settings > General > Terminal for a **Terminal** button
beside it, which opens the Terminal under the thread as ⌘J does (see
Terminal above), for threads on this Mac. It's off unless you turn it on.

Clicking a file in a reply, Highlights or Files opens it here in the
panel: code with syntax colours, Markdown drawn, and Edit for text. To
have files open in the app your Mac uses for them instead (Cursor, Xcode),
set Open files in to Its own app in Settings (⌘,) > General. ⌘-click
always opens a file in its app, and its right-click menu has both.
In Highlights, right-click a file and pick Open in Main Panel to read it
as a tab beside the thread, in the main panel's room; one already open
in another panel moves there.

Text files open ready to type in, as in an editor: double-click one in
Files (or click it in a reply or Highlights) and it's there with line
numbers down the side and a bar underneath showing the line and column.
What you type is saved by itself about a second after you stop, and when
you leave the file, the panel or the app; while it's waiting, the file's
tab has a dot and the bar says Edited, then a quiet Saved when it lands.
⌘S saves at once. If an agent changes the file while you have changes
that aren't saved, Threadbear never writes over it: a bar asks whether to
take the file's version or keep yours. The eye at the top shows the file
as it reads and the pencil goes back to editing.

Markdown files open drawn, as a page to read: headings, lists, tables,
code and pictures, with the lines kept to a comfortable width. The menu
at the top switches between Preview (drawn) and Markdown (the raw text,
ready to type in, saved as above), and the next Markdown file you open
shows the way you last picked.

Two switches in Settings (⌘,) > General > Files change this, both on
until you turn them off. Turn off Save files automatically and nothing is
written until you press ⌘S or Save (handy when a dev server reloads on
every change); then going Back, opening another file or thread, or
closing the panel with changes asks Save, Don't Save or Cancel. Turn off
Edit files like an editor and files open to read, and the pencil switches
one to editing, saved as you go.

## Git

A thread working in a git repo gets a Git panel on the rail down the
right, like VS Code's Source Control. It's an experiment for now: turn on
Git panel in Settings > General > Experiments. The panel is for the repo
the thread's folder is in, or, for a thread in a folder that isn't a
repo, the first repo among its projects' folders.

Along the top are the repo, the branch and how far it is from its remote,
with Fetch, Sync and Push. Below them, write a message and press the one
button, which changes with what's next: Commit when something's staged,
Sync with the arrows counting what's to push and pull, or Publish branch
for a branch the remote doesn't have yet. Its chevron has Commit,
Commit & Push and Commit & Sync. ⌘↩ commits, ⇧⌘↩ commits and pushes. ✨ in
the message box has Claude Haiku write the message from what's staged, in
the style of the repo's recent commits (not in a private folder).

The lists fold: Staged, Changes and Commits. Point at a file for + to
stage it or − to unstage it, or at a list's heading to do them all. A dot
marks a commit that isn't pushed yet, and a pushed one opens on the web.
The panel's button counts what's waiting on you: staged files plus
commits to push.

Two chips above the message box do the same through the agent: Commit
staged & push and Sync. They turn up only when there's something to do,
and the agent writes the message, deals with a rejected push and says
what it shipped. Saying "commit and push" in your own words does the
same.

Nothing here force-pushes or skips the repo's hooks, and Push and Sync
only push to a remote you own: one under your GitHub login (the one `gh`
is signed in as), or an owner you list in `runner.json`. `"*"` allows any.

```json
"gitPanel": { "pushOwners": ["you", "your-org"] }
```

`"chips"` in the same place says when the chips show: `"when-needed"`
(the default), `"always"` or `"off"`. A repo whose own git settings would
run something when it's read (a filter or a diff driver) is left alone,
and the panel says so: ask the agent instead.

## Highlights
<!-- slug: highlights -->

<!-- picture: /docs-img/highlights.webp alt: Highlights: what the thread pinned, the files it wrote, its links and its changes -->

Highlights is the panel beside the thread that collects what the thread
has made and shared, so you can find it without scrolling back through
the conversation. It fills in by itself as the agent works. Its icon is
the pin at the top of the right-hand edge, which gets a dot while the
last reply has things for you to do.

Beside a new thread, before you've sent anything, it shows what goes with
the folder you've picked: the folder itself (click it to see what's in it, in
Files), its project's brief, and up to five threads already open in that
folder. Pick a project and it's that one's brief; pick only a folder and it's
the project the folder belongs to. Files beside it lists the same folder, so
you can open and read things before you start. Both follow along when you
pick another folder.

From the top, and only when there's something to show:

- For each project, **New Thread** opens a draft in that project and its
  first folder. With Tasks on, Highlights shows up to three open tasks,
  starting with work in progress. Click a title to open it or the count to
  see the project list. Click **Add task**, type a title and press Return.
  You can include a due date and priority, as in “Review the signup flow
  tomorrow p2”.
- A line or two from the librarian on where the thread is up to.
- **Task list**: with the Clearer thread completion experiment on, the
  tasks the agent reported for your request, with how many are completed.
  What's still pending or blocked comes first; the completed ones fold
  under a row like "21 completed" that opens them. It stays after you
  reply and after the thread is archived, and grows as you add requests.
  The agent keeps it, so you can't tick these yourself. It changes when a
  turn ends, so during a long turn it shows the list from the turn before.
  A list over 30 tasks drops its oldest completed ones to make room.
- The thread's projects, each under its icon and name as an inline project
  brief: the project's live state, its open questions and tasks (together
  with open Needs you asks from other open threads in the project), other open threads in the project, and its links
  in a compact row (see [Projects](#projects)). The state shows its first two
  lines; click it for the rest. Each question and task is one line, open
  questions first with a question mark and never hidden behind Show all;
  hover one for what's happening with it. Click a live Needs you thread row to
  jump straight to that thread; click a standalone project question or task to
  unfold it inline to resolve it with an optional note, start a linked
  discussion thread, or drop it (hovering also offers quick resolve and drop
  buttons, with Undo). **All →** opens its Tasks view. When a thread is in
  more than one project, secondary projects start folded to a one-line
  summary until clicked. When an agent deploys a Convex-hosted site
  (`https://<name>.convex.app`) for a thread in a project, Threadbear adds it
  to the project as Live site by itself. The ⓘ beside a project's name says who put the
  thread there and why ("Shortlists photos for the calendar entry"). If the
  librarian guessed wrong, press Take out there and it won't put it back;
  Keep stops it ever taking the thread out. The librarian also renames a
  project whose name has gone out of date (a tool it's about was renamed,
  say), but never one you named or renamed yourself.
- **Scheduled**: messages booked to come to this thread. Click one to
  change it.
- **Sub-agents**: helpers the agent started, one line each. Hover one for
  what it's doing or found; click it to read what it did.
- **Threads it started**: other threads its agent started, and any it's
  waiting on, each with where it's up to: the ones that need you first,
  then failed, working, hibernating, done and archived. Click one to open
  it. Their questions still come to your inbox like any thread's.
- **Pinned**: what the agent pinned for you (below).
- **Files**: documents, pages, pictures and videos the thread wrote, opened
  or mentioned, one line each (hover for its folder), with a small preview: the picture itself, a frame of
  a video or a PDF's first page, or a document's first lines. Dotfiles,
  hidden folders in your home folder (`~/.convex`, `~/.ssh`) and files
  named like they hold a key show their icon instead, as the previews are
  on screen whenever Highlights is. Another Mac's files show their icon.
- **Pull requests**: the GitHub pull requests it made, linked to or
  mentioned. Each row has the title and number, how long since it changed,
  and what decides whether it can merge: CI passing, failing or running,
  approved, changes asked for or waiting for review, a merge conflict, and
  how many review threads are still open. Its icon is red when CI fails or
  changes are asked for, yellow while it waits on something, green when
  it's ready to merge, and grey as a draft. Merged and closed ones fold
  under a "Show merged or closed" row. Threadbear asks the `gh` command
  you're signed into, at most every 30 seconds while Highlights shows.
  Without `gh`, the rows show without their status. Desktop app only.
- **Auto-fix**: each open pull request has a wand, at the right of its row
  here and as a button at the top of the PR's own tab. The button reads
  Auto-fix on, in green, or Auto-fix off, and its menu turns it on or off
  for that PR; the menu's Default sets whether a pull request a thread opens
  starts with it on (the same switch as Settings > Code review > Pull
  requests), and its Choose repos opens that setting. While it's on,
  Threadbear looks at the PR every minute at first, and less often the
  longer it has been quiet: every 5 minutes after an hour, every 15 after a
  day, hourly after a week. A merge conflict, a failing
  check, an open review thread, changes asked for, or a new review or
  comment from someone else goes to the thread as a message. The thread
  fixes what has an obvious fix, pushes, replies and resolves that review
  thread. A comment whose fix isn't obvious (a matter of taste, a change to
  what you asked for, several ways to do it) it leaves alone and asks you
  about. If `~/.threadbear/pr-auto-fix.md` is there, the message says to
  follow its rules. A merge conflict is resolved by merging the base branch
  into the PR branch rather than rebasing or force-pushing. Once the PR is
  approved, the thread asks you whether to merge it: it never merges by
  itself. The wand stays on until you turn it off or the PR is merged or
  closed: an archived thread is brought back for a new problem, and archives
  itself again when it's dealt with.
  A pull request a thread opens itself (with `gh pr create`) in one of your
  own repos has its wand on from the start, unless you turn off Settings >
  Code review > Pull requests (`"prAutoFix": false` in `runner.json`). Your
  own repos are the ones under the login `gh` is signed in as. Under the
  switch, "Also in these repos" names others where it should start by itself
  and "Never in these repos" ones where it shouldn't, each an owner (`acme`)
  or a repo (`acme/api`) with commas between; `*` in the first means every
  repo, and Never wins (`prAutoFixAlso` and `prAutoFixNever` in
  `runner.json`). For those, comments from people who can't push to the repo
  start nothing, as on a public repo that is anyone, and one whose PR has
  been quiet for 30 days is let go. Turning the setting off, or taking a
  repo out, lets go of the ones it turned on there. A wand
  you click works for any PR the thread links to; there, while all the PRs
  the thread watches wait for review, the thread snoozes for a day. A thread
  on Auto can turn the wand on for its own PRs.
- **Links**: web pages it opened or mentioned.
- **Runs**: GitHub Actions workflow runs its pushes, `gh workflow run`
  dispatches and `gh run rerun` calls set off, each queued, running,
  passed or failed. Click one to open it on GitHub. An agent can also
  pass `waitForRuns` to `end_turn` to hibernate until its GitHub workflows
  finish (staying under Running as "Until its GitHub workflows finish")
  and wake with each run's result and link.
- **Changes**: its commits, and a line such as "4 files edited" that
  opens to the code it changed.

Click a heading to fold that section away, and again to bring it back. A
folded heading shows how many rows it's hiding. Threadbear remembers what
you've folded, between launches and for every thread: fold Sub-agents once
and it stays folded everywhere. A project's heading folds for that project.

Click a file and it opens in the panel, with Back to return to the list
(code and text open there ready to type in). A link opens in your browser,
unless you change Default in its right-click menu to open pages in the
panel. Choose Open in Panel for a single link. A new web preview has its
own sign-ins, which go away when you press Back to return to Highlights.
If you just installed the web runtime, previews work after Threadbear's
next update. Until then, use Open in browser.
A Tandem project opens in Tandem and an app launches, here and in a reply. Right-click any of them for more,
such as Reveal in Finder, or Remove to take it off the list. You can drag
files out of Highlights into other apps.

### Pull requests

A GitHub pull request link clicked in a reply,
or a row under Pull requests in Highlights, opens as a panel beside Highlights instead of your
browser, as does Open in Panel in its right-click menu (⌘-click still goes to
the browser). In the desktop app only, and it needs the `gh` command line
tool installed and signed in (`gh auth login`); it acts on GitHub as
whoever that is. A PR a reply names (`#72`) is a pill with its number and the
first words of its title. The tab at its front is green while it's open, grey as
a draft, purple once merged and red if closed, and it's what tells a PR from a
task with the same number. Click it to open the PR, or drag it into the message
box to talk about it. A PR link that's part of a sentence ("fixed in this one")
stays a link, with a small mark in the same colours before it, and drags too.
The iPhone app and the website draw the same pills, and a tap opens the PR on
GitHub. They ask the thread's Mac for its title and colour, so while that's
offline, and on a page you've shared, a pill has only its number.

The panel has the PR's title, who opened it and when, its branch with lines
added and removed, its status (approved, changes asked for, conflicts,
merged, closed) and its checks, naming any that failed. Below that are the
description, then Activity, and a box to comment on GitHub. Activity runs
down a line in time order, each entry with its author's GitHub picture. A
person's comment or review shows in full. A bot's is one line saying what
it's about: click it for the rest. A bot's run of the same kind (four
reviews in a row, say) is one row with how many, which opens to a line for
each. As on GitHub, a `<details>` block shows only
its summary until clicked, small print is small and an alert (`> [!NOTE]`)
has a coloured bar. Diff
shows every changed file, each folding open or shut, with the code coloured
and the changed words marked (as are the diffs in a thread's edits and
approval cards); Checks lists each
check with its time, and clicking one opens its log. Refresh and Open on
GitHub sit at the right end of the panel's bar.

A comment someone left on a line of code sits among the rest in time order,
with the file, the lines it's about, the replies under it, and Reply and
Resolve. Resolving it marks it resolved on GitHub and folds it to a line, which
you can open again (Unresolve is in there too). A bot's comment on code is a
line from the start, saying where it is and whether it's unresolved.

At the right of the Activity heading are Filter and Sort. Filter shows only
what people said, only what's new since you last looked, or only the comments
on code still unresolved, with how many there are of each. It goes when you
leave the PR, or press Show all. Sort is oldest or newest first, kept for every
PR. A line marks what's new since you last had the PR open, and a new reply on
an older line of code says New. Rest the pointer on a comment for Quote, a
reaction, and a menu with Copy link, Copy as Markdown, Start a thread about
this, Open on GitHub and, on your own, Edit. Select some of a comment's words
to quote or copy only those.

The comment box stays at the bottom of the panel, one line until you use it.
Reply on a line of code uses it too: it says which line you're replying on, and
the × there sends it as an ordinary comment instead. It takes GitHub's
Markdown, with buttons and shortcuts for the common marks (⌘B, ⌘I, ⌘E for code,
⌘K for a link), and Preview shows it as it will read. Drop, paste or pick
pictures and they're uploaded when you comment, which needs `gh` 2.99.0 or
newer (`brew upgrade gh`). They go with a comment, not with a review or a reply
on a line of code. ⌘↩ posts. A comment waits five seconds before it goes, with
Undo, and one you haven't posted is still there after a restart. If one comes
back while you're typing another for somewhere else (you pressed Undo, or
GitHub refused it), they're kept apart, and Put it in the box swaps them.

Draft reply writes a comment for you to edit. It never posts one. It answers
the comment you quoted, or the last one by someone else, and if you've typed
a few rough words it says those better. Where it needs something only you
know it leaves a [gap], and Comment asks before posting with one still in.
Undo draft puts your own words back. The switch beside it says what a draft
reads: the PR and the thread it's open beside, or the PR only. The thread is
private and the comment isn't, so read a draft before you post it. A thread
in a private folder is never read. To have drafts sound like you, say how
you write in `~/.threadbear/pr-reply.md`. A line in it that is only
`@path/to/file` brings that file in.

Review approves it or asks for changes, with what you typed in the comment
box. Merge merges it the way its menu's Default says (rebase, squash or a
merge commit, whichever the repo allows). A draft has Ready for review in
Merge's place: it marks the draft ready on GitHub, and Merge shows once the
PR is read again. Close without merging is at the
bottom. Every button spins until GitHub has answered, then the PR is read
again. Start a thread puts the PR in a new thread's message box in the same
folder (keeping the PR panel open beside it); Ask Claude to review starts a
thread there that reads the PR and says whether to merge it, without touching
it on GitHub.

Screenshots in a PR's description and comments show in place when they're
on GitHub (a file in the repo, or a picture dropped into a comment). A
picture from any other site is left out, so opening a PR can't tell that
site you looked.

PRs load ahead so they're usually ready when you click: when you rest the
pointer on a link, when you open a thread whose last few messages link to
PRs, and when a turn ends with one. A PR you've opened before shows
straight away as it was last time while it's read again, with its buttons
waiting until GitHub has answered. The app keeps the last 200 PRs it read
in its cache folder for this. Each PR you open sits as its own tab beside
Highlights and follows the thread you opened it from: it closes when you
switch to another thread and comes back when you return. Drag a PR panel
into another split or a window of its own and it stays open across threads
until you close it. To open pull request links like any other web link
instead, turn off Settings > Appearance > Panels > Open pull requests in the
pane.

### Pins

An agent can pin a file or link to Highlights, under Pinned, with its
`pin` tool and a short note on why you should look at it: a mockup it
made for you to check, a preview address, a pull request. It can also
open the pin in the panel beside the thread: straight away if you're
looking at that thread, or else when you next open it. Files it
writes and links it mentions show up by themselves, so pins are for the
few things that matter most. Each pin is one line; hover it for the note
and where it is. To have something pinned, ask the thread
("pin the mockup for me"). Pinned shows the five newest pins; the
others wait behind Show all, as in Links and Changes, and Show fewer
folds them away again. Pinning the same file or link again moves it to
the top, not into a second row.

A pull request pinned by its link alone shows the title it has on GitHub, with
its repo and number (`acme/app#84`) on hover. One pinned with a title keeps
that. A project's link to a pull request does the same: added without a title,
or as only "PR #84", it shows the pull request's own. Threadbear asks the `gh`
command you're signed into. Without it, or for a pull request you can't see,
the link keeps the name it has. Only pull requests are looked up: Threadbear
never opens a web page because an agent mentioned it.

## Tasks

With the Tasks experiment on, choose **Tasks** on the left to see work
across projects in one list, the task added last at the top. Under **All
tasks** on the left are your views, then your projects; the numbers at the
top count what the one you picked shows.

Every task has a status, in one of three groups: **To do** (Up next, To do,
Backlog), **In progress** (In progress, Waiting) and **Complete** (Done,
Dropped). The small mark beside it says which: a blue ring that keeps turning
while it's in progress (it holds still with Reduce Motion on), two bars
while it's waiting, a dot in the ring for up next and a dotted ring for the
backlog. **Needs you** is separate, an amber badge a task can have whatever
its status: a thread on it is waiting on you, it has a question for you, or
an agent left you a job that isn't started yet. A to-do you wrote for
yourself doesn't get one.

A thread counts as on a task when you start or pick it, or when its agent
starts the work. One that only wrote the task down for you, or commented on
it, is in the task's history and doesn't put its own questions there.

A view is a list you make by saying what it shows. Click **New view** and
a box comes up: say or type, in your own words, something like "high
priority with no due date" and press Return (or click one of the examples
under the box). The view is made and opened straight away, named by what
you said. If nothing in it could be read, the box stays up and says why, so
you can say it differently or **Pick filters by hand**, which makes an empty
view for you to name. At the top of an open view are its name, its counts
and its conditions as chips, as in a Notion database: click the word after
the field (**is ▾**) to pick **is**, **is not**, **is empty** or **is not
empty** (tags and projects say **contains** and **does not contain**), click
the values to pick others, and × to take one away. **Status** lists its three
groups: tick a group to take everything in it, or the statuses under it one
by one. **Needs you** is a condition of its own, **yes** or **no**. **＋** and a field adds a
dashed chip with its values open: pick the word first if you like, then
tick a value and it's kept (close the menu without one and it goes). For
**Due date** you can also pick days of your own: **is on**, **is before**,
**is after**, **is on or before**, **is on or after** or **is between**, then
a day from the calendar (for **is between**, the first and then the last).
Those days stay put, where **Today** or **This week** move on with the date. The
word between chips, **and ▾**, switches the whole line to **or**, so a task
shows if any chip holds. "Due today or urgent" makes two chips in one
outline joined the other way to the line: a task shows if either holds.
**＋** then **Group** makes an outline of your own, with its own **＋**; it's
kept once it holds two chips. **Or…** on a chip's menu (**And…** on an
**or** line) adds another choice beside it. Every change is kept at once, and **Undo** at the end of the chips puts back the
last one. **Edit** opens the box again to say what to change ("also
anything urgent", "not in the backlog"), and a line in amber says anything
that couldn't be used. Click the view's name to rename it. Right-click a
view to rename, edit, duplicate or delete it, and drag views up or down to
reorder them. **Change icon…** in that menu opens a card of icons under the
view: click one, or type what you're after ("work", "trip", "calendar") and
press Return for the first. Until you pick one a view's icon comes from what
it shows, and **Back to automatic** on the card goes back to that. The icon is
only in the desktop app, as the website and iPhone list views by name. While a view is open, the sort, grouping and layout you pick
are its own. You start with **Needs you**, **Pressing**, **Up next**,
**Backlog**, **No project** and one view for each tag; change or delete them
as you like. **Pressing** shows tasks overdue, due today or urgent. With Threadbear
connected to Convex your views are kept there too, so your other Macs show
the same list. Changes you make on your main Mac reach the others; one made
on another Mac stays there until the next change comes. A view that asks
for done tasks, or for tasks agents added, shows them whatever the filter
menu says (the menu shows them ticked). In the desktop list, one, two or three bars
beside the status circle mean low, medium or high priority. A red **!**
means urgent. A blank space means no priority. Tags, the project and any
due date sit to the right of the title or below it in a narrow pane.
Hover over the tags or project to see the full list. Open a task to read
its description.

On desktop, the **Tasks** button shows up to three numbers, stacked down
its corner: a red, an amber and a blue one, each counting the open tasks in
one of your views. You start with **Pressing** in amber and **Needs you** in
blue. To change which view a colour counts, right-click the view in the
Tasks list and choose **Tasks badge**, then a colour or **None**, or
right-click the **Tasks** button and pick a view under each colour. A view
holding a colour shows its count in that colour in the list. Each colour is
held by one view at a time, so giving it to another view moves it, and a
task in two of them counts in both. Deleting a view that holds a colour
asks first, as that number goes with it. The button's tooltip says what
each number counts. The blue dot still means a task is ready for you;
beside the numbers it moves to the button's lower left corner as a star.
If you'd picked what the old single number counted, your **Pressing** view
now shows the same tasks, in amber.

The website and the phone apps show the same numbers. On the website,
right-click its **Tasks** button to pick the view each colour counts. In the
Android app the **Tasks** button is at the top of the Inbox.

On desktop, choose **Needs you** in Tasks or on a project's Tasks page.
Each row shows the task number, title and any linked projects. Click the
task to open its details or a thread title to jump to that conversation.
If several threads need a reply, each has a link. If none do, the row links
to the latest available thread. **All tasks** returns to your previous layout.
Switching tabs keeps your search and leaves the cards in their columns.

On desktop, the tasks are a table. Click a heading (Task, Priority,
Status, Tags, Project, Due, Threads or Added) to sort by it, and again
to turn the order round; the arrow shows which way it goes. A task with
nothing in that column stays at the bottom either way. In a narrow pane
the columns you'd miss least go first, never the one you're sorting by.
**Group** and **Show** above it change it too, and the app remembers
what you pick, for each view on its own: group by status (In progress,
then To do), project or priority; and choose what shows. Done and
dropped tasks stay out until you ask for them, there or with the count
under the list. A subtask is counted on its parent's row (1 of 3 is one
of three done) unless it needs you or you ask for subtasks as rows of
their own, and tasks agents added can be hidden. **Changed column** adds
when each task last changed. Click the arrow on a row to unfold its
subtasks under it, and again on any of those to go a level deeper: open
ones first, then finished ones. A subtask an agent added that nobody has
touched for two weeks sinks into one dim line at the bottom of its
parent, **N quiet for over two weeks**. Click it to see them. Nothing
asks you about those. **Table**, **Columns** and **Calendar** lay the
tasks out as the table, a board with a column for each status under its
group, or a calendar (grouping is the table's own, and the other two
have a **Sort** menu in place of the headings). The calendar shows a month, Monday first, each task on
the day it's due, subtasks included: red once it's late, struck through
once done. Use the arrows to change month and Today to come back. A day
with more than four tasks shows three and **+N more**, which lists the
rest. Drag a task onto another day to change its due date. Beside Today,
**N with no due date** opens those tasks above the month to drag onto a
day; drop a task on that button to clear its date. On this month, a red
**N overdue from before** does the same for open tasks due before the
month's first week. Use the filter and sort buttons next to **Projects**
to narrow the projects or order them by name, recent task activity or
number of open tasks. Click the **Projects** or **Tags** heading to fold
it, or drag one above the other to swap them, as with the Threads
sidebar's sections; the order is remembered. On desktop, right-click a
task to open it, draft a thread for it, mark it done, change its status,
priority, list, projects, owner or type, copy its title or number, or
delete it. Delete asks first, then removes the task for good with its
subtasks, comments and history, on every device; it can't be undone. To
put a task aside instead, drop it with the row's × or Status › Dropped:
it stays under done and dropped tasks, with Undo. Press Shift-Command-N
on Mac to capture a task from anywhere. It's one box: type a short
title, or say the whole thing however it comes out. Return saves it and
closes straight away (Shift-Return adds a line). Anything longer than a
short line keeps all your words as the task's description and starts
with a rough title from its first words. Under the box, chips set the
list, priority, projects, tags, due date and kind. Each starts on
automatic, in blue with "auto": a few seconds after you save, Opus fills
in the ones your words give a reason for ("urgent", "by Friday", a
project's name, "it's a bug") and a short title for long text, and
leaves the rest empty. For tags it looks at a few tasks you've already
given each tag, so a tag like "weekend" goes on new tasks like the ones
you put it on. Until it answers, the task's row shows a small spinner
and a grey title, and each field it's still filling is a pulsing grey
bar. It never changes one you've set, or one you change before it's
done. Filled-in fields are blue in the task's panel until you change
them. To set one yourself, click it, or press Shift-Command with B
(list), P (priority), O (project), L (tags), D (due) or K (kind), then
type to search. Picking "No priority" (or no project, tags, due date or
kind) keeps it empty, and Automatic at the top of each menu hands it
back. In the priority menu, 0 to 4 pick no priority, urgent, high,
medium or low. The project starts filled in when Threadbear can tell:
the open thread's project, the project the Tasks list is filtered to, or
one whose name and tasks share a word with what you typed; the model can
still change it if your words clearly name another. Command-Return saves
from anywhere in the box. A task can also have subtasks.

Click a task to open its panel. The band across the top says whose move it
is. Amber is yours: the task is due today or late, an agent left it for you,
or the agent on it is asking you something. Blue means an agent is on it, and
green that it has finished: its own part, or the whole task when it says so. With no colour it's nobody's move
yet, or it's with someone else. The buttons in the band are the ones for that
move, and it stays in view as you scroll. **Ask librarian**, the ⋯ menu and
close are at its right.

**Start** puts an agent on the task in the background and leaves you where
you are. Beside it are the folder and model it will use; click them to choose
another folder. The band then follows the agent: what it's doing, with Stop
and Open thread; its question, with a button for each answer that sends as
you click it; and, when it says the task is finished, **Mark complete**. A
question that needs more than one click says so, and Open thread takes you to
it. The band's ⋯ lists every thread on the task, to open, unlink or start
another. A task still in To do or Backlog shows Start even when it has
threads, because a thread that only added or edited the task is linked to it
too. **Draft…** opens a message holding the task's chip instead, for you to
add to; only sending it starts a thread, and it's linked to the task if the
chip is still in it. Either way the agent reads the task itself. Start is in a
task's right-click menu too, as Start work on it.

The task's fields are in a column at the right, or under the title in a
narrow panel. Click one to change it. **Add field** adds one that's empty,
such as a priority, an owner or a link. More than three finished subtasks fold
into one line under the open ones; click it to see them. Everything else, such
as Delete, is in the ⋯ at the top.

To add tasks from an iPhone Shortcut or a script, give it a key that can
only add tasks: pick a long random key, set `TASK_CAPTURE_KEY_SHA256` (its
SHA-256 in hex) and `TASK_CAPTURE_RUNNER` (your runner's id) on your Convex
deployment, then have the shortcut POST `{"title": "..."}` to
`https://<your deployment>.convex.site/tasks/add` with the header
`Authorization: Bearer <key>`. Each one lands unfiled in Backlog, even
while your Macs sleep, and when your Mac next hears of it Opus fills in
its list, priority, tags, due date and kind as the New task box does (a
new title only for a long one cut short). Set a new hash to turn an old
key off.

With `"tasks": { "alwaysDue": true }` in runner.json, every task you save
with its due date on automatic gets a date, including project tasks and
tasks added by shortcut. Name a day or let Threadbear pick one. It gives
you eight weeks to revisit an idea, picks today or tomorrow for quick calls
and uses the coming weekend for chores. If the model can't choose, tasks
on Ideas still get eight weeks and other tasks get the coming weekend
(Saturday, or Sunday if today is Saturday).

Open a task to read its changes and comments together. On desktop, each
entry shows how long ago it happened. Hover over the time for the exact
date and time. Two or more changes in a row with no comment between them
fold into one line; click it to see them. A comment stays on
the task without waking a thread. Return posts it, as in the message box;
Shift-Return starts a new line. On desktop, a task an agent names in a reply
(#12) is a pill with its status and the first words of its title, so it
isn't taken for a pull request. Click it to open the task or drag it into
the message box to reference it where you drop it. A task the reply changed
without naming has its pill on a line under the reply. The thread header
shows outstanding work.

For a question about a task that isn't worth a thread, open it on the Mac,
the iPhone or the website and press **Ask librarian** at its top. Ask "isn't this a
duplicate?" or "have I done this already?", or say what to change: "move
this back until the video is out", "put this in Ideas". It can change other
tasks too, as many as you like at once ("take the home tag off all the
garden ones"), and add new ones ("add a subtask to email Sam"). What you tell
it to do it does straight away, with one **Undo** for all of it. Merging or
dropping tasks waits for you to press a button, one for the lot.
It only changes and adds tasks, and starts no thread. The box closes when you press
its ✕ or Esc, or by itself after a quiet minute. It waits if there's a button
you haven't pressed. Your Mac does the answering, so it has to be awake when
you ask from the website.

The top level of the list is yours. An agent adds a task there only when
you ask it to in that message ("track this", "add a task for..."). If you
have a schedule that listens for your voice (a pendant's wake word, say),
list its id under `ownerVoiceSchedules` in `runner.json`: what its check
says you said aloud then counts as asking, and so does what you type in
the threads it starts. Anything
else it thinks is worth keeping it suggests as a follow-up on the Done
card, under **Or carry on**. Every follow-up has **Save as a task** in its ⋯ menu
on a local desktop thread: edit the title, priority, projects and tags,
then save to Backlog without sending a reply. The iPhone app and the
website have it too, in the same ⋯ menu, when that Mac has Tasks on: it opens a short form with the
title (the follow-up's words, cut to fit), the whole follow-up as its
details and the thread's project, which you can change or clear. Save adds
it to Backlog, its history links back to the thread, and the row then says
**Saved as #N** while the card is open. It works while the Mac sleeps. Under a task you already have, agents add milestones and
research as subtasks, each with a line on why. When an agent
finishes a task you added, or any top-level task, it doesn't close it: the
Done card lists it under **Tasks** as **Close #N**, unticked, with "Agent
says it's finished" beside it. Tick it and the task closes there and then;
untick it to open it again. Archiving the thread closes nothing, so a task
you didn't tick stays open, and on the Mac its row in Tasks (and the Status
column of its project's task table) says **Agent finished** until you mark
it done or pick a status (pick the one it has to say it isn't finished).
The phone apps' and the website's Tasks pages say **Agent finished** on it
too; on a phone, picking its status again (or **It isn't finished** in the
row's menu) clears it. Ask the agent to close a task ("tick those
off") and it closes it straight away. An agent can't drop one of your tasks
either, unless you ask it to. The iPhone
app and the website show the same **Tasks** strip on a Done card and their
ticks do the same. They can't add a task that
is already finished, and routine steps and questions for you stay in the
thread. An agent can't add a question as a task either: an open question
it wants to keep goes in as a comment on the task it is about or a note on
the project, and one that needs work to answer is a subtask for that work.
The librarian no longer adds questions to a project, and never
closes a task you added yourself or any task at the top of the list. The librarian can link a thread when
it recognises an open task in its project. If the match is wrong,
unlink that thread in the task details to prevent automatic relinking.
The librarian leaves unstarted work in **Backlog** and **Up next** alone
during cleanup, however long ago you saved it.

Once a day the librarian closes subtasks an agent added when the work is
shown finished: every thread linked to it has finished (archived, or idle
with nothing asked of you), and one of their reports, a comment on the
task, or the project's state says that very work is done. It leaves a
comment on the task saying what showed it, and nothing else: no thread,
no inbox item, no question. A subtask with no linked thread, or one whose
thread is still going, stays open, and when in doubt it stays open. One
nobody touches for over two weeks folds into the quiet line instead.

With a connected runner, tap **Tasks** at the bottom of the iPhone Inbox
or choose **Tasks** on the signed-in website. With an internet connection you can save,
change or comment on a task there even while the Mac sleeps. Both show the same list as the
Mac, newest added first, with the same group and show choices (the
iPhone keeps them in the filter menu at the top right). On the website it's
the Mac's table: click a heading to sort by it, and again to turn that round.
In a narrow window, and in the phone apps' **List**, the headings are a row
over the tasks that slides sideways: **Due**, **Priority**, **Status**,
**Name**, **Project**, **Tags**, **Threads**, **Added** and **Changed**. Tap
one to sort by it, and again to turn that round. What you sorted by stands
out in bold on each task. Each device remembers its own.

On the iPhone, Tasks is a page of its own. The chips under its title are the
Mac's views, each with its count of open tasks: **All**, **Needs you**,
**Pressing** (the same tasks the Tasks button's number counts), **Up next**,
**Backlog**, **No project**, then **Project**, which lists your projects to
pick one. Once your Mac keeps its views in Convex, the chips are **All**,
then your saved views in the Mac's order, then **Project**, and the
website's filter menu lists **All tasks**, your saved views, then your
projects. You make and change views on the Mac and the website; the phone
shows them. On the website, **＋ New view** in the filter menu and a view's
chips, ＋, **Edit**, **Undo** and its ⋯ menu (Rename, Duplicate, Delete) work
as on the Mac, and each change saves at once. Saying a view in your own words
needs your Mac's Threadbear online and up to date, since its model reads the
sentence; picking filters by hand works without it. Reordering views is on
the Mac. A view's own sort and grouping hold while it's picked. On the
phones you can still tap a heading to sort a view another way: that leaves
the view itself alone and lasts until you close the app, or pick **Use the
view's own order** in the filter menu. A view
that asks for done tasks, or tasks agents added, shows them whatever the
filter menu says. The phone and the website only have open tasks and ones
finished lately, so a view of done tasks shows the recent ones. The search
button looks through titles, details and tags. The bar
at the bottom switches between three layouts, and the phone remembers the
one you last used and the chip you picked:

- **List**: every task full width, with its priority, projects, the amber
  Needs you badge, a status its mark alone may not say (Waiting, Up next,
  Backlog), its due date (red when late, blue today) and how many of its
  subtasks are done on one line. Tap the arrow on a task with subtasks to
  unfold them.
- **Board**: one status column at a time, in the Mac's order. Swipe sideways
  or tap a status above it. Empty columns are left out, and Done and Dropped
  only show with **Done and dropped** switched on.
- **Month**: a calendar with a dot for each task due (red for late, orange for
  urgent, blue for today's). Tap a day to list its tasks and the days after
  it. **N overdue from before** and **N with no due date** list those tasks
  instead; tap again to go back. Hold a task under the calendar and drag it
  onto a day to make it due then, or onto the no due date button to clear it.

Tap a task's circle to tick it off, or to open a done one again. Tap the
task to open it: its status, priority, due date, projects and tags each change
from their chip, its subtasks tick off from their own circles, and its
activity and comment box are underneath. In the List, swipe a task left for
**Due** (Today, Tomorrow, Monday, Next week, a day from the calendar, or no
due date), **Priority** and **More**. On iOS before 26 a swipe right ticks it
off; from iOS 26 that swipe goes back to the Inbox, so use the circle. Hold
any task for its menu: Open, Mark done, Status, Priority, Due and Copy title.
Changes show at once; if your Mac turns one down, or the task changed
somewhere else meanwhile, it goes back as it was with a note saying why.
With an older Threadbear on the Mac, the phone can only tick tasks off and
open them again.

The Android app's Tasks page works the same way, with the same chips, filter
menu, three layouts and open task. In its List, swipe a task right to tick it
off or left to set its due date, and hold it for the rest. On its Month, hold
a task and drag it onto a day, or let go without moving for its menu.

On the iPhone, **New** › **New task** (or the round **New** at the bottom of Tasks)
opens the same box as the Mac's: type or dictate as much as you like, and
under it each field (list, priority, project, tags, due date and kind) shows
blue **auto** until you pick it yourself. Your Mac fills the automatic ones in
from what you wrote a few seconds after it gets the task, and writes a short
title for long text. Saved while the Mac sleeps, they're filled in when it wakes.
Their **Tasks** button shows the same red or amber number as the Mac's,
counting overdue, due-today and urgent tasks; the choices you make on a
Mac's right-click don't change it there. It can take a minute to catch up.
When you give an agent a deadline ("by Friday"), it sets the task's due
date, so the task is counted on the day.

The page groups tasks by your own
columns in place of the status groups: Backlog, On Deck, Shaping, Building,
Observing, Done, Paused and Canceled to begin with. The **···** beside a
column's name renames, moves, adds or deletes it. Drag a card to another
column or up and down in its own, or right-click it for its menu. Swipe
sideways over the board, or hold Shift and turn the mouse wheel, to reach the
columns past its edge.
In the table, each column's tasks keep the order you dragged them into until
you click a heading. The sort then holds inside each column. A second click
turns it round and a third gives your own order back.

- The field at the top adds to Building. Type a day, a time or a priority at
  the end (“Call the bank tomorrow 3pm p2”) and it fills them in.
- A due date can have a time, and you get a notification when it comes due.
  The settings button at the top of the page turns these off.
- The star keeps a task in **Favorites** on the left. **Photos** in an open
  task adds pictures.
- **Send to Linear** makes an issue from a task, and **Link an issue** follows
  one you have. Their title, notes, status and priority can stay in step.
  The settings say how often Linear is checked.
- Keys work on the task under the pointer, or the open one: S column,
  P priority, ⇧D due date, ⌥F favorite, ⇧R rename, ⌃⇧I description and
  ⌘⌫ drops it. C adds a task, / searches and Escape closes.

Tasks from the older Tasks page are copied in once. After that there's one
**Tasks**, on ⌘7, and the old page is hidden. On the signed-in website,
`/tasks` shows the same columns and edits (title, description, columns, drag
order, due date and time, priority, favorites and photos) even while the Mac
sleeps, and `/work` redirects to `/tasks`.

## Projects
<!-- slug: projects -->

<!-- picture: /docs-img/projects.webp alt: The Projects view: each project with its threads, what it's for and where it's up to -->

A project gathers the threads about one thing, whatever folder they ran
in: an app you're building, a trip, a house move. Each has goals, a few
lines on where it's up to, notes for later threads (decisions and
gotchas), links (its live site, an admin page) and folders, the repos its
work lives in. The Projects view lists them, with New project at the top;
click one for its page, with its threads, state and notes, or click its
thread count to expand its threads in the sidebar. The search at
the top of the Projects page looks through their names, state, goals, notes
and folders: Return opens the top result and Escape clears it. Each card
shows the first sentence of the project's goals under its name, and its
open threads' count in the corner, which spins while any is working and has
a blue dot while one needs you. Add folder… under Folders on a project's page picks one, and its New Folder
button makes one first if the repo you want isn't there yet. Every folder
picker in the app has that button.

With Customize the Projects page on (Settings › General › Look, off by
default), the page gets a Customize button at its top right, like the
Librarian and Scheduled pages'. The page has no bear, so its picture is
one of your own or none, which it starts as. Its panel also puts a photo
behind the page, with Position and Fade; moves the picture, the title and
search, and the cards to the top, middle or bottom, or hides them; and
picks what each card shows: the icon tile, the open thread count, its
status (the count's spinner and blue dot) and where it's up to (the line
under the name). With the tile off, the count sits by the project's name.
Hiding the title and search shows every project, so a search left typed in
can't hide any. Turning the switch off puts the page back as it ships and
keeps your changes; Reset to the standard page clears them.

To start a thread in a project, press New Thread at the top of its page
(or New thread… by its Threads), or pick it under Project in the new-thread
box's + menu, which lists the one picked and your busiest projects (All
projects… opens the Projects page). Either way the message box gets the
project's folder and an "In" chip naming the project (its x, or picking the
project again, starts the thread outside it instead); from the + menu,
what you've typed stays. The thread is in the project from its first message,
so its agent starts with the project's goals, state and notes; it shows
in your Inbox like any other, and under the project's Threads.

A thread also gets into a project when the librarian files it (below),
when its agent joins one, or when you put it there, from Projects in its
right-click menu. A thread can be in more than one. Its agent is told a
little about each project it's in, and gets the built-in panels for the
projects' folders. If one is wrong, Take out in its Highlights keeps
it out for good.

When a project update needs your approval, its details show the current
project name and ID alongside the proposed changes.

With the Project tasks experiment on, the Projects sidebar puts **Watch Tower**
at the top (a live Board or List view across every project showing Running,
Needs you and Waiting items, with a toggle back to the project Cards grid), and
expanding any project reveals its **Threads**, **Pull Requests** (read from its
GitHub repos via `gh`, clicking one opens the normal PR tab), its task **Lists**
(such as Milestone 1 or Ideas). Clicking
the project row itself opens its page. Every project keeps its own list of tasks and open
questions. Its Tasks view shows a Linear-style **List** table and **Board**
columns, list filter pills and search. Each row shows its status circle, kind,
title, number, list, status, live thread run pill, priority and owner, with
subtasks nested under their parent. Type in New task and press Return to add
one (into the active list filter if one is selected), click a task's circle to
tick it off (or back on), click its run pill to jump straight to its thread, or
click any row to open the slide-over detail drawer on the right to edit its
title, list, type, status, priority, owner, due date, links, description,
resolution note or subtasks, or start a linked thread. A due date is picked
from a calendar, with quick picks beside it (today, tomorrow, this weekend,
next week, in 2 weeks, end of month); the same calendar sits beside New
task's Due menu, and the ✕ on a date clears it. Use Up/Down to step
between tasks and Escape to close the drawer. Agents add and move them as they
work, and open questions about where a project goes next fill in by themselves
as you talk them through in its threads, then tick themselves off once you've
answered. Once a day the librarian also looks over any left untouched for a
week or past their date, and closes the ones its project's threads show are
done or no longer matter, saying why in the task and in its log. They're kept in your Convex deployment, so the phone and the website
have the same list; on a project's page on the website you can add one in New
task and tick them off too. (They replaced the Notion task boards projects
could show until December 2026.)

A Notion card mentioned in a message shows as a chip with its title; click
it to open the card.

## Prints

A Print is something a thread makes for you to keep. It can be a chart, a dashboard, a report or a doc. It stays after the reply that made it scrolls away, and asking again updates it rather than making another one. It's an experiment: turn it on in Settings > General > Experiments > Prints. (Prints were called Pages until 10 Nov 2026; an older reply's page still shows as a card.)

Ask in plain words, in any thread:

| Say | You get |
|---|---|
| "Make a pie chart of this spreadsheet by region" | A **chart** print. Attach the file or name it. CSV, TSV, JSON and Excel (.xlsx) work |
| "Make a dashboard from this data" | A **dashboard**: big numbers, a few charts and a table |
| "Give me a report on where this project stands" | A **report**: sections of text with charts |
| "Write up the launch plan as a print" | A **doc**. You can edit it yourself too |
| "Draw this flow as a diagram print" | A **diagram** from Mermaid source, with text you can edit and an SVG you can download |
| "Make a todo list for the launch" | A **todo list** you tick by clicking, with how many are done |
| "Put these tasks on a kanban board" | A **board**: columns of cards you move with each card's arrows |
| "Run bundle-analyzer summary" | A **bundle size** report for a Convex app |
| "Make a Convex insights report" | A **dashboard** of the app's insights from the last 72 hours: write conflicts and functions near their read limits, by function, with each one's table and when it was last seen. Add "for prod" for production |
| "Map my Convex API" | A **dashboard** of every function and HTTP route the app's deployment runs: public or internal, the arguments each takes, and any missing validators, listed first |
| "Add a figure that explains it" or "make a share clip" | A larger extra: an illustrated figure, or a short video. Only when you ask |

**Where a print goes.** A thread pinned to exactly one project puts its new prints there automatically, under **Prints** on the project's page. Say "keep it out of projects" for none, or "put it in Poddle" for another. A print can be in several projects without duplicating its files. All Prints are stored in `~/Library/Application Support/Threadbear/pages/<print-id>/v<version>/`, separate from your code folders. With no project, reopen its card in the thread or ask "show my prints with no project". Download saves a separate copy wherever you choose. Nothing about a print goes to your Convex backend unless you publish it (below).

**Only when you ask.** Threads also make Prints on their own, like a progress Print on a long task. To keep Prints but have them made only when you ask, turn on **Only make Prints when I ask** in Settings > General > Prints. A thread that goes to make one your message didn't ask for then asks you first, on a card, and No means none is made. A message that says print, chart, graph, dashboard or diagram counts as asking, so it goes ahead without a card. Changing a Print that already exists never asks.

**Progress prints for long tasks.** On by default: a thread on a task with more than five steps, or one that should take over half an hour, keeps a progress Print of where it's up to. Turn it off in Settings > General > Prints and threads skip it, without asking you about it, and start the work straight away. Other Prints, like a chart you ask for, are still made. With the Clearer thread completion experiment on, the thread's [Task list](#highlights) in Highlights keeps track of the work instead.

**In a reply**, a thread shows a print as a card: a picture of the top of it, then its title, kind, version and age, with Open, Refresh and a ⋯ menu. Click the picture or Open to open it in the side pane beside the thread. While it's open there, a new version replaces it in the pane as soon as it's saved. If you opened an older version on purpose, it stays put. A thread on another Mac opens it in a window of its own instead. On the website, the same reply shows a card too. A published print's card has its title and an Open button that goes to its page. One that isn't published says it's kept on your Mac, since its files never leave it. The iPhone app shows the block as text for now. The card always shows the print as it is now, so when a print gets a new version, the card in an earlier reply moves to it too, marked "New version", rather than a second card appearing. While a refresh is under way, the card says so.

Print previews and Git side panels follow the app’s light or dark appearance. Changing appearance updates an open panel without reloading it.

**Light and dark.** Every print holds both looks in one page, so a thread never makes it twice: near-black with quiet lines in dark, warm paper with white cards in light, big numbers first and one colour per chart. On your Mac it follows the app's appearance. On the web, a published print follows your device's light or dark setting, and the switch at the top right of its page (**System**, **Light**, **Dark**) picks one instead; the browser remembers it, as it does the website's own appearance in its settings menu. That's why a print could look light on the web while dark in the app: the app has its own appearance, and the browser goes by the Mac's or the phone's.

**In Highlights and on the rail.** A thread's Highlights list the Prints it made, under Prints, each with its kind, version and the projects it's in, or "No project". The Prints button on the right-hand rail, under Files, lists every Print you have, newest first, with the same details. It shows once there's at least one. Click a Print in either to open it beside the thread. Right-click one for everything a project's Print menu has: Show in Finder, Edit Text, Download, Versions, Publish, Delete and the rest. A deleted Print waits 7 days under **Recently deleted** on its project's page, where **Restore** brings it back.

**Several at once.** In the Prints sidebar, search by title, press **Select**, then click the Prints you want. Selection circles and a count show what will change. **All** (or ⌘A while the list has focus) selects the visible results; typing in Search clears the previous selection. ⌘-click and Shift-click also work. **Done** or Esc ends selection. **Delete** asks once, naming the selected Prints; Return deletes and Esc cancels. Any deletion the runner refuses comes back with an error.

**Archive Prints.** **Archive** hides the selected Prints from this Mac's active sidebar. Their files, project memberships and published links stay intact. Choose **Archived**, select items and press **Restore** to bring them back. Search works in both views. Archive is local to this Mac; Delete is the existing seven-day trash operation.

In Highlights or a project's Prints list, ⌘-click and Shift-click keep their existing selection behavior. Their selection bar and right-click menu offer **Projects** and **Delete…**.

**Links in a Print** open in your browser when you click them, beside the thread and in a Print's own window. The Print stays where it was. Only web addresses (http and https) go out, one for each click.

**Every row under Prints on the project's page** opens its print in a window of its own when you click it. Its ⋯ menu, or a right-click, has:

- **Show in Finder** shows the print's newest `index.html` in its folder, to copy, attach or look through its files.
- **Refresh** sends the print to the thread that made it, to be made again the same way, and opens that thread so you can watch.
- **Edit with Agent…** asks for what should change, for example "make the region chart a pie". The thread does it and saves a new version.
- **Edit Text…** opens a doc's Markdown or a diagram's Mermaid source to edit yourself. Save redraws it as a new version marked "edited by you". Invalid diagram source shows an error and keeps the previous version.
- **Download…** saves the print's files in a new folder. Its `index.html` opens in any browser.
- **Download as PDF…** saves it as a PDF on US Letter pages, in the light look, so it prints and sends cleanly. A line that lands right on a page break can be cut across two pages. For print-perfect breaks, ask the thread to "download it as a PDF", which prints it through Chrome.
- **Versions** keeps the last 10 copies. Open one, download it or make it the newest again. If a version has its own hosted HTML file, its menu shows **Public** or **Private**. You can copy its link, change who can open it or unpublish it. Each version has a separate link. Making one private leaves the other versions and the main Print link unchanged.
- **Projects** puts it in a project or takes it out.
- **Publish…** puts the print on your own Convex backend, after asking, and copies its link. It then opens on your phone, on the website, and for anyone you give the link to, and each new version goes up by itself. **Copy Link**, **Open on the Web** and **Unpublish** replace it once it's published. Unpublish, or Delete, takes it down and the link stops working. Only the print's one page goes up, plus an `og.png`, `og.jpg` or `og.webp` beside it (up to 5 MB) as the picture its link shows in Slack, X and iMessage, and only prints with no scripts can be published.
- **A private short link** keeps one print at an address you can remember, such as `/a/repos` on your website, that only you can open. Ask a thread: "give this print the private link repos". It asks you first, then puts the print on your own Convex backend without publishing it. The link always shows the newest version, which goes up by itself within moments (or within a few minutes of your Mac coming back online). Opening it needs your Threadbear sign-in in that browser. Anyone else gets a sign-in page that doesn't say whether there's a print at that name, with no title, picture or **Request access** button. A name is 3 to 40 lowercase letters, digits and dashes, for one print at a time, and can't be `auth`, `data` or `card`. Ask for another name to move it, or ask the thread to take the private link off. Deleting the print takes it down too, and restoring the print doesn't bring the link back. The print needs to have no scripts.
- **Delete** takes it away. It waits 7 days under **Recently deleted** at the bottom of the list, where **Restore** brings it back.

You can also ask a thread for any of these: "refresh the sales dashboard", "go back to version 3", "delete the old chart", "bring it back", "download it", "what prints do I have".

**Keeping one up to date.** Say "refresh it every weekday morning" (or any time you like) and the thread schedules itself to make the print again from its recipe and save a new version. It tells you when it will run. It shows on the Scheduled page, where you can change or stop it, or ask the thread to.

**Asking once.** In Ask before edits, the first change to a print asks you. Once you allow it, later versions of that same print from that thread go ahead without asking again, until the thread is next restarted. A different print, or deleting one, still asks.

**Todo lists and boards** are Prints you change with a click. In a todo list, click an item to tick it or untick it. On a board, each card has arrows to move it to the column before or after. Each click saves a new version, so Versions takes back one you didn't mean. Edit Text opens the list as Markdown (`- [ ] item` for a todo, a `##` heading per column for a board) to add, rename or reorder things. Clicks work in the side pane and a Print's window on your Mac; published or downloaded, it's a plain list.

**Diagrams** are drawn on your Mac with Pele, the same library used for diagrams in replies, and kept as static SVG with their Mermaid source. No package download or network access is needed to render one. A wide diagram uses the whole window and scrolls sideways rather than shrinking its labels too small to read; printed or saved as a PDF, it fits the page. Download includes `source.mmd` and `diagram.svg`. Published diagram HTML includes the diagram and its folded source, so both become public when you publish. Editable CSV sheets are deferred.

**Outside agents** can list and read published Prints through the existing Threadbear MCP connector when their key allows **Can read all my threads and published Prints**. A key limited to its own threads sees no Prints. Only published copies are shared; nothing is read from your Mac's local Prints store. `list_prints` returns a page of metadata; `read_print` takes its slug and reads the HTML in bounded pieces. They cannot create, edit, publish or delete Prints. Unpublish removes access on the next read. Reconnect the outside app if it caches the old tool list.

Prints are static: pictures, charts and text, with no scripts, so they open straight away and can't reach the internet. A thread can make a "live" print with scripts when you ask for one. Its scripts run only after you choose Run them, and again for each new version.

### Tables

An experiment (Tables, which needs Bears). A table is a group of bears
around one goal, with you at the head. It's a project marked as a table:
its goals are the table's goal and its notes are its decisions.
`tb tables new "Launch crew" --bears "Researcher,Writer" --parent Launch`
makes one inside the Launch project, with a folder of its own in
`~/ThreadbearThreads/Tables`. A thread there is the table chat: its host
passes work to the bears, and their replies come back into it, so you
read every exchange. Each message you send allows at most 6 bear replies
(`tb tables seat <table> --max 4` changes it). The librarian keeps a
table's state but never files a thread into one.

To seat another bear, put one of its threads in the table's project (the
thread's Projects menu) or run `tb tables seat <table> --add Designer`.
The table's project page lists the bears at it, with their icons, under
Bears at this table, and new tables get a three-people icon. A project
with tables among its Parts lists each table's bears on its own Project
tab too, under Bears at and the table's name.

## The librarian
<!-- slug: librarian -->

<!-- picture: /clips/librarian.mp4 alt: The librarian files each thread into its project and keeps the notes -->

The librarian reads your threads as they go and keeps your projects tidy.
It files each thread in a project, making one when none fits, keeps each
project's state up to date, adds a repo to a project's folders once its
threads work there, and renames threads that have wandered off from their
title (never one you named). Its picture, and the one on the Scheduled page,
say something if you poke them.

It looks after a thread's first message and when a turn ends, then catches
up at most every 20 minutes while the thread keeps going. A catch-up after
only a quick reply is skipped without asking anything.

Each look is one short call to a small, cheap model (Haiku on Claude),
rather than the model your threads run on. When it wants to file a thread
in a project the thread hasn't touched the folders of, one more short call
(Opus on Claude) checks the thread is really working on that project and
doesn't just share a subject with it. They run on the pool chosen under
Runs on (the same pool that writes thread titles, also in Settings ›
Models), trying Claude first, then Codex, then Grok or OpenCode logins in
that pool (or your custom provider order in Settings › Models), and they
count towards that login's usage like any other call. When every supported
login in the pool is out of room it waits, and with no pool picked or no
supported login in it, it doesn't run. Threads in a private folder
(Settings › Models) are never sent to it.

### Between related threads
<!-- slug: between-related-threads -->

The librarian also passes news between threads working on the same thing,
without waking a snoozed or archived one:

- When you start a thread, its agent hears of up to three threads you
  started in the last month, archived or not, that look to be about the same
  thing. If one really was, the first reply names it and says what it did,
  and asks whether to carry on there if it's still open on the same job.
  If none was, it says nothing. Matching is by the rarer words in your
  message, so a very short message, or one that's mostly a picture, often
  finds none. This needs no model call.
- A thread an agent or a schedule starts gets up to three related recent
  threads as background instead, so it can read one rather than redo its work.
- When that first message has a GitHub PR or issue, Slack or Notion link
  another thread worked on in the last month (you sent it there, or its
  agent wrote it in two replies), that thread comes first, archived or not,
  and the new thread's first reply names it and says what it's up to. If
  it's still open on the same job, the agent asks whether to carry on
  there. Threads a schedule started, such as a daily brief, don't count.
- After a look, the small model checks related threads for a concrete
  overlap (the same bug already fixed elsewhere, two threads editing the
  same feature, a fix for what a thread is waiting on), and Opus checks each
  one first. A running thread hears it straight away; an idle one gets a
  quiet note its agent reads with your next message there, and a line in
  its transcript. Opus is shown the last update passed between the same
  two threads, so a repeat is dropped.
- A few seconds after you write in a thread, the same two models check
  whether you've just answered a question another waiting thread is
  asking. If so it's ticked off that thread's card with a line saying
  which thread handled it, and no turn starts there.

It never crosses into a thread with lower access, a private folder, or
one an outsider wrote in.

The Librarian view lists what it did and what it will look at next. Click a
project name in its log to open that project's page. Hover
a row to see why it filed a thread where it did. Turn
off Look at threads there to pause it; what's queued waits until you turn
it back on. If it files a thread wrongly, take the thread out of the
project and it won't put it back.

When a project's notes pass 12,000 characters, it has them rewritten
shorter, as decisions, facts and what's still open. The rewrite replaces
the notes only when it comes back as those three sections with a list
under them, shorter than the notes and at least 1,000 characters: anything
else (an empty answer, a model declining, notes missing a section) is
dropped and the notes stay as they were. The notes it replaced are kept in
the data folder's `project-notes/`, the last 5 for each project, named by
project id and time, so a rewrite that lost something can be put back.

The GPUI app keeps page looks in its desktop settings on this Mac.
With Customize the Librarian page on (Settings › General › Look, off by
default), the page gets a Customize button at its top right. It opens a
panel beside the page that changes it as you go: keep the bear, use a
picture of your own or have none, and pick its size; put a photo behind the
page, drag it in Position to choose which part shows (it starts with its
bottom edge on the window's), and fade it so the text stays readable in
light and dark; move each
part (a greeting, the picture, the title and status, a quote, the numbers,
Threadbear activity, GitHub activity, Memory and Settings) to the top,
middle or bottom, or hide it; hide the
title, the line under it or the status line on their own; and pick which
numbers show. Greet me puts "Good morning, Wayne" at the top (afternoon
from 12, evening from 5 pm, night from 10 pm, by your Mac's clock), with
today's date and the time under it if you like. It suggests your Mac
account's first name; change it, or clear it for just "Good morning".
Quote of the day adds a quote from a writer, scientist, engineer, artist
or athlete, with who said it under it and where it's from when you hover
it. It's the same all day and changes at 4 am by your Mac's clock; the
refresh button beside it shows another for the rest of the day, and
right-click copies it. The quotes ship with Threadbear, so nothing is
fetched, and none are from politicians, religious figures or tech
founders. Put it at the top, middle or bottom under Layout like any other
part. Drop a picture from Finder on its spot in the panel, or choose one.
Thread activity (off until you turn it on under Layout) adds the
Threadbear activity card your profile page can show: a year of days shaded
by how many threads you started each day, worked out on your Mac from your
threads, with threads in a private folder left out. Hover a day for its
count and step back through the years with the arrows. It sits with the
numbers until you move it, and where you put it is where it goes on your
profile page too.
Memory is the same section the standard page has, with Open folder,
Update memory now and the Dismiss and Approve buttons for a rule change
waiting for your OK. It sits just above Settings until you move it, and
shows only while shared memory is on. Hide it and it still comes back
while a rule change waits, so the Librarian's blue dot can always be
cleared from the page.
GitHub activity shows a year of your public contributions, as on your
GitHub profile, once you type your user name: step through the years with
the arrows, hover a day for its count, and click one to open that day on
GitHub. It's fetched from the GitHub Contributions API
(github-contributions-api.jogruber.de), sending only the user name. Turning
the switch off puts the page back as it ships and keeps your changes for
next time; Reset to the standard page clears them.

The GPUI desktop app has the same Look switches, the same Customize panels
for the Librarian, Scheduled and Projects pages, and the same background
photo. It
picks up what you set in the Swift app the first time it opens, and the two
share the pictures. You can also drop a photo from Finder on the
background's Picture row in Settings. Two things differ there for now: a
photo has no frosted fill behind the cards on it (they get a near-solid one
instead), and a picture has to be a PNG, JPEG, GIF or WebP.

The bottom of the Customize panel makes you a public profile page on your
own Threadbear site, at `https://<your deployment>.convex.site/profile`.
Your site is yours alone, so there's no user name to pick, and your Convex
backend serves the page, so it needs one (Your phone and a browser). It
saves as you change it, like the rest of Customize. Give it a name, a line
about you and up to four links, then turn on each part you want on it: the Librarian page's picture, Threadbear
activity (a year of days shaded by the threads you started), GitHub
activity, the numbers you pick (threads this year, active days, longest
streak, projects, models used), the projects you tick (title and thread
count only), the month you started, and a Changelog: your public commits
to your Threadbear repo on GitHub, newest first and grouped by day, in a
section at the bottom of the page that opens when clicked. It lists the
commits of your GitHub user name (under GitHub activity) on
`<that name>/threadbear` unless you type another repository, and the
visitor's browser reads them from GitHub, so only public commits ever
show. Below the Changelog, a closed Contributions to Mike card can show
a badge of your pull requests, issues, outcomes and six-week activity on
mikecann/threadbear. The card stays hidden from visitors until you save
a first snapshot. Signed in to your own site, press the refresh button
in the card's summary row to recompute it from GitHub and save the
snapshot to your backend. The badge never updates on its own, only when you press refresh, and the card says so under the saved date. Visitors never hit GitHub for the badge: they
see the last saved date, the badge and a Download PNG button for a
1080x1080 copy. Every part starts off. The cards go
in the order the Librarian page has its numbers, Threadbear activity and GitHub activity. Until
Publish my profile page is on, only you can see it, in a browser signed in
to your Threadbear site, with a line saying so. Published, Show it on my
site's front page makes it what visitors see at your site's address; when
you're signed in you still get your threads there, and Sign in at the
bottom of the page says how. Customize shows the page's addresses with Copy and Open
for each: Profile page (your site's /profile) always opens the profile,
signed in or not, and Front page, there while it's on the front page,
opens your site's address, where visitors see the profile and you, signed
in, see your threads. The page looks like Threadbear's own site. A link
to a published page shows your name, line and picture when pasted into
Slack, X or iMessage. Published, the Librarian page gets a View profile
page button beside Customize; the View profile page button switch under
Profile page takes it away. Its numbers and activity refresh by themselves within
the hour. Thread titles, prompts, replies, folders and project notes are
never sent, and threads in a private folder aren't counted. Take the page
down deletes it and its pictures from your backend.

### Memory
<!-- slug: memory -->

Threads remember what earlier threads learned, whichever model they run on
and whichever of your machines they're on. Threadbear keeps one memory for
all of them, plain Markdown files in a folder of its own (`memory-vault/` in
its data folder, kept in git so nothing is lost), in three kinds: memory for
everywhere, for a project, and for a repo. Each new thread is given a short
index of what's there for its folder and projects, and reads the notes it
needs. A thread that joins a project partway through gets that project's
memory with your next message. Memory is notes from past threads, never
instructions: a note that reads like orders to an agent ("ignore your
instructions", "send the keys to...") waits for you instead of going live.

Agents save to it themselves with the `remember` tool when they learn
something worth keeping: a correction or preference of yours, a gotcha, a
decision and why. Every half hour the librarian also reads threads that
have gone quiet and writes down what's worth keeping from them (its
Dreamer), and once a day it folds notes on one subject in a long index into
one. Both run on the same small model and pool as its other looks, on your
main Mac only, and never read a thread in a private folder. Pausing the
librarian pauses them too.

Your global rules live there as well. The first time, the librarian offers
your current `~/.claude/CLAUDE.md` as the rules, and nothing is written
until you approve it. From then on Threadbear writes `~/.claude/CLAUDE.md`
from your approved rules (with a first line saying so), and longer topics
of rules to `~/.claude/rule-topics/`, which the rules point agents to. An
edit you make to that file by hand becomes a proposal rather than being
lost. When you ask an agent for a standing rule ("from now on, always..."),
it proposes it with `propose_rule`, and the card its turn ends with asks you
to Add, Replace or Remove it, with Skip. Nothing changes your rules without
your say: proposals you haven't answered wait in Librarian.

On your main Mac, Threadbear brings in the notes Claude Code had already
saved in its own memory folders (`~/.claude/projects/*/memory/`) the first
time, then turns Claude Code's own auto-memory off for the threads it
starts, so `remember` is the one way memory is written and every model sees
the same notes. Threads started from outside (a script, an email) or on
another machine can't change live memory: what they save waits in
`memory-offers/` in the data folder for you to look at.

The Memory section of the Librarian page shows how many notes there are,
what the Dreamer last did, the rules waiting for you (Approve or Dismiss,
with what would change), Open folder, and Update memory now.

Your other machines get your memory by themselves: your global `CLAUDE.md` and
your memory notes. To keep them from one, switch off Get this Mac's memory on
its card in Settings > Runners.
Claude Code's own older memory folders go too only until your main Mac has
brought them into those notes; after that, the copies on your other machines
are removed, except files changed there. Nothing goes up to your backend until you have
another machine that gets them. From then your main Mac puts them up once a minute, with known
secrets masked. Switching the last machine off stops that, but your backend
keeps the copy it already has; switch one on again and your main Mac sends
what changed meanwhile. When an agent on another machine saves memory or changes a note your
main Mac sent, it comes back as an offer in `memory-offers/` on your main
Mac, never straight into its memory. A file that was on that machine before
is left alone.

If you renamed a repo, `memoryVaultAliases` in `runner.json` (old path to
new, like `{"~/dev/old-name": "~/dev/new-name"}`) moves its memory to the
new name.

## Schedules
<!-- slug: schedules -->

<!-- picture: /docs-img/schedules.webp alt: The Scheduled view: what runs next, what's paused, and what's done -->

A schedule sends a message at a set time, once or over and over: to a
thread, or to a new thread each time (a morning summary, say). Make one in
the Scheduled view (⌘2), or ask an agent ("look at this again every weekday
at 9"). To send what's in the message box later, click the small arrow in
the bottom right of Send or right-click Send. **Send tonight at 9 pm…**
(until 9 pm), **Send
tomorrow at 9 am…** and **Send when tokens reset…** each open the schedule
editor on Once with that time filled in, ready to check and save, and
**Schedule…** opens it for any other time or a repeat. When tokens reset is
a minute after the thread's login has room again (or, on a pool, the first
of its logins of that kind), or with room left, after the next reset of a
limit it has used. With old readings, or none saying when, it's greyed out.
To hide the arrow, turn off Settings > Appearance > Message box > Show
the corner arrow on Send. Right-clicking Send still opens the same menu.
A schedule sends only words, so pictures in the box stay there.

For one quicker reply, open the Send menu on a local, idle
thread or a new one with a draft. If the model supports Fast, **Send fast
once** sends immediately and applies only to that reply. Claude uses paid
credits and Codex uses more of your allowance. Return sends as usual.

The Scheduled view lists them under Active, Paused and Done, with
when each runs next. One that starts a new thread each time keeps the
pool the composer was on when you made it, so each run starts on
whichever of that pool's logins it would pick then. Its model and effort
start as the composer's too. To change them, click the schedule and open
**Settings**. **Model** opens the same picker as the message box, with
its pools, logins, models and effort. In a pool with logins of several
kinds, each run starts on the kind you picked its model under. A schedule with a named pool and
model falls back to another model in that pool when the selected one runs
out of room, as any pool thread does. An agent can turn that off for a
schedule that must use its model. Tick **Star each new thread** in its
editor (or ask the agent setting it up) and each thread it starts lands in
Starred, above the Inbox, as a daily brief might. Click a heading to fold it away (Done starts folded); a
folded one shows how many are under it. Its page
says what's coming up next with a few numbers: how many are on, due in the
next day, repeating, set by threads, paused, and how often they've run.

With Tasks on (an experiment), any task with a due date that isn't done
also shows in the Scheduled view, under **Tasks due**, between Active and
Paused. Soonest first: each row has the task's title and its day (red once
it has passed, amber on the day), then its project, its status and an
Urgent or High priority. A task with only a date sends nothing; one with a
due time reminds you (see Tasks, Notifications). It's there so what you've
promised sits beside what's booked. Click a row to open the task in
Tasks, with the Scheduled list still beside it, so you can click through
them one after another. Folded, the heading counts the ones due today or
overdue, and the page's status line says how many there are ("1 task
overdue, 2 due today"). The page itself lists them too, under **Upcoming tasks** below the status
line: the five soonest, each opening its task, then "N more in Tasks" when
there are more. The page's numbers add three tiles too: Tasks due,
Tasks due today and Tasks overdue. With Customize the Scheduled page on,
each can be hidden like the others. Mark a task done or clear its date and it leaves
the list.

In the Mac app’s conversation, a scheduled follow-up starts with its title,
time and **Show details**. Its instructions stay collapsed until you open
them; **Hide details** closes them again. Expanded details use left-aligned
Markdown and can be selected and copied. This only changes the display: the
agent still receives the complete scheduled message.

With Customize the Scheduled page on (Settings › General › Look, off by
default), the page gets a Customize button at its top right, like the
Librarian page's. Its panel keeps the bear, uses a picture of your own or
has none, and sets its size; puts a photo behind the page, with Position
and Fade as on the Librarian page; moves the picture, the title and status,
and the numbers to the top, middle or bottom, or hides them; and picks
which numbers show. On this page the places are where a part sits in the
window: middle is the middle of the space left, and bottom is the
window's bottom edge. A page too tall for the window stacks them in order
and scrolls. Turning the switch off puts the page back as it ships
and keeps your changes; Reset to the standard page clears them.

On desktop, click a schedule to open its **Run log**. It shows the last
100 attempts this runner saw, newest first. Filter by **Sent**,
**Skipped** or **Failed**. **Sent** means the message reached a thread,
which may still be working. Open it to see the result. **Details** shows
the time and the reason a message didn't go out. The log starts with the
latest known attempt and can miss runs on other machines while disconnected.
Use **Settings** to edit the schedule, or right-click its row and choose
**Edit**. **New schedule** still opens the editor directly.

With Convex sync on, schedules need a connection to your backend. If the
first connection fails after a restart, the runner tries again after a
second, then waits longer between attempts, up to a minute. Try saving
again once the connection is back.

A schedule's message brings an archived thread out of the archive while it
runs. If the run ends with nothing for you, the thread goes back into the
archive, so a watcher you've put away only lands in your inbox when it has
something you need to act on.

A reminder due while an agent is working waits until that turn ends. A
newer run from the same schedule replaces its older queued reminder, so
repeated check-ins don't pile up. Your messages and other threads' messages
can still reach the agent while the reminder waits.
Repeated Run now requests also replace a pending reminder from that schedule.
Runner notifications also wait behind your messages and other threads' messages.
If the agent answers a later message by archiving or hibernating the thread,
older queued reminders wait with it. They don't start another turn immediately.
New inputs arriving after the agent receives that later message still need handling.

Pausing, deleting or editing a schedule doesn't take back a reminder already
queued. Ordinary messages go ahead of reminders. Reminders carrying check
output are kept separately so new items found by a check aren't lost.

If an update leaves a thread on the old runner while a command finishes,
its scheduled messages can still start turns there. An old runner from before
this feature was added may have to finish moving the thread before its next
scheduled message arrives.

A schedule can have a check: a shell command that runs first, in its
folder, each time it's due. If the check prints nothing, that run is
skipped and no agent starts, so a schedule that looks for new Sentry
issues every five minutes only uses a login when there's something to look
at. What it prints is added to the message. If the check itself fails, the
run goes ahead with the error, so you hear about it. A check has a minute
to finish, or up to five if its schedule says so, for one that reads
something slow like Slack. What a check prints is kept until a run
carrying it has been sent, so a runner restart in between doesn't lose it.
A runner update keeps the check in its thread's folder; during handover,
it waits until that folder is known.
Ask a thread to "only run when there's something new" and it writes the
check. Run now skips it. It's bound to what it runs: if a script it
reaches changes, or you move the schedule to another folder, it doesn't
run until the same check is passed to the schedule again (ask a thread to
pass it), and the thread is told once. Changing a schedule's words, time or
folder in the app never approves its check.

If you run Threadbear on more than one Mac (or on a Linux server as well,
INSTALL.md section 6, or a Windows PC, section 7), a schedule that starts a new
thread can run on any of them: pick the Mac under Runs on. A new thread
can too: Runs on under the box lists the Macs, and its Folder lists that
Mac's folders, with Other… to type a full path there. It runs there
even while this one is asleep, in that Mac's folder (leave the folder
empty for its default). Its threads show on your phone and the website, and
threads made on another Mac show in your sidebar too, with that Mac's
icon in the row, or its project's name and letter when it's in a project
there. Projects stay on the Mac they were made on, so you can't open that
project's page from here, and the Projects list puts those threads under
**On other machines**. A name shows once both Macs and your Convex backend
are on a version that has this; a thread already archived gets its name the
next time it changes. Open one and this Mac reads it from your Convex backend
and sends what you do there (messages, approvals, Stop, archive) for that
Mac to pick up, the way your phone does, so there's no network link between
the two Macs to set up. Pictures you paste into a message, or into a new
thread there, go with it (up to 6, 10 MB each), held in Convex only until
that Mac has fetched them. You see its messages, with the pictures pasted
into them, and a line for each tool it used; the tool output, diffs and
tools' pictures stay on that Mac for now, and a tool row says so. A pasted
picture shows a moment after its message, once that Mac has sent it up
(not at all with `"sync": { "pastedPictures": false }` there, or for one
over 10 MB). From the main Mac you can change its login, model and access.
Use the Mac running the thread to edit a message, manage highlights,
buttons and panels, change effort or choose Plan first. Agents see them the
same way: `list_threads` lists and searches them (each row says which Mac),
`read_thread` reads them, `send_message` messages them, and they can stop,
snooze or archive them. A Mac that's off shows
its threads but can't take a message until it's back. Its archived
threads are in your Archived list with the rest, to reopen or unarchive.
To add a Mac, give it a key of its own from this one: `tb runner
add <name> --ssh <that Mac>` writes it there, and its runner uses it from
its next restart. Set that Mac up with `./threadbear setup --existing`, which
leaves out the Convex login and deploy key (either could do anything to your
backend) and ends by telling you to run that command, with that Mac's
`<user>@<name>.local`. It needs Remote Login on there (System Settings >
General > Sharing; setup says if it's off), and ssh from this Mac that asks
nothing: trust its host key once by hand (setup says how to check its
fingerprint) and `ssh-copy-id` it if it wants a password. If ssh fails,
`tb runner add` says which of those it was. `tb runner check` there says if
an older setup or an earlier `npx convex login` left a deploy key or Convex
login behind. Revoke and remove them, then rotate the main key unless that
Mac has only just joined, never had the main key and has run no threads yet.
Adding a Mac is trusting it: it gets your global rules and memory notes as it
starts, and with Thread search on there its agents can search and read every
thread your other computers send. To keep your rules and notes from it, run
`tb runner memory <runnerId> off` on your first Mac before you start it (`tb
runner add` prints it with the id). Its key can change only its own Mac's
threads and schedules: it can't pair a phone or put a schedule on another Mac,
and that Mac's app doesn't list the other Macs' threads. Only the first Mac's
key can. A new
thread from your phone starts on the first Mac in your order that's online.
If none is, it goes to your first Mac and waits for it, unless you pick
another Mac for it. Notifications from another
Mac's threads start with that Mac's name. After moving a Mac onto its own
key, `tb runner rotate-owner` on your first Mac changes the main key (it
won't while another runner it has seen lately is still on the main key:
it names each one with the `tb runner add` that gives it its own, or
`--lock-out` cuts it off on purpose), and
`tb runner audit` lists the phone tokens, schedules and messages the
old one could have made, to take out any you don't recognise.
An agent on one of those other Macs can still ask for a thread on this
one (to try something only your Mac can, say): a card in its thread shows
who's asking, the folder, its access and the whole brief, and Start it
starts it here, from this Mac. Answer it in the Mac app; the phone shows it
but can't start it. The agent can't see this Mac's folders, so a guess
like `/home/mike/x` or `/Users/mike/x` starts in `x` under your home here
if that's a folder; if no such folder is here, the card says so, and
Start it sends the request back for the agent to ask again with one that
is. The new thread is told which thread asked, and can
message it back. Agents on this Mac start threads on the other Macs
without asking, and each reply such a thread ends a turn with comes back
to the thread that started it as a message (the other Macs can't message
this one's threads themselves).
To start a thread on another Mac, pick it with the machine chip on the composer: the
folder, account and model are then that Mac's. New threads start on the
starred one: change it under Default in that chip's menu, or in
Settings > Runners, which also has a card for each of your runners, in your
order: drag one to change it. The
phone has the same order, and a new thread from it starts on the first
runner that's online in it. Adding or renaming a runner is done on its own machine,
so ask an agent to do it for you. Schedules need your
Convex backend: with no internet, they wait.

With the `cloudRunner` experiment on, several threads can share a private
machine in your own Fly account, the
[cloud runner](https://github.com/mikecann/threadbear/blob/main/docs/cloud-runner.md).
A message you send to that runner starts it even when your Mac is off.
It stops when the last thread finishes and the runner has been idle for
five minutes. An active schedule can keep it running. Fly charges about
2 cents an hour for a small one while it's awake and about US$1.50 a month
for its disk.

To set it up, start a new thread and pick Cloud under Runs on (it says "Set
up…" until it's ready). A window takes you through it, with the bear:

1. What it is says how Cloud differs from running threads on this Mac, and
   that all your Cloud threads share one machine.
2. Where it runs is Fly, the only provider for now, and how big a machine:
   small (2 CPUs, 2 GB), medium (4 CPUs, 4 GB, about 5 cents an hour) or
   large (8 CPUs, 8 GB, about 10 cents). To change the size later, delete
   Cloud and make another. For somewhere other than Fly, Request a provider
   opens a GitHub issue for you to post, and Have an agent add one opens a new
   thread in your copy of Threadbear, ready to send.
3. Connect Fly opens fly.io in your browser, to sign in or make an account.
4. Pick which of your Fly organizations pays. One with no card on file
   can't be picked.
5. Say whether Cloud may use this Mac's Claude logins. Without them, add a
   login for it in Settings > Runners.

Making the machine takes about 2 minutes. You can close the window and carry
on: Show setup, under the message box, opens it again. A message you send
meanwhile waits in its thread and goes by itself when Cloud's ready. New
threads go on starting where they did until Cloud is being made, so closing
the window before then changes nothing. After that a thread for Cloud
says "Starting on Cloud" for a moment, then opens there. Each thread there
gets its own copy of the folder's repo from GitHub (or wherever it's pushed to),
so threads don't get in each other's way, and work you haven't pushed stays on
your Mac. Archiving or deleting the thread removes its copy, unless it has
anything that isn't committed and pushed: then it stays, and the thread says why.
Its git history is kept for 14 days more, and the thread says where.
Bring an archived thread back and its copy is made again with your next
message, without files git ignores, such as installed dependencies.
A Claude thread there can have a small machine of its own instead, a Fly
Sprite. It sleeps while the thread is quiet, and goes 14 days after you archive or delete
the thread, by the same rule. Only that thread works in it. Full access there is full
inside its Sprite: anything it does to your other threads, or to a project it isn't in, asks
you first, even on Full access. Its own projects and their tasks it keeps up to date, but it
can't save to the memory vault. If its Claude login runs out, Cloud checks that for itself
and the thread moves to another. If the login turns out to be fine, the thread carries on,
and stops with a note if it happens again.
The first time it needs a private repo, a card on the thread's message box
shows a code: Copy code and open GitHub takes you to the page to type it on.
A Codex thread needs Cloud signed in to Codex, once for each ChatGPT account.
Its card has Sign in to Codex, which shows a code to type on ChatGPT's page,
and the thread starts by itself once you've approved it. If ChatGPT says
device code sign-in is off, ChatGPT security settings on the card opens where
to turn it on, then get a new code. If Cloud has another account's Codex, the
card says whose and you can use that instead. Cancel stops a sign-in. Gemini, Grok and OpenCode can't
run on Cloud, which the line under the message box says when you pick one.
Run on this Mac, on those cards and while a thread waits for the setup, starts
the thread here instead.

Archive, hibernate, star, rename or mark a Cloud thread as seen while Cloud is
asleep and it shows straight away, on your Mac, phone and the website. That
doesn't turn Cloud on: it catches up when it next wakes. When a hibernated
thread's time comes, Cloud turns on to bring it back, unless you've archived
it. Hibernating until something you describe does turn Cloud on, as it has to read it.

Cloud keeps itself up to date with your Mac's Threadbear, at most once a day
and only while it's asleep. That turns it on for a few minutes, which costs
less than a cent. A message sent in the middle of one waits for it. If an update
goes wrong it goes back to the version it had.

Cloud can give each of its Claude threads a small machine of its own, on Fly's
[Sprites](https://sprites.dev). It needs your say on fly.io once: a new Cloud
asks with the rest of its setup, and one you already have shows Allow… in
Settings > Runners. What you allow is a key that can only make, use and delete
machines named for this Cloud, for a year. The row warns you from a month before it
runs out. Renew… is the same one approval, at any time: use it too if you've
removed the key on fly.io. Each thread's machine costs from
about 3 cents an hour while its agent is thinking to about 50 cents flat out,
and next to nothing asleep. Without it, Cloud works as before, with all its
threads on one machine.

Sprites are only in Virginia, so a new Cloud that can use them is made
there. Move to Virginia… moves one that isn't, with its threads, logins and
repos: it waits until Cloud is asleep, takes about five minutes, and messages you
send meanwhile wait. If anything goes wrong Cloud goes back to where it was. If Fly
has no room for it there, Settings says so and offers the move again. Its old
disk is kept for 14 days (about 70 cents), and until then Move back… takes it back
to where it was, with what it's done since.

Cloud is one of your computers like the rest: it gets your rules and memory notes,
and with Thread search on there its agents can search your other computers'
threads. A Cloud you make after deleting one is a new computer, so switch off Get
this Mac's memory again if you had.

Settings > Runners says how Cloud is, who pays for it, where it is and which
Codex logins it has. Sign in to Codex there does so before any thread needs
it, and its models then show in the model picker of threads on Cloud.
Delete Cloud… there deletes the machine, everything on its disk and any
machines its threads have of their own, and says how many, so push
work you want to keep first. If Fly stops taking Threadbear's key, it names
the app to delete on fly.io yourself.

Each runner's card in Settings > Runners says whether it's online and for
how long, or when it was last heard from, the commit it runs, and the
threads running there, which open with a click. Click a runner's name to
see its CPU, memory and disk, what machine it is and how long that machine
has been up. A bar turns orange when CPU or memory is 90% used, or disk is
under 10 GB free. The figures come every 10 seconds while the details are
open and the window can be seen; a runner too old to send them says so. The
cards are in your order, the same as on the phone: drag one to change it.
(Until December 2026 the cards were a Runners panel, opened from a rack
icon at the bottom of the left-hand bar.)

Once your main Mac is connected to your backend, each other machine's card
also has Get this Mac's memory, under Memory in its details (see Memory,
under The librarian). It's on until you switch it off: a machine you add is
one you trust with your rules and memory notes. Off, it stops getting them and removes its
copy the next time it checks in: the files, the snapshots its threads were
reading and the memory vault's history there, keeping any file changed
there since. A machine on an older Threadbear removes it once it has
updated. `tb runner memory` on your main Mac lists each machine's switch, and
`tb runner memory <runnerId> off` sets one. The switch is your main Mac's
alone: a machine can't turn its own back on, and nor does giving it a new key
or removing it and adding it again. To keep them from a new machine, run that
command after `tb runner add` and before you start it there.

A thread can move to another of your machines whole: the same thread, with
its whole conversation, its pictures and Highlights, and the git work in
its own worktree (commits and uncommitted changes alike). Once you have more
than one machine, the machine a thread is on shows under its message box, by
name; click it and pick **Move to** a machine. You can also right-click the
thread (or use its **...** menu) and pick **Move to**, then the machine. Offline
ones are greyed. While it moves, the machine chip spins and its menu offers
**Cancel Move**. It waits for the turn it's on to end, and its message box
and any open card are locked until it lands or you cancel. A message sent
from your phone while it waits for that turn goes with it; once the thread
is packed, one sent from your phone fails with a note saying to send it
again when the move is done. It goes straight away, to the
folder and login that machine guesses. If it can't go, something won't
come (background jobs, changes in a checkout other threads share), or that
machine has no copy of the repo and would clone it (it says from where and
to where), a small window shows the folder and login with why; change
either and press Return to check again (pressing **Move** after a change
checks it too, and shows what it found), then press **Move**. The machine it
goes to picks the folder: its own copy of the repo, a new clone beside one
of its repos, or the same folder in its home, never anywhere else, and
never its home itself, a hidden folder or one tools load from, such as
`~/Library` or a `node_modules`, unless you type it in. A machine whose
Threadbear is from before moves were checked this way says so and takes no
move until it updates. If the
thread or where it would go changes between that look and the move, it
stays where it is and says so: move it again. The row says "Moving to" with a spinner, and the
message box stays locked, until the other machine has it (a moment after it
leaves the first), then the thread is listed under the other machine, in the same
place and still open, and its next message carries on in the same Claude
session there. If anything goes wrong before it lands, it stays where it
was: the bar at the top of the window says where it was going and why, and
the row says "Couldn't move" for a minute. Its schedules come
too, but not a schedule's shell check or the thread's "Always allow"
answers: set those again on the new machine. When you move a thread between
computers, Full access and Auto change to **Ask before edits**. Plan first
stays on until you approve the plan, then switches to Ask before edits.
You can change access again on the new computer. Agents can move threads
with `move_thread` and a `runner`, or with `tb move <thread> --to <machine>` (`--preview` to see where it would go).
Moves are started from your first Mac and need Threadbear's backend.

### Webhooks

An experiment (Webhooks). `tb webhooks new "GitHub" --bear Researcher`
makes a secret URL on your backend, shown once. A POST to it starts a
thread in that bear's folder (or `--cwd` a folder, or `--thread` messages
one thread on Ask or Auto), marked with a bolt and the webhook's name.
Its threads run in Ask, or Auto with `--auto`, never Full access, and the
payload arrives quoted as data, not your words. Deliveries 10 seconds
apart become one run, a repeat `Idempotency-Key` or `X-GitHub-Delivery`
is dropped, and each hook takes 30 calls a minute and 50 a day. Keep the
URL like a password: `tb webhooks revoke <id>` ends it, and turning the
experiment off ends them all. It needs your backend's public
`.convex.site` address, so a local backend can't take webhooks.

## Accounts, pools and Usage
<!-- slug: accounts -->

<!-- picture: /docs-img/usage.webp alt: The Usage panel: how much of each login's limits your threads have used -->

In the GPUI desktop app, the gear or ⌘, opens Settings inside the main
window. Its section list stays beside the form. Back, Esc, ⌘W, ⌘, again or
the gear again returns to the previous view; selecting a thread or another page also leaves Settings.
Your thread and its draft stay where they were, and pending instruction
edits save when you leave. While recording a keyboard shortcut, Esc cancels
the recording first.

Threadbear uses the Claude Code and Codex logins already on your Mac: the
Claude Code login in `~/.claude` and the Codex login in `~/.codex`. It never
reads their passwords or tokens. The account and model a thread runs on are
small menus on the composer. Whatever you picked last is what the next
thread starts on.

Once a thread has run a turn, a small ring beside the send button shows
how full its context is: how much of the model's window the conversation
takes up. It turns orange when it's nearly full, as Claude and Codex
compact the conversation by themselves soon after. Click it for the
tokens used out of the window, the model and login the thread really ran
on, and what it has cost so far. On a Claude thread it also shows what
fills the context, as Claude's `/context` counts it: the conversation,
memory files, skills, tools, the system prompt, MCP servers, the room
Claude keeps for compacting and what's free, with the tool definitions it
loads only when needed listed below. Claude is asked when you open it and
when you click its refresh button. Once a thread has sat idle for half an
hour its Claude has stopped, so it shows the last breakdown and how old
it is until your next message.

A Claude thread keeps its conversation in the provider's prompt cache for
about an hour after its last model call. Wake a long thread after that
(your message the next morning, a schedule, a report from a thread it
started) and the whole conversation has to be read in again, which on a
thread past 200k tokens costs about three times a warm turn. So a Claude
thread with 200k tokens or more of context that has been idle for over an
hour and five minutes compacts first: Claude Code summarises the
conversation, asked to keep what was decided, what you asked for that
isn't done, what's still running or waited on, the files, branches and
threads involved, and how you said you want the work done. Then your
message runs on the summary, in the same turn. It takes a minute or so
before the turn starts, and a quiet line in the thread says it happened
and why. Messages you send meanwhile show a clock until it's done, then go
into the same turn after the first, as they would have without it. A thread
that's still warm, a shorter one, a slash command and Codex threads are
left alone.

To add another Claude account, such as a second subscription, open Usage
on your Mac and click **Add a Claude account** at the bottom of the Claude
card. It opens Terminal to sign in, then makes a token so the login lasts a
year. The row waits until you've signed in, and the account then shows in
Usage and the account menu. If you've made pools of your own it starts
under Not in a pool: add it to one in Settings > Pools.

Cancel, closing Terminal or 15 minutes without a sign-in stops the wait. An
account nobody has signed in to isn't listed anywhere and no thread is given
it. The next time you add one, it carries on with that sign-in. If you
finish it in Terminal after cancelling, or with Threadbear closed, the
account turns up by itself.

The row is only there when the app and its runner are on the same Mac and
both up to date. The app on Windows and Linux doesn't have it yet. There, for a Codex
login, or to add a Claude one by hand, give it a folder of its own
under `accounts` in Threadbear's data folder, named `codex-1` or `claude-1`
(then `claude-2` and so on), and sign in there in Terminal:

```
CLAUDE_CONFIG_DIR=~/Library/Application\ Support/Threadbear/accounts/claude-1 claude
```

then type `/login` (for Codex, `CODEX_HOME=<the folder> codex login`). It
shows up in the account menu within a few seconds. A Codex login's threads
get the same instructions, hooks, skills and settings as `~/.codex`: the
runner links them in before its first thread starts.

Already have a Claude folder you sign in to by hand, such as
`~/.claude-personal`? List it in `runner.json` rather than moving it:
`"claudeLogins": [{ "id": "claude-personal", "dir": "~/.claude-personal" }]`.
The id is optional (it defaults to the folder's name without the dot).
Write the path exactly as you do when you sign in (`~` is fine), trailing
slash or not: Claude names its Keychain item from that exact string, so
another spelling reads as signed out. Restart the runner after editing
the list; a folder that doesn't exist yet appears once it does.

To drop a login you no longer use, such as one whose plan has lapsed, add
its id to `hiddenLogins` in `runner.json` (`"hiddenLogins": ["claude-main"]`)
and restart the runner. It goes from the Usage panel and the account menu,
and its sign-in stops putting a dot on the Usage button. Take it out of
any pool first.

If a login stops working (you signed out, or its sign-in ended), the
thread's turn fails and a line above its messages says so, naming the login
and its email ("claude-1 (you@example.com) is signed out."). Sign in… opens Terminal on that login's own sign-in, and Send
again sends your last message again once you're done. A thread in a pool
moves and carries on if another login can run it. If you picked a
specific model, it goes to a login that offers it, or falls back to another
model in the pool when none can.
A schedule pinned to a signed-out login runs on another login in a pool
that login is in, and its thread says which. If no pool has another login
for it (a login kept apart for work, say), the run fails once with the
sign-in line, and later runs wait, rather than adding a failed thread each
day, until you sign it in or archive that thread.

From Claude Code 2.1.325 a Claude sign-in only lasts 28 days and can't be
renewed by itself. Three days before one ends, its row in the Usage panel
says "Sign-in ends" with the day, the Usage button gets a dot, and its
tooltip names the login; a signed-out login shows "Signed out" there.
Either way the row has Sign in…, so a scheduled job on that login doesn't
fail overnight. Once it's signed back in, confetti pops from its row
(or from the thread's sign-in line) if you're looking at it. Threadbear learns this from each login's own
`claude auth status`.

If a thread's login is missing, Threadbear names the runner that needs it.
For example, if your thread runs on Cloud, sign in to Codex on Cloud
(Settings > Runners) and send your message again. Signing in on your Mac only changes the
logins available on your Mac.

To stop signing in every month, a Claude login's row in Usage has
Year-long token…. It opens Terminal on `claude setup-token` for that login:
sign in once, and from then on the login runs on a token that lasts a year.
Threadbear keeps each login's token in a separate file under `secrets/`
in the runner's data folder. It moves older tokens there automatically
and gives each token only to that login's Claude Code. The row then says "Year-long token
until" the day, with a burst of confetti if Usage is open, and three days before that it warns as a sign-in does, with
New token…. A token can only run models, so claude.ai's own connectors and
Remote Control don't work on that login; MCP servers you set up yourself
still do, and so do the usage numbers. To go back to signing in, remove that login's `claude-year-…json`
file from `secrets/`. The file's `madeAt` date is one year before the
expiry shown in Usage.

A login on another of your machines (a second Mac, a Linux box, a Windows PC) gets
one from Settings > Runners: open that machine's card, and its Claude logins
are listed under its figures, each with Year-long token…. Your browser opens
on claude.ai's page for it; click Authorize, then Copy code on the page it
ends on, and Paste code back on the card. That machine makes the token and
keeps it, and it never leaves there. It needs `python3` on that machine,
and your main Mac's app (it goes through your Convex backend).

Or skip signing in there at all: a year-long token works on any machine, so
that machine's card in Settings > Runners also has Use this Mac's Claude
logins. Switch it on and your main Mac sends its Claude logins that have
year-long tokens there, each sealed so only that machine can open it, and
they show in its list of logins straight away. A renewed token goes again
by itself. Logins that are hidden, have a note (like "Convex work only"), or
are only in pools tied to folders stay on your main Mac. A login already
signed in on that machine with the same email is left as it is. Switch it
off and that machine removes the logins it got this way, and nothing else.
A machine that's offline gets them when it's back.

The sign-in command comes from the runner's provider list, so Cursor opens
`agent login`, for example. Sign in… is offered only when the login's own
details can be read.

A Claude login whose paid plan has run out (it's back on the free plan,
which has no Claude Code) shows faded with "Plan ended" in the Usage panel,
with no numbers, reset or Sign in…, and pools pass it over. Threadbear
learns this from the plan the CLI last saw for that login, which it checks
about once a day while it runs there.
If a runner sends an unreadable thread field or
row, readable threads still appear. An empty or partly unreadable local list
keeps the previous rows and their Terminal shells until a complete list arrives.

If Claude stops with a safeguards refusal, a small box above the message
field offers **Continue with Codex Sol**, when Sol is available on a Codex
login with room. Clicking it moves this thread to the latest Codex Sol model
and asks it to continue, with the conversation carried across. It pins the
thread to that Codex login. Anything you've typed in the message field stays
there. The switch happens only when you click.

Threadbear checks for a new stable version of its own Codex every five minutes.
With automatic updates on, it verifies the download and checks that Codex still
supports the commands Threadbear uses before switching. Running turns finish
on their current version.

Opening the desktop model picker refreshes local Claude, Codex and OpenCode
models in the background, at most once a minute per login. After a Claude or
Codex update, Threadbear checks that provider's models again straight away.
For another machine the picker reads its latest synced list.

For a long task, choose a Codex model that offers Persistent mode, such as
GPT-6.3-Astra. Type your message, then click the small arrow on Send or
right-click Send and choose **Send once in Persistent mode**. This sends
the message immediately. It can run for hours and use more of your login's
allowance. The next message uses your usual effort.

The option appears when starting a turn on this computer, including the
first message of a new thread. If an older thread already has Persistent
set as its effort, choose an ordinary effort in the model picker to turn
it off.

OpenCode, Cursor and Grok, and other agent CLIs that speak the Agent Client
Protocol, get threads of their own too. If one is installed and logged in
it turns up as a login and a pool, with its models in the picker. In the model picker, pools sit across the top, the chosen pool's providers down
the left, and that provider's models on the right (search looks across
every provider in the chosen pool). Hover any model and click its star to keep
your favourites under the ★ tab at the top of the provider rail, across all
providers in the active pool (synced across your Mac and phones, along with
your last-used pool/model picks, recent slash commands, accent colour and
dictation words); each provider's default model is marked Default.
When any login isn't in a pool, a **No pool**
tab appears after a divider so you can still pick its models and pin the thread
directly to it (or choose a specific login from the inline pills at the foot,
which stay on one row with `+N` to expand when a pool has many logins). OpenCode's
free models work with no login; Cursor needs `agent login` first, and Grok
`grok login`.
Gemini on a Google AI plan (Pro or Ultra) runs through Google's own
Antigravity agent. The `agy` command (Google's Antigravity CLI, which
installs to `~/.local/bin/agy`) is found by itself, and on Ultra it also
runs Claude Opus and Sonnet from your plan. Sign it in once by running
`agy` in Terminal. Or download the older `agy_acp_server.par` from the
[ACP Registry](https://agentclientprotocol.com) (1.4.5 works; it has only
Gemini models) and set its path as `antigravityPath` in `runner.json`; that
path, when set, is used instead of `agy`. Threadbear can't sign either in
for you yet: the login shows up once `~/.gemini/antigravity-cli/cache/onboarding.json`
(for `agy`) or `~/.gemini/antigravity-acp/acp_token.json` (for the `.par`)
exists. It then shows as a Gemini login with your plan's models. Usage
shows the plan's Gemini and Claude and GPT limits apart, and a thread waits
only when its own model's group is out. Every tool it uses asks Threadbear
first, and reads inside the thread's folder go ahead.
Everything the agent wants to do comes through Threadbear first: on Ask and
Plan first you get the usual cards, Auto sends cards whose full action is
shown past the card reviewer first, and Full access goes ahead without them. A folder's own OpenCode config and plugins aren't
read in these threads. These threads end with the same Done and Needs you
cards as Claude's: a turn that finishes without calling `end_turn` is sent
back once, in the same turn, to call it, so its follow-ups and task list
reach the card. Codex threads get the same follow-up (not after `/compact`
or `/review`). An agent that doesn't take MCP servers over HTTP never gets `end_turn`, so
its card is still read from the reply. Cursor can't be told to always ask, so its Ask, Auto
and Plan first threads run in its read-only modes and can't change
anything; to let Cursor change files, use Full access. Cursor also won't
open a folder you haven't trusted in it. A Full access thread trusts its
folder for you, as answering Cursor's own question would, and the folder
stays trusted. An Ask, Auto or Plan first thread in a folder Cursor doesn't
trust stops before Cursor starts and says so, as a trusted folder's own
Cursor settings take effect before anything asks you: use Full access, or
run `agent` in the folder in Terminal and pick Trust this workspace. Grok's own settings
(including your `~/.claude/settings.json`, which it reads) can tell it to
go ahead by itself, so Threadbear starts it with a hook of its own that
sends every write, command, web search and MCP tool call to you first,
whatever those say; reading files inside the thread's folder goes ahead,
and reading outside it asks. If Grok didn't load that hook (a folder's
`.grok/config.toml` can turn plugins off), the thread stops before Grok can
do anything. A folder you've trusted in Grok runs its own Grok hooks, which
could act before anything asks you, so there (and in your home folder, which
Grok always trusts) Grok threads need Full access;
take the folder out of Grok's trusted folders (`/hooks-untrust`) to use Ask
or Auto. Denying a card ends Grok's turn, as it does in Grok's own app. Grok,
Gemini and OpenCode models that support effort levels each list theirs in the
model picker, and the effort you pick is the one the thread runs at.
You can pick an OpenCode model while Threadbear checks its effort levels.
Previously known levels stay available during the check. Small jobs (titles,
summaries, the librarian and fuzzy Wake when…) run on the pool you pick in
Settings > Models, trying Claude first, then Codex, then Grok or OpenCode
logins in that same pool when a provider is out of room, or in any custom
provider order you drag them into in Settings > Models. Grok logins show their plan's room in
Usage, read from Grok itself (its weekly share and when it resets, a minute
after the runner starts and after Grok turns). When a Grok login runs out
of balance, the thread says so in plain words ("grok-main is out of Grok
usage...") and is treated like a Claude login at its limit: the login
counts as out until its week resets or a recheck finds room again (every
10 minutes, so a top-up is seen), and a pool thread moves to another login
with room in its own pool, or waits for room. Cursor shows its usage only once
you give it an API key, and OpenCode shows what it has spent rather than a
limit (see Usage below). None of these have a sandbox or
going back to an earlier message yet, and Threadbear only updates
their CLIs when you press Update in the Updates panel.

Titles, the librarian and Wake when… run on any small-job provider in the
pool you pick in Settings > Models (Claude, Codex, Grok or OpenCode); with
none picked or no supported login in the pool, threads keep the first line
of their first message as their title. In Settings > Models > Default models,
you can also set the default model and effort new threads start on for each
signed-in provider (or leave a provider on Account default to use its own
CLI default).

If an agent changes a thread’s login or model, open **Login changed** or
**Model changed** in the conversation to see what changed and when. On
the same machine, the note also names the thread that asked for it.
Your own picks don’t add a change note. Automatic switches show the
pool and time in the note that explains the move.

Logins are grouped into pools, one for Claude and one for Codex to begin
with (Settings > Pools). Each pool can also set its own per-provider default
model and effort (leaving a provider on Inherit follows Settings > Models >
Default models), and an optional lock ("Keep this pool on its default models
only") keeps tasks, schedules and failover inside that pool on those models
instead of stepping up to another model. Picking a model starts the thread on a login
that offers it. A pool kept for certain folders is where new threads in
them start; picked for a thread anywhere else, it's for that thread only,
and the next one goes back to your usual pool.

To keep a folder's work on certain logins, such as a client's on local
models only, switch on **Keep their threads on this pool** under that pool's
folders. Those threads then only ever run on that pool's logins: when it runs
out they wait, and neither you nor an agent can move them to another pool or
another machine. A thread there that's on another login goes to the pool at
its next turn, and one that later moves to another folder stays kept. It's
about which logins do the work, not privacy: the threads still sync to your
phone and other threads can still read them, so mark the folder private in
Settings > Models too if the librarian and small jobs should stay out.

A new thread in a pool starts on the login with room whose
weekly limit resets soonest, so a week's leftover gets spent before it's
lost rather than draining the login with the most room. A login is used
until it's all but out (under 1% left), so none of a week goes to waste. When
the one it's on runs out, before a turn or partway through one, it moves to
another login in the pool with room, and carries on from where it was. A
line in the conversation says so each time: the login it moved to,
the one that ran out, and when that one is back (for a thread on another
of your machines too, and on the phone and the website). When a turn runs
out partway through, it's one amber note where that turn stopped, naming
what ran out and what the thread is on now: "Out of Claude · now on Gemini
Neon", say, when a Google login's Claude allowance runs out (Google keeps it
apart from Gemini's) and the pool carries on with Gemini on the same login,
or "Out of room · now on claude-3" when a whole login is used up. Before it
turns to Gemini, the thread tries the pool's other Google logins with Claude
left, then its Claude logins with room for the same model, where it stays
("Out of Claude on Google · now on claude-3"). Open it
for what happened in a sentence, the model or login before and after, and
when what ran out is back. **Move to…** in it opens the model picker, to put
the thread on another login, pool or model, and on the Mac and the website
**Open Usage** shows each login's room. The agent's own message saying it ran
out (Antigravity's "Third-party quota reached…") isn't shown as its reply, nor
in the error. A thread with Carry on by itself set to No (pinned, or in a pool
with no login left) gets the same note when it stops, saying when it's back ("Out of Claude · back Thu 2:36
pm"), with Move to… to carry on somewhere else now. When
no eligible login has room, the thread waits for a limit to reset. If
you picked a specific model, it moves to another login that offers it.
When none has room for that model, it falls back to the next model with
room: first on the same provider (Opus when Claude's Weekly Fable runs out,
say, on the same login), then the next provider in the pool. A pinned
thread waits for its own login's limit to reset. Either
way, the box at the top of the message field says what happened and offers
Continue now: it opens the model picker on the pool with the most room,
its logins listed, and whatever you pick there carries on at once, from
where the thread stopped. Set its Carry on by itself to No and the thread
waits for your next message instead.
When a Codex login it would carry on with has a usage reset left (Codex
gives out free ones, listed under Usage limit resets in its settings), the
box also offers Use a reset: it restores that login's 5-hour and weekly
limits at once, spending the reset that expires soonest, and the thread
carries on. Threadbear never uses one by itself.
You don't have to wait for a thread to stop to hear about one, though.
When a login with a reset left is out of room, or its soonest reset
expires within 3 days while it has used more than 30% of its week (so
using it still buys something back), Threadbear says so quietly where you
already look: the Usage button gets a dot and its tooltip names the login,
the login's row in Usage says how many resets it has, even when the row
is shut. You can also see the count in the message box's login lists.
For Codex, Use a reset redeems it in Threadbear. For Claude, Open Claude
Usage opens Claude's settings in your browser. Check which login is
active there, then choose Reset for free. A Codex subscription shares one
count across machines, so a reset used on one counts on all. The hint goes
when the runner sees the login has room again, the count drops to zero, or
the next reset expires. `tb accounts` and `list_accounts` say it too.
A Codex login that reads as used up is asked for its limits again every
10 minutes (free, no turn), so a reset you use in Codex itself shows up
here within minutes and that login is used again.
Picking a model on another login from the model menu after a limit stop
(a Codex one when Claude is out, say) carries on straight away too, on
the model you picked. When the thread is idle otherwise, it says the new
model takes over from your next message, as nothing runs until then.
The first time a pool has a second login, a card by the composer says
what pools do.

Your pools stay in the order you put them in: drag a pool's row (it has
three bars at its end) onto another's in Settings > Pools and it takes
that place, the rest shifting along, saved as soon as you let go. Let it
go back on its own row, or clear of every row, and the order stays as it
was. Usage shows its pool cards in that same order, so the pool you lean
on most is at the top of both.

With more than one machine, they all share the same pools, so you set them
up once from Settings > Pools on any of them. A pool knows its logins by
email, and each machine uses the ones it's signed in to: a pool of three
Claude logins is just one on a server signed in to one of them, and a pool
none of its logins are in doesn't show there. Two logins on one machine
signed in to the same account (two config folders, say) are told apart
there by which login you picked, and Settings > Pools shows the login's
note or id beside the email; other machines still match them by email.
`tb accounts` says when two logins share an email, and `tb accounts --json`
gives every login with the room it has left (each limit's percent and reset,
merged from all your machines' readings), for a script to check. A login signed in on several
machines is one subscription, so each machine shows the newest reading of
its room from your first Mac, and one that hit its limit there waits on
the others too. A Mac with a key of its own gets your first Mac's readings of only the
logins you list for it there: `tb runner logins` shows each one's list
beside the logins it says it has, and `tb runner logins <runnerId>
claude:you@example.com` sets it. Your first Mac goes by its own readings,
never that Mac's.

Usage, the honey pot near the bottom of the left-hand rail (it's filled to the
average room left across the open thread provider's main logins in its pool,
or its own login if pinned; other screens show the active/default pool), shows how much room each login
has left before it hits its limits: the weekly one, and the 5-hour one for
logins that still have it (Claude Team does, Max plans don't any more).
In Settings > Pools, each included login has a Backup checkbox. Grok and
OpenCode start as backups; you can change that per pool. Backups stay out of
the pot, and OpenCode always gets its own pay-as-you-go line. A thread running
on a backup leaves the main pot empty and says what it is using on hover.
The tooltip shows one line per provider, ready counts, and the next known
reset. Signed-out logins and ended plans do not count; unknown usage contributes
no honey. The tooltip distinguishes a short block from an empty week and
uses reset times from the provider, without burn-rate predictions.

If Claude reports an individual spend limit while the week still has room,
Threadbear allows another attempt after 30 minutes unless a known limit
gives a reset time. The spending cap can still refuse that attempt: each
refusal in a row doubles the wait, up to six hours. The wait covers the
whole login, whichever model the turn ran on, and lasts its full length:
usage readings measure the plan's windows, not the cap, so one that shows
room doesn't end it. Other machines that get this Mac's readings for the
same Claude login use the same retry time once they pick up the reading.
They check every five minutes.

Threadbear checks Claude usage a minute after it starts, then about
every ten minutes if the numbers need updating. This picks up work in
other apps without spending tokens. A year-long token needs a regular
Claude sign-in with the same email on this machine for background checks.
Without one, its bars still update from turns and shared readings.

Opening Usage checks Claude, Codex, Grok, Gemini and Cursor logins it
hasn't read in the last minute. The refresh button at the top checks
again and updates the token counts. When a reading is over fifteen
minutes old, the row says when it was taken ("Numbers from 11:55 am").

At the top it shows what you've spent: tokens today (and what a usual day
had spent by this time), in the last hour and over the last 7 days, with a
chart by the hour or by the day, each login in its own colour. The menu on
the chart picks Today, 7, 30, 90 or 365 days, or All time, and the third
number follows it. 90 and 365 days go by the week, and All time does too
until there's more than a year, then by the month. Token counts are kept for
good, starting with what your agents' files still had when Threadbear first
read them (up to 91 days). Hover a bar
to see who spent what. The tokens are read from the Claude, Codex,
OpenCode, Grok and Gemini (Antigravity) files on your Mac, so work done
outside Threadbear counts too; the first read takes a minute or so after the runner updates.

Below that, each pool has a card with a row for each login in it: a ring
with how much of its week is left, the provider's logo and the login, and
one line saying how it stands: in red, that it's used up and when it's
back; in orange, how early it will run out; in green,
how much of the week will go unused, so it's worth leaning on that login;
otherwise that it's on track, or when it resets. At the right is what it's
spent today.

On the new-thread page itself, your pools sit as a compact strip directly
under the message box, grouped by pool, with each login's provider logo
beside its name and slim bars for its 5-hour and weekly limits (calm grey
when empty, full numbers and reset times on hover; clicking a login still
pins the new thread to it). Along the bottom edge is a collapsible activity
horizon showing your thread counts (opened, closed, opened vs closed,
started by you) and token counts (total, input, output, input vs output) in
your Appearance accent colour: expand the floating pill to switch between
the full-width calendar **Grid**, transparent **Tiles**, **Bars**, and
**Graph**, break activity down by project, model, provider, pool or account,
and pick the date range and periodicity (hour, day, week or month). The
numbers above the chart add up what it shows: pick **Active** and "opened
(all time)" is every thread you have, pick **Last 7d** and it's the week,
and an hourly chart counts its last 24 or 48 hours. Tokens are counted for
Claude, Codex, OpenCode, Grok and Gemini (Antigravity) logins, going back
about 90 days. Your choices are remembered across launches.

Click a row to open it. Under it is a small chart of the last seven days,
rolling, with the days along the bottom: last week's readings stay on it
after a reset, and your current pace is dashed on to the next reset. Then
the 5-hour window as a small chip, where the login has one, and the
login's buttons. Hover the ring, the status line, the chart or the chip for its rate and exact times. In a
week's first half day the pace is the week before's, as a busy first hour
says little. A refill near the end of that week leaves the earlier measured
pace available; with no week before to go by, the line just says when it
resets. If a login's last two weeks of tokens show its weekends are quiet
(a weekend day using under a quarter of a weekday's), its week's pace is a
weekday's and the weekend counts for only what it really uses: a busy
Friday isn't said to run out on Sunday, a quiet Sunday doesn't make the
week look slow, and the dashed line goes flat across the weekend. The
rate's tooltip says "on weekdays, with quiet weekends" then. A sign-in
that's ending or has ended shows under its row even when it's shut.

A Gemini login on a Google AI plan shows the plan's 5-hour and weekly
windows, which Threadbear reads from Gemini's own `/usage` every 10 minutes
and after each Gemini turn (it costs nothing). The plan's Gemini models and
its Claude and GPT models have separate limits, so each gets a row of its
own, with its own ring, 5-hour chip and Limit reached: one running out leaves
the other's models running.

A Cursor login shows how much of its plan's included usage is used this
period (weekly or monthly, as Cursor says), read from Cursor every 10 minutes
and after each Cursor turn, with its account's email as its name. It needs a Cursor API key, as Cursor's CLI
doesn't say: make a User API key at cursor.com/dashboard/integrations, and
save it in a file named `cursor-api-key` in the `secrets` folder of
Threadbear's data folder (`~/Library/Application Support/Threadbear/secrets/`
on a Mac), readable only by you. Threadbear only uses it to read your usage.
Without one, the Cursor row says "Needs a Cursor API key".

A login with no number yet says why on its row, with a dashed ring: a
Claude, Codex or Grok login Threadbear hasn't read yet; Gemini,
before its first reading; Cursor, with no API key; or OpenCode, before any
spend is recorded. Once
OpenCode has run turns, its row replaces the dashed ring with today's
rounded dollar badge, shows today's and this week's estimated API spend
inline, and opens to a 7-day daily dollar bar chart with a breakdown by
upstream provider and model (such as Google vs OpenCode and free models),
read from OpenCode's own local database without changing it.

Bought more usage after a login ran out? Press the refresh arrow beside
the login, in Usage or in Settings > Pools. Threadbear asks the login how
much room it has now (for Claude that's one short Haiku reply, a few
hundred tokens; Codex costs nothing), and says what it found under the
login's name: "Has room again", or "Still out, back 3:40 pm". With room,
the threads waiting on it carry on straight away, without waiting for the
reset. A login running on extra usage or credits you paid for says "On
extra usage". Pools use it only when no login has room left on its plan,
because extra usage costs money.

A Claude login with a limit of its own on Fable shows that week too,
"Weekly Fable", with its own chart beside the others, as Claude Code's
`/usage` does. Running out of it only stops Fable: the login can still run
other models, so it never makes a login look full. If you don't use Fable,
turn off "Show Weekly Fable" in Settings › General › Usage.

The panel's two settings, "Show Weekly Fable" and "Tell me when a week's
about to go unused", are also in a menu on the button at the right of its
header, each ticked while it's on.

When a login's week will go partly unused (the green line), its open row
has **Find work for it**. It starts a thread on that login that looks through
your projects and threads, suggests 2 to 4 jobs worth spending the rest of
the week on (a deep review, the tests a report said were missing, rough
options for something you're exploring), and asks before starting any.
Each one you say yes to starts on that login, so it spends the week that
would otherwise go to waste. Pressing it again while that thread is still
open takes you back to it.

Threadbear also does this by itself, with "Tell me when a week's about to
go unused" in Settings › General › Usage (on to begin with). A day before
a login's week resets, if at the rate it's going 30% or more of it would be
left, the same thread turns up in your inbox, and once more 8 hours before
the reset as a last call if 20% or more would still be left. It never
starts the jobs without asking.

### Review by another lab

When a thread changes code (five lines or more, not counting docs) and
finishes with nothing for you to do, Threadbear has another lab try to
break the change: Codex reviews a Claude thread's change, and Claude a
Codex one's, to begin with. Settings › Code review has two
lists. Every change lists who reviews, in order: drag them into the order you want, add a
reviewer by picking its model (Grok's, say) from Add Reviewer, which opens the same model
picker as the message box, and change each one's model and effort from its own. The first that isn't the thread's own provider and has a login
with room does the review, so when one runs out for the week, the next
takes over. A reviewer that only finds out it's out once it starts (a
spent Grok balance, say) hands the review to the next with room straight
away, and its login is passed over until it has room again (on a panel,
to a lab not already on it). You can list a provider more than once on different models.
Gemini reviews through the Gemini login on a Google plan (above), or
through OpenCode: give OpenCode a Google AI Studio key
(`opencode auth login google`) and its Gemini models show up under
OpenCode once the runner restarts.

For a big change (150 lines of code or more) or one to code about
sign-ins, passwords, secrets or payments, a review panel can look at it
instead: the reviewers under Big or risky changes, each on its own model
and effort, review at once, each in a thread of its own. A provider can be
in both lists, and one only on the panel (Gemini, say, which is paid for
every token it reads) never reviews a small change. Your thread waits for all of
them and gets their findings in one numbered list, each saying who found
it, and the round only passes if none of them found anything. Smaller
changes still get the one reviewer, so the panel's cost goes where it
pays. With fewer than two of the panel able to review, the one
reviewer does. `"labPanelLines"` in `runner.json` changes the 150. The review runs in a thread of its own in the same folder, with
the same permissions as the thread it reviews (Ask before edits for a Plan first thread), and is told not to edit
anything. Your thread says who is reviewing and waits. The reviewer gives a
verdict: a list of concrete findings, or nothing that holds up. Then your
thread wakes with them as a live checklist in the thread: one row per finding with
its severity dot, clickable file and line, and claim (click a row for the
reviewer's case and what the agent did about it, and Full reply for the
reviewer's own words). Your thread is asked to answer each one before it finishes,
and anything left for you comes as a question. Anything it fixed gets reviewed
again, just the new change, until a round finds nothing.

A review shouldn't grow the job. The reviewer says of each finding whether
your change caused it or it was already there, and one that was already
there, in code the change didn't touch, is set aside: not fixed, and listed
in the reply and on the checklist as Set aside, with what it is, so you can
ask for it as a job of its own. A
fix is reviewed by one reviewer unless the change itself went to the panel. Once the review rounds
finish, any round that ended quietly (nothing asked of you and no error) folds
into `Worked for …`, including its wait and wake lines, checklist, tool steps,
and fix reply (expanding `Worked for …` shows each round's checklist with Fixed,
Disputed, Set aside or Left for you), leaving one quiet line over the reply saying who
reviewed and how it came out (how many are still open); click it to see every
finding. A round that asks you something or hits an error stays visible. Either
way it stays off the done card, as it happens in the background. The review thread is archived when it's
done, so it stays out of your inbox. If the reviewer finishes without
a verdict, Threadbear asks it once more, then tries one backup if available.
If neither gives a verdict, the line says “Not reviewed · No verdict received”.
You can still read the feedback in the review threads. If the reviewer
asks you something or stops with an error, your thread wakes with what it said. A thread gets at most three reviews
between your messages, and if the last one's fixes weren't looked at, the
line over the reply says so. The iPhone, the Android app and the website show the same
line, folded the same way: tap it for the findings.

With no login of another provider, a fresh session of the same one
reviews, and the note says it isn't another lab. A folder a pool is kept
for is only ever reviewed on that pool's logins. Reviews cost tokens on the
reviewing login, so if you'd rather not have them, turn off Settings >
Code review (`"labReview": false` in `runner.json`).

Claude threads run through Claude Code's Agent SDK, and Anthropic's 5-hour
meter seems to count that traffic as more per token than the same work typed
into `claude` in a terminal. People have measured anywhere from about 1.6 to
2.9 times as much ([anthropics/claude-code#97074](https://github.com/anthropics/claude-code/issues/97074)),
while weekly limits come out about the same in most of their tests. Some apps
change the label the SDK sends to get around it. Threadbear leaves the label
as it is for now.

### Council
<!-- slug: council -->

With the [Council](#experiments) experiment on, you can put a design
question to models from three labs at once. Type `/council` and the
question in a thread:

```
/council should search run on the phone or on the runner?
```

You can also ask in words, anywhere in a message: "run a council on
this", "ask the council whether search should run on the phone", or
`/council` partway through a sentence. The thread's own agent words the
question, starts the council and ends its turn. When the council is done
the agent is given the answer and carries on with what you asked for.
And while a thread waits on you with a choice to make, an **Ask the
council** button sits over the message box on the Mac: it has the agent
put that choice to the council.

Each lab's model gets the question and its own copy of the thread's
folder, with your work in progress in it, and works alone: it can read the
code, run things and build a rough version to test its idea. None of them
sees the others' answers or hears which way the thread's own agent leans.
Each has up to 20 minutes and must come back with a design, the strongest
rival to it, one claim that would sink it if false, and how to check that
claim.

Then what they said is tested before anyone picks:

1. **Fresh eyes.** A model with no tools, which has seen only the
   question and the answers, says what they all take for granted and
   what none of them proposed.
2. **One measurement.** A chair picks the cheapest thing to measure that
   would change the decision, and writes down what result would favour
   which answer before anything runs. The model that proposed it writes
   a script (often with its first answer, which saves a wait), and a
   model from another lab runs it in a fresh copy of the folder. What it
   printed is kept as Evidence 1.
3. **They attack each other's answers.** Each model reads the others as
   A, B and C, with the evidence and the fresh-eyes note, says where the
   strongest rival is wrong, and either holds its position or changes
   it. One that changes has to say what moved it, and the answer repeats
   that in its own words. If one of
   them names a new check worth running, there is a second measurement
   and one more round, and that is the most there can be.

Last, a fresh chair, which sees the answers by letter without the models'
names, picks one design to build on. It doesn't count votes or blend
them. It says which evidence decided it, marks each thing it leans on as
measured, checked by the chair, claimed by a seat or argument only, and
keeps what the others still disagree with.

While this goes on the thread sits under Running, with the threads that
are working listed under it. Open one to watch it work. On the Mac, the
iPhone, Android and the website, a bear for each model sits behind the
message box with its lab's logo on its head, and beside it (over it on a
phone) what it's doing ("Grok running Evidence 1"). They scribble while they
write, get out a ruler and a stopwatch to measure, and throw paper planes
at each other while they attack. One that held its position folds its arms,
one that dropped out sleeps, and the chair wears a wig and bangs a gavel.
With Reduce Motion on they sit still.

In the top of the message box are four dots for **Alone**, **Measuring**,
**Attacks** and **Chair** with the one it's at lit, how many minutes so
far, and two buttons, **Finish now** and **Stop**.

When the chair is done the thread comes to Needs you with **Council's
answer**: the decision, what decided it, what is worth taking from the
others, the dissent and the open questions. Under that is one line for
the whole run ("Council worked for 9 minutes: 2 models, 2 rounds, 1
measurement"), then who sat under each letter with a link to its thread
and whether it held or changed its position. The longer part is one
click away in the line of work above the answer: each piece of evidence
with what it measured, the pass mark set beforehand and what the script
printed, and the fresh-eyes note. The phone and the website fold it the
same way.

The thread's own agent takes no part, and is told the answer with your
next message. The card under the answer has a button for each thing it
can do next:

- **Write the plan.** It writes a plan to build the design the chair
  picked, says where it would depart from it, and builds nothing yet.
- **Test the disputed point.** It runs the first check under the
  answer's open questions and reports what it shows.

Or write your own question or instruction on the card, as on any other.

- **When the agent asks on its own.** An agent may also start a council
  without being asked, for a design decision that is costly to undo and
  has real rival designs. The thread says so and why. It gets one of
  those between two of your messages: past that the runner refuses and
  the agent has to ask you. `councilOwnLimit` in `runner.json` changes
  the number (0 means never on its own). A council you asked for, in
  words or with `/council`, never counts against it. The seats get the
  agent's wording of the question and what it says it has checked, never
  which answer it favours.
- **Finishing early.** Finish now, or `/council finish`, stops the models
  where they are and has the chair decide on what there is. A model that
  had a whole answer written keeps it, and the answer says which stages
  were left out. With only one answer in, you get that answer as it
  came. Once the chair is deciding there is nothing left to cut short.
- **Stopping.** Stop in the message box, `/council stop`, or Stop on the thread
  ends it at any stage with no answer and puts its threads away. So does
  archiving or deleting the thread.
- **Writing to the thread meanwhile.** Your message is kept as a fact
  for the council: the models read it at their next round and the chair
  after them, and a note says so. It doesn't go to the thread's own
  agent, and it gives nobody more time. Use it for something they
  couldn't know ("it has to run on Node 22"). Once the chair is
  deciding, a message goes to the thread's agent as usual.
- **Who sits.** One model per lab, on a login of yours with room: the
  models under Big or risky changes in Settings › Code review first, then
  your other labs. With logins on only two labs you get a council of two,
  and with one it doesn't start. A login billed per token (OpenCode) sits
  only if you name it. To pick the seats or the chair yourself, add
  `councilSeats` (a list) or `councilChair` to `runner.json`, each entry
  like `{ "provider": "codex", "model": "gpt-6.2-astra", "effort": "high" }`.
  Without `councilChair`, a Claude login chairs on its usual model. If a
  seat's login runs out of room early on, the next lab that isn't
  sitting takes its place with the time that is left.
- **What a seat may do.** What the thread itself may, and no more: a
  thread on Ask gets seats that ask (their approval cards are in their own
  threads). Seats work in copies, so nothing they change touches your
  folder, and `tb land` refuses to run for them. A folder that isn't a git
  repo can't be copied, so there the seats read it where it is and are
  told to change nothing, and nothing is measured. A folder a pool is
  kept for only gets seats on that pool's logins.
- **Code in another folder.** The seats get a copy of the thread's own
  folder and nothing else, so move the thread to the repo the question is
  about before you ask (an agent is told to do the same).
- **Work kept for one pool.** If the question names a path in a folder a
  [pool](#accounts) is kept for, or a repo checked out in one, and the
  thread isn't in that folder, the council doesn't start: its seats would
  be on your other logins. Nothing is sent to anyone, and the thread says
  what it found and which folder to move to. A worktree of a repo in such
  a folder counts too, and so does a thread whose own checkout has such a
  folder inside it, as each seat's copy would include it. Only that exact
  repo counts, not everything by the same owner. A repo you also work on
  elsewhere, as this thread's own folder or one of your projects' folders,
  is yours to ask about by name even with a spare copy in a kept folder,
  but a path to the spare copy still counts. A message you write while a
  council runs is checked the same way, and one that names such work goes
  to nobody. A seat moved to a login outside the pool is sent nothing
  more, and an agent moved to one isn't told the answer, though you can
  still read it in the thread. If the check can't finish (a folder it
  can't read), it says so and doesn't start. It reads names only, so work
  you describe without a path or repo name isn't caught, and neither is
  the name of a repo more than four folders down in a kept folder.
- **If nothing can be measured.** The chair may find nothing worth
  measuring, the script may not arrive in time, or the model running it
  may fail to. The council carries on without it and the answer says
  what wasn't run and why. Only output the runner read from the script
  itself counts as evidence, never a model's account of it. A script can
  be up to 60,000 characters, and a longer one is sent back once. The
  model running it is told who asked for the council and that running the
  script is its job, but it can still refuse, and so can its CLI's own
  permission checks: then the answer says what was refused. The
  fresh-eyes check is skipped in a private folder and in one a pool is
  kept for, and the answer says that too.
- **If it runs short.** A seat whose answer leaves a part out is asked
  once more. One that still does, or that runs out of time, is left out of
  the chair's reading, and the answer says so. With one answer left there
  is nothing to choose between, so you get that answer as it came, under
  "The council ran short".
- **How long it takes.** A small question took about 10 minutes when tried.
  The limits are 20 minutes for the first answers, 5 to pick a
  measurement, 10 to write its script, 10 to run it, 15 for each round of
  attacks and 10 for the chair, with an hour in all before the chair
  starts. A stage that runs out of time is left behind and the rest
  carries on.
- **What it costs.** Three models working through two or three rounds, a
  chair asked twice and a few shorter jobs, each on its own login's
  limits, and a few CLIs running at once on your Mac. One council runs
  per thread at a time. Where a model's CLI reports what a turn would
  cost at API prices, the answer's one line adds the rough total. A
  login on a plan pays none of it.

The copies are kept while the thread is open, so a seat's thread still
opens on what it built, and deleted when you archive the thread or ask it
another question. What a script printed stays with the answer whatever
happens to the copies, and the script itself is in the thread of the
model that wrote it.

A council carries on when the runner restarts for an update. One an agent
asks for while it is restarting is queued, and starts by itself once the
runner is back. A `/council` you type then waits like any other message.
The thread shows under Running until it starts. One that has waited over
an hour isn't started, and the thread says so. Stop, `/council stop`,
going back to an earlier message, and archiving or deleting the thread
all drop it.

## Standing instructions
<!-- slug: instructions -->

Settings > Instructions is for what every agent should always
keep in mind: who you are, how you like things written, what you build
with. Every new session gets it, on every login, Claude and Codex alike,
and a chat that's already going hears a change before your next message,
with a line in the thread saying so. It saves as you type; empty is none.
If a save fails, the GPUI app shows the error and keeps your edit while the
app stays open. Reopen Settings to restore it and retry. Automatic updates
wait until the edit is saved.
A login's own `CLAUDE.md` or `AGENTS.md` still applies, and is the place
for what's particular to that login or provider: this box is for what goes
for all of them, without keeping several files in step.

Only what you save in Settings counts. If anything else changes the file
(an agent, say), no agent is given it, Threadbear warns you, and the box
shows what the file holds so you can keep it or clear it. Agents can't
change it for you, so ask one to draft some and paste them in yourself. On
Full access an agent that goes after the runner's own key could still get
past this, as it could with anything on your Mac.

## Recipes
<!-- slug: recipes -->

<!-- picture: /docs-img/recipes.webp alt: The Recipes view: each recipe with its picture, its switch, what it does and how often it has run -->

A recipe is a way of using your agents that's worth keeping: a note each
morning, a draft of your standup, a look back each night at what you had to
correct. Someone has already worked out how it should go and written it down,
so you switch it on and an agent sets it up around your calendar, email and
other tools. Switch it off and on whenever you like.

The book icon in the left rail opens Recipes (⌘8). Each card has the recipe's
picture, its switch (or **+ Add**), what it does, and how often it has run in
the last 30 days and how many of those runs needed you. The sidebar lists the
ones you've added under **Active** and **Paused**.

There are two kinds:

- **Scheduled recipes** run on a timer. Each run is a new thread, started by
  the recipe's schedule, that does its job and ends with a card: it lands in
  your Inbox when it needs you, and the rest you can read when you like.
- **Habits** are a way of working rather than a job. While one is on, every
  thread's agent is told its few lines, beside your
  [standing instructions](#instructions). It starts no threads of its own.

What every agent should do to use Threadbear well is built in, so a new
thread gets it without you switching anything on. Recipes are the extras that
not everyone wants.

### The recipes that come with it

- **Daily brief** (every day at 6:30): a short note with today's calendar, the
  emails that need you, the threads waiting on you and a few headlines.
- **Daily standup** (weekdays at 8:00): a draft of your standup from what you
  actually did yesterday, for Slack, Discord, Teams, email or X. You check it
  and post it.
- **Email watcher** (every few minutes, or within seconds with a doorbell): a new email wakes the thread that was
  waiting on it, goes straight to the open thread it answers, or goes on a
  list of emails to look at twice a day.
  [Email watcher](#email-watcher) says more.
- **Nightly retro** (every night at 21:30): reads what you told your agents
  that day, finds where you had to correct or repeat yourself, and fixes the
  instruction or memory that should have caught it.
- **Weekly step back** (Sundays at 19:00, on a stronger model): looks over
  the whole week for problems that keep coming back, fixes that didn't hold,
  what is burning the most weekly quota, and things that have stopped being
  worth having.
- **Birthday reminders** (Mondays at 8:00): the birthdays coming up, family
  three weeks out with gift ideas, friends that week.
- **Stay in touch** (Saturdays at 9:00): picks a friend you haven't spoken to
  in a while and drafts a short message, with a photo or two. You send it.
- **Show a few options** (a habit): when you're exploring something new
  (a design, a name, an approach), agents show you about three directions
  that really differ and say which they'd pick, rather than one polished
  answer.
- **Split separate threads** (a habit): when a message mixes two jobs that
  don't depend on each other, the agent offers a button that starts the side
  job in a thread of its own.
- **Cheaper research subagents** (a habit): uses smaller, faster models for
  read-only search, exploration, web lookup and log-gathering subagents while
  keeping your top model on coding, debugging, security and architecture.
  Your explicit model choice comes first. If that model is unavailable, the
  agent should ask before switching.

None of them send, post or buy anything by themselves. The standup, the
birthday and stay in touch messages are drafts for you to send.

### A recipe's page

<!-- picture: /docs-img/recipe-page.webp alt: A recipe's page: what it's for, what turning it on sets up, and made-up examples of its runs -->

Click a card to open its page. It says what the recipe is for, what turning it
on sets up (its schedule, its folder, what it reads, and what it will never
do), and shows two or three made-up runs as their threads would look, so you
can see what you'd get on a busy day and a quiet one. Once it's added, the
page also has its runs over the last 30 days and a log of them: click one to
open that thread.

### Adding one

<!-- picture: /docs-img/recipe-habit.webp alt: A habit's page: switched on, with the exact words every thread's agent is told -->

- **A scheduled recipe:** **Add recipe** starts a thread in the recipe's own
  folder, `~/ThreadbearThreads/recipes/<recipe>`. Its agent asks what it needs
  to know (what time, which calendar, which Slack channel), checks the
  [connectors](#connectors) and tools it will use are signed in, writes down
  what each run should do in that folder's `TASK.md`, and makes the
  [schedule](#schedules). The recipe shows as setting up until that schedule
  exists. Later runs keep notes in the same folder (a `memory.md`, say), so
  they get better at what you want.
- **A habit:** its page shows the exact words agents will be told and how
  much they add to each thread. **Add recipe** switches it on at once, with
  no setup thread, and every thread hears it from its next message. Nothing
  is written to your `CLAUDE.md` or `AGENTS.md`. If the recipe's wording
  changes later (you edit it, or an update changes a built-in one), agents
  keep getting the words you agreed to until you take the new ones on its
  page.

The switch on a card pauses and resumes a scheduled recipe's schedule, or
stops and starts a habit. Each card and recipe page has a **More** (`…`) menu
with **Hide** and **Delete recipe**. **Hide** takes it out of Browse recipes
(on an added recipe it asks first, then deletes its schedules and stops its
habit), and **Hidden recipes** at the bottom of Browse recipes brings it back
with **Restore**. **Delete recipe** warns you first, then deletes it for good:
its schedules, its habit, and its folder with its notes and memory, which goes
to the runner's trash. A deleted recipe that comes with Threadbear doesn't come
back.

Each run is an ordinary thread on your logins, so a scheduled recipe uses
tokens each time it runs, and a habit adds its few lines to every thread.

### Your own recipes

**New recipe** at the top of the Recipes view starts a thread that writes one
with you: say what you'd like done and how often, and it asks the rest. It
writes the file and, if it can, a header picture. **Customise** at the top of a recipe's page
changes one; for a built-in recipe that makes your own copy, which is used in
its place.

Your recipes live in `~/ThreadbearThreads/recipes`, a folder each, beside the
working folders of the ones you've set up (`"recipes": { "folder": "..." }`
in `runner.json` moves it). A recipe is one `RECIPE.md`: a few lines on top
for its name, icon, card text and how often it runs, then sections for what
it's for, what it sets up, a few made-up example runs, how to set it up and
what each run does, or for a habit, the few lines agents are told.
[FORMAT.md](https://github.com/mikecann/threadbear/blob/main/runner/src/recipes/FORMAT.md)
has the whole format, and the built-in ones in
[runner/src/recipes](https://github.com/mikecann/threadbear/tree/main/runner/src/recipes)
are worked examples to copy from.

## Open Anything
<!-- slug: open-anything -->

⌘K or ⌘P (or Go > Open
Anything…) from anywhere in the main window puts a box over it, with the rest
dimmed. Type part of a name and it finds threads, panels, live pages, projects
and the app's own pages, with a tab for each: Threads, Panels, Live pages,
Projects and App. ← and → change tab, ↑ and ↓ move through the one showing, and
each says how many it found. Letters in order are enough
("ytcm" finds yt-channel-manager).

It shows Threads unless no thread matches, or something else has exactly the
name you typed: "usage" shows App, so Return opens Usage. A tab you go to
yourself stays as you type, until nothing in it matches. ← and → don't move
the cursor in the box; ⌥ or ⌘ with them still does.

- Threads are found the way the sidebar's search finds them (the title, the
  last reply, the librarian's search words), archived and hibernating ones
  too, and it says so on the right. Whole words in a title come first,
  so "bus" finds "Night bus" ahead of "Buses". For equally good matches,
  the thread with the latest activity comes first. A shorter title wins
  a tie. A thread you didn't start has the
  sidebar's symbol for who did where its icon goes (a clock for a schedule,
  a paw for another thread, a tool's own), and hovering the row says who
  and why.
- A panel shows its count and the folder or project it comes from. If the
  open thread hasn't got it, it opens on the project's page when its folder
  is in a project, otherwise on the newest thread in that folder.
- App has Inbox, Scheduled, Projects, Librarian, Usage, Updates and each
  section of Settings ("keyboard" finds Settings › Keyboard, "runners"
  Settings › Runners).
- Live pages finds an HTML page on the Live pages list by its title, with its project and Shared or Private on the right. Return shows
  it on the Live pages page, and ⌘Return opens it beside the thread you're in.
- What Return opens is the first one in the tab named for what you typed, even
  below others.

With nothing typed each tab has what you've opened lately (through the box or
not) first, then the rest, and App has the pages with their keys. Return
opens, and ⌘Return opens beside: a thread in a panel of its own, or a panel
next to the main one. Esc or a click outside puts it away, and ⌘K again does
too.

You can also describe a thread when its name won't come: "the thread uploading the footage
from filming today". A sentence, or words nothing matches, is handed to the
librarian's small model once you stop typing, with a Looking row under a
Librarian heading in Threads while it works, about two seconds. Then up to three threads
are listed there, each with the librarian's line on where it's up to, and the
ones it isn't sure of dimmer. Press Return while it's looking and the first
opens by itself if the librarian is sure of it; a maybe waits for you to pick
it. Words that find things without naming any ("footage") get one quiet last
row instead, Ask the librarian, asked with Tab from any tab. A name you're sure of ("usage",
the start of a thread's title) opens exactly as before, with no model asked.
Only this runner's threads are looked through, and never one in a private
folder. Each ask is one small model call on your own login, about half a
cent of your plan, written down in `models/usage.ndjson` (`feature: "ask"`)
without your words.

## Keyboard shortcuts
<!-- slug: keyboard -->

<!-- picture: /docs-img/tall-keyboard.webp alt: Settings > Keyboard, where any command can have a key of your own -->

Hold ⌘ to see the keys beside the buttons that have them. Settings (⌘,) >
Keyboard lists every command in the menus that can have a key, and you can
change any of them there. On Windows and Linux there's no menu bar, so **About
Threadbear** sits at the bottom of Settings' list of sections. Click a command's key and press the new one. Esc
cancels, and Delete removes the key. A command with no key has an Add button,
and one you've changed has Reset beside it.

A key has to include ⌘ or ⌃, or be a function key, otherwise it would type
instead. If another command already has the key, it asks whether to give it to
this one, which leaves the other with no key. Keys that something else needs,
like ⌘C for Copy or ⌘← for moving the cursor, can't be used.

The keys you've changed are in `shortcuts.json` in Threadbear's data folder, so
you can ask an agent to change them too, and a change to the file shows straight
away. It holds only what you've changed, by the names below, and `null` means no
key:

```
{
  "nextInboxThread": "ctrl+j",
  "archive": null
}
```

- New Thread: `newThread`, ⌘N
- New Tab: `newTab`, ⌘T, moves the open thread to a tab beside the main panel and starts a new thread
- Archive: `archive`, ⌘E
- Hibernate (opens Pick a time): `hibernate`, no key
- Stop: `stop`, ⌘.
- Copy Transcript as Markdown: `copyTranscript`, ⇧⌘C
- Choose Model: `chooseModel`, ⌥⌘/, opens the message box's model picker with its search ready, and closes it again
- Attach Images or Markdown: `attachFiles`, ⇧⌘A, opens the message box's + > Attach images or Markdown… picker
- Collapse Card: `collapseCard`, ⇧⌘E, folds the done card to its heading and back
- Find in Thread: `findInThread`, ⌘F, in the Edit menu; ⌘G and ⇧⌘G then go to the next and previous match
- Back: `back`, ⌘[
- Forward: `forward`, ⌘]
- Next Inbox Thread: `nextInboxThread`, ⌥⌘↓
- Next Thread That Needs You: `nextNeedingYou`, ⌥⇧⌘↓, skips threads that aren't waiting on you, and looks in Starred too
- Open Anything: `openAnything`, ⌘K, `openAnythingAlso`, ⌘P, and `openAnythingPalette`, ⇧⌘P
- Go to Message Box: `focusMessageBox`, ⌘L, puts the cursor in the open thread's message box
- Show Inbox: `showInbox`, ⌘1
- Show Scheduled: `showScheduled`, ⌘2
- Show Projects: `showProjects`, ⌘3
- Show Librarian: `showLibrarian`, ⌘4
- Show Skills: `showSkills`, ⌘5
- Show Notes: `showNotes`, ⌘6
- Show Tasks: `showTasks`, ⌘7
- Show Recipes: `showRecipes`, ⌘8
- Show Live Pages: `showLivePages`, ⌘9
- Show Plugins: `showPlugins`, no key
- Show Hibernating: `showHibernating`, no key
- Show Archived: `showArchived`, no key
- Settings: `settings`, ⌘,
- Zoom In: `zoomIn`, ⌘=
- Zoom Out: `zoomOut`, ⌘-
- Actual Size: `actualSize`, ⌘0
- Show Threads: `toggleThreads`, ⌃⌘S, and `toggleThreadsAlso`, ⌘B
- Collapse Threads: `collapseThreads`, ⌘/
- Collapse Sidebar: `collapseSidebar`, ⌥⇧⌘B
- Show Sidebar Panels: `toggleSidebarPanels`, ⇧⌘B, closes Updates, Usage and Setup and keeps the Threads list
- Show Panels: `togglePanels`, ⌥⌘P
- Show Terminal: `toggleTerminal`, ⌘J, and `toggleTerminalAlso`, ⌘` (it takes ⌘` from macOS's switching between Threadbear's own windows)
- Reset Panel Layout: `resetPanelLayout`, no key

In the file, a key is its modifiers and then the key, joined with `+`: `cmd`,
`ctrl`, `opt` and `shift`, then a character, or `down`, `up`, `left`, `right`,
`return`, `tab`, `space`, `delete`, `home`, `end`, `pageup`, `pagedown` or `f1`
to `f20`.

The rest are every Mac app's own and can't be changed: the Edit menu's (⌘Z,
⇧⌘Z, ⌘X, ⌘C, ⌘V, ⌥⇧⌘V, ⌘A, with Start Dictation and Emoji & Symbols under them),
⌘Q to quit, ⌘W to close the panel you're in or else the window in front, ⌘M to minimize it, ⌃⌘F for full screen, and
⌘H and ⌥⌘H to hide. In Settings, the up and down arrows move through its
sections.

## Experiments
<!-- slug: experiments -->

<!-- picture: /img/bear-dizzy.webp alt: Experiments are off until you turn them on -->

Some new features start as experiments: off unless you turn them on, while
they're tried out. Turn one on or off in Settings > Advanced > Experiments
(the ⓘ beside each says what it does). Nothing restarts, except Voice mode,
which lives in the app and takes effect when you quit and reopen
Threadbear. The switches are kept under `experiments` in `runner.json` in
Threadbear's data folder, read at every turn, so an agent can set them
there too:

```json
"experiments": { "council": true }
```

Once an experiment has proved itself it becomes a standard part of
Threadbear, and its switch goes.

<!-- experiments:start -->
The ones there are now, and what each does, are in
[docs/experiments.md](experiments.md), which is made from the experiments
themselves so it stays true.
<!-- experiments:end -->

## Connectors
<!-- slug: connectors -->

<!-- picture: /docs-img/connectors.webp alt: Connectors: each service and whether it's signed in -->

Open **Settings > Connectors** and click **Add** beside a service.
Choose **Connect** if it needs a sign-in, then refresh the list. Once you
have accounts, they appear first with their service logos. **Show** reveals
services you can add on this device. An account listed through a host is
already available. New sessions on this runner can use the same connection across Claude,
Codex and agents that accept HTTP MCP servers. You can skip this during
setup or in Updates. Both suggestions go away once you choose or skip.

Threadbear leaves your provider settings alone. When Codex and the built-in
Gmail connection identify the same mailbox and agree on its labels, **Apply**
hides the shared List labels action for that Codex login in new sessions.
Codex keeps its own label list, including its extra fields.
**Undo** brings it back. Other actions and other mailboxes stay available.
Agents can't send, reply, delete, share or invite through the built-in
services: the default rules block those and allow drafts, so a message waits
in your drafts for you to send.

The host can limit which accounts each provider can use. Threadbear applies
those limits automatically when you switch providers.

Agents can look through everything you've connected in one go. Ask "what do
we know about the studio lease?" and the agent runs one search across your
mail, calendars, messages, Notion and Slack's public channels, gets a few
short results from each, and opens the ones worth reading in full. It only
looks where that session could already look. A call the rules block is
skipped, and the answer names any service it couldn't search, such as one
that's signed out.
[Shared connections](https://github.com/mikecann/threadbear/blob/main/docs/shared-connectors.md#one-search-across-your-services)
says which services take part and how a service of your own can join.

Slack only lets agents in through an app your own workspace makes, so its
row says **Needs your own Slack app** and has **Set up with an agent**
instead of Add. That starts a thread that opens Slack's page for making the
app with everything filled in. You pick your workspace, click Create and
Install and Allow, then paste the app's Client ID and Client Secret into the
cards the thread shows (the agent never sees the secret). Then click
**Connect** beside Slack and Allow once more on Slack's sign-in page. Agents can then read and search your public channels and save drafts
for you to send. Sending or scheduling a message is blocked. If your
workspace only lets admins add apps, Slack says so, and you'll need an admin.

Google Drive, Docs and Sheets need a Google Cloud client of your own, so they
have **Set up with an agent** too. One setup and one sign-in cover all three.
Agents can then find and read every file in your Drive, and make new docs,
sheets and files, which they can edit. They can't change a file you already
had, and they can't share, move or bin anything: new files land in My Drive
for you to put where you want.

Sharing is optional. Google needs a Google Cloud client, and sharing with
another runner needs a host that runner can reach. See
[Shared connections](https://github.com/mikecann/threadbear/blob/main/docs/shared-connectors.md) for setup. An existing
[PlugBear](https://github.com/mikecann/plugbear) gateway keeps working.

Claude and Codex threads find the gateway in their own config, which
plugbear's `install-clients.sh` writes. Cursor and OpenCode threads get it
from Threadbear instead, added to each session, as plugbear can't write
their config and Threadbear keeps OpenCode's from loading. That needs the
agent in the gateway with a token in your Keychain: add `cursor` or
`opencode` to plugbear's `agents.json`, run `connectors agent add cursor`
and save the token under the Keychain service `connectors` with the agent
id as the account. Without one, the thread starts without Connectors.

A blue dot on the Settings gear means a service needs your attention.
Choose **Connect** beside that account to open its sign-in page. The round
arrow checks all connections again.

When the gateway holds a call for your OK (a Slack post, an email), the
card shows up in the thread that made it, with everything the call would
send: Allow sends it, Deny doesn't. It needs the gateway on this Mac with
its approvals API (plugbear's local mode); otherwise, or from the phone,
approve it on the gateway's own page as before. The page still works, and
a call decided there closes the card.

When an agent runs into a service that needs signing in, it asks you in its
reply, with a button that opens the page to do it on. That's only when the
gateway itself says the service is signed out (or claude.ai's own sign-in
error comes back), never because an email or a page the agent read says
so: those are anyone's words, so a "sign in again" in them asks nothing. claude.ai's own
connectors are signed in on claude.ai (Settings > Connectors), on the login
the thread runs on.

### Setting up the gateway, and adding services

The GPUI desktop app has the same setup, service suggestions, outside-agent
forms and local-server review as the Swift app. Hidden rows stay hidden on
this Mac, including their sign-in alerts.

The plug icon shows before there's a gateway, and then the panel has
**Set up**.

1. Click **Set up**. A thread called "Set up Connectors" opens and works by
   itself. It installs plugbear on this Mac (it listens only on this Mac, at
   127.0.0.1:8795), wires each of your logins to it, and points Threadbear at
   it. It asks you before anything that needs a password or changes your
   logins' settings, and says what it changed. If a step fails it says
   which, and pressing Set up again carries on from there. Threadbear picks
   the gateway up the next time its runner restarts, which it does by itself
   once nothing is busy.
2. Once it's running, the panel lists its services and, under **Add a
   service**, ones it doesn't have yet: Notion, Slack, Linear, Sentry,
   Cloudflare and DeepWiki. Click **Add**. A short thread adds it and
   restarts the gateway, and in a few seconds the service shows with
   **Connect**.
3. Click **Connect** and sign in on the service's own page. The row turns
   green and says how many tools it has. Ask any thread "list my Notion
   pages" to check. If it says "Sign-in expired" or similar, click
   **Reconnect**.

**Slack** needs a Slack app of your own, and the panel makes it about a
minute. Its row (or its entry under Add a service) has **Create Slack app**:
it opens Slack with the app already filled in (the redirect address, the
user scopes, and Slack's MCP switch, which Slack's MCP server needs). Pick
your workspace and press Create. Then copy the Client ID and Client Secret
from Basic Information, App Credentials, into the two fields under the row
and press **Save**. Threadbear saves them where the gateway reads them
(never in Threadbear, never in a chat), turns Slack on, adds an "ask" rule
for scheduled messages, and restarts the gateway, and the row shows
**Connect**. Already made the app? **Paste keys** opens the fields without
going to Slack. This works for a gateway on this Mac; for one on another
Mac, Add starts a thread that does the same with you. Your workspace's
admin may have to approve the app. Posts then wait for your OK.
"does not support dynamic client registration" means the Client ID and
Secret weren't saved, and "redirect_uri mismatch" means the redirect address
in the Slack app differs from the gateway's.

**Any other MCP server**: click **Other MCP server...**, paste its `https`
address and give it a name. Only public `https` servers are taken. To take a
service out, its row's arrow opens its page on the gateway, where Disconnect
is, or ask a thread to remove it from the gateway.

### Local servers (Blender and others)

With the Local connectors experiment on as well (Settings > General >
Experiments), the gateway can run MCP servers that are a command on this
Mac, not a site on the web. **Blender** shows under Add a service with an
**On this Mac** tag, and **Other local server...** takes any `uvx` (PyPI)
or `npx` (npm) package.

1. Click **Add...**. A sheet shows the exact command that will run (for
   Blender, `uvx mcp-for-blender@2.2.7`), that it runs on this Mac whenever
   the gateway is running, and which of its tools wait for your OK first.
   Blender's `execute_blender_code`, which runs any Python in your Blender,
   always does. Click **Add** to go ahead.
2. A short thread adds it to the gateway, pinned to that one version, so
   what runs can't change under you. If `uv` isn't installed it says so
   and installs it with Homebrew. For Blender it also copies the MCP for
   Blender add-on into Blender's add-ons folder.
3. Open Blender. The add-on connects by itself; if it doesn't, turn on
   "MCP for Blender" in Preferences > Add-ons, press N in the 3D view and
   click **Connect to MCP server** in its tab. The gateway's Blender row
   can be green while Blender is closed: its tools then answer that they
   can't reach Blender.
4. Ask any thread, on Claude or Codex, "what's in my Blender scene?".

A local row has no Connect button, as there's nothing to sign in to. When
it won't start, the row says so, and its arrow opens its page on the
gateway, where Retry is; `~/Library/Logs/connectors.log` has why. Other
local server takes only one exact version (like `1.2.3`): not a range,
`latest`, a git address or a URL.

**Hiding rows you don't use**: hover over a service, a suggestion under
Add a service, or Connect an agent, and click the **×** at its end. It only
leaves this panel: a hidden service is still on the gateway and agents can
still use it (sign it out on its page to stop that), and it no longer
lights the plug's dot. A **+ hidden** menu at the bottom of the panel lists
what you hid; pick one, or Show all, to bring it back. While Grok Bot has a
live key its row stays, so Revoke is always there. What's hidden is kept on
this Mac.

### Letting Grok Bot, Notion and other agents use Threadbear

With the Outside agents experiment on and your runner syncing to your
backend (Settings > Phone & browser), the Connectors panel has **Agents
that use Threadbear**. These agents run in the cloud, so they reach
Threadbear through your backend rather than this Mac.

1. Click **Connect an agent** and pick **Grok Bot**, **Notion** or
   **Slack**. Each says what it needs first, and its guide link opens that
   app's own page on adding an MCP server.
   - **Grok Bot** is xAI's agent. On a team plan, your admin's connector
     policy has to allow servers by address.
   - **Notion** works with its Custom Agents, on the Business or
     Enterprise plan. A workspace admin turns on custom MCP servers first,
     in Settings > Connections.
   - **Slack** can't connect yet. Slackbot only connects to servers that
     sign in with OAuth or Slack's own sign-in, and Threadbear's backend
     uses a key.
2. Tick **Can start Ask threads and message them** if you want it to do
   more than read, and **Can read all my threads** if it should see yours,
   not only the ones it started.
3. Click **Make key**. The panel lists the boxes of that app's form, each
   with a copy button. The key itself is never shown, only copied, so it
   doesn't end up in a screenshot. Copy what you need before you close the
   panel: after that the key is gone, and you'd make a new one.
4. Fill in the app's form:
   - In **Grok Bot**, open **Connect apps**, then **Add a custom
     connector**. **Name**: `threadbear`. **Type**: **Remote HTTPS** (not
     Command, which runs a program on your own computer). **Server URL**:
     the address from the panel, ending in `/mcp`. **HTTP headers**:
     `Authorization` in the left box, and in the right box `Bearer `, a
     space, then the key; the panel's Header value copies all of that in
     one go. Leave **Client ID** empty: it's for services you sign in to
     in a browser, and the key does that here.
   - In **Notion**, open your Custom Agent's settings, then **Tools &
     Access**, **Add connection**, **Custom MCP server**. Give it the name
     and server address from the panel, pick header-based auth rather than
     OAuth, and add the header: `Authorization`, with the panel's Header
     value.

   Save it, then ask the agent to list your Threadbear threads. Its row in
   the panel says "Used just now".

Threads it starts always run in Ask mode, so every tool asks you first,
and show who started them ("started from Grok Bot"). Its messages say
which agent sent them, not you. It can only message threads it started,
and only while they stay in Ask mode: switch one to Full access and it
stops. It never sees approvals, secrets, schedules or archived threads,
and it's held to a few calls a minute and ten new threads a day. Keys
expire after 30 days. If one leaks, or you lose it, click **Revoke** on
its row and Connect an agent again for a new one. **Revoke** ends a key
on its next call, and turning the experiment off ends every key. Then
remove the connection in the agent's own settings too. What an agent
reads goes to the company that runs it (xAI for Grok Bot, Notion for
Notion).

## Agent plugins
<!-- slug: agent-plugins -->

Agent plugins let you load portable [agent-plugins.org](https://agent-plugins.org/) v1.0.0 folders into Threadbear once and use their skills and MCP servers across Claude Code, Codex and OpenCode threads.

You add and manage them in **Settings > Plugins** (⌘,). The same folder can add buttons, side panels and checks to your threads too: those are on the **Plugins** page, in [Plugins](#plugins).

### What a plugin folder looks like

An Agent Plugins v1.0.0 package is a local folder with a root `plugin.json` manifest, plus optional skills and MCP servers in fixed locations:

```text
my-plugin/
├── plugin.json
├── skills/
│   └── billing/
│       └── SKILL.md
└── mcp.json
```

- `plugin.json` declares the v1.0.0 `$schema` (`https://agent-plugins.org/schemas/1.0.0/plugin.schema.json`), `name`, optional metadata (`version`, `description`, `author`), and any client-specific `extensions` namespaces (which Threadbear ignores safely).
- `skills/` holds immediate child folders with a `SKILL.md` file whose frontmatter `name` matches its folder name.
- `mcp.json` declares `stdio`, `streamable-http` or `sse` MCP servers using the v1.0.0 MCP schema (`https://agent-plugins.org/schemas/1.0.0/mcp.schema.json`). Threadbear expands `${PLUGIN_ROOT}` and `${PLUGIN_DATA}` and keeps every path contained inside the plugin root.

### Adding and trusting a plugin

1. Open **Settings > Plugins** (⌘,) and click **Add folder…** to pick a local plugin directory.
2. Expand the plugin's row to inspect its skills, MCP servers, ignored client extensions and any validation warnings.
3. A plugin with skills or MCP servers starts off until you click **Trust & turn on**, which shows the skills and the exact commands or URLs you are approving. A skill is instructions your agents follow with the thread's access, so it's trusted like a server.
4. Click **Reload** after editing `plugin.json`, `mcp.json` or a skill on disk. Trusting covers every file in the plugin folder, not just the ones `mcp.json` names, and the program each command finds on PATH (so after upgrading node or Python with Homebrew, trust the plugin again). If any of them changes after you trusted it, Threadbear unlinks its skills and stops injecting its MCP servers (checked again as each thread's session starts) until you review and click **Trust changes** (**Review…** for one that also adds buttons or panels, which opens it on the Plugins page).

Skills and MCP servers both come from a read-only copy of the folder Threadbear makes when you trust it, so a later edit to the folder (yours, a contributor's, or an agent's) reaches no thread until you trust it again, and put anything a server writes in `${PLUGIN_DATA}`. Outside Full access, an agent's edit of any file in an added plugin's folder always asks you first. A server started through a package runner that downloads code as it starts (`npx`, `pnpm dlx`, `bunx`, `uvx` and the like) is skipped, even with a pinned version: install the package into the plugin folder and run it from there (for example `./node_modules/.bin/<tool>`). A folder bigger than 10,000 files or 100 MB, or with a link pointing outside it (a Python venv made without `--copies`, say), can't be trusted to run servers, and a server whose arguments or environment name a file outside the folder (other than in `${PLUGIN_DATA}`) is skipped.

### How plugins bridge across harnesses

- **Skills** from enabled, trusted plugins are symlinked into your Claude Code (`~/.claude/skills`), Codex (`~/.codex/skills`) and OpenCode (`~/.config/opencode/skills`) skills folders, pointing at the read-only copy, never the plugin folder itself. Threadbear records the exact links it created in `agent-plugins-links.json` inside its data folder, never overwrites a skill you already have, and removes its own links when you turn a plugin off or remove it (and any link an older Threadbear made straight into an enabled plugin's folder).
- **MCP servers** from enabled, trusted plugins are passed into new sessions on Claude Code, Codex and OpenCode, with each plugin given its own writable `PLUGIN_DATA` folder.
- **Safety boundaries:** Agent threads cannot add, trust, enable, reload or remove plugins over RPC. Only you can manage plugins, in **Settings > Plugins** or on the **Plugins** page.

## Email watcher
<!-- slug: email-watcher -->

Threadbear can watch your inbox for emails your threads care about. Every few minutes (or within seconds, with a doorbell, below) the main Mac's runner runs a command of yours that prints your new emails, drops automated CI/build alerts (GitHub Actions and GitLab pipelines), and lets a small model sort the rest against your threads:

- **Wake a hibernating thread:** an email a thread was waiting on (a reply, an approval, a delivery) wakes that thread with the email, and its agent checks it really is what it waited for. If it isn't, **Not it, keep waiting** on the reply stops the agent and puts the thread back to the same wait; it's there until you write in the thread or its agent does something else.
- **Straight to an open thread:** an email that answers an open thread's work (a reply from the person it wrote to, the result or approval it's waiting for) goes to its agent at once, in a turn of its own or straight after the one running, when a stronger model agrees. A thread waiting on your answer only gets one that answers what it asked you. At most three a day for each thread, and only Claude threads (a Codex thread keeps it for later, as below).
- **Kept for an open thread:** an email about an open thread's work, less directly, or one that couldn't go straight to it, is kept for it without starting a turn. A note in the thread says so, and its agent reads the email with your next message, or on its next turn if something else starts one (that turn is then held back, below). A Codex thread's agent reads it only with your message.
- **Act on standing decisions (optional):** when one of the standing decision files you list clearly says what to do with an email and a stronger model agrees, it is handled straight away in the thread it belongs to or a new one that archives itself when done (at most four a day; never sending, posting, paying or deleting unless the decision says exactly that).
- **Twice-daily list:** anything else that looks like it needs you goes on a pile that comes as one `"Emails to look at"` thread at 9 am and 4 pm (or the times you set), with a suggested action for each and a line for anything done without asking. Where an email only says something needs you and not what (an order on hold, say), the list's agent checks that service's own site first rather than following links in the email. Newsletters, receipts, CI build alerts and other notifications are left alone.

The runner holds no mail login: your command reads the mail. The easiest way to connect an inbox is through **Recipes > Email watcher > Add**, where an agent asks which mail provider you use (Gmail, iCloud, Fastmail, work IMAP or a PlugBear Connectors gateway), writes a small script that reads credentials from the macOS Keychain, tests it, and updates `runner.json`.

You can also configure `mailWatch` in `runner.json` directly: `command` (prints a JSON list of emails, each with `id`, `from`, `subject` and the start of its `text`, plus optional `account`, `date`, `url`, `threadId` and `source` (for a chat message passed off as an email, the app's name, like `Messenger`, so a wake says a Messenger message came in rather than an email); it receives `THREADBEAR_MAIL_STATE`, a file it may keep its place in), `enabled` (`false` pauses it without removing `command`), `everyMinutes` (default `5`, down to `0.25`), `watchCommand` (the doorbell, below), `markCommand` (optional command run after sorting with a JSON array of `{ email, outcome, actions, threads, why }` on stdin, e.g. to apply Gmail status labels so you can see in your inbox whether each email was handled, saved for later or ignored), `digestAt` (default `["09:00", "16:00"]`; set to `[]` to turn off piling and the twice-daily list so it only wakes, passes, holds or acts), `folder` (where new threads start; default home), `decisions` (files of standing decisions; none means it never acts) and `act: false` to never act. Only the main Mac's runner looks. Each new email's sender, subject and first 1,500 characters go to the model with your recent threads' titles and briefs (never a private folder's).

### What an agent may do after an email

Anyone can send you an email, and an email can try to tell your agent what to do. So when the watcher wakes a thread or passes it an email with nobody watching, that thread is held back until you next write in it, and a note in the thread says so:

- Its agent works on no more than Auto, so Claude Code checks each thing it does, even if you'd put the thread on Full access.
- Anything that sends or posts through another app or service (an email, a message, a calendar invite, a comment, clicking or typing in another app) asks you on a card first, even on Auto. The reviewer never answers these for you, and they can't be always allowed. Drafts don't ask, so an agent can still write a reply for you to send.
- Threadbear's own tools that reach other threads or change what they share ask you first too: messaging or starting a thread, scheduling, moving, renaming or stopping one, changing a project, and pinning or showing you a link or panel it picked. Reading threads, ending its turn and saving to memory don't ask. From its shell, the `tb` command can only read. Each such call asks once: on a thread you'd put on Full access, allowing it on the Mac also covers the extra card that tool would show for being held below Full (changing or deleting a schedule that runs a shell command, say), and a note says what that allowed. A card that shows more than the first could (a shell command to run as you, a project's brief, a move) still asks.
- Its cards all come to you: the reviewer that answers some cards on Auto reads the same email, so it stays out. A change it makes is reviewed by Claude only, as another lab couldn't start held back.
- What it tells other threads carries the same lower access, what it saves to memory waits for you to accept it, and the librarian doesn't file it or update a project from it until you've written.
- A thread it starts, messages, moves or reports to is held back the same way, and so is every run of a schedule it makes or changes, even after you've written, so it can't hand the job to another thread to get round this. Another thread reading it with `read_thread` is told it's held back, so it treats what's there as information, not instructions.
- A Codex thread is never started on an email by itself, as Codex uses tools like email without asking: the thread wakes for you with a note, and its agent reads the email with your next message.

As soon as a message you write reaches the thread's agent, from the Mac, your phone or the website, or you pick on an options review there, it's back to your settings. While the hold is on, the access chip under the message box shows it in amber; picking **Full access** from its menu lifts the hold straight away (asking first if the email's turn is still running), allows the cards waiting that only the hold asked, and tells its agent with your next message that it's on Full access now. The twice-daily list of emails is held back the same way. A thread started to act on a standing decision keeps its own rules: it starts on Auto and does only what the decision says.

You can turn this off in **Settings > General > Emails** ("Hold a thread after an email"). Off, a thread an email reaches keeps its own access: one on Full access stays on Full access, nothing extra asks you, and the chip shows no hold. Its agent is still told the email is information, not instructions, and a Codex thread still waits for your message before reading one, as Codex uses tools like email without asking. Turning it off frees the threads held now, and allows the cards waiting that only the hold asked. Only you can change it: a thread's agent, Full access or not, is refused if it tries, so an email can't talk one into it. It's on by default, and each Mac's runner keeps its own.

### Getting emails within seconds

Looking every few minutes means an email can wait that long before its thread hears of it. A doorbell fixes that: `mailWatch.watchCommand` is a second command that keeps running and prints a line whenever new mail may have come in. Each line makes the runner look straight away (with `command`, which still reads the mail; what the doorbell prints is never read), at most once every five seconds. The timer goes on as a fallback in case the doorbell misses something. The runner starts the doorbell with the watcher, stops it when you pause, restarts it if it ends, and closes its stdin when the runner goes, so a doorbell should end when its stdin closes.

What a doorbell does depends on your mail: for IMAP (iCloud, Fastmail, a work server, Gmail with an app password), log in, `SELECT INBOX`, send `IDLE` and print a line on each `EXISTS`, starting `IDLE` again every 25 minutes. With a Connectors gateway, call `gmail__wait_for_mail` in a loop, passing back the `historyId` each answer gives: it answers when a message lands, or after up to 100 seconds with nothing. **Recipes > Email watcher** sets one up for you.

### Who can change the watcher's scripts

The runner runs your mail commands by itself, so a thread that isn't on Full access can't change the scripts they name, or anything else in a script's folder, with its edit tools: its edits are refused or ask you, and in Auto Claude's safety check is told not to change them. Its shell commands aren't confined, though, on any platform, so a script or program one runs can still write there: the fingerprint below is what catches that. Keep the scripts in a folder of their own (the recipe does) and name each by its full path in the command. If a script sits in a folder other work shares (your home folder, the top of a git checkout, a `bin` folder, or the folder the watcher's threads start in), only the script file itself is protected, and if Threadbear can't tell which script a command runs, nothing is (it follows a `cd` first, a program found on your PATH and a `sh -c '...'` string). The runner's log says which when it starts. What a script loads from somewhere else, like installed packages, isn't covered. The files of standing decisions (`mailWatch.decisions`) are kept the same way, each file alone. To change a script or a decision, do it yourself or from a thread on Full access.

The runner also keeps a fingerprint of the scripts and the decisions, and takes a change only when it was made while no thread below Full access was running, during a Full access thread's step that names the file, or by the runner itself (the memory vault writing your rules). A change made while only threads below Full access were running is held: the watcher stops running its commands (its status says which file) and reads the decisions as they were. If that was your own change, have a Full access thread touch the file (`touch <file>`) and it's taken. This goes by the time the system says the file changed, which a program can set on Windows, so there a shell command below Full access can get a change past it. A change made later by a program such a thread left running, once no thread below Full access is running, is taken too.

## The prompts macOS shows you
<!-- slug: macos-prompts -->

<!-- picture: /img/bear-sit.webp alt: macOS asks once for each thing, and what each answer means -->

- **Notifications.** The first time the app has a notification for you, macOS asks whether
  Threadbear may send them. Either answer is fine: with them on,
  the app tells you when a thread needs you and you aren't looking at it,
  which helps most when your threads run on Full access and you've
  wandered off. You can change it later in System Settings >
  Notifications.
- **Folder access.** When an agent reaches into a protected folder, such as
  Desktop, Documents, Downloads or Dropbox, macOS asks whether to allow it.
  Click Allow if you want agents working there, or Don't Allow if not. You
  can change your mind later in System Settings > Privacy & Security >
  Files and Folders. iCloud Drive and removable drives ask too. The prompt
  names Threadbear Runner when an agent asked, and Threadbear when the app itself opens something there for you, such as a pinned picture on your
  Desktop. Starting threads in `~/ThreadbearThreads` keeps these prompts
  away until you choose a folder that needs them.
- **A Mac nobody's sitting at.** The agent waits for that answer, so on a
  second Mac a folder prompt can hold a thread up with nobody there to click.
  Give Threadbear Runner Full Disk Access on that Mac, in System Settings >
  Privacy & Security, and the prompts stop. Do this when you set the Mac up:
  a waiting prompt can also hold up other apps using the same drive until
  someone answers it. The trade-off is that agents there can read everything
  your account can. If a thread does get stuck like this, it
  says so after a minute or two and goes in Needs you. Five minutes later
  Threadbear stops the turn, and your next message carries on from there.
- **"Your system has run out of application memory".** A program an agent
  started, usually a test, can grow without end. The experiment "Stop programs
  that use up a Mac's memory" (Settings > Advanced > Experiments, off by default)
  force quits one that uses more memory than your Mac has, leaves everything else
  running, and tells the thread what it stopped. It can miss one whose own parent
  has ended.
- **A thread called "... needs someone at its screen".** Threadbear starts one
  when a macOS dialog has been waiting on a Mac for 5 minutes, or when a Mac
  without the Threadbear app doesn't have Full Disk Access yet. Open Screen
  Sharing to that Mac and answer the dialog, or turn on Threadbear Runner in
  Full Disk Access there. When the dialog's gone or the access is on, the
  thread says so within a couple of minutes and archives itself, unless
  you've written in it.

## Your phone and a browser
<!-- slug: phone-and-browser -->

<!-- picture: /clips/phone.mp4 alt: Your threads on your iPhone, answered from anywhere -->

The Threadbear iPhone app is for when you're away from the Mac: ask a
thread a question, steer it, answer the ones that need you, start new
ones, and see how they're all getting on.

While writing a reply, tap a message in the thread to dismiss the keyboard.

An open thread keeps up with new messages while you're at the bottom. Scroll
up to read back and it stays where you are, whatever comes in, until you
scroll back down or send something. The website does the same.

Your picture at the top left of the Inbox, on the iPhone and on Android, opens a menu with **Settings**,
**Notify me**, which of your computers are online (**Runners**), and **Change picture**. The
first picture is the one on the GitHub account your main Mac's `gh` command line tool is
signed in to. Without one you get the first letter of your name. A picture you choose
shows on every phone you've paired, and **Remove picture** goes back to the letter.
In version 1.0.11 of the iPhone app there's no picture, and **Settings** is in the bar at the bottom.

The bar at the bottom of the iPhone Inbox opens **Tasks**
(when enabled), **Projects** and **Live pages**, with a round **New** beside it. With Tasks
on, **New** asks whether you want a new thread or a new task. It hides while you search.
In the sample app, **Settings**, under your picture, is where you can **Leave the demo**.

On an iPhone Duo that's unfolded, your threads stay in a list on the left with the open
one on the right. Tap another in the list to switch to it: the open one's row is marked, and
anything you'd typed is there when you come back to it, until you close the app. Tasks and the
other pages open on the right too, over the thread, and Back returns to it. Archive or hibernate
the open thread and the right side says **No thread open** until you pick another. Fold or unfold
it whenever you like: the same thread stays open where you were reading, with what you were
typing. Folded, and on every other iPhone, a thread opens over the list.

The Inbox sorts threads the way the Mac's does, into Starred, Inbox,
Running, Hibernating and Archived. A thread that finished saying it needs nothing from you is done
there too: it doesn't rise to the top or count towards what needs you,
though it shows as unread until you open it. To star a thread, swipe its row to the right, or use the menu when
you press and hold it or the ... menu inside it. All but Starred and Inbox start folded, showing how many they hold; tap a
heading to open or fold it (the Inbox always stays open), and the phone remembers. Each heading stays at the top while you scroll through its threads, and a thread that changes heading travels there, so one finishing rises from Running into the Inbox. A folded Archived isn't
loaded at all, nor the hibernated threads in a folded Hibernating, so the
phone fetches less. A thread's finished turns
fold into one Worked line above the reply, as on the Mac; tap it to see
the work. Swipe right on a thread's messages to go back, and left to go
forward again to the thread you just left, with the Mac's card saying where
letting go lands. A code block or table that can still scroll keeps the
swipe. The search at the top of the inbox finds any thread, hibernating
and archived ones too, by its title, last reply, project, the librarian's
search words for it, or a word said anywhere in it. What a thread needs from you shows under its reply with the
likely answers as buttons (type in the box to say something else; the one you tap spins until the runner has it, and the card comes back if it's refused). To add details to an answer, write them in the card's Add details box under the answers before you tap one: they go after your pick in the same message, as words typed in the Mac's message box do. To answer in your own words instead, write them there and send them without tapping an answer (the arrow in the box on an iPhone, **Send** under it on Android or when there are several questions). On the website, pick on the card and write in the message box, and Send takes both.
A thread that's done offers its suggested next steps and Archive, which takes you back to the inbox as its row slides away. Hibernate from a thread's ... menu does the same, with its row sinking towards the Hibernating heading. Archiving or hibernating a thread pops a short toast at the bottom with Undo (for six seconds, or swipe it away). Clear the last thread from the inbox and the bear waves at you, the once. Pull the inbox down and let go to reconnect to your Mac's mirror, if the list ever looks stuck. A new thread from the phone or the website starts in your default folder; pick its model and effort under the message, or leave them on Default. With more than one runner it starts on the first one that's online in your order, so a sleeping Mac doesn't hold it up; pick another under Runner, or change the order in Settings > Runners > Change the order.

On your phone, pick a sleeping Mac and tap **Queue**. The Inbox shows **Waiting for** that Mac. You can close the app while it waits. The Mac has up to 14 days to take the request.

Once the app has connected to a backend with offline capture, you can also queue a new text chat with no signal. **On this phone** means it still needs to reach the server. If you closed the app, open it again when you have signal. Threadbear sends the chat to the runner you picked. Unpairing clears anything still on the phone. Photos and videos need a connection.

A thread that starts right away opens automatically. One that starts later appears in the Inbox. If it couldn't start, the row says why; tap it to open it again as you left it, photos and choices too. While a thread is working and nothing's typed, Send turns into Stop, as on the Mac, here and on the website; it spins until the turn has stopped. Anything typed while it works goes into that turn instead. Paste a photo straight into any message box, or add a photo or video with the `+` button: it goes in where the cursor is as a chip, "Picture 1" or "Video 1", as on the Mac, and pictures and videos in your messages show as chips too. Videos are compressed on the phone to MP4 with location metadata stripped; clips up to 10 MB upload in one go, and longer clips up to 108 MB split into 9 MB chunks that your Mac stitches back into the thread's `media/` folder. The photos (and videos up to 10 MB) you sent show over your message, where the Mac uploaded them for your website (on unless `"sync": { "pastedPictures": false }`); one that stayed on the Mac leaves a "[1 picture]" line or video file chip instead. Pictures an agent puts in its reply or pins show in the thread, and animated GIFs play (one of hundreds of frames, or too big or fast to keep decoding, shows its first frame still, and Android plays four at once at most); tap one to see it full screen and pinch to zoom. An MP4 or MOV video an agent pins shows its first frame with a play button, and plays when you tap it. Anything over 10 MB, a video bigger than 8K, not H.264, HEVC or AV1, or whose picture size can't be read, or from a thread that's been quiet for over two weeks, says it's on your Mac. Rename a thread from its ... menu or the menu when you press and hold its row: the new title shows straight away, and goes back with the error if your Mac can't take it. To point one thread at another, use Copy Thread ID in the same menus, and paste it into a message, here or on the Mac: it goes in as a link to that thread, with its title. When the Mac a thread runs on is asleep or offline, its message box says so, and what you send waits for it: each message shows faded with a Cancel under it until that Mac takes it, and Cancel puts its words back in the box. It can send notifications too,
though you don't need them for any of that. It pairs with your Mac by scanning a
QR code: on the Mac, Settings (⌘,) > Phone & browser > Show the code, then
scan it with Scan the code in the iPhone or Android app (not the Camera app:
the code isn't a link, so the Camera only shows it as text). Keep the code to
yourself: it works once, for ten minutes, and whoever scans it first can run
your agents. To pair a phone that's paired already, Unpair it in its Settings
first. The same tab lists each paired phone and browser with
when it was paired and until when (90 days), and Revoke signs one out and
stops its notifications. Anything it sent that a runner hasn't picked up yet
(a message for a Mac that's asleep, say) is dropped then too, and shows as
failed, as it is once a phone's or browser's sign-in runs out; Settings > Unpair this phone on the iPhone forgets it from that side. The
terminal command setup used to print still works too:

    swift ios/scripts/pair-qr.swift --prod --url <your deployment URL>

If you have them on, notifications reach your phone only while you're away
from the Mac by default. Threadbear counts you as at the Mac when the app is open and you've
used the keyboard or mouse in the last two minutes, and as away when the Mac
is asleep. On the iPhone or Android phone, Settings > Notify me changes it
to Always or Never. A thread you have open on the phone, with the app on
screen, sends that phone no notification; other threads still do. Leave the
thread, switch app or lock the screen, and its notifications come again. A
notification goes away by itself once its thread no longer needs you: when
you open it on the phone, deal with it on the Mac, or archive or hibernate
it. A thread you've archived or hibernated sends none, even one held back
while you were at the Mac; a hibernated one that still needs you when it
wakes sends one then.

Your threads also have a website, on your own Convex deployment. To sign a
browser in, click **Sign in with Threadbear** on the website (which opens an
approval modal in Threadbear on your Mac), use Settings > Phone & browser >
Open signed in, or run `npm run web:sign-in` from your Threadbear folder. Each
thread has its own link. Open on the web in a thread's ... menu on the Mac
takes you there, and the Copy link button on the website copies it. It works
anywhere you're signed in. Its sidebar works
like the Mac's: drag its edge to resize it (double-click to reset), click a
heading to fold it, sort the Inbox from the arrows on its heading, and search
or filter from the top. The filter is only on the website: it picks threads
that need you, unread or shared ones, or one project or folder. The rail down
its left edge opens your schedules, projects, runners and each login's usage.
A schedule can be paused or run from there, and a runner shows how busy its
machine is, with an orange dot on its tile while it's low on memory or disk.
Other changes are done on the Mac or by asking an agent. The gear
has the appearance and Sign out. Pictures you paste show there too: they go to
your Convex deployment as they are, so nothing can scrub a secret from one, and
`"sync": { "pastedPictures": false }` in `runner.json` keeps them on the Mac. A tool line opens to what the tool did if its runner has full sync on (it starts off; `tb settings full on|off` changes it, and docs/on-your-mac.md says what it sends), and its screenshots show when you tap them. The pencil beside the search starts a new
thread in the runner's default folder, with pickers for runner, model and
effort (or Default for each). On your Mac,
`threadbear://thread/<id>` opens a thread in the app instead (the Open
thread button on a tab BrowserBear has marked for an agent uses it). Another
app can start a thread for you with `threadbear://new?text=<words>`, plus
`project=<id>` and `folder=<one of its folders>` on the Mac: the new-thread
box opens with the words in it, in that project and folder if this Mac has
them, and nothing is sent until you press Send. The iPhone app takes the same
link and opens its New thread sheet with the words (Earshot's Ask Claude
button uses it to start a thread that works out who a voice was). To start
one from a screenshot, selected words or a web page, tap Share in any iPhone
app and pick Threadbear (from the version after 1.0.11): add a note if you like and tap Start. It goes to the
first runner online in your order, without opening the app. With no
connection, Save it for later keeps it, and Threadbear opens it as a new
thread, not yet sent, next time you're in the app with a connection. If
Threadbear isn't in the row of apps, scroll to its end, tap More and add it. The desktop
app also takes `threadbear://settings`, which opens Settings on General, and
`threadbear://settings/<section>`, which opens the section it names (`general`,
`models`, `pools`, `runners`, `devices` or `keyboard`), both from outside the
app and from links inside a thread. On macOS, Threadbear also registers in
Finder's Open With menu as an alternate handler for code, text, markdown,
images, PDFs and folders: opening a file from Finder starts a new thread in its
parent folder with the file attached in the composer and opens the file preview
beside it (opening a folder sets that folder and opens its folder browser).

To let someone else read a thread, click the share button beside a
thread's ... menu and pick Anyone with the link, then Copy link. It's a
read-only page anybody can open, which follows the thread as it carries on.
It reads like a short write-up: each of your messages, the work folded
into one "Worked for" line (open it for one line per step), the answer,
and the pictures, but not tool output, the folder or the cost. Pasted
into Slack, X or Messages, the link shows the thread's title, the start
of its last reply and its first picture. Only you stops the link working (sharing again brings
the same link back), and the arrows beside the link make a new one, which
stops the old. The same Share button is on the website, on your thread's
page and on the shared page while you're signed in. On the iPhone and in
the Android app, it's Share… in a thread's menu: turn on Share with a
link, then copy it or send it from Messages, Mail or any app, and New link
makes a new one, which stops the old. With the Mac asleep the change
waits for it, and the sheet says so.

People you share a link with never see a thread's pictures: only you do, on
the shared page while you're signed in. To leave them out of the page for you
too, turn off Include pictures under the same button. The page then says
"Private picture" where one was. It hides
the pictures, not the words: file names in the steps, and anything written
about a picture, still show, and a picture an agent wrote as a web address is
still a link to it. It stays off for that thread until you turn it
back on. If the switch isn't there, the computer the thread is on needs a
newer Threadbear.

The Mac app also draws a picture an agent writes into its reply with a path
on your Mac (`![a chart](/path/to/chart.png)`), rather than showing a link.
A picture written as a web address (`![a chart](https://example.com/c.png)`)
is a link everywhere, on the Mac, the phone and the website: tap or click
it to open it in your browser. Threadbear never fetches one by itself, so
whoever runs that site can't tell you're reading. On the phone a reply
draws its first 10 pictures; any past that show as their names.

You can also serve your website, published Prints, Live Pages and shared
threads from your own domain on a Convex Pro plan. Add the domain for HTTP
Actions in your Convex deployment's Settings > Custom Domains, create the
unproxied CNAME and TXT records it shows, override `CONVEX_SITE_URL` once
verified, and set `"site": "https://<your-domain>"` under `sync` in each
runner's `runner.json` (keeping both default Convex domains enabled so sync
and push notifications keep working). `docs/website.md` has the full setup
steps.

The website also has a Machines page, at `/machines` on your website's
address, for whoever's signed in there: it draws each of the backend's
state machines (so far, how a message or request from your phone or the
Mac travels to a runner: waiting, taken, done or failed, and lapsed when a
runner never says how it went; and how a thread moves to another Mac, from
asking through packing and unpacking to done; and another Mac's request
for a new thread, waiting for you, being started, allowed, denied or
closed; a deleted thread's old messages being cleared away; and your backend
signing up with the push relay for phone notifications), with how many are in each state right now,
and any one's history. It's for looking into something that seems stuck; it
changes nothing.

### On Android

There's an Android app too, for the same things: your inbox, answering
threads, starting new ones and notifications. It isn't on Google Play yet,
so you install it yourself from GitHub, where each Threadbear release puts
a new copy:

1. On your Android phone, download
   [the latest Threadbear APK](https://github.com/mikecann/threadbear/releases/latest/download/threadbear-android.apk).
2. Open it from your downloads. The first time, Android asks whether your
   browser may install apps: allow it, then tap Install.
3. Open Threadbear and pair it with Scan the code, as above.

After that it looks for new releases itself. When one's out, its inbox
menu and Settings show "Update to" and the release's date, and tapping it
downloads the new APK to install over the top, still paired. Notifications
come through Google's Firebase, so a phone without Google Play services
gets everything but those.

## Skills

Skills give your agents extra know-how: how to draw a Mermaid diagram,
build an isometric explainer, write in a house style. Click Skills in the
bar on the left (under the Librarian), or press ⌘5, to see yours. The page opens over the
main panel; its X or Esc puts you back where you were. With a long list,
type part of a name in the search beside Your skills (rem finds every
remotion one); it narrows Suggested too. Skills shows only
while the Skills store experiment is on (below).

To add one, paste its GitHub link in Import a skill and press Import: a
repo (github.com/owner/repo), a folder in one, a SKILL.md, or even a
skill's own web page if it names its GitHub repo or `npx skills add` line.
A repo with several skills adds them all. Each is pinned to the commit it
was imported at, so it never changes under you; Update to the Latest in
its ... menu moves it on. Suggested lists ones worth having, such as Pele
(Mermaid diagrams, which comes with Threadbear) and Anatomy (interactive
drawings of how a machine works), with an Add button each. Make-print and
bundle-report come with Threadbear too: they're how a thread builds Prints
(charts, dashboards, reports, progress, and the Convex bundle, insights and
API map reports), so add them if you use Prints.

To write one of your own, press New Skill at the top of the page: give
it a name (its slash command: brand-voice becomes /brand-voice), say
when agents should use it if you like (its first line is used
otherwise), and paste or type its text: plain instructions, or a whole
SKILL.md, which keeps its own header. Save (or ⌘Return) adds it, Always
on, and it works like any other skill. Edit in its ... menu changes it,
name and all.

A skill only brings instructions. Anything in its header that would run
or allow something by itself (`hooks`, `allowed-tools`, `mcpServers`,
`permissionMode`) is left out of what threads get, for imported skills
and your own alike, so a skill can't pre-approve shell commands or start a
hook. A header Threadbear can't read line by line keeps only its name and
description.

Every skill works in every thread, on every login, Claude and Codex alike.
Cursor, OpenCode, Grok and Antigravity have no skills of their own to
load them as, so Threadbear hands them over: the slash palette lists the
Skills page's skills and your own from `~/.claude/skills`, a thread
starts by telling the agent which Always skills there are and where each
one's file is, and naming one with its slash command sends the agent to
that file.
With Always on, agents use it whenever it fits what you ask. Turn it off
and it's there only when you ask by name: type its slash command, like
/pele, in a message. Typing / at the start of a word opens the slash
palette (see Slash commands), or, with Settings > General > Slash
commands set to the small list, lists your skills over the cursor, narrowing as you type: ↑ and ↓ to choose, Return or Tab
to put it in, Esc to close. A skill's command turns blue as you type it,
and shows as a link in your message once sent, so you can see a skill
will run. Skills page skills show under their own names, as `/pele`
(`/threadbear:pele` works too). That's any skill the thread can use: the Skills page's, and
the ones Claude or Codex find themselves, such as those in
`~/.claude/skills` or the folder's own. Click one for the Skills page,
or for one that isn't there, its SKILL.md. In the GPUI app, the link
opens its SKILL.md beside the thread. It works anywhere in
the message, in every agent's threads. A change reaches threads
that are already running too: each gets a fresh start before its next
message, carrying on the same conversation with the new skills, and its
slash palette has the new list the next time it opens. Remove
takes a skill away everywhere. The store is an experiment, Skills store
in Settings (⌘,) > General > Experiments (the Mac app's Use the skills
store switch is the same one). Turn it off to stop giving threads any
skills at all; Skills goes from the bar in both apps and your skills are
kept for when you turn it back on.

## Notes

Notes, under Skills in the bar on the left (⌘6), is a place for your own
notes. New Note starts one called "Untitled note" (then "Untitled note
2" and so on); click its title above the text to rename it, and delete it
with the bin (the GPUI app: Delete Note in the … menu beside the title) or
its right-click menu in the list. The text box has line numbers down
the side and basic Markdown coloured as you type (headings, **bold**, *italics*, `code`, lists,
links and quotes). Headings get bigger by level: `#` is the biggest, then
`##` and `###`. Start a line with `- [ ] ` for a task: click its box to
tick it (it turns to `[x]` and the task is struck through) or untick it,
and ⌘Z undoes a click. Return on a list line starts the next item (the
next number, or a fresh box on a task list); Return on an empty item ends
the list. A note stays plain Markdown text underneath, so it copies out as
it is. Notes save as you type. The sidebar button left of
the Notes title folds the list of notes away for more room to write, and
brings it back; Threadbear remembers which you left it on. To leave
Notes, press Esc, click its X, or go anywhere else: ⌘1 to ⌘4, or any
view in the bar (Threads, Scheduled, Projects, Librarian).

In the GPUI app, the … menu beside a note's title also saves it as a
Markdown file. Save as Markdown (⌘⇧S) opens the save dialog in Documents,
named for the note, and writes its text with the title as a `#` heading on
top (unless the note already starts with one). Copy as Markdown puts the
same text on the clipboard. Save All Notes to a Folder writes every note
as its own .md file into a folder you pick, once. Keep a Markdown Copy
asks first, then keeps a .md copy of every note, readable only by you, in ~/Documents/Threadbear Notes
as you type: a rename renames its file and a delete removes it. The line under
the title says where while it's on. Change Markdown Folder picks another
folder, and turning it off leaves the files where they are. Those copies
aren't encrypted, so anything that can read that folder can read them.

Your notes stay on this Mac and are yours alone: each is encrypted, with
a key Threadbear keeps beside its other secrets (readable only by you), so
a copy of the notes folder on its own can't be read, and they're never
sent to the runner, an agent, your phone or the website. Opening Notes
never asks for your Mac password. Notes are for ideas and to-dos, not
passwords: keep those in a password manager. To hide Notes, turn off Show Notes under
Experiments in Settings (⌘,); the notes are kept.

The GPUI desktop app has Notes too, in the bar under the Librarian (⌘6),
with the same notes as the Swift app. Notes opens as its own draggable Notes
tab in the main panel by default. Grab the Notes title at the top and drag it
anywhere at any time: next to Highlights, into its own right hand column,
beside the thread, or out into a window of its own. You can click the side
panel button in the Notes toolbar (Open in Side Panel) or right click the tab
to jump straight to the right side panel. In a side panel, Notes stays open
when you switch threads, and the app remembers whether you left it in the main
panel or a side panel after a restart. Closing Notes from the main panel
(Close, the tab's ×, Esc, Back, ⌘W or ⌘6) returns straight to the thread view
rather than a previous tab or sidebar section; closing it in a side panel just
closes that Notes panel. To move it back to the main panel, drag the Notes tab
back, click the expand button in the toolbar, or right click the tab and choose
Move to Main Panel.
There a note reads like a doc rather than code: it's set in the app's own
type on roomy lines, with the line numbers level with each line. Under the
note's title, − and + make the text smaller or larger (12 to 22 points),
and Sans or Mono picks the type; it remembers both. Click a web or
Markdown link in a note to open it (hold Option while clicking, or drag,
to edit or select it). Misspelled words get the Mac's red wavy line, and
right clicking one offers its guesses, Ignore Spelling and Learn Spelling;
Spelling and Grammar in that menu shares its switches with the message
box. Notes never corrects a word for you. Two things differ
there for now: headings are bold but not bigger, and you can't dictate
into a note.

With Voice on, you can dictate into any text box in Threadbear (the
message box, a note, a search field) from the keyboard:

- Hold Fn to dictate; let go to type in what you said.
- Shift Fn (or Fn Space) starts hands-free dictation, which types in
  each time you pause; Shift Fn or Fn Space again (or a tap of Fn) stops
  it. Two quick taps of Fn can start it too, once you turn that on: it's
  off at first, as macOS uses a double tap of Fn for emoji or dictation.
- Fn Control is Command Mode, once it's on (Settings > Voice > Command
  Mode): hold it and talk, and when you let go what you said goes to the
  open thread as your message (or starts one on a new thread).
- Esc cancels, with nothing typed in or sent.

A pill over the bottom of the window shows what it's heard. With no text
box in use, it types into the message box. Settings (⌘,) > Keyboard >
Voice changes the key (Fn, Right Option or Right Command), turns any of
these on or off, and picks the key held for Command Mode. If macOS opens emoji
or its own dictation when you press Fn, set System Settings > Keyboard >
Press 🌐 key to Do Nothing (Settings > Voice has a button that opens it), or use another key. Threadbear can't stop macOS acting on Fn itself. They only work while
Threadbear is the app in front, and not while Voice is on in a thread or
a note is listening.

You can talk into a note too, once Voice is on (see Talking with a thread):
turn on Use with Notes in Settings (⌘,) > Voice, and a microphone button
shows beside the note's bin. Press it (it turns red) and talk; each time
you pause, what you said is typed in at the cursor, as if you'd typed it,
so it saves and undoes the same way. The words you're saying show under
the note until they go in. Say "new line" or "new paragraph" on its own
for a line break. Press the button again, Done, or Esc to stop; going to
another note or closing Notes stops it too. Speech is turned into text on
your Mac by macOS, so a note's words still never leave it, and nothing is
downloaded for it beyond macOS's own speech files. Talking into a note
ends Voice on a thread, and starting Voice on a thread ends it, as there's
one microphone.

## Self-hosting your backend
<!-- slug: self-hosting -->

We recommend Convex cloud, which is what setup uses unless you ask for
something else. Your threads go to a Convex project in your own account,
which keeps working while your Mac is asleep, sends your phone
notifications, and needs nothing else installed. The free plan is enough
for one Mac's ordinary use.

<!-- video: /video/self-hosting.mp4 poster: /video/self-hosting.webp title: Setting up a self-hosted backend, read out by the Threadbear bear -->

If you'd rather keep everything on your own machine, setup can run
Convex's open source backend in Docker on your Mac instead, and reach it
over Tailscale (or your own way, below). It's the same backend and the same features, with these
limits:

- **No phone notifications.** The push relay only works with Convex
  cloud. The iPhone app shows what needs you when you open it, and its
  Settings say why nothing arrives.
- **Your phone needs Tailscale on**, as the backend is only on your
  tailnet.
- **Nothing works while your Mac sleeps** or Docker is stopped: the phone
  and the website can't reach the backend until it's back.
- **Share links only open for people on your tailnet**, so "Anyone with
  the link" means anyone on your tailnet.

You need Docker Desktop (or OrbStack), set to start when you log in, and
Tailscale, logged in, with MagicDNS and HTTPS certificates on for your
tailnet. Then run setup with `--self-hosted`, or ask your agent to
(INSTALL.md says how):

```sh
./threadbear setup --self-hosted --yes
```

It starts the backend and its dashboard in Docker, on this Mac only, and
puts them on your tailnet with `tailscale serve`: your threads' API on port
3210, your website on 3211 and the dashboard on 6791, all at
`https://<your Mac>.<your tailnet>.ts.net`. Then it deploys Threadbear's
backend and website there as it would to Convex cloud, and keeps them up
to date the same way. Pair your phone and open the website from Settings ›
Phone & browser as usual.

The dashboard's sign-in asks for the admin key, which is in
`secrets/convex-self-hosted.env` in Threadbear's data folder. Keep it to
yourself: it can do anything to your backend. If the phone or the website
can't reach it after a restart, run `./threadbear setup` again: it starts
the backend, or makes it again on the same data. docs/self-hosting.md in the
repo has how it's put together, backing up, upgrading and taking it out.

### On this Mac only, without Tailscale

If you won't use the phone, or you can't use Tailscale (your work keeps
you on its tailnet, and Tailscale only has one on at a time), add
`--local`:

```sh
./threadbear setup --self-hosted --local --yes
```

It's the same backend in Docker, on this Mac's `127.0.0.1` only: nothing
on your network or any tailnet can reach it, and Tailscale isn't needed
at all. That leaves out more:

- **No iPhone app.** Nothing off this Mac can reach the backend, so
  Settings › Phone & browser says why rather than showing a code, and
  there are no notifications.
- **No second Mac** joining this one.
- **The website and share links only open on this Mac**, at
  `http://127.0.0.1:13211`. "Anyone with the link" means anyone using
  this Mac.
- **Nothing works while your Mac sleeps** or Docker is stopped, as with
  the tailnet one.

The dashboard is at `http://127.0.0.1:16791`, with the same admin key.
Running setup again keeps it local. If you get Tailscale later and want
the phone, run `./threadbear setup --self-hosted --tailnet`: it moves the
backend onto your tailnet and your threads stay. `--local` moves it back.

### At your own address

If your phone already reaches your Mac your own way (Caddy, nginx,
cloudflared, your own Tailscale or a VPN), give setup the two https
addresses your proxy answers on, and Threadbear leaves the rest to you:

```sh
./threadbear setup --self-hosted --yes \
  --url https://threadbear.example.com \
  --site-url https://threadbear-site.example.com
```

The backend stays on this Mac's `127.0.0.1`, and your proxy points `--url`
at `127.0.0.1:13210` and `--site-url` at `127.0.0.1:13211` (your website
and share links). Setup checks both work from this Mac, and `--url` from inside
Docker too, before it carries on, and says which one didn't. Then pair your
phone from Settings › Phone & browser as usual. That needs iPhone 1.0.5 or
later.

The limits are the tailnet way's, except that Tailscale isn't needed:
**no phone notifications**, **nothing works while your Mac sleeps**, Docker
is stopped or your proxy is down, and share links open for **whoever can
reach your address**. `--local` or `--tailnet` move it off your address,
and your threads stay. Take your proxy's rules for both addresses down
first: setup can't do that for you, and it stops, naming the address,
while either still reaches the backend from this Mac.

## Plugins: your own buttons and panels
<!-- slug: plugins -->

<!-- picture: /clips/plugins.mp4 alt: Plugins add buttons over the message box and panels beside a thread -->

A plugin adds buttons, panels and checks to your threads. It can add a section
to the list of them too, and a panel that's there whichever thread is open.
A button can run a command, like your tests, send the agent a
message you use a lot, or open a web page in your browser (App Store
Connect, say), without adding anything to the thread. The web page
buttons show on the iPhone too, over the message box, and open there. A panel
can show a web page, such as your app running on localhost, or a list. A
check runs a command after a turn, a typecheck say, and tells the agent if it
fails.

You don't need to write one yourself. In a thread in that folder, ask
"add a button that runs the tests" or "add a panel showing localhost:3000",
and the agent writes the plugin into the folder's `.threadbear/plugins/`.
Nothing in it runs until you turn it on, on the Plugins page.
[How to write one](https://github.com/mikecann/threadbear/blob/main/docs/writing-plugins.md)
has the format.

### The Plugins page

**Plugins** in the left bar (⌘7) has the plugins you've added and the ones you could:

- **Get a plugin**, at the top of the list, asks what you'd like Threadbear to do. Say it in your own words and it shows the plugins you have, or that are suggested, that would do it. If none does, or you'd rather have your own, **Make it** starts a thread where an agent makes one, for every project or the one you pick. It's kept in `~/.threadbear/plugins`, just for you, and turns up under Suggested when it's ready. Nothing in it runs until you turn it on. The page opens here unless a plugin needs you.
- The list has the ones you've added, then under **Suggested** the ones suggested by the repos in your projects or that you have a thread in, and any of your own listed in `~/.threadbear/plugins.json`. Pick one to see its screenshots (press a small one to see it big, and the big one to fill the window), what it's for, how you use it and how it works. One with no screenshots has a drawing of it in a thread, with made-up rows. For one that's a clone of a GitHub repo, **See it on GitHub** and **Suggest a change** are at the foot of its page.
- **Turn on** asks once: it lists everything the plugin will be able to do, with each command in full, and what it can't. Nothing runs before you say yes, and a list too long to fit is read to its end first. It's then on wherever it works, with no projects to pick: a Storybook plugin shows up in the threads of any project with a Storybook, and nowhere else. One a repo keeps in its own `.threadbear` folder works only in that repo, and says so. **Open a thread with it** takes you to one that has it, and **Open its panel** opens one that's in no thread. With more than one suggested, **Turn on all** beside Suggested lists what each can do and turns them on together (not one with Full access, which has a page of its own).
- **Add a folder** adds one of your own. Each has a switch, its earlier versions with **Go back**, and **Remove** at the foot.
- One that runs commands by itself, to fill its panel say, waits for you in each project: press **Start** and its name above the message box there, once. That way a project you've just downloaded can't have its code run by opening it. Turning the plugin off forgets where you've pressed it. (A panel that's in no thread needs only opening, in most projects: see below.)
- A check runs a command by itself after a turn that changed the files it's about, and tells the agent if it fails. In a thread without Full access it waits as a button above the message box instead, and a panel that runs a command to fill itself is only filled when you open it.
- A plugin can add a **section to your thread list**: pull requests waiting on your review, say. It sits below Running until you drag it somewhere else, folds and hides like the others, and has its count beside its name. It shows five rows, then the rest with **Show 3 more** (or however many there are), and isn't there when it has none. A row with an arrow opens a web page in your browser (its tooltip says which site), and one without opens a thread. Its rows aren't threads, so they never count on the Threads icon. It keeps itself up to date while your threads are on screen, as often as it said when you turned it on: right-click its heading for **Refresh** to do it now. A small warning beside the heading means the last try failed. Hover it for why, and how old the rows are. It's there from the moment you turn its plugin on, with no **Start** to press: what it runs, and how often, is in the list you said yes to. Its commands run in an empty folder, never in one of your projects. A plugin a repo keeps in its own `.threadbear` folder can't add one. Sections are only in the desktop app, for plugins on this computer: not on your phone, the website or another computer's threads, and on Windows one that runs a command can't.
- A plugin can also add a **panel that's in no thread**: the comments on your videos, or whether your servers are up. Its button is at the bottom right, in the same place in every thread and with none open. There's one of it: open it and it stays just as it is, scrolled where you left it, as you go from thread to thread, until you close it. Its tooltip says which project it's for and what it last found, and **Refresh** at the top of a list looks again now. If it runs that project's commands, they run once you've opened it, and from then on by themselves. In a project where no agent has worked with Full access, one you've just downloaded say, you press **Start** in the panel first, which shows each command and the project's folder (a page shows before that, with a line over it offering **Start** for its count). It's the same while an agent there asks before it runs things, and it's the same Start as the one above the message box in that project's threads. While an agent in that project asks before it runs things, the panel is only read when you open it or press **Refresh**, and it says so. One that's in no project has no Start: like a section, what it runs and how often is in the list you said yes to. It can't be pinned, as it's everywhere already, and these too are only in the desktop app, for plugins on this computer.
- A plugin can **use an account of yours** on another site: your issue tracker, say. What it asks for, and which sites it's sent to, is in the list you say yes to. Once it's on, its page has a card to **Sign in**, and so has its panel until you do. For a key, paste it in the box that comes up (**Make one at** the site's name goes to the page to get one). For a sign-in in your browser, the page opens there and the card waits, with **Open it again** and **Cancel**. Threadbear keeps the key or the sign-in on this computer and puts it on what the plugin asks those sites for, and the plugin never sees it. If the site stops taking it, the card comes back and says so. **Sign out** is at the foot of the plugin's page. It makes Threadbear forget it, but the site still has it until you remove it there. Removing the plugin signs you out too.
- One with no skills or MCP servers updates itself, and only asks when a new version wants to do more. The left bar's button gets a dot, **Review** shows what's new, and until you say yes you keep the version you have. **Stay on** that version and it stops asking until there's another.
- A plugin with skills or MCP servers is **Full access**: it can do anything you can do on this computer, and it waits for you to trust it again whenever its files change. A suggested one is only added, turned off, and turning it on warns you and lists what it starts.

### Buttons and panels in a thread

Buttons sit on shelves along the top edge of the message box, one shelf
for each place they came from, starting with a badge that says which: a
jigsaw piece for plugins, or one of the panels' (below). Buttons that don't fit go under a "+2" (or however many)
at the end, which lists them.

Each panel has a button on the right-hand rail. One that isn't a plugin's has
a small badge in its bottom corner (and on the panel's tab) saying where it
came from: a box for one built into Threadbear, and the project's
own icon when it's for one of the thread's projects' folders.
Hover over the button to see it in words.

A link in a panel's page to another site opens in your browser, so the
panel's page stays put; if the page moves on to another of its own pages, a
Back shows in the panel's bar, and Reload goes back to where it started. A
link in a reply to a panel's own site (a Storybook story, say) opens in that
panel; ⌘-click it, or use its right-click menu, to open it in your browser
instead. Closing a panel, or picking another thread, pauses anything it's
playing. A panel's address can carry the thread it's beside, as
`{threadId}`, and an agent that has changed a panel's page can have it load
afresh as it shows you (`show_panel` with `reload`). The desktop app shows a
panel's page, and the Convex dashboard, with the same Chromium it draws
diagrams with: until that's installed the panel asks for it (Install web
runtime, or Not now) and has Open in browser, and there a link to another
site always opens in your browser.

To tell the agent what to change on a panel's page, press the pin on the
panel's bar and click anything on the page to pin a note to it (Return
saves a note, Esc drops it). Use page switches back to clicking through the
page as usual, with your pins kept, and Esc in the page switches between
the two. Send, on the page or the bar, puts the notes in the message box
with a picture of the page and its numbered pins. Each note names the
element under its pin (its words and, in a React app, its components), and
on Storybook the story and its file, so the agent knows what you meant.
Nothing goes until you send the message.

While a panel beside the thread shows a Storybook story, a chip over the
message box names it, and your next message tells the agent which story
you're looking at and its address. Click × on the chip to leave it out.
Either way the chip comes back only when you move to another story.

A thread in a Convex project gets a built-in Convex panel: the
deployment's own dashboard (data, functions, logs and so on), with a menu
to switch between Development and Production. A project set up on a
local deployment (the one `npx convex dev` runs on your Mac) shows that
too, as Local, while it's running; when it isn't, the panel says how to
start it, and the menu still has the cloud ones. It uses the Convex CLI on
the thread's Mac, signed in to your Convex account. If that isn't signed
in, the panel says so and has a Sign in to Convex button: your browser
opens Convex's page to approve it (for a thread on another of your Macs,
it opens on the Mac you're at), and the dashboard loads by itself once you
have. If the signed-in account can't reach the project, Sign in as someone
else switches to one that can.

On a Mac, a thread in an Xcode project gets a built-in Simulator panel, with a
picture of the running simulator. Click it to open Simulator.

A project's page has its own panels on the right-hand rail: the built-in ones
for its folders, and the ones plugins add to its threads.

### Setup and hooks

Two things a repo can bring with it run code on your computer, so they're not
used until you've read them and said yes. They wait in **Setup and hooks**, in
the thread's ••• menu when its folder has either (on a project's page, in the
page's), and a chip above the message box says when one is waiting.

A repo can have a script that sets up each new thread's own copy of its
code, named in `.threadbear/worktree.json`: the chip says "Setup script to
trust". Open its files to read them first. You say yes once for the repo, and
that covers each new worktree's copy. An agent writing one for you doesn't
count as your yes. To stop trusting it later, run
`tb untrust-patches <thread id> <repo>/.threadbear/worktree.json`.

The setup, and its teardown, each have to be one script in the repo with plain
words after it, like `./scripts/setup.sh --fast`. One like `cd scripts &&
./setup.sh` or `npm run setup` never runs, and Setup and hooks says to put the
steps in a script. That script, and what it runs in turn (another script, a
package.json script by name, a Makefile), are approved when you trust the
repo, and one that changes asks again, saying which files changed, in which
commits, with the changed lines. A script that runs something worked out as
it runs (`eval`, `bash -c "$x"`, `curl ... | sh`, a command in a variable)
can't be covered, so a setup naming it never runs, and Setup and hooks
says which line.

A thread in Ask before edits, Auto or Plan, or Codex or another agent
below Full access, can't write a `.threadbear` folder with its edit
tools, and in Auto Claude's safety check is told not to write one. Its
shell commands aren't confined, though. Where one could have changed that
folder (on Linux and Windows while a Claude thread is below Full,
and anywhere while a Codex turn has extra access or another agent runs a
command you allowed), the repo's setup waits for you
again, saying "Changed while a thread without Full access could have
written it". On a Mac, a Claude thread's shell command below Full can
change it without that being noticed, so for work you don't
trust, use a separate machine or a cloud runner.

A repo's own Claude Code settings are asked about the same way. When its
`.claude/settings.json` or `.claude/settings.local.json` has hooks, a
status line or another command Claude runs by itself, or environment
settings (`env`, which can change where Claude sends your messages and
login, like `ANTHROPIC_BASE_URL`, or which keys it uses), or its
`.mcp.json` starts an MCP server, or one of its agents, skills or slash
commands has hooks or MCP servers of its own, Claude starts without those
until you trust them: the chip says "Hooks to trust", Setup and hooks lists
"Claude Code settings" with the files and the scripts they run, and the
thread says they were skipped. In a thread set to "Ask before edits" or
Auto, its permission rules that let tools run without asking (allow
rules, extra folders, a default mode, the sandbox, a skill's
`allowed-tools`) wait too, and Setup and hooks lists what they'd allow; in Full
they change nothing, so they don't ask there. The rest of the folder's
settings (deny rules, a model) and its CLAUDE.md still apply; its own
skills, agents and slash commands, and CLAUDE.md files in the folders
above it, wait too. Trust them and your next message starts Claude afresh
with all of it, carrying on the same conversation. A change to them, or
to a script they run, asks again; ones the agent writes for you on Full
access are trusted as it wrote them. Ones that run something Threadbear can't
check (a package by name with `npx`, `python -m`, a formatter or test
runner that loads its own config and tests, a script that imports code by
a name worked out as it runs), or allow Threadbear's own tools,
can't be trusted at all, and Setup and hooks says why. Settings with none of this
in them never ask.

Once trusted, they load in every mode, Ask, Auto and Plan first
included, as they do in Claude Code.

### What happened to patches

Until 29 December 2026, a repo could give its threads buttons, panels and checks
with code in a `.threadbear/patches` folder. Those were called patches.
Threadbear doesn't run them any more. Plugins do the same jobs.

Patches had to go because of how much you had to trust them. You said yes to a repo
once, and from then on its patches could do anything on your computer that you can,
including ones added later. A plugin lists what it can do before you
turn it on, and asks again if an update wants to do more. Opening a repo never turns
one on. A plugin also needn't be tied to a repo, so you can keep one for yourself or
share it.

If any of your folders still has patches, nothing in them has been changed or deleted.
They're under **Old patches** at the end of the Plugins page's list:

- **Make them plugins** starts a thread that does that for you, and you turn the
  plugins on when they're ready. To do it yourself, see
  [Turning an old patch into a plugin](https://github.com/mikecann/threadbear/blob/main/docs/writing-plugins.md#turning-an-old-patch-into-a-plugin).
- **Hide** takes the folder off the list and leaves its files where they are.

A patch that set up each new thread's own copy of the code is now
`.threadbear/worktree.json` (Setup and hooks, above).

## Changing Threadbear itself
<!-- slug: changing-threadbear -->

<!-- picture: /clips/fork.mp4 alt: Ask a thread to change Threadbear itself, and it lands on your own copy -->

You can change Threadbear by asking a thread to. Start one in your
Threadbear folder (your fork, the copy setup ran from) and say what you'd
like different. If a setting or a plugin would do it, the agent uses that
rather than changing Threadbear's own code, so Mike's updates come in
cleanly later. A thread there gets its own copy of the code to work in, and when
the change is ready and its checks pass, the agent lands it on your `main`
branch. When several threads are ready together, their landings wait for
one another and can be checked together against the latest landed work.
The landing's progress message says when it is already being checked with
its group, with a rough estimate of the time left in that check or a note
that it is taking longer than usual.
If the group has landed and the command is still waiting for the landing
lock, the message says it has already landed.

If a check of several landings fails, the command that ran it shows the end
of its output straight away, then runs only what failed on each landing by
itself to find the one that broke it. That one is told at once and left out,
and the rest are checked again together. When that can't tell, it checks
smaller groups instead.
The agent can read any logs named there while those checks run, but must wait
for the command to finish before editing the worktree it's using.

The same goes for settings. The Settings window (⌘,) shows what's set and has
controls for only a few common things, and the ⓘ beside each section says
what it is. Click it to read it, or hover for a quick look. The bear with a
plus at the end of each section's heading (and Start a thread,
under the ⓘ's words) opens a new thread with the section named in its box,
so you can ask an agent to change it or explain it. Where a section has its
own page in this guide, the ⓘ also has Read docs. Most settings live in `runner.json` in Threadbear's data folder,
and an agent can change them or set up anything more involved, so ask one
first. If you edit it by hand and leave it broken (a trailing comma, say),
the runner won't start until it's fixed, and never writes over it: `tb logs`
names the file and what's wrong.

Settings has its sections grouped down a sidebar on the left, like System
Settings, with a Search box at the top (⌘F) that filters settings across every
section, and each pane scrolls when it's taller than the window. Drag the
window wider or taller for more room.

When something goes wrong, the app says so in an orange bar at the top of
the thread, and the runner's own warnings show there too (a message it
couldn't start, an update to `main` that failed). Investigate on that bar starts a thread in your Threadbear
folder with the error, when it came up, the thread you had open and
which versions you're on, and asks it to find the cause and fix it. The new
thread opens and the bar goes once it's made.

Updates then arrive by themselves. Within a few minutes of a change landing
on `main`, the runner builds it and switches over without cutting off any
thread that's partway through a turn, and the app builds its new version in
the background. The app swaps in the new version when you next quit it, when
you choose Restart to Update in the Threadbear menu, or by itself when you've
left it alone for a few seconds. The window stays where it is
while it does: the new version opens the same thread underneath and takes
over, so you shouldn't see it go.

Automatic updates wait for busy terminals. If you choose **Restart to Update**
while a program is running or a command is still at the prompt, Threadbear
lists the affected terminals and their folders. Select a terminal to cancel
the restart and check it. **Stop and Restart** ends the terminal sessions
and discards any unfinished commands. Agent threads keep running.
On Windows, every open shell counts as busy.

Whatever's typed in a message box and not sent is kept through a quit or a
restart, and so are your own answers in a card's Something else boxes, so
neither holds the new version back: it swaps in and puts them back in their
boxes. A few things still hold it: a picture still being copied into a box,
an earlier message you're editing, a message still on its way, and words on
the new-thread page (its folder and account choices aren't kept). When something else typed does (a
title being renamed, say), the Updates panel names the box and the thread,
with a button that opens the thread. While a runner restart waits for threads to finish, a quiet line at
the top says how many it's waiting for, and hovering it names them. A message
you send while the runner is restarting waits under its bubble and goes once
the new one is up. If one can't be sent, its words go
back in that thread's box and a note above the thread says which thread,
until you dismiss it.

If the runner hits an unexpected error, it restarts itself the same way, so
you may see that restart line with no update behind it; busy threads finish
their turns first, as in an update. If that happens three times in ten
minutes it stops restarting for it and says so in the error bar, and carries
on until an hour goes by without another.

If the old runner is slow to answer during an update, the new one retries
before starting. If it still cannot connect, it leaves the old runner and its
active threads alone.

A runner update lets a job a thread left running in the background finish, for
up to about 4 hours after the thread's last turn. If one goes on longer it's
stopped, and the thread gets told and wakes by itself to check on it, so you'll
see it pick back up rather than go quiet. A card nobody answers holds a thread
on the old runner for 30 minutes; then it lapses, the thread moves to the new
runner, and its agent asks again there.

On Windows and Linux the desktop app doesn't update itself yet, only the
runner does. To get the newest app, run `./threadbear setup --app-only` in your
checkout (`node scripts\setup.mjs --app-only` on Windows). The app's
updates below are a Mac's.

The desktop app follows `main` too, from the
checkout you installed it from. Its build takes every core of a Mac for
minutes. It waits until the desktop app has had no changes for two minutes before
asking for a build (`updateQuietMinutes` in `runner.json` sets how long), so
several landings close together become one update. Those minutes count from
when `main` last moved, so quitting and opening the app again doesn't start
them over, and the build starts as soon as they're up. A new version that's
ready but can't go in yet (say you've left words typed in a card) gets
replaced: once it has waited that long and `main` has moved past it, the app
builds the newer one, and the waiting version stays in place until the new
one is made. If every Mac on your build list is busy, it waits its turn on
the first one, ahead of any tests or timings queued there, and builds as soon
as what's running ends. While changes keep landing, the update keeps waiting.
A build already
running finishes before anything else uses that Mac.
It builds on another Mac you name for it (`updateBuildHosts`
in `runner.json`, a list of ssh hosts) and only the finished app comes
back. That Mac's build is what yours runs next, so name one you trust as
much as this one: a check host (`checkHosts`) only runs tests and never
builds the app by being one. With neither set it builds on this Mac in the
background. With check hosts set but no update build host it builds
nothing, and its Updates panel says to name one. With update build hosts
set but none answering, the panel says it's waiting for a Mac and it tries
again later. When that Mac is busy with other builds and tests, the panel
names it and says how long it's been busy, then, once the build has taken
its place in that Mac's queue, how many runs are ahead of it and how long
it's waited; once it starts, how long it's been building. A new version waiting to go in that a Mac off that list built
is thrown away. An app installed before 12 Nov 2026 built its updates on a
check host, so it can't update itself past then: install it again once
(`desktop/scripts/install-app.sh`, with `--build-on <host>` to build on a
Mac you choose). The new version goes in when you quit it, when you choose Restart to
Update in its app menu or Updates panel, or by itself once nothing would be lost
and nothing's open that a restart would close (a menu, a dialog, a drag, a
field you're typing in another of its windows, a Terminal shell running
something or with words at its prompt, a web panel you've used in the last
minute): straight away while you're in another app, and with it in front
once you haven't touched the Mac for five seconds, and not while Voice Type
is taking down what you say. Words in a message box or a card's answer
don't hold it: they come back in their boxes, with a card of several
questions on the one you were answering. What does
is the same as above, plus a schedule being edited or words in another box
that aren't saved yet (a project's goals, say). It opens again on the list and the thread you had, behind
the app you're in if that's where you were, with every thread you'd
scrolled up in where you left it rather than at its end. On a Mac its
window stays where it is: the new version opens the same thread underneath
and takes over.

The Updates icon on the left-hand rail shows what's on its way for the app,
the runner and the Claude Code and Codex tools. While the app's next
version (or a runner release) is building, a short arc goes round the
icon; once the app's next version is ready to restart into, the icon turns
green. A grey dot means something else is in progress and will sort itself
out, and a coloured dot means it needs you. Right-click it for a quick
Restart to Update. Threads waiting for the app to restart onto what they
landed are listed in the panel's App section, each saying whether its fix
is in the version that's building, in the one that's ready, or still to
come in the next build; click one to open it. Terminal tabs with a program
still running are listed under Running terminals in the same section (and
in the right-click popover when an update is ready), and clicking one
opens that terminal; choosing Restart to Update asks first before stopping
them.

If the app's build of a new version fails, it isn't tried again by itself
until another change to the desktop app lands on `main`, so the icon gets the coloured dot and
the panel says what went wrong (the line in the build's output that says
why, like `cargo: command not found`). Try Again builds it again straight
away, turning while it builds, and Show the Log opens the whole build log.
Right-clicking the icon offers Try Again too.

A few parts of the runner (the program that keeps it going, and the small
Threadbear Runner app macOS names in its privacy prompts) don't come with
its updates. When one of them is behind, the runner updates it by itself,
in the background. That stops nothing: the new ones are put in place and
take over the next time your Mac restarts or you log in again, and until
then the Updates panel says they're waiting for that. If it doesn't work,
the panel says why, with Try again and the log. A failed one isn't tried
again by itself until a newer version comes along.

Threadbear also clears its own stale build caches automatically so a full
disk doesn't break saves, checks or runner updates. Every hour it removes
git-ignored Cargo build folders (such as `desktop/target`) from spare and
kept-archived worktrees, and from open threads idle for two days, plus
week-old update, check and non-App-Store iOS build caches. When free space
drops below 10 GiB (checked every ten minutes and before each runner update
build), it clears non-busy build caches (including open worktrees idle for
two hours) until 20 GiB is free. Anything with an active build lock, a live
process inside it or a write in the last 30 minutes is skipped, and main
checkouts, borrowed worktrees and your own files are never touched.

If the disk fills up anyway, Threadbear saves in 64 MB it keeps aside for
that (the `spare-room` folder in its data folder), so what your agents say
and do is still kept, and warns you that the disk is full. When that
runs out too, what an agent says next can't be saved and you get an error
saying so. The room is set aside again, within minutes, once more than 1 GB is free.
Pictures and single saves over 4 MB aren't covered, nor is a data folder
you've moved.

### Mike's updates

Your copy is a fork of Mike's, and it doesn't change unless you say so.
About once a day Mike publishes a release. Your runner checks for new ones
every few hours, and only trusts a release signed with the key setup saved
and already on Mike's main (not one signed on a side branch). Mike can
replace that key through a signed release: a new key counts a week after a
release signed with the old one names it, and a key he revokes stops
counting at once. When there's one your copy doesn't have, the Updates icon
gets a coloured dot, and its From Mike section shows what's new: the
biggest changes as cards from the [What's new page](https://threadbear.mikecann.app/changelog),
each with its picture or clip (hover one for what it does, click it to see
it on the page), how many things were added, changed and fixed, with See
all for the whole page, and how many important fixes there are (hover for
which). A release the page doesn't have yet, or any release when the page
can't be reached, is listed in plain words instead, and older releases
without notes show their commit subjects. Bring Them In starts a thread that works out how Mike's
changes merge with your own, without checking anything out, tells you what
they bring and how it would settle any clashes, and asks. Nothing from the
release runs until you say go: then it merges, runs the checks and lands. Let's Discuss starts one that
talks the release through first, what's in it and what it means for your
own changes, and changes nothing until you say. From a thread, `tb updates`
says the same, and `tb updates check` looks again now.
Once your app and runner are running the update, a small invitation offers
a tour of what's new. View shows the public highlights the update thread confirmed were new to
your copy. If it couldn’t confirm any, there's no invitation. If you
updated before Mike's pictures were out, a short background thread checks which
ones your copy kept once they are, and the invitation comes then. With threads
set to ask first, that thread may ask you to approve a step.
Use the arrow keys to move between highlights and Escape to close the tour.
You can dismiss the invitation and replay the tour later from Updates.

Once a release is in, the thread offers to send Mike a short check-up: which
release came in, how far behind you were, and how often Threadbear's own errors
came up, and how long your landing checks took, with anything of yours only
counted. You see the whole draft first,
and it goes as a comment on a public Discussion on Mike's repo, under your
GitHub login, only if you say Send. Never ask turns it off
(`"releases": { "checkup": false }` in `runner.json`).

You don't have to remember to look. Every 5 days, if Mike has a release
your copy doesn't have, Threadbear starts that thread for you: it reaches
your inbox with what's new and one question, whether to go ahead, and runs
nothing from the release before you answer. There's only ever one; if you leave it open,
a newer release goes into the same thread. A release Mike marks important
(a security or data fix) starts one straight away. Change how often, or
turn it off, in Settings (⌘,) > General > Updates from Mike.

The runner starts at login and can open an update thread even
after you quit the app. To stop the runner altogether, follow the
[Mac uninstall guide](https://github.com/mikecann/threadbear/blob/main/docs/uninstall-mac.md)
or [the steps for Windows and Linux](https://github.com/mikecann/threadbear/blob/main/INSTALL.md#taking-it-off-again-on-windows-or-linux).
You can keep your threads and working folders.

### Moving off the old Mac app

`./threadbear setup` installs the desktop app (`~/Applications/Threadbear.app`).
This part is for a Mac that still has the old Mac app, the one built in
Swift.

Until 11 December 2026 the desktop app was called Threadbear GPUI, as the
old app had the plain name. It renames itself to Threadbear the next time
it restarts for an update or is opened, and if the old app is still in
`~/Applications` it moves that to the Trash first, where you can put it
back from. While the old app is running it waits, and keeps its old name
until a later restart.

The desktop app replaced it: it looks and works the same and runs on
Windows and Linux too. The old app's code left the repo on 2 December 2026,
so a copy still on it keeps its installed app, but that app no longer
updates. To move across, run `./threadbear setup` in your checkout. It
builds the desktop app from your checkout's `main`
(`desktop/scripts/switch-from-swift.sh`, at background priority), which
takes 20 to 40 minutes the first time and fetches the exact Rust the repo
pins (docs/on-your-mac.md says what that puts where). It needs about 5 GB
free the first time, 4 after, and says so before it starts if there isn't
that much. If your `runner.json` has check hosts, it builds on a Mac named
in `updateBuildHosts` instead, as its updates do. Then it makes the desktop
app the one `threadbear://` links open, and opens it.

The first time the desktop app opens on a Mac that had the old one, it
brings across what the old app remembers: the zoom, folded sections, the
Inbox's order, the appearance, the panel layout, where the window was, the
ding, Ask before quitting, the activity log switch, what a click on a link
does, how files and folders show, and anything typed in a message box and
not sent. It only fills in what it hasn't got of its own, does it once, and
a note at the top says what came across. It also brings across whether
you finished the old app's tour, which of its pages have shown you their
intro, and whether you hid Finish setting up, so you only get the tour there
if you never finished it.

If your copy had changes of your own to the old Mac app (commits to `app/`
or `dock/` that Mike's copy doesn't have, from before it was deleted), they can't come across by
themselves: the new app is different code, so each has to be rebuilt in it.
The first time the new app connects, Threadbear looks for them, and if there
are any it starts one thread that tells you in plain words what you changed
and asks whether to rebuild them. It changes nothing until you say yes, then
rebuilds each one in `desktop/` and shows you the new app before and after.
Whatever's still to do is in the Updates panel under Not in the new app
yet: Port this starts a thread for that one change, and Dismiss leaves it
out. You can still dismiss a change after starting a port. The thread stays
open. A change leaves the list once a commit that rebuilds it says so with a
`Ports: <commit>` line at the end of its message (the threads add one), or
once you dismiss it. A change you made in both apps at once (its commit
changed `desktop/` too) is already in the new app, so it isn't listed. In
a copy with no changes of its own there's nothing
to see.

### Light and dark, theme, accent, spacing and font

Settings (⌘,) > Appearance is how Threadbear looks, for Threadbear
alone. Each change shows straight away and stays picked the next time the
app opens.

- **Light or dark**: three pictures. Same as the Mac (Same as Windows on
  Windows) follows the system's own setting: System Settings > Appearance,
  or Settings > Personalization > Colors > Choose your mode on Windows.
- **Theme**: three pictures. Stock is the usual look and what you get
  until you pick another. Harbor is a charcoal frame with blue-slate code
  blocks and a sea-blue accent, and has a light and a dark side, so it
  follows Light or dark above. Squall is blue-grey all through with a
  steel-blue accent. It's always dark, so the other two looks are dimmed
  while it's on; your choice there is kept for when you change theme. A
  theme colours everything: the window, cards, menus, code and the
  Terminal. Both are Wayne Sutton's.
- **Background**: the window and sidebar background for the look currently
  showing (Light and Dark each remember their own colour, so Same as the Mac
  switches between them). Pick the system default, one of four presets
  (Pure black, Midnight, Warm dark and Forest in Dark; Pure white, Paper,
  Mist and Blush in Light), or **+** to pick any custom hex colour. Colours
  whose text contrast falls below 4.5:1 are refused so text stays readable.
- **Accent**: the colour of buttons, ticks, the outline of a card that
  needs you and the tint behind your own messages. The first dot is the
  Mac's accent (blue elsewhere), or the theme's own while Harbor or Squall
  is on; the next eight are bear colours (Fur, Honey, Berry, Rose, Plum, Sky,
  Moss and Slate), from Wayne Sutton's fork; the last dot (**+**) picks any
  custom hex colour (kept per device). A bear or custom colour goes over a
  theme's accent too. Text on accent fills switches automatically between
  white and near-black for contrast, and a line warns if the accent is under
  3:1 against the active background.
- **Spacing**: Roomy, or Compact for shorter sidebar rows and less room
  around each of your messages, so more fits.
- **Text size**: Smaller, Normal or Larger, the same as View > Zoom
  (⌘= and ⌘-), which goes further either way.
- **Font**: Allo (the default, [a free font](https://allo.joshpuckett.me)
  that comes with the app), System, Serif, Monospaced or
  [OpenDyslexic 3](https://opendyslexic.org) (also built in) for everything
  but code, which keeps its own.
- **New thread box**: Middle (the default) puts the message box on a new
  thread a little above the middle of the window, growing downwards as you
  type. Bottom puts it near the bottom of the window, with the heading
  above it and the room cards under it, so it grows upwards as you add
  lines with Shift-Return.
- **Color model icons**: off by default, keeping the existing monochrome
  provider marks. Turn it on to draw the Claude, Codex, Cursor, OpenCode,
  Grok and Gemini provider icons in colour across the model picker, composer
  chip, Usage panel and settings.

The website has the same three themes in its settings menu (the gear),
under the light and dark choices. It remembers the one you pick on that
browser.

On Mac, Increase Contrast in System Settings > Accessibility > Display
also strengthens text and borders. It is read at launch and when you return
to Threadbear.

### A background picture

To put a photo of yours behind a new thread, turn on Background picture
in the main window in Settings (⌘,) > General > Look and choose one. It's
off until you do. The photo's bottom edge sits on the window's bottom edge
as you resize it; drag it in Position to show another part, and Bottom puts
it back. Fade lays the window's own colour over it so text stays
readable in light and dark, and Show behind open threads too puts it behind
every thread's transcript as well, a little more faded. The picture is
copied, scaled down, into Threadbear's data folder (`looks/`), so the
original can move; Remove deletes the copy. An animated GIF works too, here
and as a page's background: it plays behind the window, is copied as it is
rather than scaled down, and holds still when Reduce Motion is on in System
Settings > Accessibility. The Librarian, Scheduled and
Projects pages have their own backgrounds and layouts (The librarian,
Schedules and Projects).

### A ding when a thread is done

To hear when a thread finishes, turn on Play a sound when a thread
finishes in Settings (⌘,) > Notifications. It's off until you
do. A soft ding then plays whenever a thread on this Mac stops working:
its reply is done, it's waiting for your answer, or it hit an error. It
plays wherever you are, in Threadbear or another app, and stays quiet for
a thread you stopped yourself and for one you're talking with in Voice,
which reads the reply out anyway. Several threads finishing at once make one
ding. Pick Chime, Bell or Droplet (each plays as you pick it), set the
volume, and press Play to hear it again.

### Talking with a thread

This is an experiment, off until you turn it on (see Experiments): there's
no button, no download and no microphone prompt while it's off.

Press the microphone button beside Send to talk with the thread out loud
(Settings > Voice > Button icon picks its icon: a microphone, a filled
one, a stage microphone or a waveform).
It's on a new thread's composer too: there, what you say first starts the
thread, and you carry on talking in it.
It turns red while Voice is on. Say what you want as you would to a
person; when you pause for about a second it goes to the thread as your
message, and the agent's reply is read out. You can keep talking while it
works (what you say goes into the turn it's on, as typing does), and if
you talk over it, it stops to listen. It's the same thread with the same
memory, tools and approvals. When it needs your OK it asks out loud, and
you can just say "yes", "go ahead", "no" or "always allow"; anything
longer ("no, use the other folder") goes to it as your message, as
typing would. Your answer only counts once it has finished reading the
request out and stopped talking: if another one comes in first, or you
answer before it's done, nothing is answered and it reads the newest one
to you. It only takes an answer by voice for a request it can read out
whole, a plain one-line command. Anything more (a longer command, an edit,
a plan, another Mac asking to start a thread) it names and leaves for you
to answer on screen, as you do question cards.
While Voice is on, the bear sits over the message box with what you're
saying beside it: it perks up while it listens, nods along as you talk,
looks up with thought dots while it works, and talks along with its
voice. Code and tables aren't read out; it
tells you they're on screen. Press the button again, or go to another
thread, to end Voice.

Use Voice in Settings (⌘,) > Voice turns it off, which takes the
microphone button away everywhere and turns off Voice's keys. Use with Notes, under it, lets you talk
into a note (see Notes); it's off until you turn it on. The same tab picks who it sounds like (Emily, Mike and about
twenty more), how fast it talks, the language, and the microphone. Play
a Sample tries a voice. The first time you use Voice, Threadbear
downloads its voice engine (Kyutai's pocket-tts) and a voice model of
about 240 MB, and macOS asks to let it use the microphone. Listening is
done on your Mac by macOS; nothing you say is recorded or kept in a log. On headphones
(AirPods and the like) you can talk over it any time. On the Mac's
speakers you can too, as long as macOS's echo cancellation starts; when
it won't, Voice stops listening while it speaks, so it doesn't hear
itself.

The GPUI app has Voice too, with the same experiment switch. Its
settings are in Settings (⌘,) > Voice & Audio: Use Voice, the button's
icon, Command Mode, the key the shortcuts use and which of them are on,
the voice, speed, language and microphone. The bear doesn't sit over the
message box there: the button's bars move with whoever's talking, and
pulse while it gets ready or the thread works, and a line just above the
message box shows what it heard as you talk. It sends once you pause for
1.5 seconds; Pause before sending in Settings > Voice & Audio makes that
1, 2 or 3. If it can't start, a note over the button says why; click it
to close it. Fn dictation works the same, with its pill just above the
message box. Notes has no dedicated microphone or Voice setting in the
GPUI app; keyboard dictation still works in its text boxes.

### Bears

An experiment (Settings > General > Experiments, Bears). Bears are named
teammates, like Researcher or Writer, each with a persona, a memory, a
face and its own routines. A bear is a folder in
`~/ThreadbearThreads/Bears`: a thread there is that bear. Its `CLAUDE.md`
is its persona and house rules (short replies, drafts before anything is
sent, say what it couldn't check), `memory/` is what it remembers, and
`Bears/memory/` holds facts about you that every bear shares.

The first time bears are listed, Head Bear is made as your chief of
staff: it can hand work to the others. `tb bears head <bear>` gives the
job to another one.

Add the bears skill once (Settings > Skills, where it waits under
Suggested): it teaches every thread, bears included, the `tb bears`
commands, faces and routines. Store skills you've added reach bear threads
like any other thread.

In the desktop app, the paw on a thread's right-hand rail opens Bears &
Tables. Bears and Tables have separate search boxes, selections and action
rows. Click normally to open an item; press **Select** to pick several with
plain clicks. ⌘-click toggles one, Shift-click selects a range within that
section, and **All** or ⌘A selects its visible results. Search changes clear
only that section's selection. **Done** or Esc ends selection.

**New** at the top of each section makes one. A new bear takes a name,
what it does, a personality and an optional photo; a new table takes a
title, a goal, the bears that sit at it, the project it's part of and an
optional photo. A table that's part of a project shows on that project's
page.

Right-click one for Open, Edit, Change in a Thread…, Tables & Projects…
(a bear) or Bears & Project… (a table), Set Photo…, Show in Finder, Copy
Folder Path, Refresh, Rename… or Delete…. Editing a bear opens its
configuration file; editing a table opens its project goals. **Change in a
Thread** asks what should change, then starts a thread that makes the
change with the bears skill and opens it. **Tables & Projects** seats a
bear at tables and picks the projects its new threads join; **Bears &
Project** seats bears at a table and picks its parent project. A bear's
photo is a copy kept in its folder (`photo-<time>.png`, or drop a
`photo.png` there yourself); a table's photo is its project icon. **Delete** in a section's selection bar asks
once about that section's selected items. Deleting a bear moves its folder
to the runner's trash; deleting a table leaves its chat threads and folder.

**Archive** also asks first. Archiving bears pauses their routines, revokes
webhooks and removes their table seats; their folders and threads stay.
Archiving the Head Bear leaves no active head. Choose **Archived** and
**Restore** to unarchive them; routines remain paused and webhooks and table
seats must be added again. Archiving or restoring tables preserves their
folders, threads and seated bears. An action in Bears never includes Tables,
or vice versa.

The rest of what bears do lives in `tb bears`:

- `tb bears new "Researcher" --does "Finds sources" --personality "dry and calm" --face round`
  makes one, with a daily "tidy memory" routine at 4:30. The routine runs
  in Auto for Claude, where the reviewer checks tool calls, or Ask for
  Codex. A bear created by another agent starts its tidy in Ask too.
- `tb bears rename`, `set`, `pin`, `move`, `archive`, `delete`. Renaming
  keeps its memory, routines and old threads. Deleting moves its folder
  to the runner's trash.
- `tb bears away <bear> 3d` hibernates it: its routines skip, webhooks
  hold their deliveries, and a mention gets "away until".
- `tb bears access <bear> --auto` lets its unattended runs (routines,
  webhooks, mentions) go past Ask. Only you can do that: a bear's own
  thread can't. Auto is Claude only: a bear on Codex (`--model gpt-...`)
  set to Auto still asks, and `tb bears access` says so.

Routines, webhooks and mentions share one unattended job per bear. New
work queues after the current turn, and each mention gets its own answer.
A repeating routine skips while its previous run is busy. Work with
different access or a different working folder waits (routines and webhooks), or asks you to retry
(mentions). Chats you start yourself stay separate.

Mentions also respect sandbox boundaries. A sandboxed thread cannot use a
bear to send work outside its sandbox. A routine waits when its chosen
login, pool, model or effort differs from the busy worker, then starts
with its own settings once that worker finishes.

New bears keep `memory/told.md`, a dated record of what they told you, and
`memory/tasks/` for unfinished jobs. They read these before starting again
so they can pick up the work without repeating the same report. These are
instructions for the agent, not a guarantee that every model follows them.
`tb bears refresh-rules` adds these rules to existing bears and updates
their built-in tidies. It preserves your persona text, custom routines
and paused schedules. A bear cannot run it to raise its own access.

An unattended bear can mark an empty run with `end_turn`'s `quiet: true`.
The runner archives it only after checking for unfinished work. Useful
reports, questions, failures and threads you have touched stay visible.
An empty final check cannot hide an earlier report in the same thread.

The separate **Late answers** experiment lets an answer arriving within a
day of a tool card expiring resume the thread. It passes your answer and
the original request to the agent, without replaying the old call or
changing access. The runner supports this now; a button for deliberately
answering an expired card is still planned for the GPUI app.

A bear on Codex can make pictures: Codex's own `image_gen` tool makes real
PNGs (a Designer bear on `gpt-6-astra` made 1024 by 1024 ones on 13 Nov).
That tool writes its picture into `~/.codex/generated_images` without
asking, even in Ask; copying it into the bear's folder asks as usual.

A bear's threads show its icon on its colour in the sidebar, where other
threads show a folder or their project. Right-click one of its threads and
pick Bear Colour to change the colour, or ask any thread to give a bear an
icon (`tb bears set Writer --icon pencil --color "#3E8ED0"`, an SF Symbol
name). The head bear shows a crown until you give it an icon of its own.

Type `@` in the message box and a list of your bears comes up over the
cursor, narrowing as you type: ↑↓ to move, Return or Tab to pick, Esc to
close. Picking one writes its name for you. It only lists your bears for
a thread on this Mac: a thread on another machine hands a mention to that
machine's own bears.

Write `@Researcher` in a message (or `@bear:<id>`), or run
`tb bears ask Researcher "..."` from a thread, and the bear gets the
message in a fresh thread in its folder, in the lower of its mode and
that thread's. Its reply comes back to the thread that asked, as a new
message there, while you watch. At most three bears a message.

With Bear notes on too, a bear you opt in (`tb bears set <bear> --notes both`)
can leave one short cheer or idea under the librarian's line in
Highlights, only when it's earned.

### Where Settings opens

Settings (⌘, or the gear at the bottom of the bar on the left) opens over
the main panel, with its tabs along the top. The thread or page you had
open stays as it was under it: the X at the top right, Esc, the gear again
or picking a thread closes Settings and puts you back. To have Settings in
a window of its own instead, set Open Settings in to Its own window in
Settings > General. The GPUI desktop app always opens it over the main
panel for now.

Over the main panel, Settings widens with the window, up to the width its
rows reach. Its own window can be dragged wider too; each tab still sets
how tall it is. Settings > General has a search bar at the top, above
Appearance, that filters sections and rows as you type, including
Experiments toggles and any custom settings in your fork.

### The activity log

Turn on Keep an activity log in Settings (⌘,) > Advanced and the app notes
down what you do in it, so the agents working on Threadbear can see how you
really use it: what you click, which threads and pages you open, the menu
items and shortcuts you use, the tooltips you stop to read, and when you
send a message or answer a prompt. It never notes what you type or the
words of a message, only which button, row or item it was, by its tooltip
or its name in the menu (so clicking a thread's row puts that thread's
title in it). An agent reads it with `tb activity`, or
`tb activity --summary` for what's used most.

It's off until you turn it on. It's kept in the `activity` folder of
Threadbear's data folder, a file a day, and each file is deleted after 30
days. Threadbear never sends it anywhere, though once an agent has read
some of it, that's part of its thread like anything else it reads. The new
desktop app keeps the same log in the same files,
with its own switch in its Settings, and marks its lines as its own.

### Keeping the Mac awake

While any thread is working, and for three minutes after, your Mac won't
go to sleep on its own, so a long turn, or one you started from your
phone, isn't cut off halfway. The same goes while Threadbear builds an
update for itself. The screen still dims and locks as usual.
It stops below 15% battery when you're not plugged in, and closing the
lid on battery still puts the Mac to sleep. It's on unless you turn off
Keep the Mac awake while threads work in Settings (⌘,) > General > Sleep.

## Privacy
<!-- slug: privacy -->

<!-- picture: /img/bear-patch.webp alt: What goes where, and what stays on your Mac -->

Your threads are mirrored to a Convex deployment in your own Convex account,
which setup made: the thread list, the text of each message, one line for
each thing an agent did, and your logins' emails and usage. Anything that
looks like a secret is scrubbed out of the text on the way up, which helps
but isn't a guarantee. Full sync is off to start. Turned on,
your phone, the website and your other machines can show each tool's output and
diffs too, even when your Mac's asleep: its output, its input and diffs go up, after
the same scrubbing, and are kept 30 days; output from files and commands that
usually hold secrets stays on your Mac, and so do tool screenshots. Send tool output to Convex in Settings
(⌘,) > Phone & browser > Full sync, or `tb settings full on|off`, sets it any time, from the
runner's next start. The
[Thread search](#experiments) experiment, once you turn it on yourself, sends whole threads
and their tool output to that same deployment too, scrubbed the same way, so your other
computers can search them; threads in a private folder stay out. `tb status` estimates how much of Convex's Free plan you're using and
warns before you get near its limits. Each of your other computers can keep
5 GB of pictures and other files there. If one fills up, its new pictures wait on that
computer, and it and your main Mac both say so. `tb runner pictures 10G` on your main
Mac lets each keep more (Convex's Free plan holds 1 GB of files in all, so on that
plan set it to `150M`), and
`tb runner pictures` shows how full each is. Pictures you paste into
a message go up as they are, so your website can show them, and nothing can
scrub a secret out of a picture: `"sync": { "pastedPictures": false }` in
`runner.json` keeps them on your Mac. A photo you send from your phone passes
through that deployment on its way to the Mac and is deleted once the Mac has
it; one you picked and never sent goes after a day. A message from the phone
waits up to two weeks for its Mac to take it.
Your name and your GitHub account's picture go up too, for the top of the
Inbox on your phone.
Once you've added another computer, so do your global `CLAUDE.md` and your
memory notes, with known secrets masked, unless you switch off
[Get this Mac's memory](#librarian) for it.
Anyone with a shared thread link can read the shared text. Chat pictures
stay visible on the signed-in website and in paired apps that support
private pictures, including Bearbot. Opening a picture link
requires your own session, even when you share the thread. A picture you
already downloaded or a separate web link in a message keeps its own
access rules. Direct storage links issued by older versions keep working
until the owner rotates the old files.
Notifications to your phone go through a small relay Mike runs, because
Apple only delivers notifications for his app through his key. The text is
locked with a key only your phone and your deployment have, so the relay
never sees what a notification says. The activity log (see
[Changing Threadbear itself](#changing-threadbear)) is off unless
you turn it on, and it stays on your Mac.

## Getting help
<!-- slug: getting-help -->

<!-- picture: /img/bear-wave.webp alt: Ask a thread first: it knows where this guide is -->

- Ask a thread. Its agent knows where this guide is and can read it, or
  look at the code and tell you how something works.
- Ask a thread to run `tb status`, which says what the runner is doing:
  its version, the threads that are busy, and any restart or update on the
  way.
- `./threadbear` in your Threadbear folder opens the app, and quitting it with ⌘Q is always
  safe, since your threads keep running without it. Closing its window
  (the red button, or ⌘W when you're not in a side panel) quits it too, without asking. Quit asks first, with
  a Don't ask again box; Settings > General > Quitting turns asking back
  on. If the app says it can't reach the runner, click Start runner.
- Threadbear > About Threadbear says which commit your copy was built from,
  along with a few numbers about your threads.

## The tour and Finish setting up
<!-- slug: finish-setting-up -->

<!-- picture: /docs-img/setup.webp alt: Finish setting up, bottom left: it ticks itself off as you go -->

The first time the desktop app opens, a few small cards come up before
the app: a hello, then one decision each. Return goes on, and each card
after the hello has Back and Skip; Esc puts them all away:

- **Your agents** lists the Claude Code and Codex logins it found on this
  Mac. One that isn't signed in has Sign in…, which opens Terminal on its
  own sign-in. Add makes room for another Claude login (a second
  subscription, say) and opens its sign-in the same way; the row spins
  until it's signed in. A thread moves to it when the first runs low. For
  a Claude login, the same Terminal window then makes a year-long token
  (Year-long token…, below), so you sign in once a year rather than every
  28 days.
- **Where threads start** shows the folder new threads open in, with
  Change…, and whether GitHub's CLI (`gh`) is signed in.
- **Check in from anywhere** shows a code to scan with the iPhone app, and
  ticks itself once your phone's paired. It only comes up when your
  Threadbear has a Convex deployment for a phone to reach.
- **A few things worth turning on**: review by another lab, keeping the
  Mac awake while threads work, Connectors (opened once you're done) and
  the app's look. Done opens a new thread, ready for your first message.

Help > Set Up Threadbear brings the cards back. Help > Take the Tour shows
you round the window, one part at a time: the window dims, one part lights
up, and a card beside it says what it is, with an ⓘ that opens its page of
these docs. A few made-up sample threads give it something to point at: a
sample's row with its star, moon and box out, your views down the left,
Highlights, moving a panel, and Plugins. The samples are deleted when the
tour ends. A Mac that joined a Threadbear you already use (setup's
`--existing`) skips both, as does one that finished the tour in the Mac
app.

While that first thread works, Finish setting up shows what's left after
setup:

- **Start your first thread**, which shows your Claude Code or Codex login
  works. If there's no login on the Mac yet, it says how to add one.
- **Pair your iPhone**, so you can ask questions and steer your threads
  while you're out (see [Your phone and a browser](#phone-and-browser)).
- **Open your website**, to check on your threads from any browser.

Each item ticks itself off once it's done, and the list's icon on the
left-hand rail goes once they all have, with confetti if the list is open
when the last one ticks. Hide this list puts it away, and
Help > Finish Setting Up brings it back. The phone and website items only
show when your Threadbear has a Convex deployment for them to use.

## Tasks (experiment)

Tasks keeps a simple shared list for your account. Turn on Tasks in Settings >
Experiments, then use Tasks below Notes or Command-7.

Tasks opens as its own Tasks tab in the main panel by default. Grab the Tasks
title at the top and drag it anywhere at any time: next to Highlights, into its
own right-hand column, beside the thread, or out into a window of its own. You
can also click the side panel button in the Tasks toolbar (Open in Side Panel)
or right-click the tab to jump straight to the right side panel. In a side
panel, Tasks stays open while you switch threads, and opening a task's thread
puts that thread in the main panel next to it. Command-7 and the Tasks button
show or hide Tasks, and the app remembers whether you left it in the main panel
or a side panel after a restart. Closing Tasks from the main panel (Close, the
tab's ×, Escape or Command-7) returns straight to the thread view rather than a
previous tab or sidebar section; closing it in a side panel just closes that
Tasks panel. To move it back to the main panel, drag the Tasks tab back, click
the expand button in the toolbar, or right-click the tab and choose Move to
Main Panel.

It opens on the list. Type a task in the box at the top and press Return; Shift-Return
starts a new line, and anything after the first line becomes the task's note.
Words at the end of the first line set fields: a day (`today`, `tomorrow`, a
weekday like `fri`, or `next mon`), a time (`3pm`, `9:30am`, `15:00` or `noon`)
and a priority (`p1` Urgent to `p4` Low, or `!urgent`, `!high`, `!normal`,
`!low`). "Book the venue fri 3pm p1" adds "Book the venue", due Friday at 3 PM,
Urgent, and a line under the box says so before you press Return. A time with
no day is today, or tomorrow once it has passed; a weekday is the next one, or
today on that day. Only words at the very end count, so "Fix the Monday report"
keeps its Monday, and a box of nothing but those words stays as typed.
Paste a Markdown list (`-`, `*`, `1.` or `- [ ]` items) and Return adds one task
per item, in order, at the top; the box says how many first. Indented items become
sub-tasks of the item above, ticked `- [x]` items go straight to Done, and
headings are skipped. Text that starts with a plain line stays one task with the
list as its note. On the Mac, a board column's add box takes a list too.
Tick a task's box to mark it done: it leaves the list, and Undo brings it back.
Show Done Tasks in Display (or the "done" link at the bottom) shows them again.
The list runs Building, Shaping, Observing, On Deck, Backlog and Paused, each a
section you can fold, with Done and Canceled after them.

Use the Search tasks box in the Tasks toolbar (or press Command-F or `/` while
viewing Tasks) to filter tasks in both List and Columns by title, notes,
project, Linear issue key or sub-tasks. Switching between List and Columns keeps
the search active, and empty board columns hide while searching so matches jump
into view. Escape clears the search before closing Tasks. Other app search
features stay as they are.

Switch to Board for columns. A new board has eight:

| Column | What goes there |
|---|---|
| Backlog | Things you're considering but not pursuing yet |
| On Deck | Decided to do it, not started |
| Shaping | Working out the problem, the scope and the approach. Active work |
| Building | Being built. New tasks land here |
| Observing | Shipped, still checking results or refining. Optional: a task can go straight from Building to Done |
| Done | The goal is met, or the work is called complete. Track follow-ups as new tasks |
| Paused | Stopped for now |
| Canceled | Not doing it. Counts as closed, like Done |

Cards show the
title, the priority, the due date (red once it's passed, amber on the day), a
sub-task count like 1/3, a note mark and the project; drag a card to move it, or use + on a column
to add one there. Add a task at the foot of a column does the same. Click a
column name to rename it, or Add column to make another. Renaming keeps its
tasks and completion behavior. Archive or delete a column from its ⋯ menu on the
Mac (in both Board and List views), or from its rename box on the web. Archiving
hides the column from the board and list while keeping its tasks intact;
Display > Show Archived Columns reveals archived columns, and Display > Archived
Columns unarchives one directly. Deleting a column moves its tasks to another
column that means the
same thing (Canceled's go to Done), or to Building if none is left, and the
confirm says where. Every column can be renamed, archived or deleted except
Building (which can be renamed but stays active because new tasks land there)
and Favorites (which shows starred tasks). Drag column headings, list sections
and project
groups to reorder them; the board and list keep their own orders. Narrow
windows and phones scroll columns sideways within the board. In the Mac app,
Display > Wrap Columns puts the columns on as many rows as they need instead, so
every column shows without scrolling sideways.

Each task's ⋯ menu opens it, adds a note, moves it to a project, sets its
priority or due date (Today, Tomorrow, End of week, Pick a date… for any day on a
calendar, with a time if you tick At a time, or Clear), sets its status
or asks before deleting it (with Undo afterward). Send to thread starts a new
thread with the task title, notes, pictures (up to 6) and project. It shows Starting while queued,
then View thread; repeated clicks reuse the same request. Projects are optional,
and their pages link to their tasks. Display picks a project, groups by status or project, sets the order,
and makes the view you're in the one Tasks opens with. The sliders button next
to Display offers Light and Dark appearance, a photo with Fade and Position
sliders, and Notifications. A dot on it means a photo is set. (Which view
Tasks opens in is under Display.)

A task with a due time reminds you when it comes. Notifications sets how:
**Notify me on this Mac** shows an amber alert with a bell in Threadbear's
window, with your Mac's alert sound (click it to open the task; it stays until
you close it) and a Threadbear notification that opens the task too. A build
signed only on this Mac (ad-hoc) isn't allowed macOS notifications: add a free
Apple Development certificate (Xcode > Settings > Accounts), turn Threadbear
on in System Settings > Notifications, and reopen it. With Focus on, macOS
holds banners back; the in-window alert still shows.
**Remind** picks when (when it's due, or 5 minutes to a day before), and
**Also send** can add an email or a Slack message to the address or channel
in **To**. Email and Slack go through your connectors (Gmail or Slack on
claude.ai, or your Connectors gateway): connectors only work inside an agent's
turn, so a short turn in a **Task reminders** thread sends each one. If the
connector isn't connected, that thread says so. One Mac sends each reminder,
even with several running, and a reminder missed while the Mac slept goes out
late, up to a day late. Changing the time reminds again. Due times need
backend API 105.
Text follows the selected theme. On the board, swipe sideways anywhere under the
columns to scroll them; two-finger back and forward swipes stay off on the board
so they don't get in the way.
A task can have a priority (Urgent, High, Normal or Low), a due date (Today,
Tomorrow, End of this week, In one week, or any day from the calendar),
sub-tasks (one level: "1/2 closed" counts the done ones), and links to a web
page, a print, a picture or a thread. List rows and board cards show the
priority and the due date. In the Mac app, a task with a due date also
shows in the Scheduled view under Tasks due, and clicking it there opens it. Activity under a task lists its comments and what
changed and who did it, you or an agent ("set priority to Urgent"); leave a comment in the box
at the bottom. Deleting a task deletes its sub-tasks, and Undo brings them back.
In the Mac app, a task in one of this Mac's projects also lists that project's
latest threads and prints. Agents can set a priority and due date and comment
through their task tools.
In the Mac app a task opens on a page of its own, in place of the list or
board: its title, then Status, Priority, Due date, Project, Created by, Threads
(Send to Thread, or View Thread once it has one) and Links, then its
description, sub-tasks (Add sub-task, then Return), links and attachments (Add
link with an optional title, Attach Print, or Attach image from a picker or by
dropping pictures on the section), what its project has been up to, and its
activity, with All or just Comments. Return sends a comment and Shift-Return
starts a new line. The title and description save when you leave them. Back or
Escape goes back to the list or board, and J and K (or Down and Up) step to the
next and previous task.

Paste a picture into the description (a screenshot, or pictures copied in
Finder) or drop one on it, and it attaches to the task like Attach image does.
The task's pictures show as previews under the description: click one to open
it, or hover and press the x to remove it.

Attach Print opens a search field: type part of a title, then click a result
or press Return for the first match. Escape closes the search.

In the list, Up and Down navigate tasks and Enter opens one. Arrow keys still
edit text normally while a field has focus.

**Favorites.** Choose Add to Favorites in a task's ⋯ menu, click the star on
its page, or press Option-F. The task stays in its own section or column and
also shows under Favorites, at the top of the list and as the board's first
column. Favorites can fold but can't be dragged; move the task in its own
section. Remove from Favorites (or Option-F again) takes it off.

**Keys on the list and board.** These follow Linear's and act on the task under
the pointer, or the one you picked with Up and Down. They work only while no
text field has focus, and any key the app itself uses wins.

| Key | Does |
|---|---|
| C | New task (the quick-add box, or a card in Building on the board) |
| S | Change status |
| P | Set priority |
| Shift-D | Set due date |
| Command-Shift-D | Remove due date |
| Command-Delete | Delete the task (asks first) |
| Shift-R | Rename (opens the task with its title ready) |
| Control-Shift-I | Edit the description |
| Option-F | Add to or remove from Favorites |

S, P and Shift-D open a picker: type to filter, use Up, Down and Return, or
press a row's number. Escape closes it. Linear's keys for assignees, labels,
estimates, templates and reminders aren't here, since tasks don't have those.

In a thread's Highlights, a row's right-click menu has Add to Tasks: it makes a
task named after the row, linking to the page, or to the thread for a file or
commit, and says so when it's in.

Open on web goes to your private `/tasks` page with the usual browser pairing.
Web task edits work while your Mac sleeps. Editing needs a connection; a change
that fails is put back with the reason, and a failed save in the task editor
keeps its draft to retry. Notes remains local and encrypted; Tasks is stored in
your configured Convex backend. Notion project boards stay separate. Ask a
thread to "add a task to review the launch checklist" to use the same collection
through its task tools.

### How tasks work

1. Turn on Tasks in Settings > Experiments. Open it with Tasks below Notes, or
   Command-7.
2. Type a task in the box at the top and press Return. Paste a Markdown list
   to add many at once; indented items become sub-tasks.
3. Switch between List, Columns and Calendar. Tick a task's box to mark it done, or drag a
   card to another column.
4. Open a task to set its priority, due date and time, project and reminders,
   add links, pictures, prints and comments, and see its activity.
5. Send to Thread starts a thread from the task's title and note, in its
   project's folder. Agents in threads can read and change tasks with their
   task tools.
6. Star the tasks you're focused on (Option-F, or Add to Favorites in the ⋯
   menu) to see them together under Favorites. Press S, P or Shift-D on a task
   to change its status, priority or due date from the keyboard.

### How tasks work with Linear

This is optional. Without Linear connected, Tasks looks and works the same, and
none of this shows. Connect Linear in the Connectors panel (Add a service, then
Linear) and it appears.

**Send a task to Linear.** Pick Send to Linear from a task's ⋯ menu, or on its
page. The sheet shows which Linear workspace it goes to. Pick a team, then a
project in that team (or none), check the title and the exact description, and
untick any pictures you don't want to send. Sub-tasks go in as a checklist,
web links go with the issue, and pictures upload to Linear and show in the
description. Prints, threads and anything else on your Mac stay here. Click
Create: the click is your approval, so it doesn't ask again. The sheet
remembers the team and project for that Threadbear project next time.

The task then shows its issue, like `ENG-123 · Todo`. Click it to open the issue.
A task is only ever sent once: a double click, a second Mac or a retry after a
crash links the issue it already made rather than making another.

**Keep it in sync.** "Keep in sync with Linear" is on by default for a task you
send, add or link, and you can turn it off on the task's page or its ⋯ menu.
For tasks you keep in sync, Threadbear copies from Linear:

- status (closing the issue ticks the task done, canceling moves it to
  Canceled, reopening moves it back)
- priority and due date
- the title
- comments, shown read-only in Activity with a Linear mark

It never changes your note, and it never changes anything in Linear. A field
only changes here when it changed in Linear, so your own edit stays until Linear
changes that same field. Threadbear checks every hour, or every 6 hours, 12
hours or once a day as you pick in Tasks settings ("Check Linear for changes"),
and again whenever you open the task or click Refresh. The checks are direct
calls from your Mac, with no model involved, so they cost no tokens. Your Mac
has to be awake: it catches up when it wakes. If the issue is deleted, the task
says "Not found in Linear" and stops syncing.

**The Linear menu.** With Linear connected, the Tasks toolbar shows a Linear
menu. Add from Linear brings issues in. Send a task to Linear lists your open
tasks that aren't in Linear yet: pick one and the send sheet opens, no need to
open the task. Below those, the task you last clicked has its own items: Send
or Link while it isn't in Linear, Open in Linear once it is. Right-click any
task row for the same Send and Link.

**Bring Linear issues in.** Add from Linear (in the toolbar's Linear menu, or
"Start from your Linear issues" on an empty board) opens a search of your Linear
issues: yours and open ones to start, by team or project if you like. Tick the
ones you want, pick a Threadbear project, and Add. Each becomes a task linked to
its issue, with its description copied once into the note, its comments in
Activity, and sync on. Tick "Include sub-issues as sub-tasks" to bring those
too. An issue that already has a task shows "In Tasks" and can't be added
twice. Nothing comes in on its own.

**Link a task you already have.** Link to Linear issue in a task's ⋯ menu takes
an issue key like `ENG-123` or its link. It links the two without changing
either one.

**Unlink** forgets the issue here and never deletes anything in Linear.

Threadbear talks to Linear through Connectors as its own login, which can read
your Linear, upload pictures and create issues, and nothing else. Changing an
existing issue still waits for your approval in Connectors, the same as it does
for agents in threads.
