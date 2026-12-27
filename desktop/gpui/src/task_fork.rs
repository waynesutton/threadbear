//! fork: tasks. What One Tasks adds to Mike's Tasks page and drawer
//! (prds/tasks-merge.md): favorites, due times, photos, Linear, a card's
//! right-click menu and the Linear-style keys. The columns themselves are in
//! task_columns.rs. Everything here does nothing until the runner answers
//! `tasks.board`, so with the experiment off Mike's page is as he draws it.
use crate::app::Threadbear;
use crate::highlights::{tipped, tipped_as};
use crate::linear_send::{linear_mark, LinearHost};
use crate::shell::SidebarMode;
use crate::sidebar::{MenuAction, MenuRow};
use crate::style::{self, px};
use crate::task_columns::ColumnAction;
use crate::task_keys::{favorite_icon, task_key, TaskKey};
use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::{h_flex, v_flex, Disableable as _, Sizable as _, WindowExt as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use threadbear_core::chrono::{Local, NaiveDate, NaiveTime};
use threadbear_core::project_tasks::{Priority, ProjectTask};
use threadbear_core::task_board::{due_label, due_parts, due_value, due_when};
use threadbear_core::task_dates::{self, Due};

/// Today's local date.
pub(crate) fn today() -> NaiveDate {
    Local::now().date_naive()
}

/// Parses trailing date, time and priority tokens out of a quick-add title.
pub(crate) fn quick_fields(title: &str) -> threadbear_core::task_dates::QuickFields {
    threadbear_core::task_dates::quick_fields(title, today(), Local::now().time())
}

/// A picture from storage, off the UI thread, held to 10 MB.
pub(crate) async fn fetch_picture(url: String) -> Result<Arc<Image>, String> {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(std::time::Duration::from_secs(20)))
        .build()
        .into();
    let mut response = agent.get(&url).call().map_err(|e| e.to_string())?;
    let bytes = response
        .body_mut()
        .with_config()
        .limit(10 * 1024 * 1024)
        .read_to_vec()
        .map_err(|e| e.to_string())?;
    let format = crate::viewer::format_of("", &bytes).ok_or("Unsupported picture format")?;
    Ok(Arc::new(Image::from_bytes(format, bytes)))
}

/// "Synced 3 min ago", from a task's linear.syncedAt.
pub(crate) fn synced_words(at: Option<f64>, now: i64) -> String {
    let Some(at) = at else {
        return "Not synced yet".into();
    };
    let mins = ((now - at as i64) / 60_000).max(0);
    let plural = |n: i64| if n == 1 { "" } else { "s" };
    match mins {
        0 => "Synced just now".into(),
        1..60 => format!("Synced {mins} min ago"),
        60..1440 => format!("Synced {} hour{} ago", mins / 60, plural(mins / 60)),
        _ => format!("Synced {} day{} ago", mins / 1440, plural(mins / 1440)),
    }
}

/// A task's Linear issue, as stored in taskExtras.linear.
#[derive(Clone, Default, PartialEq, serde::Deserialize, serde::Serialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct LinearLink {
    pub state: String,
    pub request_id: String,
    pub claimed_at: Option<f64>,
    pub team_id: String,
    pub team_name: String,
    pub project_id: Option<String>,
    pub project_name: Option<String>,
    pub issue_id: Option<String>,
    pub identifier: Option<String>,
    pub url: Option<String>,
    pub status: Option<String>,
    pub status_type: Option<String>,
    pub sync: bool,
    pub issue_updated_at: Option<String>,
    pub synced_at: Option<f64>,
    pub error: Option<String>,
    pub waiting_url: Option<String>,
    pub missing: bool,
}

impl LinearLink {
    pub(crate) fn linked(&self) -> bool {
        self.state == "linked" && self.identifier.is_some()
    }
}

/// A highlight's way back from a task: its URL, or the thread that has it.
pub(crate) fn link_to_highlight(
    item: &threadbear_core::highlights::Highlight,
    thread: &threadbear_core::inbox::ThreadSummary,
) -> Value {
    match &item.url {
        Some(url) if !url.starts_with("file://") => {
            json!({"kind": "link", "title": item.title, "url": url, "threadId": thread.id})
        }
        _ => {
            json!({"kind": "thread", "title": thread.title, "threadId": thread.id})
        }
    }
}

/// What a task has beyond Mike's fields (`tasks.extras`).
#[derive(Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub(crate) struct Extra {
    pub(crate) task_id: String,
    pub(crate) favorite: bool,
    images: Vec<Photo>,
    linear: Option<LinearLink>,
}

#[derive(Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct Photo {
    storage_id: String,
    title: String,
    url: Option<String>,
}

/// One Tasks' own controls: the page's focus and search, and pictures read.
#[derive(Default)]
pub(crate) struct ForkPage {
    focus: Option<FocusHandle>,
    /// Opened, and not drawn yet: its first frame takes the keyboard.
    takes_keys: bool,
    search: Option<(Entity<InputState>, Subscription)>,
    pub(crate) hovered: Option<String>,
    pictures: HashMap<String, Option<Arc<Image>>>,
    /// A task's page asked for before the tasks were in (a notification).
    pub(crate) opening: Option<String>,
    attaching: Option<String>,
    refreshing: Option<String>,
    /// Linear is connected and can be offered (`linear.status`).
    pub(crate) linear_ready: bool,
    /// `tasks.settings`: this runner's id, the reminders and Linear's defaults.
    pub(crate) settings: Value,
}

/// What a card's menu, a key or the drawer does to one task.
#[derive(Clone, Debug, PartialEq)]
pub(crate) enum CardAction {
    Column(String),
    Priority(Option<Priority>),
    Due(Option<String>),
    PickDue,
    Favorite,
    SendToThread,
    Done,
    Drop,
    ChoosePhotos,
    PastePhotos,
    SendToLinear,
    LinkLinear,
    OpenLinear,
    SyncLinear(bool),
    UnlinkLinear,
}

fn card(task: &ProjectTask, action: CardAction) -> MenuAction {
    MenuAction::TaskColumn(ColumnAction::Card {
        project_id: task.project_id.clone(),
        task_id: task.id.clone(),
        action,
    })
}

fn chip(id: impl Into<ElementId>, cx: &App) -> Stateful<Div> {
    let hover = style::hover_fill(cx);
    h_flex()
        .id(id.into())
        .role(Role::Button)
        .gap(px(5.))
        .items_center()
        .px(px(7.))
        .py(px(3.))
        .rounded(px(5.))
        .bg(style::chip_fill(cx))
        .border_1()
        .border_color(style::card_border(cx))
        .cursor_pointer()
        .hover(move |s| s.bg(hover))
        .text_size(px(style::size::SMALL))
}

// The page itself: opening it, its focus, search and header.
impl Threadbear {
    /// The old Tasks were copied in, so this is the only Tasks (⌘7).
    pub(crate) fn one_tasks(&self) -> bool {
        self.tasks.workspace
    }

    pub(crate) fn show_tasks(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.task_workspace_on() {
            self.show_one_tasks(window, cx);
        }
    }

    pub(crate) fn toggle_tasks(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.task_workspace_on() {
            self.toggle_one_tasks(window, cx);
        }
    }

    pub(crate) fn open_project_tasks(
        &mut self,
        id: String,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if self.task_workspace_on() {
            self.tasks.page.show_project(id);
            self.show_one_tasks(window, cx);
        } else {
            self.open_project_page(&id, cx);
        }
    }

    pub(crate) fn open_task(&mut self, id: String, window: &mut Window, cx: &mut Context<Self>) {
        self.open_one_task(id, window, cx);
    }

    /// Switches the main panel back to the thread view (Inbox) rather than
    /// falling back to a previous sidebar section.
    pub(crate) fn return_main_to_thread_view(&mut self, cx: &mut Context<Self>) {
        self.mode = crate::shell::SidebarMode::Inbox;
        self.shows_home = false;
        self.projects.open = None;
        self.archive.open = None;
        self.close_settings(cx);
        self.close_notes(cx);
        self.close_skills(cx);
        self.notify_threads_panel(cx);
        self.sync_menus(cx);
        cx.notify();
    }

    /// Highlights' Add to Tasks: creates a project task linked to the thread/URL.
    pub(crate) fn add_task_from(&mut self, title: String, link: Value, cx: &mut Context<Self>) {
        if !self.task_workspace_on() && !self.project_tasks_on() {
            self.show_error(
                "Tasks is off. Turn on Tasks in Settings, General, Experiments.".into(),
                cx,
            );
            return;
        }
        let thread_id = link["threadId"].as_str().map(String::from);
        let project_id = thread_id
            .as_deref()
            .and_then(|tid| self.threads.get(tid))
            .and_then(|t| t.projects.as_deref()?.first().map(|p| p.id.clone()))
            .unwrap_or_else(|| "unfiled".into());
        let mut args = json!({
            "projectId": project_id,
            "title": title,
        });
        if let Some(tid) = thread_id {
            args["threadIds"] = json!([tid]);
        }
        if let Some(url) = link["url"].as_str() {
            args["links"] =
                json!([{"title": link["title"].as_str().unwrap_or(&title), "url": url}]);
        }
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let result = crate::call(client, "tasks.create", args).await;
            this.update(cx, |this, cx| match result {
                Ok(_) => {
                    this.show_import_note(format!("Added to Tasks: {title}"), cx);
                    this.load_project_tasks(cx);
                }
                Err(e) => {
                    this.show_error(format!("Couldn't add {title} to Tasks: {}", e.message), cx)
                }
            })
            .ok();
        })
        .detach();
    }

    /// Whether an experiment's keys work: ⌘7 works whenever the
    /// bar has its Tasks button.
    pub(crate) fn key_experiment_on(&self, id: &str) -> bool {
        self.experiment_on(id) || (id == "taskWorkspace" && self.task_workspace_on())
    }

    fn fork_on(&self) -> bool {
        self.tasks.fork.board.is_some()
    }

    fn extra(&self, task_id: &str) -> Option<&Extra> {
        self.tasks.fork.extras.get(task_id)
    }

    pub(crate) fn is_favorite_task(&self, task_id: &str) -> bool {
        self.extra(task_id).is_some_and(|x| x.favorite)
    }

    fn task_page_focus(&mut self, cx: &mut Context<Self>) -> FocusHandle {
        self.tasks
            .fork
            .page
            .focus
            .get_or_insert_with(|| cx.focus_handle())
            .clone()
    }

    pub(crate) fn show_one_tasks(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.show_activity_page(SidebarMode::Tasks, window, cx);
        let focus = self.task_page_focus(cx);
        window.focus(&focus, cx);
        self.tasks.fork.page.takes_keys = true;
        crate::web_panels::keyboard_to_app(window);
        self.sync_menus(cx);
    }

    pub(crate) fn toggle_one_tasks(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.home_page() == Some(SidebarMode::Tasks) {
            self.return_main_to_thread_view(cx);
        } else {
            self.reveal_ready_tasks();
            self.show_one_tasks(window, cx);
        }
    }

    /// One task's drawer, from a notification or a row outside Tasks. Kept
    /// for when the tasks are in, if the click is what started the app.
    pub(crate) fn open_one_task(
        &mut self,
        id: String,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if !self.task_workspace_on() {
            self.tasks.fork.page.opening = Some(id);
            return;
        }
        self.show_one_tasks(window, cx);
        self.open_workspace_task(&id, window, cx);
    }

    /// Opens the task asked for before the tasks were in, now they are.
    pub(crate) fn open_waiting_task(&mut self, cx: &mut Context<Self>) {
        let Some(id) = self.tasks.fork.page.opening.take() else {
            return;
        };
        let (me, main) = (cx.entity().downgrade(), self.main_window);
        cx.defer(move |cx| {
            main.update(cx, |_, window, cx| {
                me.update(cx, |this, cx| this.open_one_task(id, window, cx))
                    .ok();
            })
            .ok();
        });
    }

    /// Makes what the page needs a window for. Nothing while it's off.
    pub(crate) fn prepare_task_fork(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Option<FocusHandle> {
        if !self.fork_on() {
            return None;
        }
        if self.tasks.fork.page.search.is_none() {
            let input = cx.new(|cx| InputState::new(window, cx).placeholder("Search tasks"));
            let sub = cx.subscribe(&input, |_, _, ev: &InputEvent, cx| {
                if matches!(ev, InputEvent::Change) {
                    cx.notify();
                }
            });
            self.tasks.fork.page.search = Some((input, sub));
        }
        let focus = self.task_page_focus(cx);
        // A frame drawn between opening the page and the page itself (a busy
        // Mac) has nowhere for its focus, so the shell takes the keyboard
        // (app.rs, `focus_lost`), and C and / did nothing until a click
        // (19 Dec). Not from a field Wayne has gone to meanwhile.
        if std::mem::take(&mut self.tasks.fork.page.takes_keys)
            && (window.focused(cx).is_none() || self.root_focus.is_focused(window))
        {
            // Leaves AppKit's keyboard where it is: `show_one_tasks` asked for it.
            window.focus(&focus, cx);
        }
        Some(focus)
    }

    /// Whether the search leaves a task on the page.
    pub(crate) fn task_search_shows(&self, task: &ProjectTask, cx: &App) -> bool {
        let Some((input, _)) = &self.tasks.fork.page.search else {
            return true;
        };
        let needle = input.read(cx).value().trim().to_lowercase();
        needle.is_empty()
            || task.title.to_lowercase().contains(&needle)
            || format!("#{}", task.number).contains(&needle)
            || task.tags.iter().any(|t| t.to_lowercase().contains(&needle))
            || task
                .details
                .as_deref()
                .is_some_and(|d| d.to_lowercase().contains(&needle))
    }

    /// Search, Add from Linear and the settings, beside Mike's New task.
    pub(crate) fn render_fork_header(&self, cx: &Context<Self>) -> Vec<AnyElement> {
        let Some((search, _)) = self
            .tasks
            .fork
            .page
            .search
            .as_ref()
            .filter(|_| self.fork_on())
        else {
            return vec![];
        };
        let typed = search.clone();
        let mut out = vec![tipped_as(
            div()
                .id("task-search")
                .w(px(170.))
                .flex_none()
                .capture_key_down(cx.listener(move |this, ev: &KeyDownEvent, window, cx| {
                    if ev.keystroke.key == "escape" {
                        typed.update(cx, |s, cx| s.set_value("", window, cx));
                        let focus = this.task_page_focus(cx);
                        window.focus(&focus, cx);
                        crate::web_panels::keyboard_to_app(window);
                        cx.stop_propagation();
                        cx.notify();
                    }
                })),
            "Search tasks (/)",
            Role::GenericContainer,
        )
        .child(Input::new(search).small())
        .into_any_element()];
        if self.tasks.fork.page.linear_ready {
            out.push(
                tipped(
                    chip("task-linear-import", cx)
                        .child(linear_mark(12., style::secondary_text(cx))),
                    "Add from Linear",
                )
                .on_click(cx.listener(|this, _: &ClickEvent, window, cx| {
                    this.open_task_linear_import(window, cx)
                }))
                .into_any_element(),
            );
        }
        out.push(
            tipped(
                chip("task-settings", cx).child(
                    crate::icons::symbol("slider.horizontal.3")
                        .with_size(px(12.))
                        .text_color(style::secondary_text(cx)),
                ),
                "Reminders and Linear settings",
            )
            .on_click(
                cx.listener(|this, _: &ClickEvent, window, cx| this.open_task_settings(window, cx)),
            )
            .into_any_element(),
        );
        out
    }

    /// The old Tasks' Linear-style keys, on the card under the pointer, else
    /// the open one. Only with the page itself focused, so typing is typing.
    pub(crate) fn handle_fork_task_key(
        &mut self,
        ev: &KeyDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let focused = self
            .tasks
            .fork
            .page
            .focus
            .as_ref()
            .is_some_and(|f| f.is_focused(window));
        if !focused || self.has_active_task_editor() || window.has_active_dialog(cx) {
            return;
        }
        if ev.keystroke.key == "escape" && !ev.keystroke.modifiers.modified() {
            match self.tasks.active_drawer.clone() {
                Some((pid, _)) => self.select_project_task(&pid, None, cx),
                None => self.return_main_to_thread_view(cx),
            }
            return cx.stop_propagation();
        }
        let Some(key) = task_key(ev.keystroke.key.as_str(), &ev.keystroke.modifiers) else {
            return;
        };
        match key {
            TaskKey::NewTask => {
                self.focus_quick_task(window, cx);
                return cx.stop_propagation();
            }
            TaskKey::Search => {
                if let Some((input, _)) = &self.tasks.fork.page.search {
                    input.update(cx, |s, cx| s.focus(window, cx));
                    crate::web_panels::keyboard_to_app(window);
                }
                return cx.stop_propagation();
            }
            _ => {}
        }
        let hovered = self.tasks.fork.page.hovered.clone();
        let open = self.tasks.active_drawer.as_ref().map(|(_, id)| id.clone());
        let task = hovered
            .and_then(|id| self.any_task(&id))
            .or_else(|| open.and_then(|id| self.any_task(&id)));
        let Some(task) = task else { return };
        cx.stop_propagation();
        let at = window.mouse_position();
        let rows = match key {
            TaskKey::Status => self.task_column_rows(&task),
            TaskKey::Priority => task_priority_rows(&task),
            TaskKey::Due => task_due_rows(&task),
            TaskKey::ClearDue => return self.set_task_due_value(&task, None, cx),
            TaskKey::Delete => return self.drop_task(&task, cx),
            TaskKey::Favorite => return self.toggle_task_favorite(&task.id, cx),
            TaskKey::Rename => {
                self.open_workspace_task(&task.id, window, cx);
                return self.start_editing_task_title(&task, window, cx);
            }
            TaskKey::Description => {
                self.open_workspace_task(&task.id, window, cx);
                return self.start_editing_task_details(&task, window, cx);
            }
            TaskKey::NewTask | TaskKey::Search => return,
        };
        self.open_menu(None, rows, at, false, window, cx);
    }

    fn any_task(&self, id: &str) -> Option<ProjectTask> {
        self.tasks
            .by_project
            .values()
            .flatten()
            .find(|t| t.id == id)
            .cloned()
    }
}

fn task_priority_rows(task: &ProjectTask) -> Vec<MenuRow> {
    let mut rows: Vec<MenuRow> = Priority::ALL
        .iter()
        .map(|&p| {
            MenuRow::item(
                p.label(),
                p.symbol(),
                card(task, CardAction::Priority(Some(p))),
            )
            .checked(task.priority == Some(p))
        })
        .collect();
    rows.push(
        MenuRow::item(
            "No priority",
            "minus",
            card(task, CardAction::Priority(None)),
        )
        .checked(task.priority.is_none()),
    );
    rows
}

/// The quick days, which keep the task's time, its time, and any other day.
fn task_due_rows(task: &ProjectTask) -> Vec<MenuRow> {
    let today = today();
    let current = task.due.as_deref().and_then(due_parts);
    let time = current.and_then(|(_, t)| t);
    let mut rows: Vec<MenuRow> = task_dates::quick_picks(today)
        .into_iter()
        .map(|(label, day)| {
            MenuRow::item(
                label,
                "calendar",
                card(task, CardAction::Due(Some(due_value(day, time)))),
            )
            .checked(current.is_some_and(|(d, _)| d == day))
        })
        .collect();
    let day = current.map_or(today, |(d, _)| d);
    let times = [9, 12, 15, 18]
        .into_iter()
        .filter_map(|h| NaiveTime::from_hms_opt(h, 0, 0))
        .map(|t| {
            MenuRow::item(
                task_dates::time_label(t, style::uses_24_hour_clock()),
                "clock",
                card(task, CardAction::Due(Some(due_value(day, Some(t))))),
            )
            .checked(time == Some(t))
        })
        .chain(time.map(|_| {
            MenuRow::item(
                "No time",
                "minus",
                card(task, CardAction::Due(Some(due_value(day, None)))),
            )
        }))
        .collect();
    rows.push(MenuRow::submenu("Time", "clock", times));
    rows.push(MenuRow::item(
        "Pick a date and time…",
        "calendar.badge.clock",
        card(task, CardAction::PickDue),
    ));
    if task.due.is_some() {
        rows.push(MenuRow::separator());
        rows.push(MenuRow::item(
            "Remove due date",
            "xmark",
            card(task, CardAction::Due(None)),
        ));
    }
    rows
}

// One task: its card's chips and menu, and what they do.
impl Threadbear {
    fn task_column_rows(&self, task: &ProjectTask) -> Vec<MenuRow> {
        let Some(board) = &self.tasks.fork.board else {
            return vec![];
        };
        let here = board.column_of(task.state, task.list.as_deref());
        board
            .ordered()
            .into_iter()
            .map(|c| {
                MenuRow::item(
                    c.name.clone(),
                    "circle",
                    card(task, CardAction::Column(c.id.clone())),
                )
                .checked(c.id == here)
            })
            .collect()
    }

    fn task_linear_rows(&self, task: &ProjectTask) -> Vec<MenuRow> {
        if !self.tasks.fork.page.linear_ready {
            return vec![];
        }
        let linear = self
            .extra(&task.id)
            .and_then(|x| x.linear.clone())
            .unwrap_or_default();
        if linear.linked() {
            return vec![
                MenuRow::item(
                    "Open in Linear",
                    "arrow.up.forward.square",
                    card(task, CardAction::OpenLinear),
                ),
                MenuRow::item(
                    if linear.sync {
                        "Stop syncing"
                    } else {
                        "Keep in sync"
                    },
                    "arrow.triangle.2.circlepath",
                    card(task, CardAction::SyncLinear(!linear.sync)),
                ),
                MenuRow::item(
                    "Unlink from Linear",
                    "xmark.circle",
                    card(task, CardAction::UnlinkLinear),
                ),
            ];
        }
        if linear.state == "creating" || task.state.closed() {
            return vec![];
        }
        vec![
            MenuRow::item(
                "Send to Linear…",
                "paperplane",
                card(task, CardAction::SendToLinear),
            ),
            MenuRow::item(
                "Link to Linear issue…",
                "link",
                card(task, CardAction::LinkLinear),
            ),
        ]
    }

    /// A card's right-click menu.
    pub(crate) fn open_card_menu(
        &mut self,
        task: &ProjectTask,
        at: Point<Pixels>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let mut rows = vec![
            MenuRow::submenu("Move to", "arrow.right.circle", self.task_column_rows(task)),
            MenuRow::submenu("Priority", "flag", task_priority_rows(task)),
            MenuRow::submenu("Due date", "calendar", task_due_rows(task)),
            MenuRow::item(
                if self.is_favorite_task(&task.id) {
                    "Remove from Favorites"
                } else {
                    "Add to Favorites"
                },
                "star",
                card(task, CardAction::Favorite),
            ),
            MenuRow::separator(),
            MenuRow::item(
                "Send to thread",
                "bubble.left.and.bubble.right",
                card(task, CardAction::SendToThread),
            ),
        ];
        rows.extend(self.task_linear_rows(task));
        if !task.state.closed() {
            rows.push(MenuRow::separator());
            rows.push(MenuRow::item(
                "Mark done",
                "checkmark",
                card(task, CardAction::Done),
            ));
            rows.push(MenuRow::item(
                "Drop this task",
                "trash",
                card(task, CardAction::Drop),
            ));
        }
        self.open_menu(None, rows, at, false, window, cx);
    }

    pub(crate) fn run_card_action(
        &mut self,
        project_id: &str,
        task_id: &str,
        action: CardAction,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(task) = self
            .task_for(project_id, task_id)
            .or_else(|| self.any_task(task_id))
        else {
            return;
        };
        match action {
            CardAction::Column(id) => {
                let column = self
                    .tasks
                    .fork
                    .board
                    .as_ref()
                    .and_then(|b| b.column(&id).cloned());
                if let Some(column) = column {
                    self.move_task_to_column(&task.project_id, &task.id, &column, None, cx);
                }
            }
            CardAction::Priority(priority) => {
                let wire = priority.map(|p| p.label().to_lowercase());
                let fields = Map::from_iter([("priority".into(), json!(wire))]);
                self.patch_project_task(&task, move |t| t.priority = priority, fields, cx);
            }
            CardAction::Due(due) => self.set_task_due_value(&task, due, cx),
            CardAction::PickDue => self.pick_task_due(&task, window, cx),
            CardAction::Favorite => self.toggle_task_favorite(&task.id, cx),
            CardAction::SendToThread => {
                self.discuss_project_task(&task.project_id, &task, window, cx)
            }
            CardAction::Done => self.resolve_task(&task, None, cx),
            CardAction::Drop => self.drop_task(&task, cx),
            CardAction::ChoosePhotos => self.choose_task_photos(task.id, window, cx),
            CardAction::PastePhotos => {
                let pictures = crate::task_sheets::copied_pictures(cx);
                if pictures.is_empty() {
                    self.show_error("There’s no picture on the clipboard.".to_owned(), cx);
                } else {
                    self.add_task_photos(task.id, pictures, cx);
                }
            }
            CardAction::SendToLinear => self.open_task_linear_send(&task, window, cx),
            CardAction::LinkLinear => {
                let (app, id) = (cx.entity().downgrade(), task.id.clone());
                crate::task_sheets::link_linear(
                    &task.title,
                    move |issue, sync, cx| {
                        app.update(cx, |app, cx| {
                            let args = json!({"taskId": id, "issue": issue, "sync": sync});
                            app.task_linear_call("linear.link", args, Some("Linked to Linear"), cx);
                        })
                        .ok();
                    },
                    window,
                    cx,
                );
            }
            CardAction::OpenLinear => {
                let url = self
                    .extra(&task.id)
                    .and_then(|x| x.linear.as_ref())
                    .and_then(|l| l.url.clone());
                if let Some(url) = url {
                    crate::open_gate::open_web(&url, cx);
                }
            }
            CardAction::SyncLinear(on) => self.set_task_linear_sync(&task.id, on, cx),
            CardAction::UnlinkLinear => {
                let gone = self
                    .tasks
                    .fork
                    .extras
                    .get_mut(&task.id)
                    .and_then(|x| x.linear.take());
                let key = gone
                    .and_then(|l| l.identifier)
                    .unwrap_or_else(|| "Linear".into());
                let note = format!("Unlinked from {key}. The issue is still there.");
                self.task_linear_call("linear.unlink", json!({"taskId": task.id}), Some(&note), cx);
            }
        }
    }

    fn set_task_due_value(
        &mut self,
        task: &ProjectTask,
        due: Option<String>,
        cx: &mut Context<Self>,
    ) {
        if due == task.due {
            return;
        }
        let fields = Map::from_iter([("due".into(), json!(due))]);
        self.patch_project_task(task, move |t| t.due = due, fields, cx);
    }

    fn pick_task_due(&mut self, task: &ProjectTask, window: &mut Window, cx: &mut Context<Self>) {
        let current = task.due.as_deref().and_then(due_parts);
        let app = cx.entity().downgrade();
        let (pid, id) = (task.project_id.clone(), task.id.clone());
        crate::task_sheets::pick_due(
            &task.title,
            current.map(|(d, _)| d),
            current.and_then(|(_, t)| t),
            move |day, time, cx| {
                app.update(cx, |app, cx| {
                    if let Some(task) = app.task_for(&pid, &id) {
                        app.set_task_due_value(&task, Some(due_value(day, time)), cx);
                    }
                })
                .ok();
            },
            window,
            cx,
        );
    }

    /// The star, shown at once and put back if the runner refuses it.
    pub(crate) fn toggle_task_favorite(&mut self, task_id: &str, cx: &mut Context<Self>) {
        if !self.fork_on() {
            return;
        }
        let on = !self.is_favorite_task(task_id);
        let id = task_id.to_owned();
        // A load already on its way would put the old star back.
        self.tasks.fork.generation += 1;
        self.tasks
            .fork
            .extras
            .entry(id.clone())
            .or_default()
            .favorite = on;
        cx.notify();
        let going = crate::call_action(
            self.client.clone(),
            "tasks.favorite",
            json!({"taskId": id, "favorite": on}),
        );
        cx.spawn(async move |this, cx| {
            let result = going.await;
            this.update(cx, |this, cx| {
                if let Err(error) = result {
                    this.tasks.fork.extras.entry(id).or_default().favorite = !on;
                    this.show_error(error.message, cx);
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    /// A card's due date, priority, star, Linear key and photos, under its title.
    pub(crate) fn render_card_extras(
        &self,
        task: &ProjectTask,
        cx: &Context<Self>,
    ) -> Option<AnyElement> {
        if !self.fork_on() {
            return None;
        }
        let secondary = style::secondary_text(cx);
        let line = |color: Hsla, icon: Option<AnyElement>, text: String| {
            h_flex()
                .flex_none()
                .gap(px(3.))
                .items_center()
                .text_color(color)
                .children(icon)
                .child(text)
        };
        let symbol = |name: &str, color: Hsla| {
            crate::icons::symbol(name)
                .with_size(px(11.))
                .text_color(color)
                .into_any_element()
        };
        let mut parts: Vec<AnyElement> = vec![];
        if self.is_favorite_task(&task.id) {
            let star = favorite_icon(true, 11., cx).into_any_element();
            parts.push(line(secondary, Some(star), "Favorite".into()).into_any_element());
        }
        if let Some((day, time)) = task.due.as_deref().and_then(due_parts) {
            let now = Local::now().naive_local();
            let color = match due_when(day, time, now) {
                _ if task.state.closed() => secondary,
                Due::Overdue => style::removed_text(cx),
                Due::Today => style::needs_you_text(cx),
                Due::Later => secondary,
            };
            let text = due_label(day, time, now.date(), style::uses_24_hour_clock());
            parts.push(line(color, Some(symbol("calendar", color)), text).into_any_element());
        }
        if let Some(p) = task.priority {
            let color = crate::project_tasks::priority_color(p, cx);
            parts.push(
                line(secondary, Some(symbol(p.symbol(), color)), p.label().into())
                    .into_any_element(),
            );
        }
        if let Some(x) = self.extra(&task.id) {
            if let Some(l) = &x.linear {
                let (color, text) = match (l.linked(), l.state.as_str()) {
                    (true, _) => (secondary, l.identifier.clone().unwrap_or_default()),
                    (_, "failed") => (style::failed_text(cx), "Couldn’t send to Linear".into()),
                    _ => (secondary, "Sending to Linear…".into()),
                };
                let mark = linear_mark(11., color).into_any_element();
                parts.push(line(color, Some(mark), text).into_any_element());
            }
            if !x.images.is_empty() {
                let count = x.images.len().to_string();
                parts.push(
                    line(secondary, Some(symbol("photo", secondary)), count).into_any_element(),
                );
            }
        }
        (!parts.is_empty()).then(|| {
            h_flex()
                .flex_wrap()
                .gap(px(8.))
                .text_size(px(style::size::DETAIL))
                .children(parts)
                .into_any_element()
        })
    }
}

// The drawer's rows.
impl Threadbear {
    /// The column, in place of Mike's List: it sets the state and the list.
    pub(crate) fn render_prop_column(
        &self,
        task: &ProjectTask,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let board = self.tasks.fork.board.as_ref()?;
        let name = board
            .column(board.column_of(task.state, task.list.as_deref()))?
            .name
            .clone();
        let task = task.clone();
        Some(
            tipped(
                crate::project_task_drawer::field_button("task-prop-column", cx).child(name),
                "Move to another column",
            )
            .on_click(cx.listener(move |this, ev: &ClickEvent, window, cx| {
                let rows = this.task_column_rows(&task);
                let at = ev.position();
                this.open_menu(None, rows, point(at.x, at.y + px(12.)), false, window, cx);
            }))
            .into_any_element(),
        )
    }

    /// The due date with its time, over a menu of days.
    pub(crate) fn render_fork_due(
        &self,
        task: &ProjectTask,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !self.fork_on() {
            return None;
        }
        let faint = style::faint_text(cx);
        let today = today();
        let label = task
            .due
            .as_deref()
            .and_then(due_parts)
            .map(|(d, t)| due_label(d, t, today, style::uses_24_hour_clock()));
        let task = task.clone();
        Some(
            tipped(
                crate::project_task_drawer::field_button("task-prop-due", cx)
                    .when(label.is_none(), |s| s.text_color(faint))
                    .child(
                        crate::icons::symbol("calendar")
                            .with_size(px(11.))
                            .text_color(faint),
                    )
                    .child(label.unwrap_or_else(|| "Set date".into())),
                "Set or clear the due date. With a time, it reminds you.",
            )
            .on_click(cx.listener(move |this, ev: &ClickEvent, window, cx| {
                style::refresh_system_clock();
                let at = ev.position();
                this.open_menu(
                    None,
                    task_due_rows(&task),
                    point(at.x, at.y + px(12.)),
                    false,
                    window,
                    cx,
                );
            }))
            .into_any_element(),
        )
    }

    pub(crate) fn render_drawer_star(
        &self,
        task: &ProjectTask,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !self.fork_on() {
            return None;
        }
        let on = self.is_favorite_task(&task.id);
        let id = task.id.clone();
        Some(
            tipped(
                crate::task_work_card::icon_button("task-drawer-favorite", cx)
                    .child(favorite_icon(on, 15., cx)),
                if on {
                    "Remove from Favorites"
                } else {
                    "Add to Favorites"
                },
            )
            .on_click(
                cx.listener(move |this, _: &ClickEvent, _, cx| this.toggle_task_favorite(&id, cx)),
            )
            .into_any_element(),
        )
    }

    /// Photos on the task: each opens, or comes off; new ones are chosen,
    /// pasted or dropped here.
    pub(crate) fn render_prop_photos(
        &mut self,
        task: &ProjectTask,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !self.fork_on() {
            return None;
        }
        let photos = self
            .extra(&task.id)
            .map(|x| x.images.clone())
            .unwrap_or_default();
        self.load_task_pictures(&photos, cx);
        let faint = style::faint_text(cx);
        let hover = style::hover_fill(cx);
        let drop_id = task.id.clone();
        let mut row = h_flex()
            .id("task-prop-photos")
            .w_full()
            .flex_wrap()
            .gap(px(6.))
            .items_center()
            .rounded(px(6.))
            .drag_over::<ExternalPaths>(move |s, _, _, _| s.bg(hover))
            .on_drop(cx.listener(move |this, paths: &ExternalPaths, _, cx| {
                let pictures: Vec<PathBuf> = paths
                    .paths()
                    .iter()
                    .filter(|p| crate::composer::is_picture(p))
                    .cloned()
                    .collect();
                this.add_task_photos(drop_id.clone(), pictures, cx);
            }));
        for (i, photo) in photos.into_iter().enumerate() {
            let picture = photo
                .url
                .as_ref()
                .and_then(|u| self.tasks.fork.page.pictures.get(u).cloned().flatten());
            let url = photo.url.clone();
            let title = photo.title.clone();
            let (id, storage) = (task.id.clone(), photo.storage_id.clone());
            row = row.child(
                h_flex()
                    .gap(px(2.))
                    .items_start()
                    .child(
                        tipped(
                            div()
                                .id(("task-photo", i))
                                .role(Role::Button)
                                .size(px(44.))
                                .rounded(px(5.))
                                .overflow_hidden()
                                .flex()
                                .items_center()
                                .justify_center()
                                .bg(style::chip_fill(cx))
                                .cursor_pointer()
                                .child(match picture {
                                    Some(image) => img(ImageSource::Image(image))
                                        .size(px(44.))
                                        .object_fit(ObjectFit::Cover)
                                        .into_any_element(),
                                    None => crate::icons::symbol("photo")
                                        .with_size(px(14.))
                                        .text_color(faint)
                                        .into_any_element(),
                                }),
                            format!("Open {title}"),
                        )
                        .on_click(move |_, _, cx| {
                            if let Some(url) = &url {
                                crate::open_gate::open_web(url, cx);
                            }
                        }),
                    )
                    .child(
                        tipped(
                            div()
                                .id(("task-photo-remove", i))
                                .role(Role::Button)
                                .size(px(16.))
                                .flex()
                                .items_center()
                                .justify_center()
                                .rounded(px(4.))
                                .cursor_pointer()
                                .hover(move |s| s.bg(hover))
                                .child(
                                    crate::icons::symbol("xmark")
                                        .with_size(px(9.))
                                        .text_color(faint),
                                ),
                            format!("Remove {title}"),
                        )
                        .on_click(cx.listener(
                            move |this, _: &ClickEvent, _, cx| {
                                this.remove_task_photo(&id, &storage, cx)
                            },
                        )),
                    ),
            );
        }
        let busy = self.tasks.fork.page.attaching.as_deref() == Some(task.id.as_str());
        let task = task.clone();
        Some(
            row.child(
                tipped(
                    chip("task-prop-add-photo", cx)
                        .text_color(faint)
                        .when(busy, |s| s.opacity(0.6))
                        .child(if busy { "Adding…" } else { "Add photo" }),
                    "Choose, paste or drop a picture",
                )
                .on_click(cx.listener(move |this, ev: &ClickEvent, window, cx| {
                    if this.tasks.fork.page.attaching.is_some() {
                        return;
                    }
                    let rows = vec![
                        MenuRow::item(
                            "Choose a picture…",
                            "photo",
                            card(&task, CardAction::ChoosePhotos),
                        ),
                        MenuRow::item(
                            "Paste from clipboard",
                            "doc.on.doc",
                            card(&task, CardAction::PastePhotos),
                        ),
                    ];
                    let at = ev.position();
                    this.open_menu(None, rows, point(at.x, at.y + px(12.)), false, window, cx);
                })),
            )
            .into_any_element(),
        )
    }

    fn load_task_pictures(&mut self, photos: &[Photo], cx: &mut Context<Self>) {
        for url in photos.iter().filter_map(|p| p.url.clone()) {
            if self.tasks.fork.page.pictures.contains_key(&url) {
                continue;
            }
            self.tasks.fork.page.pictures.insert(url.clone(), None);
            let fetch = cx.background_executor().spawn(fetch_picture(url.clone()));
            cx.spawn(async move |this, cx| {
                if let Ok(image) = fetch.await {
                    this.update(cx, |this, cx| {
                        this.tasks.fork.page.pictures.insert(url, Some(image));
                        cx.notify();
                    })
                    .ok();
                }
            })
            .detach();
        }
    }

    fn choose_task_photos(&mut self, id: String, window: &mut Window, cx: &mut Context<Self>) {
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: true,
            directories: false,
            multiple: true,
            prompt: Some("Add".into()),
        });
        cx.spawn_in(window, async move |this, cx| {
            let picked = paths.await;
            this.update(cx, |this, cx| match picked {
                Ok(Ok(Some(paths))) => this.add_task_photos(id, paths, cx),
                Ok(Ok(None)) => {}
                _ => this.show_error(
                    "Could not open the picker. Try again, or drop a picture on the task.".into(),
                    cx,
                ),
            })
            .ok();
        })
        .detach();
    }

    /// Sent one after another, so a drop of three adds all three.
    fn add_task_photos(&mut self, id: String, paths: Vec<PathBuf>, cx: &mut Context<Self>) {
        if self.tasks.fork.page.attaching.is_some() || paths.is_empty() {
            return;
        }
        self.tasks.fork.page.attaching = Some(id.clone());
        cx.notify();
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let mut error = None;
            for path in paths {
                let name = path.file_name().map(|n| n.to_string_lossy().to_string());
                let staged = path.clone();
                let image = cx
                    .background_executor()
                    .spawn(async move { crate::task_sheets::picture_base64(&path) })
                    .await;
                crate::composer::unstage(&staged);
                let sent = match image {
                    Ok(base64) => crate::call(
                        client.clone(),
                        "tasks.photoAdd",
                        json!({"taskId": id, "base64": base64, "name": name}),
                    )
                    .await
                    .map_err(|e| e.message),
                    Err(e) => Err(e),
                };
                if let Err(e) = sent {
                    error = Some(e);
                }
            }
            this.update(cx, |this, cx| {
                this.tasks.fork.page.attaching = None;
                if let Some(error) = error {
                    this.show_error(error, cx);
                }
                this.load_task_fork(cx);
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn remove_task_photo(&mut self, id: &str, storage: &str, cx: &mut Context<Self>) {
        self.tasks.fork.generation += 1;
        if let Some(x) = self.tasks.fork.extras.get_mut(id) {
            x.images.retain(|p| p.storage_id != storage);
        }
        cx.notify();
        let args = json!({"taskId": id, "storageId": storage});
        self.task_linear_call("tasks.photoRemove", args, None, cx);
    }
}

// Linear, as the old Tasks had it (runner/src/linear-tasks.ts).
impl Threadbear {
    pub(crate) fn render_prop_linear(
        &self,
        task: &ProjectTask,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !self.fork_on() {
            return None;
        }
        let ready = self.tasks.fork.page.linear_ready;
        let faint = style::faint_text(cx);
        let linear = self.extra(&task.id).and_then(|x| x.linear.clone());
        if linear.is_none() && !ready {
            return None;
        }
        let l = linear.unwrap_or_default();
        let small = |text: String, color: Hsla| {
            div()
                .text_size(px(style::size::SMALL))
                .text_color(color)
                .child(text)
        };
        let mut line = h_flex()
            .w_full()
            .flex_wrap()
            .gap(px(6.))
            .items_center()
            .text_size(px(style::size::SMALL));
        if l.linked() {
            let key = l.identifier.clone().unwrap_or_default();
            let label = match l.status.as_deref().filter(|s| !s.is_empty()) {
                Some(s) => format!("{key} · {s}"),
                None => key.clone(),
            };
            let url = l.url.clone();
            line = line.child(
                tipped(
                    chip("task-linear-open", cx)
                        .child(linear_mark(11., faint))
                        .child(label),
                    format!("Open {key} in Linear"),
                )
                .on_click(move |_, _, cx| {
                    if let Some(url) = &url {
                        crate::open_gate::open_web(url, cx);
                    }
                }),
            );
            if ready {
                let id = task.id.clone();
                line = line.child(
                    Checkbox::new("task-linear-sync")
                        .label("Keep in sync")
                        .checked(l.sync)
                        .tooltip(if l.sync {
                            "Its status and comments follow Linear. Untick to stop."
                        } else {
                            "Follow Linear's status and comments"
                        })
                        .on_click(cx.listener(move |this, on: &bool, _, cx| {
                            this.set_task_linear_sync(&id, *on, cx)
                        })),
                );
                let id = task.id.clone();
                let busy = self.tasks.fork.page.refreshing.is_some();
                line = line.child(
                    Button::new("task-linear-refresh")
                        .icon(crate::icons::symbol("arrow.clockwise"))
                        .xsmall()
                        .ghost()
                        .loading(busy)
                        .disabled(busy)
                        .tooltip("Read the issue from Linear now")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.refresh_task_linear(id.clone(), cx)
                        })),
                );
            }
            let words = if l.missing {
                "Not found in Linear".into()
            } else if l.sync {
                synced_words(l.synced_at, crate::now_ms())
            } else {
                "Not syncing".into()
            };
            let color = if l.missing {
                style::needs_you_text(cx)
            } else {
                faint
            };
            return Some(
                v_flex()
                    .w_full()
                    .gap(px(3.))
                    .child(line)
                    .child(small(words, color))
                    .into_any_element(),
            );
        }
        match l.state.as_str() {
            "creating" => match l.waiting_url.clone() {
                Some(url) => {
                    line = line
                        .child(small("Waiting for approval".into(), faint))
                        .child(
                            tipped(
                                chip("task-linear-approve", cx).child("Approve"),
                                "Approve the Linear call in Connectors",
                            )
                            .on_click(move |_, _, cx| {
                                crate::open_gate::open_web(&url, cx);
                            }),
                        );
                }
                None => {
                    line = line
                        .child(crate::spinner::Spinner::new().with_size(px(12.)))
                        .child(small("Sending…".into(), faint));
                }
            },
            state => {
                if state == "failed" {
                    let why = l
                        .error
                        .clone()
                        .unwrap_or_else(|| "Something went wrong".into());
                    line = line.child(small(
                        format!("Couldn’t send: {why}"),
                        style::failed_text(cx),
                    ));
                }
                if ready && !task.state.closed() {
                    let (send, link) = (task.clone(), task.clone());
                    line = line
                        .child(
                            tipped(
                                chip("task-linear-send", cx).child(if state == "failed" {
                                    "Try again"
                                } else {
                                    "Send to Linear…"
                                }),
                                "Make a Linear issue from this task",
                            )
                            .on_click(cx.listener(
                                move |this, _: &ClickEvent, window, cx| {
                                    this.open_task_linear_send(&send, window, cx)
                                },
                            )),
                        )
                        .child(
                            tipped(
                                chip("task-linear-link", cx).child("Link an issue…"),
                                "Follow an issue that’s already in Linear",
                            )
                            .on_click(cx.listener(
                                move |this, _: &ClickEvent, window, cx| {
                                    this.run_card_action(
                                        &link.project_id,
                                        &link.id,
                                        CardAction::LinkLinear,
                                        window,
                                        cx,
                                    )
                                },
                            )),
                        );
                }
            }
        }
        Some(line.into_any_element())
    }

    /// A call that changes only a task's extras: read again after, with the
    /// error said if it was refused.
    fn task_linear_call(
        &mut self,
        method: &'static str,
        args: Value,
        done: Option<&str>,
        cx: &mut Context<Self>,
    ) {
        let going = crate::call_action(self.client.clone(), method, args);
        let done = done.map(str::to_owned);
        cx.notify();
        cx.spawn(async move |this, cx| {
            let result = going.await;
            this.update(cx, |this, cx| {
                match (result, done) {
                    (Err(e), _) => this.show_error(e.message, cx),
                    (Ok(_), Some(text)) => this.flash_done(&text, cx),
                    _ => {}
                }
                this.tasks.fork.page.refreshing = None;
                this.load_task_fork(cx);
            })
            .ok();
        })
        .detach();
    }

    fn set_task_linear_sync(&mut self, id: &str, on: bool, cx: &mut Context<Self>) {
        if let Some(l) = self
            .tasks
            .fork
            .extras
            .get_mut(id)
            .and_then(|x| x.linear.as_mut())
        {
            l.sync = on;
        }
        self.task_linear_call(
            "linear.setSync",
            json!({"taskId": id, "sync": on}),
            None,
            cx,
        );
    }

    fn refresh_task_linear(&mut self, id: String, cx: &mut Context<Self>) {
        if self.tasks.fork.page.refreshing.is_some() {
            return;
        }
        self.tasks.fork.page.refreshing = Some(id.clone());
        self.task_linear_call("linear.refresh", json!({"taskId": id}), None, cx);
    }

    /// "runner/project", as the old Tasks keyed its Linear defaults.
    fn linear_project_key(&self, project_id: Option<&str>) -> String {
        match (
            project_id,
            self.tasks.fork.page.settings["runnerId"].as_str(),
        ) {
            (Some(p), Some(r)) => format!("{r}/{p}"),
            _ => "none".into(),
        }
    }

    fn open_task_linear_send(
        &mut self,
        task: &ProjectTask,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        if !self.tasks.fork.page.linear_ready {
            return;
        }
        let images = self
            .tasks
            .fork
            .page
            .pictures
            .iter()
            .filter_map(|(url, image)| image.clone().map(|i| (url.clone(), i)))
            .collect();
        let project_key =
            self.linear_project_key(task.memberships().iter().next().map(|s| s.as_str()));
        let request = crate::linear_send::SendRequest {
            client: self.client.clone(),
            page: LinearHost::One(cx.entity().downgrade()),
            task_id: task.id.clone(),
            title: task.title.clone(),
            project_key,
            defaults: self.linear_settings()["defaults"]
                .as_array()
                .cloned()
                .unwrap_or_default(),
            images,
        };
        crate::linear_send::open(request, window, cx);
    }

    fn open_task_linear_import(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let runner = self.tasks.fork.page.settings["runnerId"].clone();
        let value = |id: &str| json!({"runnerId": runner, "id": id});
        let projects = self
            .projects
            .list
            .iter()
            .filter(|p| !p.archived)
            .map(|p| (p.title.clone(), value(&p.id)))
            .collect();
        let project = self.tasks.page.shown_project().map_or(Value::Null, value);
        crate::linear_import::open(
            self.client.clone(),
            LinearHost::One(cx.entity().downgrade()),
            projects,
            project,
            window,
            cx,
        );
    }

    /// The send sheet's Create came back: the card says Sending… at once.
    pub(crate) fn task_linear_sent(
        &mut self,
        task_id: &str,
        team_name: String,
        sync: bool,
        cx: &mut Context<Self>,
    ) {
        self.tasks
            .fork
            .extras
            .entry(task_id.to_owned())
            .or_default()
            .linear = Some(LinearLink {
            state: "creating".into(),
            team_name,
            sync,
            ..Default::default()
        });
        self.load_task_fork(cx);
        cx.notify();
    }

    /// The whole Linear setting, as `tasks.setSettings` takes it back.
    fn linear_settings(&self) -> Value {
        let l = &self.tasks.fork.page.settings["linear"];
        let mut out = json!({
            "syncEvery": l["syncEvery"].as_str().unwrap_or("1h"),
            "defaults": l["defaults"].as_array().cloned().unwrap_or_default(),
        });
        if l["lastSweepAt"].is_number() {
            out["lastSweepAt"] = l["lastSweepAt"].clone();
        }
        out
    }

    /// The team and project a send chose, as the start for the next one from
    /// the same project.
    pub(crate) fn save_task_linear_default(
        &mut self,
        project_key: &str,
        team_id: &str,
        project_id: Option<&str>,
        cx: &mut Context<Self>,
    ) {
        let mut l = self.linear_settings();
        let mut defaults: Vec<Value> = l["defaults"]
            .as_array()
            .cloned()
            .unwrap_or_default()
            .into_iter()
            .filter(|d| d["projectKey"] != project_key)
            .collect();
        let mut entry = json!({"projectKey": project_key, "teamId": team_id});
        if let Some(p) = project_id {
            entry["projectId"] = json!(p);
        }
        if defaults.len() >= 200 {
            defaults.remove(0);
        }
        defaults.push(entry);
        l["defaults"] = json!(defaults);
        self.save_task_settings("linear", l, cx);
    }

    /// One of the settings, shown at once and put back if it's refused.
    fn save_task_settings(&mut self, field: &'static str, value: Value, cx: &mut Context<Self>) {
        let before = self.tasks.fork.page.settings[field].clone();
        self.tasks.fork.generation += 1;
        self.tasks.fork.page.settings[field] = value.clone();
        cx.notify();
        let going = crate::call_action(
            self.client.clone(),
            "tasks.setSettings",
            json!({field: value}),
        );
        cx.spawn(async move |this, cx| {
            let result = going.await;
            this.update(cx, |this, cx| {
                if let Err(error) = result {
                    this.tasks.fork.page.settings[field] = before;
                    this.show_error(error.message, cx);
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn open_task_settings(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let app = cx.entity().downgrade();
        let view = cx.new(|cx| TaskSettings::new(app, window, cx));
        window.open_dialog(cx, move |dialog, _, _| {
            dialog
                .w(px(440.))
                .title("Tasks settings")
                .child(view.clone())
                .footer(div())
        });
    }
}

/// Reminders, and how often Linear is checked: the old page's sliders.
struct TaskSettings {
    app: WeakEntity<Threadbear>,
    to: Entity<InputState>,
    _subs: Vec<Subscription>,
}

impl TaskSettings {
    fn new(app: WeakEntity<Threadbear>, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let to =
            cx.new(|cx| InputState::new(window, cx).placeholder("you@example.com or #channel"));
        let mut subs = vec![
            cx.subscribe(&to, |this: &mut Self, _, ev: &InputEvent, cx| {
                if matches!(ev, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                    this.save_to(cx);
                }
            }),
        ];
        if let Some(app) = app.upgrade() {
            let saved = Self::reminders(app.read(cx))["to"]
                .as_str()
                .unwrap_or("")
                .to_owned();
            to.update(cx, |s, cx| s.set_value(saved, window, cx));
            subs.push(cx.observe(&app, |_, _, cx| cx.notify()));
        }
        Self {
            app,
            to,
            _subs: subs,
        }
    }

    /// As the runner reads them (task-reminders.ts), with its defaults.
    fn reminders(app: &Threadbear) -> Value {
        let r = &app.tasks.fork.page.settings["reminders"];
        json!({
            "mac": r["mac"].as_bool().unwrap_or(true),
            "channel": r["channel"].as_str().unwrap_or("none"),
            "to": r["to"].as_str().unwrap_or(""),
            "lead": r["lead"].as_u64().unwrap_or(0),
        })
    }

    fn set_reminder(&mut self, field: &str, value: Value, cx: &mut Context<Self>) {
        self.app
            .update(cx, |app, cx| {
                let mut r = Self::reminders(app);
                if r[field] != value {
                    r[field] = value;
                    app.save_task_settings("reminders", r, cx);
                }
            })
            .ok();
        cx.notify();
    }

    fn save_to(&mut self, cx: &mut Context<Self>) {
        let to = self.to.read(cx).value().trim().to_owned();
        self.set_reminder("to", json!(to), cx);
    }
}

const LEADS: [(u64, &str); 6] = [
    (0, "When it's due"),
    (5, "5 min before"),
    (15, "15 min before"),
    (30, "30 min before"),
    (60, "1 hour before"),
    (1440, "1 day before"),
];
const CHANNELS: [(&str, &str, &str); 3] = [
    ("none", "Off", "Only this Mac"),
    (
        "email",
        "Email",
        "Also send an email through your email connector (Gmail)",
    ),
    (
        "slack",
        "Slack",
        "Also post in Slack through your Slack connector",
    ),
];
const SWEEPS: [(&str, &str); 4] = [
    ("1h", "Every hour"),
    ("6h", "Every 6 hours"),
    ("12h", "Every 12 hours"),
    ("1d", "Once a day"),
];

impl Render for TaskSettings {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let Some(app) = self.app.upgrade() else {
            return div().into_any_element();
        };
        let r = Self::reminders(app.read(cx));
        let linear = app.read(cx).linear_settings();
        let linear_ready = app.read(cx).tasks.fork.page.linear_ready;
        let secondary = style::secondary_text(cx);
        let label = |text: &'static str| {
            div()
                .w(px(84.))
                .flex_none()
                .text_size(px(style::size::DETAIL))
                .text_color(secondary)
                .child(text)
        };
        let pick = |id: String, text: &'static str, tip: String, on: bool, cx: &App| {
            tipped(
                chip(SharedString::from(id), cx)
                    .when(on, |s| s.bg(style::sidebar_selected(cx)))
                    .child(text),
                tip,
            )
        };
        let channel = r["channel"].as_str().unwrap_or("none").to_owned();
        let mut leads = h_flex().flex_wrap().gap(px(5.));
        for (minutes, name) in LEADS {
            let on = r["lead"] == minutes;
            leads = leads.child(
                pick(
                    format!("task-remind-{minutes}"),
                    name,
                    format!("Remind me: {}", name.to_lowercase()),
                    on,
                    cx,
                )
                .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
                    this.set_reminder("lead", json!(minutes), cx)
                })),
            );
        }
        let mut channels = h_flex().gap(px(5.));
        for (id, name, tip) in CHANNELS {
            channels = channels.child(
                pick(
                    format!("task-remind-{id}"),
                    name,
                    tip.into(),
                    channel == id,
                    cx,
                )
                .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
                    this.set_reminder("channel", json!(id), cx)
                })),
            );
        }
        let mut content = v_flex()
            .w_full()
            .gap(px(12.))
            .child(
                Checkbox::new("task-remind-mac")
                    .label("Notify me on this Mac")
                    .checked(r["mac"].as_bool().unwrap_or(true))
                    .tooltip("A notification when a task with a due time comes due")
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.set_reminder("mac", json!(*on), cx)
                    })),
            )
            .child(
                h_flex()
                    .items_start()
                    .gap(px(8.))
                    .child(label("Remind"))
                    .child(leads),
            )
            .child(
                h_flex()
                    .gap(px(8.))
                    .child(label("Also send"))
                    .child(channels),
            );
        if channel != "none" {
            content = content.child(
                h_flex().gap(px(8.)).child(label("To")).child(
                    tipped_as(
                        div().id("task-remind-to").flex_1().min_w_0(),
                        "Where it goes. An agent sends it through your connector.",
                        Role::GenericContainer,
                    )
                    .child(Input::new(&self.to).small()),
                ),
            );
        }
        content = content.child(
            div()
                .text_size(px(style::size::SMALL))
                .text_color(style::faint_text(cx))
                .child("Only tasks with a time remind you."),
        );
        if linear_ready {
            let mut every = h_flex().flex_wrap().gap(px(5.));
            for (id, name) in SWEEPS {
                let on = linear["syncEvery"] == id;
                let mut next = linear.clone();
                next["syncEvery"] = json!(id);
                let app = self.app.clone();
                every = every.child(
                    pick(
                        format!("task-linear-{id}"),
                        name,
                        format!("Check synced issues {}", name.to_lowercase()),
                        on,
                        cx,
                    )
                    .on_click(move |_, _, cx| {
                        app.update(cx, |app, cx| {
                            app.save_task_settings("linear", next.clone(), cx)
                        })
                        .ok();
                    }),
                );
            }
            content = content.child(
                h_flex()
                    .items_start()
                    .gap(px(8.))
                    .child(label("Check Linear"))
                    .child(every),
            );
        }
        content.into_any_element()
    }
}

#[cfg(test)]
mod tests {
    use super::{task_due_rows, Extra};
    use serde_json::json;
    use threadbear_core::project_tasks::ProjectTask;

    fn task(due: Option<&str>) -> ProjectTask {
        serde_json::from_value(json!({
            "id": "t_abcdef", "number": 1, "projectId": "unfiled", "title": "One",
            "state": "todo", "due": due,
        }))
        .unwrap()
    }

    #[test]
    fn extras_read_what_the_runner_sends_and_ignore_the_rest() {
        let x: Extra = serde_json::from_value(json!({
            "taskId": "t_abcdef", "favorite": true, "later": 1,
            "images": [{"storageId": "s", "title": "Shot", "url": "https://example.com/a.png"}],
            "linear": {"state": "linked", "identifier": "MKT-1", "sync": true},
        }))
        .unwrap();
        assert!(x.favorite && x.linear.unwrap().linked());
        assert_eq!(x.images[0].storage_id, "s");
    }

    #[test]
    fn a_task_with_no_date_offers_no_removal() {
        // Four days, the times, and the calendar.
        assert_eq!(task_due_rows(&task(None)).len(), 6);
        assert_eq!(task_due_rows(&task(Some("2026-12-18T15:00"))).len(), 8);
    }
}
