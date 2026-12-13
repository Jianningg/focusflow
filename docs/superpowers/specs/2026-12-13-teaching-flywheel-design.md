# Teacher demo completion design

User directive: 完成他 — implement the gaps in docs/research/2026-12-13-teacher-demo-comparison.md, retaining the approved neutral Master UI, current APIs/roles and free Render/Atlas. User handed implementation choices to the builder; proceed without reopening prior design questions.

## Approach

Implement a teacher learning studio: actual student citations become per-video/per-segment heatmaps and frequent-question candidates. A candidate freezes only authorized existing source segments into a script. Preserve complete text/status/version snapshots; support review, revision/regeneration, restore, copy and discard. Existing manually entered topics continue to work.

Generate a genuine 720×1280, 30-second, silent, captioned original-text review video in the teacher browser via Canvas/MediaRecorder. This avoids paid storage/compute and avoids downloading/copying YouTube footage. The product calls it 原文複習短片, never original-lecture video editing. A valid media file (at most 12 MiB) persists in MongoDB, previews privately, and becomes visible to enrolled students only after explicit teacher approval and publication. Rejection immediately removes student access and creates an author notification. Version checks prevent publishing a stale script derivative. No public object URL or private token in download links.

Alternatives considered: server FFmpeg needs durable background compute/media retrieval on the free host; external rendering/YouTube publishing requires credentials/cost. Browser-generated original review cards are the selected implementation call. Existing external YouTube links remain supported; actual LINE/YouTube OAuth testing remains dependent on user-configured accounts.

## Interfaces

- GET /courses/:id/hotspots (staff owner/admin): {videos:[{id,title,duration,questionCount,segments:[{id,start,end,text,count}]}],candidates:[{questionId,question,count,segmentIds}],totalQuestions}. Deduplicate each segment once per question; count only student messages; mounted sources remain scoped; no email/name disclosure.
- POST /courses/:id/scripts {topic,questionId?,mode?}. questionId selects actual student question sources; reject no valid evidence. mode=extractive creates explicitly labeled source-only script without external cost; default Gemini remains compatible.
- Script adds history snapshots, status discarded. PATCH review and POST revise retain history atomically; POST /scripts/:id/restore {version,restoreVersion}, POST /scripts/:id/discard {version}. Revisions capped at 40, generated text at 20,000 characters; conflicts 409.
- POST /scripts/:id/rendered-shorts multipart {video,version,title,rightsConfirmed,disclosureConfirmed}. Requires current approved script, valid WebM/MP4 header, 12 MiB max. Returns {short}. POST upload is idempotent for same scriptVersion+content hash. Blob stored separately from listings.
- GET /shorts/:id/media with Bearer, byte ranges. Owner/admin can preview; student needs published short + published enrolled course. Existing PATCH /shorts/:id review returns consistent states, permits rejection of published short (immediate removal), creates one rejection notification; external YouTube publishing still verifies actual provider.
- Browser renderReviewVideo({topic,evidence,courseTitle,onProgress,signal}) -> Promise<Blob>; createReviewStoryboard supplies source-backed scenes. Blob is playable, source-labeled, 30 seconds, no synthetic AI claim and no YouTube footage.
- Source cards show actual quoted source text, query-term highlighting and time buttons, with real match/first-source labels rather than invented confidence. Safe text rendering only.
- LINE link helper validates PUBLIC_BASE_URL/RENDER_EXTERNAL_URL; response citations include /?video=ID&t=SECONDS#course/COURSE. CourseLearning consumes only authorized video IDs and clamps time. QR contains official bot message link (if LINE_BOT_ID set) or add-friend URL with explicit manual-code instructions. Missing config remains unavailable, never simulated success.

## Acceptance

Real isolated MongoDB/API tests cover student-only deduped heatmaps, foreign access, evidence integrity, version races/history, private binary range access, publish/reject and revoked enrollment, invalid/oversized upload and no blob leakage. Browser flow covers teacher candidate→source-only script→approve→real video render→upload→preview→publish→student playback→reject and removal. Existing suite/build must stay green. No production seed, password resets, real outbound messages or paid resources. Capture local evidence; do not claim external official-account verification or deployment without proof.
