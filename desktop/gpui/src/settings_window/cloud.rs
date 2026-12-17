// Settings › Runners › Cloud runners, and its Add a cloud runner sheet
// (docs/virtual-runners.md, "Setting one up"). They run on Fly. A runner left
// from a provider Threadbear dropped (Prime, InstaBox) shows only to be
// removed. The runner does every step (`cloud.setup`,
// runner/src/cloud-setup.ts) and this only starts them and shows them, asking
// `cloud.status` again while one is under way, so `tb cloud` and the app
// always agree. The words are threadbear_core::cloud_runners.
use super::{plain_note, SettingsWindow};
use crate::push_button::PushButton;
use crate::{call, icons, style};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::{h_flex, v_flex, Sizable as _, StyledExt as _, WindowExt as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
// The zoom-aware px (style.rs), in place of GPUI's.
use crate::style::px;
use serde_json::{json, Value};
use std::sync::Arc;
use std::time::Duration;
use threadbear_client::runner::Client;
use threadbear_core::cloud_runners::{self as rules, Status, Step, StepState};

/// How often the status is asked again while a step is under way.
const POLL: Duration = Duration::from_millis(1500);
/// How often it's asked again after the runner refused: just after it starts or
/// reconnects, it can't say yet whether the backend has cloud runners.
const RETRY: Duration = Duration::from_secs(4);

#[derive(Default)]
pub(crate) struct CloudDraft {
    /// The last `cloud.status`; None until it answers, or while it can't.
    status: Option<Status>,
    /// Asked since the tab last showed.
    asked: bool,
    /// The runner answered "not on" or "too old": the section says so, or hides.
    unavailable: Option<String>,
    starting: bool,
    /// The runner whose button was pressed, so only its card spins while the call goes.
    starting_for: Option<String>,
    poll: Option<Task<()>>,
    /// `cloud.cost` asked since the tab showed, and whether it's on its way.
    cost_asked: bool,
    cost_loading: bool,
    cost_error: Option<String>,
    /// The sheet while it's open, for the automation's `cloudSetup`.
    sheet: Option<WeakEntity<CloudSheet>>,
    /// The start time of an add that didn't finish and was dismissed: its
    /// steps stay hidden until another job runs.
    dismissed_job: Option<i64>,
}

impl SettingsWindow {
    pub(super) fn cloud_on_show(&mut self, cx: &mut Context<Self>) {
        if !self.cloud.asked {
            self.cloud.asked = true;
            self.load_cloud(cx);
        }
    }

    pub(super) fn cloud_hidden(&mut self) {
        self.cloud.asked = false;
        self.cloud.cost_asked = false;
        self.cloud.poll = None;
    }

    fn load_cloud(&mut self, cx: &mut Context<Self>) {
        let client = self.client.clone();
        self.cloud.poll = Some(cx.spawn(async move |this, cx| loop {
            let res = call(client.clone(), "cloud.status", json!({})).await;
            let next = this
                .update(cx, |this, cx| {
                    let again = match res {
                        Ok(v) => {
                            let mut st = Status::decode(&v);
                            // A status without the month's cost keeps the one we have.
                            if st.cost.is_none() {
                                st.cost = this.cloud.status.as_ref().and_then(|s| s.cost.clone());
                            }
                            let running = st.running();
                            let has_fly = st.services.iter().any(|s| !s.retired());
                            let load_costs = has_fly && !this.cloud.cost_asked;
                            this.cloud.status = Some(st);
                            this.cloud.unavailable = None;
                            if load_costs {
                                this.load_cost(cx);
                            }
                            running.then_some(POLL)
                        }
                        // An old runner: no section, and asking again won't help.
                        Err(e) if e.code == -32601 => {
                            this.cloud.unavailable = Some(rules::TOO_OLD.to_owned());
                            None
                        }
                        // Not on yet, or the runner restarting: no section until it
                        // answers, so keep asking while the tab shows rather than
                        // leaving it missing until Settings is reopened.
                        Err(e) => {
                            this.cloud.unavailable = Some(e.message);
                            Some(RETRY)
                        }
                    };
                    cx.notify();
                    again
                })
                .unwrap_or(None);
            let Some(wait) = next else {
                break;
            };
            cx.background_executor().timer(wait).await;
        }));
    }

    /// `cloud.cost`: the runner asks Fly once and works out the month.
    fn load_cost(&mut self, cx: &mut Context<Self>) {
        if self.cloud.cost_loading {
            return;
        }
        self.cloud.cost_asked = true;
        self.cloud.cost_loading = true;
        cx.notify();
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, "cloud.cost", json!({})).await;
            this.update(cx, |this, cx| {
                this.cloud.cost_loading = false;
                match res {
                    Ok(v) => {
                        this.cloud.cost_error = None;
                        if let Some(st) = this.cloud.status.as_mut() {
                            st.cost = rules::Cost::decode(&v);
                        }
                    }
                    // A runner from before cloud.cost: no line, no fuss.
                    Err(e) if e.code == -32601 => {}
                    Err(e) => this.cloud.cost_error = Some(e.message),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn cost_row(&self, st: &Status, cx: &mut Context<Self>) -> AnyElement {
        let secondary = style::secondary_label(cx);
        let detail: Option<(String, Hsla)> = match (&st.cost, &self.cloud.cost_error) {
            (_, Some(e)) => Some((e.clone(), style::failed_text(cx))),
            (Some(c), None) => Some((rules::cost_detail(c), secondary)),
            (None, None) => None,
        };
        let amount = st
            .cost
            .as_ref()
            .filter(|_| self.cloud.cost_error.is_none())
            .map(rules::cost_amount)
            .unwrap_or_else(|| "…".to_owned());
        let refresh = if self.cloud.cost_loading {
            gpui_kit::component::spinner::Spinner::new()
                .with_size(px(12.))
                .color(secondary)
                .into_any_element()
        } else {
            self.icon_button(
                "settings-cloud-cost-refresh".to_owned(),
                "arrow.clockwise",
                rules::COST_REFRESH_TIP,
                cx,
                |this, _, cx| this.load_cost(cx),
            )
        };
        let mut left = v_flex()
            .min_w_0()
            .pl(px(23.))
            .child(crate::highlights::tipped(
                div()
                    .id("settings-cloud-cost")
                    .text_color(secondary)
                    .child(rules::COST_LABEL),
                rules::COST_TIP,
            ));
        if let Some((text, colour)) = detail {
            left = left.child(div().text_size(px(12.)).text_color(colour).child(text));
        }
        super::row_with(
            left.into_any_element(),
            h_flex()
                .flex_none()
                .gap(px(8.))
                .items_center()
                .child(div().font_semibold().child(amount))
                .child(refresh)
                .into_any_element(),
            cx,
        )
    }

    /// Check again, Rebuild, or Remove: the button spins until the runner has it,
    /// then the steps show under the runner as they go.
    fn start_cloud(&mut self, method: &'static str, params: Value, cx: &mut Context<Self>) {
        if self.cloud.starting || self.cloud.status.as_ref().is_some_and(Status::running) {
            return;
        }
        self.cloud.starting = true;
        self.cloud.starting_for = params["serviceId"].as_str().map(str::to_owned);
        cx.notify();
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, method, params).await;
            this.update(cx, |this, cx| {
                this.cloud.starting = false;
                this.cloud.starting_for = None;
                if let Err(e) = res {
                    this.cloud.unavailable = Some(e.message);
                }
                this.load_cloud(cx);
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    /// Remove…: asks first, with the Fly app's deletion off unless ticked.
    fn open_remove_dialog(
        &mut self,
        svc: rules::Service,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let settings = cx.entity().downgrade();
        let app = rules::fly_app(&svc.image).filter(|_| !svc.retired());
        let view = cx.new(|_| RemoveConfirm {
            settings,
            app,
            svc,
            delete_app: false,
        });
        window.open_dialog(cx, move |dialog, _, _| {
            dialog
                .w(px(480.))
                .close_button(false)
                .child(view.clone())
                .footer(div())
        });
    }

    fn open_cloud_sheet(
        &mut self,
        edit: Option<rules::Service>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let settings = cx.entity().downgrade();
        let client = self.client.clone();
        let view = cx.new(|cx| CloudSheet::new(client, settings, edit, window, cx));
        self.cloud.sheet = Some(view.downgrade());
        let focus = view.read(cx).token.clone();
        window.open_dialog(cx, move |dialog, _, _| {
            dialog
                .w(px(580.))
                .close_button(false)
                .overlay_closable(false)
                .child(view.clone())
                .footer(div())
        });
        focus.update(cx, |f, cx| f.focus(window, cx));
        crate::web_panels::keyboard_to_app(window);
    }

    /// The section, or None where cloud runners aren't on for this runner.
    pub(super) fn cloud_section(&mut self, cx: &mut Context<Self>) -> Option<AnyElement> {
        self.cloud_on_show(cx);
        let me = cx.entity().downgrade();
        let status = self.cloud.status.clone();
        let body = match (&status, &self.cloud.unavailable) {
            (None, _) => return None,
            (Some(st), _) if st.services.is_empty() && !st.running() => {
                let add =
                    PushButton::new("settings-cloud-add", rules::ADD, rules::ADD_TIP).render(cx, {
                        move |_, window, cx| {
                            me.update(cx, |this, cx| this.open_cloud_sheet(None, window, cx))
                                .ok();
                        }
                    });
                let mut rows = vec![super::row_with(
                    h_flex()
                        .min_w_0()
                        .gap(px(8.))
                        .items_center()
                        .child(
                            icons::symbol("cloud")
                                .with_size(px(15.))
                                .text_color(style::secondary_label(cx)),
                        )
                        .child(
                            div()
                                .whitespace_nowrap()
                                .text_color(style::secondary_label(cx))
                                .child(rules::EMPTY),
                        )
                        .into_any_element(),
                    add,
                    cx,
                )];
                if let Some(job) = st.job.as_ref().filter(|j| j.kind == "remove") {
                    rows.extend(
                        job.steps
                            .iter()
                            .filter(|s| s.state != StepState::Skipped)
                            .map(|s| step_row(s, cx)),
                    );
                } else if let Some(job) = st.job.as_ref().filter(|j| j.error.is_some()) {
                    rows.extend(
                        job.steps
                            .iter()
                            .filter(|s| s.state == StepState::Fail)
                            .map(|s| step_row(s, cx)),
                    );
                }
                vec![super::rows_with_dividers(rows, cx)]
            }
            (Some(st), _) => self.cloud_runners_body(st, cx),
        };
        let mut section =
            super::section_with_cards("settings-cloud", "Cloud runners", rules::ABOUT, body, cx);
        if let Some(why) = &self.cloud.unavailable {
            section = v_flex()
                .gap(px(6.))
                .child(section)
                .child(plain_note(why, cx))
                .into_any_element();
        }
        Some(section)
    }

    /// Add another cloud runner…, or the first on Fly when all that's listed
    /// is one left from a dropped provider.
    fn add_another_row(&self, first: bool, busy: bool, cx: &mut Context<Self>) -> AnyElement {
        let me = cx.entity().downgrade();
        let add_more = PushButton::new(
            "settings-cloud-add-another",
            if first {
                rules::ADD
            } else {
                rules::ADD_ANOTHER
            },
            rules::ADD_TIP,
        )
        .disabled(busy)
        .render(cx, move |_, window, cx| {
            me.update(cx, |this, cx| this.open_cloud_sheet(None, window, cx))
                .ok();
        });
        div()
            .px(px(10.))
            .py(px(8.))
            .child(h_flex().justify_end().w_full().child(add_more))
            .into_any_element()
    }

    /// One card per runner, then Logins and models, then Add another.
    fn cloud_runners_body(&self, st: &Status, cx: &mut Context<Self>) -> Vec<AnyElement> {
        let me = cx.entity().downgrade();
        let busy = self.cloud.starting || st.running();
        // A block per runner: its name, threads, month's cost, the last job
        // that was its own, then its buttons. Another runner's job, or an add
        // that didn't finish, never shows under this one.
        let mut blocks: Vec<AnyElement> = Vec::new();
        let owner = rules::job_owner(st);

        for (idx, svc) in st.services.iter().enumerate() {
            let mut rows: Vec<AnyElement> = Vec::new();
            rows.push(runner_title_row(st, idx, svc, cx));

            rows.push(super::row_with(
                div()
                    .pl(px(23.))
                    .text_color(style::secondary_label(cx))
                    .child("Threads")
                    .into_any_element(),
                div().child(rules::threads_line(svc)).into_any_element(),
                cx,
            ));

            // Per-runner action row (preserves original element IDs for the first runner).
            let suffix = if idx == 0 {
                String::new()
            } else {
                format!("-{idx}")
            };
            let check_id = SharedString::from(format!("settings-cloud-check{suffix}"));
            let rebuild_id = SharedString::from(format!("settings-cloud-rebuild{suffix}"));
            let edit_id = SharedString::from(format!("settings-cloud-edit{suffix}"));
            let remove_id = SharedString::from(format!("settings-cloud-remove{suffix}"));

            // Every button waits while any job runs (one at a time), but only
            // the runner the job is for spins.
            let mine = rules::job_running_for(st, idx)
                || (self.cloud.starting
                    && self
                        .cloud
                        .starting_for
                        .as_deref()
                        .is_none_or(|id| id == svc.id));
            let svc_check = svc.clone();
            let svc_rebuild = svc.clone();
            let svc_edit = svc.clone();
            let svc_remove = svc.clone();

            // They wrap where the pane is narrow.
            let mut actions = h_flex().flex_wrap().gap(px(8.)).justify_end().w_full();
            if !svc.retired() {
                actions = actions
                    .child(
                        PushButton::new(check_id, rules::CHECK, rules::CHECK_TIP)
                            .busy(mine)
                            .disabled(busy && !mine)
                            .render(cx, {
                                let me = me.clone();
                                move |_, _, cx| {
                                    let params = json!({ "serviceId": svc_check.id });
                                    me.update(cx, |this, cx| {
                                        this.start_cloud("cloud.check", params, cx)
                                    })
                                    .ok();
                                }
                            }),
                    )
                    .child(
                        PushButton::new(rebuild_id, rules::REBUILD, rules::REBUILD_TIP)
                            .disabled(busy)
                            .render(cx, {
                                let me = me.clone();
                                move |_, _, cx| {
                                    // With the runner's id, so Rebuild moves only the one pressed.
                                    let params = json!({ "serviceId": svc_rebuild.id });
                                    me.update(cx, |this, cx| {
                                        this.start_cloud("cloud.rebuild", params, cx)
                                    })
                                    .ok();
                                }
                            }),
                    )
                    .child(
                        PushButton::new(edit_id, rules::EDIT, rules::EDIT_TIP)
                            .disabled(busy)
                            .render(cx, {
                                let me = me.clone();
                                move |_, window, cx| {
                                    let edit = Some(svc_edit.clone());
                                    me.update(cx, |this, cx| {
                                        this.open_cloud_sheet(edit, window, cx)
                                    })
                                    .ok();
                                }
                            }),
                    );
            }
            actions = actions.child(
                PushButton::new(remove_id, rules::REMOVE, rules::REMOVE_TIP)
                    .busy(mine && svc.retired())
                    .disabled(busy && !(mine && svc.retired()))
                    .render(cx, {
                        let me = me.clone();
                        move |_, window, cx| {
                            let svc = svc_remove.clone();
                            me.update(cx, |this, cx| this.open_remove_dialog(svc, window, cx))
                                .ok();
                        }
                    }),
            );

            // The month's cost is the Fly app's: under its first runner.
            if svc.retired() {
                rows.push(
                    div()
                        .pl(px(33.))
                        .pr(px(10.))
                        .py(px(8.))
                        .text_size(px(12.))
                        .text_color(style::secondary_label(cx))
                        .child(rules::RETIRED_NOTE)
                        .into_any_element(),
                );
            } else if st.services.iter().position(|s| !s.retired()) == Some(idx) {
                rows.push(self.cost_row(st, cx));
            }
            if owner == Some(rules::JobOwner::Service(idx)) {
                if let Some(job) = &st.job {
                    rows.extend(
                        job.steps
                            .iter()
                            .filter(|s| s.state != StepState::Skipped)
                            .map(|s| step_row(s, cx)),
                    );
                }
            }
            rows.push(
                div()
                    .px(px(10.))
                    .py(px(8.))
                    .child(actions)
                    .into_any_element(),
            );
            blocks.push(super::rows_with_dividers(rows, cx));
        }

        if let Some(block) = self.unlisted_job_block(st, owner, busy, cx) {
            blocks.push(block);
        }
        blocks.push(logins_block(cx));
        let on_fly = st.services.iter().filter(|s| !s.retired()).count();
        if on_fly != 1 {
            blocks.push(self.add_another_row(on_fly == 0, busy, cx));
        }
        blocks
    }

    /// An add that stopped before it made a runner (or a removal that took
    /// one away): its steps under its own heading, with Try again… and
    /// Dismiss, rather than under a runner that had nothing to do with it.
    fn unlisted_job_block(
        &self,
        st: &Status,
        owner: Option<rules::JobOwner>,
        busy: bool,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if owner != Some(rules::JobOwner::Unlisted) {
            return None;
        }
        let job = st.job.as_ref()?;
        if !job.running && self.cloud.dismissed_job == Some(job.started_at) {
            return None;
        }
        let me = cx.entity().downgrade();
        let mut title = h_flex()
            .min_w_0()
            .flex_wrap()
            .gap(px(8.))
            .items_center()
            .child(
                icons::symbol("cloud")
                    .with_size(px(15.))
                    .text_color(style::secondary_label(cx)),
            )
            .child(div().font_semibold().child(rules::unlisted_title(job)));
        if job.kind != "remove" {
            title = title.child(
                div()
                    .text_color(style::secondary_label(cx))
                    .child("Not a runner yet"),
            );
        }
        if let Some((word, state)) = rules::badge(st) {
            title = title.child(div().flex_1()).child(badge(word, state, cx));
        }
        let mut rows = vec![super::row_with(
            title.into_any_element(),
            div().into_any_element(),
            cx,
        )];
        rows.extend(
            job.steps
                .iter()
                .filter(|s| s.state != StepState::Skipped)
                .map(|s| step_row(s, cx)),
        );
        if !job.running {
            let started_at = job.started_at;
            let mut actions = h_flex().flex_wrap().gap(px(8.)).justify_end().w_full();
            if job.kind == "setup" && job.error.is_some() {
                actions = actions.child(
                    PushButton::new(
                        "settings-cloud-job-retry",
                        rules::TRY_AGAIN,
                        rules::TRY_AGAIN_TIP,
                    )
                    .disabled(busy)
                    .render(cx, {
                        let me = me.clone();
                        move |_, window, cx| {
                            me.update(cx, |this, cx| this.open_cloud_sheet(None, window, cx))
                                .ok();
                        }
                    }),
                );
            }
            actions = actions.child(
                PushButton::new(
                    "settings-cloud-job-dismiss",
                    rules::DISMISS,
                    rules::DISMISS_TIP,
                )
                .render(cx, move |_, _, cx| {
                    me.update(cx, |this, cx| {
                        this.cloud.dismissed_job = Some(started_at);
                        cx.notify();
                    })
                    .ok();
                }),
            );
            rows.push(
                div()
                    .px(px(10.))
                    .py(px(8.))
                    .child(actions)
                    .into_any_element(),
            );
        }
        Some(super::rows_with_dividers(rows, cx))
    }

    #[cfg(feature = "automation")]
    pub(super) fn cloud_dump(&self) -> Value {
        let Some(st) = &self.cloud.status else {
            return json!({ "unavailable": self.cloud.unavailable });
        };
        json!({
            "runners": st.services.iter().map(|s| json!({ "name": s.name, "provider": s.provider, "line": rules::service_line(s), "threads": rules::threads_line(s) })).collect::<Vec<_>>(),
            "steps": st.job.as_ref().map(|j| j.steps.iter().map(rules::step_line).collect::<Vec<_>>()),
            "running": st.running(),
            "cost": st.cost.as_ref().map(|c| format!("{} ({})", rules::cost_amount(c), rules::cost_detail(c))),
        })
    }
}

/// Remove…'s dialog: what goes, the Fly app's own checkbox, Cancel and Remove.
struct RemoveConfirm {
    settings: WeakEntity<SettingsWindow>,
    svc: rules::Service,
    app: Option<String>,
    delete_app: bool,
}

impl Render for RemoveConfirm {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let about = if self.svc.retired() {
            rules::REMOVE_RETIRED_ABOUT
        } else {
            rules::REMOVE_ABOUT
        };
        let mut body = v_flex()
            .gap(px(10.))
            .p(px(4.))
            .text_size(px(13.))
            .child(
                div()
                    .text_size(px(15.))
                    .font_semibold()
                    .child(rules::remove_title(&self.svc.name)),
            )
            .child(div().text_color(secondary).child(about));
        if let Some(app) = &self.app {
            body = body.child(
                Checkbox::new("cloud-remove-app")
                    .label(rules::remove_app_label(app))
                    .checked(self.delete_app)
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.delete_app = *on;
                        cx.notify();
                    })),
            );
            if !self.delete_app {
                body = body.child(
                    div()
                        .text_size(px(12.))
                        .text_color(secondary)
                        .child(rules::REMOVE_KEEP_APP),
                );
            }
        }
        let cancel = PushButton::new("cloud-remove-cancel", "Cancel", "Keep it")
            .render(cx, |_, window, cx| window.close_dialog(cx));
        let settings = self.settings.clone();
        let params = json!({
            "serviceId": self.svc.id,
            "provider": self.svc.provider,
            "deleteApp": self.delete_app,
        });
        let go = PushButton::new("cloud-remove-go", rules::REMOVE_GO, rules::REMOVE_GO_TIP).render(
            cx,
            move |_, window, cx| {
                let params = params.clone();
                settings
                    .update(cx, |this, cx| this.start_cloud("cloud.remove", params, cx))
                    .ok();
                window.close_dialog(cx);
            },
        );
        body.child(
            h_flex()
                .mt(px(6.))
                .gap(px(8.))
                .justify_end()
                .child(cancel)
                .child(go),
        )
    }
}

/// Logins and models: how a cloud thread gets its login and model, which
/// nothing on a runner's own rows says.
fn logins_block(cx: &App) -> AnyElement {
    let secondary = style::secondary_label(cx);
    let mut block = v_flex()
        .px(px(10.))
        .py(px(8.))
        .gap(px(6.))
        .text_size(px(13.))
        .line_height(px(17.))
        .child(div().font_semibold().child(rules::LOGINS_TITLE));
    for (label, text) in rules::LOGINS_LINES {
        block = block.child(
            h_flex()
                .items_start()
                .gap(px(10.))
                .child(
                    div()
                        .flex_none()
                        .w(px(92.))
                        .text_color(secondary)
                        .child(label),
                )
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .text_size(px(12.))
                        .text_color(secondary)
                        .child(text),
                ),
        );
    }
    block.into_any_element()
}

fn state_colour(state: StepState, cx: &App) -> Hsla {
    match state {
        StepState::Ok => style::added_text(cx),
        StepState::Warn => style::needs_you_text(cx),
        StepState::Fail => style::failed_text(cx),
        StepState::Doing => style::accent(cx),
        StepState::Todo | StepState::Skipped => style::tertiary_label(cx),
    }
}

fn state_mark(state: StepState, cx: &App) -> AnyElement {
    let colour = state_colour(state, cx);
    let symbol = match state {
        StepState::Ok => "checkmark.circle.fill",
        StepState::Warn => "exclamationmark.triangle.fill",
        StepState::Fail => "xmark.circle.fill",
        StepState::Doing => {
            return crate::spinner::Spinner::new()
                .color(colour)
                .with_size(px(13.))
                .into_any_element()
        }
        StepState::Todo | StepState::Skipped => "circle",
    };
    icons::symbol(symbol)
        .with_size(px(14.))
        .text_color(colour)
        .into_any_element()
}

fn runner_title_row(st: &Status, idx: usize, svc: &rules::Service, cx: &App) -> AnyElement {
    let mut title = h_flex()
        .min_w_0()
        .flex_wrap()
        .gap(px(8.))
        .items_center()
        .child(
            icons::symbol("cloud")
                .with_size(px(15.))
                .text_color(style::secondary_label(cx)),
        )
        .child(div().font_semibold().child(svc.name.clone()))
        .child(
            div()
                .text_color(style::secondary_label(cx))
                .child(rules::service_line(svc)),
        );
    if let Some((word, state)) = rules::badge_for(st, idx) {
        title = title.child(div().flex_1()).child(badge(word, state, cx));
    }
    super::row_with(title.into_any_element(), div().into_any_element(), cx)
}

fn step_row(step: &Step, cx: &App) -> AnyElement {
    let words = v_flex()
        .flex_1()
        .gap(px(1.))
        .min_w_0()
        .child(
            div()
                .when(
                    matches!(step.state, StepState::Todo | StepState::Skipped),
                    |d| d.text_color(style::secondary_label(cx)),
                )
                .child(step.title.clone()),
        )
        .when_some(step.detail.clone(), |d, detail| {
            d.child(
                div()
                    .min_w_0()
                    .text_color(style::secondary_label(cx))
                    .text_size(px(12.))
                    .child(detail),
            )
        });
    h_flex()
        .px(px(10.))
        .py(px(7.))
        .gap(px(9.))
        .items_start()
        .text_size(px(13.))
        .line_height(px(17.))
        .child(
            div()
                .flex_none()
                .pt(px(1.))
                .child(state_mark(step.state, cx)),
        )
        .child(words)
        .into_any_element()
}

fn badge(word: &'static str, state: StepState, cx: &App) -> AnyElement {
    let colour = state_colour(state, cx);
    div()
        .flex_none()
        .px(px(7.))
        .rounded(px(9.))
        .text_size(px(11.))
        .line_height(px(17.))
        .text_color(colour)
        .bg(colour.opacity(0.15))
        .child(word)
        .into_any_element()
}

/// Add a cloud runner, or Edit… one: the Fly app, token and box size, then
/// the steps as they complete.
pub(crate) struct CloudSheet {
    client: Arc<Client>,
    settings: WeakEntity<SettingsWindow>,
    edit: Option<rules::Service>,
    name: Entity<InputState>,
    pub(crate) token: Entity<InputState>,
    app: Entity<InputState>,
    /// Index into rules::SIZES.
    size: usize,
    flyctl: bool,
    started: bool,
    sending: bool,
    status: Option<Status>,
    error: Option<String>,
    poll: Option<Task<()>>,
    /// The terminal command just copied, shown with a checkmark for a moment.
    copied: Option<String>,
    copied_reset: Option<Task<()>>,
}

impl CloudSheet {
    fn new(
        client: Arc<Client>,
        settings: WeakEntity<SettingsWindow>,
        edit: Option<rules::Service>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let name = cx.new(|cx| {
            InputState::new(window, cx).default_value(
                edit.as_ref()
                    .map_or_else(|| rules::DEFAULT_NAME.to_owned(), |s| s.name.clone()),
            )
        });
        let token = cx.new(|cx| {
            InputState::new(window, cx)
                .masked(true)
                .placeholder(if edit.is_some() {
                    "Leave empty to keep the saved token"
                } else {
                    "FlyV1 fm2_…"
                })
        });
        let app_name = edit.as_ref().and_then(|s| rules::fly_app(&s.image));
        let app = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder("tb-boxes-you");
            match app_name {
                Some(a) => i.default_value(a),
                None => i,
            }
        });
        let size = edit
            .as_ref()
            .and_then(|s| {
                rules::SIZES
                    .iter()
                    .position(|&(c, m)| c == s.cpus && m == s.memory_mb)
            })
            .unwrap_or(rules::DEFAULT_SIZE);
        CloudSheet {
            client,
            settings,
            edit,
            name,
            token,
            app,
            size,
            flyctl: false,
            started: false,
            sending: false,
            status: None,
            error: None,
            poll: None,
            copied: None,
            copied_reset: None,
        }
    }

    fn running(&self) -> bool {
        self.sending || self.status.as_ref().is_some_and(Status::running)
    }

    fn send(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.running() {
            return;
        }
        let token = self.token.read(cx).value().trim().to_owned();
        let (cpus, mem) = rules::SIZES[self.size.min(rules::SIZES.len() - 1)];
        let mut params = json!({
            "name": self.name.read(cx).value().trim(),
            "cpus": cpus,
            "memoryMb": mem,
            "useFlyctl": self.flyctl,
        });
        let app = self.app.read(cx).value().trim().to_owned();
        if !app.is_empty() {
            params["app"] = Value::from(app);
        }
        if !token.is_empty() {
            params["token"] = Value::from(token);
        }
        if let Some(svc) = &self.edit {
            params["serviceId"] = Value::from(svc.id.clone());
        }
        // Out of the field as soon as it's sent: the runner has it now.
        self.token.update(cx, |t, cx| t.set_value("", window, cx));
        self.sending = true;
        self.error = None;
        cx.notify();
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, "cloud.setup", params).await;
            this.update(cx, |this, cx| {
                this.sending = false;
                match res {
                    Ok(_) => {
                        this.started = true;
                        this.follow(cx);
                    }
                    Err(e) if e.code == -32601 => this.error = Some(rules::TOO_OLD.to_owned()),
                    Err(e) => this.error = Some(e.message),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    // The steps as the runner does them, until it's finished; then Settings' section too.
    fn follow(&mut self, cx: &mut Context<Self>) {
        let client = self.client.clone();
        self.poll = Some(cx.spawn(async move |this, cx| loop {
            let res = call(client.clone(), "cloud.status", json!({})).await;
            let again = this
                .update(cx, |this, cx| {
                    let again = match res {
                        Ok(v) => {
                            let st = Status::decode(&v);
                            let running = st.running();
                            this.status = Some(st);
                            running
                        }
                        Err(e) => {
                            this.error = Some(e.message);
                            false
                        }
                    };
                    if !again {
                        this.settings.update(cx, |s, cx| s.load_cloud(cx)).ok();
                    }
                    cx.notify();
                    again
                })
                .unwrap_or(false);
            if !again {
                break;
            }
            cx.background_executor().timer(POLL).await;
        }));
    }
}

impl CloudSheet {
    /// The size chips, each with a month's estimate.
    fn size_chips(&self, running: bool, cx: &mut Context<Self>) -> Div {
        let me = cx.entity().downgrade();
        let mut sizes = h_flex().gap(px(6.)).flex_wrap();
        for (i, (cpus, mb)) in rules::SIZES.iter().enumerate() {
            let me = me.clone();
            let picked = i == self.size;
            let est = rules::estimated_monthly_label(*cpus, *mb);
            let chip = div()
                .id(SharedString::from(format!("cloud-size-{i}")))
                .px(px(9.))
                .py(px(4.))
                .rounded(px(6.))
                .text_size(px(12.))
                .border_1()
                .border_color(if picked {
                    style::accent(cx)
                } else {
                    style::hairline(cx)
                })
                .when(!running, |d| {
                    d.cursor_pointer().on_click(move |_, _, cx| {
                        me.update(cx, |this, cx| {
                            this.size = i;
                            cx.notify();
                        })
                        .ok();
                    })
                })
                .child(format!("{} ({est})", rules::size_label(*cpus, *mb)));
            sizes = sizes.child(crate::highlights::tipped(
                chip,
                "The box each thread gets. Fly can pause one of 2 GB or less",
            ));
        }
        sizes
    }

    fn fly_fields(&self, mut body: Div, running: bool, cx: &mut Context<Self>) -> Div {
        let secondary = style::secondary_label(cx);
        let label = |text: &'static str| div().text_size(px(12.)).text_color(secondary).child(text);
        let me = cx.entity().downgrade();
        let sizes = self.size_chips(running, cx);
        let flyctl = PushButton::new("cloud-flyctl", rules::FLYCTL, rules::FLYCTL_TIP)
            .small()
            .disabled(running)
            .render(cx, {
                move |_, window, cx| {
                    me.update(cx, |this, cx| {
                        this.flyctl = true;
                        this.send(window, cx);
                    })
                    .ok();
                }
            });
        body = body
            .when(!self.started, |d| d.child(self.before_you_start(cx)))
            .child(label("Name"))
            .child(Input::new(&self.name).small().disabled(running))
            .child(label("Fly app for the boxes"))
            .child(Input::new(&self.app).small().disabled(running))
            .child(
                h_flex()
                    .gap(px(8.))
                    .items_center()
                    .child(label("Fly token"))
                    .child(div().flex_1())
                    .child(flyctl),
            )
            .child(
                Input::new(&self.token)
                    .small()
                    .disabled(running || self.flyctl),
            )
            .when(self.flyctl, |d| {
                d.child(div().text_size(px(12.)).text_color(secondary).child(
                    "flyctl on this Mac makes the token. It must be signed in: fly auth login.",
                ))
            })
            .child(label("Box"))
            .child(sizes);
        body
    }
}

impl Render for CloudSheet {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let running = self.running();
        let me = cx.entity().downgrade();

        let mut body = v_flex()
            .gap(px(8.))
            .p(px(4.))
            .text_size(px(13.))
            .child(
                div()
                    .text_size(px(15.))
                    .font_semibold()
                    .child(if self.edit.is_some() {
                        "Edit cloud runner"
                    } else {
                        "Add a cloud runner"
                    }),
            )
            .child(div().text_color(secondary).child(rules::SHEET_ABOUT));
        body = self.fly_fields(body, running, cx);

        if self.started {
            if let Some(job) = self.status.as_ref().and_then(|s| s.job.as_ref()) {
                let rows: Vec<AnyElement> = job.steps.iter().map(|s| step_row(s, cx)).collect();
                body = body.child(
                    div()
                        .mt(px(4.))
                        .rounded(px(10.))
                        .bg(style::primary_opacity(cx, 0.03))
                        .child(super::rows_with_dividers(rows, cx)),
                );
            }
        }
        if let Some(e) = &self.error {
            body = body.child(div().text_color(style::failed_text(cx)).child(e.clone()));
        }

        let main = rules::sheet_button(self.status.as_ref(), self.started, self.edit.is_some());
        let cancel = PushButton::new(
            "cloud-cancel",
            "Cancel",
            "Close this. A setup under way carries on in the runner",
        )
        .render(cx, |_, window, cx| {
            window.close_dialog(cx);
        });
        let go = PushButton::new("cloud-add", main, "Set it up with these")
            .busy(running)
            .render(cx, move |_, window, cx| {
                if main == "Done" {
                    window.close_dialog(cx);
                    return;
                }
                me.update(cx, |this, cx| this.send(window, cx)).ok();
            });
        // The form scrolls inside the sheet, so on a short window the steps
        // and the buttons under them are still in reach.
        let room = (window.viewport_size().height - gpui_kit::px(170.)).max(gpui_kit::px(260.));
        v_flex()
            .child(
                div()
                    .id("cloud-sheet-scroll")
                    .max_h(room)
                    .overflow_y_scroll()
                    .child(body),
            )
            .child(
                h_flex()
                    .mt(px(8.))
                    .px(px(4.))
                    .gap(px(8.))
                    .justify_end()
                    .when(main != "Done", |d| d.child(cancel))
                    .child(go),
            )
    }
}

impl CloudSheet {
    /// The commands to run first when flyctl isn't on this Mac or signed in yet.
    fn before_you_start(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let mut list = v_flex()
            .gap(px(4.))
            .p(px(8.))
            .rounded(px(8.))
            .bg(style::primary_opacity(cx, 0.04))
            .text_size(px(12.))
            .child(div().text_color(secondary).child(rules::BEFORE));
        for (cmd, what) in rules::BEFORE_STEPS {
            list = list.child(self.command_row(cmd, what, cx));
        }
        list.child(div().text_color(secondary).child(rules::BEFORE_AFTER))
    }

    /// A terminal command in the mono font with a copy button beside it, then
    /// what it does. Copies exactly the command, nothing around it.
    fn command_row(&self, cmd: &'static str, what: &'static str, cx: &mut Context<Self>) -> Div {
        let secondary = style::secondary_label(cx);
        let mono = gpui_kit::component::ActiveTheme::theme(&**cx)
            .mono_font_family
            .clone();
        let (hover, fg) = (
            style::primary_opacity(cx, 0.08),
            gpui_kit::component::ActiveTheme::theme(&**cx).foreground,
        );
        let copied = self.copied.as_deref() == Some(cmd);
        let button = crate::highlights::tipped(
            div()
                .id(SharedString::from(format!("cloud-copy-{cmd}")))
                .flex_none()
                .size(px(20.))
                .rounded(px(5.))
                .flex()
                .items_center()
                .justify_center()
                .cursor_pointer()
                .text_color(secondary)
                .hover(move |s| s.bg(hover).text_color(fg)),
            if copied {
                rules::COPIED_COMMAND_TIP
            } else {
                rules::COPY_COMMAND_TIP
            },
        )
        .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
            this.copy_text(cmd.to_owned(), cx);
        }))
        .child(icons::symbol(if copied { "checkmark" } else { "doc.on.doc" }).with_size(px(12.)));
        h_flex()
            .gap(px(6.))
            .flex_wrap()
            .items_center()
            .child(div().font_family(mono).child(cmd))
            .child(button)
            .child(div().text_color(secondary).child(what))
    }

    fn copy_text(&mut self, text: String, cx: &mut Context<Self>) {
        cx.write_to_clipboard(ClipboardItem::new_string(text.clone()));
        self.copied = Some(text.clone());
        cx.notify();
        self.copied_reset = Some(cx.spawn(async move |this, cx| {
            cx.background_executor()
                .timer(Duration::from_millis(1500))
                .await;
            this.update(cx, |this, cx| {
                if this.copied.as_deref() == Some(text.as_str()) {
                    this.copied = None;
                    cx.notify();
                }
            })
            .ok();
        }));
    }
}

/// The automation's `{"cmd":"settings", "cloudSetup": {"token": "…", "app"?: "…"}}`:
/// opens Add a cloud runner…, types the token and app as Mike would, and
/// presses Add (not with `"press": false`, which only opens it).
#[cfg(feature = "automation")]
pub(crate) fn automation(
    app: &Entity<crate::app::Threadbear>,
    cmd: &Value,
    window: &mut Window,
    cx: &mut App,
) -> Result<Option<Value>, String> {
    let Some(setup) = cmd.get("cloudSetup") else {
        return Ok(None);
    };
    let view = app
        .read(cx)
        .settings_window
        .as_ref()
        .map(|(_, v)| v.clone())
        .ok_or("Settings isn't open")?;
    view.update(cx, |this, cx| this.open_cloud_sheet(None, window, cx));
    let sheet = view
        .read(cx)
        .cloud
        .sheet
        .as_ref()
        .and_then(WeakEntity::upgrade)
        .ok_or("the sheet didn't open")?;
    let token = setup["token"].as_str().unwrap_or_default().to_owned();
    let app_name = setup["app"].as_str().map(str::to_owned);
    sheet.update(cx, |s, cx| {
        s.token.update(cx, |t, cx| t.set_value(token, window, cx));
        if let Some(a) = app_name {
            s.app.update(cx, |t, cx| t.set_value(a, window, cx));
        }
        if setup["press"].as_bool() != Some(false) {
            s.send(window, cx);
        }
    });
    Ok(Some(json!("ok")))
}
