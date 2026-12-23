// The syllabus as data (one course offering, stage 1), and the small helpers every part shares.
//
// syllabus = {
//   v: 1, dated: 'YYYY-MM-DD' (the date in the footer),
//   course:   { code, title, institution },
//   offering: { term ('Full Year 2026-7'), startYear (2026), website,
//               instructor: { name, role, email, office }, meetings: { kind, time, room },
//               people: [the other people], meets: [the other meetings] } (people.js),
//   sections: [ { id, kind, title, hidden, ... } ]   in page order; kinds:
//     header | text {text} | list {items} | assignments {note, unit ('pts': weights are points, not
//       percent), showPct (points: print what percent each is), groups:[{name, weight, items:[
//       {name, due (as written), dates:[iso], weight (number|'req'|''), seq (its due date goes in the
//       schedule), star (printed with a *), sub}]}]}
//     | assignment {blocks} (one assignment's instructions: its title is the section's; printed
//       after the schedule under options.assignHeading, and exported on its own as PDF or HTML)
//     | policies {items:[{title, text, and from the library (policylib.js) lib, say, full, ids}]} | schedule {lede, noDates, word, wday, cols (shape.js), terms:[{name, weeks:[{date, also, x, kind
//       ('class'|'lab'|'disc'|'exam'|'prep'|'talk'|'inclass'|'off'), topic, speaker, aff, talk, tba, readings:[{a, t, y,
//       rec, raw, more, key (Linden's cite key), note (the instructor's, never printed), hidden
//       (kept in the week, not printed)}]}]}]} | scale {text} | details {blocks:[{t:'h2'|'h3'|'h3c'|'h4'|'p'|'li'|'tip',
//       text, level, label}]}
//   pool:     the course's readings sandbox (shared with the course file, course.js): readings
//             as above, each with an id and a shelf, none printed
//   options:  { paper ('a4'; else US letter), dates ('dmy': 9 Oct, and 9/10 is in October; else Oct 9), schedule: { weeks: 'off'|'term'|'year', print: [{f, v, after}] } }
// }
// Text is Markdown (bold, italic, links), as Vita keeps it.

import { takeImages } from './images.js?v=2026-12-23.07';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// ---- dates -------------------------------------------------------------------------------
export const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
export const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
// Which way round dates are written, and 9/10 read: the syllabus's own (options.dates), in force from
// normalize() or useDates() until another syllabus's is.
let dmy = false;
export const useDates = (s) => { dmy = s?.options?.dates === 'dmy'; };
export const dayFirst = () => dmy;
export const monthDay = (s) => { const d = parseIso(s), m = MONTHS[d.getMonth()]; return dmy ? `${d.getDate()} ${m}` : `${m} ${d.getDate()}`; };
export const fullDate = (s) => monthDay(s) + (dmy ? ' ' : ', ') + s.slice(0, 4);
// "Oct 9" in a hint, the way round the syllabus has it.
export const egDates = (t) => (dmy ? t.replace(/\b([A-Z][a-z]{2}) (\d{1,2})\b/g, '$2 $1') : t);
// How a document writes its dates: 'dmy', 'mdy', or '' (it doesn't show). From months in words, else from
// the likes of 23/9 (two at least: 24/7 is no date). unsure: it has some like 5/3 that could be either.
export function dateOrder(text) {
  const t = String(text || ''), n = (re) => [...t.matchAll(re)].length;
  const d = n(new RegExp(`(?<![\\d/:.])\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b`, 'gi')), m = n(new RegExp(`\\b${MONTH}\\.?\\s+\\d{1,2}(?![\\d:])`, 'gi'));
  if (d !== m) return { order: d > m ? 'dmy' : 'mdy', unsure: false };
  let a = 0, b = 0, c = 0;
  for (const [, x, y] of t.matchAll(/(?<![\d/.])(\d{1,2})\/(\d{1,2})(?:\/(?:20)?\d\d)?(?![\d/%])/g)) { if (!+x || !+y || +x > 31 || +y > 31) continue; if (+x > 12 && +y <= 12) a++; else if (+y > 12 && +x <= 12) b++; else if (+x <= 12) c++; }
  return { order: a > b && a > 1 ? 'dmy' : b > a && b > 1 ? 'mdy' : '', unsure: !(a > 1 || b > 1) && c > 1 };
}
export const weekday = (s) => DAYS[parseIso(s).getDay()];
const monthNo = (w) => MONTHS.findIndex((m) => w.slice(0, 3).toLowerCase() === m.toLowerCase());
// The year a month falls in: an academic year starting in startYear runs from about August.
export const yearOf = (m, startYear, fullYear = true) => (fullYear && m < 7 ? startYear + 1 : startYear);

// "Oct 9", "Nov 25 / Dec 2", "Mar 10/17", "Fri Oct 9 at 5pm", "9 Oct", "10/9" (month first, or as useDates says), "10 & 17 Mar", "2026-10-09"
// -> { dates: ['2026-10-09', …], rest: '5pm' }: the dates, and what's said after them (a time, or a
// remark after a comma or in brackets). No dates when it isn't one ("W 9am", "Once", "Oct 9-13").
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DAYNO = '(\\d{1,2})(?:st|nd|rd|th)?(?![\\w:%])', YEAR = '(?:,?\\s+(20\\d\\d)\\b)?';
const D = {
  weekday: /^(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i,
  iso: /^(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/,
  md: new RegExp(`^${MONTH}\\.?\\s+${DAYNO}${YEAR}`, 'i'),
  dm: new RegExp(`^${DAYNO}\\s+(?:of\\s+)?${MONTH}\\b\\.?${YEAR}`, 'i'),
  num: /^(\d{1,2})\/(\d{1,2})(?:\/(20\d\d|\d\d))?(?![\d/])/,
  day: new RegExp(`^${DAYNO}(?!\\s*(?:[ap]\\.?m\\b|noon|o.clock))`, 'i'),
  sep: /^\s*(?:\/|&|,|and\b)\s*/i,
  pair: new RegExp(`^((?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?,?\\s+)?)(\\d{1,2})(?:st|nd|rd|th)?\\s*(?:/|&|,|and\\b)\\s*(\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b)`, 'i'),
};
export function readDue(text, startYear, fullYear = true) {
  let t = String(text ?? '').trim().replace(D.pair, '$1$2 $4 / $3'), month = -1, numeric = false, end = t;
  const dates = [], none = { dates: [], rest: '' };
  while (t) {
    const u = t.replace(D.weekday, '');
    let m, y, mo, d;
    if ((m = D.iso.exec(u))) [y, mo, d] = [+m[1], m[2] - 1, +m[3]];
    else if ((m = D.md.exec(u))) [mo, d, y] = [monthNo(m[1]), +m[2], +m[3]];
    else if ((m = D.dm.exec(u))) [d, mo, y] = [+m[1], monthNo(m[2]), +m[3]];
    else if ((!dates.length || numeric) && (m = D.num.exec(u))) { numeric = true; [mo, d, y] = [(dmy ? m[2] : m[1]) - 1, +(dmy ? m[1] : m[2]), m[3] ? 2000 + (m[3] % 100) : 0]; if (mo > 11) [mo, d] = [d - 1, mo + 1]; }
    else if (month >= 0 && !numeric && (m = D.day.exec(u))) [mo, d] = [month, +m[1]];
    else break;
    if (mo < 0 || mo > 11) return none;
    y ||= yearOf(mo, startYear, fullYear);
    if (d < 1 || d > new Date(y, mo + 1, 0).getDate()) return none;
    dates.push(iso(y, mo, d)); month = mo;
    end = u.slice(m[0].length);
    const s = D.sep.exec(end); if (!s) break;
    t = end.slice(s[0].length);
  }
  if (!dates.length) return none;
  if (end && !/^\s*[,;/&(]|^\s*(?:and|at|by|before|in|on|@|noon|midnight)(?=\W)|^\s*(?:noon|midnight)$|^\s+\d{1,2}(?::\d\d|\s*[ap]\.?m)/i.test(end)) return none;
  return { dates, rest: end.replace(/^[\s,;/&]+/, '').replace(/^(?:at|@)\s*(?=\d|noon|midnight)/i, '').trim() };
}
export const parseDates = (text, startYear, fullYear = true) => readDue(text, startYear, fullYear).dates;
// An assignment's due date as the page has it: "Fri Oct 9", "Wed Nov 25 & Dec 2", "Fri Oct 9, 5pm".
export function dueLabel(it) {
  if (!it.dates?.length) return it.due || '';
  const { rest } = readDue(it.due, parseIso(it.dates[0]).getFullYear(), false);
  const [a, b, more] = it.dates, one = b && !more && a.slice(0, 7) === b.slice(0, 7);
  return `${weekday(a)} ${one ? dateLabel(a, b) : it.dates.map(monthDay).join(' & ')}` + (rest ? (rest.startsWith('(') ? ' ' : ', ') + rest : '');
}
// Something that looks meant as a date but isn't read as one ("Oct 9-13", "Feb 30").
export const looksDated = (t) => new RegExp(`\\b${MONTH}\\b\\.?\\s*\\d|\\d\\s*${MONTH}\\b|\\b\\d{1,2}/\\d{1,2}\\b|\\b20\\d\\d-\\d`, 'i').test(String(t || ''));

// Two dates as one label: "Nov 25 & Dec 2", "Mar 10 & 17".
export function dateLabel(date, also) {
  if (!also) return monthDay(date);
  const a = parseIso(date), b = parseIso(also);
  return a.getMonth() === b.getMonth() ? (dmy ? `${a.getDate()} & ${monthDay(also)}` : `${monthDay(date)} & ${b.getDate()}`) : `${monthDay(date)} & ${monthDay(also)}`;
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
// A policy's text, with [[what's still to fill in]] marked.
export const mdBlanks = (s) => md(String(s ?? '').replace(/\[\[(.+?)\]\]/g, '\u27e6$1\u27e7')).replace(/\u27e6/g, '<span class="blank">[').replace(/\u27e7/g, ']</span>');
// Markdown to plain text.
export const plain = (s) => String(s ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|\*/g, '').replace(/\\([*\\])/g, '$1');

// ---- readings ----------------------------------------------------------------------------
// What a reading is printed from: the badges in the schedule's Settings (printas.js), each in one of
// its forms, with the text after it. A reading: { a, t, y, and perhaps al (every author), j (journal,
// book or publisher), pp (what to read of it), doi, key (Linden's), more, raw (as typed) }.
const noStar = (s) => String(s).replace(/\*/g, '');
const doiUrl = (d) => 'https://doi.org/' + encodeURI(d).replace(/\(/g, '%28').replace(/\)/g, '%29');
export const FIELDS = {
  author: { label: 'Author(s)', forms: [['short', 'Nuñez et al.'], ['first', 'Nuñez'], ['all', 'Nuñez, Allen, Gao…']], get: (r, v) => (v === 'first' ? r.a.replace(/ (et al\.|&.*)$/, '') : v === 'all' ? r.al || r.a : r.a) },
  year: { label: 'Year', forms: [['paren', '(2019)'], ['plain', '2019']], get: (r, v) => (r.y ? (v === 'paren' ? `(${r.y})` : String(r.y)) : '') },
  title: { label: 'Title', forms: [['quoted', '“Title”'], ['italic', 'In italics'], ['plain', 'Plain']], get: (r, v) => (r.t ? (v === 'quoted' ? `“${r.t}”` : v === 'italic' ? `*${noStar(r.t)}*` : r.t) : '') },
  venue: { label: 'Journal or book', forms: [['italic', 'In italics'], ['plain', 'Plain']], get: (r, v) => (r.j ? (v === 'italic' ? `*${noStar(r.j)}*` : r.j) : '') },
  pages: { label: 'Pages to read', forms: [['plain', 'pp. 1–20']], get: (r) => r.pp || '' },
  doi: { label: 'DOI', forms: [['link', 'As a link'], ['plain', 'Plain']], get: (r, v) => (r.doi ? (v === 'link' ? `[doi.org/${r.doi}](${doiUrl(r.doi)})` : r.doi) : '') },
};
const badge = (f, v, after = '') => ({ f, v, after });
export const PRINTS = [
  ['Author, “Title” (year)', [badge('author', 'short', ', '), badge('title', 'quoted', ' '), badge('year', 'paren', ', '), badge('pages', 'plain')]],
  ['Author (year)', [badge('author', 'short', ' '), badge('year', 'paren', ', '), badge('pages', 'plain')]],
  ['Author (year), “Title”', [badge('author', 'short', ' '), badge('year', 'paren', ', '), badge('title', 'quoted', ', '), badge('pages', 'plain')]],
  ['Full', [badge('author', 'all', ' '), badge('year', 'paren', '. '), badge('title', 'plain', '. '), badge('venue', 'italic', ', '), badge('pages', 'plain')]],
];
export const DEFAULT_PRINT = PRINTS[0][1];
// A reading as Markdown: a reading that couldn't be split into author, title and year prints as written.
// A badge the reading has nothing for is left out, with the text after it.
export function readingText(r, print = DEFAULT_PRINT) {
  if (!r.a || !r.t) return r.raw || [r.a, r.t, r.y].filter(Boolean).join(', ');
  const parts = print.map((p) => ({ ...p, val: FIELDS[p.f]?.get(r, p.v) || '' })).filter((p) => p.val);
  return parts.map((p, i) => p.val + (i < parts.length - 1 ? (/[?!.]”?$/.test(plain(p.val)) ? p.after.replace(/^\./, '') : p.after) : '')).join('') + (r.more ? (/^[,;.:]/.test(r.more) ? '' : ' ') + r.more : '');
}

// A Linden entry ({k, a: [[last, first]], f: {title, year, …}}) as a reading.
export const shortAuthors = (a = []) => (a.length > 2 ? a[0][0] + ' et al.' : a.map((n) => n[0]).join(' & '));
const unbrace = (s) => String(s || '').replace(/[{}]/g, '').replace(/\\(?:emph|textit)\b/g, '').replace(/\s+/g, ' ').trim();
export function readingOfEntry(e) {
  const r = { a: unbrace(shortAuthors(e.a?.length ? e.a : e.e)), t: unbrace(e.f?.title), y: unbrace(e.f?.year || e.f?.date?.slice(0, 4)) || 'n.d.', key: e.k, rec: false };
  if (!r.a) r.a = unbrace(e.f?.editor || e.f?.publisher || e.f?.institution) || 'Anon.';
  const all = (e.a?.length ? e.a : e.e || []).map((n) => unbrace(n[0])), j = unbrace(e.f?.journaltitle || e.f?.journal || e.f?.booktitle || e.f?.publisher);
  if (all.length > 1) r.al = all.slice(0, -1).join(', ') + ' & ' + all.at(-1);
  if (j) r.j = j;
  if (e.f?.doi) r.doi = unbrace(e.f.doi);
  return r;
}

// ---- sections ----------------------------------------------------------------------------
export const section = (s, kind) => s.sections.find((x) => x.kind === kind);
export const shown = (s, kind) => { const x = section(s, kind); return x && !x.hidden ? x : null; };
export function newId(s, base) { let i = 1, id = base; while (s.sections.some((x) => x.id === id)) id = base + ++i; return id; }

// Weights: a group's own weight, or the sum of its items'.
export function totalWeight(sec) {
  return sec.groups.reduce((t, g) => t + (typeof g.weight === 'number' ? g.weight : g.items.reduce((a, it) => a + (typeof it.weight === 'number' ? it.weight : 0), 0)), 0);
}

// Due dates of the assignments marked for the schedule (seq) fall under the week before them.
export function duesFor(s) {
  const a = section(s, 'assignments');
  if (!a) return [];
  return a.groups.flatMap((g) => g.items).filter((it) => it.seq && it.dates?.length === 1).map((it) => ({ name: it.name, date: it.dates[0] }));
}

// One section per assignment: an "Assignment details" section (stage 1-3 imports) split at each
// top-level heading, which becomes the new section's title. Anything before the first heading
// stays as it was.
const slug = (t) => plain(t).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'assignment';
export function splitDetails(s) {
  const used = new Set(s.sections.map((x) => x.id)), out = [];
  const uid = (base) => { let id = base, i = 1; while (used.has(id)) id = base + '-' + ++i; used.add(id); return id; };
  for (const x of s.sections) {
    const first = x.kind === 'details' ? x.blocks.findIndex((b) => b.t === 'h2') : -1;
    if (first < 0) { out.push(x); continue; }
    if (first > 0) out.push({ ...x, blocks: x.blocks.slice(0, first) });
    else used.delete(x.id);
    for (const b of x.blocks.slice(first)) {
      if (b.t === 'h2') out.push({ id: uid('a-' + slug(b.text)), kind: 'assignment', title: plain(b.text).trim(), hidden: !!x.hidden, blocks: [], ...(x.num ? { num: true } : {}) });
      else out.at(-1).blocks.push(b);
    }
    s.options ??= {}; s.options.assignHeading ??= x.title || 'Assignment details';
  }
  s.sections = out;
  return s;
}
// A new assignment from a heading inside another: it, and what follows it up to the next heading
// as high, out into a section of its own just after.
export function splitAt(s, x, i) {
  const rank = { h2: 1, h3: 2, h3c: 2, h4: 3 }, r = rank[x.blocks[i].t] || 9;
  let j = i + 1; while (j < x.blocks.length && !((rank[x.blocks[j].t] || 9) <= r)) j++;
  const [head, ...rest] = x.blocks.splice(i, j - i);
  const used = new Set(s.sections.map((y) => y.id)); let id = 'a-' + slug(head.text), n = 1; while (used.has(id)) id = 'a-' + slug(head.text) + '-' + ++n;
  const nx = { id, kind: 'assignment', title: plain(head.text).trim(), hidden: false, blocks: rest, ...(x.num ? { num: true } : {}) };
  s.sections.splice(s.sections.indexOf(x) + 1, 0, nx);
  return nx;
}

export function normalize(s) {
  useDates(s);
  if (s.images) takeImages(s);
  s.v ??= 1;
  s.options ??= {};
  s.options.schedule ??= {};
  s.options.schedule.weeks ??= 'term';
  s.options.schedule.print ??= DEFAULT_PRINT.map((p) => ({ ...p }));
  // (before 2026-12-21.05 there was no badge for the pages to read)
  if (!s.options.schedule.pp) { const p = s.options.schedule.print; s.options.schedule.pp = 1; if (!p.some((b) => b.f === 'pages')) { if (p.length) p.at(-1).after = ', '; p.push({ f: 'pages', v: 'plain', after: '' }); } }
  s.options.assignHeading ??= 'Assignment details';
  for (const x of s.sections) {
    x.hidden = !!x.hidden;
    if (x.kind === 'assignments') for (const g of x.groups) for (const it of g.items) it.star ??= !!it.seq;   // (before: one mark for both)
  }
  return s;
}
// Today where the person is (toISOString() alone is tomorrow, in a Canadian evening).
export const todayIso = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

const filled = (v) => !!String(v ?? '').trim();
export function isEmpty(x) {
  if (x.kind === 'text') return !filled(x.text);
  if (x.kind === 'list') return !x.items.some(filled);
  if (x.kind === 'policies') return !x.items.some((p) => filled(p.text) || filled(p.title));
  if (x.kind === 'assignments') return !x.groups.some((g) => filled(g.name) || g.items.some((it) => filled(it.name) || filled(it.due) || it.weight !== ''));
  if (x.kind === 'schedule') return !x.terms.some((t) => t.weeks.length);
  if (x.kind === 'scale') return !x.rows?.length && !filled(x.text);
  if (x.kind === 'assignment' || x.kind === 'details') return !x.blocks.some((b) => b.t === 'fig' || b.t === 'table' || filled(plain(b.text || '')));
  return false;
}
// The syllabus without its empty sections: they aren't printed, not even their headings.
export const printed = (s) => ({ ...s, sections: s.sections.filter((x) => x.kind === 'header' || !isEmpty(x)) });
// The email addresses in what was typed in the box (more than one, for people teaching together).
export const emailsIn = (t) => String(t || '').match(/[^\s,;<>()]+@[^\s,;<>()]+/g) || [];
