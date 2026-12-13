# Teaching flywheel whole-branch review

Base: `0276b170d17a489c6d01a24d43e33481a38bcab4`. Independent read-only reviewer inspected all source changes against the 2026-12-13 spec and plan, including previously untracked source files. No Critical findings. Initial verdict: fixes required.

## Findings and resolution

1. **Important:** Script version validation before asynchronous media/provider checks permitted a stale script derivative to publish while its script was restored. Reviewer reproduced with isolated MongoDB/API. Backend fix and targeted regression required before merge.
2. **Important:** Duplicate generated-media uploads returned metadata before the first media write was durable; a subsequent failure could delete a supposedly successful result. Reviewer reproduced with an injected delayed blob-store failure. Backend fix and targeted regression required before merge.
3. **Important:** Forty history snapshots duplicated unbounded evidence. Legal 100 × 20,000 CJK-character evidence exceeded MongoDB's 16 MiB document limit at the first review update. Whole-evidence and total-document budgets required before provider calls and mutations.
4. **Important:** A 300-character script topic exceeded the 200-character media title limit after a full recording. Fixed with a bounded, surrogate-safe title; targeted test observed RED then GREEN (10 renderer tests pass).
5. Coordinator UI checks: failed initial workspace reads must stop showing loading and allow retry; historical version details must show that version's evidence. Fixed; failure/retry real-browser regression observed RED then GREEN. Heat colors use readable dark text and actual distinct backgrounds.
6. **Minor:** Full media blobs eagerly loaded for every wall card. Changed student wall to explicit loading per clip, reducing simultaneous browser memory use.
7. **Minor:** A notification failure following a committed rejection could leave the author unnotified; backend resolution recorded below or retained as a known limitation.

## Review boundaries

External LINE/YouTube account behavior and deployment were not judged without credentials. Container upload validation checks headers and size, not full decoding or measured duration; actual generated video playback was separately verified. Concurrent documentation changes were excluded from the code review. These limitations are explicit in the user/deployment guide.

## Verification

Initial full suite: 119 passed; production build passed; actual local MongoDB/API/Chromium lifecycle passed, including 30-second recording, publication, student playback, 390px layout and rejection revocation. Final regression and container results are appended before merge. No production data, external messages or paid service calls were used for these checks.

## Review fixes verified at handoff

Backend Important findings 1–3 fixed: serialized per-script operations with persisted ownership/fencing; durable bytes before visible Short creation; 96 KiB BSON evidence / 192 KiB snapshots / 12 MiB reserved document budget before provider calls. Deterministic regressions include replacement-owner fencing and forty complete snapshots. Minor notification issue fixed with a stable-ID rejection outbox and idempotent retry. Backend focused15/15 and coordinator full126/126 passed. Long-title regression10/10 renderer tests passed.

Production build and dependency audit (0 vulnerabilities) passed; Docker image `focusflow:flywheel-final` built successfully. User requested handoff before final restarted-server browser lifecycle and container smoke; these remain explicit next steps in HANDOFF.md. No merge or Render deploy performed. The earlier full-browser evidence remains a pre-final-fixes checkpoint.

## Final integration verification

2026-12-13: coordinator resumed on user merge instruction and independently reran full126/126 tests, final real Mongo/API/Chromium lifecycle (including explicit wall loading and synchronized rejection assertion), and production container smoke. All passed. Final evidence files supersede the pre-final-fixes checkpoint. Official LINE/YouTube validation and Render deployment remain outside this local evidence.
