// Syllabus on a phone (main.js says when: a narrow or very low window): three tabs in place of the
// editor and the pages side by side.
//   Week         this week's class, or the next one: its readings, what's due, what's coming up
//   Syllabus     the whole text at a size to read ("Reading"), or the printed pages ("Pages")
//   What's left  left.js's list; what needs a computer says so
// Anything is changed one thing at a time, in a sheet that comes up from the bottom. Setting up
// (term dates, sections, the sandbox, an assignment's instructions) is left to the computer.
// env, from main.js: { S, D, changed, undo, canUndo, listed, fine, open… } (see phoneEnv there).
import { SAYS_LINDEN } from './google.js?v=2026-12-23.07';
import { esc, md, mdBlanks, plain, weekday, monthDay, dateLabel, dueLabel, readDue, looksDated, readingText, parseIso, egDates } from './model.js?v=2026-12-23.07';
import { insertWeek } from './weeks.js?v=2026-12-23.07';
import { wordOf, plural, numsOf, titleOf, rowName, ownCols, cellOf, hasCol, duesUnder, dueWhen, placed } from './shape.js?v=2026-12-23.07';
import { readWeight, inPoints, weightText, groupText } from './instructions.js?v=2026-12-23.07';
import { peopleOf, meetsOf, roleOf, kindOf, manyWho } from './people.js?v=2026-12-23.07';
import { meetingOn } from './ics.js?v=2026-12-23.07';
import { missingYork, lineItem, outOfDate, fixLink } from './policylib.js?v=2026-12-23.07';
import { parseReading, readingLine } from './readings.js?v=2026-12-23.07';
import { lindenLink } from './editor.js?v=2026-12-23.07';
import { blocks } from './export.js?v=2026-12-23.07';

const $ = (s, r = document) => r.querySelector(s);
const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  week: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'), doc: svg('<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>'),
  left: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>'), share: svg('<path d="M12 15V4M8 7.5L12 3.5l4 4M6 12H5v8h14v-8h-1"/>'),
  undo: svg('<path d="M9 14L4 9l5-5M4 9h10a6 6 0 010 12h-3"/>'), prev: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'),
  out: svg('<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>'), pen: svg('<path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
};

// ---- which week ----------------------------------------------------------------------------------
const localIso = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const daysTo = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);
export const weekRows = (s) => { const x = s.sections.find((y) => y.kind === 'schedule' && !y.hidden); return x ? x.terms.flatMap((t, ti) => t.weeks.map((w, wi) => ({ w, t, ti, wi }))) : []; };
// The class today or the next one; after the last, the last. -1: no dates.
export function rowNow(rows, today) {
  let next = -1, last = -1;
  rows.forEach(({ w }, i) => { if (!w.date) return; if ((w.also || w.date) >= today) { if (next < 0 || w.date < rows[next].w.date) next = i; } else if (last < 0 || w.date >= rows[last].w.date) last = i; });
  return next >= 0 ? next : last;
}
export const whenText = (today, date) => { const n = daysTo(today, date); return n < 0 ? 'Past' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 14 ? `In ${n} days` : `In ${Math.round(n / 7)} weeks`; };
// Around the term (from a month before to two weeks after), the week is what opens first.
export function inTerm(rows, today) { const ds = rows.map((r) => r.w.date).filter(Boolean).sort(); return !!ds.length && daysTo(today, ds[0]) <= 31 && daysTo(ds.at(-1), today) <= 14; }
export const topicOf = (w) => plain(titleOf(w) || (w.kind === 'off' ? 'No class' : '')) || 'No topic yet';

// ---- formatted text in a field: links show as their words --------------------------------------
// md()'s HTML, or what a browser makes of typing in it, back to how the text is kept.
export function srcOf(node) {
  let out = '';
  for (const c of node.childNodes) {
    if (c.nodeType === 3) { out += c.data.replace(/\u00a0/g, ' ').replace(/\*/g, '\\*'); continue; }
    if (c.nodeType !== 1) continue;
    const g = c.tagName.toUpperCase(), t = srcOf(c);
    if (g === 'BR') out += '\n';
    else if (g === 'DIV' || g === 'P') out += (out && !out.endsWith('\n') ? '\n' : '') + (t === '\n' ? '' : t) + (c.nextSibling ? '\n' : '');
    else if (!t.trim()) out += t;
    else if (g === 'A') out += `[${t}](${c.getAttribute('href')})`;
    else if (g === 'B' || g === 'STRONG') out += `**${t}**`;
    else if (g === 'I' || g === 'EM') out += `*${t}*`;
    else out += t;
  }
  return out;
}

// ---- the sheet: one thing at a time --------------------------------------------------------------
let env = null, host = null, tab = '', how = 'read', at = null, drawn = '', shownFor = '', up = null, origin = '';   // origin: what had the keyboard before a sheet that led to another
const todayIs = () => env.today || localIso();
const bars = () => ['#phTop', '.ws', '#phTabs'].map((x) => $(x));
const F = ([k, label, v, type]) => (type === 'rich' ? `<div class="pfl" id="pl-${k}">${label}</div><div class="prt2" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="pl-${k}" data-k="${k}">${md(v || '').replace(/\n/g, '<br>')}</div>`
  : `<label class="pf">${label}${type === 'area' ? `<textarea data-k="${k}" rows="4">${esc(v)}</textarea>` : `<input data-k="${k}" value="${esc(v)}" ${type ? `type="${type}"` : ''} ${type === 'email' || type === 'url' ? 'autocapitalize="off"' : ''} autocomplete="off">`}</label>`);
const value = (e) => (e.hasAttribute('contenteditable') ? srcOf(e).replace(/\n{3,}/g, '\n\n') : e.value).trim();
// o: { fields, save(values) -> the message, html, act: { name: run } }
function sheet(title, o) {
  closeSheet(true);
  const back = document.activeElement?.dataset?.f || origin, e = document.createElement('div'); e.className = 'shade'; e.id = 'phSheet';
  e.innerHTML = `<div class="up" role="dialog" aria-modal="true" aria-labelledby="phH"><div class="uph"><h2 id="phH" tabindex="-1">${esc(title)}</h2><button type="button" class="pb ${o.save ? 'pri' : ''}" data-x="done">${o.save ? 'Done' : 'Close'}</button></div><div class="upb">${(o.fields || []).map(F).join('')}${o.html || ''}</div></div>`;
  document.body.append(e); for (const b of bars()) b.inert = true;
  const read = () => Object.fromEntries([...e.querySelectorAll('[data-k]')].map((f) => [f.dataset.k, value(f)]));
  let was = JSON.stringify(read());
  // What was typed, kept: only if it's different, so an untouched field is never rewritten.
  const commit = () => { if (!o.save) return; const v = read(), now = JSON.stringify(v); if (now === was) return; const old = JSON.parse(was); was = now; o.save(v, (k) => v[k] !== old[k]); };
  up = { e, back, commit };
  e.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-x]'); if (ev.target !== e && !b) { if (ev.target.closest('.prt2 a')) ev.preventDefault(); return; }
    const x = ev.target === e ? 'done' : b.dataset.x;
    if (x === 'done') { closeSheet(); commit(); refocus(back); return; }
    if (o.act?.[x]) { closeSheet(); commit(); origin = back; o.act[x](b); origin = ''; refocus(back); }
  });
  e.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); $('[data-x="done"]', e).click(); }
    if (ev.key === 'Enter' && ev.target.matches('input') && o.save) { ev.preventDefault(); $('[data-x="done"]', e).click(); }
    if (ev.key === 'Tab') { const l = [...e.querySelectorAll('button, input, textarea, a[href], [contenteditable]')].filter((x) => x.offsetParent && !x.closest('.prt2 a')), i = l.indexOf(document.activeElement); if (ev.shiftKey ? i <= 0 : i === l.length - 1) { ev.preventDefault(); l.at(ev.shiftKey ? -1 : 0).focus(); } }
  });
  e.addEventListener('paste', (ev) => { if (!ev.target.closest('.prt2')) return; ev.preventDefault(); document.execCommand('insertText', false, ev.clipboardData.getData('text/plain')); });
  fit(); $('#phH').focus({ preventScroll: true });
}
function closeSheet(quiet) { if (!up) return; if (quiet) up.commit(); up.e.remove(); up = null; for (const b of bars()) b.inert = false; }
const refocus = (f) => { if (up || !f) return; const e = $(`[data-f="${CSS.escape(f)}"]`); e?.focus({ preventScroll: true }); };
// Above the keyboard, which covers the page on an iPhone rather than shrinking it.
function fit() { const v = window.visualViewport; if (!up || !v || v.scale > 1.05) return; Object.assign(up.e.style, { top: v.offsetTop + 'px', height: v.height + 'px', bottom: 'auto' }); }
if (typeof window !== 'undefined') {
  window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
  // Leaving the app may be the last we hear of it: what's typed is kept (main.js then saves it).
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') up?.commit(); });
}
const say = (msg, fresh) => env.changed({ soft: true, toast: msg, undo: true, ...(fresh || {}) });
const sec = (id) => env.S.sections.find((x) => x.id === id), one = (kind) => env.S.sections.find((x) => x.kind === kind && !x.hidden);
const year = () => [env.S.offering.startYear, env.S.offering.fullYear !== false];
const btn = (x, label, cls = '') => `<button type="button" class="pb wide ${cls}" data-x="${x}">${label}</button>`;

const EDIT = {
  week(ti, wi) {
    const x = one('schedule'), w = x.terms[ti].weeks[wi], guest = w.kind === 'talk' || w.kind === 'prep', off = w.kind === 'off';
    sheet(w.date ? `${weekday(w.date)} ${dateLabel(w.date, w.also)}` : x.noDates ? rowName(env.S, x, ti, wi) : wordOf(x), {
      fields: [...(w.date || x.noDates ? [] : [['date', 'Date', '', 'date']]), ...(guest ? [['speaker', 'Speaker', w.speaker || ''], ...(w.kind === 'talk' ? [['talk', 'Title of the talk', w.talk || '']] : [])] : [['topic', off ? 'Why there’s no class' : 'Topic', w.topic || '', 'rich']]), ['note', 'Note under it, on the syllabus', w.note || '', 'rich'], ...(off ? [] : ownCols(env.S, x).map((c) => ['x-' + c.id, esc(c.name), cellOf(w, c.id), 'rich']))],
      save: (v, did) => { for (const k of Object.keys(v)) if (did(k)) { if (k.startsWith('x-')) (w.x ??= {})[k.slice(2)] = v[k]; else w[k] = v[k]; } say('Week changed.'); },
      html: off ? btn('on', 'There is class after all') : w.date ? btn('off', 'Cancel this class…', 'bad') : '',
      act: { on: () => { delete w.kind; w.topic = ''; w.readings ||= []; say('It’s a class again.'); }, off: () => cancel(x, ti, wi) },
    });
  },
  reading(ti, wi, i) {
    const w = one('schedule').terms[ti].weeks[wi], r = i == null ? null : w.readings[i];
    if (!r) return sheet('Add a reading', { fields: [['t', 'Paste a reference, or type author, title, year', '', 'area']], save: ({ t }) => { const l = t.split(/\n+/).filter((y) => y.trim()).map((y) => parseReading(y)); if (!l.length) return; (w.readings ||= []).push(...l); say(l.length > 1 ? `${l.length} readings added.` : 'Reading added.'); } });
    sheet('Reading', { fields: [['t', 'Author, title, year', readingLine({ ...r, rec: false }), 'area'], ['note', 'Note to yourself, never printed', r.note || '', 'area']],
      save: (v, did) => { const j = w.readings.indexOf(r); let y = r; if (did('t')) { if (!v.t) { w.readings.splice(j, 1); return say('Reading deleted.'); } y = w.readings[j] = parseReading(v.t.replace(/\s*\n\s*/g, ' '), r); } if (did('note')) { if (v.note) y.note = v.note; else delete y.note; } say('Reading changed.'); },
      html: btn('rec', r.rec ? 'Mark as required' : 'Mark as recommended') + btn('hide', r.hidden ? 'Show on the syllabus' : 'Hide from the syllabus') + btn('del', 'Delete', 'bad'),
      act: {   // (what was typed may just have made it another object: the one in its place)
        rec: () => { const y = w.readings[i]; if (!y) return; y.rec = !y.rec; say(y.rec ? 'Marked as recommended.' : 'Marked as required.'); },
        hide: () => { const y = w.readings[i]; if (!y) return; if (y.hidden) delete y.hidden; else y.hidden = true; say(y.hidden ? 'Hidden from the syllabus.' : 'On the syllabus again.'); },
        del: () => { if (!w.readings[i]) return; w.readings.splice(i, 1); say('Reading deleted.'); } } });
  },
  due(gi, ii) {
    const it = one('assignments').groups[gi].items[ii], label = dueLabel(it);
    sheet('Assignment', { fields: [['name', 'Name', it.name || '', 'rich'], ['due', 'Due', label], ['weight', inPoints(one('assignments')) ? 'Points' : 'Weight', typeof it.weight === 'number' ? (inPoints(one('assignments')) ? String(it.weight) : it.weight + '%') : it.weight || '']],
      save: (v, did) => { if (did('name')) it.name = v.name.replace(/\n+/g, ' '); if (did('weight')) it.weight = readWeight(v.weight, inPoints(one('assignments'))); if (did('due')) setDue(it, v.due, ...year(), one('schedule'));
        say(did('due') && !it.dates.length && looksDated(it.due) ? egDates('Saved, but not read as a date. Try “Oct 9” or “Nov 25 / Dec 2”.') : did('due') && it.seq ? 'Changed here and in the schedule.' : 'Assignment changed.'); } });
  },
  policy(id, i) {
    const p = sec(id).items[i], old = outOfDate(p);
    sheet('Policy', { fields: [['title', 'Title', p.title || ''], ['text', 'Text', p.text || '', 'rich']], save: (v, did) => { for (const k of ['title', 'text']) if (did(k)) p[k] = v[k]; say('Policy changed.'); },
      html: (/\[\[/.test(p.text || '') ? '<p class="hint"><b>[[ ]]</b> marks something to fill in: write over it, brackets and all.</p>' : '') + (old ? `<p class="hint">York has replaced the policy this links to, and the link no longer works.</p>${btn('fix', 'Update the link')}` : ''),
      act: { fix: () => { const e = outOfDate(p); if (e) { fixLink(p, e); say('Link updated.'); } } } });
  },
  york() { const m = missingYork(env.S), x = one('policies'); sheet(m.length === 1 ? 'A York policy not mentioned' : 'York policies not mentioned', { html: `<p>${m.map((e) => esc(e.t)).join(', ')}</p><p class="hint">One line of links on the syllabus covers ${m.length === 1 ? 'it' : 'them'}.</p>${btn('line', 'Add one line of links', 'pri')}`, act: { line: () => { x.items.push(lineItem(m.map((e) => e.id))); say('York policies added.'); } } }); },
  text(id) {
    const x = sec(id), list = x.kind === 'list';
    sheet(plain(x.title) || 'Text', { fields: [['text', list ? 'One on each line' : 'Text', list ? x.items.join('\n') : x.text || '', 'rich']], save: (v) => { if (list) { x.items = v.text.split('\n').map((t) => t.trim()).filter(Boolean); if (!x.items.length) x.items = ['']; } else x.text = v.text; say('Text changed.'); } });
  },
  who() {
    const { course: c, offering: o } = env.S, ins = (o.instructor ||= {}), m = (o.meetings ||= {});
    const P = { code: c, title: c, name: ins, email: ins, office: ins, time: m, room: m, website: o };
    sheet('Course and instructor', { fields: [['code', 'Course code'], ['title', 'Course title'], ['time', 'Meetings'], ['room', 'Room'], ['name', 'Instructor'], ['email', 'Email', , 'email'], ['office', 'Office and hours'], ['website', 'Course website', , 'url']].map(([k, l, , t]) => [k, l, P[k][k] || '', t]),
      save: (v, did) => { for (const k of Object.keys(P)) if (did(k)) P[k][k] = v[k]; say('Details changed.'); } });
  },
};
// The same rule as the assignment table: a new single date goes into the schedule, unless it was kept out.
export function setDue(it, v, startYear, fullYear, sch) { const had = placed(sch, it); it.due = v; it.dates = readDue(v, startYear, fullYear).dates; it.seq = placed(sch, it) && (had ? !!it.seq : true); }
// A class cancelled: what was planned moves on (and everything after it), or is dropped, its readings kept in the sandbox.
export function cancelClass(s, x, ti, wi, move) {
  const ws = x.terms[ti].weeks, w = ws[wi], off = { kind: 'off', topic: 'Class cancelled', note: '', readings: [] };
  if (move) return insertWeek(ws, wi, off);
  const keep = w.readings || []; (s.pool ||= []).unshift(...keep.map((r, i) => ({ ...r, id: r.id || `c${Date.now().toString(36)}${i}` })));
  ws[wi] = { ...off, date: w.date, ...(w.also ? { also: w.also } : {}) };
  return { kept: keep.length };
}
function cancel(x, ti, wi) {
  const w = x.terms[ti].weeks[wi], n = w.readings?.length || 0;
  sheet(`No class on ${dateLabel(w.date, w.also)}`, { html: `<p class="hint">What about what was planned?</p>${btn('move', 'Move it, and every class after it, a week later')}${btn('drop', `Skip it: the other classes stay put${n ? `, and its reading${n > 1 ? 's go' : ' goes'} to the sandbox` : ''}`)}`,
    act: { move: () => { cancelClass(env.S, x, ti, wi, true); const l = x.terms[ti].weeks.at(-1); say(`Class cancelled. The term now ends on ${monthDay(l.also || l.date)}.`); }, drop: () => { cancelClass(env.S, x, ti, wi, false); say('Class cancelled.'); } } });
}
const go = (k) => { const [f, ...a] = k.split(':'); EDIT[f](...a.map((x) => (/^\d+$/.test(x) ? +x : x))); };

// ---- what's drawn ----------------------------------------------------------------------------------
const mdn = (t) => md(String(t ?? '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'));   // (inside a button: no links)
const ro = () => env.readOnly;
const tap = (g, html, cls = '') => (ro() ? `<div class="tap ${cls}">${html}</div>` : `<button type="button" class="tap ${cls}" data-go="${g}" data-f="${g}">${html}</button>`);
const placeOfDue = (d) => { let k = ''; one('assignments')?.groups.forEach((g, gi) => g.items.forEach((it, ii) => { if (!k && it.seq && it.name === d.name && (d.date ? it.dates?.[0] === d.date : true)) k = `due:${gi}:${ii}`; })); return k; };

function week() {
  const l = weekRows(env.S), today = todayIs(), n = rowNow(l, today);
  if (!l.length) return '<h2 class="pht">No schedule yet</h2><p class="hint">Make it on a computer. The weeks then show here.</p>';
  at = Math.max(0, Math.min(at ?? Math.max(n, 0), l.length - 1));
  const { w, t, ti, wi } = l[at], x = one('schedule'), nx = l[at + 1], now = at === n;
  const W = wordOf(x), num = env.S.options.schedule.weeks !== 'off' && numsOf(env.S, x)[ti][wi].num, dues = duesUnder(env.S, x)[ti][wi], m = (w.date && meetingOn(env.S, w.date)) || env.S.offering.meetings || {};
  const soon = (one('assignments')?.groups || []).flatMap((g, gi) => g.items.map((it, ii) => ({ it, k: `due:${gi}:${ii}`, d: (it.dates || []).find((d) => d >= today) }))).filter((y) => y.d && !dues.some((d) => d.name === y.it.name && d.date === y.d)).sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0)).slice(0, 3);
  const reading = (r, i) => { const url = r.key ? lindenLink(r.key) : r.doi ? 'https://doi.org/' + encodeURI(r.doi) : ''; return `<div class="rd">${tap(`reading:${ti}:${wi}:${i}`, `${r.rec ? '<i>Rec.</i> ' : ''}${mdn(readingText(r, env.S.options.schedule.print))}${r.hidden ? '<span class="sub">Hidden from the syllabus</span>' : ''}${r.note ? `<span class="sub">Note to yourself: ${esc(r.note)}</span>` : ''}`)}${url ? `<a class="pic" href="${esc(url)}" target="_blank" rel="noopener" aria-label="Open ${esc(plain(r.t || readingText(r)))} ${r.key ? 'in Linden' : 'online'}">${I.out}</a>` : ''}</div>`; };
  return `<div class="wkn"><button type="button" class="pic" data-act="prev" data-f="prev" aria-label="${esc(W)} before" ${at ? '' : 'disabled'}>${I.prev}</button><div><h2 tabindex="-1">${w.date ? `${weekday(w.date)} ${dateLabel(w.date, w.also)}` : x.noDates ? esc(rowName(env.S, x, ti, wi)) : 'No date yet'}</h2><span>${[num && !x.noDates && `${W} ${num}`, t.name, now && w.date ? whenText(today, (w.also && w.date < today ? w.also : w.date)) : ''].filter(Boolean).map(esc).join(' · ')}</span></div><button type="button" class="pic" data-act="next" data-f="next" aria-label="${esc(W)} after" ${nx ? '' : 'disabled'}>${I.next}</button></div>
  ${now || n < 0 ? '' : `<button type="button" class="pb tdy" data-act="now">Back to ${daysTo(today, l[n].w.date) < 0 ? 'the last class' : daysTo(today, l[n].w.date) < 7 ? 'this week' : 'the next class'}</button>`}
  <section class="pcard ${now ? 'now' : ''}" aria-label="Class">${tap(`week:${ti}:${wi}`, `<span class="tpc">${esc(topicOf(w))}</span>${w.kind === 'talk' && w.talk ? `<span class="sub"><i>${esc(plain(w.talk))}</i></span>` : ''}${w.note ? `<span class="sub">${mdn(w.note)}</span>` : ''}${now && w.kind !== 'off' && (m.time || m.room) ? `<span class="sub">${esc([m.time, m.room].filter(Boolean).join(', '))}</span>` : ''}`)}</section>
  ${w.kind === 'off' ? '' : ownCols(env.S, x).filter((c) => cellOf(w, c.id)).map((c) => `<section class="pcard" aria-label="${esc(c.name)}"><h3>${esc(c.name)}</h3>${tap(`week:${ti}:${wi}`, mdn(cellOf(w, c.id)).replace(/\n/g, '<br>'))}</section>`).join('')}
  ${w.kind === 'off' || !hasCol(env.S, x, 'reads') ? '' : `<section class="pcard" aria-labelledby="phR"><h3 id="phR">Readings</h3>${(w.readings || []).map(reading).join('') || `<p class="sub none">${w.tba ? 'To be announced' : 'None'}</p>`}${ro() ? '' : `<button type="button" class="tap add" data-go="reading:${ti}:${wi}" data-f="reading:${ti}:${wi}">+ Reading</button>`}</section>`}
  ${dues.length ? `<section class="pcard due" aria-labelledby="phD"><h3 id="phD">Due</h3>${dues.map((d) => tap(placeOfDue(d), `${mdn(d.name)}<span class="sub"><b>${esc(dueWhen(d) || `By the end of ${wordOf(x)} ${numsOf(env.S, x)[ti][wi].num}`)}</b></span>`)).join('')}</section>` : ''}
  ${now && soon.length ? `<section class="pcard" aria-labelledby="phC"><h3 id="phC">Coming up</h3>${soon.map((y) => tap(y.k, `${mdn(y.it.name)}<span class="sub">${esc(dueLabel(y.it))} · ${whenText(today, y.d).toLowerCase()}</span>`)).join('')}</section>` : ''}
  ${nx ? `<section class="pcard" aria-labelledby="phN"><h3 id="phN">After that</h3><button type="button" class="tap" data-act="next">${esc(topicOf(nx.w))}<span class="sub">${nx.w.date ? `${weekday(nx.w.date)} ${dateLabel(nx.w.date, nx.w.also)}` : x.noDates ? esc(rowName(env.S, x, nx.ti, nx.wi)) : ''}</span></button></section>` : ''}`;
}

// Text that can hold links: tapped anywhere else to change it, or by its button.
const ed = (g, html, name, cls = '') => `<div class="ed ${cls}" ${ro() ? '' : `data-go="${g}"`}><div>${html}</div>${ro() ? '' : `<button type="button" class="pic pen" data-go="${g}" data-f="${g}" aria-label="Change ${esc(name)}">${I.pen}</button>`}</div>`;
const lines = (t) => t.split('\n').map((l) => l.replace(/^- /, '• ')).join('<br>');
function reading() {
  const s = env.S, o = s.offering, ins = o.instructor || {}, m = o.meetings || {}, vis = s.sections.filter((x) => !x.hidden);
  const part = (x) => {
    const name = plain(x.title || ''), h = `<h2 id="ph-${esc(x.id)}" tabindex="-1">${esc(name)}</h2>`;
    if (x.kind === 'header') return `<h1>${esc(s.course.title || s.course.code || 'Untitled')}</h1>${ed('who', [[s.course.code, o.term].filter(Boolean).join(', '), ...(manyWho(o) ? [...peopleOf(o).map((p) => ({ p })), ...meetsOf(o).map((y) => `${kindOf(y)}: ${[y.time, y.room].filter(Boolean).join(', ')}`)] : [ins.name, m.time, m.room, ins.email && 1, ins.office]), o.website && 2].filter(Boolean).map((v) => (v.p ? `${esc([v.p.name, roleOf(v.p).toLowerCase(), v.p.office].filter(Boolean).join(', '))}${v.p.email ? ` <a href="mailto:${esc(v.p.email)}">${esc(v.p.email)}</a>` : ''}` : v === 1 ? `<a href="mailto:${esc(ins.email)}">${esc(ins.email)}</a>` : v === 2 ? md(`[Course website](${o.website})`) : esc(v))).join('<br>') || 'Course and instructor', 'the course and instructor')}`;
    if (x.kind === 'text') return h + ed('text:' + x.id, x.text?.trim() ? lines(md(x.text)) : '<span class="hint">Nothing yet</span>', name);
    if (x.kind === 'list') return h + ed('text:' + x.id, x.items.some((t) => t.trim()) ? `<ol>${x.items.filter((t) => t.trim()).map((t) => `<li>${md(t)}</li>`).join('')}</ol>` : '<span class="hint">Nothing yet</span>', name);
    if (x.kind === 'assignments') return h + (x.groups.map((g, gi) => (g.name || g.weight ? `<h3 class="grp"><span>${esc(g.name)}</span><span>${esc(groupText(x, g))}</span></h3>` : '') + g.items.map((it, ii) => (it.name || it.due ? tap(`due:${gi}:${ii}`, `<span>${mdn(it.name)}<em>${esc(dueLabel(it))}</em></span><span>${esc(weightText(x, it.weight))}</span>`, 'row') : '')).join('')).join('') || '<p class="hint">None yet. Add assignments on a computer.</p>');
    if (x.kind === 'policies') return h + (x.items.map((p, i) => (p.title || p.text ? ed(`policy:${x.id}:${i}`, `${p.title ? `<b>${esc(plain(p.title))}.</b> ` : ''}${lines(mdBlanks(p.text || ''))}`, plain(p.title || '') || 'a policy') : '')).join('') || '<p class="hint">None yet. Add policies on a computer.</p>');
    if (x.kind === 'schedule') {
      const nums = numsOf(s, x), under = duesUnder(s, x), W = esc(wordOf(x)), own = ownCols(s, x), rds = hasCol(s, x, 'reads');
      return h + (x.terms.map((t, ti) => (t.name ? `<h3>${esc(t.name)}</h3>` : '') + t.weeks.map((w, wi) => `<button type="button" class="tap row" data-act="to" data-n="${ti}.${wi}"><span><b>${esc(topicOf(w))}</b><em>${[s.options.schedule.weeks !== 'off' && nums[ti][wi].num && `${W} ${nums[ti][wi].num}`, w.date && dateLabel(w.date, w.also)].filter(Boolean).join(' · ')}</em>${w.kind === 'off' ? '' : own.filter((c) => cellOf(w, c.id)).map((c) => `<em>${esc(c.name)}: ${mdn(cellOf(w, c.id))}</em>`).join('')}${(rds ? w.readings || [] : []).filter((r) => !r.hidden).map((r) => `<em>${r.rec ? '<i>Rec.</i> ' : ''}${mdn(readingText(r, s.options.schedule.print))}</em>`).join('')}${under[ti][wi].map((d) => `<em><strong>Due${d.date ? ' ' + monthDay(d.date) : d.when ? ' ' + esc(d.when) : ''}:</strong> ${mdn(d.name)}</em>`).join('')}</span></button>`).join('')).join('') || `<p class="hint">No ${x.noDates ? plural(W.toLowerCase()) : 'dates'} yet</p>`);
    }
    if (x.kind === 'scale') return `${h}${x.text ? `<p>${md(x.text)}</p>` : ''}<p>${(x.rows || []).map((r) => `<span class="gsc"><b>${esc(r[0])}</b> ${esc(r[1])}</span>`).join(' ')}</p>`;
    return `<details id="ph-${esc(x.id)}" ${openIds.has(x.id) ? 'open' : ''} data-id="${esc(x.id)}"><summary>${mdn(x.title || 'Untitled')}</summary><div class="pins">${blocks(x) || '<p class="hint">Nothing yet</p>'}</div></details>`;
  };
  const jump = vis.filter((x) => x.kind !== 'header');
  return `<nav class="toc" aria-label="Sections">${jump.map((x) => `<button type="button" data-act="jump" data-id="${esc(x.id)}">${esc(plain(x.title || 'Untitled').replace(/\s*\(.*\)$/, ''))}</button>`).join('')}</nav>
    <div class="pdoc">${vis.map(part).join('')}</div>${jump.some((x) => x.blocks) && !ro() ? '<p class="hint" style="margin-top:14px">Instructions are changed on a computer.</p>' : ''}`;
}
const openIds = new Set();
const doc = () => `<div class="pseg" role="group" aria-label="How to show it"><button type="button" data-act="how" data-v="read" data-f="how:read" aria-pressed="${how === 'read'}">Reading</button><button type="button" data-act="how" data-v="pages" data-f="how:pages" aria-pressed="${how === 'pages'}">Pages</button></div>${how === 'pages' ? '<p class="hint">As it prints. Pinch to look closer.</p>' : (ro() ? '' : '<p class="hint">Tap something to change it.</p>') + reading()}`;

// Where an item of What's left is seen to, here: 'to:0.3' (a week), 'jump:id', 'pages', an EDIT, or '' (on a computer).
export function placeFor(s, y) {
  const g = y.go; if (!g) return '';
  if (g.page) return 'pages'; if (g.week) return 'to:' + g.week; if (g.lib) return g.lib === 'line' ? 'york' : '';
  const x = s.sections.find((z) => z.id === g.sec); if (!x) return '';
  if (x.kind === 'header') return 'who';
  if (x.kind === 'policies') { const m = g.pol != null ? [0, g.pol] : /"items"\]\[data-i="(\d+)"/.exec(g.sel || ''); return m ? `policy:${x.id}:${m[1]}` : ''; }
  if (x.kind === 'text' || x.kind === 'list') return 'text:' + x.id;
  if (x.kind === 'assignments') { const m = /groups\.(\d+)\.items"\]\[data-i="(\d+)"/.exec(g.sel || ''); return !m ? '' : (y.keys || []).length > 1 || y.id === 'tot' ? 'jump:' + x.id : `due:${m[1]}:${m[2]}`; }
  return '';
}
function left() {
  const l = env.listed(), item = (y) => { const k = placeFor(env.S, y), t = `${esc(y.what)}${k || !y.go ? '' : ' <span class="pc">On a computer</span>'}${y.sub ? `<span class="sub">${esc(y.sub)}</span>` : ''}`; return `<li>${k ? `<button type="button" class="tap" data-left="${esc(k)}" data-f="left:${esc(y.id)}">${t}</button>` : `<div class="tap">${t}</div>`}<button type="button" class="pic" data-fine="${esc(y.id)}" aria-label="That’s fine: don’t list “${esc(y.what)}”">${I.x}</button></li>`; };
  const a = l.filter((y) => !y.ask), b = l.filter((y) => y.ask);
  return `<h2 class="pht" tabindex="-1">What’s left</h2>${a.length ? `<ul class="lft">${a.map(item).join('')}</ul>` : `<p class="hint">Nothing’s missing.${b.length ? '' : ' It’s ready to share.'}</p>`}${b.length ? `<h3 class="phs">Worth a look</h3><ul class="lft">${b.map(item).join('')}</ul>` : ''}`;
}

// ---- drawing -----------------------------------------------------------------------------------------
export function drawPhone(e) {
  env = e; host = $('#phMain');
  const s = env.S, has = !!s && !env.welcome, cls = document.body.classList;
  if (!has && up) closeSheet();
  $('#phTabs').hidden = !has; cls.toggle('ph-pages', !has || (tab === 'doc' && how === 'pages'));
  if (!has) { shownFor = ''; host.innerHTML = ''; $('#phTop').innerHTML = `<span class="crs"><b>Syllabus</b></span><button type="button" class="pb" data-act="acct">${esc(env.account || 'Sign in')}</button>`; return; }
  if (shownFor !== env.at) { shownFor = env.at; at = null; tab = inTerm(weekRows(s), todayIs()) ? 'week' : 'doc'; how = 'read'; cls.remove('ph-pages'); }
  const a = document.activeElement, f = (host.contains(a) || $('#phTop').contains(a) || $('#phTabs').contains(a)) && a.dataset.f, key = tab + how + (tab === 'week' ? at : '') + env.at, y = host.scrollTop, n = env.readOnly ? 0 : env.listed().length;
  $('#phTop').innerHTML = `<button type="button" class="crs" data-act="courses" data-f="courses" aria-haspopup="dialog"><b>${esc(s.course.code || s.course.title || 'Untitled')} <span aria-hidden="true">▾</span></b><span>${esc(s.offering.term || '')}<span id="phSaved"></span></span></button><button type="button" class="pic" data-act="undo" data-f="undo" aria-label="Undo" ${env.canUndo ? '' : 'disabled'}>${I.undo}</button><button type="button" class="pic" data-act="share" data-f="share" aria-label="Share" aria-haspopup="dialog">${I.share}</button>`;
  phoneSaved();
  host.innerHTML = { week, doc, left }[tab]();
  $('#phTabs').innerHTML = [['week', 'Week', I.week], ['doc', 'Syllabus', I.doc], ['left', 'What’s left', I.left]].map(([k, t, i]) => `<button type="button" data-tab="${k}" data-f="tab:${k}" ${k === tab ? 'aria-current="page"' : ''}>${i}<span>${t}</span>${k === 'left' && n ? `<i aria-hidden="true">${n}</i><span class="vh">, ${n}</span>` : ''}</button>`).join('');
  cls.toggle('ph-pages', tab === 'doc' && how === 'pages');
  const now = tab + how + (tab === 'week' ? at : '') + env.at; host.scrollTop = now === key && now === drawn ? y : 0; drawn = now;
  if (f) refocus(f);
}
// Saved, or not: beside the term, only while it matters.
export function phoneSaved() { const e = $('#phSaved'), b = $('#saved'); if (e && b) { e.textContent = b.textContent && !/^In /.test(b.textContent) ? ' · ' + b.textContent : ''; e.classList.toggle('warn', b.classList.contains('warn')); } }
export function leavePhone() { closeSheet(true); document.body.classList.remove('ph-pages'); }
const redraw = () => { drawPhone(env); };
function toWeek(k) { const [a, b] = k.split('.').map(Number); at = weekRows(env.S).findIndex((r) => r.ti === a && r.wi === b); tab = 'week'; redraw(); $('.wkn h2')?.focus({ preventScroll: true }); }
function jumpTo(id) { const e = document.getElementById('ph-' + id); if (!e) return; if (e.tagName === 'DETAILS') { e.open = true; openIds.add(id); } e.scrollIntoView(); (e.tagName === 'DETAILS' ? $('summary', e) : e).focus({ preventScroll: true }); }
// A tap on the printed pages: the same as on the text.
export function phoneTap(e, id) {
  if (env.readOnly) return;
  const w = e.closest('[data-w]'), a = e.closest('[data-a]'), q = e.closest('[data-q]'), x = sec(id); if (!x) return;
  if (w) return toWeek(w.dataset.w);
  if (a) return go('due:' + a.dataset.a.replace('.', ':'));
  if (q) return go(`policy:${id}:${q.dataset.q}`);
  if (x.kind === 'header') go('who'); else if (x.kind === 'text' || x.kind === 'list') go('text:' + id);
}

const LINKS = { share() {
  const url = env.site, one1 = env.S.sections.some((x) => x.kind === 'assignment');
  sheet('Share', { html: `${btn('print', 'Print or save as PDF', 'pri')}<p class="hint">On an iPhone, the print window has its own share button, to send the PDF by mail or message.</p>${btn('word', 'Word document')}${url ? `${btn('link', navigator.share ? 'Send the course website’s link…' : 'Copy the course website’s link')}<p class="hint">${esc(url.replace(/^https:\/\//, ''))}${env.behind ? '<br>It has changes not yet published. Publish them on the computer you published from.' : ''}</p>` : ''}${one1 && !env.readOnly ? btn('one', 'Share one assignment…') : ''}`,
    act: { print: () => env.print(), word: () => env.word(), one: () => env.shareOne(), link: async () => { try { if (navigator.share) await navigator.share({ title: [env.S.course.code, env.S.offering.term].filter(Boolean).join(' '), url }); else { await navigator.clipboard.writeText(url); env.toast('Link copied.'); } } catch (e) { if (e.name !== 'AbortError') env.toast('Couldn’t share it here. The address is ' + url, 9000); } } } });
}, async courses() {
  const c = await env.courses(), row = (k, t, sub, on) => `<button type="button" class="tap" data-x="${esc(k)}" ${on ? 'aria-current="true"' : ''}>${esc(t)}${on ? ' <span aria-hidden="true">✓</span>' : ''}${sub ? `<span class="sub">${esc(sub)}</span>` : ''}</button>`;
  const all = [...c.offerings.map((x) => [x.k, x.label, x.sub, x.on, x.run]), ...c.versions.map((x) => [x.k, x.label, '', x.on, x.run])], act = Object.fromEntries([...all.map((x) => [x[0], x[4]]), ...c.files.map((x) => [x.k, x.run]), ['new', env.start], ['acct', env.acct]]);
  const list = (h, l) => (l.length ? `<h3 class="phs">${esc(h)}</h3><div class="pcard">${l.map((x) => row(x.k, x.label, x.sub, x.on)).join('')}</div>` : '');
  sheet('Your courses', { html: list(env.S.course.code || 'This course', c.offerings) + list('Versions', c.versions) + list('Courses', c.files) + btn('new', 'New or import…') + btn('acct', env.account ? `Sign out (${esc(env.account)})` : 'Sign in with Google') + `<p class="hint">${env.account ? 'Kept in your Google Drive.' : 'Kept in this browser. Sign in to have the courses you made on your computer. ' + SAYS_LINDEN}</p>`, act });
} };
export function wirePhone() {
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('#phTop button, #phTabs button, #phMain button, #phMain [data-go]'); if (!b || !env || ev.target.closest('#phMain a')) return; const d = b.dataset;
    if (b.matches('button')) b.focus({ preventScroll: true });   // (Safari leaves the keyboard where it was)
    if (d.tab) { if (d.tab === 'week' && (tab === 'week')) at = null; if (d.tab === tab) host.scrollTop = 0; tab = d.tab; return redraw(); }
    if (d.go) { if (getSelection()?.toString()) return; (b.matches('button') ? b : $('.pen', b))?.focus({ preventScroll: true }); return go(d.go); }
    if (d.fine) { env.fine(d.fine); return ($('.lft button') || $('.pht'))?.focus(); }
    if (d.left) { const k = d.left; if (k === 'pages') { tab = 'doc'; how = 'pages'; return redraw(); } if (k.startsWith('to:')) return toWeek(k.slice(3)); if (k.startsWith('jump:')) { tab = 'doc'; how = 'read'; redraw(); return jumpTo(k.slice(5)); } b.focus(); return go(k); }
    const A = { prev() { at--; redraw(); if (at === 0) $('.wkn h2').focus(); }, next() { at++; redraw(); if (b.closest('.pcard') || $('[data-f="next"]').disabled) $('.wkn h2').focus(); }, now() { at = null; redraw(); $('.wkn h2').focus(); },
      undo: () => env.undo(), share: LINKS.share, courses: LINKS.courses, how() { how = d.v; redraw(); }, jump: () => jumpTo(d.id), to: () => toWeek(d.n), acct: () => env.acct() };
    A[d.act]?.();
  });
  $('#phMain').addEventListener('toggle', (ev) => { const d = ev.target; if (d.dataset?.id) openIds[d.open ? 'add' : 'delete'](d.dataset.id); }, true);
}
