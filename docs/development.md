# FocusFlow 開發與驗證

所有指令從專案根目錄執行。以下流程以 Linux、Node 24、Python 3.12 驗證；Node 最低版本為 22.12。每個雲端任務已有隔離環境，可使用現有 checkout。

## 本機啟動與資料

```sh
npm ci --cache .local/npm-cache
python scripts/demo-media.py
npm run build
npm run dev -- --seed
```

`demo-media.py` 產生自製 45 秒教材，需 Python 3 的 `PIL`（Pillow）、FFmpeg，以及 `/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc`。在乾淨 Linux 機器先安裝這些工具；它們是展示素材的需求，一般 API 測試不需要產生影片。

`npm run dev` 會啟動真正的 MongoDB 7.0.24（WiredTiger）、API `4000` 及 Vite `5173`。首次下載 MongoDB 時需要 `fastdl.mongodb.org` 連線許可，保留正常 TLS 與下載校驗。API 建置後也提供前端頁面；Vite 用於開發時的熱更新。

API 前綴為 `/api/v1`；`/health` 回報 production／development、資料庫與服務可用狀態。前端建置產物位於 `frontend/focus-flow/dist/`。

| 位置／設定 | 用途 |
|---|---|
| `.local/mongodb/` | MongoDB 執行檔快取 |
| `.local/mongo-data/` | 本機持久化資料；保留後可再次啟動接續使用 |
| `.local/jwt.key` | 隨機產生且持久保存的本機 JWT 密鑰 |
| `backend/uploads/` | 產生的本機展示教材與開發上傳檔 |
| `MONGODB_DB_NAME` | 開發腳本預設 `test`，同時用於 seed 與 API；明確覆寫才改用其他資料庫 |

上述本機目錄不進 Git。`--seed` 只建立不存在的展示資料，保留已修改的內容；之後執行 `npm run dev` 即可。Ctrl+C 停止腳本建立的服務，資料仍保留。切換資料庫名稱會看到另一份資料，不是原資料被刪除。正式環境使用獨立的 `focusflow` 資料庫與管理員初始化，不執行 seed。

使用 `npm run dev` 無需自行建立 MongoDB URI 或 JWT 密鑰。獨立執行後端或正式部署時，才依 [.env.example](../.env.example) 設定；正式部署以 [部署指南](deployment.md) 為準。

## 測試與檢查

不需要先啟動開發服務：

```sh
npm test
python -m unittest discover -s STT_Whisper/tests
npm run build
npm audit --omit=dev
node node_modules/@master/ui/bin/master-ui.js check frontend/focus-flow
```

`npm test` 使用隔離真實 MongoDB，測試時可能下載對應執行檔；不使用正式 Atlas 或正式帳號。Python 的 3 項測試驗證時間戳契約，不會執行真實 Whisper 語音模型。已記錄的測試結果與證據見 [驗收文件](acceptance.md)。

瀏覽器檢查需先在另一個終端執行 `npm run dev -- --seed`，並產生展示教材。系統需有 Chromium；以下 E2E 預設使用 `/usr/bin/chromium`，可用 `CHROMIUM_PATH` 指定其他位置：

```sh
node scripts/e2e.mjs
node scripts/onboarding-e2e.mjs
node scripts/onboarding-states-e2e.mjs
```

既有 E2E 覆蓋三角色、重新整理與手機版；onboarding 覆蓋建帳／搜尋／篩選、教師建課及學生引導；states 覆蓋課程與名單讀取失敗後重試。新增測試會建立本機測試資料，錄影也會使用本機提問額度；不要把這些腳本改指向正式資料庫或正式站。

公開正式站的只讀檢查為：

```sh
NODE_USE_ENV_PROXY=1 node scripts/verify-site.mjs
```

此指令驗證 HTTPS、資料庫就緒、靜態資源及未登入的拒絕回應；不建立帳號、不測已登入的完整課程流程。只有連線實際通過後才更新公開證據。建帳工具需要另一組安全綁定，見 [正式站帳號管理](provision-users.md)。

## UI 樣式與修改位置

| 位置 | 內容 |
|---|---|
| `frontend/focus-flow/src/ui.css` | 唯一 Master UI standalone 匯入點、灰白主題與元件樣式 |
| `frontend/focus-flow/src/style.css` | 位於 `legacy` layer 的既有相容樣式 |
| `frontend/focus-flow/src/main.jsx` | 導覽、課程清單、載入狀態與建課入口 |
| `frontend/focus-flow/src/components/Admin.jsx` | 管理員建帳、搜尋、篩選與管理 |
| `frontend/focus-flow/src/components/CourseManager.jsx` | 教師教材、名單與發布設定 |
| `frontend/focus-flow/src/components/CourseLearning.jsx` | 播放、問答與時間引用 |
| `backend/src/` | 登入、課程、學習、整合及管理 API |

保留 `@master/ui@2.4.0` 的單一 CSS 匯入及原生控制項語意。契約檢查目前為 **0 errors、40 warnings**，警告為舊樣式的 material-override／hand-made-material；全站 strict 遷移尚未完成。升級前逐項檢查相容層，決策見 [UI 審查紀錄](superpowers/reviews/2026-12-11-master-ui.md)。

## 重錄 30 秒中文配音影片

先準備展示教材並啟動本機服務，再執行：

```sh
python -m pip install --target .local/voice-tools --cache-dir .local/pip-cache -r scripts/video-requirements.txt
python scripts/prepare-demo-voice.py
node scripts/demo.mjs
```

錄製及剪輯腳本以此 Linux 環境的 Chromium、FFmpeg／ffprobe、中文字型及 Python 工具鏈為前提。語音模型由官方 GitHub release 下載，下載路徑需允許連線；SHA256 不符合時停止，保留校驗。Kokoro v1.1-zh 為本機合成配音，與產品的 Whisper 語音辨識功能不同，不需要配音 API 金鑰。

`demo.mjs` 依序執行瀏覽器錄影、配音及剪輯；使用獨立的本機示範學生與乾淨對話，不消耗原本示範學生的配額。腳本仍會寫入本機展示資料。

| 產出 | 內容 |
|---|---|
| `artifacts/focusflow-demo-v2.mp4` | 30 秒、1080p、中文合成旁白與繁體字幕 |
| `artifacts/focusflow-demo.mp4` | 同一新版的相容檔名 |
| `artifacts/focusflow-demo-v2.zh-TW.srt` | 字幕檔 |
| `artifacts/video-v2-evidence.json` | 影片格式與驗證資料 |
| `.local/video-v2/` | 忽略的原始錄影、模型、音訊及中間檔 |

分鏡／旁白在 [demo-storyboard.json](demo-storyboard.json)，授權見 [voice-notice.md](third-party/voice-notice.md)。影片展示的是本機人工逐字稿原文檢索，不作為正式站完整驗收或外部生成式服務的證據。

## 正式映像

非 root Docker 映像、512 MiB 隔離 MongoDB 煙霧測試與免費部署設定，見 [部署指南](deployment.md#本機驗證部署映像)。測試產生的 `deployment-evidence.json` 只證明本機映像，與公開 HTTPS 及線上操作證據分開保存。
