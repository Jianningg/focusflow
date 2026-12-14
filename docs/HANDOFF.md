# 最新更新：2026-12-14 repo 整理成給老師審核的 v1.0

使用者要求把 repo 看得到的文件改成給老師審核用、不必放上所有資訊，並把目前正式站當成第一版。

- 根目錄 `README.md` 改寫為審核版（功能、展示帳號、架構、本機執行、未納入項目）；舊 README 全文移到 `docs/project-status-2026-12-13.md`（連結已修正）。
- 新增 `CHANGELOG.md`（v1.0.0）與 `docs/README.md` 文件總覽（分「使用與審核／部署與開發／過程紀錄」）。`docs/user-guide.md` 開頭改標 v1.0。
- 使用者要求「移出所有指導手冊」：`Doc/` 的 5 份 PDF（含 115413 組 FocusFlow 手冊、初審文件 v33）全部移出 repo，原檔逐位元比對後備份在專案共用檔案 `repo-archive/Doc/`；Git 歷史仍保有（2026-12-10 commit d34bb6e）。本組只有使用者一人，115413 組手冊封面的四位不是使用者。舊文件中指向 `Doc/` 的連結已失效，屬歷史紀錄。
- 待辦：合併後在 main 打 `v1.0.0` tag 並建立 GitHub Release；30 秒影片有公開網址後補進 README；README 已列開發者 Jianningg（本組僅一人）。使用者要公開 repo；是否先清掉 Git 歷史中的手冊 PDF 待使用者選。

# 最新更新：2026-12-14 期末 Google 表單四項連結（12/17 前繳交）

老師要求各組 12/17 報告前填 Google 表單（需 Google 登入，由使用者本人填，Claude 不代填）。四項狀態：

1. 組員個人 GitHub：已知 <https://github.com/Jianningg>；其他組員網址待使用者提供。
2. 專案 Repository：<https://github.com/Jianningg/focusflow>，**目前是私人儲存庫，老師打不開**。待使用者決定：改公開，或把老師／助教加為協作者。2026-12-14 粗查 Git 歷史未見金鑰或資料庫連線字串（只有 `.env.example`）。
3. 系統展示：<https://focusflow-uil8.onrender.com/>。2026-12-14 14:21（台北）實測 `/health` 正常（database connected、production）。Render Free 閒置會休眠，冷啟動約 1 分鐘：報告前 5 分鐘先開一次喚醒。
4. 30 秒影片：最新版是專案共用檔案 `demo-video/focusflow-demo-v2-voice.mp4`（33.7 秒、直式、Gemini 旁白、只含正式站已上線功能），尚無公開網址。建議使用者上傳 YouTube 設「不公開」後貼連結；28 秒版 `focusflow-promo-vertical-28s.mp4` 含尚未上線的 LINE 畫面，不建議用。

# 最新更新：2026-12-14 新示範影片（Gemini 配音＋音效）與展示網頁

- 使用者要求（2026-12-14 00:34 台北）：做新的示範影片，加入配音、音效，並更新展示網頁「FocusFlow 展示」（https://claude.ai/artifact/KySwoXCbwRTrqm85zgbmYW）。配音選 Gemini 語音（gemini-3.8-flash-tts，Kore，和 App 旁白同款）。
- 已完成：腳本 10 句（scripts/promo-v2/lines.json）；配音由 scripts/promo-v2/voice.mjs 產生，檔案在專案檔案 demo-video/v2-voice/；合成用 scripts/promo-v2/compose2.py（在 .local/promo 執行，先跑 scripts/promo-vertical/run.sh 取得畫面、brand.mjs 產生標誌）。成品：專案檔案 demo-video/focusflow-demo-v2-voice.mp4（1080×1920，約 34 秒，旁白＋點擊／轉場音效）。使用者要求不要介紹還沒上線的功能，所以拿掉 LINE 那一幕與結尾的「LINE 也能問」標籤；配音沿用同一次 Gemini 錄音去掉該句（demo-video/v2-voice-no-line/，原 10 句版在 v2-voice/）。
- 雲端環境的 Gemini 金鑰：Network secret 會放在 Authorization 標頭，Gemini 回 403；要用環境變數 GEMINI_API_KEY（使用者已加），且只有新的工作階段讀得到。
- 展示網頁已更新（2026-12-14）：影片區只留這支介紹影片（intro-34s.mp4、poster-intro.jpg）；舊的 30 秒與 96 秒影片依使用者要求從頁面拿掉（檔案仍留在 artifact 裡）；不寫未上線功能（LINE）；功能區加「AI 教學影片」；頁尾日期 2026-12-14。帳號密碼欄未動，管理員帳密不上頁面。
- 待使用者處理：看過新影片與展示網頁後確認；合併收錄 scripts/promo-v2 的 PR。

---

# 最新更新：2026-12-14 凌晨 正式站驗收

使用者回報正式站驗收完成（PR #21～#26 已合併、Manual Deploy）：AI 教學影片的 Gemini 旁白、講課片段樣式（含 YouTube 分享分頁錄影）、建立 AI 教學影片腳本（先前出現「Gemini 服務不可用」，PR #26 後改為顯示具體原因）。同期另加：腳本與短片可用「×」收起（不刪資料，可放回）、已退回短片自動收合、短片卡片可收合、影片內品牌標誌改用網站的 Sparkles 標誌、建立腳本時顯示進度。

仍未完成（細節見下方較舊紀錄）：LINE 官方帳號端到端、短影音上傳 YouTube／退回改私人／通知、正式站 YouTube 觀看進度與 80% 完成、SMTP 真實寄信與管理後台事件、教師學習盲點與學生自測；正式站尚未重測 PR #12（廣泛問題「格式不符」）、部署後資料保留、Atlas 備份還原、壓力測試。建議 Render Auto-Deploy 設為「After CI Checks Pass」，使用者是否已切換未確認。

---

# 最新更新：2026-12-13 夜 AI 教學影片（針對學生問的那一題）＋ AI 旁白

使用者要求「針對學生問的那一題，利用生成式 AI 製作一部教學影片」，並在選項中選了「迷你課＋動畫＋字幕，再加 AI 旁白」。

- 腳本方式新增 `lesson`（教師端「使用此問題」後預設選它）：`backend/src/lesson.js` 讓 Gemini 依凍結的老師原文寫結構化迷你課（開場、3–4 步驟含圖解類型 term／flow／compare／bullets、例子、重點整理、三選一小測驗），`sanitizeLesson` 刪掉沒有出處的步驟、修正壞掉的圖解、丟掉答案不合法的測驗；Script 多存 `lesson` 欄位（含版本紀錄）。
- 動畫：`review-video.js` 的 `lessonStoryboard`／`drawLessonFrame`（深色老師風格，每步標出處時間）。長度不再固定 30 秒，預覽時間軸用 `board.duration`。
- AI 旁白：`POST /api/v1/scripts/:id/narration`（只限已核准的 lesson 腳本目前版本）由 `backend/src/narration.js` 呼叫 Gemini TTS（預設 `gemini-3.8-flash-tts`、聲音 `Kore`，可用 `GEMINI_TTS_MODEL`／`GEMINI_TTS_VOICE` 覆寫），**整支影片只呼叫一次**，回傳 WAV，同一版本在記憶體快取。瀏覽器 `splitNarration` 依文字長度推估再對齊最長停頓，把語音切到每一幕；每幕長度依語音拉長，字幕依字數同步，小測驗在念到「答案是」時揭曉。旁白以 WebAudio 混入 MediaRecorder（VP9＋Opus）。旁白台詞前後端各有一份（`narrationLines`／`lessonNarration`），測試確認兩者一致。
- 費用：Google 官方價目表（aistudio.google.com/docs/pricing，2026-12-13 查）列 `gemini-3.8-flash-tts` 有 Free Tier；免費層每日次數上限官方頁沒寫數字，要在 AI Studio 的 rate-limit 頁看。額度用完回 429，畫面提示可先不加旁白。
- 樣片：`scripts/lesson-video/run.sh` 在本機示範環境錄一支（mock Gemini；語音是 espeak-ng 替身，只用來檢查同步，**音質不代表 Gemini**）。成片在專案共用檔案 `teacher-style/AI教學影片-樣片.mp4`。真正 Gemini 語音要部署後在正式站按「加入 AI 旁白」才聽得到。
- `scripts/promo-vertical/capture.mjs` 改為明確選「原文編排」，維持宣傳片原本的講課片段畫面。

---

# 最新更新：2026-12-13 晚 仿老師示範的「講課片段」短片

使用者提供老師的示範影片（<https://kennethwylee.github.io/#focusflow>，28 秒直式 1080×1920，MP4 在 `assets/media/focusflow-promo-vertical.mp4`），說上一輪「做不出想要的效果」。逐格比對後最大差異：老師的一鍵短片有**講課畫面**＋「1/4」分段＋片段名稱與時間＋字幕框，上一輪是白底文字卡且明寫「沒有講課影片畫面剪輯」。使用者選擇「兩個都做」：先改 App 內短片，再錄一支仿老師節奏的 28 秒直式宣傳片。

- 新預設樣式 `lecture`（`review-video.js` 的 `lectureStoryboard`／`drawLectureFrame`），舊 `kinetic`、`classic` 保留。講課畫面由 `frontend/focus-flow/src/lecture-footage.js` 提供：本機媒體用 `<video>`；YouTube 用 `getDisplayMedia`（preferCurrentTab）擷取本分頁，`CropTarget`＋`cropTo` 裁切到嵌入框（不支援時以 getBoundingClientRect 手動裁切），以 YouTube iframe postMessage（`seekTo`／`playVideo`／`loadVideoById`／`listening`）控制播放。`/courses/:id/hotspots` 的 videos 多回傳 `youtubeId` 與 `hasMedia`（不回傳伺服器路徑）。
- 驗證：完整 `npm test` 通過；`scripts/lecture-short-e2e.mjs`（需本機 API＋Mongo＋xvfb）在 Chromium 實錄兩支短片，證據 `artifacts/lecture-short-evidence.json`。YouTube 是用本機替身嵌入模擬，**真正 YouTube 的 postMessage 控制與分享分頁流程需部署後在正式站用教師帳號實測**。
- 使用者進一步要求「針對問的那個主題做短片」，選了「用 AI 回答當主線的解題短片」：`flywheel.js` 的 `answerPoints` 把學生 Gemini 回答中引用各片段的句子存成 `evidence[].point`，lecture 樣式以它當每段大標題、上方固定顯示問題。
- 28 秒直式宣傳片（1080×1920、30fps、點擊音效、無旁白）：`scripts/promo-vertical/run.sh` 在本機示範環境（docker Mongo、mock Gemini、假 LINE 設定、自製投影片講課影片）擷取 App 畫面，`compose.py` 合成老師風格（深色格線底、白字＋金色重點標題、App 畫面卡片、游標點擊、結尾 Logo／功能標籤／掃碼試用＋網站 QR）。成片放在專案共用檔案 `demo-video/focusflow-promo-vertical-28s.mp4`，不進 Git。畫面標示「示範環境・模擬資料」。
- App 變更需 Render Manual Deploy 才會上線。

---

# 最新更新：2026-12-13 勾選框與免費動態短片

本節優先於以下歷史紀錄。使用者回報短片權利確認框勾選後不可見，並選擇免費「動態重點字卡＋圖示」風格。

- 根因：`CitationCard.css` 先建立 `components` layer，導致後續 legacy layer 的白底／padding 蓋過 Master checkbox。`main.jsx` 現在先載入 `ui.css` 的層級宣告；checkbox label 改為 `check`。不是權限或後端寫入失敗。
- 實際 React／CSS 視覺回歸：修正前勾勾對比 1.04，修正後 16.54；18px／0 padding。文字點擊、鍵盤 Space、兩項確認才能製作、390px，以及 production build 都通過。證據 `artifacts/checkbox-evidence.json`。
- 新短片預設 kinetic 動態模板，保留 classic。開場提問、原文重點／圖示、閱讀底線、結尾；播放／暫停／時間軸預覽與最終錄製共用繪製函式，免費且不呼叫外部 API。沒有新增 Claude。
- 完整測試128/128，production build、正式建置 checkbox 回歸與真實30秒新模板錄製／學生播放／退回撤權通過。獨立審查無 Critical／Important；一項預覽錯誤恢復 Minor 已以失敗→通過的瀏覽器案例修正，細節見 `docs/superpowers/reviews/2026-12-13-kinetic-checkbox.md`。實際檔案 VP9、720×1280、600 幀、29.998秒；本機檔案 `.local/flywheel-browser-output.webm`（ignored，勿當正式站證據）。
- 完成合併後仍須 Render → focusflow → Manual Deploy → Deploy latest commit，再驗收正式站；未更動正式帳號或教材。其他待接外部服務沿用以下紀錄。

---

# 最新交接：2026-12-13 學習熱點與原文複習短片

2026-12-13 使用者要求合併 PR #19。本節優先於以下歷史交接，較早的 handoff 暫停點已接續完成。

## 合併前最終驗證與後續部署

- 在重啟後的伺服器上，完整 `scripts/flywheel-e2e.mjs` 已通過：實際錄製、按需載入、播放、讀取失敗重試、390px 與退回撤權。最新證據為 `artifacts/flywheel-evidence.json`。
- 本輪再次執行 `npm test`：126/126 通過。正式模式容器的非 root、512 MiB、權限及應用重建後 MongoDB 持久性檢查通過，見 `artifacts/deployment-evidence.json`。
- 完成合併後仍需在 Render → focusflow → Manual Deploy → Deploy latest commit，然後以教師／學生帳號驗收新版；本機證據不等於正式 Render／Atlas 驗收。現有資料不需 seed。
- 不要處理另一個既有 PR #18（展示剪輯腳本），它不屬於本次分支。
- Claude 不串接：使用者已取消並要求免費優先。短片預設原文編排，完全不呼叫 AI API；現有 Gemini 為選用，是否免費依 Google 帳號方案／額度，不宣稱永久免費，本次未新增付費服務或啟用付費呼叫。

## 已確認的結果

- 獨立審查的 4 個 Important 問題已修正：腳本／發布競態、重複上傳提前成功、BSON 歷史大小、長主題上傳標題超限。後端另補了可重送的退回通知 outbox。
- `npm test` **126/126 通過**（協調者獨立重跑，`.local/flywheel-final-tests.log`）；`npm run build` 通過；production `npm audit --omit=dev` 為 0 已知漏洞；`git diff --check` 乾淨。
- 後端針對審查問題測試 **15/15**；來源總量 96 KiB BSON、版本 192 KiB、完整腳本預留 40 版不超過 12 MiB。細節見 [審查紀錄](superpowers/reviews/2026-12-13-teaching-flywheel.md)。
- `.superpowers/sdd/2026-12-13-teaching-flywheel/` 有本機分工與測試紀錄（ignored，不隨 Git 複製）；關鍵結果已寫入此文件。

## 本輪功能

使用者要求補齊老師示範中的特色流程；新實作已完成本機整合，正式 Render 需 Manual Deploy，尚未將本機證據當成正式驗收。

- 教師熱點／常見問題候選、腳本凍結來源／完整版本／還原／審核／放棄。
- 真實 30 秒 720×1280 無旁白原文字幕影片；MongoDB 保存、成品審核／發布、學生播放、退回撤權及一次通知。不是剪輯 YouTube 影像。
- 學生原文來源卡、關鍵字、課程影片時間深連結；LINE 官方綁定 QR，仍需官方帳號設定與真實驗收。
- 本機整合測試 126 項通過、production build、真實 MongoDB／瀏覽器全流程通過；證據 `artifacts/flywheel-evidence.json`。詳細操作與限制見 [teaching-flywheel.md](teaching-flywheel.md)。
- 未進行正式資料或帳號變更，未發送外部訊息。外部 LINE、SMTP、YouTube OAuth 上傳／改私人、YouTube 學習進度、完整事件稽核等仍待後續接通／驗收。

---

# FocusFlow 交接 — 2026-12-12（台北）

## 最新狀態（2026-12-12 下午）

- PR #10、#11 已合併並部署：Render `EXTERNAL_PIPELINE=gemini`、`GEMINI_MODEL=gemini-3.5-flash`（原本設 2.5 導致轉錄 404）、已移除 `ADMIN_PASSWORD`。
- 3 支影片由 Gemini 轉錄完成，3 門影片課**已發布**，說明改為「以 Gemini 自動產生」。學生在 3 門課各問一題都成功，點引用可跳到時間點。證據：`artifacts/live-video-courses-evidence.json`。
- PR #11 修 YouTube 嵌入錯誤 153（helmet 預設 no-referrer）。
- PR #12（maxOutputTokens 改 8192，修廣泛問題 503「格式不符」）、#13、#14 已合併並由使用者 Manual Deploy。#12 的修正**尚未在正式站重測**（例如再問「資料庫系統有哪些優點？」）。PR #15（教師修改段落時間）已合併部署，SQL 影片 5 段已等比例校正到 163 秒內。
- 引用編號與標頭（PR：引用編號對齊）：Gemini 答案中的 [S11] 會依首次出現順序改寫為 [1]、[2]…，引用按鈕前面顯示相同編號；答案提到但 used 沒列的片段也會列為引用，超出範圍的編號會刪掉。助教標頭依模式顯示，Gemini 模式顯示「生成式 AI 回答（Gemini）」。LINE 來源清單也加上編號。修正前已存的舊回答（含 FAQ 快取）文字仍是 [S11]，不會自動改寫。已部署。
- SQL 影片時間偏晚是**資料問題**：程式照存 Gemini 回傳的時間戳（`transcribe-gemini.js` 的 `normalizeTranscript` 只排序、過濾、取 max(duration, 最後一段 end)，不會加時間）。該影片 5 段、最後一段結束 205.5 秒，但實長 163 秒，是 Gemini 估計時間超出影片。程式端拿不到影片真實長度（YouTube Data API 未設定），所以沒有自動校正。**已處理（2026-12-12）**：PR #15 加入 `PATCH /videos/:id/segments` 與教師時鐘按鈕，5 段已等比例縮到 9.9～163 秒，影片時長改 163。
- demo 文件已更新為影片課現況（README、`docs/demo-courses.md`、`docs/demo-video-courses.md`、`docs/live-site.md`、`docs/user-guide.md`、`docs/acceptance.md`）。
- 舊 3 門文字課已封存（未刪除）。
- 展示影片已重製（字幕＋音效，無旁白；使用者聽過合成語音後決定不用）：本機示範環境錄製，教材與 Gemini 回應為模擬資料，`scripts/demo-v3/run.sh` 可重新產生，說明見 `docs/demo-video-script.md`。成片在專案共用檔案 `demo-video/`，不進 Git。
- 雲端 Claude 環境連不到正式站（代理 403），要用使用者桌面 app 的內建瀏覽器；正式站密碼一律由使用者自己輸入。

以下「接續起點」以後是 2026-12-11 的歷史紀錄，部分已過時（例如文字課、Whisper、GitHub Actions 轉錄），以本節為準。

## 接續起點（2026-12-11 深夜更新）

PR #9（影片＋AI 主線：embedding 語意檢索、S 編號引用、FAQ 相似快取、backfill、外部轉錄）**已合併並部署到正式站**；Render 已設 `GEMINI_API_KEY`、`PROCESSING_SECRET`、`EXTERNAL_PIPELINE=github`，GitHub repo 已設 `FOCUSFLOW_URL`、`PROCESSING_SECRET`。`/health` 顯示 Gemini configured_unverified。

**GitHub Actions 轉錄失敗**：YouTube 對 GitHub 機房 IP 回 `Sign in to confirm you're not a bot`。使用者要求**全程線上完成**，不要在自己電腦跑。

**新做法（已寫好、已 commit 到 `claude/admiring-fermat-r5aej7`，尚未開 PR／合併／部署）**：`EXTERNAL_PIPELINE=gemini` 時，網站自己請 Gemini 直接讀 YouTube 網址產生逐字稿（`backend/src/transcribe-gemini.js`，`fileData.fileUri`），不需下載。佇列在 server 內執行；建立影片、重試、啟動與每 60 秒的 `recoverExternalJobs()` 都會處理 queued 影片；重啟時中斷的 processing 影片標為 failed 可重試。`transcriptSource: "gemini-youtube"`。測試 76/76。

**真實 Gemini 實測結果（本 session，金鑰經代理注入）**：
- `gemini-2.5-flash` 對此金鑰已停用（404），預設改為 `gemini-3.5-flash`（ai-provider.js、providers.js、.env.example）。`gemini-3.5-flash-lite` 測試時常 503 high demand。
- `batchEmbedContents` 在 `gemini-embedding-001` 與 `gemini-embedding-2` 都可用，768 維正常。
- YouTube 線上轉錄可行：`m1b_UbUKcng` 約 75 秒產出 18 段、約 2000 字繁中逐字稿，全部向量化。模型回報的 duration 不可靠，程式取 max(duration, 最後一段 end)。時間戳為估計值，少數段落有缺漏。
- 拒答正確（「怎麼煮牛肉麵？」→ 資料不足、無引用）。
- **已修正（PR：Gemini 回答逾時）**：回答生成要 18～36 秒，原本 `ai-provider.js` 逾時 30 秒。現在逾時預設 90 秒，可用 `GEMINI_TIMEOUT_MS` 調整；逾時不再重試（避免使用者等 180 秒），回「Gemini 回答逾時，未扣除提問次數」；網路錯誤與 429／503 仍重試一次。新增選用的 `GEMINI_THINKING_LEVEL`（例如 `low`），有設才送 `thinkingConfig.thinkingLevel`。**thinkingLevel 能否降低延遲尚未實測**：該 session 的雲端環境沒有注入 Gemini 金鑰（API 回 API_KEY_INVALID），所以 Render 先不要設這個變數，等有金鑰的環境實測後再決定。新增 `backend/test/ai-provider.test.js`（5 個測試）與 `.github/workflows/test.yml`（PR 自動跑 `npm test`，因為雲端環境下載不到測試用 MongoDB）。

**正式站資料現況**：用教師帳號建了 3 門**草稿**影片課（學生看不到），已加入展示學生，影片目前 queued：

| 課程 | 課程 ID | 影片 ID | YouTube |
|---|---|---|---|
| 示範｜資料庫系統概觀 | 6b1c26831eea982bdddd5a54 | 6b1c26841eea982bdddd5a55 | m1b_UbUKcng |
| 示範｜資料架構的發展 | 6b1c26851eea982bdddd5a56 | 6b1c26861eea982bdddd5a57 | jSlvVW8X6TE |
| 示範｜SQL 資料庫語言 | 6b1c26871eea982bdddd5a58 | 6b1c26891eea982bdddd5a59 | jh3mm9RMSSI |

舊 3 門文字課仍為已發布，**尚未封存**。使用者明確要求：**不要刪除任何東西**；舊課只封存（可還原），且等新課驗收通過後才做。

下一個 session 依序做：

1. ~~修回答逾時~~：已完成，見上方「已修正」。合併後 Render 不需新增變數（預設 90 秒）；部署仍需 Manual Deploy。
2. 請使用者在 Render 把 `EXTERNAL_PIPELINE` 改為 `gemini` 並 Manual Deploy（autoDeploy off；Claude 無 Render 權限）。部署後啟動時會自動處理 3 支 queued 影片。
3. 用教師帳號確認 3 支影片 completed，學生帳號用 Gemini 模式各問一題，確認語意檢索、引用、點引用跳時間點；結果寫入 `artifacts/` 證據檔。
4. 通過後發布 3 門新課、封存（不刪）舊 3 門文字課，更新 `docs/demo-courses.md`、`docs/demo-video-courses.md`、`docs/acceptance.md`。
5. 重製展示影片（用新影片課錄）：展示教師貼 YouTube → 自動逐字稿 → 學生提問 → Gemini 引用回答 → 點引用跳時間點；**不要生硬的合成配音**（先問使用者改字幕或其他方式）；**節奏放慢、加游標與重點放大**。

帳號：教師／學生密碼在使用者的私密 CSV（`focusflow-accounts.csv`），新 session 需請使用者重新上傳，不要寫進 repo 或印出。不需要管理員帳號。Render 未設 `GITHUB_DISPATCH_TOKEN`；GitHub Actions 轉錄流程保留，但 YouTube 會擋。

教師學習盲點、自測等是先前提出的擴充建議，尚未實作；LINE、短影音流程排在主線之後。

Claude 環境 `focusflow` 已放行：fastdl.mongodb.org（測試）、focusflow-uil8.onrender.com、Hugging Face 模型下載相關主機。本機 Whisper 需 `av<19`（已寫入 requirements）。Gemini 金鑰已設為此環境的 Network secret（`generativelanguage.googleapis.com`、`x-goog-api-key`），程式的 `GEMINI_API_KEY` 給任意假值即可。GitHub Actions 的 API 路徑被代理擋，看不到 run 紀錄，只能看正式站影片狀態。

**正式教師／學生帳號已建立，不要重建、重設密碼或重設配額。** 3 門文字示範課程仍發布中，使用者已決定改為影片課並封存（不刪除）舊課，見上方第 4 步。

使用者是零基礎，偏好繁體中文與具體操作說明。先前已授權實作、合併、免費部署及建立展示帳號／課程；已核准 Master UI 預設灰白風格。不要重複詢問已回答的選項。新的外部服務憑證只透過私密設定提供，費用以免費為主。

## 網站與 Git 狀態

- 一般入口：<https://focusflow-uil8.onrender.com/>
- 管理員入口：<https://focusflow-uil8.onrender.com/admin>
- 健康檢查：<https://focusflow-uil8.onrender.com/health>
- GitHub：<https://github.com/Jianningg/focusflow>，已確認為私人儲存庫，未授權改為公開。
- 雲端工作目錄：`/workspace/focusflow`；主要分支 `main`。
- 本交接的功能／教材基準：`c834ddaf15d28b67b92c988696213eedbe04c8eb`，PR #7 已合併；之後發布本文件屬純文件變更。實際 HEAD 以 `git log -1` 為準。
- 正式站 JS／CSS 已確認與灰白版 `58302ad` 建置相符。後續 PR #5～#7 只改文件／教材原稿／證據，課程資料直接經 API 建立，不需要因這些提交再部署應用。
- Render `autoDeployTrigger: off`。未來有應用程式變更時需 **Manual Deploy → Deploy latest commit**；不能將合併 GitHub 說成網站已更新。
- 本文件依使用者要求納入 Git；只記錄私密檔案的位置，不包含密碼或 Token。先前本機版本保存在忽略的 `.local/handoffs/`，舊備份可能含過時資訊，以本檔及實際狀態為準。

已合併內容：PR #1 核心系統與配音影片、#2 免費 Render／Atlas 部署、#3 公開網址與 QR、#4 Master UI 灰白與首次使用流程、#5 正式建帳證據、#6 文件重整、#7 原創示範課程與線上驗收證據。

## 正式帳號與私密資料

| 身分 | Email | 狀態 |
|---|---|---|
| 管理員 | `focusflow.admin@example.com` | 使用者建立，可登入；密碼不記錄於文件 |
| 教師 | `teacher.demo@example.com` | 已建立，實際登入及角色存取驗證通過 |
| 學生 | `student.demo@example.com` | 已建立，實際登入、課程與原文問答驗證通過 |

`example.com` 是展示地址，不能收信。教師、學生的隨機密碼已透過私密 CSV 交付，不是 README 的本機公開密碼。

下列 `.local/` 檔案屬於原工作環境，**不隨 Git clone 取得**。新的工作環境若沒有這些檔案，請由專案持有人安全交付或設定授權；不要因缺少本機紀錄就重建既有正式帳號。

- 私密 CSV：`.local/private/provisioned-users/focusflow-accounts.csv`，0600。
- 私密恢復紀錄：`.local/private/provisioned-users/accounts.json`，0600；保留以供安全重跑，包含兩個展示角色密碼。不要印出內容、提交或放進公開證據。
- `scripts/provision-users.mjs` 透過既有管理員 API 建帳，先檢查兩個 Email；有衝突則停止，不升權、不覆寫。正常重跑會驗證已存在的帳號，不重設密碼。這次任務已完成，無須重跑。
- 不保存管理員密碼或登入 Token；程式使用環境的安全綁定。

正式啟動會拒絕 `student@focusflow.local`、`teacher@focusflow.local`、`admin@focusflow.local` 三個公開本機示範 Email。不要把本機 seed 帳號搬進 Atlas，也不要為方便移除保護。

## 已發布的正式示範課程

均屬展示教師，展示學生已有效修課；每門 2 份教材、12 個段落，共 6 份教材、36 個段落。

| 課程 | ID | 範例問題 |
|---|---|---|
| 示範｜資料庫設計入門 | `6b1bab36204b625f095588aa` | 主鍵是什麼？ |
| 示範｜網頁與 API 入門 | `6b1bab3b204b625f095588b9` | 401 和 403 有什麼差別？ |
| 示範｜數位安全與 AI 素養 | `6b1bab40204b625f095588c8` | 什麼是原文檢索？ |

**這些是原創文字講義，未附影片。** 每份 120 秒、每段 20 秒是預估講解分段，用於現有人工教材 API 格式，不是真實影片逐字稿。沒有 YouTube ID，也沒有上傳影片；API 的教材狀態 completed 只表示文字已可檢索，不能據此聲稱 Whisper、影片播放或跳轉已驗收。

- 原稿及 9 個範例問題：`docs/demo/courses.json`。
- 使用說明：`docs/demo-courses.md`。
- 線上證據：`artifacts/live-demo-courses-evidence.json`，其 `bundleSha256` 是原稿檔案的 SHA256。
- 建立紀錄：`.local/private/demo-courses/state.json`，0600。
- 本次操作腳本：`.local/create-demo-courses.mjs`，忽略的本機工具，未提交。它先檢查所有課程衝突，使用私密展示角色帳密建立草稿、教材、修課，再發布；不是自動啟動的一部分，無須重跑。重新執行會改寫證據中的本次新增數量，應先保留原驗收紀錄。

已用學生實際讀取三門課與全部原文，逐字比對成功。另以學生提問「主鍵是什麼？」驗證原文回答、真實引用與歷史保存，使用 1 次提問，當次剩 4 次。每日上限預設 5 次；後續以畫面／API 真實回應為準，不重設配額。9 個範例問題另以相同檢索函式確認有對應原文，並非 9 次線上提問。

目前課程 UI 以影片區、教材清單與問答為主，沒有獨立的完整文字講義閱讀器。未附媒體時播放器可能顯示無法播放，問答仍可正常使用；完整講義原稿在 JSON。不要聲稱影片效果已展示。

## 驗收界線

已記錄的本機結果：

- Node 72/72；Python 7/7（時間戳契約＋片段合併）。
- 前端 production build；最近 production npm audit 0 已知漏洞。
- 三角色／重新整理／390px 舊 E2E；3 項 onboarding；2 項載入失敗與重試回歸。
- 非 root、512 MiB 正式模式容器與隔離真實 MongoDB：健康、三角色、修課隔離、原文引用、停用影片上傳，以及重建應用後資料持久性。
- Master UI 2.4.0 契約 0 errors／40 legacy warnings，尚非全站 strict 遷移。

已記錄的線上結果：

- `artifacts/public-site-evidence.json`：7 項公開 HTTPS、production／資料庫就緒、前端資源及未登入 API 回傳 401。
- `artifacts/live-account-evidence.json`：真實管理員建帳、教師學生登入、身分／課程入口與管理員名單拒絕。
- `artifacts/live-demo-courses-evidence.json`：這組文字課程的教師建課／教材／名單／發布，以及學生原文讀取、一次真實問答與歷史。

尚未驗收：正式站影片播放與時間跳轉、真實 Whisper、外部 Gemini／LINE／YouTube／SMTP 工作流、完整短影音流程、正式重部署後資料保留、Atlas 備份還原、壓力與長期穩定性。不要用本機模擬 transport 或容器證據代替正式服務驗收。

最後一次原版符合度檢查中，正式 `/health` 回傳 200、production、database connected；Gemini、YouTube API、YouTube OAuth、LINE、SMTP 均為 unconfigured。這是當時觀察，後續設定變更後要重新驗證。

## 原版文件與最近評估

唯一功能依據：`Doc/四技第115413組-FocusFlow AI-系統手冊.pdf`，362 頁，其餘 PDF 只參考。功能表為印刷頁 41～45（PDF 實體頁 53～57），含 FR-01～FR-23、NFR-01～NFR-12。

已向使用者說明：整體保守約 **6/10**；程式功能對應約 7 成，正式站可展示的原版流程約 4～5 成。這是工程估算，沒有教授的正式配分，也不是逐項正式通過率。較完整的是登入、課程、權限、修課與原文引用；主要差距如下：

1. 真實影片 → Whisper 逐字稿 → segment／embedding → 語意檢索 → Gemini 回答 → 回到影片時間點的主線未完整打通。
2. 目前 `backend/src/policy.js` 的 retrieve 是文字匹配，不是 Gemini embeddings／Atlas Vector Search。Gemini 生成 adapter 已寫但未設定；僅填金鑰不會補出向量搜尋。
3. FAQ 有同問題快取與來源 revision，尚無原版要求的高度相似語意快取。
4. LINE 有綁定碼、簽章、切課與提問基礎，官方帳號與完整端到端介面／驗收未完成。
5. 短影音有凍結證據、生成及審核的一部分；從學生問題彙整候選主題、自動選題、完整版本歷史、成品檔案上傳 YouTube、退回改私人與通知仍有缺口。`providers.js` 的上傳／隱私 adapters 不等於產品路由已接通。
6. 正式 YouTube 觀看進度尚未同步；80% 完成目前是本機影片流程。SMTP 真實寄信、完整管理欄位／近期事件等也待補。

原版將學習歷程分析與個人化推薦列為未來擴充，而非該階段 MVP。先前提出的教師學習盲點與自測尚未實作；若目標是原版符合度，優先補既有主線。展示影片是交付素材，不算 FR-21／FR-22 的產品短影音流程已完成。

原版 PDF 已用 pdftotext 抽取至 `/tmp/focusflow-original-manual.txt`；若暫存消失，可重新抽取。符合度評估本身沒有修改 repo 或建立正式評分報告。

## 免費部署與 Cloud 連線

Render Free、新加坡、無持久磁碟；Atlas 免費資料庫。`DEPLOYMENT_PROFILE=free`、`WHISPER_ENABLED=0`，免費模式不啟用本機影片上傳與處理。人工逐字稿與 YouTube ID 可使用；新增物件儲存或模型服務需按實際條件規劃，不能默認會免費或已可用。

Atlas 應用帳號 `focusflow_app` 僅 `readWrite` 於 `focusflow`。使用者已加入 Render 當時提供的來源 `74.220.52.0/24`、`74.220.60.0/24`；未來以 Render 實際 outbound 清單為準。保留網站的 JWT_SECRET、MONGODB_URI、資料庫名稱。Render 初始管理員密碼曾修正後部署成功；已有管理員時改初始 ADMIN_PASSWORD 不會改其原密碼。是否已在 Render 移除初始 ADMIN_PASSWORD 未確認。

原工作環境曾確認自訂允許網域有 `fastdl.mongodb.org` 及 `focusflow-uil8.onrender.com`，`FOCUSFLOW_ADMIN_EMAIL` 與限定網站網域的 `FOCUSFLOW_ADMIN_PASSWORD` 綁定均 ready，未輸出密碼值。個人綁定不隨 Git 複製；具體 Cloud instance ID 不記錄於 repo。使用者曾被告知建帳完成後可移除該綁定；下次先查當前環境狀態與變數存在性，不假設仍可用、不要求重填已就緒設定。

Cloud 啟動時設定服務偶爾已顯示 running，但 exec 暫時回報 unavailable，待環境連接更新後可恢復。遵循當下 wait／runtime 指引；不要因短暫不同步就要求重建或重填秘密。正常網路請求保留代理與 TLS 校驗，Node 用 `NODE_USE_ENV_PROXY=1`；網站 Free 可能需喚醒，請求 timeout 使用 60 秒。先前的 CONNECT 403 是出網政策，現已放行，不代表網站或 Atlas 故障。

## 本機接續與文件入口

```sh
cd /workspace/focusflow
npm run dev
```

腳本啟動 MongoDB、API 4000、Vite 5173。`.local/mongo-data/`、`.local/jwt.key` 與 MongoDB 快取需保留。開發資料庫預設 `test`，seed 與 API 使用同一 devDatabaseName；正式資料庫為 `focusflow`。切換名稱會讀到另一份資料。首次準備展示才用 `npm run dev -- --seed`，正式站不 seed。程序不隨快照保存，接續前檢查實際 listener，不假設服務仍在跑。

必要時使用既有測試；純文件或內容交接無須為形式重跑所有測試或重錄影片：

```sh
npm test
python -m unittest discover -s STT_Whisper/tests
npm run build
NODE_USE_ENV_PROXY=1 node scripts/verify-site.mjs
```

重要文件：README、`docs/user-guide.md`、`development.md`、`deployment.md`、`live-site.md`、`provision-users.md`、`demo-courses.md`、`demo-video-courses.md`、`demo-video-script.md`、`acceptance.md`。`docs/superpowers/` 保存設計與審查歷史，舊計畫不是目前正式狀態。

重要程式：`Admin.jsx` 是目前管理頁，已從 AccountPanels 分離；CourseManager.jsx 管教材／名單，CourseLearning.jsx 管播放器／問答，ui.css 匯入 Master UI standalone 一次、style.css 在 legacy layer。後端的 courses.js、learning.js、extensions.js、providers.js、ai-provider.js 對應課程、問答、整合與外部服務。

重要素材：`focusflow-qr.png`／`.svg` 指向一般首頁。舊 30 秒展示影片已依使用者要求刪除，待重製（見接續起點第 2 步）。

使用者要求適當使用 skill。已使用 Cloud Runtime／Onboarding、Superpowers 的規劃／TDD／除錯／驗證／收尾、Matt Pocock 的 TDD／review／Writing for Agents，以及官方 Master UI 指引。依當下可用工具與任務挑選，不為形式重跑。GitHub 外掛最近沒有可呼叫工具，既有 gh／HTTPS Git 可讀寫私人 repo；勿要求額外貼 PAT。既有代理有些曾遇用量限制；遵循當下委派限制，不自行重啟或新增平行代理。
