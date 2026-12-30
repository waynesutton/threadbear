// Reordering the Threads sidebar's sections by dragging their headings:
// the default order (Starred at the top), normalising a saved order,
// moving one section among the visible ones while keeping hidden ones in
// place, and tracking which compact slot the pointer targets during a drag
// without a jump when tall sections above fold shut on pickup.
// The GPUI view and pointer handling live in desktop/gpui/src/section_drag.rs.
use crate::inbox::Section;
use crate::plugin_sections::plugin_key;

/// Default sidebar section order: Starred stays at the very top, above
/// Inbox, Running, Hibernating and Archived.
pub const DEFAULT_SECTION_ORDER: [&str; 5] =
    ["starred", "inbox", "running", "hibernating", "archived"];

/// Prefix for per-project sections pinned into the Threads sidebar.
pub const PROJECT_SECTION_PREFIX: &str = "project:";

/// Pointer movement (in points) before a press on a heading becomes a drag
/// instead of a click to fold or unfold.
pub const DRAG_THRESHOLD: f32 = 5.;

/// Downward movement (in points) past the pickup point that engages a drag
/// started below its compact slot after tall sections above fold shut.
pub const DOWNWARD_ENGAGE: f32 = 16.;

/// Canonical section key for a project pinned into the Threads sidebar.
pub fn project_section_key(project_id: &str) -> String {
    format!("{PROJECT_SECTION_PREFIX}{project_id}")
}

/// The project id for a project section key (`"project:<id>"`), or None for a
/// built-in section.
pub fn project_section_id(key: &str) -> Option<&str> {
    key.strip_prefix(PROJECT_SECTION_PREFIX)
        .filter(|id| !id.is_empty())
}

/// Whether `key` names a pinned project section in the Threads sidebar.
pub fn is_project_section(key: &str) -> bool {
    project_section_id(key).is_some()
}

/// Canonical section key for a stored key string: Threadbear's own, or a
/// plugin's section, whether or not that's on now.
pub fn section_key(raw: &str) -> Option<&'static str> {
    DEFAULT_SECTION_ORDER
        .into_iter()
        .find(|key| *key == raw)
        .or_else(|| plugin_key(raw))
}

/// Canonical section key for either a built-in key ("inbox") or display title ("Inbox").
pub fn section_key_by_name(name: &str) -> Option<&'static str> {
    let lower = name.trim().to_lowercase();
    DEFAULT_SECTION_ORDER.into_iter().find(|key| *key == lower)
}

/// Normalises a saved order for any list of known keys: each known key once
/// in its saved order, then any missing ones in their default order.
pub fn normalize_order(saved: Option<&[String]>, defaults: &[&'static str]) -> Vec<&'static str> {
    let mut out = Vec::with_capacity(defaults.len());
    for raw in saved.unwrap_or_default() {
        if let Some(&key) = defaults.iter().find(|k| **k == raw.as_str()) {
            if !out.contains(&key) {
                out.push(key);
            }
        }
    }
    for &key in defaults {
        if !out.contains(&key) {
            out.push(key);
        }
    }
    out
}

/// Normalises a saved section order for built-in sections only: keeps each
/// known key once in its saved order, ignores unknown keys, and appends any
/// missing defaults at the end in their default order.
pub fn normalize_section_order(saved: Option<&[String]>) -> Vec<String> {
    normalize_section_order_with_projects(saved, &[])
}

/// Normalises a saved section order including any enabled project sections.
/// Keeps built-in keys and active `project:<id>` keys in saved order, appends
/// any missing built-ins, and places newly enabled project sections right
/// before `inbox` (below `starred` in the default layout).
pub fn normalize_section_order_with_projects(
    saved: Option<&[String]>,
    project_ids: &[String],
) -> Vec<String> {
    let mut out = Vec::with_capacity(DEFAULT_SECTION_ORDER.len() + project_ids.len());
    if let Some(saved) = saved {
        for raw in saved {
            if let Some(key) = section_key(raw) {
                if !out.iter().any(|k| k == key) {
                    out.push(key.to_owned());
                }
            } else if let Some(id) = project_section_id(raw) {
                if project_ids.iter().any(|p| p == id) && !out.iter().any(|k| k == raw) {
                    out.push(raw.clone());
                }
            }
        }
    }
    for key in DEFAULT_SECTION_ORDER {
        if !out.iter().any(|k| k == key) {
            out.push(key.to_owned());
        }
    }
    // Newly enabled project sections sit right above Inbox (below Starred in
    // the default order), ready to be dragged anywhere the user prefers.
    for id in project_ids {
        if id.is_empty() {
            continue;
        }
        let key = project_section_key(id);
        if out.iter().any(|k| k == &key) {
            continue;
        }
        let at = out.iter().position(|k| k == "inbox").unwrap_or(out.len());
        out.insert(at, key);
    }
    out
}

/// Whether `order` matches `DEFAULT_SECTION_ORDER` with no custom project sections.
pub fn is_default_section_order<S: AsRef<str>>(order: &[S]) -> bool {
    order.len() == DEFAULT_SECTION_ORDER.len()
        && order
            .iter()
            .zip(DEFAULT_SECTION_ORDER)
            .all(|(a, b)| a.as_ref() == b)
}

/// Orders `sections` according to `order`. Any section not named in `order`
/// keeps its relative order at the end.
pub fn reorder_sections<T, S: AsRef<str>>(
    mut sections: Vec<Section<T>>,
    order: &[S],
) -> Vec<Section<T>> {
    let rank = |key: &str| {
        order
            .iter()
            .position(|k| k.as_ref() == key)
            .unwrap_or(order.len())
    };
    sections.sort_by_key(|s| rank(&s.key));
    sections
}

/// Moves `key` so that among `visible` sections it lands at `to_visible_index`,
/// leaving hidden (empty) sections in their neighbourhood in `full_order`.
pub fn move_section(
    full_order: &[String],
    key: &str,
    visible: &[String],
    to_visible_index: usize,
) -> Vec<String> {
    let Some(old_visible) = visible.iter().position(|k| k == key) else {
        return full_order.to_vec();
    };
    let clamped = to_visible_index.min(visible.len().saturating_sub(1));
    if clamped == old_visible {
        return full_order.to_vec();
    }
    let mut rest: Vec<String> = full_order
        .iter()
        .filter(|k| k.as_str() != key)
        .cloned()
        .collect();
    let rest_visible: Vec<&str> = visible
        .iter()
        .map(String::as_str)
        .filter(|k| *k != key)
        .collect();
    if clamped < rest_visible.len() {
        let anchor = rest_visible[clamped];
        let at = rest.iter().position(|k| k == anchor).unwrap_or(rest.len());
        rest.insert(at, key.to_owned());
    } else if let Some(&prev) = rest_visible.last() {
        let at = rest
            .iter()
            .position(|k| k == prev)
            .map_or(rest.len(), |i| i + 1);
        rest.insert(at, key.to_owned());
    } else {
        rest.push(key.to_owned());
    }
    rest
}

/// Tracks which compact slot a dragged section heading targets while open
/// sections are temporarily folded shut on pickup.
///
/// When tall sections above the dragged heading collapse, the heading's compact
/// slot moves up above the pointer's pickup Y. Holding `engaged = false` until
/// the pointer reaches the compact stack (or its own compact slot) or drags
/// deliberately downward prevents the section from jumping to the bottom on
/// pickup while keeping 1:1 visual alignment once engaged.
#[derive(Clone, Debug, PartialEq)]
pub struct SlotTracker {
    dragged: String,
    visible: Vec<String>,
    orig_index: usize,
    target_index: usize,
    start_y: f32,
    engaged: bool,
}

impl SlotTracker {
    pub fn new(
        dragged: impl Into<String>,
        visible: Vec<String>,
        start_y: f32,
        stack_top: f32,
        slot_height: f32,
    ) -> Self {
        let dragged = dragged.into();
        let orig_index = visible.iter().position(|k| k == &dragged).unwrap_or(0);
        let own_bottom = stack_top + (orig_index as f32 + 1.) * slot_height;
        let engaged = slot_height > 0. && start_y <= own_bottom;
        Self {
            dragged,
            visible,
            orig_index,
            target_index: orig_index,
            start_y,
            engaged,
        }
    }

    pub fn dragged(&self) -> &str {
        &self.dragged
    }

    pub fn visible(&self) -> &[String] {
        &self.visible
    }

    pub fn orig_index(&self) -> usize {
        self.orig_index
    }

    pub fn target_index(&self) -> usize {
        self.target_index
    }

    /// Updates `target_index` for `probe_y` (the floating heading pill's
    /// vertical centre). Returns `true` when `target_index` changed.
    pub fn move_to(&mut self, probe_y: f32, stack_top: f32, slot_height: f32) -> bool {
        let n = self.visible.len();
        if n <= 1 || slot_height <= 1. {
            return false;
        }
        if !self.engaged {
            let stack_bottom = stack_top + n as f32 * slot_height;
            let own_bottom = stack_top + (self.orig_index as f32 + 1.) * slot_height;
            let enter_threshold = if self.start_y > stack_bottom {
                stack_bottom
            } else {
                own_bottom
            };
            if probe_y <= enter_threshold || probe_y >= self.start_y + DOWNWARD_ENGAGE {
                self.engaged = true;
            } else {
                return false;
            }
        }
        let rel = (probe_y - stack_top) / slot_height;
        let next = (rel.floor() as isize).clamp(0, (n - 1) as isize) as usize;
        let changed = next != self.target_index;
        self.target_index = next;
        changed
    }

    /// Full section order with `dragged` placed at `target_index`.
    pub fn preview_order(&self, full_order: &[String]) -> Vec<String> {
        move_section(full_order, &self.dragged, &self.visible, self.target_index)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn s(list: &[&str]) -> Vec<String> {
        list.iter().map(|k| (*k).to_owned()).collect()
    }

    #[test]
    fn default_order_puts_starred_above_inbox() {
        assert_eq!(
            DEFAULT_SECTION_ORDER,
            ["starred", "inbox", "running", "hibernating", "archived"]
        );
        assert_eq!(normalize_section_order(None), DEFAULT_SECTION_ORDER);
        assert!(is_default_section_order(&DEFAULT_SECTION_ORDER));
    }

    #[test]
    fn normalize_keeps_valid_order_drops_unknowns_and_appends_missing() {
        let saved = s(&[
            "running",
            "coordinators",
            "unknown",
            "inbox",
            "running",
            "starred",
        ]);
        assert_eq!(
            normalize_section_order(Some(&saved)),
            vec!["running", "inbox", "starred", "hibernating", "archived"]
        );
    }

    #[test]
    fn a_plugins_section_keeps_its_place_whether_or_not_its_on() {
        let saved = s(&[
            "inbox",
            "plugin.acme.reviews.waiting",
            "plugin.a b",
            "running",
        ]);
        assert_eq!(
            normalize_section_order(Some(&saved)),
            [
                "inbox",
                "plugin.acme.reviews.waiting",
                "running",
                "starred",
                "hibernating",
                "archived"
            ]
        );
        assert_eq!(section_key("plugin.a.b"), Some("plugin.a.b"));
        assert_eq!(section_key("plugin."), None);
        assert_eq!(section_key("coordinators"), None);
    }

    #[test]
    fn any_order_keeps_a_saved_order_and_adds_new_ones() {
        let known = ["projects", "tags"];
        assert_eq!(normalize_order(None, &known), ["projects", "tags"]);
        assert_eq!(
            normalize_order(Some(&s(&["tags", "inbox", "tags"])), &known),
            ["tags", "projects"]
        );
    }

    #[test]
    fn move_section_reorders_visible_and_preserves_hidden_neighbours() {
        let full = s(&DEFAULT_SECTION_ORDER);
        // Starred is hidden; drag Running above Inbox (visible index 0).
        let visible = s(&["inbox", "running", "hibernating", "archived"]);
        assert_eq!(
            move_section(&full, "running", &visible, 0),
            vec!["starred", "running", "inbox", "hibernating", "archived"]
        );
        // Hibernating & Archived hidden; drag Starred to the end of visible.
        let visible = s(&["starred", "inbox", "running"]);
        assert_eq!(
            move_section(&full, "starred", &visible, 2),
            vec!["inbox", "running", "starred", "hibernating", "archived"]
        );
        // Same index is a no-op.
        assert_eq!(move_section(&full, "inbox", &visible, 1), full);
    }

    #[test]
    fn slot_tracker_avoids_jump_when_tall_sections_above_collapse() {
        let visible = s(&["starred", "inbox", "running", "hibernating", "archived"]);
        // Compact slots: 40pt tall starting at y=50 -> 50..250.
        // Running (index 2) was picked up way down at y=420 because Inbox was tall.
        let mut tracker = SlotTracker::new("running", visible, 420., 50., 40.);
        assert_eq!(tracker.target_index(), 2);
        // Hovering near pickup or sliding partway up toward the stack doesn't jump to Archived.
        assert!(!tracker.move_to(410., 50., 40.));
        assert_eq!(tracker.target_index(), 2);
        assert!(!tracker.move_to(320., 50., 40.));
        assert_eq!(tracker.target_index(), 2);
        // Entering the compact stack over Inbox (slot 1: 90..130) moves cleanly to index 1.
        assert!(tracker.move_to(110., 50., 40.));
        assert_eq!(tracker.target_index(), 1);
        // Dragging above Starred clamps to index 0.
        assert!(tracker.move_to(20., 50., 40.));
        assert_eq!(tracker.target_index(), 0);
    }

    #[test]
    fn slot_tracker_handles_short_collapse_and_downward_drag() {
        let visible = s(&["starred", "inbox", "running", "hibernating", "archived"]);
        // Compact slots: 40pt tall starting at y=50 (Inbox slot 1 is 90..130).
        // Starred had 1 row (48pt), so Inbox was picked up at y=150 (over Running's compact slot).
        let mut tracker = SlotTracker::new("inbox", visible.clone(), 150., 50., 40.);
        assert_eq!(tracker.target_index(), 1);
        // Small movement at pickup doesn't jump Inbox below Running.
        assert!(!tracker.move_to(148., 50., 40.));
        assert_eq!(tracker.target_index(), 1);
        // Dragging up into Inbox's own compact slot engages without jumping, then up to Starred swaps to 0.
        assert!(!tracker.move_to(110., 50., 40.));
        assert_eq!(tracker.target_index(), 1);
        assert!(tracker.move_to(70., 50., 40.));
        assert_eq!(tracker.target_index(), 0);

        // Starting again at y=150, dragging deliberately downward engages and moves below Running.
        let mut down = SlotTracker::new("inbox", visible, 150., 50., 40.);
        assert!(down.move_to(170., 50., 40.));
        assert_eq!(down.target_index(), 3);
    }

    #[test]
    fn slot_tracker_engages_immediately_for_top_section() {
        let visible = s(&["starred", "inbox", "running"]);
        let mut tracker = SlotTracker::new("starred", visible, 68., 50., 40.);
        assert_eq!(tracker.target_index(), 0);
        assert!(tracker.move_to(105., 50., 40.));
        assert_eq!(tracker.target_index(), 1);
        assert!(tracker.move_to(200., 50., 40.));
        assert_eq!(tracker.target_index(), 2);
    }

    #[test]
    fn reorder_sections_orders_by_custom_keys() {
        let sections = vec![
            Section {
                key: "starred".into(),
                title: "Starred".into(),
                rows: vec![1],
            },
            Section {
                key: "inbox".into(),
                title: "Inbox".into(),
                rows: vec![2],
            },
            Section {
                key: "running".into(),
                title: "Running".into(),
                rows: vec![3],
            },
        ];
        let reordered = reorder_sections(sections, &["running", "starred", "inbox"]);
        let keys: Vec<&str> = reordered.iter().map(|s| s.key.as_str()).collect();
        assert_eq!(keys, ["running", "starred", "inbox"]);
    }

    #[test]
    fn project_sections_normalise_and_reorder() {
        assert_eq!(project_section_key("p_tb"), "project:p_tb");
        assert_eq!(project_section_id("project:p_tb"), Some("p_tb"));
        assert_eq!(project_section_id("project:"), None);
        assert_eq!(project_section_id("inbox"), None);
        assert!(is_project_section("project:p_tb"));
        assert!(!is_project_section("inbox"));

        // Newly enabled projects sit below Starred and above Inbox.
        let order = normalize_section_order_with_projects(None, &s(&["p_tb", "p_bot"]));
        assert_eq!(
            order,
            vec![
                "starred",
                "project:p_tb",
                "project:p_bot",
                "inbox",
                "running",
                "hibernating",
                "archived",
            ]
        );
        assert!(!is_default_section_order(&order));

        // Saved positions survive normalisation, disabled project keys drop out,
        // and newly added projects still land before Inbox.
        let saved = s(&[
            "starred",
            "inbox",
            "project:p_bot",
            "project:p_old",
            "running",
            "hibernating",
            "archived",
        ]);
        let next = normalize_section_order_with_projects(Some(&saved), &s(&["p_bot", "p_tb"]));
        assert_eq!(
            next,
            vec![
                "starred",
                "project:p_tb",
                "inbox",
                "project:p_bot",
                "running",
                "hibernating",
                "archived",
            ]
        );

        // Project sections drag just like built-in sections.
        let visible = s(&["starred", "project:p_tb", "inbox", "project:p_bot"]);
        let moved = move_section(&next, "project:p_bot", &visible, 1);
        assert_eq!(
            moved,
            vec![
                "starred",
                "project:p_bot",
                "project:p_tb",
                "inbox",
                "running",
                "hibernating",
                "archived",
            ]
        );
    }
}
