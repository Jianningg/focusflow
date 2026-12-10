# FocusFlow AI

依 `Doc/四技第115413組-FocusFlow AI-系統手冊.pdf` 建置，其他 PDF 僅參考。

**目前是未完成的開發基礎，不能正式部署或宣稱完整系統完成。**

## 環境

Node.js 22.12+（本機使用 24.22）、npm、Chromium。MongoDB 7.0.24 由官方下載，使用正常 TLS 與套件的 MD5 驗證，不繞過網路限制。

```sh
npm ci --cache /workspace/.npm-cache
npm run dev
```

`npm run dev` 啟動真正的本機 MongoDB（loopback、WiredTiger）、Express 4000 與 Vite 5173。MongoDB 資料與隨機 JWT 密鑰留在忽略的 `.local/`；程序不會在下次雲端工作階段自動存活。中斷時停止自己啟動的程序。不要用另一個 worktree。

目前雲端 CONNECT 403 阻擋 `fastdl.mongodb.org`，**尚未成功啟動整套服務**。已儲存網路設定草稿，需在環境設定檢閱、儲存及發布後重試。儲存草稿不代表已生效。不要用記憶體假資料冒充 MongoDB 驗收。

只看已完成的登入介面可使用 `npm run dev -w frontend/focus-flow`；沒有後端時表單會顯示服務未啟動。

## 驗證

```sh
node --test backend/test/http.test.js backend/test/policy.test.js backend/test/review.test.js
npm test
npm run build
# 先啟動前端，且尚未啟動 API，驗證不可用錯誤提示
node scripts/browser.mjs
npm audit --omit=dev
```

完整 `npm test` 包含隔離真實 MongoDB HTTP 整合測試；目前下載遭擋，不是通過。其餘驗收見 [驗收狀態](docs/acceptance.md)。瀏覽器腳本目前驗證登入表單、不可用提示、手機寬度，**尚非完整產品 E2E**。

## 現有程式

- `backend/src/auth.js`：學生註冊、角色登入、JWT、資料修改；原子鎖定修正仍需資料庫驗證。
- `backend/src/courses.js`：課程清單、建立、更新、教師指派與撤銷學生。
- `backend/src/policy.js`：課程授權、50 字限制、原文證據搜尋、合法影片狀態轉換。
- `frontend/focus-flow`：繁體中文響應式登入、註冊、課程工作台與課程表單；管理員入口拒絕非管理員。
- `scripts/dev.mjs`：本機啟動與持久化；尚待解除下載限制後端到端驗證。

影片播放器、問答 API／配額、批次處理、通知、LINE、短影片審核、回報、AI Pipeline 與正式外部 adapters 尚待完成。教師／管理員帳號初始化尚待實作。畫面破折號代表尚無統計，不是虛構數值。

尚未產出約 30 秒功能操作影片，也尚未公開上線或推送本次提交。影片將在真實功能流程完成驗收後錄製，不能用目前的登入頁或靜態動畫替代。
