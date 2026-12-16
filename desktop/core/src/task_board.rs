//! fork: tasks. Wayne's board columns over Mike's project tasks
//! (prds/tasks-merge.md). A column is a task state plus an optional list
//! name; the rules match `convex/taskForkFields.ts` (`columnOf`, `placeIn`).

use chrono::{DateTime, Local, NaiveDate, NaiveDateTime, NaiveTime};
use serde::Deserialize;

use crate::project_tasks::State;
use crate::task_dates::{self, Due};

pub const BOARD_HOME: &str = "building";

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
pub struct BoardColumn {
    pub id: String,
    pub name: String,
    pub state: State,
    #[serde(default)]
    pub list: Option<String>,
    #[serde(default)]
    pub archived: bool,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BoardView {
    List,
    #[default]
    Board,
}

#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Board {
    pub columns: Vec<BoardColumn>,
    #[serde(default)]
    pub order: Vec<String>,
    #[serde(default)]
    pub default_view: BoardView,
    /// The old Tasks were copied in: this is the one Tasks.
    #[serde(default)]
    pub copied: bool,
}

/// A project task's due date and its time, when it has one, on this Mac's
/// clock. One with a zone (an agent's) is turned into local time.
pub fn due_parts(due: &str) -> Option<(NaiveDate, Option<NaiveTime>)> {
    if let Ok(at) = DateTime::parse_from_rfc3339(due) {
        let at = at.with_timezone(&Local);
        return Some((at.date_naive(), Some(at.time())));
    }
    let day = task_dates::parse(due.get(..10)?)?;
    match due.get(10..) {
        None | Some("") => Some((day, None)),
        Some(rest) => {
            let time = task_dates::parse_time(rest.strip_prefix('T')?.get(..5)?)?;
            Some((day, Some(time)))
        }
    }
}

/// A day and time as a project task's `due` keeps them.
pub fn due_value(day: NaiveDate, time: Option<NaiveTime>) -> String {
    match time {
        Some(t) => format!("{}T{}", task_dates::format(day), task_dates::format_time(t)),
        None => task_dates::format(day),
    }
}

/// Overdue, today or later; today with its time already gone is overdue.
pub fn due_when(day: NaiveDate, time: Option<NaiveTime>, now: NaiveDateTime) -> Due {
    if day == now.date() && time.is_some_and(|t| t <= now.time()) {
        return Due::Overdue;
    }
    task_dates::due_state(day, now.date())
}

/// "Today 3:00 PM", "Dec 18".
pub fn due_label(
    day: NaiveDate,
    time: Option<NaiveTime>,
    today: NaiveDate,
    twenty_four: bool,
) -> String {
    let label = task_dates::chip_label(day, today);
    match time {
        Some(t) => format!("{label} {}", task_dates::time_label(t, twenty_four)),
        None => label,
    }
}

/// Where a card dropped before another goes, between it and the one above,
/// until the runner answers with the order it chose.
pub fn order_before(orders: &[f64], before: f64) -> f64 {
    orders
        .iter()
        .copied()
        .filter(|o| *o < before)
        .max_by(f64::total_cmp)
        .map_or(before - 1., |above| (above + before) / 2.)
}

fn list_key(list: Option<&str>) -> String {
    list.unwrap_or("").trim().to_lowercase()
}

impl Board {
    /// The active columns in the saved order, each once, then any the order
    /// leaves out.
    pub fn ordered(&self) -> Vec<&BoardColumn> {
        let active: Vec<&BoardColumn> = self.columns.iter().filter(|c| !c.archived).collect();
        let mut out: Vec<&BoardColumn> = Vec::with_capacity(active.len());
        for id in &self.order {
            if let Some(c) = active.iter().find(|c| &c.id == id) {
                if !out.iter().any(|o| o.id == c.id) {
                    out.push(c);
                }
            }
        }
        for c in active {
            if !out.iter().any(|o| o.id == c.id) {
                out.push(c);
            }
        }
        out
    }

    /// The column a task shows in: its exact state and list, then a plain
    /// column of its state, then the first of its state, then Building.
    pub fn column_of(&self, state: State, list: Option<&str>) -> &str {
        let active = || self.columns.iter().filter(|c| !c.archived);
        let key = list_key(list);
        let state = if state == State::Other {
            State::Todo
        } else {
            state
        };
        if let Some(c) = active().find(|c| c.state == state && list_key(c.list.as_deref()) == key) {
            return &c.id;
        }
        if let Some(c) = active().find(|c| c.state == state && c.list.is_none()) {
            return &c.id;
        }
        if let Some(c) = active().find(|c| c.state == state) {
            return &c.id;
        }
        active()
            .find(|c| c.id == BOARD_HOME)
            .or_else(|| active().next())
            .map_or(BOARD_HOME, |c| c.id.as_str())
    }

    pub fn column(&self, id: &str) -> Option<&BoardColumn> {
        self.columns.iter().find(|c| c.id == id)
    }
}

impl BoardColumn {
    /// What moving a task here sets: its state and list (null clears it).
    pub fn placement(&self) -> serde_json::Value {
        serde_json::json!({ "state": self.state.wire(), "list": self.list })
    }

    pub fn deletable(&self) -> bool {
        self.id != BOARD_HOME
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_due_date_reads_with_or_without_a_time() {
        let (day, time) = due_parts("2026-12-18T15:00").unwrap();
        assert_eq!(due_value(day, time), "2026-12-18T15:00");
        assert_eq!(due_label(day, time, day, false), "Today 3:00 PM");
        assert_eq!(due_parts("2026-12-18").unwrap().1, None);
        assert_eq!(due_parts("2026-12-18T15:00:30").unwrap().1, time);
        assert!(due_parts("2026-12-18T15:00:00.000Z").unwrap().1.is_some());
        assert!(due_parts("soon").is_none());
        assert!(due_parts("2026-12-18 noon").is_none());
        let at = |t: &str| day.and_time(task_dates::parse_time(t).unwrap());
        assert_eq!(due_when(day, time, at("14:59")), Due::Today);
        assert_eq!(due_when(day, time, at("15:00")), Due::Overdue);
        assert_eq!(due_when(day, None, at("23:00")), Due::Today);
    }

    #[test]
    fn a_dropped_card_sits_between_its_neighbours() {
        assert_eq!(order_before(&[1., 2., 4.], 4.), 3.);
        assert_eq!(order_before(&[1., 2.], 1.), 0.);
    }

    fn defaults() -> Board {
        serde_json::from_value(serde_json::json!({
            "columns": [
                { "id": "backlog", "name": "Backlog", "state": "todo", "list": "Backlog" },
                { "id": "on-deck", "name": "On Deck", "state": "todo", "list": "Up next" },
                { "id": "shaping", "name": "Shaping", "state": "doing", "list": "Shaping" },
                { "id": "building", "name": "Building", "state": "todo" },
                { "id": "observing", "name": "Observing", "state": "doing", "list": "Observing" },
                { "id": "done", "name": "Done", "state": "done" },
                { "id": "paused", "name": "Paused", "state": "waiting", "list": "Paused" },
                { "id": "canceled", "name": "Canceled", "state": "dropped" }
            ],
            "order": ["done", "nope", "done"],
            "defaultView": "board"
        }))
        .unwrap()
    }

    #[test]
    fn every_task_lands_in_one_column_as_the_backend_says() {
        let b = defaults();
        assert_eq!(b.column_of(State::Todo, None), "building");
        assert_eq!(b.column_of(State::Todo, Some("Backlog")), "backlog");
        assert_eq!(b.column_of(State::Todo, Some("up next")), "on-deck");
        assert_eq!(b.column_of(State::Doing, None), "shaping");
        assert_eq!(b.column_of(State::Doing, Some("Observing")), "observing");
        assert_eq!(b.column_of(State::Waiting, None), "paused");
        assert_eq!(b.column_of(State::Dropped, None), "canceled");
        assert_eq!(b.column_of(State::Todo, Some("Someday")), "building");
    }

    #[test]
    fn order_keeps_each_active_column_once() {
        let mut b = defaults();
        b.columns[4].archived = true;
        let ids: Vec<&str> = b.ordered().iter().map(|c| c.id.as_str()).collect();
        assert_eq!(
            ids,
            ["done", "backlog", "on-deck", "shaping", "building", "paused", "canceled"]
        );
        assert_eq!(b.column_of(State::Doing, Some("Observing")), "shaping");
    }

    #[test]
    fn placement_clears_the_list_for_a_plain_column() {
        let b = defaults();
        assert_eq!(
            b.column("building").unwrap().placement(),
            serde_json::json!({ "state": "todo", "list": null })
        );
        assert_eq!(
            b.column("paused").unwrap().placement(),
            serde_json::json!({ "state": "waiting", "list": "Paused" })
        );
        assert!(!b.column("building").unwrap().deletable());
    }
}
