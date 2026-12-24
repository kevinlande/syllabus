// The schedule's form: a row a week, as on the page; a click opens one to edit it.
//   scheduleForm(s, x)                    the form's HTML (x: the schedule section)
//   wireSchedule(host, s, x, onChange, put, gone)   -> { click, input, change, key, paint }: what the
//                                         editor's own handlers pass on (true: handled here)
//   revealWeek(sel)                       open the week a selector is about, before focusing in it
// Which week is open, the assignment picker and the dates panel are kept here between drawings.

import { esc, plain, monthDay, weekday, dateLabel, readDue } from './model.js?v=2026-12-24.01';
import { KINDS, wordOf, nWords, plural, colsOf, cellOf, isOwn, kindLabel, numsOf, numText, rowDate, rowName, placed, numDue, dueNumText, duesUnder } from './shape.js?v=2026-12-24.01';
import { meetsOf } from './people.js?v=2026-12-24.01';
import { daysIn } from './ics.js?v=2026-12-24.01';
import { colsForm, wireCols } from './cols.js?v=2026-12-24.01';
import { dueRow, termOfRows, planTerm, applyPlan, moveWeek, closeGap, datesIn, moveDate, stillIn } from './weeks.js?v=2026-12-24.01';
import { redate } from './course.js?v=2026-12-24.01';
import { inPoints, unitText, readWeight } from './instructions.js?v=2026-12-24.01';
import { printForm, wirePrint } from './printas.js?v=2026-12-24.01';
import { field, select, addBtn, readingRow, popup, GRIP, X, MORE, INS } from './editor.js?v=2026-12-24.01';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const low = (x) => wordOf(x).toLowerCase(), a = (w) => (/^[aeio]/i.test(w) ? 'an ' : 'a ') + w;
let open = null;       // { sec, ti, wi, n }: n, the term's rows when it was opened (else it's another week by now)
let pick = null;       // adding an assignment due: {} choosing, { new, name, date, weight, g } making one
let setup = null;      // a term's dates: { sec, t, first, days, weeks, breaks }
let settings = false;
const later = new Set();   // terms whose dates panel was put off

const wd = (d) => (d ? ` (${weekday(d)})` : '');
const nice = (d) => `${weekday(d)} ${monthDay(d)}`;
const isOpen = (x, ti, wi) => !!open && open.sec === x.id && open.ti === ti && open.wi === wi;
function openAt(x, ti, wi) { pick = null; open = x.terms[ti]?.weeks[wi] ? { sec: x.id, ti, wi, n: x.terms[ti].weeks.length } : null; }
export function revealWeek(sel, x) {
  const m = /terms\.(\d+)\.weeks\.(\d+)[."]/.exec(sel || ''); if (!m || x?.kind !== 'schedule') return;
  if (!isOpen(x, +m[1], +m[2])) openAt(x, +m[1], +m[2]); else open.n = x.terms[open.ti].weeks.length;
}
// Do something to the weeks, and keep the same one open wherever it goes.
export function keepWeek(x, fn) {
  const w = open?.sec === x.id && x.terms[open.ti]?.weeks[open.wi], r = fn();
  if (w) { let at = null; x.terms.forEach((t, ti) => { const wi = t.weeks.indexOf(w); if (wi >= 0) at = [ti, wi]; }); if (at) open = { sec: x.id, ti: at[0], wi: at[1], n: x.terms[at[0]].weeks.length }; else { open = null; pick = null; } }
  return r;
}

// ---- assignments due ----------------------------------------------------------------------------
const table = (s) => s.sections.find((y) => y.kind === 'assignments');
const items = (s) => (table(s)?.groups || []).flatMap((g, gi) => g.items.map((it, ii) => ({ it, k: gi + '.' + ii })));
const itemAt = (s, k) => { const [g, i] = k.split('.'); return table(s).groups[g].items[i]; };
const scheduled = (x, it) => it.seq && placed(x, it);
// The row's number, in a schedule without dates ('' for one that has none).
const numOf = (s, x, w) => { let n = ''; numsOf(s, x).forEach((l, ti) => l.forEach((y, wi) => { if (x.terms[ti].weeks[wi] === w) n = y.num; })); return n; };
function setNum(x, it, n) { it.due = dueNumText(x, n, it.due); it.dates = []; it.seq = true; }
const weightOf = (s, w) => (w === 'req' ? 'required' : typeof w === 'number' ? unitText(table(s), w) : w || '');
// A due date chosen, as text ("Oct 9"), keeping a time that was there.
export function dueText(date, old, startYear, fullYear) { const { rest } = readDue(old, startYear, fullYear); return monthDay(date) + (rest ? (rest.startsWith('(') ? ' ' : ', ') + rest : ''); }
function setDue(s, it, date) { it.due = dueText(date, it.due, s.offering.startYear, s.offering.fullYear !== false); it.dates = [date]; it.seq = true; }
const under = (x, date) => { const at = dueRow(x.terms, date); return at && x.terms[at[0]].weeks[at[1]]; };
const moved = (x, w, date) => { const u = under(x, date); return u === w ? '' : u ? `Now under ${monthDay(u.date)}.` : 'Before the first class, so it won’t be in the schedule.'; };

function dueForm(s, x, w) {
  const nd = x.noDates, n0 = nd ? numOf(s, x, w) : ''; if (nd && !n0) return '';
  const here = items(s).filter(({ it }) => scheduled(x, it) && (nd ? numDue(x, it).n === n0 : under(x, it.dates[0]) === w)), taken = new Set(here.map((h) => h.k));
  const free = items(s).filter((y) => !taken.has(y.k) && (placed(x, y.it) || y.it.dates?.length === 1 || !(y.it.due || '').trim())), left = items(s).length - here.length - free.length;
  const list = here.map(({ it, k }) => { const n = esc(plain(it.name) || 'Untitled'); return `<div class="dl"><span class="nm">${n}</span><span class="wt">${esc(weightOf(s, it.weight))}</span>${nd ? `<select data-duen="${k}" aria-label="${n}: due by the end of">${numsOf(s, x).flat().filter((y) => y.num).map((y) => `<option value="${y.num}" ${y.num === n0 ? 'selected' : ''}>${esc(wordOf(x))} ${y.num}</option>`).join('')}</select>` : `<input type="date" data-due="${k}" value="${it.dates[0]}" aria-label="${n}: due date">`}<button type="button" class="del" data-act="duedel" data-k="${k}" title="Take it off the schedule (the assignment stays)" aria-label="Take ${n} off the schedule">${X}</button><small class="dn" data-dn role="status"></small></div>`; }).join('');
  let box = '';
  if (pick?.new) {
    const gs = table(s)?.groups || [], inp = (l, k, o = '') => `<label class="fld"><span>${l}</span><input data-n="${k}" value="${esc(pick[k])}" ${o}></label>`;
    box = `<div class="pk" role="group" aria-label="New assignment"><b>New assignment</b>${inp('Name', 'name', 'placeholder="Reading response 1"')}
      <div class="pkg">${nd ? '' : inp('Due', 'date', 'type="date"')}${inPoints(table(s)) ? inp('Points', 'weight') : inp('Weight', 'weight', 'placeholder="%, req"')}${gs.length > 1 ? `<label class="fld"><span>Group</span><select data-n="g">${gs.map((g, i) => `<option value="${i}" ${i === pick.g ? 'selected' : ''}>${esc(plain(g.name) || `Group ${i + 1}`)}</option>`).join('')}</select></label>` : ''}</div>
      <div class="pkf"><span class="note">It’s added to the Assignments section too.</span><button type="button" class="b sm" data-act="pickno">Cancel</button><button type="button" class="b sm pri" data-act="newok">Add</button></div></div>`;
  } else if (pick) {
    box = `<div class="pk" role="group" aria-label="Choose an assignment"><button type="button" class="pi new" data-act="picknew">+ New assignment…</button>
      ${free.sort((a, b) => !!a.it.dates?.length - !!b.it.dates?.length).map(({ it, k }) => `<button type="button" class="pi" data-act="pickok" data-k="${k}"><span>${esc(plain(it.name) || 'Untitled')}</span><small>${it.dates?.length ? `${it.seq && !nd ? 'now' : 'not in the schedule,'} ${nice(it.dates[0])}` : nd ? (it.due ? `${it.seq ? 'now' : 'not in the schedule,'} ${esc(it.due)}` : 'not set yet') : 'no date yet'}</small></button>`).join('')}
      <div class="pkf"><span class="note">${left ? `${left} due every week or on several dates ${left === 1 ? 'isn’t' : 'aren’t'} listed.` : ''}</span><button type="button" class="b sm" data-act="pickno">Cancel</button></div></div>`;
  }
  return (list ? `<div class="wlab">${nd ? `Due by the end of ${esc(wordOf(x))} ${n0}` : 'Assignments due'}</div>${list}` : '') + box;
}

// ---- a term's dates -----------------------------------------------------------------------------
const planOf = () => planTerm({ ...setup, weeks: +setup.weeks || 0 });
// The dates of assignments that are under this term's rows (before the first class: the first term's).
const duesOf = (s, x, t) => items(s).filter(({ it }) => it.dates?.length && (dueRow(x.terms, it.dates[0]) || [0])[0] === t);
function sumHTML(t) {
  const p = planOf(), c = p.filter((y) => !y.off), offs = p.filter((y) => y.off);
  if (!c.length) return 'Choose the first class and the days it meets.';
  const { added, undated } = applyPlan(JSON.parse(JSON.stringify(t.weeks)), p), some = t.weeks.some((w) => w.kind !== 'off');
  return `<b>${c.length} class${c.length === 1 ? '' : 'es'}</b>, ${nice(c[0].date)} to ${nice(c.at(-1).date)}${offs.length ? `, with ${offs.map((y) => `${esc(plain(y.off).replace(/,? no class$/i, ''))} (${monthDay(y.date)})`).join(' and ')} marked` : ''}.
    ${some ? `<br><span class="note">What’s in the weeks is kept, in order.${added ? ` ${added} empty one${added === 1 ? '' : 's'} added at the end.` : ''}${setup.dues ? (setup.follow ? ' Due dates move with their classes.' : ' Assignments keep their due dates.') : ''}</span>` : ''}
    ${undated ? `<br><span class="warnt">${undated} class${undated === 1 ? '' : 'es'} won’t have a date: there are more than these dates can hold. They stay at the end.</span>` : ''}`;
}
function setForm(t) {
  const inp = (l, k, o) => `<label class="fld"><span>${l}</span><input data-s="${k}" value="${esc(setup[k])}" ${o}></label>`;
  return `<div class="wset" role="group" aria-label="Dates of ${esc(t.name || 'this term')}"><div class="wsg">${inp('First class', 'first', 'type="date"')}
    <div class="fld"><span>Meets on</span><div class="dys" role="group" aria-label="Meets on">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<button type="button" data-act="setday" data-d="${d}" aria-pressed="${setup.days.includes(d)}">${DAYS[d]}</button>`).join('')}</div></div>
    ${inp('Weeks', 'weeks', 'type="number" min="1" max="60" title="Weeks with classes, not counting breaks"')}</div>
    <div class="wlab">No class: name, first and last day</div>
    ${setup.breaks.map((b, i) => `<div class="bk"><input data-b="${i}.name" aria-label="Name" placeholder="Reading week" value="${esc(b.name)}"><input type="date" data-b="${i}.from" aria-label="First day" value="${esc(b.from)}"><input type="date" data-b="${i}.to" aria-label="Last day" value="${esc(b.to)}"><button type="button" class="del" data-act="brkdel" data-i="${i}" aria-label="Remove ${esc(b.name || 'this break')}">${X}</button></div>`).join('')}
    <button type="button" class="lnk" data-act="brkadd">+ Break or holiday</button>
    ${setup.dues && t.weeks.length ? `<label class="fol"><input type="checkbox" data-s="follow" ${setup.follow ? 'checked' : ''}> Move due dates with their classes</label>` : ''}
    <div class="wsum" data-sum aria-live="polite">${sumHTML(t)}</div>
    <div class="pkf">${t.weeks.length ? '' : '<button type="button" class="lnk" data-act="cdates" data-v="">This course has no dates</button>'}<span class="sp"></span><button type="button" class="b sm" data-act="setno">${t.weeks.length ? 'Cancel' : 'Not now'}</button><button type="button" class="b sm pri" data-act="setok">Set the dates</button></div></div>`;
}

// ---- the rows ------------------------------------------------------------------------------------
const title = (w) => (kindLabel(w) ? `<span class="kd ${w.kind}">${kindLabel(w)}</span>${esc(plain(w.topic || ''))}` : w.kind === 'talk' ? `Talk: ${esc(w.speaker || '')}${w.talk ? ` <i>${esc(plain(w.talk))}</i>` : ''}`
  : w.kind === 'prep' ? `Preparation for ${esc(w.speaker || '…')}` : esc(plain(w.topic || '')) || `<i>${w.kind === 'off' ? 'No class' : 'Add a topic'}</i>`);
const short = (r) => (r.a ? `${r.a}${r.y ? ' ' + r.y : ''}` : plain(r.raw || ''));
function summary(s, x, w, due, on) {
  const cols = colsOf(s, x), rs = cols.flatMap((c) => (c.id === 'reads' ? [(w.readings || []).filter((r) => !r.hidden && (r.a || r.raw)).map(short).join(' · ') || (w.tba && w.kind !== 'off' ? 'Reading TBA' : '')] : isOwn(c.id) ? [plain(cellOf(w, c.id)).replace(/\s+/g, ' ')] : [])).filter(Boolean).join(' · ');
  const names = due.map((d) => `${plain(d.name).replace(/\s*\(.*\)$/, '')}${d.date ? `, ${monthDay(d.date)}` : d.when ? `, ${d.when}` : ''}`);
  return `${x.noDates ? '' : `<span class="wd">${rowDate(x, w) || '<span class="warnt">No date</span>'}</span>`}<span class="wt1"><span class="wa">${title(w)}</span>${!on && rs ? `<span class="wr">${esc(rs)}</span>` : ''}</span>${!on && due.length ? `<span class="wdue" ${due.length > 1 ? `title="${esc(names.join('; '))}"` : ''}>${due.length > 1 ? `${due.length} due<span class="sr">: ${esc(names.join('; '))}</span>` : `<span class="sr">Due: </span>${esc(names[0])}`}</span>` : ''}`;
}
const marks = (s, x) => ({ nums: numsOf(s, x), dues: duesUnder(s, x) });
const alsoNote = (x, w) => (w.also && x.terms.some((t) => t.weeks.some((y) => y !== w && (y.date === w.also || y.also === w.also))) ? `<span class="warnt">Another row is on ${monthDay(w.also)} too.</span>` : `One row for both meetings, printed “${w.also && w.date ? dateLabel(w.date, w.also) : 'Nov 25 & Dec 2'}”.`);

function weekForm(s, x, w, p) {
  const k = w.kind || 'class', rs = w.readings || [], off = k === 'off', cols = colsOf(s, x), rd = !off && cols.some((c) => c.id === 'reads'), dc = cols.some((c) => c.id === 'due') && !(x.noDates && off);
  const own = off ? '' : cols.filter((c) => isOwn(c.id)).map((c) => field(c.name, `${p}.x.${c.id}`, cellOf(w, c.id), { area: true, rows: 1 })).join('');
  const who = k === 'talk' ? `<div class="wg">${field('Speaker', p + '.speaker', w.speaker)}${field('Affiliation', p + '.aff', w.aff)}</div>${field('Talk title', p + '.talk', w.talk)}`
    : k === 'prep' ? field('Preparation for', p + '.speaker', w.speaker, { ph: 'speaker' }) : field(off ? 'What it is' : cols.find((c) => c.id === 'topic').name, p + '.topic', w.topic, { ph: off ? 'Reading week, no class' : '' });
  const hid = rs.filter((r) => r.hidden).length, l = `${p}.readings`;
  return `<div class="wf"><div class="wg">${x.noDates ? '' : field('Date' + wd(w.date), p + '.date', w.date, { type: 'date' })}${select('Kind', p + '.kind', k, KINDS)}</div>
    ${w.also ? `<div class="wg also"><div class="ad">${field('Also on' + wd(w.also), p + '.also', w.also, { type: 'date' })}<button type="button" class="del" data-act="alsodel" title="Remove the second date" aria-label="Remove the second date">${X}</button></div><span class="note" data-also>${alsoNote(x, w)}</span></div>` : ''}
    ${who}
    ${own}
    ${!rd ? '' : `${rs.length ? `<div class="wlab">${esc(cols.find((c) => c.id === 'reads').name)}</div>` : ''}<div class="rows rds">${rs.map((r, ri) => readingRow(r, l, ri)).join('')}</div>
      ${hid ? `<div class="hidline">${hid} hidden: kept here, not printed</div>` : ''}${w.tba ? '<div class="note">Prints “Reading TBA” until there’s a reading.</div>' : ''}`}
    ${dc ? dueForm(s, x, w) : ''}
    <div class="wadds">${!rd ? '' : `<button type="button" class="lnk" data-act="add" data-l="${l}" data-what="reading">+ Reading</button>`}${pick || !dc ? '' : '<button type="button" class="lnk" data-act="pick">+ Assignment due</button>'}${w.also || off || x.noDates ? '' : '<button type="button" class="lnk" data-act="also" title="For something that takes two meetings, such as presentations">+ Also on another date</button>'}${!rd ? '' : `<button type="button" class="lnk" data-act="tba">${w.tba ? 'Remove “Reading TBA”' : '+ “Reading TBA”'}</button>`}</div>
    <div class="wfoot"><button type="button" class="lnk" data-act="wprev">↑ Previous</button><button type="button" class="lnk" data-act="wnext">↓ Next</button><span class="sp"></span><button type="button" class="lnk" data-act="wdone">Done</button></div></div>`;
}

export function scheduleForm(s, x) {
  if (open && (open.sec !== x.id || x.terms[open.ti]?.weeks.length !== open.n || !x.terms[open.ti].weeks[open.wi])) { open = null; pick = null; }
  if (setup && (setup.sec !== x.id || !x.terms[setup.t])) setup = null;
  if (x.noDates) setup = null; else if (!setup) { const t = x.terms.findIndex((y, i) => !y.weeks.length && !later.has(x.id + i)); if (t >= 0) startSetup(s, x, t); }
  const { nums, dues } = marks(s, x);
  const rowHTML = (w, ti, wi) => {
    const on = isOpen(x, ti, wi), l = `terms.${ti}.weeks`, p = `${l}.${wi}`, what = w.date ? `the week of ${monthDay(w.date)}` : x.noDates ? esc(rowName(s, x, ti, wi)) : 'this week', { num, same } = nums[ti][wi];
    return `<div class="erow wk ${w.kind === 'off' ? 'off' : ''} ${on ? 'open' : ''}" data-l="${l}" data-i="${wi}" ${w.kind === 'off' ? '' : `data-rlp="${p}.readings"`}><button class="grip" data-grip draggable="true" aria-label="Move ${what} (drag, or ↑ ↓)" title="Drag to move (or focus and press ↑ ↓)">${GRIP}</button><span class="wn2">${same ? '' : esc(numText(x, num))}</span>
      <button type="button" class="whit" data-act="wopen" aria-expanded="${on}">${summary(s, x, w, dues[ti][wi], on)}</button>
      <button type="button" class="more" data-act="more" data-what="week" aria-haspopup="menu" aria-label="More for ${what}: add, duplicate, delete" title="Add above or below, duplicate, delete">${MORE}</button>
      ${on ? weekForm(s, x, w, p) : ''}${INS('week')}</div>`;
  };
  return `<div class="wset" id="schSet" ${settings ? '' : 'hidden'}>${field('Section title', '__title', x.title, { wide: true })}${field('Note beside the heading', 'lede', x.lede, { wide: true, area: true, rows: 2 })}
      ${colsForm(s, x)}
      <div class="fld"><span>Numbers</span><div class="seg" role="group" aria-label="Numbers">${(x.noDates ? [['off', 'Off'], ['term', 'On']] : [['off', 'Off'], ['term', 'By term'], ['year', 'Through the year']]).map(([k, t]) => `<button type="button" data-act="wnum" data-v="${k}" aria-pressed="${s.options.schedule.weeks === k || (x.noDates && k === 'term' && s.options.schedule.weeks === 'year')}">${t}</button>`).join('')}</div></div>${settings ? printForm(s, x) : ''}</div>
    ${x.terms.map((t, ti) => { const cs = t.weeks.filter((w) => w.kind !== 'off'), ds = t.weeks.flatMap((w) => [w.date, w.also]).filter(Boolean).sort(); return `<div class="wterm${x.noDates ? ' nd' : ''}${x.wday && !x.noDates ? ' wkday' : ''}"><div class="wth"><input class="wtn" data-p="terms.${ti}.name" value="${esc(t.name)}" placeholder="Name this term" aria-label="Term name"><span class="note">${x.noDates ? (t.weeks.length ? nWords(x, cs.length) : '') : cs.length ? `${cs.length} class${cs.length === 1 ? '' : 'es'}${ds.length ? `, ${monthDay(ds[0])} to ${monthDay(ds.at(-1))}` : ''}` : ''}</span>${x.noDates ? '' : `<button type="button" class="b sm" data-act="dates" data-i="${ti}" aria-expanded="${setup?.t === ti}" title="First class, days, weeks and breaks">Dates…</button>`}<button type="button" class="more" data-act="termmore" data-i="${ti}" aria-haspopup="menu" aria-label="More for ${esc(t.name || 'this term')}">${MORE}</button></div>
      ${setup?.t === ti ? setForm(t) : ''}${x.noDates && !t.weeks.length ? `<div class="wset mk"><label class="fld"><span>How many ${esc(plural(low(x)))}?</span><input type="number" min="1" max="60" value="12" data-mk="${ti}"></label><button type="button" class="b sm pri" data-act="mkrows" data-i="${ti}">Make them</button></div>` : ''}<div class="wrows">${t.weeks.map((w, wi) => rowHTML(w, ti, wi)).join('')}</div>${addBtn(`terms.${ti}.weeks`, 'week', wordOf(x))}</div>`; }).join('')}
    <button type="button" class="b sm" data-act="addterm">+ Term</button>
    <p class="hint">Click ${esc(a(low(x)))} to edit it; ↑ ↓ go from one to the next, and <b>Enter</b> in a topic opens the next one. ${x.noDates ? `An assignment due by “${esc(wordOf(x))} 3” is shown there, whatever that ${esc(low(x))} comes to be about. <b>Settings</b> has the columns.</p>` : `Moving a week moves what’s in it: the dates, and weeks with no class, stay where they are. For a class that meets more than once a week, each meeting has a row. <b>Settings</b> has the columns.</p>`}`;
}
// (due dates follow their classes in a course used again, until they've been settled; else they're kept)
function startSetup(s, x, t) { setup = { sec: x.id, t, follow: !!s.options.from, dues: duesOf(s, x, t).length, ...termOfRows(x.terms[t].weeks, meetsOf(s.offering).filter((m) => !/hours/i.test(m.kind || '')).map((m) => m.time).join(', ')) }; }
// Labs and tutorials on days of their own: an empty class made on one is that kind.
function kindByDay(s, weeks) {
  const l = meetsOf(s.offering).map((m) => ({ k: /\blab/i.test(m.kind || '') ? 'lab' : /tutorial|discussion|section|recitation/i.test(m.kind || '') ? 'disc' : /hours/i.test(m.kind || '') ? '' : 'class', d: daysIn(m.time) })).filter((m) => m.k);
  if (l.length < 2) return;
  for (const w of weeks) if (w.date && (w.kind || 'class') === 'class' && !w.topic && !(w.readings || []).length) { const m = l.filter((y) => y.d.includes(DAYS.indexOf(weekday(w.date)))); if (m.length && m.every((y) => y.k !== 'class')) w.kind = m[0].k; }
}

// ---- what the buttons and fields do --------------------------------------------------------------
export function wireSchedule(host, s, x, onChange, put, gone) {
  const pr = wirePrint(host, s, x, onChange), co = wireCols(host, s, x, onChange);
  const cur = () => open && x.terms[open.ti].weeks[open.wi];
  const wk = (ti, wi) => `[data-l="terms.${ti}.weeks"][data-i="${wi}"]`;
  const look = (focus) => onChange({ look: true, focus });
  const field1 = () => (matchMedia('(hover: none)').matches ? `${wk(open.ti, open.wi)} > .whit` : `${wk(open.ti, open.wi)} .wf [data-p$=".topic"], ${wk(open.ti, open.wi)} .wf [data-p$=".speaker"]`);
  // Open or close a week without the row under the pointer jumping.
  const show = (ti, wi) => {
    const el = host.querySelector(wk(ti, wi)), y = el?.getBoundingClientRect().top;
    if (isOpen(x, ti, wi)) { open = null; pick = null; look(`${wk(ti, wi)} > .whit`); } else { openAt(x, ti, wi); look(field1()); }
    const n = host.querySelector(wk(ti, wi)); if (!n) return;
    if (y != null) host.scrollTop += n.getBoundingClientRect().top - y;
    n.scrollIntoView({ block: 'nearest' });
  };
  // The rows' own lines, after typing in a field.
  const paint = () => {
    const { nums, dues } = marks(s, x);
    host.querySelectorAll('.erow.wk').forEach((r) => {
      const ti = +r.dataset.l.split('.')[1], wi = +r.dataset.i, w = x.terms[ti]?.weeks[wi]; if (!w) return;
      r.querySelector(':scope > .wn2').textContent = nums[ti][wi].same ? '' : numText(x, nums[ti][wi].num);
      r.querySelector(':scope > .whit').innerHTML = summary(s, x, w, dues[ti][wi], isOpen(x, ti, wi));
    });
  };
  const stay = () => `${wk(open.ti, open.wi)} [data-act="pick"]`;
  const makeNew = () => {
    const name = (pick.name || '').trim(); if (!name) { host.querySelector('[data-n="name"]').focus(); return; }
    let A = table(s);
    if (!A) { A = { id: 'assignments', kind: 'assignments', title: 'Assignments', note: '', groups: [] }; while (s.sections.some((y) => y.id === A.id)) A.id += '2'; s.sections.splice(s.sections.indexOf(x), 0, A); }
    if (!A.groups.length) A.groups.push({ name: '', weight: '', items: [] });
    const it = { name, due: '', dates: [], weight: readWeight(pick.weight, inPoints(A)), seq: true, star: false, sub: false };
    if (x.noDates) setNum(x, it, numOf(s, x, cur())); else if (pick.date) setDue(s, it, pick.date);
    (A.groups[pick.g] || A.groups.at(-1)).items.push(it);
    const u = !x.noDates && pick.date && under(x, pick.date), here = u && u === cur(); pick = null;
    if (x.noDates) return onChange({ focus: stay(), undo: stay(), toast: `${name} added, and to Assignments.` });
    onChange({ focus: stay(), undo: stay(), toast: !it.dates.length ? `${name} added to Assignments. It needs a due date to be in the schedule.` : here ? `${name} added, and to Assignments.` : u ? `${name} added: due ${nice(it.dates[0])}, so it’s under ${monthDay(u.date)}.` : `${name} added to Assignments. It’s due before the first class, so it isn’t in the schedule.` });
  };
  const click = (act, b) => {
    const i = +b.dataset.i, w = cur();
    if (act === 'cdates') { open = null; pick = null; setup = null; }
    if (pr.click(act, b) || co.click(act, b)) return true;
    if (act === 'mkrows') {
      const n = Math.max(1, Math.min(60, +host.querySelector(`[data-mk="${i}"]`).value || 12)); x.terms[i].weeks.push(...Array.from({ length: n }, () => ({ date: '', kind: 'class', topic: '', readings: [] })));
      onChange({ focus: `${wk(i, 0)} > .whit`, toast: `${nWords(x, n)} made.`, undo: '[data-act="mkrows"]' }); return true;
    }
    if (act === 'wopen') { const r = b.closest('.erow'); show(+r.dataset.l.split('.')[1], +r.dataset.i); return true; }
    if (act === 'wdone') { show(open.ti, open.wi); return true; }
    if (act === 'wnext' || act === 'wprev') {
      const all = x.terms.flatMap((t, ti) => t.weeks.map((_, wi) => [ti, wi])), k = all.findIndex(([a, c]) => a === open.ti && c === open.wi) + (act === 'wnext' ? 1 : -1);
      if (all[k]) { openAt(x, ...all[k]); look(field1()); host.querySelector(wk(...all[k])).scrollIntoView({ block: 'nearest' }); } return true;
    }
    if (act === 'schset') { settings = !settings; look('[data-act="schset"]'); return true; }
    if (act === 'wnum') { s.options.schedule.weeks = b.dataset.v; onChange({ focus: `[data-act="wnum"][data-v="${b.dataset.v}"]` }); return true; }
    if (act === 'also') {
      if (!w.date) { onChange({ look: true, focus: `${wk(open.ti, open.wi)} [data-p$=".date"]`, toast: 'Give it a first date, then a second.' }); return true; }
      const d = new Date(w.date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 7); w.also = d.toISOString().slice(0, 10);
      onChange({ focus: `${wk(open.ti, open.wi)} [data-p$=".also"]` }); return true;
    }
    if (act === 'alsodel') { delete w.also; onChange({ focus: `${wk(open.ti, open.wi)} [data-act="also"]` }); return true; }
    if (act === 'tba') { w.tba = !w.tba; if (!w.tba) delete w.tba; onChange({ focus: `${wk(open.ti, open.wi)} [data-act="tba"]` }); return true; }
    // assignments
    if (act === 'pick') { pick = {}; look('.pk .pi'); return true; }
    if (act === 'pickno') { pick = null; look(stay()); return true; }
    if (act === 'picknew') {
      const gs = table(s)?.groups || [], nm = (x.terms[open.ti].name || '').trim().split(/\s+/)[0].toLowerCase(), g = nm ? gs.findIndex((y) => (y.name || '').toLowerCase().includes(nm)) : -1;
      pick = { new: true, name: '', date: w.date || '', weight: '', g: g < 0 ? Math.max(0, gs.length - 1) : g }; look('.pk [data-n="name"]'); return true;
    }
    if (act === 'pickok') {
      const it = itemAt(s, b.dataset.k), was = !x.noDates && scheduled(x, it) && it.dates[0];
      if (x.noDates) { setNum(x, it, numOf(s, x, w)); pick = null; onChange({ focus: `[data-duen="${b.dataset.k}"]`, toast: `${plain(it.name)} is due by the end of ${wordOf(x)} ${numOf(s, x, w)}.`, undo: stay() }); return true; }
      if (!w.date) { pick = null; onChange({ look: true, focus: `${wk(open.ti, open.wi)} [data-p$=".date"]`, toast: 'Give this week a date first.' }); return true; }
      setDue(s, it, w.date); pick = null;
      onChange({ focus: `[data-due="${b.dataset.k}"]`, toast: `${plain(it.name)} is due ${nice(w.date)}${was ? `. It was ${nice(was)}` : ''}.`, undo: stay() }); return true;
    }
    if (act === 'newok') { makeNew(); return true; }
    if (act === 'duedel') { const it = itemAt(s, b.dataset.k); it.seq = false; onChange({ focus: stay(), undo: stay(), toast: `${plain(it.name)} is off the schedule. It’s still in Assignments, due ${it.dates?.length ? nice(it.dates[0]) : it.due}.` }); return true; }
    // a term
    if (act === 'dates') { if (setup?.t === i) { if (!x.terms[i].weeks.length) later.add(x.id + i); setup = null; } else { open = null; startSetup(s, x, i); } look(setup ? '[data-s="first"]' : `[data-act="dates"][data-i="${i}"]`); return true; }
    if (act === 'setno') { const t = setup.t; if (!x.terms[t].weeks.length) later.add(x.id + t); setup = null; look(`[data-act="dates"][data-i="${t}"]`); return true; }
    if (act === 'setday') { const d = +b.dataset.d; setup.days = setup.days.includes(d) ? setup.days.filter((y) => y !== d) : [...setup.days, d]; b.setAttribute('aria-pressed', String(setup.days.includes(d))); host.querySelector('[data-sum]').innerHTML = sumHTML(x.terms[setup.t]); return true; }
    if (act === 'brkadd') { setup.breaks.push({ name: '', from: '', to: '' }); look(`[data-b="${setup.breaks.length - 1}.name"]`); return true; }
    if (act === 'brkdel') { setup.breaks.splice(i, 1); look('[data-act="brkadd"]'); return true; }
    if (act === 'setok') {
      const p = planOf(), t = x.terms[setup.t], ti = setup.t; if (!p.some((y) => !y.off)) { host.querySelector(setup.first ? '[data-act="setday"]' : '[data-s="first"]').focus(); return true; }
      const mv = setup.follow ? duesOf(s, x, ti) : [], from = datesIn(t.weeks);
      const had = t.weeks.length, { undated } = keepWeek(x, () => applyPlan(t.weeks, p)); setup = null; kindByDay(s, t.weeks);
      const old = mv.map(({ it }) => it.dates.join()); for (const { it } of mv) redate(it, (d) => moveDate(d, stillIn(from, [t])), s.offering.startYear, s.offering.fullYear !== false);
      const n = mv.filter(({ it }, k) => it.dates.join() !== old[k]).length;
      const c = p.filter((y) => !y.off);
      onChange({ focus: `${wk(ti, 0)} > .whit`, undo: `[data-act="dates"][data-i="${ti}"]`, toast: `${had ? 'Dates set' : `${c.length} class${c.length === 1 ? '' : 'es'} made`}: ${monthDay(c[0].date)} to ${monthDay(c.at(-1).date)}.${undated ? ` ${undated} at the end without a date.` : ''}${n ? ` ${n} due date${n === 1 ? '' : 's'} moved too.` : ''}` });
      return true;
    }
    if (act === 'addterm') { x.terms.push({ name: x.terms.length ? 'Winter Term' : 'Fall Term', weeks: [] }); setup = null; later.delete(x.id + (x.terms.length - 1)); if (!x.noDates) startSetup(s, x, x.terms.length - 1); onChange({ focus: x.noDates ? `[data-mk="${x.terms.length - 1}"]` : '[data-s="first"]' }); return true; }
    if (act === 'termmore') {
      popup(b, [...(x.noDates ? [] : [{ label: 'Dates…', run: () => click('dates', b) }]), { label: 'Delete term', danger: true, run: () => {
        const [t] = x.terms.splice(i, 1); open = null; setup = null; later.clear(); x.terms.forEach((y, k) => { if (!y.weeks.length) later.add(x.id + k); });
        onChange({ focus: '[data-act="addterm"]', toast: `${t.name || 'The term'}${t.weeks.length ? ` and its ${nWords(x, t.weeks.length)}` : ''} deleted.`, undo: `[data-p="terms.${i}.name"]` });
      } }]); return true;
    }
    if (act === 'more' && b.dataset.what === 'week') { weekMenu(b); return true; }
    return false;
  };
  const remove = (l, i) => {
    const ti = +l.split('.')[1], A = x.terms[ti].weeks, w = A[i], name = x.noDates ? rowName(s, x, ti, i) : w.date ? `Week of ${monthDay(w.date)}` : wordOf(x); keepWeek(x, () => A.splice(i, 1));
    const after = w.date && A.slice(i).some((y) => y.kind !== 'off');
    gone(l, i, name === 'No date' ? wordOf(x) : name, after ? [{ label: 'Move later classes up a date', run: () => { keepWeek(x, () => closeGap(A, i, { date: w.date, also: w.also })); onChange({ focus: `[data-l="${l}"][data-i="${Math.min(i, A.length - 1)}"] > [data-grip]`, toast: 'The later classes moved up a date.', undo: `[data-l="${l}"][data-i="0"] > [data-grip]` }); } }] : []);
  };
  const weekMenu = (b) => {
    const r = b.closest('.erow'), l = r.dataset.l, i = +r.dataset.i, A = x.terms[+l.split('.')[1]].weeks;
    const move = (to) => { to = keepWeek(x, () => moveWeek(A, i, to)); if (to !== i) onChange({ focus: `[data-l="${l}"][data-i="${to}"] > .more`, flash: `[data-l="${l}"][data-i="${to}"]` }); };
    const copy = () => { const c = JSON.parse(JSON.stringify(A[i])); for (const q of c.readings || []) delete q.id; return c; };
    popup(b, [{ label: `Add ${a(low(x))} above`, run: () => put(l, i, 'week') }, { label: `Add ${a(low(x))} below`, run: () => put(l, i + 1, 'week') }, { label: 'Duplicate', run: () => put(l, i + 1, 'week', copy()) },
      ...(i > 0 ? [{ label: 'Move up', run: () => move(i - 1) }] : []), ...(i < A.length - 1 ? [{ label: 'Move down', run: () => move(i + 1) }] : []), { label: 'Delete', danger: true, run: () => remove(l, i) }]);
  };
  const input = (el) => {
    if (pr.input(el) || co.input(el)) return true;
    if (el.dataset.mk != null) return true;
    if (el.dataset.duen) return true;
    if (el.dataset.n) { pick[el.dataset.n] = el.dataset.n === 'g' ? +el.value : el.value; return true; }
    if (el.dataset.s) { setup[el.dataset.s] = el.type === 'checkbox' ? el.checked : el.value; } else if (el.dataset.b) { const [k, f] = el.dataset.b.split('.'); setup.breaks[k][f] = el.value; } else if (!el.dataset.due) return false;
    if (!el.dataset.due) { host.querySelector('[data-sum]').innerHTML = sumHTML(x.terms[setup.t]); return true; }
    if (el.value) { const it = itemAt(s, el.dataset.due); setDue(s, it, el.value); el.parentElement.querySelector('[data-dn]').textContent = moved(x, cur(), el.value); paint(); onChange({ soft: true, key: 'due:' + el.dataset.due }); }
    return true;
  };
  const change = (el) => {
    if (co.change(el)) return true;
    if (el.dataset.duen) { const it = itemAt(s, el.dataset.duen); setNum(x, it, el.value); onChange({ focus: `[data-duen="${el.dataset.duen}"], ${stay()}`, toast: `${plain(it.name)} is due by the end of ${wordOf(x)} ${el.value}.`, undo: stay() }); return true; }
    return el.dataset.mk != null;
  };
  const key = (e) => {
    const t = e.target;
    if (pr.key(e) || co.key(e)) return true;
    if (e.key === 'Enter' && t.dataset.mk != null) { e.preventDefault(); return click('mkrows', t.closest('.mk').querySelector('button')); }
    if (e.key === 'Enter' && t.dataset.n === 'name') { e.preventDefault(); makeNew(); return true; }
    if (e.key === 'Enter' && !e.isComposing && open && t.matches('.wf input[data-p$=".topic"], .wf input[data-p$=".speaker"]')) { e.preventDefault(); click('wnext', t); return true; }
    if (e.key === 'Escape') {
      if (pick) { e.preventDefault(); pick = null; look(stay()); return true; }
      if (t.closest('.wset') && setup) { e.preventDefault(); return click('setno', t); }
      if (open && t.closest('.erow.wk.open')) { e.preventDefault(); show(open.ti, open.wi); return true; }
    }
    if (/^Arrow(Up|Down)$/.test(e.key) && t.matches('.whit')) { e.preventDefault(); const l = [...host.querySelectorAll('.whit')]; l[l.indexOf(t) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus(); return true; }
    return false;
  };
  const alsoPaint = () => { const n = host.querySelector('[data-also]'), w = cur(); if (n && w) n.innerHTML = alsoNote(x, w); };
  return { click, input, change, key, paint: () => { paint(); alsoPaint(); pr.paint(); }, remove };
}
export const openWeek = (x, at) => { const [ti, wi] = at.split('.').map(Number); openAt(x, ti, wi); };
