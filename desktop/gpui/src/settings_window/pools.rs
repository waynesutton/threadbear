// Settings › Pools (SettingsView.swift's PoolSettings): the runner's pools,
// the one being edited (its name, icon, logins in order and folders), kept
// as a draft and saved whole (`pools.save`) whenever the runner would take
// it. What it would refuse is said under the form instead of sent.
use super::{plain_note, row_with, section, section_with_body, SettingsWindow};
use crate::a11y::A11yRole as _;
use crate::tips::Tip as _;
use crate::{call, icons, style};
use gpui_kit::base::TestSupportExt as _;
use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::dialog::DialogButtonProps;
use gpui_kit::component::input::{Input, InputEvent, InputState};
use gpui_kit::component::menu::{PopupMenu, PopupMenuItem};
use gpui_kit::component::popover::Popover;
use gpui_kit::component::WindowExt as _;
use gpui_kit::component::{
    h_flex, v_flex, ActiveTheme as _, Disableable as _, Sizable as _, StyledExt as _,
};
use gpui_kit::prelude::*;
use gpui_kit::*;
// The zoom-aware px (style.rs), in place of GPUI's.
use crate::style::px;
use serde_json::json;
use threadbear_core::logins::{provider_title, twin_label, Account, Pool};
use threadbear_core::pools;

/// The icons a pool can take (`Pools.iconChoices`), those this app has a
/// drawing of.
const ICON_CHOICES: [&str; 28] = [
    "sparkle",
    "chevron.left.forwardslash.chevron.right",
    "briefcase",
    "house",
    "hammer",
    "wrench.and.screwdriver",
    "paintbrush",
    "film",
    "book",
    "graduationcap",
    "leaf",
    "flame",
    "bolt",
    "moon",
    "sun.max",
    "star",
    "heart",
    "flag",
    "bookmark",
    "tag",
    "globe",
    "building.2",
    "cart",
    "gamecontroller",
    "music.note",
    "camera",
    "airplane",
    "cup.and.saucer",
];

/// What's shown, which can run ahead of the runner's list while a new pool
/// has no logins yet.
#[derive(Default)]
pub(crate) struct PoolsDraft {
    pub(super) list: Vec<Pool>,
    /// The runner's list this was last reset to, to follow its changes.
    base: Vec<Pool>,
    selected: Option<String>,
    /// The name box, made once there's a window to make it in.
    name: Option<Entity<InputState>>,
    /// What went wrong with the last save, until the next one.
    error: Option<String>,
    saving: bool,
    save_seq: u64,
}

impl PoolsDraft {
    fn begin_save(&mut self) -> u64 {
        self.save_seq += 1;
        self.saving = true;
        self.save_seq
    }

    fn finish_save(&mut self, seq: u64) -> bool {
        if seq != self.save_seq {
            return false;
        }
        self.saving = false;
        true
    }

    fn should_sync(&self, runner_pools: &[Pool], accounts: &[Account]) -> bool {
        !self.saving
            && ((self.base != runner_pools && pools::problem(&self.list, accounts).is_none())
                || self.list.is_empty())
    }
}

impl SettingsWindow {
    #[expect(
        clippy::too_many_lines,
        reason = "baselined at 235 lines when the lint was turned on (20 Nov 2026); split it when it's next worked on"
    )]
    pub(super) fn render_pools(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Vec<AnyElement> {
        let Some(app) = self.app.upgrade() else {
            return vec![plain_note("Not connected to the runner.", cx)];
        };
        let (logins, runner_pools, accounts, connected) = {
            let t = app.read(cx);
            (
                t.logins.clone(),
                t.logins.pools.clone(),
                t.logins.accounts.clone(),
                t.connected(),
            )
        };
        if runner_pools.is_empty() {
            return vec![plain_note(
                if connected {
                    "This runner is too old for pools. It gets them when it next updates."
                } else {
                    "Not connected to the runner."
                },
                cx,
            )];
        }
        // The runner's list wins, unless Mike is part way through a change
        // it wouldn't take yet.
        if self.pools.should_sync(&runner_pools, &accounts) {
            self.pools.list = runner_pools.clone();
            self.pools.base = runner_pools;
            if !self
                .pools
                .selected
                .as_ref()
                .is_some_and(|id| self.pools.list.iter().any(|p| &p.id == id))
            {
                self.pools.selected = self.pools.list.first().map(|p| p.id.clone());
            }
            self.fill_name(window, cx);
        }
        let name = self.name_box(window, cx);
        let current = self.current_pool().cloned();
        let mut sections = Vec::new();

        // The list, with + and −.
        let mut rows: Vec<AnyElement> = self
            .pools
            .list
            .iter()
            .map(|pool| {
                self.pool_row(
                    pool,
                    current.as_ref().is_some_and(|c| c.id == pool.id),
                    &accounts,
                    cx,
                )
            })
            .collect();
        let can_delete = self.pools.list.len() > 1 && current.is_some();
        let delete_tip = if self.pools.list.len() < 2 {
            "There has to be at least one pool".to_owned()
        } else {
            format!(
                "Delete {}",
                current.as_ref().map_or("this pool", |p| p.title.as_str())
            )
        };
        let add = self.icon_button(
            "settings-pool-add".into(),
            "plus",
            "Add a pool",
            cx,
            |this, window, cx| this.add_pool(window, cx),
        );
        let delete = if can_delete {
            self.icon_button_owned(
                "settings-pool-delete".into(),
                "minus",
                delete_tip,
                cx,
                |this, window, cx| this.confirm_delete_pool(window, cx),
            )
        } else {
            crate::highlights::tipped(
                div()
                    .id("settings-pool-delete")
                    .flex_none()
                    .size(px(22.))
                    .flex()
                    .items_center()
                    .justify_center()
                    .opacity(0.4),
                delete_tip,
            )
            .child(icons::symbol("minus").with_size(px(13.)))
            .into_any_element()
        };
        rows.push(row_with(
            h_flex()
                .gap(px(2.))
                .child(add)
                .child(delete)
                .into_any_element(),
            div().into_any_element(),
            cx,
        ));
        sections.push(section(
            "settings-pools",
            "Pools",
            "New threads start on their folder's pool, or on the one you picked last. Each turn runs on a login with room, and the thread moves on when that login runs out.",
            "set up pools for you, such as one for work and one for everything else, or to add another login.",
            rows,
            cx,
        ));

        if let Some(pool) = current {
            // Its name, icon and logins.
            let mut rows = vec![row_with(
                div().child("Name").into_any_element(),
                crate::highlights::tipped(
                    div().id("pool-name-holder").w(px(220.)),
                    "Rename this pool. It saves when you press Return or click away.",
                )
                .child(Input::new(&name).small())
                .into_any_element(),
                cx,
            )];
            rows.push(row_with(
                div().child("Icon").into_any_element(),
                self.icon_picker(&pool, &accounts, cx),
                cx,
            ));
            for (account, included) in pools::login_list(&pool, &accounts) {
                rows.push(self.login_row(&pool, account, included, &accounts, cx));
            }
            sections.push(section_with_body(
                "settings-pool-logins",
                &pool.title,
                "Tick the logins this pool can use. Threads keep their provider first, then try other main providers before backups. Backups and pay-as-you-go OpenCode stay out of the honey pot.",
                "change its logins or their order, or add a login that isn't listed.",
                group(rows, cx),
                cx,
            ));
            sections.push(self.pool_models_section(&pool, &logins, cx));
            // Its folders.
            let secondary = style::secondary_text(cx);
            let mut rows: Vec<AnyElement> = Vec::new();
            if pool.folders.is_empty() {
                rows.push(row_with(
                    div()
                        .text_color(secondary)
                        .child("None yet")
                        .into_any_element(),
                    div().into_any_element(),
                    cx,
                ));
            }
            for folder in &pool.folders {
                let (id, folder_owned) = (pool.id.clone(), folder.clone());
                let remove = self.icon_button_owned(
                    format!("settings-pool-folder-remove-{folder}"),
                    "minus.circle",
                    format!("Stop starting threads in this folder on {}", pool.title),
                    cx,
                    move |this, _, cx| {
                        let folder = folder_owned.clone();
                        this.change_pool(&id, cx, move |p| {
                            p.folders.retain(|f| f != &folder);
                            // The switch goes with the last folder, so a
                            // folder added later starts with it off.
                            p.keep_threads &= !p.folders.is_empty();
                        });
                    },
                );
                let label = h_flex()
                    .gap(px(8.))
                    .items_center()
                    .min_w_0()
                    .child(
                        icons::symbol("folder")
                            .with_size(px(13.))
                            .text_color(secondary),
                    )
                    .child(
                        div()
                            .min_w_0()
                            .text_ellipsis_middle()
                            .whitespace_nowrap()
                            .overflow_hidden()
                            .child(folder.clone()),
                    );
                rows.push(row_with(label.into_any_element(), remove, cx));
            }
            let id = pool.id.clone();
            let add = self.button_owned(
                "settings-pool-folder-add",
                "Add Folder…",
                format!("Pick folders whose new threads start on {}", pool.title),
                cx,
                move |this, window, cx| this.add_pool_folders(id.clone(), window, cx),
            );
            rows.push(row_with(
                h_flex().child(add).into_any_element(),
                div().into_any_element(),
                cx,
            ));
            if !pool.folders.is_empty() {
                let id = pool.id.clone();
                let me = cx.entity().downgrade();
                let keep = self.switch_owned(
                    "settings-pool-keep-threads".to_owned(),
                    pool.keep_threads,
                    if pool.keep_threads {
                        format!("Let these folders' threads leave {}", pool.title)
                    } else {
                        format!("Never run these folders' threads outside {}", pool.title)
                    },
                    cx,
                    move |_, on, cx| {
                        let (me, id) = (me.clone(), id.clone());
                        cx.defer(move |cx| {
                            me.update(cx, |this, cx| {
                                this.change_pool(&id, cx, move |p| p.keep_threads = on)
                            })
                            .ok();
                        });
                    },
                );
                let label = v_flex().child("Keep their threads on this pool").child(
                    div()
                        .text_size(px(12.))
                        .text_color(secondary)
                        .child("They wait when it runs out, and can't be moved to another pool."),
                );
                rows.push(row_with(label.into_any_element(), keep, cx));
            }
            sections.push(section(
                "settings-pool-folders",
                "Folders",
                &format!(
                    "New threads in these folders, or a folder inside one, start on {}.",
                    pool.title
                ),
                "add folders for you, or move a project's folders to another pool.",
                rows,
                cx,
            ));
        }

        // What the runner would refuse, else what it did.
        let note = pools::problem(&self.pools.list, &accounts)
            .map(|p| (p, false))
            .or_else(|| self.pools.error.clone().map(|e| (e, true)));
        if let Some((text, failed)) = note {
            let color = if failed {
                style::failed(cx)
            } else {
                style::secondary_text(cx)
            };
            sections.push(
                h_flex()
                    .px(px(4.))
                    .gap(px(6.))
                    .items_center()
                    .text_size(px(13.))
                    .text_color(color)
                    .child(
                        icons::symbol(if failed {
                            "exclamationmark.triangle"
                        } else {
                            "info.circle"
                        })
                        .with_size(px(13.)),
                    )
                    .child(div().flex_1().child(text))
                    .into_any_element(),
            );
        }
        sections
    }

    fn current_pool(&self) -> Option<&Pool> {
        self.pools
            .selected
            .as_ref()
            .and_then(|id| self.pools.list.iter().find(|p| &p.id == id))
            .or_else(|| self.pools.list.first())
    }

    /// The name box, made the first time it's drawn; Return or leaving it
    /// saves what's typed (`commitTitle`).
    fn name_box(&mut self, window: &mut Window, cx: &mut Context<Self>) -> Entity<InputState> {
        if let Some(name) = &self.pools.name {
            return name.clone();
        }
        let title = self
            .current_pool()
            .map(|p| p.title.clone())
            .unwrap_or_default();
        let name = cx.new(|cx| {
            InputState::new(window, cx)
                .placeholder("Pool name")
                .default_value(title)
        });
        // A new name typed and not yet taken: an update's restart waits for
        // it. What it's filled with from the pool is saved (`fill_name`).
        crate::unsent::watch(&name, "a pool's name in Settings", cx);
        let sub = cx.subscribe_in(&name, window, |this, _, ev: &InputEvent, window, cx| {
            if matches!(ev, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                this.commit_pool_name(window, cx);
            }
        });
        self._subs.push(sub);
        self.pools.name = Some(name.clone());
        name
    }

    /// Puts the selected pool's name in the box.
    fn fill_name(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let title = self
            .current_pool()
            .map(|p| p.title.clone())
            .unwrap_or_default();
        if let Some(name) = self.pools.name.clone() {
            name.update(cx, |s, cx| s.set_value(title, window, cx));
            crate::unsent::saved(&name, cx);
        }
    }

    fn commit_pool_name(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let (Some(pool), Some(name)) = (self.current_pool().cloned(), self.pools.name.clone())
        else {
            return;
        };
        let typed = name.read(cx).value().to_string();
        match pools::renaming(&pool, &typed) {
            Some(renamed) => {
                let title = renamed.title;
                self.change_pool(&pool.id, cx, move |p| p.title = title.clone());
            }
            // Blank or unchanged: back to the name it has.
            None => name.update(cx, |s, cx| s.set_value(pool.title.clone(), window, cx)),
        }
        crate::unsent::saved(&name, cx);
    }

    fn choose_pool(&mut self, id: String, window: &mut Window, cx: &mut Context<Self>) {
        self.commit_pool_name(window, cx);
        self.pools.selected = Some(id);
        self.fill_name(window, cx);
        cx.notify();
    }

    fn add_pool(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.commit_pool_name(window, cx);
        let taken: Vec<String> = self.pools.list.iter().map(|p| p.id.clone()).collect();
        let pool = Pool {
            id: pools::new_id("New pool", &taken),
            title: "New pool".into(),
            ..Default::default()
        };
        self.pools.selected = Some(pool.id.clone());
        self.pools.list.push(pool);
        self.fill_name(window, cx);
        cx.notify();
    }

    fn confirm_delete_pool(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(pool) = self.current_pool().cloned() else {
            return;
        };
        let me = cx.entity().downgrade();
        window.open_alert_dialog(cx, move |alert, _, _| {
            let (me, id) = (me.clone(), pool.id.clone());
            alert
                .title(format!("Delete {}?", pool.title))
                .description("Threads on it carry on with the login they're on, pinned to it.")
                .button_props(
                    DialogButtonProps::default()
                        .ok_text("Delete")
                        .show_cancel(true),
                )
                .on_ok(move |_, window, cx| {
                    let id = id.clone();
                    me.update(cx, |this, cx| {
                        this.pools.list.retain(|p| p.id != id);
                        this.pools.selected = this.pools.list.first().map(|p| p.id.clone());
                        this.fill_name(window, cx);
                        this.save_pools(cx);
                    })
                    .ok();
                    true
                })
        });
    }

    fn add_pool_folders(&mut self, id: String, window: &mut Window, cx: &mut Context<Self>) {
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: true,
            prompt: Some("Add".into()),
        });
        let home = std::env::var("HOME").unwrap_or_default();
        cx.spawn_in(window, async move |this, cx| {
            if let Ok(Ok(Some(paths))) = paths.await {
                let folders: Vec<String> = paths
                    .iter()
                    .map(|p| {
                        threadbear_core::new_thread::abbreviate_home(&p.to_string_lossy(), &home)
                    })
                    .collect();
                this.update(cx, |this, cx| {
                    this.change_pool(&id, cx, move |p| {
                        for folder in &folders {
                            if !p.folders.contains(folder) {
                                p.folders.push(folder.clone());
                            }
                        }
                    })
                })
                .ok();
            }
        })
        .detach();
    }

    /// Changes one pool in the draft, and saves the draft if the runner
    /// would take it.
    fn change_pool(&mut self, id: &str, cx: &mut Context<Self>, change: impl Fn(&mut Pool)) {
        if let Some(pool) = self.pools.list.iter_mut().find(|p| p.id == id) {
            change(pool);
        }
        self.save_pools(cx);
        cx.notify();
    }

    fn save_pools(&mut self, cx: &mut Context<Self>) {
        let Some(app) = self.app.upgrade() else {
            return;
        };
        let accounts = app.read(cx).logins.accounts.clone();
        if pools::problem(&self.pools.list, &accounts).is_some() {
            return;
        }
        let list: Vec<serde_json::Value> = self.pools.list.iter().map(pools::to_json).collect();
        let client = self.client.clone();
        let seq = self.pools.begin_save();
        cx.spawn(async move |this, cx| {
            let res = call(client, "pools.save", json!({ "pools": list })).await;
            this.update(cx, |this, cx| {
                if !this.pools.finish_save(seq) {
                    return;
                }
                match res {
                    Ok(v) => {
                        this.pools.error = None;
                        if let Some(app) = this.app.upgrade() {
                            app.update(cx, |app, cx| {
                                app.logins.set_pools(&v["pools"]);
                                cx.notify();
                            });
                        }
                    }
                    Err(e) => {
                        this.pools.list = this.pools.base.clone();
                        this.pools.error = Some(e.message);
                    }
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    /// `PoolListRow`: its icon, its name (semibold while it's the one being
    /// edited, the row tinted), its logins and folders in grey, and a handle.
    /// The row drags onto another's place, as a runner's row does (runners.rs).
    fn pool_row(
        &self,
        pool: &Pool,
        selected: bool,
        accounts: &[Account],
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let (accent, secondary) = (style::control_accent(cx), style::secondary_text(cx));
        let id = pool.id.clone();
        let editing = if selected {
            format!("Editing {} below", pool.title)
        } else {
            format!("Edit {}", pool.title)
        };
        let tip = format!("{editing}. Drag it onto another pool to change the order");
        let symbol = pools::symbol(pool, accounts);
        let mark = icons::try_symbol(&symbol).unwrap_or_else(|| icons::symbol("square.stack"));
        // A drop on a row puts the dragged pool in its place; the slot shows
        // dashed meanwhile, as on the Runners and reviewer lists.
        let (slot, onto) = (style::tertiary_label(cx), pool.id.clone());
        let dragged = DraggedPool {
            id: pool.id.clone(),
            title: pool.title.clone().into(),
            symbol,
        };
        // The lock icon already says Locked, so the row keeps only the model
        // part: the longer text pushed the login names off a narrow row.
        let model_pill = pools::model_summary(pool, accounts).map(|label| {
            label
                .strip_suffix(" · Locked")
                .map_or(label.clone(), str::to_owned)
        });
        let pill_fill = style::primary_opacity(cx, 0.08);
        let pill_tip = if pool.lock_models {
            format!("{} is locked to its default models", pool.title)
        } else {
            format!("{} overrides the default model or effort", pool.title)
        };
        let pill_id = SharedString::from(format!("settings-pool-models-pill-{}", pool.id));
        crate::highlights::tipped(
            h_flex()
                .id(SharedString::from(format!("settings-pool-{}", pool.id)))
                .min_h(px(36.))
                .px(px(super::ROW_INSET))
                .py(px(6.))
                .gap(px(8.))
                .items_center()
                .text_size(px(13.))
                .line_height(px(17.))
                .cursor_pointer()
                .child(
                    h_flex()
                        .flex_1()
                        .min_w_0()
                        .gap(px(8.))
                        .items_center()
                        .px(px(8.))
                        .py(px(5.))
                        .mx(px(-8.))
                        .my(px(-5.))
                        .rounded(px(6.))
                        .when(selected, |s| s.bg(accent.opacity(0.2)))
                        .child(div().w(px(20.)).flex().justify_center().child(
                            mark.with_size(px(14.)).text_color(if selected {
                                accent
                            } else {
                                secondary
                            }),
                        ))
                        .child(
                            div()
                                .flex_none()
                                .when(selected, |s| s.font_semibold())
                                .child(pool.title.clone()),
                        )
                        .when_some(model_pill, |s, label| {
                            s.child(
                                crate::highlights::tipped_as(
                                    h_flex()
                                        .id(pill_id)
                                        // Kept whole: it is short now, and the
                                        // login names beside it truncate.
                                        .flex_none()
                                        .gap(px(4.))
                                        .items_center()
                                        .px(px(6.))
                                        .py(px(1.5))
                                        .rounded(px(5.))
                                        .bg(pill_fill)
                                        .text_size(px(11.))
                                        .text_color(secondary),
                                    pill_tip,
                                    gpui_kit::Role::GenericContainer,
                                )
                                .when(pool.lock_models, |p| {
                                    p.child(
                                        div().flex_none().child(
                                            icons::symbol("lock")
                                                .with_size(px(10.))
                                                .text_color(secondary),
                                        ),
                                    )
                                })
                                .child(label),
                            )
                        })
                        .child(div().flex_1().min_w(px(12.)))
                        .child(
                            div()
                                .min_w_0()
                                .truncate()
                                .text_color(secondary)
                                .child(pool_detail(pool, accounts)),
                        )
                        // Three bars at the end say the row can be picked up.
                        .child(
                            crate::highlights::tipped_as(
                                div()
                                    .id(SharedString::from(format!(
                                        "settings-pool-handle-{}",
                                        pool.id
                                    )))
                                    .flex_none()
                                    .cursor_grab(),
                                "Drag to change the order",
                                gpui_kit::Role::GenericContainer,
                            )
                            .child(super::runners::handle_icon(slot)),
                        ),
                ),
            tip,
        )
        .on_click(cx.listener(move |this, _: &ClickEvent, window, cx| {
            this.choose_pool(id.clone(), window, cx)
        }))
        .on_drag(dragged, |d, _, _, cx| {
            cx.new(|_| PoolGhost {
                symbol: d.symbol.clone(),
                title: d.title.clone(),
            })
        })
        .drag_over::<DraggedPool>(move |s, _, _, _| {
            s.border_1()
                .border_dashed()
                .border_color(slot)
                .m(gpui_kit::px(-1.))
        })
        .on_drop(
            cx.listener(move |this, d: &DraggedPool, _, cx| this.drop_pool_row(&d.id, &onto, cx)),
        )
        .into_any_element()
    }

    /// A pool's row dropped on another's: it takes that place, the rest
    /// shift along, and the whole list is saved (`pools::dropped_onto`), so
    /// Settings and the Usage panel read the new order. A pool let go on its
    /// own row moves nothing, and nothing is saved. The pool being edited
    /// stays the one being edited: it's known by its id, not its place.
    fn drop_pool_row(&mut self, dragged: &str, onto: &str, cx: &mut Context<Self>) {
        let Some(next) = pools::dropped_onto(&self.pools.list, dragged, onto) else {
            return;
        };
        self.pools.list = next;
        self.save_pools(cx);
        cx.notify();
    }

    /// Per-provider model & effort overrides plus the optional model lock for
    /// the selected pool (Option A, API 182).
    fn pool_models_section(
        &self,
        pool: &Pool,
        logins: &threadbear_core::logins::RunnerLogins,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let secondary = style::secondary_text(cx);
        let providers = pool_model_providers(pool, &logins.accounts);
        let mut rows: Vec<AnyElement> = Vec::new();
        if providers.is_empty() {
            rows.push(row_with(
                div()
                    .text_color(secondary)
                    .child("Tick a login above to pick default models for its provider.")
                    .into_any_element(),
                div().into_any_element(),
                cx,
            ));
        } else {
            for provider in &providers {
                rows.push(self.pool_model_row(pool, provider, logins, cx));
            }
        }
        // Lock toggle row at the bottom of the Models card.
        let pool_id = pool.id.clone();
        let locked = pool.lock_models;
        let lock_tip = format!(
            "Keep {} on its default models only so tasks, schedules and failover stay on them",
            pool.title
        );
        let me = cx.entity().downgrade();
        let lock_switch = div()
            .id(SharedString::from(format!(
                "settings-pool-lock-models-{}-holder",
                pool.id
            )))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(lock_tip.clone())
            .tip(lock_tip)
            .flex_none()
            .child(
                crate::mac_switch::MacSwitch::new(
                    SharedString::from(format!("settings-pool-lock-models-{}", pool.id)),
                    locked,
                )
                .on_change(move |on, _, cx| {
                    let id = pool_id.clone();
                    me.update(cx, |this, cx| {
                        this.change_pool(&id, cx, move |p| pools::set_lock_models(p, on));
                    })
                    .ok();
                }),
            )
            .into_any_element();
        let lock_label = v_flex()
            .gap(px(2.))
            .min_w_0()
            .child(div().child("Keep this pool on its default models only"))
            .child(
                div()
                    .text_size(px(11.5))
                    .line_height(px(15.))
                    .text_color(secondary)
                    .child("Tasks, schedules and failover stay on the models picked above instead of stepping up to another model."),
            )
            .into_any_element();
        rows.push(row_with(lock_label, lock_switch, cx));

        section(
            "settings-pool-models",
            "Models",
            "Overrides Settings > Models only for threads, schedules and failover inside this pool. Leave a provider on Inherit to follow your global default.",
            "set default models or lock a pool to its default models.",
            rows,
            cx,
        )
    }

    fn pool_model_row(
        &self,
        pool: &Pool,
        provider: &str,
        logins: &threadbear_core::logins::RunnerLogins,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        use threadbear_core::composer::model_title;
        use threadbear_core::logins::choice_for;

        let (secondary, tertiary) = (style::secondary_text(cx), style::tertiary_label(cx));
        let name = logins.provider_title(provider);
        let in_pool = pools::providers(pool, &logins.accounts)
            .iter()
            .any(|p| p == provider);
        let models = pool_provider_models(pool, logins, provider);
        let current_model = pool.default_models.get(provider).map(String::as_str);
        let current_effort = pool.default_efforts.get(provider).map(String::as_str);

        let inherited_model_raw = logins.defaults.model_for(provider).or_else(|| {
            logins
                .accounts
                .iter()
                .filter(|a| a.provider_id() == provider)
                .find_map(|a| a.default_model.as_deref())
                .filter(|s| !s.is_empty())
        });
        let inherited_model_title = inherited_model_raw.map(|raw| {
            choice_for(raw, &models).map_or_else(
                || model_title(Some(raw)),
                |c| {
                    if c.title.is_empty() {
                        model_title(Some(if c.model.is_empty() { &c.id } else { &c.model }))
                    } else {
                        c.title.clone()
                    }
                },
            )
        });

        let mut left = h_flex()
            .gap(px(8.))
            .items_center()
            .flex_none()
            .child(
                div()
                    .flex_none()
                    .w(px(18.))
                    .flex()
                    .justify_center()
                    .when(!in_pool, |d| d.opacity(0.55))
                    .child(icons::provider_icon(
                        provider,
                        px(14.),
                        if in_pool { secondary } else { tertiary },
                        cx,
                    )),
            )
            .child(
                div()
                    .whitespace_nowrap()
                    .when(!in_pool, |s| s.text_color(tertiary))
                    .child(name.clone()),
            );
        if !in_pool {
            left = left.child(
                crate::highlights::tipped(
                    div()
                        .id(SharedString::from(format!(
                            "settings-pool-model-missing-{}-{provider}",
                            pool.id
                        )))
                        .text_size(px(11.))
                        .text_color(tertiary)
                        .whitespace_nowrap(),
                    format!("No {name} login is ticked in {} right now", pool.title),
                )
                .child("Not in pool"),
            );
        }

        let mut pickers = h_flex()
            .gap(px(6.))
            .items_center()
            .flex_1()
            .min_w_0()
            // One line: wrapped, the effort picker sat under the model's and
            // the row read as two settings.
            .justify_end();

        if (in_pool && !models.is_empty()) || current_model.is_some() {
            let inherit_choice = inherited_model_title
                .as_deref()
                .map_or_else(|| "Inherit".to_owned(), |t| format!("Inherit ({t})"));
            let effort_incompatible = |next_model: Option<&str>| -> bool {
                let Some(eff) = current_effort else {
                    return false;
                };
                if !in_pool {
                    return false;
                }
                let effective = next_model.or(inherited_model_raw);
                let next_levels = logins.effort_levels(effective, &models, provider);
                !next_levels.iter().any(|l| l == eff)
            };
            let mut choices: Vec<(String, bool, Option<String>, bool)> = vec![(
                inherit_choice,
                current_model.is_none(),
                None,
                effort_incompatible(None),
            )];
            for m in &models {
                let id = if m.model.is_empty() {
                    m.id.clone()
                } else {
                    m.model.clone()
                };
                let title = if m.title.is_empty() {
                    model_title(Some(&id))
                } else {
                    m.title.clone()
                };
                let picked =
                    current_model == Some(id.as_str()) || current_model == Some(m.id.as_str());
                let drop_effort = effort_incompatible(Some(&id));
                choices.push((title, picked, Some(id), drop_effort));
            }
            let button_label = current_model.map_or_else(
                || "Inherit".to_owned(),
                |m| {
                    choice_for(m, &models).map_or_else(
                        || model_title(Some(m)),
                        |c| {
                            if c.title.is_empty() {
                                model_title(Some(m))
                            } else {
                                c.title.clone()
                            }
                        },
                    )
                },
            );
            let tip = inherited_model_title.as_deref().map_or_else(
                || {
                    format!(
                        "Default {name} model for {} (overrides Settings > Models)",
                        pool.title
                    )
                },
                |t| format!("Default {name} model for {} (Inherit uses {t})", pool.title),
            );
            let pool_id = pool.id.clone();
            let provider_owned = provider.to_owned();
            pickers = pickers.child(self.pool_model_menu(
                format!("settings-pool-model-{}-{provider}", pool.id),
                button_label,
                tip,
                choices,
                cx,
                move |this, next_model, drop_effort, cx| {
                    let prov = provider_owned.clone();
                    this.change_pool(&pool_id, cx, move |p| {
                        pools::set_default_model(p, &prov, next_model.as_deref());
                        if drop_effort {
                            pools::set_default_effort(p, &prov, None);
                        }
                    });
                },
            ));
        } else {
            pickers = pickers.child(
                div()
                    .text_size(px(12.))
                    .text_color(tertiary)
                    .child("Inherit"),
            );
        }

        let effective_model = current_model.or(inherited_model_raw);
        let levels = if in_pool {
            logins.effort_levels(effective_model, &models, provider)
        } else {
            Vec::new()
        };
        if !levels.is_empty() || current_effort.is_some() {
            pickers = pickers.child(self.pool_effort_picker(
                pool,
                provider,
                &name,
                &levels,
                current_effort,
                logins,
                cx,
            ));
        }

        h_flex()
            .min_h(px(36.))
            .px(px(super::ROW_INSET))
            .py(px(6.))
            .gap(px(12.))
            .items_center()
            .text_size(px(13.))
            .line_height(px(17.))
            .child(left)
            .child(pickers)
            .into_any_element()
    }

    #[expect(
        clippy::too_many_arguments,
        reason = "effort picker renders one pool-provider cell from already-resolved levels"
    )]
    fn pool_effort_picker(
        &self,
        pool: &Pool,
        provider: &str,
        name: &str,
        levels: &[String],
        current_effort: Option<&str>,
        logins: &threadbear_core::logins::RunnerLogins,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        use threadbear_core::composer::effort_title;

        let global_effort = logins
            .defaults
            .efforts
            .get(provider)
            .map(String::as_str)
            .filter(|e| levels.iter().any(|l| l == e));
        let inherit_effort_choice = global_effort.map_or_else(
            || "Inherit".to_owned(),
            |e| format!("Inherit ({})", effort_title(e)),
        );
        let mut choices: Vec<(String, bool, Option<String>, bool)> =
            vec![(inherit_effort_choice, current_effort.is_none(), None, false)];
        for l in levels {
            choices.push((
                effort_title(l),
                current_effort == Some(l.as_str()),
                Some(l.clone()),
                false,
            ));
        }
        let effort_label = current_effort
            .map(effort_title)
            .unwrap_or_else(|| "Inherit".into());
        let pool_id = pool.id.clone();
        let provider_owned = provider.to_owned();
        self.pool_model_menu(
            format!("settings-pool-effort-{}-{provider}", pool.id),
            effort_label,
            format!("Default {name} effort level for {}", pool.title),
            choices,
            cx,
            move |this, next_effort, _, cx| {
                let prov = provider_owned.clone();
                this.change_pool(&pool_id, cx, move |p| {
                    pools::set_default_effort(p, &prov, next_effort.as_deref());
                });
            },
        )
    }

    fn pool_model_menu(
        &self,
        id: String,
        label: String,
        tip: String,
        choices: Vec<(String, bool, Option<String>, bool)>,
        cx: &mut Context<Self>,
        on_pick: impl Fn(&mut Self, Option<String>, bool, &mut Context<Self>) + 'static,
    ) -> AnyElement {
        let me = cx.entity().downgrade();
        let on_pick = std::rc::Rc::new(on_pick);
        let button = Button::new(SharedString::from(id.clone()))
            .label(label)
            .small()
            .secondary()
            .dropdown_caret(true)
            .tooltip(tip.clone());
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip)
            .flex_none()
            .child(crate::popup_host::dropdown_button(
                SharedString::from(id),
                button,
                px(190.),
                move |menu: PopupMenu, _, _, _| {
                    let mut menu = menu;
                    for (title, checked, value, flag) in &choices {
                        let (me, on_pick, value, flag) =
                            (me.clone(), on_pick.clone(), value.clone(), *flag);
                        menu = menu.item(
                            PopupMenuItem::new(title.clone())
                                .checked(*checked)
                                .on_click(move |_, _, cx| {
                                    let on_pick = on_pick.clone();
                                    let value = value.clone();
                                    me.update(cx, |this, cx| on_pick(this, value, flag, cx))
                                        .ok();
                                }),
                        );
                    }
                    menu
                },
            ))
            .into_any_element()
    }

    /// The Icon row's button, which opens a grid of the choices.
    fn icon_picker(&self, pool: &Pool, accounts: &[Account], cx: &mut Context<Self>) -> AnyElement {
        let symbol = pools::symbol(pool, accounts);
        let secondary = style::secondary_text(cx);
        let me = cx.entity().downgrade();
        let id = pool.id.clone();
        let face = h_flex()
            .id("settings-pool-icon")
            .gap(px(4.))
            .items_center()
            .px(px(6.))
            .py(px(3.))
            .rounded(px(6.))
            .cursor_pointer()
            .hover(|s| s.bg(style::primary_opacity(cx, 0.08)))
            .child(
                icons::try_symbol(&symbol)
                    .unwrap_or_else(|| icons::symbol("square.stack"))
                    .with_size(px(14.)),
            )
            .child(
                icons::symbol("chevron.down")
                    .with_size(px(8.))
                    .text_color(secondary),
            );
        let _ = face;
        let shown = symbol.clone();
        Popover::new("settings-pool-icon-popover")
            .anchor(Anchor::TopRight)
            .trigger(IconFace {
                symbol,
                secondary,
                hover: style::primary_opacity(cx, 0.08),
            })
            .content(move |_, window, cx| {
                let popover = cx.entity();
                let accent = style::control_accent(cx);
                let _ = window;
                let mut grid = div()
                    .flex()
                    .flex_wrap()
                    .w(px(7. * 34.))
                    .gap(px(4.))
                    .p(px(6.));
                for choice in ICON_CHOICES
                    .iter()
                    .filter(|c| icons::try_symbol(c).is_some())
                {
                    let (me, id, choice) = (me.clone(), id.clone(), *choice);
                    grid = grid.child(
                        crate::highlights::tipped(
                            div()
                                .id(SharedString::from(format!("pool-icon-{choice}")))
                                .size(px(30.))
                                .flex()
                                .items_center()
                                .justify_center()
                                .rounded(px(6.))
                                .cursor_pointer()
                                .when(choice == shown, |s| s.bg(accent.opacity(0.25)))
                                .hover(|s| s.bg(style::primary_opacity(cx, 0.08))),
                            choice,
                        )
                        .on_click({
                            let popover = popover.clone();
                            move |_, window, cx| {
                                let id = id.clone();
                                me.update(cx, |this, cx| {
                                    this.change_pool(&id, cx, move |p| {
                                        p.icon = Some(choice.to_owned())
                                    })
                                })
                                .ok();
                                popover.update(cx, |s, cx| s.dismiss(window, cx));
                            }
                        })
                        .child(icons::symbol(choice).with_size(px(14.))),
                    );
                }
                grid
            })
            .into_any_element()
    }

    fn backup_toggle(&self, pool: &Pool, account: &Account, cx: &mut Context<Self>) -> AnyElement {
        let backup = pools::is_backup(Some(pool), account);
        let (pool_id, login) = (pool.id.clone(), account.id.clone());
        let me = cx.entity().downgrade();
        let tip = format!(
            "Use {} as a backup in {}. When changing providers, tried after main logins. Kept out of the honey pot.",
            account.name(),
            pool.title
        );
        // One tip, from the holder: the kit's own `.tooltip` on the checkbox
        // has no max width, so it ran on one line off the window's left edge
        // and showed on top of this one.
        crate::highlights::tipped(
            h_flex()
                .id(SharedString::from(format!("pool-backup-{}", account.id)))
                .flex_none()
                .mr(px(10.)),
            tip,
        )
        .child(
            Checkbox::new(SharedString::from(format!(
                "pool-backup-check-{}",
                account.id
            )))
            .checked(backup)
            .label("Backup")
            .small()
            .disabled(self.pools.saving)
            .on_click(move |on: &bool, _, cx| {
                let (pool_id, login, on) = (pool_id.clone(), login.clone(), *on);
                me.update(cx, |this, cx| {
                    this.change_pool(&pool_id, cx, |p| pools::set_backup(p, &login, on))
                })
                .ok();
            }),
        )
        .into_any_element()
    }

    /// `LoginToggleRow`: ticked if it's in the pool, with arrows to put the
    /// ticked ones in order.
    fn login_row(
        &self,
        pool: &Pool,
        account: &Account,
        included: bool,
        accounts: &[Account],
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let secondary = style::secondary_text(cx);
        // Two logins with one email (issue 18) read the same, so the title
        // adds the note, or the id with none, and the note isn't said twice.
        let twin = twin_label(account, accounts);
        let note = account.note.clone().filter(|_| twin.is_none());
        let provider = self.app.upgrade().map_or_else(
            || provider_title(account.provider_id()),
            |app| app.read(cx).logins.provider_title(account.provider_id()),
        );
        let detail: Vec<String> = [Some(provider), note]
            .into_iter()
            .flatten()
            .filter(|s| !s.is_empty())
            .collect();
        let (pool_id, login) = (pool.id.clone(), account.id.clone());
        let me = cx.entity().downgrade();
        let title = match twin {
            Some(label) => format!("{} ({label})", account.name()),
            None => account.name(),
        };
        // The Usage panel's refresh, shared: the same check, its words after
        // the login's details until the next.
        let check = self
            .app
            .upgrade()
            .and_then(|app| app.read(cx).usage.checks.get(&account.id).cloned())
            .unwrap_or_default();
        // A long check result ("Gemini doesn't report its usage...") gives
        // way and ends in an ellipsis, with the whole of it on hover, rather
        // than running under the Backup box beside it.
        let checked = check.words.clone().map(|words| {
            crate::highlights::tipped_as(
                div()
                    .id(SharedString::from(format!(
                        "settings-pool-check-words-{}",
                        account.id
                    )))
                    .min_w_0()
                    .truncate()
                    .text_color(if check.room {
                        style::tick_green(cx)
                    } else {
                        secondary
                    }),
                words.clone(),
                gpui_kit::Role::GenericContainer,
            )
            .child(words)
        });
        let label = h_flex()
            .gap(px(6.))
            .min_w_0()
            .overflow_hidden()
            .child(div().flex_none().child(title.clone()))
            .child(
                div()
                    .min_w_0()
                    .truncate()
                    .text_color(secondary)
                    .child(detail.join(" · ")),
            )
            .children(checked);
        let toggle = {
            let (pool_id, login) = (pool_id.clone(), login.clone());
            Checkbox::new(SharedString::from(format!(
                "settings-pool-login-{}",
                account.id
            )))
            .checked(included)
            .small()
            .on_click(move |on: &bool, _, cx| {
                let (pool_id, login, on) = (pool_id.clone(), login.clone(), *on);
                me.update(cx, |this, cx| {
                    this.change_pool(&pool_id, cx, move |p| *p = pools::setting(p, &login, on))
                })
                .ok();
            })
        };
        let mut controls = h_flex().gap(px(2.));
        controls = controls.child(if check.busy {
            crate::highlights::tipped(
                div()
                    .id(SharedString::from(format!(
                        "settings-pool-recheck-{}",
                        account.id
                    )))
                    .size(px(22.))
                    .flex()
                    .items_center()
                    .justify_center(),
                "Checking this login…",
            )
            .child(
                gpui_kit::component::spinner::Spinner::new()
                    .with_size(px(12.))
                    .color(secondary),
            )
            .into_any_element()
        } else {
            let account_id = account.id.clone();
            self.icon_button(
                format!("settings-pool-recheck-{}", account.id),
                "arrow.clockwise",
                threadbear_core::usage::RECHECK_TIP,
                cx,
                move |this, _, cx| {
                    if let Some(app) = this.app.upgrade() {
                        let id = account_id.clone();
                        app.update(cx, |app, cx| app.recheck_login(id, cx));
                    }
                },
            )
        });
        if included {
            controls = controls.child(self.backup_toggle(pool, account, cx));
            let first = pool.account_ids.first() == Some(&account.id);
            let last = pool.account_ids.last() == Some(&account.id);
            for (step, symbol, tip, disabled) in [
                (-1, "chevron.up", "Earlier in the order", first),
                (1, "chevron.down", "Later in the order", last),
            ] {
                let (pool_id, login) = (pool_id.clone(), login.clone());
                controls = controls.child(if disabled {
                    crate::highlights::tipped(
                        div()
                            .id(SharedString::from(format!(
                                "settings-pool-move-{step}-{}",
                                account.id
                            )))
                            .size(px(22.))
                            .flex()
                            .items_center()
                            .justify_center()
                            .opacity(0.35),
                        tip,
                    )
                    .child(icons::symbol(symbol).with_size(px(11.)))
                    .into_any_element()
                } else {
                    self.icon_button(
                        format!("settings-pool-move-{step}-{}", account.id),
                        symbol,
                        tip,
                        cx,
                        move |this, _, cx| {
                            this.change_pool(&pool_id, cx, |p| {
                                *p = pools::moving_by(p, &login, step)
                            })
                        },
                    )
                });
            }
        }
        row_with(
            crate::highlights::tipped_as(
                h_flex()
                    .id(SharedString::from(format!(
                        "settings-pool-login-row-{}",
                        account.id
                    )))
                    .gap(px(8.))
                    .min_w_0()
                    .child(toggle)
                    .child(label),
                if included {
                    format!("{title} is in this pool")
                } else {
                    format!("Add {title} to this pool")
                },
                gpui_kit::Role::GenericContainer,
            )
            .into_any_element(),
            controls.into_any_element(),
            cx,
        )
    }
}

/// A pool's row being dragged, with what its lifted copy shows.
#[derive(Clone)]
struct DraggedPool {
    id: String,
    title: SharedString,
    symbol: String,
}

/// What follows the pointer while a pool's row is dragged: the pool's icon
/// and name, lifted, as a dragged reviewer's row is (reviewers.rs).
struct PoolGhost {
    symbol: String,
    title: SharedString,
}

impl Render for PoolGhost {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let (bg, lift, edge) = (
            cx.theme().background,
            style::primary_opacity(cx, 0.1),
            style::hairline(cx),
        );
        h_flex()
            .w(px(220.))
            .px(px(10.))
            .py(px(8.))
            .gap(px(10.))
            .items_center()
            .rounded(px(8.))
            .bg(bg)
            .child(
                div()
                    .absolute()
                    .inset_0()
                    .rounded(px(8.))
                    .bg(lift)
                    .border_1()
                    .border_color(edge),
            )
            .shadow_lg()
            .child(
                icons::try_symbol(&self.symbol)
                    .unwrap_or_else(|| icons::symbol("square.stack"))
                    .with_size(px(14.))
                    .text_color(style::secondary_text(cx)),
            )
            .child(
                div()
                    .text_size(px(12.))
                    .font_weight(FontWeight::MEDIUM)
                    .text_color(style::label_text(cx))
                    .child(self.title.clone()),
            )
    }
}

/// "acme, gmail · ~/dev/convex": a pool's logins, then its folders.
fn pool_detail(pool: &Pool, accounts: &[Account]) -> String {
    let logins: Vec<String> = pool
        .account_ids
        .iter()
        .map(|id| threadbear_core::logins::short_account_name(id, accounts))
        .collect();
    let mut text = if logins.is_empty() {
        "No logins yet".to_owned()
    } else {
        logins.join(", ")
    };
    if !pool.folders.is_empty() {
        text.push_str(" · ");
        text.push_str(&pool.folders.join(", "));
    }
    text
}

/// Rows in a group, with a line between them, as `section` lays them.
fn group(rows: Vec<AnyElement>, cx: &App) -> AnyElement {
    super::rows_with_dividers(rows, cx)
}

/// The Icon row's face: the pool's icon and a small chevron, opening the grid.
#[derive(IntoElement)]
struct IconFace {
    symbol: String,
    secondary: Hsla,
    hover: Hsla,
}

impl gpui_kit::component::Selectable for IconFace {
    fn selected(self, _: bool) -> Self {
        self
    }
    fn is_selected(&self) -> bool {
        false
    }
}

impl RenderOnce for IconFace {
    fn render(self, _window: &mut Window, _cx: &mut App) -> impl IntoElement {
        let hover = self.hover;
        crate::highlights::tipped(
            h_flex()
                .id("settings-pool-icon")
                .gap(px(4.))
                .items_center()
                .px(px(6.))
                .py(px(3.))
                .rounded(px(6.))
                .cursor_pointer()
                .hover(move |s| s.bg(hover)),
            "Pick this pool's icon. It shows in front of the model chip under the composer.",
        )
        .child(
            icons::try_symbol(&self.symbol)
                .unwrap_or_else(|| icons::symbol("square.stack"))
                .with_size(px(14.)),
        )
        .child(
            icons::symbol("chevron.down")
                .with_size(px(8.))
                .text_color(self.secondary),
        )
    }
}

/// Providers shown under a pool's Models section: every provider ticked in
/// `pool` in pool order, plus any provider with a saved override whose login
/// is no longer ticked so it can still be seen and reset to Inherit.
fn pool_model_providers(pool: &Pool, accounts: &[Account]) -> Vec<String> {
    let mut out = pools::providers(pool, accounts);
    let mut extras: Vec<String> = pool
        .default_models
        .keys()
        .chain(pool.default_efforts.keys())
        .filter(|p| !out.iter().any(|existing| existing == *p))
        .cloned()
        .collect();
    extras.sort();
    extras.dedup();
    out.extend(extras);
    out
}

/// Models offered for `provider` in `pool`, preferring a login inside the pool
/// and falling back to any signed-in login of that provider.
fn pool_provider_models(
    pool: &Pool,
    logins: &threadbear_core::logins::RunnerLogins,
    provider: &str,
) -> Vec<threadbear_core::logins::ModelChoice> {
    pools::logins(pool, &logins.accounts)
        .into_iter()
        .filter(|a| a.provider_id() == provider && !a.models.is_empty())
        .map(|a| a.models.clone())
        .next()
        .or_else(|| {
            logins
                .accounts
                .iter()
                .filter(|a| a.provider_id() == provider && !a.models.is_empty())
                .map(|a| a.models.clone())
                .next()
        })
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::{Account, Pool, PoolsDraft};

    #[test]
    fn stale_pool_saves_cannot_finish_or_sync_over_the_latest_edit() {
        let account = Account {
            id: "a".into(),
            ..Default::default()
        };
        let original = Pool {
            id: "p".into(),
            title: "Original".into(),
            account_ids: vec!["a".into()],
            ..Default::default()
        };
        let mut draft = PoolsDraft {
            base: vec![original.clone()],
            list: vec![original.clone()],
            ..Default::default()
        };
        draft.list[0].title = "First".into();
        let first_reply = draft.list.clone();
        let first = draft.begin_save();
        let mut second_reply = original;
        second_reply.title = "Latest".into();
        draft.list = vec![second_reply.clone()];
        let second = draft.begin_save();
        assert!(!draft.finish_save(first));
        assert!(draft.saving);
        assert!(!draft.should_sync(&first_reply, std::slice::from_ref(&account)));
        assert_eq!(draft.list[0].title, "Latest");
        assert!(draft.finish_save(second));
        assert!(!draft.saving);
        assert!(draft.should_sync(&[second_reply], &[account]));
        assert!(
            !draft.finish_save(first),
            "a late error cannot roll back the successful latest save"
        );
        let mut empty = PoolsDraft::default();
        let seq = empty.begin_save();
        assert!(!empty.should_sync(&[], &[]));
        assert!(empty.finish_save(seq));
    }
}
