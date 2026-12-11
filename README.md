# FocusFlow AI

以課程逐字稿為依據的學習系統：教師建立課程與教材、指派學生；學生在課程內提問，查看引用並回到影片時間點；管理員維護帳號與站內公告。

前端採 React 19、Vite 7、Master UI 2.4.0 灰白介面，後端為 Express、Mongoose 9 與 MongoDB。需求依據是 [FocusFlow 系統手冊](<Doc/四技第115413組-FocusFlow AI-系統手冊.pdf>)，`Doc/` 其餘 PDF 作為參考。手冊描述的完整功能與目前實作差距列於 [逐項驗收](docs/acceptance.md)。

## 網站與展示

| 入口 | 用途 |
|---|---|
| [FocusFlow](https://focusflow-uil8.onrender.com/) | 教師、學生登入 |
| [管理員入口](https://focusflow-uil8.onrender.com/admin) | 管理員登入與使用者管理 |
| [健康檢查](https://focusflow-uil8.onrender.com/health) | 查看資料庫與外部服務狀態 |
| [網站 QR code](artifacts/focusflow-qr.png) | 課堂掃碼開啟一般入口 |
| [30 秒中文配音影片](artifacts/focusflow-demo-v2.mp4) | 本機實錄：提問、原文依據、時間跳轉與教師教材管理 |
| [正式站示範課程](docs/demo-courses.md) | 3 門已發布課程、6 份原創文字教材、範例問題 |

![灰白管理介面](artifacts/master-ui-admin.png)

截至 **2026-12-11**，灰白新版已部署至 Render Free，資料存於 Atlas。公開 HTTPS、角色存取，以及這組文字示範課程的建課、發布、修課、原文提問與歷史已通過線上 API 驗證；影片播放／跳轉、其他完整流程、壓力測試及外部服務仍未驗收。證據與展示準備見 [上線說明](docs/live-site.md)。

### 正式展示帳號

| 身分 | Email | 密碼 |
|---|---|---|
| 教師 | `teacher.demo@example.com` | 由專案持有人私下提供 |
| 學生 | `student.demo@example.com` | 由專案持有人私下提供 |

這兩個帳號已在正式站建立，與本機測試帳號不同。`example.com` 是展示用地址，無法收信。密碼及登入 Token 不收錄於儲存庫；更多帳號由管理員建立，步驟見 [操作指南](docs/user-guide.md)。展示學生已加入這 3 門示範課程；其他新帳號仍需教師指派修課名單。

## 目前可以做什麼

| 功能 | 目前行為與限制 |
|---|---|
| 三種角色與帳號 | 學生註冊、角色登入、管理員建帳／搜尋／篩選／停用、個人資料與密碼修改 |
| 課程與修課 | 草稿／發布／封存、教師加入與撤銷學生；CSV 名單以文字貼上，最多 200 列 |
| 教材 | 免費站使用人工時間戳逐字稿，可附 YouTube 影片 ID；未附影片來源時可檢索文字，無法播放 |
| 課程問答 | 預設「課程片段檢索（原文）」；依實際逐字稿回覆、無依據則拒答，保留對話與時間引用 |
| 播放與進度 | 引用可跳到來源時間；本機影片支援 80% 完成紀錄，YouTube 觀看進度尚未同步 |
| 其他流程 | 站內通知／公告、回報、短片腳本及審核介面；涉及外部生成或發布的步驟需另行接通與驗收 |

**目前原文檢索不使用生成式 AI。** Gemini、LINE、SMTP、YouTube API 與語音辨識尚未完成真實服務驗收；Gemini embeddings／Atlas Vector Search 尚未實作。免費正式站停用本機影片上傳與 Whisper。外部服務的個別差距見 [驗收文件](docs/acceptance.md)，設定欄位見 [.env.example](.env.example)。

## 本機快速啟動（Linux）

需要 Node.js **22.12 以上**與 npm；本專案已在 Node 24 驗證。產生展示教材另需 Python 3（可用 `python` 指令）、Pillow、FFmpeg／ffprobe 與 Noto Sans CJK 字型，安裝位置見 [開發指南](docs/development.md)。第一次啟動需允許從 `fastdl.mongodb.org` 下載 MongoDB 7.0.24。

在專案根目錄執行：

```sh
npm ci --cache .local/npm-cache
python scripts/demo-media.py
npm run build
npm run dev -- --seed
```

前端開發埠為 `5173`，API 為 `4000`，管理員路徑為 `/admin`。本機 MongoDB 與 JWT 密鑰保留在忽略的 `.local/`；下次啟動只需 `npm run dev`，不必重新 seed。Ctrl+C 停止這個指令啟動的服務。給其他人使用請提供正式 HTTPS 網址。

### 僅限本機測試的公開帳密

| 身分 | Email | 密碼 |
|---|---|---|
| 學生 | `student@focusflow.local` | `Student123!` |
| 教師 | `teacher@focusflow.local` | `Teacher123!` |
| 管理員 | `admin@focusflow.local` | `Admin123!` |

以上帳密只在本機 `--seed` 後可用。正式環境使用獨立資料庫，啟動時會拒絕這三個公開示範 Email。詳細環境需求、測試及影片重錄見 [開發指南](docs/development.md)。

## 文件導覽

| 文件 | 內容 |
|---|---|
| [操作指南](docs/user-guide.md) | 管理員建帳 → 教師建課／教材／名單 → 學生提問，以及常見問題 |
| [上線與課堂展示](docs/live-site.md) | 目前線上驗收範圍、QR、展示前檢查 |
| [免費部署](docs/deployment.md) | Render＋Atlas 初次部署、後續更新與故障排查 |
| [開發指南](docs/development.md) | 本機資料、測試、UI 樣式與配音影片重錄 |
| [正式站帳號管理](docs/provision-users.md) | 已建立帳號、私密交付與安全代建工具 |
| [逐項驗收](docs/acceptance.md) | FR-01～FR-23 實作狀態、證據及未完成項目 |
| [開發交接](docs/HANDOFF.md) | 最新完成事項、原版差距、接續順序與私密資料取得方式 |

`docs/superpowers/` 保存設計、計畫與審查歷史；目前操作方式以上述指南為準。[Master UI](docs/third-party/master-ui-notice.md) 與 [配音模型](docs/third-party/voice-notice.md) 的授權來源另列。
