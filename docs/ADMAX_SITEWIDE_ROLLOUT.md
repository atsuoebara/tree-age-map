# Ninja AdMax: site-wide rollout (2026-11-28)

Scope supersedes the Journal-only proposal. One bottom-of-page slot on index and public user-facing Runner's Rings pages, including generated Journal articles, Rings People, maps, rankings and user tools. Exclude administration, review/preview/lab, verification, auth callbacks, embedded processing frames, offline fallback, and the separate cycle site. No additional charge.

## Activation gates (all required)
- Ninja confirms the exact isolated-frame placement and measurement are supported. A div or async script is not isolation; same-origin JavaScript can access browser auth storage.
- A controlled, independently isolated advertising origin must determine the country from trusted server-side request metadata before any Ninja request. EEA, UK, other European countries and unknown/ambiguous regions are blocked. Initial Japan-only allowlist is a conservative candidate, not a final country rollout decision. Browser language, timezone and user geolocation permission are not substitutes.
- No third-party advertising JS on runnersrings.com as part of this change; no credentials or tokens passed to the frame; no parent messaging bridge. Sandbox without allow-same-origin is preferred if provider confirms compatibility. Validate cookies, referrers, click behavior and direct navigation to the frame endpoint.
- Verify no extra costs, actual hosting capabilities, and privacy disclosure before activation. Do not change DNS or hosting without approval.
- One shared bottom slot per top-level document, outside bilingual article bodies; never on embedded documents. Mobile 320x50, no overlay, sufficient separation from controls, no overflow, no blocked navigation on failure. Rollback centrally disables loading.
- Existing Google ads.txt row and 685 supplied Ninja records retained; existing AdSense configuration unchanged by this PR. Existing AdSense security exposure is a separate issue, not proof that new scripts are safe.

## Implementation status
Preparation only. No advertising endpoint, provider script, live region lookup, or page injection is enabled. Confirm provider compatibility and hosting before activation.

## Update 2026-12-03: direct placement supersedes the frame-only gate

The activation gates above were written for the isolated-frame design. They are superseded as follows by the owner's decision of 2026-12-03:

- An ads.txt account mismatch (the Ninja DIRECT id of a different account) was found and fixed (PR #374). After the fix, the issued AUTO01 switch tag rendered a real advertisement for the first time when placed directly on a gated verification page (2026-12-03 19:13 JST), while the production frame route still rendered nothing minutes later on the same device and slot. The frame route is therefore treated as not production-viable; the provider also supports only direct placement.
- The owner approved moving to safety-conditioned direct placement (design "B") under audit conditions C1-C8 / M1-M9: a common loader with exclusive OFF/IFRAME/DIRECT modes; DIRECT loads only while the environment holds no sensitive data (allowlisted storage keys, cookies, caches and IndexedDB contents; fail closed; checked before/after injection and watched while the page stays open); DIRECT is bounded by a loader date window; the English pages and the in-page data-creation tool page (gps-art) are out of scope; a versioned loader URL makes the central OFF switch effective without cache delay.
- DIRECT does not provide frame-equivalent isolation. Its protection is scope limitation, and the residual risk (provider code runs on the main origin for visitors whose environment passes the gate) is accepted explicitly by the owner, with a privacy disclosure published together with activation.
- Japan-only cannot be enforced client-side in DIRECT mode; delivery relies on the provider's own targeting. This replaces the server-side region gate above for DIRECT only.
- Rollout is staged: the common loader ships in OFF mode first (no visible change), then a separate activation change sets the DIRECT window and mode after independent audit and the owner's approval, followed by a real-device check.
