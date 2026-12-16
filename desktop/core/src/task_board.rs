//! fork: tasks. Wayne's board columns over Mike's project tasks
//! (prds/tasks-merge.md). A column is a task state plus an optional list
//! name; the rules match `convex/taskForkFields.ts` (`columnOf`, `placeIn`).

use serde::Deserialize;

use crate::project_tasks::State;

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
