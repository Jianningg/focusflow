# FocusFlow 驗收與實作狀態 — 2026-12-13

目前採「本機可重現、外部服務後續設定」方案，灰白新版已上線 Render Free＋Atlas。以下將線上操作與本機證據分開；手冊的 23 項需求仍有差距，不代表已全數正式驗收。操作方式見 [使用指南](user-guide.md)，部署方式見 [部署指南](deployment.md)。

## 最近已記錄的證據

| 範圍 | 結果與證據 |
|---|---|
| 正式站公開 HTTPS | 7 項通過：健康檢查、首頁、管理員入口、前端資源及未登入 API 拒絕；`artifacts/public-site-evidence.json` |
| 正式站帳號與角色 | 管理員實際建立教師、學生展示帳號；兩者登入、身分、課程入口及管理員名單拒絕通過；`artifacts/live-account-evidence.json` |
| 正式站影片課與 Gemini（2026-12-12） | Render 切到 `EXTERNAL_PIPELINE=gemini`；3 支 YouTube 影片由 Gemini 線上轉錄（20／35／5 段）並發布；學生 Gemini 模式 3 題成功、語意檢索、引用跳轉播放器時間；廣泛問題曾回 503（PR #12 已部署，未重測）；`artifacts/live-video-courses-evidence.json` |
| 正式站文字課程 | 教師建課／教材／名單／發布，學生讀取 3 門課、6 份教材、36 個原文段落；一次真實原文提問、來源與歷史通過；`artifacts/live-demo-courses-evidence.json` |
| 灰白新版部署 | 正式站 JS／CSS 資源名稱與已驗證的 `58302ad` 建置相符；後續文件提交不需要重新部署應用 |
| 勾選框與動畫模板（本機） | 實際 React／CSS 勾選狀態對比、點擊／鍵盤／製作條件、390px與production build通過；`artifacts/checkbox-evidence.json`。kinetic/classic切換、預覽播放／時間軸、真實30秒新動畫錄製／播放及退回撤權通過；正式站待部署 |
| 新增學習熱點與短片（本機） | 真實 MongoDB／API／Chromium：學生問題統計、選題、腳本核准、真實 30 秒錄製、保存／成品審核／發布、學生播放、390px、退回取消存取；`artifacts/flywheel-evidence.json`，正式站待部署驗收（本輪最終瀏覽器與容器已重跑通過） |
| Node 整合測試 | 128 項通過（含 2026-12-11 新增語意檢索／FAQ 相似快取／外部轉錄 16 項，Gemini 與 GitHub 以測試替身驗證）；使用真正隔離 MongoDB，含權限、配額、重啟恢復、管理員初始化及安全代建工具 |
| Python 契約 | 7 項通過，檢查時間戳、空白轉錄拒絕與片段合併（220 字／6 句／45 秒） |
| 本機真實 Whisper | faster-whisper small（CPU、int8、zh）對本機 30 秒影片轉錄成功，經 `scripts/remote-transcribe.mjs` claim → result 寫入片段並可提問引用時間點；辨識品質受合成語音影響偏差，非正式站驗收 |
| 本機瀏覽器 | 三角色／重新整理／390px、3 項 onboarding、2 項 loading/error/retry 通過；`artifacts/e2e-evidence.json`、`onboarding-evidence.json`、`onboarding-states-evidence.json` |
| 正式模式容器 | 非 root、512 MiB、隔離真實 MongoDB；健康、三角色、修課隔離、引用、停用上傳及重建後持久性通過；`artifacts/deployment-evidence.json` |
| 建置與依賴 | React production build 通過；最近一次 production npm audit 為 0 已知漏洞 |
| UI 契約 | Master UI 2.4.0，0 errors／40 legacy warnings，尚非全站 strict 遷移 |
| QR | QR PNG 已獨立解碼為正式首頁；`qr-evidence.json`。舊版 30 秒展示影片已於 2026-12-11 依使用者要求移除，2026-12-12 新版展示動畫已產生（本機示範環境、模擬 AI 回答，非正式站驗收證據），見 [demo-video-script.md](demo-video-script.md) |

上述文字課程與影片課流程已在正式站驗證；其他功能完整流程、重新部署後資料保留、Atlas 備份還原、壓力測試與長時間穩定性仍未驗收。本機容器重建與本機 E2E 的結果不取代這些線上檢查。

## 需求追溯

| 手冊需求 | 本次成果與限制 |
|---|---|
| FR-01 註冊 | 學生註冊與立即取得JWT；不可自訂升權，HTTP測試通過。 |
| FR-02 登入 | 角色比對、停用檢查、15分鐘5次原子鎖定、時間窗過期通過；含剩餘嘗試次數提示。 |
| FR-03 個人資料 | 姓名、目前密碼驗證、Email及密碼變更、本人私有1MiB頭像；重設碼與並行節流測試通過，SMTP實寄未驗收。 |
| FR-04 入口 | `/admin`拒絕非管理員並保留一般session，重新整理恢復與三角色瀏覽器檢查通過。 |
| FR-05 課程 | 新增／草稿／發布／封存／刪除與關聯清理，擁有權驗證。刪除外部YouTube改私人未接通。 |
| FR-06 名單 | 完整Email指派、200列CSV逐列結果、學號初始密碼、撤銷保留歷史及清除LINE範圍。CSV目前貼文字而非檔案上傳。 |
| FR-07 存取 | 每次API驗證角色／所有權／有效修課及已發布；撤銷、偽造body、私有媒體與對話越權回歸通過。 |
| FR-08 加入影片 | 人工逐字稿＋YouTube ID；YouTube 網址可由 Gemini 線上自動逐字稿（正式站 3 支影片已完成，時間戳為估計值）；GitHub Actions 版本因 YouTube 擋機房 IP 未採用；本機MP4/WebM檔頭檢查、500MiB、需明確啟用Whisper。不支援MOV/MKV上傳。YouTube自動託管流程未接通。 |
| FR-09 批次 | 最多10檔、持久化批次及逐支狀態、真正worker錯誤保留與重試API；批次追蹤UI每3秒刷新，重回頁面重新取得後端批次。 |
| FR-10 處理 | 合法狀態與attempt、共享密鑰callback、重送冪等、重啟失敗復原測試通過；完成通知與重送不重複測試通過；真實Whisper語音處理仍未驗收。 |
| FR-11 掛載／刪除 | 後端掛載／解除／刪除、跨課程保留來源、防重YouTube識別與FAQ清理；教師教材工具已提供掛載／解除／刪除確認。 |
| FR-12 進度 | 本機影片開啟與80%唯一完成、位置驗證與不可倒退。YouTube播放器進度未同步。 |
| FR-13 多輪問答 | 課程限定對話與歷史、50字、每日5次、個人月150次、全站月10000次預設；並行原子預留、requestId防重及重啟恢復測試通過。Gemini 失敗（逾時、格式不符）不扣次數；正式站 Gemini 問答已驗證。 |
| FR-14 引用 | Gemini 模式以 embedding 語意檢索前 15 段，回答中的來源依首次出現改寫為 [1]、[2]，引用按鈕顯示相同編號；原文檢索模式仍為文字匹配。正式站已驗證引用與時間跳轉。修正前存下的回答仍為 [S11] 舊格式。 |
| FR-15 拒答 | 無證據拒答、越權403、額度429、provider未設定503，無成功偽裝。 |
| FR-16 FAQ | 來源revision避免舊證據、無證據不快取；同問重用，教師可手動清除；無對話歷史的問題以問題向量相似度 ≥ 0.95 重用（測試替身驗證），拒答不快取。 |
| FR-17 LINE | 綁定碼、原始body HMAC簽章、切課、有效授權及共用配額已寫並有本機測試；官方 QR 綁定介面與來源時間連結已完成本機測試；官方帳號實測待設定。 |
| FR-18 通知 | 站內個別／全部已讀、未讀數、管理員公告；影片完成通知與撤銷後通知不可見已測；成品退回會自動產生站內通知，重送不重複。 |
| FR-19 維運 | 三角色真實統計、使用者建立／停用、服務設定與未驗證狀態；完整近期事件稽核與所有管理欄位UI未完成。 |
| FR-20 短片牆 | 授權課程、已發布、游標分頁；站內生成影片真實播放與退回撤權已在本機驗證，外部 YouTube 播放驗收待設定。 |
| FR-21 腳本 | 實際學生問題熱點與候選、凍結原文、原文編排／Gemini 腳本、審核／修改／放棄、最多 40 個版本、複製與還原；Gemini 外部生成仍需真實服務驗收。 |
| FR-22 成品 | 新增瀏覽器產生直式 30 秒原文字幕影片、MongoDB 私有保存、兩階段審核／發布、退回撤銷學生存取與通知；本機真實端到端通過。保留外部 YouTube 連結送審；OAuth 自動上傳／改私人仍未接通。 |
| FR-23 回報 | 分類、嚴重程度、最多3張各10MiB檔頭驗證私有截圖、管理員處理狀態／備註，本機整合通過。 |

## 免費正式站與本機的差別

本機可播放自製 45 秒影片並示範時間跳轉與 80% 完成紀錄。新版站內原文複習短片採 MongoDB 保存，與以下講課影片上傳不同。免費正式站使用 `DEPLOYMENT_PROFILE=free`、`WHISPER_ENABLED=0`，停用依賴暫存磁碟的影片上傳與處理；教師改用有權展示的 YouTube 影片 ID 及人工逐字稿。YouTube 觀看進度尚未同步。這些差別不是把本機資料庫上傳到 Atlas 就能解決。

正式站另以 Gemini 讀 YouTube 產生逐字稿，影片課可示範播放與時間跳轉。正式展示教師及學生已建立，密碼私下交付，不在 GitHub。展示學生已指派至 3 門 [影片示範課](demo-courses.md)（舊文字課已封存）；其他新帳號仍需教師另行指派及發布。詳見 [帳號管理](provision-users.md) 及 [上線說明](live-site.md)。

## 未完成或待真實服務驗收

| 項目 | 目前差距 |
|---|---|
| Gemini | 正式站已設定並驗證 YouTube 轉錄、語意檢索、引用回答與跳轉（3 題）。待確認：廣泛問題 503 的修正（PR #12）正式站重測、`GEMINI_THINKING_LEVEL` 對延遲的影響。Atlas `$vectorSearch` 路徑（`VECTOR_SEARCH=atlas`）已寫但未建索引驗收 |
| LINE | 已有一次性綁定碼、Webhook 驗簽、切課與共用配額；QR 介面已完成；官方帳號端到端實測待設定 |
| SMTP | 有重設碼、節流、一次性重設與寄信 adapter；正式站尚未設定，無真實寄信驗收 |
| YouTube | 既有影片連結流程與 API adapters 已寫；OAuth 自動上傳、退回改私人等產品工作流尚未完整接通，外部播放／發布待驗收 |
| Whisper | 正式站改用 Gemini 轉錄，不跑 Whisper。程式仍保留 GitHub Actions（`.github/workflows/transcribe.yml`）與 `scripts/remote-transcribe.mjs` 兩種外部轉錄方式。本機真實模型已跑通；GitHub Actions 實跑與 YouTube 下載（機房 IP 常被要求驗證）未驗收 |
| 其他手冊差距 | 完整事件稽核、YouTube 觀看進度及部分通知／管理 UI 等，依上方 FR 表逐項追蹤 |

設定金鑰不等於工作流已完成。UI 與 `/health` 分辨未設定及尚未驗證狀態；原文檢索清楚標示沒有使用生成式 AI，不以檢索結果冒充外部生成服務。

## 審查與展示說明

核心整合曾修正鎖定競態、入口隔離、程序關閉、重複掛載、重設碼並行與刪除清理。灰白改版的獨立審查另發現課程載入失敗被誤當空清單、名單失敗持續等待；兩者以先失敗再通過的瀏覽器案例修正，現在可明確重試。決策及保留樣式警告見 [UI 審查紀錄](superpowers/reviews/2026-12-11-master-ui.md)。

