// A syllabus laid out some other way than Kevin's (import.js, importtex.js) -> the syllabus model.
//   importAny(lines, { today, blank })   lines: as docx.js makes them. Nothing is thrown away: what isn't
//     recognised is kept under its own heading, or in "From the import".
//   blocksOf(lines, …)       lines as the blocks of a long section: headings, lists, tables, figures
//   weeksFrom(table), assignmentsFrom(table), scaleFrom(table)   a table as one of those, or null
//   foundIn(s)               what an import found, for the review after it (main.js)

import { unitText } from './instructions.js?v=2026-12-23.08';
import { parseDates, plain, newId, normalize, looksDated } from './model.js?v=2026-12-23.08';
import { readTyped } from './citation.js?v=2026-12-23.08';
import { setDates, placed, numDue, nWords } from './shape.js?v=2026-12-23.08';
import { YORK_SCALE } from './university.js?v=2026-12-23.08';

// ---- blocks ---------------------------------------------------------------------------------
const CAP = /^\W*(table|figure|fig\.?)\s*\d+\s*[.:–—-]\s*/i;
export const numberAs = (n, fmt) => {
  if (fmt === 'lowerLetter' || fmt === 'upperLetter') { const c = String.fromCharCode(97 + ((n - 1) % 26)); return fmt === 'upperLetter' ? c.toUpperCase() : c; }
  if (fmt === 'lowerRoman' || fmt === 'upperRoman') { const r = ['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'][n] || String(n); return fmt === 'upperRoman' ? r.toUpperCase() : r; }
  return String(n);
};
// kindOf(l, text): the block a line is ('h3', 'p', …). onTable(table, blocks): true when it's been used.
export function blocksOf(ls, { kindOf, tips = new Map(), onTable } = {}) {
  const out = [], counters = {}; let lastTip = null, tb = null, num = false, cap = null;   // (cap: a caption waiting for the table after it)
  const take = (b) => { if (cap) { b.caption = cap.text; cap = null; } out.push(b); };
  const drop = () => { if (cap) { out.push({ t: 'p', text: cap.whole }); cap = null; } };
  for (const l of ls) {
    const t = plain(l.text).trim();
    if (l.box && tips.has(l.box)) { if (l.box !== lastTip) { drop(); out.push(tips.get(l.box)); lastTip = l.box; } continue; }
    lastTip = null;
    if (l.tb) { if (l.tb !== tb) { tb = l.tb; if (l.tbl && !onTable?.(l.tbl, out)) take(JSON.parse(JSON.stringify(l.tbl))); } continue; }
    tb = null;
    if (l.fig) { drop(); out.push({ ...l.fig }); continue; }
    if (!t) continue;
    if (l.capt || CAP.test(t)) {
      let prev = out.at(-1); if (/^\W*fig/i.test(t) && prev?.t === 'p' && out.at(-2)?.t === 'fig' && out.at(-2).caption == null) prev = out.at(-2);   // (the picture is anchored in the paragraph above its caption)
      const text = l.text.replace(CAP, '').replace(/^\*+\s*(?=[^*]*$)/, '').trim();
      if (CAP.test(t)) num = num || (prev && /^(table|fig)$/.test(prev.t)) || /^\W*table/i.test(t);
      if (prev && prev.caption == null && (prev.t === 'fig' || (prev.t === 'table' && !/^\W*fig/i.test(t)))) prev.caption = text;
      else { drop(); cap = { text, whole: l.text }; }
      continue;
    }
    drop();
    if (l.num) {
      const { id, level, fmt, text } = l.num;
      for (const k of Object.keys(counters)) { const [cid, cl] = k.split(':'); if (cid === id && +cl > level) delete counters[k]; }
      const key = id + ':' + level; counters[key] = (counters[key] || 0) + 1;
      out.push({ t: 'li', level, label: fmt === 'bullet' || fmt === 'none' ? '' : text.replace(/%\d/, numberAs(counters[key], fmt)), text: l.text });
      continue;
    }
    const k = kindOf(l, t); out.push({ t: k, text: k[0] === 'h' ? t : l.text });
  }
  drop();
  if (num && !out.some((b) => (b.t === 'table' || b.t === 'fig') && b.caption != null)) num = false;
  return { blocks: out, num };
}

// ---- tables that are something -----------------------------------------------------------------
const cellT = (x) => plain(x?.text || '').replace(/\s+/g, ' ').trim();
const LETTER = /^(?:[A-DF][+\-−–]?|E)$/;
const RANGE = /\d/;
export function scaleFrom(b) {
  const g = b.cells.map((r) => r.map(cellT)), cols = g[0].map((_, c) => g.map((r) => r[c]));
  for (const t of [g, cols]) {
    const rows = t.filter((r) => LETTER.test(r[0] || ''));
    if (rows.length >= 4 && rows.length >= t.length - 1 && rows.every((r) => r.slice(1).some((c) => RANGE.test(c)))) {
      return rows.map((r) => { const rest = r.slice(1).filter(Boolean), at = rest.findIndex((c) => /\d.*[-–—]|\d\s*%|^\d+\+?$|[<>≥]/.test(c)), range = rest[at < 0 ? 0 : at] || ''; return [r[0].replace(/[-–]$/, '−'), range.replace(/\s*[-—]\s*/g, '–').replace(/%/g, ''), rest.filter((c) => c !== range && /[A-Za-z]{3}/.test(c))[0] || '']; });
    }
  }
  return null;
}
const WEEK = /^(?:week|wk\.?|class|session|meeting|module|unit|lesson)?\s*#?\s*(\d{1,2})\b[.:)]?\s*/i;
// What to say when a document's dates could be read either way.
export const eitherWay = (order) => `Dates like 5/3 were read ${order === 'dmy' ? 'day first (5 March)' : 'month first (May 3)'}. If that’s wrong, change the dates under Style, above the pages, and import it again.`;
// A date somewhere in a cell: "Week 3 (Sept 23)", "Tues Sept 23", "Sept 23–25" (its first day).
export function dateIn(text, y, full) {
  const t = plain(text).replace(/\s+/g, ' ').trim().replace(/\b(\d{1,2})\s*[-–—]\s*\d{1,2}(?=\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))/i, '$1'); if (!t) return [];   // ("23–25 Sept")
  const tries = [t, t.replace(WEEK, '').replace(/^[(–—:-]+|[)]+$/g, '').trim(), (/\(([^)]*)\)/.exec(t) || [])[1], t.replace(/(\d)\s*[-–—]\s*(?:[A-Z][a-z]+\.?\s*)?\d.*$/, '$1'), t.replace(/^(.*?\d{1,2}\s+[A-Za-z]{3,9}\.?)\s*[-–—].*$/, '$1')];
  const m = /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b/i.exec(t) || /\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.exec(t); if (m && m.index < 24) tries.push(m[0]);
  for (const x of tries) if (x) { const d = parseDates(x, y, full); if (d.length) return d.slice(0, 2); }
  return [];
}
const OFF = /reading week|no class|holiday|thanksgiving|family day|spring break|fall break|study break|class cancel+ed/i;
export function weekOf(date, topic, readings = [], note = '') {
  const t = plain(topic).replace(/\s+/g, ' ').trim(), w = { date: date[0] || '', kind: OFF.test(t) ? 'off' : 'class', topic: t }, k = w.kind === 'class' && /^(lab|discussion|exam)\s*(?:[:–—]\s*(.*)|$)/i.exec(t);
  if (k) { w.kind = { lab: 'lab', discussion: 'disc', exam: 'exam' }[k[1].toLowerCase()]; w.topic = (k[2] || '').trim(); }
  if (date[1]) w.also = date[1];
  const r = readings.map((x) => x.replace(/^\s*(?:[•·▪‣◦–-]|\d{1,2}[.)])\s+/, '').trim()).filter((x) => plain(x) && !/^(none|n\/a|—|–|-|(?:readings?:? )?(?:tba|tbd))$/i.test(plain(x).trim()));
  if (r.length && w.kind !== 'off') w.readings = r.map(readTyped); else if (r.length) note = [r.join('; '), note].filter(Boolean).join(' ');
  if (readings.some((x) => /^(?:readings?:? )?(tba|tbd)$/i.test(plain(x).trim()))) w.tba = true;
  if (note) w.note = note;
  return w;
}
const TERMROW = /^(?:fall|autumn|winter|spring|summer)(?: (?:term|semester|session))?(?: 20\d\d)?$/i;
export function weeksFrom(b, y, full) {
  const g = b.cells, C = g[0].length; if (C < 2 || g.length < 4) return null;
  const txt = (r, c) => String(g[r][c]?.text || ''), headRow = b.head || (/\b(week|date|topic|reading)/i.test(g[0].map(cellT).join(' ')) && !dateIn(txt(0, 0), y, full).length ? 1 : 0), H = g[Math.max(0, headRow - 1)].map(cellT);
  if (headRow && H.some((h) => /^(weight|worth|value|marks?|points?|pts|%.*|.*\(%\)|percent(age)?)$/i.test(h)) && !H.some((h) => /week|topic|reading|session/i.test(h))) return null;   // (assignments, with their dates)
  const rows = g.map((_, i) => i).slice(headRow), dates = [0, 1].map((c) => (c < C ? rows.filter((r) => dateIn(txt(r, c), y, full).length).length : 0));
  let dc = dates[1] > dates[0] ? 1 : 0; const weekNos = rows.filter((r) => WEEK.test(cellT(g[r][0]))).length;
  if (Math.max(...dates) < rows.length * 0.5) { if (!(weekNos >= rows.length * 0.7 && headRow && /week|class|session|topic|module|unit|lesson/i.test(H.join(' ')))) return null; dc = 0; }
  const by = (re) => H.findIndex((h, c) => c !== dc && re.test(h)); let rc = headRow ? by(/read|text|prepar/i) : -1, tc = headRow ? by(/topic|theme|subject|title|content|lecture/i) : -1; const dueH = headRow ? by(/^due\b/i) : -1, uc = dueH >= 0 && dueH !== rc && dueH !== tc ? dueH : headRow ? H.findIndex((h, c) => c !== dc && c !== rc && c !== tc && /due|assign|deliver|homework|note/i.test(h)) : -1;
  const free = H.map((_, c) => c).filter((c) => c !== dc && c !== rc && c !== tc && c !== uc && !(c === 0 && dc === 1));
  if (tc < 0) tc = free.shift() ?? -1; if (rc < 0 && !headRow) rc = free.shift() ?? -1;
  // (columns of the course's own, with a heading and something in them, are kept as columns)
  const own = headRow ? free.filter((c) => H[c] && H[c].length <= 24 && !/due|notes?\b/i.test(H[c]) && rows.filter((r) => cellT(g[r][c])).length >= Math.max(2, rows.length * 0.2)).map((c, i) => ({ c, id: 'x' + (i + 1) })) : [], rest = free.filter((c) => !own.some((o) => o.c === c));
  const mine = (w, r) => { for (const o of own) { const t = txt(r, o.c).trim(); if (t) (w.x ??= {})[o.id] = w.x[o.id] ? w.x[o.id] + '\n' + t : t; } return w; };
  const weeks = [], names = []; let last = null;   // names: rows that name the term under them
  for (const r of rows) {
    const d = dateIn(txt(r, dc), y, full), wide = g[r][0]?.cs >= C - 1, topic = tc >= 0 ? txt(r, tc) : '';
    const rd = rc >= 0 ? txt(r, rc).split('\n') : [], due = [uc, ...rest].filter((c) => c >= 0).map((c) => plain(txt(r, c)).trim()).filter(Boolean).join('; ');
    if (wide) { const t = cellT(g[r][0]); if (!d.length && TERMROW.test(t)) { names.push([weeks.length, t]); last = null; } else if (d.length || OFF.test(t)) weeks.push(last = weekOf(d, t.replace(/^[^:–—]{0,24}[:–—]\s*/, ''))); else if (t && last) last.note = [last.note, t].filter(Boolean).join(' '); continue; }
    if (!d.length && !cellT(g[r][dc]) && last) { const more = weekOf([], topic, rd, due); if (more.topic) last.topic = [last.topic, more.topic].filter(Boolean).join('; '); if (more.readings) (last.readings ??= []).push(...more.readings); if (due) last.note = [last.note, due].filter(Boolean).join('; '); mine(last, r); continue; }
    weeks.push(last = mine(weekOf(d, topic || txt(r, dc).replace(WEEK, ''), rd, due), r));
  }
  if (names.length) weeks.names = names;
  // How it was laid out: its own columns and headings, weekdays, and what its rows are called.
  const dated = weeks.some((w) => w.date), said = rows.map((r) => /^(week|module|unit|lesson|session|class)\b\s*#?\s*\d/i.exec(txt(r, dc).trim())?.[1]).filter(Boolean), word = said.length >= rows.length / 2 ? said[0] : /^(week|module|unit|lesson|session|class)$/i.exec(H[dc] || '')?.[1];
  if (word && !dated && !/^week$/i.test(word)) weeks.word = word[0].toUpperCase() + word.slice(1).toLowerCase();
  if (dated && rows.filter((r) => /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+\S/i.test(txt(r, dc).trim())).length >= rows.length * 0.7) weeks.wday = true;
  if (own.length) weeks.cols = [{ id: dated ? 'date' : 'num', c: dc }, ...(dc === 1 ? [{ id: 'num', c: 0 }] : []), ...(tc >= 0 ? [{ id: 'topic', c: tc, name: /topic/i.test(H[tc]) ? '' : H[tc] }] : []), ...(rc >= 0 ? [{ id: 'reads', c: rc, name: /^readings?$/i.test(H[rc]) ? '' : H[rc] }] : []), ...(uc >= 0 ? [{ id: 'due', c: uc, name: /^due$/i.test(H[uc]) ? '' : H[uc] }] : []), ...own.map((o) => ({ ...o, name: H[o.c] }))]
    .sort((a, b) => a.c - b.c).map(({ id, name }) => ({ id, ...(name && name.length <= 24 ? { name } : {}) }));
  return weeks.length >= 3 ? weeks : null;
}
const PCT = /(\d{1,3}(?:\.\d+)?)\s*%/;
const TOTAL = /^(total|sum)\b/i;
const itemOf = (name, due, w, y, full) => ({ name: name.replace(/^\s*(?:[•·▪–-]|\d{1,2}[.)])\s+/, '').replace(/[\s:–—,-]+$/, '').trim(), due, dates: due ? parseDates(due, y, full) : [], weight: w });
export function assignmentsFrom(b, y, full) {
  const g = b.cells, C = g[0].length; if (C < 2 || g.length < 2) return null;
  const rows = g.map((r) => r.map(cellT)), pc = [...Array(C).keys()].map((c) => rows.filter((r) => /^(?:\d{1,3}(?:\.\d+)?\s*%?|\+?\d[\d,]*\s*(?:pts?|points?)(?:\s*\(.*%\))?|\+?\d[\d,]{0,5})$/i.test(r[c] || '') && (/%|p(?:oin)?ts?\b/i.test(r[c]) || /%|weight|worth|value|mark|point|\bpts\b/i.test(rows[0][c]))).length);
  const wc = pc.indexOf(Math.max(...pc)); if (wc < 1 || pc[wc] < Math.max(2, (/weight|worth|%|points|\bpts\b/i.test(rows[0][wc]) ? rows.filter((r, i) => i && r[wc]).length : rows.length - 1) * 0.6)) return null;
  const start = b.head || (/\d/.test(rows[0][wc]) ? 0 : 1), H = rows[0], kept = rows.map((r, i) => i).filter((i) => i >= start && rows[i][0] && !TOTAL.test(rows[i][0])), body = kept.map((i) => rows[i]);
  let due = start ? H.findIndex((h, c) => c && c !== wc && /due|date|deadline|when/i.test(h)) : -1;
  if (due < 0) due = [...Array(C).keys()].find((c) => c && c !== wc && body.filter((r) => parseDates(r[c], y, full).length || looksDated(r[c])).length >= body.length / 2) ?? -1;
  const plus = (t) => (/^\+/.test(t) ? t.replace(/\s*(pts?|points?)$/i, '') : t), items = body.map((r) => itemOf(r[0], due > 0 ? r[due] : '', /^\d/.test(r[wc]) ? parseFloat(r[wc].replace(/,/g, '')) : PCT.test(r[wc]) ? parseFloat(r[wc]) : plus(r[wc]), y, full));
  // Points: said so; or marks that don't come to 100
  const cells = body.map((r) => r[wc]).filter((t) => /\d/.test(t)), said = (start && /point|\bpts\b/i.test(H[wc])) || cells.some((t) => /p(?:oin)?ts?\b/i.test(t)), sum = items.reduce((a, it) => a + (typeof it.weight === 'number' ? it.weight : 0), 0);
  if ((said && !cells.every((t) => /^\d+(\.\d+)?\s*%$/.test(t))) || (start && /mark/i.test(H[wc]) && !/%/.test(H[wc]) && !cells.some((t) => /%/.test(t)) && Math.round(sum) !== 100)) items.pts = true;
  // a name across the columns heads the ones under it
  const over = kept.map((i) => start > 0 && C > 2 && (g[i][0]?.cs || 1) > 1); if (!over.some(Boolean)) return items;
  const groups = [], flat = []; items.forEach((it, k) => { if (over[k]) groups.push({ name: it.name, weight: it.weight, items: [] }); else { if (!groups.length) groups.push({ name: '', weight: '', items: [] }); groups.at(-1).items.push(it); flat.push(it); } });
  // (a group's points that are only the sum of what's in it)
  if (items.pts) for (const q of groups) if (q.weight === q.items.reduce((a, it) => a + (typeof it.weight === 'number' ? it.weight : 0), 0)) q.weight = '';
  flat.groups = groups; flat.pts = items.pts; return flat;
}
// "Essay (30%), due Oct 9", "Midterm: 25%"
function assignmentLine(l, y, full) {
  const t = plain(l.text).replace(/\t/g, ' ').replace(/\s+/g, ' ').trim(), m = PCT.exec(t); if (!m || t.length > 160 || TOTAL.test(t)) return null;
  const before = t.slice(0, m.index).replace(/[\s([–—:-]+$/, ''), after = t.slice(m.index + m[0].length).replace(/^[\s)\],.:;–—-]+/, '');
  const dm = /\b(?:due:?\s*)((?:on\s+)?[^.;)]+)/i.exec(before + ' | ' + after), d = dm ? dm[1].replace(/^on\s+/i, '').replace(/\s*\|.*$/, '').trim() : parseDates(after, y, full).length ? after : '';
  const name = (before || after.replace(/^(for|of)\s+/i, '')).replace(/[\s,(]*\bdue\b.*$/i, '');
  return name && name.length <= 90 ? { it: itemOf(name, d, +m[1], y, full), rest: before && !d && after.length > 25 ? after : '' } : null;
}

// The columns of a table, for the schedule it goes in: two tables' columns of the same name are one.
function shapeOf(x, w) {
  if (w.word) x.word ??= w.word; if (w.wday) x.wday = true; if (!w.cols) return;
  if (!x.cols) { x.cols = w.cols; return; }
  const to = {}; for (const c of w.cols) if (/^x\d/.test(c.id)) { let y = x.cols.find((z) => /^x\d/.test(z.id) && z.name?.toLowerCase() === c.name?.toLowerCase()); if (!y) { let n = 1; while (x.cols.some((z) => z.id === 'x' + n)) n++; x.cols.push(y = { ...c, id: 'x' + n }); } to[c.id] = y.id; } else if (!x.cols.some((z) => z.id === c.id)) x.cols.push(c);
  for (const k of w) if (k.x) k.x = Object.fromEntries(Object.entries(k.x).map(([a, v]) => [to[a], v]));
}

// ---- the whole of one ---------------------------------------------------------------------------
const TERM = /\b(?:Full[ -]Year|(?:Fall|Autumn|Winter|Spring|Summer)(?:\s*(?:\/|-|–|&|and)\s*(?:Winter|Spring|Summer))?)(?:\s+(?:Term|Semester|Session))?,?\s*(20\d\d)(?:\s*[-–/]\s*(?:20)?\d\d|[-–/]\d\b)?/i;
const CODE = /\b([A-Z]{2,5}(?:\/[A-Z]{2,5})?)[ -]?(\d{3,4}[A-Z]?)\b/;
const UNI = /\b((?:Universit(?:y|é) (?:of|de|du) [A-ZÉ][\w’'é-]+(?: [A-Z][\w-]+)*)|(?:[A-Z][\w’'é.-]+ ){1,3}(?:University|College|Polytechnic)(?! (?:policy|policies|Policy|Policies|Senate)))\b/;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/;
const S = String.raw;
const LAB = (names) => new RegExp(S`^\W*(?:${names})\s*(?::|\t|–|—|-\s)\s*(.+)$`, 'i');
const FIELD = { name: LAB('(?:course )?(?:instructor|professor|prof|director|lecturer|teacher|taught by)(?: name)?s?'), email: LAB('e-?mail(?: address)?|contact'), office: LAB('office(?: location| room)?'), hours: LAB('(?:office|drop-in|student) hours'), time: LAB('(?:class |lecture |meeting |seminar )?(?:times?|meets|meetings?|lectures?|schedule|days?(?: (?:and|&|\/) times?)?|class(?:es)?)(?: times?)?'), room: LAB('(?:class |lecture )?(?:room|location|classroom|place|where)'), website: LAB('(?:course )?(?:website|web ?page|site|url|eclass|canvas|quercus|moodle)') };
// (others: "Teaching assistant: Jo Park (park@…)", "Lab: Fri 1-3, Lab 3")
const HELPS = [[LAB('(?:graduate )?teaching assistants?|TAs?|GTAs?|course assistants?|graders?|tutors?'), 'Teaching assistant'], [LAB('lab(?:oratory)? instructors?|lab coordinators?'), 'Lab instructor'], [LAB('course coordinators?'), 'Course coordinator']];
const MORE = [[LAB('lab(?:oratory)?s?(?: (?:times?|sections?|meets))?'), 'Lab'], [LAB('tutorials?(?: times?)?|recitations?|discussion(?: sections?)?'), 'Tutorial'], [LAB('studios?(?: times?)?'), 'Studio']];
const CLOCK = /\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\b\.?)?\s*(?:-|–|—|to)\s*\d{1,2}(?::\d\d)?\s*(?:[ap]\.?m\b\.?)?/i;
const POL = /polic|accommodat|integrity|plagiari|late (work|assign|submis)|attendance|accessib|honesty|misconduct|\bAI\b|absence|missed|religious|electronics|laptop|recording|copyright|turnitin|conduct|equity|land acknowledg/i;

export function importAny(lines, { today = new Date(), title: given = '', dates = '' } = {}) {
  const notes = [], s = { v: 1, dated: new Date(today.getTime() - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10), course: { code: '', title: '', institution: '' },
    offering: { term: '', startYear: today.getFullYear(), fullYear: false, website: '', instructor: { name: '', email: '', office: '' }, meetings: { time: '', room: '' } }, sections: [{ id: 'header', kind: 'header', title: 'Header' }] };
  const off = s.offering, add = (x) => { x.id = newId(s, x.id || x.kind); s.sections.push(x); return x; };
  const idOf = (t) => plain(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/^index$/, 'index-1') || 'text';   // (an assignment's page on the website is named by it)
  const T = (l) => plain(l.text || '').replace(/\s+/g, ' ').trim();
  // ---- the course, and what's labelled near the top
  const top = lines.slice(0, 60), hay = top.map(T);
  for (const t of hay) { const m = TERM.exec(t); if (m) { off.term = m[0].replace(/\s+/g, ' ').trim(); off.startYear = +m[1]; off.fullYear = /full|\/|&|and|\d{4}\s*[-–/]\s*\d/i.test(m[0]); break; } }
  // ("BIOL 2010" is a course; "FALL 2026", and "YORK 2026" in 2026, are years)
  const isYear = (m, t) => Math.abs(+m[2] - off.startYear) <= 1 && !/^[A-Z/]{2,11}[ -]?\d{4}\s*[:|–—-]/.test(t);
  for (const t of hay) { const m = CODE.exec(t); if (m && !/^(ROOM|ROSS|HALL|BLDG|SUITE|FALL|YEAR|TERM|JAN|FEB|MARCH|MAR|APRIL|APR|MAY|JUNE|JUN|JULY|JUL|AUG|SEPT|SEP|OCT|NOV|DEC)$/.test(m[1]) && !isYear(m, t)) { s.course.code = `${m[1]} ${m[2]}`; break; } }
  for (const t of hay) { const m = UNI.exec(t); if (m) { s.course.institution = m[1]; break; } }
  const used = new Set(), base = lines.map((l) => l.size || 0).sort((a, b) => a - b)[lines.length >> 1] || 11;
  const bare = (t) => t.replace(TERM, '').replace(CODE, '').replace(/^course (outline|syllabus)\b|\bsyllabus$/i, '').replace(/^[\s|·:–—,.()-]+|[\s|·:–—,(-]+$/g, '').trim();
  const cand = top.slice(0, 15).filter((l) => T(l) && !l.tb && !UNI.test(T(l)) && T(l).length < 120 && !Object.values(FIELD).some((re) => re.test(T(l))));
  const tl = cand.filter((l) => bare(T(l))).sort((a, b) => (b.head === 1) - (a.head === 1) || (b.size || 0) - (a.size || 0) || (b.bold ? 1 : 0) - (a.bold ? 1 : 0))[0];
  if (tl && (tl.head || tl.bold || (tl.size || 0) > base || CODE.test(T(tl)))) { s.course.title = bare(T(tl)); used.add(tl); }
  if (!s.course.title && given) s.course.title = given;
  for (const l of top) {   // (lines that say only what's now in the header)
    const t = T(l); if (!t || used.has(l) || l.tb) continue;
    if (t.length <= 160) {
      const h = HELPS.map(([re, role]) => [re.exec(t), role]).find(([m]) => m), g = !h && MORE.map(([re, kind]) => [re.exec(t), kind]).find(([m]) => m && CLOCK.test(m[1]));
      if (h) { const v = h[0][1], e = EMAIL.exec(v), name = v.replace(EMAIL, '').replace(/[\s,;(<–—-]+[)>]?\s*$/, '').trim(); if (/^[A-Z]/.test(name) && name.length <= 60) { (off.people ??= []).push({ name, role: h[1], email: e ? e[0] : '', office: '' }); used.add(l); continue; } }
      if (g) { const v = g[0][1].trim(), c = CLOCK.exec(v), at = c.index + c[0].length, room = v.slice(at).replace(/^[\s,;(]+|[\s)]+$/g, '').replace(/^(?:in|room:?)\s+/i, ''); (off.meets ??= []).push({ kind: g[1], time: v.slice(0, at).trim(), room }); used.add(l); continue; }
    }
    for (const [k, re] of Object.entries(FIELD)) {
      const m = re.exec(l.text.replace(/\*\*/g, '')) || re.exec(t); if (!m || t.length > 160) continue;
      const v = plain(m[1]).replace(/\s+/g, ' ').trim();
      if (k === 'website') { const u = /https?:\/\/[^\s)]+/.exec(l.text); if (!u || off.website) continue; off.website = u[0]; }
      else if (k === 'email') { const e = EMAIL.exec(v); if (!e) continue; const p = off.people?.at(-1); if (p && !p.email) p.email = e[0]; else if (off.instructor.email) continue; else off.instructor.email = e[0]; }
      else if (k === 'name' && off.instructor.name) { const e = EMAIL.exec(v), name = v.replace(EMAIL, '').replace(/[\s,(<]+[)>]?$/, ''); if (name.length > 60 || name === off.instructor.name || !/^[A-Z]/.test(name)) continue; (off.people ??= []).push({ name, role: 'Instructor', email: e ? e[0] : '', office: '' }); }
      else if (k === 'name') { if (v.length > 60) continue; off.instructor.name = v.replace(EMAIL, '').replace(/[\s,(<]+$/, ''); const e = EMAIL.exec(v); if (e) off.instructor.email = e[0]; }
      else if (k === 'office' || k === 'hours') off.instructor.office = [off.instructor.office, k === 'hours' ? 'office hours ' + v : v].filter(Boolean).join('; ');
      else { if (off.meetings[k] || (k === 'time' && !/\d|mon|tue|wed|thu|fri/i.test(v))) continue; off.meetings[k] = v; if (k === 'time' && /^\W*lectures?\b/i.test(t)) off.meetings.kind = 'Lecture'; }
      used.add(l); break;
    }
    if (!used.has(l) && t.length < 80 && !bare(t.replace(UNI, '').replace(s.course.title, ''))) used.add(l);
  }
  // (a table of people, and one of meetings, as this app's Word document has them)
  for (const l of top) {
    if (!l.tbl || used.has(l)) continue; const C = l.tbl.cells.map((r) => r.map(cellT)), H = C[0].map((t) => t.toLowerCase()), col = (re) => H.findIndex((t) => re.test(t)), get = (r, i) => (i < 0 ? '' : r[i] || '');
    const n = col(/^(name|instructor|people)$/), e = col(/^e-?mail/), k = col(/^(meeting|class|type)$/), w = col(/^(times?|days? and times?|when)$/), took = () => { for (const y of lines) if (y.tb === l.tb) used.add(y); };
    if (n >= 0 && e >= 0 && C.length > 1) { const [a, ...b] = C.slice(1).filter((r) => get(r, n) || get(r, e)).map((r) => ({ name: get(r, n), role: get(r, col(/^role$/)), email: EMAIL.exec(get(r, e))?.[0] || '', office: get(r, col(/office|hours/)) })); if (a) { off.instructor = a; if (b.length) off.people = b; took(); } }
    else if (k >= 0 && w >= 0 && C.length > 1) { const [a, ...b] = C.slice(1).filter((r) => get(r, w) || get(r, k)).map((r) => ({ kind: get(r, k), time: get(r, w), room: get(r, col(/room|place|where|location/)) })); if (a) { off.meetings = a; if (b.length) off.meets = b; took(); } }
  }
  // (a small table of them: what each is, over the details)
  const ct = top.find((l) => l.tbl && l.tbl.cells.length === 2 && l.tbl.cells[0].some((c) => /^(instructor|professor|meetings?|class(es)?)$/i.test(cellT(c))));
  if (ct) {
    let known = 0; const C = ct.tbl.cells;
    C[0].forEach((c, i) => {
      const h = cellT(c), ls = String(C[1][i]?.text || '').split('\n').filter((t) => plain(t).trim()), T1 = ls.map((t) => plain(t).trim());
      if (/^(instructor|professor)$/i.test(h) && T1.length) { off.instructor.name ||= T1[0]; const e = T1.map((t) => EMAIL.exec(t)).find(Boolean); if (e) off.instructor.email ||= e[0]; off.instructor.office ||= T1.slice(1).filter((t) => !EMAIL.test(t)).join('; '); known++; }
      else if (/^(meetings?|class(es)?)$/i.test(h) && T1.length) { off.meetings.time ||= T1[0]; off.meetings.room ||= T1.slice(1).join(', '); known++; }
      else if (/^(course )?web ?(site|page)$/i.test(h)) { const u = /https?:\/\/[^\s)]+/.exec(ls.join(' ')); if (u) { off.website ||= u[0]; known++; } }
    });
    if (known === C[0].length) for (const l of lines) if (l.tb === ct.tb) used.add(l);
  }
  if (!off.instructor.email) { const e = hay.map((t) => EMAIL.exec(t)).find(Boolean); if (e) off.instructor.email = e[0]; }
  if (!off.instructor.name) { const l = top.find((x) => /^(prof(essor)?\.?|dr\.?)\s+[A-Z]/i.test(T(x)) && T(x).length < 50); if (l) { off.instructor.name = T(l).replace(EMAIL, '').trim(); used.add(l); } }
  const y = off.startYear, full = off.fullYear;

  // ---- its parts, by their headings
  const rest = lines.filter((l) => !used.has(l)), heads = rest.filter((l) => l.head && !l.tb && T(l)), lvl = heads.length >= 2 ? Math.min(...heads.map((l) => l.head)) : 0;
  const looks = (l) => !l.tb && !l.num && !l.fig && T(l).length <= 80 && /[A-Za-z]/.test(T(l)) && !/[.;,]$/.test(T(l)) && (l.bold || (l.caps && T(l).length > 3)) && !dateIn(T(l), y, full).length;
  const big = Math.max(0, ...rest.filter(looks).map((l) => l.size || 0)), bigs = rest.filter((l) => looks(l) && (l.size || 0) === big).length, cut = bigs >= 2 ? big : 0;
  const isHead = (l) => (lvl ? l.head === lvl && !l.tb && !!T(l) : looks(l) && (l.size || 0) >= cut);
  const parts = []; let cur = null;
  for (const l of rest) {
    if (isHead(l)) { parts.push(cur = { title: T(l).replace(/:$/, ''), ls: [] }); continue; }
    const run = !l.num && !l.tb && /^\*\*([^*]{3,50}?)(?::\*\*|\*\*:)\s*(.+)$/.exec(l.text);   // ("**Late work:** …": a part of its own, unless it's under a policies heading)
    if (run && (!cur || cur.run) && !dateIn(run[1], y, full).length) { parts.push(cur = { title: plain(run[1]).trim(), run: true, ls: [{ ...l, text: run[2] }] }); continue; }
    if (!cur) { if (!T(l) && !l.fig && !l.tbl) continue; parts.push(cur = { title: '', ls: [] }); }
    cur.ls.push(l);
  }
  let pol = null, sched = null, asg = null; const loose = [];
  const sub = heads.some((l) => l.head > lvl + 1);   // (headings of two depths under the parts')
  const kindOf = (l, t) => (sub && l.head === lvl + 1 ? 'h2' : l.head || (l.bold && t.length <= 80 && !/[.]$/.test(t)) ? 'h3' : 'p');
  const policy = (title, ls) => { const text = ls.filter((l) => T(l) && !(l.tb && !l.row)).map((l) => (l.num ? '- ' : '') + l.text.replace(/\t/g, ' ')).join('\n'); if (!text && !title) return; (pol ??= add({ kind: 'policies', id: 'policies', title: 'Course policies', items: [] })).items.push({ title, text }); };
  for (const p of parts) {
    // tables that are a schedule, the assignments or a grading scale
    let ls = p.ls, seen = null; const had = s.sections.length;
    const skip = new Set();
    for (const l of ls) {
      if (!l.tbl || l.tb === seen) continue; seen = l.tb;
      const w = weeksFrom(l.tbl, y, full); if (w) { (sched ??= add({ kind: 'schedule', id: 'schedule', title: 'Schedule', lede: '', terms: [] })); shapeOf(sched, w);
        const name = sched.terms.length || /fall|winter|spring|summer|term/i.test(p.title) ? p.title : '', cuts = w.names || [];
        if (!cuts.length || cuts[0][0] > 0) sched.terms.push({ name, weeks: cuts.length ? w.slice(0, cuts[0][0]) : [...w] });
        cuts.forEach(([at, n], k) => { const part = w.slice(at, cuts[k + 1]?.[0]); if (part.length) sched.terms.push({ name: n, weeks: part }); });
        skip.add(l.tb); continue; }
      const sc = scaleFrom(l.tbl); if (sc && !s.sections.some((x) => x.kind === 'scale')) { add({ kind: 'scale', id: 'scale', title: 'Grading scale', text: '', rows: sc }); skip.add(l.tb); continue; }
      // (a second table without dates is a marking rubric)
      const a = assignmentsFrom(l.tbl, y, full); if (a?.length && (!asg || a.some((it) => it.due))) { (asg ??= add({ kind: 'assignments', id: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: [] }] })).groups.push(...(a.groups || [])); if (a.pts) asg.unit = 'pts'; if (!a.groups) asg.groups[0].items.push(...a); if (!asg.groups[0].items.length && asg.groups.length > 1) asg.groups.shift(); skip.add(l.tb); }
    }
    if (skip.size) {
      ls = ls.filter((l) => !skip.has(l.tb));
      const made = s.sections.slice(had);
      // a line or two beside the one table goes with it
      const x = made.length === 1 && made[0], few = ls.filter((l) => T(l) || l.fig || l.tbl), k = x && { schedule: 'lede', assignments: 'note', scale: 'text' }[x.kind];
      if (x && p.title) x.title = p.title;
      if (k && !x[k] && few.length && few.length <= 2 && few.every((l) => !l.num && !l.tb && !l.fig && !l.head) && few.reduce((n, l) => n + T(l).length, 0) <= 400) { const t = few.map((l) => l.text).join(k === 'text' ? '\n\n' : ' '); x[k] = k === 'lede' ? plain(t).trim() : /^\*[^*]+\*$/.test(t.replace(/\\\*/g, '')) ? t.slice(1, -1) : t; ls = []; }
    }
    if (!ls.some((l) => T(l) || l.fig || l.tbl)) { if (!skip.size && p.title && !/^(course )?(syllabus|outline)$/i.test(p.title)) notes.push(`Nothing was found under “${p.title.slice(0, 60)}”.`); continue; }
    // weeks written as paragraphs
    if (!sched || /schedule|calendar|timetable|week|readings|outline/i.test(p.title)) {
      const weeks = [], before = [], DAY = /^\W*(?:week\s*\d{1,2}\b\W*)?(?:[a-z]{3,9}\.?,?\s+)?(?:[a-z]{3,9}\.?\s+\d{1,2}|\d{1,2}\s+[a-z]{3,9})\b/i; let w = null;
      const items = ls.filter((l) => l.num && dateIn((DAY.exec(T(l)) || [''])[0], y, full).length).length >= 4;   // (the weeks are the list’s items)
      for (const l0 of ls) {
        const l = items && l0.num && l0.num.level === 0 ? { ...l0, num: null } : l0;
        const t = T(l), m = /^(\W*(?:week\s*\d{1,2}\b\W*)?(?:[A-Za-z]{3,9}\.?,?\s+)?(?:[A-Za-z]{3,9}\.?\s+\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}|\d{1,2}\/\d{1,2})(?:st|nd|rd|th)?(?:\s*(?:&|and|,|[-–—]|\/)\s*(?:[A-Za-z]{3,9}\.?\s+)?\d{1,2})?\)?)\s*(?:[:.–—\t|-]+\s*(.*)|$)/i.exec(t), d = m && !l.num ? dateIn(m[1], y, full) : [], wk = !d.length && !l.num && /^week\s*\d{1,2}\b\W*(.*)$/i.exec(t);
        if (d.length || wk) weeks.push(w = weekOf(d, (d.length ? m[2] : wk[1]) || ''));
        else if (w && t) { if (!w.topic && !l.num && !w.readings) { const n = weekOf(w.date ? [w.date] : [], t); w.topic = n.topic; w.kind = n.kind; } else if (l.num || readTyped(l.text).a) (w.readings ??= []).push(readTyped(l.text)); else w.note = [w.note, l.text].filter(Boolean).join(' '); }
        else before.push(l);
      }
      if (weeks.length >= 4) {
        (sched ??= add({ kind: 'schedule', id: 'schedule', title: 'Schedule', lede: '', terms: [] })).terms.push({ name: sched.terms.length ? p.title : '', weeks });
        ls = before; if (!ls.length) continue;
      }
    }
    if (/evaluat|assess|grad(e|ing)|assignment|requirement|marking|coursework/i.test(p.title) && !asg) {
      const got = ls.map((l) => (l.tb ? null : assignmentLine(l, y, full)));
      if (got.filter(Boolean).length >= 2) {
        asg = add({ kind: 'assignments', id: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: got.filter(Boolean).map((g) => g.it) }] });
        ls = ls.filter((_, i) => !got[i] || got[i].rest); if (!ls.length) continue;
      }
    }
    if (/objective|outcome|goals?\b/i.test(p.title) && ls.filter((l) => l.num).length >= 2) { const lead = ls.filter((l) => !l.num); add({ kind: 'list', id: 'objectives', title: p.title, items: ls.filter((l) => l.num).map((l) => l.text) }); if (lead.length && T(lead[0])) notes.push(`${p.title}: “${T(lead[0]).slice(0, 60)}” was left out.`); continue; }
    if (POL.test(p.title) && !ls.some((l) => l.tbl || l.fig)) {
      let sub = null; const groups = [];
      for (const l of ls) { const run = /^\*\*([^*]{3,60}?)(?:[:.]\*\*|\*\*:)\s*(.*)$/.exec(l.text); if (!l.num && (l.head || looks(l) || (l.bold && T(l).length <= 60))) groups.push(sub = { t: T(l).replace(/[:.]$/, ''), ls: [] }); else if (run && !l.num) groups.push(sub = { t: plain(run[1]), ls: run[2] ? [{ ...l, text: run[2] }] : [] }); else { if (!sub) groups.push(sub = { t: p.title, ls: [] }); sub.ls.push(l); } }
      for (const g of groups) policy(g.t, g.ls); continue;
    }
    const { blocks, num } = blocksOf(ls, { kindOf });
    if (!blocks.length) continue;
    if (!p.title) { loose.push(...blocks); continue; }
    if (blocks.every((b) => b.t === 'p')) add({ kind: 'text', id: idOf(p.title), title: p.title, text: blocks.map((b) => b.text).join('\n\n') });
    else add({ kind: 'details', id: idOf(p.title), title: p.title, blocks, ...(num ? { num } : {}) });
  }
  // a part with an assignment's name is its instructions
  const key = (t) => plain(t).toLowerCase().replace(/\(.*?\)|\d+\s*%|[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim(), names = new Set((asg?.groups.flatMap((g) => g.items) || []).map((it) => key(it.name)));
  for (const x of s.sections) if ((x.kind === 'text' || x.kind === 'details') && names.has(key(x.title))) { if (x.kind === 'text') { x.blocks = x.text.split('\n\n').map((t) => ({ t: 'p', text: t })); delete x.text; } x.kind = 'assignment'; }
  if (loose.length) { add(loose.every((b) => b.t === 'p') ? { kind: 'text', id: 'import', title: 'From the import', text: loose.map((b) => b.text).join('\n\n') } : { kind: 'details', id: 'import', title: 'From the import', blocks: loose }); notes.push('“From the import” has what came before the first heading. Move what you need and delete the rest.'); }
  // what's due in a week is shown from the assignments
  if (sched && !sched.terms.some((t) => t.weeks.some((w) => w.date))) {
    setDates(sched, false); notes.push(`The schedule has no dates, so it’s set to print without them. Its Settings can add them.`);
    if (asg) for (const it of asg.groups.flatMap((g) => g.items)) if (placed(sched, it)) it.seq = true;
  }
  if (sched && asg) for (const w of sched.terms.flatMap((t) => t.weeks)) {
    let t = w.note || '';
    for (const it of asg.groups.flatMap((g) => g.items)) { const n = it.name.replace(/\s*\(.*\)\*?$|\*$/g, '').trim(); if (n && t.startsWith(n)) { const nd = numDue(sched, it); if (nd) { t = t.slice(n.length).replace(/^[\s;]+/, ''); if (nd.rest && t.startsWith(nd.rest)) t = t.slice(nd.rest.length).replace(/^[\s;]+/, ''); continue; } const m = /^\W*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,? )?(?:[a-z]{3,9}\.? \d{1,2}|\d{1,2} [a-z]{3,9})\b[\s;]*/i.exec(t.slice(n.length)); if (m && dateIn(m[0], y, full).length) { t = t.slice(n.length + m[0].length); if (it.dates?.length === 1) it.seq = true; } } }
    if (t !== (w.note || '')) { if (t) w.note = t; else delete w.note; }
  }
  if (sched && !sched.noDates) { const n = sched.terms.flatMap((t) => t.weeks).filter((w) => !w.date).length; if (n) notes.push(`${n} week${n === 1 ? ' has' : 's have'} no date the import could read.`); }
  s.importNotes = notes; s.options = { layout: 'classic', ...(dates ? { dates } : {}) };   // (runs on from page to page: nothing has to fit on page 1)
  return normalize(s);
}

// ---- what was found ------------------------------------------------------------------------------
// -> [{ n: '12 weeks', at: section id }], and what a syllabus usually has that wasn't: missing [names]
export function foundIn(s) {
  const c = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`, out = [], missing = [], of = (k) => s.sections.filter((x) => x.kind === k), sum = (l, f) => l.reduce((a, x) => a + f(x), 0);
  const head = [s.course.code || s.course.title, s.offering.term, s.offering.instructor?.name].filter(Boolean); out.push({ n: head.join(', ') || 'No course name', at: 'header' });
  const sch = of('schedule'), wk = sum(sch, (x) => sum(x.terms, (t) => t.weeks.length)), rd = sum(sch, (x) => sum(x.terms, (t) => sum(t.weeks, (w) => w.readings?.length || 0)));
  if (wk) out.push({ n: nWords(sch[0], wk) + (rd ? `, ${c(rd, 'reading')}` : ''), at: sch[0].id }); else missing.push('a schedule');
  const as = of('assignments'), items = as.flatMap((x) => x.groups.flatMap((g) => g.items)); if (items.length) { const w = as.flatMap((x) => x.groups).reduce((a, g) => a + (typeof g.weight === 'number' ? g.weight : sum(g.items, (i) => (typeof i.weight === 'number' ? i.weight : 0))), 0); out.push({ n: c(items.length, 'assignment') + (w ? `, ${unitText(as[0], w)} in all` : ''), at: as[0].id }); } else missing.push('an assignment table');
  const po = of('policies'), pn = sum(po, (x) => x.items.length); if (pn) out.push({ n: c(pn, 'policy', 'policies'), at: po[0].id }); else missing.push('policies');
  if (of('scale').length) out.push({ n: 'A grading scale', at: of('scale')[0].id });
  const inst = of('assignment'); if (inst.length) out.push({ n: `Instructions for ${c(inst.length, 'assignment')}`, at: inst[0].id });
  for (const x of s.sections) if (['text', 'list', 'details'].includes(x.kind)) out.push({ n: x.title || 'Text', at: x.id });
  return { found: out, missing };
}
export { YORK_SCALE };
