# Teaching flywheel implementation plan

> Agentic workers: execute with task-specific TDD and independent review; interfaces are in the spec.

**Goal:** Complete teacher-demo learning flywheel and student evidence/LINE entry using free hosting.
**Architecture:** Separate flywheel backend, browser renderer, teacher studio and evidence/LINE presentation; preserve existing routes/roles.
**Tech Stack:** Existing React/Express/MongoDB, Canvas MediaRecorder, qrcode SVG.
**Spec:** docs/superpowers/specs/2026-12-13-teaching-flywheel-design.md

## Global Constraints

No private credentials or production mutations during development; no paid resources; no fake external success. Existing role/course authorization and current data preserved. Valid media persists in MongoDB, not ephemeral Render disk. Silent original-text review videos, not downloaded lecture footage.

## Review Focus

- Foreign teacher or revoked student accessing analytics/media must fail.
- Duplicate citations and teacher tests must not inflate student heat counts.
- Stale generation/review/upload must not overwrite newer script versions.
- Published media rejection must remove student access immediately and notify once.
- Real browser recording, cancel/error/retry and missing LINE config must stay explicit.

## Task 1: Backend flywheel
Files: backend/src/flywheel.js, extension-models.js, extensions.js, app.js, courses.js cleanup; backend/test/flywheel.test.js.
- [x] RED API assertions for analytics, real evidence, history/conflict and private generated media lifecycle.
- [x] GREEN implement bounded models/routes; preserve external-link compatibility.
- [x] Focused and full backend suite; self-review and report.

## Task 2: Browser original-text renderer
Files: frontend/focus-flow/src/review-video.js; backend/test/review-video.test.js; real browser verification in final E2E.
- [x] RED storyboard/source validation and cancellation contract.
- [x] GREEN Canvas/MediaRecorder genuine 30s WebM/MP4 output, progress, cleanup and capability errors.
- [x] Focused test and final real browser record.

## Task 3: Evidence cards and LINE entry
Files: CitationCard.jsx, CourseLearning.jsx, AccountPanels.jsx (LINE only), line-links.js and focused tests; main integrates helper into LINE routes after backend task.
- [x] RED safe highlight/deep-link/QR URL behavior.
- [x] GREEN original source cards, scoped seek links, official QR config and rendering.
- [x] Build, focused checks, real browser source-card/deep-link verification.

## Task 4: Teacher studio and full integration
Files: LearningStudio.jsx, Shorts.jsx, main.jsx, ui.css, scripts/flywheel-e2e.mjs and user/deployment docs.
- [x] RED real E2E teacher/student lifecycle using actual MongoDB and video recording.
- [x] GREEN heatmap and candidates, script version actions, render/upload/review/publish/reject, authenticated student video playback.
- [x] Full suite/build/E2E, independent whole-branch review, fix findings with RED→GREEN.
- [ ] Update evidence/docs, commit/push/merge under existing authorization; live deploy/official integration only through available authorized channels.

## Handoff checkpoint

User requested handoff before final restarted-server browser/container smoke and integration. Full126 tests, build and image build pass; independent review findings fixed. Resume from docs/HANDOFF.md; remaining unchecked integration gates are deliberate.

## Resumed for authorized merge

2026-12-13: final restarted-server real browser lifecycle passed, full126 tests passed, and production-container smoke passed. Evidence updated. User explicitly requested PR19 merge; production Render manual deploy and official external-service validation remain separate.
