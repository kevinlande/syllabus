// The syllabus as data (one course offering, stage 1), and the small helpers every part shares.
//
// syllabus = {
//   v: 1, dated: 'YYYY-MM-DD' (the date in the footer),
//   course:   { code, title, institution },
//   offering: { term ('Full Year 2026-7'), startYear (2026), website,
//               instructor: { name, email, office }, meetings: { time, room } },
//   sections: [ { id, kind, title, hidden, ... } ]   in page order; kinds:
//     header | text {text} | list {items} | assignments {note, groups:[{name, weight, items:[
//       {name, due (as written), dates:[iso], weight (number|'req'|''), seq, sub}]}]}
//     | policies {items:[{title, text}]} | schedule {lede, terms:[{name, weeks:[{date, also, kind
//       ('class'|'prep'|'talk'|'inclass'|'off'), topic, speaker, aff, talk, tba, readings:[{a, t, y,
//       rec, raw}]}]}]} | scale {text} | details {blocks:[{t:'h2'|'h3'|'h3c'|'h4'|'p'|'li'|'tip',
//       text, level, label}]}
//   options:  { schedule: { weeks: 'off'|'term'|'year', print: [{f, v, after}] } }
// }
// Text is Markdown (bold, italic, links), as Vita keeps it.

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ---- dates -------------------------------------------------------------------------------
export const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const monthDay = (s) => { const d = parseIso(s); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
export const weekday = (s) => DAYS[parseIso(s).getDay()];
const monthNo = (w) => MONTHS.findIndex((m) => w.slice(0, 3).toLowerCase() === m.toLowerCase());
// The year a month falls in: an academic year starting in startYear runs from about August.
export const yearOf = (m, startYear, fullYear = true) => (fullYear && m < 7 ? startYear + 1 : startYear);

// "Oct 9", "Nov 25 / Dec 2", "Mar 10/17", "Mar 24 & 31", "Nov 25 & Dec 2" -> ['2026-10-09', …];
// [] when it isn't a date ("W 9am", "Once").
export function parseDates(text, startYear, fullYear = true) {
  const out = [];
  let month = -1;
  for (const part of String(text).split(/\s*(?:\/|&|,|and)\s*/)) {
    const m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2})$/.exec(part.trim()) || /^(\d{1,2})$/.exec(part.trim());
    if (!m) return out.length ? out : [];
    if (m.length === 3) { month = monthNo(m[1]); if (month < 0) return []; }
    if (month < 0) return [];
    const d = +(m.length === 3 ? m[2] : m[1]);
    out.push(iso(yearOf(month, startYear, fullYear), month, d));
  }
  return out;
}

// Two dates as one label: "Nov 25 & Dec 2", "Mar 10 & 17".
export function dateLabel(date, also) {
  if (!also) return monthDay(date);
  const a = parseIso(date), b = parseIso(also);
  return a.getMonth() === b.getMonth() ? `${monthDay(date)} & ${b.getDate()}` : `${monthDay(date)} & ${monthDay(also)}`;
}

// ---- Markdown, inline only ----------------------------------------------------------------
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const safeUrl = (u) => (/^(https?:|mailto:)/i.test(u) ? u : '#');
export function md(s) {
  let h = esc(s);
  h = h.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (a, t, u) => `<a href="${esc(safeUrl(u.replace(/&amp;/g, '&')))}">${t}</a>`);
  h = h.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^\\*])\*(?!\s)(.+?)\*/g, '$1<i>$2</i>');
  return h.replace(/\\([*\\])/g, '$1');
}
// Markdown to plain text.
export const plain = (s) => String(s ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|\*/g, '').replace(/\\([*\\])/g, '$1');

// ---- readings ----------------------------------------------------------------------------
// The badges a reading is printed from (the print-as field; built in the editor in stage 2).
export const FIELDS = {
  author: { label: 'Author(s)', get: (r, v) => (v === 'first' ? r.a.replace(/ (et al\.|&.*)$/, '') : r.a) },
  year: { label: 'Year', get: (r, v) => (r.y ? (v === 'paren' ? `(${r.y})` : String(r.y)) : '') },
  title: { label: 'Title', get: (r, v) => (r.t ? (v === 'quoted' ? `“${r.t}”` : v === 'italic' ? `*${r.t}*` : r.t) : '') },
};
export const DEFAULT_PRINT = [{ f: 'author', v: 'short', after: ', ' }, { f: 'title', v: 'quoted', after: ' ' }, { f: 'year', v: 'paren', after: '' }];
// A reading as Markdown: a reading that couldn't be split into author, title and year prints as written.
export function readingText(r, print = DEFAULT_PRINT) {
  if (!r.a || !r.t) return r.raw || '';
  const parts = print.map((p) => ({ ...p, val: FIELDS[p.f]?.get(r, p.v) || '' })).filter((p) => p.val);
  return parts.map((p, i) => p.val + (i < parts.length - 1 ? (/[?!.]”?$/.test(plain(p.val)) ? p.after.replace(/^\./, '') : p.after) : '')).join('') + (r.more ? ' ' + r.more : '');
}

// ---- sections ----------------------------------------------------------------------------
export const section = (s, kind) => s.sections.find((x) => x.kind === kind);
export const shown = (s, kind) => { const x = section(s, kind); return x && !x.hidden ? x : null; };
export function newId(s, base) { let i = 1, id = base; while (s.sections.some((x) => x.id === id)) id = base + ++i; return id; }

// Weights: a group's own weight, or the sum of its items'.
export function totalWeight(sec) {
  return sec.groups.reduce((t, g) => t + (typeof g.weight === 'number' ? g.weight : g.items.reduce((a, it) => a + (typeof it.weight === 'number' ? it.weight : 0), 0)), 0);
}

// Due dates in the research-paper sequence (seq) and graded work fall under the week before them.
export function duesFor(s) {
  const a = section(s, 'assignments');
  if (!a) return [];
  return a.groups.flatMap((g) => g.items).filter((it) => it.seq && it.dates?.length === 1).map((it) => ({ name: it.name, date: it.dates[0] }));
}

export function normalize(s) {
  s.v ??= 1;
  s.options ??= {};
  s.options.schedule ??= {};
  s.options.schedule.weeks ??= 'term';
  s.options.schedule.print ??= DEFAULT_PRINT.map((p) => ({ ...p }));
  for (const x of s.sections) x.hidden = !!x.hidden;
  return s;
}
