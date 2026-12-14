# 展示影片（2026-12 版）

成片約 1 分 36 秒，1920×1080，只有字幕與輕音效（點擊聲、完成提示音），沒有旁白。2026-12-12 使用者聽過三種本機合成語音後決定不用旁白。成片放在專案共用檔案 `demo-video/focusflow-demo-2026-12.mp4`，不進 Git。

## 影片內容

1. 片頭：FocusFlow AI，有疑問，直接回到課程找答案。
2. 教師在「教材與名單管理」→「YouTube 自動逐字稿」填標題、貼網址，按「開始處理」。
3. 「教材處理狀態」出現「Gemini 自動逐字稿」與「已完成」（等待畫面已加速，字幕註明實際約需幾分鐘）。
4. 學生打開課程，在「回答模式」選生成式 AI，標頭顯示「生成式 AI 回答（Gemini）」。
5. 學生問「什麼是資料庫管理系統？」，回答用 [1]、[2]、[3] 標出處，下方引用有相同編號與時間。
6. 點 [1]，播放器跳到 00:45 開始播放。
7. 片尾：提問・核對來源・回到影片。

## 這支影片是怎麼做的（要誠實說明的地方）

- **不是正式站畫面。** 在雲端環境用本機 MongoDB 跑同一份程式，介面、流程、引用重新編號都是真的程式在跑。
- **教材影片是自製的投影片影片**（`scripts/demo-v3/lecture.json` 的 7 段內容），不是南臺 OCW 影片。播放器是本機替代頁，因為錄影環境連不到 YouTube。
- **Gemini 回應是預先寫好的模擬資料**（`scripts/demo-v3/mock-gemini.mjs`）：逐字稿、向量與回答都由這個檔案回傳，沒有呼叫真的 Gemini。
- 片頭、片尾與畫面上方都標示「示範環境・模擬資料」。
- 沒有用到正式站帳號、密碼或提問額度。

正式站的真實行為以 [正式站示範課程](demo-courses.md) 與 `artifacts/live-video-courses-evidence.json` 為準。

## 重新產生影片

需要：Docker（會拉 `mongo:7.0`）、Xvfb、FFmpeg、Python 3＋Pillow、Noto Sans CJK 字型、Playwright Chromium，以及已執行 `npm ci` 與 `npm run build`。

```sh
bash scripts/demo-v3/run.sh
```

完成後成片在 `.local/demo-v3/focusflow-demo.mp4`。腳本每次都會清空本機示範資料庫 `ffdemo` 再重建，不會碰正式站或其他資料庫。

| 想改什麼 | 檔案 |
|---|---|
| 字幕文字、片頭片尾、音效位置 | `scripts/demo-v3/build.py` |
| 操作順序、停留時間、放大倍率 | `scripts/demo-v3/record.cjs` |
| 教材投影片內容與逐字稿 | `scripts/demo-v3/lecture.json` |
| 模擬的 AI 回答 | `scripts/demo-v3/mock-gemini.mjs` |

## 30 秒版

成果報告用的短版，30 秒，同樣只有字幕與輕音效。成片放在專案共用檔案 `demo-video/focusflow-demo-30s-2026-12.mp4`。內容依序是：老師貼 YouTube 網址並按「開始處理」、處理完成、學生選生成式 AI 模式、提問、回答出現 [1] [2] [3]、點 [1] 影片跳轉。等待畫面都加速，片頭片尾與畫面上方一樣標示「示範環境・模擬資料」。

它用同一份錄影素材剪成，先跑完 `run.sh`，再執行：

```sh
cd .local/demo-v3 && python3 ../../scripts/demo-v3/build30.py
```

成片在 `.local/demo-v3/focusflow-demo-30s.mp4`。要改哪一段保留、加速倍率或字幕，編輯 `scripts/demo-v3/build30.py` 開頭的 `P` 與 `SUB`。

## 改用正式站真實錄影（備案）

若之後需要正式站的真實畫面：先開好網站（Render 休眠需等喚醒），**登入後才開始錄影**避免拍到密碼；用「示範｜資料庫系統概觀」示範跳轉；先按「＋ 新對話」，問一個沒問過的問題（舊問題可能拿到 [S11] 格式的快取回答）；SQL 那門課的時間已校正但仍是估計值，示範跳轉優先用「資料庫系統概觀」。錄影會用掉展示學生 1～2 次提問額度。
