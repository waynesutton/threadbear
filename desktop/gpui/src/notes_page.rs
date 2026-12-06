// Notes (the bar's Notes, ⌘6), a port of the Swift app's NotesPage and
// NoteEditor: your own notes over the main panel, as Settings is, with the
// thread and its draft left where they were underneath. The list of notes,
// newest first, down the left (it folds away for more room to write); the
// open note on the right, its title above an editor's box with line numbers
// and basic Markdown coloured as you type, in the app's own reading type (or
// the code font) at a size the − and + buttons choose, kept across launches.
//
// The notes are read and written by threadbear_core::notes, in the same
// sealed files the Swift app keeps, so both apps show the same notes. They
// never go to the runner, an agent, the phone or the website.
use crate::app::Threadbear;
use crate::composer_spelling::{
    CheckDocumentNow, IgnoreSpelling, LearnSpelling, ToggleGrammar, ToggleSpellingWhileTyping,
    UseGuess,
};
use crate::highlights::{tipped, tipped_as};
use crate::icons;
use crate::style::{self, px};
use crate::text_services::{self, Checks};
use crate::tips::Tip as _;
use gpui_kit::base::TestSupportExt as _;
use gpui_kit::component::button::{Button, ButtonVariants as _};
use gpui_kit::component::dialog::DialogButtonProps;
use gpui_kit::component::input::{
    Copy, Cut, Editor, EditorState, Enter, FoldRange, HighlightStyleResolver, Input, InputEdit,
    InputEvent, InputHighlighter, InputHighlighterFactory, InputState, Paste, Rope, SelectAll,
    TabSize, TextDecoration, TextDecorationCollection,
};
use gpui_kit::component::menu::{ContextMenuExt as _, DropdownMenu as _, PopupMenu, PopupMenuItem};
use gpui_kit::component::native_menu::NativeMenu;
use gpui_kit::component::{h_flex, v_flex, ActiveTheme as _, Sizable as _, WindowExt as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::{json, Value};
use std::cell::RefCell;
use std::ops::Range;
use std::rc::Rc;
use std::time::Duration;
use threadbear_core::notes::{self, Kind, Store};

/// The editor's language name, for the note highlighter below.
const NOTE_LANGUAGE: &str = "threadbear-note";
/// Typing is written half a second after it stops (`setBody`).
const SAVE_DELAY: Duration = Duration::from_millis(500);
/// How long typing pauses before the note is spell checked again; between
/// checks the marks move with the words on their own.
const CHECK_AFTER: Duration = Duration::from_millis(250);
/// Longer than this, a note isn't spell checked: each check reads it all,
/// on the main thread.
const MAX_CHECKED: usize = 100_000;
/// The list's width at 100% (`.frame(width: 220)`).
const LIST_WIDTH: f32 = 220.;
/// The text's size at 100%, and the − and + buttons' bounds (Wayne, 17 Nov:
/// Notes should read like a doc, not code).
pub(crate) const TEXT_SIZE: f32 = 15.;
pub(crate) const TEXT_MIN: f32 = 12.;
pub(crate) const TEXT_MAX: f32 = 22.;

/// A size one step smaller or larger, kept within the bounds and to whole
/// points; a size from the settings file is brought within them too.
pub(crate) fn stepped_size(size: f32, step: f32) -> f32 {
    let size = if size.is_finite() { size } else { TEXT_SIZE };
    (size.round() + step).clamp(TEXT_MIN, TEXT_MAX)
}

/// A comfortable line for reading, a doc's rather than code's: about 1.6
/// times the size, in whole points so the line numbers sit on the same
/// lines as the text at every size.
pub(crate) fn line_height(size: f32) -> f32 {
    (size * 1.6).round()
}

actions!(notes_page, [CloseNotes, SaveNoteMarkdown]);

/// Where Keep a Markdown Copy writes when it's first turned on (Wayne, 4 Dec).
const MARKDOWN_FOLDER: &str = "Documents/Threadbear Notes";

const PAGE_CONTEXT: &str = "NotesPage";

fn bind_keys(cx: &mut App) {
    static BOUND: std::sync::Once = std::sync::Once::new();
    // Esc leaves Notes, once the editor has nothing of its own to put away
    // (a menu, extra carets): it hands Esc on when it doesn't use it.
    // ⌘⇧S saves the open note as a Markdown file.
    BOUND.call_once(|| {
        cx.bind_keys([
            KeyBinding::new("escape", CloseNotes, Some(PAGE_CONTEXT)),
            KeyBinding::new("cmd-shift-s", SaveNoteMarkdown, Some(PAGE_CONTEXT)),
        ])
    });
}

fn notes_in_main_group(layout: &threadbear_dock::DockLayout) -> bool {
    let Some(main) = layout.group_containing(crate::shell::MAIN) else {
        return false;
    };
    layout
        .group_containing(crate::shell::NOTES)
        .is_some_and(|g| g.id == main.id)
}

fn notes_showing_in_main(layout: &threadbear_dock::DockLayout) -> bool {
    layout
        .group_containing(crate::shell::MAIN)
        .is_some_and(|g| g.selected == crate::shell::NOTES)
}

impl Threadbear {
    pub(crate) fn notes_shown(&self) -> bool {
        self.settings.notes_shown()
    }

    /// Remembered preference for where Notes opens when reopened: true for the
    /// right side panel, false (the default) for a tab in the main panel's
    /// group. Dragging the Notes tab updates this automatically.
    pub(crate) fn notes_docked(&self) -> bool {
        self.new_thread.prefs.notes_side_panel
    }

    /// Notes is currently a tab in the main panel's group.
    pub(crate) fn notes_in_main(&self, cx: &App) -> bool {
        notes_in_main_group(self.dock.read(cx).layout())
    }

    /// Notes can be seen: its dock panel is open and selected (or floating).
    pub(crate) fn notes_showing(&self, cx: &App) -> bool {
        self.notes_page.is_some() && self.dock.read(cx).is_showing(crate::shell::NOTES)
    }

    fn notes_main_drop(&self, cx: &App) -> threadbear_dock::DockDrop {
        match self
            .dock
            .read(cx)
            .layout()
            .group_containing(crate::shell::MAIN)
        {
            Some(main) => threadbear_dock::DockDrop::tab(main.id),
            None => threadbear_dock::DockDrop::window(threadbear_dock::DockEdge::Right),
        }
    }

    fn notes_side_drop(&self, cx: &App) -> threadbear_dock::DockDrop {
        use crate::shell::{FILES, HIGHLIGHTS, MAIN, TASKS};
        let layout = self.dock.read(cx).layout();
        let main_id = layout.group_containing(MAIN).map(|g| g.id);
        for candidate in [HIGHLIGHTS, FILES, TASKS] {
            if let Some(group) = layout.group_containing(candidate) {
                if Some(&group.id) != main_id.as_ref() {
                    return threadbear_dock::DockDrop::tab(group.id);
                }
            }
        }
        threadbear_dock::DockDrop::window(threadbear_dock::DockEdge::Right)
    }

    /// The page, made if there's none. Not focused here, as the dock's panel
    /// makes one while it's drawn after a relaunch.
    fn notes_page_or_new(
        &mut self,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Entity<NotesPage> {
        if let Some(page) = &self.notes_page {
            return page.clone();
        }
        let home = threadbear_client::config::RunnerConfig::from_env().home;
        let list_hidden = self.settings.saved.notes_list_hidden == Some(true);
        let text_size = stepped_size(self.settings.saved.notes_text_size.unwrap_or(TEXT_SIZE), 0.);
        let mono = self.settings.saved.notes_font.as_deref() == Some("mono");
        let folder = self.settings.saved.notes_markdown_folder.clone();
        let layout = self.dock.read(cx).layout();
        let docked = if layout.contains(crate::shell::NOTES) {
            !notes_in_main_group(layout)
        } else {
            self.notes_docked()
        };
        let app = cx.entity().downgrade();
        let page = cx.new(|cx| {
            let mut page = NotesPage::new(app, &home, list_hidden, text_size, mono, window, cx);
            page.docked = docked;
            // Copies brought up to date with anything changed while Notes
            // was shut (the Swift app, another launch).
            page.markdown_folder = folder.map(std::path::PathBuf::from);
            page.sync_markdown(None);
            page
        });
        self.notes_page = Some(page.clone());
        page
    }

    fn focus_notes(
        &mut self,
        page: &Entity<NotesPage>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let (has_note, focus, editor) = {
            let p = page.read(cx);
            (p.selection.is_some(), p.focus.clone(), p.editor.clone())
        };
        if has_note {
            editor.update(cx, |e, cx| e.focus(window, cx));
            crate::web_panels::keyboard_to_app(window);
        } else {
            window.focus(&focus, cx);
            crate::web_panels::keyboard_to_app(window);
        }
        self.sync_menus(cx);
        cx.notify();
    }

    /// ⌘6 and the bar's button: Notes up, or put away if it's showing.
    pub(crate) fn toggle_notes(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !self.notes_shown() {
            return;
        }
        if self.notes_showing(cx) {
            self.close_notes_user(cx);
            return;
        }
        self.show_notes_panel(window, cx);
    }

    /// Notes brought up wherever it lives, never hidden. Nothing while Show
    /// Notes is off, so a stale key can't bring it back.
    pub(crate) fn open_notes(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if !self.notes_shown() {
            return;
        }
        self.show_notes_panel(window, cx);
    }

    /// Brings the Notes dock panel to the front: where it already is in the
    /// layout, else in the side panel if remembered there, else as a draggable
    /// tab in the main panel's group.
    fn show_notes_panel(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        use crate::shell::NOTES;
        let in_layout = self.dock.read(cx).layout().contains(NOTES);
        if !in_layout && !self.notes_docked() {
            self.close_tasks(cx);
            self.close_skills(cx);
            self.close_settings(cx);
        }
        let page = self.notes_page_or_new(window, cx);
        let fallback = if self.notes_docked() {
            self.notes_side_drop(cx)
        } else {
            self.notes_main_drop(cx)
        };
        self.dock
            .update(cx, |m, cx| m.show(NOTES, &[], fallback, cx));
        let layout = self.dock.read(cx).layout();
        let in_main = notes_in_main_group(layout);
        self.notes_in_main_front = notes_showing_in_main(layout);
        page.update(cx, |p, cx| {
            if p.docked != !in_main {
                p.docked = !in_main;
                cx.notify();
            }
        });
        self.focus_notes(&page, window, cx);
    }

    /// Closes the dock's Notes tab directly (used by automation to exercise the
    /// dock tab's × path through `notes_layout_changed`).
    pub(crate) fn close_notes_panel(&mut self, cx: &mut Context<Self>) {
        self.dock
            .update(cx, |m, cx| m.close(crate::shell::NOTES, cx));
    }

    /// Explicit user close (Close button, Esc, ⌘6, ⌘W, Back/swipe-back):
    /// closes Notes, and when Notes was the active tab in the main panel,
    /// returns straight to the thread view instead of a previous tab or
    /// sidebar section.
    pub(crate) fn close_notes_user(&mut self, cx: &mut Context<Self>) -> bool {
        let layout = self.dock.read(cx).layout();
        if !layout.contains(crate::shell::NOTES) {
            self.notes_in_main_front = false;
            return self.release_notes_page(cx);
        }
        let in_main_front = notes_showing_in_main(layout);
        self.notes_in_main_front = false;
        self.dock.update(cx, |m, cx| {
            m.update_controller(cx, |c| {
                c.close(crate::shell::NOTES);
                if in_main_front && c.layout.contains(crate::shell::MAIN) {
                    c.select(crate::shell::MAIN);
                }
            });
        });
        self.release_notes_page(cx);
        if in_main_front {
            self.return_main_to_thread_view(cx);
        }
        true
    }

    /// Open in Side Panel: moves the Notes dock tab out of the main panel into
    /// a side panel beside Highlights (or a right-hand column).
    pub(crate) fn move_notes_to_side(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.set_notes_docked(true);
        self.notes_in_main_front = false;
        let page = self.notes_page_or_new(window, cx);
        let drop = self.notes_side_drop(cx);
        self.dock
            .update(cx, |m, cx| m.open(crate::shell::NOTES, drop, cx));
        page.update(cx, |p, cx| {
            p.flush(cx);
            p.docked = true;
            cx.notify();
        });
        self.focus_notes(&page, window, cx);
    }

    /// Move to Main Panel: moves the Notes dock tab into the main panel's tab
    /// group so it stays draggable from its own Notes tab at any time.
    pub(crate) fn move_notes_to_main(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.set_notes_docked(false);
        self.close_tasks(cx);
        self.close_skills(cx);
        self.close_settings(cx);
        let page = self.notes_page_or_new(window, cx);
        let drop = self.notes_main_drop(cx);
        self.dock
            .update(cx, |m, cx| m.open(crate::shell::NOTES, drop, cx));
        self.notes_in_main_front = notes_showing_in_main(self.dock.read(cx).layout());
        page.update(cx, |p, cx| {
            p.flush(cx);
            p.docked = false;
            cx.notify();
        });
        self.focus_notes(&page, window, cx);
    }

    fn set_notes_docked(&mut self, on: bool) {
        if self.new_thread.prefs.notes_side_panel != on {
            self.new_thread.prefs.notes_side_panel = on;
            crate::prefs::save(&self.new_thread.prefs);
        }
    }

    /// The dock changed: syncs Notes' wide/compact mode and remembered side
    /// preference when dragged between the main panel and a side panel, and
    /// handles closing Notes via its dock tab's × button.
    pub(crate) fn notes_layout_changed(
        &mut self,
        layout: &threadbear_dock::DockLayout,
        cx: &mut Context<Self>,
    ) {
        if layout.contains(crate::shell::NOTES) {
            let in_main = notes_in_main_group(layout);
            self.notes_in_main_front = notes_showing_in_main(layout);
            self.set_notes_docked(!in_main);
            if let Some(page) = &self.notes_page {
                page.update(cx, |p, cx| {
                    if p.docked != !in_main {
                        p.flush(cx);
                        p.docked = !in_main;
                        cx.notify();
                    }
                });
            }
            return;
        }
        let was_in_main_front = std::mem::replace(&mut self.notes_in_main_front, false);
        if self.notes_page.is_some() {
            self.release_notes_page(cx);
        }
        // Closed via the dock tab's × while active in the main panel: go back
        // to the thread view rather than a neighbouring tab or section.
        if was_in_main_front {
            if self.active_main_tab(cx).as_deref() != Some(crate::shell::MAIN)
                && self.dock.read(cx).layout().contains(crate::shell::MAIN)
            {
                self.dock
                    .update(cx, |m, cx| m.select(crate::shell::MAIN, cx));
            }
            self.return_main_to_thread_view(cx);
        }
    }

    /// What `draw` needs for the dock's Notes panel: the page, made on the
    /// spot after a relaunch brings the tab back.
    pub(crate) fn notes_panel_view(
        &mut self,
        ghost: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        // One page drawn in one place: a drag's ghost is the empty panel.
        if ghost || !self.notes_shown() {
            return div().size_full().into_any_element();
        }
        let layout = self.dock.read(cx).layout();
        let in_main = notes_in_main_group(layout);
        self.notes_in_main_front = notes_showing_in_main(layout);
        let page = self.notes_page_or_new(window, cx);
        if page.read(cx).docked != !in_main {
            page.update(cx, |p, _| p.docked = !in_main);
        }
        div().size_full().child(page).into_any_element()
    }

    /// Takes Notes out of the main panel when navigation moves on (opening a
    /// thread, another sidebar section, Settings, Tasks or Skills). When Notes
    /// lives in a side panel or window, it stays open beside whatever takes
    /// the main panel next.
    pub(crate) fn close_notes(&mut self, cx: &mut Context<Self>) -> bool {
        if !self.notes_in_main(cx) {
            return false;
        }
        self.notes_in_main_front = false;
        self.dock
            .update(cx, |m, cx| m.close(crate::shell::NOTES, cx));
        self.release_notes_page(cx);
        true
    }

    /// Notes put away, what's typed written first. False if it wasn't up.
    fn release_notes_page(&mut self, cx: &mut Context<Self>) -> bool {
        let Some(page) = self.notes_page.take() else {
            return false;
        };
        page.update(cx, |page, cx| page.flush(cx));
        // The keyboard back to the window. The note's editor can outlive the
        // page for a moment and keep the focus, which took every key after
        // ⌘6 or ⌘W closed Notes (only Esc, from inside, let go of it): so
        // the page's own handles are held until then, and lose it too.
        let held = page.read(cx).focus_handles(cx);
        let (window, focus) = (self.main_window, self.root_focus.clone());
        cx.defer(move |cx| {
            window
                .update(cx, |_, window, cx| {
                    if window.focused(cx).is_none() || held.iter().any(|h| h.is_focused(window)) {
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

    /// Settings > General's switch: off puts the page away (even if docked in
    /// a side panel) and keeps the notes.
    pub(crate) fn set_notes_shown(&mut self, on: bool, cx: &mut Context<Self>) {
        self.settings.saved.notes_shown = (!on).then_some(false);
        if !on {
            self.notes_in_main_front = false;
            self.dock
                .update(cx, |m, cx| m.close(crate::shell::NOTES, cx));
            self.release_notes_page(cx);
        }
        self.save_settings_soon(cx);
        self.sync_menus(cx);
        cx.notify();
    }

    /// The dump's `notes`: whether it's up, where it lives in the dock, the
    /// bar's button, and the page.
    pub(crate) fn notes_dump(&self, cx: &App) -> Value {
        let page = self.notes_page.as_ref().map(|p| p.read(cx));
        json!({
            "open": page.is_some(),
            "docked": self.notes_docked(),
            "inMain": self.notes_in_main(cx),
            "showing": self.notes_showing(cx),
            "inDock": self.dock.read(cx).layout().contains(crate::shell::NOTES),
            "button": self.notes_shown(),
            "listed": page.map_or(vec![], |p| p.store.sorted().iter().map(|n| n.title.clone()).collect::<Vec<_>>()),
            "title": page.and_then(|p| p.open_note()).map(|n| n.title.clone()),
            "body": page.and_then(|p| p.selection.as_ref().map(|_| p.editor.read(cx).value().to_string())),
            "asking": page.and_then(|p| p.deleting.as_ref().map(|t| format!("Delete \u{201C}{t}\u{201D}?"))),
            "listHidden": page.map(|p| p.list_hidden),
            "textSize": page.map(|p| p.text_size),
            "font": page.map(|p| if p.mono { "mono" } else { "sans" }),
            "problem": page.and_then(|p| p.store.problem.clone()),
        })
    }
}

/// The colours the highlighter paints with, from the theme as it's drawn.
#[derive(Clone, Copy, Default)]
struct Palette {
    accent: Hsla,
    secondary: Hsla,
    tertiary: Hsla,
    code: Hsla,
    code_background: Hsla,
    link: Hsla,
}

pub(crate) struct NotesPage {
    app: WeakEntity<Threadbear>,
    store: Store,
    selection: Option<String>,
    title: Entity<InputState>,
    editor: Entity<EditorState>,
    palette: Rc<RefCell<Palette>>,
    /// The note whose text waits to be written, and the wait.
    save_soon: Option<(String, Task<()>)>,
    /// The title of the note a delete is asking about.
    deleting: Option<String>,
    /// Keep a Markdown Copy's folder, when it's on, and the file each note
    /// was last written to there, so a rename or delete moves or removes it.
    markdown_folder: Option<std::path::PathBuf>,
    mirrored: std::collections::HashMap<String, String>,
    list_hidden: bool,
    /// In a narrow side panel the notes list starts tucked away so the note
    /// gets the full column width; clicking the fold button opens it above.
    docked_list_open: bool,
    /// Shown in a side panel or separate window rather than in the main
    /// panel's group: tighter layout, and Esc leaves the panel open.
    pub(crate) docked: bool,
    /// The text's size at 100%, and whether it's set in the code font.
    text_size: f32,
    mono: bool,
    /// A link pressed with a single left click, opened on release when it wasn't a drag.
    pending_link: Option<(Point<Pixels>, String)>,
    /// Whether the pointer currently sits over a link or task box.
    hovered_hand: bool,
    /// The wavy lines under misspelled words, and the words as last checked
    /// (`true` for grammar), for the right-click menu.
    spelling: TextDecorationCollection,
    spell_marks: Vec<(Range<usize>, bool)>,
    /// Counts edits, so a check waiting for typing to pause knows whether
    /// another edit came first.
    spell_edits: u64,
    scroll: ScrollHandle,
    focus: FocusHandle,
    _subs: Vec<Subscription>,
}

/// Interactive text runs inside a note's editor.
enum InteractiveTarget {
    Checkbox(usize),
    Link(String),
}

impl NotesPage {
    fn new(
        app: WeakEntity<Threadbear>,
        home: &std::path::Path,
        list_hidden: bool,
        text_size: f32,
        mono: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        bind_keys(cx);
        let mut store = Store::new(home);
        store.load();
        let title = cx.new(|cx| InputState::new(window, cx).placeholder("Title"));
        let palette = Rc::new(RefCell::new(Palette::default()));
        let editor = cx.new(|cx| {
            // An editor's box with line numbers, as the Swift app's, and
            // nothing closed, indented or folded for you.
            EditorState::new(window, cx)
                .soft_wrap(true)
                .line_number(true)
                .folding(false)
                .indent_guides(false)
                .auto_close(false)
                .smart_indent(false)
                .searchable(false)
                .tab_size(TabSize {
                    tab_size: 4,
                    hard_tabs: false,
                })
                .language(NOTE_LANGUAGE)
        });
        let colours = palette.clone();
        let factory: InputHighlighterFactory = Rc::new(move |language: &str| {
            (language == NOTE_LANGUAGE).then(|| {
                Box::new(NoteHighlighter {
                    spans: vec![],
                    palette: colours.clone(),
                }) as Box<dyn InputHighlighter>
            })
        });
        editor.update(cx, |state, cx| state.set_highlighter_factory(factory, cx));
        let spelling = editor.update(cx, |state, cx| {
            state.create_decorations_collection(vec![], cx)
        });
        let mut subs = vec![
            cx.subscribe(&editor, |this, _, ev: &InputEvent, cx| {
                if matches!(ev, InputEvent::Change) {
                    this.body_typed(cx);
                    this.spelling_soon(cx);
                }
            }),
            // Return or leaving the title renames the note (`onSubmit`, focus lost).
            cx.subscribe_in(&title, window, |this, _, ev: &InputEvent, window, cx| {
                if matches!(ev, InputEvent::PressEnter { .. } | InputEvent::Blur) {
                    this.commit_title(cx);
                    this.show_title(window, cx);
                    if matches!(ev, InputEvent::PressEnter { .. }) {
                        this.editor.update(cx, |e, cx| e.focus(window, cx));
                        crate::web_panels::keyboard_to_app(window);
                    }
                }
            }),
        ];
        // What's typed and not yet written goes to disk on the way out. Local
        // files, written there and then.
        subs.push(cx.on_app_quit(|this, cx| {
            this.flush(cx);
            async {}
        }));
        let mut page = NotesPage {
            app,
            store,
            selection: None,
            title,
            editor,
            palette,
            save_soon: None,
            deleting: None,
            markdown_folder: None,
            mirrored: std::collections::HashMap::new(),
            list_hidden,
            docked_list_open: false,
            docked: false,
            text_size,
            mono,
            pending_link: None,
            hovered_hand: false,
            spelling,
            spell_marks: vec![],
            spell_edits: 0,
            scroll: ScrollHandle::new(),
            focus: cx.focus_handle(),
            _subs: subs,
        };
        let first = page.store.sorted().first().map(|n| n.id.clone());
        page.pick_inner(first, false, window, cx);
        page
    }

    /// Everything on the page that can hold the keyboard.
    fn focus_handles(&self, cx: &App) -> Vec<FocusHandle> {
        vec![
            self.focus.clone(),
            self.title.read(cx).focus_handle(cx),
            self.editor.read(cx).focus_handle(cx),
        ]
    }

    fn open_note(&self) -> Option<&notes::Note> {
        self.store.get(self.selection.as_deref()?)
    }

    /// Another note in the editor, the last one's title and text written first.
    fn pick(&mut self, id: Option<String>, window: &mut Window, cx: &mut Context<Self>) {
        self.pick_inner(id, true, window, cx);
    }

    fn pick_inner(
        &mut self,
        id: Option<String>,
        focus_editor: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.flush(cx);
        self.pending_link = None;
        self.hovered_hand = false;
        self.selection = id.filter(|id| self.store.get(id).is_some());
        let (title, body) = self
            .open_note()
            .map_or((String::new(), String::new()), |n| {
                (n.title.clone(), n.body.clone())
            });
        self.title
            .update(cx, |t, cx| t.set_value(title, window, cx));
        // Setting the text isn't typing: the subscription hears neither.
        self.editor.update(cx, |e, cx| {
            e.set_value(body, window, cx);
            e.set_selected_range(0..0, cx);
        });
        // Defer so reading the app's spelling prefs doesn't double-lease
        // Threadbear when pick runs during NotesPage::new inside open_notes.
        let page = cx.entity().downgrade();
        cx.defer(move |cx| {
            page.update(cx, |p, cx| p.refresh_spelling(false, false, cx))
                .ok();
        });
        if focus_editor && self.selection.is_some() {
            if self.docked {
                self.docked_list_open = false;
            }
            self.editor.update(cx, |e, cx| e.focus(window, cx));
            crate::web_panels::keyboard_to_app(window);
        }
        cx.notify();
    }

    fn new_note(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.flush(cx);
        if let Some(id) = self.store.create() {
            self.sync_markdown(Some(&id));
            self.pick(Some(id), window, cx);
        }
    }

    /// Typed in the box: kept now, written half a second after it stops.
    fn body_typed(&mut self, cx: &mut Context<Self>) {
        let Some(id) = self.selection.clone() else {
            return;
        };
        let text = self.editor.read(cx).value().to_string();
        if !self.store.set_body(&id, &text) {
            return;
        }
        let wait = cx.spawn(async move |this, cx| {
            cx.background_executor().timer(SAVE_DELAY).await;
            this.update(cx, |this, _| this.write_pending()).ok();
        });
        self.save_soon = Some((id, wait));
        cx.notify();
    }

    fn write_pending(&mut self) {
        if let Some((id, _)) = self.save_soon.take() {
            self.store.save(&id);
            self.sync_markdown(Some(&id));
        }
    }

    /// Anything waiting, written now: leaving the page, another note, quitting.
    fn flush(&mut self, cx: &mut Context<Self>) {
        self.write_pending();
        self.commit_title(cx);
    }

    /// The title as typed, cleaned and kept if it's new.
    fn commit_title(&mut self, cx: &mut Context<Self>) {
        let Some(id) = self.selection.clone() else {
            return;
        };
        let typed = self.title.read(cx).value().to_string();
        if self.store.rename(&id, &typed) {
            self.sync_markdown(Some(&id));
            cx.notify();
        }
    }

    /// The title field back to the kept title (an empty one keeps the old name).
    fn show_title(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let Some(kept) = self.open_note().map(|n| n.title.clone()) else {
            return;
        };
        if self.title.read(cx).value().as_ref() != kept {
            self.title.update(cx, |t, cx| t.set_value(kept, window, cx));
        }
    }

    /// Asks first: "It can't be brought back."
    fn ask_delete(&mut self, id: String, window: &mut Window, cx: &mut Context<Self>) {
        let Some(title) = self.store.get(&id).map(|n| n.title.clone()) else {
            return;
        };
        self.deleting = Some(title.clone());
        cx.notify();
        let me = cx.entity().downgrade();
        window.open_alert_dialog(cx, move |alert, _, _| {
            let (ok, closed, id) = (me.clone(), me.clone(), id.clone());
            alert
                .title(format!("Delete \u{201C}{title}\u{201D}?"))
                .description("It can't be brought back.")
                .button_props(
                    DialogButtonProps::default()
                        .ok_text("Delete")
                        .show_cancel(true),
                )
                .on_ok(move |_, window, cx| {
                    ok.update(cx, |this, cx| this.delete(&id, window, cx)).ok();
                    true
                })
                .on_close(move |_, _, cx| {
                    closed
                        .update(cx, |this, cx| {
                            this.deleting = None;
                            cx.notify();
                        })
                        .ok();
                })
        });
    }

    fn delete(&mut self, id: &str, window: &mut Window, cx: &mut Context<Self>) {
        if self
            .save_soon
            .as_ref()
            .is_some_and(|(pending, _)| pending == id)
        {
            self.save_soon = None;
        }
        let next = self
            .store
            .sorted()
            .into_iter()
            .find(|n| n.id != id)
            .map(|n| n.id.clone());
        self.store.delete(id);
        self.sync_markdown(None);
        self.deleting = None;
        if self.selection.as_deref() == Some(id) {
            self.selection = None;
            self.pick(next, window, cx);
        }
        cx.notify();
    }

    /// Keep a Markdown Copy: `id`'s file written again (all of them with
    /// None), any note whose file name changed moved to its new name, and a
    /// deleted note's file removed. Only files it wrote itself are touched.
    fn sync_markdown(&mut self, id: Option<&str>) {
        let Some(folder) = self.markdown_folder.clone() else {
            return;
        };
        if let Err(e) = threadbear_core::private_file::dir(&folder) {
            use std::io::Write as _;
            let _ = writeln!(
                std::io::stderr(),
                "threadbear: notes: couldn't make {}: {e}",
                folder.display()
            );
            return;
        }
        let names = notes::markdown_names(&self.store.notes);
        let live: std::collections::HashSet<&str> =
            names.iter().map(|(id, _)| id.as_str()).collect();
        let gone: Vec<String> = self
            .mirrored
            .keys()
            .filter(|k| !live.contains(k.as_str()))
            .cloned()
            .collect();
        for old in gone {
            if let Some(file) = self.mirrored.remove(&old) {
                let _ = std::fs::remove_file(folder.join(file));
            }
        }
        // Old names out first, so a name freed by one note can go to another.
        let moved: Vec<&(String, String)> = names
            .iter()
            .filter(|(n, name)| self.mirrored.get(n).is_some_and(|was| was != name))
            .collect();
        for (n, _) in &moved {
            if let Some(was) = self.mirrored.remove(n) {
                let _ = std::fs::remove_file(folder.join(was));
            }
        }
        for (n, name) in &names {
            let due = id.is_none_or(|id| id == n) || !self.mirrored.contains_key(n);
            if !due {
                continue;
            }
            let Some(note) = self.store.get(n) else {
                continue;
            };
            match threadbear_core::private_file::write(
                &folder.join(name),
                notes::markdown(note).as_bytes(),
            ) {
                Ok(()) => {
                    self.mirrored.insert(n.clone(), name.clone());
                }
                Err(e) => {
                    use std::io::Write as _;
                    let _ = writeln!(
                        std::io::stderr(),
                        "threadbear: notes: couldn't write {name}: {e}"
                    );
                }
            }
        }
    }

    /// ⌘⇧S and the menu's Save as Markdown: the Mac's save dialog in
    /// Documents, named for the note, then the file shown in the Finder.
    fn save_markdown(&mut self, cx: &mut Context<Self>) {
        self.flush(cx);
        let Some(note) = self.open_note() else {
            return;
        };
        let (text, name) = (
            notes::markdown(note),
            notes::markdown_file_name(&note.title),
        );
        let documents = std::path::Path::new(&crate::files::home_dir()).join("Documents");
        let path = cx.prompt_for_new_path(&documents, Some(&name));
        cx.spawn(async move |_, cx| {
            let Ok(Ok(Some(dest))) = path.await else {
                return;
            };
            let written = threadbear_core::private_file::write(&dest, text.as_bytes());
            cx.update(|cx| match written {
                Ok(()) => crate::open_gate::reveal(
                    &dest.to_string_lossy(),
                    crate::open_gate::Origin::ThisMac,
                    cx,
                ),
                Err(e) => crate::open_gate::notice(format!("Couldn't save the note: {e}"), cx),
            });
        })
        .detach();
    }

    /// The open note as Markdown, title and all, on the clipboard.
    fn copy_markdown(&mut self, cx: &mut Context<Self>) {
        self.flush(cx);
        if let Some(note) = self.open_note() {
            cx.write_to_clipboard(ClipboardItem::new_string(notes::markdown(note)));
        }
    }

    /// Every note written as a .md file into a folder you pick, once.
    fn save_all_markdown(&mut self, cx: &mut Context<Self>) {
        self.flush(cx);
        let files: Vec<(String, String)> = notes::markdown_names(&self.store.notes)
            .into_iter()
            .filter_map(|(id, name)| Some((name, notes::markdown(self.store.get(&id)?))))
            .collect();
        let picked = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: false,
            prompt: Some("Save Here".into()),
        });
        cx.spawn(async move |_, cx| {
            let Ok(Ok(Some(paths))) = picked.await else {
                return;
            };
            let Some(folder) = paths.into_iter().next() else {
                return;
            };
            let written = files.iter().try_for_each(|(name, text)| {
                threadbear_core::private_file::write(&folder.join(name), text.as_bytes())
            });
            cx.update(|cx| match written {
                Ok(()) => crate::open_gate::reveal(
                    &folder.to_string_lossy(),
                    crate::open_gate::Origin::ThisMac,
                    cx,
                ),
                Err(e) => crate::open_gate::notice(format!("Couldn't save the notes: {e}"), cx),
            });
        })
        .detach();
    }

    /// Keep a Markdown Copy turned on (asking first: the copies aren't
    /// sealed) or off. Off leaves the files where they are.
    fn toggle_keep_markdown(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        if self.markdown_folder.is_some() {
            self.set_markdown_folder(None, cx);
            return;
        }
        let folder = std::path::Path::new(&crate::files::home_dir()).join(MARKDOWN_FOLDER);
        let me = cx.entity().downgrade();
        window.open_alert_dialog(cx, move |alert, _, _| {
            let (ok, folder) = (me.clone(), folder.clone());
            alert
                .title("Keep a Markdown copy of your notes?")
                .description(format!(
                    "Each note is also saved as a readable .md file in {}, as you type. \
                     Those copies aren't encrypted, so anything that can read that folder \
                     can read them. Change Markdown Folder picks another.",
                    tilde(&folder)
                ))
                .button_props(
                    DialogButtonProps::default()
                        .ok_text("Keep a Copy")
                        .show_cancel(true),
                )
                .on_ok(move |_, _, cx| {
                    ok.update(cx, |this, cx| {
                        this.set_markdown_folder(Some(folder.clone()), cx)
                    })
                    .ok();
                    true
                })
        });
    }

    /// Change Markdown Folder: the copies written again in a folder you pick.
    fn pick_markdown_folder(&mut self, cx: &mut Context<Self>) {
        let picked = cx.prompt_for_paths(PathPromptOptions {
            files: false,
            directories: true,
            multiple: false,
            prompt: Some("Use This Folder".into()),
        });
        cx.spawn(async move |this, cx| {
            let Ok(Ok(Some(paths))) = picked.await else {
                return;
            };
            let Some(folder) = paths.into_iter().next() else {
                return;
            };
            this.update(cx, |this, cx| this.set_markdown_folder(Some(folder), cx))
                .ok();
        })
        .detach();
    }

    fn set_markdown_folder(&mut self, folder: Option<std::path::PathBuf>, cx: &mut Context<Self>) {
        self.flush(cx);
        self.mirrored.clear();
        self.markdown_folder = folder.clone();
        self.sync_markdown(None);
        let saved = folder.map(|f| f.to_string_lossy().into_owned());
        self.app
            .update(cx, |app, cx| {
                app.settings.saved.notes_markdown_folder = saved;
                app.save_settings_soon(cx);
            })
            .ok();
        cx.notify();
    }

    /// The … button by the title: the note saved or copied as Markdown, all
    /// of them saved to a folder, Keep a Markdown Copy, and Delete.
    fn more_menu(&self, id: String, cx: &mut Context<Self>) -> impl IntoElement {
        let me = cx.entity().downgrade();
        let (focus, keeping) = (self.focus.clone(), self.markdown_folder.clone());
        tipped_as(
            div().id("notes-more"),
            "Save, copy or delete this note",
            gpui_kit::Role::GenericContainer,
        )
        .child(
            Button::new("notes-more-button")
                .icon(icons::symbol("ellipsis"))
                .ghost()
                .xsmall()
                .dropdown_menu(move |menu: PopupMenu, _, _| {
                    let item = |label: &str, run: fn(&mut NotesPage, &mut Window, &mut Context<NotesPage>)| {
                        let me = me.clone();
                        PopupMenuItem::new(label.to_owned()).on_click(move |_, window, cx| {
                            me.update(cx, |this, cx| run(this, window, cx)).ok();
                        })
                    };
                    let id = id.clone();
                    let delete = {
                        let me = me.clone();
                        PopupMenuItem::new("Delete Note").on_click(move |_, window, cx| {
                            me.update(cx, |this, cx| this.ask_delete(id.clone(), window, cx))
                                .ok();
                        })
                    };
                    let mut menu = menu
                        .action_context(focus.clone())
                        .item(
                            PopupMenuItem::new("Save as Markdown\u{2026}")
                                .action(Box::new(SaveNoteMarkdown)),
                        )
                        .item(item("Copy as Markdown", |t, _, cx| t.copy_markdown(cx)))
                        .item(item("Save All Notes to a Folder\u{2026}", |t, _, cx| {
                            t.save_all_markdown(cx)
                        }))
                        .separator()
                        .item(
                            item("Keep a Markdown Copy", |t, w, cx| t.toggle_keep_markdown(w, cx))
                                .checked(keeping.is_some()),
                        );
                    if let Some(folder) = &keeping {
                        let folder = folder.to_string_lossy().into_owned();
                        menu = menu
                            .item(PopupMenuItem::new("Show Markdown Copies in Finder").on_click(
                                move |_, _, cx| {
                                    crate::open_gate::reveal(
                                        &folder,
                                        crate::open_gate::Origin::ThisMac,
                                        cx,
                                    )
                                },
                            ))
                            .item(item("Change Markdown Folder\u{2026}", |t, _, cx| {
                                t.pick_markdown_folder(cx)
                            }));
                    }
                    menu.separator().item(delete)
                }),
        )
    }

    fn toggle_list(&mut self, cx: &mut Context<Self>) {
        if self.docked {
            self.docked_list_open = !self.docked_list_open;
            cx.notify();
            return;
        }
        self.list_hidden = !self.list_hidden;
        let hidden = self.list_hidden;
        self.app
            .update(cx, |app, cx| {
                app.settings.saved.notes_list_hidden = hidden.then_some(true);
                app.save_settings_soon(cx);
            })
            .ok();
        cx.notify();
    }

    /// − and +: the text a point smaller or larger, kept for next time.
    fn step_text(&mut self, step: f32, cx: &mut Context<Self>) {
        let size = stepped_size(self.text_size, step);
        if size == self.text_size {
            return;
        }
        self.text_size = size;
        self.app
            .update(cx, |app, cx| {
                app.settings.saved.notes_text_size = (size != TEXT_SIZE).then_some(size);
                app.save_settings_soon(cx);
            })
            .ok();
        cx.notify();
    }

    /// Sans or Mono, kept for next time.
    fn set_mono(&mut self, mono: bool, cx: &mut Context<Self>) {
        if self.mono == mono {
            return;
        }
        self.mono = mono;
        self.app
            .update(cx, |app, cx| {
                app.settings.saved.notes_font = mono.then(|| "mono".to_owned());
                app.save_settings_soon(cx);
            })
            .ok();
        cx.notify();
    }

    /// The − and + buttons and the Sans and Mono choice, by the note's date.
    fn text_controls(&self, cx: &mut Context<Self>) -> AnyElement {
        let secondary = style::secondary_text(cx);
        let faint = style::tertiary_label(cx);
        let hover = style::primary_opacity(cx, 0.08);
        let chosen_fill = style::primary_opacity(cx, 0.1);
        let fg = cx.theme().foreground;
        let step = |id: &'static str,
                    symbol: &'static str,
                    tip: &'static str,
                    by: f32,
                    enabled: bool,
                    cx: &mut Context<Self>| {
            tipped(
                div()
                    .id(id)
                    .size(px(24.))
                    .rounded(px(5.))
                    .flex()
                    .items_center()
                    .justify_center(),
                tip,
            )
            .text_color(if enabled { secondary } else { faint })
            .when(enabled, |d| {
                d.cursor_pointer()
                    .hover(move |s| s.bg(hover))
                    .on_click(cx.listener(move |this, _, _, cx| this.step_text(by, cx)))
            })
            .child(icons::symbol(symbol).with_size(px(12.)))
        };
        let smaller = step(
            "notes-text-smaller",
            "minus",
            "Smaller text",
            -1.,
            self.text_size > TEXT_MIN,
            cx,
        );
        let larger = step(
            "notes-text-larger",
            "plus",
            "Larger text",
            1.,
            self.text_size < TEXT_MAX,
            cx,
        );
        let face = |id: &'static str,
                    label: &'static str,
                    tip: &'static str,
                    mono: bool,
                    chosen: bool,
                    family: SharedString,
                    cx: &mut Context<Self>| {
            tipped(
                div()
                    .id(id)
                    .h(px(22.))
                    .px(px(8.))
                    .rounded(px(5.))
                    .flex()
                    .items_center()
                    .cursor_pointer(),
                tip,
            )
            .aria_selected(chosen)
            .font_family(family)
            .text_size(px(style::size::SMALL))
            .text_color(if chosen { fg } else { secondary })
            .when(chosen, |d| d.bg(chosen_fill))
            .when(!chosen, |d| d.hover(move |s| s.bg(hover)))
            .on_click(cx.listener(move |this, _, _, cx| this.set_mono(mono, cx)))
            .child(label)
        };
        let sans = face(
            "notes-font-sans",
            "Sans",
            "Set the note in the app's own type",
            false,
            !self.mono,
            cx.theme().font_family.clone(),
            cx,
        );
        let mono = face(
            "notes-font-mono",
            "Mono",
            "Set the note in the app's code font",
            true,
            self.mono,
            cx.theme().mono_font_family.clone(),
            cx,
        );
        h_flex()
            .flex_none()
            .gap(px(2.))
            .items_center()
            .child(smaller)
            .child(
                div()
                    .w(px(22.))
                    .text_center()
                    .text_size(px(style::size::SMALL))
                    .text_color(secondary)
                    .child(format!("{}", self.text_size as i32)),
            )
            .child(larger)
            .child(div().w(px(6.)))
            .child(sans)
            .child(mono)
            .into_any_element()
    }

    fn close(&mut self, cx: &mut Context<Self>) {
        let app = self.app.clone();
        // The app takes the page away, which updates this one: after this update.
        cx.defer(move |cx| {
            app.update(cx, |app, cx| {
                app.close_notes_user(cx);
            })
            .ok();
        });
    }

    // The box's typing help (`NoteEditing`).

    /// Return on a list line starts the next item, and on an empty item ends
    /// the list; anywhere else the editor's own Return goes ahead.
    fn on_enter(&mut self, action: &Enter, window: &mut Window, cx: &mut Context<Self>) {
        let editor = self.editor.read(cx);
        let range = editor.selected_range();
        if action.shift || action.secondary || !range.is_empty() {
            cx.propagate();
            return;
        }
        let text = editor.value().to_string();
        let caret = range.start.min(text.len());
        let start = text[..caret].rfind('\n').map_or(0, |i| i + 1);
        let end = text[caret..].find('\n').map_or(text.len(), |i| caret + i);
        match notes::newline(&text[start..caret], &text[caret..end]) {
            notes::Newline::Plain => {
                cx.propagate();
                return;
            }
            notes::Newline::ContinueList(prefix) => self
                .editor
                .update(cx, |e, cx| e.replace(format!("\n{prefix}"), window, cx)),
            notes::Newline::EndList => self.editor.update(cx, |e, cx| {
                e.set_selected_range(start..caret, cx);
                e.replace("", window, cx);
            }),
        }
        cx.stop_propagation();
        self.body_typed(cx);
    }

    /// The UTF-8 byte offset of the glyph directly under `position`, or `None`
    /// when the pointer sits in the gutter, past a row's end, or outside the text.
    fn char_at_point(&self, position: Point<Pixels>, text: &str, cx: &App) -> Option<usize> {
        let editor = self.editor.read(cx);
        if !editor.input_bounds().contains(&position) {
            return None;
        }
        let line_height = editor.line_height()?;
        let at = editor.offset_for_point(position).min(text.len());
        let hits = |start: usize, end: usize| -> bool {
            let Some(bounds) = editor.range_to_bounds(&(start..end)) else {
                return false;
            };
            if bounds.size.height <= line_height + gpui_kit::px(1.) {
                return bounds.contains(&position);
            }
            // The last character before a soft wrap has its end offset on the next
            // visual row, so check the glyph's own row from its start edge.
            let Some(edge) = editor.range_to_bounds(&(start..start)) else {
                return false;
            };
            position.y >= edge.top()
                && position.y <= edge.bottom()
                && position.x >= edge.left()
                && position.x <= edge.left() + line_height
        };
        if let Some(ch) = text[at..].chars().next().filter(|&c| c != '\n') {
            if hits(at, at + ch.len_utf8()) {
                return Some(at);
            }
        }
        if let Some(ch) = text[..at].chars().next_back().filter(|&c| c != '\n') {
            let prev = at - ch.len_utf8();
            if hits(prev, at) {
                return Some(prev);
            }
        }
        None
    }

    /// What interactive run sits under `position`, if any: a task's box or a link.
    fn interactive_at_point(&self, position: Point<Pixels>, cx: &App) -> Option<InteractiveTarget> {
        let text = self.editor.read(cx).value().to_string();
        let at = self.char_at_point(position, &text, cx)?;
        if let Some(boxed) = notes::spans(&text)
            .into_iter()
            .find(|s| s.kind == Kind::Checkbox && s.range.start <= at && at < s.range.end)
        {
            return Some(InteractiveTarget::Checkbox(boxed.range.start));
        }
        notes::link_at(&text, at).map(|(_, url)| InteractiveTarget::Link(url))
    }

    /// A click on a task's box ticks it, through the editor's own edit so
    /// ⌘Z unticks it, and the caret stays where it was. A press on a link
    /// is remembered so a plain click opens it on release without blocking
    /// drag selection or editing.
    fn on_press(
        &mut self,
        event: &MouseDownEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> bool {
        self.pending_link = None;
        if event.button != MouseButton::Left
            || event.click_count != 1
            || event.modifiers.shift
            || event.modifiers.alt
        {
            return false;
        }
        match self.interactive_at_point(event.position, cx) {
            Some(InteractiveTarget::Checkbox(at)) => self.tick(at, window, cx),
            Some(InteractiveTarget::Link(url)) => {
                self.pending_link = Some((event.position, url));
                false
            }
            None => false,
        }
    }

    /// Opens the link pressed in `on_press` when the pointer was released
    /// on it without dragging or selecting text.
    fn on_release(&mut self, event: &MouseUpEvent, cx: &mut Context<Self>) {
        let Some((down_pos, url)) = self.pending_link.take() else {
            return;
        };
        if event.button != MouseButton::Left
            || event.click_count != 1
            || event.modifiers.shift
            || event.modifiers.alt
        {
            return;
        }
        let drag_limit = gpui_kit::px(4.);
        if (event.position.x - down_pos.x).abs() > drag_limit
            || (event.position.y - down_pos.y).abs() > drag_limit
        {
            return;
        }
        if !self.editor.read(cx).selected_range().is_empty() {
            return;
        }
        if !matches!(
            self.interactive_at_point(event.position, cx),
            Some(InteractiveTarget::Link(ref up_url)) if up_url == &url
        ) {
            return;
        }
        crate::open_gate::open_link(&url, crate::open_gate::Origin::ThisMac, "", cx);
    }

    fn on_hover(&mut self, event: &MouseMoveEvent, cx: &mut Context<Self>) {
        let over = !event.modifiers.alt
            && !event.modifiers.shift
            && self.interactive_at_point(event.position, cx).is_some();
        if self.hovered_hand != over {
            self.hovered_hand = over;
            cx.notify();
        }
    }

    fn tick(&mut self, at: usize, window: &mut Window, cx: &mut Context<Self>) -> bool {
        let text = self.editor.read(cx).value().to_string();
        let Some((range, mark)) = notes::toggled_box(&text, at) else {
            return false;
        };
        self.editor.update(cx, |e, cx| {
            let was = e.selected_range();
            e.set_selected_range(range, cx);
            e.replace(mark, window, cx);
            e.set_selected_range(was, cx);
        });
        self.body_typed(cx);
        true
    }

    // Spelling, as the message box has it (composer_spelling.rs) and sharing
    // its switches: marks and the right-click menu's guesses, but no
    // autocorrection or substitutions, so a note keeps what was typed.

    fn checks(&self, cx: &App) -> Checks {
        self.app
            .upgrade()
            .map(|a| a.read(cx).new_thread.prefs.text_checks)
            .unwrap_or_default()
    }

    fn spelling_soon(&mut self, cx: &mut Context<Self>) {
        if !text_services::AVAILABLE {
            return;
        }
        self.spell_edits += 1;
        let edits = self.spell_edits;
        cx.spawn(async move |this, cx| {
            cx.background_executor().timer(CHECK_AFTER).await;
            this.update(cx, |this, cx| {
                if this.spell_edits == edits {
                    this.refresh_spelling(false, true, cx);
                }
            })
            .ok();
        })
        .detach();
    }

    /// Marks the misspelled words (and grammar, when it's on). `now`: Check
    /// Document Now, which marks even with checking as you type off.
    /// `typing`: the word the caret's in is still being typed and waits.
    fn refresh_spelling(&mut self, now: bool, typing: bool, cx: &mut Context<Self>) {
        let checks = self.checks(cx);
        let (text, selection) = {
            let editor = self.editor.read(cx);
            (editor.value().to_string(), editor.selected_range())
        };
        let on = text_services::AVAILABLE
            && self.selection.is_some()
            && (now || checks.spelling || checks.grammar)
            && text.len() <= MAX_CHECKED;
        self.spell_marks = if on {
            let mut asked = checks;
            asked.spelling = checks.spelling || now;
            let found = threadbear_core::spelling::without_own_words(
                &text,
                text_services::check(&text, 0..text.len(), &asked, false),
            );
            // Code and links aren't words to mark.
            let skip: Vec<Range<usize>> = notes::spans(&text)
                .into_iter()
                .filter(|s| matches!(s.kind, Kind::Code | Kind::CodeBlock | Kind::Link))
                .map(|s| s.range)
                .chain(threadbear_core::spelling::link_targets(&text))
                .collect();
            let caret = (selection.is_empty() && typing && !now).then_some(selection.end);
            threadbear_core::spelling::marks(&found, caret, &skip)
        } else {
            Vec::new()
        };
        let drawn = self
            .spell_marks
            .iter()
            .map(|(r, grammar)| {
                TextDecoration::new(r.clone(), crate::composer_spelling::mark_style(*grammar))
            })
            .collect();
        self.spelling.set(drawn, cx);
    }

    /// The misspelled word the caret or selection is in.
    fn misspelled_here(&self, cx: &App) -> Option<(Range<usize>, String)> {
        let editor = self.editor.read(cx);
        let selection = editor.selected_range();
        let (range, _) = self.spell_marks.iter().find(|(r, grammar)| {
            !grammar && r.start <= selection.start && selection.end <= r.end
        })?;
        Some((range.clone(), editor.value().get(range.clone())?.to_owned()))
    }

    fn change_checks(&mut self, change: impl FnOnce(&mut Checks), cx: &mut Context<Self>) {
        self.app
            .update(cx, |app, _| {
                change(&mut app.new_thread.prefs.text_checks);
                crate::prefs::save(&app.new_thread.prefs);
            })
            .ok();
        self.refresh_spelling(false, false, cx);
    }

    /// The editor's handlers for the right-click menu's spelling items.
    fn spelling_actions(&self, field: Stateful<Div>, cx: &mut Context<Self>) -> Stateful<Div> {
        field
            .on_action(cx.listener(|this, guess: &UseGuess, window, cx| {
                if this.editor.read(cx).value().get(guess.start..guess.end)
                    != Some(guess.was.as_str())
                {
                    return;
                }
                this.editor.update(cx, |e, cx| {
                    e.set_selected_range(guess.start..guess.end, cx);
                    e.replace(guess.word.clone(), window, cx);
                });
                this.refresh_spelling(false, false, cx);
            }))
            .on_action(cx.listener(|this, _: &IgnoreSpelling, _, cx| {
                if let Some((_, word)) = this.misspelled_here(cx) {
                    text_services::ignore(&word);
                    this.refresh_spelling(false, false, cx);
                }
            }))
            .on_action(cx.listener(|this, _: &LearnSpelling, _, cx| {
                if let Some((_, word)) = this.misspelled_here(cx) {
                    text_services::learn(&word);
                    this.refresh_spelling(false, false, cx);
                }
            }))
            .on_action(cx.listener(|this, _: &CheckDocumentNow, _, cx| {
                this.refresh_spelling(true, false, cx)
            }))
            .on_action(cx.listener(|this, _: &ToggleSpellingWhileTyping, _, cx| {
                this.change_checks(|c| c.spelling = !c.spelling, cx)
            }))
            .on_action(cx.listener(|this, _: &ToggleGrammar, _, cx| {
                this.change_checks(|c| c.grammar = !c.grammar, cx)
            }))
    }

    // Drawing.

    fn header(&self, cx: &mut Context<Self>) -> AnyElement {
        let secondary = style::secondary_text(cx);
        let hover = style::primary_opacity(cx, 0.08);
        let list_hidden = if self.docked {
            !self.docked_list_open
        } else {
            self.list_hidden
        };
        let fold_tip = if list_hidden {
            "Show the list of notes"
        } else {
            "Hide the list of notes"
        };
        let fold = tipped(
            div()
                .id("notes-fold")
                .size(px(26.))
                .rounded(px(6.))
                .flex()
                .items_center()
                .justify_center()
                .cursor_pointer()
                .hover(move |s| s.bg(hover)),
            fold_tip,
        )
        .text_color(if list_hidden {
            secondary
        } else {
            cx.theme().foreground
        })
        .on_click(cx.listener(|this, _, _, cx| this.toggle_list(cx)))
        .child(icons::symbol("sidebar.left").with_size(px(14.)));
        let lock = tipped_as(
            div().id("notes-lock").flex_none(),
            "Encrypted on this Mac and never sent anywhere",
            gpui_kit::Role::Image,
        )
        .text_color(style::tertiary_label(cx))
        .child(icons::symbol("lock.fill").with_size(px(10.)));
        let me = cx.entity().downgrade();
        let new = crate::push_button::PushButton::new("notes-new", "New Note", "Start a new note")
            .disabled(self.store.problem.is_some())
            .render(cx, move |_, window, cx| {
                me.update(cx, |this, cx| this.new_note(window, cx)).ok();
            });
        // Where Notes lives: a draggable tab in the main panel (the default) or
        // in the right side panel beside Highlights.
        let app = self.app.clone();
        let docked = self.docked;
        let dock_btn = Button::new("notes-dock")
            .icon(icons::symbol(if docked {
                "arrow.up.left.and.arrow.down.right"
            } else {
                "sidebar.right"
            }))
            .accessibility_label(if docked {
                "Move Notes to the main panel"
            } else {
                "Open Notes in the side panel"
            })
            .small()
            .ghost()
            .tooltip(if docked {
                "Move to Main Panel"
            } else {
                "Open in Side Panel, beside the thread"
            })
            .on_click(move |_, window, cx| {
                app.update(cx, |app, cx| {
                    if docked {
                        app.move_notes_to_main(window, cx);
                    } else {
                        app.move_notes_to_side(window, cx);
                    }
                })
                .ok();
            });
        let close_fill = style::primary_opacity(cx, 0.08);
        let close_hover = style::primary_opacity(cx, 0.14);
        let close = tipped(
            div()
                .id("notes-close")
                .size(px(28.))
                .rounded_full()
                .bg(close_fill)
                .hover(move |s| s.bg(close_hover))
                .flex()
                .items_center()
                .justify_center()
                .cursor_pointer(),
            if docked {
                "Close Notes"
            } else {
                "Close Notes (Esc)"
            },
        )
        .on_click(cx.listener(|this, _, _, cx| this.close(cx)))
        .child(icons::symbol("xmark").with_size(px(12.)));
        h_flex()
            .flex_none()
            .gap(px(if docked { 6. } else { 10. }))
            .pl(px(if docked { 10. } else { 20. }))
            .pr(px(if docked { 10. } else { 28. }))
            .py(px(if docked { 8. } else { 10. }))
            .items_center()
            .border_b(gpui_kit::px(0.5))
            .border_color(style::hairline(cx))
            .child(fold)
            .child(
                div()
                    .text_size(px(if docked { 15. } else { 17. }))
                    .font_weight(FontWeight::SEMIBOLD)
                    .child("Notes"),
            )
            .child(lock)
            .child(div().flex_1())
            .child(new)
            .child(dock_btn)
            .child(close)
            .into_any_element()
    }

    fn list(&self, cx: &mut Context<Self>) -> AnyElement {
        let selected_fill = style::primary_opacity(cx, 0.09);
        let hover = style::primary_opacity(cx, 0.05);
        let secondary = style::secondary_text(cx);
        let mut rows: Vec<AnyElement> = vec![];
        for note in self.store.sorted() {
            let id = note.id.clone();
            let selected = self.selection.as_deref() == Some(id.as_str());
            let (pick, rename, delete) = (id.clone(), id.clone(), id.clone());
            let me = cx.entity().downgrade();
            let row = div()
                .id(SharedString::from(format!("note-row-{id}")))
                .test_support()
                .role(gpui_kit::Role::ListItem)
                .aria_selected(selected)
                .aria_label(SharedString::from(note.title.clone()))
                .w_full()
                .px(px(10.))
                .py(px(7.))
                .rounded(px(7.))
                .cursor_pointer()
                .when(selected, |d| d.bg(selected_fill))
                .when(!selected, |d| d.hover(move |s| s.bg(hover)))
                .tip(note.title.clone())
                .on_click(
                    cx.listener(move |this, _, window, cx| {
                        this.pick(Some(pick.clone()), window, cx)
                    }),
                )
                .child(
                    div()
                        .text_size(px(style::size::LABEL))
                        .font_weight(FontWeight::MEDIUM)
                        .truncate()
                        .child(note.title.clone()),
                )
                .child(
                    div()
                        .text_size(px(style::size::SMALL))
                        .text_color(secondary)
                        .truncate()
                        .child(note.preview()),
                )
                .context_menu(move |menu, _, _| {
                    let (r, d, me_r, me_d) =
                        (rename.clone(), delete.clone(), me.clone(), me.clone());
                    menu.item(
                        PopupMenuItem::new("Rename")
                            .icon(icons::symbol("pencil"))
                            .on_click(move |_, window, cx| {
                                me_r.update(cx, |this, cx| {
                                    this.pick(Some(r.clone()), window, cx);
                                    this.title.update(cx, |t, cx| t.focus(window, cx));
                                    crate::web_panels::keyboard_to_app(window);
                                })
                                .ok();
                            }),
                    )
                    .item(
                        PopupMenuItem::new("Delete")
                            .icon(icons::symbol("trash"))
                            .on_click(move |_, window, cx| {
                                me_d.update(cx, |this, cx| this.ask_delete(d.clone(), window, cx))
                                    .ok();
                            }),
                    )
                });
            rows.push(row.into_any_element());
        }
        if self.store.notes.is_empty() {
            rows.push(
                div()
                    .p(px(14.))
                    .text_size(px(style::size::LABEL))
                    .text_color(secondary)
                    .child("No notes yet. New Note starts one.")
                    .into_any_element(),
            );
        }
        div()
            .id("notes-list")
            .flex_none()
            .when(!self.docked, |d| {
                d.w(px(LIST_WIDTH)).h_full().border_r(gpui_kit::px(0.5))
            })
            .when(self.docked, |d| {
                d.w_full().max_h(px(180.)).border_b(gpui_kit::px(0.5))
            })
            .border_color(style::hairline(cx))
            .overflow_y_scroll()
            .track_scroll(&self.scroll)
            .child(v_flex().p(px(8.)).gap(px(2.)).children(rows))
            .into_any_element()
    }

    fn note(&self, window: &mut Window, cx: &mut Context<Self>) -> AnyElement {
        let secondary = style::secondary_text(cx);
        let Some(note) = self.open_note() else {
            let me = cx.entity().downgrade();
            let new = crate::push_button::PushButton::new(
                "notes-new-empty",
                "New Note",
                "Start a new note",
            )
            .render(cx, move |_, window, cx| {
                me.update(cx, |this, cx| this.new_note(window, cx)).ok();
            });
            return v_flex()
                .flex_1()
                .h_full()
                .items_center()
                .justify_center()
                .gap(px(10.))
                .child(
                    div()
                        .text_color(style::tertiary_label(cx))
                        .child(icons::symbol("note.text").with_size(px(28.))),
                )
                .child(
                    div()
                        .text_color(secondary)
                        .child("Pick a note, or start a new one."),
                )
                .child(new)
                .into_any_element();
        };
        let id = note.id.clone();
        let changed = notes::date_label(note.updated_at, true);
        // A reminder, while it's on, that a readable copy is kept too.
        let changed = match &self.markdown_folder {
            Some(folder) => format!("{changed} \u{00B7} Markdown copy in {}", tilde(folder)),
            None => changed,
        };
        let more = self.more_menu(id, cx);
        // A holder round the kit's field, named for scripts and VoiceOver.
        let title = tipped_as(
            div().id("notes-title").flex_1().min_w_0(),
            "The note's name. Click to rename it",
            gpui_kit::Role::GenericContainer,
        )
        .child(
            Input::new(&self.title)
                .appearance(false)
                .bordered(false)
                .text_size(px(16.))
                .font_weight(FontWeight::SEMIBOLD),
        );
        // The title and the bin, then the date with the type's controls
        // under it, so a narrow page keeps room for the title.
        let header = v_flex()
            .flex_none()
            .gap(px(4.))
            .px(px(if self.docked { 10. } else { 16. }))
            .pt(px(10.))
            .pb(px(6.))
            .border_b(gpui_kit::px(0.5))
            .border_color(style::hairline(cx))
            .child(h_flex().gap(px(8.)).items_center().child(title).child(more))
            .child(
                h_flex()
                    .when(self.docked, |d| d.flex_wrap().gap_y(px(4.)))
                    .gap(px(8.))
                    .items_center()
                    .child(
                        div()
                            .flex_1()
                            .min_w(px(if self.docked { 72. } else { 0. }))
                            .truncate()
                            .text_size(px(style::size::SMALL))
                            .text_color(style::tertiary_label(cx))
                            .child(changed),
                    )
                    .child(self.text_controls(cx)),
            );
        // The app's own sans or code font, at the
        // chosen size on a reading line. The line numbers are drawn in the
        // same type on the same lines, so they stay level with the text.
        let family: SharedString = if self.mono {
            cx.theme().mono_font_family.clone()
        } else {
            cx.theme().font_family.clone()
        };
        let menu_owner = cx.entity().downgrade();
        let editor = Editor::new(&self.editor)
            .h_full()
            .appearance(false)
            .bordered(false)
            .text_size(px(self.text_size))
            .line_height(px(line_height(self.text_size)))
            .font_family(family)
            // A writer's menu, not the code editor's Go to Definition.
            .context_menu(move |_, _, cx| context_menu(&menu_owner, cx));
        let me = cx.entity().downgrade();
        let body = div()
            .id("notes-editor")
            .relative()
            .flex_1()
            .min_h_0()
            .pl(px(4.))
            .pt(px(6.))
            .capture_action(
                cx.listener(|this, action: &Enter, window, cx| this.on_enter(action, window, cx)),
            )
            .capture_any_mouse_down(move |event, window, cx| {
                if me
                    .update(cx, |this, cx| this.on_press(event, window, cx))
                    .unwrap_or(false)
                {
                    cx.stop_propagation();
                    window.prevent_default();
                }
            })
            .on_mouse_up(
                MouseButton::Left,
                cx.listener(|this, event: &MouseUpEvent, _, cx| this.on_release(event, cx)),
            )
            .on_mouse_move(
                cx.listener(|this, event: &MouseMoveEvent, _, cx| this.on_hover(event, cx)),
            );
        let body = self
            .spelling_actions(body, cx)
            .child(editor)
            .when(self.hovered_hand, |d| {
                // Painted after the editor so GPUI's reverse cursor order shows the
                // pointing hand over links and task boxes without blocking editor input.
                d.child(
                    canvas(
                        |bounds, window, _| {
                            (!window.modifiers().alt)
                                .then(|| window.insert_hitbox(bounds, HitboxBehavior::Normal))
                        },
                        |_, hitbox, window, _| {
                            if let Some(hitbox) = hitbox {
                                window.set_cursor_style(CursorStyle::PointingHand, &hitbox);
                            }
                        },
                    )
                    .absolute()
                    .inset_0(),
                )
            });
        let _ = window;
        v_flex()
            .flex_1()
            .min_w_0()
            .h_full()
            .child(header)
            .child(body)
            .into_any_element()
    }
}

impl Render for NotesPage {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        // The highlighter's colours, from the theme as it's drawn now. Made
        // solid over the page: the editor blends a run's colour over its own
        // text colour, so a see-through grey over white came out white.
        let ground = cx.theme().background;
        *self.palette.borrow_mut() = Palette {
            accent: style::control_accent(cx),
            secondary: ground.blend(style::secondary_label(cx)),
            tertiary: ground.blend(style::tertiary_label(cx)),
            code: if cx.theme().is_dark() {
                gpui_kit::rgb(0xff375f).into()
            } else {
                gpui_kit::rgb(0xff2d55).into()
            },
            code_background: style::inline_code_background(cx),
            link: style::link_text(cx),
        };
        let body: AnyElement = match &self.store.problem {
            Some(problem) => div()
                .flex_1()
                .flex()
                .items_center()
                .justify_center()
                .text_color(style::secondary_text(cx))
                .child(problem.clone())
                .into_any_element(),
            None if self.docked => v_flex()
                .flex_1()
                .min_h_0()
                .overflow_hidden()
                .when(self.docked_list_open, |d| d.child(self.list(cx)))
                .child(self.note(window, cx))
                .into_any_element(),
            None => h_flex()
                .flex_1()
                .min_h_0()
                .overflow_hidden()
                .when(!self.list_hidden, |d| d.child(self.list(cx)))
                .child(self.note(window, cx))
                .into_any_element(),
        };
        v_flex()
            .id("notes-page")
            .key_context(PAGE_CONTEXT)
            .track_focus(&self.focus)
            .size_full()
            .bg(cx.theme().background)
            .on_action(cx.listener(|this, _: &CloseNotes, _, cx| {
                // Docked in a side panel, Notes sits beside the thread rather
                // than over it, so Esc leaves the panel where it is.
                if !this.docked {
                    this.close(cx);
                }
            }))
            .on_action(cx.listener(|this, _: &SaveNoteMarkdown, _, cx| this.save_markdown(cx)))
            .child(self.header(cx))
            .child(body)
    }
}

/// The editor's colouring: core's spans (`NoteHighlight`), worked out again
/// on each change (a note is small), painted in runs that cover what's asked.
struct NoteHighlighter {
    spans: Vec<notes::Span>,
    palette: Rc<RefCell<Palette>>,
}

impl NoteHighlighter {
    fn style(&self, span: &notes::Span) -> HighlightStyle {
        let p = *self.palette.borrow();
        let bold = Some(FontWeight::BOLD);
        match span.kind {
            // The Swift app sizes headings by level; GPUI's runs can't, so they're bold.
            Kind::Heading => HighlightStyle {
                font_weight: bold,
                ..Default::default()
            },
            Kind::Checkbox | Kind::ListMarker => HighlightStyle {
                font_weight: bold,
                color: Some(p.accent),
                ..Default::default()
            },
            Kind::Done => HighlightStyle {
                color: Some(p.secondary),
                strikethrough: Some(StrikethroughStyle {
                    thickness: gpui_kit::px(1.),
                    color: Some(p.secondary),
                }),
                ..Default::default()
            },
            Kind::Bold => HighlightStyle {
                font_weight: bold,
                ..Default::default()
            },
            Kind::Italic => HighlightStyle {
                font_style: Some(FontStyle::Italic),
                ..Default::default()
            },
            Kind::Code | Kind::CodeBlock => HighlightStyle {
                color: Some(p.code),
                background_color: Some(p.code_background),
                ..Default::default()
            },
            Kind::Link => HighlightStyle {
                color: Some(p.link),
                underline: Some(UnderlineStyle {
                    thickness: gpui_kit::px(1.),
                    color: Some(p.link),
                    wavy: false,
                }),
                ..Default::default()
            },
            Kind::Quote => HighlightStyle {
                color: Some(p.secondary),
                ..Default::default()
            },
            Kind::Mark => HighlightStyle {
                color: Some(p.tertiary),
                ..Default::default()
            },
        }
    }
}

impl InputHighlighter for NoteHighlighter {
    fn language(&self) -> SharedString {
        NOTE_LANGUAGE.into()
    }

    fn update(
        &mut self,
        _edit: Option<InputEdit>,
        text: &Rope,
        _folding: bool,
        _window: &mut Window,
        _cx: &mut Context<EditorState>,
    ) {
        self.spans = notes::spans(&text.to_string());
    }

    fn styles(
        &self,
        range: &Range<usize>,
        _resolver: &dyn HighlightStyleResolver,
    ) -> Vec<(Range<usize>, HighlightStyle)> {
        let hits: Vec<&notes::Span> = self
            .spans
            .iter()
            .filter(|s| s.range.start < range.end && s.range.end > range.start)
            .collect();
        let mut cuts: Vec<usize> = vec![range.start, range.end];
        for s in &hits {
            cuts.push(s.range.start.clamp(range.start, range.end));
            cuts.push(s.range.end.clamp(range.start, range.end));
        }
        cuts.sort_unstable();
        cuts.dedup();
        let mut out: Vec<(Range<usize>, HighlightStyle)> = Vec::new();
        for pair in cuts.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            // Later spans over earlier ones, as the Swift app adds attributes.
            let style = hits
                .iter()
                .filter(|s| s.range.start <= a && s.range.end >= b)
                .fold(HighlightStyle::default(), |acc, s| {
                    acc.highlight(self.style(s))
                });
            match out.last_mut() {
                Some((last, prev)) if *prev == style && last.end == a => last.end = b,
                _ => out.push((a..b, style)),
            }
        }
        out
    }

    fn fold_ranges(&self, _text: &Rope) -> Vec<FoldRange> {
        vec![]
    }
}

/// The note's right-click menu: the guesses for a misspelled word, Ignore
/// and Learn Spelling, Cut, Copy, Paste and Select All, then Spelling and
/// Grammar. Off a Mac there's no spell checker, so just the editing items.
fn context_menu(page: &WeakEntity<NotesPage>, cx: &mut App) -> NativeMenu {
    let mut menu = NativeMenu::new();
    let Some(page) = page.upgrade() else {
        return menu;
    };
    // Checked now, the word clicked in included: the marks may be waiting
    // for typing to pause.
    page.update(cx, |p, cx| p.refresh_spelling(false, false, cx));
    let (editor, misspelled, checks) = {
        let p = page.read(cx);
        (p.editor.clone(), p.misspelled_here(cx), p.checks(cx))
    };
    if let Some((range, was)) = misspelled {
        let text = editor.read(cx).value().to_string();
        let guesses = text_services::guesses(&text, range.clone());
        if guesses.is_empty() {
            menu = menu.menu_with_disabled("No Guesses Found", true, Box::new(IgnoreSpelling));
        }
        for word in guesses.into_iter().take(8) {
            menu = menu.menu(
                word.clone(),
                Box::new(UseGuess {
                    word,
                    was: was.clone(),
                    start: range.start,
                    end: range.end,
                }),
            );
        }
        menu = menu
            .separator()
            .menu("Ignore Spelling", Box::new(IgnoreSpelling))
            .menu("Learn Spelling", Box::new(LearnSpelling))
            .separator();
    }
    let has_selection = !editor.read(cx).selected_range().is_empty();
    menu = menu
        .menu_with_disabled("Cut", !has_selection, Box::new(Cut))
        .menu_with_disabled("Copy", !has_selection, Box::new(Copy))
        .menu("Paste", Box::new(Paste))
        .separator()
        .menu("Select All", Box::new(SelectAll));
    if !text_services::AVAILABLE {
        return menu;
    }
    let spelling = NativeMenu::new()
        .menu("Check Document Now", Box::new(CheckDocumentNow))
        .separator()
        .menu_with_check(
            "Check Spelling While Typing",
            checks.spelling,
            Box::new(ToggleSpellingWhileTyping),
        )
        .menu_with_check(
            "Check Grammar With Spelling",
            checks.grammar,
            Box::new(ToggleGrammar),
        );
    menu.separator().submenu("Spelling and Grammar", spelling)
}

/// A path under the home folder written as ~/..., as people say it.
fn tilde(path: &std::path::Path) -> String {
    let home = crate::files::home_dir();
    let shown = path.to_string_lossy();
    match shown.strip_prefix(&home) {
        Some(rest) => format!("~{rest}"),
        None => shown.into_owned(),
    }
}

/// `sidePanel`: Open in Side Panel (true) or Move to Main Panel (false);
/// `closePanel`: the dock tab's ×. Some when the command is done.
#[cfg(feature = "automation")]
fn dock_automation(
    app: &Entity<Threadbear>,
    cmd: &Value,
    window: &mut Window,
    cx: &mut App,
) -> Option<Value> {
    if let Some(side) = cmd["sidePanel"].as_bool() {
        app.update(cx, |app, cx| {
            if side {
                app.move_notes_to_side(window, cx);
            } else {
                app.move_notes_to_main(window, cx);
            }
        });
        return Some(json!("ok"));
    }
    if cmd["closePanel"].as_bool() == Some(true) {
        app.update(cx, |app, cx| app.close_notes_panel(cx));
        return Some(json!("ok closed"));
    }
    None
}

/// The automation's `notes` command (features/notes.feature): Notes opened,
/// or with `rename` the open note renamed through its title field, `pick` a
/// note picked from the list, `tick` the box on that line clicked, `delete`
/// the … menu's Delete Note chosen for the open note, and `confirm` the
/// delete that's asking answered Delete.
#[cfg(feature = "automation")]
pub(crate) fn automation(
    app: &Entity<Threadbear>,
    cmd: &Value,
    window: &mut Window,
    cx: &mut App,
) -> Result<Value, String> {
    use gpui_kit::test::{TestEventExt as _, TestWindowExt as _};
    if let Some(done) = dock_automation(app, cmd, window, cx) {
        return Ok(done);
    }
    if cmd["close"].as_bool() == Some(true) {
        app.update(cx, |t, cx| t.close_notes_user(cx));
        return Ok(json!("ok closed"));
    }
    if app.read(cx).notes_page.is_none() || !app.read(cx).notes_showing(cx) {
        app.update(cx, |t, cx| t.open_notes(window, cx));
    }
    let Some(page) = app.read(cx).notes_page.clone() else {
        return Err("Show Notes is off".into());
    };
    if let Some(title) = cmd["rename"].as_str() {
        page.update(cx, |p, cx| {
            p.title
                .update(cx, |t, cx| t.set_value(title.to_owned(), window, cx));
            p.commit_title(cx);
            p.show_title(window, cx);
        });
    }
    if let Some(title) = cmd["pick"].as_str() {
        let id = page
            .read(cx)
            .store
            .notes
            .iter()
            .find(|n| n.title == title)
            .map(|n| n.id.clone())
            .ok_or_else(|| format!("no note called {title:?}"))?;
        page.update(cx, |p, cx| p.pick(Some(id), window, cx));
    }
    if cmd["delete"].as_bool() == Some(true) {
        let id = page.read(cx).selection.clone().ok_or("no note is open")?;
        page.update(cx, |p, cx| p.ask_delete(id, window, cx));
    }
    if let Some(line) = cmd["tick"].as_u64() {
        // Through a real click on the box, where it's drawn.
        window.render_frame(cx);
        let text = page.read(cx).editor.read(cx).value().to_string();
        let start: usize = text
            .split('\n')
            .take(line.saturating_sub(1) as usize)
            .map(|l| l.len() + 1)
            .sum();
        let at = notes::spans(&text)
            .into_iter()
            .find(|s| {
                s.kind == Kind::Checkbox
                    && s.range.start >= start
                    && !text[start..s.range.start].contains('\n')
            })
            .map(|s| s.range.start)
            .ok_or_else(|| format!("no box on line {line}"))?;
        let bounds = page
            .read(cx)
            .editor
            .read(cx)
            .range_to_bounds(&(at + 1..at + 2))
            .ok_or("the box isn't on screen")?;
        let point = bounds.center();
        window.pointer_move(point, None, cx);
        window.pointer_down(point, MouseButton::Left, cx);
        window.pointer_up(point, MouseButton::Left, cx);
        window.render_frame(cx);
    }
    if let Some(needle) = cmd["clickLink"].as_str() {
        // Through a real click on the link text, where it's drawn.
        window.render_frame(cx);
        let text = page.read(cx).editor.read(cx).value().to_string();
        let at = text
            .find(needle)
            .ok_or_else(|| format!("no {needle:?} in the note"))?;
        let ch_len = text[at..].chars().next().map_or(1, char::len_utf8);
        let bounds = page
            .read(cx)
            .editor
            .read(cx)
            .range_to_bounds(&(at..at + ch_len))
            .ok_or("the link isn't on screen")?;
        let point = bounds.center();
        window.pointer_move(point, None, cx);
        window.pointer_down(point, MouseButton::Left, cx);
        window.pointer_up(point, MouseButton::Left, cx);
        window.render_frame(cx);
    }
    // `textSize` steps it (-1 or 1, through the buttons' own handler), and
    // `font` sets "sans" or "mono".
    if let Some(by) = cmd["textSize"].as_f64() {
        page.update(cx, |p, cx| p.step_text(by.signum() as f32, cx));
    }
    if let Some(font) = cmd["font"].as_str() {
        page.update(cx, |p, cx| p.set_mono(font == "mono", cx));
    }
    if cmd["confirm"].as_bool() == Some(true) {
        let title = page
            .read(cx)
            .deleting
            .clone()
            .ok_or("no delete is asking")?;
        let id = page
            .read(cx)
            .store
            .notes
            .iter()
            .find(|n| n.title == title)
            .map(|n| n.id.clone())
            .ok_or("the note has gone")?;
        page.update(cx, |p, cx| p.delete(&id, window, cx));
        window.close_dialog(cx);
    }
    Ok(json!("ok"))
}

#[cfg(test)]
mod tests {
    use super::{line_height, stepped_size, TEXT_MAX, TEXT_MIN, TEXT_SIZE};

    #[test]
    fn the_text_size_stays_within_its_bounds() {
        assert_eq!(stepped_size(TEXT_SIZE, 1.), 16.);
        assert_eq!(stepped_size(TEXT_SIZE, -1.), 14.);
        assert_eq!(stepped_size(TEXT_MAX, 1.), TEXT_MAX);
        assert_eq!(stepped_size(TEXT_MIN, -1.), TEXT_MIN);
        assert_eq!(
            stepped_size(40., 0.),
            TEXT_MAX,
            "a size from the file, brought within them"
        );
        assert_eq!(stepped_size(f32::NAN, 0.), TEXT_SIZE);
        assert_eq!(stepped_size(14.6, 0.), 15.);
    }

    #[test]
    fn lines_are_whole_points_and_roomier_than_code() {
        for size in 12..=22 {
            let line = line_height(size as f32);
            assert_eq!(line, line.round());
            assert!(line >= size as f32 * 1.5, "{size}");
        }
    }
}
