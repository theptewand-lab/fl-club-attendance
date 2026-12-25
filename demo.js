// โหมดตัวอย่าง: ชื่อสมมติทั้งหมด ข้อมูลอยู่ในหน้านี้เท่านั้น
window.demoApi = (() => {
  const first = ['นายต้นกล้า', 'นางสาวใบบัว', 'นายภูผา', 'นางสาวน้ำฟ้า', 'นายตะวัน', 'นางสาวดาริน', 'นายขุนเขา', 'นางสาวพริมา', 'นายสายลม', 'นางสาวเพลงรัก'];
  const last = ['ใจดี', 'รักเรียน', 'ตัวอย่าง', 'ยิ้มแย้ม', 'ขยันยิ่ง', 'สมมติ', 'ร่าเริง'];
  const rooms = ['6/2', '6/5', '6/7', '6/10', '6/11', '6/12', '6/13'];
  const students = Array.from({ length: 70 }, (_, i) => ({ id: String(10001 + i), name: first[i % 10] + ' ' + last[(i * 3 + (i / 10 | 0)) % 7], room: rooms[i / 10 | 0], no: String(i % 10 * 3 + 1) }));
  const off = { '2026-10-23': 'วันปิยมหาราช', '2027-01-01': 'วันขึ้นปีใหม่' }, marks = {};
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (const d of window.FRIDAYS) if (d < window.TODAY && !off[d]) {
    marks[d] = {};
    students.forEach((s, i) => { const r = rnd() * (i % 13 === 4 ? .8 : 1) ; marks[d][s.id] = r > .16 ? (i % 13 === 4 && r < .4 ? 'ขาด' : 'มา') : r > .1 ? 'ขาด' : r > .06 ? 'ลาป่วย' : r > .03 ? 'ลากิจ' : 'ไปกิจกรรม'; });
  }
  return async (a, b) => {
    await new Promise(r => setTimeout(r, 250));
    if (a === 'login') return { token: 'demo' };
    if (a === 'save') { const m = marks[b.date] ||= {}; for (const k in b.marks) b.marks[k] ? m[k] = b.marks[k] : delete m[k]; return {}; }
    if (a === 'off') { b.off ? off[b.date] = b.reason || 'งดเรียน' : delete off[b.date]; return { off: { ...off } }; }
    return structuredClone({ students, marks, off });
  };
})();
