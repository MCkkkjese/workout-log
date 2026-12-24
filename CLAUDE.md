# 健身紀錄網頁

重訓記錄系統。2026-11-17 從 claude.ai 的對話搬過來，聊天內容由使用者貼上後整理成這份文件。

## 最重要的原則
**全部放在使用者自己的 Google 帳號，不要綁在 Claude 上。** 使用者明確說過：退訂 Claude 之後也要能用。新功能一律做在 Google Sheets / AppSheet / Apps Script，不要再做成 Claude Artifact。

## 目前的系統（v3.0.0 起，2026-12-08）：Vercel 前端 + Firebase（全部在 Firebase，不用 Apps Script）
- **網址**：https://mck-workout-log.vercel.app/ （Vercel 專案 `workout-log`，id `prj_MQWlB9pFUoiolJWULC6tPveVY97D`，team `team_l3XJsrrrnbUIOSJd5L2RlP9v`；push 到 main 自動部署）。舊網址 GitHub Pages 只顯示搬家說明
- **Firebase 專案** `workout-log-87fe7`（Spark 免費方案，Firestore 在 `asia-east1`）
  - **登入**：只用 Google 帳號，任何人都能註冊。主畫面 App（standalone）用 `signInWithRedirect`，其他用 popup。正式網址的 authDomain 設成自己的網域，`vercel.json` 把 `/__/auth/*`、`/__/firebase/*` 轉給 `workout-log-87fe7.firebaseapp.com`；OAuth 用戶端已加上 Vercel 網域的 JS 來源與 `/__/auth/handler` 重新導向。授權網域含 `localhost`
  - **資料結構**：`users/{uid}`（name、email、createdAt、target、days、tutorialDone、importedAt）＋子集合 `menu`（ex、day、part、w、k、order）、`workouts`（day、d、items{動作:{w,k,b,r}}、abs、t＝排序用時間）、`body`（d、f、sleep、sore、note、st、t）
  - **安全規則** `firestore.rules`：只能讀寫自己的 `users/{uid}/**`（用 Firebase MCP 或 `firebase deploy --only firestore:rules` 部署）
  - 前端用 compat SDK `10.14.1`（gstatic，`sw.js` 存在 `gym-lib-v1` 快取），`enablePersistence` 離線可用；`apiFetch()` 名稱保留，內部走 `fsCall()`，寫入 15 秒沒回應就留在 `gym_outbox` 之後重送
  - 換帳號會清掉手機裡的 `gym_cache`／`gym_draft`／`gym_outbox`（`gym_uid` 記上次的帳號）
- **第一次登入**：沒有資料就建立預設菜單（`FALLBACK_DATA.menu`），然後跑使用教學（`openTour()`，可在「其他 → 雜項」重看）
- **使用教學（v3.2.0 起點對點）**：`tourSteps()` 每步可帶 `sel`（要框的元素）、`tab`／`eseg`（先切到哪頁）、`goal`（每週目標選擇）、`demo`（記錄列示意）；`.tspot` 用大範圍 box-shadow 把其他地方變暗，說明卡放在目標上方或下方
- **訪客（v3.2.0）**：登入畫面「先用訪客身分試試」→ `enterGuest()`，不載入 Firebase；`ME={uid:'guest',guest:true}`，`gym_guest`=1、`gym_uid`=guest，資料存在 localStorage `gym_guest_db`（`gsCall()` 取代 `fsCall()`，`setProfile()` 也寫這裡）。「改用 Google 帳號登入」`leaveGuest()` 回登入畫面，訪客資料留在手機。v3.2.1 起 Google 登入後 `afterLogin()` 發現手機有訪客紀錄就問要不要搬（`askMoveGuest()`／`moveGuest()`：訓練、身體狀況用原 ID 寫入，帳號沒有的動作補上，新帳號沿用訪客每週目標；成功後 `gym_guest_db` 改存成 `gym_guest_db_moved` 備份）。按「不用」記在 `gym_guest_skip_{uid}`，之後可在雜項按「把這支手機的訪客紀錄搬進來」
- **圖示（v3.2.2）**：原始檔 `icon.svg`（橘黑，進度圓環＋啞鈴），無頭 Chrome 轉 PNG 再用 PIL 縮成 180／192／512；換圖示時 `index.html` 的 `?v=` 要加 1。iPhone 已加到主畫面的圖示不會自動換，要刪掉重加（訪客資料與未上傳紀錄會跟著消失）
- **每組各存一格（v3.5.0，使用者指定，取代 v2.x～v3.4 的正式／突破）**：不分正式與突破。紀錄 `items{動作:{w, s:[每組重量], k:最高的一組, r}}`，組數可加減（1–10），空白的組不存，下次每組各帶上次那一組的數字。舊紀錄 `{w,k,b,r}` 不改資料庫，讀取一律經過 `setsOf()`（換算成 `[k,k,b||k]`）；舊草稿與舊佇列也相容。破紀錄自動算：這次最高的一組 > 歷史最高 `M.best`（第一次做不算）→ `M.brk`／`M.breaks`；介面用詞是「最高紀錄／破紀錄」
- **只算次數的動作（v3.4.0）**：`menu` 多 `u`（`'r'`＝只算次數，空白＝重量），此時 `menu.k`＝預設每組幾下。紀錄存 `{u:'r', s:[每組次數], k:最高的一組}`；同一動作改過記錄方式時公斤與次數分開比（`mxKey()`）。顯示單位用 `unit()`
- **預設配色**：沒選過主題＝橘黑（`getTheme()` 預設 gym，manifest 主題色 `#0B0B0C`）
- **使用者的資料**：2026-12-08 從試算表把 4 筆訓練、5 筆身體狀況用 Firebase MCP 直接寫進使用者的帳號（uid `SGu7e3YqoQVD6ND0IG8V3lwX8LW2`），菜單用預設菜單
- **已拿掉**：推播通知（Firebase 定時程式要 Blaze 方案綁卡，使用者選擇不要）、Apps Script 後端（`apps-script/` 與 `通知計畫書.md` 已從 repo 刪除，看 git 歷史可找回）、進階 API 網址設定
- **Apps Script「重訓儀表板」**：notifyTick 觸發條件已刪除；舊的網頁應用程式部署（版本 8）還在，沒封存
- **介面主題（v3.1.0 起三種）**：奶茶色（預設）、深色（`data-theme="dark"`）、橘黑（`data-theme="dark"`＋`data-skin="gym"`，背景 `#0B0B0C`、主色 `#FF7A1A`，橘色按鈕配黑字）；`applyTheme()` 切換並記在 Cookie `gym_theme`（light／dark／gym）
- **Liquid Glass 外觀**：卡片、抽屜、提示都是半透明＋`backdrop-filter`，背景 `body::before` 有淡色漸層色塊；登入畫面 `#login`、教學 `#tour`

以下是 v2.x（試算表時代）的紀錄，**資料已不再寫進試算表**，僅供參考：

## 目前在用的系統（三個部分，共用同一份試算表）

### 1. Google 試算表「重訓紀錄」（資料庫）
- https://docs.google.com/spreadsheets/d/10rCfwHKfLNkLQRd9AInudcuVDsqTFryCfSKh6Nlomrk/edit
- spreadsheetId：`10rCfwHKfLNkLQRd9AInudcuVDsqTFryCfSKh6Nlomrk`
- 分頁：
  - `推日紀錄`、`拉日紀錄`、`腿日紀錄`：一天一列，每個動作有 熱身重量、⭐正式重量、⭐突破重量、每組次數
  - `訓練紀錄`：**用公式**從上面三張表自動展開（熱身算 1 組、正式算 3 組），唯讀，不要手動寫入。欄位：紀錄ID、日期、訓練日、動作、組別、重量kg、次數、組數
  - `動作`：菜單（訓練日、動作、部位、熱身重量kg、做組重量kg、預設次數、預設組數、備註）
  - `設定`：每週目標次數 = 3，推/拉/腿都要練到
  - `儀表板`：Google Sheets 公式算的統計（gid=3）。曾經「發布到網路」，**已停止發布**
  - `身體狀況`：疲勞程度、身體狀況（多選）、痠痛部位、睡眠時數、備註
- 欄位名稱不要改；舊版 App 寫進錯誤的單筆紀錄曾讓統計壞掉

### 2. AppSheet App「重訓紀錄」（手機記錄）
- 使用者用手機 AppSheet 登入 Google 帳號使用，跟 11/14 做的「棒球觀賽日記」App 放在一起
- 下方四個分頁：推日／拉日／腿日／紀錄
- 一張表單記完一整天所有動作，每個動作有自己的標題（`━━ 🏋️ 動作名 ━━`），底下是 熱身 kg、⭐ 正式 kg、⭐ 突破 kg、每組次數
- 預設值：重量帶「上次同一動作」填的數字，第一次帶菜單重量；次數推日/拉日 8 下、腿日 10 下；沒做的動作留空
- App 更新後手機要 ☰ → Sync，再完全關掉重開，不然會跑快取的舊版

### 3. Google Apps Script 後端 API + Vercel 獨立前端「重訓紀錄」（目前主力網頁）
- **GitHub Repo**：https://github.com/MCkkkjese/workout-log （本機已初始化 `.git`，可用 Sourcetree 或 `git push` 管理）
- **線上網址（v2.5.0 起，2026-12-08 搬家）**：https://mck-workout-log.vercel.app/ （Vercel 專案名 `workout-log`，id `prj_MQWlB9pFUoiolJWULC6tPveVY97D`，team「Wayne's projects」`team_l3XJsrrrnbUIOSJd5L2RlP9v`；`mck-workout-log.vercel.app` 是另外加上的網域，原本的 `workout-log-kappa.vercel.app` 也能開。連 GitHub repo，push 到 main 自動部署；`.vercelignore` 排除 apps-script 與 md。Vercel 帳號要連著 GitHub 登入方式＋GitHub 上的 Vercel App 要能存取這個 repo，否則 API 回 repo_not_found／401）
- **舊網址** https://mckkkjese.github.io/workout-log/ 仍由 GitHub Pages 部署同一份程式，但只用來顯示搬家說明（`movedBox()`，`NEW_HOME`）；按複製／打開新網址時會把舊網址的推播代碼設成停用。換網址等於換 origin：localStorage、Cookie、推播代碼、主畫面圖示都不會跟過去，資料靠 `DEFAULT_API_URL` 直接連試算表（後端沒設 API_TOKEN）
- **前端本機檔案**：`index.html`、`version.json`、`manifest.json`、`apple-touch-icon.png`（iOS `🏋🏻` Emoji＋奶茶色漸層 `#ECDFCC`→`#D0B38F`，emoji 佔 58% 寬；v2.3.4 起。產生方式：用 macOS AppKit（swift）把 emoji 畫成 PNG——PIL 沒有 raqm 時膚色修飾字元不會合併——再用 PIL 疊到漸層上）、`icon-192.png`、`icon-512.png`
- **後端檔案**：`apps-script/Code.gs`＋`apps-script/Notify.gs`＋`apps-script/appsscript.json`（Code.gs 曾同步部署到 Apps Script「重訓儀表板」專案，版本 5；執行身分：**我**、誰可以存取：**所有人**）
  - `/exec` 網址：`https://script.google.com/macros/s/AKfycbzI24qk2i3BUXBsDqUchV4JmmpU-NgGskHZTKzd26LEIkjIqXaYTD3EysZtcoC7bZFu/exec`
  - 支援 `doGet(e)`（`?api=1` 回傳 JSON）與 `doPost(e)`（`Content-Type: text/plain;charset=utf-8` 避開 CORS preflight），可選設 `API_TOKEN`
  - 支援動作：`getData`、`saveWorkout`、`updateWorkout`、`deleteWorkout`、`saveBody`、`updateBody`、`deleteBody`、`addExercise`、`updateExercise`
  - v2.2 起：`getData` 不再讀「訓練紀錄」公式表（回傳 `raw`、`menu`、`body`，不含 `log`），前端用 `rawToLog()` 自己展開；`saveWorkout`／`saveBody` 收前端給的 `id`，同 ID 重送會覆寫不會重複（`upsert_`）；POST 帶 `lite:true` 時寫入類動作只回 `{saved:true}`（不重讀整份試算表），前端佇列清空後再背景 `getData` 一次。新增／修改動作不吃 lite，仍回整包
  - 腹肌（羅馬椅抬腿）存在各訓練日表最右邊的 `抬腿次數`、`抬腿組數` 欄（第一次存時自動加欄）。欄名**刻意不含底線**，避免被 `^(.*)_(熱身|正式|突破|次數)$` 當成動作。raw 多一個 `abs: {r, s}`
  - 注意：「訓練紀錄」公式是寫死欄位字母的，用「動作管理」新增的動作不會出現在那張表（前端統計不受影響，因為前端自己展開）
- **風格與設定**：
  - 米奶茶色系：背景 `#F2EDE6`、卡片 `#F9F6F1`、邊框 `#E4DBD0`（圓角 24–26px）、主文字 `#3A2F28`、次要文字 `#6E6259`、主色咖啡 `#9A6B4F`、完成綠 `#4F7A57`
  - 標題採 **思源宋體（Noto Serif TC）**、內文採 **思源黑體（Noto Sans TC）**；介面圖示一律用線條 SVG；「雜項」頁支援切換 **奶茶色 / 深色模式**
  - 敏感的 `API 網址` 與 `Token 密碼` 摺疊收納於「雜項」內的「進階：資料庫連線設定」
  - 所有設定（主題、API 網址、Token）皆儲存於瀏覽器 **Cookie**（相容舊 `localStorage`）；訓練資料另存 `localStorage` 快取 (`gym_cache`) 以秒開
- **更新與防快取機制**：
  - 每次更新前端時需同步更新 `index.html` 內的 `APP_VERSION` / `APP_UPDATED` 以及 `version.json`
  - **`version.json` 格式（v2.2.1 起）**：`{"v": 最新版, "log": [{v, d, notes: [...]}, …]}`，`log` 由新到舊。**每次發版都要在最前面加一筆**，`notes` 用使用者看得懂的白話寫新增／修改了什麼（每條一句）。更新提示會列出比使用者目前版本新的那幾版（最多 3 版）的 notes；更新完重整後跳「已更新到 vX」
  - **改好、測過就直接 commit 並 push 到 main**（使用者指定，不用再問）
  - **秒開（v2.2）**：`sw.js` 對本站檔案 **cache-first**（快取名 `gym-shell-v2`，須與 `index.html` 的 `SHELL_CACHE` 一致），網頁本身永遠先用手機裡存的版本，不等網路；資料也先用 `gym_cache` 畫面，背景再抓最新
  - **新版提示（v2.2）**：畫面出來 1.5 秒後才以 `fetch('version.json?_t=…', {cache:'no-store'})` 檢查（回到前景時最多每 10 分鐘再查一次）。有新版跳底部卡片「有新版本 vX ‧ 稍後／更新」；按更新會先 `registration.update()`，再把 `SHELL_FILES` 用 no-store 下載（`sw.js` 對 no-store／reload 的非導覽請求一律放行走網路——v2.2.3 前沒放行，導致更新永遠拿到舊版）、確認 index.html 內的 `APP_VERSION` 是新版才寫進快取，否則清掉快取再重整；重整後若還是舊版會自動清快取再試一次，仍失敗就這次不再問，下次打開就是新版；按稍後則這次開啟不再問（`sessionStorage` `gym_skip_v`）。**不再自動重整**
  - 因為是 cache-first，改到 `sw.js` 或新增網頁要用的檔案時，記得同步更新 `sw.js` 的 `SHELL` 和 `index.html` 的 `SHELL_FILES`
  - Google 字體用 `media="print" onload` 非同步載入，不擋第一次畫面
  - 頁首支援 **往下拉重新整理（Pull-to-Refresh）**；頁面最下方顯示目前版本號與網頁更新時間（目前為 `v2.2.0`）
- **訓練草稿與待上傳佇列（v2.2）**：
  - `gym_draft`（localStorage）：新增訓練表單每改一格就存；網頁被 iOS 重開或按「先收起來」都不會不見。首頁頂端顯示「X日進行中 · 已練 N 分鐘 · 完成 n/m 組」＋「繼續記錄」；沒有草稿時顯示「開始健身 · 建議日」與改練其他日
  - **動作卡（v2.3.1 起，使用者實際做法：熱身 1 組 → 正式 2 組 → 第 3 組看狀況正式或突破）**：四列一組一列——熱身／正式 1／正式 2／第 3 組（`正式｜突破` 切換），每列是 −/重量/+ 加最右邊 ✓（`exInner()`）。正式 1、2 與第 3 組選正式共用 `k`（`syncK()` 同步三格），第 3 組選突破才存 `b`（`bOn`）。每組次數在卡片最下面一行。✓ 狀態存在草稿 `sets {w, k:[1,2,3]}`，**不寫進試算表**；修改舊紀錄時沒有 ✓
  - `gym_outbox`（localStorage）：儲存／修改／刪除訓練與身體狀況都先套用到畫面（樂觀更新）、立刻關表單＋大提示，再背景依序送出；失敗留在佇列並顯示「有 N 筆還沒上傳」橫幅，20 秒、回到前景、恢復網路時自動重試；伺服器明確拒絕的那筆會丟掉並跳紅色提示。新增／修改動作仍是等伺服器回應
  - 提示：`notice()` 置中大卡片（綠勾 1.6 秒／紅叉 4.5 秒，點一下關），小訊息仍用 `toast()`
- **導覽與分頁架構**（底部 Liquid Glass 懸浮 5 格導覽列：`首頁｜重量｜▶ 開始健身｜日記｜其他`）：
  - **首頁**：頁首顯示日期與大標；最上面只在訓練進行中時顯示**進行中卡片**（訓練日、計時、完成組數、繼續記錄；v2.3.0 起首頁不再有開始健身按鈕）；**主卡**上半部為 210px 置中本週進度圓環、剩餘天數與推拉腿 40px 標籤，分隔線下半部為本月出勤率百分比＋14px 橫條＋iOS Emoji 等級（`😄` ≥ 70%、`😐` 40%–69%、`😭` < 40%，0% 最少顯示 3% 寬）＋「已練 X 次 ／ 應練 Y 次」；**第二張卡**兩欄合併「上次訓練」與「連續達標（含歷史最高 `bestStreak` 週）」；**第三張卡**顯示身體狀況文字與「更新 ›」；**突破紀錄**（v2.2.1 起放在主卡正下方、「上次訓練／連續達標」卡之前，算第二重要；推/拉/腿各自「連續突破」幾次＝該訓練日最近連續幾次訓練至少一個動作有突破、最近 5 次突破與比上次多幾 kg、本月幾次訓練有突破）與 **各動作最大重量**（依訓練日分組，取正式／突破最重）；往下滑顯示「**本月出勤日曆**」與「**近期訓練日記**」（最近 4 筆，可點擊編輯）；移除首頁最強重量區塊與右下角懸浮 `＋`
  - **重量**（原「動作重量」）：推/拉/腿切換，大字顯示上次熱身、⭐正式、⭐突破，下方附最強重量與最近升降
  - **日記**（原「達標」，合併「本週進度」＋「出勤」）：本週每天標記、訓練日列表與建議、本月出勤率、本月日曆、近 6 個月結算、近 8 週長條圖與累計次數
  - **其他**（原「修改紀錄」，四子分頁：`訓練紀錄` / `身體狀況` / `動作管理` / `雜項`）：`訓練紀錄` 供修改刪除；`身體狀況` 整合最新狀態、近 30 天統計、疲勞趨勢圖與可編輯的月別紀錄列表；`動作管理` 供新增／修改動作；`雜項` 僅保留外觀切換、手動同步與進階連線設定（移除重複的身體狀況區塊）
- **底部中央 ▶ 開始健身（v2.3.0 起取代原本的 `＋` 新增紀錄）**：60px 向上凸起圓鈕。沒有進行中的訓練時按下去開「今天要練什麼？」（推/拉/腿大按鈕，`nextDay()` 標「建議」，最下面「今天沒練，只記身體狀況」），選了就 `openWorkout()` 開始計時；有進行中的訓練時按鈕變成該訓練日顏色、顯示訓練日＋計時（`[data-clock]`，每秒更新）並有呼吸光圈，點了直接回到記錄表單。**訓練頁（v2.3.2 起）是全螢幕獨立頁面**：`openSheet(html, true)` 讓 `#sheet` 加 `.full`，從右邊滑入、蓋住導覽列、鎖住背景捲動（`html.noscroll`）；頂端固定 `.fhead`（左「收起」＝`data-close`，訓練繼續計時；中間訓練日＋計時；右邊 `#fprog` 完成幾組，`updProg()`），底部固定 `.fsave`「完成訓練，儲存」。修改舊紀錄、身體狀況、選訓練日、動作管理仍是下方抽屜。訓練表單帶上次重量、−/＋ 微調（重量一次 **0.5 kg**、次數 1）、「今天沒做」可略過，最下方內嵌選填身體狀況
  - **突破**：第 3 組「正式｜突破」切換，預設正式；正式時突破重量不存（空白）。切到突破時若突破 ≤ 正式會自動帶正式 +2.5。**統計上「有突破」（v2.2.1 起，使用者指定）＝這次這個動作最重的一組（正式或突破取大，不算熱身，`sessMax()`）比「上次做同一個動作」最重的一組還重**，第一次做的動作不算。在 `derive()` 由舊到新算出 `M.brk[紀錄ID|動作]`、`M.breaks`（含比上次多幾 kg）、`M.lastMax`；`isBreak(r, ex)` 查 `M.brk`。突破開關只決定突破重量存不存（修改舊紀錄時用 `bFilled()` 判斷開關初始狀態）
  - **熱身預設**：上次熱身重量 → 菜單熱身重量（要比正式輕）→ 正式的一半（四捨五入到 0.5）
  - **腹肌 · 羅馬椅抬腿**：每個訓練日表單最後一張卡，「今天有做」＋每組次數＋組數（預設帶上次，第一次 12 下 × 3 組）
- **版本紀錄（11/17 之後）**：v2.1.2 身體狀況選擇器改用線條心電圖 SVG；v2.1.3 iOS 禁止雙指與連點放大；v2.2.0（11/30）開始健身草稿、待上傳佇列、突破開關、腹肌、熱身預設修正、0.5 kg 步進、大提示、首頁突破與最大重量、cache-first service worker＋新版提示、lite 儲存；v2.2.1 突破紀錄卡移到首頁主卡正下方，突破改成「比上次同動作更重就算」、更新提示列出新功能；v2.2.2 紀錄列表一律新到舊（同一天越晚存的越上面，`newestFirst()`），日期統一成 yyyy-mm-dd（`normD()`）；v2.2.3 修正更新後仍是舊版、提示一直跳（快取改名 `gym-shell-v2` 讓舊快取作廢）；v2.3.0 導覽列中間改成 ▶ 開始健身＋計時器，取代 ＋ 與首頁開始按鈕；v2.3.1 動作卡改成四列一組一列＋右側 ✓；v2.3.2 訓練頁改成全螢幕獨立頁面（固定標題列與底部完成鈕）；v2.3.3 ▶ 置中；v2.3.4 桌面圖示改奶茶色背景（`apple-touch-icon.png?v=2` 避免 iOS 用舊圖）；v2.4.0 推播通知（Firebase Cloud Messaging＋Apps Script 排程）；v2.4.1 自訂提醒＋安靜時段可改；v2.5.0 網站搬到 Vercel，舊網址顯示搬家說明

## 推播通知（v2.4.0 起，詳見 `通知計畫書.md`）
- **Firebase 專案** `workout-log`（ID `workout-log-87fe7`，Spark 免費；只用 Cloud Messaging，資料庫仍是試算表）。網頁設定 `FB_CFG` 與 Web Push 公鑰 `VAPID_KEY` 寫在 `index.html`（公開值）
- **後端** `apps-script/Notify.gs`（和 Code.gs 放同一個 Apps Script 專案；`APP_URL` 指向 Vercel 新網址）＋ `apps-script/appsscript.json`（必須有 `firebase.messaging`、`script.scriptapp`、`script.external_request`、`spreadsheets` 權限）。用 `ScriptApp.getOAuthToken()`＋`x-goog-user-project` 呼叫 FCM HTTP v1，**不用服務帳戶金鑰**
  - API 動作：`saveNotify`（推播代碼＋設定）、`testNotify`、`sessionPing`（ev=start/hide/end，網頁用 `sendBeacon` 送）；`saveWorkout` 會清掉進行中狀態；`getData` 多回 `notify` 設定
  - 試算表新分頁：`通知`（代碼、裝置、更新時間、狀態：使用中／停用／失效）、`通知紀錄`（每則發送結果）。設定與狀態存指令碼屬性：`notifyCfg`、`sess`、`sent`、`dayCount`、`tickState`、`lastVer`
  - `installTriggers()` 手動執行一次 → 每 15 分鐘 `notifyTick()`：A2、安靜時段 22–07、暫停、G1 新版（每小時看 version.json）、早上／傍晚時段（錯過 3 小時內補發，一個時段只發優先順序最高的一則，一天最多 `max`=2 則）。`debugPreview()` 可在編輯器看今天會發什麼。**授權注意**：第一次授權時 Google 沒列出 firebase.messaging，FCM 回 403「insufficient authentication scopes」；在編輯器執行 `debugScopes()`（內含 `ScriptApp.requireScopes`）才會跳出補授權。部署後若改了權限要再「建立新版本」（目前部署版本 8，2026-12-08 改 APP_URL 後）。發送結果看試算表「通知紀錄」
  - 第一批類別：A1 滑出 App（15 分鐘一則）、A2 超過 2 小時沒存、A3 隔天沒存、B1 早上缺什麼、B2 傍晚還沒練、B3 本週達標、B4 很多天沒練、C1 週一連續達標、C2 連續突破、D1 某日太久沒練、E1 月結算（月中才開始記錄只算之後的天數）、G1 新版本
- **自訂提醒（v2.4.1）**：設定裡 `custom: [{id, time, days:[1..7](1=週一), text, skip, on}]`，`runCustom_()` 在 `notifyTick` 裡跑，時間到後 1 小時內發、一天一次（記在 `tickState.cu`），不受安靜時段與每天上限限制、暫停時不發；`skip` 預設 1＝今天練過或訓練進行中就不發。安靜時段 `quietFrom/quietTo` 也可在網頁改。排程觸發器跑的是編輯器裡存檔的程式，只改 Notify.gs 排程邏輯不用建立新版本
- **前端**：「其他 → 雜項」最上面的通知卡（`ntfCard()`）；iPhone 必須從主畫面打開才顯示開啟按鈕；`requestPermission()` 要在點擊當下呼叫。Firebase SDK（compat `10.14.1`）只在開啟／每 3 天更新代碼時才動態載入。本機 `gym_notify` 存 token 與設定
- **sw.js** 自己處理 `push`（一定顯示通知，iOS 規定）與 `notificationclick`（App 開著就 postMessage `{go}`，沒開就開 `?go=resume|goal|home|body`）

## 菜單（`動作` 分頁）
- **推日**：臥推 22.5、胸推 20、肩推 17.5、側平舉（躺 45 度）7.5、三頭屈伸 熱身 16.25 / 做組 18.75
- **拉日**：上背划船（寬）35、單側划船 16.25、垂直下拉 熱身 31.25 / 做組 36.25、二頭彎舉 熱身 7.5 / 做組 10、二頭垂直舉
- **腿日**：腿推機 熱身 50×12–15 / 正式 90×8–10×3、坐姿腿屈伸機（股四頭，原名「坐姿屈伸舉機」）熱身 25×12 / 正式 45×10–12×3、坐姿腿後勾機 熱身 20×12 / 正式 40×10–12×3、啞鈴保加利亞分腿蹲 熱身徒手×8 / 正式每手 8–10 kg×8–10×3
- 預設組數：每個動作 1 組熱身 + 3 組正式

## 已淘汰（不要再用）
這個資料夾裡的 `重訓記錄/` 和 `重訓儀表板/` 是早期做的 Claude Artifact 備份，已被 AppSheet + Apps Script 取代：
- https://claude.ai/artifact/FPNZFZPwwAE1aFFpqgpt75（重訓記錄）
- https://claude.ai/artifact/XVVNazTmpFkKfb6N6XMe2B（重訓儀表板）
使用者還沒決定要不要刪掉這兩個 Artifact，刪除前要先問。

## 本機同步狀態
- 本機測試：`.claude/launch.json` 的 `workout-log`（python http.server 8771）。測試時把 localStorage `gym_api_url` 設成假網址，才不會寫進真的試算表
- 前端 `index.html` 與後端 `apps-script/Code.gs` 皆已在本機追蹤並納入 Git；修改前端後直接 `git push` 即自動更新 Vercel（以及舊的 GitHub Pages），修改 `apps-script/Code.gs` 後需到 Apps Script 專案「重訓儀表板」同步貼上並「管理部署作業 → 建立新版本」。
