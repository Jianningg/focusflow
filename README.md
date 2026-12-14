# FocusFlow AI

**版本 v1.0（2026-12-14，正式站第一版）**

FocusFlow 是以「課程影片逐字稿」為依據的學習系統。學生看課程影片時直接提問，系統只根據該課程的教材回答，每句回答都附上來源編號，點一下就跳回影片的那個時間點。教師可以看到學生最常問哪些問題，挑一題讓 AI 做成附旁白的短篇教學影片，審核後發布給學生複習。

- 系統展示：<https://focusflow-uil8.onrender.com/>
- 系統手冊：[四技第115413組-FocusFlow AI-系統手冊.pdf](<Doc/四技第115413組-FocusFlow AI-系統手冊.pdf>)
- 版本說明：[CHANGELOG.md](CHANGELOG.md)
- 開發者：[Jianningg](https://github.com/Jianningg)（本組僅一人）

> 網站部署在 Render 免費方案，閒置一段時間後會休眠，第一次開啟約需 1 分鐘喚醒，之後就正常。

## 展示帳號

網站需要登入。首頁選「我是教師」或「我是學生」後輸入帳號。

| 身分 | Email | 密碼 |
|---|---|---|
| 教師 | `teacher.demo@example.com` | 由本組另行提供 |
| 學生 | `student.demo@example.com` | 由本組另行提供 |

展示學生已加入 3 門影片示範課（影片取自南臺科技大學開放式課程《資料庫設計》）。範例問題與操作步驟見 [示範課程說明](docs/demo-courses.md)。

## v1.0 功能

**學生**
- 課程頁左邊播放 YouTube 課程影片，右邊是課程學習助教。
- 兩種回答模式：「課程片段檢索」直接列出逐字稿原文，不使用生成式 AI；「生成式 AI」由 Gemini 以語意檢索找出相關片段，只依片段回答，並用 [1]、[2] 標註來源。
- 點來源編號，影片跳到對應時間；可展開來源原文與關鍵字。
- 找不到依據時拒答，不編造。每人每日提問 5 次，AI 失敗不扣次數。
- 精選短片牆：觀看教師發布的教學短片。通知中心、個人資料、問題回報。

**教師**
- 建立課程（草稿／發布／封存）、以 Email 或 CSV 指派修課學生。
- 貼上 YouTube 網址，由 Gemini 自動產生含時間戳的逐字稿與語意檢索資料。
- 學習熱點：統計學生實際提問，列出常見問題。
- 一鍵教學短片：選一個學生問題，Gemini 依老師教材寫成迷你課腳本（步驟、圖解、例子、小測驗），教師可修改、保留版本、審核；再由瀏覽器產生直式動畫影片，可加入 Gemini 語音旁白，或改用講課影片片段樣式。成品審核後才發布給學生，退回即取消學生存取。

**管理員**
- 從 `/admin` 登入：建立與停用帳號、搜尋篩選使用者、全站公告、查看服務狀態。

## 系統架構

| 層 | 技術 |
|---|---|
| 前端 | React 19、Vite 7、Master UI 2.4.0 |
| 後端 | Node.js、Express、Mongoose 9 |
| 資料庫 | MongoDB Atlas |
| AI | Google Gemini：YouTube 逐字稿、語意向量、引用回答、迷你課腳本、語音旁白 |
| 部署 | Render（Docker），GitHub Actions 在每個 PR 執行後端測試 |

```
frontend/focus-flow/   React 前端（學生、教師、管理員介面）
backend/               Express API、資料模型、Gemini 串接與測試
docs/                  操作指南與開發紀錄
Doc/                   系統手冊與審查文件
scripts/               本機開發、端到端測試與展示影片製作工具
```

## 本機執行

需要 Node.js 22.12 以上。

```sh
npm ci
npm run build
npm run dev -- --seed
```

前端在 `http://localhost:5173`，API 在 `4000` 埠。`--seed` 會建立本機示範資料與帳號，帳號與其他環境需求見 [開發指南](docs/development.md)。後端測試：`npm test`。

## 尚未納入 v1.0

LINE 官方帳號問答、Email 寄信（忘記密碼）、短片自動上傳 YouTube、YouTube 觀看進度同步。程式中已有部分實作，但尚未接上真實服務完成驗收，因此正式站不開放。逐項狀態見 [需求驗收對照](docs/acceptance.md)。

## 文件

| 文件 | 內容 |
|---|---|
| [操作指南](docs/user-guide.md) | 管理員、教師、學生的操作步驟 |
| [學習熱點與教學短片](docs/teaching-flywheel.md) | 教師端熱點、腳本、短片流程 |
| [示範課程說明](docs/demo-courses.md) | 正式站示範課與範例問題 |
| [需求驗收對照](docs/acceptance.md) | 系統手冊 FR-01～FR-23 的實作狀態 |
| [文件總覽](docs/README.md) | 其餘部署、開發與過程紀錄 |
