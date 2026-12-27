'use strict';
const START = '2026-10-14', END = '2027-03-31', RISK = 80;
const ST = {
  'มา': { k: 'come', short: 'มา', img: 'present' },
  'ขาด': { k: 'miss', short: 'ขาด', img: 'absent' },
  'ลากิจ': { k: 'errand', short: 'ลากิจ', img: 'errand' },
  'ลาป่วย': { k: 'sick', short: 'ลาป่วย', img: 'sick' },
  'ไปกิจกรรม': { k: 'act', short: 'กิจกรรม', img: 'activity' },
};
const NAMES = Object.keys(ST);
const M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const ML = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
const bangkok = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok', dateStyle: 'short' }).format(new Date());

window.TODAY = bangkok();
window.FRIDAYS = (() => {
  const out = [], d = new Date(START + 'T00:00:00Z');
  for (; d.toISOString().slice(0, 10) <= END; d.setUTCDate(d.getUTCDate() + 1)) if (d.getUTCDay() === 5) out.push(d.toISOString().slice(0, 10));
  return out;
})();

const $ = s => document.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const dShort = d => `${+d.slice(8)} ${M[d.slice(5, 7) - 1]}`;
const dLong = d => `${+d.slice(8)} ${ML[d.slice(5, 7) - 1]} ${+d.slice(0, 4) + 543}`;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { } } };

const DEMO = !window.API_URL || new URLSearchParams(location.search).has('demo');
const S = { students: [], marks: {}, off: {}, date: null, view: 'check', room: '', q: '', only: '', sort: 'risk', token: null };
let pending = {};                       // { วันที่: { รหัส: สถานะ } } ที่ยังไม่ถึงชีท

/* ---------- ติดต่อหลังบ้าน ---------- */
async function api(action, data = {}) {
  if (DEMO) return window.demoApi(action, data);
  let r;
  try {
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    r = await fetch(window.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: S.token, ...data }) });
    r = await r.json();
  } catch { throw Object.assign(new Error('เชื่อมต่อไม่ได้ กรุณาตรวจอินเทอร์เน็ต'), { net: true }); }
  if (!r.ok) throw Object.assign(new Error(r.error), { code: r.code });
  return r;
}

let timer, busy = false, wait = 2000;
const hasPending = () => Object.keys(pending).length > 0;
function setMarks(date, m) {
  const day = S.marks[date] ||= {};
  for (const id in m) {
    if (m[id]) day[id] = m[id]; else delete day[id];
    (pending[date] ||= {})[id] = m[id];
  }
  if (!DEMO) store.set('club-pending', JSON.stringify(pending));
  clearTimeout(timer); timer = setTimeout(flush, 700); saved('wait');
}
async function flush() {
  clearTimeout(timer);
  if (busy || !hasPending()) return;
  busy = true; saved('wait');
  const date = Object.keys(pending)[0], sent = { ...pending[date] };
  let next = 50;
  try {
    await api('save', { date, marks: sent });
    for (const id in sent) if (pending[date][id] === sent[id]) delete pending[date][id];
    if (!Object.keys(pending[date]).length) delete pending[date];
    if (!DEMO) store.set('club-pending', hasPending() ? JSON.stringify(pending) : null);
    wait = 2000;
  } catch (e) {
    if (e.code === 'auth') { busy = false; return askLogin(e.message); }
    saved('fail', e.message); next = wait = Math.min(wait * 2, 60000);
  }
  busy = false;
  if (hasPending()) timer = setTimeout(flush, next); else saved('ok');
}
let hide;
function saved(s, msg) {
  const t = $('#toast'); clearTimeout(hide); t.hidden = false; t.className = 'toast ' + s;
  t.textContent = s === 'wait' ? 'กำลังบันทึก' : s === 'ok' ? (DEMO ? 'โหมดตัวอย่าง ไม่ได้บันทึกจริง' : 'บันทึกลงชีทแล้ว') : s === 'fail' ? `ยังไม่ได้บันทึก: ${msg} จะลองใหม่ให้เอง` : msg;
  if (s !== 'wait' && s !== 'fail') hide = setTimeout(() => t.hidden = true, 2200);
}
const say = m => saved('info', m);
addEventListener('online', flush);
addEventListener('beforeunload', e => { if (hasPending() && !DEMO) { flush(); e.preventDefault(); } });

/* ---------- เริ่มใช้งาน ---------- */
function show(id) { for (const x of ['login', 'loading', 'check', 'report']) $('#' + x).hidden = x !== id; $('#tabs').hidden = id === 'login' || id === 'loading'; }
function askLogin(msg = '') { S.token = null; store.set('club-token', null); $$('dialog[open]').forEach(d => d.close()); show('login'); $('#login .err').textContent = msg; $('#pin').focus(); }

$('#login').onsubmit = async e => {
  e.preventDefault();
  const b = $('#login .main'), err = $('#login .err'); b.disabled = true; b.textContent = 'กำลังตรวจรหัส'; err.textContent = '';
  try { S.token = (await api('login', { pin: $('#pin').value })).token; store.set('club-token', S.token); $('#pin').value = ''; await load(); }
  catch (x) { show('login'); err.textContent = x.message; }
  b.disabled = false; b.textContent = 'เข้าใช้งาน';
};

let loadedAt = 0;
async function load(quiet) {
  if (!quiet) show('loading');
  const r = await api('load');
  const num = x => x.split('/').map(Number);
  S.students = r.students.sort((a, b) => num(a.room)[0] - num(b.room)[0] || num(a.room)[1] - num(b.room)[1] || a.no - b.no);   // เรียงห้อง แล้วเลขที่
  S.marks = r.marks; S.off = r.off; loadedAt = Date.now();
  for (const d in pending) for (const id in pending[d]) { const v = pending[d][id]; (S.marks[d] ||= {}); v ? S.marks[d][id] = v : delete S.marks[d][id]; }
  S.date ||= FRIDAYS.filter(d => d <= TODAY && !S.off[d]).pop() || FRIDAYS[0];
  draw(quiet);
  if (hasPending()) flush();
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return flush();
  if (bangkok() !== TODAY) return location.reload();
  if (S.token && Date.now() - loadedAt > 60000 && !hasPending() && !document.querySelector('dialog[open]')) load(true).catch(() => { });
});
$('#tabs').onclick = e => { const v = e.target.dataset.view; if (v) { $('.undo')?.remove(); S.view = v; draw(); scrollTo(0, 0); } };

function draw(keep) {
  show(S.view);
  $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === S.view));
  if (S.view === 'report') return drawReport();
  drawStamps(keep); drawDay(); drawRooms(); drawList();
}

/* ---------- เช็คชื่อ ---------- */
const mark = (id, d = S.date) => S.marks[d]?.[id] || '';
const tally = d => { const t = { done: 0 }; for (const n of NAMES) t[n] = 0; for (const s of S.students) { const m = mark(s.id, d); if (m) { t[m]++; t.done++; } } return t; };
const rooms = () => [...new Set(S.students.map(s => s.room))];

function stampState(d) {
  if (S.off[d]) return ['off', 'งดเรียน'];
  const n = tally(d).done;
  if (n && n >= S.students.length) return ['full', 'ครบ'];
  if (n) return ['part', `${n}/${S.students.length}`];
  return d === TODAY ? ['now', 'วันนี้'] : d < TODAY ? ['empty', 'ยังไม่เช็ค'] : ['next', ''];
}
function drawStamps(keep) {
  $('#stamps').innerHTML = FRIDAYS.map(d => {
    const [c, t] = stampState(d);
    return `<button class="stamp ${c}" data-d="${d}" aria-pressed="${d === S.date}" aria-label="ศุกร์ที่ ${dLong(d)} ${t}"><b>${+d.slice(8)}</b><span>${M[d.slice(5, 7) - 1]}</span><small>${t}</small></button>`;
  }).join('');
  if (!keep) centerStamp();
}
function centerStamp() { const w = $('#stamps'), x = w.querySelector('[aria-pressed=true]'); if (x) w.scrollLeft = x.offsetLeft - (w.clientWidth - x.offsetWidth) / 2; }
$('#stamps').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.date = b.dataset.d; S.only = ''; const x = $('#stamps').scrollLeft; draw(true); $('#stamps').scrollLeft = x; $(`#stamps [data-d="${S.date}"]`).focus({ preventScroll: true }); };

function drawDay() {
  const d = S.date, t = tally(d), all = S.students.length, left = all - t.done, off = S.off[d];
  $('#tools').hidden = $('#list').hidden = !!off;
  if (off) {
    $('#day').innerHTML = `<div class="offday"><img src="img/errand.webp" alt="" width="170" height="170"><div><h2>ศุกร์ที่ ${dLong(d)}</h2><p>${esc(off)}</p>
      <button data-do="on">มีเรียนวันนี้ เปิดให้เช็คชื่อ</button></div></div>`;
    return;
  }
  const session = FRIDAYS.filter(x => !S.off[x]), pic = left === 0 && all ? 'done' : 'present';
  $('#day').innerHTML = `<div class="dayhead"><div><h2>ศุกร์ที่ ${dLong(d)}</h2>
      <p>${d > TODAY ? 'ยังไม่ถึงวันเรียน ลงการลาล่วงหน้าได้' : `ครั้งที่ ${session.indexOf(d) + 1} จาก ${session.length} ครั้ง`}</p></div>
      <img src="img/${pic}.webp" alt="" width="104" height="104"></div>
    <div class="bar" role="img" aria-label="เช็คแล้ว ${t.done} จาก ${all} คน">${NAMES.map(n => t[n] ? `<i class="${ST[n].k}" style="flex:${t[n]}"></i>` : '').join('')}${left ? `<i style="flex:${left}"></i>` : ''}</div>
    <div class="counts">${NAMES.map(n => `<button class="${ST[n].k}" data-only="${n}" aria-pressed="${S.only === n}"><b>${t[n]}</b>${ST[n].short}</button>`).join('')}
      <button data-only="-" aria-pressed="${S.only === '-'}"><b>${left}</b>ยังไม่เช็ค</button></div>
    <div class="acts">
      ${left ? `<button class="main" data-do="call">ขานชื่อทีละคน</button>` : ''}
      ${left && d <= TODAY ? `<button data-do="rest">${t.done ? `ที่เหลือ ${left} คน มาเรียน` : 'มาเรียนทุกคน'}</button>` : ''}
      ${t.done ? `<button data-do="copy">คัดลอกสรุปส่ง LINE</button>` : ''}
      ${t.done ? '' : `<button data-do="off">งดเรียน</button>`}
    </div>`;
}
$('#day').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.only) { S.only = S.only === b.dataset.only ? '' : b.dataset.only; drawDay(); drawList(); $(`#day [data-only="${b.dataset.only}"]`).focus(); return; }
  ({
    call: openCall, copy: copyDay,
    rest() {
      const m = {}; S.students.forEach(s => { if (!mark(s.id)) m[s.id] = 'มา'; });
      const date = S.date, ids = Object.keys(m);
      setMarks(date, m); draw(true); undo(`ลงว่ามาเรียน ${ids.length} คน`, () => { setMarks(date, Object.fromEntries(ids.map(i => [i, '']))); draw(true); });
    },
    off() { $('#reason').value = ''; $('#offdlg').returnValue = ''; $('#offdlg').showModal(); },
    on: () => setOff(false),
  })[b.dataset.do]();
};
function undo(msg, fn) {
  $('.undo')?.remove();
  const u = document.createElement('div'); u.className = 'undo'; u.setAttribute('role', 'status'); u.innerHTML = `<span>${msg}</span><button>เลิกทำ</button>`;
  u.lastChild.onclick = () => { u.remove(); fn(); };
  document.body.append(u); setTimeout(() => u.remove(), 8000);
}
$('#offdlg').onclose = () => { if ($('#offdlg').returnValue === 'yes') setOff(true, $('#reason').value.trim()); };
async function setOff(off, reason) {
  const date = S.date;
  try { S.off = (await api('off', { date, off, reason })).off; draw(true); say(off ? 'ตั้งเป็นวันงดเรียนแล้ว' : 'เปิดให้เช็คชื่อแล้ว'); }
  catch (e) { e.code === 'auth' ? askLogin(e.message) : say(e.message); }
}
async function copyDay() {
  const t = tally(S.date), lines = ['เช็คชื่อชุมนุมภาษาต่างประเทศ ม.6', `วันศุกร์ที่ ${dLong(S.date)}`, NAMES.map(n => `${n} ${t[n]}`).join(' / ') + ` (ทั้งหมด ${S.students.length} คน)`];
  for (const n of NAMES.slice(1)) if (t[n]) lines.push('', `${n} ${t[n]} คน`, ...S.students.filter(s => mark(s.id) === n).map((s, i) => `${i + 1}. ${s.name} (${s.room} เลขที่ ${s.no})`));
  const left = S.students.length - t.done; if (left) lines.push('', `ยังไม่ได้เช็ค ${left} คน`);
  try { await navigator.clipboard.writeText(lines.join('\n')); say('คัดลอกแล้ว นำไปวางใน LINE ได้เลย'); }
  catch { say('คัดลอกไม่ได้ในเบราว์เซอร์นี้ กรุณาเปิดด้วย Chrome หรือ Safari'); }
}

function drawRooms() {
  $('#rooms').innerHTML = ['', ...rooms()].map(r => `<button data-r="${esc(r)}" aria-pressed="${S.room === r}">${r ? esc(r) : 'ทุกห้อง'}</button>`).join('');
}
$('#rooms').onclick = e => { const r = e.target.dataset.r; if (r == null) return; S.room = r; $$('#rooms button').forEach(b => b.setAttribute('aria-pressed', b.dataset.r === r)); drawList(); };
$('#q').oninput = e => { S.q = e.target.value.trim(); drawList(); };

const btns = m => NAMES.map(n => `<button class="${ST[n].k}" data-s="${n}" aria-pressed="${m === n}">${ST[n].short}</button>`).join('');
function drawList() {
  const list = S.students.filter(s => (!S.room || s.room === S.room) && (!S.only || (mark(s.id) || '-') === S.only) && (!S.q || s.name.includes(S.q) || s.id.includes(S.q) || s.no === S.q));
  $('#list').innerHTML = rooms().map(r => {
    const g = list.filter(s => s.room === r); if (!g.length) return '';
    return `<section class="room"><h3>ม.${esc(r)} <small>${g.length} คน</small></h3><div class="rows">${g.map(s => {
      const m = mark(s.id);
      return `<div class="row ${m ? ST[m].k : ''}" data-id="${s.id}"><p><span class="no" aria-label="เลขที่ ${s.no}">${esc(s.no)}</span><b>${esc(s.name)}</b><small>${s.id}</small></p><div class="seg" role="group" aria-label="สถานะของ ${esc(s.name)}">${btns(m)}</div></div>`;
    }).join('')}</div></section>`;
  }).join('') || `<div class="none"><img src="img/absent.webp" alt="" width="150" height="150"><p>ไม่พบนักเรียนตามที่เลือก</p></div>`;
}
$('#list').onclick = e => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  const row = b.closest('.row'), id = row.dataset.id, v = mark(id) === b.dataset.s ? '' : b.dataset.s;
  setMarks(S.date, { [id]: v });
  row.className = 'row ' + (v ? ST[v].k : '');       // แก้เฉพาะแถว รายการจึงไม่กระโดด
  $$('[data-s]', row).forEach(x => x.setAttribute('aria-pressed', x.dataset.s === v));
  drawDay(); drawStamps(true);
};

/* ---------- ขานชื่อทีละคน ---------- */
let q = [], at = 0;
function openCall() { q = S.students.filter(s => !mark(s.id) && (!S.room || s.room === S.room)); if (!q.length) q = S.students.filter(s => !mark(s.id)); at = 0; drawCall(); $('#call').showModal(); }
function drawCall() {
  const c = $('#call'), s = q[at];
  if (!s) {
    const t = tally(S.date);
    c.innerHTML = `<div class="callbox"><img class="big pop" src="img/done.webp" alt="" width="260" height="260"><h2>ขานชื่อครบแล้ว</h2><p>${NAMES.filter(n => t[n]).map(n => `${n} ${t[n]}`).join(' / ')}</p><button class="main" data-c="x">กลับไปหน้ารายชื่อ</button><button data-c="back">ย้อนกลับคนล่าสุด</button></div>`;
    return c.querySelector('.main').focus();
  }
  const m = mark(s.id);
  c.innerHTML = `<div class="callbox"><div class="calltop"><button data-c="back" ${at ? '' : 'disabled'}>ย้อนกลับ</button><span>${at + 1} / ${q.length}</span><button data-c="x">ปิด</button></div>
    <img class="big" src="img/${m ? ST[m].img : 'present'}.webp" alt="" width="220" height="220">
    <p class="where">ม.${esc(s.room)} เลขที่ ${esc(s.no)}</p><h2>${esc(s.name)}</h2>
    <div class="pick">${NAMES.map((n, i) => `<button class="${ST[n].k}" data-s="${n}" aria-pressed="${m === n}">${n}<kbd>${i + 1}</kbd></button>`).join('')}</div></div>`;
}
function callSet(n) { const s = q[at]; if (!s) return; setMarks(S.date, { [s.id]: n }); at++; drawCall(); }
$('#call').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.s) callSet(b.dataset.s); else if (b.dataset.c === 'x') $('#call').close(); else if (at) { at--; drawCall(); } };
$('#call').onkeydown = e => { if (/^[1-5]$/.test(e.key) && !e.repeat) callSet(NAMES[e.key - 1]); else if (e.key === 'ArrowLeft' && at) { at--; drawCall(); } };
$('#call').onclose = () => S.view === 'check' && !$('#check').hidden && draw(true);

/* ---------- สรุปผล ---------- */
const held = () => FRIDAYS.filter(d => !S.off[d] && d <= TODAY && S.marks[d] && S.students.some(s => mark(s.id, d)));
function stat(s, days) {
  const r = { s, n: 0 }; NAMES.forEach(n => r[n] = 0);
  for (const d of days) { const m = mark(s.id, d); if (m) { r[m]++; r.n++; } }
  r.pct = r.n ? Math.round((r['มา'] + r['ไปกิจกรรม']) / r.n * 100) : null;
  return r;
}
function drawReport() {
  const days = held(), all = S.students.map(s => stat(s, days)), risk = all.filter(r => r.pct !== null && r.pct < RISK);
  let list = S.sort === 'risk' ? risk : all.slice();
  if (S.sort !== 'room') list.sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));
  const n = all.reduce((a, r) => a + r.n, 0), ok = all.reduce((a, r) => a + r['มา'] + r['ไปกิจกรรม'], 0);
  if (!days.length) return void ($('#report').innerHTML = `<div class="card none"><img src="img/present.webp" alt="" width="170" height="170"><h2>ยังไม่มีข้อมูลให้สรุป</h2><p>เช็คชื่อครั้งแรกแล้วผลจะแสดงที่นี่</p></div>`);
  $('#report').innerHTML = `<div class="card sum">
      <div class="facts"><p><b>${Math.round(ok / n * 100)}%</b>เวลาเรียนเฉลี่ย</p><p><b>${days.length}</b>ครั้งที่เช็คแล้ว</p><p class="${risk.length ? 'warn' : ''}"><b>${risk.length}</b>คนต่ำกว่า ${RISK}%</p></div>
      <p class="hint">นับ "มา" และ "ไปกิจกรรม" เป็นเวลาเรียน ไม่รวมวันงดเรียน</p>
      <div class="acts"><button data-x="csv">ดาวน์โหลดตารางทั้งภาคเรียน</button></div></div>
    <div class="chips" role="group" aria-label="การแสดงผล">${[['risk', `ต่ำกว่า ${RISK}%`], ['low', 'ทุกคน จากน้อยไปมาก'], ['room', 'ทุกคน ตามห้อง']].map(([k, t]) => `<button data-sort="${k}" aria-pressed="${S.sort === k}">${t}</button>`).join('')}</div>
    ${list.length ? `<div class="people">${list.map(r => `<button data-id="${r.s.id}" class="${r.pct !== null && r.pct < RISK ? 'risk' : ''}"><span class="nm"><b>${esc(r.s.name)}</b><small>ม.${esc(r.s.room)} เลขที่ ${esc(r.s.no)}</small></span><span class="pct">${r.pct === null ? '-' : r.pct + '%'}</span>
      <span class="bar">${NAMES.map(n => r[n] ? `<i class="${ST[n].k}" style="flex:${r[n]}"></i>` : '').join('')}</span><small class="tot">${NAMES.filter(n => r[n]).map(n => `${n} ${r[n]}`).join(' / ') || 'ยังไม่มีข้อมูล'}</small></button>`).join('')}</div>`
      : `<div class="none"><img src="img/done.webp" alt="" width="170" height="170"><p>ไม่มีใครเวลาเรียนต่ำกว่า ${RISK}%</p></div>`}`;
}
$('#report').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.sort) { S.sort = b.dataset.sort; drawReport(); $(`[data-sort=${S.sort}]`).focus(); }
  else if (b.dataset.id) openPass(b.dataset.id);
  else if (b.dataset.x) csv();
};
function openPass(id) {
  const s = S.students.find(x => x.id === id), r = stat(s, held());
  $('#pass').innerHTML = `<div class="passhead"><div><h2>${esc(s.name)}</h2><p>ม.${esc(s.room)} เลขที่ ${esc(s.no)}</p><p><b>${r.pct === null ? '-' : r.pct + '%'}</b> ของเวลาเรียน</p></div><img src="img/${r.pct !== null && r.pct < RISK ? 'absent' : 'present'}.webp" alt="" width="110" height="110"></div>
    <div class="page">${FRIDAYS.map(d => { const m = S.off[d] ? '' : mark(id, d); return `<div class="stamp ${m ? 'ink ' + ST[m].k : S.off[d] ? 'off' : 'next'}"><b>${+d.slice(8)}</b><span>${M[d.slice(5, 7) - 1]}</span><small>${m ? ST[m].short : S.off[d] ? 'งดเรียน' : ''}</small></div>`; }).join('')}</div>
    <button class="main" data-c="x">ปิด</button>`;
  $('#pass').showModal(); $('#pass').scrollTop = 0;
}
$('#pass').onclick = e => { if (e.target === $('#pass') || e.target.dataset.c) $('#pass').close(); };
function csv() {
  const days = FRIDAYS.filter(d => !S.off[d]), past = held();
  const rows = [['ที่', 'รหัส', 'ชื่อ-สกุล', 'ห้อง', 'เลขที่', ...days.map(d => `${dShort(d)} ${+d.slice(0, 4) + 543}`), ...NAMES, 'ร้อยละเวลาเรียน'],
  ...S.students.map((s, i) => { const r = stat(s, past); return [i + 1, s.id, s.name, 'ม.' + s.room, s.no, ...days.map(d => mark(s.id, d)), ...NAMES.map(n => r[n]), r.pct ?? '']; })];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')], { type: 'text/csv' }));
  a.download = `เช็คชื่อชุมนุมภาษาต่างประเทศ_${TODAY}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

(async () => {
  await window.inapp;
  if (DEMO) {
    $('#demo').hidden = false;
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'demo.js?v=4'; s.onload = ok; s.onerror = no; document.head.append(s); });
    S.token = 'demo';
  } else {
    S.token = store.get('club-token');
    try { pending = JSON.parse(store.get('club-pending')) || {}; } catch { }
  }
  // ลิงก์สำหรับครู (#k=รหัส): เข้าให้เองโดยไม่ต้องพิมพ์ แล้วลบรหัสออกจากแถบที่อยู่
  const u = new URLSearchParams(location.search), key = new URLSearchParams(location.hash.slice(1)).get('k') || u.get('k');
  if (key) { u.delete('k'); history.replaceState(null, '', location.pathname + (u.size ? '?' + u : '')); }
  const enter = async () => { S.token = (await api('login', { pin: key })).token; store.set('club-token', S.token); };
  if (!S.token && !key) return askLogin();
  let tried = false;
  const go = async () => { show('loading'); if (!S.token) { tried = true; await enter(); } await load(); };
  const start = () => go().catch(e => {
    if (e.code === 'auth' && key && !tried) { S.token = null; return start(); }
    if (e.code === 'auth' || (!e.net && !S.token)) return askLogin(e.message);
    $('#loading').innerHTML = `<img src="img/absent.webp" alt="" width="150" height="150"><p>${esc(e.message)}</p><button class="main">ลองใหม่</button>`;
    $('#loading button').onclick = () => { $('#loading p').textContent = 'กำลังเปิดรายชื่อ'; start(); };
  });
  start();
})();
