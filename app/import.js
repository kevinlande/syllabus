// A syllabus in Word (.docx) -> the syllabus model (model.js).
//
// Made for the layout of Kevin's COGS 4901 syllabus, and kept general where it costs little:
//   front page: a bold title "CODE|Title", a term line "Term | Institution", "**Label:** text"
//     paragraphs, an "Assignments" table, and text boxes (instructor, meetings, policies);
//   "Tentative Schedule": term headings, "**Sep 9:** topic" weeks, bulleted readings,
//     italic reading weeks and talk titles, centred "X due" lines (left out: the page makes them);
//   "Assignment Details": headings, paragraphs, lists and boxed tips.
// What it can't place is kept as a text section, so nothing is lost. A syllabus laid out some other way
// goes to importany.js. Tables and pictures are kept in the assignment details, and in any other layout.

import { docxLines } from './docx.js?v=2026-12-23.08';
import { importAny, eitherWay, blocksOf, scaleFrom } from './importany.js?v=2026-12-23.08';
import { normFig } from './figure.js?v=2026-12-23.08';
import { readImage } from './images.js?v=2026-12-23.08';
import { parseDates, newId, normalize, plain, iso, dateOrder, useDates } from './model.js?v=2026-12-23.08';
import { YORK_SCALE } from './university.js?v=2026-12-23.08';
export { YORK_SCALE };

// readPic(pic) -> { id }: puts a picture with the images (images.js).
export async function importDocx(bytes, { today = new Date(), dates = '', readPic = (p) => readImage(new File([p.bytes], p.name, { type: p.type })) } = {}) {
  const lines = await docxLines(bytes), mine = isMine(lines), from = mine ? lines.findIndex((l) => !l.box && DETAILS.test(plain(l.text).trim())) : 0, bad = [];
  let lost = lines.lost || 0; const out = [];
  for (const [i, l] of lines.entries()) {
    if (!l.pic) { out.push(l); continue; }
    if (from < 0 || i < from) { lost++; continue; }
    try { const r = await readPic(l.pic); if (!r) { lost++; continue; } const { width, wrap, alt, deco } = l.pic, { pic, ...rest } = l; out.push({ ...rest, fig: normFig({ t: 'fig', img: r.id, width, wrap, ...(alt ? { alt } : {}), ...(deco ? { deco } : {}) }) }); }
    catch { bad.push(l.pic.name); }
  }
  const s = importLines(out, { today, dates });
  if (lines.a4 != null) s.options.paper = lines.a4 ? 'a4' : 'letter';
  if (bad.length) s.importNotes.push(`${bad.length === 1 ? 'A picture' : bad.length + ' pictures'} couldn’t be read (${bad.join(', ')}). In Word, save ${bad.length === 1 ? 'it as a PNG and add that' : 'them as PNGs and add those'}.`);
  if (lost) s.importNotes.push(`${lost === 1 ? 'A picture was' : lost + ' pictures were'} left out (${mine ? 'only those in the assignment details are kept' : 'those inside tables and boxes aren’t kept'}).`);
  return s;
}
const DETAILS = /^Assignment Details$/i;
// The layout this file was made for: a bold "CODE|Title" at the top (in Word's own Title style, it's one exported from here).
const isMine = (lines) => lines.slice(0, 40).some((l) => l.bold && !l.head && l.size >= 14 && /^[A-Z]{2,5}\s*\d{3,4}[A-Z]?\s*\|/.test(plain(l.text).trim()));

const isDueText = (t) => /^(Once|Weekly|M|T|W|Th|R|F|Mon|Tue|Wed|Thu|Fri)\b/i.test(t) || /^[A-Z][a-z]{2}\.? \d/.test(t);
const weightOf = (t) => { t = plain(t).trim(); if (/^req/i.test(t) || /^p\/?f$/i.test(t)) return 'req'; const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(t); return m ? +m[1] : t; };

// Ligatures some fonts leave in the text (ﬀ, ﬁ, …) as plain letters.
const LIG = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };
const unlig = (t) => t.replace(/[ﬀ-ﬆ]/g, (c) => LIG[c] || c);

// dates: how to read 5/3 when the document doesn't show ('dmy' or 'mdy').
export function importLines(lines, { today = new Date(), dates = '' } = {}) {
  const found = dateOrder(lines.map((l) => plain(l.text || '')).join('\n')), order = found.order || dates; useDates({ options: { dates: order } });
  const s = readLines(lines, { today, dates: order });
  if (order) s.options.dates = order;
  if (found.unsure) s.importNotes.push(eitherWay(order));
  return s;
}
function readLines(lines, { today, dates }) {
  lines = lines.map((l) => ({ ...l, text: unlig(l.text), ...(l.cols ? { cols: l.cols.map(unlig) } : {}) }));
  if (!isMine(lines)) return importAny(lines, { today, dates });
  const s = { v: 1, dated: iso(today.getFullYear(), today.getMonth(), today.getDate()), course: { code: '', title: '', institution: '' },
    offering: { term: '', startYear: today.getFullYear(), fullYear: true, website: '', instructor: { name: '', email: '', office: '' }, meetings: { time: '', room: '' } },
    sections: [{ id: 'header', kind: 'header', title: 'Header' }] };
  const add = (x) => { x.id = newId(s, x.id || x.kind); s.sections.push(x); return x; };
  const notes = [];   // what the importer guessed or left as text, for the review

  // ---- text boxes -----------------------------------------------------------------------
  const boxes = new Map();
  for (const l of lines) if (l.box) { if (!boxes.has(l.box)) boxes.set(l.box, []); boxes.get(l.box).push(l); }
  const policies = [], tips = new Map();   // tips: box -> details block, placed where the box is
  for (const [n, ls] of boxes) {
    const first = plain(ls[0].text);
    const field = (re) => { const l = ls.find((x) => re.test(plain(x.text))); return l ? plain(l.text).replace(re, '').trim() : ''; };
    if (/^(prof|dr|instructor)\b/i.test(first) || ls.some((x) => /^email\b/i.test(plain(x.text)))) {
      s.offering.instructor = { name: first, email: field(/^e-?mail:\s*/i), office: field(/^office:\s*/i) };
      // The address as shown; Word's link can point elsewhere.
      const link = /\(mailto:([^)]+)\)/.exec(ls.find((x) => /mailto:/.test(x.text))?.text || '');
      if (link && link[1] !== s.offering.instructor.email) notes.push(`The email link in Word goes to ${link[1]}, not ${s.offering.instructor.email}; the address shown is kept.`);
    } else if (/^meetings?$/i.test(first)) {
      s.offering.meetings = { time: field(/^time:\s*/i), room: field(/^location:\s*|^room:\s*/i) };
    } else if (/^\**tip:?/i.test(ls[0].text)) {
      tips.set(n, { t: 'tip', text: joinParas(ls) });
    } else if (ls[0].bold && ls.length > 1) {
      policies.push({ title: first, text: joinParas(ls.slice(1)) });
    } else {
      policies.push({ title: '', text: joinParas(ls) });
    }
  }

  // ---- the body, part by part -----------------------------------------------------------
  const body = lines.filter((l) => !l.box || tips.has(l.box));
  let i = 0, part = 'front';
  const at = (k) => body[k];
  const startOf = (re) => body.findIndex((l) => !l.box && re.test(plain(l.text).trim()));
  const schedAt = startOf(/^Tentative Schedule$|^Schedule$/i);
  const detailsAt = startOf(/^Assignment Details$/i);

  // front page
  const frontEnd = schedAt >= 0 ? schedAt : detailsAt >= 0 ? detailsAt : body.length;
  let assign = null, pending = [];
  for (i = 0; i < frontEnd; i++) {
    const l = at(i), t = plain(l.text).trim();
    if (!s.course.title && l.bold && l.size >= 14) {
      const [code, ...rest] = t.split(/\s*\|\s*/);
      if (rest.length) { s.course.code = code; s.course.title = rest.join(' | '); } else s.course.title = t;
      continue;
    }
    if (!s.offering.term && s.course.title && /\|/.test(t) && !/:/.test(t)) {
      const [term, inst] = t.split(/\s*\|\s*/);
      s.offering.term = term; s.course.institution = inst || '';
      const y = /(\d{4})/.exec(term); if (y) s.offering.startYear = +y[1];
      s.offering.fullYear = /full|year|\d{4}\s*-\s*\d/i.test(term);
      continue;
    }
    if (/^Assignments$/i.test(t)) { assign = add({ kind: 'assignments', title: 'Assignments', note: '', groups: [] }); continue; }
    const lab = /^\*\*([^*]+?):?\*\*:?\s*(.*)$/.exec(l.text);
    if (!assign && lab) {
      const label = lab[1].replace(/:$/, '').trim(), rest = lab[2].trim();
      if (/website/i.test(label)) { s.offering.website = plain(rest); continue; }
      if (/objectives|goals/i.test(label)) {
        const items = rest.split(/\s*\(\d+\)\s*/).filter(Boolean);
        add({ kind: 'list', id: 'objectives', title: label, items: items.length ? items : [rest] });
        continue;
      }
      add({ kind: 'text', id: label.toLowerCase().replace(/\W+/g, '-'), title: label, text: rest });
      continue;
    }
    if (assign) { assignmentLine(assign, l, t, pending, s.offering); continue; }
    if (t) { add({ kind: 'text', title: 'Text', text: l.text }); notes.push(`Kept as text: “${t.slice(0, 60)}”`); }
  }
  if (assign) for (const it of pending) notes.push(`No due date found for “${it.name}”.`);
  if (policies.length) {
    // Policies go after the assignments; class format first, as on a printed page.
    const at = s.sections.findIndex((x) => x.kind === 'assignments');
    const pol = { id: 'policies', kind: 'policies', title: 'Course policies', items: policies, hidden: false };
    s.sections.splice(at >= 0 ? at + 1 : s.sections.length, 0, pol);
  }

  // schedule
  if (schedAt >= 0) {
    const sch = add({ kind: 'schedule', id: 'schedule', title: 'Tentative schedule', lede: '', terms: [] });
    let term = null, week = null;
    const end = detailsAt >= 0 ? detailsAt : body.length;
    for (i = schedAt; i < end; i++) {
      const l = at(i), t = plain(l.text).trim();
      if (/^Tentative Schedule$|^Schedule$/i.test(t)) continue;
      if (!term && /^\*.*\*$/.test(l.text) && l.center) { sch.lede = t; continue; }
      if (/^(fall|winter|summer|spring)\b.*\bterm$|^(fall|winter|summer)$/i.test(t) && l.size >= 12) { term = { name: t, weeks: [] }; sch.terms.push(term); week = null; continue; }
      if (l.center && l.bold && /\bdue\b/i.test(t)) continue;   // made from the assignments
      if (!term) { term = { name: '', weeks: [] }; sch.terms.push(term); }
      const off = /^\*([A-Z][a-z]{2,8}\.? \d{1,2}):\s*(.+)\*$/.exec(l.text);
      if (off && !l.bullet) {
        const d = parseDates(off[1], s.offering.startYear, s.offering.fullYear);
        week = { date: d[0] || '', kind: 'off', topic: plain(off[2]) }; term.weeks.push(week); continue;
      }
      const wk = /^\*\*([^*]+?):?\*\*:?\s*(.*)$/.exec(l.text);
      if (wk && !l.bullet) {
        const d = parseDates(wk[1].replace(/:$/, ''), s.offering.startYear, s.offering.fullYear);
        if (d.length) { week = weekOf(d, plain(wk[2]).trim()); term.weeks.push(week); continue; }
      }
      if (week && l.bullet) {
        if (/^reading(s)? tba$/i.test(t)) { week.tba = true; week.readings ??= []; continue; }
        (week.readings ??= []).push(readingOf(l.text));
        continue;
      }
      if (week && week.kind === 'talk' && /^\*.+\*$/.test(l.text) && !week.talk) { week.talk = t; continue; }
      if (week) { week.note = (week.note ? week.note + ' ' : '') + l.text; notes.push(`Week of ${week.date}: kept “${t.slice(0, 50)}” as a note.`); }
    }
  }

  // details
  if (detailsAt >= 0) {
    const det = add({ kind: 'details', id: 'details', title: 'Assignment details', blocks: [] });
    let ls = body.slice(detailsAt + 1), scale = null;
    if (ls[0] && /grading (scheme|scale)/i.test(plain(ls[0].text))) { scale = add({ kind: 'scale', id: 'scale', title: 'Grading scale', text: ls[0].text, rows: YORK_SCALE.map((r) => [...r]) }); ls = ls.slice(1); }
    const got = blocksOf(ls, { tips,
      kindOf: (l) => (l.bold && l.center && l.size >= 15 ? 'h2' : l.bold && l.center ? 'h3c' : l.bold && l.size >= 12.5 ? 'h3' : l.bold ? 'h4' : 'p'),
      onTable: (b, out) => { const rows = scale && !out.length ? scaleFrom(b) : null; if (rows) scale.rows = rows; return !!rows; } });
    det.blocks = got.blocks; if (got.num) det.num = true;
    // The grading scale goes before the details it introduces.
    const sc = s.sections.findIndex((x) => x.kind === 'scale'), di = s.sections.indexOf(det);
    if (sc > di) s.sections.splice(di, 0, ...s.sections.splice(sc, 1));
  }
  s.importNotes = notes; if (dates) s.options = { ...s.options, dates };
  return normalize(s);
}


// One paragraph from lines Word broke with ⇧↵ (same para), and "- " lines as a list.
function joinParas(ls) {
  const out = [];
  for (const l of ls) {
    const prev = out[out.length - 1];
    if (prev && prev.para === l.para && !/^- /.test(l.text)) prev.text += ' ' + l.text;
    else out.push({ para: l.para, text: l.text });
  }
  return out.map((x) => x.text).join('\n');
}

function weekOf(dates, topic) {
  const w = { date: dates[0], kind: 'class', topic };
  if (dates[1]) w.also = dates[1];
  let m;
  if ((m = /^Talk:\s*(.+?)\s*\(([^)]+)\)\s*$/i.exec(topic)) || (m = /^Talk:\s*(.+)$/i.exec(topic))) { w.kind = 'talk'; w.speaker = m[1]; w.aff = m[2] || ''; w.topic = ''; }
  else if ((m = /^Preparation for\s+(.+)$/i.exec(topic))) { w.kind = 'prep'; w.speaker = m[1]; w.topic = ''; }
  else if (/presentations|consultations|workshop/i.test(topic)) w.kind = 'inclass';
  return w;
}

// "[Rec] Dupre, “What would it mean …?” (2021)" -> { a, t, y, rec, raw }
export function readingOf(text) {
  let raw = text.trim(), rec = false;
  const r = /^\[(rec|recommended|opt|optional)\.?\]\s*/i.exec(raw);
  if (r) { rec = true; raw = raw.slice(r[0].length); }
  const year = (y) => (/^\d{4}$/.test(y) ? +y : y.replace(/\.$/, '') === 'forth' ? 'forthcoming' : y);
  // Author, “Title” (year) [more]
  let m = /^(.+?),\s*[“"](.+)[”"]\s*\(([^)]*(?:\d{4}|forth|prep|press|n\.d)[^)]*)\)\.?\s*(.*)$/i.exec(raw);
  if (m) return { a: plain(m[1]).trim(), t: m[2].trim(), y: year(m[3]), ...(m[4] ? { more: m[4].trim() } : {}), rec, raw };
  // Author (year), “Title” [more]   (PHIL 6355)
  m = /^(.+?),?\s*\(([^)]+)\),?\s*[“"](.+?)[,]?[”"],?\s*(.*)$/.exec(raw);
  if (m) return { a: plain(m[1]).replace(/,$/, '').trim(), t: m[3].replace(/,$/, '').trim(), y: year(m[2]), ...(m[4] ? { more: m[4].trim() } : {}), rec, raw };
  return { raw, rec };
}

// Assignments table rows: groups ("Fall", or "Seminar Engagement  20%"), items ("o Name*  Oct 9  req"),
// and items whose due date Word put in a later row (a cell of their own).
function assignmentLine(sec, l, t, pending, off) {
  if (/^\(\\?\*\s*=/.test(l.text)) { sec.note = l.text.replace(/^\(|\)$/g, '').replace(/\\\*/g, '*'); return; }
  if (/^due( date)?$|^% of grade$|^%$|^weight$/i.test(t)) return;
  const cols = (l.cols || [l.text]).map((c) => c.trim());
  const name0 = plain(cols[0]).trim();
  const isItem = /^(o|☐|□|-|•)\s+/.test(name0);
  const group = () => sec.groups[sec.groups.length - 1] || (sec.groups.push({ name: '', weight: '', items: [] }), sec.groups[0]);
  // A group: one cell, or a name and a weight, and not marked as an item.
  if (!isItem && (cols.length === 1 ? (/^[A-Z][\w &/-]*$/.test(name0) && name0.split(' ').length <= 4 && !isDueText(name0) && !/^\+/.test(name0) && !pending.length && !/[a-z]{4,} [a-z]{4,} [a-z]{4,}/.test(name0)) : cols.length === 2 && /%$|^req/i.test(plain(cols[1])))) {
    sec.groups.push({ name: name0, weight: cols.length === 2 ? weightOf(cols[1]) : '', items: [] });
    return;
  }
  if (cols.length === 1 && isDueText(name0) && pending.length) {
    const it = pending.shift(); it.due = name0; it.dates = parseDates(name0, off.startYear, off.fullYear); return;
  }
  let name = cols[0].replace(/^(o|☐|□|-|•)\s+/, '');
  const seq = /\\\*/.test(name);
  name = name.replace(/\\\*/g, '').replace(/\s{2,}/g, ' ').trim();
  const it = { name, due: '', dates: [], weight: '', seq, sub: !isItem };
  if (/^\+/.test(plain(name))) it.follow = true;
  if (cols[1] != null) { const due = plain(cols[1]).trim(); it.due = due; it.dates = parseDates(due, off.startYear, off.fullYear); }
  if (cols[2] != null) it.weight = weightOf(cols[2]);
  group().items.push(it);
  if (!it.due) pending.push(it);
}
