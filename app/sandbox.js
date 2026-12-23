// The readings sandbox: the course's possible readings (S.pool, kept in the course file for every
// offering), beside the schedule. None is printed. Drag one onto a week to use it, and from a week
// back here to set it aside; a reading is in one place at a time. Any reading, here or in a week,
// can be hidden (here: tucked under Hidden; in a week: kept there but not printed) and can carry a
// note only the instructor sees.
//   drawSandbox(host, ctx)   ctx = { S, sched (the schedule section), changed(o), toast(msg),
//                                    importList(file), linden: { on (there may be one), count(), load(), search(q), match(r) } }

import { esc, plain, readingOfEntry } from './model.js?v=2026-12-23.02';
import { linkReading, parseReading, readingLine } from './readings.js?v=2026-12-23.02';
import { getAt, popup, ICON, noteHTML, lindenLink, editorDrag, setOpenNote } from './editor.js?v=2026-12-23.02';
import { addToLinden, canAdd } from './addlinden.js?v=2026-12-23.02';
import { rid } from './course.js?v=2026-12-23.02';
import { numsOf, wordOf, titleOf } from './shape.js?v=2026-12-23.02';

let filter = 'unused', query = '', openNote = null, poolDrag = null, ctxNow = null, lindenMsg = '';
const lindenHere = () => !!ctxNow?.linden.count();
const ALL = 'In the schedule';

// Every reading in the schedule: { r, l (its list's path in the section), i, ti, wi, n (week no.) }
function placed(sched) {
  const out = [], nums = numsOf(ctxNow.S, sched);
  (sched?.terms || []).forEach((t, ti) => { t.weeks.forEach((w, wi) => { const n = nums[ti][wi].num; (w.readings || []).forEach((r, i) => out.push({ r, l: `terms.${ti}.weeks.${wi}.readings`, i, ti, wi, n, w, t })); }); });
  return out;
}
const weekName = (w, n) => `${wordOf(ctxNow?.sched)} ${n}${w.date ? ' · ' + new Date(w.date + 'T12:00:00Z').toLocaleDateString('en-CA', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : ''}`;
const label = (r) => readingLine({ ...r, rec: false }) || 'reading';

function card(r, where, wk) {
  const k = where, lab = label(r), np = 'pool:' + k;
  return `<div class="card ${wk ? 'placed' : ''}">
    <div class="sbr ${r.hidden ? 'hid' : ''}" data-k="${esc(k)}">
      <button type="button" class="grip" draggable="true" data-pg aria-label="Move ${esc(lab)}: drag onto a week, or press Enter to choose one" title="Drag onto a week (or press Enter)">${ICON.grip}</button>
      <span class="cite">${r.a && r.t ? `${esc(plain(r.a))} (${esc(r.y)}) <i>${esc(plain(r.t))}</i>` : esc(plain(r.raw || ''))}</span>
      <span class="racts">
        <button type="button" class="ic ${r.note ? 'has' : ''}" data-sa="note" aria-expanded="${openNote === k}" title="${r.note ? 'Your note' : 'Add a note'} (only you see it; never printed)" aria-label="${r.note ? 'Edit your note on' : 'Add a note to'} ${esc(lab)}">${r.note ? ICON.noteOn : ICON.note}</button>
        <button type="button" class="ic ${r.hidden ? 'has' : ''}" data-sa="hide" aria-pressed="${!!r.hidden}" title="${r.hidden ? 'Hidden. Click to show it again.' : wk ? 'Hide from the printed syllabus (it stays in its week)' : 'Hide: tuck it away under Hidden'}" aria-label="${r.hidden ? 'Show' : 'Hide'} ${esc(lab)}">${r.hidden ? ICON.eyeOff : ICON.eye}</button>
        <button type="button" class="ic" data-sa="more" aria-haspopup="menu" title="More" aria-label="More for ${esc(lab)}"><svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/></svg></button>
      </span>
    </div>
    ${openNote === k ? noteHTML(r, np, true, lab).replace('data-act="notedone"', 'data-sa="notedone"') : r.note ? `<button type="button" class="nline" data-sa="note" data-k="${esc(k)}">${ICON.small}<span>${esc(r.note)}</span></button>` : ''}
    <div class="meta">${wk ? `<button type="button" class="pill wkp" data-go="${esc(wk.l)}">${esc(weekName(wk.w, wk.n))}${wk.r.rec ? ' · Rec.' : ''}</button>` : ''}${r.key ? `<a class="pill" href="${esc(lindenLink(r.key))}" target="_blank" rel="noopener" title="Open in Linden">In Linden</a>` : !lindenHere() ? '' : canAdd(r) ? `<button type="button" class="pill addl" data-sa="addl" title="Opens Linden’s Add form, filled in, for you to check and save">+ Add to Linden</button>` : r.a && r.t ? '<button type="button" class="pill addl" data-sa="linkl" title="Linden has this one">Link to Linden</button>' : '<span class="pill out">Not in Linden</span>'}${r.rec && !wk ? '<span class="pill">Recommended</span>' : ''}</div>
  </div>`;
}

export function drawSandbox(host, ctx) {
  ctxNow = ctx;
  const { S, sched } = ctx, pool = S.pool, q = query.trim().toLowerCase();
  const inWeeks = placed(sched);
  const matchQ = (r) => !q || `${r.a} ${r.y} ${r.t} ${r.raw || ''} ${r.note || ''} ${r.shelf || ''}`.toLowerCase().includes(q);
  const items = [];
  for (const r of pool) {
    if (!matchQ(r)) continue;
    if (filter === 'unused' && r.hidden) continue;
    if (filter === 'notes' && !r.note) continue;
    if (filter === 'hidden' && !r.hidden) continue;
    items.push({ r, k: 'p:' + r.id, shelf: r.shelf || 'Unsorted' });
  }
  if (filter !== 'unused') for (const x of inWeeks) {
    if (!matchQ(x.r) || (filter === 'notes' && !x.r.note) || (filter === 'hidden' && !x.r.hidden)) continue;
    items.push({ r: x.r, k: `w:${x.l}.${x.i}`, shelf: ALL, wk: x });
  }
  const shelves = new Map();
  for (const it of items) { if (!shelves.has(it.shelf)) shelves.set(it.shelf, []); shelves.get(it.shelf).push(it); }
  const order = [...shelves.keys()].sort((a, b) => (a === ALL) - (b === ALL) || (a === 'Unsorted') - (b === 'Unsorted') || a.localeCompare(b));
  const hidden = pool.filter((r) => r.hidden).length;
  const hits = q.length > 1 ? ctx.linden.search(query) : [];
  const typed = parseReading(query.trim());
  const lindenBox = !q ? '' : `<div class="lhits" role="group" aria-label="Add a reading">
    ${ctx.linden.count() ? (hits.length ? `<div class="mh">From Linden</div>` + hits.map((e) => { const r = readingOfEntry(e); return `<button type="button" class="lhit" data-add="${esc(e.k)}"><b>+</b> ${esc(r.a)} (${esc(r.y)}) <i>${esc(r.t)}</i></button>`; }).join('') : '<div class="mh">Nothing in Linden matches</div>')
      : !ctx.linden.on ? '' : `<button type="button" class="lhit" data-sa="loadlinden"><b>⌕</b> Search your Linden library${lindenMsg ? ` <span class="warn">${esc(lindenMsg)}</span>` : ''}</button>`}
    <button type="button" class="lhit" data-add=""><b>+</b> Add as typed: ${typed.a && typed.t ? `${esc(typed.a)} (${esc(typed.y)}) <i>${esc(typed.t)}</i>` : esc(query.trim())}</button></div>`;
  const linkable = ctx.linden.count() ? [...pool, ...inWeeks.map((x) => x.r)].filter((r) => !r.key && ctx.linden.match(r)) : [];
  const keep = host.querySelector('#sbQ') === document.activeElement, caret = host.querySelector('#sbQ')?.selectionStart;
  host.innerHTML = `<div class="sbh">
      <div class="sbt"><h2>Readings sandbox</h2><span class="n">${pool.length}${hidden ? ` · ${hidden} hidden` : ''}</span><span class="sp"></span><button type="button" class="ic" data-sa="close" title="Close the sandbox" aria-label="Close the readings sandbox"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p>Possible readings for ${esc(S.course.code || 'this course')}, kept for every offering. Not printed: drag one onto a week to use it.</p>
      <div class="find"><input id="sbQ" type="search" value="${esc(query)}" placeholder="${ctx.linden.on ? 'Filter, or find in Linden to add…' : 'Filter, or type a reading to add…'}" aria-label="${ctx.linden.on ? 'Filter the sandbox, or find a reading in Linden to add' : 'Filter the sandbox, or type a reading to add'}" autocomplete="off"></div>
      ${lindenBox}
      ${ctx.linden.on ? `<div class="lbar"><button type="button" class="b sm" data-sa="refresh" title="Pick up corrections made in Linden">Refresh from Linden${ctx.linden.corrected() ? ` <span class="nn">${ctx.linden.corrected()}<span class="sr"> corrected</span></span>` : ''}</button><button type="button" class="b sm" data-sa="papers" title="The schedule’s PDFs, named by week, in a Drive folder or a .zip">Get the PDFs…</button><button type="button" class="b sm" data-sa="group" title="The schedule’s readings, together in a group in Linden">Linden group…</button></div>` : ''}
      <button type="button" class="lnk imp" data-sa="implist" title="A .bib or .ris file, or CSL JSON: Zotero, Mendeley, EndNote and Linden make them">Import a reading list…</button><input type="file" id="sbFile" accept=".bib,.ris,.json,.txt" hidden>
      ${linkable.length ? `<button type="button" class="b sm linkall" data-sa="linkall" title="Readings typed or imported that Linden has (same first author, year and title)">Link ${linkable.length} reading${linkable.length === 1 ? '' : 's'} to Linden</button>` : ''}
      <div class="chips" role="group" aria-label="Show">${[['unused', 'Not yet used'], ['all', 'All'], ['notes', 'With notes'], ['hidden', 'Hidden']].map(([f, t]) => `<button type="button" class="chip" data-f="${f}" aria-pressed="${filter === f}">${t}</button>`).join('')}</div>
    </div>
    <div class="sbl">
      <div class="drophint">Drop a reading here to take it off its week</div>
      ${order.length ? order.map((s) => `<details class="shelf" open><summary><svg class="tw" width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M3 1l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${esc(s)} <span class="c">${shelves.get(s).length}</span></summary>
        ${shelves.get(s).map((it) => card(it.r, it.k, it.wk)).join('')}</details>`).join('')
      : `<p class="empty-sb">${pool.length || filter !== 'unused' ? (q ? 'Nothing here matches.' : filter === 'unused' ? 'Every reading here is in use or hidden.' : 'Nothing to show.') : `Empty so far. ${ctx.linden.on ? 'Find readings in Linden above, type one in' : 'Type one in above, import a list'}, or drag one here from a week.`}</p>`}
    </div>`;
  if (keep) { const i = host.querySelector('#sbQ'); i.focus(); try { i.setSelectionRange(caret, caret); } catch { /* fine */ } }
  if (openNote) setTimeout(() => host.querySelector('textarea[data-t="note"]')?.focus(), 0);
  wire(host, ctx);
}

// The reading a card stands for, and where it is.
function find(ctx, k) {
  if (k.startsWith('p:')) { const i = ctx.S.pool.findIndex((r) => r.id === k.slice(2)); return i < 0 ? null : { r: ctx.S.pool[i], pool: true, i }; }
  const p = k.slice(2), l = p.slice(0, p.lastIndexOf('.')), i = +p.slice(p.lastIndexOf('.') + 1);
  const list = getAt(ctx.sched, l); return list?.[i] ? { r: list[i], l, i, list } : null;
}
function take(ctx, at) { if (at.pool) ctx.S.pool.splice(at.i, 1); else at.list.splice(at.i, 1); return at.r; }
// Into a week (its readings list l, at place `to`), or back into the sandbox (l null).
export function moveReading(ctx, k, l, to, dragged) {
  const at = find(ctx, k); if (!at) return;
  if (l && !at.pool && at.l === l && to > at.i) to--;
  const r = take(ctx, at);
  if (!l) { r.id ??= rid('r'); ctx.S.pool.unshift(r); ctx.changed({ toast: `${label(r)}: back in the sandbox.` }); return; }
  let list = getAt(ctx.sched, l); if (!list) { const w = getAt(ctx.sched, l.replace(/\.readings$/, '')); list = w.readings = []; }
  list.splice(to ?? list.length, 0, r);
  const w = getAt(ctx.sched, l.replace(/\.readings$/, '')); if (w.tba) w.tba = false;
  const wk = placed(ctx.sched).find((x) => x.r === r);
  ctx.changed({ toast: `${label(r)} → ${weekName(wk.w, wk.n)}${r.hidden ? ' (hidden: not printed)' : ''}`, undo: true, ...(dragged ? { flash: `[data-rlp="${l}"]` } : { focus: `[data-l="${l}"][data-i="${list.indexOf(r)}"] > [data-grip]` }) });
}

function wire(host, ctx) {
  const q = host.querySelector('#sbQ'), fi = host.querySelector('#sbFile');
  fi.onchange = () => { const f = fi.files[0]; fi.value = ''; if (f) ctx.importList(f); };
  q.oninput = () => { query = q.value; drawSandbox(host, ctx); };
  q.onkeydown = (e) => {
    if (e.key === 'Escape' && query) { e.preventDefault(); query = ''; drawSandbox(host, ctx); }
    if (e.key === 'Enter') { e.preventDefault(); host.querySelector('.lhit[data-add]')?.click(); }
  };
  host.onclick = async (e) => {
    const f = e.target.closest('[data-f]'); if (f) { filter = f.dataset.f; return drawSandbox(host, ctx); }
    const add = e.target.closest('[data-add]');
    if (add) {
      let r;
      if (add.dataset.add) { const hit = ctx.linden.search(query).find((x) => x.k === add.dataset.add); r = readingOfEntry(hit); }
      else { r = parseReading(query.trim()); }
      if (!r.a && !r.raw) return;
      if (r.key && [...ctx.S.pool, ...placed(ctx.sched).map((x) => x.r)].some((x) => x.key === r.key)) { ctx.toast(`${label(r)} is already ${ctx.S.pool.some((x) => x.key === r.key) ? 'in the sandbox' : 'in the schedule'}.`); return; }
      r.id = rid('r'); delete r.rec; r.rec = false;
      ctx.S.pool.unshift(r); query = ''; if (filter === 'hidden') filter = 'unused';
      ctx.changed({ toast: `${label(r)} added to the sandbox.` });
      setTimeout(() => document.querySelector('#sbQ')?.focus(), 0);
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { const row = document.querySelector(`#edPane .erow.wk[data-rlp="${CSS.escape(go.dataset.go)}"]`); row?.scrollIntoView({ block: 'center', behavior: 'smooth' }); row?.classList.add('flash'); setTimeout(() => row?.classList.remove('flash'), 1500); return; }
    const b = e.target.closest('[data-sa]'); if (!b) return;
    const act = b.dataset.sa, k = b.dataset.k || b.closest('[data-k]')?.dataset.k || b.closest('.card')?.querySelector('[data-k]')?.dataset.k;
    if (act === 'close') return ctx.close();
    if (act === 'implist') return fi.click();
    if (act === 'refresh') return ctx.linden.refresh();
    if (act === 'papers') return ctx.linden.papers();
    if (act === 'group') return ctx.linden.group();
    if (act === 'loadlinden') {
      lindenMsg = ''; b.disabled = true; b.innerHTML = '<b>⌕</b> Opening your Linden library…';
      try { await ctx.linden.load(); } catch (err) { lindenMsg = err.message; }
      return drawSandbox(host, ctx);
    }
    if (act === 'linkall') {
      let n = 0;
      for (const r of [...ctx.S.pool, ...placed(ctx.sched).map((x) => x.r)]) { if (r.key) continue; const m = ctx.linden.match(r); if (m) { linkReading(r, m); n++; } }
      return ctx.changed({ toast: `${n} reading${n === 1 ? '' : 's'} linked to Linden.` });
    }
    if (act === 'notedone') { openNote = null; return drawSandbox(host, ctx); }
    const at = k && find(ctx, k); if (!at) return;
    if (act === 'addl') return addToLinden(at.r);
    if (act === 'linkl') { const m = ctx.linden.match(at.r); if (m) { linkReading(at.r, m); ctx.changed({ toast: 'Linked to Linden.', undo: true }); } return; }
    if (act === 'note') { openNote = openNote === k ? null : k; return drawSandbox(host, ctx); }
    if (act === 'hide') { at.r.hidden = !at.r.hidden; if (!at.r.hidden) delete at.r.hidden; return ctx.changed({ toast: at.r.hidden ? (at.pool ? 'Hidden: it’s under Hidden now.' : 'Hidden: kept in its week, not printed.') : 'Shown again.' }); }
    if (act === 'more') return more(b, ctx, k, at);
  };
  host.oninput = (e) => {
    const t = e.target; if (t.dataset.t !== 'note' || !openNote) return;
    const at = find(ctx, openNote); if (!at) return;
    if (t.value.trim()) at.r.note = t.value; else delete at.r.note;
    ctx.changed({ soft: true, key: 'note:' + openNote, quiet: true });
  };
  host.onkeydown = (e) => {
    if (e.key === 'Escape' && e.target.dataset.t === 'note') { e.preventDefault(); const k = openNote; openNote = null; drawSandbox(host, ctx); host.querySelector(`[data-k="${CSS.escape(k)}"] [data-sa="note"]`)?.focus(); return; }
    const g = e.target.closest('[data-pg]'); if (!g || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); weeksMenu(g, ctx, g.closest('[data-k]').dataset.k);
  };
  // dragging a card out
  host.ondragstart = (e) => {
    const g = e.target.closest('[data-pg]'); if (!g) return;
    poolDrag = g.closest('[data-k]').dataset.k; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '');
    try { e.dataTransfer.setDragImage(g.closest('.card'), 12, 14); } catch { /* fine */ }
    g.closest('.card').classList.add('dragging');
  };
  host.ondragend = () => { poolDrag = null; host.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); clearDrop(); };
  // a reading from a week dropped here
  host.ondragover = (e) => { if (!editorDrag()) return; e.preventDefault(); host.classList.add('dropin'); };
  host.ondragleave = (e) => { if (!host.contains(e.relatedTarget)) host.classList.remove('dropin'); };
  host.ondrop = (e) => { const d = editorDrag(); host.classList.remove('dropin'); if (!d) return; e.preventDefault(); setOpenNote(null); moveReading(ctx, `w:${d.l}.${d.i}`, null); };
}

function weekItems(ctx, k) {
  const at = find(ctx, k), items = [{ head: 'Move to' }];
  const nums = numsOf(ctx.S, ctx.sched);
  (ctx.sched?.terms || []).forEach((t, ti) => { t.weeks.forEach((w, wi) => {
    if (w.kind === 'off') return; const n = nums[ti][wi].num;
    const l = `terms.${ti}.weeks.${wi}.readings`; if (at && !at.pool && at.l === l) return;
    items.push({ label: `${weekName(w, n)}: ${plain(titleOf(w))}`.replace(/: $/, ''), run: () => moveReading(ctx, k, l) });
  }); });
  return items;
}
function weeksMenu(btn, ctx, k) {
  const at = find(ctx, k);
  popup(btn, [...weekItems(ctx, k), ...(at && !at.pool ? [{ label: 'Back to the sandbox', run: () => moveReading(ctx, k, null) }] : [])]);
}
function more(btn, ctx, k, at) {
  const r = at.r, shelves = [...new Set(ctx.S.pool.map((x) => x.shelf).filter(Boolean))].sort();
  const items = [];
  if (at.pool) {
    items.push({ label: 'Move to a week…', run: () => weeksMenu(btn, ctx, k) });
    items.push({ label: r.rec ? 'Make it required' : 'Make it recommended', run: () => { r.rec = !r.rec; ctx.changed({}); } });
    items.push({ head: 'Shelf' });
    for (const s of shelves) if (s !== r.shelf) items.push({ label: s, run: () => { r.shelf = s; ctx.changed({}); } });
    items.push({ label: 'New shelf…', run: () => { const s = prompt('Name the shelf (a topic, say):', ''); if (s?.trim()) { r.shelf = s.trim(); ctx.changed({}); } } });
    if (r.shelf) items.push({ label: 'Take off the shelf', run: () => { delete r.shelf; ctx.changed({}); } });
    items.push({ head: '' });
  } else items.push({ label: 'Back to the sandbox', run: () => moveReading(ctx, k, null) });
  if (r.key) items.push({ label: 'Open in Linden', run: () => window.open(lindenLink(r.key), '_blank', 'noopener') });
  else if (canAdd(r)) items.push({ label: 'Add to Linden…', run: () => addToLinden(r) });
  else if (ctx.linden.on) items.push({ label: 'Find it in Linden', run: () => { const m = ctx.linden.match(r); if (m) { linkReading(r, m); ctx.changed({ toast: 'Found in Linden: linked.' }); } else ctx.toast(ctx.linden.count() ? 'Not found in Linden by author, year and title.' : 'Search your Linden library first (type in the field above).'); } });
  if (at.pool) items.push({ label: 'Delete from the sandbox', danger: true, run: () => { take(ctx, at); ctx.changed({ toast: `${label(r)} deleted.`, undo: true }); } });
  popup(btn, items.filter((it, i, a) => !(it.head === '' && (i === a.length - 1))));
}

// Readings dragged from the sandbox onto the editor's weeks (the editor itself moves its own).
export function sandboxDrops(ed) {
  const spot = (e) => {
    if (!poolDrag || !ctxNow) return null;
    const rd = e.target.closest('.erow.rd'), wk = e.target.closest('.erow.wk');
    if (!wk) return null;
    if (!wk.dataset.rlp) return null;
    if (rd) { const b = rd.getBoundingClientRect(), after = e.clientY > b.top + b.height / 2; return { l: rd.dataset.l, to: +rd.dataset.i + (after ? 1 : 0), mark: rd, cls: after ? 'dropa' : 'dropb' }; }
    return { l: wk.dataset.rlp, mark: wk, cls: 'dropin' };
  };
  ed.addEventListener('dragover', (e) => { const s = spot(e); clearDrop(); if (!s) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; s.mark.classList.add(s.cls); });
  ed.addEventListener('drop', (e) => { const s = spot(e); clearDrop(); if (!s) return; e.preventDefault(); const k = poolDrag; poolDrag = null; moveReading(ctxNow, k, s.l, s.to, true); });
}
function clearDrop() { document.querySelectorAll('#edPane .dropb, #edPane .dropa, #edPane .dropin').forEach((x) => x.classList.remove('dropb', 'dropa', 'dropin')); }
export const sandboxCount = (S) => S?.pool?.length || 0;
