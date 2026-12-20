//! A scoped list of decisions. A task keeps its saved board column.
use super::*;
use threadbear_core::project_tasks::ThreadLive;

impl Threadbear {
    pub(crate) fn project_needs_active(&self, project: &str) -> bool {
        self.tasks.fork.board.is_some()
            && self
                .tasks
                .fork
                .needs_tabs
                .contains(&Some(project.to_owned()))
    }

    pub(crate) fn render_needs_tabs(
        &self,
        project: Option<&str>,
        count: usize,
        cx: &Context<Self>,
    ) -> AnyElement {
        let scope = project.map(str::to_owned);
        let active = self.tasks.fork.needs_tabs.contains(&scope);
        let mut tabs = h_flex()
            .gap(px(16.))
            .mb(px(8.))
            .border_b_1()
            .border_color(cx.theme().border);
        for (needs, label, tip) in [
            (false, "All tasks".to_owned(), "Show all tasks in this view"),
            (
                true,
                format!("Needs you  {count}"),
                "Show only tasks that need you",
            ),
        ] {
            let key = scope.clone();
            tabs = tabs.child(
                tipped(
                    div()
                        .id(SharedString::from(format!("needs-tab-{scope:?}-{needs}")))
                        .cursor_pointer()
                        .py(px(8.))
                        .px(px(4.))
                        .border_b_2()
                        .border_color(transparent_black())
                        .text_color(style::secondary_text(cx))
                        .when(active == needs, |el| {
                            el.font_weight(FontWeight::SEMIBOLD)
                                .text_color(style::link_text(cx))
                                .border_color(style::link_text(cx))
                        })
                        .hover(|s| s.bg(style::hover_fill(cx)))
                        .child(label),
                    tip,
                )
                .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
                    this.tasks.fork.page.hovered = None;
                    if needs {
                        this.tasks.fork.needs_tabs.insert(key.clone());
                    } else {
                        this.tasks.fork.needs_tabs.remove(&key);
                    }
                    cx.notify();
                })),
            );
        }
        tabs.into_any_element()
    }

    pub(crate) fn render_needs_rows<'a>(
        &self,
        project: Option<&str>,
        tasks: impl Iterator<Item = &'a ProjectTask>,
        cx: &Context<Self>,
    ) -> AnyElement {
        let mut tasks = tasks.peekable();
        let mut rows = v_flex().w_full();
        if tasks.peek().is_none() {
            rows = rows.child(
                div()
                    .py(px(16.))
                    .text_color(style::secondary_text(cx))
                    .child("No tasks need you in this view."),
            );
        }
        for task in tasks {
            let id = task.id.clone();
            let pid = project.unwrap_or(&task.project_id).to_owned();
            let menu = task.clone();
            let hover_id = task.id.clone();
            let mut row = h_flex()
                .w_full()
                .flex_wrap()
                .gap(px(8.))
                .py(px(8.))
                .px(px(4.))
                .border_b_1()
                .border_color(cx.theme().border);
            let label = self.task_projects_label(task);
            let mut badge = h_flex()
                .gap(px(6.))
                .w(px(148.))
                .text_size(px(style::size::LABEL))
                .text_color(style::secondary_text(cx));
            for member in task.memberships() {
                badge = badge.child(crate::projects::project_icon(
                    self.project(member),
                    member,
                    18.,
                    cx,
                ));
            }
            row = row
                .child(badge.child(div().min_w_0().truncate().child(label)))
                .child(
                    div()
                        .text_color(style::secondary_text(cx))
                        .child(format!("#{}", task.number)),
                )
                .child(div().flex_1().min_w(px(180.)).child(task.title.clone()));
            row = self.needs_thread_links(row, task, cx);
            rows = rows.child(
                tipped(
                    row.id(SharedString::from(format!("needs-row-{id}")))
                        .cursor_pointer()
                        .hover(|s| s.bg(style::hover_fill(cx))),
                    format!("Open task {}", task.title),
                )
                .on_hover(cx.listener(move |this, over: &bool, _, _| {
                    let hovered = &mut this.tasks.fork.page.hovered;
                    if *over {
                        *hovered = Some(hover_id.clone());
                    } else if hovered.as_ref() == Some(&hover_id) {
                        *hovered = None;
                    }
                }))
                .on_mouse_down(
                    MouseButton::Right,
                    cx.listener(move |this, ev: &MouseDownEvent, window, cx| {
                        this.open_card_menu(&menu, ev.position, window, cx)
                    }),
                )
                .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
                    this.select_project_task(&pid, Some(id.clone()), cx)
                })),
            );
        }
        rows.into_any_element()
    }
    fn needs_thread_links(&self, mut row: Div, task: &ProjectTask, cx: &Context<Self>) -> Div {
        let id = &task.id;
        for tid in destinations(&task.thread_ids, |id| self.task_thread_live(id)) {
            let Some(thread) = self.threads.get(tid) else {
                continue;
            };
            let title = if thread.title.is_empty() {
                "Open thread"
            } else {
                &thread.title
            };
            let open = tid.clone();

            row = row.child(
                tipped(
                    h_flex()
                        .gap(px(6.))
                        .id(SharedString::from(format!("needs-thread-{id}-{tid}")))
                        .cursor_pointer()
                        .max_w(px(280.))
                        .text_size(px(style::size::LABEL))
                        .py(px(4.))
                        .text_color(style::link_text(cx))
                        .hover(|s| s.underline())
                        .child(
                            crate::icons::symbol("bubble.left")
                                .with_size(px(14.))
                                .text_color(style::link_text(cx)),
                        )
                        .child(div().min_w_0().truncate().child(title.to_owned())),
                    format!("Open thread: {title}"),
                )
                .on_click(cx.listener(move |this, _: &ClickEvent, window, cx| {
                    cx.stop_propagation();
                    this.open_thread_from_page(open.clone(), window, cx);
                })),
            );
        }
        row
    }
}

// Owner-assigned tasks may have no waiting thread. Use the latest available link.
fn destinations(ids: &[String], live: impl Fn(&str) -> Option<ThreadLive>) -> Vec<&String> {
    let mut latest = None;
    let mut waiting = Vec::new();
    for id in ids.iter().rev() {
        if let Some(status) = live(id) {
            latest.get_or_insert(id);
            if status == ThreadLive::NeedsYou {
                waiting.push(id);
            }
        }
    }
    if waiting.is_empty() {
        waiting.extend(latest);
    }
    waiting
}

#[cfg(test)]
mod tests {
    use super::{destinations, ThreadLive};
    #[test]
    fn waiting_threads_take_precedence_over_more_recent_links() {
        let ids = ["first", "second", "idle", "missing"].map(String::from);
        assert_eq!(
            destinations(&ids, |id| match id {
                "missing" => None,
                "idle" => Some(ThreadLive::Idle),
                _ => Some(ThreadLive::NeedsYou),
            }),
            vec![&ids[1], &ids[0]]
        );
        assert_eq!(
            destinations(&ids, |_| Some(ThreadLive::Idle)),
            vec![&ids[3]]
        );
        assert!(destinations(&ids, |_| None).is_empty());
    }
}
