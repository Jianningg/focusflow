# FocusFlow 與教師示範影片比較（2026-12-13）

## 結論

目前版本已能展示「YouTube 課程影片 → 自動逐字稿 → embedding 語意檢索 → Gemini 回答 → 引用跳回影片」。與教師介紹影片相比，最明顯差距是**教師提問熱點／常見問題工作台、完整腳本版本操作，以及一鍵產出直式短片**；LINE 則已有基礎程式，但尚無官方帳號端到端驗收。不能再沿用舊版「只有文字匹配、沒有 embeddings／真實 AI 問答」的結論。[S1] [S2] [S3] [S4] [S5]

本次不給完成度分數：教師網站沒有公開配分規則，宣傳影片也不足以證明每個畫面背後的正式服務都已接通。比較會分開「影片呈現的體驗」、「目前原始碼」、「已有正式站證據」。

## 比較基準與證據界線

- 教師來源：Kenneth Lee 官方網站 `#focusflow` 區段；固定版本為 `KennethWYLee/KennethWYLee.github.io@b3922a2c85b537dcb12870e7659dd1e78d77c923`。網站文字列出影片提問、回跳講解片段、LINE、教師查看常問問題、製作及審核發布短片。[T1]
- 教師影片：網站直接連結的 `assets/media/focusflow-promo-vertical.mp4`，28 秒、1080×1920；本次實際檢視抽樣畫面（約 0、4、8、12、15、16、20、22、24 秒），不是只憑影片標題推測功能。以下時間是約略畫面位置，不宣稱已稽核其後端。[T2]
- 系統來源：遠端 `main@0276b170d17a489c6d01a24d43e33481a38bcab4`（PR #17 合併後）之唯讀快照 `/tmp/focusflow-current-0276`。工作目錄原本的本機 HEAD 為 `6440590`，較舊，未拿它當最新版本。
- 正式站行為：主要依 2026-12-12 已保存的影片課驗收紀錄；**本次沒有重新登入、扣提問額度、重跑模型或測試**。已合併程式不等於每項都重新驗證過部署。[S1] [S2]
- 本次僅讀取公開健康檢查（`checkedAt:2026-12-13T09:19:38Z`）：HTTP 200、`stage:production`、`database:connected`；Gemini `configured:true/available:null/configured_unverified`；YouTube API、YouTube OAuth upload、LINE、SMTP 均 `configured:false/available:false/unconfigured`。此檢查不需要登入、不扣提問次數；回應只能證明當下設定及資料庫狀態，不能取代登入後功能驗收。[L1] [S20]
- `docs/HANDOFF.md` 第 16 行明說，最上方「最新狀態」優先，其後為部分過時的歷史紀錄。舊的 6/10 估算及「全數服務未設定」不可直接套到新版。[S1]

## 教師影片逐項對照

| 教師畫面／官方說明 | 目前系統 | 判斷與差距 |
|---|---|---|
| 約 4 秒：「回答附上老師原話」，回答下方直接列原文卡、關鍵字高亮、「最相關」及「在 1 部影片找到 3 段相關講解」。[T2] | Gemini 回答與引用已重新編號；引用按鈕顯示編號、起迄時間與影片標題，點擊後才在播放器下方顯示原文。[S2] [S6] [S21] | **引用核心已具備，來源呈現仍有差距。** 尚無同樣的回答下方原文卡、關鍵字高亮、最相關標示及影片／命中片段數摘要；不是缺少引用功能。 |
| 約 8 秒：「點一下，跳到那一段」。[T2] | 引用處理會更新本機播放器時間，或 YouTube embed 的 `start`；既有正式證據記錄 00:56 引用跳到 `?start=56`。[S2] [S7] | **核心已具備並有正式證據。** 精準度受逐字稿時間戳品質影響，不能把跳轉成功等同逐字稿對齊完全準確。 |
| 約 12 秒：「LINE 掃碼也能問」；畫面同時明寫「本機 LINE 模擬器」，回答有可點課程／影片／時間連結。[T2] | 已有一次性綁定碼、官方帳號連結、驗簽、課程列表／切課、共用問答及配額。現有 LINE 來源輸出為文字秒數，沒有影片時間連結；設定頁沒有掃碼 QR。[S8] [S9] | **部分完成。** 應補綁定 QR、可回網站對應片段的連結及實際官方帳號驗收。教師影片展示模擬器，亦不能作其真實 LINE Messaging API 通線的證明。 |
| 約 14–15 秒：「學生卡在哪，一眼看到」，以引用片段統計的分段熱圖；可選色塊預覽影片，畫面有影片共 11 次、選取片段 8 次提問。官方文字另說教師可查看常問問題。[T1] [T2] | 有對話／FAQ 資料與教師基本總數統計；沒有引用片段熱圖。腳本路由要求教師手動輸入 `topic`，直接抓課程片段生成，沒有從學生常問問題彙整候選主題的已完成流程。[S10] [S11] [S23] | **主要缺口。** FAQ 快取與總提問數不等於教師的問題熱點工作台。需加入影片／片段引用次數、色塊預覽，再接候選主題及後續腳本。 |
| 約 16 秒：「常見問題變短片腳本」，有版本下拉、複製完整腳本、退版／重新生成、放棄主題。[T2] | 有證據凍結、Gemini 腳本生成、核准／要求修訂及依備註重新生成；模型以單一 `text` 和遞增 `version` 儲存，修訂會覆寫文字。[S10] [S12] | **部分完成。** 版本衝突保護已寫；可查詢／切換的完整歷史、複製及放棄主題體驗尚未等齊。真實腳本生成也未列為正式站驗收完成。[S3] |
| 約 20 秒：「一鍵生成短片」，展示直式成品。[T2] | 系統要求教師確認「外部製作、素材權利、AI 揭露」，提交既有 YouTube 連結，再審核／發布；前端也明示成品須在外部製作。沒有把腳本直接渲染成影片的產品路由。[S13] [S24] | **教師影片最明確的新差距。** 若以該影片為目標，需新增腳本→素材／字幕→直式影片→預覽／下載的產製流程。現有 `demo-v3` 是交付展示動畫工具，並非課程產品內的短片生成按鈕。[S14] |
| 約 22 秒：「老師審核才公開」，成品確認畫面分「審核影片→確認送出」，按「確認通過並公開」後進學生教學短片牆。[T1] [T2] | 有 submitted／approved／published／rejected 狀態、版本檢查及已核准腳本檢查；成品檔案上傳 YouTube、退回自動改私人及通知仍未接完整。[S3] [S13] | **部分完成。** 目前可描述成「既有影片連結的審核骨架」，不能說已完成一條真實成品產製與發佈鏈。教師畫面也只證明示範中的審核體驗，未證明真實 YouTube 上傳。 |

## 與舊評估相比，已經補上的主線

1. **真實 embeddings 已存在。** `embeddings.js` 呼叫 Gemini `batchEmbedContents`，預設 768 維；課程片段與問題分別使用 document/query task type。問答在課程片段具備向量時走前 15 段語意檢索，否則仍可走原文文字檢索。[S4] [S5]
2. **Atlas Vector Search 與向量檢索要分開說。** 已有 `$vectorSearch` 程式分支；未啟用時改在程序內算 cosine。現有文件明示 Atlas 索引尚未建置驗收，因此能說「已做 embedding 語意檢索」，不能說「Atlas Vector Search 已驗收」。[S3] [S5]
3. **相似 FAQ 已補上。** 無對話歷史的新問題可依同課程、同來源 revision、同模式及相似度預設 ≥0.95 重用快取；拒答不快取。正式站三題中一題記錄為相似 FAQ 命中，另外兩題未命中快取。這不等於已做教師端的常問問題分析。[S2] [S11]
4. **正式影片轉錄採 Gemini，不是 Whisper。** `EXTERNAL_PIPELINE=gemini` 會讓服務直接送 YouTube URL 給 Gemini；目前有三支影片轉錄及發布的正式紀錄。Whisper 程式與外部回報流程仍保留，並有本機真實模型跑通的紀錄，正式免費站 `WHISPER_ENABLED=0`。教師介紹影片本身沒有揭示轉錄引擎，不能只因引擎不同就判定體驗不符。[S1] [S2] [S3] [S15]

## 仍需分開追蹤的限制

| 範圍 | 已有能力 | 尚缺／尚未證明 |
|---|---|---|
| 問答可靠性 | 真實 Gemini 問答與引用跳轉；失敗退款；90 秒預設逾時；輸出額度已改 8192。[S2] [S6] | 「資料庫系統有哪些優點？」曾兩次 503；修正已部署的描述存在，但該問題未留正式重測通過證據。[S1] [S2] |
| 時間戳 | 教師可修改段落時間；更新會清除相關 FAQ，避免舊時間快取。[S16] | Gemini 是估計時間。SQL 原紀錄最後到 205.5 秒，但影片實長 163 秒；最新交接稱已等比例校正。這是人工校正紀錄，不能擴張為所有影片皆已自動驗證精準。[S1] [S2] [S15] |
| 觀看進度 | 後端有位置保存、80% 完成；本機 `<video>` 會保存進度。[S17] | UI 明示 YouTube 播放進度尚未同步；正式示範課使用 YouTube，不能聲稱其 80% 完成追蹤已可用。[S17] |
| 通知 | 未讀數、個別／全部已讀、管理員公告、影片完成通知已有程式。[S18] | 成品退回通知尚未自動接通；各種通知的正式端到端驗收不能以路由存在替代。[S3] |
| 管理 | 使用者建立、停用、搜尋篩選、基本統計及服務狀態頁。[S19] | 完整近期事件稽核與所有管理欄位 UI 未齊；SMTP 真實寄信仍未驗收。教師宣傳影片未涵蓋此部分，應列為手冊／維運差距，不是影片直接證明的扣分項。[S3] |
| 外部服務狀態 | `/health`／管理頁分辨未設定與已設定。[S20] | `configured_unverified` 只代表環境變數存在，`available` 仍為 null；不會真的呼叫服務。本次公開檢查 Gemini 已設定，其餘四類外部整合未設定；Gemini 先前 3 題成功仍須以 S2 的時點及範圍理解。[L1] |

## 教師影片與原系統手冊的範圍不同

原手冊 FR-22 寫明短影音在系統外製作，系統不提供自動剪輯或渲染；教師新影片則呈現「一鍵生成短片」。因此：若本次目標是**對齊教師網站這支影片**，自動短片生成應列為新增差距；若目標是**原手冊驗收**，它不是原 FR-22 的必要功能，反而應先完成既有成品上傳、審核、退回改私人等流程。兩個基準不能混為一個完成率。[T2] [M1] [S3]

建議實作順序：先把教師提問熱點接到候選主題及腳本版本；接著依影片目標完成直式短片產製與預覽，再接審核發布；LINE 綁定／時間連結與真實服務驗收可另成一條工作線。既有問答主線則先重測曾失敗的廣泛問題與引用時間精度，保留成功、失敗與配額證據。

## 原始來源

[T1]: https://github.com/KennethWYLee/KennethWYLee.github.io/blob/b3922a2c85b537dcb12870e7659dd1e78d77c923/index.html#L275-L285
[T2]: https://raw.githubusercontent.com/KennethWYLee/KennethWYLee.github.io/b3922a2c85b537dcb12870e7659dd1e78d77c923/assets/media/focusflow-promo-vertical.mp4
[L1]: https://focusflow-uil8.onrender.com/health
[S1]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/docs/HANDOFF.md#L3-L16
[S2]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/artifacts/live-video-courses-evidence.json#L1-L27
[S3]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/docs/acceptance.md#L25-L70
[S4]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/embeddings.js#L3-L78
[S5]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/retrieval.js#L4-L40
[S6]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/ai-provider.js#L3-L154
[S7]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/CourseLearning.jsx#L137-L158
[S8]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extensions.js#L672-L763
[S9]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/AccountPanels.jsx#L182-L245
[S10]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extensions.js#L173-L253
[S11]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/learning.js#L350-L460
[S12]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extension-models.js#L20-L50
[S13]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extensions.js#L255-L319
[S14]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/docs/demo-video-script.md#L15-L23
[S15]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/transcribe-gemini.js#L3-L123
[S16]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/learning.js#L710-L766
[S17]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/CourseLearning.jsx#L111-L135
[S18]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extensions.js#L546-L596
[S19]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/Admin.jsx#L18-L390
[S20]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/providers.js#L184-L215
[S21]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/CourseLearning.jsx#L458-L492
[S24]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/frontend/focus-flow/src/components/AccountPanels.jsx#L617-L641
[S23]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/backend/src/extensions.js#L503-L543
[M1]: https://github.com/Jianningg/focusflow/blob/0276b170d17a489c6d01a24d43e33481a38bcab4/Doc/四技第115413組-FocusFlow%20AI-系統手冊.pdf

- M1 具體定位：原手冊印刷頁 44（PDF 實體頁 56），FR-22；本機抽取 `/tmp/focusflow-original-manual.txt` 第 1944–1949 行。PDF 的不自動剪輯／渲染限制與教師影片的一鍵短片並存，故本筆記分開比較。
- S21 的點擊後原文另見同一檔案第 318–323 行；按鈕本身只有編號、時間與標題，沒有來源原文卡。
- S17 的 YouTube 未同步文字另見同一檔案第 379–380 行；80% 後端條件見 `backend/src/learning.js:781–819`。
- 說明紀錄的時點差異：S2 第 15、26 行仍記錄 SQL 校正前時長、文字課尚未封存；S1 第 10、12 行更新為已校正／已封存。最新交接優先，原 evidence 保留為歷史事實，不改寫。

## 後續實作

本文件記錄實作前的比對結果。其後新增學習熱點、版本工作台、原文複習影片與 QR，現況及驗證邊界請以 [短片操作指南](../teaching-flywheel.md) 和 [逐項驗收](../acceptance.md) 為準；不回寫老師影片中的觀察結果。
