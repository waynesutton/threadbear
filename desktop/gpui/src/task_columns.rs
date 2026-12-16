//! fork: tasks. Wayne's board columns on Mike's Tasks page
//! (prds/tasks-merge.md). With the `tasksMerged` experiment on, the List and
//! Board views group tasks by the saved columns instead of Mike's status
//! groups; cards drag between columns and columns rename, delete and move.
//! Everything Mike's code shows on a card stays as he draws it.
use crate::app::Threadbear;
use crate::highlights::tipped;
use crate::sidebar::{MenuAction, MenuRow};
use crate::style::{self, px};
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::{h_flex, v_flex, Sizable as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::{json, Map, Value};
use std::collections::HashSet;
use threadbear_core::project_tasks::{ProjectTask, Status};
use threadbear_core::task_board::{Board, BoardColumn, BOARD_HOME};

#[derive(Default)]
pub(crate) struct ForkTasks {
    /// The saved columns. None while the experiment is off or the runner
    /// can't answer, and then Mike's own groups show.
    pub(crate) board: Option<Board>,
    pub(crate) favorites: HashSet<String>,
    renaming: Option<(String, Entity<InputState>, Subscription)>,
    saving_board: bool,
    generation: u64,
}

#[derive(Clone, Debug, PartialEq)]
pub(crate) enum ColumnAction {
    Rename(String),
    MoveLeft(String),
    MoveRight(String),
    Delete(String),
    Add,
}

#[derive(Clone)]
struct CardDrag {
    project_id: String,
    task_id: String,
    title: String,
}
struct CardGhost(String);
impl Render for CardGhost {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .px(px(10.))
            .py(px(6.))
            .rounded(px(6.))
            .bg(style::chip_fill(cx))
            .text_size(px(style::size::LABEL))
            .child(self.0.clone())
    }
}

impl Threadbear {
    /// Loads the board and each task's extras. Called after every task list
    /// load, so `tasks.updated` refreshes them too.
    pub(crate) fn load_task_fork(&mut self, cx: &mut Context<Self>) {
        self.tasks.fork.generation += 1;
        let generation = self.tasks.fork.generation;
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let board = crate::call(client.clone(), "tasks.board", json!({})).await;
            let extras = match board {
                Ok(_) => crate::call(client, "tasks.extras", json!({})).await.ok(),
                Err(_) => None,
            };
            this.update(cx, |this, cx| {
                if this.tasks.fork.generation != generation {
                    return;
                }
                this.tasks.fork.board = board.ok().and_then(|v| serde_json::from_value(v).ok());
                this.tasks.fork.favorites = extras
                    .and_then(|v| v.as_array().cloned())
                    .unwrap_or_default()
                    .into_iter()
                    .filter(|e| e["favorite"] == true)
                    .filter_map(|e| e["taskId"].as_str().map(str::to_owned))
                    .collect();
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    /// The List or Board grouped by the saved columns, or None to keep
    /// Mike's own groups.
    pub(crate) fn render_fork_columns(
        &self,
        tasks: &[(&ProjectTask, Status)],
        board_view: bool,
        cx: &Context<Self>,
    ) -> Option<AnyElement> {
        let board = self.tasks.fork.board.as_ref()?;
        let accent = style::accent(cx);
        let soft = style::hover_fill(cx);
        // The Needs you strip goes above the columns, not beside them.
        let mut rows = v_flex().w_full();
        // Live status stays Mike's: work a thread needs you for is listed on
        // top as well as in its column, so nothing jumps columns.
        let needs: Vec<&(&ProjectTask, Status)> = tasks
            .iter()
            .filter(|(_, s)| *s == Status::NeedsYou)
            .collect();
        if !needs.is_empty() && board_view {
            let mut strip = h_flex()
                .gap(px(8.))
                .flex_wrap()
                .w_full()
                .mb(px(10.))
                .px(px(10.))
                .py(px(7.))
                .rounded(px(8.))
                .bg(style::chip_fill(cx))
                .child(div().font_weight(FontWeight::SEMIBOLD).child("Needs you"));
            for (task, _) in &needs {
                let tid = task.id.clone();
                strip = strip.child(
                    tipped(
                        div()
                            .id(SharedString::from(format!("needs-{}", task.id)))
                            .cursor_pointer()
                            .underline()
                            .child(task.title.clone()),
                        "Open this task",
                    )
                    .on_click(cx.listener(
                        move |this, _: &ClickEvent, window, cx| {
                            this.open_workspace_task(&tid, window, cx)
                        },
                    )),
                );
            }
            rows = rows.child(strip);
        }
        let mut columns = if board_view {
            h_flex().items_start().gap(px(14.))
        } else {
            v_flex().w_full()
        };
        let ordered = board.ordered();
        let last = ordered.len().saturating_sub(1);
        for (i, column) in ordered.into_iter().enumerate() {
            let in_column: Vec<&(&ProjectTask, Status)> = tasks
                .iter()
                .filter(|(t, _)| board.column_of(t.state, t.list.as_deref()) == column.id)
                .collect();
            if !board_view && in_column.is_empty() {
                continue;
            }
            let col = column.clone();
            let title = self.render_column_title(column, in_column.len(), i == 0, i == last, cx);
            let mut section = v_flex()
                .id(SharedString::from(format!("column-{}", column.id)))
                .flex_none()
                .when(board_view, |el| {
                    el.w(px(272.)).gap(px(6.)).min_h(px(120.)).pb(px(12.))
                })
                .when(!board_view, |el| el.w_full())
                .drag_over::<CardDrag>(move |s, _, _, _| s.bg(soft))
                .on_drop(cx.listener(move |this, drag: &CardDrag, _, cx| {
                    this.move_task_to_column(&drag.project_id, &drag.task_id, &col, None, cx)
                }))
                .child(title);
            for (task, status) in in_column {
                let drag = CardDrag {
                    project_id: task.project_id.clone(),
                    task_id: task.id.clone(),
                    title: task.title.clone(),
                };
                let before = (task.project_id.clone(), task.id.clone());
                let col = column.clone();
                section = section.child(
                    div()
                        .id(SharedString::from(format!("card-{}", task.id)))
                        .on_drag(drag, |d, _, _, cx| cx.new(|_| CardGhost(d.title.clone())))
                        .drag_over::<CardDrag>(move |s, _, _, _| {
                            s.border_t_2().border_color(accent)
                        })
                        .on_drop(cx.listener(move |this, drag: &CardDrag, _, cx| {
                            cx.stop_propagation();
                            if drag.task_id != before.1 {
                                this.move_task_to_column(
                                    &drag.project_id,
                                    &drag.task_id,
                                    &col,
                                    Some(&before),
                                    cx,
                                )
                            }
                        }))
                        .when(self.tasks.fork.favorites.contains(&task.id), |el| {
                            el.child(
                                div()
                                    .text_color(style::accent(cx))
                                    .text_size(px(style::size::DETAIL))
                                    .child("★ Favorite"),
                            )
                        })
                        .child(self.render_workspace_task(task, *status, cx)),
                );
            }
            columns = columns.child(section);
        }
        if board_view {
            let hover = style::hover_fill(cx);
            columns = columns.child(
                tipped(
                    div()
                        .id("add-board-column")
                        .flex_none()
                        .px(px(10.))
                        .py(px(8.))
                        .rounded(px(6.))
                        .cursor_pointer()
                        .text_color(style::secondary_text(cx))
                        .hover(move |s| s.bg(hover))
                        .child("+ Column"),
                    "Add a column",
                )
                .on_click(cx.listener(|this, _: &ClickEvent, window, cx| {
                    this.run_column_action(ColumnAction::Add, window, cx)
                })),
            );
        }
        Some(rows.child(columns).into_any_element())
    }

    fn render_column_title(
        &self,
        column: &BoardColumn,
        count: usize,
        first: bool,
        last: bool,
        cx: &Context<Self>,
    ) -> AnyElement {
        if let Some((_, input, _)) = self
            .tasks
            .fork
            .renaming
            .as_ref()
            .filter(|(id, _, _)| id == &column.id)
        {
            return h_flex()
                .py(px(6.))
                .capture_key_down(cx.listener(|this, ev: &KeyDownEvent, _, cx| {
                    if ev.keystroke.key == "escape" {
                        this.tasks.fork.renaming = None;
                        cx.notify();
                        cx.stop_propagation();
                    }
                }))
                .child(div().flex_1().child(Input::new(input).small()))
                .into_any_element();
        }
        let id = column.id.clone();
        let deletable = column.deletable();
        let hover = style::hover_fill(cx);
        h_flex()
            .gap(px(7.))
            .py(px(10.))
            .text_size(px(style::size::LABEL))
            .child(
                div()
                    .font_weight(FontWeight::SEMIBOLD)
                    .child(column.name.clone()),
            )
            .child(
                div()
                    .text_color(style::secondary_text(cx))
                    .child(count.to_string()),
            )
            .child(
                tipped(
                    div()
                        .id(SharedString::from(format!("column-menu-{}", column.id)))
                        .px(px(5.))
                        .rounded(px(4.))
                        .cursor_pointer()
                        .text_color(style::secondary_text(cx))
                        .hover(move |s| s.bg(hover))
                        .child("···"),
                    format!("Edit the {} column", column.name),
                )
                .on_click(cx.listener(move |this, ev: &ClickEvent, window, cx| {
                    let mut rows = vec![MenuRow::item(
                        "Rename",
                        "pencil",
                        MenuAction::TaskColumn(ColumnAction::Rename(id.clone())),
                    )];
                    if !first {
                        rows.push(MenuRow::item(
                            "Move left",
                            "arrow.left",
                            MenuAction::TaskColumn(ColumnAction::MoveLeft(id.clone())),
                        ));
                    }
                    if !last {
                        rows.push(MenuRow::item(
                            "Move right",
                            "arrow.right",
                            MenuAction::TaskColumn(ColumnAction::MoveRight(id.clone())),
                        ));
                    }
                    if deletable {
                        rows.push(MenuRow::item(
                            "Delete column",
                            "trash",
                            MenuAction::TaskColumn(ColumnAction::Delete(id.clone())),
                        ));
                    }
                    let at = ev.position();
                    this.open_menu(None, rows, point(at.x, at.y + px(12.)), false, window, cx);
                })),
            )
            .into_any_element()
    }

    /// Drops a task into a column: its state and list change in one update,
    /// shown at once and put back if the runner refuses.
    fn move_task_to_column(
        &mut self,
        project_id: &str,
        task_id: &str,
        column: &BoardColumn,
        before: Option<&(String, String)>,
        cx: &mut Context<Self>,
    ) {
        let Some(task) = self.task_for(project_id, task_id) else {
            return;
        };
        let state = column.state;
        let list = column.list.clone();
        let mut fields = Map::new();
        if let Value::Object(place) = column.placement() {
            fields.extend(place);
        }
        if let Some((_, before_id)) = before {
            fields.insert("beforeId".into(), json!(before_id));
        }
        self.patch_project_task(
            &task,
            move |t| {
                t.state = state;
                t.list = list;
            },
            fields,
            cx,
        );
    }

    pub(crate) fn run_column_action(
        &mut self,
        action: ColumnAction,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(board) = self.tasks.fork.board.clone() else {
            return;
        };
        let right = matches!(action, ColumnAction::MoveRight(_));
        match action {
            ColumnAction::Rename(id) => {
                let Some(column) = board.column(&id) else {
                    return;
                };
                let input =
                    cx.new(|cx| InputState::new(window, cx).default_value(column.name.clone()));
                let target = id.clone();
                let sub = cx.subscribe_in(
                    &input,
                    window,
                    move |this, input, ev: &InputEvent, _, cx| {
                        if let InputEvent::PressEnter { .. } = ev {
                            let name = input.read(cx).value().trim().to_owned();
                            this.tasks.fork.renaming = None;
                            if !name.is_empty() {
                                this.edit_board(cx, |b| {
                                    if let Some(c) = b.columns.iter_mut().find(|c| c.id == target) {
                                        c.name = name;
                                    }
                                });
                            }
                            cx.notify();
                        }
                    },
                );
                // Selected, so typing replaces the old name.
                input.update(cx, |s, cx| s.select_all(window, cx));
                input.update(cx, |s, cx| s.focus(window, cx));
                crate::web_panels::keyboard_to_app(window);
                self.tasks.fork.renaming = Some((id, input, sub));
                cx.notify();
            }
            ColumnAction::MoveLeft(id) | ColumnAction::MoveRight(id) => {
                let mut order: Vec<String> = board.ordered().iter().map(|c| c.id.clone()).collect();
                let Some(i) = order.iter().position(|c| c == &id) else {
                    return;
                };
                let j = if right { i + 1 } else { i.wrapping_sub(1) };
                if j >= order.len() {
                    return;
                }
                order.swap(i, j);
                self.edit_board(cx, |b| b.order = order);
            }
            ColumnAction::Delete(id) => {
                let Some(gone) = board.column(&id).cloned() else {
                    return;
                };
                if !gone.deletable() {
                    return;
                }
                // Its tasks move first, so none is left in a column that's gone.
                let target = board
                    .columns
                    .iter()
                    .filter(|c| {
                        c.id != id && !c.archived && c.state == gone.state && c.list.is_none()
                    })
                    .find(|_| {
                        matches!(
                            gone.state,
                            threadbear_core::project_tasks::State::Done
                                | threadbear_core::project_tasks::State::Dropped
                        )
                    })
                    .or_else(|| board.column(BOARD_HOME))
                    .cloned();
                let Some(target) = target else { return };
                let moving: Vec<(String, String)> = self
                    .tasks
                    .by_project
                    .values()
                    .flatten()
                    .filter(|t| board.column_of(t.state, t.list.as_deref()) == id)
                    .map(|t| (t.project_id.clone(), t.id.clone()))
                    .collect();
                for (pid, tid) in moving {
                    self.move_task_to_column(&pid, &tid, &target, None, cx);
                }
                self.edit_board(cx, |b| {
                    if let Some(c) = b.columns.iter_mut().find(|c| c.id == id) {
                        c.archived = true;
                    }
                });
            }
            ColumnAction::Add => {
                let n = board.columns.len() + 1;
                let id = format!("column-{n}-{}", chrono_free_stamp());
                let name = format!("Column {n}");
                self.edit_board(cx, |b| {
                    b.columns.push(BoardColumn {
                        id: id.clone(),
                        name: name.clone(),
                        state: threadbear_core::project_tasks::State::Todo,
                        list: Some(name.clone()),
                        archived: false,
                    });
                    b.order.push(id.clone());
                });
                self.run_column_action(ColumnAction::Rename(id), window, cx);
            }
        }
    }

    /// Changes the board at once and saves it; a refusal puts it back.
    fn edit_board(&mut self, cx: &mut Context<Self>, change: impl FnOnce(&mut Board)) {
        let Some(before) = self.tasks.fork.board.clone() else {
            return;
        };
        let mut after = before.clone();
        change(&mut after);
        if after == before || self.tasks.fork.saving_board {
            return;
        }
        self.tasks.fork.board = Some(after.clone());
        self.tasks.fork.saving_board = true;
        cx.notify();
        let columns: Vec<Value> = after
            .columns
            .iter()
            .map(|c| {
                json!({ "id": c.id, "name": c.name, "state": c.state.wire(), "list": c.list, "archived": c.archived })
            })
            .collect();
        let going = crate::call_action(
            self.client.clone(),
            "tasks.setBoard",
            json!({ "columns": columns, "order": after.order }),
        );
        cx.spawn(async move |this, cx| {
            let result = going.await;
            this.update(cx, |this, cx| {
                this.tasks.fork.saving_board = false;
                if let Err(error) = result {
                    this.tasks.fork.board = Some(before);
                    this.show_error(error.message, cx);
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }
}

fn chrono_free_stamp() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}
