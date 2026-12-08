# 重訓紀錄網頁（Workout Log）

個人重訓紀錄與統計 App。純靜態前端（HTML／CSS／JS），部署在 **Vercel**；後端是 **Google Apps Script JSON API**，資料存在自己的 Google 試算表「重訓紀錄」，和手機 AppSheet 共用同一份資料。推播通知走 **Firebase Cloud Messaging**（只用來發通知，資料不放 Firebase）。

👉 **線上網頁**：https://mck-workout-log.vercel.app/

> 2026-12-08（v2.5.0）起從 GitHub Pages 搬到 Vercel。舊網址 https://mckkkjese.github.io/workout-log/ 仍會部署同一份程式，但只會跳出搬家說明。

---

## 系統架構
- **前端（Vercel）**：[index.html](./index.html) 單頁 App＋[sw.js](./sw.js) service worker（cache-first 秒開、處理推播）。連 GitHub repo，**push 到 `main` 就自動部署**。
- **後端 API（Google Apps Script）**：
  - [apps-script/Code.gs](./apps-script/Code.gs)：`doGet` / `doPost` JSON API，讀寫試算表，可選設 `API_TOKEN`。
  - [apps-script/Notify.gs](./apps-script/Notify.gs)：推播通知；每 15 分鐘排程檢查要發什麼。
  - [apps-script/appsscript.json](./apps-script/appsscript.json)：時區與權限（含 `firebase.messaging`）。
- **資料庫（Google Sheets）**：`重訓紀錄` 試算表（`推日紀錄`、`拉日紀錄`、`腿日紀錄`、`訓練紀錄`、`動作`、`設定`、`身體狀況`、`通知`、`通知紀錄`）。
- **推播（Firebase）**：專案 `workout-log-87fe7`（免費 Spark 方案），只用 Cloud Messaging；Apps Script 用自己的登入身分呼叫，不需要金鑰檔。

---

## 目前功能

### 底部導覽列（首頁｜重量｜▶ 開始健身｜日記｜其他）
- **首頁**：本週進度圓環、本月出勤率與 Emoji 等級、突破紀錄（各訓練日連續突破、最近突破）、各動作最大重量、上次訓練／連續達標、身體狀況、本月出勤日曆、近期訓練日記。訓練進行中時最上面顯示「進行中」卡片。支援往下拉重新整理。
- **重量**：推／拉／腿切換，看上次熱身、⭐正式、⭐突破重量與最強、最近升降。
- **▶ 開始健身**：選推／拉／腿後開始計時，進入全螢幕記錄頁。
  - 每個動作四列：熱身／正式 1／正式 2／第 3 組（可切「正式｜突破」），每列 −／＋ 微調（0.5 kg）並打 ✓。
  - 重量預設帶上次的數字；「今天沒做」可略過；最後有腹肌（羅馬椅抬腿）與選填身體狀況。
  - 邊練邊自動存草稿，網頁被關掉也不會不見；儲存瞬間完成，沒網路會先存手機、之後自動上傳。
  - 練到一半，中間按鈕會變成訓練日顏色並顯示計時。
- **日記**：本週每天標記、下次建議練什麼、本月出勤率與日曆、近 6 個月結算、近 8 週長條圖。
- **其他**：
  - **訓練紀錄**／**身體狀況**：新到舊列出，可修改、刪除；身體狀況有近 30 天統計與疲勞趨勢圖。
  - **動作管理**：新增動作、修改名稱／部位／預設重量。
  - **雜項**：通知設定、奶茶色／深色模式、手動同步、進階連線設定。

### 推播通知（v2.4 起）
- 在「其他 → 雜項 → 通知」開啟（iPhone 要先「加入主畫面」並從主畫面圖示打開，iOS 16.4 以上）。
- 會提醒的事：
  - 練到一半滑出 App：告訴你還在記錄中。
  - 開始超過 2 小時、或放到隔天還沒儲存。
  - 早上提醒這週還缺哪天、今天練什麼；傍晚還沒練時提醒。
  - 本週達標、連續達標、連續突破、很多天沒練。
  - 每月 1 號結算上個月；有新版本。
- 可以設定：
  - 每一類都能單獨開關。
  - 早上／傍晚提醒時間、安靜時段可以自己改，也可以暫停幾天。
  - **自訂提醒**：自己設時間、星期幾和提醒文字，可選「今天練過就不提醒」。
- 每則通知的發送結果記在試算表「通知紀錄」分頁。完整規劃見 [通知計畫書.md](./通知計畫書.md)。

### 外觀與更新
- 米奶茶色系（背景 `#F2EDE6`、卡片 `#F9F6F1`、主色咖啡 `#9A6B4F`），標題思源宋體、內文思源黑體，圖示一律線條 SVG，支援深色模式。
- PWA：[manifest.json](./manifest.json) 與奶茶色漸層的 `🏋🏻` 主畫面圖示，加入主畫面後像獨立 App 一樣開啟。
- **秒開**：網頁本身用手機裡存的版本（cache-first），資料先用快取畫面，背景再抓最新。
- **新版提示**：背景檢查 [version.json](./version.json)，有新版時跳出卡片並列出新增了什麼，按「更新」才換版。頁面最下方顯示版本號與更新時間。

---

## 專案檔案結構
```text
├── index.html             # 前端主程式（HTML + CSS + JS）
├── sw.js                  # Service worker：cache-first 秒開、推播顯示與點擊
├── version.json           # 版本號與更新說明（新版提示用）
├── manifest.json          # PWA 設定檔
├── apple-touch-icon.png   # iOS 主畫面圖示 (180x180)
├── icon-192.png           # PWA 圖示 (192x192)
├── icon-512.png           # PWA 圖示 (512x512)
├── .vercelignore          # 不部署到 Vercel 的檔案（apps-script、md）
├── apps-script/
│   ├── Code.gs            # 後端 API
│   ├── Notify.gs          # 推播通知與排程
│   └── appsscript.json    # Apps Script 設定與權限
├── 通知計畫書.md           # 通知規劃（全部類別與規則）
├── README.md              # 專案說明
└── CLAUDE.md              # AI 協作記憶檔
```

---

## 開發與部署

### 本機預覽
```bash
python3 -m http.server 8771
```
用瀏覽器開 `http://localhost:8771`。測試時先把 localStorage 的 `gym_api_url` 設成假網址，才不會寫進真的試算表。

### 更新前端
1. 修改 `index.html` 時，同步更新裡面的 `APP_VERSION`／`APP_UPDATED`，並在 `version.json` 最前面加一筆白話的更新說明。
2. 改到 `sw.js` 或新增網頁要用的檔案時，同步更新 `sw.js` 的 `SHELL` 和 `index.html` 的 `SHELL_FILES`。
3. `git push` 到 `main`，Vercel 會自動部署。

### 更新 Google Apps Script 後端
1. 打開 Apps Script 專案「重訓儀表板」，把 `apps-script/` 裡改過的檔案貼到對應檔案（`Code.gs` → `程式碼.gs`、`Notify.gs` → `Notify.gs`）並存檔。
2. 只改排程（`notifyTick` 等）的話，存檔就生效。
3. 有改到 API（`doGet`／`doPost` 會用到的程式）的話，要到 **「部署」→「管理部署作業」→ 編輯 → 版本：建立新版本 → 部署**（執行身分：我；誰可以存取：任何人）。`/exec` 網址不會變。
4. 第一次設定通知：在編輯器執行一次 `installTriggers()`；若 Firebase 回「權限不足」，執行 `debugScopes()` 補授權。
