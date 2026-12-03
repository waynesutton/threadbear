---
id: netFailover
name: Switch login when an API stays down
title: Switch login when an API stays down: a pool thread moves to another provider after two minutes without its own
added: 2026-12-03
on: false
reminder: 623aa623
---

## What it does

When a thread's turn fails because its API can't be reached (Cursor's servers stop answering, say) the thread already waits and carries on by itself once that API is back. With this on, a thread in a pool whose own API is still out of reach two minutes later moves to a login of another provider in the same pool whose API does answer (Claude, Codex, Cursor and so on), with a handoff note, and carries on there. Logins of the same provider aren't tried, as they share the API that's down. A thread pinned to one login, or on a model you picked yourself, only waits, as it does for a usage limit. If your own internet is down, no API answers and nothing moves.

## Lives in

`runner/src/runner/network.ts` (`netFailoverLogins`, `netFailover`, and the extra probes in `probeNetwork`), `CARRY_ON_NET_MOVED` and `NET_SWITCH_AFTER_MS` in `runner/src/runner/carry-on.ts`, the tests in `runner/test/unit/runner-pools.test.ts` (netFailover)

## Taking it out

Delete `netFailoverLogins`, `netFailover` and the `switching` lines in `probeNetwork` (`runner/src/runner/network.ts`), `CARRY_ON_NET_MOVED` and `NET_SWITCH_AFTER_MS` (`runner/src/runner/carry-on.ts`, their export in `runner/src/runner.ts`), the two netFailover tests, and this file. Run `npm run experiment-docs` in `runner/`.
