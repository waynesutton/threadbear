//! Settings › Runners' Cloud runners section and its Add a cloud runner
//! sheet: what the runner's `cloud.status` says (docs/protocol/keys.md,
//! "Cloud setup"), read into rows, and the words around them. The runner does
//! every step (runner/src/cloud-setup.ts); the app only shows them and starts
//! them, so `tb cloud` and the app always agree.

use serde_json::Value;

/// Behind the section's ⓘ.
pub const ABOUT: &str = "A machine per thread, started when you need one and asleep when it's idle. They show as Cloud in the composer's Runs on menu, never as machines above. Threadbear supports Fly (default), and Prime Sandboxes and InstaBox as experiments, and you can run them side by side.";
/// The section's Ask a thread line.
pub const ASK: &str = "explain how cloud runners work, or what a step that failed means. Setting one up is yours to do here, or with tb cloud setup in a terminal.";
/// The sheet's line under its title.
pub const SHEET_ABOUT: &str =
    "Threadbear makes the Fly app, the box image and the keys. You give it one token.";
pub const PRIME_SHEET_ABOUT: &str =
    "Connect your Prime Intellect account with one Sandboxes API key. Fly stays your default unless you change it.";
pub const EMPTY: &str = "No cloud runner yet";
/// Under the runners: how a cloud thread gets a login and a model.
pub const LOGINS_TITLE: &str = "Logins and models";
pub const LOGINS_LINES: [(&str, &str); 4] = [
    ("Runs on", "Start a thread and pick a cloud runner in the composer's Runs on menu. Every runner here is listed there by name."),
    ("Logins", "A cloud thread uses a Claude login you already have in Threadbear. Pick it in the composer as usual. The first time a login runs in the cloud, the thread shows a card to make a cloud token: Make one, Paste a token, or Use this Mac's token. That's once per login, for every cloud runner."),
    ("Models", "Pick the model in the composer, the same as on this Mac. It can be any model that Claude login offers."),
    ("Other agents", "Cloud runners run Claude Code only. Codex and other agents stay on your Macs."),
];
pub const TRY_AGAIN: &str = "Try again…";
pub const TRY_AGAIN_TIP: &str = "Open Add a cloud runner again";
pub const DISMISS: &str = "Dismiss";
pub const DISMISS_TIP: &str = "Hide these steps. Nothing is removed";
pub const ADD: &str = "Add a cloud runner…";
pub const ADD_ANOTHER: &str = "Add another cloud runner…";
pub const ADD_TIP: &str = "Set up a cloud runner on Fly, Prime Sandboxes or InstaBox";
pub const TOKEN_TIP: &str =
    "An org token from fly tokens create org, or fly.io/tokens. It goes only to your backend";
pub const FLYCTL: &str = "Set up with flyctl's sign-in";
pub const FLYCTL_TIP: &str =
    "Start now, with a token flyctl makes on this Mac. It must be signed in: fly auth login";
pub const PRIME_BILLING_URL: &str = "https://app.primeintellect.ai/dashboard/billing";
pub const PRIME_TOKENS_URL: &str = "https://app.primeintellect.ai/dashboard/tokens";
pub const PRIME_GUIDE_TITLE: &str = "How to get a Prime API key:";
pub const PRIME_GUIDE_STEPS: [&str; 6] = [
    "1. Sign in at app.primeintellect.ai (or create a free account).",
    "2. Open Billing and add funds (prepaid credit, for example $10). Sandboxes cannot start on a $0 balance.",
    "3. Open API Keys, click Create New Key, and name it Threadbear.",
    "4. Turn on Sandboxes: Read and Write. Leave all other permissions off (optional: Billing Read to show balance here).",
    "5. Click Create, copy the key once (it is only shown once), and paste it below.",
    "6. Press Test connection. Leave Box image empty and Threadbear finds your threadbear-box image on Prime or builds one automatically.",
];
/// Terminal commands under the Prime guide, each with a copy button.
pub const PRIME_COMMANDS: [(&str, &str); 1] = [(
    "prime images list",
    "optional: prints exact Prime image paths if you built one yourself",
)];
pub const PRIME_IMAGE_PLACEHOLDER: &str = "Find or build my Threadbear image";
pub const PRIME_IMAGE_TIP: &str = "Leave empty and Threadbear finds your newest threadbear-box image on Prime, or builds one automatically from this Mac. Or pick or paste a pinned prime/owner/image:tag path";
pub const PRIME_IMAGE_HELPER: &str =
    "Leave empty to find your existing threadbear-box image or build one automatically on Prime.";
pub const PRIME_REBUILD_TIP: &str =
    "Build a fresh Prime box image from this Mac's copy of Threadbear and move this runner to it";
pub const PRIME_COST_CONFIRM: &str =
    "I understand setup starts one short test box on Prime (about $0.047/hr while running) and deletes it right after.";
pub const PRIME_TEST: &str = "Test connection";
pub const PRIME_TEST_TIP: &str = "Check the key with one harmless read before saving anything";
pub const ROTATE_KEY: &str = "Rotate key…";
pub const ROTATE_KEY_TIP: &str = "Replace the API key without stopping running boxes";
pub const REMOVE_PRIME_ABOUT: &str = "Threadbear stops offering it in Runs on, deletes any leftover Prime sandboxes for this runner, and clears its Prime API key from your backend. Its threads must be archived first. Your seal key stays, so other cloud logins keep working.";
pub const INSTABOX_SHEET_ABOUT: &str =
    "Connect your InstaBox workspace with one API key and a snapshot of Threadbear's box image. Fly stays your default unless you change it.";
pub const INSTABOX_KEYS_URL: &str = "https://dashboard.instabox.sh/api-keys";
pub const INSTABOX_PRICING_URL: &str = "https://instabox.sh/pricing";
pub const FLY_PRICING_URL: &str = "https://fly.io/docs/about/pricing/";
/// Prime's Sandboxes rates are on the overview page (its Pricing section).
pub const PRIME_PRICING_URL: &str = "https://docs.primeintellect.ai/sandboxes/overview";
/// The day the three providers' list prices were last read off their pages.
/// Update it with the figures in `Provider::summary` and the estimates below.
pub const PRICES_CHECKED: &str = "6 Dec 2026";
pub const PRICING_LINK: &str = "Pricing";
pub const INSTABOX_SNAPSHOT_DOCS_URL: &str = "https://instabox.sh/docs/machines/snapshots.md";
pub const INSTABOX_GUIDE_TITLE: &str = "How to connect InstaBox:";
pub const INSTABOX_GUIDE_STEPS: [&str; 6] = [
    "1. Sign in at dashboard.instabox.sh and put the workspace on Pro or higher. The free plan pauses a machine after 30 idle minutes and can't turn that off, so a thread would stop under you.",
    "2. Open API keys and make a Restricted key named Threadbear with these scopes: machines:read, machines:write, machines:delete and images:read. Add images:write if you want Threadbear to import the box image for you (step 5).",
    "3. Copy the key (it starts with ibk_) and paste it below. It goes only to your own backend.",
    "4. Press Test connection. It reads your workspace, plan and sizes, and saves nothing.",
    "5. InstaBox boots a machine from a snapshot, not a container image. Leave Snapshot empty and Threadbear finds one named threadbear-runner, or imports the box image for you with the instabox command line tool (below). An imported snapshot runs at InstaBox's default size, 4 vCPU / 8 GiB ($0.034 an hour).",
    "6. Press Add. Threadbear saves the key, adds the runner, then starts one short test box and deletes it.",
];
/// Terminal commands under the InstaBox guide, each with a copy button.
pub const INSTABOX_COMMANDS: [(&str, &str); 1] = [(
    "npm install -g instabox",
    "installs InstaBox's tool, for importing the image",
)];
pub const INSTABOX_COST_CONFIRM: &str =
    "I understand setup starts one short test box on InstaBox ($0.017 to $0.034 an hour while it runs, by the snapshot's size) and deletes it right after.";
pub const INSTABOX_SNAPSHOT_TIP: &str = "A snapshot id (sn_...) or name. Empty: Threadbear finds one named threadbear-runner, or imports the image below";
pub const INSTABOX_SOURCE_TIP: &str = "A registry image to import as the snapshot, pinned by digest: registry/image@sha256:... Empty: the Fly runner's own box image, if you have one. Needs the instabox command line tool on this Mac";
pub const INSTABOX_SIZE_TIP: &str = "The machine each thread gets. A snapshot made by an import only starts at the size it was imported at (4 vCPU / 8 GiB, InstaBox's default), so leave this on Same as the snapshot unless yours isn't locked";
pub const INSTABOX_EGRESS_TIP: &str = "What a box may reach on the internet. Allowlist keeps it to GitHub, npm, Anthropic, OpenAI and your backend, plus any hosts you add. Open lifts the limit";
pub const INSTABOX_REIMPORT: &str = "Update image";
pub const INSTABOX_REIMPORT_TIP: &str = "Find the newest threadbear-runner snapshot on InstaBox, or import the box image again, and move this runner to it";
pub const REMOVE_INSTABOX_ABOUT: &str = "Threadbear stops offering it in Runs on, deletes any leftover InstaBox machines for this runner, and clears its API key from your backend. Its threads must be archived first. The snapshot stays on InstaBox, and your seal key stays, so other cloud logins keep working.";
/// The sheet's Before you start: what to run in a terminal first, with flyctl
/// not yet on this Mac or not signed in.
pub const BEFORE: &str = "Before you start, in Terminal:";
/// Each command is copied exactly as shown (settings_window/cloud.rs).
pub const BEFORE_STEPS: [(&str, &str); 3] = [
    (
        "brew install flyctl",
        "installs flyctl, Fly's command line tool",
    ),
    (
        "fly auth login",
        "signs it in to your Fly account in the browser",
    ),
    (
        "fly tokens create org -o personal",
        "makes a token to paste below instead",
    ),
];
pub const BEFORE_AFTER: &str = "Then press Set up with flyctl's sign-in. Or paste the org token (or one from fly.io/dashboard/personal/tokens) and press Add.";
/// The copy button's tip, and what it says for a moment after.
pub const COPY_COMMAND_TIP: &str = "Copy this command";
pub const COPIED_COMMAND_TIP: &str = "Copied";
pub const CHECK: &str = "Check again";
pub const CHECK_TIP: &str = "Check the token, the app, the backend's keys and the runner again";
pub const REBUILD: &str = "Rebuild";
pub const REBUILD_TIP: &str = "Build the box image again from this Mac's copy of Threadbear";
pub const REMOVE: &str = "Remove…";
pub const REMOVE_TIP: &str = "Take this cloud runner out of Threadbear";
pub const REMOVE_ABOUT: &str = "Threadbear stops offering it in Runs on and clears the Fly token and app from your backend. Its threads must be archived first. Your seal key stays, so other cloud logins keep working.";
pub const REMOVE_GO: &str = "Remove";
pub const REMOVE_GO_TIP: &str = "Remove it now. You can add it again later";
pub const REMOVE_KEEP_APP: &str = "The Fly app stays on Fly with nothing running, so adding it again is quick. Delete it any time with fly apps destroy.";
pub const EDIT: &str = "Edit…";
pub const EDIT_TIP: &str = "Change the name or box size, or give it a new token";
/// What a runner too old for `cloud.*` gets, in place of the section.
pub const TOO_OLD: &str =
    "This Mac's runner is too old to set up cloud runners. It updates by itself.";

/// The box sizes offered for Fly: (CPUs, MB). Fly can pause a box of 2 GB or less.
pub const SIZES: [(u32, u32); 3] = [(1, 1024), (1, 2048), (2, 2048)];
pub const DEFAULT_SIZE: usize = 1;

/// The box sizes offered for Prime: (CPUs, MB). Prime pauses any size up to 64 GB.
pub const PRIME_SIZES: [(u32, u32); 4] = [(1, 2048), (2, 2048), (2, 4096), (4, 8192)];
pub const PRIME_DEFAULT_SIZE: usize = 1;

/// The machine sizes InstaBox sells on Pro: (vCPUs, MiB). There is no 2 GB
/// one. Index 0 in the sheet is "Same as the snapshot", so these start at 1.
pub const INSTABOX_SIZES: [(u32, u32); 3] = [(2, 4096), (4, 8192), (8, 16384)];

/// InstaBox's list price for an hour of a running machine, in dollars:
/// $0.004 a vCPU and $0.00225 a GiB of memory. Disk is billed apart.
pub fn instabox_hourly_usd(cpus: u32, mb: u32) -> f64 {
    f64::from(cpus) * 0.004 + f64::from(mb) / 1024.0 * 0.00225
}

/// "$0.017/hr".
pub fn instabox_hourly_label(cpus: u32, mb: u32) -> String {
    format!("${:.3}/hr", instabox_hourly_usd(cpus, mb))
}

/// What the outbound network choice sends as `egress`: None leaves the backend's setting alone.
pub fn instabox_egress_param(choice: usize, extra_hosts: &str) -> Option<String> {
    match choice {
        1 => Some(match extra_hosts.trim() {
            "" => "default".to_owned(),
            hosts => hosts.to_owned(),
        }),
        2 => Some("open".to_owned()),
        _ => None,
    }
}
pub const INSTABOX_EGRESS_CHOICES: [&str; 3] = ["Leave as it is", "Allowlist", "Open"];

/// Under Test connection, from `cloud.testConnection`'s answer for Prime.
/// Returns the status line and any ready pinned Prime images discovered on the account.
pub fn prime_test_line(v: &Value) -> (String, Vec<String>) {
    let last4 = v["last4"].as_str().unwrap_or("????");
    let mut msg = format!("Connected (key ending in ...{last4})");
    if let Some(bal) = v["balanceUsd"].as_f64() {
        msg.push_str(&format!(" · Balance ${bal:.2}"));
    }
    let mut images: Vec<String> = v["images"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|x| x.as_str().map(str::trim).filter(|s| !s.is_empty()))
        .map(str::to_owned)
        .collect();
    if images.is_empty() {
        images.extend(
            v["detectedImage"]
                .as_str()
                .filter(|s| !s.is_empty())
                .map(str::to_owned),
        );
    }
    if let Some(first) = images.first() {
        msg.push_str(&format!(" · Found image {first}"));
    } else if v["images"].is_array() {
        msg.push_str(" · Leave Box image empty for automatic setup");
    }
    for w in v["warnings"].as_array().into_iter().flatten() {
        if let Some(s) = w.as_str() {
            msg.push_str(&format!(" · {s}"));
        }
    }
    (msg, images)
}

/// What Test connection found to fill the InstaBox form with: the snapshot
/// setup would boot from, or with none, the image it would import.
#[derive(Debug, Clone, PartialEq, Eq, Default)]
pub struct InstaboxFill {
    pub snapshot: Option<String>,
    pub import_image: Option<String>,
    /// Said under the fields that were filled in.
    pub note: Option<String>,
}

/// From `cloud.testConnection`'s answer for InstaBox (`snapshot`, `importImage`).
pub fn instabox_fill(v: &Value) -> InstaboxFill {
    let snap = &v["snapshot"];
    if let Some(id) = snap["id"].as_str().filter(|s| !s.is_empty()) {
        let name = snap["name"].as_str().unwrap_or(id);
        let size = match (snap["cpus"].as_u64(), snap["memoryMb"].as_u64()) {
            (Some(c), Some(m)) => format!(", {c} vCPU / {} GB", m / 1024),
            _ => String::new(),
        };
        return InstaboxFill {
            snapshot: Some(id.to_owned()),
            import_image: None,
            note: Some(format!(
                "Filled in from your workspace: snapshot {name}{size}. Nothing else to enter."
            )),
        };
    }
    if let Some(img) = v["importImage"].as_str().filter(|s| !s.is_empty()) {
        return InstaboxFill {
            snapshot: None,
            import_image: Some(img.to_owned()),
            note: Some(
                "No snapshot in this workspace yet, so Image to import is filled in with your Fly runner's box image. Add imports it (a few minutes)."
                    .to_owned(),
            ),
        };
    }
    InstaboxFill::default()
}

/// Whether the plan Test connection read can run a cloud runner (idle pause off).
pub fn instabox_plan_ok(v: &Value) -> bool {
    v["alwaysOn"].as_bool().unwrap_or(true)
}

/// Shown in red under Test connection when the plan can't run a cloud runner.
pub fn instabox_plan_line(v: &Value) -> String {
    let plan = v["plan"].as_str().unwrap_or("free");
    let ws = v["workspace"]
        .as_str()
        .map_or_else(String::new, |w| format!(" ({w})"));
    format!(
        "The key works, but its workspace{ws} is on the {plan} plan, which pauses a machine after 30 idle minutes. A cloud runner needs Pro or higher. Upgrade that workspace, or make the key in the workspace that has Pro (a key reaches only the workspace it was made in), then press Test connection again."
    )
}

/// Under Test connection, from `cloud.testConnection`'s answer for InstaBox.
pub fn instabox_test_line(v: &Value) -> String {
    let last4 = v["last4"].as_str().unwrap_or("????");
    let mut msg = match v["workspace"].as_str() {
        Some(w) => format!("Connected to {w} (key ending in ...{last4})"),
        None => format!("Connected (key ending in ...{last4})"),
    };
    if let Some(plan) = v["plan"].as_str() {
        msg.push_str(&format!(" · {plan} plan"));
    }
    if let Some(bal) = v["balanceUsd"].as_f64() {
        msg.push_str(&format!(" · ${bal:.2} of this month's credits left"));
    }
    if let Some(sizes) = v["sizes"].as_array().filter(|a| !a.is_empty()) {
        let list: Vec<String> = sizes
            .iter()
            .map(|x| format!("{}/{}", n(x, "cpus"), n(x, "memoryMb") / 1024))
            .collect();
        msg.push_str(&format!(" · sizes (vCPU/GiB): {}", list.join(", ")));
    }
    for w in v["warnings"].as_array().into_iter().flatten() {
        if let Some(w) = w.as_str() {
            msg.push_str(&format!(" · {w}"));
        }
    }
    msg
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Provider {
    Fly,
    Prime,
    Instabox,
}

impl Provider {
    pub const ALL: [Provider; 3] = [Self::Fly, Self::Prime, Self::Instabox];

    /// "Cloud (Fly)": what a new runner is called until you rename it.
    pub fn default_name(self) -> &'static str {
        match self {
            Self::Fly => "Cloud (Fly)",
            Self::Prime => "Cloud (Prime)",
            Self::Instabox => "Cloud (InstaBox)",
        }
    }

    pub fn parse(s: &str) -> Self {
        match s {
            "prime" => Self::Prime,
            "instabox" => Self::Instabox,
            _ => Self::Fly,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Fly => "fly",
            Self::Prime => "prime",
            Self::Instabox => "instabox",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::Fly => "Fly",
            Self::Prime => "Prime",
            Self::Instabox => "InstaBox",
        }
    }

    pub fn summary(self) -> &'static str {
        match self {
            Self::Fly => "Default · ~$0.018/hr for 2 GB · auto-builds image",
            Self::Prime => "~$0.047/hr for 2 GB · pauses any RAM",
            Self::Instabox => "From $0.017/hr for 4 GB · needs Pro, $20/mo",
        }
    }

    /// The provider's own price list, linked beside the estimate so it can be checked.
    pub fn pricing_url(self) -> &'static str {
        match self {
            Self::Fly => FLY_PRICING_URL,
            Self::Prime => PRIME_PRICING_URL,
            Self::Instabox => INSTABOX_PRICING_URL,
        }
    }

    /// When the price in `summary` was last read off `pricing_url`. A provider
    /// added without a checked price returns None, and its card then shows
    /// only the link, never a made-up figure.
    pub fn price_checked(self) -> Option<&'static str> {
        match self {
            Self::Fly | Self::Prime | Self::Instabox => Some(PRICES_CHECKED),
        }
    }

    /// Under the summary: "Estimate, checked 6 Dec 2026", or "No checked price yet".
    pub fn price_note(self) -> String {
        self.price_checked().map_or_else(
            || "No checked price yet".to_owned(),
            |d| format!("Estimate, checked {d}"),
        )
    }

    pub fn is_experimental(self) -> bool {
        matches!(self, Self::Prime | Self::Instabox)
    }
}

/// Rough monthly USD label assuming 2 active hours per day (60 hrs/month).
pub fn estimated_monthly_label(provider: Provider, cpus: u32, mb: u32) -> String {
    let gb = f64::from(mb) / 1024.0;
    let usd = match provider {
        Provider::Fly => {
            let month_full = f64::from(cpus) * 2.19 + (gb - 0.25 * f64::from(cpus)).max(0.0) * 6.0;
            month_full * (60.0 / 720.0)
        }
        Provider::Prime => {
            let compute = 60.0 * (f64::from(cpus) * 0.02 + gb * 0.0125);
            let disk = 720.0 * 10.0 * 0.0002;
            compute + disk
        }
        // Compute only: InstaBox bills disk apart, and Pro's $20 a month covers the first $20 of use.
        Provider::Instabox => 60.0 * instabox_hourly_usd(cpus, mb),
    };
    format!("~${usd:.2}/mo")
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum StepState {
    Todo,
    Doing,
    Ok,
    Warn,
    Fail,
    Skipped,
}

impl StepState {
    fn parse(s: &str) -> Self {
        match s {
            "doing" => Self::Doing,
            "ok" => Self::Ok,
            "warn" => Self::Warn,
            "fail" => Self::Fail,
            "skipped" => Self::Skipped,
            _ => Self::Todo,
        }
    }

    pub fn name(self) -> &'static str {
        match self {
            Self::Todo => "todo",
            Self::Doing => "doing",
            Self::Ok => "ok",
            Self::Warn => "warn",
            Self::Fail => "fail",
            Self::Skipped => "skipped",
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Step {
    pub id: String,
    pub title: String,
    pub state: StepState,
    pub detail: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Job {
    pub kind: String,
    /// Whose job it is: the runner says, or (an older runner) its step ids do.
    pub provider: Provider,
    /// The runner it was for, where the runner said.
    pub service_id: Option<String>,
    /// When it started, so a failed add can be dismissed until the next one.
    pub started_at: i64,
    pub running: bool,
    pub steps: Vec<Step>,
    pub error: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Service {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub image: String,
    pub cpus: u32,
    pub memory_mb: u32,
    pub disk_gb: Option<u32>,
    pub account_key: Option<String>,
    pub is_default: bool,
    pub monthly_budget_usd: Option<u32>,
    pub running: u32,
    pub asleep: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HealthState {
    Connected,
    KeyExpired,
    NoBalance,
    Error,
}

impl HealthState {
    fn parse(s: &str) -> Self {
        match s {
            "connected" => Self::Connected,
            "key_expired" => Self::KeyExpired,
            "no_balance" => Self::NoBalance,
            _ => Self::Error,
        }
    }

    pub fn badge(self) -> (&'static str, StepState) {
        match self {
            Self::Connected => ("Connected", StepState::Ok),
            Self::KeyExpired => ("Key expired", StepState::Fail),
            Self::NoBalance => ("No balance", StepState::Warn),
            Self::Error => ("Error", StepState::Fail),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ServiceHealth {
    pub state: HealthState,
    pub checked_at: i64,
    pub detail: Option<String>,
    pub balance_cents: Option<u64>,
    pub last4: Option<String>,
}

/// `cloud.cost`: this month's estimate, from Fly's start and stop times or Prime's sandboxes.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Cost {
    pub cents: u64,
    /// Hours the boxes ran, in tenths.
    pub tenth_hours: u64,
    pub boxes: u32,
    pub as_of_ms: i64,
    pub balance_cents: Option<u64>,
}

impl Cost {
    pub fn decode(v: &Value) -> Option<Self> {
        let usd = v["usd"].as_f64()?;
        let balance_cents = v["balanceUsd"]
            .as_f64()
            .map(|b| (b.max(0.0) * 100.0).round() as u64);
        Some(Cost {
            cents: (usd.max(0.0) * 100.0).round() as u64,
            tenth_hours: (v["hours"].as_f64().unwrap_or(0.0).max(0.0) * 10.0).round() as u64,
            boxes: n(v, "boxes"),
            as_of_ms: v["asOf"].as_i64().unwrap_or(0),
            balance_cents,
        })
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Status {
    pub job: Option<Job>,
    pub services: Vec<Service>,
    pub cost: Option<Cost>,
    pub prime_cost: Option<Cost>,
    pub instabox_cost: Option<Cost>,
    pub health: std::collections::BTreeMap<String, ServiceHealth>,
    pub prime_enabled: bool,
    pub instabox_enabled: bool,
}

impl Status {
    /// The month's cost for a provider that has its own row (not Fly).
    pub fn extra_cost(&self, provider: Provider) -> Option<&Cost> {
        match provider {
            Provider::Fly => None,
            Provider::Prime => self.prime_cost.as_ref(),
            Provider::Instabox => self.instabox_cost.as_ref(),
        }
    }

    pub fn set_extra_cost(&mut self, provider: Provider, cost: Option<Cost>) {
        match provider {
            Provider::Fly => {}
            Provider::Prime => self.prime_cost = cost,
            Provider::Instabox => self.instabox_cost = cost,
        }
    }

    /// Whether Add a cloud runner offers this provider.
    pub fn offers(&self, provider: Provider) -> bool {
        match provider {
            Provider::Fly => true,
            Provider::Prime => self.prime_enabled,
            Provider::Instabox => self.instabox_enabled,
        }
    }
}

fn s(v: &Value, k: &str) -> String {
    v[k].as_str().unwrap_or_default().to_owned()
}

fn n(v: &Value, k: &str) -> u32 {
    v[k].as_u64()
        .and_then(|x| u32::try_from(x).ok())
        .unwrap_or_default()
}

impl Status {
    /// `cloud.status`'s answer. Unknown fields are skipped; a step with no id, dropped.
    pub fn decode(v: &Value) -> Self {
        let job = v.get("job").filter(|j| j.is_object()).map(|j| {
            let steps: Vec<Step> = j["steps"]
                .as_array()
                .map(|a| {
                    a.iter()
                        .filter(|x| x["id"].is_string())
                        .map(|x| Step {
                            id: s(x, "id"),
                            title: s(x, "title"),
                            state: StepState::parse(x["state"].as_str().unwrap_or("")),
                            detail: x["detail"].as_str().map(str::to_owned),
                        })
                        .collect()
                })
                .unwrap_or_default();
            // A runner from before jobs said whose they were: Prime's and
            // InstaBox's steps carry the provider in their ids.
            let provider = match j["provider"].as_str() {
                Some(p) => Provider::parse(p),
                None if steps.iter().any(|x| x.id.starts_with("prime")) => Provider::Prime,
                None if steps.iter().any(|x| x.id.starts_with("instabox")) => Provider::Instabox,
                None => Provider::Fly,
            };
            Job {
                kind: s(j, "kind"),
                provider,
                service_id: j["serviceId"]
                    .as_str()
                    .filter(|x| !x.is_empty())
                    .map(str::to_owned),
                started_at: j["startedAt"].as_i64().unwrap_or(0),
                running: j["running"].as_bool().unwrap_or(false),
                steps,
                error: j["error"].as_str().map(str::to_owned),
            }
        });
        let services = v["services"]
            .as_array()
            .map(|a| {
                a.iter()
                    .filter(|x| x["serviceId"].is_string())
                    .map(|x| Service {
                        id: s(x, "serviceId"),
                        name: s(x, "name"),
                        provider: s(x, "provider"),
                        image: s(x, "image"),
                        cpus: n(&x["box"], "cpus"),
                        memory_mb: n(&x["box"], "memoryMb"),
                        disk_gb: x["box"]["diskGb"]
                            .as_u64()
                            .and_then(|v| u32::try_from(v).ok()),
                        account_key: x["accountKey"].as_str().map(str::to_owned),
                        is_default: x["isDefault"].as_bool().unwrap_or(false),
                        monthly_budget_usd: x["monthlyBudgetUsd"]
                            .as_u64()
                            .and_then(|v| u32::try_from(v).ok()),
                        running: n(x, "running"),
                        asleep: n(x, "asleep"),
                    })
                    .collect()
            })
            .unwrap_or_default();
        let cost = v.get("cost").and_then(Cost::decode);
        let prime_cost = v.get("primeCost").and_then(Cost::decode);
        let instabox_cost = v.get("instaboxCost").and_then(Cost::decode);
        let mut health = std::collections::BTreeMap::new();
        if let Some(map) = v.get("health").and_then(Value::as_object) {
            for (k, val) in map {
                if let Some(state_str) = val["state"].as_str() {
                    health.insert(
                        k.clone(),
                        ServiceHealth {
                            state: HealthState::parse(state_str),
                            checked_at: val["checkedAt"].as_i64().unwrap_or(0),
                            detail: val["detail"].as_str().map(str::to_owned),
                            balance_cents: val["balanceUsd"]
                                .as_f64()
                                .map(|b| (b.max(0.0) * 100.0).round() as u64),
                            last4: val["last4"].as_str().map(str::to_owned),
                        },
                    );
                }
            }
        }
        let prime_enabled = v["primeEnabled"].as_bool().unwrap_or(false);
        let instabox_enabled = v["instaboxEnabled"].as_bool().unwrap_or(false);
        Status {
            job,
            services,
            cost,
            prime_cost,
            instabox_cost,
            health,
            prime_enabled,
            instabox_enabled,
        }
    }

    pub fn running(&self) -> bool {
        self.job.as_ref().is_some_and(|j| j.running)
    }

    /// The last job finished with every step through (ok, warn or skipped by a check).
    pub fn done_ok(&self, kind: &str) -> bool {
        self.job
            .as_ref()
            .is_some_and(|j| j.kind == kind && !j.running && j.error.is_none())
    }
}

/// The remove dialog's title: "Remove Cloud (Fly)?".
pub fn remove_title(name: &str) -> String {
    format!("Remove {name}?")
}

/// The checkbox: "Also delete the Fly app tb-boxes-x, with its boxes and image".
pub fn remove_app_label(app: &str) -> String {
    format!("Also delete the Fly app {app}, with its boxes and image")
}

/// The Fly app a runner's image lives in: registry.fly.io/<app>:<tag>.
pub fn fly_app(image: &str) -> Option<String> {
    let rest = image.strip_prefix("registry.fly.io/")?;
    let app = rest.split([':', '@']).next()?;
    (!app.is_empty()).then(|| app.to_owned())
}

/// "2 GB", "1.5 GB".
pub fn memory_label(mb: u32) -> String {
    if mb.is_multiple_of(1024) {
        format!("{} GB", mb / 1024)
    } else {
        format!("{:.1} GB", f64::from(mb) / 1024.0)
    }
}

/// "1 CPU, 2 GB".
pub fn size_label(cpus: u32, mb: u32) -> String {
    format!(
        "{cpus} CPU{}, {}",
        if cpus == 1 { "" } else { "s" },
        memory_label(mb)
    )
}

/// Beside the name: "Fly · 1 CPU, 2 GB" or "Prime · 2 CPUs, 4 GB".
pub fn service_line(svc: &Service) -> String {
    let provider = match svc.provider.as_str() {
        "fly" => "Fly",
        "prime" => "Prime",
        "instabox" => "InstaBox",
        other => other,
    };
    let mut line = format!("{provider} · {}", size_label(svc.cpus, svc.memory_mb));
    if let Some(disk) = svc.disk_gb {
        line.push_str(&format!(", {disk} GB disk"));
    }
    line
}

pub fn format_cents(cents: u64) -> String {
    format!("${}.{:02}", cents / 100, cents % 100)
}

/// "2 running · 6 asleep", or "None running" with none of either.
pub fn threads_line(svc: &Service) -> String {
    if svc.running == 0 && svc.asleep == 0 {
        "None running".to_owned()
    } else {
        format!("{} running · {} asleep", svc.running, svc.asleep)
    }
}

pub const COST_LABEL: &str = "This month";
pub const COST_TIP: &str = "An estimate at Fly's list price, from each box's start and stop times this month. Fly has no billing API, so your bill is at fly.io/dashboard. Fly is asked only when Settings or the Runners panel opens or you press refresh, never by an agent";
pub const COST_REFRESH_TIP: &str = "Ask Fly again";

/// The Runners panel's line under a cloud runner's name: "Fly · 1 running · 2 asleep".
pub fn panel_line(svc: &Service) -> String {
    format!(
        "{} · {}",
        Provider::parse(&svc.provider).label(),
        threads_line(svc)
    )
}

/// "$0.03 this month" for a cloud runner's provider, once the runner has said.
/// The cost is the provider account's, so two runners on one provider share it.
pub fn month_cost_label(st: &Status, svc: &Service) -> Option<String> {
    let provider = Provider::parse(&svc.provider);
    let cost = match provider {
        Provider::Fly => st.cost.as_ref(),
        other => st.extra_cost(other),
    }?;
    Some(format!("{} this month", cost_amount(cost)))
}

/// "$1.23", "Under $0.01" or "$0.00".
pub fn cost_amount(c: &Cost) -> String {
    if c.cents == 0 && c.tenth_hours > 0 {
        "Under $0.01".to_owned()
    } else {
        format!("${}.{:02}", c.cents / 100, c.cents % 100)
    }
}

/// "3.5 hours on 4 boxes", "No boxes yet".
pub fn cost_detail(c: &Cost) -> String {
    if c.boxes == 0 {
        return "No boxes ran yet".to_owned();
    }
    let hours = if c.tenth_hours < 1 {
        "under 0.1 hours".to_owned()
    } else if c.tenth_hours == 10 {
        "1 hour".to_owned()
    } else {
        format!("{}.{} hours", c.tenth_hours / 10, c.tenth_hours % 10)
    };
    format!(
        "{hours} on {} box{}",
        c.boxes,
        if c.boxes == 1 { "" } else { "es" }
    )
}

/// Whose the last job is: one of the runners listed, or a provider with no
/// runner yet (an add that didn't finish, or a remove that did).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum JobOwner {
    Service(usize),
    Unlisted(Provider),
}

/// The runner the last job was for. Its id where the runner gave one, else
/// the first runner on the job's provider; a provider with none is unlisted.
pub fn job_owner(status: &Status) -> Option<JobOwner> {
    let job = status.job.as_ref()?;
    let by_id = job
        .service_id
        .as_ref()
        .and_then(|id| status.services.iter().position(|s| &s.id == id));
    let found = by_id.or_else(|| {
        status
            .services
            .iter()
            .position(|s| Provider::parse(&s.provider) == job.provider)
    });
    Some(found.map_or(JobOwner::Unlisted(job.provider), JobOwner::Service))
}

/// Whether a running job is this runner's, so only its card spins. Another
/// runner's Rebuild leaves this card's buttons still, just unpressable.
pub fn job_running_for(status: &Status, index: usize) -> bool {
    status.running() && job_owner(status) == Some(JobOwner::Service(index))
}

/// The badge by a runner's name: what the last job says, when it was that
/// runner's. Another runner's failed setup says nothing of this one.
pub fn badge_for(status: &Status, index: usize) -> Option<(&'static str, StepState)> {
    (job_owner(status)? == JobOwner::Service(index))
        .then(|| badge(status))
        .flatten()
}

/// The heading of an add that didn't finish: "Prime setup didn't finish".
pub fn unlisted_title(job: &Job) -> String {
    let what = if job.kind == "remove" {
        "removal"
    } else {
        "setup"
    };
    if job.running {
        format!("{} {what} under way", job.provider.label())
    } else if job.error.is_some() {
        format!("{} {what} didn't finish", job.provider.label())
    } else {
        format!("{} {what} finished", job.provider.label())
    }
}

/// The badge by the name: what the last job here says of it.
pub fn badge(status: &Status) -> Option<(&'static str, StepState)> {
    let job = status.job.as_ref()?;
    if job.running {
        return Some(("Checking", StepState::Doing));
    }
    if job.steps.iter().any(|s| s.state == StepState::Fail) {
        Some(("Needs a look", StepState::Fail))
    } else {
        Some(("Ready", StepState::Ok))
    }
}

/// What the sheet's main button says: Add, then Done once set up, or Try again.
pub fn sheet_button(status: Option<&Status>, started: bool, editing: bool) -> &'static str {
    let idle = if editing { "Save" } else { "Add" };
    if !started {
        return idle;
    }
    match status.and_then(|s| s.job.as_ref()) {
        Some(j) if j.kind == "setup" && j.running => idle,
        Some(j) if j.kind == "setup" && j.error.is_none() => "Done",
        Some(j) if j.kind == "setup" => "Try again",
        _ => idle,
    }
}

/// A dump line for a step: "ok Token works: org personal".
pub fn step_line(step: &Step) -> String {
    match &step.detail {
        Some(d) => format!("{} {}: {d}", step.state.name(), step.title),
        None => format!("{} {}", step.state.name(), step.title),
    }
}

/// Whether a folder can start a cloud thread, before send: a box clones the
/// folder's repo from its origin, so it must be a git repo whose origin a box
/// can reach (runner/src/virtual-runners.ts repoOf and boxOrigin). The runner
/// still refuses the rest; this only says so before Send is pressed.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum FolderCheck {
    Checking,
    Fine,
    /// Why not, for the line under the box and Send's tip.
    Not(String),
}

/// An origin a box clones over https: an https address, or GitHub's ssh forms.
pub fn box_can_clone(origin: &str) -> bool {
    let s = origin.trim();
    let lower = s.to_ascii_lowercase();
    if lower.starts_with("https://") {
        return s.len() > "https://".len();
    }
    let path = lower
        .strip_prefix("ssh://git@github.com/")
        .or_else(|| lower.strip_prefix("ssh://github.com/"))
        .or_else(|| {
            (!lower.contains("://"))
                .then(|| {
                    lower
                        .strip_prefix("git@github.com:")
                        .or_else(|| lower.strip_prefix("github.com:"))
                })
                .flatten()
        });
    path.is_some_and(|p| {
        let mut parts = p.trim_end_matches('/').split('/');
        matches!((parts.next(), parts.next(), parts.next()), (Some(o), Some(r), None) if !o.is_empty() && !r.is_empty())
    })
}

/// What `git rev-parse --show-toplevel` and `git remote get-url origin` said
/// (None when they failed), as the check for a cloud runner named `name`.
/// `folder` is the folder's path, named in the words by its last part;
/// `inside` the git repos directly inside it, for one that isn't a repo.
pub fn folder_check(
    name: &str,
    folder: &str,
    top: Option<&str>,
    origin: Option<&str>,
    inside: &[String],
) -> FolderCheck {
    let top = top.map(str::trim).filter(|t| !t.is_empty());
    let origin = origin.map(str::trim).filter(|o| !o.is_empty());
    let folder = folder_name(folder);
    match (top, origin) {
        (None, _) => FolderCheck::Not(not_a_repo(name, &folder, inside)),
        (Some(_), None) => FolderCheck::Not(format!(
            "{folder} isn't on GitHub yet, so {name} can't copy it. Push it to GitHub first."
        )),
        (Some(_), Some(o)) if !box_can_clone(o) => FolderCheck::Not(format!(
            "{name} can't reach {folder}'s origin. It copies repos from GitHub or an https address."
        )),
        _ => FolderCheck::Fine,
    }
}

/// A folder's name for the warning: its path's last part.
fn folder_name(path: &str) -> String {
    let trimmed = path.trim().trim_end_matches('/');
    match trimmed.rsplit('/').next().filter(|n| !n.is_empty()) {
        Some(n) => n.to_owned(),
        None => "This folder".to_owned(),
    }
}

/// The usual case: a folder that isn't a git repo. The + menu in the
/// message box is the one way to another folder, so the words point there;
/// a repo found directly inside is named, as that's the one usually meant.
pub fn not_a_repo(name: &str, folder: &str, inside: &[String]) -> String {
    match inside {
        [] => format!(
            "{folder} isn't a git repo, so {name} can't copy it. Press + to pick a repo's folder."
        ),
        [one] => format!(
            "{folder} isn't a git repo, but {one} inside it is. Press + and pick that folder."
        ),
        [a, b, ..] => format!(
            "{folder} isn't a git repo, but {a} and {b} inside it are. Press + and pick one of them."
        ),
    }
}

/// How many repos inside a folder the warning names at most.
pub const INSIDE_MAX: usize = 2;

/// Short, beside the runner in Runs on.
pub const MENU_NOT_HERE: &str = "needs a GitHub repo folder";

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample() -> Value {
        json!({
            "job": { "kind": "setup", "running": false, "startedAt": 1, "steps": [
                { "id": "flyctl", "title": "flyctl installed", "state": "ok", "detail": "v0.3.230" },
                { "id": "updates", "title": "Image follows main (GitHub)", "state": "warn", "detail": "gh isn't signed in" },
                { "id": "test", "title": "Test box", "state": "ok", "extra": 1 },
                { "title": "no id" }
            ]},
            "services": [
                { "serviceId": "s1", "name": "Cloud (Fly)", "provider": "fly", "image": "registry.fly.io/x:latest", "box": { "cpus": 1, "memoryMb": 2048 }, "running": 2, "asleep": 6 },
                { "name": "no id" }
            ],
            "later": true
        })
    }

    #[test]
    fn decodes_status_and_skips_what_it_cannot_read() {
        let st = Status::decode(&sample());
        let job = st.job.clone().unwrap();
        assert_eq!(job.steps.len(), 3);
        assert_eq!(job.steps[1].state, StepState::Warn);
        assert_eq!(st.services.len(), 1);
        assert_eq!(service_line(&st.services[0]), "Fly · 1 CPU, 2 GB");
        assert_eq!(threads_line(&st.services[0]), "2 running · 6 asleep");
        assert_eq!(badge(&st), Some(("Ready", StepState::Ok)));
        assert!(st.done_ok("setup"));
        assert_eq!(step_line(&job.steps[0]), "ok flyctl installed: v0.3.230");
    }

    #[test]
    fn a_failed_add_is_not_another_runners_trouble() {
        // Fly is listed and fine; adding Prime stopped at its image.
        let mut v = sample();
        v["job"] = json!({ "kind": "setup", "running": false, "startedAt": 7, "error": "no image", "steps": [
            { "id": "primeKey", "title": "Prime API key works", "state": "ok" },
            { "id": "primeImage", "title": "Prime box image", "state": "fail" }
        ]});
        let st = Status::decode(&v);
        let job = st.job.clone().unwrap();
        // An older runner names no provider: the step ids do.
        assert_eq!((job.provider, job.started_at), (Provider::Prime, 7));
        assert_eq!(job_owner(&st), Some(JobOwner::Unlisted(Provider::Prime)));
        assert_eq!(badge_for(&st, 0), None);
        assert_eq!(unlisted_title(&job), "Prime setup didn't finish");
        // The runner's own word wins, and its id picks the runner.
        v["job"]["provider"] = json!("fly");
        v["job"]["serviceId"] = json!("s1");
        let st = Status::decode(&v);
        assert_eq!(job_owner(&st), Some(JobOwner::Service(0)));
        assert_eq!(badge_for(&st, 0), Some(("Needs a look", StepState::Fail)));
        assert_eq!(job_owner(&Status::default()), None);
    }

    #[test]
    fn empty_and_running() {
        let st = Status::decode(&json!({ "services": [] }));
        assert_eq!(st, Status::default());
        assert_eq!(badge(&st), None);
        let going = Status::decode(
            &json!({ "job": { "kind": "check", "running": true, "steps": [] }, "services": [] }),
        );
        assert!(going.running());
        assert_eq!(badge(&going), Some(("Checking", StepState::Doing)));
    }

    #[test]
    fn sheet_button_follows_the_setup() {
        let failed = Status::decode(
            &json!({ "job": { "kind": "setup", "running": false, "error": "x", "steps": [] } }),
        );
        let running =
            Status::decode(&json!({ "job": { "kind": "setup", "running": true, "steps": [] } }));
        let ok =
            Status::decode(&json!({ "job": { "kind": "setup", "running": false, "steps": [] } }));
        assert_eq!(sheet_button(None, false, false), "Add");
        assert_eq!(sheet_button(Some(&running), true, true), "Save");
        assert_eq!(sheet_button(Some(&ok), true, false), "Done");
        assert_eq!(sheet_button(Some(&failed), true, false), "Try again");
        // A check left from before the sheet opened isn't this setup's.
        let check =
            Status::decode(&json!({ "job": { "kind": "check", "running": false, "steps": [] } }));
        assert_eq!(sheet_button(Some(&check), false, false), "Add");
    }

    #[test]
    fn cost_lines() {
        let st = Status::decode(
            &json!({ "services": [], "cost": { "usd": 1.234, "hours": 3.46, "boxes": 4, "asOf": 5 } }),
        );
        let c = st.cost.unwrap();
        assert_eq!(cost_amount(&c), "$1.23");
        assert_eq!(cost_detail(&c), "3.5 hours on 4 boxes");
        let tiny = Cost::decode(&json!({ "usd": 0, "hours": 0, "boxes": 2 })).unwrap();
        assert_eq!(cost_amount(&tiny), "$0.00");
        assert_eq!(cost_detail(&tiny), "under 0.1 hours on 2 boxes");
        let some = Cost::decode(&json!({ "usd": 0.001, "hours": 0.5, "boxes": 1 })).unwrap();
        assert_eq!(cost_amount(&some), "Under $0.01");
        assert_eq!(cost_detail(&some), "0.5 hours on 1 box");
        assert_eq!(Status::decode(&json!({ "services": [] })).cost, None);
    }

    #[test]
    fn remove_words() {
        assert_eq!(
            fly_app("registry.fly.io/tb-boxes-x:latest").as_deref(),
            Some("tb-boxes-x")
        );
        assert_eq!(fly_app("ghcr.io/x/y:latest"), None);
        assert_eq!(remove_title("Cloud (Fly)"), "Remove Cloud (Fly)?");
        assert!(remove_app_label("tb-boxes-x").contains("tb-boxes-x"));
        assert!(!REMOVE_ABOUT.contains('\u{2014}'));
    }

    #[test]
    fn sizes() {
        assert_eq!(size_label(2, 2048), "2 CPUs, 2 GB");
        assert_eq!(memory_label(1536), "1.5 GB");
        assert!(SIZES.iter().all(|(_, mb)| *mb <= 2048 && mb % 256 == 0));
    }

    #[test]
    fn folder_checks() {
        let n = "Cloud (Fly)";
        let f = "/Users/x/sites/waynesuttonai";
        let check = |top, origin| folder_check(n, f, top, origin, &[]);
        assert_eq!(
            check(None, None),
            FolderCheck::Not(
                "waynesuttonai isn't a git repo, so Cloud (Fly) can't copy it. Press + to pick a repo's folder."
                    .to_owned()
            )
        );
        assert!(
            matches!(check(Some("/r"), None), FolderCheck::Not(w) if w.starts_with("waynesuttonai isn't on GitHub yet"))
        );
        assert!(
            matches!(check(Some("/r"), Some("/Users/x/repo")), FolderCheck::Not(w) if w.contains("waynesuttonai's origin"))
        );
        assert_eq!(
            check(Some("/r"), Some("https://github.com/o/r.git\n")),
            FolderCheck::Fine
        );
        assert_eq!(
            check(Some("/r"), Some("git@github.com:o/r.git")),
            FolderCheck::Fine
        );
        assert_eq!(
            check(Some("/r"), Some("ssh://git@github.com/o/r")),
            FolderCheck::Fine
        );
        assert!(!box_can_clone("git@gitlab.com:o/r.git"));
        assert!(!box_can_clone("http://github.com/o/r"));
        assert!(!box_can_clone("file:///x"));
        assert!(!box_can_clone("git@github.com:o"));
    }

    #[test]
    fn the_warning_names_the_folder_a_repo_inside_it_and_the_plus_menu() {
        let n = "Cloud (Fly)";
        let one = ["waynesutton-ai".to_owned()];
        assert_eq!(
            folder_check(n, "/Users/x/sites/waynesuttonai/", None, None, &one),
            FolderCheck::Not(
                "waynesuttonai isn't a git repo, but waynesutton-ai inside it is. Press + and pick that folder."
                    .to_owned()
            )
        );
        let two = ["a".to_owned(), "b".to_owned()];
        assert_eq!(
            not_a_repo(n, "sites", &two),
            "sites isn't a git repo, but a and b inside it are. Press + and pick one of them."
        );
        assert!(not_a_repo(n, &folder_name("/"), &[]).starts_with("This folder isn't a git repo"));
        // One way out, the + menu: every not-a-repo wording points there.
        for w in [
            not_a_repo(n, "x", &[]),
            not_a_repo(n, "x", &one),
            not_a_repo(n, "x", &two),
        ] {
            assert!(w.contains("Press +"));
            assert!(!w.contains('\u{2014}'));
        }
        assert!(!MENU_NOT_HERE.contains('\u{2014}'));
    }

    #[test]
    fn instabox_form_fill_and_plan_line() {
        let found = json!({ "alwaysOn": true, "snapshot": { "id": "sn_abc12345", "name": "threadbear-runner-1a2b", "cpus": 4, "memoryMb": 8192 } });
        let f = instabox_fill(&found);
        assert_eq!(f.snapshot.as_deref(), Some("sn_abc12345"));
        assert_eq!(f.import_image, None);
        assert!(f
            .note
            .unwrap()
            .contains("threadbear-runner-1a2b, 4 vCPU / 8 GB"));
        let none = json!({ "importImage": "registry.fly.io/tb@sha256:11" });
        let f = instabox_fill(&none);
        assert_eq!(f.snapshot, None);
        assert_eq!(
            f.import_image.as_deref(),
            Some("registry.fly.io/tb@sha256:11")
        );
        assert_eq!(instabox_fill(&json!({})), InstaboxFill::default());
        assert!(instabox_plan_ok(&found));
        let free = json!({ "alwaysOn": false, "plan": "free", "workspace": "wayne" });
        assert!(!instabox_plan_ok(&free));
        let line = instabox_plan_line(&free);
        assert!(line.contains("(wayne) is on the free plan") && line.contains("Pro or higher"));
    }

    #[test]
    fn instabox_provider_decoding_sizes_and_copy() {
        let st = Status::decode(&json!({
            "services": [{
                "serviceId": "s_ib",
                "name": "Cloud (InstaBox)",
                "provider": "instabox",
                "image": "sn_threadbearrunner0000000001",
                "box": { "cpus": 2, "memoryMb": 4096 },
                "running": 1,
                "asleep": 2
            }],
            "instaboxEnabled": true,
            "instaboxCost": { "usd": 0.07, "hours": 2.5, "boxes": 2, "asOf": 9, "balanceUsd": 16.79 },
            "health": { "s_ib": { "state": "connected", "checkedAt": 100, "last4": "abcd" } }
        }));
        assert!(st.instabox_enabled);
        assert!(!st.prime_enabled);
        assert!(
            st.offers(Provider::Fly)
                && st.offers(Provider::Instabox)
                && !st.offers(Provider::Prime)
        );
        assert_eq!(service_line(&st.services[0]), "InstaBox · 2 CPUs, 4 GB");
        let c = st.extra_cost(Provider::Instabox).unwrap();
        assert_eq!(
            (c.cents, c.tenth_hours, c.boxes, c.balance_cents),
            (7, 25, 2, Some(1679))
        );
        assert!(st.extra_cost(Provider::Prime).is_none());
        assert_eq!(Provider::parse("instabox"), Provider::Instabox);
        assert_eq!(Provider::Instabox.as_str(), "instabox");
        assert_eq!(Provider::Instabox.default_name(), "Cloud (InstaBox)");
        assert!(Provider::Instabox.is_experimental());
        // InstaBox's published prices: a 4 GiB machine, never called a 2 GB one.
        assert_eq!(instabox_hourly_label(2, 4096), "$0.017/hr");
        assert_eq!(instabox_hourly_label(4, 8192), "$0.034/hr");
        assert_eq!(instabox_hourly_label(8, 16384), "$0.068/hr");
        assert!(INSTABOX_SIZES.iter().all(|&(_, mb)| mb >= 4096));
        assert_eq!(
            estimated_monthly_label(Provider::Instabox, 2, 4096),
            "~$1.02/mo"
        );
        // The outbound network choice: left alone, the default list, extra hosts, or open.
        assert_eq!(instabox_egress_param(0, "crates.io"), None);
        assert_eq!(instabox_egress_param(1, "  "), Some("default".to_owned()));
        assert_eq!(
            instabox_egress_param(1, "crates.io, *.crates.io"),
            Some("crates.io, *.crates.io".to_owned())
        );
        assert_eq!(
            instabox_egress_param(2, "crates.io"),
            Some("open".to_owned())
        );
        assert_eq!(
            instabox_test_line(&json!({ "ok": true, "last4": "abcd", "workspace": "wayne", "plan": "pro", "balanceUsd": 16.79, "sizes": [{ "cpus": 2, "memoryMb": 4096 }, { "cpus": 4, "memoryMb": 8192 }], "warnings": [] })),
            "Connected to wayne (key ending in ...abcd) · pro plan · $16.79 of this month's credits left · sizes (vCPU/GiB): 2/4, 4/8"
        );
        for words in INSTABOX_GUIDE_STEPS.iter().chain([
            &INSTABOX_SHEET_ABOUT,
            &INSTABOX_COST_CONFIRM,
            &REMOVE_INSTABOX_ABOUT,
            &INSTABOX_SNAPSHOT_TIP,
            &INSTABOX_SOURCE_TIP,
            &INSTABOX_SIZE_TIP,
            &INSTABOX_EGRESS_TIP,
            &INSTABOX_REIMPORT_TIP,
        ]) {
            assert!(!words.contains('\u{2014}'));
        }
    }

    #[test]
    fn every_provider_links_its_price_list_and_dates_the_estimate() {
        for p in [Provider::Fly, Provider::Prime, Provider::Instabox] {
            assert!(p.pricing_url().starts_with("https://"));
            assert_eq!(
                p.price_note(),
                format!("Estimate, checked {PRICES_CHECKED}")
            );
        }
        // Fly's page: shared-cpu-2x with 2 GB is $13.39 a month, about $0.018 an hour.
        assert!(Provider::Fly.summary().contains("$0.018/hr"));
        assert_eq!(estimated_monthly_label(Provider::Fly, 2, 2048), "~$1.11/mo");
    }

    #[test]
    fn the_runners_panel_line_and_month_cost_for_a_cloud_runner() {
        let st = Status::decode(&json!({
            "services": [
                { "serviceId": "s_fly", "name": "Cloud (Fly)", "provider": "fly", "image": "x", "box": { "cpus": 2, "memoryMb": 2048 }, "running": 1, "asleep": 2 },
                { "serviceId": "s_prime", "name": "Cloud (Prime)", "provider": "prime", "image": "y", "box": { "cpus": 2, "memoryMb": 2048 }, "running": 0, "asleep": 0 }
            ],
            "cost": { "usd": 0.01, "hours": 0.4, "boxes": 7, "asOf": 1 },
            "primeCost": { "usd": 0.03, "hours": 0.6, "boxes": 6, "asOf": 1 },
            "primeEnabled": true
        }));
        assert_eq!(panel_line(&st.services[0]), "Fly · 1 running · 2 asleep");
        assert_eq!(panel_line(&st.services[1]), "Prime · None running");
        assert_eq!(
            month_cost_label(&st, &st.services[0]).as_deref(),
            Some("$0.01 this month")
        );
        assert_eq!(
            month_cost_label(&st, &st.services[1]).as_deref(),
            Some("$0.03 this month")
        );
        let no_cost = Status { cost: None, ..st };
        assert_eq!(month_cost_label(&no_cost, &no_cost.services[0]), None);
    }

    #[test]
    fn prime_provider_decoding_health_and_copy() {
        let st = Status::decode(&json!({
            "services": [
                {
                    "serviceId": "s_fly",
                    "name": "Cloud (Fly)",
                    "provider": "fly",
                    "image": "registry.fly.io/x@sha256:1111",
                    "box": { "cpus": 1, "memoryMb": 2048 },
                    "running": 1,
                    "asleep": 0
                },
                {
                    "serviceId": "s_prime",
                    "name": "Cloud (Prime)",
                    "provider": "prime",
                    "image": "prime/acme/threadbear-box:v1",
                    "box": { "cpus": 2, "memoryMb": 4096, "diskGb": 15 },
                    "accountKey": "team2",
                    "isDefault": true,
                    "monthlyBudgetUsd": 50,
                    "running": 0,
                    "asleep": 2
                }
            ],
            "primeEnabled": true,
            "primeCost": { "usd": 3.45, "hours": 12.1, "boxes": 3, "asOf": 9, "balanceUsd": 21.5 },
            "health": {
                "s_prime": { "state": "connected", "checkedAt": 100, "balanceUsd": 21.5, "last4": "7890" }
            }
        }));
        assert!(st.prime_enabled);
        assert_eq!(st.services.len(), 2);
        // A running Fly rebuild spins only Fly's card, never Prime's.
        let mut busy = st.clone();
        busy.job = Some(Job {
            kind: "rebuild".into(),
            provider: Provider::Fly,
            service_id: Some("s_fly".into()),
            started_at: 1,
            running: true,
            steps: Vec::new(),
            error: None,
        });
        assert!(job_running_for(&busy, 0));
        assert!(!job_running_for(&busy, 1));
        busy.job.as_mut().unwrap().running = false;
        assert!(!job_running_for(&busy, 0));
        assert_eq!(service_line(&st.services[0]), "Fly · 1 CPU, 2 GB");
        assert_eq!(
            service_line(&st.services[1]),
            "Prime · 2 CPUs, 4 GB, 15 GB disk"
        );
        assert_eq!(st.services[1].account_key.as_deref(), Some("team2"));
        assert!(st.services[1].is_default);
        assert_eq!(st.services[1].monthly_budget_usd, Some(50));
        let pc = st.prime_cost.as_ref().unwrap();
        assert_eq!(cost_amount(pc), "$3.45");
        assert_eq!(pc.balance_cents, Some(2150));
        let h = st.health.get("s_prime").unwrap();
        assert_eq!(h.state.badge(), ("Connected", StepState::Ok));
        assert!(Provider::Prime.is_experimental());
        assert!(!Provider::Fly.is_experimental());
        assert!(estimated_monthly_label(Provider::Prime, 2, 2048).starts_with("~$"));
        for step in PRIME_GUIDE_STEPS {
            assert!(!step.contains('\u{2014}'));
        }
        for words in [
            REMOVE_PRIME_ABOUT,
            PRIME_COST_CONFIRM,
            PRIME_IMAGE_PLACEHOLDER,
            PRIME_IMAGE_TIP,
            PRIME_IMAGE_HELPER,
            PRIME_REBUILD_TIP,
        ] {
            assert!(!words.contains('\u{2014}'));
            assert!(!words.contains("<owner>"));
        }
        let (line_with_img, imgs) = prime_test_line(&json!({
            "ok": true,
            "last4": "06fc",
            "balanceUsd": 49.97,
            "images": ["prime/wayne/threadbear-box:v1", "prime/wayne/other:v2"],
            "warnings": []
        }));
        assert_eq!(
            line_with_img,
            "Connected (key ending in ...06fc) · Balance $49.97 · Found image prime/wayne/threadbear-box:v1"
        );
        assert_eq!(
            imgs,
            vec!["prime/wayne/threadbear-box:v1", "prime/wayne/other:v2"]
        );
        let (line_empty, none) = prime_test_line(&json!({
            "ok": true,
            "last4": "06fc",
            "balanceUsd": 49.97,
            "images": [],
            "warnings": []
        }));
        assert_eq!(
            line_empty,
            "Connected (key ending in ...06fc) · Balance $49.97 · Leave Box image empty for automatic setup"
        );
        assert!(none.is_empty());
    }
}
