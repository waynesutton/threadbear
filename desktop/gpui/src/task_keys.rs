// fork: tasks. Linear-style shortcut keys and favorite star icon for One Tasks
// (task_fork.rs).
use crate::icons;
use crate::style::{self, px};
use gpui_kit::component::{Icon, Sizable as _};
use gpui_kit::prelude::*;
use gpui_kit::{rgb, App, Hsla, Modifiers};

/// What a key does on the list or board, as Linear's keys for an issue.
#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) enum TaskKey {
    /// C
    NewTask,
    /// S
    Status,
    /// P
    Priority,
    /// Shift-D
    Due,
    /// Cmd-Shift-D
    ClearDue,
    /// Cmd-Backspace
    Delete,
    /// Shift-R
    Rename,
    /// Ctrl-Shift-I
    Description,
    /// Option-F
    Favorite,
    /// /
    Search,
}

pub(crate) fn task_key(key: &str, m: &Modifiers) -> Option<TaskKey> {
    if m.function {
        return None;
    }
    Some(match (key, m.platform, m.control, m.alt, m.shift) {
        ("c", false, false, false, false) => TaskKey::NewTask,
        ("s", false, false, false, false) => TaskKey::Status,
        ("p", false, false, false, false) => TaskKey::Priority,
        ("d", false, false, false, true) => TaskKey::Due,
        ("d", true, false, false, true) => TaskKey::ClearDue,
        ("backspace", true, false, false, false) => TaskKey::Delete,
        ("r", false, false, false, true) => TaskKey::Rename,
        ("i", false, true, false, true) => TaskKey::Description,
        ("f", false, false, true, false) => TaskKey::Favorite,
        ("/", false, false, false, false) => TaskKey::Search,
        _ => return None,
    })
}

pub(crate) fn favorite_icon(on: bool, size: f32, cx: &App) -> Icon {
    if on {
        icons::symbol("star.fill")
            .with_size(px(size))
            .text_color(Hsla::from(rgb(0xe2a336)))
    } else {
        icons::symbol("star")
            .with_size(px(size))
            .text_color(style::secondary_label(cx))
    }
}

#[cfg(test)]
mod tests {
    use super::{task_key, TaskKey};
    use gpui_kit::Modifiers;

    fn mods(cmd: bool, ctrl: bool, alt: bool, shift: bool) -> Modifiers {
        Modifiers {
            platform: cmd,
            control: ctrl,
            alt,
            shift,
            function: false,
        }
    }

    #[test]
    fn linear_keys_map_to_what_tasks_has() {
        let none = mods(false, false, false, false);
        assert_eq!(task_key("c", &none), Some(TaskKey::NewTask));
        assert_eq!(task_key("s", &none), Some(TaskKey::Status));
        assert_eq!(task_key("p", &none), Some(TaskKey::Priority));
        assert_eq!(
            task_key("d", &mods(false, false, false, true)),
            Some(TaskKey::Due)
        );
        assert_eq!(
            task_key("d", &mods(true, false, false, true)),
            Some(TaskKey::ClearDue)
        );
        assert_eq!(
            task_key("backspace", &mods(true, false, false, false)),
            Some(TaskKey::Delete)
        );
        assert_eq!(
            task_key("r", &mods(false, false, false, true)),
            Some(TaskKey::Rename)
        );
        assert_eq!(
            task_key("i", &mods(false, true, false, true)),
            Some(TaskKey::Description)
        );
        assert_eq!(
            task_key("f", &mods(false, false, true, false)),
            Some(TaskKey::Favorite)
        );
        assert_eq!(task_key("/", &none), Some(TaskKey::Search));
    }

    #[test]
    fn other_keys_and_extra_modifiers_do_nothing() {
        for key in ["a", "i", "l", "h", "e", "t"] {
            assert_eq!(
                task_key(key, &mods(false, false, false, false)),
                None,
                "{key}"
            );
        }
        assert_eq!(task_key("e", &mods(false, false, false, true)), None);
        assert_eq!(task_key("h", &mods(false, false, false, true)), None);
        assert_eq!(task_key("s", &mods(true, false, false, false)), None);
        assert_eq!(task_key("p", &mods(true, false, false, false)), None);
        assert_eq!(task_key("c", &mods(true, false, false, false)), None);
        assert_eq!(task_key("d", &mods(false, false, false, false)), None);
        assert_eq!(
            task_key("backspace", &mods(false, false, false, false)),
            None
        );
    }

    #[test]
    fn none_clash_with_the_apps_default_shortcuts() {
        use threadbear_core::shortcuts::ShortcutCommand;
        let mine = [
            ("c", mods(false, false, false, false)),
            ("s", mods(false, false, false, false)),
            ("p", mods(false, false, false, false)),
            ("d", mods(false, false, false, true)),
            ("d", mods(true, false, false, true)),
            ("backspace", mods(true, false, false, false)),
            ("r", mods(false, false, false, true)),
            ("i", mods(false, true, false, true)),
            ("f", mods(false, false, true, false)),
            ("/", mods(false, false, false, false)),
        ];
        for command in ShortcutCommand::ALL {
            let Some(key) = command.default_key() else {
                continue;
            };
            let chord = key.chord(true);
            for (k, m) in &mine {
                let mut ours = String::new();
                if m.control {
                    ours.push_str("ctrl-");
                }
                if m.alt {
                    ours.push_str("alt-");
                }
                if m.shift {
                    ours.push_str("shift-");
                }
                if m.platform {
                    ours.push_str("cmd-");
                }
                ours.push_str(k);
                assert!(
                    !same_chord(&chord, &ours),
                    "{command:?} uses {chord}, as Tasks' {ours} does"
                );
            }
        }
    }

    fn same_chord(a: &str, b: &str) -> bool {
        let parts = |s: &str| {
            let mut p: Vec<String> = s.split('-').map(String::from).collect();
            p.sort();
            p
        };
        parts(a) == parts(b)
    }
}
