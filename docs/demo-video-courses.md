# 影片示範課程：建立紀錄

2026-12-11 使用者決定：以 3 支南臺科大開放式課程影片各建一門示範課程，取代原本 3 門文字示範課。舊課只**封存**（保留資料，學生看不到，可改回發布），不刪除。

**目前狀態（2026-12-12）：3 門影片課已完成轉錄並發布，學生提問與引用跳轉已在正式站驗證。舊 3 門文字課已於同日封存（未刪除）。** 學生怎麼使用、範例問題與限制見 [正式站示範課程](demo-courses.md)。

## 課程與 ID

| 課程 | 課程 ID | 影片 ID | YouTube |
|---|---|---|---|
| 示範｜資料庫系統概觀 | 6b1c26831eea982bdddd5a54 | 6b1c26841eea982bdddd5a55 | [m1b_UbUKcng](https://www.youtube.com/watch?v=m1b_UbUKcng)（《STUST OCW》資料庫設計 1-1） |
| 示範｜資料架構的發展 | 6b1c26851eea982bdddd5a56 | 6b1c26861eea982bdddd5a57 | [jSlvVW8X6TE](https://www.youtube.com/watch?v=jSlvVW8X6TE)（《STUST OCW》資料庫設計 1-2） |
| 示範｜SQL 資料庫語言 | 6b1c26871eea982bdddd5a58 | 6b1c26891eea982bdddd5a59 | [jh3mm9RMSSI](https://www.youtube.com/watch?v=jh3mm9RMSSI)（《STUST OCW》資料庫設計 4-1） |

每門課的說明欄放了來源標示（授權見 [第三方聲明](third-party/stust-ocw-notice.md)）：

> 影片來源：南臺科技大學開放式課程《資料庫設計》，依 Creative Commons BY-STUST 授權嵌入播放；逐字稿由 FocusFlow 以 Gemini 自動產生，可能有辨識錯誤。

## 實際做法

1. Render 設定 `EXTERNAL_PIPELINE=gemini`、`GEMINI_MODEL=gemini-3.5-flash`，由使用者按 Manual Deploy。網站自己請 Gemini 讀 YouTube 網址產生逐字稿與向量，不用下載影片，也不用 GitHub Actions。（GitHub Actions 版本因 YouTube 擋機房 IP 而失敗，程式保留但正式站沒用。）
2. 教師帳號 `teacher.demo@example.com` 為每支影片建課（先存草稿），在「教材與名單管理」→「YouTube 自動逐字稿」填影片標題、貼 YouTube 網址，按「開始處理」。
3. 等「教材處理狀態」變「已完成」，教材類型顯示「Gemini 自動逐字稿」。
4. 修課名單加入 `student.demo@example.com`，課程改為「已發布」。
5. 學生帳號在 3 門課各用 Gemini 模式問一題，確認回答標示「語意檢索」、附引用、點引用跳到時間點。結果寫在 [live-video-courses-evidence.json](../artifacts/live-video-courses-evidence.json)。

之後又部署了 3 個修正：PR #12（Gemini 回答長度上限，修廣泛問題 503；正式站尚未重測）、PR #13（引用改為 [1]、[2] 編號，助教標頭依模式顯示）、PR #14（引用按鈕排成一列）。

## 還沒做

- 重錄展示影片：腳本與步驟見 [展示影片錄製腳本](demo-video-script.md)。
- SQL 影片逐字稿時間偏晚（最後一段標到 3:25，影片實長 2:43）：PR #15 新增教師修改段落時間的功能，合併並部署後再校正。

舊 3 門文字課（ID `6b1bab36204b625f095588aa`、`6b1bab3b204b625f095588b9`、`6b1bab40204b625f095588c8`）已封存。要還原時，教師進入該課「課程設定」，把「發布狀態」改回「已發布」，按「儲存設定」。
