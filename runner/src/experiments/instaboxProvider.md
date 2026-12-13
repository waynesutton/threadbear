---
id: instaboxProvider
name: InstaBox cloud runner
title: InstaBox as an experimental cloud runner provider beside Fly and Prime
added: 2026-12-05
on: false
reminder: 00000000
---

## What it does

Adds InstaBox (`provider: 'instabox'`, https://instabox.sh) beside Fly and Prime in Settings > Runners > Cloud runners. Fly stays the default and is unchanged. An InstaBox box is a machine made from a snapshot of the box image, with InstaBox's own idle pause turned off so only Threadbear's sleep pauses it. A pause keeps memory at every size, and the smallest size is 2 vCPU / 4 GiB at $0.017 an hour. It needs InstaBox's Pro plan or higher: the free plan can't turn idle pause off. Built and tested against a fake InstaBox API on 5 Dec 2026, and checked against InstaBox's API reference on 13 Dec 2026 (docs/virtual-runners.md, "What the 13 Dec check changed"). Not yet run against a real account. An imported snapshot runs at 4 vCPU / 8 GiB, $0.034 an hour.

## Lives in

`convex/boxProviders/instabox.ts`, `convex/boxProviders/types.ts`, `convex/boxService.ts`, `convex/boxes.ts`, `convex/boxImage.ts`, `runner/src/instabox-cost.ts`, `runner/src/cloud-setup.ts`, `runner/src/main.ts`, `runner/src/cli.ts`, `runner/box/entrypoint.sh`, `runner/box/spike/instabox-e2e.ts`, `desktop/core/src/cloud_runners.rs`, `desktop/gpui/src/settings_window/cloud.rs` and, for looking at the UI with no account, `instaboxCloud` in `mock-runner/server.mjs`.

## Taking it out

Delete `convex/boxProviders/instabox.ts`, `runner/src/instabox-cost.ts`, `runner/box/spike/instabox-e2e.ts`, `runner/src/experiments/instaboxProvider.md`, and the `instabox` branches in `convex/boxProviders/types.ts`, `convex/boxService.ts`, `convex/boxes.ts`, `convex/boxImage.ts`, `runner/src/cloud-setup.ts`, `runner/src/main.ts`, `runner/src/cli.ts`, `desktop/core/src/cloud_runners.rs` and `desktop/gpui/src/settings_window/cloud.rs`. The part of `runner/box/entrypoint.sh` that reads `/run/instabox/env/env` can stay: it does nothing on another provider. Fly and Prime cloud runners carry on untouched.
