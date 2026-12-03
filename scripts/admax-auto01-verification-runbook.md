# AUTO01 verification page — isolated candidate only (2026-12-03)

## Context
The production PC/SP AUTO01 implementation is **already deployed** via PR #368 and remains unchanged. Its tag runs in a separate-origin sandboxed iframe. PC01 routing and passback were observed, but actual display/counting was not established. Ninja support reported it could not find the SP02 issued tag in the main site markup and recommended direct installation on a page under the registered domain.

## Candidate
New root page `admax-verify-auto01.html` contains a **non-executing** copy of the official asynchronous AUTO01 switch tag in a `<template>`. There are no active third-party tags, requests, data accesses or user interactions. No existing page, loader, Worker, route, configuration or test asset is changed. Noindex is best effort, not access control.

The tag structure was copied from audited `scripts/admax-worker-trial.mjs` (class `admax-switch`, switch ID `23c2aba925e8a3fe755be202461e9b2a`, `type:"switch"`, asynchronous t.js). Verify *against the exact issue from Ninja's administration console* again before ever enabling. A tag inside `<template>` is **not installed** for provider verification and **cannot** satisfy their installation check.

## Independent audit blockers before any activation
1. Confirm with Ninja whether a dedicated verification page at `https://runnersrings.com/admax-verify-auto01.html` is an acceptable installation location and whether AUTO01 (not SP02) is the expected detectable tag. Confirm whether their crawler needs a publicly accessible, continuously active tag or a temporary test would suffice. Do not claim sitewide verification is automatic.
2. If direct execution is required, document why the origin-wide privilege of third-party scripts is acceptable. The empty test page does **not** isolate same-origin `localStorage`, cookies or service workers. Visitors who have used Runner's Rings may carry authenticated data even when this page has no login UI. A published page plus a client flag/secret/robots.txt cannot enforce that only the owner executes it. Obtain a new explicit owner approval, a narrow deployment period, and independent security review before any actual execution.
3. Evaluate a way to keep the page on the registered domain while preventing unapproved visitors from executing a main-origin third-party script. If unavailable with current GitHub Pages architecture, do not activate it as a publicly accessible page. A fresh browser profile protects only the owner's own test visit, not other visitors.
4. Confirm Japan-only geographic restriction, expiry, no user info, no unintended cross-origin persistence, and normal click/impression measurement before exposing any script. The current production Worker gate **does not protect** this static direct page.
5. Define observable acceptance criteria: iPhone Safari and PC device support, actual creative shown, distinct provider counted impressions, and eventual verified revenue without self-click. PC-only testing of SP02 is invalid.
6. Preserve all previous experiment assets. Keep production AUTO01 iframe enabled and configuration unchanged unless separately reviewed and approved; do not alter Cloudflare variables.

## Review status
**Candidate for architecture discussion only. Not approved for deployment as active advertising.** Merging this PR would add a dormant static verification page but would not cause any ad to run or satisfy Ninja's crawler. Recommended to keep the PR as Draft until independent audit identifies a viable safe activation path.
