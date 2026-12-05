---
id: primeProvider
name: Prime Sandboxes cloud runner
title: Prime Sandboxes as an experimental second virtual runner provider beside Fly
added: 2026-12-05
on: false
reminder: 00000000
---

## What it does

Adds Prime Intellect Sandboxes (`provider: 'prime'`) beside Fly (`provider: 'fly'`) in Settings > Runners > Cloud runners. Fly remains the default and is unchanged. Prime supports pause and resume at any memory size (1 GB to 64 GB), explicit disk sizing, default outbound egress allowlists, native idempotency keys, and multi-account API keys. Users paste a `sandbox`-scoped Prime API key in Settings, test the connection before saving, and can run Fly and Prime cloud runners side by side.

## Lives in

`convex/boxProviders/prime.ts`, `convex/boxProviders/types.ts`, `convex/boxService.ts`, `convex/boxes.ts`, `convex/boxImage.ts`, `convex/schema.ts`, `runner/src/prime-cost.ts`, `runner/src/cloud-setup.ts`, `runner/src/main.ts`, `runner/src/cli.ts`, `runner/box/spike/prime-e2e.ts`, `desktop/core/src/cloud_runners.rs`, `desktop/gpui/src/settings_window/cloud.rs`, and the optional `prime-image` job in `.github/workflows/box-image.yml`.

## Taking it out

Delete `convex/boxProviders/prime.ts`, `runner/src/prime-cost.ts`, `runner/box/spike/prime-e2e.ts`, `runner/src/experiments/primeProvider.md`, and the `prime` branches in `convex/boxService.ts`, `convex/boxes.ts`, `convex/boxImage.ts`, `runner/src/cloud-setup.ts`, `desktop/core/src/cloud_runners.rs`, `desktop/gpui/src/settings_window/cloud.rs`, and `.github/workflows/box-image.yml`. Fly cloud runners continue working untouched.
