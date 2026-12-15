# Rings Umbrella Sky — implementation proposal

Date: 2026-12-15

## Product decisions

- Name: **Rings Umbrella Sky**
- A separate noindex page; no link from the home page or navigation in this draft.
- Use an approximately 500 m grid everywhere. There is no special blank area or home-area exclusion control.
- A participant chooses a nickname and color. Sharing is OFF until the person explicitly opts in.
- The map is for non-anonymous signed-in Runner's Rings accounts only. Both the page and RPCs reject Supabase anonymous-auth sessions. It shows each enabled participant's nickname, color, and visited grid cells.
- Each participant has at most one dot per cell. Repeating a run does not add a dot or change its opacity.
- No precise route lines, dates, or run counts are returned by the shared-map RPC.
- The illustration selected by Atsuo is Muse's proposal attached in the conversation. It is resized for the page; the caption says it is conceptual art, not a map screenshot.

## What this draft contains

- `rings-umbrella-sky.html`: a login-gated page with opt-in profile controls, map viewport loading, legend, overlapping-cell popups, manual refresh, and immediate stop-sharing control. If sharing is stopped during a refresh, the page lets the in-flight batch finish and then stops issuing refresh calls.
- `umbrella-sky-setup.sql`: a review-only schema/RPC proposal. It has not been applied.
- `rings-umbrella-sky-concept.webp`: the selected illustration in a page-sized WebP copy.
- `privacy.html`, `terms.html`, and `faq.html`: clarify the opt-in shared-grid exception to the existing owner-only route wording.
- No index/navigation change and no production database or route changes.

## Proposed data boundary

The existing `public.runs` table remains owner-only. The proposed refresh RPC reads only rows where `runs.user_id = auth.uid()` and `deleted_at is null`, converts stored [latitude, longitude] samples to deterministic approximately 500 m cells, then stores one row per participant and cell. The proposal adds a partial `(user_id, id)` index for active rows to support batched reads; it does not change the table's RLS policies or route data.

The shared read RPC is executable only by authenticated users and returns only nickname, color, and cell-center coordinates for the requested viewport. It does not return account IDs, run IDs, dates, run counts, distances, or raw route coordinates. The profile stores the consent time privately while sharing is enabled; this field is not returned and is deleted with the profile when sharing stops. Direct table access is revoked. Stopping sharing deletes both shared cells and the share profile in the same transaction. Account deletion cascades.

## Known limitations requiring review before merge or database application

1. **Existing-table index:** the SQL proposal adds a partial B-tree index on `public.runs (user_id, id)` for rows where `deleted_at is null`. Review its one-time build lock and storage impact before applying it.
2. **Initial refresh cost:** enabling or manually refreshing processes at most 10 active runs per database call, stages the new cells, and swaps them in when the final batch completes. The page continues until the server reports completion and shows the number of processed runs; long histories require many sequential calls. An unusually large route could still make a batch fail. RPC time and memory use remain unverified because this SQL has not been run against an isolated database. If a batch fails, a fresh manual refresh starts the staging job over.
3. **Manual freshness:** after importing, editing, restoring, or deleting a run, the participant must press “自分の点を更新”. This avoids adding triggers to existing import/delete paths in the first version, but it is less automatic.
4. **Recorded-sample coverage:** the proposal maps stored GPS samples directly, without drawing route segments between samples. Sparse source data can leave some cells unmarked. Check source sampling before claiming full route coverage.
5. **500 m grid accuracy:** review grid math, boundary behavior, antimeridian handling, and the approximation at different latitudes.
6. **Large viewports:** map reads are viewport-bounded and capped at 20,000 rows; the page asks the user to zoom in when the cap is reached.
7. **Map tile availability:** the draft uses the standard OpenStreetMap raster tiles with visible, clickable attribution to the copyright/licence page and requests only tiles for the current view. The service is donation-funded and best-effort, with no availability guarantee; do not add bulk prefetching.
8. **Independent security audit:** confirm security-definer ownership, function grants, search path, and opt-out behavior in an isolated database. The PR does not apply this SQL to production. The batch RPC flow has not been run against an isolated database.

## Out of scope

No friend requests, home-area exclusion, auto-sharing, changes to `public.runs` RLS, or paid map API. The page is not linked or deployed in this draft. Its RPC-backed controls will fail closed until the reviewed schema is applied.
