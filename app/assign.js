// The assignments' form: a table, typed in directly (name, due, weight), a row an assignment.
//   assignForm(s, x)                         the form's HTML (x: the assignments section)
//   wireAssign(host, s, x, onChange, put, gone)   -> { click, input, key, paste, focusin, focusout }:
//                                            what the editor's own handlers pass on (true: handled here)
// A field shows the words as they print; while it's being edited, as they were typed.

import { esc, plain, readDue, dueLabel, looksDated, egDates } from './model.js?v=2026-12-24.01';
import { instructionsFor, placesOf, placeOf, placeName, linkTo, clashes, applyClashes, sumOf, totalOf, round, readWeight, inPoints, unitText, pctOf, typedPoints, toPoints } from './instructions.js?v=2026-12-24.01';
import { addBtn, field, popup, GRIP, MORE, INS } from './editor.js?v=2026-12-24.01';
import { dueText } from './schedule.js?v=2026-12-24.01';
import { placed, wordOf } from './shape.js?v=2026-12-24.01';

const ic = (d) => `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const BOX = '<path d="M3.5 10h17M8 2.8V7M16 2.8V7"/>';
const CAL = ic(`<rect x="3.5" y="5" width="17" height="15.5" rx="2"/>${BOX}`), CALON = ic(`<rect x="3.5" y="5" width="17" height="15.5" rx="2" fill="currentColor" fill-opacity=".22"/>${BOX}<path d="M8.5 15l2.4 2.3 4.6-4.6"/>`);
const DOC = ic('<path d="M6 3h8l4.5 4.5V21H6z"/><path d="M9.5 12h5.5M9.5 16h5.5"/>'), DOCADD = ic('<path d="M6 3h8l4.5 4.5V21H6z"/><path d="M12 11v6M9 14h6"/>');
let settings = false;

const wt = (x, w) => (typeof w === 'number' ? (inPoints(x) ? w.toLocaleString('en-US') : w + '%') : w || '');
const nameOf = (it, ii) => plain(it.name || '') || `assignment ${ii + 1}`;
const solo = (x) => x.groups.length === 1 && !x.groups[0].name && x.groups[0].weight === '';
const cell = (p, k, v, label, ph, cls = '', o = '') => `<textarea rows="1" class="acell ${cls}" data-ap="${p}" data-k="${k}" aria-label="${esc(label)}" placeholder="${esc(ph)}" ${o}>${esc(v)}</textarea>`;
const blank = () => ({ name: '', due: '', dates: [], weight: '', seq: false, star: false, sub: false });

// The parts of a row that follow from what's typed: drawn again in place.
const seqHTML = (sch, it, n) => (placed(sch, it) ? `<button type="button" class="ai" data-act="aseq" aria-pressed="${!!it.seq}" aria-label="${esc(n)} in the schedule" title="${it.seq ? 'In the schedule’s Due column. Click to leave it out.' : 'Not in the schedule. Click to show it there.'}">${it.seq ? CALON : CAL}</button>` : '');
const docHTML = (p, n) => `<button type="button" class="ai ${p ? 'has' : 'soft'}" data-act="adoc" aria-haspopup="menu" aria-label="Instructions for ${esc(n)}: ${p ? esc(plain(p.text)) : 'none'}" title="${p ? `Instructions: ${esc(placeName(p))}` : 'Write or link instructions'}">${p ? DOC : DOCADD}</button>`;
const sayHTML = (it) => (!it.dates?.length && looksDated(it.due) ? egDates('Not read as a date: try “Oct 9” or “Nov 25 / Dec 2”.') : '');
const gsum = (x, g) => (sumOf(g) ? wt(x, sumOf(g)) : inPoints(x) ? '' : '%');
const pcOf = (x, o) => (typeof o.weight === 'number' ? pctOf(x, o.weight) : o.items && !o.weight ? pctOf(x, sumOf(o)) : '');
const askHTML = (x) => (typedPoints(x) ? '<div class="amsg"><div>That looks like points. Count this course in points?</div><button type="button" class="b sm pri" data-act="apts">Count in points</button></div>' : '');
function footHTML(s, x) {
  const t = totalOf(x), c = clashes(s, x), pts = inPoints(x);
  return `<div class="atot"><span>${pts ? '<span class="note">Extra credit, such as +10, isn’t in the total.</span>' : t === 100 || !t ? '' : `<span class="warnt">${t < 100 ? `${round(100 - t)}% short of 100%` : `${round(t - 100)}% over 100%`}</span>`}</span><span class="note">Total</span><b>${pts ? t.toLocaleString('en-US') : t + '%'}</b></div>
    ${c.length ? `<div class="amsg"><div>The instructions still say:<ul>${c.map((y) => `<li>${esc(plain(y.from))}, now <b>${y.now}</b></li>`).join('')}</ul></div><button type="button" class="b sm pri" data-act="afix">Update ${c.length === 1 ? 'it' : 'them'}</button></div>` : ''}`;
}

const schOf = (s) => s.sections.find((y) => y.kind === 'schedule');
export function assignForm(s, x) {
  const sch = schOf(s), places = placesOf(s), one = solo(x), pts = inPoints(x), seg = (act, on, v, t) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${on}">${t}</button>`;
  const pc = (o) => (pts ? `<span class="apc" data-pc>${pcOf(x, o)}</span>` : '');
  const rowHTML = (it, gi, ii) => {
    const p = `groups.${gi}.items.${ii}`, n = nameOf(it, ii);
    return `<div class="erow ar ${it.follow ? 'sub2' : it.sub ? 'sub1' : ''} ${it.star ? 'star' : ''} ${placed(sch, it) ? '' : 'wide'}" data-l="groups.${gi}.items" data-i="${ii}"><button type="button" class="grip" data-grip draggable="true" aria-label="Move ${esc(n)} (drag, or ↑ ↓)" title="Drag to move (or focus and press ↑ ↓)">${GRIP}</button>
      <div class="anm">${cell(p, 'name', plain(it.name || ''), 'Assignment', 'Assignment')}${it.star ? '<span class="ast" title="Marked *" aria-hidden="true">*</span><span class="sr">Marked with a star</span>' : ''}</div>
      <div class="adue">${cell(p, 'due', dueLabel(it), `${n}: due`, sch?.noDates ? `${esc(wordOf(sch))} 3` : egDates('Oct 9, weekly'), '', 'spellcheck="false"')}<button type="button" class="ai acalb" data-act="acal" tabindex="-1" aria-label="Choose ${esc(n)}’s due date in a calendar" title="Choose in a calendar">${CAL}</button><input type="date" data-acal tabindex="-1" aria-hidden="true" value="${esc(it.dates?.[0] || '')}"></div>
      <span class="aseq" data-seq>${seqHTML(sch, it, n)}</span>
      ${cell(p, 'weight', wt(x, it.weight), `${n}: ${pts ? 'points' : 'weight'}`, pts ? '' : '%', 'awt', 'spellcheck="false"')}${pc(it)}
      <span data-doc>${docHTML(placeOf(it, places), n)}</span>
      <button type="button" class="more" data-act="more" data-what="assignment" aria-haspopup="menu" aria-label="More for ${esc(n)}: star, indent, duplicate, move, delete" title="Star, indent, duplicate, move, delete">${MORE}</button>
      <div class="asay" data-say role="status">${sayHTML(it)}</div>${INS('assignment')}</div>`;
  };
  return `<div class="wset" ${settings ? '' : 'hidden'} id="asgSet">${field('Section title', '__title', x.title, { wide: true })}${field('Note beside the heading', 'note', x.note, { wide: true, ph: 'e.g. * = submitted on Moodle' })}</div>
    <div class="aunit"><span id="aUnitL">Counted in</span><div class="seg" role="group" aria-labelledby="aUnitL">${seg('aunit', !pts, '', 'Percent')}${seg('aunit', pts, 'pts', 'Points')}</div>${pts ? `<span id="aShowL">Print</span><div class="seg" role="group" aria-labelledby="aShowL">${seg('ashow', !x.showPct, '', 'Points')}${seg('ashow', !!x.showPct, '1', 'Points and %')}</div>` : ''}</div>
    <div data-ask role="status">${askHTML(x)}</div>
    <div class="acols${pts ? ' pts' : ''}" aria-hidden="true"><span></span><span>Assignment</span><span>Due</span><span></span><span>${pts ? 'Points' : 'Weight'}</span>${pts ? '<span>%</span>' : ''}</div>
    <div class="agrps${pts ? ' pts' : ''}">${x.groups.map((g, gi) => { const n = plain(g.name || '') || `group ${gi + 1}`; return `<div class="erow agrp" data-l="groups" data-i="${gi}" data-rlp="groups.${gi}.items">${one ? '' : `<button type="button" class="grip" data-grip draggable="true" aria-label="Move ${esc(n)} and its assignments (drag, or ↑ ↓)" title="Drag to move the group">${GRIP}</button>`}
      ${one ? '' : `<div class="agh"><span></span>${cell(`groups.${gi}`, 'gname', plain(g.name || ''), 'Group name', 'Group, e.g. Fall')}${cell(`groups.${gi}`, 'gweight', wt(x, g.weight), `${n}: ${pts ? 'points' : 'weight'} for the whole group`, gsum(x, g), 'awt', `spellcheck="false" title="${pts ? 'Empty: the sum of its assignments. Points typed here are printed for the whole group instead.' : 'Empty: the sum of its assignments, not printed. A weight typed here is printed for the whole group.'}"`)}${pc(g)}<span></span><button type="button" class="more" data-act="agmore" aria-haspopup="menu" aria-label="More for ${esc(n)}" title="Add a group, delete">${MORE}</button></div>`}
      <div class="arows">${g.items.map((it, ii) => rowHTML(it, gi, ii)).join('')}</div>${addBtn(`groups.${gi}.items`, 'assignment', 'Assignment')}</div>`; }).join('')}</div>
    <div data-foot>${footHTML(s, x)}</div>
    ${addBtn('groups', 'group', 'Group')}
    <p class="hint"><b>Enter</b> goes to the next row, and adds one at the end. Rows can be pasted from a spreadsheet: name, due, weight. ${sch?.noDates ? `Something due by “${esc(wordOf(sch))} 3” is in the schedule there;` : 'The calendar beside a date puts it in the schedule;'} the page icon opens the assignment’s instructions. A <b>group</b> is a heading over some of them, such as Fall or Quizzes.</p>`;
}

export function wireAssign(host, s, x, onChange, put, gone) {
  const sch = schOf(s), full = s.offering.fullYear !== false, year = s.offering.startYear;
  const thing = (el) => el.dataset.ap.split('.').reduce((o, k) => o[k], x);
  const at = (el) => { const r = el.closest('.erow.ar'), g = +r.dataset.l.split('.')[1], i = +r.dataset.i; return { r, g, i, l: r.dataset.l, G: x.groups[g], it: x.groups[g].items[i], me: (q) => `[data-l="${r.dataset.l}"][data-i="${i}"] ${q}` }; };
  const typed = (el) => { const o = thing(el), k = el.dataset.k; return k === 'name' || k === 'gname' ? o.name || '' : k === 'due' ? o.due || '' : wt(x, o.weight); };
  const shown = (el) => { const o = thing(el), k = el.dataset.k; return k === 'due' ? dueLabel(o) : k === 'name' || k === 'gname' ? plain(o.name || '') : wt(x, o.weight); };
  const grows = CSS.supports('field-sizing', 'content');
  const fit = (el) => { if (grows) return; el.style.height = ''; if (el.scrollHeight > el.clientHeight) el.style.height = el.scrollHeight + 2 + 'px'; };
  if (!grows) host.querySelectorAll('.acell').forEach(fit);
  let was = null;   // the field being edited: { el, text, one: it had one date, seq }

  const swap = (el, html) => { if (el && el.innerHTML !== html) el.innerHTML = html; };
  const probe = document.createElement('div'), clean = (h) => { probe.innerHTML = h; return probe.innerHTML; };   // (as the browser writes it)
  const paint = () => {
    const places = placesOf(s);
    host.querySelectorAll('.erow.ar').forEach((r) => {
      const { it, i } = at(r), n = nameOf(it, i); r.classList.toggle('wide', !placed(sch, it));
      swap(r.querySelector('[data-seq]'), clean(seqHTML(sch, it, n))); swap(r.querySelector('[data-doc]'), clean(docHTML(placeOf(it, places), n))); swap(r.querySelector('[data-say]'), clean(sayHTML(it)));
    });
    host.querySelectorAll('[data-k="gweight"]').forEach((e) => { e.placeholder = gsum(x, thing(e)); });
    host.querySelectorAll('[data-pc]').forEach((e) => { e.textContent = pcOf(x, thing(e.previousElementSibling)); });
    swap(host.querySelector('[data-ask]'), clean(askHTML(x)));
    swap(host.querySelector('[data-foot]'), clean(footHTML(s, x)));
  };
  // A date alone (or, in a schedule without dates, “Module 3”) goes in the schedule, unless it was kept out before.
  const setDue = (it, v, from = { one: placed(sch, it), seq: it.seq }) => { it.due = v; it.dates = readDue(v, year, full).dates; it.seq = placed(sch, it) && (from.one ? !!from.seq : true); };
  const write = (el) => {
    const o = thing(el), k = el.dataset.k, v = el.value;
    if (k === 'due') setDue(o, v, was?.el === el ? was : undefined); else if (k === 'weight' || k === 'gweight') o.weight = readWeight(v, inPoints(x)); else o.name = v;
    paint(); onChange({ soft: true, key: `${el.dataset.ap}.${k}` });
  };
  const input = (el) => {
    if (el.matches('[data-acal]')) {
      if (!el.value) return true; const { it, me } = at(el);
      setDue(it, dueText(el.value, it.due, year, full)); onChange({ focus: me('[data-k="due"]') }); return true;
    }
    if (!el.matches('.acell')) return false;
    if (/\n/.test(el.value)) el.value = el.value.replace(/\s*\n\s*/g, ' ');
    fit(el); write(el); return true;
  };
  const focusin = (el) => {
    if (!el.matches?.('.acell')) return; const o = thing(el), t = typed(el);
    was = { el, text: t, one: placed(sch, o), seq: o.seq };
    if (el.value !== t) { el.value = t; fit(el); }
  };
  const focusout = (el) => { if (!el.matches?.('.acell') || !el.isConnected) return; was = null; const v = shown(el); if (el.value !== v) { el.value = v; fit(el); } };

  const key = (e) => {
    const el = e.target; if (!el.matches?.('.acell') || e.isComposing) return false;
    if (e.key === 'Escape' && was?.el === el) { if (el.value !== was.text) { el.value = was.text; fit(el); const o = thing(el); write(el); if (el.dataset.k === 'due') { o.seq = was.seq; paint(); } } return true; }
    if (e.key !== 'Enter') return false;
    e.preventDefault(); const k = el.dataset.k;
    if (k === 'gname' || k === 'gweight') {
      const g = +el.dataset.ap.split('.')[1], G = x.groups[g], sel = `[data-l="groups.${g}.items"][data-i="0"] [data-k="name"]`;
      if (G.items.length) host.querySelector(sel).focus(); else { G.items.push(blank()); onChange({ focus: sel }); }
      return true;
    }
    const { G, i, l, it } = at(el), next = `[data-l="${l}"][data-i="${i + 1}"] `;
    if (i < G.items.length - 1) host.querySelector(next + `[data-k="${k}"]`).focus();
    else if (it.name || it.due || it.weight !== '') { G.items.push(blank()); onChange({ focus: next + '[data-k="name"]' }); }
    return true;
  };
  const paste = (e) => {
    const el = e.target; if (el.dataset?.k !== 'name') return false;
    const text = (e.clipboardData?.getData('text/plain') || '').replace(/\r\n?/g, '\n').replace(/^\n+|\n+$/g, ''); if (!/[\n\t]/.test(text)) return false;
    e.preventDefault(); const { G, i, l, it } = at(el), keep = it.name || it.due || it.weight !== '' ? 1 : 0;
    const rows = text.split('\n').filter((y) => y.trim()).map((y) => { const c = y.split('\t'), n = blank(); n.name = c[0].replace(/^\s*[•*\-–]\s+/, '').trim(); setDue(n, (c[1] || '').trim()); n.weight = readWeight(c[2] || '', inPoints(x)); return n; });
    G.items.splice(i + keep, 1 - keep, ...rows);
    onChange({ focus: `[data-l="${l}"][data-i="${i + keep + rows.length - 1}"] [data-k="name"]`, toast: `${rows.length} assignment${rows.length === 1 ? '' : 's'} pasted.`, undo: `[data-l="${l}"][data-i="${i}"] > [data-grip]` });
    return true;
  };

  const write1 = (it, back) => {   // a section for its instructions, after the others
    const y = instructionsFor(s, it);
    onChange({ go: y.id, row: back, focus: '.rte', toast: `“${y.title}” has a section for its instructions. It’s printed after the table and the schedule.`, undoTo: x.id, undo: back });
  };
  const click = (act, b) => {
    if (act === 'aunit' || act === 'ashow') {
      const v = b.dataset.v, stay = { focus: `[data-act="${act}"][data-v="${v}"]` };
      if (act === 'ashow') { if (v) x.showPct = true; else delete x.showPct; return onChange(stay), true; }
      if (v === (x.unit || '')) return true;
      const any = totalOf(x); if (v) toPoints(x); else { delete x.unit; delete x.showPct; }
      onChange({ ...stay, ...(any ? { toast: v ? 'Counted in points. The numbers are as they were.' : 'Counted in percent. The numbers are as they were.', undo: `[data-act="aunit"][data-v="${v ? '' : 'pts'}"]` } : {}) }); return true;
    }
    if (act === 'apts') { toPoints(x); onChange({ focus: '[data-act="aunit"][data-v="pts"]', toast: 'Counted in points.', undo: '[data-act="aunit"][data-v=""]' }); return true; }
    if (act === 'aset') { settings = !settings; onChange({ look: true, focus: '[data-act="aset"]' }); return true; }
    if (act === 'acal') { try { b.parentElement.querySelector('[data-acal]').showPicker(); } catch { b.parentElement.querySelector('.acell').focus(); } return true; }
    if (act === 'aseq') { const { it, me } = at(b); it.seq = !it.seq; onChange({ focus: me('[data-act="aseq"]') }); return true; }
    if (act === 'afix') { const c = clashes(s, x); applyClashes(c); onChange({ focus: '[data-act="add"][data-l="groups"]', toast: `${c.length} heading${c.length === 1 ? '' : 's'} updated in the instructions.`, undo: '[data-act="afix"]' }); return true; }
    if (act === 'adoc') {
      const { it, me } = at(b), places = placesOf(s), p = placeOf(it, places), btn = me('[data-act="adoc"]');
      const choose = () => popup(host.querySelector(btn), places.map((q) => ({ label: placeName(q), on: p === q, run: () => { it.ins = linkTo(q); onChange({ focus: btn }); } })));
      popup(b, p ? [{ label: `Open “${placeName(p)}”`, run: () => onChange({ visit: p.x.id, block: p.i, row: btn }) }, { label: 'Link to others…', run: choose }, { label: 'Write its own', run: () => write1(it, btn) }, { label: 'Unlink', run: () => { it.ins = null; onChange({ focus: btn }); } }]
        : [{ label: 'Write instructions', run: () => write1(it, btn) }, ...(places.length ? [{ label: 'Link to instructions already here…', run: choose }] : [])]);
      return true;
    }
    if (act === 'agmore') {
      const g = +b.closest('.agrp').dataset.i, G = x.groups[g], n = G.items.length;
      popup(b, [{ label: 'Add a group above', run: () => put('groups', g, 'group') }, { label: 'Add a group below', run: () => put('groups', g + 1, 'group') },
        { label: n ? `Delete group and its ${n} assignment${n === 1 ? '' : 's'}` : 'Delete group', danger: true, run: () => { x.groups.splice(g, 1); gone('groups', g, plain(G.name || '') || 'Group'); } }]);
      return true;
    }
    if (act === 'more' && b.dataset.what === 'assignment') {
      const { it, g, i, l, G, me } = at(b), stay = { focus: me('.more') };
      popup(b, [{ label: 'Marked *', on: !!it.star, run: () => { it.star = !it.star; onChange(stay); } }, { label: 'Indented', on: !!(it.sub || it.follow), run: () => { it.sub = !(it.sub || it.follow); delete it.follow; onChange(stay); } },
        { label: 'Add an assignment above', run: () => put(l, i, 'assignment') }, { label: 'Add an assignment below', run: () => put(l, i + 1, 'assignment') }, { label: 'Duplicate', run: () => put(l, i + 1, 'assignment', JSON.parse(JSON.stringify(it))) },
        ...x.groups.flatMap((y, k) => (k === g ? [] : [{ label: `Move to ${plain(y.name || '') || `group ${k + 1}`}`, run: () => { G.items.splice(i, 1); y.items.push(it); const to = `[data-l="groups.${k}.items"][data-i="${y.items.length - 1}"]`; onChange({ focus: to + ' .more', flash: to }); } }])),
        { label: 'Delete', danger: true, run: () => { G.items.splice(i, 1); gone(l, i, plain(it.name || '') || 'Assignment'); } }]);
      return true;
    }
    return false;
  };
  return { click, input, key, paste, focusin, focusout };
}
