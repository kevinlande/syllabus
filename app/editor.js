// The editor: a form for the chosen section, beside the pages.
//   drawEditor(host, s, secId, onChange)   onChange({ soft }) after every edit (soft: typing,
//                                          the form stays; otherwise the form is drawn again).
// Fields name their place in the data with data-p (a path from the section, or from the
// syllabus for the header: "offering.instructor.name"); rows that can move or go carry data-l
// (their list's path) and data-i. Every row has a handle: drag it, or focus it and use ↑/↓.

import { esc, readDue, dueLabel, looksDated, monthDay, readingText, plain, splitAt } from './model.js?v=2026-12-21.02';
import { moveWeek, insertWeek, closeGap, nextDate, weekly, meetingsAWeek, firstClass } from './weeks.js?v=2026-12-21.02';
import { readingOf, YORK_SCALE } from './import.js?v=2026-12-21.02';
import { richEditor } from './rich.js?v=2026-12-21.02';

const KINDS = { class: 'Class', prep: 'Preparation', talk: 'Talk', inclass: 'In class (presentations…)', off: 'No class' };
const BLOCKS = { h2: 'Heading', h3c: 'Centred heading', h3: 'Subheading', h4: 'Small heading', p: 'Paragraph', li: 'List item', tip: 'Tip (boxed)' };
const GRIP = '<svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></g></svg>';
export const ICON = {
  eye: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  note: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  noteOn: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  small: '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>',
  aside: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M4 13l2.5-7h11L20 13v6H4z"/></svg>',
  linden: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  grip: GRIP_SMALL(),
};
function GRIP_SMALL() { return '<svg width="10" height="14" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></g></svg>'; }
export const LINDEN = 'https://kevinlande.github.io/linden/';
export const lindenLink = (key) => LINDEN + '#open=' + encodeURIComponent(key);
// The note under a reading (open: a field; closed: its first line, if it has one). Never printed.
export function noteHTML(r, p, open, label) {
  if (open) return `<div class="rnote"><textarea data-p="${esc(p)}.note" data-t="note" rows="2" aria-label="Your note on ${esc(label)}, only for you" placeholder="A note for yourself: why it’s here, what to assign, what students said…">${esc(r.note || '')}</textarea><div class="nh"><span>Only you see this. Never printed.</span><button type="button" class="lnk" data-act="notedone">Done</button></div></div>`;
  return r.note ? `<button type="button" class="nline" data-act="note" data-np="${esc(p)}" title="Your note (never printed): click to edit">${ICON.small}<span>${esc(r.note)}</span></button>` : '';
}
let openNote = null;   // the path of the reading whose note is open
export const setOpenNote = (p) => { openNote = p; };
const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';

// ---- paths -------------------------------------------------------------------------------
export function getAt(o, p) { for (const k of p.split('.')) { if (o == null) return undefined; o = o[k]; } return o; }
export function setAt(o, p, v) { const ks = p.split('.'), last = ks.pop(); for (const k of ks) o = o[k] ??= {}; o[last] = v; }

// ---- little builders ------------------------------------------------------------------------
let uid = 0;
const field = (label, p, v, { type = 'text', wide, ph = '', kind = '', area, rows = 3, hint } = {}) => {
  const id = 'f' + ++uid;
  const input = area
    ? `<textarea id="${id}" data-p="${esc(p)}" data-t="${kind}" rows="${rows}" placeholder="${esc(ph)}">${esc(v ?? '')}</textarea>`
    : `<input id="${id}" type="${type}" data-p="${esc(p)}" data-t="${kind}" value="${esc(v ?? '')}" placeholder="${esc(ph)}">`;
  return `<label class="fld${wide ? ' wide' : ''}" for="${id}"><span>${esc(label)}</span>${input}${hint ? `<small>${hint}</small>` : ''}</label>`;
};
const check = (label, p, v) => `<label class="chk"><input type="checkbox" data-p="${esc(p)}" data-t="bool" ${v ? 'checked' : ''}> ${esc(label)}</label>`;
const select = (label, p, v, opts) => { const id = 'f' + ++uid; return `<label class="fld" for="${id}"><span>${esc(label)}</span><select id="${id}" data-p="${esc(p)}">${Object.entries(opts).map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`; };
const MORE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg>';
// Rows with a name in ADDS can be added anywhere and duplicated: the ⋯ menu, and (with a mouse) a + between rows.
const ADDS = ['week', 'assignment', 'group', 'policy', 'item', 'grade'];
const row = (l, i, inner, cls = '', name = 'row') => `<div class="erow ${cls}" data-l="${esc(l)}" data-i="${i}"><button class="grip" data-grip draggable="true" aria-label="Move ${esc(name)} (drag, or ↑ ↓)" title="Drag to move (or focus and press ↑ ↓)">${GRIP}</button><div class="ebody">${inner}</div><button class="del" data-act="del" aria-label="Delete ${esc(name)}" title="Delete">${X}</button>${ADDS.includes(name) ? `<button class="more" data-act="more" data-what="${name}" aria-haspopup="menu" aria-label="More for this ${name}: add, duplicate" title="Add above or below, duplicate">${MORE}</button><button class="ins" data-act="ins" data-what="${name}" tabindex="-1" aria-hidden="true" title="Add ${name === 'assignment' || name === 'item' ? 'an' : 'a'} ${name} here"><span>+</span></button>` : ''}</div>`;
const addBtn = (l, what, label) => `<button class="b sm add" data-act="add" data-l="${esc(l)}" data-what="${what}">+ ${esc(label)}</button>`;
const weightText = (w) => (typeof w === 'number' ? w + '%' : w ?? '');
export const readingLine = (r) => (r.rec ? '[Rec] ' : '') + (r.a && r.t ? readingText(r).replace(/\*/g, '') : r.raw || '');

// A small menu beside a button: [{label, run}].
export function popup(btn, items) {
  document.querySelector('.sbmenu')?.remove();
  const m = document.createElement('div'); m.className = 'menu sbmenu'; m.setAttribute('role', 'menu');
  m.innerHTML = items.map((it, i) => it.head ? `<div class="mh">${esc(it.head)}</div>` : `<button type="button" role="${it.on != null ? 'menuitemradio' : 'menuitem'}" ${it.on != null ? `aria-checked="${!!it.on}"` : ''} data-i="${i}" ${it.danger ? 'class="danger"' : ''}>${it.on ? '✓ ' : ''}${esc(it.label)}${it.keys ? `<kbd>${esc(it.keys)}</kbd>` : ''}</button>`).join('');
  document.body.append(m);
  const b = btn.getBoundingClientRect();
  m.style.left = Math.max(8, Math.min(b.right - m.offsetWidth, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(b.bottom + 4, innerHeight - m.offsetHeight - 8)) + 'px';
  const close = (back) => { m.remove(); document.removeEventListener('pointerdown', out, true); if (back) btn.focus(); };
  const out = (e) => { if (!m.contains(e.target)) close(); };
  document.addEventListener('pointerdown', out, true);
  m.onclick = (e) => { const x = e.target.closest('[data-i]'); if (!x) return; close(); items[+x.dataset.i].run(); };
  m.onkeydown = (e) => {
    const bs = [...m.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); close(true); }
  };
  (m.querySelector('[aria-checked="true"]') || m.querySelector('button'))?.focus();
}

// ---- the forms ----------------------------------------------------------------------------
function header(s) {
  return `<div class="grid2">
    ${field('Course code', 'course.code', s.course.code, { ph: 'PHIL 1000' })}
    ${field('Course title', 'course.title', s.course.title, { ph: 'Introduction to Philosophy' })}
    ${field('Term', 'offering.term', s.offering.term, { ph: 'Full Year 2026-7', kind: 'term' })}
    ${field('University', 'course.institution', s.course.institution, { ph: 'York University' })}
    ${field('Course website', 'offering.website', s.offering.website, { type: 'url', wide: true, ph: 'https://…' })}
  </div>
  <h4 class="eh">Instructor</h4><div class="grid2">
    ${field('Name', 'offering.instructor.name', s.offering.instructor?.name, { ph: 'Prof. …' })}
    ${field('Email', 'offering.instructor.email', s.offering.instructor?.email, { type: 'email' })}
    ${field('Office and hours', 'offering.instructor.office', s.offering.instructor?.office, { wide: true })}
  </div>
  <h4 class="eh">Meetings</h4><div class="grid2">
    ${field('Day and time', 'offering.meetings.time', s.offering.meetings?.time, { ph: 'Wed 11:30-2:30 pm' })}
    ${field('Room', 'offering.meetings.room', s.offering.meetings?.room)}
  </div>
  <h4 class="eh">Footer</h4><div class="grid2">
    ${field('Syllabus dated', 'dated', s.dated, { type: 'date', hint: 'Printed at the foot of each page.' })}
  </div>`;
}

const mdHint = '**bold**, *italic*, [link text](https://…)';
function text(x) { return field('Text', 'text', x.text, { area: true, rows: 9, wide: true, hint: mdHint }); }
function list(x) {
  return `<div class="rows">${x.items.map((t, i) => row('items', i, field(`Item ${i + 1}`, `items.${i}`, t, { area: true, rows: 2, wide: true }), '', 'item')).join('')}</div>${addBtn('items', 'item', 'Item')}<p class="hint">Printed as (1) … (2) … after the heading. ${mdHint}.</p>`;
}

const CAL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>';
// Under an assignment: the due date as it was read, or what stops it from being one.
function dueNote(it) {
  if (it.dates?.length > 1 && it.seq) return `${esc(dueLabel(it))}. <span class="warnt">Only one date can go in the schedule.</span>`;
  if (it.dates?.length) return `Due ${esc(dueLabel(it))}`;
  if (looksDated(it.due)) return '<span class="warnt">Not read as a date: try “Oct 9” or “Nov 25 / Dec 2”.</span>';
  if (it.seq) return '<span class="warnt">Needs a date to go in the schedule.</span>';
  return '';
}

function assignments(x) {
  return `${field('Note beside the heading', 'note', x.note, { wide: true, ph: 'e.g. * = submitted on eClass' })}
  <div class="rows">${x.groups.map((g, gi) => row('groups', gi, `<div class="grp">
      <div class="grid2">${field('Group', `groups.${gi}.name`, g.name, { ph: 'e.g. Fall term, or Participation' })}${field('Group weight', `groups.${gi}.weight`, weightText(g.weight), { kind: 'weight', ph: 'e.g. 20%, or leave empty' })}</div>
      <div class="rows items">${g.items.map((it, ii) => row(`groups.${gi}.items`, ii, `<div class="itm">
        ${field('Assignment', `groups.${gi}.items.${ii}.name`, it.name)}
        <div class="duef">${field('Due', `groups.${gi}.items.${ii}.due`, it.due, { kind: 'due', ph: 'Oct 9, W 9am, Once' })}<button type="button" class="calb" data-act="cal" aria-label="Choose the due date in a calendar" title="Choose in a calendar">${CAL}</button><input type="date" class="calin" data-cal tabindex="-1" aria-hidden="true" value="${esc(it.dates?.[0] || '')}"></div>
        ${field('Weight', `groups.${gi}.items.${ii}.weight`, weightText(it.weight), { kind: 'weight', ph: '%, req' })}
        <div class="chks">${check('Due date in the schedule', `groups.${gi}.items.${ii}.seq`, it.seq)}${check('Marked *', `groups.${gi}.items.${ii}.star`, it.star)}${check('Indented', `groups.${gi}.items.${ii}.sub`, it.sub)}</div>
        <small class="readas" data-read>${dueNote(it)}</small>
      </div>`, 'sub', 'assignment')).join('')}</div>
      ${addBtn(`groups.${gi}.items`, 'assignment', 'Assignment')}
    </div>`, 'group', 'group')).join('')}</div>
  ${addBtn('groups', 'group', 'Group')}
  <p class="hint">An assignment with one date and “Due date in the schedule” is printed in the schedule’s Due column, in the week before it’s due. “Marked *” prints a star after its name; say what the star means in the note beside the heading. Each assignment’s instructions are a section of their own (+ Section › Assignment).</p>`;
}

function policies(x) {
  return `<div class="rows">${x.items.map((p, i) => row('items', i, `${field('Title', `items.${i}.title`, p.title, { ph: 'Late policy' })}${field('Text', `items.${i}.text`, p.text, { area: true, rows: 4, wide: true })}`, '', 'policy')).join('')}</div>
  ${addBtn('items', 'policy', 'Policy')}<p class="hint">A line starting “- ” is a list item. ${mdHint}. The York policy library comes in a later stage.</p>`;
}

function schedule(s, x) {
  return `${field('Note beside the heading', 'lede', x.lede, { wide: true, area: true, rows: 2 })}
  ${x.terms.map((t, ti) => `<div class="term">
    <div class="termh">${field('Term', `terms.${ti}.name`, t.name, { ph: 'Fall Term' })}<button class="b sm" data-act="weekly" data-i="${ti}" title="From the first week’s date: a week apart, or in the first week’s pattern if it has more than one meeting">Set dates weekly</button><button class="b sm" data-act="delterm" data-i="${ti}">Delete term</button></div>
    <div class="rows">${t.weeks.map((w, wi) => row(`terms.${ti}.weeks`, wi, week(w, `terms.${ti}.weeks.${wi}`), 'wk', 'week')).join('')}</div>
    ${addBtn(`terms.${ti}.weeks`, 'week', 'Week')}
  </div>`).join('')}
  <button class="b sm" data-act="addterm">+ Term</button>
  <p class="hint">Moving a week moves what happens in it; the dates, and weeks with no class, stay where they are. For a class that meets more than once a week, add a row for each meeting: they share a week number. Readings move between weeks by their handles (↑ ↓ past the first or last goes to the next week). Type or paste a reading as <i>Author, “Title” (year)</i>; Return adds another. Drag readings in from the sandbox on the right; the eye hides one from the page, the speech bubble keeps a note only you see.</p>`;
}
const wd = (iso) => (iso ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(iso + 'T12:00:00Z').getUTCDay()] : '');
function week(w, p) {
  const k = w.kind || 'class';
  const who = k === 'talk' ? `${field('Speaker', p + '.speaker', w.speaker)}${field('Affiliation', p + '.aff', w.aff)}${field('Talk title', p + '.talk', w.talk, { wide: true })}`
    : k === 'prep' ? field('Preparation for', p + '.speaker', w.speaker, { ph: 'speaker' }) : field('Topic', p + '.topic', w.topic, { wide: true });
  const rs = w.readings || [];
  return `<div class="wkf">
    ${field('Date' + (w.date ? ` (${wd(w.date)})` : ''), p + '.date', w.date, { type: 'date' })}${field('Second date', p + '.also', w.also, { type: 'date' })}
    ${select('Kind', p + '.kind', k, KINDS)}
    ${who}
    ${k === 'off' ? '' : `<div class="wide rdh"><span>Readings</span>${check('Reading TBA', p + '.tba', w.tba)}</div>
    <div class="rows rds wide" data-rl="${esc(p)}.readings">${rs.map((r, ri) => readingRow(r, `${p}.readings`, ri)).join('')}</div>
    <div class="wide rdfoot">${addBtn(`${p}.readings`, 'reading', 'Reading')}${rs.some((r) => r.hidden) ? `<span class="hidline">${rs.filter((r) => r.hidden).length} hidden: kept here, not printed</span>` : ''}</div>`}
  </div>`;
}

function readingRow(r, l, ri) {
  const p = `${l}.${ri}`, line = readingLine({ ...r, rec: false }), label = line || 'reading ' + (ri + 1);
  return row(l, ri, `<div class="rdf"><input type="text" data-p="${esc(p)}" data-t="reading" value="${esc(line)}" title="${esc(line)}" aria-label="Reading ${ri + 1}" placeholder="Author, “Title” (year)">${check('Rec.', `${p}.rec`, r.rec)}
    <span class="racts">${r.key ? `<a class="ic" href="${esc(lindenLink(r.key))}" target="_blank" rel="noopener" title="Open in Linden" aria-label="Open ${esc(label)} in Linden">${ICON.linden}</a>` : ''}
    <button type="button" class="ic ${r.note ? 'has' : ''}" data-act="note" data-np="${esc(p)}" aria-expanded="${openNote === p}" title="${r.note ? 'Your note' : 'Add a note'} (only you see it; never printed)" aria-label="${r.note ? 'Edit your note on' : 'Add a note to'} ${esc(label)}">${r.note ? ICON.noteOn : ICON.note}</button>
    <button type="button" class="ic ${r.hidden ? 'has' : ''}" data-act="rhide" aria-pressed="${!!r.hidden}" title="${r.hidden ? 'Hidden: kept here, not printed. Click to print it.' : 'Hide from the printed syllabus (it stays here)'}" aria-label="${r.hidden ? 'Show' : 'Hide'} ${esc(label)} on the page">${r.hidden ? ICON.eyeOff : ICON.eye}</button>
    <button type="button" class="ic" data-act="aside" title="Back to the readings sandbox" aria-label="Move ${esc(label)} back to the readings sandbox">${ICON.aside}</button></span></div>
    ${noteHTML(r, p, openNote === p, label)}`, 'rd' + (r.hidden ? ' hid' : ''), 'reading');
}

function scale(x) {
  const rows = x.rows || [];
  return `${field('Line above the scale', 'text', x.text, { wide: true, area: true, rows: 2, hint: mdHint })}
  <div class="rows">${rows.map((r, i) => row('rows', i, `<div class="sc">${field('Grade', `rows.${i}.0`, r[0])}${field('Range', `rows.${i}.1`, r[1])}${field('Meaning', `rows.${i}.2`, r[2])}</div>`, '', 'grade')).join('')}</div>
  ${addBtn('rows', 'grade', 'Grade')} <button class="b sm" data-act="york">Use York’s scale</button>`;
}

// Each assignment's instructions (and "Text with headings"): a rich text editor (rich.js).
function details(x, s) {
  const asg = x.kind === 'assignment';
  return `<div class="rtwrap" data-rich></div>
  ${asg ? `<div class="grid2 asgopts">${field('Heading above all the assignments', '__ahead', s.options.assignHeading, { ph: 'Assignment details', hint: 'Printed once, before the first assignment. Empty: none.' })}</div>` : ''}
  <p class="hint">${asg ? 'The assignment’s title is the section title above; export it on its own with PDF or HTML at the top. ' : ''}Write as in a word processor: <b>⌘B</b> bold, <b>⌘I</b> italic, <b>⌘K</b> link, <b>Tab</b> / <b>Shift-Tab</b> to indent a list item. Starting a paragraph with <code>#</code>, <code>##</code>, <code>-</code>, <code>1.</code>, <code>(a)</code> or <code>&gt;</code> and a space makes a heading, list or tip. Click a paragraph on the page to find it here.</p>`;
}

// ---- drawing and editing -------------------------------------------------------------------
// vctx (an offering with variants): { name, owns, setOwn(bool) }
export function drawEditor(host, s, secId, onChange, vctx) {
  const x = s.sections.find((y) => y.id === secId);
  if (!x) { host.innerHTML = '<p class="hint pad">Choose a section on the left.</p>'; return; }
  const root = x.kind === 'header' ? s : x;
  const titleF = x.kind === 'header' ? '' : field('Section title', '__title', x.title, { wide: true });
  const body = { header: () => header(s), text: () => text(x), list: () => list(x), assignments: () => assignments(x), policies: () => policies(x), schedule: () => schedule(s, x), scale: () => scale(x), details: () => details(x, s), assignment: () => details(x, s) }[x.kind]?.() || '<p class="hint">This section has no form yet.</p>';
  const vnote = !vctx ? '' : vctx.owns
    ? `<div class="vnote own">Only in <b>${esc(vctx.name)}</b>: edits here don’t change the other variants. <button class="b sm" data-act="share">Use the shared version</button></div>`
    : `<div class="vnote">Shared by every variant: edits here change them all. <button class="b sm" data-act="own">Make it ${esc(vctx.name)}’s own</button></div>`;
  host.innerHTML = `<div class="ehead"><h2>${esc(x.kind === 'header' ? 'Course and instructor' : x.title)}</h2>
    <button class="b sm" data-act="hide">${x.hidden ? 'Show on the page' : 'Hide on the page'}</button>
    ${x.kind === 'assignment' ? `<span class="xgrp" role="group" aria-label="Export this assignment"><button class="b sm" data-act="export" data-as="pdf" title="This assignment alone, ready to save as a PDF">PDF</button><button class="b sm" data-act="export" data-as="html" title="This assignment alone, as a web page (.html) for a course site">HTML</button><button class="b sm" data-act="export" data-as="moodle" aria-haspopup="menu" title="This assignment, ready to paste into Moodle (eClass)">Moodle <span aria-hidden="true">▾</span></button></span>` : ''}
    ${x.kind === 'header' ? '' : '<button class="b sm danger" data-act="delsec">Delete section</button>'}</div>
    ${vnote}${titleF}<div class="ef">${body}</div>`;
  host.dataset.sec = secId;
  const rw = host.querySelector('[data-rich]');
  if (rw) richEditor(rw, x, { label: x.kind === 'assignment' ? `${x.title || 'Assignment'}: instructions` : x.title || 'Text', onChange,
    split: x.kind === 'assignment' || x.kind === 'details' ? (i) => { const nx = splitAt(s, x, i); onChange({ go: nx.id, toast: `“${nx.title}” is now its own section${nx.blocks.length ? `, with the ${nx.blocks.length} block${nx.blocks.length === 1 ? '' : 's'} under it` : ''}.` }); } : null });

  const set = (el) => {
    const p = el.dataset.p, t = el.dataset.t;
    if (p === '__ahead') { s.options.assignHeading = el.value; return; }
    if (p === '__title') { x.title = el.value; document.querySelector(`#secList [data-sec="${CSS.escape(x.id)}"] .t`)?.replaceChildren(el.value || 'Untitled'); host.querySelector('.ehead h2').textContent = el.value; return; }
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (t === 'weight') { const m = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(v); v = m ? +m[1] : /^req/i.test(v.trim()) ? 'req' : v.trim(); }
    if (p.endsWith('.level')) v = +v;
    if (t === 'reading') {
      const old = getAt(root, p) || {}; const r = readingOf(v); v = { ...r, rec: r.rec || !!old.rec };
      for (const k of ['note', 'hidden', 'id', 'shelf']) if (old[k]) v[k] = old[k];
      if (old.key && old.a === v.a && String(old.y) === String(v.y)) { v.key = old.key; if (old.doi) v.doi = old.doi; }
    }
    if (el.type === 'date' && !v && p.endsWith('.also')) { const o = getAt(root, p.replace(/\.also$/, '')); delete o.also; return; }
    if (t === 'note' && !v.trim()) { const o = getAt(root, p.replace(/\.note$/, '')); delete o.note; return; }
    setAt(root, p, v);
    if (t === 'due') { const it = getAt(root, p.replace(/\.due$/, '')); it.dates = readDue(v, s.offering.startYear, s.offering.fullYear !== false).dates; }
    if (t === 'term') { const y = /(\d{4})/.exec(v); if (y) s.offering.startYear = +y[1]; s.offering.fullYear = /full|year|\d{4}\s*-\s*\d/i.test(v); }
  };
  const readAs = (el) => { const r = el.closest('.erow'), n = r?.querySelector('[data-read]'); if (n) n.innerHTML = dueNote(getAt(root, r.dataset.l)[+r.dataset.i]); };
  // After rows went: say so, with Undo (and more, for weeks). The keyboard goes to the row now in that place.
  const gone = (l, i, what, more = []) => {
    const left = (getAt(root, l) || []).length, at = Math.min(i, left - 1);
    onChange({ focus: left ? `[data-l="${l}"][data-i="${at}"] > [data-grip]` : `[data-act="add"][data-l="${l}"]`, toast: `${what} deleted.`, undo: `[data-l="${l}"][data-i="${i}"] > [data-grip]`, actions: more });
  };
  // A row put in at a place: a new one, or a copy.
  const put = (l, at, what, it) => {
    const A = getAt(root, l), first = what === 'assignment' ? ' input' : '';
    let msg = it ? 'Duplicated.' : '', undo = !!it;
    it ??= blank(what, A);
    if (what === 'week') {
      const r = insertWeek(A, at, it); at = r.at;
      if (r.shifted) { msg = `${it.date ? `Week added on ${monthDay(it.date)}` : 'Week added'}. The classes after it moved down a date.`; undo = true; }
    } else A.splice(at, 0, it);
    const sel = `[data-l="${l}"][data-i="${at}"]`;
    onChange({ focus: sel + first, flash: sel, ...(msg ? { toast: msg, undo: undo ? `[data-l="${l}"][data-i="${Math.max(0, at - 1)}"] > [data-grip]` : null } : {}) });
  };
  host.oninput = (e) => {
    const el = e.target.closest('[data-p]'); if (!el || el.tagName === 'SELECT' || el.type === 'checkbox') return;
    set(el); if (el.dataset.t === 'due') readAs(el);
    onChange({ soft: true, key: el.dataset.p });
  };
  host.onchange = (e) => {
    if (e.target.matches('[data-cal]')) {   // chosen in the calendar: written in the Due field, keeping a time
      const f = e.target.closest('.duef').querySelector('[data-t="due"]'); if (!e.target.value) return;
      const { rest } = readDue(f.value, s.offering.startYear, s.offering.fullYear !== false);
      const it = getAt(root, f.dataset.p.replace(/\.due$/, ''));
      f.value = monthDay(e.target.value) + (rest ? (rest.startsWith('(') ? ' ' : ', ') + rest : '');
      it.due = f.value; it.dates = [e.target.value]; readAs(f);
      return onChange({ soft: true, key: f.dataset.p });
    }
    const el = e.target.closest('[data-p]'); if (!el) return;
    if (el.tagName === 'SELECT' || el.type === 'checkbox') { set(el); if (el.type === 'checkbox') readAs(el); onChange({ soft: el.type === 'checkbox', focus: `[data-p="${el.dataset.p}"]` }); }
    // The weekday beside the date, in place: drawing the form again would interrupt typing a date.
    else if (el.type === 'date' && /\.date$/.test(el.dataset.p)) { const l = el.closest('.fld')?.querySelector('span'); if (l) l.textContent = 'Date' + (el.value ? ` (${wd(el.value)})` : ''); }
  };
  // Readings: Return adds one after; pasting several lines adds one each.
  const readingList = (el) => { const p = el.dataset.p, i = +p.split('.').pop(); return { lp: p.slice(0, p.lastIndexOf('.')), i }; };
  if (host._rk) host.removeEventListener('keydown', host._rk);   // (drawn again and again on one host)
  host._rk = (e) => {
    if (e.key === 'Escape' && e.target.dataset?.t === 'note') { e.preventDefault(); const np = openNote; openNote = null; return onChange({ focus: `[data-np="${np}"]`, look: true }); }
    const el = e.target.closest('[data-t="reading"]'); if (!el || e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault(); const { lp, i } = readingList(el); getAt(root, lp).splice(i + 1, 0, { raw: '', rec: false });
    onChange({ focus: `[data-p="${lp}.${i + 1}"]` });
  };
  host.addEventListener('keydown', host._rk);

  host.onpaste = (e) => {
    const el = e.target.closest('[data-t="reading"]'); if (!el) return;
    const lines = (e.clipboardData?.getData('text') || '').split(/\r?\n/).map((l) => l.replace(/^\s*[•*\-–]\s*/, '').trim()).filter(Boolean);
    if (lines.length < 2) return;
    e.preventDefault(); const { lp, i } = readingList(el), l = getAt(root, lp);
    const keep = el.value.trim() ? 1 : 0;
    l.splice(i + keep, keep ? 0 : 1, ...lines.map(readingOf));
    onChange({ focus: `[data-p="${lp}.${i + keep + lines.length - 1}"]` });
  };
  host.onclick = (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const act = b.dataset.act, r = b.closest('.erow');
    if (act === 'own' || act === 'share') {
      if (act === 'share' && !confirm(`Use the shared version of “${x.kind === 'header' ? 'Course and instructor' : x.title}” in ${vctx.name}? Its own changes here are dropped (⌘Z brings them back).`)) return;
      return vctx.setOwn(act === 'own');
    }
    if (act === 'hide') { x.hidden = !x.hidden; return onChange({ focus: '[data-act="hide"]' }); }
    if (act === 'note') { const np = b.dataset.np; openNote = openNote === np ? null : np; return onChange({ focus: openNote ? `[data-p="${np}.note"]` : null, look: true }); }
    if (act === 'notedone') { const np = openNote; openNote = null; return onChange({ look: true, focus: `[data-np="${np}"]` }); }
    if (act === 'cal') { const c = b.parentElement.querySelector('[data-cal]'); try { c.showPicker(); } catch { b.parentElement.querySelector('[data-t="due"]').focus(); } return; }
    if (act === 'ins' && r) return put(r.dataset.l, +r.dataset.i + 1, b.dataset.what);
    if (act === 'more' && r) {
      const l = r.dataset.l, i = +r.dataset.i, what = b.dataset.what, it = getAt(root, l)[i];
      const copy = () => { const c = JSON.parse(JSON.stringify(it)); for (const q of c?.readings || []) delete q.id; return c; };
      return popup(b, [{ label: `Add ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} above`, run: () => put(l, i, what) }, { label: `Add ${/^[aeiou]/.test(what) ? 'an' : 'a'} ${what} below`, run: () => put(l, i + 1, what) }, { label: 'Duplicate', run: () => put(l, i + 1, what, copy()) }]);
    }
    if ((act === 'rhide' || act === 'aside') && r) {
      const l = getAt(root, r.dataset.l), i = +r.dataset.i, it = l[i];
      if (act === 'rhide') { it.hidden = !it.hidden; if (!it.hidden) delete it.hidden; return onChange({ focus: `[data-l="${r.dataset.l}"][data-i="${i}"] [data-act="rhide"]` }); }
      if (!s.pool) return;
      l.splice(i, 1); s.pool.unshift(it); openNote = null;
      return onChange({ toast: `${it.a || it.raw || 'The reading'} is back in the sandbox.`, focus: l.length ? `[data-l="${r.dataset.l}"][data-i="${Math.min(i, l.length - 1)}"] > [data-grip]` : `[data-act="add"][data-l="${r.dataset.l}"]` });
    }
    if (act === 'delsec') { s.sections.splice(s.sections.indexOf(x), 1); return onChange({ removed: true, focus: '[data-act="hide"]', toast: `“${x.title || 'Untitled'}” deleted${vctx ? ' from every variant' : ''}.`, undo: '[data-act="hide"]', undoTo: x.id }); }
    if (act === 'del' && r) {
      const l = r.dataset.l, i = +r.dataset.i, A = getAt(root, l), [w] = A.splice(i, 1);
      if (/\.weeks$/.test(l)) {
        const later = w.date && A.slice(i).some((y) => y.kind !== 'off');
        return gone(l, i, w.date ? `Week of ${monthDay(w.date)}` : 'Week', later ? [{ label: 'Move later classes up a date', run: () => { closeGap(A, i, { date: w.date, also: w.also }); onChange({ focus: `[data-l="${l}"][data-i="${Math.min(i, A.length - 1)}"] > [data-grip]`, toast: 'The later classes moved up a date.', undo: `[data-l="${l}"][data-i="0"] > [data-grip]` }); } }] : []);
      }
      const name = b.getAttribute('aria-label').replace(/^Delete /, '');
      return gone(l, i, name[0].toUpperCase() + name.slice(1));
    }
    if (act === 'add') {
      let l = getAt(root, b.dataset.l); if (!l) { l = []; setAt(root, b.dataset.l, l); }
      l.push(blank(b.dataset.what, l));
      const sel = b.dataset.what === 'reading' ? `[data-p="${b.dataset.l}.${l.length - 1}"]` : `[data-l="${b.dataset.l}"][data-i="${l.length - 1}"]`;
      onChange({ focus: sel }); return;
    }
    if (act === 'addterm') { x.terms.push({ name: x.terms.length ? 'Winter Term' : 'Fall Term', weeks: [] }); return onChange({ focus: `[data-p="terms.${x.terms.length - 1}.name"]` }); }
    if (act === 'delterm') { const t = x.terms[+b.dataset.i]; x.terms.splice(+b.dataset.i, 1); return onChange({ focus: '[data-act="addterm"]', toast: `${t.name || 'The term'}${t.weeks.length ? ` and its ${t.weeks.length} week${t.weeks.length === 1 ? '' : 's'}` : ''} deleted.`, undo: `[data-p="terms.${b.dataset.i}.name"]` }); }
    if (act === 'weekly') {
      const t = x.terms[+b.dataset.i], first = firstClass(t.weeks);
      if (!first) { alert('Give the first week a date first.'); return; }
      const k = meetingsAWeek(t.weeks);
      weekly(t);
      return onChange({ focus: `[data-act="weekly"][data-i="${b.dataset.i}"]`, toast: k > 1 ? `Dated ${k} meetings a week, as in the first week, from ${monthDay(first)}.` : `Dated a week apart, from ${monthDay(first)}.`, undo: `[data-act="weekly"][data-i="${b.dataset.i}"]` });
    }
    if (act === 'york') { x.rows = YORK_SCALE.map((r) => [...r]); return onChange({ focus: '[data-act="york"]' }); }
  };
  // Weeks swap what happens in them and keep their dates (weeks.js); anything else moves as it is.
  rowMoves(host, (fl, from, tl, to) => {
    const A = getAt(root, fl);
    if (/\.weeks$/.test(fl) && fl === tl) {
      to = moveWeek(A, from, to); if (to === from) return;
    } else {
      let B = getAt(root, tl); if (!B) { B = []; setAt(root, tl, B); }
      const [it] = A.splice(from, 1); B.splice(to, 0, it);
      if (/\.readings$/.test(tl)) { const w = getAt(root, tl.replace(/\.readings$/, '')); if (w.tba) w.tba = false; }
    }
    onChange({ focus: `[data-l="${tl}"][data-i="${to}"] > [data-grip]` });
  });
}

export { weekly };

function blank(what, l) {
  if (what === 'item') return '';
  if (what === 'reading') return { raw: '', rec: false };
  if (what === 'assignment') return { name: '', due: '', dates: [], weight: '', seq: false, star: false, sub: false };
  if (what === 'group') return { name: '', weight: '', items: [] };
  if (what === 'policy') return { title: '', text: '' };
  if (what === 'grade') return ['', '', ''];
  if (what === 'block') return { t: 'p', text: '' };
  if (what === 'week') {
    const date = nextDate(l);
    return { date, kind: 'class', topic: '', readings: [] };
  }
  return {};
}

// Drag a row by its handle within its list, or a reading into another week (or ↑/↓ on the
// focused handle; a reading past either end of its week goes to the week before or after).
let drag = null;
// The reading being dragged out of the editor (for the sandbox to take): { l, i } or null.
export const editorDrag = () => (drag && /\.readings$/.test(drag.dataset.l) ? { l: drag.dataset.l, i: +drag.dataset.i } : null);
function rowMoves(host, move) {
  const isRd = (l) => /\.readings$/.test(l || '');
  const clear = () => host.querySelectorAll('.dropb,.dropa,.dropin').forEach((x) => x.classList.remove('dropb', 'dropa', 'dropin'));
  host.ondragstart = (e) => {
    const g = e.target.closest('[data-grip]'); if (!g) return;
    const r = g.closest('.erow'); drag = r;
    e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '');
    try { e.dataTransfer.setDragImage(r, 16, 16); } catch { /* fine */ }
    r.classList.add('dragging');
  };
  const target = (e) => {
    if (!drag) return null;
    let r = e.target.closest('.erow');
    while (r && !(r.dataset.l === drag.dataset.l || (isRd(drag.dataset.l) && isRd(r.dataset.l)))) {
      if (isRd(drag.dataset.l) && r.classList.contains('wk') && r.querySelector('[data-rl]')) return { week: r };
      r = r.parentElement.closest('.erow');
    }
    if (!r || r === drag || drag.contains(r)) return null;
    const box = r.getBoundingClientRect();
    return { r, after: e.clientY > box.top + box.height / 2 };
  };
  host.ondragover = (e) => {
    if (!drag) return;
    const t = target(e); clear();
    if (!t) return; e.preventDefault();
    if (t.week) t.week.classList.add('dropin'); else t.r.classList.add(t.after ? 'dropa' : 'dropb');
  };
  host.ondrop = (e) => {
    const t = target(e); if (!t) return; e.preventDefault();
    const fl = drag.dataset.l, from = +drag.dataset.i;
    if (t.week) { const tl = t.week.querySelector('[data-rl]').dataset.rl; if (tl === fl) return; move(fl, from, tl, t.week.querySelectorAll('[data-rl] > .erow').length); return; }
    const tl = t.r.dataset.l; let to = +t.r.dataset.i + (t.after ? 1 : 0);
    if (tl === fl && to > from) to--;
    if (tl !== fl || to !== from) move(fl, from, tl, to);
  };
  host.ondragend = () => { drag?.classList.remove('dragging'); drag = null; clear(); };
  host.onkeydown = (e) => {
    const g = e.target.closest('[data-grip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return;
    e.preventDefault();
    const r = g.closest('.erow'), l = r.dataset.l, n = r.parentElement.querySelectorAll(':scope > .erow').length;
    const from = +r.dataset.i, up = e.key === 'ArrowUp', to = from + (up ? -1 : 1);
    if (to >= 0 && to < n) return move(l, from, l, to);
    if (!isRd(l)) return;
    const lists = [...host.querySelectorAll('[data-rl]')], k = lists.findIndex((x) => x.dataset.rl === l), next = lists[k + (up ? -1 : 1)];
    if (next) move(l, from, next.dataset.rl, up ? next.querySelectorAll(':scope > .erow').length : 0);
  };
}

// Plain text of a section, for the sidebar count.
export const sectionCount = (x) => ({ list: x.items?.length, policies: x.items?.length, assignments: x.groups?.reduce((a, g) => a + g.items.length, 0), schedule: x.terms?.reduce((a, t) => a + t.weeks.length, 0), details: x.blocks?.length }[x.kind] ?? '');
export { plain };
