# 重訓紀錄 App 企劃書

> 版本：v3.5.0 ／ 撰寫日期：2026-12-15（2026-12-21 補上技術細節、演進紀錄、橘黑配色、訪客與點對點教學）
> 狀態：已上線使用中。本文件整理專案目的、功能、使用工具與專案結構，作為下週「打包成可直接使用的專案並上傳」的依據。

👉 **線上網頁**：https://mck-workout-log.vercel.app/

---

## 1. 專案概述

### 1.1 專案名稱
重訓紀錄（Workout Log）

### 1.2 一句話說明
一個裝在手機主畫面、像 App 一樣使用的重訓紀錄網頁：在健身房邊練邊記，自動算出每週進度、出勤率和最高紀錄。

### 1.3 背景
- 原本用 Google 試算表＋AppSheet 記錄，手機上操作不順、統計要另外看。
- 2026-11 起改做成獨立網頁（PWA），一路演進：
  - v2.x：網頁＋Google Apps Script 後端，資料存在試算表。
  - v2.5：網站從 GitHub Pages 搬到 Vercel。
  - **v3.0（2026-12-08）**：資料庫全面搬到 Firebase，加入 Google 帳號登入，每個人的資料分開；拿掉 Apps Script 與推播通知。
- 完整過程見「6. 專案演進紀錄」。

### 1.4 目標
1. **記錄要快**：在器材旁邊單手就能記完一組，沒網路也能記。
2. **一眼看懂進度**：本週練了幾次、還缺哪一天、這個月出勤率、哪些動作破紀錄。
3. **資料是自己的**：存在使用者自己的 Google／Firebase 帳號，不綁在任何 AI 服務上，退訂 Claude 之後也能繼續用。
4. **任何人都能用**：用 Google 帳號登入就有自己的一份紀錄，第一次使用有教學。
5. **免費維運**：全部使用免費方案（Vercel Hobby、Firebase Spark）。

### 1.5 目標使用者
- 主要：專案擁有者本人（推／拉／腿三分化、每週 3 次）。
- 次要：任何想記錄重訓的人，用 Google 帳號登入即可。

---

## 2. 功能規劃

### 2.1 帳號與資料
| 功能 | 說明 |
|---|---|
| Google 登入 | 只用 Google 帳號；任何人都能註冊。主畫面 App 用整頁跳轉登入，一般瀏覽器用彈出視窗。 |
| 資料分開 | 每個帳號只讀寫得到自己的資料（Firestore 安全規則把關）。 |
| 訪客 | 登入畫面可以選「先用訪客身分試試」，不用登入；紀錄只存在這支手機。之後改用 Google 登入時，會問要不要把訪客的訓練、身體狀況、自己加的動作和每週目標搬進帳號。 |
| 第一次使用 | 自動建立預設菜單（推／拉／腿共 14 個動作），然後跑一遍點對點使用教學：一步一步把首頁、▶ 開始健身、重量、日記、動作管理、每週目標的按鈕框起來說明，也提醒資料會先存在手機。可在「其他 → 雜項 → 重看使用教學」再看。 |
| 離線可用 | 沒網路也能記，先存在手機，有網路自動上傳；上傳失敗會顯示「有 N 筆還沒上傳」並自動重試。 |
| 換帳號 | 登出或換帳號時清掉手機裡上一個人的快取、草稿與待上傳資料。 |

### 2.2 畫面（底部導覽列：首頁｜重量｜▶ 開始健身｜日記｜其他）
- **首頁**
  - 本週進度圓環、剩幾天、推／拉／腿標籤。
  - 本月出勤率＋表情等級。
  - 最高紀錄：最近破紀錄的動作、各訓練日連續破紀錄。
  - 各動作最大重量。
  - 上次訓練、連續達標週數。
  - 身體狀況。
  - 本月出勤日曆、近期訓練日記。
- **重量**：推／拉／腿切換，看每個動作上次熱身和每組的重量，以及最高紀錄和最近升降。
- **▶ 開始健身**
  - 選今天練推、拉或腿，開始計時，進入全螢幕記錄頁。
  - 熱身一格＋每組各一格（預設 3 組，可加減），每組用 −／＋ 調重量（一次 0.5 kg）並打 ✓；不分正式／突破。
  - 只算次數的動作（引體向上這類）沒有熱身，每組各記做了幾下。在「動作管理」設定。
  - 重量自動帶上次的數字；「今天沒做」可略過；最後有腹肌（羅馬椅抬腿）與選填的身體狀況。
  - 邊練邊自動存草稿，網頁被關掉也不會不見；練到一半時，中間按鈕變成訓練日顏色並顯示計時。
- **日記**：本週每天標記、下次建議練什麼、本月出勤與日曆、近 6 個月結算、近 8 週長條圖。
- **其他**
  - 訓練紀錄、身體狀況：可修改、刪除；身體狀況有近 30 天統計與疲勞趨勢圖。
  - 動作管理：新增動作，修改名稱、部位、預設重量（改名會同步更新舊紀錄）。
  - 雜項：帳號（頭像、登出）、每週目標（2–6 次）、重看使用教學、介面主題（奶茶色／深色／橘黑）、立即同步。

### 2.3 統計規則
- **本週達標**：每週練到設定的次數（預設 3 次），推／拉／腿都要練到。
- **破紀錄**：這次某個動作最高的一組（不算熱身）超過以前所有紀錄，自動算；第一次做的動作不算。
- **熱身預設**：上次熱身重量 → 菜單熱身重量 → 第 1 組重量的一半（四捨五入到 0.5）。

### 2.4 外觀
- **配色**：三種主題，在「其他 → 雜項 → 介面主題」切換，記在 Cookie `gym_theme`。

| 主題 | 背景 | 主色 | 給人的感覺 |
|---|---|---|---|
| 奶茶色 | `#F2EDE6` 米白 | `#9A6B4F` 咖啡 | 溫和、像手帳 |
| 深色 | `#12141A` 深藍黑 | `#C89270` 奶茶 | 晚上用不刺眼 |
| 橘黑（預設，v3.1.0） | `#0B0B0C` 純黑 | `#FF7A1A` 亮橘 | 健身房、運動品牌感；橘色按鈕配黑字 |

- **字型**：標題用思源宋體，內文用思源黑體；圖示一律用線條 SVG。
- **Liquid Glass**：卡片、導覽列、提示等元件用半透明毛玻璃；記錄頁、抽屜等「頁面」用實心背景，避免透出後面的內容。
- **主畫面 App 狀態列**：狀態列底下有一條和背景同色的實心色塊，往下淡出，避免霧霧的。

### 2.5 更新機制
- **秒開**：網頁本身用手機裡存的版本（cache-first），資料先用快取畫面，背景再抓最新。
- **新版提示**：打開 1.5 秒後檢查 `version.json`，有新版就跳卡片列出更新內容，按「更新到新版」才換版。

### 2.6 已移除、不在範圍內
- **推播通知**：Firebase 要定時發通知必須升級 Blaze 方案綁信用卡，決定不做。
- Google 試算表、AppSheet、Apps Script：v3.0 起停用，舊資料已搬進 Firebase，試算表留作備份。

---

## 3. 使用工具與服務

### 3.1 線上服務
| 服務 | 用途 | 方案／費用 |
|---|---|---|
| **Vercel** | 網站託管與自動部署（push 到 `main` 就上線）；把 Google 登入頁轉給 Firebase | Hobby（免費） |
| **Firebase Authentication** | Google 帳號登入 | Spark（免費） |
| **Cloud Firestore** | 資料庫，每個帳號一份資料（區域 `asia-east1` 台灣） | Spark（免費） |
| **Google Cloud Console** | OAuth 用戶端：允許的網域與登入轉址 | 免費 |
| **GitHub** | 原始碼（repo `MCkkkjese/workout-log`）；GitHub Pages 留著顯示搬家說明 | 免費 |
| **Google Fonts** | 思源宋體、思源黑體 | 免費 |

### 3.2 前端技術
- **純 HTML／CSS／JavaScript**，單一檔案 `index.html`，不用框架、不用打包工具。
- **Firebase JavaScript SDK** compat 版 `10.14.1`（從 gstatic CDN 載入，用到 app、auth、firestore），開啟離線資料快取（`enablePersistence`）。
- **PWA**：`manifest.json`＋`sw.js` service worker，可加入主畫面、離線開啟。
- **瀏覽器儲存（localStorage）**：
  - `gym_cache`：資料快取。
  - `gym_draft`：訓練草稿。
  - `gym_outbox`：待上傳佇列。
  - `gym_uid`：上次登入的帳號。

### 3.3 開發工具
- **編輯與部署**：Claude Code（桌面版）、Git／Sourcetree。
- **本機預覽**：`python3 -m http.server 8771`。
- **安全規則部署**：Firebase CLI（`firebase deploy --only firestore:rules`）。
- **圖示製作**：原始檔是 `icon.svg`（橘黑配色，每週進度圓環包著啞鈴），用無頭 Chrome 轉成 PNG，再用 Python PIL 縮成各尺寸。

---

## 4. 專案結構

### 4.1 系統架構
```text
 手機（主畫面 App／瀏覽器）
   │  index.html + sw.js（快取在手機，秒開、離線可用）
   │
   ├── 網頁檔案 ──► Vercel（mck-workout-log.vercel.app）
   │                  └─ /__/auth/* 轉給 Firebase（Google 登入頁）
   │
   ├── 登入 ─────► Firebase Authentication（Google 帳號）
   │
   └── 資料 ─────► Cloud Firestore
                      └─ users/{uid}/…（安全規則：只能讀寫自己的）
```

### 4.2 檔案結構
```text
健身紀錄網頁/
├── index.html              # 整個 App：畫面、樣式、程式（約 1,900 行）
├── sw.js                   # Service worker：網頁檔案與 Firebase SDK 的快取
├── manifest.json           # PWA 設定（名稱、圖示、主題色）
├── version.json            # 目前版本＋每版更新說明（新版提示用）
├── vercel.json             # 把 /__/auth、/__/firebase 轉給 Firebase
├── apple-touch-icon.png    # iPhone 主畫面圖示（180×180）
├── icon-192.png            # PWA 圖示
├── icon-512.png            # PWA 圖示
├── icon.svg                # 圖示原始檔
├── firebase.json           # Firebase CLI 設定（Firestore 規則與索引的位置）
├── .firebaserc             # 預設 Firebase 專案：workout-log-87fe7
├── firestore.rules         # 安全規則：只能讀寫自己的 users/{uid}/**
├── firestore.indexes.json  # Firestore 索引（目前沒有）
├── .vercelignore           # 不部署到 Vercel 的檔案（md、Firebase 設定、.claude）
├── .gitignore
├── README.md               # 專案說明
├── CLAUDE.md               # 給 AI 協作用的完整技術紀錄
├── 企劃書.md               # 本文件
├── 重訓記錄/               # （淘汰）早期 Claude Artifact 備份
└── 重訓儀表板/             # （淘汰）早期 Claude Artifact 備份
```

### 4.3 資料結構（Firestore）
```text
users/{uid}                          # 帳號資料
  name, email, createdAt
  target            每週目標次數（預設 3）
  days              ["推日","拉日","腿日"]
  tutorialDone      看過使用教學了沒
  importedAt        匯入舊資料的時間

users/{uid}/menu/{自動 ID}           # 菜單（動作）
  ex 動作名稱, day 訓練日, part 部位, w 熱身預設 kg, k 做組預設 kg（只算次數時是次數）, u 'r'＝只算次數, order 排序

users/{uid}/workouts/{紀錄 ID}       # 每次訓練
  day 訓練日, d 日期 yyyy-mm-dd, t 排序用時間
  items { 動作名稱: { w 熱身, s [每組重量], k 最高的一組, r 每組次數 } }　# 只算次數的動作：{ u:'r', s:[每組次數], k 最高的一組 }；v3.5 以前的舊紀錄是 { w, k 正式, b 突破, r }，讀取時用 setsOf() 換算成 [k, k, b]
  abs { r 抬腿次數, s 組數 } 或 null

users/{uid}/body/{紀錄 ID}           # 身體狀況
  d 日期, f 疲勞程度 1–5, sleep 睡眠時數, sore 痠痛部位, note 備註, st 狀況, t 排序用時間
```

### 4.4 `index.html` 內部分區
| 區塊 | 內容 |
|---|---|
| `<style>` | 配色變數（奶茶色／深色／橘黑）、各元件樣式、Liquid Glass、登入畫面、使用教學 |
| 基本工具 | 日期處理、主題切換、快取讀寫、SVG 圖示 |
| Firebase 區塊 | `fbCore()` 載入 SDK、登入／登出、`fsCall()` 讀寫資料、`fsLoad()` 讀全部資料、使用教學 |
| 待上傳佇列 | `enqueue()`、`flushOutbox()`、`applyLocal()`（先更新畫面、背景上傳） |
| 統計 | `derive()` 算出每週進度、出勤、最高紀錄 |
| 畫面 | `pHome`、`pWeights`、`pGoal`、`pEdit`、`pMisc`、`render()` |
| 表單 | 開始健身、身體狀況、動作管理、修改舊紀錄 |
| 更新機制 | 版本檢查、更新提示、清快取 |

---

## 5. 技術細節

### 5.1 登入流程
- **登入方式**：只開放 Google。主畫面 App（`display-mode: standalone`）用 `signInWithRedirect` 整頁跳轉；一般瀏覽器用 `signInWithPopup`，被擋就改用跳轉。
- **自己的網域代理登入頁**：iOS 主畫面 App 跨網域登入會失敗，所以正式網址的 `authDomain` 設成 `mck-workout-log.vercel.app`，再由 `vercel.json` 把 `/__/auth/*`、`/__/firebase/*` 轉給 `workout-log-87fe7.firebaseapp.com`。
- **要設定的白名單**：
  - Firebase Authentication 的授權網域：Vercel 網址、`localhost`。
  - Google Cloud OAuth 用戶端：JavaScript 來源加上 Vercel 網址，重新導向 URI 加上 `https://mck-workout-log.vercel.app/__/auth/handler`。
- **換帳號**：`gym_uid` 記上次登入的 uid，換人時清掉 `gym_cache`、`gym_draft`、`gym_outbox`，避免看到上一個人的資料。

### 5.2 資料讀寫
- **統一入口**：畫面只呼叫 `apiFetch(動作, 資料)`，內部等登入完成（`whenMe()`）後交給 `fsCall()` 讀寫 Firestore。名稱沿用試算表時代，畫面程式不用改。
- **支援的動作**：`getData`、`saveWorkout`、`updateWorkout`、`deleteWorkout`、`saveBody`、`updateBody`、`deleteBody`、`addExercise`、`updateExercise`。
- **帳號設定**：每週目標、看過教學了沒，由 `setProfile()` 直接寫進 `users/{uid}`。
- **先更新畫面、再背景上傳**：
  1. 存檔時先用 `applyLocal()` 改好手機裡的資料並立刻關表單、跳「已儲存」。
  2. 同時把這筆放進待上傳佇列 `gym_outbox`，由 `flushOutbox()` 依序送出。
  3. 寫入 15 秒沒回應就算失敗，留在佇列；20 秒後、回到前景或恢復網路時自動重送。
- **不會重複**：每筆紀錄的 ID 由前端產生，重送同一筆是覆寫同一份文件，不會多出一筆。
- **改動作名稱**：用一次批次寫入（batch）同時改菜單和所有舊訓練紀錄裡的動作名稱，統計才不會斷掉；新名稱跟同一天的動作重複會擋下來。

### 5.3 離線與快取
- **Firestore 離線快取**：`enablePersistence({synchronizeTabs: true})`，沒網路時讀寫先進手機裡的資料庫。
- **Service worker（`sw.js`）**：
  - `gym-shell-v2`：網頁本身的檔案，cache-first，打開時永遠先用手機裡的版本，所以秒開。
  - `gym-lib-v1`：從 gstatic 載入的 Firebase SDK。
  - `/__/` 開頭的登入網址一律走網路，不快取。
  - 帶 `cache: 'no-store'` 的請求一律走網路，更新時才拿得到新檔案。
- **畫面快取**：`gym_cache` 存上次的整包資料，打開先畫，背景再抓最新。

### 5.4 更新機制
1. 畫面出來 1.5 秒後用 `fetch('version.json', {cache: 'no-store'})` 檢查版本；回到前景時最多每 10 分鐘再查一次。
2. 有新版就在底部跳卡片，列出比目前版本新的（最多 3 版）更新說明。
3. 按「更新」：先 `registration.update()`，再用 no-store 重新下載 `SHELL_FILES`，確認 `index.html` 裡的 `APP_VERSION` 真的是新版才寫進快取，然後重整。
4. 重整後還是舊版就清快取再試一次；按「稍後」則這次打開不再問。

`version.json` 格式：`{"v": 最新版, "log": [{v, d, notes: [...]}]}`，由新到舊，`notes` 用白話寫。

### 5.5 統計怎麼算（`derive()`）
- 所有紀錄由舊到新跑一遍，算出每週次數、出勤、連續達標週數、最高紀錄。
- **最高紀錄**：每次每個動作取最高的一組（`sessMax()`），由舊到新和目前最高（`M.best`）比，超過就記在 `M.brk`，同時記多了多少。
- **出勤率**：本月已過的天數裡應該練幾次，和實際練了幾次相比；月中才開始用的人只算開始之後。
- **建議下次練什麼**：`nextDay()` 在本週還沒練到的訓練日裡，挑上次練最久以前的那一天。

### 5.6 主題與外觀實作
- **配色全部是 CSS 變數**（`--bg`、`--card`、`--accent`、`--push`／`--pull`／`--leg` 等），換主題只換變數。
- **三種主題**：
  - 奶茶色：寫在 `:root` 的基本值（但沒選過主題的人，`getTheme()` 預設給橘黑）。
  - 深色：`html[data-theme="dark"]`。
  - 橘黑：建立在深色上，加 `data-skin="gym"` 再覆蓋顏色，所以深色模式的所有調整（輸入框、陰影等）會自動套用。
- `applyTheme()` 切換時同時改 `<meta name="theme-color">`，讓瀏覽器網址列與狀態列跟著變色。
- **Liquid Glass**：元件用半透明背景＋`backdrop-filter: saturate() blur()`，背後 `body::before` 有四個慢慢飄動的漸層色塊；記錄頁與抽屜（`.sheet`）改回實心顏色。
- **狀態列色塊**：主畫面 App 才顯示的 `.topcap`，高度是 `env(safe-area-inset-top)` 再加 28px，上半實心、下半淡出。

### 5.7 安全性
- `firestore.rules`：只有 `request.auth.uid == uid` 才能讀寫 `users/{uid}` 和底下所有子集合；其他路徑全部拒絕。
- Firebase 網頁設定（`apiKey` 等）是公開值，寫在網頁裡沒關係，資料安全靠安全規則。
- repo 是公開的，程式與文件裡不放任何密碼、金鑰或服務帳戶憑證。

---

## 6. 專案演進紀錄

| 時間 | 版本／階段 | 做了什麼 | 資料存在哪 |
|---|---|---|---|
| 2026-11 上旬 | Claude Artifact | 在 claude.ai 對話裡做「重訓記錄」「重訓儀表板」兩個小工具 | Artifact 內 |
| 2026-11 中 | Google 試算表＋AppSheet | 決定「資料放自己的 Google 帳號，不綁 Claude」；建立試算表「重訓紀錄」（推／拉／腿日紀錄、動作、設定、儀表板、身體狀況），手機用 AppSheet App 記錄 | Google 試算表 |
| 2026-11-17 | v1.0 → v2.1 | 搬到 Claude Code；做成獨立網頁（GitHub Pages），後端用 Apps Script 讀寫試算表；加奶茶色主題、思源字型、深色模式、出勤圓環、動作管理、Liquid Glass 底部導覽列、日曆與訓練日記 | 試算表（透過 Apps Script） |
| 2026-11-30 | v2.2 | 訓練草稿、離線待上傳佇列、秒開（cache-first）、新版提示、突破改成「比上次重就算」、腹肌紀錄 | 試算表 |
| 2026-12-01 | v2.3 | 中間按鈕改成 ▶ 開始健身＋計時；動作卡改成一組一列打 ✓；記錄頁改成全螢幕；主畫面圖示改奶茶色 | 試算表 |
| 2026-12-01 | v2.4 | 推播通知：Firebase Cloud Messaging＋Apps Script 每 15 分鐘排程；可自訂提醒時間與安靜時段 | 試算表＋Firebase（只用推播） |
| 2026-12-08 | v2.5 | 網站從 GitHub Pages 搬到 Vercel，舊網址只顯示搬家說明 | 試算表 |
| 2026-12-08 | **v3.0** | 資料庫全面搬到 Firestore；Google 帳號登入、每人資料分開、第一次使用教學；全面 Liquid Glass；舊紀錄（4 筆訓練、5 筆身體狀況）搬進新帳號；拿掉 Apps Script 與推播通知 | **Firebase** |
| 2026-12-09 | v3.0.1–v3.0.2 | 記錄頁、抽屜改回實心背景；主畫面 App 狀態列加同背景色的色塊，不再霧霧的 | Firebase |
| 2026-12-21 | v3.1.0–v3.1.1 | 新增「橘黑」健身配色；深色系配色時狀態列改成黑色；修正深色模式下「其他」分頁選中時字看不清楚 | Firebase |
| 2026-12-21 | v3.2.0–v3.2.1 | 訪客模式（不用登入、資料只存手機，改用 Google 登入時可搬進帳號）；點對點使用教學（小螢幕也放得下）；預設配色改成橘黑 | Firebase／訪客存手機 |
| 2026-12-22 | v3.2.2 | 主畫面圖示重新設計成橘黑（進度圓環＋啞鈴） | 同上 |
| 2026-12-22 | v3.3.0 | 第 3 組拿掉「正式｜突破」切換，改成「正式/突破」並帶上次突破的重量，有加重就算突破 | 同上 |
| 2026-12-22 | v3.4.0 | 動作可選「重量」或「只算次數」（引體向上這類） | 同上 |
| 2026-12-24 | v3.5.0 | 不再分正式／突破，每組各存一格、可加減組數；破紀錄改成自動和歷史最高比 | 同上（舊紀錄不改，讀取時換算） |

**每次換架構的原因**
- **Artifact → 試算表＋AppSheet**：不想資料綁在 Claude 上，退訂後也要能用。
- **AppSheet → 自己寫網頁**：AppSheet 表單在健身房操作不順，統計要另外開試算表看。
- **GitHub Pages → Vercel**：之後要用自己的網域代理 Firebase 登入頁，Vercel 可以設轉址。
- **試算表＋Apps Script → Firebase**：要支援多人登入、資料分開、離線同步；Apps Script 慢又要處理授權。
- **拿掉推播**：Firebase 要定時發通知得升級 Blaze 方案綁信用卡，決定不做。

---

## 7. 開發與部署流程

1. 本機修改 `index.html`（或其他檔案）。
2. 同步更新 `index.html` 裡的 `APP_VERSION`、`APP_UPDATED`，並在 `version.json` 最前面加一筆白話的更新說明。
3. 改到 `sw.js` 或新增網頁要用的檔案時，同步更新 `sw.js` 的 `SHELL` 和 `index.html` 的 `SHELL_FILES`。
4. 本機用 `python3 -m http.server 8771` 預覽測試。
5. `git push` 到 `main` → Vercel 自動部署 → 使用者手機跳出「有新版本」。
6. 改到安全規則時，執行 `firebase deploy --only firestore:rules`。

---

## 8. 下週：打包成可直接使用的專案（規劃）

目標：別人拿到這份專案，照著步驟就能架一個屬於自己的重訓紀錄 App。

### 8.1 要做的事
1. **把設定抽出來**：
   - 現在寫死在 `index.html` 的 Firebase 設定（`FB_CFG`）和正式網址（`AUTH_HOST`）搬到獨立的 `config.js`。
   - 提供 `config.example.js` 範本。
2. **整理檔案**：
   - 早期的 `重訓記錄/`、`重訓儀表板/` 備份移出或刪除；刪除前要先確認。
   - `CLAUDE.md` 裡試算表時代的舊紀錄移到 `docs/history.md`。
3. **安裝說明（README）**：
   - 建立 Firebase 專案，開啟 Google 登入與 Firestore。
   - 部署安全規則。
   - 在 Vercel 匯入 repo。
   - 在 Firebase 授權網域、Google Cloud OAuth 用戶端加上自己的網址。
   - 修改 `config.js`。
4. **授權條款**：選一個開源授權，例如 MIT。
5. **打包上傳**：
   - 整理好的版本推上 GitHub，打上版本標籤（例如 `v3.2.0`）。
   - 附上 zip 下載。

### 8.2 待決定
- 要公開給所有人用（開源），還是只是自己備份？
- 預設菜單要保留本人的菜單，還是換成通用範例？
- 推播通知以後要不要加回來（需要 Firebase Blaze 方案綁卡）？

---

## 9. 風險與注意事項
| 項目 | 說明 | 對策 |
|---|---|---|
| 免費額度 | Firestore Spark 每天讀取 5 萬次、寫入 2 萬次 | 個人使用遠低於上限；使用者變多再評估 |
| iPhone 主畫面 App 登入 | iOS 會擋彈出視窗 | 主畫面 App 改用整頁跳轉，並用自己的網域代理 Firebase 登入頁 |
| 快取造成看不到新版 | cache-first 會一直用舊版 | 版本檢查＋更新提示，更新時確認真的拿到新版才換 |
| 公開的設定值 | Firebase `apiKey` 等設定會出現在網頁裡 | 這些本來就是公開值，資料安全靠 Firestore 安全規則 |
| 舊 Apps Script 網頁應用程式 | 第 8 版部署還在，知道網址的人讀得到試算表舊資料 | 建議封存該部署 |
