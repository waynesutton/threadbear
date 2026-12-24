#!/bin/bash
# Re-runs a GitHub Actions run whose jobs never got a machine.
#
#   scripts/rerun-unstarted-jobs.sh <run id> [--dry-run]
#
# When GitHub has no Mac free it drops a job after 15 minutes ("not acquired
# by Runner of type hosted"), with no step run, and marks the whole run
# failed. Every red Desktop app run on this fork from 14 to 18 Dec 2026 had
# jobs like that. This keeps asking for KEEP_ASKING_MINUTES (five hours: five
# tries, about 75 minutes, weren't enough on 24 Dec, when the last job got a
# Mac on the 13th), and only when every job that didn't pass never started: a
# job that ran and failed is a real failure and stays red. It stops when a
# newer run of the same workflow is there, whose verdict matters more and whose
# place in the queue a re-run would take. MAX_ATTEMPTS only stops a run that
# keeps ending at once: five hours of 15-minute waits is about 20.
#
# Needs gh (signed in, or GH_TOKEN with actions: write) and GH_REPO.
set -euo pipefail
RUN="${1:?usage: rerun-unstarted-jobs.sh <run id> [--dry-run]}"
DRY="${2:-}"
KEEP_ASKING_MINUTES="${KEEP_ASKING_MINUTES:-300}"
MAX_ATTEMPTS="${MAX_ATTEMPTS:-30}"
POLL_SECONDS="${POLL_SECONDS:-60}"
REPO="${GH_REPO:?set GH_REPO to owner/name}"

# "<status> <attempt> <workflow id> <branch> <created at>"
run_state() { gh api "repos/$REPO/actions/runs/$RUN" -q '[.status, .run_attempt, .workflow_id, .head_branch, .created_at] | @tsv'; }

# SECONDS is bash's own count since the script started. Past the time there's
# nothing left to ask for, so it doesn't wait for a job still going either:
# that would run into the workflow's own time limit.
while :; do
  if [ "$SECONDS" -ge $((KEEP_ASKING_MINUTES * 60)) ]; then
    echo "Asked for $KEEP_ASKING_MINUTES minutes: no more tries. Any job still going finishes by itself."
    exit 0
  fi
  # One failed look (GitHub's API blinks) is no reason to give up.
  if ! state="$(run_state)"; then sleep "$POLL_SECONDS"; continue; fi
  IFS=$'\t' read -r status attempt workflow branch created <<<"$state"
  if [ "$status" != completed ]; then sleep "$POLL_SECONDS"; continue; fi

  # Jobs of the latest attempt that didn't pass: never started, and the rest.
  read -r unstarted broken <<<"$(gh api "repos/$REPO/actions/runs/$RUN/jobs?per_page=100" -q '
    [.jobs[] | select(.conclusion != "success" and .conclusion != "skipped")]
    | [(map(select(.conclusion == "cancelled" and (.steps | length) == 0)) | length),
       (map(select((.conclusion == "cancelled" and (.steps | length) == 0) | not)) | length)]
    | @tsv')"
  echo "Attempt $attempt: $unstarted never started, $broken ran and didn't pass."
  if [ "$broken" -gt 0 ]; then echo "A real failure: left as it is."; exit 0; fi
  if [ "$unstarted" -eq 0 ]; then echo "Nothing to re-run."; exit 0; fi
  if [ "$attempt" -ge "$MAX_ATTEMPTS" ]; then echo "Still no machine after $attempt attempts: giving up."; exit 0; fi
  newer="$(gh api "repos/$REPO/actions/workflows/$workflow/runs?branch=$branch&per_page=20" -q "[.workflow_runs[] | select(.created_at > \"$created\")] | length")"
  if [ "$newer" -gt 0 ]; then echo "A newer run is there: left to that one."; exit 0; fi
  if [ "$DRY" = --dry-run ]; then echo "Would re-run the $unstarted."; exit 0; fi
  gh api -X POST "repos/$REPO/actions/runs/$RUN/rerun-failed-jobs" >/dev/null
  echo "Asked again for the $unstarted."
  # GitHub takes a moment to show the new attempt.
  sleep "$POLL_SECONDS"
done
