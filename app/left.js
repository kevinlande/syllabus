// What's left to do: everything missing from a syllabus, each with the place to fill it in; and the
// grey examples the pages show where a section is still empty (on screen only).

import { plain, egDates, monthDay, isEmpty } from './model.js?v=2026-12-23.08';
import { totalOf, clashes, round, inPoints } from './instructions.js?v=2026-12-23.08';
import { wordOf, plural, nWords, rowName, numsOf, numDue, hasCol } from './shape.js?v=2026-12-23.08';
import { needsAlt } from './figure.js?v=2026-12-23.08';
import { nameOfSection } from './sections.js?v=2026-12-23.08';
import { atYork, blanksIn, checkedOn, checkIsOld, isLine, missingYork, outOfDate, sayDate, staleIn, yorkOf } from './policylib.js?v=2026-12-23.08';

const filled = (v) => !!String(v ?? '').trim();
const some = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const few = (l) => (l.length > 6 ? `${l.slice(0, 5).join(', ')} and ${l.length - 5} more` : l.join(', '));
const HEAD = (s) => [[s.course.code, 'course code', 'course.code'], [s.course.title, 'course title', 'course.title'],
  [s.offering.instructor?.name, 'instructor', 'offering.instructor.name'], [s.offering.instructor?.email, 'email', 'offering.instructor.email'],
  [s.offering.instructor?.office, 'office hours', 'offering.instructor.office'], [s.offering.meetings?.time, 'meeting time', 'offering.meetings.time'], [s.offering.meetings?.room, 'room', 'offering.meetings.room']];

export { isEmpty };

// [{ id, what, sub, keys, ask, go }]
//   ask    it may be fine as it is ("Worth a look")
//   keys   what it's about (weeks, assignments…): marked fine, it isn't listed again until there's another
//   go     { sec, sel (in the form), week: "term.week", pol (a policy, to open), lib (the policy library) } or { page: 1 };
//          none for a plain note
// over: about how many lines page 1 runs over (0: it fits); lib: your policy library, once it's read.
export function whatsLeft(s, over = 0, lib = null) {
  const out = [], add = (id, what, sub, go, o = {}) => out.push({ id, what, sub: sub || '', go, ask: !!o.ask, keys: o.keys || [''] });
  const at = (p) => ({ sec: 'header', sel: `[data-p="${p}"]` });
  const miss = HEAD(s).filter(([v]) => !filled(v));
  if (miss.length > 3) add('header', 'Course and instructor', `No ${miss.slice(0, 3).map((m) => m[1]).join(', ')} and ${miss.length - 3} more`, at(miss[0][2]), { keys: miss.map((m) => m[2]) });
  else for (const [, n, p] of miss) add(p, `No ${n}`, '', at(p));

  for (const x of s.sections) {
    if (x.hidden || x.kind === 'header') continue;
    const n = plain(nameOfSection(x)), go = { sec: x.id };
    if (isEmpty(x)) {
      if (x.kind === 'schedule') add(x.id, x.noDates ? `The schedule has no ${plural(wordOf(x).toLowerCase())} yet` : 'The schedule has no dates yet', x.noDates ? '' : 'Set the first class, days and breaks', go);
      else add(x.id, x.kind === 'assignment' ? `${n}: no instructions` : x.kind === 'assignments' ? 'No assignments yet' : `${n}: nothing yet`, '', { sec: x.id, sel: '.ef input, .ef textarea, .rte' });
      continue;
    }
    if (x.kind === 'assignments') {
      const its = x.groups.flatMap((g, gi) => g.items.map((it, i) => ({ it, sel: `[data-l="groups.${gi}.items"][data-i="${i}"]` }))).filter((y) => filled(y.it.name));
      const tot = totalOf(x), first = (l, k) => ({ sec: x.id, sel: `${l[0].sel} [data-k="${k}"]` });
      if (!tot && its.length) add('tot', `The assignments have no ${inPoints(x) ? 'points' : 'weights'} yet`, '', first(its, 'weight'));
      else if (tot && tot !== 100 && !inPoints(x)) add('tot', `Weights add up to ${tot}%`, tot < 100 ? `${round(100 - tot)}% not given to anything` : `${round(tot - 100)}% too much`, its.length ? first(its, 'weight') : go, { keys: [String(tot)] });
      const nd = its.filter((y) => !filled(y.it.due) && !y.it.dates?.length);
      if (nd.length) add('due', nd.length === 1 ? `${plain(nd[0].it.name)}: no due date` : `${nd.length} assignments have no due date`, nd.length === 1 ? '' : few(nd.map((y) => plain(y.it.name))), first(nd, 'due'), { keys: nd.map((y) => y.it.name) });
      const c = clashes(s, x);
      if (c.length) add('clash', 'Weights disagree with the instructions', c.map((y) => `${plain(y.from)}, now ${y.now}`).join('; '), { sec: x.id, sel: '[data-act="afix"]' }, { ask: true, keys: c.map((y) => y.from + y.n) });
    }
    if (x.kind === 'schedule') {
      const all = x.terms.flatMap((t, ti) => t.weeks.map((w, wi) => ({ w, week: `${ti}.${wi}` })));
      const list = (id, l, what, o) => { if (l.length) add(`${x.id}:${id}`, what(l.length), few(l.map((y) => (y.w.date ? monthDay(y.w.date) : x.noDates ? rowName(s, x, ...y.week.split('.')) : y.w.topic || 'no date'))), { sec: x.id, week: l[0].week }, { ...o, keys: l.map((y) => y.w.date || y.w.topic || y.week) }); };
      const meets = all.filter((y) => y.w.kind !== 'off');
      const ds = all.flatMap((y) => [y.w.date, y.w.also]).filter(Boolean).sort(), late = ds.length && new Date(Date.parse(ds.at(-1)) + 35 * 864e5).toISOString().slice(0, 10);
      const outside = ds.length ? s.sections.filter((y) => y.kind === 'assignments' && !y.hidden).flatMap((y) => y.groups.flatMap((g, gi) => g.items.map((it, i) => ({ it, at: { sec: y.id, sel: `[data-l="groups.${gi}.items"][data-i="${i}"] [data-k="due"]` } })))).filter(({ it }) => it.dates?.some((d) => d < ds[0] || d > late)) : [];
      if (outside.length) add('dueout', `${some(outside.length, 'assignment')} due outside the term`, few(outside.map(({ it }) => `${plain(it.name)}, ${monthDay(it.dates.find((d) => d < ds[0] || d > late))}`)), outside[0].at, { ask: true, keys: outside.map(({ it }) => it.name + it.dates[0]) });
      if (!x.noDates) list('nodate', all.filter((y) => !y.w.date), (k) => `${some(k, 'class', 'classes')} with no date`);
      list('topic', meets.filter((y) => !['exam', 'lab', 'disc'].includes(y.w.kind) && ![y.w.topic, y.w.speaker, y.w.talk].some(filled)), (k) => `${x.noDates ? nWords(x, k) : some(k, 'class', 'classes')} with no topic`);
      if (x.noDates) {
        const last = Math.max(0, ...numsOf(s, x).flat().map((y) => +y.num || 0));
        const far = s.sections.filter((y) => y.kind === 'assignments' && !y.hidden).flatMap((y) => y.groups.flatMap((g, gi) => g.items.map((it, i) => ({ it, d: numDue(x, it), at: { sec: y.id, sel: `[data-l="groups.${gi}.items"][data-i="${i}"] [data-k="due"]` } })))).filter((y) => y.d && (+y.d.n > last || +y.d.n < 1));
        if (far.length) add('duenum', `${some(far.length, 'assignment')} due in ${far.length === 1 ? 'a' : ''} ${far.length === 1 ? wordOf(x).toLowerCase() : plural(wordOf(x).toLowerCase())} the schedule doesn’t have`.replace(/ {2,}/g, ' '), few(far.map((y) => `${plain(y.it.name)}, ${y.it.due}`)), far[0].at, { ask: true, keys: far.map((y) => y.it.name + y.d.n) });
      }
      list('tba', meets.filter((y) => hasCol(s, x, 'reads') && y.w.tba && !y.w.readings?.length), (k) => `${some(k, 'reading')} to be announced`, { ask: true });
      const guests = meets.filter((y) => filled(y.w.speaker));
      if (s.options.from) list('guests', guests, (k) => `${some(k, 'week')} still ${k === 1 ? 'names' : 'name'} the speakers from ${s.options.from}`, { ask: true });
    }
    if (x.kind === 'policies') x.items.forEach((it, i) => {
      const name = plain(it.title || '') || 'A policy', b = blanksIn(it.text), old = outOfDate(it);
      if (old) add(`${x.id}:old`, `${name}: York’s policy has changed`, 'Its link no longer works', { sec: x.id, sel: `[data-l="items"][data-i="${i}"] [data-act="pfix"]` }, { keys: [old.id] });
      if (b.length) add(`${x.id}:blank:${name}`, `${name}: something to fill in`, few(b), { sec: x.id, pol: i, blank: true, sel: `[data-p="items.${i}.text"]` }, { keys: b });
      else if (it.title && !filled(it.text)) add(`${x.id}:none:${name}`, `${name}: nothing under it yet`, '', { sec: x.id, pol: i, sel: `[data-p="items.${i}.text"]` });
    });
    if (x.kind === 'assignment' || x.kind === 'details') {
      const f = x.blocks.map((b, i) => ({ b, i })).filter(({ b }) => b.t === 'fig' && needsAlt(b));
      if (f.length) add(`${x.id}:alt`, `${some(f.length, 'image')} with no description`, `In ${n}, for people who can’t see ${f.length === 1 ? 'it' : 'them'}`, { sec: x.id, sel: `.rte [data-bi="${f[0].i}"]` }, { keys: f.map((y) => y.b.img) });
    }
  }
  // York's policies: the ones every course should mention, and whether they're due another look.
  const pol = s.sections.find((x) => x.kind === 'policies' && !x.hidden && !isEmpty(x));
  if (pol && atYork(s)) {
    const m = missingYork(s);
    if (m.length) add('york', m.length === 1 ? `${m[0].t} isn’t mentioned` : `${m.length} York policies not mentioned`, m.length === 1 ? 'Senate advises that every course does' : few(m.map((e) => e.t)), { sec: pol.id, lib: 'line' }, { ask: true, keys: m.map((e) => e.id) });
    if (checkIsOld(lib) && s.sections.some((x) => x.kind === 'policies' && !x.hidden && x.items.some((it) => (isLine(it) ? it.ids?.some(yorkOf) : yorkOf(it.lib))))) add('yorkold', 'York’s policies: worth checking again', `Last checked ${sayDate(checkedOn(lib))}`, { sec: pol.id, lib: 'checked' }, { ask: true, keys: [checkedOn(lib)] });
  }
  // The university's, filled in by hand: any not checked for a year.
  const old = pol ? staleIn(s, lib) : [];
  if (old.length) add('unold', old.length === 1 ? `${old[0].t}: worth checking again` : `${old.length} university policies: worth checking again`, `Last checked ${sayDate(old.map((p) => p.at).sort()[0])}`, { sec: pol.id, lib: 'look:' + old[0].id }, { ask: true, keys: old.map((p) => p.id + p.at) });
  // A new year's syllabus: what came over from the last one.
  if (s.options.from) {
    if (s.options.newTerm) add('from:breaks', 'Breaks and holidays', `Those of ${s.options.from} were left out. Add this term’s under Dates…; due dates move with their classes.`, { sec: s.sections.find((x) => x.kind === 'schedule')?.id || 'header' }, { ask: true, keys: [s.options.from] });
    add('from:dates', s.options.newTerm ? 'Dates moved to the new term' : 'Dates moved on 52 weeks', `From ${s.options.from}: check the first class, ${s.options.newTerm ? '' : 'the breaks '}and the deadlines`, { sec: s.sections.find((x) => x.kind === 'schedule')?.id || 'header' }, { ask: true, keys: [s.options.from] });
    add('from:details', 'Website, office hours, time and room', `Still from ${s.options.from}`, at('offering.website'), { ask: true, keys: [s.options.from] });
  }
  if (over) add('over', 'Page 1 runs over', `By about ${some(over, 'line')}. Hide a section or shorten the text.`, { page: 1 }, { ask: true });
  for (const t of s.importNotes || []) {
    const k = /email/i.test(t) ? 'email' : /^Week of/.test(t) ? 'schedule' : /due date/.test(t) ? 'assignments' : '', sec = s.sections.find((x) => x.kind === k);
    add('import:' + t, t, 'From the import', k === 'email' ? at('offering.instructor.email') : sec ? { sec: sec.id } : null, { ask: true });
  }
  return out;
}

// ---- marked fine --------------------------------------------------------------------------------
// options.fine = { id: keys }: not listed while it's about nothing more than what was marked.
export const isFine = (s, y) => { const f = s.options.fine?.[y.id]; return !!f && y.keys.every((k) => f.includes(k)); };
export function setFine(s, y, on = true) {
  const f = (s.options.fine ??= {});
  if (on) f[y.id] = y.keys; else delete f[y.id];
  if (!Object.keys(f).length) delete s.options.fine;
}

// ---- grey examples ------------------------------------------------------------------------------
// A copy of the syllabus with an example in each empty part, and where they are: { s, secs: [section
// ids], head: ['title', 'ins', 'meet'] }; null when nothing is empty. A part marked fine stays empty.
export function withExamples(s0) {
  const fine = s0.options.fine || {}, secs = [], head = [];
  const s = JSON.parse(JSON.stringify({ ...s0, pool: [] })), o = s.offering, off = (p) => (fine.header || []).includes(p) || fine[p];
  if (!filled(s.course.code) && !filled(s.course.title) && !off('course.title')) { s.course.code = 'PHIL 1000'; s.course.title = 'Your course'; head.push('title'); }
  if (!filled(o.instructor?.name) && !off('offering.instructor.name')) { o.instructor = { name: 'Your name', email: atYork(s) ? 'you@yorku.ca' : 'you@example.edu', office: 'Office and hours', ...clean(o.instructor) }; head.push('ins'); }
  if (!filled(o.meetings?.time) && !filled(o.meetings?.room) && !off('offering.meetings.time')) { o.meetings = { time: 'Days and time', room: 'Room' }; head.push('meet'); }
  const y = o.startYear || new Date().getFullYear(), winter = /winter|spring/i.test(o.term), d = winter ? [`${y}-01-13`, `${y}-01-20`] : [`${y}-09-09`, `${y}-09-16`];
  for (const x of s.sections) {
    if (x.hidden || x.kind === 'details' || !isEmpty(x) || fine[x.id]) continue;
    if (x.kind === 'text') x.text = 'What this part of the syllabus says. A paragraph is plenty.';
    if (x.kind === 'text' && /descri/i.test(x.title)) x.text = 'What the course is about, and what students will do in it. A paragraph is plenty.';
    if (x.kind === 'list') x.items = ['Explain the main positions on a question', 'Write a clear argumentative essay'];
    if (x.kind === 'policies') x.items = [{ title: 'Late policy', text: 'What happens when work is late.' }, { title: 'Accommodations', text: 'How to ask, and who to ask.' }];
    if (x.kind === 'assignments') { const it = (name, due, weight) => ({ name, due: egDates(due), dates: [], weight }); x.groups = [{ name: '', weight: '', items: winter ? [it('Short paper', 'Feb 12', 40), it('Final paper', 'Apr 9', 60)] : [it('Short paper', 'Oct 15', 40), it('Final paper', 'Dec 9', 60)] }]; }
    if (x.kind === 'schedule') x.terms = [{ name: x.terms[0]?.name || '', weeks: [{ date: d[0], kind: 'class', topic: 'Introduction', readings: [] }, { date: d[1], kind: 'class', topic: 'First topic', readings: [{ a: 'Author', t: 'Title', y: 2020 }] }] }];
    if (x.kind === 'scale') x.rows = [['A', '80–100', ''], ['B', '70–79', ''], ['C', '60–69', '']];
    if (x.kind === 'assignment') x.blocks = [{ t: 'p', text: 'What to do, how long it should be, and how it’s marked.' }];
    secs.push(x.id);
  }
  return secs.length || head.length ? { s, secs, head } : null;
}
const clean = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => filled(v)));
