// "Rows" and "Columns", in the schedule's Settings: whether a row has a date, what it's called, and
// the columns as chips, to drag (or ← →), rename, take out and add.
//   colsForm(s, x)                  the HTML
//   wireCols(host, s, x, onChange)  -> { click, input, change, key }

import { esc, plain } from './model.js?v=2026-12-23.05';
import { GRIP } from './editor.js?v=2026-12-23.05';
import { WORDS, wordOf, colsOf, editCols, isOwn, usualName, setDates, renameDues, plural } from './shape.js?v=2026-12-23.05';

const ADD = { num: 'Numbers', date: 'Date', reads: 'Readings', due: 'Due' };
let chip = null;   // { sec, id }: the column being changed; id '+': adding one
const chipName = (x, c) => c.name || (c.id === 'num' ? wordOf(x) : '');

export function colsForm(s, x) {
  const cols = colsOf(s, x), on = chip?.sec === x.id ? chip.id : null, c = cols.find((y) => y.id === on);
  const seg = (v, t, p) => `<button type="button" data-act="cdates" data-v="${v}" aria-pressed="${p}">${t}</button>`;
  const missing = Object.keys(ADD).filter((id) => !cols.some((y) => y.id === id) && !(id === 'date' && x.noDates)), away = (x.cols || []).length && Object.keys(x.colsWas || {}).filter((id) => !cols.some((y) => y.id === id));
  return `<div class="cset"><div class="cro"><span class="cl" id="cRowL">Rows</span><div class="seg" role="group" aria-labelledby="cRowL">${seg('1', 'Have dates', !x.noDates)}${seg('', 'No dates', !!x.noDates)}</div>
      <label class="cwo">Called a <input data-cword list="cWords" value="${esc(wordOf(x))}" size="9" autocomplete="off"></label><datalist id="cWords">${WORDS.map((w) => `<option>${w}</option>`).join('')}</datalist></div>
    <div class="cro"><span class="cl" id="cColL">Columns</span><div class="ccols" role="group" aria-labelledby="cColL">${cols.map((y, i) => `<button type="button" class="ccol" draggable="true" data-act="cchip" data-chip="${y.id}" aria-expanded="${y.id === on}" title="Drag to move. Click to rename or take out." aria-label="${esc(chipName(x, y))}, column ${i + 1} of ${cols.length}: left and right arrows move it, Enter opens it">${GRIP}<span>${esc(chipName(x, y))}</span></button>`).join('')}<button type="button" class="ccol new" data-act="cchip" data-chip="+" aria-expanded="${on === '+'}">+ Column</button></div></div>
    ${on === '+' ? `<div class="cbox"><span class="note">Add</span>${missing.map((id) => `<button type="button" class="b sm" data-act="cadd" data-v="${id}">${ADD[id]}</button>`).join('')}${(away || []).map((id) => `<button type="button" class="b sm" data-act="cadd" data-v="${esc(id)}">${esc(x.colsWas[id])}</button>`).join('')}<button type="button" class="b sm" data-act="cadd" data-v="own">One of your own</button></div>` : ''}
    ${c ? `<div class="cbox">${c.id === 'num' && x.noDates ? `<span class="note">Prints “${esc(wordOf(x))} 1”, “${esc(wordOf(x))} 2”…</span>` : `<label>Heading <input data-cname value="${esc(c.name)}" placeholder="${esc(usualName(x, c.id))}" size="16" autocomplete="off"></label>`}${c.id === 'date' ? `<label class="cwd"><input type="checkbox" data-cwday ${x.wday ? 'checked' : ''}> Weekday too</label>` : ''}${c.id === 'topic' ? '' : `<button type="button" class="b sm" data-act="ccut">Take out</button>${c.id === 'num' || c.id === 'date' ? '' : '<span class="note">What’s in it is kept.</span>'}`}</div>` : ''}</div>`;
}

export function wireCols(host, s, x, onChange) {
  const box = host.querySelector('.ccols'), at = (id) => `.ccols [data-chip="${id}"]`, has = (id) => colsOf(s, x).some((c) => c.id === id);
  // The columns as they show, to put back in another order (a number or date that's off keeps its place, first).
  const reorder = (id, to) => {
    const shown = colsOf(s, x).map((c) => c.id), i = shown.indexOf(id); if (i < 0) return false;
    if (to > i) to--; if (to === i || to < 0 || to >= shown.length) return false;
    shown.splice(i, 1); shown.splice(to, 0, id);
    const all = editCols(x), rest = all.filter((c) => !shown.includes(c.id)); const l = shown.map((k) => all.find((c) => c.id === k) || { id: k }); l.splice(l[0].id === 'num' ? 1 : 0, 0, ...rest); x.cols = l; return true;
  };
  if (box) {
    let drag = null; const clear = () => box.querySelector('.tcar')?.remove();
    const slot = (e) => { const l = [...box.querySelectorAll('.ccol:not(.new)')]; for (let i = 0; i < l.length; i++) { const r = l[i].getBoundingClientRect(); if (e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2)) return i; } return l.length; };
    const on = (n, f) => box.addEventListener(n, (e) => { if (n !== 'dragstart' && !drag) return; e.stopPropagation(); f(e); });
    on('dragstart', (e) => { const t = e.target.closest?.('.ccol:not(.new)'); if (!t) return; drag = t.dataset.chip; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setTimeout(() => t.classList.add('dragging')); });
    on('dragover', (e) => { e.preventDefault(); clear(); const c = document.createElement('span'); c.className = 'tcar'; box.insertBefore(c, box.querySelectorAll('.ccol')[slot(e)]); });
    on('dragleave', (e) => { if (!box.contains(e.relatedTarget)) clear(); });
    on('drop', (e) => { e.preventDefault(); clear(); const id = drag; drag = null; if (reorder(id, slot(e))) onChange({ focus: at(id) }); else box.querySelector('.dragging')?.classList.remove('dragging'); });
    on('dragend', () => { drag = null; clear(); box.querySelectorAll('.dragging').forEach((t) => t.classList.remove('dragging')); });
  }
  const cut = (id) => {
    const l = colsOf(s, x), i = l.findIndex((c) => c.id === id), c = l[i], next = l[i + 1] || l[i - 1]; if (id === 'topic' || !c) return;
    if (id === 'num') s.options.schedule.weeks = 'off';
    else { const all = editCols(x); x.cols = all.filter((y) => y.id !== id); if (isOwn(id)) (x.colsWas ??= {})[id] = c.name; }
    chip = null; onChange({ focus: at(next.id), toast: `${chipName(x, c)} taken out.`, undo: at(id) });
  };
  return {
    click(act, b) {
      if (act === 'cchip') { const id = b.dataset.chip; chip = chip?.sec === x.id && chip.id === id ? null : { sec: x.id, id }; onChange({ look: true, focus: at(id) }); return true; }
      if (act === 'ccut') { cut(chip.id); return true; }
      if (act === 'cadd') {
        let id = b.dataset.v;
        if (id === 'num') s.options.schedule.weeks = 'term';
        else {
          const all = editCols(x);
          if (id === 'own') { let n = 1; while (all.some((c) => c.id === 'x' + n) || x.colsWas?.['x' + n]) n++; id = 'x' + n; all.push({ id, name: 'New column' }); }
          else if (id === 'date') all.splice(all[0]?.id === 'num' ? 1 : 0, 0, { id });
          else if (isOwn(id)) { all.push({ id, name: x.colsWas[id] }); delete x.colsWas[id]; if (!Object.keys(x.colsWas).length) delete x.colsWas; }
          else if (id === 'reads') all.splice(all.findIndex((c) => c.id === 'topic') + 1, 0, { id });
          else all.push({ id });
        }
        chip = { sec: x.id, id }; onChange({ focus: id.startsWith('x') ? '[data-cname]' : at(id) }); if (isOwn(id)) host.querySelector('[data-cname]')?.select?.(); return true;
      }
      if (act === 'cdates') {
        const on = !!b.dataset.v; if (on === !x.noDates) return true;
        const dated = on ? 0 : s.sections.filter((y) => y.kind === 'assignments').flatMap((y) => y.groups.flatMap((g) => g.items)).filter((it) => it.seq && it.dates?.length === 1).length;
        setDates(x, on); const none = on ? x.terms.flatMap((t) => t.weeks).filter((w) => !w.date).length : 0, W = wordOf(x);
        onChange({ focus: `[data-act="cdates"][data-v="${b.dataset.v}"]`, ...(dated ? { toast: `No dates now. ${dated === 1 ? 'An assignment due on a date isn’t' : `${dated} assignments due on dates aren’t`} in the schedule: type “${W} 3” as the due date instead.` } : none ? { toast: `${none} ${none === 1 ? `${W.toLowerCase()} has` : `${plural(W.toLowerCase())} have`} no date yet: set the first class and days under Dates….` } : {}) });
        return true;
      }
      return false;
    },
    input(el) {
      if (el.dataset.cword != null) return true;   // (read when it's done: on change)
      if (el.dataset.cname == null) return false;
      const all = editCols(x), c = all.find((y) => y.id === chip.id) || (all.unshift({ id: chip.id }), all[0]), v = el.value.trim();
      if (v && v !== usualName(x, c.id)) c.name = v; else delete c.name;
      const t = host.querySelector(at(c.id) + ' span:last-child'); if (t) t.textContent = v || usualName(x, c.id) || 'Column';
      onChange({ soft: true, key: 'col:' + c.id }); return true;
    },
    change(el) {
      if (el.dataset.cword != null) {
        const was = wordOf(x), v = plain(el.value).trim().slice(0, 24); if ((v || 'Week') === was) { el.value = was; return true; }
        if (v && v !== 'Week') x.word = v; else delete x.word;
        if (x.noDates) renameDues(s, was, wordOf(x)); onChange({ focus: '[data-cword]' }); return true;
      }
      if (el.dataset.cwday != null) { if (el.checked) x.wday = true; else delete x.wday; onChange({ focus: '[data-cwday]' }); return true; }
      return el.dataset.cname != null;
    },
    key(e) {
      const t = e.target;
      if (t.dataset?.cword != null && e.key === 'Enter') { e.preventDefault(); t.blur(); return true; }
      if (t.dataset?.cname != null && ['Enter', 'Escape'].includes(e.key)) { e.preventDefault(); const id = chip.id; chip = null; onChange({ look: true, focus: at(id) }); return true; }
      const id = t.dataset?.chip; if (!id) return false;
      if (e.key === 'Escape' && chip) { e.preventDefault(); chip = null; onChange({ look: true, focus: at(id) }); return true; }
      if (id === '+' || !has(id)) return false;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const i = colsOf(s, x).findIndex((c) => c.id === id); if (reorder(id, e.key === 'ArrowLeft' ? i - 1 : i + 2)) onChange({ focus: at(id) }); return true; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); cut(id); return true; }
      return false;
    },
  };
}
