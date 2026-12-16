# FocusFlow 開發交接

最後更新：2026-12-16

這份文件記錄專案目前進度與接下來要做的事，每完成一個階段就更新。過去各階段的詳細紀錄可從 Git 歷史查閱。

## 目前版本

**v1.0**：正式站 <https://focusflow-uil8.onrender.com/> 第一版，內容見 [CHANGELOG](../CHANGELOG.md)。

- 部署：Render 免費方案（Docker），資料庫 MongoDB Atlas。自動部署關閉，合併後要在 Render 手動部署。
- AI：Google Gemini，用在 YouTube 逐字稿、語意檢索、引用回答、迷你課腳本與語音旁白。
- 測試：GitHub Actions 在每個 PR 執行後端測試（`npm test`）。

## 已完成

- 三種身分（學生、教師、管理員）的帳號、登入與權限控管。
- 課程、修課名單、YouTube 影片教材與 Gemini 自動逐字稿；3 門影片示範課已在正式站發布。
- 課程問答：原文檢索與 Gemini 兩種模式、[1]、[2] 引用、點引用跳到影片時間、無依據拒答、每日額度。已在正式站驗證。
- 教師學習熱點與一鍵教學短片：Gemini 迷你課腳本、動畫影片、Gemini 語音旁白、講課片段樣式、審核後發布到學生短片牆。已在正式站驗收。
- 2026-12-14：repo 文件整理為 v1.0 審核版；舊參考 PDF 已移出 repo 並從 Git 歷史清除。
- 2026-12-14：Repository 已公開；GitHub Release [v1.0.0](https://github.com/Jianningg/focusflow/releases/tag/v1.0.0) 已發布。
- 2026-12-14：依開發者要求刪除不必要的說明檔（過程紀錄、上線紀錄、帳號建立說明、展示影片腳本、設計／計畫／審查紀錄），只保留操作、部署、開發與驗收文件。

## 進行中

- 期末報告（2026-12-17）準備：填寫課程 Google 表單（個人 GitHub、Repository、展示網址、30 秒影片網址）。
- 2026-12-16：期末報告現場展示腳本與問答準備已依 v1.0 功能更新，補上學習熱點、一鍵 AI 教學影片、Gemini 語音旁白與影片儲存相關問答（私人文件，不放 repo）。
- 30 秒介紹影片：直式、含 Gemini 旁白的版本已完成，已上傳 YouTube：<https://youtube.com/shorts/GGpbJFGUB60>（已寫進 README）。製作腳本在 `scripts/promo-v2/`：`lines.json` 旁白台詞、`voice.mjs` 產生 Gemini 語音（需環境變數 `GEMINI_API_KEY`）、`compose2.py` 合成畫面與音效；影片只放正式站已上線的功能。

## 下一步

1. 期末表單四項填好送出（四個網址都已備齊）。
2. 報告前一天用學生帳號把現場要問的題目先問一次，讓回答進入常見問題快取，當天展示較快也較穩。
3. 報告前 5 分鐘先開一次正式站，喚醒 Render 免費方案（冷啟動約 1 分鐘）。

## 尚未納入 v1.0

- LINE 官方帳號問答：綁定與 Webhook 已有程式與本機測試，官方帳號端到端未驗收。
- SMTP 寄信（忘記密碼）：程式已寫，正式站未設定。
- 短片自動上傳 YouTube、退回改私人：OAuth 流程未接通。
- YouTube 觀看進度同步與 80% 完成紀錄（本機影片已支援）。
- 正式站未做：部署後資料保留、Atlas 備份還原、壓力測試。

逐項需求狀態見 [需求驗收對照](acceptance.md)。

## 待開發者本人處理

- Render：之後若有程式更新，合併後到 Render → focusflow → Manual Deploy → Deploy latest commit。
- 填寫並送出期末 Google 表單。
