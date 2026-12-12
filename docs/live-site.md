# FocusFlow 公開展示入口

- 網站：<https://focusflow-uil8.onrender.com/>
- 管理員入口：<https://focusflow-uil8.onrender.com/admin>
- 健康檢查：<https://focusflow-uil8.onrender.com/health>
- 程式碼：<https://github.com/Jianningg/focusflow>（目前為私人儲存庫；老師需有權限才能查看）
- [展示 QR code（PNG）](../artifacts/focusflow-qr.png)／[列印用 SVG](../artifacts/focusflow-qr.svg)
- [三角色操作指南](user-guide.md)／[既有網站更新方式](deployment.md#後續更新現有網站)
- [正式站示範課程與範例問題](demo-courses.md)：展示學生已加入 3 門影片示範課（南臺 OCW《資料庫設計》）。
- [展示影片](demo-video-script.md)（本機示範環境錄製，教材與 AI 回答為模擬資料）

QR code 指向一般網站首頁，供教師與學生登入；不包含管理員帳密、登入 Token 或資料庫連線字串。已使用獨立條碼解碼器驗證 PNG 內容精確等於網站首頁網址，見 `artifacts/qr-evidence.json`。

網站首頁不是公開免登入的課程列表。觀看課程需要對應角色的帳號，學生還需由教師指派已發布的課程。展示信箱與密碼交付方式見 [正式站帳號管理](provision-users.md)；本機示範資料不會自動出現在線上。

## 驗收狀態 — 2026-12-12

**2026-12-12 新增：** 正式站已切到 Gemini 管線（Render `EXTERNAL_PIPELINE=gemini`、`GEMINI_MODEL=gemini-3.5-flash`，已移除 `ADMIN_PASSWORD`）。3 支南臺 OCW 影片由 Gemini 直接讀 YouTube 產生逐字稿，3 門影片課已發布。學生在 3 門課各用 Gemini 模式問一題都成功，回答標示「語意檢索」並附引用，點引用後 YouTube 播放器跳到對應時間（PR #11 修好嵌入錯誤 153 之後）。證據見 `artifacts/live-video-courses-evidence.json`。之後部署的 PR #12～#14 讓回答引用改成 [1]、[2] 編號、標頭依模式顯示、引用按鈕排成一列；PR #12 對廣泛問題 503 的修正尚未在正式站重測。

以下是 2026-12-11 的紀錄。

使用者完成 Render 手動部署後，代理確認正式站的 JavaScript／CSS 資源名稱與 `58302ad` 灰白新版的本機建置完全相符。先前已處理 Atlas 來源 IP 放行及初始管理員密碼長度設定。

套用網站網域與私密綁定後，代理已通過 7 項公開 HTTPS 檢查：production／資料庫就緒、首頁、管理員入口、建置資源，以及未登入時身分與課程 API 回傳 401。可重跑：

```sh
NODE_USE_ENV_PROXY=1 node scripts/verify-site.mjs
```

此檢查只讀取公開入口、程式資源及未登入的拒絕回應，不建立測試帳號、不傳送訊息；成功紀錄在 `artifacts/public-site-evidence.json`。另已使用已授權的管理員登入建立教師、學生兩個展示帳號，並驗證兩者登入、身分、課程入口及不能讀取管理員名單，見 `artifacts/live-account-evidence.json` 與 `docs/provision-users.md`。密碼僅私密交付。

其後已由展示教師實際建立、加入教材、指派展示學生並發布 3 門文字示範課程。學生讀取的 6 份教材、36 個段落與原稿逐字相符，且一次真實原文提問、正確來源與對話歷史已通過線上 API 驗證，見 `artifacts/live-demo-courses-evidence.json`。這組文字教材沒有影片；影片播放與引用跳轉改由 2026-12-12 的影片課驗證（見上方）。

## 展示前準備

1. 教師與學生展示帳號已建立，使用私密交付的帳密登入；若需新增其他帳號，管理員可在「系統管理 → 建立使用者」建立，帳密只私下交付，不寫入 GitHub 或影片。
2. 展示用 3 門影片示範課。學生進課程後，在「回答模式與服務說明」切到「生成式 AI（需設定 Gemini）」再提問；先按「＋ 新對話」，避免畫面出現修正前的 [S11] 舊格式回答。注意事項見 [正式站示範課程](demo-courses.md)。舊 3 門文字課已封存（未刪除，可改回發布）。
3. 在課程的「修課名單」以完整 Email 指派學生。學生登入後，確認能看到已指派的課程、以原文模式提問並點選引用時間。未指派的課程不應可讀取。
4. 以手機行動網路掃描 PNG 的 QR code，確認一般入口能開啟。Render Free 閒置後會休眠，展示前先打開網站並完成一次登入與課程檢查。
5. Render 的 `ADMIN_PASSWORD` 已於 2026-12-12 移除。保留 `JWT_SECRET`、`GEMINI_API_KEY` 與資料庫連線設定。

原文檢索模式不使用生成式 AI，Gemini 模式才會；問答區標頭會顯示目前是哪一種。LINE、SMTP、YouTube API 等其他外部服務仍需依實際設定逐項驗收，詳見 `acceptance.md`。

## 重製 QR code

```sh
python -m pip install --target .local/qr-tools -r scripts/qr-requirements.txt
PYTHONPATH=.local/qr-tools python scripts/site-qr.py
```

工具只處理公開網址；若更換網站網域，先更新腳本中的 URL，再產生及解碼驗證，勿沿用舊 QR code。
