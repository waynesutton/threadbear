//! fork: tasks. The small sheets the old Tasks page and One Tasks share
//! (prds/tasks-merge.md): a due date with a time, linking a Linear issue,
//! and reading pictures to attach.
use crate::style::{self, px};
use crate::tips::Tip as _;
use gpui_kit::component::calendar::{Calendar, CalendarState};
use gpui_kit::component::checkbox::Checkbox;
use gpui_kit::component::dialog::DialogButtonProps;
use gpui_kit::component::input::{Input, InputState};
use gpui_kit::component::time_field::{HourCycle, TimeField, TimeFieldState, TimePrecision};
use gpui_kit::component::{h_flex, v_flex, WindowExt as _};
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::{json, Value};
use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::rc::Rc;
use threadbear_core::chrono::{NaiveDate, NaiveTime};

/// Any day on a calendar, and a time if you want one.
pub(crate) fn pick_due(
    title: &str,
    day: Option<NaiveDate>,
    had_time: Option<NaiveTime>,
    save: impl Fn(NaiveDate, Option<NaiveTime>, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    style::refresh_system_clock();
    let start = day.unwrap_or_else(crate::tasks_page::today);
    let calendar = cx.new(|cx| {
        let mut state = CalendarState::new(window, cx);
        state.set_date(start, window, cx);
        state
    });
    let time = cx.new(|cx| {
        let cycle = if style::uses_24_hour_clock() {
            HourCycle::H23
        } else {
            HourCycle::H12
        };
        let mut state = TimeFieldState::new(window, cx)
            .precision(TimePrecision::Minute)
            .hour_cycle(cycle);
        let nine = || NaiveTime::from_hms_opt(9, 0, 0).unwrap_or_default();
        state.set_time(had_time.unwrap_or_else(nine), window, cx);
        state
    });
    let timed = Rc::new(Cell::new(had_time.is_some()));
    let save = Rc::new(save);
    let title = title.to_owned();
    window.open_alert_dialog(cx, move |dialog, _, _| {
        let (save, calendar, time, timed) =
            (save.clone(), calendar.clone(), time.clone(), timed.clone());
        let toggle = timed.clone();
        dialog
            .title(format!("Due date for {title}"))
            .width(px(360.))
            .child(
                v_flex()
                    .items_center()
                    .gap(px(10.))
                    .child(
                        div()
                            .id("task-due-day")
                            .tip("Day it's due")
                            .child(Calendar::new(&calendar)),
                    )
                    .child(
                        h_flex()
                            .gap(px(10.))
                            .items_center()
                            .child(
                                Checkbox::new("task-due-timed")
                                    .label("At a time")
                                    .checked(timed.get())
                                    .tooltip("Remind me when it's due, as set in Tasks' sliders")
                                    .on_click(move |on: &bool, window, _| {
                                        toggle.set(*on);
                                        window.refresh();
                                    }),
                            )
                            .child(
                                div()
                                    .id("task-due-time")
                                    .w(px(125.))
                                    .tip("Time it's due")
                                    .when(!timed.get(), |d| d.opacity(0.4))
                                    .child(TimeField::new(&time)),
                            ),
                    ),
            )
            .button_props(
                DialogButtonProps::default()
                    .ok_text("Set due date")
                    .show_cancel(true),
            )
            .on_ok(move |_, _, cx| {
                let Some(day) = calendar.read(cx).date().start() else {
                    return false;
                };
                let at = timed.get().then(|| time.read(cx).time());
                save(day, at, cx);
                true
            })
    });
}

/// Link to Linear issue…: a key or a link, and whether to keep it in sync.
pub(crate) fn link_linear(
    title: &str,
    link: impl Fn(String, bool, &mut App) + 'static,
    window: &mut Window,
    cx: &mut App,
) {
    let field = cx.new(|cx| InputState::new(window, cx).placeholder("ENG-123 or a Linear link"));
    let sync = Rc::new(Cell::new(true));
    let (typed, title, link) = (field.clone(), title.to_owned(), Rc::new(link));
    window.open_alert_dialog(cx, move |dialog, _, _| {
        let (field, sync, link) = (typed.clone(), sync.clone(), link.clone());
        let toggle = sync.clone();
        dialog
            .title(format!("Link {title} to a Linear issue"))
            .width(px(400.))
            .child(
                v_flex()
                    .gap(px(10.))
                    .child(
                        div()
                            .id("linear-link-issue")
                            .tip("The issue's key, like ENG-123, or its link")
                            .child(Input::new(&typed)),
                    )
                    .child(
                        Checkbox::new("linear-link-sync")
                            .label("Keep in sync with Linear")
                            .checked(sync.get())
                            .tooltip("Its status and comments follow the issue")
                            .on_click(move |on: &bool, window, _| {
                                toggle.set(*on);
                                window.refresh();
                            }),
                    ),
            )
            .button_props(
                DialogButtonProps::default()
                    .ok_text("Link")
                    .show_cancel(true),
            )
            .on_ok(move |_, _, cx| {
                let issue = field.read(cx).value().trim().to_string();
                if issue.is_empty() {
                    return false;
                }
                link(issue, sync.get(), cx);
                true
            })
    });
    field.update(cx, |f, cx| f.focus(window, cx));
    crate::web_panels::keyboard_to_app(window);
}

/// The pictures on the clipboard: a screenshot, or files copied in Finder.
/// Copied words, even with a picture beside them, are words.
pub(crate) fn copied_pictures(cx: &App) -> Vec<PathBuf> {
    let mut pictures: Vec<PathBuf> = crate::composer_media::read(false).unwrap_or_default();
    if pictures.is_empty() {
        if let Some(item) = cx.read_from_clipboard() {
            let (mut images, mut has_text) = (Vec::new(), false);
            for entry in item.entries() {
                match entry {
                    ClipboardEntry::ExternalPaths(p) => pictures.extend(p.paths().iter().cloned()),
                    ClipboardEntry::Image(image) => images.push(image.clone()),
                    ClipboardEntry::String(_) => has_text = true,
                }
            }
            // Rich text from a browser carries an image flavour too: it stays text.
            if pictures.is_empty() && !has_text {
                pictures = images
                    .iter()
                    .filter_map(crate::composer::save_pasted_image)
                    .collect();
            }
        }
    }
    pictures.retain(|p| crate::composer::is_picture(p));
    pictures
}

/// A picture on this Mac as base64, for the runner, which may be another machine.
pub(crate) fn picture_base64(path: &Path) -> Result<Value, String> {
    let read =
        threadbear_core::local_files::read(&json!({"path": path, "maxBytes": 10 * 1024 * 1024}))
            .map_err(|e| format!("Could not read that picture: {e}"))?;
    if read["truncated"] == true {
        return Err("Choose a picture under 10 MB.".to_string());
    }
    Ok(read["data"].clone())
}
