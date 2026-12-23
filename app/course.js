// A course file: the course, its offerings (one per term or year), each offering's variants
// (per instructor or section) and snapshots (the syllabus as handed out).
//
// doc = { v: 2, course: { code, title, institution },
//         offerings: [{ id, s: { dated, offering, sections, options, importNotes },
//                       variants: [{ id, name, own: { $details?: offering, [sectionId]: section } }],
//                       snapshots: [{ id, name, date, variant, s }] }],
//         pool: [reading]   the readings sandbox, for every offering (model.js),
//         at: { o: offeringId, v: variantId },
//         images: { id: { src, w, h } } }   in a file only: images.js has them while it's open
// The syllabus the page and editor work on (model.js) is a view of one offering in one variant:
// view() puts it together, sharing objects with the doc where it can, and absorb() puts edits
// back. A variant's own sections (and its own course and instructor details) replace the
// shared ones; adding, deleting or moving sections changes them for every variant.

import { takeImages } from './images.js?v=2026-12-23.08';
import { normalize, monthDay, readDue, splitDetails, todayIso, useDates } from './model.js?v=2026-12-23.08';
import { termOfRows, datesIn, moveTerm, moveDate, sameSeason, stillIn } from './weeks.js?v=2026-12-23.08';

export const rid = (p) => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
const clone = (x) => JSON.parse(JSON.stringify(x));

// A syllabus from stage 1-2 (one offering) as a course file.
export function docFrom(s) {
  if (s?.v === 2) return fixDoc(s);
  s = normalize(clone(s));
  const { course, v, importNotes, ...rest } = s;
  const off = { id: rid('o'), s: { ...rest, ...(importNotes?.length ? { importNotes } : {}) }, variants: [], snapshots: [] };
  splitDetails(off.s);
  return { v: 2, course: course || { code: '', title: '', institution: '' }, offerings: [off], pool: [], split: 1, at: { o: off.id, v: null } };
}
function fixDoc(d) {
  if (d.images) takeImages(d);
  for (const o of d.offerings) { o.variants ??= []; o.snapshots ??= []; o.id ??= rid('o'); }
  d.at ??= { o: d.offerings[0]?.id, v: null };
  d.pool ??= [];
  // (Stage 1-3 files: one "Assignment details" section split into one per assignment, once;
  // not where a variant has its own copy of it.)
  if (!d.split) { for (const o of d.offerings) if (!o.variants.some((v) => Object.values(v.own).some((x) => x?.kind === 'details'))) splitDetails(o.s); d.split = 1; }
  for (const r of d.pool) r.id ??= rid('r');
  return d;
}
// Undo puts the syllabus back, not what's on the web or in eClass: what was last published or copied stays known.
export function keepPublished(from, to) {
  const each = (d) => d.offerings.flatMap((o) => [[o.id, o.s.offering], ...(o.variants || []).map((v) => [o.id + '/' + v.id, v.own.$details])]).filter(([, x]) => x);
  const had = new Map(each(from));
  for (const [id, x] of each(to)) { const p = had.get(id)?.site?.gh; if (p && x.site?.gh) x.site.gh.published = p.published; else if (p?.published) x.site = JSON.parse(JSON.stringify(had.get(id).site)); if (had.get(id)?.eclass) x.eclass = had.get(id).eclass; }
  return to;
}
export const offeringOf = (d, id = d.at.o) => d.offerings.find((o) => o.id === id) || d.offerings[0];
export const variantOf = (off, id) => (off.variants.length ? off.variants.find((x) => x.id === id) || off.variants[0] : null);
export const termOf = (off) => off.s.offering?.term || 'Untitled offering';

export function view(d) {
  const off = offeringOf(d), v = variantOf(off, d.at.v);
  return normalize({ v: 1, course: d.course, dated: off.s.dated, offering: v?.own.$details || off.s.offering,
    sections: off.s.sections.map((x) => v?.own[x.id] || x), options: off.s.options, importNotes: off.s.importNotes, pool: d.pool });
}

export function absorb(d, S) {
  const off = offeringOf(d), v = variantOf(off, d.at.v);
  d.course = S.course; off.s.dated = S.dated; off.s.options = S.options;
  if (S.pool) d.pool = S.pool;
  if (v?.own.$details) v.own.$details = S.offering; else off.s.offering = S.offering;
  const shared = new Map(off.s.sections.map((x) => [x.id, x]));
  off.s.sections = S.sections.map((x) => (v?.own[x.id] ? shared.get(x.id) || clone(x) : x));
  if (v) for (const x of S.sections) if (v.own[x.id]) v.own[x.id] = x;
  const ids = new Set(S.sections.map((x) => x.id));
  for (const w of off.variants) for (const k of Object.keys(w.own)) if (k !== '$details' && !ids.has(k)) delete w.own[k];
  if (!S.importNotes?.length) delete off.s.importNotes;
}

// ---- variants -------------------------------------------------------------------------------
// The first time: the offering as it is becomes `first`, and `second` starts as a copy of it.
// Each variant has its own course and instructor details from the start.
export function addVariant(d, name, firstName) {
  const off = offeringOf(d);
  if (!off.variants.length) off.variants.push({ id: rid('v'), name: firstName || 'A', own: { $details: clone(off.s.offering) } });
  const cur = variantOf(off, d.at.v);
  const nv = { id: rid('v'), name, own: { $details: clone(cur.own.$details || off.s.offering) } };
  nv.own.$details.vname = name; freshSite(nv.own.$details);   // (its website is another one, in a folder of its own)
  off.variants.push(nv); d.at.v = nv.id;
  return nv;
}
// Deleting the next-to-last variant leaves no variants: the one left becomes the offering.
export function deleteVariant(d, id) {
  const off = offeringOf(d);
  off.variants = off.variants.filter((x) => x.id !== id);
  if (off.variants.length === 1) {
    const last = off.variants[0];
    if (last.own.$details) off.s.offering = last.own.$details;
    off.s.sections = off.s.sections.map((x) => last.own[x.id] || x);
    off.variants = [];
  }
  d.at.v = off.variants[0]?.id || null;
}
export const ownsSection = (d, secId) => { const off = offeringOf(d), v = variantOf(off, d.at.v); return !!(v && (secId === 'header' ? v.own.$details : v.own[secId])); };
export function makeOwn(d, secId) {
  const off = offeringOf(d), v = variantOf(off, d.at.v); if (!v) return;
  if (secId === 'header') v.own.$details = clone(off.s.offering);
  else v.own[secId] = clone(off.s.sections.find((x) => x.id === secId));
}
export function makeShared(d, secId) {
  const off = offeringOf(d), v = variantOf(off, d.at.v); if (!v) return;
  delete v.own[secId === 'header' ? '$details' : secId];
}

// ---- a new offering: the last one, a year on ---------------------------------------------------
const DAY = 86400000;
export function shiftIso(iso, days) { if (!iso) return iso; const t = Date.parse(iso + 'T12:00:00Z') + days * DAY; return new Date(t).toISOString().slice(0, 10); }
// "Full Year 2026-7" -> "Full Year 2027-8"; "Winter 2023" -> "Winter 2024"
export function nextTerm(term, by = 1) {
  return String(term).replace(/(\d{4})(\s*[-–—/]\s*)(\d{1,4})\b|(\d{4})/g, (m, a, sep, b, single) => {
    if (single) return String(+single + by);
    const y = +a + by, end = b.length === 4 ? String(+b + by) : String((+b + by) % 10 ** b.length).padStart(b.length, '0');
    return y + sep + end;
  });
}
// The open offering's dates, written the other way round ('dmy' or 'mdy'): what the due dates say too, since
// "10/9" would mean another day. One whose words say more than its dates do (a year, say) stays as it is.
export function setDateOrder(d, order) {
  const off = offeringOf(d), s = off.s, was = { options: { ...s.options } }, now = { options: { dates: order } };
  for (const [o, xs] of [[s.offering, s.sections], ...(off.variants || []).map((v) => [v.own.$details || s.offering, Object.entries(v.own).filter(([k]) => k !== '$details').map(([, x]) => x)])]) {
    const y = o.startYear, full = o.fullYear !== false;
    for (const x of xs) if (x.kind === 'assignments') for (const it of x.groups.flatMap((g) => g.items)) {
      if (!it.dates?.length) continue;
      useDates(was); const r = readDue(it.due, y, full); if (r.dates.join() !== it.dates.join()) continue;
      useDates(now); const t = it.dates.map(monthDay).join(' / ') + (r.rest ? (r.rest.startsWith('(') ? ' ' : ', ') + r.rest : '');
      if (readDue(t, y, full).dates.join() === it.dates.join()) it.due = t;
    }
  }
  s.options.dates = order; useDates(s);
}
// An assignment's dates through fn, and what its Due says with them.
export function redate(it, fn, startYear, fullYear) {
  if (!it.dates?.length) return;
  const was = readDue(it.due, startYear, fullYear), wasAll = was.dates.join() === it.dates.join();
  it.dates = it.dates.map(fn);
  if (wasAll) it.due = it.dates.map(monthDay).join(' / ') + (was.rest ? (was.rest.startsWith('(') ? ' ' : ', ') + was.rest : '');
}
// ---- the same course in another term
const SEASON = /\b(fall|autumn|winter|spring|summer)\b/i, seasonsOf = (t) => String(t || '').match(new RegExp(SEASON, 'gi')) || [];
const datedTerms = (s) => (s.sections.find((x) => x.kind === 'schedule' && x.terms.some((t) => t.weeks.some((w) => w.date)))?.terms || []).map((t, i) => ({ i, name: t.name, ...termOfRows(t.weeks) })).filter((t) => t.first);
// What the dialog asks about: the terms with classes, [{ i, name, first, days, guess }]. guess: the
// first class, a year on for the same season; '' for another one, which only a person knows.
export function termsToMove(s, term) {
  const a = seasonsOf(s.offering.term).join().toLowerCase(), b = seasonsOf(term).join().toLowerCase(), y = +(/\d{4}/.exec(term)?.[0] || 0), y0 = +(/\d{4}/.exec(s.offering.term)?.[0] || s.offering.startYear);
  return datedTerms(s).map((t) => ({ ...t, guess: a === b && y > y0 ? shiftIso(t.first, 364 * (y - y0)) : '' }));
}
// s, moved to `term`, its classes starting and meeting as in terms: [{ i, first, days }]. Due dates go
// with their classes. -> where each class was (weeks.js, datesIn), for a version's own assignments.
export function retime(s, term, terms) {
  const oldYear = s.offering.startYear, oldFull = s.offering.fullYear !== false, from = s.offering.term, marks = [];
  let main = null;
  for (const x of s.sections) if (x.kind === 'schedule') {
    const old = x.terms.flatMap((t) => datesIn(t.weeks));
    for (const [i, t] of x.terms.entries()) { const m = terms.find((y) => y.i === i) || terms[0]; if (m && t.weeks.some((w) => w.date)) moveTerm(t.weeks, m.first, m.days); }
    marks.push(...stillIn(old, x.terms));
    const a = seasonsOf(from), b = seasonsOf(term);
    if (x.terms.length === 1 && b.length === 1 && a.join().toLowerCase() !== b[0].toLowerCase()) x.terms[0].name = x.terms[0].name.replace(SEASON, b[0]);
    main ??= x;
  }
  redues(s.sections, marks, oldYear, oldFull);
  const ds = (main?.terms || []).flatMap((t) => t.weeks.flatMap((w) => [w.date, w.also])).filter(Boolean).sort(), y = +(ds[0]?.slice(0, 4) || /\d{4}/.exec(term)?.[0] || oldYear);
  s.offering.term = term; s.offering.startYear = y;
  s.offering.fullYear = ds.length ? ds.at(-1).slice(0, 4) > String(y) || (oldFull && +ds[0].slice(5, 7) > 7) : oldFull;
  s.dated = todayIso();
  return marks;
}
const redues = (sections, marks, y, full) => { if (marks.length) for (const x of sections) if (x.kind === 'assignments') for (const g of x.groups) for (const it of g.items) redate(it, (d) => moveDate(d, marks), y, full); };

export function shiftSyllabus(s, days) {
  const years = Math.round(days / 365);
  s.offering.term = nextTerm(s.offering.term, years);
  s.offering.startYear = (s.offering.startYear || new Date().getFullYear()) + years;
  for (const x of s.sections) {
    if (x.kind === 'schedule') for (const t of x.terms) for (const w of t.weeks) { w.date = shiftIso(w.date, days); if (w.also) w.also = shiftIso(w.also, days); }
    if (x.kind === 'assignments') for (const g of x.groups) for (const it of g.items) {
      redate(it, (dd) => shiftIso(dd, days), s.offering.startYear - years, s.offering.fullYear !== false);
    }
  }
  s.dated = todayIso();
  return s;
}
// A copy's website: the same settings, but not published yet, and never in the folder of the one it's a
// copy of; what was said to that class, and its PDF, stay behind.
// (nor has any of it been copied into its eClass)
function freshSite(off) { if (off.eclass) off.eclass = { mode: off.eclass.mode, as: off.eclass.as, copied: {} }; const o = off.site; if (!o) return; o.note = o.noteDate = ''; delete o.pdf; o.auto = false; if (o.gh) { o.gh.published = null; o.gh.folder = ''; } }
// Named `term` if given; terms: when its classes are, from termsToMove (none: a year on). What came over
// is listed in "What's left" (left.js), by options.from, and options.newTerm when it's another season.
export function newOffering(d, term, terms = null) {
  const last = offeringOf(d); useDates(last.s);
  const s = clone(last.s), variants = clone(last.variants);
  const was = datedTerms(last.s), marks = terms?.length ? retime(s, term, terms) : null;
  if (!marks) { shiftSyllabus(s, 364); if (term) s.offering.term = term; }
  s.options = { ...s.options, from: termOf(last) }; delete s.options.newTerm;
  if (marks && terms.some((t) => !sameSeason(was.find((y) => y.i === t.i).first, t.first))) s.options.newTerm = true; delete s.options.fine; freshSite(s.offering);
  for (const v of variants) {
    v.id = rid('v');
    if (v.own.$details) { freshSite(v.own.$details); v.own.$details.term = s.offering.term; v.own.$details.startYear = s.offering.startYear; if (marks) v.own.$details.fullYear = s.offering.fullYear; }
    if (marks) {
      const own = Object.entries(v.own).filter(([k]) => k !== '$details').map(([, x]) => x), sch = own.filter((x) => x.kind === 'schedule');
      // (its own schedule keeps its own days, as many weeks on)
      const mine = sch.length ? retime({ offering: clone(last.s.offering), sections: sch }, term, datedTerms({ sections: sch }).map((t) => { const m = terms.find((y) => y.i === t.i) || terms[0], o = was.find((y) => y.i === m.i); return { ...t, first: shiftIso(t.first, 7 * Math.round((Date.parse(m.first) - Date.parse(o.first)) / DAY / 7)) }; })) : marks;
      redues(own, mine, last.s.offering.startYear, last.s.offering.fullYear !== false);
    } else for (const [k, x] of Object.entries(v.own)) if (k !== '$details') shiftSyllabus({ offering: { ...s.offering, term: termOf(last), startYear: s.offering.startYear - 1 }, sections: [x] }, 364);
  }
  delete s.importNotes;
  const off = { id: rid('o'), s, variants, snapshots: [] };
  d.offerings.push(off); d.at = { o: off.id, v: variants[0]?.id || null };
  return off;
}

// An imported syllabus (model.js) as another offering of this course.
export function addOffering(d, s) {
  const nd = docFrom(s), off = nd.offerings[0];
  d.offerings.push(off); d.at = { o: off.id, v: null };
  return off;
}
export function sortOfferings(d) {
  d.offerings.sort((a, b) => (a.s.offering?.startYear || 0) - (b.s.offering?.startYear || 0) || termOf(a).localeCompare(termOf(b)));
}

// ---- snapshots --------------------------------------------------------------------------------
export function takeSnapshot(d, name) {
  const off = offeringOf(d), v = variantOf(off, d.at.v);
  const snap = { id: rid('s'), name, date: todayIso(), variant: v?.name || '', s: clone(view(d)) };
  delete snap.s.importNotes; delete snap.s.pool; delete snap.s.offering?.eclass;
  off.snapshots.push(snap);
  return snap;
}
