# 重訓紀錄網頁（Workout Log）

個人重訓紀錄與統計 App。純靜態前端（HTML／CSS／JS）部署在 **Vercel**，用 **Google 帳號登入**，每個人的資料存在 **Firebase Firestore**（各自分開，只看得到自己的）。

👉 **線上網頁**：https://mck-workout-log.vercel.app/

> v3.0.0（2026-12-08）起改用 Firebase，不再使用 Google 試算表與 Apps Script，也拿掉了推播通知。

---

## 系統架構
- **前端（Vercel）**：[index.html](./index.html) 單頁 App＋[sw.js](./sw.js)（cache-first 秒開）。[vercel.json](./vercel.json) 把 `/__/auth/*` 轉給 Firebase，讓主畫面 App 也能登入。**push 到 `main` 就自動部署**。
- **Firebase**（專案 `workout-log-87fe7`，免費 Spark 方案）：
  - Authentication：只用 Google 登入。
  - Firestore：`users/{uid}` 底下有 `menu`、`workouts`、`body`；[firestore.rules](./firestore.rules) 限制只能讀寫自己的資料。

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
  - **雜項**：帳號（登出）、每週目標、重看使用教學、奶茶色／深色模式、手動同步。

### 外觀與更新
- 第一次登入會跑一遍使用教學。
- Liquid Glass 半透明毛玻璃外觀，米奶茶色系（背景 `#F2EDE6`、卡片 `#F9F6F1`、主色咖啡 `#9A6B4F`），標題思源宋體、內文思源黑體，圖示一律線條 SVG，支援深色模式。
- PWA：[manifest.json](./manifest.json) 與奶茶色漸層的 `🏋🏻` 主畫面圖示，加入主畫面後像獨立 App 一樣開啟。
- **秒開**：網頁本身用手機裡存的版本（cache-first），資料先用快取畫面，背景再抓最新。
- **新版提示**：背景檢查 [version.json](./version.json)，有新版時跳出卡片並列出新增了什麼，按「更新」才換版。頁面最下方顯示版本號與更新時間。

---

## 專案檔案結構
```text
├── index.html             # 前端主程式（HTML + CSS + JS）
├── sw.js                  # Service worker：cache-first 秒開
├── vercel.json            # 把 Google 登入頁轉給 Firebase
├── version.json           # 版本號與更新說明（新版提示用）
├── manifest.json          # PWA 設定檔
├── apple-touch-icon.png / icon-192.png / icon-512.png
├── firebase.json / .firebaserc / firestore.rules / firestore.indexes.json
├── .vercelignore          # 不部署到 Vercel 的檔案
├── README.md
└── CLAUDE.md
```

---

## 開發與部署

### 本機預覽
```bash
python3 -m http.server 8771
```
用瀏覽器開 `http://localhost:8771`（`localhost` 已加入 Firebase 授權網域，可以用 Google 登入；登入後寫的是真的資料）。

### 更新前端
1. 修改 `index.html` 時，同步更新裡面的 `APP_VERSION`／`APP_UPDATED`，並在 `version.json` 最前面加一筆白話的更新說明。
2. 改到 `sw.js` 或新增網頁要用的檔案時，同步更新 `sw.js` 的 `SHELL` 和 `index.html` 的 `SHELL_FILES`。
3. `git push` 到 `main`，Vercel 會自動部署。

### 更新安全規則
```bash
firebase deploy --only firestore:rules
```
