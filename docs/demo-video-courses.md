# 影片示範課程（取代原文字示範課）

2026-12-11 使用者決定：以 3 支南臺科大開放式課程影片各建一門示範課程，原本 3 門文字示範課改為**封存**（保留資料，學生看不到，可改回發布）。

**尚未執行。** 需先完成 `docs/deployment.md`「啟用影片＋AI 主線」的設定與 Manual Deploy，否則正式站無法自動產生逐字稿。

## 新課程

| 課程名稱 | YouTube | 範例問題（待逐字稿產生後依實際內容調整） |
|---|---|---|
| 示範｜資料庫系統概觀 | [m1b_UbUKcng](https://www.youtube.com/watch?v=m1b_UbUKcng)（《STUST OCW》資料庫設計 1-1） | 什麼是資料庫管理系統？ |
| 示範｜資料架構的發展 | [jSlvVW8X6TE](https://www.youtube.com/watch?v=jSlvVW8X6TE)（《STUST OCW》資料庫設計 1-2） | 資料架構經歷了哪些發展？ |
| 示範｜SQL 資料庫語言 | [jh3mm9RMSSI](https://www.youtube.com/watch?v=jh3mm9RMSSI)（《STUST OCW》資料庫設計 4-1） | SQL 是什麼？ |

每門課的說明欄都要放來源標示（授權見 [第三方聲明](third-party/stust-ocw-notice.md)）：

> 影片來源：南臺科技大學開放式課程《資料庫設計》，依 Creative Commons BY-STUST 授權嵌入播放；逐字稿由 FocusFlow 以 Whisper 自動產生，可能有辨識錯誤。

## 操作步驟（部署完成後，約 5 分鐘）

教師帳號 `teacher.demo@example.com` 登入正式站，每門課重複 1～5：

1. 「新增課程」：填課程名稱與上面的來源說明，先存成草稿。
2. 進入課程 →「教材與名單管理」→「YouTube 自動逐字稿」：影片標題填單元名稱，貼上 YouTube 網址，按「開始處理」。
3. 等「教材處理狀態」變「已完成」（GitHub Actions 約數分鐘；頁面每 15 秒自動更新）。失敗時看錯誤訊息；YouTube 下載被擋的備案見部署指南。
4. 修課名單加入 `student.demo@example.com`。
5. 課程設定改為「已發布」。

全部完成後，把 3 門舊課程（ID `6b1bab36204b625f095588aa`、`6b1bab3b204b625f095588b9`、`6b1bab40204b625f095588c8`）的狀態改為「封存」。

## 驗收

學生帳號用 Gemini 模式各問一題：回答需標示「語意檢索」、附引用，點引用後影片跳到對應時間點。每日提問上限 5 次，不重設配額。結果另寫入 `artifacts/` 證據檔，再更新 `docs/demo-courses.md` 與 HANDOFF。新的展示影片也用這 3 門課錄製。
