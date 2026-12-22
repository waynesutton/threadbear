//! The right sidebar beside a new thread: what its Highlights and Files show
//! before there's a thread, from the folder and project picked for it.

use crate::highlights::{started_state, StartedRow};
use crate::inbox::{self, ThreadSummary};
use crate::projects::{is_inside, Project};
use serde_json::Value;

/// Never a thread's id: the runner's have no colon.
const ID: &str = "new-thread:";

/// Who put a draft in its project (`inbox::Project::by`): nobody yet, so
/// Highlights has no "why it's in" to offer.
pub const PICKED: &str = "draft";

/// How many threads "Threads in this folder" lists.
pub const THREAD_LIMIT: usize = 5;

/// Whether the pane is on a new thread's folder rather than a thread. The
/// runner knows nothing of such an id, so nothing is asked or saved under it.
pub fn is_draft(thread_id: &str) -> bool {
    thread_id.starts_with(ID)
}

/// The new thread as the pane reads threads. Its id is its folder's, so
/// picking another folder starts the pane afresh, and coming back to one
/// finds it as it was.
pub fn stand_in(
    cwd: String,
    runner: Option<String>,
    picked: Option<&str>,
    projects: &[Project],
) -> ThreadSummary {
    let shown: Vec<inbox::Project> = projects_for(&cwd, runner.is_some(), picked, projects)
        .into_iter()
        .map(|p| inbox::Project {
            id: p.id.clone(),
            title: p.title.clone(),
            by: PICKED.to_owned(),
            ..Default::default()
        })
        .collect();
    ThreadSummary {
        id: format!("{ID}{}:{cwd}", runner.as_deref().unwrap_or_default()),
        cwd,
        runner_id: runner,
        projects: Some(shown),
        ..Default::default()
    }
}

/// The picked project, else the ones the folder belongs to: the nearest
/// folder wins, so one kept on all of `~/code` doesn't join in on a repo
/// with a project of its own. Projects' folders are this machine's, so
/// another's folder matches none.
fn projects_for<'a>(
    cwd: &str,
    remote: bool,
    picked: Option<&str>,
    projects: &'a [Project],
) -> Vec<&'a Project> {
    if let Some(id) = picked {
        return projects.iter().filter(|p| p.id == id).collect();
    }
    if remote || cwd.is_empty() {
        return vec![];
    }
    let near = |p: &Project| {
        p.folders
            .iter()
            .filter(|f| !f.is_empty() && is_inside(cwd, f))
            .map(|f| f.trim_end_matches('/').len())
            .max()
    };
    let open = || projects.iter().filter(|p| !p.archived);
    let Some(nearest) = open().filter_map(near).max() else {
        return vec![];
    };
    open().filter(|p| near(p) == Some(nearest)).collect()
}

/// The threads already at work in the draft's folder, a worktree of it
/// included, newest first. Not those in a project shown above them: its
/// brief has them.
pub fn threads_here<'a>(
    draft: &ThreadSummary,
    threads: impl Iterator<Item = &'a ThreadSummary>,
    now_ms: i64,
) -> Vec<StartedRow> {
    let shown = |id: &str| draft.projects.iter().flatten().any(|p| p.id == id);
    let mut here: Vec<&ThreadSummary> = threads
        .filter(|t| {
            !draft.cwd.is_empty()
                && !t.is_archived()
                && t.runner_id == draft.runner_id
                && (is_inside(&t.cwd, &draft.cwd)
                    || t.worktree
                        .as_ref()
                        .and_then(|w| w.get("mainCheckout"))
                        .and_then(Value::as_str)
                        .is_some_and(|main| is_inside(main, &draft.cwd)))
                && !t.projects.iter().flatten().any(|p| shown(&p.id))
        })
        .collect();
    here.sort_by_cached_key(|t| (std::cmp::Reverse(t.activity_ms()), t.id.clone()));
    here.into_iter()
        .take(THREAD_LIMIT)
        .map(|t| StartedRow {
            thread: t.clone(),
            state: started_state(t, now_ms),
            started: true,
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn project(id: &str, folders: &[&str]) -> Project {
        Project {
            id: id.into(),
            title: id.to_uppercase(),
            folders: folders.iter().map(|f| (*f).to_owned()).collect(),
            ..Default::default()
        }
    }

    fn shown(t: &ThreadSummary) -> Vec<&str> {
        t.projects.iter().flatten().map(|p| p.id.as_str()).collect()
    }

    #[test]
    fn a_picked_project_is_the_one_shown() {
        let all = [project("a", &["/code/app"]), project("b", &["/code/b"])];
        let t = stand_in("/code/app".into(), None, Some("b"), &all);
        assert_eq!(shown(&t), ["b"]);
        assert_eq!(t.cwd, "/code/app");
    }

    #[test]
    fn a_folder_brings_its_nearest_project() {
        let mut gone = project("gone", &["/code/app"]);
        gone.archived = true;
        let all = [
            project("wide", &["/code"]),
            project("app", &["/code/app/"]),
            gone,
        ];
        let at = |cwd: &str| stand_in(cwd.into(), None, None, &all);
        assert_eq!(shown(&at("/code/app/web")), ["app"]);
        assert_eq!(shown(&at("/code/other")), ["wide"]);
        assert!(shown(&at("/code-old")).is_empty());
        assert!(shown(&at("")).is_empty());
    }

    #[test]
    fn another_machines_folder_matches_no_project_here() {
        let all = [project("app", &["/code/app"])];
        let away = stand_in("/code/app".into(), Some("r2".into()), None, &all);
        assert!(shown(&away).is_empty());
        assert!(away.is_remote());
        let here = stand_in("/code/app".into(), None, None, &all);
        assert_ne!(away.id, here.id);
        assert!(is_draft(&away.id) && is_draft(&here.id));
        assert!(!is_draft("9f2c1a"));
    }

    #[test]
    fn threads_here_are_the_folders_own_and_its_worktrees() {
        let thread = |id: &str, cwd: &str, at: &str| ThreadSummary {
            id: id.into(),
            cwd: cwd.into(),
            last_activity_at: at.into(),
            ..Default::default()
        };
        let old = thread("old", "/code/app", "2026-12-01T00:00:00Z");
        let mut tree = thread("tree", "/trees/slot-1", "2026-12-03T00:00:00Z");
        tree.worktree = Some(json!({ "mainCheckout": "/code/app" }));
        let mut archived = thread("archived", "/code/app", "2026-12-04T00:00:00Z");
        archived.archived_at = Some("2026-12-04T00:00:00Z".into());
        let mut away = thread("away", "/code/app", "2026-12-04T00:00:00Z");
        away.runner_id = Some("r2".into());
        let mut briefed = thread("briefed", "/code/app", "2026-12-04T00:00:00Z");
        briefed.projects = Some(vec![inbox::Project {
            id: "app".into(),
            ..Default::default()
        }]);
        let elsewhere = thread("elsewhere", "/code/app-two", "2026-12-04T00:00:00Z");
        let all = [old, tree, archived, away, briefed, elsewhere];
        let draft = stand_in(
            "/code/app".into(),
            None,
            None,
            &[project("app", &["/code/app"])],
        );
        let ids: Vec<String> = threads_here(&draft, all.iter(), 0)
            .into_iter()
            .map(|r| r.thread.id)
            .collect();
        assert_eq!(ids, ["tree", "old"]);
    }
}
