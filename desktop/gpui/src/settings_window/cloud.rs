// Settings › Runners › Cloud runners, and its Add a cloud runner sheet
// (docs/virtual-runners.md, "Setting one up"). Supports Fly (default), and
// Prime Sandboxes and InstaBox (both experiments) side by side. The runner does every step
// (`cloud.setup`, runner/src/cloud-setup.ts) and this only starts them and
// shows them, asking `cloud.status` again while one is under way, so
// `tb cloud` and the app always agree. The words are
// threadbear_core::cloud_runners.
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
use threadbear_core::cloud_runners::{self as rules, Provider, Status, Step, StepState};

/// How often the status is asked again while a step is under way.
const POLL: Duration = Duration::from_millis(1500);
/// How often it's asked again after the runner refused: just after it starts or
/// reconnects, it can't say yet whether the backend has cloud runners.
const RETRY: Duration = Duration::from_secs(4);
/// The providers whose month's cost has a row of its own, under Fly's.
const EXTRA: [Provider; 2] = [Provider::Prime, Provider::Instabox];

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
    /// The providers with a cost row of their own (Prime, InstaBox) being asked, and what went wrong.
    extra_cost_loading: Vec<Provider>,
    extra_cost_error: Vec<(Provider, String)>,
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
                            for prov in EXTRA {
                                if st.extra_cost(prov).is_none() {
                                    let kept = this
                                        .cloud
                                        .status
                                        .as_ref()
                                        .and_then(|s| s.extra_cost(prov).cloned());
                                    st.set_extra_cost(prov, kept);
                                }
                            }
                            let running = st.running();
                            let has_fly = st.services.iter().any(|s| s.provider == "fly");
                            let extras: Vec<Provider> = EXTRA
                                .into_iter()
                                .filter(|p| st.services.iter().any(|s| s.provider == p.as_str()))
                                .collect();
                            let load_costs = !st.services.is_empty() && !this.cloud.cost_asked;
                            this.cloud.status = Some(st);
                            this.cloud.unavailable = None;
                            if load_costs {
                                this.cloud.cost_asked = true;
                                if has_fly {
                                    this.load_cost(cx);
                                }
                                for prov in extras {
                                    this.load_extra_cost(prov, cx);
                                }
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

    /// `cloud.cost` for Prime or InstaBox, with the balance or credits left where the provider says.
    fn load_extra_cost(&mut self, prov: Provider, cx: &mut Context<Self>) {
        if self.cloud.extra_cost_loading.contains(&prov) {
            return;
        }
        self.cloud.extra_cost_loading.push(prov);
        cx.notify();
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, "cloud.cost", json!({ "provider": prov.as_str() })).await;
            this.update(cx, |this, cx| {
                this.cloud.extra_cost_loading.retain(|p| *p != prov);
                this.cloud.extra_cost_error.retain(|(p, _)| *p != prov);
                match res {
                    Ok(v) => {
                        if let Some(st) = this.cloud.status.as_mut() {
                            st.set_extra_cost(prov, rules::Cost::decode(&v));
                        }
                    }
                    Err(e) if e.code == -32601 => {}
                    Err(e) => this.cloud.extra_cost_error.push((prov, e.message)),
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

    fn extra_cost_row(&self, prov: Provider, st: &Status, cx: &mut Context<Self>) -> AnyElement {
        let secondary = style::secondary_label(cx);
        let error = self
            .cloud
            .extra_cost_error
            .iter()
            .find(|(p, _)| *p == prov)
            .map(|(_, e)| e.clone());
        let cost = st.extra_cost(prov);
        let (label, tip, again) = match prov {
            Provider::Instabox => (
                "This month (InstaBox)",
                "What this runner's machines cost this month, from InstaBox's own usage figures. A paid plan's monthly credits come off this first. InstaBox is asked only when Settings opens or you press refresh, never by an agent",
                "Ask InstaBox again",
            ),
            _ => (
                "This month (Prime)",
                "An estimate from this runner's Prime sandboxes this month. Prime is asked only when Settings opens or you press refresh, never by an agent",
                "Ask Prime again",
            ),
        };
        let detail: Option<(String, Hsla)> = match (cost, &error) {
            (_, Some(e)) => Some((e.clone(), style::failed_text(cx))),
            (Some(c), None) => {
                let mut text = rules::cost_detail(c);
                if let Some(bal) = c.balance_cents {
                    text.push_str(&match prov {
                        Provider::Instabox => {
                            format!(" · {} of credits left", rules::format_cents(bal))
                        }
                        _ => format!(" · Balance {}", rules::format_cents(bal)),
                    });
                }
                Some((text, secondary))
            }
            (None, None) => None,
        };
        let amount = cost
            .filter(|_| error.is_none())
            .map(rules::cost_amount)
            .unwrap_or_else(|| "…".to_owned());
        let refresh = if self.cloud.extra_cost_loading.contains(&prov) {
            gpui_kit::component::spinner::Spinner::new()
                .with_size(px(12.))
                .color(secondary)
                .into_any_element()
        } else {
            self.icon_button(
                format!("settings-cloud-{}-cost-refresh", prov.as_str()),
                "arrow.clockwise",
                again,
                cx,
                move |this, _, cx| this.load_extra_cost(prov, cx),
            )
        };
        let mut left = v_flex()
            .min_w_0()
            .pl(px(23.))
            .child(crate::highlights::tipped(
                div()
                    .id(SharedString::from(format!(
                        "settings-cloud-{}-cost",
                        prov.as_str()
                    )))
                    .text_color(secondary)
                    .child(label),
                tip,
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
        let app = if svc.provider == "fly" {
            rules::fly_app(&svc.image)
        } else {
            None
        };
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

    fn open_rotate_dialog(
        &mut self,
        svc: rules::Service,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let settings = cx.entity().downgrade();
        let client = self.client.clone();
        let view = cx.new(|cx| RotateKey::new(client, settings, svc, window, cx));
        let focus = view.read(cx).token.clone();
        window.open_dialog(cx, move |dialog, _, _| {
            dialog
                .w(px(480.))
                .close_button(false)
                .child(view.clone())
                .footer(div())
        });
        focus.update(cx, |f, cx| f.focus(window, cx));
        crate::web_panels::keyboard_to_app(window);
    }

    fn open_cloud_sheet(
        &mut self,
        edit: Option<rules::Service>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let settings = cx.entity().downgrade();
        let client = self.client.clone();
        let offered: Vec<Provider> = Provider::ALL
            .into_iter()
            .filter(|p| self.cloud.status.as_ref().is_some_and(|s| s.offers(*p)))
            .collect();
        let view = cx.new(|cx| CloudSheet::new(client, settings, edit, offered, window, cx));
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

    /// Add another cloud runner…: a second provider or account, when an
    /// experimental provider is on or there's more than one runner already.
    fn add_another_row(&self, busy: bool, cx: &mut Context<Self>) -> AnyElement {
        let me = cx.entity().downgrade();
        let add_more = PushButton::new(
            "settings-cloud-add-another",
            rules::ADD_ANOTHER,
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
            let prov = Provider::parse(&svc.provider);
            rows.push(runner_title_row(st, idx, svc, cx));

            let mut thread_detail = rules::threads_line(svc);
            if let Some(budget) = svc.monthly_budget_usd {
                thread_detail.push_str(&format!(" · Budget ${budget}/mo"));
            }
            rows.push(super::row_with(
                div()
                    .pl(px(23.))
                    .text_color(style::secondary_label(cx))
                    .child("Threads")
                    .into_any_element(),
                div().child(thread_detail).into_any_element(),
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
            let rotate_id = SharedString::from(format!("settings-cloud-rotate{suffix}"));
            let reimport_id = SharedString::from(format!("settings-cloud-reimport{suffix}"));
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
            let svc_rotate = svc.clone();

            // Five buttons for an InstaBox runner: they wrap where the pane is narrow.
            let mut actions = h_flex()
                .flex_wrap()
                .gap(px(8.))
                .justify_end()
                .w_full()
                .child(
                PushButton::new(check_id, rules::CHECK, rules::CHECK_TIP)
                    .busy(mine)
                    .disabled(busy && !mine)
                    .render(cx, {
                        let me = me.clone();
                        move |_, _, cx| {
                            let params = json!({ "provider": svc_check.provider, "serviceId": svc_check.id });
                            me.update(cx, |this, cx| this.start_cloud("cloud.check", params, cx))
                                .ok();
                        }
                    }),
            );
            if prov != Provider::Instabox {
                actions = actions.child(
                    PushButton::new(
                        rebuild_id,
                        rules::REBUILD,
                        if prov == Provider::Prime {
                            rules::PRIME_REBUILD_TIP
                        } else {
                            rules::REBUILD_TIP
                        },
                    )
                    .disabled(busy)
                    .render(cx, {
                        let me = me.clone();
                        move |_, _, cx| {
                            // Every provider passes the runner's id, so Rebuild moves only the one pressed.
                            let params = json!({ "provider": svc_rebuild.provider, "serviceId": svc_rebuild.id });
                            me.update(cx, |this, cx| this.start_cloud("cloud.rebuild", params, cx))
                                .ok();
                        }
                    }),
                );
            }
            if prov != Provider::Fly {
                if prov == Provider::Instabox {
                    let params = json!({ "provider": "instabox", "serviceId": svc.id });
                    actions = actions.child(
                        PushButton::new(
                            reimport_id,
                            rules::INSTABOX_REIMPORT,
                            rules::INSTABOX_REIMPORT_TIP,
                        )
                        .disabled(busy)
                        .render(cx, {
                            let me = me.clone();
                            move |_, _, cx| {
                                let params = params.clone();
                                me.update(cx, |this, cx| {
                                    this.start_cloud("cloud.rebuild", params, cx)
                                })
                                .ok();
                            }
                        }),
                    );
                }
                actions = actions.child(
                    PushButton::new(rotate_id, rules::ROTATE_KEY, rules::ROTATE_KEY_TIP)
                        .disabled(busy)
                        .render(cx, {
                            let me = me.clone();
                            move |_, window, cx| {
                                let svc = svc_rotate.clone();
                                me.update(cx, |this, cx| this.open_rotate_dialog(svc, window, cx))
                                    .ok();
                            }
                        }),
                );
            }
            actions = actions
                .child(
                    PushButton::new(edit_id, rules::EDIT, rules::EDIT_TIP)
                        .disabled(busy)
                        .render(cx, {
                            let me = me.clone();
                            move |_, window, cx| {
                                let edit = Some(svc_edit.clone());
                                me.update(cx, |this, cx| this.open_cloud_sheet(edit, window, cx))
                                    .ok();
                            }
                        }),
                )
                .child(
                    PushButton::new(remove_id, rules::REMOVE, rules::REMOVE_TIP)
                        .disabled(busy)
                        .render(cx, {
                            let me = me.clone();
                            move |_, window, cx| {
                                let svc = svc_remove.clone();
                                me.update(cx, |this, cx| this.open_remove_dialog(svc, window, cx))
                                    .ok();
                            }
                        }),
                );

            // The month's cost is per provider account: under its first runner.
            let first_of_provider =
                st.services.iter().position(|s| s.provider == svc.provider) == Some(idx);
            if first_of_provider {
                rows.push(match prov {
                    Provider::Fly => self.cost_row(st, cx),
                    other => self.extra_cost_row(other, st, cx),
                });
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
        if st.prime_enabled || st.instabox_enabled || st.services.len() > 1 {
            blocks.push(self.add_another_row(busy, cx));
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
        let Some(rules::JobOwner::Unlisted(prov)) = owner else {
            return None;
        };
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
            .child(div().font_semibold().child(rules::unlisted_title(job)))
            .child(
                div()
                    .text_color(style::secondary_label(cx))
                    .child("Not a runner yet"),
            );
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
                            me.update(cx, |this, cx| {
                                this.open_cloud_sheet(None, window, cx);
                                // Straight to the provider that didn't finish.
                                if let Some(sheet) =
                                    this.cloud.sheet.as_ref().and_then(WeakEntity::upgrade)
                                {
                                    sheet.update(cx, |s, cx| s.switch_provider(prov, window, cx));
                                }
                            })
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
            "primeCost": st.prime_cost.as_ref().map(|c| format!("{} ({})", rules::cost_amount(c), rules::cost_detail(c))),
            "instaboxCost": st.instabox_cost.as_ref().map(|c| format!("{} ({})", rules::cost_amount(c), rules::cost_detail(c))),
        })
    }
}

/// Remove…'s dialog: what goes, the Fly app's own checkbox (for Fly), Cancel and Remove.
struct RemoveConfirm {
    settings: WeakEntity<SettingsWindow>,
    svc: rules::Service,
    app: Option<String>,
    delete_app: bool,
}

impl Render for RemoveConfirm {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let about = match Provider::parse(&self.svc.provider) {
            Provider::Prime => rules::REMOVE_PRIME_ABOUT,
            Provider::Instabox => rules::REMOVE_INSTABOX_ABOUT,
            Provider::Fly => rules::REMOVE_ABOUT,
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

/// Rotate key… dialog for a Prime or InstaBox runner: tests the new key before swapping it.
struct RotateKey {
    client: Arc<Client>,
    settings: WeakEntity<SettingsWindow>,
    svc: rules::Service,
    token: Entity<InputState>,
    saving: bool,
    error: Option<String>,
}

impl RotateKey {
    fn new(
        client: Arc<Client>,
        settings: WeakEntity<SettingsWindow>,
        svc: rules::Service,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let token = cx.new(|cx| {
            InputState::new(window, cx)
                .masked(true)
                .placeholder(if svc.provider == "instabox" {
                    "Paste new InstaBox API key (ibk_...)"
                } else {
                    "Paste new Prime API key"
                })
        });
        Self {
            client,
            settings,
            svc,
            token,
            saving: false,
            error: None,
        }
    }

    fn save(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.saving {
            return;
        }
        let token = self.token.read(cx).value().trim().to_owned();
        if token.is_empty() {
            self.error = Some("Paste the new API key first.".to_owned());
            cx.notify();
            return;
        }
        self.token.update(cx, |t, cx| t.set_value("", window, cx));
        self.saving = true;
        self.error = None;
        cx.notify();
        let mut params = json!({ "provider": self.svc.provider, "token": token });
        if let Some(acct) = &self.svc.account_key {
            params["accountKey"] = Value::from(acct.clone());
        }
        let client = self.client.clone();
        let settings = self.settings.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, "cloud.rotateKey", params).await;
            this.update(cx, |this, cx| {
                this.saving = false;
                match res {
                    Ok(_) => {
                        settings.update(cx, |s, cx| s.load_cloud(cx)).ok();
                        this.error = None;
                    }
                    Err(e) => this.error = Some(e.message),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }
}

impl Render for RotateKey {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let me = cx.entity().downgrade();
        let mut body = v_flex()
            .gap(px(10.))
            .p(px(4.))
            .text_size(px(13.))
            .child(
                div()
                    .text_size(px(15.))
                    .font_semibold()
                    .child(format!(
                        "Rotate {} API key for {}",
                        Provider::parse(&self.svc.provider).label(),
                        self.svc.name
                    )),
            )
            .child(div().text_color(secondary).child(
                "Threadbear tests the new key before swapping it. Running boxes and your seal key are untouched.",
            ))
            .child(Input::new(&self.token).small().disabled(self.saving));
        if let Some(e) = &self.error {
            body = body.child(div().text_color(style::failed_text(cx)).child(e.clone()));
        }
        let cancel = PushButton::new("cloud-rotate-cancel", "Close", "Close dialog")
            .render(cx, |_, window, cx| window.close_dialog(cx));
        let go = PushButton::new(
            "cloud-rotate-go",
            "Test and rotate",
            "Verify the new key and save it to your backend",
        )
        .busy(self.saving)
        .render(cx, move |_, window, cx| {
            me.update(cx, |this, cx| this.save(window, cx)).ok();
        });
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
    if Provider::parse(&svc.provider).is_experimental() {
        title = title.child(badge("Experimental", StepState::Warn, cx));
    }
    if svc.is_default {
        title = title.child(badge("Default", StepState::Doing, cx));
    }
    if let Some(h) = st.health.get(&svc.id) {
        let (word, state) = h.state.badge();
        title = title.child(div().flex_1()).child(badge(word, state, cx));
    } else if let Some((word, state)) = rules::badge_for(st, idx) {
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

/// Add a cloud runner, or Edit… one: lets the user pick Fly (default), Prime
/// Sandboxes or InstaBox (both experiments), enter credentials and box size,
/// test a Prime or InstaBox key before saving, and watch steps complete.
pub(crate) struct CloudSheet {
    client: Arc<Client>,
    settings: WeakEntity<SettingsWindow>,
    edit: Option<rules::Service>,
    /// The providers Add offers here: Fly, and each experiment that's on.
    offered: Vec<Provider>,
    provider: Provider,
    name: Entity<InputState>,
    pub(crate) token: Entity<InputState>,
    app: Entity<InputState>,
    prime_image: Entity<InputState>,
    prime_budget: Entity<InputState>,
    prime_account: Entity<InputState>,
    /// InstaBox: the snapshot a box boots (id or name), the image to import
    /// as one, and hosts added to the outbound allowlist.
    snapshot: Entity<InputState>,
    source_image: Entity<InputState>,
    egress_hosts: Entity<InputState>,
    /// Index into rules::INSTABOX_EGRESS_CHOICES.
    egress: usize,
    /// Fly and Prime: an index into their sizes. InstaBox: 0 is the
    /// snapshot's own size, then rules::INSTABOX_SIZES from 1.
    size: usize,
    flyctl: bool,
    prime_default: bool,
    prime_cost_confirmed: bool,
    testing: bool,
    test_message: Option<(bool, String)>,
    /// Ready pinned Prime images discovered during Test connection.
    prime_images: Vec<String>,
    started: bool,
    sending: bool,
    status: Option<Status>,
    error: Option<String>,
    poll: Option<Task<()>>,
    /// The terminal command or image path just copied, shown with a checkmark for a moment.
    copied: Option<String>,
    copied_reset: Option<Task<()>>,
}

impl CloudSheet {
    fn new(
        client: Arc<Client>,
        settings: WeakEntity<SettingsWindow>,
        edit: Option<rules::Service>,
        offered: Vec<Provider>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let provider = edit
            .as_ref()
            .map(|s| Provider::parse(&s.provider))
            .unwrap_or(Provider::Fly);
        let name = cx.new(|cx| {
            InputState::new(window, cx).default_value(
                edit.as_ref()
                    .map_or_else(|| provider.default_name().to_owned(), |s| s.name.clone()),
            )
        });
        let token = cx.new(|cx| {
            InputState::new(window, cx)
                .masked(true)
                .placeholder(token_placeholder(provider, edit.is_some()))
        });
        let app_name = edit
            .as_ref()
            .filter(|s| s.provider == "fly")
            .and_then(|s| s.image.strip_prefix("registry.fly.io/"))
            .and_then(|s| s.split([':', '@']).next())
            .map(str::to_owned);
        let app = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder("tb-boxes-you");
            match app_name {
                Some(a) => i.default_value(a),
                None => i,
            }
        });
        let prime_img_default = edit
            .as_ref()
            .filter(|s| s.provider == "prime")
            .map(|s| s.image.clone());
        let prime_image = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder(rules::PRIME_IMAGE_PLACEHOLDER);
            match prime_img_default {
                Some(img) => i.default_value(img),
                None => i,
            }
        });
        let budget_default = edit
            .as_ref()
            .and_then(|s| s.monthly_budget_usd)
            .map(|v| v.to_string());
        let prime_budget = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder("Optional, e.g. 50");
            match budget_default {
                Some(v) => i.default_value(v),
                None => i,
            }
        });
        let acct_default = edit.as_ref().and_then(|s| s.account_key.clone());
        let prime_account = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder("Optional, e.g. team2");
            match acct_default {
                Some(v) => i.default_value(v),
                None => i,
            }
        });
        let snapshot_default = edit
            .as_ref()
            .filter(|s| s.provider == "instabox")
            .map(|s| s.image.clone());
        let snapshot = cx.new(|cx| {
            let i = InputState::new(window, cx).placeholder("threadbear-runner, or sn_...");
            match snapshot_default {
                Some(id) => i.default_value(id),
                None => i,
            }
        });
        let source_image = cx.new(|cx| {
            InputState::new(window, cx).placeholder("Optional: registry/image@sha256:...")
        });
        let egress_hosts = cx.new(|cx| {
            InputState::new(window, cx).placeholder("Optional extra hosts: crates.io, *.crates.io")
        });
        // A new runner gets the allowlist; an edit leaves the backend's setting alone.
        let egress = usize::from(edit.is_none());
        let size = match provider {
            Provider::Fly => edit
                .as_ref()
                .and_then(|s| {
                    rules::SIZES
                        .iter()
                        .position(|&(c, m)| c == s.cpus && m == s.memory_mb)
                })
                .unwrap_or(rules::DEFAULT_SIZE),
            Provider::Prime => edit
                .as_ref()
                .and_then(|s| {
                    rules::PRIME_SIZES
                        .iter()
                        .position(|&(c, m)| c == s.cpus && m == s.memory_mb)
                })
                .unwrap_or(rules::PRIME_DEFAULT_SIZE),
            Provider::Instabox => 0,
        };
        let prime_default = edit.as_ref().is_some_and(|s| s.is_default);
        let prime_cost_confirmed = edit.is_some();
        CloudSheet {
            client,
            settings,
            edit,
            offered,
            provider,
            name,
            token,
            app,
            prime_image,
            prime_budget,
            prime_account,
            snapshot,
            source_image,
            egress_hosts,
            egress,
            size,
            flyctl: false,
            prime_default,
            prime_cost_confirmed,
            testing: false,
            test_message: None,
            prime_images: Vec::new(),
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

    fn switch_provider(&mut self, next: Provider, window: &mut Window, cx: &mut Context<Self>) {
        if self.provider == next || self.edit.is_some() || self.running() {
            return;
        }
        self.provider = next;
        self.error = None;
        self.test_message = None;
        self.prime_images.clear();
        self.flyctl = false;
        self.size = match next {
            Provider::Fly => rules::DEFAULT_SIZE,
            Provider::Prime => rules::PRIME_DEFAULT_SIZE,
            Provider::Instabox => 0,
        };
        let cur_name = self.name.read(cx).value().trim().to_owned();
        if cur_name.is_empty() || Provider::ALL.iter().any(|p| p.default_name() == cur_name) {
            self.name
                .update(cx, |n, cx| n.set_value(next.default_name(), window, cx));
        }
        // A key for one provider is never sent to another.
        self.token.update(cx, |t, cx| {
            t.set_value("", window, cx);
            t.set_placeholder(token_placeholder(next, false), window, cx);
        });
        cx.notify();
    }

    /// Test connection, for Prime or InstaBox: one read with the key, nothing saved.
    fn test_connection(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let prov = self.provider;
        if self.testing || self.running() {
            return;
        }
        let token = self.token.read(cx).value().trim().to_owned();
        if token.is_empty() {
            self.test_message = Some((
                false,
                format!("Paste your {} API key above first.", prov.label()),
            ));
            cx.notify();
            return;
        }
        self.testing = true;
        self.test_message = None;
        self.prime_images.clear();
        cx.notify();
        let client = self.client.clone();
        cx.spawn_in(window, async move |this, cx| {
            let res = call(
                client,
                "cloud.testConnection",
                json!({ "provider": prov.as_str(), "token": token }),
            )
            .await;
            this.update_in(cx, |this, window, cx| {
                this.testing = false;
                match res {
                    Ok(v) => {
                        let ok = v["ok"].as_bool().unwrap_or(false);
                        if ok && prov == Provider::Instabox && !rules::instabox_plan_ok(&v) {
                            // Said here, in red, before Add: setup would only stop at its plan step.
                            this.test_message = Some((false, rules::instabox_plan_line(&v)));
                        } else if ok && prov == Provider::Instabox {
                            // Fill in what setup would pick anyway, so it can be seen and nothing is typed.
                            let fill = rules::instabox_fill(&v);
                            let empty = this.snapshot.read(cx).value().trim().is_empty()
                                && this.source_image.read(cx).value().trim().is_empty();
                            let mut msg = rules::instabox_test_line(&v);
                            if empty {
                                if let Some(id) = fill.snapshot {
                                    this.snapshot
                                        .update(cx, |i, cx| i.set_value(id, window, cx));
                                } else if let Some(img) = fill.import_image {
                                    this.source_image
                                        .update(cx, |i, cx| i.set_value(img, window, cx));
                                }
                                // The snapshot's own size: an imported one starts at no other.
                                this.size = 0;
                                if let Some(note) = fill.note {
                                    msg.push_str(&format!(" · {note}"));
                                }
                            }
                            this.test_message = Some((true, msg));
                        } else if ok {
                            let (msg, images) = rules::prime_test_line(&v);
                            if this.prime_image.read(cx).value().trim().is_empty() {
                                if let Some(first) = images.first() {
                                    this.prime_image
                                        .update(cx, |i, cx| i.set_value(first.clone(), window, cx));
                                }
                            }
                            this.prime_images = images;
                            this.test_message = Some((true, msg));
                        } else {
                            let err = v["error"].as_str().map_or_else(
                                || format!("{} refused the API key.", prov.label()),
                                str::to_owned,
                            );
                            this.test_message = Some((false, err));
                        }
                    }
                    Err(e) => this.test_message = Some((false, e.message)),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn send(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.running() {
            return;
        }
        let token = self.token.read(cx).value().trim().to_owned();
        let params = match self.provider {
            Provider::Fly => {
                let (cpus, mem) = rules::SIZES[self.size.min(rules::SIZES.len() - 1)];
                let mut p = json!({
                    "provider": "fly",
                    "name": self.name.read(cx).value().trim(),
                    "cpus": cpus,
                    "memoryMb": mem,
                    "useFlyctl": self.flyctl,
                });
                let app = self.app.read(cx).value().trim().to_owned();
                if !app.is_empty() {
                    p["app"] = Value::from(app);
                }
                if !token.is_empty() {
                    p["token"] = Value::from(token);
                }
                if let Some(svc) = &self.edit {
                    p["serviceId"] = Value::from(svc.id.clone());
                }
                p
            }
            Provider::Prime => {
                if !self.prime_cost_confirmed {
                    self.error = Some(
                        "Confirm the Prime test-box billing note below before continuing."
                            .to_owned(),
                    );
                    cx.notify();
                    return;
                }
                let (cpus, mem) = rules::PRIME_SIZES[self.size.min(rules::PRIME_SIZES.len() - 1)];
                let mut p = json!({
                    "provider": "prime",
                    "name": self.name.read(cx).value().trim(),
                    "cpus": cpus,
                    "memoryMb": mem,
                    "diskGb": 10,
                    "isDefault": self.prime_default,
                });
                let image = self.prime_image.read(cx).value().trim().to_owned();
                if !image.is_empty() {
                    p["image"] = Value::from(image);
                }
                let budget_raw = self.prime_budget.read(cx).value().trim().to_owned();
                if !budget_raw.is_empty() {
                    match budget_raw.parse::<f64>() {
                        Ok(v) if v > 0.0 => p["monthlyBudgetUsd"] = Value::from(v),
                        _ => {
                            self.error =
                                Some("Monthly budget must be a positive number.".to_owned());
                            cx.notify();
                            return;
                        }
                    }
                }
                let acct = self.prime_account.read(cx).value().trim().to_owned();
                if !acct.is_empty() {
                    p["accountKey"] = Value::from(acct);
                }
                if !token.is_empty() {
                    p["token"] = Value::from(token);
                }
                if let Some(svc) = &self.edit {
                    p["serviceId"] = Value::from(svc.id.clone());
                }
                p
            }
            Provider::Instabox => {
                if !self.prime_cost_confirmed {
                    self.error = Some(
                        "Tick the note about the test box below before continuing.".to_owned(),
                    );
                    cx.notify();
                    return;
                }
                let mut p = json!({
                    "provider": "instabox",
                    "name": self.name.read(cx).value().trim(),
                    "isDefault": self.prime_default,
                });
                // No size sent: the runner takes the snapshot's own.
                if let Some(&(cpus, mem)) = self
                    .size
                    .checked_sub(1)
                    .and_then(|i| rules::INSTABOX_SIZES.get(i))
                {
                    p["cpus"] = Value::from(cpus);
                    p["memoryMb"] = Value::from(mem);
                }
                let snapshot = self.snapshot.read(cx).value().trim().to_owned();
                if !snapshot.is_empty() {
                    p["image"] = Value::from(snapshot);
                }
                let source = self.source_image.read(cx).value().trim().to_owned();
                if !source.is_empty() {
                    p["sourceImage"] = Value::from(source);
                }
                let hosts = self.egress_hosts.read(cx).value().to_string();
                if let Some(egress) = rules::instabox_egress_param(self.egress, &hosts) {
                    p["egress"] = Value::from(egress);
                }
                let budget_raw = self.prime_budget.read(cx).value().trim().to_owned();
                if !budget_raw.is_empty() {
                    match budget_raw.parse::<f64>() {
                        Ok(v) if v > 0.0 => p["monthlyBudgetUsd"] = Value::from(v),
                        _ => {
                            self.error =
                                Some("Monthly budget must be a positive number.".to_owned());
                            cx.notify();
                            return;
                        }
                    }
                }
                let acct = self.prime_account.read(cx).value().trim().to_owned();
                if !acct.is_empty() {
                    p["accountKey"] = Value::from(acct);
                }
                if !token.is_empty() {
                    p["token"] = Value::from(token);
                }
                if let Some(svc) = &self.edit {
                    p["serviceId"] = Value::from(svc.id.clone());
                }
                p
            }
        };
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
    /// The provider cards, and whether to show them: locked when editing an existing runner.
    fn provider_picker(&self, running: bool, cx: &mut Context<Self>) -> (Div, bool) {
        let secondary = style::secondary_label(cx);
        let me = cx.entity().downgrade();
        let mut provider_picker = h_flex().items_stretch().gap(px(8.));
        let editing = self.edit.as_ref().map(|s| Provider::parse(&s.provider));
        let cards: Vec<Provider> = Provider::ALL
            .into_iter()
            .filter(|p| self.offered.contains(p) || editing == Some(*p))
            .collect();
        let show_provider_picker =
            cards.len() > 1 || editing.is_some_and(Provider::is_experimental);
        for prov in cards {
            let picked = self.provider == prov;
            let me = me.clone();
            let locked = self.edit.is_some() || running;
            let card = v_flex()
                .id(SharedString::from(format!(
                    "cloud-provider-{}",
                    prov.as_str()
                )))
                .flex_1()
                // Three cards share the row: each shrinks and its line wraps.
                .min_w_0()
                .gap(px(2.))
                .p(px(8.))
                .rounded(px(8.))
                .border_1()
                .border_color(if picked {
                    style::accent(cx)
                } else {
                    style::hairline(cx)
                })
                .when(picked, |d| d.bg(style::primary_opacity(cx, 0.04)))
                .when(!locked, |d| {
                    d.cursor_pointer().on_click(move |_, window, cx| {
                        me.update(cx, |this, cx| this.switch_provider(prov, window, cx))
                            .ok();
                    })
                })
                .child(
                    h_flex()
                        .gap(px(6.))
                        .items_center()
                        .child(div().font_semibold().child(prov.label()))
                        .when(prov.is_experimental(), |d| {
                            d.child(badge("Experimental", StepState::Warn, cx))
                        }),
                )
                .child(
                    div()
                        .text_size(px(11.))
                        .text_color(secondary)
                        .child(prov.summary()),
                )
                // Prices change: say when this one was read, and link the source.
                // Wraps: in a narrow card the link ran over the next card's text.
                .child(
                    h_flex()
                        .flex_wrap()
                        .gap(px(4.))
                        .text_size(px(11.))
                        .text_color(secondary)
                        .child(prov.price_note())
                        .child("·")
                        .child(
                            crate::highlights::tipped(
                                div()
                                    .id(SharedString::from(format!(
                                        "cloud-pricing-{}",
                                        prov.as_str()
                                    )))
                                    .text_color(style::accent(cx))
                                    .cursor_pointer()
                                    .child(rules::PRICING_LINK),
                                format!("Open {}'s price list in your browser", prov.label()),
                            )
                            .on_click(move |_, _, cx| {
                                // The card's own click picks the provider; this only opens the page.
                                cx.stop_propagation();
                                crate::files::open_web(prov.pricing_url(), cx);
                            }),
                        ),
                );
            provider_picker = provider_picker.child(card);
        }
        (provider_picker, show_provider_picker)
    }

    /// The size chips: Fly and Prime with a month's estimate, InstaBox with its hourly price.
    fn size_chips(&self, running: bool, cx: &mut Context<Self>) -> Div {
        let me = cx.entity().downgrade();
        let size_list: &[(u32, u32)] = match self.provider {
            Provider::Fly => &rules::SIZES,
            Provider::Prime => &rules::PRIME_SIZES,
            Provider::Instabox => &[],
        };
        let mut sizes = h_flex().gap(px(6.)).flex_wrap();
        // InstaBox: the snapshot's own size first, then each size with its hourly price.
        if self.provider == Provider::Instabox {
            let words = std::iter::once("Same as the snapshot".to_owned()).chain(
                rules::INSTABOX_SIZES.iter().map(|&(c, m)| {
                    format!(
                        "{c} vCPU, {} ({})",
                        rules::memory_label(m),
                        rules::instabox_hourly_label(c, m)
                    )
                }),
            );
            for (i, text) in words.enumerate() {
                let me = me.clone();
                sizes = sizes.child(crate::highlights::tipped(
                    choice_chip(
                        format!("cloud-size-{i}"),
                        text,
                        i == self.size,
                        !running,
                        cx,
                        move |cx| {
                            me.update(cx, |this, cx| {
                                this.size = i;
                                cx.notify();
                            })
                            .ok();
                        },
                    ),
                    rules::INSTABOX_SIZE_TIP,
                ));
            }
        }
        for (i, (cpus, mb)) in size_list.iter().enumerate() {
            let me = me.clone();
            let picked = i == self.size;
            let est = rules::estimated_monthly_label(self.provider, *cpus, *mb);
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
                if self.provider == Provider::Prime {
                    "The box each thread gets. Prime pauses any memory size; estimate assumes 2 active hrs/day"
                } else {
                    "The box each thread gets. Fly can pause one of 2 GB or less"
                },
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

    fn instabox_fields(&self, mut body: Div, running: bool, cx: &mut Context<Self>) -> Div {
        let secondary = style::secondary_label(cx);
        let label = |text: &'static str| div().text_size(px(12.)).text_color(secondary).child(text);
        let me = cx.entity().downgrade();
        let sizes = self.size_chips(running, cx);
        let test_btn = PushButton::new(
            "cloud-instabox-test",
            rules::PRIME_TEST,
            rules::PRIME_TEST_TIP,
        )
        .small()
        .busy(self.testing)
        .disabled(running)
        .render(cx, {
            let me = me.clone();
            move |_, window, cx| {
                me.update(cx, |this, cx| this.test_connection(window, cx))
                    .ok();
            }
        });
        let tipped_label = |id: &'static str, text: &'static str, tip: &'static str| {
            crate::highlights::tipped_as(
                div()
                    .id(id)
                    .text_size(px(12.))
                    .text_color(secondary)
                    .child(text),
                tip,
                gpui_kit::Role::GenericContainer,
            )
        };
        let mut network = h_flex().gap(px(6.)).flex_wrap();
        for (i, word) in rules::INSTABOX_EGRESS_CHOICES.iter().enumerate() {
            // "Leave as it is" is for an edit: a new runner has nothing to leave.
            if i == 0 && self.edit.is_none() {
                continue;
            }
            let me = me.clone();
            network = network.child(crate::highlights::tipped(
                choice_chip(
                    format!("cloud-egress-{i}"),
                    (*word).to_owned(),
                    i == self.egress,
                    !running,
                    cx,
                    move |cx| {
                        me.update(cx, |this, cx| {
                            this.egress = i;
                            cx.notify();
                        })
                        .ok();
                    },
                ),
                rules::INSTABOX_EGRESS_TIP,
            ));
        }
        body = body
            .when(!self.started, |d| d.child(self.instabox_guide(cx)))
            .child(label("Name"))
            .child(Input::new(&self.name).small().disabled(running))
            .child(
                h_flex()
                    .gap(px(8.))
                    .items_center()
                    .child(label("InstaBox API key"))
                    .child(div().flex_1())
                    .child(test_btn),
            )
            .child(Input::new(&self.token).small().disabled(running))
            .when_some(self.test_message.clone(), |d, (ok, msg)| {
                d.child(
                    div()
                        .text_size(px(12.))
                        .text_color(if ok {
                            style::added_text(cx)
                        } else {
                            style::failed_text(cx)
                        })
                        .child(msg),
                )
            })
            .child(
                h_flex()
                    .gap(px(8.))
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(tipped_label(
                                "cloud-instabox-snapshot-label",
                                "Snapshot",
                                rules::INSTABOX_SNAPSHOT_TIP,
                            ))
                            .child(Input::new(&self.snapshot).small().disabled(running)),
                    )
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(tipped_label(
                                "cloud-instabox-source-label",
                                "Image to import",
                                rules::INSTABOX_SOURCE_TIP,
                            ))
                            .child(Input::new(&self.source_image).small().disabled(running)),
                    ),
            )
            .child(label("Machine size"))
            .child(sizes)
            .child(tipped_label(
                "cloud-instabox-egress-label",
                "Outbound network",
                rules::INSTABOX_EGRESS_TIP,
            ))
            .child(network)
            .when(self.egress == 1, |d| {
                d.child(Input::new(&self.egress_hosts).small().disabled(running))
            })
            .child(
                h_flex()
                    .gap(px(8.))
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(label("Monthly budget ($ USD)"))
                            .child(Input::new(&self.prime_budget).small().disabled(running)),
                    )
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(label("Account key (multi-account)"))
                            .child(Input::new(&self.prime_account).small().disabled(running)),
                    ),
            )
            .child(
                Checkbox::new("cloud-instabox-default")
                    .label("Make this the default cloud runner")
                    .checked(self.prime_default)
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.prime_default = *on;
                        cx.notify();
                    })),
            )
            .child(
                Checkbox::new("cloud-instabox-cost-confirm")
                    .label(rules::INSTABOX_COST_CONFIRM)
                    .checked(self.prime_cost_confirmed)
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.prime_cost_confirmed = *on;
                        cx.notify();
                    })),
            );
        body
    }

    fn prime_fields(&self, mut body: Div, running: bool, cx: &mut Context<Self>) -> Div {
        let secondary = style::secondary_label(cx);
        let label = |text: &'static str| div().text_size(px(12.)).text_color(secondary).child(text);
        let tipped_label = |id: &'static str, text: &'static str, tip: &'static str| {
            crate::highlights::tipped_as(
                div()
                    .id(id)
                    .text_size(px(12.))
                    .text_color(secondary)
                    .child(text),
                tip,
                gpui_kit::Role::GenericContainer,
            )
        };
        let me = cx.entity().downgrade();
        let sizes = self.size_chips(running, cx);
        let test_btn =
            PushButton::new("cloud-prime-test", rules::PRIME_TEST, rules::PRIME_TEST_TIP)
                .small()
                .busy(self.testing)
                .disabled(running)
                .render(cx, {
                    let me = me.clone();
                    move |_, window, cx| {
                        me.update(cx, |this, cx| this.test_connection(window, cx))
                            .ok();
                    }
                });
        let current_img = self.prime_image.read(cx).value().trim().to_owned();
        let mut img_picks = h_flex().gap(px(6.)).flex_wrap();
        if !self.prime_images.is_empty() {
            let mono = gpui_kit::component::ActiveTheme::theme(&**cx)
                .mono_font_family
                .clone();
            let (hover, fg) = (
                style::primary_opacity(cx, 0.08),
                gpui_kit::component::ActiveTheme::theme(&**cx).foreground,
            );
            for (i, img) in self.prime_images.iter().take(4).enumerate() {
                let picked = current_img == *img;
                let fill_img = img.clone();
                let copy_img = img.clone();
                let copied = self.copied.as_deref() == Some(img.as_str());
                let me_pick = me.clone();
                let chip = h_flex()
                    .gap(px(4.))
                    .items_center()
                    .px(px(7.))
                    .py(px(3.))
                    .rounded(px(6.))
                    .border_1()
                    .border_color(if picked {
                        style::accent(cx)
                    } else {
                        style::hairline(cx)
                    })
                    .child(
                        div()
                            .id(SharedString::from(format!("cloud-prime-img-pick-{i}")))
                            .font_family(mono.clone())
                            .text_size(px(11.))
                            .when(!running, |d| {
                                d.cursor_pointer().on_click(move |_, window, cx| {
                                    let val = fill_img.clone();
                                    me_pick
                                        .update(cx, |this, cx| {
                                            this.prime_image.update(cx, |inp, cx| {
                                                inp.set_value(val, window, cx)
                                            });
                                            cx.notify();
                                        })
                                        .ok();
                                })
                            })
                            .child(img.clone()),
                    )
                    .child(
                        crate::highlights::tipped(
                            div()
                                .id(SharedString::from(format!("cloud-prime-img-copy-{i}")))
                                .flex_none()
                                .size(px(18.))
                                .rounded(px(4.))
                                .flex()
                                .items_center()
                                .justify_center()
                                .cursor_pointer()
                                .text_color(secondary)
                                .hover(move |s| s.bg(hover).text_color(fg)),
                            if copied {
                                rules::COPIED_COMMAND_TIP
                            } else {
                                "Copy image path"
                            },
                        )
                        .on_click(cx.listener(move |this, _: &ClickEvent, _, cx| {
                            this.copy_text(copy_img.clone(), cx);
                        }))
                        .child(
                            icons::symbol(if copied { "checkmark" } else { "doc.on.doc" })
                                .with_size(px(11.)),
                        ),
                    );
                img_picks = img_picks.child(chip);
            }
        }
        body = body
            .when(!self.started, |d| d.child(self.prime_guide(cx)))
            .child(label("Name"))
            .child(Input::new(&self.name).small().disabled(running))
            .child(
                h_flex()
                    .gap(px(8.))
                    .items_center()
                    .child(label("Prime API key"))
                    .child(div().flex_1())
                    .child(test_btn),
            )
            .child(Input::new(&self.token).small().disabled(running))
            .when_some(self.test_message.clone(), |d, (ok, msg)| {
                d.child(
                    div()
                        .text_size(px(12.))
                        .text_color(if ok {
                            style::added_text(cx)
                        } else {
                            style::failed_text(cx)
                        })
                        .child(msg),
                )
            })
            .child(tipped_label(
                "cloud-prime-image-label",
                "Box image (optional)",
                rules::PRIME_IMAGE_TIP,
            ))
            .child(Input::new(&self.prime_image).small().disabled(running))
            .when(!self.prime_images.is_empty(), |d| d.child(img_picks))
            .when(
                self.prime_images.is_empty() && current_img.is_empty(),
                |d| {
                    d.child(
                        div()
                            .text_size(px(11.))
                            .text_color(secondary)
                            .child(rules::PRIME_IMAGE_HELPER),
                    )
                },
            )
            .child(label("Box size"))
            .child(sizes)
            .child(
                h_flex()
                    .gap(px(8.))
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(label("Monthly budget ($ USD)"))
                            .child(Input::new(&self.prime_budget).small().disabled(running)),
                    )
                    .child(
                        v_flex()
                            .flex_1()
                            .gap(px(4.))
                            .child(label("Account key (multi-account)"))
                            .child(Input::new(&self.prime_account).small().disabled(running)),
                    ),
            )
            .child(
                Checkbox::new("cloud-prime-default")
                    .label("Make this the default cloud runner")
                    .checked(self.prime_default)
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.prime_default = *on;
                        cx.notify();
                    })),
            )
            .child(
                Checkbox::new("cloud-prime-cost-confirm")
                    .label(rules::PRIME_COST_CONFIRM)
                    .checked(self.prime_cost_confirmed)
                    .on_click(cx.listener(|this, on: &bool, _, cx| {
                        this.prime_cost_confirmed = *on;
                        cx.notify();
                    })),
            );
        body
    }
}

impl Render for CloudSheet {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let running = self.running();
        let me = cx.entity().downgrade();
        let (provider_picker, show_provider_picker) = self.provider_picker(running, cx);
        let label = |text: &'static str| div().text_size(px(12.)).text_color(secondary).child(text);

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
            .child(div().text_color(secondary).child(match self.provider {
                Provider::Prime => rules::PRIME_SHEET_ABOUT,
                Provider::Instabox => rules::INSTABOX_SHEET_ABOUT,
                Provider::Fly => rules::SHEET_ABOUT,
            }))
            .when(show_provider_picker, |d| {
                d.child(label("Provider")).child(provider_picker)
            });

        body = match self.provider {
            Provider::Fly => self.fly_fields(body, running, cx),
            Provider::Instabox => self.instabox_fields(body, running, cx),
            Provider::Prime => self.prime_fields(body, running, cx),
        };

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

/// What the token field says before anything is typed.
fn token_placeholder(provider: Provider, editing: bool) -> &'static str {
    match (editing, provider) {
        (true, Provider::Fly) => "Leave empty to keep the saved token",
        (true, _) => "Leave empty to keep the saved key",
        (false, Provider::Prime) => "Paste Prime API key",
        (false, Provider::Instabox) => "Paste InstaBox API key (ibk_...)",
        (false, Provider::Fly) => "FlyV1 fm2_…",
    }
}

/// One of a row of choices: outlined, with the picked one in the accent colour.
fn choice_chip(
    id: String,
    text: String,
    picked: bool,
    enabled: bool,
    cx: &App,
    pick: impl Fn(&mut App) + 'static,
) -> Stateful<Div> {
    div()
        .id(SharedString::from(id))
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
        .when(picked, |d| d.bg(style::primary_opacity(cx, 0.04)))
        .when(enabled, |d| {
            d.cursor_pointer().on_click(move |_, _, cx| pick(cx))
        })
        .child(text)
}

impl CloudSheet {
    /// How to connect InstaBox, in order, with the pages it names one press away.
    fn instabox_guide(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let mut box_el = v_flex()
            .gap(px(4.))
            .p(px(8.))
            .rounded(px(8.))
            .bg(style::primary_opacity(cx, 0.04))
            .text_size(px(12.))
            .child(div().font_semibold().child(rules::INSTABOX_GUIDE_TITLE));
        for line in rules::INSTABOX_GUIDE_STEPS {
            box_el = box_el.child(div().text_color(secondary).child(line));
        }
        for (cmd, what) in rules::INSTABOX_COMMANDS {
            box_el = box_el.child(self.command_row(cmd, what, cx));
        }
        let keys = PushButton::new(
            "cloud-instabox-open-keys",
            "Open InstaBox API keys",
            "Open dashboard.instabox.sh/api-keys in your browser",
        )
        .small()
        .render(cx, |_, _, cx| {
            crate::files::open_web(rules::INSTABOX_KEYS_URL, cx);
        });
        let plans = PushButton::new(
            "cloud-instabox-open-pricing",
            "See plans",
            "Open instabox.sh/pricing in your browser",
        )
        .small()
        .render(cx, |_, _, cx| {
            crate::files::open_web(rules::INSTABOX_PRICING_URL, cx);
        });
        let snapshots = PushButton::new(
            "cloud-instabox-open-snapshots",
            "About snapshots",
            "Open InstaBox's page on snapshots and importing an image",
        )
        .small()
        .render(cx, |_, _, cx| {
            crate::files::open_web(rules::INSTABOX_SNAPSHOT_DOCS_URL, cx);
        });
        box_el.child(
            h_flex()
                .mt(px(4.))
                .gap(px(8.))
                .flex_wrap()
                .child(keys)
                .child(plans)
                .child(snapshots),
        )
    }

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

    /// Plain-language Prime API key setup guide with direct dashboard links and copyable commands.
    fn prime_guide(&self, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_label(cx);
        let mut box_el = v_flex()
            .gap(px(4.))
            .p(px(8.))
            .rounded(px(8.))
            .bg(style::primary_opacity(cx, 0.04))
            .text_size(px(12.))
            .child(div().font_semibold().child(rules::PRIME_GUIDE_TITLE));
        for line in rules::PRIME_GUIDE_STEPS {
            box_el = box_el.child(div().text_color(secondary).child(line));
        }
        for (cmd, what) in rules::PRIME_COMMANDS {
            box_el = box_el.child(self.command_row(cmd, what, cx));
        }
        let billing = PushButton::new(
            "cloud-prime-open-billing",
            "Open Prime Billing",
            "Open app.primeintellect.ai/dashboard/billing in your browser",
        )
        .small()
        .render(cx, |_, _, cx| {
            crate::files::open_web(rules::PRIME_BILLING_URL, cx);
        });
        let tokens = PushButton::new(
            "cloud-prime-open-tokens",
            "Open Prime API Keys",
            "Open app.primeintellect.ai/dashboard/tokens in your browser",
        )
        .small()
        .render(cx, |_, _, cx| {
            crate::files::open_web(rules::PRIME_TOKENS_URL, cx);
        });
        box_el.child(h_flex().mt(px(4.)).gap(px(8.)).child(billing).child(tokens))
    }
}

/// The automation's `{"cmd":"settings", "cloudSetup": {"token": "…", "app"?: "…", "provider"?: "instabox"}}`:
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
        // `"provider": "instabox"` picks that card first, and ticks its test box note.
        if let Some(name) = setup["provider"].as_str() {
            s.switch_provider(Provider::parse(name), window, cx);
            s.prime_cost_confirmed = true;
        }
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
