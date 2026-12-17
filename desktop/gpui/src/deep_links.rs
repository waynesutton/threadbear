// threadbear://thread/<id>, threadbear://new?text=, threadbear://settings[/<section>],
// threadbear://sign-in and file:// URLs from outside the app: BrowserBear's
// Open thread pill on an agent's Chrome tab runs `open` on one, and Finder's
// Open With hands over `file://` URLs through AppKit's `application:openURLs:`.
// The bundle claims both the scheme and document types in its Info.plist
// (desktop/scripts/make-bundle.sh). A link is input from outside the app, so
// all it can do is name a thread to show, fill in the new-thread box for the
// user to send, open a local file or folder beside a new-thread box, or open
// Settings / the sign-in modal (threadbear_core::thread_link); anything else
// is left alone.
use crate::app::Threadbear;
use crate::settings_window::Tab;
use futures::channel::mpsc::{unbounded, UnboundedReceiver};
use futures::StreamExt as _;
use gpui_kit::*;
use std::path::{Path, PathBuf};
use threadbear_core::inbox::ThreadSummary;
use threadbear_core::thread_link;

/// The links the system hands over, from before the window is made. The
/// system's callback gets no app to work in, so it only queues them, and
/// `listen` takes them from there (macOS can hand one over while the app is
/// still starting, before there's a window to show it in).
pub(crate) fn receive(application: &Application) -> UnboundedReceiver<Vec<String>> {
    let (tx, rx) = unbounded();
    application.on_open_urls(move |urls| {
        let _ = tx.unbounded_send(urls);
    });
    rx
}

/// The Settings section a link names, matched against the window's fixed tabs.
/// A bare `threadbear://settings` opens General; an unknown name opens nothing.
pub(crate) fn settings_tab(url: &str) -> Option<Tab> {
    let link = thread_link::settings(url)?;
    match link.tab.as_deref() {
        None => Some(Tab::General),
        Some(name) => Tab::from_name(name),
    }
}

/// Handles the last recognized link in each batch the system hands over.
pub(crate) fn listen(
    mut links: UnboundedReceiver<Vec<String>>,
    app: WeakEntity<Threadbear>,
    window: AnyWindowHandle,
    cx: &mut App,
) {
    cx.spawn(async move |cx| {
        while let Some(urls) = links.next().await {
            let files = thread_link::file_paths(&urls);
            if !files.is_empty() {
                let app = app.clone();
                cx.update(|cx| open_files(&app, window, files, true, cx));
                continue;
            }
            for url in urls.iter().rev() {
                // A new thread to start (Earshot's Ask Claude): the box, filled in.
                if let Some(link) = thread_link::new_thread(url) {
                    let app = app.clone();
                    cx.update(|cx| compose(&app, window, link, true, cx));
                    break;
                }
                if let Some(tab) = settings_tab(url) {
                    let app = app.clone();
                    cx.update(|cx| open_settings_link(&app, tab, true, cx));
                    break;
                }
                if let Some(link) = thread_link::sign_in(url) {
                    let app = app.clone();
                    cx.update(|cx| open_sign_in(&app, window, link, true, cx));
                    break;
                }
                if let Some(id) = thread_link::thread_id(url) {
                    let app = app.clone();
                    cx.update(|cx| show(&app, window, id, true, cx));
                    break;
                }
            }
        }
    })
    .detach();
}

/// Opens Settings on the section a link named, activating the app for real
/// external links (not scripted ones).
fn open_settings_link(app: &WeakEntity<Threadbear>, tab: Tab, activate: bool, cx: &mut App) {
    if activate {
        cx.activate(true);
    }
    app.update(cx, |this, cx| this.open_settings(Some(tab), cx))
        .ok();
}

/// Opens the browser sign-in approval modal for `threadbear://sign-in`,
/// bringing the app and main window forward for real external links.
fn open_sign_in(
    app: &WeakEntity<Threadbear>,
    window: AnyWindowHandle,
    link: thread_link::SignInLink,
    activate: bool,
    cx: &mut App,
) {
    if activate {
        cx.activate(true);
    }
    window
        .update(cx, |_, window, cx| {
            if activate {
                window.activate_window();
            }
            app.update(cx, |this, cx| {
                this.open_sign_in_modal(link, window, cx);
            })
            .ok();
        })
        .ok();
}

/// The thread a link names, in front: the app and its window come forward
/// (not a script's, which stays behind whatever's on that screen), and the
/// thread opens in the Inbox view, or once the list has loaded
/// (`open_from_outside`).
pub(crate) fn show(
    app: &WeakEntity<Threadbear>,
    window: AnyWindowHandle,
    id: String,
    activate: bool,
    cx: &mut App,
) {
    if activate {
        cx.activate(true);
    }
    window
        .update(cx, |_, window, cx| {
            app.update(cx, |this, cx| {
                this.open_linked_thread(id, activate, window, cx)
            })
            .ok();
        })
        .ok();
}

/// A `threadbear://new` link: the new-thread box, in its project and folder
/// when this Mac has them, with the link's words in it. Nothing is sent: Mike
/// reads it and presses Send.
pub(crate) fn compose(
    app: &WeakEntity<Threadbear>,
    window: AnyWindowHandle,
    link: thread_link::NewThreadLink,
    activate: bool,
    cx: &mut App,
) {
    if activate {
        cx.activate(true);
    }
    window
        .update(cx, |_, window, cx| {
            if activate {
                window.activate_window();
            }
            app.update(cx, |this, cx| this.compose_from_link(link, window, cx))
                .ok();
        })
        .ok();
}

/// How many preview tabs one Finder Open With batch opens at most, so
/// selecting dozens of files doesn't flood the dock (every file still goes
/// into the composer as a chip).
const MAX_OPEN_PREVIEW_TABS: usize = 5;

/// Local `file://` URLs handed over by Finder's Open With, dragging onto the
/// Dock icon, or `open -a`: opens a new thread composer set to the file's
/// folder with the file(s) attached, plus a side preview/editor tab.
pub(crate) fn open_files(
    app: &WeakEntity<Threadbear>,
    window: AnyWindowHandle,
    paths: Vec<String>,
    activate: bool,
    cx: &mut App,
) {
    if activate {
        cx.activate(true);
    }
    window
        .update(cx, |_, window, cx| {
            if activate {
                window.activate_window();
            }
            app.update(cx, |this, cx| {
                this.open_files_from_outside(paths, window, cx)
            })
            .ok();
        })
        .ok();
}

/// `~/x` as this user's `/Users/me/x`, as project folders are kept.
fn expand_home(path: &str) -> String {
    match (path.strip_prefix("~/"), std::env::var("HOME")) {
        (Some(rest), Ok(home)) => format!("{}/{rest}", home.trim_end_matches('/')),
        _ => path.to_owned(),
    }
}

impl Threadbear {
    /// Opens local files or folders handed over by macOS Open With: starts a
    /// new thread in the file's parent folder (or the folder itself), attaches
    /// files as composer chips, and opens a file preview or folder panel
    /// beside the composer.
    pub(crate) fn open_files_from_outside(
        &mut self,
        paths: Vec<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let existing: Vec<String> = paths
            .into_iter()
            .filter(|p| Path::new(p).exists())
            .collect();
        if existing.is_empty() {
            self.show_error("That file couldn't be found on this Mac.".into(), cx);
            return;
        }
        let mut files = Vec::new();
        let mut folders = Vec::new();
        for path in existing {
            if !crate::files::is_iwork_package(&path) && Path::new(&path).is_dir() {
                folders.push(path);
            } else {
                files.push(path);
            }
        }
        let cwd = if let Some(first_file) = files.first() {
            Path::new(first_file)
                .parent()
                .map(|p| p.to_string_lossy().into_owned())
                .filter(|p| !p.is_empty())
                .unwrap_or_else(|| first_file.clone())
        } else {
            folders[0].clone()
        };

        // Ensure MAIN is selected before `new_thread` so a pinned thread or
        // draft tab doesn't intercept `new_thread` and leave `self.new_thread`
        // hidden behind another tab.
        if self.active_main_tab(cx).as_deref() != Some(crate::shell::MAIN) {
            self.dock
                .update(cx, |m, cx| m.select(crate::shell::MAIN, cx));
        }
        self.set_mode(crate::shell::SidebarMode::Inbox, cx);
        self.new_thread(cx);
        self.choose_new_thread_runner(None, true, cx);
        self.new_thread.picks.cwd = Some(cwd.clone());
        // Flush any previous thread's per-thread tabs before opening the new
        // preview panel, so the next render doesn't treat the new tab as
        // belonging to the thread we just left.
        self.main_context_maybe_changed(cx);
        self.warm_new_thread(cx);

        let composer = self.ensure_new_composer(window, cx);
        let attach: Vec<PathBuf> = if files.is_empty() {
            folders[1..].iter().map(PathBuf::from).collect()
        } else {
            files.iter().map(PathBuf::from).collect()
        };
        if !attach.is_empty() {
            // After this update: the composer reads the app to see whether an
            // SVG gets a preview, and GPUI aborts if the app is being updated.
            window.defer(cx, move |window, cx| {
                composer.update(cx, |c, cx| c.take_paths(attach, window, cx));
            });
        }

        let local_thread = ThreadSummary {
            cwd,
            ..Default::default()
        };
        // Open previews in reverse so the first file or folder ends up active.
        let preview_paths: Vec<&String> = files
            .iter()
            .chain(folders.iter())
            .take(MAX_OPEN_PREVIEW_TABS)
            .collect();
        for path in preview_paths.into_iter().rev() {
            self.open_preview_panel(path, None, None, false, None, &local_thread, cx);
        }
        cx.notify();
    }

    /// The new-thread box from a link. A project this Mac doesn't have, or a
    /// folder that isn't one of the project's, is left out rather than
    /// trusted: the link can come from any app.
    pub(crate) fn compose_from_link(
        &mut self,
        link: thread_link::NewThreadLink,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        // The newest link wins over one still waiting.
        self.waiting_link = None;
        let project = link
            .project
            .as_deref()
            .and_then(|id| self.project(id))
            .cloned();
        match &project {
            Some(p) => self.new_thread_in_project(&p.id, cx),
            None => {
                self.set_mode(crate::shell::SidebarMode::Inbox, cx);
                self.new_thread(cx);
                self.choose_new_thread_runner(None, true, cx);
            }
        }
        if let (Some(p), Some(folder)) = (&project, link.folder.as_deref()) {
            let folder = expand_home(folder);
            if let Some(f) = p.folders.iter().find(|f| expand_home(f) == folder) {
                self.new_thread.picks.cwd = Some(f.clone());
            }
        }
        let composer = self.ensure_new_composer(window, cx);
        composer.update(cx, |c, cx| c.replace_text(link.text, cx));
        cx.notify();
    }
}

impl Threadbear {
    /// A link's thread, once the list is in: one it doesn't have says so
    /// rather than leaving the click with nothing to show for it.
    pub(crate) fn open_linked_thread(
        &mut self,
        id: String,
        activate: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if activate {
            window.activate_window();
        }
        // Not until the lists it could be in have come: this Mac's, and the
        // other Macs' (which can come later, and a link to one of their
        // threads opened at launch went nowhere: Codex's review, 12 Nov).
        // Nor straight away for one the lists don't have: a thread just
        // made (`tb new`, then its link) can come before its first update
        // does, and said it wasn't there (the YouTube panel's Ask Claude, 4 Dec).
        if !self.sidebar.loaded || !self.threads.contains_key(&id) {
            self.wait_for_link(id, cx);
            return;
        }
        // The newest link wins over one still waiting.
        self.waiting_link = None;
        self.set_mode(crate::shell::SidebarMode::Inbox, cx);
        self.open(id, window, cx);
    }
}

/// How long a link waits for the lists before saying its thread isn't there.
const LINK_WAIT: std::time::Duration = std::time::Duration::from_secs(15);
/// How long a link to a thread the lists don't have waits for it to come,
/// once they're in.
const LINK_NEW_WAIT: std::time::Duration = std::time::Duration::from_secs(4);

impl Threadbear {
    /// Holds a link's thread until the lists are in and it's in them
    /// (`try_waiting_link`), and gives up after a while, saying so.
    fn wait_for_link(&mut self, id: String, cx: &mut Context<Self>) {
        // Where the window is, so a thread that comes after Mike has moved
        // on doesn't pull him back (Gemini's and Codex's reviews, 4 Dec).
        // Not before the sidebar's loaded: putting back the last place at
        // launch isn't him moving on.
        let from = self.sidebar.loaded.then(|| self.place());
        self.waiting_link = Some((id, std::time::Instant::now(), from));
        // A little over, so a timer that wakes a hair early doesn't find
        // the wait not quite up and leave the link waiting for nothing.
        for wait in [LINK_NEW_WAIT, LINK_WAIT] {
            cx.spawn(async move |this, cx| {
                let slack = std::time::Duration::from_millis(100);
                cx.background_executor().timer(wait + slack).await;
                this.update(cx, |this, cx| this.try_waiting_link(cx)).ok();
            })
            .detach();
        }
    }

    /// A list has come: opens the waiting link's thread if it's there now,
    /// says it isn't once both lists are in or it's waited long enough, or
    /// goes on waiting.
    pub(crate) fn try_waiting_link(&mut self, cx: &mut Context<Self>) {
        let Some((id, since, from)) = self.waiting_link.clone() else {
            return;
        };
        if from.is_some_and(|from| from != self.place()) {
            self.waiting_link = None;
            return;
        }
        let there = self.threads.contains_key(&id) && self.sidebar.loaded;
        // Lists from before a disconnect may be missing a thread made since,
        // so only connected ones cut the wait short (Codex's review, 4 Dec).
        let lists_in = self.sidebar.loaded && self.remote.heard && self.connected();
        let waited = since.elapsed();
        if !there && !(lists_in && waited >= LINK_NEW_WAIT) && waited < LINK_WAIT {
            return;
        }
        self.waiting_link = None;
        let (me, window) = (cx.entity().downgrade(), self.main_window);
        // Not from inside this update: opening needs the window, and the
        // window's update comes back to this entity.
        cx.defer(move |cx| {
            window
                .update(cx, |_, window, cx| {
                    me.update(cx, |this, cx| {
                        if this.threads.contains_key(&id) && this.sidebar.loaded {
                            this.set_mode(crate::shell::SidebarMode::Inbox, cx);
                            this.open(id, window, cx);
                        } else {
                            this.show_error("That link is to a thread that isn't in your sidebar. It was deleted, or it's on a machine this app can't reach.".into(), cx);
                        }
                    })
                    .ok();
                })
                .ok();
        });
    }
}

/// The automation's `open-url`: a link handed over as macOS hands one to the
/// app, through the same steps.
#[cfg(feature = "automation")]
pub(crate) fn automation(
    app: &Entity<Threadbear>,
    cmd: &serde_json::Value,
    window: AnyWindowHandle,
    cx: &mut App,
) -> Result<serde_json::Value, String> {
    if let Some(list) = cmd.get("urls").and_then(|v| v.as_array()) {
        let urls: Vec<String> = list
            .iter()
            .filter_map(|v| v.as_str().map(str::to_owned))
            .collect();
        let files = thread_link::file_paths(&urls);
        if !files.is_empty() {
            let weak = app.downgrade();
            cx.defer(move |cx| open_files(&weak, window, files, false, cx));
            return Ok(serde_json::json!("ok"));
        }
    }
    let url = cmd["url"].as_str().ok_or("url is the link")?;
    if let Some(path) = thread_link::file_path(url) {
        let weak = app.downgrade();
        cx.defer(move |cx| open_files(&weak, window, vec![path], false, cx));
        return Ok(serde_json::json!("ok"));
    }
    if let Some(link) = thread_link::new_thread(url) {
        let weak = app.downgrade();
        cx.defer(move |cx| compose(&weak, window, link, false, cx));
        return Ok(serde_json::json!("ok"));
    }
    if let Some(tab) = settings_tab(url) {
        let weak = app.downgrade();
        cx.defer(move |cx| open_settings_link(&weak, tab, false, cx));
        return Ok(serde_json::json!("ok"));
    }
    if let Some(link) = thread_link::sign_in(url) {
        let weak = app.downgrade();
        cx.defer(move |cx| open_sign_in(&weak, window, link, false, cx));
        return Ok(serde_json::json!("ok"));
    }
    match thread_link::thread_id(url) {
        Some(id) => {
            // After this command's own update of the window is over.
            let weak = app.downgrade();
            cx.defer(move |cx| show(&weak, window, id, false, cx));
            Ok(serde_json::json!("ok"))
        }
        None => Ok(serde_json::json!("ok not a thread link")),
    }
}
