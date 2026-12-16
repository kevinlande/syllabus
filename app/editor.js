// The editor: a form for the chosen section, beside the pages.
//   drawEditor(host, s, secId, onChange)   onChange({ soft }) after every edit (soft: typing,
//                                          the form stays; otherwise the form is drawn again).
// Fields name their place in the data with data-p (a path from the section, or from the
// syllabus for the header: "offering.instructor.name"); rows that can move or go carry data-l
// (their list's path) and data-i. Every row has a handle: drag it, or focus it and use ↑/↓.

import { esc, parseDates, readingText, plain } from './model.js?v=2026-12-16.02';
import { readingOf, YORK_SCALE } from './import.js?v=2026-12-16.02';

const KINDS = { class: 'Class', prep: 'Preparation', talk: 'Talk', inclass: 'In class (presentations…)', off: 'No class' };
const BLOCKS = { h2: 'Heading', h3c: 'Centred heading', h3: 'Subheading', h4: 'Small heading', p: 'Paragraph', li: 'List item', tip: 'Tip (boxed)' };
const GRIP = '<svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></g></svg>';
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
const row = (l, i, inner, cls = '', name = 'row') => `<div class="erow ${cls}" data-l="${esc(l)}" data-i="${i}"><button class="grip" data-grip draggable="true" aria-label="Move ${esc(name)} (drag, or ↑ ↓)" title="Drag to move (or focus and press ↑ ↓)">${GRIP}</button><div class="ebody">${inner}</div><button class="del" data-act="del" aria-label="Delete ${esc(name)}" title="Delete">${X}</button></div>`;
const addBtn = (l, what, label) => `<button class="b sm add" data-act="add" data-l="${esc(l)}" data-what="${what}">+ ${esc(label)}</button>`;
const weightText = (w) => (typeof w === 'number' ? w + '%' : w ?? '');
const readingLine = (r) => (r.rec ? '[Rec] ' : '') + (r.a && r.t ? readingText(r).replace(/\*/g, '') : r.raw || '');

// ---- the forms ----------------------------------------------------------------------------
function header(s) {
  return `<div class="grid2">
    ${field('Course code', 'course.code', s.course.code, { ph: 'COGS 4901' })}
    ${field('Course title', 'course.title', s.course.title, { ph: 'Honours Seminar in Cognitive Science' })}
    ${field('Term', 'offering.term', s.offering.term, { ph: 'Full Year 2026-7', kind: 'term' })}
    ${field('University', 'course.institution', s.course.institution, { ph: 'York University' })}
    ${field('Course website', 'offering.website', s.offering.website, { type: 'url', wide: true, ph: 'https://eclass.yorku.ca/…' })}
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

function assignments(x) {
  return `${field('Note beside the heading', 'note', x.note, { wide: true, ph: '* = research paper sequence' })}
  <div class="rows">${x.groups.map((g, gi) => row('groups', gi, `<div class="grp">
      <div class="grid2">${field('Group', `groups.${gi}.name`, g.name, { ph: 'Fall, or Seminar engagement' })}${field('Group weight', `groups.${gi}.weight`, weightText(g.weight), { kind: 'weight', ph: 'e.g. 20%, or leave empty' })}</div>
      <div class="rows items">${g.items.map((it, ii) => row(`groups.${gi}.items`, ii, `<div class="itm">
        ${field('Assignment', `groups.${gi}.items.${ii}.name`, it.name)}
        ${field('Due', `groups.${gi}.items.${ii}.due`, it.due, { kind: 'due', ph: 'Oct 9, W 9am, Once' })}
        ${field('Weight', `groups.${gi}.items.${ii}.weight`, weightText(it.weight), { kind: 'weight', ph: '%, req' })}
        <div class="chks">${check('In the paper sequence (*)', `groups.${gi}.items.${ii}.seq`, it.seq)}${check('Indented', `groups.${gi}.items.${ii}.sub`, it.sub)}</div>
        ${it.due && !it.dates?.length && /\d/.test(it.due) && /^[A-Z][a-z]{2}/.test(it.due) ? '<small class="warnt">Not read as a date (try “Oct 9” or “Nov 25 / Dec 2”).</small>' : ''}
      </div>`, 'sub', 'assignment')).join('')}</div>
      ${addBtn(`groups.${gi}.items`, 'assignment', 'Assignment')}
    </div>`, 'group', 'group')).join('')}</div>
  ${addBtn('groups', 'group', 'Group')}
  <p class="hint">Dated assignments in the paper sequence are printed in the schedule’s Due column.</p>`;
}

function policies(x) {
  return `<div class="rows">${x.items.map((p, i) => row('items', i, `${field('Title', `items.${i}.title`, p.title, { ph: 'Late policy' })}${field('Text', `items.${i}.text`, p.text, { area: true, rows: 4, wide: true })}`, '', 'policy')).join('')}</div>
  ${addBtn('items', 'policy', 'Policy')}<p class="hint">A line starting “- ” is a list item. ${mdHint}. The York policy library comes in a later stage.</p>`;
}

function schedule(s, x) {
  return `${field('Note beside the heading', 'lede', x.lede, { wide: true, area: true, rows: 2 })}
  ${x.terms.map((t, ti) => `<div class="term">
    <div class="termh">${field('Term', `terms.${ti}.name`, t.name, { ph: 'Fall Term' })}<button class="b sm" data-act="weekly" data-i="${ti}" title="Each week a week after the one before, from the first week’s date">Set dates weekly</button><button class="b sm" data-act="delterm" data-i="${ti}">Delete term</button></div>
    <div class="rows">${t.weeks.map((w, wi) => row(`terms.${ti}.weeks`, wi, week(w, `terms.${ti}.weeks.${wi}`), 'wk', 'week')).join('')}</div>
    ${addBtn(`terms.${ti}.weeks`, 'week', 'Week')}
  </div>`).join('')}
  <button class="b sm" data-act="addterm">+ Term</button>
  <p class="hint">Moving a week moves what happens in it; the dates stay where they are. Readings move between weeks by their handles (↑ ↓ past the first or last goes to the next week). Type or paste a reading as <i>Author, “Title” (year)</i>; Return adds another. Readings from Linden come in the next stage.</p>`;
}
const wd = (iso) => (iso ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(iso + 'T12:00:00Z').getUTCDay()] : '');
function week(w, p) {
  const k = w.kind || 'class';
  const who = k === 'talk' ? `${field('Speaker', p + '.speaker', w.speaker)}${field('Affiliation', p + '.aff', w.aff)}${field('Talk title', p + '.talk', w.talk, { wide: true })}`
    : k === 'prep' ? field('Preparation for', p + '.speaker', w.speaker, { ph: 'speaker' }) : field('Topic', p + '.topic', w.topic, { wide: true });
  const rs = w.readings || [];
  return `<div class="wkf">
    ${field('Date' + (w.date ? ` (${wd(w.date)})` : ''), p + '.date', w.date, { type: 'date' })}${field('Second date (if two)', p + '.also', w.also, { type: 'date' })}
    ${select('Kind', p + '.kind', k, KINDS)}
    ${who}
    ${k === 'off' ? '' : `<div class="wide rdh"><span>Readings</span>${check('Reading TBA', p + '.tba', w.tba)}</div>
    <div class="rows rds wide" data-rl="${esc(p)}.readings">${rs.map((r, ri) => row(`${p}.readings`, ri, `<div class="rdf"><input type="text" data-p="${esc(p)}.readings.${ri}" data-t="reading" value="${esc(readingLine({ ...r, rec: false }))}" title="${esc(readingLine({ ...r, rec: false }))}" aria-label="Reading ${ri + 1}" placeholder="Author, “Title” (year)">${check('Rec.', `${p}.readings.${ri}.rec`, r.rec)}</div>`, 'rd', 'reading')).join('')}</div>
    <div class="wide">${addBtn(`${p}.readings`, 'reading', 'Reading')}</div>`}
  </div>`;
}

function scale(x) {
  const rows = x.rows || [];
  return `${field('Line above the scale', 'text', x.text, { wide: true, area: true, rows: 2, hint: mdHint })}
  <div class="rows">${rows.map((r, i) => row('rows', i, `<div class="sc">${field('Grade', `rows.${i}.0`, r[0])}${field('Range', `rows.${i}.1`, r[1])}${field('Meaning', `rows.${i}.2`, r[2])}</div>`, '', 'grade')).join('')}</div>
  ${addBtn('rows', 'grade', 'Grade')} <button class="b sm" data-act="york">Use York’s scale</button>`;
}

function details(x) {
  return `<div class="rows">${x.blocks.map((b, i) => row('blocks', i, `<div class="blk">
      ${select('Kind', `blocks.${i}.t`, b.t, BLOCKS)}
      ${b.t === 'li' ? `${field('Number', `blocks.${i}.label`, b.label, { ph: '(1), (a), or empty for •' })}${select('Level', `blocks.${i}.level`, String(b.level || 0), { 0: '1', 1: '2', 2: '3', 3: '4' })}` : ''}
      ${field('Text', `blocks.${i}.text`, b.text, { area: !/^h/.test(b.t), rows: b.t === 'p' || b.t === 'tip' ? Math.min(8, Math.ceil((b.text || '').length / 70) + 1) : 2, wide: true })}
    </div>`, 'bk bk-' + b.t, 'block')).join('')}</div>
  ${addBtn('blocks', 'block', 'Block')}<p class="hint">${mdHint}. Click a paragraph on the page to find it here.</p>`;
}

// ---- drawing and editing -------------------------------------------------------------------
// vctx (an offering with variants): { name, owns, setOwn(bool) }
export function drawEditor(host, s, secId, onChange, vctx) {
  const x = s.sections.find((y) => y.id === secId);
  if (!x) { host.innerHTML = '<p class="hint pad">Choose a section on the left.</p>'; return; }
  const root = x.kind === 'header' ? s : x;
  const titleF = x.kind === 'header' ? '' : field('Section title', '__title', x.title, { wide: true });
  const body = { header: () => header(s), text: () => text(x), list: () => list(x), assignments: () => assignments(x), policies: () => policies(x), schedule: () => schedule(s, x), scale: () => scale(x), details: () => details(x) }[x.kind]?.() || '<p class="hint">This section has no form yet.</p>';
  const vnote = !vctx ? '' : vctx.owns
    ? `<div class="vnote own">Only in <b>${esc(vctx.name)}</b>: edits here don’t change the other variants. <button class="b sm" data-act="share">Use the shared version</button></div>`
    : `<div class="vnote">Shared by every variant: edits here change them all. <button class="b sm" data-act="own">Make it ${esc(vctx.name)}’s own</button></div>`;
  host.innerHTML = `<div class="ehead"><h2>${esc(x.kind === 'header' ? 'Course and instructor' : x.title)}</h2>
    <button class="b sm" data-act="hide">${x.hidden ? 'Show on the page' : 'Hide on the page'}</button>
    ${x.kind === 'header' ? '' : '<button class="b sm danger" data-act="delsec">Delete section</button>'}</div>
    ${vnote}${titleF}<div class="ef">${body}</div>`;
  host.dataset.sec = secId;

  const set = (el) => {
    const p = el.dataset.p, t = el.dataset.t;
    if (p === '__title') { x.title = el.value; document.querySelector(`#secList [data-sec="${CSS.escape(x.id)}"] .t`)?.replaceChildren(el.value || 'Untitled'); host.querySelector('.ehead h2').textContent = el.value; return; }
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (t === 'weight') { const m = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(v); v = m ? +m[1] : /^req/i.test(v.trim()) ? 'req' : v.trim(); }
    if (p.endsWith('.level')) v = +v;
    if (t === 'reading') { const old = getAt(root, p) || {}; const r = readingOf(v); v = { ...r, rec: r.rec || !!old.rec }; }
    if (el.type === 'date' && !v && p.endsWith('.also')) { const o = getAt(root, p.replace(/\.also$/, '')); delete o.also; return; }
    setAt(root, p, v);
    if (t === 'due') { const it = getAt(root, p.replace(/\.due$/, '')); it.dates = parseDates(v, s.offering.startYear, s.offering.fullYear !== false); }
    if (t === 'term') { const y = /(\d{4})/.exec(v); if (y) s.offering.startYear = +y[1]; s.offering.fullYear = /full|year|\d{4}\s*-\s*\d/i.test(v); }
  };
  host.oninput = (e) => { const el = e.target.closest('[data-p]'); if (!el || el.tagName === 'SELECT' || el.type === 'checkbox') return; set(el); onChange({ soft: true, key: el.dataset.p }); };
  host.onchange = (e) => {
    const el = e.target.closest('[data-p]'); if (!el) return;
    if (el.tagName === 'SELECT' || el.type === 'checkbox') { set(el); onChange({ soft: el.type === 'checkbox' }); }
    else if (el.type === 'date') onChange({});   // (the weekday beside the date)
  };
  // Readings: Return adds one after; pasting several lines adds one each.
  const readingList = (el) => { const p = el.dataset.p, i = +p.split('.').pop(); return { lp: p.slice(0, p.lastIndexOf('.')), i }; };
  if (host._rk) host.removeEventListener('keydown', host._rk);   // (drawn again and again on one host)
  host._rk = (e) => {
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
    if (act === 'hide') { x.hidden = !x.hidden; return onChange({}); }
    if (act === 'delsec') { if (!confirm(`Delete the section “${x.title}”${vctx ? ' from every variant' : ''}? (⌘Z brings it back.)`)) return; s.sections.splice(s.sections.indexOf(x), 1); return onChange({ removed: true }); }
    if (act === 'del' && r) { getAt(root, r.dataset.l).splice(+r.dataset.i, 1); return onChange({}); }
    if (act === 'add') {
      let l = getAt(root, b.dataset.l); if (!l) { l = []; setAt(root, b.dataset.l, l); }
      l.push(blank(b.dataset.what, l));
      const sel = b.dataset.what === 'reading' ? `[data-p="${b.dataset.l}.${l.length - 1}"]` : `[data-l="${b.dataset.l}"][data-i="${l.length - 1}"]`;
      onChange({ focus: sel }); return;
    }
    if (act === 'addterm') { x.terms.push({ name: x.terms.length ? 'Winter Term' : 'Fall Term', weeks: [] }); return onChange({}); }
    if (act === 'delterm') { const t = x.terms[+b.dataset.i]; if (t.weeks.length && !confirm(`Delete ${t.name || 'this term'} and its ${t.weeks.length} weeks?`)) return; x.terms.splice(+b.dataset.i, 1); return onChange({}); }
    if (act === 'weekly') {
      const t = x.terms[+b.dataset.i], first = t.weeks[0]?.date;
      if (!first) { alert('Give the first week a date first.'); return; }
      if (!confirm(`Date every week of ${t.name || 'this term'} a week after the one before, from ${first}? (A week with two dates takes two weeks.)`)) return;
      weekly(t);
      return onChange({});
    }
    if (act === 'york') { x.rows = YORK_SCALE.map((r) => [...r]); return onChange({}); }
  };
  // Weeks swap what happens in them and keep their dates; anything else moves as it is.
  rowMoves(host, (fl, from, tl, to) => {
    const A = getAt(root, fl);
    if (/\.weeks$/.test(fl) && fl === tl) {
      const slots = A.map((w) => ({ date: w.date, also: w.also }));
      A.splice(to, 0, ...A.splice(from, 1));
      A.forEach((w, i) => { w.date = slots[i].date; if (slots[i].also) w.also = slots[i].also; else delete w.also; });
    } else {
      let B = getAt(root, tl); if (!B) { B = []; setAt(root, tl, B); }
      const [it] = A.splice(from, 1); B.splice(to, 0, it);
      if (/\.readings$/.test(tl)) { const w = getAt(root, tl.replace(/\.readings$/, '')); if (w.tba) w.tba = false; }
    }
    onChange({ focus: `[data-l="${tl}"][data-i="${to}"] > [data-grip]` });
  });
}

export function weekly(t) {
  let d = t.weeks[0]?.date; if (!d) return;
  const add = (iso, n) => new Date(Date.parse(iso + 'T12:00:00Z') + n * 7 * 86400000).toISOString().slice(0, 10);
  for (const w of t.weeks) { w.date = d; if (w.also) { w.also = add(d, 1); d = add(d, 2); } else d = add(d, 1); }
}

function blank(what, l) {
  if (what === 'item') return '';
  if (what === 'reading') return { raw: '', rec: false };
  if (what === 'assignment') return { name: '', due: '', dates: [], weight: '', seq: false, sub: false };
  if (what === 'group') return { name: '', weight: '', items: [] };
  if (what === 'policy') return { title: '', text: '' };
  if (what === 'grade') return ['', '', ''];
  if (what === 'block') return { t: 'p', text: '' };
  if (what === 'week') {
    const last = [...l].reverse().find((w) => w.date);
    let date = '';
    if (last) { const d = new Date(last.also || last.date); d.setUTCDate(d.getUTCDate() + 7); date = d.toISOString().slice(0, 10); }
    return { date, kind: 'class', topic: '', readings: [] };
  }
  return {};
}

// Drag a row by its handle within its list, or a reading into another week (or ↑/↓ on the
// focused handle; a reading past either end of its week goes to the week before or after).
function rowMoves(host, move) {
  let drag = null;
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
