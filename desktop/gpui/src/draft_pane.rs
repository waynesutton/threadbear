// The right sidebar beside a new thread: Highlights and Files for the folder
// and project picked for it, before there's a thread (threadbear_core::draft_pane).

use crate::app::Threadbear;
use crate::highlights::{icon, palette, with_scroll_bar, Heading, PaneRow, SidePane};
use crate::new_thread::home_dir;
use crate::thread_panels::{draft_tab, pinned_thread};
use gpui_kit::component::v_flex;
use gpui_kit::prelude::*;
use gpui_kit::*;
#[cfg(feature = "automation")]
use serde_json::{json, Value};
use threadbear_core::draft_pane as rules;
use threadbear_core::highlights::{self as core, fold};
use threadbear_core::inbox::ThreadSummary;
use threadbear_core::sidebar as side;

use crate::style::px;

impl Threadbear {
    /// What Highlights, Files and the right rail are for: the open thread
    /// (`pane_thread`), or on a new-thread page the folder it will start in.
    /// Anything that needs a thread the runner knows wants `pane_thread`.
    pub(crate) fn side_thread(&self, cx: &App) -> Option<ThreadSummary> {
        self.pane_thread(cx).or_else(|| self.pane_draft(cx))
    }

    /// The new thread on show in the main panel's group, as the pane reads
    /// threads. None with anything else there, or while its folder isn't
    /// known (another Mac that hasn't said what it has yet).
    fn pane_draft(&self, cx: &App) -> Option<ThreadSummary> {
        let active = self.active_main_tab(cx);
        let tab = active.as_deref().and_then(draft_tab);
        if tab.is_none() {
            let a_threads_tab = active.as_deref().and_then(pinned_thread).is_some();
            if a_threads_tab || !self.new_page_showing() {
                return None;
            }
        }
        let logins = self.new_thread_logins_for(tab)?;
        let cwd = self.with_draft_for(tab, logins, |d| d.cwd());
        if cwd.is_empty() {
            return None;
        }
        let picks = self.draft_picks(tab);
        Some(rules::stand_in(
            cwd,
            picks.runner.clone(),
            picks.project.as_deref(),
            &self.projects.list,
        ))
    }

    /// The main panel's own page is the new thread's (`render_main_panel`).
    fn new_page_showing(&self) -> bool {
        self.selected.is_none()
            && self.pane.is_none()
            && self.settings_window.is_none()
            && self.skills_page.is_none()
            && self.home_page().is_none()
            && self.open_project().is_none()
            && !self.archive_page_showing()
    }
}

/// Where the folder is: what it's in, and whose Mac when it isn't this one.
fn folder_detail(draft: &ThreadSummary, app: &Threadbear) -> String {
    let parent = core::text::folder(&draft.cwd, None, &home_dir());
    match draft.runner_id.as_deref() {
        Some(runner) => format!("{parent} on {}", app.runner_name_of(runner)),
        None => parent,
    }
}

impl SidePane {
    /// Highlights beside a new thread: its folder, the project's brief, and
    /// the threads already at work there.
    pub(crate) fn render_draft_highlights(
        &mut self,
        draft: &ThreadSummary,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let p = palette(cx);
        let Some(app) = self.app.upgrade() else {
            return div().into_any_element();
        };
        let clock = side::local_now();
        let (detail, here) = {
            let app = app.read(cx);
            let threads = app.threads.values().map(|t| &**t);
            (
                folder_detail(draft, app),
                rules::threads_here(draft, threads, crate::now_ms()),
            )
        };
        let mut list = v_flex().pb(px(16.)).child(self.heading(
            Heading {
                key: "draftFolder".to_owned(),
                title: "Folder".into(),
                icon: Some(icon("folder", 11., p.secondary).into_any_element()),
                count: None,
                folded: false,
                foldable: false,
                accessory: None,
            },
            p,
            cx,
        ));
        let row = PaneRow::new("hl-draft-folder", core::last_component(&draft.cwd))
            .icon("folder")
            .detail(Some(detail))
            .tip("Show what's in it, in Files")
            .on_click(|this, _, cx| {
                if let Some(app) = this.app.upgrade() {
                    app.update(cx, |app, cx| app.show_pane(crate::shell::FILES, cx));
                }
            });
        list = list.child(row.render(p, cx));
        let projects = core::project_rows(draft, |id| self.projects.get(id).cloned());
        for (index, row) in projects.iter().enumerate() {
            list = list.child(self.project_block(row, index == 0, draft, p, window, cx));
        }
        if !here.is_empty() {
            let folded = self.is_folded(fold::THREADS_HERE);
            list = list.child(self.heading(
                Heading {
                    key: fold::THREADS_HERE.to_owned(),
                    title: "Threads in this folder".into(),
                    icon: Some(icon("text.alignleft", 11., p.secondary).into_any_element()),
                    count: Some(here.len()),
                    folded,
                    foldable: true,
                    accessory: None,
                },
                p,
                cx,
            ));
            if !folded {
                for row in &here {
                    list = list.child(self.thread_row("here", row, &clock, p, cx));
                }
            }
        }
        let list = div()
            .id("highlights-scroll")
            .overflow_y_scroll()
            .restrict_scroll_to_axis()
            .child(list);
        with_scroll_bar(list, &self.scroll, "highlights-scroll-bar")
            .size_full()
            .into_any_element()
    }

    /// The same, for the dump's `panels.pane`.
    #[cfg(feature = "automation")]
    pub(crate) fn fill_draft_dump(
        &self,
        pane: &mut serde_json::Map<String, Value>,
        draft: &ThreadSummary,
        cx: &App,
    ) {
        let Some(app) = self.app.upgrade() else {
            return;
        };
        let app = app.read(cx);
        let clock = side::local_now();
        let mut out = vec![json!({
            "key": "draftFolder", "title": "Folder", "count": 1, "folded": false,
            "rows": [{ "title": core::last_component(&draft.cwd), "detail": folder_detail(draft, app), "symbol": "folder" }],
        })];
        let projects = core::project_rows(draft, |id| self.projects.get(id).cloned());
        for (index, row) in projects.iter().enumerate() {
            out.push(self.project_brief_dump(row, index == 0, draft, &clock, cx));
        }
        let here = rules::threads_here(draft, app.threads.values().map(|t| &**t), crate::now_ms());
        if !here.is_empty() {
            let folded = self.is_folded(fold::THREADS_HERE);
            let rows: Vec<Value> = here
                .iter()
                .filter(|_| !folded)
                .map(|r| json!({ "title": r.thread.title, "detail": core::started_detail(r, &clock), "symbol": core::started_icon(r.state) }))
                .collect();
            out.push(json!({ "key": fold::THREADS_HERE, "title": "Threads in this folder", "count": here.len(), "folded": folded, "rows": rows }));
        }
        pane.insert("sections".into(), Value::Array(out));
    }
}
