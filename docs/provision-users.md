# 正式站教師與學生展示帳號

使用者已授權代建一位教師與一位學生。**2026-12-11 已在正式站建立完成**，並逐一驗證實際登入、自己的身分、課程入口及管理員名單拒絕存取；證據見 `artifacts/live-account-evidence.json`。其後展示學生已加入 3 門原創文字示範課程（2026-12-12 已封存）與 2026-12-12 發布的 3 門 [影片示範課](demo-courses.md)，影片課的 Gemini 提問與引用跳轉已驗證；其他完整功能仍未驗收。

一般操作請看 [管理員建帳與三角色指南](user-guide.md)。以下安全設定及 CLI 用於代理協助代建；使用網站表單的管理員不需要先設定 Codex 環境變數。

已建立的識別如下；example.com 為示範地址，不能接收郵件。正式密碼由工具隨機產生，僅在私密 CSV 交付，不在 README 公開。

| 身分 | Email |
|---|---|
| 教師 | `teacher.demo@example.com` |
| 學生 | `student.demo@example.com` |

## 安全設定

在本對話的雲端環境設定中填寫，不要貼在聊天、GitHub 或 Render 公開日誌：

- `FOCUSFLOW_ADMIN_EMAIL`：網站目前的管理員登入 Email。
- `FOCUSFLOW_ADMIN_PASSWORD`：目前的管理員密碼，使用已準備的個人秘密欄位，僅允許送到 `focusflow-uil8.onrender.com`。
- 套用同一網域的出網許可。此次已確認目前執行環境的網域許可與兩項綁定就緒；往後環境仍需各自確認，不把草稿或既有紀錄當作已生效的設定。

這不是修改網站的初始管理員帳密，而是授權目前工作環境使用既有管理員登入，完成已要求的建帳操作。工具不會保存管理員密碼或 Token。代理須先確認綁定狀態，再以正常代理路徑執行，不能繞過出網限制或擷取瀏覽器 session。

Render 首次啟動使用的是 `ADMIN_EMAIL`／`ADMIN_PASSWORD`。已有管理員時，改寫這些初始變數不會重設原密碼；CLI 必須使用目前有效的網站管理員帳密。

## 執行與交付

```sh
cd /workspace/focusflow
NODE_USE_ENV_PROXY=1 node scripts/provision-users.mjs
```

工具只向指定正式網站（整合測試另允許 loopback）發送請求，拒絕轉址。先登入管理員並讀取現有名單，兩個 Email 全部通過預檢才建立，遇到既有但無相符私密紀錄的帳號就停止，絕不重設、升權或覆寫別人的帳號。

隨機密碼先保存到 `.local/private/provisioned-users/accounts.json`，再逐一建立，避免途中斷線後無法交付帳密。完成後會驗證兩種角色的實際登入、自己的身分與課程入口，以及不能讀取管理員名單，再產生 `focusflow-accounts.csv`。目錄權限為 0700、帳密檔為 0600；`.local/` 不進 Git。只在全部驗證通過後，將 CSV 的私密下載連結交給使用者，不貼出檔案內容。

重跑會使用同一份私密紀錄驗證已有帳號，不改密碼、不重複新增。如果只有部分建立成功，保留私密紀錄並報告實際結果；不要刪掉紀錄再重試，也不要將部分成功描述為全部完成。代理在安全操作完成後應提醒使用者可移除本雲端的管理員秘密綁定。

README 的三個 `@focusflow.local` 公開帳號僅供本機，正式啟動會拒絕這些帳號，因此不搬到 Atlas。

## 已完成的工具驗證

`backend/test/provision-users.test.js` 使用真正的 Express 與隔離 MongoDB，驗證建立／雜湊、角色登入、私密檔案權限、重跑不重設、Email 衝突不更動資料，以及管理員登入失敗不新增帳號。這些測試不會連正式站。
