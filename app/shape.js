// The shape of a schedule: its columns, what a row is called, whether rows have dates, the kinds of
// class, and what's due under each row. The page, the website, Word and the phone all ask here.
// On the schedule's section x (none of these: as every schedule was before 2026-12-22.10):
//   x.noDates   true: rows are numbered, not dated (an online course, by module)
//   x.word      what a row is called ('Module'); none: 'Week'
//   x.wday      true: the weekday is printed with the date
//   x.cols      [{ id, name }] in order: num, date, topic, reads, due, and the course's own (x1, x2…),
//               whose text is in week.x[id]. name: only when it isn't the usual one. Whether num is
//               there is options.schedule.weeks, and date, x.noDates: colsOf() sees to both.
//   term.was    the dates of its rows, kept while the schedule has none

import { plain, section, duesFor, weekday, monthDay, dateLabel } from './model.js?v=2026-12-23.05';
import { weekNumbers, dueRows } from './weeks.js?v=2026-12-23.05';

export const KINDS = { class: 'Class', lab: 'Lab', disc: 'Discussion', exam: 'Exam', talk: 'Talk', prep: 'Preparation', inclass: 'In class (presentations…)', off: 'No class' };
export const WORDS = ['Week', 'Module', 'Unit', 'Session', 'Class', 'Lesson'];
const USUAL = { num: 'Wk', date: 'Date', topic: 'Topic', reads: 'Readings', due: 'Due' }, ORDER = Object.keys(USUAL);

export const wordOf = (x) => (x?.word || '').trim() || 'Week';
export const plural = (w) => (/(s|x|ch|sh)$/i.test(w) ? w + 'es' : /[^aeiou]y$/i.test(w) ? w.slice(0, -1) + 'ies' : w + 's');
export const nWords = (x, n) => `${n} ${n === 1 ? wordOf(x).toLowerCase() : plural(wordOf(x).toLowerCase())}`;
export const isOwn = (id) => !(id in USUAL);
export const usualName = (x, id) => (id === 'num' ? (x.noDates ? '' : wordOf(x) === 'Week' ? 'Wk' : wordOf(x)) : USUAL[id] ?? 'Column');

// The columns as printed: [{ id, name }], every one with the name it prints.
export function colsOf(s, x) {
  let l = x.cols || ORDER.map((id) => ({ id }));
  if (s.options.schedule.weeks === 'off') l = l.filter((c) => c.id !== 'num'); else if (!l.some((c) => c.id === 'num')) l = [{ id: 'num' }, ...l];
  if (x.noDates) l = l.filter((c) => c.id !== 'date');
  if (!l.some((c) => c.id === 'topic')) l = [...l, { id: 'topic' }];
  return l.map((c) => ({ id: c.id, name: (c.name || '').trim() || usualName(x, c.id) }));
}
export const hasCol = (s, x, id) => colsOf(s, x).some((c) => c.id === id);
export const ownCols = (s, x) => colsOf(s, x).filter((c) => isOwn(c.id));
export const editCols = (x) => (x.cols ??= ORDER.map((id) => ({ id })));   // (to change them)
export const cellOf = (w, id) => String(w.x?.[id] || '');
// The readings a week prints: none where the schedule has no column for them.
export const readsOf = (s, x, w) => (hasCol(s, x, 'reads') ? (w.readings || []).filter((r) => !r.hidden) : []);
// A row with no class runs across the columns between its number, its date and what's due:
// [{ id }] or [{ span, topic }] (topic: what it is goes in this one).
export function offCells(cols) {
  const out = [];
  for (const c of cols) {
    if (['num', 'date', 'due'].includes(c.id)) out.push({ id: c.id });
    else { let l = out.at(-1); if (!l?.span) out.push(l = { span: 0, topic: false }); l.span++; if (c.id === 'topic') l.topic = true; }
  }
  return out;
}

// ---- rows -------------------------------------------------------------------------------------
// (rows without dates are numbered through: "Module 7" is one row, whichever term it's in)
export const numsOf = (s, x) => weekNumbers(x?.terms, x?.noDates ? 'year' : s.options.schedule.weeks);
export const rowDate = (x, w) => (w.date ? (x.wday ? weekday(w.date) + ' ' : '') + dateLabel(w.date, w.also) : '');
export const numText = (x, n) => (x.noDates && n !== '' ? `${wordOf(x)} ${n}` : n);
// A row's name in a menu or a message: "Oct 9", "Module 3".
export function rowName(s, x, ti, wi) {
  const w = x.terms[ti]?.weeks[wi]; if (w?.date) return monthDay(w.date);
  const n = x.noDates && numsOf(s, x)[ti]?.[wi]?.num; return n ? `${wordOf(x)} ${n}` : 'No date';
}
// "Lab" before a lab's topic, unless the topic says so itself.
const LABEL = { lab: 'Lab', disc: 'Discussion', exam: 'Exam' };
export const kindLabel = (w) => { const l = LABEL[w.kind]; return l && !new RegExp(`\\b${l}`, 'i').test(plain(w.topic || '')) ? l : ''; };
// What a class is, as one line of Markdown: "Lab: Osmosis", "Talk: N. Name", "Water".
export function titleOf(w) {
  if (w.kind === 'talk') return `Talk: ${w.speaker || ''}`;
  if (w.kind === 'prep') return `Preparation for ${w.speaker || ''}`;
  const l = kindLabel(w); return l ? (w.topic ? `${l}: ${w.topic}` : l) : w.topic || '';
}

// Dates off, and on again. They're kept with the term; a row made since has none.
export function setDates(x, on) {
  for (const t of x.terms) {
    if (!on) { if (t.weeks.some((w) => w.date)) t.was = t.weeks.map((w) => ({ date: w.date || '', ...(w.also ? { also: w.also } : {}) })); for (const w of t.weeks) { w.date = ''; delete w.also; } } else if (t.was) { t.weeks.forEach((w, i) => { const y = t.was[i]; if (y && !w.date) { w.date = y.date; if (y.also) w.also = y.also; } }); delete t.was; }
  }
  if (!on) x.noDates = true;
  else { delete x.noDates; if (x.cols && !x.cols.some((c) => c.id === 'date')) x.cols.splice(x.cols[0]?.id === 'num' ? 1 : 0, 0, { id: 'date' }); }
}

// ---- what's due -----------------------------------------------------------------------------------
// "Module 3", "End of module 3, Friday noon" in a schedule without dates: { n: '3', rest: 'Friday noon' };
// null for anything else, and for more than one ("Modules 3 and 5").
const RE = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function numDue(x, it) {
  if (!x?.noDates || it.dates?.length) return null;
  const m = new RegExp(`^\\s*(?:(?:by|due|at|in|on|the|end|start|of)\\s+)*(?:${[...new Set([wordOf(x), ...WORDS])].map(RE).join('|')}|wk\\.?|mod\\.?)\\s*#?\\s*(\\d{1,3})\\b[\\s,:;]*(.*)$`, 'i').exec(plain(it.due || ''));
  return !m || /^(?:&|and\b|\/|-|–|to\b)|^\d/i.test(m[2]) ? null : { n: String(+m[1]), rest: m[2].trim() };
}
// It has one place in the schedule: a date, or a numbered row. And it's shown there.
export const placed = (x, it) => (x?.noDates ? !!numDue(x, it) : it.dates?.length === 1);
export const dueNumText = (x, n, old = '') => { const d = numDue(x, { due: old }); return `${wordOf(x)} ${n}${d?.rest ? `, ${d.rest}` : ''}`; };
// For each term, for each row, what's due there: [{ name, date, when }]. date: '' without dates.
export function duesUnder(s, x) {
  if (!x.noDates) return dueRows(x.terms, duesFor(s));
  const nums = numsOf(s, x), out = x.terms.map((t) => t.weeks.map(() => []));
  for (const it of (section(s, 'assignments')?.groups || []).flatMap((g) => g.items)) {
    const d = it.seq && numDue(x, it); if (!d) continue;
    nums.forEach((l, ti) => { const wi = l.findIndex((y) => y.num === d.n); if (wi >= 0) out[ti][wi].push({ name: it.name, date: '', when: d.rest }); });
  }
  return out;
}
export const dueWhen = (d) => (d.date ? `${weekday(d.date)} ${monthDay(d.date)}` : d.when || '');
// The rows' word changed: what's due by it is too ("Module 3" -> "Unit 3").
export function renameDues(s, from, to) {
  const re = new RegExp(`\\b${RE(from)}(?=\\s*#?\\s*\\d)`, 'gi'); if (!from || from === to) return;
  for (const it of s.sections.filter((y) => y.kind === 'assignments').flatMap((y) => y.groups.flatMap((g) => g.items))) if (!it.dates?.length && it.due) it.due = it.due.replace(re, to);
}
