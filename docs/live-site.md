# FocusFlow 公開展示入口

- 網站：<https://focusflow-uil8.onrender.com/>
- 管理員入口：<https://focusflow-uil8.onrender.com/admin>
- 健康檢查：<https://focusflow-uil8.onrender.com/health>
- 程式碼：<https://github.com/Jianningg/focusflow>（目前為私人儲存庫；老師需有權限才能查看）
- [展示 QR code（PNG）](../artifacts/focusflow-qr.png)／[列印用 SVG](../artifacts/focusflow-qr.svg)
- [30 秒中文配音操作影片](../artifacts/focusflow-demo-v2.mp4)
- [三角色操作指南](user-guide.md)／[既有網站更新方式](deployment.md#後續更新現有網站)
- [正式站示範課程與範例問題](demo-courses.md)：展示學生已加入 3 門課，共 6 份原創文字教材。

QR code 指向一般網站首頁，供教師與學生登入；不包含管理員帳密、登入 Token 或資料庫連線字串。已使用獨立條碼解碼器驗證 PNG 內容精確等於網站首頁網址，見 `artifacts/qr-evidence.json`。

網站首頁不是公開免登入的課程列表。觀看課程需要對應角色的帳號，學生還需由教師指派已發布的課程。展示信箱與密碼交付方式見 [正式站帳號管理](provision-users.md)；本機示範資料不會自動出現在線上。

## 驗收狀態 — 2026-12-11

使用者完成 Render 手動部署後，代理確認正式站的 JavaScript／CSS 資源名稱與 `58302ad` 灰白新版的本機建置完全相符。先前已處理 Atlas 來源 IP 放行及初始管理員密碼長度設定。

套用網站網域與私密綁定後，代理已通過 7 項公開 HTTPS 檢查：production／資料庫就緒、首頁、管理員入口、建置資源，以及未登入時身分與課程 API 回傳 401。可重跑：

```sh
NODE_USE_ENV_PROXY=1 node scripts/verify-site.mjs
```

此檢查只讀取公開入口、程式資源及未登入的拒絕回應，不建立測試帳號、不傳送訊息；成功紀錄在 `artifacts/public-site-evidence.json`。另已使用已授權的管理員登入建立教師、學生兩個展示帳號，並驗證兩者登入、身分、課程入口及不能讀取管理員名單，見 `artifacts/live-account-evidence.json` 與 `docs/provision-users.md`。密碼僅私密交付。

其後已由展示教師實際建立、加入教材、指派展示學生並發布 3 門文字示範課程。學生讀取的 6 份教材、36 個段落與原稿逐字相符，且一次真實原文提問、正確來源與對話歷史已通過線上 API 驗證，見 `artifacts/live-demo-courses-evidence.json`。這組教材沒有影片，尚未驗證正式站影片播放／引用跳轉，也未驗證其他完整功能或外部生成服務。

## 展示前準備

1. 教師與學生展示帳號已建立，使用私密交付的帳密登入；若需新增其他帳號，管理員可在「系統管理 → 建立使用者」建立，帳密只私下交付，不寫入 GitHub 或影片。
2. 可先使用已發布的 3 門原創文字示範課程演練提問；要展示影片時，教師再加入有權展示的 YouTube 教材與實際人工逐字稿，確認來源可播放並發布。免費站不開啟本機影片上傳與 Whisper。
3. 在課程的「修課名單」以完整 Email 指派學生。學生登入後，確認能看到已指派的課程、以原文模式提問並點選引用時間。未指派的課程不應可讀取。
4. 以手機行動網路掃描 PNG 的 QR code，確認一般入口能開啟。Render Free 閒置後會休眠，展示前先打開網站並完成一次登入與課程檢查。
5. 首位管理員已建立後，可依 `deployment.md` 在 Render 移除 `ADMIN_PASSWORD` 並重新部署，再確認既有管理員仍可登入。保留 `JWT_SECRET` 與資料庫連線設定。

展示中的原文檢索不等於生成式 AI。Gemini、LINE、SMTP、YouTube API 等外部服務，需依實際設定逐項驗收，詳見 `acceptance.md`。

## 重製 QR code

```sh
python -m pip install --target .local/qr-tools -r scripts/qr-requirements.txt
PYTHONPATH=.local/qr-tools python scripts/site-qr.py
```

工具只處理公開網址；若更換網站網域，先更新腳本中的 URL，再產生及解碼驗證，勿沿用舊 QR code。
