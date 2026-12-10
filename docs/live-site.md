# FocusFlow 公開展示入口

- 網站：<https://focusflow-uil8.onrender.com/>
- 管理員入口：<https://focusflow-uil8.onrender.com/admin>
- 健康檢查：<https://focusflow-uil8.onrender.com/health>
- 程式碼：<https://github.com/Jianningg/focusflow>（目前為私人儲存庫；老師需有權限才能查看）
- [展示 QR code（PNG）](../artifacts/focusflow-qr.png)／[列印用 SVG](../artifacts/focusflow-qr.svg)
- [30 秒中文配音操作影片](../artifacts/focusflow-demo-v2.mp4)

QR code 指向一般網站首頁，供教師與學生登入；不包含管理員帳密、登入 Token 或資料庫連線字串。已使用獨立條碼解碼器驗證 PNG 內容精確等於網站首頁網址，見 `artifacts/qr-evidence.json`。

## 驗收狀態 — 2026-12-10

使用者回報 Render `Deploy succeeded`，並確認管理員能登入。上線使用 PR #2 的 `0b211f6` 版本，先後處理 Atlas 來源 IP 放行及初始管理員密碼長度設定。

代理端目前的公開 HTTP 檢查被雲端環境的出網政策阻擋（CONNECT 403，未取得網站回應），因此不能宣稱代理已驗證 `/health`、網站首頁或線上三角色完整流程。已將網站的單一網域加入環境設定草稿，仍須套用至目前對話。放行後執行：

```sh
NODE_USE_ENV_PROXY=1 node scripts/verify-site.mjs
```

此檢查只讀取公開入口、程式資源及未登入的拒絕回應，不建立測試帳號、不傳送訊息。成功才產生 `artifacts/public-site-evidence.json`。管理員／教師／學生的登入與完整課程驗收另行記錄，不以 HTTP 檢查取代。

## 展示前準備

1. 管理員登入 `/admin`，在「系統管理 → 建立使用者」建立教師與學生。使用自己的唯一密碼，帳密只私下交給使用者，不寫入 GitHub 或影片。
2. 教師從一般首頁選擇教師身分登入，新增課程；加入有權展示的 YouTube 教材與人工逐字稿，將課程設為「已發布」。免費站不開啟本機影片上傳與 Whisper。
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
