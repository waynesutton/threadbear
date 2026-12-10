// Outside agents (Grok Bot, Notion) section inside the Connectors panel.
// Kept separate from `connectors_panel.rs` so upstream merges stay clean.
use crate::activity_panels::{icon_button, push_button, small_heading, text_line};
use crate::app::Threadbear;
use crate::highlights::tipped_as;
use crate::style::px;
use crate::{call, now_ms, shell, style};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::{h_flex, v_flex, Sizable as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::json;
use std::collections::HashSet;
use threadbear_core::outside_agents::{self as rules, AgentConnected, AgentsList, OutsideAgentApp};

#[derive(Default)]
pub(crate) struct OutsideAgentsState {
    pub(crate) agents: Option<AgentsList>,
    busy: HashSet<String>,
    made: Option<AgentConnected>,
    picked: OutsideAgentApp,
    write: bool,
    read_all: bool,
    agent_form: bool,
    // Closing and reopening during an RPC must not resurrect a one-time key.
    epoch: u64,
    list_request: u64,
}

impl Threadbear {
    pub(crate) fn close_outside_agent_forms(&mut self) {
        let state = &mut self.connectors_panel.outside_agents;
        state.made = None;
        state.agent_form = false;
        state.epoch += 1;
    }

    pub(crate) fn load_outside_agents(&mut self, cx: &mut Context<Self>) {
        self.connectors_panel.outside_agents.list_request += 1;
        let request = self.connectors_panel.outside_agents.list_request;
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let result = call(client, "agents.list", json!({})).await;
            this.update(cx, |this, cx| {
                if this.connectors_panel.outside_agents.list_request != request {
                    return;
                }
                match result {
                    Ok(v) => {
                        this.connectors_panel.outside_agents.agents = Some(AgentsList::decode(&v));
                    }
                    Err(e) if e.code == -32601 => {
                        this.connectors_panel.outside_agents.agents = None;
                    }
                    // This refresh also runs at hello: keep the last list and
                    // log a transient outage without interrupting other work.
                    Err(e) => threadbear_client::log::write(
                        "rpc",
                        &format!("agents.list failed: {}", e.message),
                    ),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn make_agent_key(&mut self, cx: &mut Context<Self>) {
        let s = &mut self.connectors_panel.outside_agents;
        if !s.picked.can_connect() || !s.busy.insert("make-key".into()) {
            return;
        }
        // An older list response must not erase the key that is being made.
        s.list_request += 1;
        let epoch = s.epoch;
        let params = json!({
            "name": s.picked.name(),
            "scope": if s.write { "write" } else { "read" },
            "readAll": s.read_all,
        });
        let client = self.client.clone();
        cx.notify();
        cx.spawn(async move |this, cx| {
            let result = call(client, "agents.connect", params).await;
            this.update(cx, |this, cx| {
                this.connectors_panel.outside_agents.busy.remove("make-key");
                match result {
                    Ok(v) => {
                        if let Some(made) = AgentConnected::decode(&v) {
                            let shown = this.activity_panel_showing(shell::CONNECTORS, cx);
                            let s = &mut this.connectors_panel.outside_agents;
                            if let Some(agents) = &mut s.agents {
                                agents.keys.push(made.key.clone());
                            }
                            if s.epoch == epoch && shown {
                                s.made = Some(made);
                                s.agent_form = false;
                            }
                            this.load_outside_agents(cx);
                        } else {
                            this.show_error(
                                "The runner didn't return a complete agent key.".into(),
                                cx,
                            );
                        }
                    }
                    Err(e) => this.show_error(e.message, cx),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn revoke_agent_key(&mut self, id: Option<String>, cx: &mut Context<Self>) {
        let busy = format!("revoke:{}", id.as_deref().unwrap_or("all"));
        if !self
            .connectors_panel
            .outside_agents
            .busy
            .insert(busy.clone())
        {
            return;
        }
        self.connectors_panel.outside_agents.list_request += 1;
        let client = self.client.clone();
        cx.notify();
        cx.spawn(async move |this, cx| {
            let result = call(
                client,
                "agents.revoke",
                id.as_ref()
                    .map_or_else(|| json!({}), |id| json!({"id": id})),
            )
            .await;
            this.update(cx, |this, cx| {
                let s = &mut this.connectors_panel.outside_agents;
                s.busy.remove(&busy);
                match result {
                    Ok(v) => {
                        s.agents = Some(AgentsList::decode(&v));
                        if s.made
                            .as_ref()
                            .is_some_and(|m| id.as_ref().is_none_or(|id| id == &m.key.id))
                        {
                            s.made = None;
                        }
                        this.load_outside_agents(cx);
                    }
                    Err(e) => this.show_error(e.message, cx),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    pub(crate) fn render_outside_agents(
        &mut self,
        _window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let agents = self
            .connectors_panel
            .outside_agents
            .agents
            .clone()
            .unwrap_or_default();
        let mut rows = vec![small_heading("Agents that use Threadbear", cx).into_any_element()];
        if let Some(reason) = &agents.reason {
            rows.push(text_line(reason.clone(), 12., style::secondary_text(cx)).into_any_element());
        }
        for key in &agents.keys {
            let id = key.id.clone();
            let words = v_flex()
                .flex_1()
                .min_w_0()
                .gap(px(2.))
                .child(text_line(key.name.clone(), 12., style::label_text(cx)))
                .child(text_line(
                    rules::scope_line(key),
                    11.,
                    style::secondary_text(cx),
                ))
                .child(text_line(
                    rules::last_used(key, now_ms()),
                    11.,
                    style::tertiary_label(cx),
                ));
            rows.push(
                h_flex()
                    .gap(px(8.))
                    .items_start()
                    .child(words)
                    .child(push_button(
                        SharedString::from(format!("agent-revoke-{id}")),
                        "Revoke",
                        "End this key: its next call is refused",
                        true,
                        self.connectors_panel
                            .outside_agents
                            .busy
                            .contains(&format!("revoke:{id}")),
                        cx,
                        move |t, _, cx| t.revoke_agent_key(Some(id.clone()), cx),
                    ))
                    .into_any_element(),
            );
        }
        if self.connectors_panel.outside_agents.made.is_some() {
            rows.push(self.render_new_agent_key(cx));
        } else if agents.reason.is_none() {
            if self.connectors_panel.outside_agents.agent_form {
                rows.push(self.render_connect_agent(cx));
            } else {
                rows.push(
                    push_button(
                        "agent-connect",
                        "Connect an agent",
                        "Let Grok Bot, Notion or another agent list, read and start threads here through your backend",
                        true,
                        false,
                        cx,
                        |t, _, cx| {
                            t.connectors_panel.outside_agents.agent_form = true;
                            cx.notify();
                        },
                    )
                    .into_any_element(),
                );
            }
        }
        if agents.keys.len() > 1 {
            rows.push(push_button(
                "agent-revoke-all",
                "Revoke all",
                "End every agent's key now",
                true,
                self.connectors_panel
                    .outside_agents
                    .busy
                    .contains("revoke:all"),
                cx,
                |t, _, cx| t.revoke_agent_key(None, cx),
            ));
        }
        v_flex()
            .gap(px(10.))
            .border_t_1()
            .border_color(style::hairline(cx))
            .pt(px(12.))
            .children(rows)
            .into_any_element()
    }

    fn render_connect_agent(&mut self, cx: &mut Context<Self>) -> AnyElement {
        let picked = self.connectors_panel.outside_agents.picked;
        let mut rows = vec![];
        let mut choices = h_flex().gap(px(6.));
        for agent in OutsideAgentApp::ALL {
            choices = choices.child(
                div()
                    .when(agent == picked, |d| {
                        d.border_b_2().border_color(style::accent(cx))
                    })
                    .child(push_button(
                        SharedString::from(format!("agent-pick-{}", agent.name())),
                        agent.name(),
                        format!("Connect {} to Threadbear", agent.name()),
                        true,
                        false,
                        cx,
                        move |t, _, cx| {
                            t.connectors_panel.outside_agents.picked = agent;
                            cx.notify();
                        },
                    )),
            );
        }
        rows.push(choices.into_any_element());
        rows.push(text_line(picked.needs(), 11., style::secondary_text(cx)).into_any_element());
        rows.push(push_button(
            "agent-guide",
            format!("{}'s guide", picked.name()),
            format!("Open {}'s own page on adding an MCP server", picked.name()),
            true,
            false,
            cx,
            move |_, _, cx| {
                crate::open_gate::open_web(picked.guide(), cx);
            },
        ));
        if picked.can_connect() {
            for (write, label, tip) in [
                (
                    true,
                    "Can start Ask threads and message them",
                    "Threads it starts always ask you before any tool runs",
                ),
                (
                    false,
                    "Can read all my threads and published Prints",
                    "Without this it reads only threads it started and no Prints. Only published Prints are shared; archived threads are never shown.",
                ),
            ] {
                let checked = if write {
                    self.connectors_panel.outside_agents.write
                } else {
                    self.connectors_panel.outside_agents.read_all
                };
                let app = cx.entity().downgrade();
                let toggle = Checkbox::new(if write {
                    "agent-write"
                } else {
                    "agent-read-all"
                })
                .checked(checked)
                .label(label)
                .small()
                .on_click(move |on: &bool, _, cx| {
                    app.update(cx, |t, cx| {
                        if write {
                            t.connectors_panel.outside_agents.write = *on;
                        } else {
                            t.connectors_panel.outside_agents.read_all = *on;
                        }
                        cx.notify();
                    })
                    .ok();
                });
                rows.push(
                    tipped_as(
                        div().id(if write {
                            "agent-write-holder"
                        } else {
                            "agent-read-holder"
                        }),
                        tip,
                        Role::GenericContainer,
                    )
                    .child(toggle)
                    .into_any_element(),
                );
            }
        }
        let mut buttons = h_flex().gap(px(6.));
        if picked.can_connect() {
            buttons = buttons.child(push_button(
                "agent-make",
                "Make key",
                format!("Make a key for {}, shown once", picked.name()),
                true,
                self.connectors_panel
                    .outside_agents
                    .busy
                    .contains("make-key"),
                cx,
                |t, _, cx| t.make_agent_key(cx),
            ));
        }
        buttons = buttons.child(push_button(
            "agent-cancel",
            if picked.can_connect() {
                "Cancel"
            } else {
                "Close"
            },
            "Put the agent form away",
            true,
            false,
            cx,
            |t, _, cx| {
                t.connectors_panel.outside_agents.agent_form = false;
                cx.notify();
            },
        ));
        rows.push(buttons.into_any_element());
        v_flex().gap(px(8.)).children(rows).into_any_element()
    }

    #[expect(
        clippy::unwrap_used,
        reason = "only drawn while what it unwraps is set, just above or by its caller"
    )]
    fn render_new_agent_key(&mut self, cx: &mut Context<Self>) -> AnyElement {
        let made = self.connectors_panel.outside_agents.made.as_ref().unwrap();
        let agent = OutsideAgentApp::for_key(&made.key.name);
        let fields = agent.form(&made.url, &made.secret);
        let mut rows = vec![
            text_line(
                "Copy these now. The key can't be copied again once this panel closes.",
                12.,
                style::label_text(cx),
            )
            .into_any_element(),
            text_line(agent.intro(), 11., style::secondary_text(cx)).into_any_element(),
        ];
        for field in fields {
            let mut row = h_flex()
                .gap(px(6.))
                .items_center()
                .child(
                    text_line(field.label, 11., style::secondary_text(cx))
                        .w(px(84.))
                        .flex_none(),
                )
                .child(
                    tipped_as(
                        div()
                            .id(SharedString::from(format!("agent-field-{}", field.label)))
                            .flex_1()
                            .min_w_0()
                            .text_size(px(11.))
                            .truncate(),
                        field.tip,
                        Role::GenericContainer,
                    )
                    .child(field.shown),
                );
            if field.copies {
                // Read the secret only when pressed. Cached click handlers must not
                // retain it after Done/close; a stale handler becomes a no-op.
                let label = field.label;
                row = row.child(icon_button(
                    SharedString::from(format!("agent-copy-{label}")),
                    "doc.on.doc",
                    field.tip,
                    false,
                    cx,
                    move |t, _, cx| {
                        if let Some(made) = t.connectors_panel.outside_agents.made.as_ref() {
                            if let Some(f) = OutsideAgentApp::for_key(&made.key.name)
                                .form(&made.url, &made.secret)
                                .into_iter()
                                .find(|f| f.label == label)
                            {
                                cx.write_to_clipboard(ClipboardItem::new_string(f.value));
                            }
                        }
                    },
                ));
            }
            rows.push(row.into_any_element());
        }
        rows.push(text_line(agent.outro(), 11., style::secondary_text(cx)).into_any_element());
        rows.push(push_button(
            "agent-key-done",
            "Done",
            "Put the key away",
            true,
            false,
            cx,
            |t, _, cx| {
                t.connectors_panel.outside_agents.made = None;
                cx.notify();
            },
        ));
        v_flex()
            .gap(px(8.))
            .p(px(10.))
            .rounded(px(6.))
            .bg(style::secondary_text(cx).opacity(0.08))
            .children(rows)
            .into_any_element()
    }

    pub(crate) fn outside_agent_lines(&self) -> Vec<String> {
        let mut lines = vec![];
        let state = &self.connectors_panel.outside_agents;
        if rules::show_agents(state.agents.as_ref()) {
            lines.push("Agents that use Threadbear".into());
            if let Some(a) = &state.agents {
                lines.extend(a.reason.clone());
                for k in &a.keys {
                    lines.push(format!("{}: {}", k.name, rules::scope_line(k)));
                    lines.push(rules::last_used(k, now_ms()));
                }
                if state.made.is_none() && a.reason.is_none() {
                    if state.agent_form {
                        lines.push(state.picked.needs().into());
                        if state.picked.can_connect() {
                            lines.push("Make key".into());
                        }
                    } else {
                        lines.push("Connect an agent".into());
                    }
                }
            }
            if let Some(made) = &state.made {
                lines.extend(
                    OutsideAgentApp::for_key(&made.key.name)
                        .form(&made.url, &made.secret)
                        .into_iter()
                        .map(|f| {
                            format!(
                                "{}: {}{}",
                                f.label,
                                f.shown,
                                if f.copies { " [Copy]" } else { "" }
                            )
                        }),
                );
            }
        }
        lines
    }
}

/// Scripts scroll a long form to its control before clicking, as a person does.
#[cfg(feature = "automation")]
pub(crate) fn scroll_into_view(app: &Entity<Threadbear>, bounds: Bounds<Pixels>, cx: &App) -> bool {
    let scroll = &app.read(cx).connectors_panel.scroll;
    let (pane, offset, most) = (scroll.bounds(), scroll.offset(), scroll.max_offset());
    // Dialog controls are outside the scrolling panel.
    if bounds.left() < pane.left() || bounds.right() > pane.right() {
        return false;
    }
    let margin = gpui_kit::px(12.);
    let y = if bounds.bottom() > pane.bottom() {
        offset.y - (bounds.bottom() - pane.bottom()) - margin
    } else if bounds.top() < pane.top() {
        offset.y + (pane.top() - bounds.top()) + margin
    } else {
        return false;
    };
    scroll.set_offset(point(
        offset.x,
        y.max(gpui_kit::px(0.) - most.y).min(gpui_kit::px(0.)),
    ));
    true
}
