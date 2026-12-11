# FocusFlow AI

React + Express + MongoDB 課程學習系統。功能依據為 `Doc/四技第115413組-FocusFlow AI-系統手冊.pdf`；其餘 PDF 僅作參考。

## 先看成果

- [公開網站](https://focusflow-uil8.onrender.com/)／[管理員入口](https://focusflow-uil8.onrender.com/admin)
- [網站 QR code](artifacts/focusflow-qr.png)／[上線與課堂展示說明](docs/live-site.md)
- [30 秒實際操作影片](artifacts/focusflow-demo-v2.mp4)：學生課程 → 原文提問 → 引用跳轉 → 教師總覽。
- [課程問答畫面](artifacts/course-answer.png)
- [逐項驗收與未完成項目](docs/acceptance.md)
- [灰白管理介面](artifacts/master-ui-admin.png)／[手機版](artifacts/master-ui-admin-mobile.png)
- [正式站教師／學生代建狀態](docs/provision-users.md)
- [免費上線步驟：GitHub＋Render Free＋Atlas Free](docs/deployment.md)

核心實作可在本機重現，使用者已完成 Render 免費部署並確認管理員可登入。代理端已通過公開 HTTPS 檢查，並完成正式教師／學生展示帳號建立及角色登入驗證；完整線上學習流程尚未驗收；**外部 AI／LINE／YouTube／SMTP 與語音模型尚未做真實服務驗收**。影片使用自製教材與人工逐字稿，回答清楚標示「課程片段檢索，未使用生成式 AI」。不以原文檢索冒充 Gemini 或向量搜尋。詳見上線說明中的驗收範圍。

## 啟動（雲端 Linux）

需要 Node.js >=22.12、npm、Python 3 + Pillow、自帶 FFmpeg/ffprobe。此環境使用 Node24、Python3.12、系統 Chromium。

```sh
cd /workspace/focusflow
npm ci --cache /workspace/.npm-cache
python scripts/demo-media.py
npm run build
npm run dev -- --seed
```

第一次啟動會從 `fastdl.mongodb.org` 下載真正的 MongoDB 7.0.24，保留正常 TLS 與下載校驗。`npm run dev` 在 loopback 啟動 MongoDB（WiredTiger）、API4000、Vite5173。MongoDB 資料和隨機 JWT 密鑰在忽略的 `.local/` 目錄中；關閉後下次再執行 `npm run dev` 即恢復，不需重新 seed。

每個雲端任務已隔離，使用現有 checkout，無需另建 worktree。程序不隨雲端快照保留，啟動步驟仍需重跑。Ctrl+C 停止本指令建立的服務。`--seed` 只加入不存在的展示資料，保留既有修改，正式模式禁止執行。

一般入口為前端服務，管理員入口加 `/admin`。建置後 API4000 亦提供前端與 `/admin`，可搭配 HTTPS 反向代理。localhost 是內部檢查位址，不能當成給其他人的公開展示網址。

### 僅限本機示範的帳號

| 角色 | 帳號 | 密碼 |
|---|---|---|
| 學生 | student@focusflow.local | Student123! |
| 教師 | teacher@focusflow.local | Teacher123! |
| 管理員 | admin@focusflow.local | Admin123! |

以上是刻意公開的開發測試資料，禁止將 seeded 資料庫公開部署。正式部署使用獨立資料庫與自行設定的管理員帳號。

## 已可操作

- 學生註冊／角色登入／失敗鎖定／刷新恢復；個人資料、私有頭像、Email及密碼修改。
- 教師課程草稿／發布／封存，完整Email指派與撤銷，CSV逐列匯入；後端支援影片掛載／解除與刪除。
- 人工逐字稿教材與真實本機影片播放；來源引用跳轉、80%完成、歷史對話。
- 課程限定原文檢索，無證據拒答，50字、每日5次、個人月及全站月配額；requestId防重、重啟恢復預留、FAQ有效資料快取。
- 批次影片上傳與處理／重試API；語音服務未啟用時明確503，不假裝建立索引。
- 站內通知、公告、使用者管理、回報與私有截圖；短片腳本／版本審核及授權短片牆的基本流程。

## 外部服務與差異

設定欄位參考 `.env.example`；不要把金鑰貼進對話或Git。未設定時對應功能明確不可用。啟用前須另行擴充環境允許網域並逐項驗收。

- Gemini：已有真實生成adapter，使用實際課程片段；**尚未實作 Gemini embeddings／Atlas Vector Search**，本機使用明確標示的文字片段搜尋。
- LINE：一次性綁定碼、原始body驗簽、切課與共用問答配額；Webhook為 `/api/v1/integrations/line/webhook`，需官方帳號與HTTPS。尚無QR介面。
- SMTP：十分鐘、六位碼、五次錯誤失效、原子寄發節流、一次性重設；寄信adapter已有，真實信箱未驗收。
- YouTube：OAuth上傳／隱私更新adapter已寫；目前主要產品流程採教師提供既有YouTube成品連結，**自動上傳、退回改私人的端到端工作流尚未接通**。未驗證可播放不得發布。
- 語音：`STT_Whisper/transcribe.py` 使用真正 Faster-Whisper + FFmpeg；先在獨立venv安裝requirements並下載有權使用的模型，設定 `WHISPER_ENABLED=1`、`WHISPER_PYTHON`、`WHISPER_MODEL` 才啟用。預設關閉，尚未以真實語音影片驗收。
- Mongoose使用9.13.4，取代手冊8，以避開已公布的驅動漏洞；實際MongoDB核心整合已測。

## 驗證與重錄

```sh
npm run build
npm test
node scripts/e2e.mjs
node scripts/demo.mjs
npm audit --omit=dev
```

`npm test` 自動啟動隔離真實MongoDB。`node scripts/onboarding-e2e.mjs` 另驗證灰白介面的管理員建帳／搜尋／篩選與教師、學生首次使用流程（僅本機，不代表正式站已建立帳號）。E2E／錄影指令需先啟動demo服務；錄影使用系統Chromium和FFmpeg（可設定CHROMIUM_PATH／FFMPEG_PATH），會使用一次示範學生每日提問額度。MP4由真實瀏覽器錄影後製，固定30秒、1080p，含中文合成配音、繁體字幕與腳本原創底樂，未偽造服務回應。檢查記錄在 `artifacts/*evidence.json`。

API主要入口 `/api/v1`，健康檢查 `/health` 會分辨「尚未設定」與「設定但未驗證」；設定存在不代表外部服務已可用。

### 重錄含配音的展示影片

先啟動本機服務，再準備只供影片後製使用的語音工具（不影響應用程式執行）：

```sh
python -m pip install --target .local/voice-tools --cache-dir /workspace/.pip-cache -r scripts/video-requirements.txt
python scripts/prepare-demo-voice.py
node scripts/demo.mjs
```

配音使用本機Kokoro v1.1-zh，模型經官方SHA256核對；無需語音API金鑰。分鏡與旁白在 `docs/demo-storyboard.json`，授權來源見 `docs/third-party/voice-notice.md`。重錄會建立獨立的示範學生並開啟乾淨對話，不消耗原示範學生的提問額度。產出新版MP4、SRT字幕與影片驗證記錄。
