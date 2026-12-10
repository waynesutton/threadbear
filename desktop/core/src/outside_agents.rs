// Outside agents (Grok Bot, Notion) reaching Threadbear through /mcp.
// Kept separate from `connectors.rs` so upstream merges to Connectors stay clean.
use crate::connectors::ConnectorsStatus;
use crate::inbox::parse_ms;
use serde_json::Value;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct AgentKey {
    pub id: String,
    pub name: String,
    pub scope: String,
    pub read_all: bool,
    pub expires_at: String,
    pub last_used_ms: Option<i64>,
    pub expired: bool,
}

impl AgentKey {
    pub fn decode(v: &Value) -> Option<Self> {
        Some(Self {
            id: v["id"].as_str()?.to_owned(),
            name: v["name"].as_str().unwrap_or("Agent").to_owned(),
            scope: v["scope"].as_str().unwrap_or("read").to_owned(),
            read_all: v["readAll"].as_bool().unwrap_or(false),
            expires_at: v["expiresAt"].as_str().unwrap_or_default().to_owned(),
            last_used_ms: v["lastUsedAt"].as_str().and_then(parse_ms),
            expired: v["expired"].as_bool().unwrap_or(false),
        })
    }
}

#[derive(Clone, Debug, Default, PartialEq)]
pub struct AgentsList {
    pub on: bool,
    pub reason: Option<String>,
    pub url: Option<String>,
    pub keys: Vec<AgentKey>,
}

impl AgentsList {
    pub fn decode(v: &Value) -> Self {
        Self {
            on: v["on"].as_bool().unwrap_or(false),
            reason: v["reason"].as_str().map(str::to_owned),
            url: v["url"].as_str().map(str::to_owned),
            keys: v["keys"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(AgentKey::decode)
                .collect(),
        }
    }
}

// Deliberately no Debug or serialization: the secret stays in the open panel.
pub struct AgentConnected {
    pub key: AgentKey,
    pub secret: String,
    pub url: String,
}

impl AgentConnected {
    pub fn decode(v: &Value) -> Option<Self> {
        Some(Self {
            key: AgentKey::decode(&v["key"])?,
            secret: v["secret"].as_str()?.to_owned(),
            url: v["url"].as_str()?.to_owned(),
        })
    }
}

pub fn shows_icon(status: Option<&ConnectorsStatus>, agents: Option<&AgentsList>) -> bool {
    status.is_some_and(|s| s.state != "off") || agents.is_some_and(|a| a.on)
}

pub fn show_agents(agents: Option<&AgentsList>) -> bool {
    agents.is_some_and(|a| a.on)
}

pub fn scope_line(key: &AgentKey) -> String {
    format!(
        "{}, {}",
        if key.scope == "write" {
            "Starts Ask threads"
        } else {
            "Read only"
        },
        if key.read_all {
            "reads all your threads"
        } else {
            "reads threads it started"
        }
    )
}

pub fn last_used(key: &AgentKey, now_ms: i64) -> String {
    if key.expired {
        return "Expired".into();
    }
    let Some(at) = key.last_used_ms else {
        return "Not used yet".into();
    };
    let mins = (now_ms - at) / 60_000;
    if mins < 2 {
        "Used just now".into()
    } else if mins < 60 {
        format!("Used {mins} minutes ago")
    } else if mins < 2880 {
        format!("Used {} hours ago", mins / 60)
    } else {
        format!("Used {} days ago", mins / 1440)
    }
}

pub struct AgentFormField {
    pub label: &'static str,
    pub value: String,
    pub shown: String,
    pub copies: bool,
    pub tip: &'static str,
}

#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub enum OutsideAgentApp {
    #[default]
    Grok,
    Notion,
    Slack,
}

impl OutsideAgentApp {
    pub const ALL: [Self; 3] = [Self::Grok, Self::Notion, Self::Slack];

    pub fn name(self) -> &'static str {
        match self {
            Self::Grok => "Grok Bot",
            Self::Notion => "Notion",
            Self::Slack => "Slack",
        }
    }

    pub fn can_connect(self) -> bool {
        self != Self::Slack
    }

    pub fn for_key(name: &str) -> Self {
        if name == "Notion" {
            Self::Notion
        } else {
            Self::Grok
        }
    }

    pub fn needs(self) -> &'static str {
        match self {
            Self::Grok => "xAI's agent in the cloud. On a team plan, your admin's connector policy has to allow servers by address.",
            Self::Notion => "For Notion's Custom Agents, on the Business or Enterprise plan. A workspace admin turns on custom MCP servers first, in Settings > Connections.",
            Self::Slack => "Slackbot only connects to servers that sign in with OAuth or with Slack's own sign-in, through a Slack app. It can't take a key, so Threadbear can't connect to it yet.",
        }
    }

    pub fn guide(self) -> &'static str {
        match self {
            Self::Grok => "https://docs.x.ai/grok-bot/computer-and-apps",
            Self::Notion => "https://www.notion.com/help/mcp-connections-for-custom-agents",
            Self::Slack => "https://docs.slack.dev/ai/slackbot-mcp-client/",
        }
    }

    pub fn intro(self) -> &'static str {
        match self {
            Self::Grok => "In Grok Bot, open Connect apps, then Add a custom connector, and fill in each box:",
            Self::Notion => "In your Custom Agent's settings, open Tools & Access, then Add connection, then Custom MCP server, and fill in each box:",
            Self::Slack => "",
        }
    }

    pub fn outro(self) -> &'static str {
        match self {
            Self::Grok => "Save it, then ask Grok Bot to list your Threadbear threads. Its row here says Used just now once it works. If the key ever leaks, Revoke it and make a new one.",
            Self::Notion => "Connect it, then ask the agent to list your Threadbear threads. Its row here says Used just now once it works. If the key ever leaks, Revoke it and make a new one.",
            Self::Slack => "",
        }
    }

    pub fn form(self, url: &str, secret: &str) -> Vec<AgentFormField> {
        if !self.can_connect() {
            return vec![];
        }
        let field = |label, value: &str, copies, tip| AgentFormField {
            label,
            value: value.into(),
            shown: value.into(),
            copies,
            tip,
        };
        let mut fields = vec![field(
            "Name",
            if self == Self::Notion {
                "Threadbear"
            } else {
                "threadbear"
            },
            true,
            "Copy a name for the connector",
        )];
        if self == Self::Grok {
            fields.push(field(
                "Type",
                "Remote HTTPS",
                false,
                "Pick Remote HTTPS in the menu, not Command",
            ));
        }
        fields.push(field("Server URL", url, true, "Copy the server address"));
        if self == Self::Notion {
            fields.push(field(
                "Auth",
                "A header",
                false,
                "Pick header-based auth, not OAuth",
            ));
        }
        fields.push(field(
            "Header key",
            "Authorization",
            true,
            "Copy the header name, for the left box under HTTP headers",
        ));
        fields.push(AgentFormField {
            label: "Header value",
            value: format!("Bearer {secret}"),
            shown: format!(
                "Bearer {}••••••••",
                if secret.starts_with("tba_") {
                    "tba_"
                } else {
                    ""
                }
            ),
            copies: true,
            tip: "Copy \"Bearer\", a space and the key, for the right box under HTTP headers",
        });
        if self == Self::Grok {
            fields.push(field(
                "Client ID",
                "Leave it empty",
                false,
                "Only for services you sign in to in a browser; the key does that here",
            ));
        }
        fields
    }
}
