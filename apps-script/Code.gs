var SSID = '10rCfwHKfLNkLQRd9AInudcuVDsqTFryCfSKh6Nlomrk';
var TZ = 'Asia/Taipei';
var KEY = { '熱身': 'w', '正式': 'k', '突破': 'b', '次數': 'r' };
// 腹肌（羅馬椅抬腿）欄位：名稱刻意不含底線，避免被當成動作欄位；附加在各訓練日表最右邊，不影響「訓練紀錄」公式
var ABS_COLS = ['抬腿次數', '抬腿組數'];

// 建議設定一組自己的密碼（與前端網頁設定的 Token 一致），避免網址外流被別人讀寫
// 若暫時不想設密碼，可留空 ''
var API_TOKEN = '';

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkToken_(token) {
  if (API_TOKEN && String(token || '') !== API_TOKEN) {
    throw new Error('Token 驗證失敗，請檢查設定');
  }
}

function doGet(e) {
  var p = (e && e.parameter) ? e.parameter : {};
  if (p.api === '1') {
    try {
      checkToken_(p.token);
      return jsonOut_({ ok: true, data: getData_() });
    } catch (err) {
      return jsonOut_({ ok: false, error: err.message });
    }
  }
  var t = HtmlService.createTemplateFromFile('index');
  t.payload = JSON.stringify(getData_());
  return t.evaluate()
    .setTitle('重訓紀錄')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) ? e.postData.contents : '{}');
    checkToken_(body.token);
    var action = body.action;
    var payload = body.payload || {};
    LITE_ = !!body.lite && action !== 'getData' && action !== 'addExercise' && action !== 'updateExercise';
    var data;
    if (action === 'getData') data = getData_();
    else if (action === 'saveWorkout') { data = saveWorkout(payload); clearSess_(payload); }
    else if (action === 'updateWorkout') data = updateWorkout(payload);
    else if (action === 'deleteWorkout') data = deleteWorkout(payload);
    else if (action === 'saveBody') data = saveBody(payload);
    else if (action === 'updateBody') data = updateBody(payload);
    else if (action === 'deleteBody') data = deleteBody(payload);
    else if (action === 'addExercise') data = addExercise(payload);
    else if (action === 'updateExercise') data = updateExercise(payload);
    else if (action === 'saveNotify') data = saveNotify(payload);
    else if (action === 'testNotify') data = testNotify(payload);
    else if (action === 'sessionPing') data = sessionPing(payload);
    else throw new Error('未知的操作：' + action);
    return jsonOut_({ ok: true, data: data });
  } catch (err) {
    return jsonOut_({ ok: false, error: err.message });
  }
}

function getData() { return getData_(); }
// 訓練存好了：清掉「訓練進行中」狀態，之後不會再提醒還沒存
function clearSess_(p) {
  try { var sp = PropertiesService.getScriptProperties(), s = JSON.parse(sp.getProperty('sess') || 'null'); if (s && (!s.date || s.date <= p.date)) sp.deleteProperty('sess'); } catch (e) {}
}

function fmt_(v) { return v instanceof Date ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v || ''); }

function getData_() {
  var ss = SpreadsheetApp.openById(SSID);
  // 前端 v2.2 起直接用 raw 自行展開每一組，不再讀「訓練紀錄」公式表（讀取比較快，也包含新增的動作）
  var menu = ss.getSheetByName('動作').getDataRange().getDisplayValues().slice(1)
    .filter(function (r) { return r[0]; })
    .map(function (r) { return { ex: r[0], day: r[1], part: r[2], w: Number(r[3]) || 0, k: Number(r[4]) || 0 }; });
  var cfg = ss.getSheetByName('設定');
  var days = String(cfg.getRange('B3').getValue()).split(',').map(function (s) { return s.trim(); }).filter(String);
  var raw = [];
  days.forEach(function (day) {
    var sh = ss.getSheetByName(day + '紀錄');
    if (!sh || sh.getLastRow() < 2) return;
    var v = sh.getDataRange().getValues(), hdr = v[0];
    var ai = hdr.indexOf(ABS_COLS[0]), as = hdr.indexOf(ABS_COLS[1]);
    v.slice(1).forEach(function (r) {
      if (!r[0] || !r[1]) return;
      var items = {};
      hdr.forEach(function (h, i) {
        var m = String(h).match(/^(.*)_(熱身|正式|突破|次數)$/);
        if (!m) return;
        (items[m[1]] = items[m[1]] || {})[KEY[m[2]]] = (r[i] === '' ? '' : Number(r[i]));
      });
      var abs = (ai >= 0 && r[ai] !== '') ? { r: Number(r[ai]), s: (as >= 0 && r[as] !== '') ? Number(r[as]) : '' } : null;
      raw.push({ id: String(r[0]), day: day, d: fmt_(r[1]), items: items, abs: abs });
    });
  });
  var bsh = ss.getSheetByName('身體狀況');
  var body = (bsh && bsh.getLastRow() > 1) ? bsh.getRange(2, 1, bsh.getLastRow() - 1, 7).getValues()
    .filter(function (r) { return r[0] && r[1]; })
    .map(function (r) { return { id: String(r[0]), d: fmt_(r[1]), f: Number(r[2]) || 0, sleep: r[3] === '' ? '' : String(r[3]), sore: String(r[4] || ''), note: String(r[5] || ''), st: String(r[6] || '') }; }) : [];
  var now = new Date();
  return {
    now: Utilities.formatDate(now, TZ, 'yyyy-MM-dd HH:mm'),
    today: Utilities.formatDate(now, TZ, 'yyyy-MM-dd'),
    target: Number(cfg.getRange('B2').getValue()) || 3,
    days: days, menu: menu, raw: raw, body: body,
    notify: (typeof notifyCfg_ === 'function') ? notifyCfg_() : null
  };
}

function newId_() { return Utilities.getUuid().slice(0, 8); }
function toDate_(s) { return Utilities.parseDate(s, TZ, 'yyyy-MM-dd'); }
function num_(v) { return (v === '' || v === null || v === undefined || isNaN(Number(v))) ? '' : Number(v); }
// 前端送 lite:true 時，寫完只回 {saved:true}，不再重讀整份試算表（儲存快很多）
var LITE_ = false;
function withLock_(fn) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { fn(); SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
  return LITE_ ? { saved: true } : getData_();
}
function findRowOrNull_(sh, id) {
  if (!id || sh.getLastRow() < 2) return null;
  var ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 1;
  return null;
}
function findRow_(sh, id) {
  var r = findRowOrNull_(sh, id);
  if (!r) throw new Error('找不到這筆紀錄（可能已被刪除）');
  return r;
}
function ensureAbsCols_(sh) {
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var miss = ABS_COLS.filter(function (c) { return hdr.indexOf(c) < 0; });
  if (miss.length) sh.getRange(1, sh.getLastColumn() + 1, 1, miss.length).setValues([miss]);
}
// 有 ID 就覆寫、沒有就新增：前端重送同一筆時不會重複
function upsert_(sh, id, row) {
  var r = findRowOrNull_(sh, id);
  if (r) sh.getRange(r, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}
function workoutRow_(sh, p, id) {
  var hdr = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  var by = {};
  (p.items || []).forEach(function (it) { by[it.ex] = it; });
  return hdr.map(function (h) {
    h = String(h);
    if (h === 'ID') return id;
    if (h === '日期') return toDate_(p.date);
    if (h === ABS_COLS[0]) return p.abs ? num_(p.abs.r) : '';
    if (h === ABS_COLS[1]) return p.abs ? num_(p.abs.s) : '';
    var m = h.match(/^(.*)_(熱身|正式|突破|次數)$/);
    if (!m || !by[m[1]]) return '';
    return num_(by[m[1]][KEY[m[2]]]);
  });
}
function bodyRow_(b, id) {
  return [id, toDate_(b.date), num_(b.f), num_(b.sleep), b.sore || '', b.note || '', b.st || ''];
}
function daySheet_(day) {
  var sh = SpreadsheetApp.openById(SSID).getSheetByName(day + '紀錄');
  if (!sh) throw new Error('找不到 ' + day + '紀錄');
  return sh;
}
function bodySheet_() { return SpreadsheetApp.openById(SSID).getSheetByName('身體狀況'); }

function saveWorkout(p) {
  return withLock_(function () {
    var sh = daySheet_(p.day);
    ensureAbsCols_(sh);
    var id = p.id || newId_();
    upsert_(sh, id, workoutRow_(sh, p, id));
    if (p.body) {
      var b = bodySheet_(), bid = p.body.id || newId_();
      p.body.date = p.date;
      upsert_(b, bid, bodyRow_(p.body, bid));
      b.getRange(findRow_(b, bid), 2).setNumberFormat('yyyy-mm-dd');
    }
  });
}
function updateWorkout(p) {
  return withLock_(function () {
    var sh = daySheet_(p.day);
    ensureAbsCols_(sh);
    var r = findRow_(sh, p.id), row = workoutRow_(sh, p, p.id);
    sh.getRange(r, 1, 1, row.length).setValues([row]);
  });
}
function deleteWorkout(p) {
  return withLock_(function () { var sh = daySheet_(p.day); sh.deleteRow(findRow_(sh, p.id)); });
}
function saveBody(p) {
  return withLock_(function () {
    var b = bodySheet_(), bid = p.id || newId_();
    upsert_(b, bid, bodyRow_(p, bid));
    b.getRange(findRow_(b, bid), 2).setNumberFormat('yyyy-mm-dd');
  });
}
function updateBody(p) {
  return withLock_(function () { var b = bodySheet_(), r = findRow_(b, p.id); b.getRange(r, 1, 1, 7).setValues([bodyRow_(p, p.id)]); });
}
function deleteBody(p) {
  return withLock_(function () { var b = bodySheet_(); b.deleteRow(findRow_(b, p.id)); });
}
function addExercise(p) {
  return withLock_(function () {
    var ex = String(p.ex || '').trim(), day = String(p.day || '').trim();
    if (!ex || !day) throw new Error('請填寫動作名稱與訓練日');
    var ss = SpreadsheetApp.openById(SSID);
    var msh = ss.getSheetByName('動作');
    var rows = msh.getDataRange().getValues();
    for (var i = 1; i < rows.length; i++) {
      if (String(rows[i][0]).trim() === ex && String(rows[i][1]).trim() === day) {
        throw new Error('這個訓練日已經有「' + ex + '」了');
      }
    }
    var w = num_(p.w), k = num_(p.k);
    msh.appendRow([ex, day, String(p.part || '').trim(), w === '' ? 0 : w, k === '' ? 0 : k, day === '腿日' ? 10 : 8, 3, '']);
    var dsh = daySheet_(day);
    var col = dsh.getLastColumn() + 1;
    dsh.getRange(1, col, 1, 4).setValues([[ex + '_熱身', ex + '_正式', ex + '_突破', ex + '_次數']]);
  });
}
function updateExercise(p) {
  return withLock_(function () {
    var oldEx = String(p.oldEx || '').trim(), newEx = String(p.ex || '').trim(), day = String(p.day || '').trim();
    if (!oldEx || !newEx || !day) throw new Error('動作名稱不可為空');
    var ss = SpreadsheetApp.openById(SSID);
    var msh = ss.getSheetByName('動作');
    var rows = msh.getDataRange().getValues();
    var targetRow = -1;
    for (var i = 1; i < rows.length; i++) {
      var rEx = String(rows[i][0]).trim(), rDay = String(rows[i][1]).trim();
      if (rEx === oldEx && rDay === day) targetRow = i + 1;
      else if (newEx !== oldEx && rEx === newEx && rDay === day) throw new Error('「' + newEx + '」已經存在');
    }
    if (targetRow < 0) throw new Error('找不到「' + oldEx + '」');
    var w = num_(p.w), k = num_(p.k);
    msh.getRange(targetRow, 1, 1, 5).setValues([[newEx, day, String(p.part || '').trim(), w === '' ? 0 : w, k === '' ? 0 : k]]);
    if (newEx !== oldEx) {
      var dsh = daySheet_(day);
      var hdr = dsh.getRange(1, 1, 1, dsh.getLastColumn()).getValues()[0];
      var changed = false;
      var newHdr = hdr.map(function (h) {
        var s = String(h);
        var m = s.match(/^(.*)_(熱身|正式|突破|次數)$/);
        if (m && m[1] === oldEx) { changed = true; return newEx + '_' + m[2]; }
        return h;
      });
      if (changed) dsh.getRange(1, 1, 1, newHdr.length).setValues([newHdr]);
    }
  });
}
