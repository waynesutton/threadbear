// Settings › Models › Default models (`runner.json` `defaults.models` and
// `defaults.efforts`). Sets the model and effort new threads start on for
// each signed-in provider across Mac, phone, browser and schedules. Clearing
// a provider back to Account default falls through to that login's own CLI
// default.
use super::{section, SettingsWindow};
use crate::highlights::tipped;
use crate::style::px;
use crate::{icons, style};
use gpui_kit::component::h_flex;
use gpui_kit::prelude::*;
use gpui_kit::*;
use serde_json::Value;
use threadbear_core::composer::{effort_title, model_title};
use threadbear_core::logins::{choice_for, ModelChoice, RunnerLogins};
use threadbear_core::runner_settings::{
    default_effort_change, default_model_change, RunnerSettings,
};

fn has_login(logins: &RunnerLogins, provider: &str) -> bool {
    logins.accounts.iter().any(|a| a.provider_id() == provider)
}

fn models_of(logins: &RunnerLogins, provider: &str) -> Vec<ModelChoice> {
    logins
        .accounts
        .iter()
        .filter(|a| a.provider_id() == provider)
        .map(|a| a.models.clone())
        .find(|m| !m.is_empty())
        .unwrap_or_default()
}

fn model_id(m: &ModelChoice) -> String {
    if m.model.is_empty() {
        m.id.clone()
    } else {
        m.model.clone()
    }
}

fn model_label(m: &ModelChoice) -> String {
    if m.title.is_empty() {
        let id = model_id(m);
        model_title(Some(&id))
    } else {
        m.title.clone()
    }
}

fn account_default_model_title(
    logins: &RunnerLogins,
    provider: &str,
    models: &[ModelChoice],
) -> Option<String> {
    let raw = logins
        .accounts
        .iter()
        .filter(|a| a.provider_id() == provider)
        .find_map(|a| a.default_model.as_deref())
        .filter(|s| !s.is_empty())?;
    Some(choice_for(raw, models).map_or_else(|| model_title(Some(raw)), model_label))
}

/// Providers shown under Default models: every signed-in provider in runner
/// order, followed by any provider with a saved default override whose login
/// is currently absent so it can still be seen and reset.
fn providers_to_show(logins: &RunnerLogins, settings: &RunnerSettings) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    let runner_ids = logins
        .providers
        .iter()
        .map(|p| p.id.as_str())
        .chain(logins.accounts.iter().map(|a| a.provider_id()));
    for id in runner_ids {
        if has_login(logins, id) && !out.iter().any(|p| p == id) {
            out.push(id.to_owned());
        }
    }
    let mut extras: Vec<String> = settings
        .default_models
        .keys()
        .chain(settings.default_efforts.keys())
        .filter(|id| !out.iter().any(|p| p == *id))
        .cloned()
        .collect();
    extras.sort();
    extras.dedup();
    out.extend(extras);
    out
}

impl SettingsWindow {
    /// Default model and effort pickers per signed-in provider, at the top of
    /// Settings › Models. None on an older runner without `defaultModels` or
    /// when there are no logins or saved defaults to show.
    pub(super) fn default_models_section(
        &self,
        settings: &RunnerSettings,
        logins: &RunnerLogins,
        cx: &mut Context<Self>,
    ) -> Option<AnyElement> {
        if !settings.default_models_supported {
            return None;
        }
        let providers = providers_to_show(logins, settings);
        if providers.is_empty() {
            return None;
        }
        let rows: Vec<AnyElement> = providers
            .iter()
            .map(|p| self.default_model_row(p, settings, logins, cx))
            .collect();
        Some(section(
            "settings-default-models-section",
            "Default models",
            "Which model and effort new threads start on for each provider, across your Mac, phone, browser and schedules. Account default uses that login's own default.",
            "change a provider's default model or effort in runner.json.",
            rows,
            cx,
        ))
    }

    fn default_model_row(
        &self,
        provider: &str,
        settings: &RunnerSettings,
        logins: &RunnerLogins,
        cx: &mut Context<Self>,
    ) -> AnyElement {
        let (secondary, tertiary) = (style::secondary_text(cx), style::tertiary_label(cx));
        let name = logins.provider_title(provider);
        let here = has_login(logins, provider);
        let models = models_of(logins, provider);
        let current_model = settings.default_models.get(provider).map(String::as_str);
        let current_effort = settings.default_efforts.get(provider).map(String::as_str);

        // The name never shrinks: on a narrow Settings column the pickers
        // wrap under each other instead of covering it.
        let mut left = h_flex()
            .gap(px(8.))
            .items_center()
            .flex_none()
            .child(
                div()
                    .flex_none()
                    .w(px(18.))
                    .flex()
                    .justify_center()
                    .when(!here, |d| d.opacity(0.55))
                    .child(icons::provider_icon(
                        provider,
                        px(14.),
                        if here { secondary } else { tertiary },
                        cx,
                    )),
            )
            .child(
                div()
                    .whitespace_nowrap()
                    .when(!here, |s| s.text_color(tertiary))
                    .child(name.clone()),
            );
        if !here {
            left = left.child(
                tipped(
                    div()
                        .id(SharedString::from(format!(
                            "settings-default-model-missing-{provider}"
                        )))
                        .text_size(px(11.))
                        .text_color(tertiary)
                        .whitespace_nowrap(),
                    format!(
                        "There's no {name} login on this runner, so this default applies when one signs in"
                    ),
                )
                .child("No login"),
            );
        }

        let mut pickers = h_flex()
            .gap(px(6.))
            .items_center()
            .flex_1()
            .min_w_0()
            .flex_wrap()
            .justify_end();
        if (here && !models.is_empty()) || current_model.is_some() {
            let acct_default = account_default_model_title(logins, provider, &models);
            let account_default_choice = acct_default.as_deref().map_or_else(
                || "Account default".to_owned(),
                |t| format!("Account default ({t})"),
            );
            // Switching models drops a saved effort if the target model does
            // not support that level, so Settings never leaves a stale effort.
            let effort_drop_for = |next_model: Option<&str>| -> Option<Option<&str>> {
                let eff = current_effort?;
                if !here {
                    return None;
                }
                let next_levels = logins.effort_levels(next_model, &models, provider);
                if next_levels.iter().any(|l| l == eff) {
                    None
                } else {
                    Some(None)
                }
            };
            let mut choices: Vec<(String, bool, Value)> = vec![(
                account_default_choice,
                current_model.is_none(),
                default_model_change(provider, None, effort_drop_for(None)),
            )];
            for m in &models {
                let id = model_id(m);
                let title = model_label(m);
                let picked =
                    current_model == Some(id.as_str()) || current_model == Some(m.id.as_str());
                choices.push((
                    title,
                    picked,
                    default_model_change(provider, Some(&id), effort_drop_for(Some(&id))),
                ));
            }
            let button_label = current_model.map_or_else(
                || "Account default".to_owned(),
                |m| choice_for(m, &models).map_or_else(|| model_title(Some(m)), model_label),
            );
            let tip = acct_default.as_deref().map_or_else(
                || format!("Default model for new {name} threads"),
                |t| format!("Default model for new {name} threads (account default: {t})"),
            );
            pickers = pickers.child(self.menu_owned(
                format!("settings-default-model-{provider}"),
                button_label,
                None,
                tip,
                choices,
                cx,
            ));
        } else {
            pickers = pickers.child(
                div()
                    .text_size(px(12.))
                    .text_color(tertiary)
                    .child("Account default"),
            );
        }

        let levels = if here {
            logins.effort_levels(current_model, &models, provider)
        } else {
            Vec::new()
        };
        if !levels.is_empty() || current_effort.is_some() {
            let mut choices: Vec<(String, bool, Value)> = vec![(
                "Default".into(),
                current_effort.is_none(),
                default_effort_change(provider, None),
            )];
            for l in &levels {
                choices.push((
                    effort_title(l),
                    current_effort == Some(l.as_str()),
                    default_effort_change(provider, Some(l)),
                ));
            }
            let effort_label = current_effort
                .map(effort_title)
                .unwrap_or_else(|| "Default".into());
            pickers = pickers.child(self.menu_owned(
                format!("settings-default-effort-{provider}"),
                effort_label,
                None,
                format!("Default effort level for new {name} threads"),
                choices,
                cx,
            ));
        }

        h_flex()
            .min_h(px(36.))
            .px(px(super::ROW_INSET))
            .py(px(6.))
            .gap(px(12.))
            .items_center()
            .text_size(px(13.))
            .line_height(px(17.))
            .child(left)
            .child(pickers)
            .into_any_element()
    }
}

#[cfg(test)]
mod tests {
    use super::{account_default_model_title, models_of, providers_to_show};
    use serde_json::json;
    use threadbear_core::logins::RunnerLogins;
    use threadbear_core::runner_settings::RunnerSettings;

    fn sample_logins() -> RunnerLogins {
        RunnerLogins::from_hello(&json!({
            "accounts": [
                {
                    "id": "claude-1",
                    "provider": "claude",
                    "defaultModel": "claude-opus-5-5",
                    "models": [
                        { "id": "opus", "model": "claude-opus-5-5", "title": "Opus 5.5" },
                        { "id": "sonnet", "model": "claude-sonnet-5-5", "title": "Sonnet 5.5" }
                    ]
                },
                {
                    "id": "cursor-main",
                    "provider": "cursor",
                    "models": [
                        { "id": "composer-1", "model": "composer-1", "title": "Composer 1" }
                    ]
                },
                {
                    "id": "codex-main",
                    "provider": "codex",
                    "defaultModel": "gpt-6-luna",
                    "models": [
                        { "id": "gpt-6-luna", "model": "gpt-6-luna", "title": "GPT-6 Luna" }
                    ]
                }
            ],
            "providers": [
                { "id": "claude" },
                { "id": "codex" },
                { "id": "cursor" },
                { "id": "opencode" },
                { "id": "grok" }
            ]
        }))
    }

    #[test]
    fn providers_to_show_includes_cursor_and_missing_saved_overrides() {
        let logins = sample_logins();
        let settings = RunnerSettings::decode(&json!({
            "defaultModels": { "grok": "grok-4.7" },
            "defaultEfforts": {}
        }));
        assert_eq!(
            providers_to_show(&logins, &settings),
            vec!["claude", "codex", "cursor", "grok"]
        );

        let claude_models = models_of(&logins, "claude");
        assert_eq!(
            account_default_model_title(&logins, "claude", &claude_models).as_deref(),
            Some("Opus 5.5")
        );
        assert_eq!(
            account_default_model_title(&logins, "cursor", &models_of(&logins, "cursor")),
            None
        );
    }
}
