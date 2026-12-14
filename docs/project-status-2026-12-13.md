# FocusFlow 開發狀態詳版（2026-12-13 封存）

> 這是 v1.0 定版前的 README 全文，保留作為開發紀錄。給老師審核的入口請看根目錄 [README](../README.md)。

以課程逐字稿為依據的學習系統：教師建立課程與教材、指派學生；學生在課程內提問，查看引用並回到影片時間點；管理員維護帳號與站內公告。

前端採 React 19、Vite 7、Master UI 2.4.0 灰白介面，後端為 Express、Mongoose 9 與 MongoDB。需求依據是 [FocusFlow 系統手冊](<../Doc/四技第115413組-FocusFlow AI-系統手冊.pdf>)，`Doc/` 其餘 PDF 作為參考。手冊描述的完整功能與目前實作差距列於 [逐項驗收](acceptance.md)。

## 網站與展示

| 入口 | 用途 |
|---|---|
| [FocusFlow](https://focusflow-uil8.onrender.com/) | 教師、學生登入 |
| [管理員入口](https://focusflow-uil8.onrender.com/admin) | 管理員登入與使用者管理 |
| [健康檢查](https://focusflow-uil8.onrender.com/health) | 查看資料庫與外部服務狀態 |
| [網站 QR code](../artifacts/focusflow-qr.png) | 課堂掃碼開啟一般入口 |
| [正式站示範課程](demo-courses.md) | 3 門影片示範課（南臺 OCW《資料庫設計》）、使用方式與範例問題 |

![灰白管理介面](../artifacts/master-ui-admin.png)

截至 **2026-12-12**，正式站部署在 Render Free，資料存於 Atlas，並已切到 Gemini 管線（PR #10～#14）。3 門影片示範課由 Gemini 直接讀 YouTube 產生逐字稿並已發布；學生用 Gemini 模式提問、取得 [1]、[2] 編號引用、點引用跳到影片時間點，已在正式站驗證。LINE、SMTP、YouTube 上傳、壓力測試與其他完整流程仍未驗收。證據與展示準備見 [上線說明](live-site.md)。

### 正式展示帳號

| 身分 | Email | 密碼 |
|---|---|---|
| 教師 | `teacher.demo@example.com` | 由專案持有人私下提供 |
| 學生 | `student.demo@example.com` | 由專案持有人私下提供 |

這兩個帳號已在正式站建立，與本機測試帳號不同。`example.com` 是展示用地址，無法收信。密碼及登入 Token 不收錄於儲存庫；更多帳號由管理員建立，步驟見 [操作指南](user-guide.md)。展示學生已加入 3 門影片示範課（舊的 3 門文字課已封存）；其他新帳號仍需教師指派修課名單。

## 新增：從學生問題到複習短片

2026-12-13 完成本機驗證，**正式站需在 Render 手動部署本次新版後才會出現**：

- 學生回答下方可展開來源原文、查看關鍵字與時間引用。
- 教師在課程「教材與名單管理」查看實際提問熱點，從常見問題建立有來源的腳本，核對、修改、複製或還原版本。
- 核准腳本後，可切換「動態重點字卡＋圖示」與「簡潔原文卡片」，先播放或拖曳時間軸預覽，再由瀏覽器產生真正可播放的 30 秒直式原文複習短片，再經成品審核、發布到學生短片牆；退回後取消學生存取。
- 個人資料提供 LINE 綁定 QR 與操作說明，需先設定自己的官方帳號；尚未完成官方服務驗收。

短片為**原文動畫字卡、無旁白**，不會剪輯或下載 YouTube 講課畫面。影片存於 MongoDB，單支上限 12 MiB；Render 重啟不依賴暫存磁碟。操作與限制見 [學習熱點與短片指南](teaching-flywheel.md)，本機真實瀏覽器證據見 [驗收紀錄](../artifacts/flywheel-evidence.json)。

## 目前可以做什麼

| 功能 | 目前行為與限制 |
|---|---|
| 三種角色與帳號 | 學生註冊、角色登入、管理員建帳／搜尋／篩選／停用、個人資料與密碼修改 |
| 課程與修課 | 草稿／發布／封存、教師加入與撤銷學生；CSV 名單以文字貼上，最多 200 列 |
| 教材 | 貼 YouTube 網址，由 Gemini 自動產生含時間戳的逐字稿與向量（時間點為估計值）；也可手動輸入時間戳逐字稿 |
| 課程問答 | 預設「課程片段檢索（原文）」，不用生成式 AI；可切換「生成式 AI（Gemini）」，以語意檢索找片段、只依片段回答並以 [1]、[2] 標註引用。問答區標頭依模式顯示。無依據則拒答，保留對話 |
| 播放與進度 | 引用可跳到來源時間；本機影片支援 80% 完成紀錄，YouTube 觀看進度尚未同步 |
| 教師熱點與短片 | 學生問題熱點、腳本版本、30 秒原文複習影片產生／審核／發布／退回；本機端到端已驗證，正式站待部署驗收 |
| 其他流程 | 站內通知／公告、回報；LINE 官方帳號、SMTP、YouTube 自動上傳仍需設定與驗收 |

**原文檢索模式不使用生成式 AI；Gemini 模式才會。** 正式站設定 `EXTERNAL_PIPELINE=gemini`、`GEMINI_MODEL=gemini-3.5-flash`，向量存在 Atlas，相似度預設由程式計算（`VECTOR_SEARCH=atlas` 的 Atlas Vector Search 路徑已寫，但未建索引驗收）。LINE、SMTP、YouTube API 尚未完成真實服務驗收。免費正式站停用本機影片上傳與 Whisper。外部服務的個別差距見 [驗收文件](acceptance.md)，設定欄位見 [.env.example](../.env.example)。

## 本機快速啟動（Linux）

需要 Node.js **22.12 以上**與 npm；本專案已在 Node 24 驗證。產生展示教材另需 Python 3（可用 `python` 指令）、Pillow、FFmpeg／ffprobe 與 Noto Sans CJK 字型，安裝位置見 [開發指南](development.md)。第一次啟動需允許從 `fastdl.mongodb.org` 下載 MongoDB 7.0.24。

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

以上帳密只在本機 `--seed` 後可用。正式環境使用獨立資料庫，啟動時會拒絕這三個公開示範 Email。詳細環境需求與測試見 [開發指南](development.md)，展示影片的內容與重新產生方式見 [展示影片](demo-video-script.md)。

## 文件導覽

| 文件 | 內容 |
|---|---|
| [操作指南](user-guide.md) | 管理員建帳 → 教師建課／教材／名單 → 學生提問，以及常見問題 |
| [上線與課堂展示](live-site.md) | 目前線上驗收範圍、QR、展示前檢查 |
| [免費部署](deployment.md) | Render＋Atlas 初次部署、後續更新與故障排查 |
| [開發指南](development.md) | 本機資料、測試、UI 樣式與舊版配音影片工具 |
| [展示影片](demo-video-script.md) | 2026-12 版展示動畫的內容、模擬資料說明與重新產生方式 |
| [正式站帳號管理](provision-users.md) | 已建立帳號、私密交付與安全代建工具 |
| [逐項驗收](acceptance.md) | FR-01～FR-23 實作狀態、證據及未完成項目 |
| [開發交接](HANDOFF.md) | 最新完成事項、原版差距、接續順序與私密資料取得方式 |

`docs/superpowers/` 保存設計、計畫與審查歷史；目前操作方式以上述指南為準。[Master UI](third-party/master-ui-notice.md) 與 [配音模型](third-party/voice-notice.md) 的授權來源另列。
