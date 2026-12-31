// Visible, scoped selection for the sidebar's Prints list: its own query,
// archive view and picked rows. Deferred callbacks
// release SidePane before an action opens another panel or dialog.
use crate::{
    app::Threadbear,
    highlights::SidePane,
    style::{self, px},
};
use gpui_kit::base::TestTextExt as _;
use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::input::Input;
use gpui_kit::component::{h_flex, v_flex, ActiveTheme as _, Disableable as _, Sizable as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::json;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    Prints,
}
impl Kind {
    pub(crate) const ALL: [Self; 1] = [Self::Prints];
    pub(crate) fn index(self) -> usize {
        match self {
            Self::Prints => 0,
        }
    }
    pub(crate) fn name(self) -> &'static str {
        match self {
            Self::Prints => "Prints",
        }
    }
}
#[derive(Default)]
pub(crate) struct ListState {
    pub selecting: bool,
    pub archived: bool,
    pub query: String,
}
#[derive(Clone, Copy)]
enum Action {
    Select,
    All,
    Archive,
    Delete,
    View,
}

impl Threadbear {
    pub(crate) fn sidebar_list(&self, kind: Kind) -> &ListState {
        match kind {
            Kind::Prints => &self.prints.sidebar,
        }
    }
    fn sidebar_list_mut(&mut self, kind: Kind) -> &mut ListState {
        match kind {
            Kind::Prints => &mut self.prints.sidebar,
        }
    }
    pub(crate) fn sidebar_search(&mut self, kind: Kind, query: String, cx: &mut Context<Self>) {
        self.sidebar_list_mut(kind).query = query;
        self.sidebar_clear(kind, cx);
    }
    pub(crate) fn sidebar_clear(&mut self, kind: Kind, cx: &mut Context<Self>) {
        match kind {
            Kind::Prints => {
                self.prints.picked.clear();
                self.prints.anchor = None;
            }
        }
        cx.notify();
    }
    pub(crate) fn visible_prints(&self) -> Vec<threadbear_core::prints::Page> {
        let state = &self.prints.sidebar;
        let archived = self
            .settings
            .saved
            .archived_print_ids
            .as_deref()
            .unwrap_or_default();
        let query = state.query.trim().to_lowercase();
        threadbear_core::prints::rows::all(&self.prints.list)
            .into_iter()
            .filter(|p| {
                archived.contains(&p.id) == state.archived
                    && p.title.to_lowercase().contains(&query)
            })
            .collect()
    }
    pub(crate) fn sidebar_ids(&self, kind: Kind) -> Vec<String> {
        match kind {
            Kind::Prints => self.visible_prints().iter().map(|p| p.id.clone()).collect(),
        }
    }
    pub(crate) fn sidebar_selected(&self, kind: Kind) -> Vec<String> {
        let visible = self.sidebar_ids(kind);
        let picked = match kind {
            Kind::Prints => &self.prints.picked,
        };
        picked
            .iter()
            .filter(|id| visible.contains(id))
            .cloned()
            .collect()
    }
    pub(crate) fn sidebar_all(&mut self, kind: Kind, cx: &mut Context<Self>) {
        let ids = self.sidebar_ids(kind);
        self.sidebar_list_mut(kind).selecting = true;
        match kind {
            Kind::Prints => {
                self.prints.anchor = ids.first().cloned();
                self.prints.picked = ids;
            }
        }
        cx.notify();
    }
    fn sidebar_action(
        &mut self,
        kind: Kind,
        action: Action,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        match action {
            Action::Select => {
                let selecting =
                    !(self.sidebar_list(kind).selecting || !self.sidebar_selected(kind).is_empty());
                self.sidebar_clear(kind, cx);
                self.sidebar_list_mut(kind).selecting = selecting;
            }
            Action::All => self.sidebar_all(kind, cx),
            Action::View => {
                self.sidebar_list_mut(kind).archived = !self.sidebar_list(kind).archived;
                self.sidebar_clear(kind, cx);
            }
            Action::Delete => {
                let ids = self.sidebar_selected(kind);
                match kind {
                    Kind::Prints => self.ask_delete_prints(ids, window, cx),
                }
            }
            Action::Archive => {
                let ids = self.sidebar_selected(kind);
                if ids.is_empty() {
                    return;
                }
                let archived = !self.sidebar_list(kind).archived;
                let saved = self
                    .settings
                    .saved
                    .archived_print_ids
                    .get_or_insert_with(Vec::new);
                for id in &ids {
                    saved.retain(|x| x != id);
                    if archived {
                        saved.push(id.clone());
                    }
                }
                self.sidebar_clear(kind, cx);
                self.save_settings_soon(cx);
                self.flash_done(
                    if archived {
                        "Prints archived on this Mac"
                    } else {
                        "Prints restored"
                    },
                    cx,
                );
            }
        }
        cx.notify();
    }
}

impl SidePane {
    pub(crate) fn sidebar_controls(&mut self, kind: Kind, cx: &mut Context<Self>) -> AnyElement {
        let Some(app) = self.app.upgrade() else {
            return div().into_any_element();
        };
        let a = app.read(cx);
        let state = a.sidebar_list(kind);
        let (selecting, archived, count, total) = (
            state.selecting,
            state.archived,
            a.sidebar_selected(kind).len(),
            a.sidebar_ids(kind).len(),
        );
        let active = selecting || count > 0;
        let focus = self.list_focus[kind.index()].clone();
        let button = |label: &'static str, action: Action, disabled: bool, tip: String| {
            let (app, focus) = (app.downgrade(), focus.clone());
            Button::new(SharedString::from(format!("{}-{label}", kind.name())))
                .label(label)
                .accessibility_label(format!("{label} {}", kind.name()))
                .ghost()
                .xsmall()
                .disabled(disabled)
                .tooltip(tip)
                .on_click(move |_, window, cx| {
                    window.focus(&focus, cx);
                    crate::web_panels::keyboard_to_app(window);
                    let (app, handle) = (app.clone(), window.window_handle());
                    cx.defer(move |cx| {
                        handle
                            .update(cx, |_, window, cx| {
                                app.update(cx, |a, cx| a.sidebar_action(kind, action, window, cx))
                                    .ok();
                            })
                            .ok();
                    });
                })
        };
        v_flex()
            .flex_none()
            .px(px(10.))
            .py(px(6.))
            .gap(px(6.))
            .child(
                Input::new(&self.list_search[kind.index()])
                    .small()
                    .cleanable(true),
            )
            .child(
                h_flex()
                    .gap(px(4.))
                    .child(
                        div()
                            .text_size(px(style::size::SMALL))
                            .flex_1()
                            .text_color(cx.theme().muted_foreground)
                            .child(format!(
                                "{} {}",
                                total,
                                if archived {
                                    "archived"
                                } else if total == 1 {
                                    "item"
                                } else {
                                    "items"
                                }
                            ))
                            .test_text(format!(
                                "{} {}",
                                total,
                                if archived {
                                    "archived"
                                } else if total == 1 {
                                    "item"
                                } else {
                                    "items"
                                }
                            )),
                    )
                    .child(button(
                        if archived { "Active" } else { "Archived" },
                        Action::View,
                        false,
                        format!(
                            "Show {} {}",
                            if archived { "active" } else { "archived" },
                            kind.name()
                        ),
                    ))
                    .child(button(
                        if active { "Done" } else { "Select" },
                        Action::Select,
                        false,
                        format!(
                            "{} {} selection",
                            if active { "Finish" } else { "Start" },
                            kind.name()
                        ),
                    )),
            )
            .when(active, |view| {
                view.child(
                    h_flex()
                        .gap(px(3.))
                        .child(
                            div()
                                .flex_1()
                                .text_size(px(style::size::SMALL))
                                .child(format!("{count} selected"))
                                .test_text(format!("{count} selected")),
                        )
                        .child(button(
                            "All",
                            Action::All,
                            total == 0,
                            format!("Select all visible {}", kind.name()),
                        ))
                        .child(button(
                            if archived { "Restore" } else { "Archive" },
                            Action::Archive,
                            count == 0,
                            "Archive on this Mac. Files and links stay intact".into(),
                        ))
                        .child(button(
                            "Delete",
                            Action::Delete,
                            count == 0,
                            "Delete the selected items, after confirmation".into(),
                        )),
                )
            })
            .into_any_element()
    }
    pub(crate) fn sidebar_keys(
        &mut self,
        kind: Kind,
        ev: &KeyDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        // Cmd+A inside the search field continues to select its text.
        if self.list_search[kind.index()]
            .focus_handle(cx)
            .contains_focused(window, cx)
        {
            return;
        }
        if let Some(app) = self.app.upgrade() {
            if ev.keystroke.key == "a" && ev.keystroke.modifiers.platform {
                app.update(cx, |a, cx| a.sidebar_all(kind, cx));
                cx.stop_propagation();
            } else if ev.keystroke.key == "escape" {
                app.update(cx, |a, cx| {
                    a.sidebar_list_mut(kind).selecting = false;
                    a.sidebar_clear(kind, cx);
                });
                cx.stop_propagation();
            }
        }
    }
}

#[cfg(feature = "automation")]
pub(crate) fn dump(app: &Threadbear) -> serde_json::Value {
    serde_json::Value::Object(Kind::ALL.into_iter().map(|kind| {
        let state = app.sidebar_list(kind);
        (kind.name().into(), json!({"query": state.query, "selecting": state.selecting,
            "archived": state.archived, "visible": app.sidebar_ids(kind), "selected": app.sidebar_selected(kind),
            "busy": false}))
    }).collect())
}
