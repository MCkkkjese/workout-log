// ===================== 推播通知（v2.4 起）=====================
// 分工：這個檔案決定「什麼時候、發什麼」，Firebase Cloud Messaging 負責送到 iPhone。
// 用你自己的登入身分呼叫 Firebase（ScriptApp.getOAuthToken），不需要金鑰檔。
// 第一次使用：appsscript.json 要加 firebase.messaging 權限，然後手動執行一次 installTriggers()。

var FCM_PROJECT = 'workout-log-87fe7';
var APP_URL = 'https://mck-workout-log.vercel.app/';  // 2026-12-08 從 GitHub Pages 搬到 Vercel
var TOKEN_SHEET = '通知';
var LOG_SHEET = '通知紀錄';

// 通知類別（代號對照 通知計畫書.md）
var NOTIFY_DEFAULT = {
  on: true,
  morning: '08:00', evening: '17:30',
  quietFrom: '22:00', quietTo: '07:00',
  max: 2,             // 每天最多幾則「排程通知」（訓練進行中、新版本不算）
  pauseUntil: '',     // yyyy-MM-dd，這天以前（含）不發排程通知
  custom: [],         // 自訂提醒 [{id, time:'HH:mm', days:[1..7](1=週一), text, skip:1(今天練過就不發), on:1}]
  t: { A1: 1, A2: 1, A3: 1, B1: 1, B2: 1, B3: 1, B4: 1, C1: 1, C2: 1, D1: 1, E1: 1, G1: 1 }
};

/* ---------- 設定與狀態（存在指令碼屬性） ---------- */
function props_() { return PropertiesService.getScriptProperties(); }
function getJ_(k, def) { var s = props_().getProperty(k); if (!s) return def; try { return JSON.parse(s); } catch (e) { return def; } }
function setJ_(k, v) { props_().setProperty(k, JSON.stringify(v)); }
function notifyCfg_() {
  var c = getJ_('notifyCfg', {}), o = JSON.parse(JSON.stringify(NOTIFY_DEFAULT)), k;
  for (k in c) if (k !== 't' && c.hasOwnProperty(k)) o[k] = c[k];
  if (c.t) for (k in c.t) if (c.t.hasOwnProperty(k)) o.t[k] = c.t[k] ? 1 : 0;
  return o;
}

/* ---------- 手機推播代碼（「通知」分頁） ---------- */
function tokenSheet_() {
  var ss = SpreadsheetApp.openById(SSID), sh = ss.getSheetByName(TOKEN_SHEET);
  if (!sh) { sh = ss.insertSheet(TOKEN_SHEET); sh.appendRow(['代碼', '裝置', '更新時間', '狀態']); }
  return sh;
}
function activeTokens_() {
  var sh = tokenSheet_();
  if (sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues()
    .filter(function (r) { return r[0] && r[3] !== '停用' && r[3] !== '失效'; })
    .map(function (r) { return String(r[0]); });
}
function setTokenState_(token, state) {
  var sh = tokenSheet_(), r = findRowOrNull_(sh, token);
  if (r) sh.getRange(r, 3, 1, 2).setValues([[nowStr_(), state]]);
}
function nowStr_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'); }

/* ---------- API：網頁呼叫的動作 ---------- */
// payload: {token, device, cfg, off}
function saveNotify(p) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    if (p.cfg) {
      var cur = getJ_('notifyCfg', {}), k;
      for (k in p.cfg) if (p.cfg.hasOwnProperty(k)) cur[k] = p.cfg[k];
      setJ_('notifyCfg', cur);
    }
    if (p.token) {
      var sh = tokenSheet_(), r = findRowOrNull_(sh, p.token);
      var row = [p.token, String(p.device || '').slice(0, 80), nowStr_(), p.off ? '停用' : '使用中'];
      if (r) sh.getRange(r, 1, 1, 4).setValues([row]); else sh.appendRow(row);
    }
  } finally { lock.releaseLock(); }
  return { notify: notifyCfg_() };
}
function testNotify(p) {
  var n = push_('測試通知 ✓', '收到這則就代表通知設定成功了', { tag: 'test', cat: 'test', token: p && p.token });
  if (!n) throw new Error('沒有送出去：找不到可用的手機，請重新「開啟通知」');
  return { sent: n };
}
// 訓練進行中的信號：ev = start（開始）/ hide（滑出 App）/ end（存好或放棄）
function sessionPing(p) {
  if (p.ev === 'end') { props_().deleteProperty('sess'); return { ok: true }; }
  var s = getJ_('sess', null);
  if (!s || s.startedAt !== p.startedAt) s = { startedAt: p.startedAt, lastPush: 0, a2: false };
  s.day = p.day; s.date = p.date; s.done = p.done || 0; s.total = p.total || 0;
  if (p.ev === 'hide') {
    var cfg = notifyCfg_(), now = Date.now();
    if (cfg.on && cfg.t.A1 && now - (s.lastPush || 0) >= 15 * 60000) {
      var min = Math.max(1, Math.round((now - Number(s.startedAt)) / 60000));
      if (push_(s.day + '記錄中・已練 ' + dur_(min), '完成 ' + s.done + '/' + s.total + ' 組，資料都存在手機裡，回來點一下繼續', { tag: 'session', go: 'resume', cat: 'A1', ttl: 1800 })) s.lastPush = now;
    }
  }
  setJ_('sess', s);
  return { ok: true };
}
function dur_(min) { return min < 60 ? min + ' 分鐘' : Math.floor(min / 60) + ' 小時 ' + (min % 60) + ' 分'; }

/* ---------- 送出推播 ---------- */
// opts: {tag, go, cat, ttl, token}；回傳成功送到幾支手機
function push_(title, body, opts) {
  opts = opts || {};
  var tokens = opts.token ? [opts.token] : activeTokens_();
  var link = APP_URL + (opts.go ? '?go=' + opts.go : '');
  var ok = 0, result = [];
  tokens.forEach(function (tok) {
    var msg = {
      message: {
        token: tok,
        webpush: {
          headers: { TTL: String(opts.ttl || 4 * 3600), Urgency: 'high' },
          notification: { title: title, body: body, icon: APP_URL + 'icon-192.png', tag: opts.tag || 'gym' },
          data: { link: link, go: opts.go || '' },
          fcm_options: { link: link }
        }
      }
    };
    var res = UrlFetchApp.fetch('https://fcm.googleapis.com/v1/projects/' + FCM_PROJECT + '/messages:send', {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': FCM_PROJECT },
      payload: JSON.stringify(msg)
    });
    var code = res.getResponseCode(), txt = res.getContentText();
    if (code === 200) { ok++; result.push('OK'); }
    else {
      result.push(code + ' ' + txt.slice(0, 200));
      // 手機把 App 刪掉或關掉通知：代碼失效，之後不再送
      if (code === 404 || /UNREGISTERED|registration-token-not-registered/.test(txt)) setTokenState_(tok, '失效');
    }
  });
  logNotify_(opts.cat || '', title, body, tokens.length ? result.join(' | ') : '沒有手機');
  return ok;
}
function logNotify_(cat, title, body, res) {
  try {
    var ss = SpreadsheetApp.openById(SSID), sh = ss.getSheetByName(LOG_SHEET);
    if (!sh) { sh = ss.insertSheet(LOG_SHEET); sh.appendRow(['時間', '類別', '標題', '內容', '結果']); }
    sh.appendRow([nowStr_(), cat, title, body, res]);
    if (sh.getLastRow() > 600) sh.deleteRows(2, 100); // 只留最近幾百筆
  } catch (e) {}
}

/* ---------- 定時檢查（每 15 分鐘跑一次） ---------- */
function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'notifyTick') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('notifyTick').timeBased().everyMinutes(15).create();
  return '已設定：每 15 分鐘檢查一次要不要發通知';
}
function hmToMin_(s) { var p = String(s || '0:0').split(':'); return (+p[0]) * 60 + (+p[1] || 0); }
function inQuiet_(cfg, m) {
  var a = hmToMin_(cfg.quietFrom), b = hmToMin_(cfg.quietTo);
  if (a === b) return false;
  return a < b ? (m >= a && m < b) : (m >= a || m < b);
}
function notifyTick() {
  var cfg = notifyCfg_();
  if (!cfg.on) return;
  var now = new Date(), today = Utilities.formatDate(now, TZ, 'yyyy-MM-dd');
  var m = hmToMin_(Utilities.formatDate(now, TZ, 'HH:mm'));
  var st = getJ_('tickState', {});

  // A2：訓練超過 2 小時還沒按完成（練到半夜也要提醒，所以不受安靜時段限制）
  var s = getJ_('sess', null);
  if (s && s.date && Date.now() - toDate_(s.date).getTime() > 4 * 86400000) { props_().deleteProperty('sess'); s = null; } // 太舊的就不管了
  if (s && cfg.t.A2 && !s.a2 && s.date === today && Date.now() - Number(s.startedAt) >= 2 * 3600000) {
    push_(s.day + '還沒按完成', '已經開始超過 2 小時，練完記得按「完成訓練，儲存」', { tag: 'session', go: 'resume', cat: 'A2' });
    s.a2 = true; setJ_('sess', s);
  }

  var paused = !!(cfg.pauseUntil && today <= cfg.pauseUntil);
  // 自訂提醒：使用者自己設的時間，不受安靜時段與每天上限限制（暫停時不發）
  if (!paused) runCustom_(cfg, today, m, st);

  if (inQuiet_(cfg, m) || paused) return;

  // G1：有新版本（每小時看一次 version.json）
  if (cfg.t.G1 && (!st.verAt || Date.now() - st.verAt > 3600000)) {
    st.verAt = Date.now(); setJ_('tickState', st);
    checkVersion_();
  }

  // 早上、傍晚各一次；錯過時間 3 小時內還會補發
  var mm = hmToMin_(cfg.morning), em = hmToMin_(cfg.evening);
  if (st.morning !== today && m >= mm && m < mm + 180) { st.morning = today; setJ_('tickState', st); runSlot_('morning', cfg, today); }
  else if (st.evening !== today && m >= em && m < em + 180) { st.evening = today; setJ_('tickState', st); runSlot_('evening', cfg, today); }
}
function runCustom_(cfg, today, m, st) {
  var list = cfg.custom || [];
  if (!list.length) return;
  var dow = Number(Utilities.formatDate(new Date(), TZ, 'u')), S = null;
  st.cu = st.cu || {};
  list.forEach(function (r) {
    if (!r || !r.id || r.on === 0 || !r.time) return;
    if ((r.days || []).indexOf(dow) < 0 || st.cu[r.id] === today) return;
    var t = hmToMin_(r.time);
    if (m < t || m >= t + 60) return; // 錯過 1 小時內補發
    st.cu[r.id] = today; setJ_('tickState', st);
    if (!S) S = stats_();
    var s = getJ_('sess', null), live = s && s.date === today;
    if (r.skip !== 0 && (S.trainedToday || live)) return;
    var auto = weekLine_(S) + (S.suggest && S.thisN < S.target ? '，今天練' + S.suggest + '？' : '');
    var txt = String(r.text || '').trim();
    push_(txt || '該去健身囉 💪', auto, { tag: 'custom-' + r.id, go: 'home', cat: 'CU' });
  });
  // 刪掉已經不存在的提醒
  Object.keys(st.cu).forEach(function (k) { if (!list.some(function (r) { return r && r.id === k; })) delete st.cu[k]; });
  setJ_('tickState', st);
}
function checkVersion_() {
  try {
    var res = UrlFetchApp.fetch(APP_URL + 'version.json?_t=' + Date.now(), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return;
    var info = JSON.parse(res.getContentText()), last = props_().getProperty('lastVer');
    if (!last) { props_().setProperty('lastVer', info.v); return; } // 第一次只記下來
    if (info.v === last) return;
    var notes = (info.log && info.log[0] && info.log[0].v === info.v) ? info.log[0].notes : [];
    if (push_('新版本 ' + info.v, (notes.slice(0, 2).join('；') || '打開 App 就能更新') , { tag: 'version', cat: 'G1', ttl: 86400 })) props_().setProperty('lastVer', info.v);
  } catch (e) {}
}

/* ---------- 早上／傍晚要發哪一則 ---------- */
function sentKey_(k) { return !!getJ_('sent', {})[k]; }
function markSent_(k) {
  var s = getJ_('sent', {}), cut = Date.now() - 60 * 86400000;
  Object.keys(s).forEach(function (x) { if (s[x] < cut) delete s[x]; });
  s[k] = Date.now(); setJ_('sent', s);
}
function runSlot_(slot, cfg, today) {
  var cnt = getJ_('dayCount', {});
  if (cnt.d !== today) cnt = { d: today, n: 0 };
  if (cnt.n >= (Number(cfg.max) || 2)) return;
  var cands = slot === 'morning' ? morningCands_(cfg, today) : eveningCands_(cfg, today);
  for (var i = 0; i < cands.length; i++) {
    var c = cands[i];
    if (c.key && sentKey_(c.key)) continue;
    if (push_(c.title, c.body, { tag: c.cat, go: c.go || '', cat: c.cat })) {
      if (c.key) markSent_(c.key);
      cnt.n++; setJ_('dayCount', cnt);
    }
    return; // 一個時段只發一則（優先順序最高的那則）
  }
}

// 從試算表算出統計（和網頁 derive() 同樣的定義）
function stats_() {
  var D = getData_(), today = D.today, T = toDate_(today), DAY = 86400000;
  function f(d) { return Utilities.formatDate(d, TZ, 'yyyy-MM-dd'); }
  function addD(s, n) { return f(new Date(toDate_(s).getTime() + n * DAY)); }
  function has(v) { return v !== '' && v !== null && v !== undefined && !isNaN(v); }
  var dow = Number(Utilities.formatDate(T, TZ, 'u')); // 1=週一
  var mon = addD(today, -(dow - 1));
  var rows = D.raw.map(function (r, i) { return { r: r, i: i }; })
    .filter(function (x) { return x.r.d <= today && Object.keys(x.r.items || {}).some(function (ex) { var it = x.r.items[ex]; return has(it.w) || has(it.k) || has(it.b); }); })
    .sort(function (a, b) { return a.r.d !== b.r.d ? (a.r.d < b.r.d ? -1 : 1) : a.i - b.i; })
    .map(function (x) { return x.r; });
  var dates = {}, lastByDay = {};
  rows.forEach(function (r) { dates[r.d] = 1; lastByDay[r.day] = r.d; });
  function wc(st) { var n = 0; for (var i = 0; i < 7; i++) if (dates[addD(st, i)]) n++; return n; }
  var thisN = wc(mon), doneDays = {};
  rows.forEach(function (r) { if (r.d >= mon && r.d <= today) doneDays[r.day] = 1; });
  var streak = 0; for (var w = 1; w < 260; w++) { if (wc(addD(mon, -7 * w)) >= D.target) streak++; else break; }
  // 突破：這次這個動作最重的一組比上次同動作最重的一組重
  var lastMax = {}, bkBy = {};
  rows.forEach(function (r) {
    var list = [];
    Object.keys(r.items || {}).forEach(function (ex) {
      var it = r.items[ex], cur = Math.max(has(it.k) ? Number(it.k) : 0, has(it.b) ? Number(it.b) : 0), prev = lastMax[ex] || 0;
      if (!cur) return;
      if (prev && cur > prev) list.push({ ex: ex, kg: cur, gain: Math.round((cur - prev) * 100) / 100 });
      lastMax[ex] = cur;
    });
    bkBy[r.id] = list;
  });
  var bkStreak = {}, lastSess = {};
  D.days.forEach(function (day) {
    var list = rows.filter(function (r) { return r.day === day; }).reverse(), n = 0;
    lastSess[day] = list[0] || null;
    for (var i = 0; i < list.length; i++) { if (bkBy[list[i].id].length) n++; else break; }
    bkStreak[day] = n;
  });
  var last = rows.length ? rows[rows.length - 1].d : '';
  var since = last ? Math.round((T - toDate_(last)) / DAY) : 999;
  var miss = D.days.filter(function (d) { return !doneDays[d]; })
    .sort(function (a, b) { return (lastByDay[a] || '0') < (lastByDay[b] || '0') ? -1 : 1; });
  return { D: D, today: today, dow: dow, mon: mon, thisN: thisN, target: D.target, streak: streak, miss: miss, suggest: miss[0] || null,
    lastByDay: lastByDay, since: since, trainedToday: !!dates[today], bkStreak: bkStreak, lastSess: lastSess, bkBy: bkBy, dates: dates, rows: rows, addD: addD };
}
function longGap_(S, cfg) {
  if (!cfg.t.D1) return '';
  var worst = null, wd = 0;
  S.D.days.forEach(function (d) {
    var lb = S.lastByDay[d]; if (!lb) return;
    var n = Math.round((toDate_(S.today) - toDate_(lb)) / 86400000);
    if (n >= 8 && n > wd) { wd = n; worst = d; }
  });
  return worst ? '（' + worst + '已經 ' + wd + ' 天沒練了）' : '';
}
function weekLine_(S) {
  return '這週 ' + S.thisN + '/' + S.target + (S.miss.length ? '，還缺' + S.miss.join('、') : '');
}

function morningCands_(cfg, today) {
  var out = [], S = stats_(), t = cfg.t;
  // A3：昨天（或更早）開始的訓練還沒存
  var s = getJ_('sess', null);
  if (s && s.date && s.date < today) {
    if (t.A3 && s.date >= S.addD(today, -3)) out.push({ cat: 'A3', key: 'A3:' + s.startedAt, go: 'resume', title: Number(s.date.slice(5, 7)) + '/' + Number(s.date.slice(8)) + ' 的' + s.day + '還沒儲存', body: '打開確認一下，按「完成訓練，儲存」或放棄這筆' });
  }
  // E1：每月 1 號，上個月結算
  if (t.E1 && today.slice(8) === '01') {
    var ld = S.addD(today, -1), ym = ld.slice(0, 7), dim = Number(ld.slice(8)), n = 0, bks = 0;
    Object.keys(S.dates).forEach(function (d) { if (d.slice(0, 7) === ym) n++; });
    S.rows.forEach(function (r) { if (r.d.slice(0, 7) === ym && S.bkBy[r.id].length) bks++; });
    // 這個月中間才開始記錄的話，只算開始記錄之後的天數
    var first = S.rows.length ? S.rows[0].d : '', from = 1;
    if (first.slice(0, 7) === ym) from = Number(first.slice(8));
    else if (!first || first > ld) from = dim + 1;
    var goal = Math.round((dim - from + 1) / 7 * S.target), pc = goal ? Math.round(n / goal * 100) : 0;
    if (goal >= 1) out.push({ cat: 'E1', key: 'E1:' + ym, go: 'goal', title: Number(ym.slice(5)) + ' 月結算', body: '練了 ' + n + ' 次（目標 ' + goal + '），達成率 ' + pc + '%' + (bks ? '，有 ' + bks + ' 次突破 ⭐' : '') + '。這個月也一起加油！' });
  }
  // C1：週一，連續每週達標
  if (t.C1 && S.dow === 1 && S.streak >= 2) {
    out.push({ cat: 'C1', key: 'C1:' + S.mon, title: '已經連續 ' + S.streak + ' 週達標 💪', body: '新的一週開始，本週目標 ' + S.target + ' 次，別讓紀錄斷掉' });
  }
  // B3：本週剛達標
  if (t.B3 && S.thisN >= S.target) {
    out.push({ cat: 'B3', key: 'B3:' + S.mon, title: '本週 ' + S.thisN + '/' + S.target + ' 全部完成 🎉', body: '這週都做好了，好好休息、好好恢復' });
  }
  // C2：最近一次訓練延續了連續突破
  if (t.C2) {
    S.D.days.forEach(function (day) {
      var ls = S.lastSess[day];
      if (!ls || S.bkStreak[day] < 2 || ls.d < S.addD(today, -2)) return;
      var b = S.bkBy[ls.id].slice().sort(function (x, y) { return y.gain - x.gain; })[0];
      out.push({ cat: 'C2', key: 'C2:' + ls.id, go: 'home', title: day + '連續 ' + S.bkStreak[day] + ' 次突破 ⭐', body: (b ? b.ex + ' ' + b.kg + ' kg（+' + b.gain + '）。' : '') + '保持節奏，下次繼續挑戰' });
    });
  }
  if (S.trainedToday || S.thisN >= S.target) return out;
  // B4：很多天沒練
  if (t.B4 && S.since >= 4 && S.since < 999) {
    out.push({ cat: 'B4', key: 'B4:' + today, title: '已經 ' + S.since + ' 天沒練了', body: '今天動一下吧' + (S.suggest ? '，建議練' + S.suggest : '') + '。' + weekLine_(S) });
  }
  // B1：本週還沒達標（D1 太久沒練的訓練日附在後面）
  if (t.B1) {
    out.push({ cat: 'B1', key: 'B1:' + today, title: weekLine_(S), body: (S.suggest ? '今天練' + S.suggest + '？' : '今天來練一下？') + longGap_(S, cfg) });
  }
  return out;
}
function eveningCands_(cfg, today) {
  var out = [], S = stats_(), t = cfg.t;
  if (t.B3 && S.thisN >= S.target) {
    out.push({ cat: 'B3', key: 'B3:' + S.mon, title: '本週 ' + S.thisN + '/' + S.target + ' 全部完成 🎉', body: '這週都做好了，好好休息、好好恢復' });
  }
  var s = getJ_('sess', null);
  var live = s && s.date === today;
  if (t.B2 && !S.trainedToday && !live && S.thisN < S.target) {
    out.push({ cat: 'B2', key: 'B2:' + today, title: '今天還沒練', body: weekLine_(S) + (S.suggest ? '，建議練' + S.suggest : '') + longGap_(S, cfg) });
  }
  return out;
}

/* ---------- 手動測試用（在 Apps Script 編輯器直接執行） ---------- */
function debugPreview() {
  var cfg = notifyCfg_(), today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  Logger.log(JSON.stringify({ morning: morningCands_(cfg, today), evening: eveningCands_(cfg, today) }, null, 1));
}
// 查目前授權到哪些權限；若缺「firebase.messaging」，執行這個會跳出授權畫面補上
// （2026-12-01：第一次授權時 Google 沒有列出 Firebase 那一項，要靠 requireScopes 才會問）
function debugScopes() {
  ScriptApp.requireScopes(ScriptApp.AuthMode.FULL, ['https://www.googleapis.com/auth/firebase.messaging']);
  var t = ScriptApp.getOAuthToken();
  Logger.log(UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + t, { muteHttpExceptions: true }).getContentText());
}
