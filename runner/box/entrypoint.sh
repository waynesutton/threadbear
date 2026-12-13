#!/bin/sh
# The box image's entrypoint (runner/box/Dockerfile): the runner in box mode
# for one thread of a virtual runner (docs/virtual-runners.md; docs/protocol/boxes.md,
# "Box mode"). The backend's service starts the machine with only
# THREADBEAR_SYNC_URL, THREADBEAR_BOX_BOOT and THREADBEAR_MACHINE_ID_ENV set,
# and no command, so this is what runs.
#
# Without a boot token the runner would start as an ordinary runner, which
# a box must never be, so it says why and stops at once (64, EX_USAGE).
# There's no restart loop on Fly: the runner exiting stops the machine, as the
# Fly adapter's `restart: no` intends (a crashed runner shows as a stopped
# machine, not a new process passing for the old).
#
# On InstaBox the image is laid over a machine and this runs as a systemd
# unit (instabox-image.service), which gets neither the machine's `env` nor,
# for all its docs say, the image's own ENV. So the Dockerfile's ENV is
# given again here where it's missing, and the three variables the service
# sets are read from the file InstaBox keeps them in
# (https://instabox.sh/docs/machines/environment, "Not for boot services").
# Only those three names are taken, and the file is read, never run.
set -eu

: "${IS_SANDBOX:=1}" "${DISABLE_AUTOUPDATER:=1}" "${THREADBEAR_BOX_WORK:=/work}" "${THREADBEAR_LOG_STDERR:=1}"
export IS_SANDBOX DISABLE_AUTOUPDATER THREADBEAR_BOX_WORK THREADBEAR_LOG_STDERR
case ":$PATH:" in *:/root/.local/bin:*) ;; *) PATH="/root/.local/bin:/usr/local/bin:$PATH"; export PATH ;; esac

INSTABOX_ENV="${THREADBEAR_INSTABOX_ENV_FILE:-/run/instabox/env/env}"
on_instabox=0
if [ -r "$INSTABOX_ENV" ]; then
  on_instabox=1
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line#export }"
    name="${line%%=*}"
    case "$name" in THREADBEAR_BOX_BOOT | THREADBEAR_SYNC_URL | THREADBEAR_MACHINE_ID_ENV) ;; *) continue ;; esac
    # What the machine was started with wins over the file.
    eval "already=\${$name:-}"
    [ -z "$already" ] || continue
    value="${line#*=}"
    case "$value" in
      \"*\") value="${value#\"}"; value="${value%\"}" ;;
      \'*\') value="${value#\'}"; value="${value%\'}" ;;
    esac
    export "$name=$value"
  done <"$INSTABOX_ENV"
fi

if [ -z "${THREADBEAR_BOX_BOOT:-}" ]; then
  echo "threadbear-box: THREADBEAR_BOX_BOOT isn't set, so there's nothing to run. This image is a Threadbear virtual runner's box: the backend's service starts it with a boot token and THREADBEAR_SYNC_URL (docs/virtual-runners.md). It doesn't run on its own." >&2
  # InstaBox restarts a unit that fails: a machine made by hand from the
  # snapshot (or the import's own check) would loop here, so it ends clean.
  [ "$on_instabox" = 1 ] && [ -z "${THREADBEAR_BOX_STRICT:-}" ] && exit 0
  exit 64
fi
if [ -z "${THREADBEAR_SYNC_URL:-}" ]; then
  echo "threadbear-box: THREADBEAR_BOX_BOOT is set but THREADBEAR_SYNC_URL isn't, so the box has no backend to boot from." >&2
  exit 64
fi

DONE="${THREADBEAR_BOX_DONE_FILE:-/run/threadbear-box.done}"
if [ "$on_instabox" = 1 ] && [ -z "${THREADBEAR_BOX_STRICT:-}" ]; then
  # InstaBox restarts this unit when it fails, and its exit doesn't stop the
  # machine (https://instabox.sh/docs/machines/custom-images). A runner that
  # ended would be started again with a boot token that's spent, over and
  # over, so its first end is the last: the mark is in /run, which a fresh
  # boot clears, and the one run that follows such a boot fails its exchange
  # and leaves the mark again. The backend's own checks then find the box.
  if [ -e "$DONE" ]; then
    echo "threadbear-box: this box's runner has already run and ended ($(cat "$DONE" 2>/dev/null || true)). It isn't started twice." >&2
    exit 0
  fi
  cd /opt/threadbear/runner
  code=0
  node src/main.ts || code=$?
  echo "exit $code" >"$DONE" 2>/dev/null || true
  echo "threadbear-box: the runner ended with $code." >&2
  exit 0
fi
cd /opt/threadbear/runner
exec node src/main.ts
