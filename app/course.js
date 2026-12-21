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

import { takeImages } from './images.js?v=2026-12-21.02';
import { normalize, monthDay, readDue, looksDated, splitDetails } from './model.js?v=2026-12-21.02';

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
export function shiftSyllabus(s, days) {
  const years = Math.round(days / 365);
  s.offering.term = nextTerm(s.offering.term, years);
  s.offering.startYear = (s.offering.startYear || new Date().getFullYear()) + years;
  for (const x of s.sections) {
    if (x.kind === 'schedule') for (const t of x.terms) for (const w of t.weeks) { w.date = shiftIso(w.date, days); if (w.also) w.also = shiftIso(w.also, days); }
    if (x.kind === 'assignments') for (const g of x.groups) for (const it of g.items) {
      if (!it.dates?.length) continue;
      const was = readDue(it.due, s.offering.startYear - years, s.offering.fullYear !== false), wasAll = was.dates.join() === it.dates.join();
      it.dates = it.dates.map((dd) => shiftIso(dd, days));
      if (wasAll) it.due = it.dates.map(monthDay).join(' / ') + (was.rest ? (was.rest.startsWith('(') ? ' ' : ', ') + was.rest : '');
    }
  }
  s.dated = new Date().toISOString().slice(0, 10);
  return s;
}
// What to look at in a new offering.
export function checksFor(s, from) {
  const out = [];
  const sch = s.sections.find((x) => x.kind === 'schedule');
  if (from) out.push(`Dates moved 52 weeks on from ${from}, so each meeting keeps its weekday. Check the first meeting and the reading weeks against this year’s calendar; “Set dates weekly” in the schedule re-dates a term from its first meeting.`);
  if (sch) {
    const talks = sch.terms.flatMap((t) => t.weeks).filter((w) => w.kind === 'talk' || w.kind === 'prep');
    if (talks.length && from) out.push(`${talks.length} talk or preparation weeks still name last year’s speakers.`);
    const tba = sch.terms.flatMap((t) => t.weeks).filter((w) => w.tba).length;
    if (tba) out.push(`${tba} week${tba === 1 ? '' : 's'} marked “Reading TBA”.`);
    const undated = sch.terms.flatMap((t) => t.weeks).filter((w) => !w.date).length;
    if (undated) out.push(`${undated} week${undated === 1 ? ' has' : 's have'} no date.`);
  }
  const a = s.sections.find((x) => x.kind === 'assignments');
  if (a) {
    const tot = a.groups.reduce((t, g) => t + (typeof g.weight === 'number' ? g.weight : g.items.reduce((u, it) => u + (typeof it.weight === 'number' ? it.weight : 0), 0)), 0);
    if (tot !== 100) out.push(`Assignment weights add up to ${tot}%, not 100%.`);
    const odd = a.groups.flatMap((g) => g.items).filter((it) => !it.dates?.length && looksDated(it.due));
    if (odd.length) out.push(`Due dates not read as dates: ${odd.map((it) => `“${it.name}”`).join(', ')}.`);
    if (from) out.push('Due dates moved with the schedule: check them against this year’s deadlines.');
  }
  if (from) out.push('Course website, office hours and room: still last year’s.');
  return out;
}
export function newOffering(d) {
  const last = offeringOf(d);
  const s = clone(last.s), variants = clone(last.variants);
  shiftSyllabus({ ...s, sections: s.sections }, 364);
  for (const v of variants) {
    v.id = rid('v');
    if (v.own.$details) { v.own.$details.term = s.offering.term; v.own.$details.startYear = s.offering.startYear; }
    for (const [k, x] of Object.entries(v.own)) if (k !== '$details') shiftSyllabus({ offering: { ...s.offering, term: termOf(last), startYear: s.offering.startYear - 1 }, sections: [x] }, 364);
  }
  delete s.importNotes;
  const off = { id: rid('o'), s, variants, snapshots: [] };
  d.offerings.push(off); d.at = { o: off.id, v: variants[0]?.id || null };
  return { off, checks: checksFor(view(d), termOf(last)) };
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
  const snap = { id: rid('s'), name, date: new Date().toISOString().slice(0, 10), variant: v?.name || '', s: clone(view(d)) };
  delete snap.s.importNotes; delete snap.s.pool;
  off.snapshots.push(snap);
  return snap;
}
