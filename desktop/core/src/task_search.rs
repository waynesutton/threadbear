//! Matching Tasks list and board items against a search query.
//! The web Tasks page uses the same rules in `web/src/tasks-fields.ts`.

/// Whether every whitespace-separated term in `query` appears (case-insensitive)
/// in at least one of the task's searchable text fields.
pub fn matches_task_query<'a>(query: &str, fields: impl IntoIterator<Item = &'a str>) -> bool {
    let terms: Vec<String> = query.split_whitespace().map(str::to_lowercase).collect();
    if terms.is_empty() {
        return true;
    }
    let lowered: Vec<String> = fields
        .into_iter()
        .filter(|field| !field.is_empty())
        .map(str::to_lowercase)
        .collect();
    terms
        .iter()
        .all(|term| lowered.iter().any(|field| field.contains(term.as_str())))
}

#[cfg(test)]
mod tests {
    use super::matches_task_query;

    #[test]
    fn empty_or_blank_query_matches_every_task() {
        assert!(matches_task_query("", ["Reward Cal Hacks winners"]));
        assert!(matches_task_query("   \t\n ", ["Reward Cal Hacks winners"]));
        assert!(matches_task_query("", [""; 0]));
    }

    #[test]
    fn matches_single_and_multiple_words_across_fields_case_insensitively() {
        let fields = [
            "Reward call Cal Hacks Winners their prizes",
            "Send gift cards before Friday",
            "Threadbear",
            "ENG-42",
            "Confirm mailing address",
        ];
        assert!(matches_task_query("cal", fields));
        assert!(matches_task_query("CAL HACKS", fields));
        assert!(matches_task_query("cal friday", fields));
        assert!(matches_task_query("eng-42 mailing", fields));
        assert!(matches_task_query("threadbear prizes", fields));
    }

    #[test]
    fn requires_every_term_to_match() {
        let fields = ["tinyfish follow up", "Send recap email"];
        assert!(matches_task_query("tinyfish recap", fields));
        assert!(!matches_task_query("tinyfish linear", fields));
        assert!(!matches_task_query("atlas", fields));
    }
}
