//! fork: the order of the views on the left bar, dragged up and down by their
//! owner. Only where a button sits changes: its ⌘ key belongs to its command
//! (shortcuts.rs), so it goes along with it.

/// Every view's key in the saved order, with its name on the bar, in the
/// order they come in.
pub const VIEWS: [(&str, &str); 11] = [
    ("threads", "Threads"),
    ("tasks", "Tasks"),
    ("scheduled", "Scheduled"),
    ("projects", "Projects"),
    ("librarian", "Librarian"),
    ("skills", "Skills"),
    ("notes", "Notes"),
    ("recipes", "Recipes"),
    ("livePages", crate::live_pages::TITLE),
    ("quilt", crate::quilt::TITLE),
    ("plugins", crate::plugins_page::TITLE),
];

/// The whole order from a saved one: known keys once each, and a view the
/// saved order hasn't heard of (a later version's) after the one it follows
/// by default. Views switched off keep their place for when they're back.
pub fn normalize(saved: Option<&[String]>) -> Vec<&'static str> {
    let mut order: Vec<&'static str> = Vec::with_capacity(VIEWS.len());
    for key in saved.unwrap_or_default() {
        if let Some((known, _)) = VIEWS.iter().find(|(k, _)| k == key) {
            if !order.contains(known) {
                order.push(known);
            }
        }
    }
    for (i, (key, _)) in VIEWS.iter().enumerate() {
        if !order.contains(key) {
            let after = i
                .checked_sub(1)
                .and_then(|before| order.iter().position(|k| *k == VIEWS[before].0));
            order.insert(after.map_or(0, |at| at + 1), key);
        }
    }
    order
}

/// `order` with `dragged` let go on `onto`: it takes that place, so it goes
/// above a view it was dragged up to and below one it was dragged down to.
/// None when that changes nothing.
pub fn dropped(order: &[&'static str], dragged: &str, onto: &str) -> Option<Vec<&'static str>> {
    let from = order.iter().position(|k| *k == dragged)?;
    let to = order.iter().position(|k| *k == onto)?;
    if from == to {
        return None;
    }
    let mut next = order.to_vec();
    let key = next.remove(from);
    next.insert(to, key);
    Some(next)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn saved(keys: &[&str]) -> Vec<String> {
        keys.iter().map(ToString::to_string).collect()
    }

    #[test]
    fn nothing_saved_is_the_order_they_come_in() {
        let default: Vec<&str> = VIEWS.iter().map(|(k, _)| *k).collect();
        assert_eq!(normalize(None), default);
        assert_eq!(normalize(Some(&[])), default);
    }

    #[test]
    fn a_saved_order_drops_strangers_and_repeats_and_gains_new_views() {
        let order = normalize(Some(&saved(&[
            "notes",
            "gone",
            "threads",
            "notes",
            "scheduled",
            "projects",
            "librarian",
            "skills",
            "recipes",
        ])));
        assert_eq!(
            order,
            [
                "notes",
                "threads",
                "tasks",
                "scheduled",
                "projects",
                "librarian",
                "skills",
                "recipes",
                "livePages",
                "quilt",
                "plugins"
            ]
        );
    }

    #[test]
    fn a_drop_takes_the_place_it_lands_on_from_either_side() {
        let order = ["threads", "tasks", "scheduled", "projects"];
        assert_eq!(
            dropped(&order, "projects", "threads").unwrap(),
            ["projects", "threads", "tasks", "scheduled"]
        );
        assert_eq!(
            dropped(&order, "threads", "projects").unwrap(),
            ["tasks", "scheduled", "projects", "threads"]
        );
        assert_eq!(dropped(&order, "tasks", "tasks"), None);
        assert_eq!(dropped(&order, "tasks", "gone"), None);
    }
}
