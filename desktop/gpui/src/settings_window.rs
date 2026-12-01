// Settings in the main panel (⌘,), a port of the Swift app's SettingsView: the
// runner's settings in the grouped form every Mac app's settings use, with a
// sidebar like System Settings' rather than tabs, so the window keeps one
// height and each section scrolls. All of it lives in the runner (runner.json)
// and this only shows it and sends changes, apart from what's this app's own:
// the appearance (desktop-settings.json), the default runner (gpui-prefs.json)
// and the keys (shortcuts.json, which the Swift app shares).
//
// Every section says, behind its ⓘ, what it is and what to ask your agent:
// agents edit runner.json and the rest, so the window shows what's set with
// few controls (Mike, 5 Nov). A change shows at once; the runner's answer, or
// its error under the form, has the last word.
use crate::a11y::A11yRole as _;
use crate::app::Threadbear;
use crate::home_page::info_tip;
use crate::spinner::Spinner;
use crate::{call, icons, style};
use gpui_kit::base::TestSupportExt as _;
use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::input::{Input, InputEvent, InputState, Textarea, TextareaState};
use gpui_kit::component::menu::{PopupMenu, PopupMenuItem};
use gpui_kit::component::slider::{Slider, SliderEvent, SliderState};
use gpui_kit::component::{
    h_flex, v_flex, ActiveTheme as _, Disableable as _, Icon, Sizable as _, StyledExt as _,
};
use gpui_kit::prelude::*;
use gpui_kit::*;
// The zoom-aware px (style.rs), in place of GPUI's.
use crate::style::px;
use crate::tips::Tip as _;
use serde_json::{json, Value};
use std::time::Duration;
use threadbear_core::completion_sound::{self, Ding};
use threadbear_core::new_thread::abbreviate_home;
use threadbear_core::runner_settings::{
    experiment_about, general_matches, BringIn, Experiment, RunnerSettings, StandingInstructions,
    GENERAL_SEARCH_PROMPT,
};

mod cloud;
mod default_models;
pub(crate) mod devices;
mod keyboard;
mod plugins;
mod pools;
// Pools for the specs: the list as it's drawn, and a drag of one row onto
// another's place (features/settings-pools.feature).
#[cfg(feature = "automation")]
mod pools_automation;
mod reviewers;
mod runners;
mod small_jobs;
mod voice;

/// The sections down the sidebar (`SettingsTab`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Tab {
    General,
    Models,
    Pools,
    Plugins,
    Runners,
    Devices,
    Voice,
    Keyboard,
}

impl Tab {
    pub(crate) const ALL: [Tab; 8] = [
        Tab::General,
        Tab::Models,
        Tab::Pools,
        Tab::Plugins,
        Tab::Runners,
        Tab::Devices,
        Tab::Voice,
        Tab::Keyboard,
    ];

    pub(crate) fn title(self) -> &'static str {
        match self {
            Tab::General => "General",
            Tab::Models => "Models",
            Tab::Pools => "Pools",
            Tab::Plugins => "Plugins",
            Tab::Runners => "Runners",
            Tab::Devices => "Phone & browser",
            Tab::Voice => "Voice & Audio",
            Tab::Keyboard => "Keyboard",
        }
    }

    fn symbol(self) -> &'static str {
        match self {
            Tab::General => "gearshape",
            Tab::Models => "sparkles",
            Tab::Pools => "square.stack",
            Tab::Plugins => "shippingbox",
            Tab::Runners => "server.rack",
            Tab::Devices => "iphone",
            Tab::Voice => "waveform",
            Tab::Keyboard => "keyboard",
        }
    }

    /// The Swift app's raw value, as scripts name it.
    pub(crate) fn name(self) -> &'static str {
        match self {
            Tab::General => "general",
            Tab::Models => "models",
            Tab::Pools => "pools",
            Tab::Plugins => "plugins",
            Tab::Runners => "runners",
            Tab::Devices => "devices",
            Tab::Voice => "voice",
            Tab::Keyboard => "keyboard",
        }
    }

    pub(crate) fn from_name(name: &str) -> Option<Tab> {
        Tab::ALL.into_iter().find(|t| t.name() == name)
    }
}

/// The sidebar's width, and the window's, at 100% (`SettingsLayout`).
const SIDEBAR_WIDTH: f32 = 215.;
/// The Same as the system tile's tip, and its label for scripts.
const APPEARANCE_TIP: &str = if cfg!(target_os = "macos") {
    "Light or dark as the Mac is"
} else if cfg!(target_os = "windows") {
    "Light or dark as Windows is"
} else {
    "Light or dark as the system is"
};
const FONT_TIP: &str = "The font for everything but code";

impl Threadbear {
    /// All entry points share the main panel. Defer creation because the
    /// form observes and reads the app, which is borrowed by this update.
    pub(crate) fn open_settings(&mut self, tab: Option<Tab>, cx: &mut Context<Self>) {
        self.close_tasks(cx);
        self.close_notes(cx);
        self.close_skills(cx);
        let (me, handle) = (cx.entity(), self.main_window);
        let (client, instructions) = (self.client.clone(), self.standing_instructions.clone());
        cx.defer(move |cx| {
            handle
                .update(cx, |_, window, cx| {
                    let existing = me
                        .read(cx)
                        .settings_window
                        .as_ref()
                        .map(|(_, view)| view.clone());
                    if let Some(view) = existing {
                        if let Some(tab) = tab {
                            view.update(cx, |v, cx| v.show(tab, window, cx));
                        }
                        return;
                    }
                    let app = me.downgrade();
                    let view = cx.new(|cx| {
                        SettingsWindow::new(
                            app,
                            client,
                            instructions,
                            tab.unwrap_or(Tab::General),
                            window,
                            cx,
                        )
                    });
                    me.update(cx, |me, cx| {
                        me.settings_window = Some((handle, view));
                        // Settings is a page over the main window now, not a
                        // window of its own, so the log names it as a page.
                        me.note_activity_place(Some("settings"));
                        me.sync_menus(cx);
                        cx.notify();
                    });
                })
                .ok();
        });
        self.load_standing_instructions(cx);
    }

    /// Leave the page without changing the thread, its draft or navigation
    /// history. Flush debounced edits before releasing the form.
    pub(crate) fn close_settings(&mut self, cx: &mut Context<Self>) -> bool {
        let Some((_, view)) = self.settings_window.take() else {
            return false;
        };
        self.note_activity_place(None);
        view.update(cx, |view, cx| {
            view.commit_instructions(cx);
            view.stop_listening(cx);
            view.devices_hidden();
            view.cloud_hidden();
        });
        let (window, focus) = (self.main_window, self.root_focus.clone());
        cx.defer(move |cx| {
            window
                .update(cx, |_, window, cx| {
                    if window.focused(cx).is_none() {
                        window.focus(&focus, cx);
                        crate::web_panels::keyboard_to_app(window);
                    }
                })
                .ok();
        });
        self.sync_menus(cx);
        cx.notify();
        true
    }

    pub(crate) fn render_settings_page(&self, cx: &mut Context<Self>) -> AnyElement {
        let Some((_, view)) = self.settings_window.as_ref() else {
            return div().into_any_element();
        };
        let app = cx.entity().downgrade();
        let back = crate::push_button::PushButton::new(
            "settings-back",
            "Back",
            "Back to the previous view",
        )
        .render(cx, move |_, _, cx| {
            app.update(cx, |app, cx| app.close_settings(cx)).ok();
        });
        let header = h_flex()
            .px(px(16.))
            .py(px(12.))
            .gap(px(12.))
            .border_b(gpui_kit::px(0.5))
            .border_color(style::hairline(cx))
            .child(back)
            .child(div().font_weight(FontWeight::SEMIBOLD).child("Settings"));
        v_flex()
            .id("settings-page")
            .test_support()
            .size_full()
            .key_context("SettingsPage")
            .on_action(cx.listener(|this, _: &CloseSettings, _, cx| {
                this.close_settings(cx);
            }))
            .child(header)
            .child(div().flex_1().min_h_0().child(view.clone()))
            .into_any_element()
    }

    /// `loadStandingInstructions`: None from a runner without them (their
    /// experiment off, or too old), when General shows no box.
    pub(crate) fn load_standing_instructions(&mut self, cx: &mut Context<Self>) {
        let client = self.client.clone();
        cx.spawn(async move |this, cx| {
            let res = call(client, "instructions.get", json!({})).await;
            this.update(cx, |this, cx| {
                match res {
                    Ok(v) => {
                        this.standing_instructions =
                            Some(StandingInstructions::decode(&v["instructions"]))
                    }
                    // -32601: none for this runner.
                    Err(e) if e.code == -32601 => this.standing_instructions = None,
                    Err(_) => {}
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }
}

/// The window's content (`SettingsView`).
pub(crate) struct SettingsWindow {
    app: WeakEntity<Threadbear>,
    client: std::sync::Arc<threadbear_client::runner::Client>,
    pub(crate) tab: Tab,
    hovered: Option<Tab>,
    /// The Instructions box.
    instructions: Entity<TextareaState>,
    /// What the box was last filled from or saved as: what's typed is
    /// compared with it, so the runner's own change can come in while
    /// nothing's being typed.
    instructions_base: Option<String>,
    /// Set while the box is being filled from the runner, so that isn't
    /// taken for typing.
    filling: bool,
    instructions_status: Option<String>,
    /// The save a moment after typing stops (`scheduleSave`).
    instructions_save: Option<Task<()>>,
    /// The words being read when something other than Settings changed the
    /// file, kept as they were when he started reading
    /// (`InstructionsChangedOutside`).
    reviewed: Option<String>,
    resolving: bool,
    resolve_error: Option<String>,
    /// Pools, as edited (`settings_window/pools.rs`).
    pools: pools::PoolsDraft,
    /// Agent Plugins (experimental, `settings_window/plugins.rs`).
    plugins: plugins::PluginsDraft,
    /// Phone & browser's list and pairing (`settings_window/devices.rs`).
    devices: devices::DevicesDraft,
    /// Runners' Cloud runners section (`settings_window/cloud.rs`).
    cloud: cloud::CloudDraft,
    /// Keyboard's search and the key being listened for (`settings_window/keyboard.rs`).
    keyboard: keyboard::KeyboardDraft,
    /// General's search box, made the first time General is drawn.
    general_search: Option<Entity<InputState>>,
    /// The ding's volume (Notifications).
    volume: Entity<SliderState>,
    scroll: ScrollHandle,
    /// The list of sections down the left: up and down move through them
    /// while it has the keyboard, which it has as the window opens and
    /// again once a section is clicked (`SettingsSidebar`'s focus).
    sidebar_focus: FocusHandle,
    _subs: Vec<Subscription>,
}

// Settings' sidebar keys (`onMoveCommand`).
actions!(
    settings_sidebar,
    [PreviousSection, NextSection, CloseSettings]
);

const SIDEBAR_CONTEXT: &str = "SettingsSidebar";

fn bind_sidebar_keys(cx: &mut App) {
    static BOUND: std::sync::Once = std::sync::Once::new();
    BOUND.call_once(|| {
        cx.bind_keys([
            KeyBinding::new("up", PreviousSection, Some(SIDEBAR_CONTEXT)),
            KeyBinding::new("down", NextSection, Some(SIDEBAR_CONTEXT)),
            KeyBinding::new("escape", CloseSettings, Some("SettingsPage")),
        ]);
    });
}

/// The app, for a section's bear button: sections are drawn by free
/// functions that have only the `App`.
struct SettingsApp(WeakEntity<Threadbear>);
impl Global for SettingsApp {}

/// Starts a thread about a section, in the main window (`start_thread_about`).
/// Settings is a page in that window, so the click hands us its window:
/// `main_window.update` from here fails, as the window is already being
/// updated for the click, and the button did nothing (21 Nov).
fn start_thread_about(title: &str, window: &mut Window, cx: &mut App) {
    let Some(app) = cx.try_global::<SettingsApp>().and_then(|a| a.0.upgrade()) else {
        return;
    };
    let words = format!("About Threadbear's {title} settings: ");
    cx.activate(true);
    app.update(cx, |app, cx| app.start_thread_about(words, window, cx));
}

/// A section's bear button, at the end of its heading: start a thread about
/// it (Mike, 17 Nov, in place of "Ask your agent to ..." in its ⓘ).
fn thread_button(id: &str, title: &str, cx: &App) -> AnyElement {
    let tip = format!("Start a thread about {title}");
    let title = title.to_owned();
    let (faint, fg) = (style::secondary_text(cx), cx.theme().foreground);
    div()
        .id(SharedString::from(format!("{id}-thread")))
        .test_support()
        .a11y_role(Role::Button)
        .aria_label(tip.clone())
        .tip(tip)
        .cursor_pointer()
        .p(px(2.))
        .rounded(px(4.))
        .text_color(faint)
        .hover(move |s| s.text_color(fg))
        .on_click(move |_, window, cx| start_thread_about(&title, window, cx))
        .child(icons::symbol("bear.plus").with_size(px(17.)))
        .into_any_element()
}

/// Docs page slug (`docs/guide.md`, checked against `site/app-doc-slugs.json`)
/// for Settings sections that have a dedicated guide page.
fn section_doc_slug(id: &str) -> Option<&'static str> {
    match id {
        "settings-plugins" => Some("agent-plugins"),
        "settings-instructions-section" => Some("instructions"),
        "settings-experiments" => Some("experiments"),
        "settings-panels" => Some("panels"),
        "settings-usage" | "settings-pools" | "settings-pool-logins" | "settings-pool-folders" => {
            Some("accounts")
        }
        "settings-devices-add" | "settings-devices-paired" => Some("phone-and-browser"),
        "settings-keys-threads"
        | "settings-keys-edit"
        | "settings-keys-go"
        | "settings-keys-view" => Some("keyboard"),
        "settings-updates" => Some("changing-threadbear"),
        "settings-full-sync" => Some("self-hosting"),
        _ => None,
    }
}

/// A section's ⓘ: what it is, an optional link to its docs page, and a button
/// to start a thread about it.
fn section_info(id: &str, title: &str, about: &str, cx: &App) -> AnyElement {
    use gpui_kit::component::popover::Popover;
    let secondary = style::secondary_text(cx);
    let (about, title) = (SharedString::from(about.to_owned()), title.to_owned());
    let trigger_tip = about.clone();
    let button_id = SharedString::from(format!("{id}-info-thread"));
    let doc_url =
        section_doc_slug(id).map(|slug| format!("{}/{slug}", threadbear_core::tour::DOCS_SITE));
    let docs_button_id = SharedString::from(format!("{id}-info-docs"));
    Popover::new(ElementId::Name(SharedString::from(format!("{id}-info"))))
        .anchor(gpui_kit::Anchor::BottomLeft)
        .trigger(crate::home_page::InfoTrigger::new(
            SharedString::from(format!("{id}-info")),
            trigger_tip,
            secondary,
        ))
        .content(move |_, _, _| {
            let title = title.clone();
            let has_docs = doc_url.is_some();
            let mut actions = h_flex().gap(px(8.)).items_center();
            if let Some(url) = doc_url.clone() {
                let tip = format!("Open {url} in your browser");
                actions = actions.child(
                    Button::new(docs_button_id.clone())
                        .label("Read docs")
                        .icon(icons::symbol("arrow.up.right"))
                        .small()
                        .secondary()
                        .tooltip(tip)
                        .on_click(move |_, _, cx| {
                            crate::open_gate::open_web(&url, cx);
                        }),
                );
            }
            actions = actions.child(
                Button::new(button_id.clone())
                    .label(if has_docs {
                        "Start a thread"
                    } else {
                        "Start a thread about this"
                    })
                    .icon(icons::symbol("bear.plus"))
                    .small()
                    .secondary()
                    .tooltip("Opens a new thread to ask your agent about these settings")
                    .on_click(move |_, window, cx| start_thread_about(&title, window, cx)),
            );
            v_flex()
                .w(px(if has_docs { 300. } else { 280. }))
                .p(px(12.))
                .gap(px(10.))
                .text_size(px(12.))
                .child(about.clone())
                .child(actions)
        })
        .into_any_element()
}

impl SettingsWindow {
    fn new(
        app: WeakEntity<Threadbear>,
        client: std::sync::Arc<threadbear_client::runner::Client>,
        instructions_now: Option<StandingInstructions>,
        tab: Tab,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        cx.set_global(SettingsApp(app.clone()));
        let instructions = cx.new(|cx| TextareaState::new(window, cx).placeholder("For example: I build with React, TypeScript and Convex. Write plainly and briefly."));
        let mut subs =
            vec![
                cx.subscribe_in(&instructions, window, |this, _, ev: &InputEvent, _, cx| {
                    if matches!(ev, InputEvent::Change) && !this.filling {
                        this.schedule_instructions_save(cx);
                    }
                }),
            ];
        if let Some(app) = app.upgrade() {
            // Everything it shows is the app's, so it draws again when that changes.
            subs.push(cx.observe_in(&app, window, |this, app, window, cx| {
                let saved = app.read(cx).standing_instructions.clone();
                this.follow_saved_instructions(saved, window, cx);
                cx.notify();
            }));
        }
        // The web runtime's row follows its download.
        if let Some(runtime) = crate::web_runtime::runtime(cx) {
            subs.push(cx.observe(&runtime, |_, _, cx| cx.notify()));
        }
        // In front, the app is: threads in the main window still read as
        // Mike looks at them (`Threadbear::looking_changed`).
        let looking_app = app.clone();
        subs.push(
            cx.observe_window_activation(window, move |this, window, cx| {
                let (key, active) = (crate::thread::window_key(window), window.is_window_active());
                if let Some(app) = looking_app.upgrade() {
                    app.update(cx, |app, cx| app.looking_changed(key, active, cx));
                }
                // Away from the window, a key being listened for is never mind,
                // as the Swift recorder stops when the app goes to the back.
                if !active {
                    this.stop_listening(cx);
                }
            }),
        );
        // The page shares the main window: never replace its close/quit
        // handler. Await any last instruction edit during app shutdown.
        subs.push(cx.on_app_quit(|this, cx| {
            let pending = this.instructions_save.take().is_some();
            let text = this.instructions.read(cx).value().to_string();
            let client = this.client.clone();
            async move {
                if pending {
                    if let Err(error) =
                        call(client, "instructions.set", json!({ "text": text })).await
                    {
                        use std::io::Write;
                        let _ = writeln!(
                            std::io::stderr(),
                            "threadbear: couldn't save instructions on quit: {}",
                            error.message
                        );
                    }
                }
            }
        }));
        // The ding's volume: kept as it's dragged, and heard when it's let go
        // (the Swift slider's `editing` ending).
        let volume_now = app.upgrade().map_or(completion_sound::DEFAULT_VOLUME, |a| {
            a.read(cx).settings.ding_volume()
        });
        let volume = cx.new(|_| {
            SliderState::new()
                .min(0.1)
                .max(1.)
                .step(0.01)
                .default_value(volume_now as f32)
        });
        let volume_app = app.clone();
        subs.push(cx.subscribe(&volume, move |_, _, ev: &SliderEvent, cx| {
            let (value, let_go) = match ev {
                SliderEvent::Change(v) => (v.start(), false),
                SliderEvent::Release(v) => (v.start(), true),
            };
            volume_app
                .update(cx, |app, cx| {
                    app.settings.saved.completion_sound_volume = Some(value as f64);
                    app.save_settings_soon(cx);
                    if let_go {
                        crate::ding::play(app.settings.ding(), app.settings.ding_volume());
                    }
                })
                .ok();
        }));
        let mut this = SettingsWindow {
            app,
            client,
            tab,
            hovered: None,
            instructions,
            instructions_base: None,
            filling: false,
            instructions_status: None,
            instructions_save: None,
            reviewed: None,
            resolving: false,
            resolve_error: None,
            pools: Default::default(),
            plugins: Default::default(),
            devices: Default::default(),
            cloud: Default::default(),
            keyboard: Default::default(),
            general_search: None,
            volume,
            scroll: ScrollHandle::new(),
            sidebar_focus: cx.focus_handle(),
            _subs: subs,
        };
        bind_sidebar_keys(cx);
        window.focus(&this.sidebar_focus, cx);
        crate::web_panels::keyboard_to_app(window);
        this.follow_saved_instructions(instructions_now, window, cx);
        let draft = this
            .app
            .upgrade()
            .and_then(|app| app.read(cx).instructions_draft.clone());
        if let Some(draft) = draft {
            this.filling = true;
            this.instructions
                .update(cx, |input, cx| input.set_value(draft, window, cx));
            this.filling = false;
            this.schedule_instructions_save(cx);
        }
        this
    }

    fn visible_tabs(&self, cx: &App) -> Vec<Tab> {
        let plugins_on = self
            .app
            .upgrade()
            .is_some_and(|a| a.read(cx).agent_plugins_enabled());
        let voice_on = self
            .app
            .upgrade()
            .is_some_and(|a| crate::voice::experiment_on(a.read(cx)));
        Tab::ALL
            .into_iter()
            .filter(|t| (*t != Tab::Plugins || plugins_on) && (*t != Tab::Voice || voice_on))
            .collect()
    }

    pub(crate) fn show(&mut self, tab: Tab, _window: &mut Window, cx: &mut Context<Self>) {
        if self.tab != tab {
            self.commit_instructions(cx);
            // Leaving Keyboard stops listening (`onDisappear`), and coming
            // back to Phone & browser or Plugins asks for the list again (`onAppear`).
            self.stop_listening(cx);
            self.devices_hidden();
            self.cloud_hidden();
            self.plugins_hidden();
            self.tab = tab;
            self.scroll
                .set_offset(point(gpui_kit::px(0.), gpui_kit::px(0.)));
            cx.notify();
        }
    }

    /// The section above or below the one showing, stopping at the ends.
    fn step_section(&mut self, step: i32, window: &mut Window, cx: &mut Context<Self>) {
        let tabs = self.visible_tabs(cx);
        let at = tabs.iter().position(|t| *t == self.tab).unwrap_or(0) as i32 + step;
        if let Some(tab) = usize::try_from(at).ok().and_then(|i| tabs.get(i)) {
            self.show(*tab, window, cx);
        }
    }

    fn client(&self, _cx: &App) -> Option<std::sync::Arc<threadbear_client::runner::Client>> {
        Some(self.client.clone())
    }

    // The Instructions box.

    /// The runner's instructions came in or changed: the box shows them, unless
    /// something's being typed there (`onChange(of: saved)`). A file changed
    /// outside Settings is read as it was when reading started.
    fn follow_saved_instructions(
        &mut self,
        saved: Option<StandingInstructions>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(saved) = saved else { return };
        if saved.outside {
            if self.reviewed.is_none() {
                self.reviewed = Some(saved.text.clone());
            }
            return;
        }
        self.reviewed = None;
        let typed = self.instructions.read(cx).value().to_string();
        let first = self.instructions_base.is_none();
        if first
            || (typed.trim() == self.instructions_base.as_deref().unwrap_or_default().trim()
                && typed.trim() != saved.text.trim())
        {
            self.filling = true;
            self.instructions
                .update(cx, |s, cx| s.set_value(saved.text.clone(), window, cx));
            self.filling = false;
            self.instructions_base = Some(saved.text);
        }
    }

    /// A second after typing stops, what's typed is saved.
    fn schedule_instructions_save(&mut self, cx: &mut Context<Self>) {
        self.instructions_status = None;
        let typed = self.instructions.read(cx).value().to_string();
        let dirty = typed.trim() != self.instructions_base.as_deref().unwrap_or_default().trim();
        self.app
            .update(cx, |app, _| app.instructions_draft = dirty.then_some(typed))
            .ok();
        self.instructions_save = Some(cx.spawn(async move |this, cx| {
            cx.background_executor().timer(Duration::from_secs(1)).await;
            this.update(cx, |this, cx| this.write_instructions(cx)).ok();
        }));
        cx.notify();
    }

    /// Saves now if a save is waiting (`commit`).
    fn commit_instructions(&mut self, cx: &mut Context<Self>) {
        if self.instructions_save.take().is_some() {
            self.write_instructions(cx);
        }
    }

    fn write_instructions(&mut self, cx: &mut Context<Self>) {
        self.instructions_save = None;
        let wanted = self.instructions.read(cx).value().to_string();
        let saved = self.instructions_base.clone().unwrap_or_default();
        if wanted.trim() == saved.trim() {
            return;
        }
        let Some(client) = self.client(cx) else {
            return;
        };
        // The app owns recovery and errors: this form may be dropped before
        // the runner answers, for example when a thread is chosen immediately.
        // Sent as a queued action, so a runner restart doesn't lose it.
        let app = self.app.clone();
        let going = crate::call_action(client, "instructions.set", json!({ "text": wanted }));
        cx.spawn(async move |this, cx| {
            let res = going.await;
            app.update(cx, |app, cx| {
                match &res {
                    Ok(v) => {
                        app.standing_instructions = Some(StandingInstructions::decode(&v["instructions"]));
                        if app.instructions_draft.as_deref() == Some(wanted.as_str()) {
                            app.instructions_draft = None;
                        }
                    }
                    Err(e) => app.show_error(format!("Couldn't save instructions: {}. Reopen Settings to retry. Your edit is kept until you quit.", e.message), cx),
                }
                cx.notify();
            }).ok();
            this.update(cx, |this, cx| {
                match res {
                    Ok(v) => {
                        this.instructions_status = Some(if wanted.trim().is_empty() { "Cleared".into() } else { "Saved".into() });
                        this.instructions_base = Some(StandingInstructions::decode(&v["instructions"]).text);
                    }
                    Err(e) => this.instructions_status = Some(e.message),
                }
                cx.notify();
            }).ok();
        }).detach();
    }

    /// Use These or Clear on a file changed outside Settings: sends the words
    /// shown, never "trust the file".
    fn resolve_outside(&mut self, text: String, cx: &mut Context<Self>) {
        if self.resolving {
            return;
        }
        let Some(client) = self.client(cx) else {
            return;
        };
        self.resolving = true;
        self.resolve_error = None;
        cx.notify();
        let going = crate::call_action(client, "instructions.set", json!({ "text": text }));
        cx.spawn(async move |this, cx| {
            let res = going.await;
            this.update(cx, |this, cx| {
                this.resolving = false;
                match res {
                    Ok(v) => {
                        let now = StandingInstructions::decode(&v["instructions"]);
                        this.reviewed = None;
                        this.instructions_base = None;
                        if let Some(app) = this.app.upgrade() {
                            app.update(cx, |app, cx| {
                                app.standing_instructions = Some(now);
                                cx.notify();
                            });
                        }
                    }
                    Err(e) => this.resolve_error = Some(e.message),
                }
                cx.notify();
            })
            .ok();
        })
        .detach();
    }

    fn update(&self, change: Value, cx: &mut App) {
        if let Some(app) = self.app.upgrade() {
            app.update(cx, |app, cx| app.update_runner_settings(change, cx));
        }
    }

    fn choose_default_folder(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: false,
            prompt: Some("Choose".into()),
        });
        cx.spawn_in(window, async move |this, cx| {
            if let Ok(Ok(Some(mut paths))) = paths.await {
                if let Some(path) = paths.pop() {
                    this.update(cx, |this, cx| {
                        this.update(json!({ "defaultCwd": path.to_string_lossy() }), cx)
                    })
                    .ok();
                }
            }
        })
        .detach();
    }

    fn add_private_folders(
        &mut self,
        current: Vec<String>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let paths = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: true,
            prompt: Some("Add".into()),
        });
        let home = std::env::var("HOME").unwrap_or_default();
        cx.spawn_in(window, async move |this, cx| {
            if let Ok(Ok(Some(paths))) = paths.await {
                let mut folders = current;
                for path in paths {
                    let folder = abbreviate_home(&path.to_string_lossy(), &home);
                    if !folders.contains(&folder) {
                        folders.push(folder);
                    }
                }
                this.update(cx, |this, cx| {
                    this.update(json!({ "models": { "privateFolders": folders } }), cx)
                })
                .ok();
            }
        })
        .detach();
    }

    // Drawing.

    fn render_sidebar(&mut self, cx: &mut Context<Self>) -> impl IntoElement {
        let hover = style::primary_opacity(cx, 0.05);
        let on_fill = style::primary_opacity(cx, 0.1);
        let (fg, secondary) = (cx.theme().foreground, style::secondary_text(cx));
        v_flex()
            .id("settings-sidebar")
            // A click on a section gives the list the keyboard (GPUI focuses
            // what's pressed), so the arrows carry on from there.
            .track_focus(&self.sidebar_focus)
            .key_context(SIDEBAR_CONTEXT)
            .on_action(cx.listener(|this, _: &PreviousSection, window, cx| {
                this.step_section(-1, window, cx)
            }))
            .on_action(
                cx.listener(|this, _: &NextSection, window, cx| this.step_section(1, window, cx)),
            )
            .w(px(SIDEBAR_WIDTH))
            .flex_none()
            .h_full()
            .bg(cx.theme().sidebar)
            .border_r_1()
            .border_color(style::hairline(cx))
            .px(px(10.))
            .py(px(8.))
            .gap(px(2.))
            .children(self.visible_tabs(cx).into_iter().map(|tab| {
                let on = tab == self.tab;
                let hovered = self.hovered == Some(tab);
                crate::highlights::tipped(
                    h_flex()
                        .id(SharedString::from(format!("settings-tab-{}", tab.name())))
                        .h(px(30.))
                        .px(px(8.))
                        .gap(px(9.))
                        .items_center()
                        .rounded(px(7.)),
                    tab.title(),
                )
                .when(on, |s| s.bg(on_fill))
                .when(!on && hovered, |s| s.bg(hover))
                .on_hover(cx.listener(move |this, over: &bool, _, cx| {
                    this.hovered = if *over {
                        Some(tab)
                    } else if this.hovered == Some(tab) {
                        None
                    } else {
                        this.hovered
                    };
                    cx.notify();
                }))
                .on_click(
                    cx.listener(move |this, _: &ClickEvent, window, cx| this.show(tab, window, cx)),
                )
                .child(
                    div().w(px(18.)).flex().justify_center().child(
                        icons::symbol(tab.symbol())
                            .with_size(px(13.))
                            .text_color(if on { fg } else { secondary }),
                    ),
                )
                .child(
                    div()
                        .text_size(px(13.))
                        .line_height(px(16.))
                        .text_color(fg)
                        .when(on, |s| s.font_medium())
                        .child(tab.title()),
                )
            }))
            // macOS keeps About in its app menu; Windows and Linux have no menu bar.
            .when(cfg!(not(target_os = "macos")), |s| {
                s.child(div().flex_1()).child(self.about_row(hover, cx))
            })
    }

    /// About Threadbear at the foot of Settings' sections on Windows and Linux,
    /// where there is no menu bar to open it from.
    fn about_row(&self, hover: Hsla, cx: &mut Context<Self>) -> impl IntoElement {
        let secondary = style::secondary_text(cx);
        crate::highlights::tipped(
            h_flex()
                .id("settings-about")
                .h(px(30.))
                .px(px(8.))
                .gap(px(9.))
                .items_center()
                .rounded(px(7.))
                .hover(move |s| s.bg(hover)),
            "About Threadbear",
        )
        .on_click(cx.listener(|this, _: &ClickEvent, window, cx| {
            if let Some(app) = this.app.upgrade() {
                app.update(cx, |app, cx| app.show_about(window, cx));
            }
        }))
        .child(
            div().w(px(18.)).flex().justify_center().child(
                icons::symbol("info.circle")
                    .with_size(px(13.))
                    .text_color(secondary),
            ),
        )
        .child(
            div()
                .text_size(px(13.))
                .line_height(px(16.))
                .text_color(secondary)
                .child("About Threadbear"),
        )
    }

    /// General's search box, made the first time General is drawn.
    fn general_search_box(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Entity<InputState> {
        if let Some(search) = &self.general_search {
            return search.clone();
        }
        let search = cx.new(|cx| InputState::new(window, cx).placeholder(GENERAL_SEARCH_PROMPT));
        let sub = cx.subscribe_in(&search, window, |this, _, ev: &InputEvent, _, cx| {
            if matches!(ev, InputEvent::Change) {
                this.scroll
                    .set_offset(point(gpui_kit::px(0.), gpui_kit::px(0.)));
                cx.notify();
            }
        });
        self._subs.push(sub);
        self.general_search = Some(search.clone());
        search
    }

    fn general_search_text(&self, cx: &App) -> String {
        self.general_search
            .as_ref()
            .map(|s| s.read(cx).value().to_string())
            .unwrap_or_default()
    }

    fn render_general_search_bar(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let search = self.general_search_box(window, cx);
        let faint = style::faint_text(cx);
        let field = div()
            .id("settings-general-search")
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(GENERAL_SEARCH_PROMPT)
            .tip(GENERAL_SEARCH_PROMPT)
            .h(px(29.))
            .pl(px(16.))
            .pr(px(9.))
            .flex()
            .items_center()
            .gap(px(8.))
            .rounded(px(8.))
            .bg(style::primary_opacity(cx, 0.035))
            .border(gpui_kit::px(0.5))
            .border_color(style::hairline(cx))
            .child(
                div().flex_none().w(px(16.)).flex().justify_center().child(
                    icons::symbol("magnifyingglass")
                        .with_size(px(12.5))
                        .text_color(faint),
                ),
            )
            .child(
                div().flex_1().min_w_0().child(
                    Input::new(&search)
                        .appearance(false)
                        .small()
                        .cleanable(true)
                        .pl(px(0.))
                        .text_size(px(14.)),
                ),
            );
        h_flex()
            .flex_none()
            .w_full()
            .justify_center()
            .child(
                div()
                    .w_full()
                    .max_w(px(700.))
                    .px(px(20.))
                    .pt(px(14.))
                    .pb(px(4.))
                    .child(field),
            )
            .into_any_element()
    }

    fn render_general(
        &mut self,
        settings: Option<&RunnerSettings>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Vec<AnyElement> {
        let search = self.general_search_text(cx);
        let searching = !search.trim().is_empty();
        // This Mac's own, so they're here while the runner's away too.
        let mut sections: Vec<AnyElement> = [
            self.appearance_section(&search, cx),
            self.panels_section(&search, cx),
            self.browser_section(&search, cx),
            self.slash_section(&search, cx),
            self.turn_modes_section(&search, cx),
            self.quitting_section(&search, cx),
            self.look_section(&search, cx),
            self.notifications_section(&search, cx),
        ]
        .into_iter()
        .flatten()
        .collect();
        // The web runtime is this Mac's too (web_runtime.rs), last, so it
        // moves nothing the Swift app's General has.
        let web_words = crate::web_runtime::settings_words(cx);
        let web_runtime = filtered_section(
            "settings-web-runtime",
            "Web runtime",
            crate::web_runtime::SETTINGS_ABOUT,
            "check whether it's installed and working, or why a diagram or panel isn't showing.",
            &search,
            vec![(
                &["Web runtime", &web_words],
                row("Web runtime", crate::web_runtime::settings_control(cx), cx),
            )],
            cx,
        );
        let Some(settings) = settings else {
            if !searching {
                sections.push(plain_note(&waiting_text(&self.app, cx), cx));
            }
            // Notes is this Mac's, so it's here while the runner's away too.
            if let Some(exp) = self.experiments_section(&[], &search, cx) {
                sections.push(exp);
            }
            if let Some(web_runtime) = web_runtime {
                sections.push(web_runtime);
            }
            if sections.is_empty() {
                sections.push(plain_note("No matching settings.", cx));
            }
            return sections;
        };
        sections.extend(
            [
                self.new_threads_section(settings, &search, cx),
                self.instructions_section(&search, window, cx),
                self.code_review_section(settings, &search, cx),
                self.quiet_inbox_section(settings, &search, cx),
                self.activity_section(&search, cx),
                self.sleep_section(settings, &search, cx),
                self.prints_section(settings, &search, cx),
                self.usage_section(settings, &search, cx),
                self.full_sync_section(settings, &search, cx),
                self.updates_section(settings, &search, cx),
                self.experiments_section(&settings.experiments, &search, cx),
                self.runner_section(&search, cx),
                web_runtime,
            ]
            .into_iter()
            .flatten(),
        );
        if sections.is_empty() {
            sections.push(plain_note("No matching settings.", cx));
        }
        sections
    }

    fn new_threads_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let home = std::env::var("HOME").unwrap_or_default();
        let folder = abbreviate_home(&settings.default_cwd, &home);
        let full = settings.default_cwd.clone();
        let folder_control = h_flex()
            .gap(px(8.))
            .items_center()
            .child(
                div()
                    .id("settings-default-folder")
                    .max_w(px(280.))
                    .text_ellipsis_middle()
                    .whitespace_nowrap()
                    .overflow_hidden()
                    .text_size(px(13.))
                    .text_color(style::secondary_text(cx))
                    .tip(full.clone())
                    .child(folder.clone()),
            )
            .child(self.button(
                "settings-choose-folder",
                "Choose…",
                "Pick the folder new threads start in",
                cx,
                |this, window, cx| this.choose_default_folder(window, cx),
            ));
        filtered_section(
            "settings-new-threads",
            "New threads",
            "Where a new thread starts when you don't pick a folder.",
            "change it, or anything else about how threads run. Most settings aren't shown here, and your agent edits them in runner.json.",
            search,
            vec![(
                &[
                    "Default folder",
                    &folder,
                    &full,
                    "Choose…",
                    "Pick the folder new threads start in",
                ],
                row("Default folder", folder_control, cx),
            )],
            cx,
        )
    }

    fn code_review_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !settings.lab_review_supported {
            return None;
        }
        let on = settings.lab_review;
        let about = "When a thread changes code and is done, another lab tries to break the change in a review thread of its own. Your thread waits for what it finds, fixes what holds up, and tells you in its reply.\n\nA change gets one reviewer: the first in Every change that isn't the thread's own provider and has a login with room, so when one runs out the next takes over. Drag them to change the order. A big or risky change gets everyone in Big or risky changes at once, or one reviewer from Every change if fewer than two of them can review. With no other lab to hand, a fresh session of the thread's own provider reviews.";
        let reviewer_names: Vec<String> = settings
            .lab_reviewers
            .iter()
            .chain(settings.lab_panel.iter())
            .flatten()
            .flat_map(|r| {
                let mut names = vec![r.provider.clone()];
                if let Some(m) = &r.model {
                    names.push(m.clone());
                }
                if let Some(lab) = r.lab() {
                    names.push(lab.to_owned());
                }
                names
            })
            .collect();
        let reviewer_refs: Vec<&str> = reviewer_names.iter().map(String::as_str).collect();
        let mut terms = vec![
            "Code review",
            about,
            "Review code changes before a thread is done",
            "Have another lab check each code change a thread makes",
            "Every change",
            "Big or risky changes",
            "Add Reviewer",
            "toggle",
            "switch",
        ];
        terms.extend(reviewer_refs);
        if !general_matches(search, &terms) {
            return None;
        }
        let switch = self.switch(
            "settings-lab-review",
            on,
            "Have another lab check each code change a thread makes",
            cx,
            |this, on, cx| this.update(json!({ "labReview": on }), cx),
        );
        let review = section(
            "settings-code-review",
            "Code review",
            about,
            "explain what a review found, change who reviews, or turn reviews on or off for you.",
            vec![row(
                "Review code changes before a thread is done",
                switch,
                cx,
            )],
            cx,
        );
        // Who reviews, while reviews are on (reviewers.rs): two lists
        // under the switch, kept closer to it than the next section.
        let lists = if on {
            self.review_lists(settings, cx)
        } else {
            Vec::new()
        };
        if lists.is_empty() {
            Some(review)
        } else {
            Some(
                v_flex()
                    .gap(px(20.))
                    .child(review)
                    .children(lists)
                    .into_any_element(),
            )
        }
    }

    fn quiet_inbox_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let on = settings.quiet_inbox?;
        let switch = self.switch(
            "settings-quiet-inbox-switch",
            on,
            "Archive finished threads of yours when a model judges you didn't need to see the reply",
            cx,
            |this, on, cx| this.update(json!({ "quietInbox": on }), cx),
        );
        filtered_section(
            "settings-quiet-inbox",
            "Quiet inbox",
            "Threads another thread started already archive themselves when they finish clean. With this on, when one of your own threads finishes with nothing for you, Opus (or Codex when Claude logins are out of room) judges whether you needed to read the reply, and archives routine ones with a note saying why. Threads with anything left open, a star, a pending design review, ones you had open, ones you brought back, or X bookmark reminders stay in your inbox. Right-click an archived thread and pick Should Have Shown Me to bring it back.",
            "explain why Quiet inbox hid a thread, or turn it on or off for you.",
            search,
            vec![(
                &["Archive finished threads you didn't need to see", "Quiet inbox"],
                row("Archive finished threads you didn't need to see", switch, cx),
            )],
            cx,
        )
    }

    fn activity_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        // Why it's worth turning on, then what's in it, for anyone wary of
        // turning it on (the Swift app's, Mike, 29 Oct). This Mac's own
        // (activity.rs), but where the Swift app has it.
        let activity = self
            .app
            .upgrade()
            .is_some_and(|a| a.read(cx).settings.saved.activity_log == Some(true));
        let switch = self.switch(
            "settings-activity-log",
            activity,
            "Note what you click and open in this app",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.set_activity_log(on, cx))
                    .ok();
            },
        );
        filtered_section(
            "settings-activity",
            "Activity log",
            "When you ask a thread to change Threadbear, its agent can check this log first to see how you really use the app. It notes the buttons, rows and menu items you use (by their tooltips and titles), your shortcuts, the threads and pages you open, and when you send or answer something, never what you type. It stays on this Mac for 30 days and Threadbear never sends it anywhere.",
            "read it with tb activity and tell you what's in it.",
            search,
            vec![(
                &[
                    "Keep an activity log",
                    "Note what you click and open in this app",
                    "tb activity",
                    "toggle",
                    "switch",
                ],
                row("Keep an activity log", switch, cx),
            )],
            cx,
        )
    }

    fn sleep_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let on = settings.keep_awake?;
        let switch = self.switch(
            "settings-keep-awake",
            on,
            "Stop your Mac sleeping on its own while a thread is working",
            cx,
            |this, on, cx| this.update(json!({ "keepAwake": on }), cx),
        );
        filtered_section(
            "settings-sleep",
            "Sleep",
            "While any thread is working, and for three minutes after, your Mac won't go to sleep on its own, so a long turn, or one you started from your phone, isn't cut off halfway. The screen still sleeps.",
            "check whether it's holding your Mac awake right now.",
            search,
            vec![(
                &[
                    "Keep the Mac awake while threads work",
                    "Stop your Mac sleeping on its own while a thread is working",
                    "toggle",
                    "switch",
                ],
                row("Keep the Mac awake while threads work", switch, cx),
            )],
            cx,
        )
    }

    fn prints_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        // Only while Prints is on (RunnerSettings::prints_switch, progress_switch).
        let mut print_rows: Vec<(&[&str], AnyElement)> = Vec::new();
        if let Some(on) = settings.prints_switch() {
            let switch = self.switch(
                "settings-prints-when-asked",
                on,
                "Have threads ask before making a Print you didn't ask for",
                cx,
                |this, on, cx| this.update(json!({ "printsWhenAsked": on }), cx),
            );
            print_rows.push((
                &[
                    "Only make Prints when I ask",
                    "Have threads ask before making a Print you didn't ask for",
                    "toggle",
                    "switch",
                ],
                row("Only make Prints when I ask", switch, cx),
            ));
        }
        if let Some(on) = settings.progress_switch() {
            let switch = self.switch(
                "settings-progress-prints",
                on,
                "Let threads keep a progress Print on long tasks. Off, they start the work without one",
                cx,
                |this, on, cx| this.update(json!({ "progressPrints": on }), cx),
            );
            print_rows.push((
                &[
                    "Progress prints for long tasks",
                    "Let threads keep a progress Print on long tasks. Off, they start the work without one",
                    "toggle",
                    "switch",
                ],
                row("Progress prints for long tasks", switch, cx),
            ));
        }
        if print_rows.is_empty() {
            return None;
        }
        filtered_section(
            "settings-prints",
            "Prints",
            "Only make Prints when I ask: if a thread goes to make a Print your message didn't ask for, it asks you first, and No means none is made. Saying print, chart, graph, dashboard or diagram counts as asking. Progress prints for long tasks: on, a long task keeps a Print of where it's up to. Off, threads skip it and start straight away, with no question about it. The task list in Highlights still tracks the work when Clearer thread completion is on.",
            "make a Print for something, or turn these on or off.",
            search,
            print_rows,
            cx,
        )
    }

    fn usage_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        // The Usage panel's own settings (Mike, 18 Nov: not dumped at the
        // foot of the panel). The spare week nudge is the runner's; whether
        // to show a model's own week is this app's, and only while a login
        // has one.
        let mut usage_rows: Vec<(Vec<String>, AnyElement)> = Vec::new();
        if let Some(on) = settings.spare_week {
            let switch = self.switch(
                "settings-spare-week",
                on,
                "Start a thread with ideas a day before a login's week resets with lots of it unused",
                cx,
                |this, on, cx| this.update(json!({ "spareWeek": on }), cx),
            );
            usage_rows.push((
                vec![
                    "Tell me when a week's about to go unused".into(),
                    "Start a thread with ideas a day before a login's week resets with lots of it unused".into(),
                    "toggle".into(),
                    "switch".into(),
                ],
                row("Tell me when a week's about to go unused", switch, cx),
            ));
        }
        if let Some(app) = self.app.upgrade() {
            let titles = threadbear_core::usage::model_week_titles(&app.read(cx).logins.accounts);
            if !titles.is_empty() {
                let on = app.read(cx).usage.show_model_weeks;
                let label_text = threadbear_core::usage::model_weeks_switch(&titles);
                let switch = self.switch(
                    "settings-model-weeks",
                    on,
                    threadbear_core::usage::MODEL_WEEKS_TIP,
                    cx,
                    |this, on, cx| {
                        this.app
                            .update(cx, |app, cx| app.set_show_model_weeks(on, cx))
                            .ok();
                    },
                );
                usage_rows.push((
                    vec![
                        label_text.clone(),
                        threadbear_core::usage::MODEL_WEEKS_TIP.into(),
                        "toggle".into(),
                        "switch".into(),
                    ],
                    row_with(div().child(label_text).into_any_element(), switch, cx),
                ));
            }
        }
        if usage_rows.is_empty() {
            return None;
        }
        filtered_owned_section(
            "settings-usage",
            "Usage",
            "A day before a login's week resets, if at the rate it's going 30% or more of it would be left, a thread on that login suggests work to spend it on and asks before starting any. The Usage panel's Find work for it does the same whenever you like.",
            "suggest work for a login with room left, or turn this off for you.",
            search,
            usage_rows,
            cx,
        )
    }

    fn full_sync_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let on = settings.full_sync?;
        let switch = self.switch(
            "settings-full-sync",
            on,
            "Send tool output and diffs to your Convex deployment",
            cx,
            |this, on, cx| this.update(json!({ "fullSync": on }), cx),
        );
        filtered_section(
            "settings-full-sync",
            "Full sync",
            FULL_SYNC_ABOUT,
            FULL_SYNC_ASK,
            search,
            vec![(
                &[
                    "Send tool output to Convex",
                    "Send tool output and diffs to your Convex deployment",
                    "toggle",
                    "switch",
                ],
                row("Send tool output to Convex", switch, cx),
            )],
            cx,
        )
    }

    fn updates_section(
        &mut self,
        settings: &RunnerSettings,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !settings.bring_in_supported
            || !self.app.upgrade().is_some_and(|a| a.read(cx).upstream_on)
        {
            return None;
        }
        let current = settings.bring_in;
        let current_title = current.title();
        let choices: Vec<(String, bool, Value)> = BringIn::choices(current)
            .into_iter()
            .map(|b| (b.title(), b == current, json!({ "bringIn": b.json() })))
            .collect();
        let menu = self.menu(
            "settings-bring-in",
            current_title.clone(),
            None,
            "How often a thread starts to bring in Mike's new releases",
            choices,
            cx,
        );
        let menu = h_flex().child(menu);
        filtered_section(
            "settings-updates",
            "Updates from Mike",
            "When Mike has a release your copy doesn't have, Threadbear starts a thread that merges it in and runs the checks, then asks you before it lands. Never more than one at a time. A release Mike marks important doesn't wait.",
            "bring in Mike's latest release now, or change how often this happens.",
            search,
            vec![(
                &[
                    "Bring them in",
                    "How often a thread starts to bring in Mike's new releases",
                    &current_title,
                ],
                row("Bring them in", menu, cx),
            )],
            cx,
        )
    }

    fn runner_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let version = self
            .app
            .upgrade()
            .map(|a| a.read(cx).runner_version.clone())
            .unwrap_or_default();
        let shown = if version.is_empty() {
            "Not connected".to_owned()
        } else {
            version
        };
        filtered_section(
            "settings-runner",
            "Runner",
            "The background program that runs your threads. It updates itself.",
            "check on it if something seems wrong. Your agent can read its status and logs.",
            search,
            vec![(
                &["Version", &shown],
                row(
                    "Version",
                    div()
                        .text_size(px(13.))
                        .text_color(style::secondary_text(cx))
                        .child(shown.clone()),
                    cx,
                ),
            )],
            cx,
        )
    }

    /// Appearance's Color model icons switch: off keeps monochrome logos, on
    /// draws each provider's logo in colour.
    fn color_model_icons_switch(&self, cx: &mut Context<Self>) -> AnyElement {
        self.switch(
            "settings-color-model-icons",
            style::color_model_icons(),
            "Show provider logos for Claude, Codex, Cursor, OpenCode, Grok and Gemini in colour",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.set_color_model_icons(on, cx))
                    .ok();
            },
        )
    }

    /// Appearance's New thread box: Middle as it ships, or Bottom.
    fn new_box_choice(&self, cx: &mut Context<Self>) -> AnyElement {
        let app = self.app.clone();
        // Where the box sits on a new thread: the middle as it ships, or
        // near the bottom so it grows upwards as you type (Wayne, 26 Nov).
        let bottom = app
            .upgrade()
            .is_some_and(|a| a.read(cx).settings.new_thread_box_bottom());
        segmented(
            [
                (
                    "Middle",
                    "The new-thread box sits in the middle and grows downwards as you type",
                    !bottom,
                    false,
                ),
                (
                    "Bottom",
                    "The new-thread box sits near the bottom and grows upwards as you type",
                    bottom,
                    true,
                ),
            ]
            .map(|(label, tip, on, value)| {
                let app = app.clone();
                Segment {
                    id: SharedString::from(format!("settings-new-box-{}", label.to_lowercase())),
                    label,
                    tip,
                    on,
                    click: Box::new(move |_: &mut Window, cx: &mut App| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_new_thread_box_bottom(value, cx));
                        }
                        cx.refresh_windows();
                    }),
                }
            }),
            cx,
        )
    }

    fn appearance_looks_and_themes(
        &self,
        cx: &mut Context<Self>,
    ) -> (AnyElement, AnyElement, &'static str) {
        let app = self.app.clone();
        let current = style::appearance();
        let palette_now = style::palette_choice();
        // A dark-only theme leaves Look's other choices saved but unused
        // until the theme changes, so they're drawn dimmed.
        let dark_only = palette_now.dark_only();
        let looks = h_flex()
            .gap(px(14.))
            .children(style::Appearance::ALL.into_iter().map(|choice| {
                let app = app.clone();
                let tip = match choice {
                    style::Appearance::System => APPEARANCE_TIP,
                    style::Appearance::Light => "Always light, whatever the system is set to",
                    style::Appearance::Dark => "Always dark, whatever the system is set to",
                };
                let dim = dark_only && choice != style::Appearance::Dark;
                look_tile(
                    choice,
                    choice == current,
                    dim,
                    tip,
                    cx,
                    move |_, window, cx| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_appearance(choice, window, cx));
                        }
                    },
                )
            }));
        let tiles =
            h_flex()
                .gap(px(10.))
                .items_start()
                .children(style::Palette::ALL.into_iter().map(|choice| {
                    let app = app.clone();
                    theme_tile(choice, choice == palette_now, cx, move |_, window, cx| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_palette(choice, window, cx));
                        }
                    })
                }));
        let theme_help = match palette_now {
            style::Palette::Stock => "Stock is the usual look. Harbor and Squall bring their own colours for everything, code and the Terminal included.",
            style::Palette::Harbor => "Harbor has a light and a dark side and follows the choice above.",
            style::Palette::Squall => "Squall is always dark, so the other looks above are dimmed while it's on.",
        };
        let themes = v_flex()
            .gap(px(8.))
            .child(div().text_size(px(13.)).line_height(px(17.)).child("Theme"))
            .child(tiles)
            .child(
                div()
                    .text_size(px(12.))
                    .line_height(px(16.))
                    .text_color(style::secondary_text(cx))
                    .child(theme_help),
            );
        (
            div()
                .px(px(ROW_INSET))
                .pt(px(12.))
                .pb(px(10.))
                .child(looks)
                .into_any_element(),
            div()
                .px(px(ROW_INSET))
                .pt(px(8.))
                .pb(px(10.))
                .child(themes)
                .into_any_element(),
            theme_help,
        )
    }

    /// The appearance is this app's own, so it's here while the runner's away
    /// too. Light or dark as pictures, then the accent, spacing, text size
    /// and font (Mike picked these from three directions, 17 Nov). Each
    /// changes every window as it's clicked.
    fn appearance_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let app = self.app.clone();
        let (looks_row, themes_row, theme_help) = self.appearance_looks_and_themes(cx);
        let accent_now = style::accent_choice();
        let accents =
            h_flex()
                .gap(px(8.))
                .items_center()
                .children(style::Accent::ALL.into_iter().map(|choice| {
                    let app = app.clone();
                    accent_dot(choice, choice == accent_now, cx, move |_, window, cx| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_accent(choice, window, cx));
                        }
                    })
                }));
        let compact = style::compact();
        let spacing = segmented(
            [
                ("Roomy", "More room between rows and turns", !compact, false),
                (
                    "Compact",
                    "Rows and turns closer together, so more fit",
                    compact,
                    true,
                ),
            ]
            .map(|(label, tip, on, value)| {
                let app = app.clone();
                Segment {
                    id: SharedString::from(format!("settings-spacing-{}", label.to_lowercase())),
                    label,
                    tip,
                    on,
                    click: Box::new(move |window: &mut Window, cx: &mut App| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_compact(value, window, cx));
                        }
                    }),
                }
            }),
            cx,
        );
        // The zoom (⌘= and ⌘-) at three of its steps; one between them
        // lights whichever side it's on.
        let zoom = style::zoom_percent();
        let text_size = segmented(
            [
                (
                    "Smaller",
                    "Text and everything else a step smaller (90%)",
                    zoom < 100,
                    90,
                ),
                ("Normal", "Text at its usual size (100%)", zoom == 100, 100),
                (
                    "Larger",
                    "Text and everything else a step larger (110%)",
                    zoom > 100,
                    110,
                ),
            ]
            .map(|(label, tip, on, percent)| {
                let app = app.clone();
                Segment {
                    id: SharedString::from(format!("settings-text-size-{}", label.to_lowercase())),
                    label,
                    tip,
                    on,
                    click: Box::new(move |window: &mut Window, cx: &mut App| {
                        if let Some(app) = app.upgrade() {
                            app.update(cx, |app, cx| app.set_zoom(percent, window, cx));
                        }
                        // set_zoom redraws the window it's given, this one.
                        cx.refresh_windows();
                    }),
                }
            }),
            cx,
        );
        let box_place = self.new_box_choice(cx);
        let color_icons = self.color_model_icons_switch(cx);
        let (font_title, font) = self.appearance_font_picker();
        filtered_section(
            "settings-appearance-section",
            "Appearance",
            if cfg!(target_os = "macos") {
                "How Threadbear looks, for Threadbear only. Same as the Mac follows System Settings > Appearance, and the first accent is the Mac's own, or the theme's when one is on. Text size is the same as View > Zoom (⌘= and ⌘-). New thread box puts the message box on a new thread in the middle of the window, or near the bottom so it grows upwards as you type. Color model icons draws the provider logos in colour instead of monochrome. The bear colours are Wayne Sutton's, from his fork."
            } else if cfg!(target_os = "windows") {
                "How Threadbear looks, for Threadbear only. Same as Windows follows Settings > Personalization > Colors. Text size is the same as View > Zoom (Ctrl+= and Ctrl+-). New thread box puts the message box on a new thread in the middle of the window, or near the bottom so it grows upwards as you type. Color model icons draws the provider logos in colour instead of monochrome. The bear colours are Wayne Sutton's, from his fork."
            } else {
                "How Threadbear looks, for Threadbear only. Text size is the same as View > Zoom (Ctrl+= and Ctrl+-). New thread box puts the message box on a new thread in the middle of the window, or near the bottom so it grows upwards as you type. Color model icons draws the provider logos in colour instead of monochrome. The bear colours are Wayne Sutton's, from his fork."
            },
            "change any of it for you.",
            search,
            vec![
                (
                    &[
                        "Same as the Mac",
                        "Same as Windows",
                        "Same as the system",
                        "Light",
                        "Dark",
                        APPEARANCE_TIP,
                        "Always light, whatever the system is set to",
                        "Always dark, whatever the system is set to",
                    ],
                    looks_row,
                ),
                (
                    &["Theme", "Stock", "Harbor", "Squall", theme_help],
                    themes_row,
                ),
                (
                    &[
                        "Accent", "colour", "color", "Bear", "Honey", "Forest", "Berry", "Slate",
                        "Plum", "Ember",
                    ],
                    row("Accent", accents, cx),
                ),
                (
                    &[
                        "Spacing",
                        "Roomy",
                        "Compact",
                        "More room between rows and turns",
                        "Rows and turns closer together, so more fit",
                    ],
                    row("Spacing", spacing, cx),
                ),
                (
                    &[
                        "Text size",
                        "Zoom",
                        "Smaller",
                        "Normal",
                        "Larger",
                        "Text and everything else a step smaller (90%)",
                        "Text at its usual size (100%)",
                        "Text and everything else a step larger (110%)",
                    ],
                    row("Text size", text_size, cx),
                ),
                (&["Font", FONT_TIP, font_title], row("Font", font, cx)),
                (
                    &[
                        "New thread box",
                        "Middle",
                        "Bottom",
                        "The new-thread box sits in the middle and grows downwards as you type",
                        "The new-thread box sits near the bottom and grows upwards as you type",
                    ],
                    row("New thread box", box_place, cx),
                ),
                (
                    &[
                        "Color model icons",
                        "Colour model icons",
                        "Model icons",
                        "Claude",
                        "Codex",
                        "Cursor",
                        "OpenCode",
                        "Grok",
                        "Gemini",
                        "toggle",
                        "switch",
                        "Show provider logos for Claude, Codex, Cursor, OpenCode, Grok and Gemini in colour",
                    ],
                    row("Color model icons", color_icons, cx),
                ),
            ],
            cx,
        )
    }

    /// Font picker menu for Appearance.
    fn appearance_font_picker(&self) -> (&'static str, AnyElement) {
        let font_now = style::font_choice();
        let font_app = self.app.clone();
        let font_menu = crate::popup_host::dropdown_button(
            "settings-font",
            Button::new("settings-font")
                .label(font_now.title())
                .small()
                .secondary()
                .dropdown_caret(true)
                .tooltip(FONT_TIP),
            px(180.),
            move |menu: PopupMenu, owner_handle, _, _| {
                let mut menu = menu;
                for choice in style::Font::ALL {
                    let app = font_app.clone();
                    menu = menu.item(
                        PopupMenuItem::new(choice.title())
                            .checked(choice == font_now)
                            .on_click(move |_, _, cx| {
                                let app = app.clone();
                                cx.defer(move |cx| {
                                    let _ = owner_handle.update(cx, |_, owner_w, cx| {
                                        if let Some(app) = app.upgrade() {
                                            app.update(cx, |app, cx| {
                                                app.set_font(choice, owner_w, cx)
                                            });
                                        }
                                    });
                                });
                            }),
                    );
                }
                menu
            },
        );
        let font = div()
            .id("settings-font-holder")
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(FONT_TIP)
            .flex_none()
            .child(font_menu)
            .into_any_element();
        (font_now.title(), font)
    }

    /// Panels: whether a press held on a panel's background picks it up, or
    /// only one on its title or tab (`panelBackgroundDrag`, off to begin
    /// with); and whether a PR link opens as a panel beside the thread
    /// (`prsInPane`, on to begin with).
    fn panels_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let on = self
            .app
            .upgrade()
            .is_some_and(|a| a.read(cx).settings.panel_background_drag());
        let drag = self.switch(
            "settings-panel-background-drag",
            on,
            "Press and hold anywhere on a panel to move it, not just on its title or tab",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.set_panel_background_drag(on, cx))
                    .ok();
            },
        );
        let prs = self.switch(
            "settings-prs-in-pane",
            crate::reply_links::prs_in_pane(),
            "Open a pull request link as a panel beside the thread",
            cx,
            |_, on, cx| {
                crate::reply_links::set_prs_in_pane(on);
                cx.refresh_windows();
            },
        );
        filtered_section(
            "settings-panels",
            "Panels",
            "To move a panel, drag its title or tab. With Move panels by their background on, pressing and holding anywhere on a panel picks it up too. A panel with its title hidden can always be moved that way, as it has nothing else to drag it by. With Open pull requests in the pane off, a PR link opens like any other web link.",
            "change it for you.",
            search,
            vec![
                (
                    &[
                        "Move panels by their background",
                        "Press and hold anywhere on a panel to move it, not just on its title or tab",
                        "toggle",
                        "switch",
                    ],
                    row("Move panels by their background", drag, cx),
                ),
                (
                    &[
                        "Open pull requests in the pane",
                        "Open a pull request link as a panel beside the thread",
                        "PR",
                        "toggle",
                        "switch",
                    ],
                    row("Open pull requests in the pane", prs, cx),
                ),
            ],
            cx,
        )
    }

    /// Whether Show window and Select on page put the page's window beside
    /// this one (`browserBeside`, off to begin with).
    fn browser_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let on = self
            .app
            .upgrade()
            .is_some_and(|a| a.read(cx).settings.browser_beside());
        let switch = self.switch(
            "settings-browser-beside",
            on,
            "Open an agent's page beside this window, narrowing this window if it leaves no room, and come back here after picking from it",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.set_browser_beside(on, cx))
                    .ok();
            },
        );
        filtered_section(
            "settings-browser",
            "Browser",
            "With this on, Show window and Select on page put the page's window next to Threadbear's, on the side with more room, and Threadbear comes back to the front on the thread you picked for. Move or resize the page's window and it opens that way from then on. Only windows in the agents' own browser are moved, never your own Chrome's.",
            "change it for you.",
            search,
            vec![(
                &[
                    "Open pages beside Threadbear",
                    "Open an agent's page beside this window, narrowing this window if it leaves no room, and come back here after picking from it",
                    "Show window",
                    "Select on page",
                    "toggle",
                    "switch",
                ],
                row("Open pages beside Threadbear", switch, cx),
            )],
            cx,
        )
    }

    /// `PlanFirstToggle`: whether Shift-Tab turns Plan first on and off.
    /// Its key, `turnModesEnabled`, is from when Shift-Tab also stepped
    /// through Ask, so the setting carries over.
    fn turn_modes_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let on = self
            .app
            .upgrade()
            .is_none_or(|a| a.read(cx).settings.turn_modes_enabled());
        let switch = self.switch(
            "settings-turn-modes",
            on,
            "Shift-Tab in the message box turns Plan first on and off",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| {
                        app.settings.saved.turn_modes_enabled = Some(on);
                        app.save_settings_soon(cx);
                        cx.notify();
                    })
                    .ok();
            },
        );
        filtered_section(
            "settings-turn-modes",
            "Shift-Tab",
            "Shift-Tab in the message box turns Plan first on (the agent reads and plans, changes nothing, and puts its plan to you on a card to approve or send back; the plan is also saved in the thread's plans/ folder, named for the date and project, and opens beside the thread) and off again, back to the access the thread had. Turning this off takes Shift-Tab back to what it did before; Plan first stays in the access menu.",
            "explain or change what Plan first does.",
            search,
            vec![(
                &[
                    "Use Shift-Tab for Plan first",
                    "Shift-Tab in the message box turns Plan first on and off",
                    "toggle",
                    "switch",
                ],
                row("Use Shift-Tab for Plan first", switch, cx),
            )],
            cx,
        )
    }

    /// `SlashReturn`'s switch: whether Return in the slash palette sends the
    /// command at once, or puts it in the box for the next Return to send.
    fn slash_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let on = self
            .app
            .upgrade()
            .is_some_and(|a| a.read(cx).settings.slash_return_runs());
        let switch = self.switch("settings-slash-return-runs", on, "Off: Return puts the command in the box and the next Return sends it, so a new thread doesn't start by surprise. The Run button always sends", cx, |this, on, cx| {
            this.app
                .update(cx, |app, cx| {
                    app.settings.saved.slash_return_runs = Some(on);
                    app.save_settings_soon(cx);
                })
                .ok();
        });
        let full = self.app.upgrade().is_none_or(|a| {
            a.read(cx)
                .settings
                .saved
                .inline_skill_palette
                .unwrap_or(true)
        });
        let skills = self.switch("settings-inline-skill-palette", full, "Use the full palette for a /skill inside a message. Off shows a small skill list instead", cx, |this, on, cx| {
            this.app.update(cx, |app, cx| {
                app.settings.saved.inline_skill_palette = Some(on);
                app.save_settings_soon(cx);
            }).ok();
        });
        filtered_section(
            "settings-slash",
            "Slash commands",
            "Typing / in the message box opens the slash palette: every command and skill, with a search field, categories you can step through with the left and right arrows, and Esc or its X to close. Return puts the picked command in the box, and the next Return sends it; turn on Return sends a command right away to skip that step (the Run button always sends).",
            "change what the slash palette lists or how it looks.",
            search,
            vec![
                (
                    &[
                        "Return sends a command right away",
                        "Off: Return puts the command in the box and the next Return sends it, so a new thread doesn't start by surprise. The Run button always sends",
                        "toggle",
                        "switch",
                    ],
                    row("Return sends a command right away", switch, cx),
                ),
                (
                    &[
                        "Use full palette for skills inside a message",
                        "Use the full palette for a /skill inside a message. Off shows a small skill list instead",
                        "toggle",
                        "switch",
                    ],
                    row("Use full palette for skills inside a message", skills, cx),
                ),
            ],
            cx,
        )
    }

    /// Experiments: Notes first, since it's kept on this Mac and the runner
    /// doesn't list it, then the runner's experiments. Shown even while the
    /// runner's away, so Notes stays there.
    fn experiments_section(
        &mut self,
        experiments: &[Experiment],
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let mut rows: Vec<(Vec<String>, AnyElement)> = vec![(
            vec![
                "Notes".into(),
                "Show Notes in the bar on the left".into(),
                "Notes (in the bar on the left, ⌘6) are yours alone: kept on this Mac, each encrypted with a key kept beside Threadbear's other secrets, and never sent to the runner, an agent, your phone or the website. Hiding Notes keeps them; turn it back on to see them again.".into(),
                "toggle".into(),
                "switch".into(),
            ],
            self.notes_row(cx),
        )];
        rows.extend(experiments.iter().map(|e| {
            let (id, on) = (e.id.clone(), e.on);
            let tip = if on {
                format!("Turn {} off", e.name)
            } else {
                format!("Try {}", e.name)
            };
            let about = experiment_about(&e.does);
            let switch = self.switch_owned(
                format!("settings-experiment-{id}"),
                on,
                tip.clone(),
                cx,
                move |this, on, cx| this.update(json!({ "experiments": { id.clone(): on } }), cx),
            );
            let label = h_flex()
                .gap(px(6.))
                .items_center()
                .child(e.name.clone())
                .when(!e.does.is_empty(), |s| {
                    s.child(info_tip(
                        SharedString::from(format!("experiment-{}", e.id)),
                        about.clone(),
                        cx,
                    ))
                });
            (
                vec![
                    e.name.clone(),
                    e.id.clone(),
                    about,
                    tip,
                    "toggle".into(),
                    "switch".into(),
                ],
                row_with(label.into_any_element(), switch, cx),
            )
        }));
        filtered_owned_section(
            "settings-experiments",
            "Experiments",
            "New features still being tried out. Turn one on to try it, and off again whenever you like. Once one has proved itself it becomes a standard part of Threadbear and its switch goes. The ⓘ beside each says what it does.",
            "explain an experiment, or turn one on or off for you.",
            search,
            rows,
            cx,
        )
    }

    /// Show Notes (notes_page.rs), as the first row of Experiments: the
    /// bar's button and ⌘6. Off puts the page away and keeps the notes.
    fn notes_row(&mut self, cx: &mut Context<Self>) -> AnyElement {
        let on = self.app.upgrade().is_none_or(|a| a.read(cx).notes_shown());
        let switch = self.switch(
            "settings-show-notes",
            on,
            "Show Notes in the bar on the left",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.set_notes_shown(on, cx))
                    .ok();
            },
        );
        let label = h_flex()
            .gap(px(6.))
            .items_center()
            .child("Notes")
            .child(info_tip(
                "experiment-notes",
                "Notes (in the bar on the left, ⌘6) are yours alone: kept on this Mac, each encrypted with a key kept beside Threadbear's other secrets, and never sent to the runner, an agent, your phone or the website. Hiding Notes keeps them; turn it back on to see them again.",
                cx,
            ));
        row_with(label.into_any_element(), switch, cx)
    }

    /// Look (`LookSettings`): Customize on the Librarian, Scheduled and
    /// Projects pages, and a background picture in the main window. All kept
    /// on this Mac, off until turned on, and never sent anywhere.
    fn look_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        use crate::looks::Page;
        let app = self.app.upgrade()?;
        let mut rows: Vec<(&[&str], AnyElement)> = vec![];
        for (page, label, tip, terms) in [
            (
                Page::Librarian,
                "Customize the Librarian page",
                "Add Customize to the Librarian page: its picture, a background, the layout, and what shows",
                &[
                    "Customize the Librarian page",
                    "Add Customize to the Librarian page: its picture, a background, the layout, and what shows",
                    "toggle",
                    "switch",
                ][..],
            ),
            (
                Page::Scheduled,
                "Customize the Scheduled page",
                "Add Customize to the Scheduled page: its picture, a background, the layout, and what shows",
                &[
                    "Customize the Scheduled page",
                    "Add Customize to the Scheduled page: its picture, a background, the layout, and what shows",
                    "toggle",
                    "switch",
                ][..],
            ),
            (
                Page::Projects,
                "Customize the Projects page",
                "Add Customize to the Projects page: a picture of yours, a background, the layout, and what each card shows",
                &[
                    "Customize the Projects page",
                    "Add Customize to the Projects page: a picture of yours, a background, the layout, and what each card shows",
                    "toggle",
                    "switch",
                ][..],
            ),
        ] {
            let on = app.read(cx).customizable(page);
            let switch = self.switch_owned(format!("settings-look-{}", page.name()), on, tip.to_owned(), cx, move |this, on, cx| {
                this.app.update(cx, |app, cx| app.set_customizable(page, on, cx)).ok();
            });
            rows.push((terms, row(label, switch, cx)));
        }
        let background = app.read(cx).main_background();
        let bg_terms: &[&str] = &[
            "Background picture in the main window",
            "A photo or animated GIF of yours behind new threads",
            "Show behind open threads too",
            "Off, only a new thread has it. On, every thread's transcript sits over it",
            "Picture",
            "Dim",
            "Focus",
            "wallpaper",
            "toggle",
            "switch",
        ];
        let switch = self.switch(
            "settings-look-main",
            background.on,
            "A photo or animated GIF of yours behind new threads",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| app.edit_main_background(cx, |b| b.on = on))
                    .ok();
            },
        );
        rows.push((
            bg_terms,
            row("Background picture in the main window", switch, cx),
        ));
        if background.on {
            let made = app.update(cx, |app, cx| {
                app.background_rows(
                    crate::looks::Slot::Main,
                    background.file.as_deref(),
                    background.dim,
                    background.focus,
                    false,
                    cx,
                )
            });
            let mut made = made.into_iter();
            if let Some(picture) = made.next() {
                rows.push((bg_terms, row_with(div().into_any_element(), picture, cx)));
            }
            if background.file.is_some() {
                let everywhere = self.switch(
                    "settings-look-everywhere",
                    background.everywhere,
                    "Off, only a new thread has it. On, every thread's transcript sits over it",
                    cx,
                    |this, on, cx| {
                        this.app
                            .update(cx, |app, cx| {
                                app.edit_main_background(cx, |b| b.everywhere = on)
                            })
                            .ok();
                    },
                );
                rows.push((
                    bg_terms,
                    row("Show behind open threads too", everywhere, cx),
                ));
            }
            for rest in made {
                rows.push((bg_terms, row_with(div().into_any_element(), rest, cx)));
            }
        }
        filtered_section(
            "settings-look",
            "Look",
            "Customize the Librarian page adds Customize at the top right of the Librarian page: change or remove the bear, put a photo behind the page, move each part to the top, middle or bottom, hide parts and numbers, and show your GitHub activity. Customize the Scheduled page does the same for the Scheduled page: its picture, a background photo, and the picture, title and numbers each at the top, middle or bottom, or hidden. Customize the Projects page adds a picture of your own (it has none as it ships), a background photo, the title and search and the cards each at the top, middle or bottom, or hidden, and what each card shows. Turning any of them off puts its page back as it ships and keeps your changes for next time. Background picture puts a photo of yours (choose one, or drop it on the Picture row from Finder) behind a new thread in the main window, or behind every thread, faded so text stays readable in light and dark. A background can be an animated GIF, which plays (and holds still with Reduce Motion on). Pictures are copied into Threadbear's data folder and never sent anywhere.",
            "change the Librarian, Scheduled or Projects page, or the background, for you.",
            search,
            rows,
            cx,
        )
    }

    /// `QuitPrompt`'s switch: ticking Don't ask again turns it off, and this
    /// turns it back on.
    fn quitting_section(&mut self, search: &str, cx: &mut Context<Self>) -> Option<AnyElement> {
        let on = self
            .app
            .upgrade()
            .is_none_or(|a| a.read(cx).settings.asks_before_quitting());
        let switch = self.switch(
            "settings-ask-before-quitting",
            on,
            "Ask to confirm when you quit Threadbear",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| {
                        app.settings.saved.ask_before_quitting = Some(on);
                        app.save_settings_soon(cx);
                    })
                    .ok();
            },
        );
        filtered_section(
            "settings-quitting",
            "Quitting",
            "Quit Threadbear (⌘Q or the Threadbear menu) asks first, so a stray ⌘Q doesn't close the app. Ticking Don't ask again turns this off; turn it back on here. Your threads keep running on the runner while the app is closed.",
            "change it for you.",
            search,
            vec![(
                &[
                    "Ask before quitting",
                    "Ask to confirm when you quit Threadbear",
                    "⌘Q",
                    "toggle",
                    "switch",
                ],
                row("Ask before quitting", switch, cx),
            )],
            cx,
        )
    }

    /// The ding when a thread finishes (ding.rs): on or off, which, how loud.
    fn notifications_section(
        &mut self,
        search: &str,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let (on, ding) = self.app.upgrade().map_or((false, Ding::default()), |a| {
            let s = &a.read(cx).settings;
            (s.ding_on(), s.ding())
        });
        let switch = self.switch(
            "settings-ding",
            on,
            "A soft ding when a thread is done and ready for you",
            cx,
            |this, on, cx| {
                this.app
                    .update(cx, |app, cx| {
                        app.settings.saved.completion_sound = Some(on);
                        app.save_settings_soon(cx);
                        if on {
                            crate::ding::play(app.settings.ding(), app.settings.ding_volume());
                        }
                    })
                    .ok();
            },
        );
        let app = self.app.clone();
        let picker = crate::popup_host::dropdown_button(
            "settings-ding-sound",
            Button::new("settings-ding-sound")
                .label(ding.title())
                .small()
                .secondary()
                .dropdown_caret(true)
                .tooltip("Which ding plays"),
            px(160.),
            move |menu: PopupMenu, _, _, _| {
                let mut menu = menu;
                for choice in Ding::ALL {
                    let app = app.clone();
                    menu = menu.item(
                        PopupMenuItem::new(choice.title())
                            .checked(choice == ding)
                            .on_click(move |_, _, cx| {
                                app.update(cx, |app, cx| {
                                    app.settings.saved.completion_sound_ding =
                                        Some(choice.name().to_owned());
                                    app.save_settings_soon(cx);
                                    crate::ding::play(choice, app.settings.ding_volume());
                                })
                                .ok();
                            }),
                    );
                }
                menu
            },
        );
        let volume = h_flex()
            .gap(px(8.))
            .items_center()
            .child(
                div()
                    .id("settings-ding-volume")
                    .test_support()
                    .a11y_role(Role::GenericContainer)
                    .aria_label("How loud the ding is")
                    .w(px(180.))
                    .tip("How loud the ding is")
                    .child(Slider::new(&self.volume).horizontal()),
            )
            .child(self.button(
                "settings-ding-play",
                "Play",
                "Hear the ding",
                cx,
                |this, _, cx| {
                    if let Some(app) = this.app.upgrade() {
                        let s = &app.read(cx).settings;
                        crate::ding::play(s.ding(), s.ding_volume());
                    }
                },
            ));
        filtered_section(
            "settings-notifications",
            "Notifications",
            "A soft ding when a thread finishes working: its reply is done, it's waiting for your answer, or it hit an error. It plays wherever you are, even in another app, and stays quiet for a thread you stopped yourself. Notifications themselves are in System Settings > Notifications.",
            "change when the ding plays.",
            search,
            vec![
                (
                    &[
                        "Play a sound when a thread finishes",
                        "A soft ding when a thread is done and ready for you",
                        "ding",
                        "toggle",
                        "switch",
                    ],
                    row("Play a sound when a thread finishes", switch, cx),
                ),
                (
                    &["Sound", "Which ding plays", ding.title(), "ding"],
                    row("Sound", div().id("settings-ding-sound-holder").test_support().a11y_role(Role::GenericContainer).aria_label("Which ding plays").child(picker), cx),
                ),
                (
                    &["Volume", "How loud the ding is", "Play", "Hear the ding"],
                    row("Volume", volume, cx),
                ),
            ],
            cx,
        )
    }

    /// `InstructionsSection`: the box, or, when the file was changed outside
    /// Settings, what it holds with Use These and Clear.
    fn instructions_section(
        &mut self,
        search: &str,
        _window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        let current = self.app.upgrade()?.read(cx).standing_instructions.clone()?;
        let about = "Threadbear gives these to every thread's agent in every session, on every login, Claude and Codex alike. A chat that's already going hears a change before your next message.";
        if !general_matches(
            search,
            &[
                "Instructions",
                "Standing instructions",
                "What every thread's agent should always keep in mind",
                &current.text,
                about,
            ],
        ) {
            return None;
        }
        let secondary = style::secondary_text(cx);
        let body: AnyElement = if current.outside {
            let reviewed = self
                .reviewed
                .clone()
                .unwrap_or_else(|| current.text.clone());
            let newer = current.text != reviewed;
            let empty = reviewed.is_empty();
            let shown = if empty {
                "The file is gone, or can't be read.".to_owned()
            } else {
                reviewed.clone()
            };
            let (use_text, file_text) = (reviewed, current.text);
            let mut buttons = h_flex().gap(px(8.)).items_center();
            if self.resolving {
                buttons = buttons.child(Spinner::new().with_size(px(12.)).color(secondary));
            }
            if newer {
                buttons = buttons.child(self.button(
                    "settings-instructions-newer",
                    "Show Newer Version",
                    "The file has changed again. Show what it holds now",
                    cx,
                    move |this, _, cx| {
                        this.reviewed = Some(file_text.clone());
                        cx.notify();
                    },
                ));
            }
            buttons = buttons
                .child(div().flex_1())
                .child(self.button(
                    "settings-instructions-clear",
                    "Clear",
                    "Delete these, so agents are given no standing instructions",
                    cx,
                    |this, _, cx| this.resolve_outside(String::new(), cx),
                ))
                .child(
                    div()
                        .id("settings-instructions-use")
                        .test_support()
                        .a11y_role(Role::GenericContainer)
                        .aria_label("Give every agent exactly the text shown here")
                        .child(
                            Button::new("settings-instructions-use-button")
                                .label("Use These")
                                .small()
                                .secondary()
                                .disabled(empty || self.resolving)
                                .tooltip("Give every agent exactly the text shown here")
                                .on_click(cx.listener(move |this, _, _, cx| {
                                    this.resolve_outside(use_text.clone(), cx)
                                })),
                        ),
                );
            v_flex()
                .gap(px(8.))
                .p(px(12.))
                .child(
                    h_flex()
                        .gap(px(6.))
                        .items_start()
                        .text_size(px(13.))
                        .line_height(px(17.))
                        .text_color(style::needs_you_text(cx))
                        .child(icons::symbol("exclamationmark.triangle").with_size(px(13.)))
                        .child(div().flex_1().child("Something other than Settings changed these, so agents aren't being given them.")),
                )
                .child(div().id("settings-instructions-file").max_h(px(160.)).overflow_y_scroll().text_size(px(13.)).line_height(px(17.)).when(empty, |s| s.text_color(secondary)).child(shown))
                .when_some(self.resolve_error.clone(), |s, e| s.child(div().text_size(px(11.)).text_color(style::failed(cx)).child(e)))
                .child(buttons)
                .into_any_element()
        } else {
            v_flex()
                .gap(px(6.))
                .p(px(12.))
                .child(
                    div()
                        .id("settings-instructions")
                        .test_support()
                        .a11y_role(Role::GenericContainer)
                        .aria_label("What every thread's agent should always keep in mind")
                        .child(
                            Textarea::new(&self.instructions)
                                .h(px(120.))
                                .appearance(false),
                        ),
                )
                .when_some(self.instructions_status.clone(), |s, status| {
                    s.child(div().text_size(px(11.)).text_color(secondary).child(status))
                })
                .into_any_element()
        };
        Some(section_with_body(
            "settings-instructions-section",
            "Instructions",
            "Threadbear gives these to every thread's agent in every session, on every login, Claude and Codex alike. A chat that's already going hears a change before your next message.",
            "draft some for you to paste here. Agents can't change them themselves: only what's saved here is given to them.",
            body,
            cx,
        ))
    }

    fn render_models(
        &mut self,
        settings: Option<&RunnerSettings>,
        cx: &mut Context<Self>,
    ) -> Vec<AnyElement> {
        let Some(settings) = settings else {
            return vec![plain_note(&waiting_text(&self.app, cx), cx)];
        };
        let mut sections = Vec::new();
        if let Some(app) = self.app.upgrade() {
            let logins = app.read(cx).logins.clone();
            if let Some(defaults_section) = self.default_models_section(settings, &logins, cx) {
                sections.push(defaults_section);
            }
            if settings.pool_supported {
                let small = app.read(cx).small_job_providers();
                let pools: Vec<(String, String, Option<String>, String)> = logins
                    .pools
                    .iter()
                    .filter(|pool| {
                        pool.account_ids.iter().any(|id| {
                            logins
                                .account(id)
                                .is_some_and(|a| small.iter().any(|p| p == a.provider_id()))
                        })
                    })
                    .map(|pool| {
                        let provider = pool
                            .account_ids
                            .iter()
                            .find_map(|id| logins.account(id))
                            .map_or("claude", |a| a.provider_id())
                            .to_owned();
                        (
                            pool.id.clone(),
                            pool.title.clone(),
                            pool.icon.clone().filter(|i| !i.is_empty()),
                            provider,
                        )
                    })
                    .collect();
                let set = settings.pool.clone();
                // The pool's own icon, else its logins' provider's mark (`Pools.symbol`).
                let face: Option<AnyElement> = set
                    .as_ref()
                    .and_then(|id| pools.iter().find(|p| &p.0 == id))
                    .map(|(_, _, icon, provider)| match icon {
                        Some(symbol) => icons::symbol(symbol).with_size(px(14.)).into_any_element(),
                        None => {
                            icons::provider_icon(provider, px(14.), style::secondary_text(cx), cx)
                        }
                    });
                let label = match &set {
                    Some(id) => pools.iter().find(|p| &p.0 == id).map_or_else(
                        || format!("{id}, which has no small-job login"),
                        |p| p.1.clone(),
                    ),
                    None => "None".to_owned(),
                };
                let mut choices: Vec<(String, bool, Value)> = pools
                    .iter()
                    .map(|(id, title, _, _)| {
                        (
                            title.clone(),
                            set.as_deref() == Some(id.as_str()),
                            json!({ "models": { "pool": id } }),
                        )
                    })
                    .collect();
                choices.push((
                    "None".into(),
                    set.is_none(),
                    json!({ "models": { "pool": Value::Null } }),
                ));
                let menu = self.menu_with_face(
                    "settings-small-jobs",
                    label,
                    face,
                    "Which pool's logins write titles and do the librarian's work",
                    choices,
                    cx,
                );
                let small_jobs = section(
                    "settings-small-jobs-section",
                    "Small jobs",
                    "Titles and the librarian run on one of this pool's logins, trying providers in order (Claude uses Haiku, then Codex and other small-job providers when out of room), and count towards its usage. When every login is out of room they wait. None turns them off.",
                    "change this or its provider order. Your agent edits them in runner.json.",
                    vec![row("Run on", menu, cx)],
                    cx,
                );
                if let Some(order) = self.small_jobs_provider_order(settings, &logins, &small, cx) {
                    sections.push(
                        v_flex()
                            .gap(px(20.))
                            .child(small_jobs)
                            .child(order)
                            .into_any_element(),
                    );
                } else {
                    sections.push(small_jobs);
                }
            }
        }
        let secondary = style::secondary_text(cx);
        let mut rows: Vec<AnyElement> = Vec::new();
        if settings.private_folders.is_empty() {
            rows.push(row_with(
                div()
                    .text_color(secondary)
                    .child("None yet")
                    .into_any_element(),
                div().into_any_element(),
                cx,
            ));
        }
        for folder in &settings.private_folders {
            let rest: Vec<String> = settings
                .private_folders
                .iter()
                .filter(|f| *f != folder)
                .cloned()
                .collect();
            let remove = self.icon_button(
                format!("settings-private-remove-{folder}"),
                "minus.circle",
                "Stop keeping this folder private",
                cx,
                move |this, _, cx| {
                    this.update(json!({ "models": { "privateFolders": rest.clone() } }), cx)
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
        let current = settings.private_folders.clone();
        let add = self.button(
            "settings-private-add",
            "Add Folder…",
            "Keep a folder's threads from ever being sent for titles and other small jobs",
            cx,
            move |this, window, cx| this.add_private_folders(current.clone(), window, cx),
        );
        rows.push(row_with(
            h_flex().child(add).into_any_element(),
            div().into_any_element(),
            cx,
        ));
        sections.push(section(
            "settings-private-folders",
            "Private folders",
            "Nothing from threads in these folders, or in folders inside them, is sent for titles and other small jobs.",
            "add several at once. Your agent keeps them in runner.json.",
            rows,
            cx,
        ));
        sections
    }

    // Controls.

    fn button(
        &self,
        id: &'static str,
        label: &'static str,
        tip: &'static str,
        cx: &mut Context<Self>,
        action: impl Fn(&mut Self, &mut Window, &mut Context<Self>) + 'static,
    ) -> AnyElement {
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip)
            .flex_none()
            .child(
                Button::new(id)
                    .label(label)
                    .small()
                    .secondary()
                    .tooltip(tip)
                    .on_click(cx.listener(move |this, _, window, cx| action(this, window, cx))),
            )
            .into_any_element()
    }

    fn button_owned(
        &self,
        id: &'static str,
        label: &'static str,
        tip: String,
        cx: &mut Context<Self>,
        action: impl Fn(&mut Self, &mut Window, &mut Context<Self>) + 'static,
    ) -> AnyElement {
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip.clone())
            .flex_none()
            .child(
                Button::new(id)
                    .label(label)
                    .small()
                    .secondary()
                    .tooltip(tip)
                    .on_click(cx.listener(move |this, _, window, cx| action(this, window, cx))),
            )
            .into_any_element()
    }

    fn icon_button_owned(
        &self,
        id: String,
        symbol: &'static str,
        tip: String,
        cx: &mut Context<Self>,
        action: impl Fn(&mut Self, &mut Window, &mut Context<Self>) + 'static,
    ) -> AnyElement {
        let (hover, secondary, fg) = (
            style::primary_opacity(cx, 0.08),
            style::secondary_text(cx),
            cx.theme().foreground,
        );
        crate::highlights::tipped(
            div()
                .id(SharedString::from(id))
                .flex_none()
                .size(px(22.))
                .rounded(px(5.))
                .flex()
                .items_center()
                .justify_center()
                .cursor_pointer()
                .text_color(secondary)
                .hover(move |s| s.bg(hover).text_color(fg)),
            tip,
        )
        .on_click(cx.listener(move |this, _: &ClickEvent, window, cx| action(this, window, cx)))
        .child(icons::symbol(symbol).with_size(px(13.)))
        .into_any_element()
    }

    fn icon_button(
        &self,
        id: String,
        symbol: &'static str,
        tip: &'static str,
        cx: &mut Context<Self>,
        action: impl Fn(&mut Self, &mut Window, &mut Context<Self>) + 'static,
    ) -> AnyElement {
        let (hover, secondary, fg) = (
            style::primary_opacity(cx, 0.08),
            style::secondary_text(cx),
            cx.theme().foreground,
        );
        crate::highlights::tipped(
            div()
                .id(SharedString::from(id))
                .flex_none()
                .size(px(22.))
                .rounded(px(5.))
                .flex()
                .items_center()
                .justify_center()
                .cursor_pointer()
                .text_color(secondary)
                .hover(move |s| s.bg(hover).text_color(fg)),
            tip,
        )
        .on_click(cx.listener(move |this, _: &ClickEvent, window, cx| action(this, window, cx)))
        .child(icons::symbol(symbol).with_size(px(13.)))
        .into_any_element()
    }

    fn switch(
        &self,
        id: &'static str,
        on: bool,
        tip: &'static str,
        cx: &mut Context<Self>,
        set: impl Fn(&mut Self, bool, &mut App) + 'static,
    ) -> AnyElement {
        self.switch_owned(id.to_owned(), on, tip.to_owned(), cx, set)
    }

    fn switch_owned(
        &self,
        id: String,
        on: bool,
        tip: String,
        cx: &mut Context<Self>,
        set: impl Fn(&mut Self, bool, &mut App) + 'static,
    ) -> AnyElement {
        let shown = tip.clone();
        let me = cx.entity().downgrade();
        let set = std::rc::Rc::new(set);
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip)
            .tip(shown)
            .flex_none()
            .child(
                crate::mac_switch::MacSwitch::new(SharedString::from(id), on).on_change(
                    move |on, _, cx| {
                        let set = set.clone();
                        me.update(cx, |this, cx| set(this, on, cx)).ok();
                    },
                ),
            )
            .into_any_element()
    }

    /// A pop-up menu: what's chosen, and the choices, each the change it
    /// sends (`settings.update`).
    fn menu(
        &self,
        id: &'static str,
        label: String,
        face: Option<Icon>,
        tip: &'static str,
        choices: Vec<(String, bool, Value)>,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        self.menu_owned(id.to_owned(), label, face, tip.to_owned(), choices, cx)
    }

    /// `menu`, taking an already-built face element (such as a colour provider
    /// logo) so `Button::icon`'s monochrome SVG isn't forced on it.
    fn menu_with_face(
        &self,
        id: &'static str,
        label: String,
        face: Option<AnyElement>,
        tip: &'static str,
        choices: Vec<(String, bool, Value)>,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let me = cx.entity().downgrade();
        let mut button = Button::new(SharedString::from(id))
            .accessibility_label(label.clone())
            .small()
            .secondary()
            .dropdown_caret(true)
            .tooltip(tip);
        if let Some(face) = face {
            button = button.child(face).child(label);
        } else {
            button = button.label(label);
        }
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip)
            .flex_none()
            // Through Mike's floating popup (popup_host.rs), like every other
            // dropdown, so the menu draws over native views.
            .child(crate::popup_host::dropdown_button(
                SharedString::from(id),
                button,
                px(180.),
                move |menu: PopupMenu, _, _, _| {
                    let mut menu = menu;
                    for (title, checked, change) in &choices {
                        let (me, change) = (me.clone(), change.clone());
                        menu = menu.item(
                            PopupMenuItem::new(title.clone())
                                .checked(*checked)
                                .on_click(move |_, _, cx| {
                                    let change = change.clone();
                                    me.update(cx, |this, cx| this.update(change, cx)).ok();
                                }),
                        );
                    }
                    menu
                },
            ))
            .into_any_element()
    }

    /// `menu`, for one whose id or tip is made up as it's drawn (a
    /// reviewer's row).
    fn menu_owned(
        &self,
        id: String,
        label: String,
        face: Option<Icon>,
        tip: String,
        choices: Vec<(String, bool, Value)>,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let me = cx.entity().downgrade();
        let mut button = Button::new(SharedString::from(id.clone()))
            .label(label)
            .small()
            .secondary()
            .dropdown_caret(true)
            .tooltip(tip.clone());
        if let Some(face) = face {
            button = button.icon(face);
        }
        div()
            .id(SharedString::from(format!("{id}-holder")))
            .test_support()
            .a11y_role(Role::GenericContainer)
            .aria_label(tip)
            .flex_none()
            .child(crate::popup_host::dropdown_button(
                SharedString::from(id),
                button,
                px(180.),
                move |menu: PopupMenu, _, _, _| {
                    let mut menu = menu;
                    for (title, checked, change) in &choices {
                        let (me, change) = (me.clone(), change.clone());
                        menu = menu.item(
                            PopupMenuItem::new(title.clone())
                                .checked(*checked)
                                .on_click(move |_, _, cx| {
                                    let change = change.clone();
                                    me.update(cx, |this, cx| this.update(change, cx)).ok();
                                }),
                        );
                    }
                    menu
                },
            ))
            .into_any_element()
    }
}

/// Why there are no runner settings to show yet (`settingsWaiting`).
fn waiting_text(app: &WeakEntity<Threadbear>, cx: &App) -> String {
    let Some(app) = app.upgrade() else {
        return "Not connected to the runner.".into();
    };
    let t = app.read(cx);
    if t.settings_unsupported() {
        "This runner is too old for settings. It gets them when it next updates.".into()
    } else if !t.connected() {
        "Not connected to the runner.".into()
    } else {
        "Loading…".into()
    }
}

/// `SettingsSection`: its title, with what it is and what to ask your agent
/// behind the ⓘ, over its rows in a rounded group.
// Full sync's ⓘ, kept here in one place so its wording is easy to change.
// The benefit first, then what goes up and what doesn't (docs/convex-backend.md, "Full sync").
// The runner reads sync.full when it starts, hence the last sentence.
const FULL_SYNC_ABOUT: &str = "Lets your phone, the website and your other machines show a thread's tool output and diffs, even when the machine that ran it is off.\n\nTool output, inputs and diffs go to your own Convex deployment, with secrets scrubbed out first, and are kept for 30 days. Screenshots, and tools reading things like .env files and keys, stay on this Mac. Scrubbing isn't a guarantee. A change takes effect when the runner next starts.";
const FULL_SYNC_ASK: &str = "explain what goes up, or turn it on or off for you.";

fn section(
    id: &'static str,
    title: &str,
    about: &str,
    ask: &str,
    rows: Vec<AnyElement>,
    cx: &App,
) -> AnyElement {
    section_with_body(id, title, about, ask, rows_with_dividers(rows, cx), cx)
}

/// A section of General whose rows filter down to the ones matching `search`.
/// If `search` matches the section's title or ⓘ text rather than a single row,
/// the whole section stays; when nothing in it matches, the section hides.
fn filtered_section(
    id: &'static str,
    title: &'static str,
    about: &str,
    ask: &'static str,
    search: &str,
    rows: Vec<(&[&str], AnyElement)>,
    cx: &App,
) -> Option<AnyElement> {
    if search.trim().is_empty() {
        let all = rows.into_iter().map(|(_, el)| el).collect();
        return Some(section(id, title, about, ask, all, cx));
    }
    let mut matched = Vec::new();
    let mut all = Vec::with_capacity(rows.len());
    for (terms, el) in rows {
        let mut haystacks = Vec::with_capacity(terms.len() + 1);
        haystacks.push(title);
        haystacks.extend_from_slice(terms);
        if general_matches(search, &haystacks) {
            matched.push(el);
        } else {
            all.push(el);
        }
    }
    if !matched.is_empty() {
        Some(section(id, title, about, ask, matched, cx))
    } else if general_matches(search, &[title, about]) {
        Some(section(id, title, about, ask, all, cx))
    } else {
        None
    }
}

fn filtered_owned_section(
    id: &'static str,
    title: &'static str,
    about: &str,
    ask: &'static str,
    search: &str,
    rows: Vec<(Vec<String>, AnyElement)>,
    cx: &App,
) -> Option<AnyElement> {
    if search.trim().is_empty() {
        let all = rows.into_iter().map(|(_, el)| el).collect();
        return Some(section(id, title, about, ask, all, cx));
    }
    let mut matched = Vec::new();
    let mut all = Vec::with_capacity(rows.len());
    for (terms, el) in rows {
        let mut haystacks: Vec<&str> = Vec::with_capacity(terms.len() + 1);
        haystacks.push(title);
        haystacks.extend(terms.iter().map(String::as_str));
        if general_matches(search, &haystacks) {
            matched.push(el);
        } else {
            all.push(el);
        }
    }
    if !matched.is_empty() {
        Some(section(id, title, about, ask, matched, cx))
    } else if general_matches(search, &[title, about]) {
        Some(section(id, title, about, ask, all, cx))
    } else {
        None
    }
}

/// A grouped Form's rows, with its line between each two: inset as the
/// rows' words are, and as faint as macOS 27 draws it (#2d2d2d on the
/// group's #232323 dark, #ebebeb on #f7f7f7 light).
fn rows_with_dividers(rows: Vec<AnyElement>, cx: &App) -> AnyElement {
    let line = style::primary_opacity(cx, 0.05);
    let mut group = v_flex();
    let count = rows.len();
    for (i, r) in rows.into_iter().enumerate() {
        group = group.child(r);
        if i + 1 < count {
            group = group.child(div().h(gpui_kit::px(1.)).mx(px(ROW_INSET)).bg(line));
        }
    }
    group.into_any_element()
}

/// How far a grouped Form's rows sit in from the group's edge, and its
/// headings from the window's: 10 points on macOS 27.
const ROW_INSET: f32 = 10.;

fn section_with_body(
    id: &'static str,
    title: &str,
    about: &str,
    _ask: &str,
    body: AnyElement,
    cx: &App,
) -> AnyElement {
    // As a grouped Form draws a section on macOS 27, measured from the Swift
    // window: the heading in line with the rows' words and 11 points over
    // the group, which has no edge, corners of 12 and a fill of 3% of the
    // text colour (#232323 on the window's #1c1c1c).
    v_flex()
        .id(id)
        .gap(px(11.))
        .child(
            h_flex()
                .gap(px(6.))
                .items_center()
                .px(px(ROW_INSET))
                .child(
                    div()
                        .text_size(px(13.))
                        .line_height(px(16.))
                        .font_semibold()
                        .child(title.to_owned()),
                )
                .child(section_info(id, title, about, cx))
                .child(div().flex_1())
                .child(thread_button(id, title, cx)),
        )
        .child(
            div()
                .rounded(px(12.))
                .bg(style::primary_opacity(cx, 0.03))
                .child(body),
        )
        .into_any_element()
}

/// A row of a group: what it is on the left, its control on the right.
fn row(label: &'static str, control: impl IntoElement, cx: &App) -> AnyElement {
    row_with(
        div().child(label).into_any_element(),
        control.into_any_element(),
        cx,
    )
}

fn row_with(label: AnyElement, control: AnyElement, _cx: &App) -> AnyElement {
    h_flex()
        .min_h(px(36.))
        .px(px(ROW_INSET))
        .py(px(6.))
        .gap(px(12.))
        .items_center()
        .text_size(px(13.))
        .line_height(px(17.))
        .child(div().flex_1().min_w_0().child(label))
        .child(control)
        .into_any_element()
}

/// One of Appearance's pictures: a little window in that look, with the
/// sidebar down its left and two lines of words, and the system's split down
/// the middle. The picked one has a ring in the accent.
fn look_tile(
    choice: style::Appearance,
    on: bool,
    dim: bool,
    tip: &'static str,
    cx: &App,
    click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let ring = style::control_accent(cx);
    let tint = style::control_accent(cx);
    let half = |dark: bool| {
        let (side, main, line) = if dark {
            (rgb(0x262626), rgb(0x1c1c1c), rgb(0x4a4a4a))
        } else {
            (rgb(0xececec), rgb(0xffffff), rgb(0xcfcfcf))
        };
        (side, main, line)
    };
    let picture = |dark: bool| {
        let (side, main, line) = half(dark);
        h_flex()
            .size_full()
            .child(div().w(px(26.)).h_full().bg(side))
            .child(
                v_flex()
                    .flex_1()
                    .h_full()
                    .bg(main)
                    .p(px(7.))
                    .gap(px(5.))
                    .child(div().h(px(5.)).w(px(44.)).rounded_full().bg(line))
                    .child(div().h(px(5.)).w(px(30.)).rounded_full().bg(line))
                    .child(div().flex_1())
                    .child(
                        h_flex()
                            .justify_end()
                            .child(div().h(px(6.)).w(px(20.)).rounded_full().bg(tint)),
                    ),
            )
    };
    let thumb = match choice {
        style::Appearance::Light => picture(false).into_any_element(),
        style::Appearance::Dark => picture(true).into_any_element(),
        style::Appearance::System => h_flex()
            .size_full()
            .relative()
            .child(
                div()
                    .absolute()
                    .top_0()
                    .left_0()
                    .bottom_0()
                    .w(px(46.))
                    .overflow_hidden()
                    .child(div().w(px(92.)).h_full().child(picture(false))),
            )
            .child(
                div()
                    .absolute()
                    .top_0()
                    .right_0()
                    .bottom_0()
                    .w(px(46.))
                    .overflow_hidden()
                    .child(div().ml(px(-46.)).w(px(92.)).h_full().child(picture(true))),
            )
            .into_any_element(),
    };
    let (fg, faint) = (cx.theme().foreground, style::secondary_text(cx));
    v_flex()
        .id(SharedString::from(format!(
            "settings-look-{}",
            choice.name()
        )))
        .test_support()
        .a11y_role(Role::Button)
        .aria_label(tip)
        .tip(tip)
        .cursor_pointer()
        .items_center()
        .gap(px(6.))
        // Still a button while dimmed: the choice is saved for the next theme.
        .when(dim, |tile| tile.opacity(0.45))
        .child(
            div()
                .w(px(96.))
                .h(px(64.))
                .rounded(px(9.))
                .border(px(2.))
                .border_color(if on {
                    ring
                } else {
                    gpui_kit::transparent_black()
                })
                .p(px(2.))
                .child(
                    div()
                        .size_full()
                        .rounded(px(6.))
                        .overflow_hidden()
                        .border_1()
                        .border_color(style::primary_opacity(cx, 0.12))
                        .child(thumb),
                ),
        )
        .on_click(click)
        .child(
            div()
                .text_size(px(12.))
                .text_color(if on { fg } else { faint })
                .child(choice.title()),
        )
        .into_any_element()
}

/// One of Appearance's themes: a picture of a window in its colours (the
/// rail, the sidebar with its open row, a title, a code block with three
/// lines of syntax and a button in the accent), then its name and a line on
/// what it is. Drawn from the palette, not kept as pictures, so a colour
/// changed there changes here. A theme with two sides shows the one in use.
fn theme_tile(
    choice: style::Palette,
    on: bool,
    cx: &App,
    click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let dark = cx.theme().is_dark();
    // rail, sidebar, window, row, open row, title, code, three syntax lines, accent
    let c: [Hsla; 11] = match choice.colours(dark) {
        Some(p) => [
            p.rail,
            p.sidebar,
            p.window,
            p.chip,
            p.selected,
            p.text_secondary,
            p.code,
            p.syntax.keyword,
            p.syntax.string,
            p.syntax.function,
            p.accent,
        ]
        .map(style::hex),
        // Stock has no palette: its greys, as the Look pictures have them.
        None if dark => [
            0x1e1e1e, 0x262626, 0x1e1e1e, 0x3a3a3a, 0x4a4a4a, 0x9a9a9a, 0x2a2a2a, 0xc792ea,
            0x8fd18a, 0x6cb6ff, 0x0a84ff,
        ]
        .map(style::hex),
        None => [
            0xe4e4e4, 0xececec, 0xffffff, 0xd8d8d8, 0xc4c4c4, 0x6a6a6a, 0xf3f3f3, 0x9b3fb5,
            0x2e7d32, 0x1c6fd6, 0x007aff,
        ]
        .map(style::hex),
    };
    let [rail, sidebar, window, row, open_row, title, code, keyword, string, function, accent] = c;
    // A bear accent shows on every tile, as it would on the theme.
    let accent = style::accent_choice().rgb().map_or(accent, style::hex);
    let bar = |w: f32, colour: Hsla| div().h(px(4.)).w(px(w)).rounded_full().bg(colour);
    let picture = h_flex()
        .size_full()
        .child(div().flex_none().w(px(8.)).h_full().bg(rail))
        .child(
            v_flex()
                .flex_none()
                .w(px(26.))
                .h_full()
                .bg(sidebar)
                .pt(px(8.))
                .px(px(4.))
                .gap(px(4.))
                .child(bar(18., open_row))
                .child(bar(18., row))
                .child(bar(18., row)),
        )
        .child(
            v_flex()
                .flex_1()
                .min_w_0()
                .h_full()
                .bg(window)
                .pt(px(8.))
                .px(px(6.))
                .gap(px(5.))
                .child(bar(30., title))
                .child(
                    v_flex()
                        .p(px(5.))
                        .gap(px(3.))
                        .rounded(px(4.))
                        .bg(code)
                        .child(bar(22., keyword))
                        .child(bar(38., string))
                        .child(bar(30., function)),
                )
                .child(div().h(px(7.)).w(px(24.)).rounded_full().bg(accent)),
        );
    let tip: SharedString = match choice {
        style::Palette::Stock => "The usual look, as Threadbear has always been".into(),
        style::Palette::Harbor => {
            "Harbor: a charcoal frame, blue-slate code and a sea-blue accent. Light or dark".into()
        }
        style::Palette::Squall => {
            "Squall: blue-grey all through, with a steel-blue accent. Always dark".into()
        }
    };
    let (fg, faint) = (cx.theme().foreground, style::faint_text(cx));
    v_flex()
        .id(SharedString::from(format!(
            "settings-theme-{}",
            choice.name()
        )))
        .test_support()
        .a11y_role(Role::Button)
        .aria_label(tip.clone())
        .tip(tip)
        .cursor_pointer()
        // The three share the row, so they fit Settings at any width.
        .flex_1()
        .min_w_0()
        .max_w(px(160.))
        .gap(px(6.))
        .child(
            // The ring, a gap, then the picture.
            div()
                .w_full()
                .h(px(84.))
                .rounded(px(11.))
                .border(px(2.))
                .border_color(if on {
                    style::control_accent(cx)
                } else {
                    gpui_kit::transparent_black()
                })
                .p(px(3.))
                .child(
                    div()
                        .size_full()
                        .rounded(px(7.))
                        .overflow_hidden()
                        .border_1()
                        .border_color(style::primary_opacity(cx, 0.12))
                        .child(picture),
                ),
        )
        .on_click(click)
        .child(
            h_flex()
                .px(px(5.))
                .gap(px(5.))
                .items_center()
                .text_size(px(13.))
                .line_height(px(17.))
                .text_color(fg)
                .when(on, |name| {
                    name.font_weight(FontWeight::SEMIBOLD).child(
                        Icon::from(gpui_kit::assets::IconName::Check)
                            .with_size(px(12.))
                            .text_color(style::control_accent(cx)),
                    )
                })
                .child(choice.title()),
        )
        .child(
            div()
                .px(px(5.))
                .text_size(px(12.))
                .line_height(px(16.))
                .text_color(faint)
                .child(choice.blurb()),
        )
        .into_any_element()
}

/// One accent: a dot in its colour, ringed when it's the one picked. The
/// system's is the Mac's accent where there is one, else the usual blue.
fn accent_dot(
    choice: style::Accent,
    on: bool,
    cx: &App,
    click: impl Fn(&ClickEvent, &mut Window, &mut App) + 'static,
) -> AnyElement {
    let colour: Hsla = match choice.rgb() {
        Some(hex) => rgb(hex).into(),
        None => {
            // What the system's would be: the Mac's accent, read at launch.
            let picked = style::accent_choice();
            if picked == style::Accent::System {
                style::control_accent(cx)
            } else if let Some(p) = style::themed(cx) {
                style::hex(p.accent)
            } else {
                rgb(0x0a84ff).into()
            }
        }
    };
    let tip: SharedString = match choice {
        style::Accent::System if style::palette_choice() != style::Palette::Stock => {
            "Use the theme's accent".into()
        }
        style::Accent::System if cfg!(target_os = "macos") => "Use the Mac's accent colour".into(),
        style::Accent::System => "Use blue, the usual accent".into(),
        _ => format!("Use {} as the accent", choice.title()).into(),
    };
    div()
        .id(SharedString::from(format!(
            "settings-accent-{}",
            choice.name()
        )))
        .test_support()
        .a11y_role(Role::Button)
        .aria_label(tip.clone())
        .tip(tip)
        .cursor_pointer()
        .size(px(24.))
        .rounded_full()
        .border(px(2.))
        .border_color(if on {
            style::primary_opacity(cx, 0.6)
        } else {
            gpui_kit::transparent_black()
        })
        .p(px(2.))
        .on_click(click)
        .child(div().size_full().rounded_full().bg(colour))
        .into_any_element()
}

/// A choice in a row of them (`segmented`).
struct Segment {
    id: SharedString,
    label: &'static str,
    tip: &'static str,
    on: bool,
    click: Box<dyn Fn(&mut Window, &mut App)>,
}

/// A few choices side by side, the picked one lit, as a segmented control
/// draws them.
fn segmented<const N: usize>(choices: [Segment; N], cx: &App) -> AnyElement {
    let (fg, faint, lit, track) = (
        cx.theme().foreground,
        style::secondary_text(cx),
        style::primary_opacity(cx, 0.14),
        style::primary_opacity(cx, 0.06),
    );
    h_flex()
        .flex_none()
        .p(px(2.))
        .rounded(px(7.))
        .bg(track)
        .children(choices.into_iter().map(|c| {
            let click = c.click;
            div()
                .id(c.id)
                .test_support()
                .a11y_role(Role::Button)
                .aria_label(c.tip)
                .tip(c.tip)
                .cursor_pointer()
                .px(px(11.))
                .py(px(3.))
                .rounded(px(5.))
                .text_size(px(12.))
                .when(c.on, |s| s.bg(lit).text_color(fg))
                .when(!c.on, |s| s.text_color(faint))
                .on_click(move |_, window, cx| click(window, cx))
                .child(c.label)
        }))
        .into_any_element()
}

/// A line on its own in place of a section (`Section { Text(...) }`).
fn plain_note(text: &str, cx: &App) -> AnyElement {
    div()
        .px(px(ROW_INSET))
        .text_size(px(13.))
        .line_height(px(17.))
        .text_color(style::secondary_text(cx))
        .child(text.to_owned())
        .into_any_element()
}

impl Render for SettingsWindow {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let (settings, error) = match self.app.upgrade() {
            Some(app) => {
                let t = app.read(cx);
                (
                    t.runner_settings().map(RunnerSettings::decode),
                    t.settings_error().map(str::to_owned),
                )
            }
            None => (None, None),
        };
        let sidebar = self.render_sidebar(cx);
        // Keyboard keeps its search and its foot still round a list that
        // scrolls, so it lays out the whole pane itself.
        if self.tab == Tab::Keyboard {
            let page = self.render_keyboard(window, cx);
            return h_flex()
                .id("settings-window")
                .size_full()
                .bg(cx.theme().background)
                .text_color(cx.theme().foreground)
                .child(sidebar)
                .child(
                    div()
                        .id("settings-pane")
                        .flex_1()
                        .min_w_0()
                        .h_full()
                        .child(page),
                )
                .child(crate::tips::window_presses());
        }
        let active_tab = if self.tab == Tab::Plugins
            && !self
                .app
                .upgrade()
                .is_some_and(|a| a.read(cx).agent_plugins_enabled())
        {
            Tab::General
        } else {
            self.tab
        };
        let general_search =
            (active_tab == Tab::General).then(|| self.render_general_search_bar(window, cx));
        let mut sections = match active_tab {
            Tab::General => self.render_general(settings.as_ref(), window, cx),
            Tab::Models => self.render_models(settings.as_ref(), cx),
            Tab::Pools => self.render_pools(window, cx),
            Tab::Plugins => self.render_plugins(window, cx),
            Tab::Runners => self.render_runners(window, cx),
            Tab::Devices => self.render_devices(cx),
            Tab::Voice => self.render_voice(cx),
            Tab::Keyboard => Vec::new(),
        };
        // The last change that didn't take, under the form (`SettingsErrorRow`).
        if let Some(error) = error.filter(|_| matches!(self.tab, Tab::General | Tab::Models)) {
            sections.push(
                h_flex()
                    .px(px(4.))
                    .gap(px(6.))
                    .items_center()
                    .text_size(px(13.))
                    .text_color(style::failed(cx))
                    .child(icons::symbol("exclamationmark.triangle").with_size(px(13.)))
                    .child(div().flex_1().child(error))
                    .into_any_element(),
            );
        }
        h_flex()
            .id("settings-window")
            .size_full()
            .bg(cx.theme().background)
            .text_color(cx.theme().foreground)
            .child(sidebar)
            .child(
                v_flex()
                    .flex_1()
                    .min_w_0()
                    .h_full()
                    .when_some(general_search, |s, bar| s.child(bar))
                    .child(
                        div()
                            .id("settings-pane")
                            .flex_1()
                            .min_w_0()
                            .min_h_0()
                            .overflow_y_scroll()
                            .track_scroll(&self.scroll)
                            .child(
                                // A grouped form stops its rows at about 700 points; wider
                                // than that adds even sides. Its sections are 30 apart
                                // (57 from one group to the next, with the heading).
                                h_flex().w_full().justify_center().child(
                                    v_flex()
                                        .w_full()
                                        .max_w(px(700.))
                                        .px(px(20.))
                                        .pt(px(20.))
                                        .pb(px(24.))
                                        .gap(px(30.))
                                        .children(sections),
                                ),
                            ),
                    ),
            )
            // Last: every press in the window, for the activity log (tips.rs).
            .child(crate::tips::window_presses())
    }
}

/// The window in the dump, for the specs: which section is showing, and what
/// its switches and menus say.
#[cfg(feature = "automation")]
impl SettingsWindow {
    pub(crate) fn dump(&self, cx: &App) -> Value {
        let settings = self
            .app
            .upgrade()
            .and_then(|a| a.read(cx).runner_settings().map(RunnerSettings::decode));
        json!({
            "tab": self.tab.name(),
            "generalSearch": self.general_search_text(cx),
            "instructions": self.instructions.read(cx).value().to_string(),
            "instructionsStatus": self.instructions_status,
            "appearance": style::appearance().name(),
            "accent": style::accent_choice().name(),
            "palette": style::palette_choice().name(),
            "compact": style::compact(),
            "colorModelIcons": style::color_model_icons(),
            "font": style::font_choice().name(),
            "defaultFolder": settings.as_ref().map(|s| s.default_cwd.clone()),
            "keepAwake": settings.as_ref().and_then(|s| s.keep_awake),
            "fullSync": settings.as_ref().and_then(|s| s.full_sync),
            // Null while the switch isn't shown (Prints off, or an older runner).
            "printsWhenAsked": settings.as_ref().and_then(|s| s.prints_switch()),
            "progressPrints": settings.as_ref().and_then(|s| s.progress_switch()),
            "spareWeek": settings.as_ref().and_then(|s| s.spare_week),
            "quietInbox": settings.as_ref().and_then(|s| s.quiet_inbox),
            // Usage's switch for a model's own week, while a login has one.
            "modelWeeks": self.app.upgrade().and_then(|a| {
                let a = a.read(cx);
                let titles = threadbear_core::usage::model_week_titles(&a.logins.accounts);
                (!titles.is_empty()).then(|| json!({ "switch": threadbear_core::usage::model_weeks_switch(&titles), "on": a.usage.show_model_weeks }))
            }),
            "labReview": settings.as_ref().map(|s| s.lab_review),
            "labReviewers": settings.as_ref().and_then(|s| s.lab_reviewers.as_ref()).map(|l| l.iter().map(|r| r.provider.clone()).collect::<Vec<_>>()),
            "labPanel": settings.as_ref().and_then(|s| s.lab_panel.as_ref()).map(|l| l.iter().map(|r| r.provider.clone()).collect::<Vec<_>>()),
            "privateFolders": settings.as_ref().map(|s| s.private_folders.clone()),
            "smallJobsPool": settings.as_ref().and_then(|s| s.pool.clone()),
            "smallJobsProviders": settings.as_ref().and_then(|s| s.providers.clone()),
            "experiments": settings.as_ref().map(|s| {
                s.experiments
                    .iter()
                    .map(|e| json!({ "id": e.id, "name": e.name, "on": e.on }))
                    .collect::<Vec<_>>()
            }),
            // General's Web runtime row, as it reads.
            "webRuntime": crate::web_runtime::settings_words(cx),
            "pools": self.pools_dump(),
            "runners": self.runners_dump(cx),
            "devices": self.devices_dump(cx),
            "keyboard": self.keyboard_dump(cx),
        })
    }
}

/// The automation's `settings` command's actions on the sections, as the
/// Swift command takes them (runners.rs, devices.rs), or None for none of them.
#[cfg(feature = "automation")]
pub(crate) fn automation(
    app: &Entity<Threadbear>,
    cmd: &Value,
    window: &mut Window,
    cx: &mut App,
) -> Result<Option<Value>, String> {
    use gpui_kit::test::TestWindowExt as _;
    if let Some(words) = cmd["search"].as_str() {
        window.render_frame(cx);
        let (_, view) = app
            .read(cx)
            .settings_window
            .clone()
            .ok_or("the Settings window isn't open")?;
        let search = view.update(cx, |this, cx| this.general_search_box(window, cx));
        search.update(cx, |s, cx| s.set_value(words.to_owned(), window, cx));
        window.render_frame(cx);
        return Ok(Some(json!("ok")));
    }
    if let Some(done) = runners::automation(app, cmd, window, cx)? {
        return Ok(Some(done));
    }
    if let Some(done) = pools_automation::automation(app, cmd, cx)? {
        return Ok(Some(done));
    }
    devices::automation(app, cmd, window, cx)
}

/// Scrolls Settings' pane so `bounds`, a control drawn out of sight in it,
/// comes into view, as a person scrolls to a switch before pressing it: a
/// script's click by tooltip only finds what's on show. On a small screen
/// the window can't be made tall enough for all of General (GitHub's Macs'
/// is 1024 by 768, so Keep the Mac awake was below the bottom, 11 Nov).
/// False when it's in view already, or Settings isn't open.
#[cfg(feature = "automation")]
pub(crate) fn scroll_into_view(app: &Entity<Threadbear>, bounds: Bounds<Pixels>, cx: &App) -> bool {
    let Some((_, view)) = app.read(cx).settings_window.as_ref() else {
        return false;
    };
    scroll_to(&view.read(cx).scroll, bounds)
}

/// Scrolls `scroll`'s pane so `bounds`, drawn wholly or partly out of
/// sight in it, comes into view. False when it's in view already.
#[cfg(feature = "automation")]
pub(crate) fn scroll_to(scroll: &ScrollHandle, bounds: Bounds<Pixels>) -> bool {
    let (pane, offset, most) = (scroll.bounds(), scroll.offset(), scroll.max_offset());
    let margin = gpui_kit::px(12.);
    let y = if bounds.bottom() > pane.bottom() {
        offset.y - (bounds.bottom() - pane.bottom()) - margin
    } else if bounds.top() < pane.top() {
        offset.y + (pane.top() - bounds.top()) + margin
    } else {
        return false;
    };
    // The offset runs from 0 (the top) down to minus the most it can scroll.
    let lowest = gpui_kit::px(0.) - most.y;
    let y = if y < lowest {
        lowest
    } else if y > gpui_kit::px(0.) {
        gpui_kit::px(0.)
    } else {
        y
    };
    scroll.set_offset(point(offset.x, y));
    true
}

/// Scrolls Settings' pane down by `by` points, for a picture of what's
/// below the window's height.
#[cfg(feature = "automation")]
pub(crate) fn scroll_down(app: &Entity<Threadbear>, by: f32, cx: &App) {
    let Some((_, view)) = app.read(cx).settings_window.as_ref() else {
        return;
    };
    let scroll = &view.read(cx).scroll;
    let (offset, most) = (scroll.offset(), scroll.max_offset());
    let y = (offset.y - gpui_kit::px(by))
        .max(gpui_kit::px(0.) - most.y)
        .min(gpui_kit::px(0.));
    scroll.set_offset(point(offset.x, y));
}

#[cfg(feature = "automation")]
pub(crate) use keyboard::automation as keyboard_automation;

/// What the window draws now that its state alone can't say: the pairing code
/// on screen (devices.rs) and the pool rows in the order they're drawn
/// (pools_automation.rs). The automation's `dump` calls it after drawing.
#[cfg(feature = "automation")]
pub(crate) fn note_drawn(view: &Entity<SettingsWindow>, window: &mut Window, cx: &mut App) {
    devices::note_drawn(view, window, cx);
    pools_automation::note_drawn(view, window, cx);
}

#[cfg(test)]
mod tests {
    use super::Tab;

    #[test]
    fn tabs_go_by_the_swift_apps_names() {
        for tab in Tab::ALL {
            assert_eq!(Tab::from_name(tab.name()), Some(tab));
        }
    }
}
