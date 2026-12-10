use serde_json::json;
use threadbear_core::connectors::ConnectorsStatus;
use threadbear_core::outside_agents::*;

#[test]
fn outside_agents_decode_and_icon_visibility() {
    assert!(!shows_icon(
        Some(&ConnectorsStatus::decode(&json!({"state":"off"}))),
        None
    ));
    assert!(shows_icon(
        None,
        Some(&AgentsList::decode(&json!({"on":true})))
    ));
    let agents = AgentsList::decode(
        &json!({"on":true,"reason":"Sync is off","keys":[{"id":"k","name":"Notion","scope":"write","readAll":true},{"name":"no id"}]}),
    );
    assert_eq!(agents.reason.as_deref(), Some("Sync is off"));
    assert_eq!(agents.keys.len(), 1);
    assert_eq!(
        scope_line(&agents.keys[0]),
        "Starts Ask threads, reads all your threads"
    );
    assert_eq!(last_used(&agents.keys[0], 0), "Not used yet");
    assert!(show_agents(Some(&agents)));
    assert!(!show_agents(Some(&AgentsList::default())));
}

#[test]
fn keys_are_masked_but_copy_the_complete_header() {
    let secret = "tba_private";
    let fields = OutsideAgentApp::Grok.form("https://demo.convex.site/mcp", secret);
    assert_eq!(
        fields.iter().map(|f| f.label).collect::<Vec<_>>(),
        [
            "Name",
            "Type",
            "Server URL",
            "Header key",
            "Header value",
            "Client ID"
        ]
    );
    assert!(fields.iter().all(|f| !f.shown.contains("private")));
    assert_eq!(fields[4].shown, "Bearer tba_••••••••");
    assert_eq!(fields[4].value, "Bearer tba_private");
    assert!(!fields[1].copies && !fields[5].copies);
    let notion = OutsideAgentApp::Notion.form("https://demo.convex.site/mcp", secret);
    assert_eq!(notion[2].label, "Auth");
    assert!(!OutsideAgentApp::Slack.can_connect());
    assert!(OutsideAgentApp::Slack.form("url", secret).is_empty());
}

#[test]
fn last_used_uses_the_same_thresholds_as_swift() {
    let mut key = AgentKey::decode(&json!({"id":"k","lastUsedAt":"2026-11-14T00:00:00Z"})).unwrap();
    let at = threadbear_core::inbox::parse_ms("2026-11-14T00:00:00Z").unwrap();
    for (mins, expected) in [
        (0, "Used just now"),
        (2, "Used 2 minutes ago"),
        (60, "Used 1 hours ago"),
        (2880, "Used 2 days ago"),
    ] {
        assert_eq!(last_used(&key, at + mins * 60_000), expected);
    }
    key.expired = true;
    assert_eq!(last_used(&key, at), "Expired");
}
