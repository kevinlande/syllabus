// The policy library: what's in it, and which of it a syllabus has. (The form and the panel: policies.js.)
//
// An entry: { id, t (its name), sub, kinds: [{ k, label, text, title? }] }. York's also have
//   url     York's page about it         every   for every course (Senate's guidelines, the LA&PS template)
//   words   how long York's own wording is, about
//   has     how to tell that a syllabus mentions it already (its link, or what it's called)
//   old     a link to a policy York has replaced, and oldSay, what to say about it
// The short texts are Syllabus's, in plain words, not York's: York's own wording is pasted in from its
// page by whoever wants it, and kept in their library.
//
// The person's library (kept in Drive, or this browser: storage.js):
//   uni: "Your university" (university.js)
//   { v: 1, saved: [{ id, title, text, from, at }], york: { id: text }, checked: 'YYYY-MM-DD' }
//
// A policy taken from the library keeps where it came from: { title, text, lib: id, say: k, full }.
// The one line of links to York's pages: { title, text, lib: 'line', ids: [entry ids] }.
// [[…]] in a policy's text is something to fill in.

import { parseIso, monthDay, todayIso } from './model.js?v=2026-12-22.09';

const P = 'https://www.yorku.ca/secretariat/policies/policies/', HUB = 'https://www.yorku.ca/laps/teaching-hub/course-policies/';
const CONDUCT = P + 'academic-conduct-policy-and-procedures/', MISSED = P + 'academic-consideration-for-missed-course-work-policy-on/';
const RELIG = P + 'academic-accommodation-for-students-religious-observances-policy-guidelines-and-procedures/';
const CLASS = P + 'disruptive-andor-harassing-behaviour-in-academic-situations-senate-policy/', SAS = 'https://students.yorku.ca/accessibility';
export const CHECKED = '2026-12-21';   // when the entries below were last read against York's pages

const one = (text) => [{ k: '', label: '', text }];
export const YORK = [
  { id: 'conduct', t: 'Academic conduct', every: true, url: CONDUCT, words: 70, sub: 'In force since Sept 2024', has: [/academic-conduct-policy/i, /academic-honesty/i, /academic (conduct policy|dishonesty|integrity)/i],
    old: /https?:\/\/(?:www\.yorku\.ca\/secretariat\/policies|secretariat-policies\.info\.yorku\.ca)\/policies\/academic-honesty-senate-policy-on\/?/gi,
    oldSay: 'York replaced its Academic Honesty policy with the Academic Conduct Policy in September 2024, and this link no longer works.',
    kinds: one(`The work you hand in must be your own, with its sources cited. York’s [Academic Conduct Policy](${CONDUCT}) says what counts as a breach, and what follows.`) },
  { id: 'ai', t: 'Generative AI', every: true, url: HUB, words: 130, sub: 'Not allowed, for some work, or allowed', has: [/\bGen(erative )?AI\b/i, /\bAI\b/, /artificial intelligence|chatgpt/i],
    kinds: [{ k: 'no', label: 'Not allowed', text: `Don’t use generative AI, such as ChatGPT or Copilot, for any work in this course. Using it is a breach of York’s [Academic Conduct Policy](${CONDUCT}).` },
      { k: 'some', label: 'For some work', text: `You may use generative AI only for [[which assignments, and how]]. Say where you used it. Any other use is a breach of York’s [Academic Conduct Policy](${CONDUCT}).` },
      { k: 'yes', label: 'Allowed', text: 'You may use generative AI in this course if you say where and how you did. You answer for everything you hand in, including any mistakes or made-up sources.' }] },
  { id: 'missed', t: 'Missed course work', every: true, url: MISSED, words: 180, sub: 'In force since Sept 2025', has: [/academic-consideration-for-missed/i, /self-(declared|reported) absence/i],
    kinds: [{ k: 'usual', label: 'The usual rules', text: `If illness, a death in the family or something else beyond your control keeps you from work worth 20% or less, you can [report an absence](https://lthelp.yorku.ca/accessing-eclass/absence-reporting-students) of up to 7 days, twice in a 12-week term. Write to me within 2 business days of its end. ([Policy](${MISSED}))` },
      { k: 'flex', label: 'My course has its own flexibility', text: `This course has flexibility built in, which takes the place of further extensions for self-reported absences. (Section 5.1h of York’s [policy on missed course work](${MISSED}))` }] },
  { id: 'access', t: 'Accessibility', every: true, url: SAS, words: 100, sub: 'Student Accessibility Services', has: [/students\.yorku\.ca\/accessibility|accessibility\.students/i, /accessibility services|students with disabilities/i],
    kinds: one(`If anything about the course is a barrier for you, tell me early. If you have a disability, [Student Accessibility Services](${SAS}) can arrange accommodations; tests need about three weeks’ notice.`) },
  { id: 'relig', t: 'Religious observance', every: true, url: RELIG, words: 110, sub: 'Two weeks’ notice', has: [/religious/i],
    kinds: one(`If a date here falls on a day of religious significance for you, tell me at least two weeks before it. ([Policy](${RELIG}))`) },
  { id: 'class', t: 'Conduct in class', every: true, url: CLASS, words: 110, sub: 'Courtesy and disruption', has: [/disruptive/i],
    kinds: one(`Disagree with ideas, and be courteous to people. York has a [policy on disruptive behaviour](${CLASS}).`) },
  { id: 'turnitin', t: 'Turnitin', url: HUB, words: 100, sub: 'Students may opt out', has: [/turnitin/i], kinds: one('Written work goes through Turnitin on eClass, which compares it with other texts and keeps a copy. You can opt out: tell me early.') },
  { id: 'ip', t: 'Sharing course materials', url: HUB, words: 140, sub: 'Copyright and reposting', has: [/intellectual property|course materials/i], kinds: one('The materials for this course are for the people in it. Please don’t post, sell or pass them on.') },
  { id: 'rec', t: 'Recording classes', url: HUB, words: 130, sub: 'Online or in person', has: [/record(ed|ing)/i], kinds: one('Some classes may be recorded, for students in this course only. Please don’t share the recordings.') },
  { id: 'exam', t: 'ID at tests and exams', url: HUB, words: 60, sub: 'YU-card', has: [/YU-?card/i], kinds: one('Bring your YU-card to tests and exams; the one on your phone is fine.') },
];
// (york: false, for the ones York has its own of)
export const START = [
  { id: 's-access', t: 'Accommodations', york: false, sub: 'Disability and other barriers', kinds: one('If anything about the course is a barrier for you, tell me early. If you have a disability, [[the accessibility office]] can arrange accommodations. Contact them as soon as you can, since tests need [[two weeks’]] notice.') },
  { id: 's-integ', t: 'Academic integrity', york: false, sub: 'Your own work, with sources', kinds: one('The work you hand in must be your own, with its sources cited. [[The academic integrity policy, with a link]] says what counts as a breach, and what follows. If you’re not sure whether something is allowed, ask me first.') },
  { id: 's-ai', t: 'Generative AI', york: false, sub: 'Not allowed, for some work, or allowed',
    kinds: [{ k: 'no', label: 'Not allowed', text: 'Don’t use generative AI, such as ChatGPT or Copilot, for any work in this course. Using it counts as a breach of academic integrity.' },
      { k: 'some', label: 'For some work', text: 'You may use generative AI only for [[which assignments, and how]]. Say where you used it. Any other use counts as a breach of academic integrity.' },
      { k: 'yes', label: 'Allowed', text: 'You may use generative AI in this course if you say where and how you did. You answer for everything you hand in, including any mistakes or made-up sources.' }] },
  { id: 's-missed', t: 'Missed work', york: false, sub: 'Illness and emergencies', kinds: one('If illness or an emergency keeps you from handing something in or writing a test, write to me within [[three]] days, and we’ll agree on what to do.') },
  { id: 's-late', t: 'Late work', sub: 'So much a day', kinds: one('Late work loses [[half a letter grade]] for each day it’s late, unless we’ve agreed on another date beforehand.') },
  { id: 's-grace', t: 'Grace days', sub: 'A number to spend on anything', kinds: one('You have [[5]] grace days to use across the course, no reasons needed. After that, work loses [[half a letter grade]] a day.') },
  { id: 's-attend', t: 'Attendance', sub: 'Expected, not graded', kinds: one('Come to every class you can. If you have to miss one, ask a classmate for notes, then ask me what isn’t clear.') },
  { id: 's-email', t: 'Email', sub: 'When to expect an answer', kinds: one('Write to me with the course code in the subject line. I answer within [[two]] working days, not on weekends.') },
];
export const LINE = 'line';
export const isLine = (it) => it?.lib === LINE;
export const yorkOf = (id) => YORK.find((e) => e.id === id);
export const libOf = (id) => yorkOf(id) || START.find((e) => e.id === id);
// Its own checks are for York's syllabi only; its policies are also offered while there's no university yet.
export const atYork = (s) => /(?<!\bnew )\byork\b/i.test(s.course?.institution || '');
export const offerYork = (s) => atYork(s) || !s.course?.institution?.trim() || /^an example$/i.test(s.course.institution);

export const lineText = (ids) => YORK.filter((e) => ids.includes(e.id)).map((e) => `[${e.t}](${e.url})`).join(' · ');
export const lineItem = (ids) => ({ title: 'York policies', text: lineText(ids), lib: LINE, ids: YORK.filter((e) => ids.includes(e.id)).map((e) => e.id) });
// An entry's text: one of its kinds, or York's own wording ('' until it's been pasted in).
export const textOf = (e, say, full, lib) => (full ? lib?.york?.[e.id] || '' : (e.kinds.find((x) => x.k === say) || e.kinds[0]).text);
export function itemOf(e, say, full, lib) {
  const k = e.kinds.find((x) => x.k === say) || e.kinds[0], it = { title: k.title || e.t, text: textOf(e, say, full, lib) };
  return libOf(e.id) ? { ...it, lib: e.id, ...(k.k ? { say: k.k } : {}), ...(full ? { full: true } : {}) } : it;
}

// ---- what a syllabus has ----------------------------------------------------------------------
const str = (v) => String(v ?? '');
export const blanksIn = (t) => [...str(t).matchAll(/\[\[(.+?)\]\]/g)].map((m) => m[1]);
const pols = (s) => s.sections.filter((x) => x.kind === 'policies' && !x.hidden);
// Where a York policy is dealt with: { x (section), i (its item) }, by the policy itself, the line of
// links, or your own words; or { x } in another part of the syllabus; or null.
export function coveredBy(s, e, first) {
  const xs = pols(s).sort((a, b) => (b === first) - (a === first));
  const find = (f) => { for (const x of xs) { const i = x.items.findIndex(f); if (i >= 0) return { x, i, it: x.items[i] }; } return null; };
  return find((it) => it.lib === e.id && str(it.text).trim()) || find((it) => isLine(it) && it.ids?.includes(e.id))
    || find((it) => !libOf(it.lib) && !isLine(it) && e.has.some((r) => r.test(`${str(it.title)}\n${str(it.text)}`)))
    || s.sections.filter((x) => !x.hidden && (x.kind === 'text' || x.kind === 'details')).map((x) => ({ x, text: x.kind === 'text' ? str(x.text) : (x.blocks || []).map((b) => str(b.text)).join('\n') }))
      .filter((y) => e.has.some((r) => r.test(y.text))).map(({ x }) => ({ x }))[0] || null;
}
export const missingYork = (s) => YORK.filter((e) => e.every && !coveredBy(s, e));
// A policy that links to one York has replaced.
export const outOfDate = (it) => YORK.find((e) => e.old && new RegExp(e.old.source, 'i').test(str(it.text))) || null;
export const fixLink = (it, e) => { it.text = it.text.replace(e.old, e.url); };
// Whether a policy from the library still says what the library does.
export const asLibrary = (it, lib) => { const e = libOf(it.lib); return !!e && it.text === textOf(e, it.say, it.full, lib); };

export const sayDate = (d) => `${monthDay(d)}, ${parseIso(d).getFullYear()}`;
export const checkedOn = (lib) => (lib?.checked > CHECKED ? lib.checked : CHECKED);
export const checkIsOld = (lib, today = todayIso()) => (Date.parse(today) - Date.parse(checkedOn(lib))) / 864e5 > 365;

// ---- your own ----------------------------------------------------------------------------------
const TOPICS = [[/\blate\b|missed work/i, 'Late work'], [/accommod/i, 'Accommodations'], [/integrity|honesty|academic conduct/i, 'Academic integrity'], [/class format/i, 'Class format'], [/attendance/i, 'Attendance'], [/screen|laptop|phone/i, 'Screens in class'], [/\bAI\b/, 'Generative AI']];
export const topicOf = (title) => TOPICS.find(([r]) => r.test(title))?.[1] || str(title).replace(/\s+policy$/i, '').trim() || 'Untitled';
const same = (t) => str(t).replace(/\s+/g, ' ').trim();
// The policies in a course file, newest year first: [{ title, text, from, at }]. Ones that are just the
// library's, or empty, are left out.
export function policiesIn(d, lib) {
  if (!d) return [];
  const code = d.course?.code || d.course?.title || 'Untitled', out = [];
  const offs = d.v === 2 ? d.offerings.map((o) => ({ s: o.s, own: (o.variants || []).flatMap((v) => Object.values(v.own || {})) })) : [{ s: d, own: [] }];
  for (const { s, own } of offs.slice().sort((a, b) => (b.s.offering?.startYear || 0) - (a.s.offering?.startYear || 0)))
    for (const x of [...(s.sections || []), ...own]) if (x?.kind === 'policies') for (const it of x.items || [])
      if (same(it.text) && !isLine(it) && !(it.lib && asLibrary(it, lib)) && !(it.lib && it.full)) out.push({ title: str(it.title).trim(), text: it.text, from: `${code}, ${str(s.offering?.term).replace(/^Full Year /i, '') || 'no term'}`, at: s.offering?.startYear || 0 });
  return out;
}
// Your policies as library entries: the ones you saved, then the ones found in your syllabi (found:
// policiesIn of each course), one entry a topic with each wording of it, no wording twice.
export function yourEntries(lib, found) {
  const by = new Map(), put = (p, saved) => {
    const t = topicOf(p.title), e = by.get(t.toLowerCase()) || { id: 'm:' + t.toLowerCase(), t, kinds: [], mine: true };
    by.set(t.toLowerCase(), e);
    const had = e.kinds.find((k) => same(k.text) === same(p.text)); if (had) return;
    e.kinds.push({ k: saved ? p.id : `${e.kinds.length}`, label: saved ? `Saved${p.from ? `, from ${p.from}` : ''}` : p.from, text: p.text, title: p.title || t, ...(saved ? { saved: p.id } : {}) });
  };
  for (const p of lib?.saved || []) put(p, true);
  for (const p of found.slice().sort((a, b) => b.at - a.at)) put(p, false);
  return [...by.values()].map((e) => ({ ...e, sub: e.kinds.length === 1 ? (e.kinds[0].saved ? e.kinds[0].label : `From ${e.kinds[0].label}`) : `${e.kinds.length} wordings` }));
}

// ---- the person's library ------------------------------------------------------------------------
export const emptyLib = () => ({ v: 1, saved: [], york: {}, checked: '' });
export const fixLib = (l) => ({ ...emptyLib(), ...(l && typeof l === 'object' ? l : {}), saved: Array.isArray(l?.saved) ? l.saved : [], york: l?.york && typeof l.york === 'object' ? l.york : {} });
export const isSaved = (lib, it) => (lib?.saved || []).some((p) => same(p.text) === same(it.text) && topicOf(p.title) === topicOf(it.title));
export function saveTo(lib, { id, title, text, from }) { if (!isSaved(lib, { title, text })) lib.saved.unshift({ id, title: str(title).trim() || 'Untitled', text, from, at: todayIso() }); return lib; }
// What was kept in this browser, added to the one in Drive (when you first sign in).
export function mergeLib(lib, other) {
  for (const p of (other?.saved || []).slice().reverse()) if (!lib.saved.some((q) => q.id === p.id) && !isSaved(lib, p)) lib.saved.unshift(p);
  lib.york = { ...(other?.york || {}), ...lib.york };
  if (!lib.uni && other?.uni) lib.uni = other.uni;
  if ((other?.checked || '') > lib.checked) lib.checked = other.checked;
  return lib;
}
