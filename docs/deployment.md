# 免費部署 FocusFlow

採用 GitHub 儲存程式碼、Render **Free** web service 執行 React + Express，以及 MongoDB Atlas **Free / M0** 儲存資料。`render.yaml` 沒有付費主機、磁碟或平台資料庫。真正建立時仍以平台顯示的方案與費用為準；若沒有免費選項，先停止，不選付費升級。

GitHub Pages 只提供靜態檔案，不能執行 Express、登入驗證或 MongoDB。本專案維持私人 GitHub 儲存庫，無需為了上線公開原始碼。GitHub 連結是繳交程式碼用，Render 提供的 HTTPS 網址才是系統操作入口。

## 既有網站目前狀態

截至 2026-12-12，網站部署於 <https://focusflow-uil8.onrender.com/>，已部署到 PR #14，並用 `EXTERNAL_PIPELINE=gemini` 啟用影片＋AI 主線；正式教師／學生展示帳號已建立並通過角色登入驗證。完整證據及未驗收範圍見 [上線說明](live-site.md)。操作步驟見 [使用指南](user-guide.md)。

維護現有網站請直接使用下方「後續更新」，不必重新建立 Atlas、Blueprint 或展示帳號。第 1～4 節適用於從零部署另一套環境。

## 免費版的範圍

- 免費設定支援的產品流程：三角色登入、課程及修課名單、人工逐字稿、YouTube 課程影片、原文檢索與時間引用、問答歷史、公告、個人資料、回報。此清單描述實作範圍，完整線上學習流程仍需逐項驗收。
- 2026-12-13 新增站內原文複習短片：由教師瀏覽器錄製後存入 Atlas，單支最多 12 MiB；不需要 Whisper 或付費磁碟。仍需本次新版部署後驗收，見 [操作與容量限制](teaching-flywheel.md)。
- 帳號、課程、逐字稿、問答、頭像與回報截圖存於 Atlas，不依賴 Render 本機磁碟。
- Render 免費主機會休眠，首次開啟可能需要等待喚醒；資源及每月額度有限。演示前先開網站，確認登入與課程頁可操作。不以定時 ping 規避免費限制。
- **不開啟本機影片上傳與 Whisper**：免費主機沒有持久磁碟，`WHISPER_ENABLED=0`。`DEPLOYMENT_PROFILE=free` 會拒絕啟用此功能；如需影片檔案持久保存，應另接物件儲存並驗收。
- Gemini、LINE、郵件、YouTube API 不會因部署自動可用（AI 主線設定見下方「啟用影片＋AI 主線」）。無設定時保留明確提示，原文檢索不能稱為生成式 AI。先不加入會產生費用的 API 金鑰。
- Atlas 免費容量與連線數有限，不適合放大型影片或大量截圖；不要將這個方案宣稱為完整壓力測試或正式維運方案。

## 1. 建立免費 Atlas 資料庫

1. 開啟 <https://cloud.mongodb.com/>，登入或註冊自己的帳號。
2. 建立專案及叢集，選明確標示 **Free / M0** 的方案；不要選 Flex、Dedicated 或額外付費選項。區域可優先選接近 Render 的地區。
3. 在 Database Access 建立**資料庫使用者**（不同於登入 Atlas 的帳號）。建立唯一且隨機的密碼，妥善保存在密碼管理工具中；權限只給本專案 `focusflow` 資料庫的 `readWrite`。
4. 從叢集的 Connect → Drivers 複製 `mongodb+srv://...` 連線字串，把密碼佔位符換成剛建立的資料庫密碼。使用 Atlas 指示的 URL 編碼方式處理特殊字元。
5. 連線字串只輸入 Render 的 `MONGODB_URI` 私密設定，**不要貼到 GitHub、README、問題回報或聊天裡**。

使用全新的資料庫；不要上傳本機 `.local` 資料，也不要執行 `seedDemo`。伺服器固定使用 `MONGODB_DB_NAME=focusflow`，避免 URI 的預設資料庫造成混淆。

## 2. 連接 GitHub 與 Render

1. 開啟 <https://dashboard.render.com/>，建議使用擁有 `Jianningg/focusflow` 的 GitHub 帳號登入。
2. 授權 Render 存取 `focusflow` 儲存庫即可，不必授權所有私人專案。
3. 選 New → Blueprint，選擇 `Jianningg/focusflow`、`main` 分支及根目錄的 `render.yaml`。平台介面名稱可能調整，以實際畫面為準。
4. 部署摘要必須顯示 **Free**，且沒有磁碟或其他付費資源。若提示必須升級或付費，先停止並記錄畫面，不要提交付費建立。
5. 填寫下列設定，然後建立服務：

| 欄位 | 填寫方式 |
|---|---|
| `MONGODB_URI` | 上一步的 Atlas 連線字串；當作密碼保護 |
| `ADMIN_EMAIL` | 自己選擇的管理員 Email |
| `ADMIN_PASSWORD` | 自己產生的唯一密碼，至少 12 字元、最多 72 UTF-8 bytes；不要用本機示範密碼 |
| `JWT_SECRET` | Blueprint 自動產生；不要改成範例值 |

其餘設定沿用 manifest。前後端由同一個服務提供，無需另外設定 CORS、GitHub Pages 或自訂網域。

## 3. 允許 Render 連線 Atlas

1. 在剛建立的 Render 服務找到 **Outbound IP Addresses**（通常在 Connect 選單；依實際介面為準）。
2. 將列出的 IP／CIDR 範圍加入 Atlas → Network Access 的 IP Access List。這是 Render 連資料庫使用的來源範圍，不是自己電腦目前的 IP。
3. 不使用 `0.0.0.0/0` 開放所有來源。若平台只允許此方式或找不到來源範圍，先停下來確認。
4. 待 Atlas 設定生效，在 Render 執行 Manual Deploy → Deploy latest commit。最初若因尚未放行而連線失敗，完成放行後再重試。
5. Render 顯示 Live 後，複製該服務的 HTTPS 網址。網址以 Render 實際產生的值為準，不事先猜測名稱。

## 4. 首次驗收與交接

1. 在服務網址加 `/health`，確認回應為 HTTP 200、`database: connected`、`stage: production`。外部 provider 顯示 unconfigured 是尚未設定的真實狀態。
2. 開啟 `/admin`，使用剛才的管理員 Email／密碼登入。既有本機示範帳號不得存在；若檢出公開示範帳號，正式伺服器會拒絕啟動。
3. 在管理介面建立教師與學生；教師建立課程、加入 YouTube ID 與人工逐字稿、發布課程並指派學生。學生登入確認只看得到自己的課程並能提問、查看引用。
4. 重啟／重新部署後，確認帳號、課程及對話仍存在，並再次驗收頭像或回報截圖。只有實際通過後才能宣稱線上資料保留已驗證。
5. 首位管理員建立後，在 Render 移除 `ADMIN_PASSWORD` 設定並重啟驗收；既有管理員不會被重新建立或改密碼。不要移除 `JWT_SECRET`、`MONGODB_URI` 或任意重新產生 JWT 密鑰，否則現有 session 失效。
6. 將 GitHub 專案網址和實際 HTTPS 網址記錄於交付文件。QR code 必須編碼已驗證的正式網址；不要用 localhost、雲端私人預覽或尚未建立的範例網址。

`autoDeployTrigger: off` 避免未經驗收的推送直接更新網站；後續合併後在 Render 手動部署。免費額度與方案可能變更，請以當下儀表板為準。官方說明：<https://render.com/docs/free>、<https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/>。

## 後續更新現有網站

1. 程式變更合併到 GitHub `main` 後，在 Render 開啟既有的 **focusflow** 服務。
2. 點 **Manual Deploy → Deploy latest commit**。網站不會只因 GitHub 已更新就自動換版。
3. 等待部署成功，確認顯示的 commit 與預期版本相符，再檢查 `/health`、一般入口與 `/admin`。
4. 驗證修改涉及的角色與流程；僅看到 HTTP 200 不代表登入與課程學習均已正常。

只有 README、`docs/` 或驗收紀錄更新時，不需要重新部署應用。更新時保留 `MONGODB_URI`、`MONGODB_DB_NAME` 與 `JWT_SECRET`，不重新 seed 或建立另一套空資料庫。已有管理員時，修改初始 `ADMIN_PASSWORD` 不會重設該使用者原密碼。

Render 的 `ADMIN_EMAIL`／`ADMIN_PASSWORD` 是首次啟動網站用；雲端建帳工具的 `FOCUSFLOW_ADMIN_EMAIL`／`FOCUSFLOW_ADMIN_PASSWORD` 是登入既有網站的安全綁定。兩組用途不同，工具設定見 [帳號管理](provision-users.md)，不要把這些私密值放進儲存庫。

## 啟用影片＋AI 主線（語意檢索、Gemini、自動逐字稿）

**正式站實際用的是 `EXTERNAL_PIPELINE=gemini`**：網站自己請 Gemini 讀 YouTube 網址產生逐字稿，不需要第 2 步的 GitHub 設定，也不用下載影片。Render 仍需 `GEMINI_API_KEY`。另設 `GEMINI_MODEL=gemini-3.5-flash`（`gemini-2.5-flash` 對目前金鑰回 404）。下面第 1～5 步是原本的 GitHub Actions 做法（`EXTERNAL_PIPELINE=github`），因 YouTube 擋 GitHub 機房 IP 而沒有採用，保留供參考。

程式已支援，但正式站要手動設定後才會啟用。依序做：

1. **Render → focusflow 服務 → Environment** 新增：
   - `GEMINI_API_KEY`：Google AI Studio 的金鑰。
   - `PROCESSING_SECRET`：自己產生的 32 字以上隨機字串（GitHub 也要填同一個）。
   - `EXTERNAL_PIPELINE` = `github`。
   - `GITHUB_DISPATCH_TOKEN`（選填）：GitHub 細粒度 token，只選這個 repo，權限 Contents: Read and write。不填時教師加入影片後要到 GitHub Actions 手動按 Run workflow。
   - `GEMINI_EMBEDDING_MODEL`、`EMBEDDING_DIMENSIONS`、`GITHUB_REPOSITORY` 已寫在 `render.yaml`，用 Blueprint 以外方式建立的服務需手動補上。
2. **GitHub repo → Settings → Secrets and variables → Actions** 新增 `FOCUSFLOW_URL`（`https://focusflow-uil8.onrender.com`）與 `PROCESSING_SECRET`。
3. Render 按 **Manual Deploy → Deploy latest commit**。
4. 用教師帳號對每門既有課程呼叫 `POST /api/v1/courses/:id/embeddings/backfill`，替既有片段補向量（不改文字、不重建課程）。
5. 驗收：學生在 Gemini 模式提問，回答標示「語意檢索」、引用可跳時間點；教師加入一支 YouTube 影片，GitHub Actions 跑完後狀態變「已完成」。

注意：GitHub 機房 IP 下載 YouTube 常被要求登入驗證。失敗時影片會標示原因，可在 Actions 手動執行並填「直接下載網址」，或在自己電腦執行：

```sh
FOCUSFLOW_URL=https://focusflow-uil8.onrender.com PROCESSING_SECRET=... \
  node scripts/remote-transcribe.mjs --video <影片ID> --file 影片.mp4
```

電腦需安裝 Python、`pip install -r STT_Whisper/requirements.txt yt-dlp` 與 FFmpeg。向量維度預設 768（手冊為 3072），以節省 Atlas 免費 512 MB 空間。

## 部署失敗排查

| 現象 | 檢查方向 |
|---|---|
| 無法連線 Atlas／伺服器選擇逾時 | 確認 URI、資料庫使用者與密碼，以及 Render 當下列出的 outbound IP／CIDR 已在 Atlas 放行；等待清單 Active 再部署 |
| 初始管理員密碼驗證失敗 | 首次啟動用的密碼須至少 12 字元、最多 72 UTF-8 bytes；這不是一般建帳表單的 8 字元下限 |
| 已部署但仍是舊介面 | 確認 Render 部署 commit；`autoDeployTrigger` 已關閉，需要手動部署，再重新載入頁面 |
| 初始公開示範帳號被拒絕 | 正式資料庫不可含 README 三個 `@focusflow.local` 帳號；確認選對資料庫，不移除啟動保護 |
| Whisper／上傳不可用 | 免費部署刻意停用，維持 `WHISPER_ENABLED=0`；改用人工逐字稿與 YouTube ID |
| Cloud 工具出現 CONNECT 403 | 先確認是否為雲端出網政策拒絕；這與 Render 網站回傳 403 不同，也不代表 Atlas 放行失敗 |

錯誤日誌可保留時間與訊息，但分享前遮住資料庫 URI、密碼、Token 及金鑰。

## 本機驗證部署映像

```sh
docker build -t focusflow:render-test .
docker pull mongo:7.0
node scripts/deployment-smoke.mjs
```

需 Linux Docker，腳本使用受管理的 `/var/run/docker.sock`，只建立及清理由本次執行命名的隔離資源。測試隨機產生帳號密碼，使用全新 MongoDB、512 MiB 應用記憶體限制，驗證正式登入與課程權限、停用影片上傳，以及丟棄應用容器後保留資料庫資料；不使用正式 Atlas 憑證。輸出 `artifacts/deployment-evidence.json`，這只能證明本機映像，不代表 Render／Atlas 或公開 HTTPS 已驗收。

## LINE 官方帳號與 QR（新版）

在 Render 私密環境設定 `LINE_CHANNEL_SECRET`、`LINE_CHANNEL_ACCESS_TOKEN` 與 `LINE_BOT_ID`（包含 `@` 的官方帳號基本 ID）。Webhook 設為 `https://你的網站/api/v1/line/webhook` 並啟用。`LINE_ADD_FRIEND_URL` 可選填官方 `line.me`／`lin.ee` 加好友連結；只有連結而沒有基本 ID 時，需手動傳送綁定訊息。

`PUBLIC_BASE_URL` 可指定正式 HTTPS 網址；Render 未填時使用其自動提供的 `RENDER_EXTERNAL_URL`，用於 LINE 回答中的課程與影片時間跳轉。QR 不包含登入 Token，綁定碼有時效，掃描後仍須在 LINE 傳送訊息。請依 [短片與 LINE 指南](teaching-flywheel.md) 驗收；目前僅本機簽章、URL、QR SVG 與 Webhook transport 測試通過，不代表官方服務已驗收。
