# FocusFlow Implementation Plan
> **For agentic workers:** Use superpowers:executing-plans to implement this plan task-by-task.
**Goal:** Implement the FocusFlow manual with a reproducible local workflow and an actual 30-second recording.
**Architecture:** React client and Express API with Mongoose persistence. Real external adapters remain explicitly unavailable until configured.
**Tech Stack:** React 19, Vite, Express 4, MongoDB, Python, FFmpeg, Chromium.
**Spec:** docs/superpowers/specs/2026-12-10-focusflow-design.md
## Global Constraints
- No fictional AI/provider success; extractive mode must be labeled.
- Three roles; student needs active enrollment and published course at every API boundary.
- 50 characters/question, 5 accepted questions/day, 80% completion; 10 videos/batch, 500 MB/file.
- Work in this task's existing isolated checkout, without another worktree.
## Review Focus
- Direct object access after enrollment revocation.
- Concurrent questions and retries must not double charge.
- Unconfigured providers never succeed silently.
- Media authorization must include Range requests.
- Restart and refresh must preserve real data.
## Files and interfaces
backend/src/{app,models,auth,courses,learning,providers,server,seed}.js own HTTP, persistence, identity, course policy, learning and integration respectively. createApp() exposes Express; /api/v1 returns JSON. frontend/focus-flow/src/{App,api,style} owns browser UI. scripts/dev.mjs starts local Mongo and API. scripts/demo.mjs records browser flow.
### Task 1: Identity and persistence
- [ ] Write HTTP test for registration, token restoration, role mismatch, disabled user and lockout in backend/test/api.test.js; run npm test and observe failure.
- [ ] Implement createApp(), User model, JWT middleware, register/login/me/profile routes; test unchanged, expect success.
- [ ] Commit implementation and ledger evidence.
### Task 2: Course authorization
- [ ] Add HTTP tests: teacher creates draft, assigns student, publishes, student reads, revocation denies; run and observe failure.
- [ ] Implement Course/Enrollment and course policy, CRUD and enrollment routes, CSV import with individual results; run npm test, expect pass.
- [ ] Commit.
### Task 3: Video and evidence-based learning
- [ ] Add HTTP tests for course-scoped segments, unrelated question refusal, 50-char cap, quota and request-id replay; observe failure.
- [ ] Implement Videos, Segments, Messages and usage, extractive search, citations, progress and authorized Range media. Add provider contracts and processing transitions. Run npm test.
- [ ] Commit.
### Task 4: Browser workflows
- [ ] Write Playwright flow scripts/browser.mjs for login, dashboard, course, question and citation seek; observe missing UI failure.
- [ ] Build React role navigation, course player/chat, teacher course/enrollment/upload, administrator user/services, notifications/profile/report pages.
- [ ] Run npm run build and browser flow; inspect screenshot and mobile width; commit.
### Task 5: Extensions and integrations
- [ ] Add tests for notifications, feedback, user disable and provider-unavailable errors; observe failure.
- [ ] Implement notification/read, announcement, feedback processing and provider capability boundaries. Add LINE signatures/bindings and Gemini/SMTP adapters; short scripts and review transitions follow source-evidence rules.
- [ ] Run npm test and record exact outstanding external acceptance in docs/acceptance.md; commit.
### Task 6: Delivery
- [ ] Run fresh isolated database HTTP suite, frontend build, browser flow and restart persistence check.
- [ ] Record actual 30-second MP4 and verify duration/playback; save README, .env.example, setup and recording commands.
- [ ] Fresh independent final review, reproduce and fix important findings with failing tests, rerun affected checks.
- [ ] Save tested environment installation/start instructions, commit, report exact limitations without calling incomplete requirements complete.

## Execution status (2026-12-10)

Local core implementation is reviewable; Node48/48, Python3/3, build, three-role browser/mobile/session checks and real-server lost-response retry checks passed. The MP4 is exactly30seconds and checked at22s/28s. Tasks1–4 have working local deliverables; Task5 remains partial against the entire manual (see docs/acceptance.md); Task6 recording and reusable config are saved, while full independent final review, remote integration and public deployment remain uncompleted. Independent review was used for core changes; agent usage limits interrupted the later review, so final integration was self-checked with regression tests. Do not treat these checkboxes or test counts as full FR01–23 acceptance.

Rulings: user chose local reproducibility with external services later; existing isolated checkout retained; Mongoose9 adopted for patched driver; self-authored media/manual transcript and labeled extractive retrieval used; source retained in an independent branch, without merging/pushing until integration is chosen. Costs/remaining requirements are explicitly listed in acceptance.md.
