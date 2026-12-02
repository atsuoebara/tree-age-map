# SP02 experiment 1 — review only, disabled, not approved for deployment

## Scope
New root admax-exp1.html only; this runbook is under scripts. Existing loader, Worker, DNS, auth and GPS code unchanged. No new slot. SP02 1241685. No clicks, at most one genuine visit.

## Corrections to supplied candidate
The current main scripts/admax-worker-trial.mjs issued snippet uses type "banner", not "action". ID, div class/data attribute/display, queue order, script URL/type/charset/async matched by inspection. Dynamic DOM insertion is not byte-identical direct placement and may behave differently; confirm with provider if needed.
The public static page cannot enforce a private token, server time or JP-only delivery. A hard-coded token is discoverable in source, and removing it from the address bar does not erase server logs. Do not commit a real activation token. The prior supplied token must not be reused. Added origin-only referrer policy to avoid query disclosure to cross-origin requests, but this is not an access boundary. Candidate remains disabled with empty token and unset expiry; no activation URL exists.

## Blocking requirements before any live test
1. Independently review source and tag; do not merge/deploy/enable this draft. Identify whether a free server-side gate on the exact registered origin can deny all unauthorized, non-JP or unknown-location requests before any executable ad content is returned, enforce server expiry, no cache, prevent token disclosure and ensure no alternate static URL bypass. Do not change production routing or DNS as part of this draft.
2. Same-origin direct third-party script can read origin storage and act with ambient credentials even on a page without auth code. Noindex and a client token cannot provide isolation. A new dedicated browser profile with no site session, storage, cookies or credentials is mandatory but not sufficient to protect other users. Verify actual protection for third parties, and assess same-origin persistence (including service workers), shared cookies, API access and cleanup. If these conditions cannot be met, do not activate; consider a separately approved isolated test with provider-confirmed registration, noting confounding differences.
3. Confirm SP02 registration URL visually, no modification; record baseline reports and existing iframe traffic. Arrange separately approved pause of existing SP02 iframe delivery for unambiguous attribution and no double delivery; verify pause independently. Existing trial ends 2026-12-14 12:00 JST; do not extend without approval.
4. Only after resolution and a new audited activation candidate, explicit approval, and deployment verification: choose a bounded server-controlled window <=24h, use a fresh private activation credential delivered out of band, and open once in a clean dedicated profile on a JP connection. No clicks, no synthetic impressions, no repeated reloads. Verify ad delivery and report attribution; wait for reporting delay without additional visits. A logo alone is not proof of paid impressions.

## Decision
Display plus attributable valid recorded impressions is the test success criterion; revenue may require separate reporting verification. Success supports (does not conclusively prove) an iframe/environment-related cause; failure or ambiguous counts do not prove a broken slot, due to inventory, review, consent, environment and reporting differences. If failure/inconclusive, stop experiments 2–4 and consider provider consultation. If success, restore prior configuration, then consider separately audited experiment 2.

## Cleanup
Remove test page, confirm public and alternate paths return 404 and no cached executable version remains, revoke temporary credentials, restore original Worker/loader configuration only if changed by approved later work, discard dedicated browser profile, verify no residual persistence. Audit restoration before next experiment.
