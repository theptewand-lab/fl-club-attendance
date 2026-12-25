/**
 * เช็คชื่อชุมนุมภาษาต่างประเทศ ม.6 (หลังบ้าน)
 * อ่านรายชื่อจากแท็บ "ชีต1" และบันทึกลงแท็บ "เช็คชื่อ" ของชีทเดิม
 * ต้องมีไฟล์ Config.gs ที่กำหนด SHEET_ID (ดู README.md)
 */
const T_ROSTER = 'ชีต1', T_LOG = 'เช็คชื่อ';
const START = '2026-10-14', END = '2027-03-31';          // เรียนทุกวันศุกร์ในช่วงนี้
const STATUSES = ['มา', 'ขาด', 'ลากิจ', 'ลาป่วย', 'ไปกิจกรรม'];
const DEFAULT_OFF = { '2026-10-23': 'วันปิยมหาราช', '2027-01-01': 'วันขึ้นปีใหม่' };
const MAX_TRIES = 15;                                     // ใส่รหัสผิดได้กี่ครั้งใน 10 นาที

/** รันครั้งเดียวตอนติดตั้ง: สร้างรหัสครู (ดูได้ใน Execution log) */
function setup() {
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('PIN')) p.setProperty('PIN', String(parseInt(Utilities.getUuid().slice(0, 8), 16) % 900000 + 100000));
  if (!p.getProperty('SECRET')) p.setProperty('SECRET', (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''));
  Logger.log('นักเรียนในรายชื่อ: ' + students_(book_()).length + ' คน');
  Logger.log('รหัสครู: ' + p.getProperty('PIN'));
}

function doGet() { return json_({ ok: true, service: 'club-attendance' }); }

function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents);
    if (b.action === 'login') return json_({ ok: true, token: login_(b.pin) });
    if (!b.token || b.token !== prop_('SECRET')) throw user_('กรุณาใส่รหัสครูอีกครั้ง', 'auth');
    const fn = { load: load_, save: save_, off: off_ }[b.action];
    if (!fn) throw user_('ไม่รู้จักคำสั่ง');
    return json_(Object.assign({ ok: true }, fn(b)));
  } catch (err) {
    if (!err.isUser) console.error(err.stack || err);
    return json_({ ok: false, code: err.code || '', error: err.isUser ? err.message : 'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง' });
  }
}

function login_(pin) {
  const c = CacheService.getScriptCache(), n = Number(c.get('tries') || 0);
  if (n >= MAX_TRIES) throw user_('ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่');
  if (String(pin || '').trim() !== prop_('PIN')) {
    c.put('tries', String(n + 1), 600);
    throw user_('รหัสครูไม่ถูกต้อง');
  }
  return prop_('SECRET');
}

function load_() {
  const ss = book_(), marks = {};
  log_(ss).forEach(function (r) {
    if (r.date && STATUSES.indexOf(r.status) >= 0) (marks[r.date] = marks[r.date] || {})[r.id] = r.status;
  });
  return { students: students_(ss), marks: marks, off: offDays_() };
}

/** b.date = yyyy-MM-dd, b.marks = { รหัสนักเรียน: สถานะ หรือ '' เพื่อล้าง } */
function save_(b) {
  assertFriday_(b.date);
  const marks = b.marks || {}, ids = Object.keys(marks);
  if (!ids.length || ids.length > 500) throw user_('ไม่มีข้อมูลให้บันทึก');
  return locked_(function () {
    const ss = book_(), sh = ss.getSheetByName(T_LOG), names = {};
    students_(ss).forEach(function (s) { names[s.id] = s.name; });
    ids.forEach(function (id) {
      if (!names[id]) throw user_('ไม่พบรหัสนักเรียน ' + id + ' ในรายชื่อ');
      if (marks[id] !== '' && STATUSES.indexOf(marks[id]) < 0) throw user_('สถานะไม่ถูกต้อง');
    });
    const now = new Date(), rowOf = {}, add = [];
    log_(ss).forEach(function (r) { if (r.date === b.date) rowOf[r.id] = r.row; });
    const upd = ids.filter(function (id) { return rowOf[id]; });
    if (upd.length) {                                     // แก้เฉพาะช่องสถานะและเวลาบันทึก
      const rows = upd.map(function (id) { return rowOf[id]; });
      const top = Math.min.apply(null, rows), rg = sh.getRange(top, 4, Math.max.apply(null, rows) - top + 1, 2), v = rg.getValues();
      upd.forEach(function (id) { v[rowOf[id] - top] = [marks[id], now]; });
      rg.setValues(v);
    }
    const day = Utilities.parseDate(b.date, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd');
    ids.forEach(function (id) { if (!rowOf[id] && marks[id]) add.push([day, Number(id) || id, names[id], marks[id], now]); });
    if (add.length) {
      const at = sh.getLastRow() + 1, lack = at + add.length - 1 - sh.getMaxRows();
      if (lack > 0) sh.insertRowsAfter(sh.getMaxRows(), lack + 200);
      sh.getRange(at, 1, add.length, 1).setNumberFormat('dd mmm yyyy');
      sh.getRange(at, 1, add.length, 5).setValues(add);
    }
    return { saved: ids.length };
  });
}

/** ตั้งหรือยกเลิกวันงดเรียน */
function off_(b) {
  assertFriday_(b.date);
  return locked_(function () {
    const o = offDays_();
    if (b.off) o[b.date] = String(b.reason || 'งดเรียน').replace(/\s+/g, ' ').trim().slice(0, 60) || 'งดเรียน';
    else delete o[b.date];
    PropertiesService.getScriptProperties().setProperty('OFF', JSON.stringify(o));
    return { off: o };
  });
}

/* ---------- ตัวช่วย ---------- */
function book_() { return SpreadsheetApp.openById(SHEET_ID); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function offDays_() { const s = prop_('OFF'); return s ? JSON.parse(s) : DEFAULT_OFF; }

function students_(ss) {
  // ใช้ค่าที่แสดง เพราะช่องห้อง เช่น 6/2 ถูกเก็บในชีทเป็นวันที่
  return ss.getSheetByName(T_ROSTER).getRange('B2:E400').getDisplayValues()
    .filter(function (r) { return /^\d+$/.test(r[0].trim()) && r[1].trim(); })
    .map(function (r) { return { id: r[0].trim(), name: r[1].replace(/\s+/g, ' ').trim(), room: r[2].trim(), no: r[3].trim() }; });
}

function log_(ss) {
  const sh = ss.getSheetByName(T_LOG), n = sh.getLastRow() - 1, tz = ss.getSpreadsheetTimeZone();
  if (n < 1) return [];
  return sh.getRange(2, 1, n, 4).getValues().map(function (r, i) {
    return { row: i + 2, date: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : '', id: String(r[1]).trim(), status: String(r[3]).trim() };
  });
}

function assertFriday_(d) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '') || d < START || d > END || new Date(d + 'T00:00:00Z').getUTCDay() !== 5) throw user_('วันที่ไม่ใช่วันศุกร์ในภาคเรียนนี้');
}

function locked_(fn) {
  const l = LockService.getScriptLock();
  if (!l.tryLock(20000)) throw user_('มีคนกำลังบันทึกอยู่ กรุณาลองใหม่');
  try { const r = fn(); SpreadsheetApp.flush(); return r; } finally { l.releaseLock(); }
}

function user_(m, code) { const e = new Error(m); e.isUser = true; e.code = code; return e; }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
