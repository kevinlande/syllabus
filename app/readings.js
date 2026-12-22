// A reading in the schedule's open week: what's typed becomes a reading as it's typed, with
// suggestions under the field (works in Linden, how a pasted reference was read, a DOI looked up,
// a search online), and its details for when they need correcting.
//   readingLine(r)        the reading as one line of text, as the field shows it
//   parseReading(v, old)  that text -> a reading, keeping what the old one knew (link, note…)
//   linkReading(r, e)     join it to a Linden entry; enrich(s): what the linked ones lack
//   readingBody(r, p, i)  the field and what's under it, for editor.js's row
//   wireReadings(…)       -> what the editor's handlers pass on

import { esc, plain, monthDay, readingText, readingOfEntry } from './model.js?v=2026-12-22.06';
import { readTyped, readCitation, onlyDoi, doiOf } from './citation.js?v=2026-12-22.06';
import { lindenCount, searchLinden, matchEntry, entryOf, needLinden } from './linden.js?v=2026-12-22.06';
import { byDoi, findOnline } from './lookup.js?v=2026-12-22.06';
import { getAt, setAt, noteHTML, lindenLink, ICON, MORE } from './editor.js?v=2026-12-22.06';

export const readingLine = (r) => (r.rec ? '[Rec] ' : '') + readingText(r).replace(/\*/g, '');
const lineOf = (r) => readingLine({ ...r, rec: false });
const same = (a, b) => plain(String(a ?? '')).trim().toLowerCase() === plain(String(b ?? '')).trim().toLowerCase();

export function linkReading(r, e) {
  const f = readingOfEntry(e); if (r.key !== e.k) delete r.lb; r.key = e.k;
  for (const k of ['doi', 'j', 'al']) if (!r[k] && f[k]) r[k] = f[k];
  return r;
}
export function parseReading(v, old = {}) {
  const r = readTyped(v); r.rec = r.rec || !!old.rec;
  for (const k of ['note', 'hidden', 'id', 'shelf']) if (old[k]) r[k] = old[k];
  if (!r.a || !r.t) return r;
  if (old.a && [same(old.a, r.a), same(old.t, r.t), same(old.y, r.y)].filter(Boolean).length > 1) {   // the same work, corrected
    for (const k of ['key', 'lb', 'doi', 'j', 'url', 'oa', 'ty']) if (old[k] && !r[k]) r[k] = old[k];
    if (old.al && same(old.a, r.a)) r.al = old.al;
    if (/\*/.test(old.t) && same(old.t, r.t)) r.t = old.t;   // (the field shows a title without its italics)
    if (old.pp && r.more && r.more.replace(/^[\s,;]+/, '') === old.pp) { r.pp = old.pp; delete r.more; }
  }
  if (!r.key) { const e = matchEntry(r); if (e) linkReading(r, e); }
  return r;
}
// Journals, DOIs and full author lists, from Linden, for the readings that lack them.
export async function enrich(s) {
  const all = [...(s.pool || []), ...s.sections.filter((x) => x.kind === 'schedule').flatMap((x) => x.terms.flatMap((t) => t.weeks.flatMap((w) => w.readings || [])))].filter((r) => r.a && r.t && !(r.j && r.al && r.doi));
  if (!all.length) return 0;
  await needLinden();
  let n = 0;
  for (const r of all) { const e = r.key ? entryOf(r.key) : matchEntry(r), was = JSON.stringify(r); if (e) linkReading(r, e); if (JSON.stringify(r) !== was) n++; }
  return n;
}

// ---- the row ------------------------------------------------------------------------------------
let det = null;   // the reading whose details are open
export const openDetails = (r) => { det = r; };
const status = (r) => (r.a && r.t ? '' : r.raw?.trim() ? 'Prints as typed. <button type="button" class="lnk" data-act="ronline">Find it online</button><button type="button" class="lnk" data-act="rdet">Fill in the details</button>' : '');
const link = (r, label) => (r.key ? `<a class="ic has" href="${esc(lindenLink(r.key))}" target="_blank" rel="noopener" title="In Linden: open it" aria-label="Open ${esc(label)} in Linden">${ICON.linden}</a>`
  : r.doi ? `<a class="ic" href="https://doi.org/${esc(encodeURI(r.doi))}" target="_blank" rel="noopener" title="Open doi.org/${esc(r.doi)}" aria-label="Open ${esc(label)} at its publisher">${ICON.linden}</a>` : '');
function details(r, p) {
  const f = (l, k, ph = '') => `<label class="fld"><span>${l}</span><input data-p="${esc(p)}.${k}" data-t="rdet" value="${esc(r[k] ?? '')}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  return `<div class="rdet" role="group" aria-label="Details">${f('Title', 't')}<div class="g2">${f('Author(s)', 'a', 'Nuñez et al.')}${f('Year', 'y')}</div><div class="g3">${f('Journal or book', 'j')}${f('DOI', 'doi', '10.…')}${f('Pages to read', 'pp', 'pp. 1–20, ch. 3')}</div><button type="button" class="lnk" data-act="rdetdone">Done</button></div>`;
}
export function readingBody(r, p, i, noteOpen) {
  const line = lineOf(r), label = line || 'reading ' + (i + 1);
  return `<div class="rdf"><div class="rfw"><textarea rows="1" data-p="${esc(p)}" data-t="reading" role="combobox" aria-expanded="false" aria-autocomplete="list" aria-label="Reading ${i + 1}" placeholder="Author or title, a reference, or a DOI" spellcheck="false" autocomplete="off">${esc(line)}</textarea></div>
    <button type="button" class="recb" data-act="rrec" aria-pressed="${!!r.rec}" title="${r.rec ? 'Recommended: click to make it required' : 'Make it recommended, not required'}">Rec.</button>
    <span class="racts">${r.hidden ? `<button type="button" class="ic has" data-act="rhide" title="Hidden: kept here, not printed. Click to print it." aria-label="Show ${esc(label)} on the page">${ICON.eyeOff}</button>` : ''}<span class="rlk">${link(r, label)}</span>
    <button type="button" class="ic rmore" data-act="rmore" aria-haspopup="menu" title="Details, note, hide, move, delete" aria-label="More for ${esc(label)}">${MORE}</button></span></div>
    <div class="rst">${status(r)}</div>${noteHTML(r, p, noteOpen, label)}${det === r ? details(r, p) : ''}`;
}

// ---- suggestions ----------------------------------------------------------------------------------
let box = null, ids = 0;   // { p, q, opts: [{ kind, r }], on, busy }
const HEAD = { linden: 'In Linden', net: 'Found online', read: 'As you typed it' };

export function wireReadings(host, s, x, onChange) {
  if (x.kind !== 'schedule') return null;
  box = null;
  const grows = CSS.supports('field-sizing', 'content');
  const fit = (t) => { if (grows) return; t.style.height = ''; t.style.height = t.scrollHeight + 2 + 'px'; };
  if (!grows) host.querySelectorAll('[data-t="reading"]').forEach(fit);
  const area = (p) => host.querySelector(`[data-t="reading"][data-p="${p}"]`);
  const sel = (p) => { const k = p.lastIndexOf('.'); return `[data-l="${p.slice(0, k)}"][data-i="${p.slice(k + 1)}"]`; };
  const pathOf = (el) => { const r = el.closest('.erow.rd'); return `${r.dataset.l}.${r.dataset.i}`; };
  const field = (p) => `[data-p="${p}"][data-t="reading"]`;

  // Where a work is already: in another week, or in the sandbox.
  const key = (r) => plain(r.t || '').normalize('NFD').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 40);
  const sameWork = (a, b) => (a.key && a.key === b.key) || (!!key(a) && key(a) === key(b) && String(a.y) === String(b.y));
  const inPool = (r) => (s.pool || []).findIndex((y) => sameWork(y, r));
  const already = (r) => {
    const me = getAt(x, box.p);
    for (const t of x.terms) for (const w of t.weeks) if ((w.readings || []).some((y) => y !== me && sameWork(y, r))) return w.date ? `already on ${monthDay(w.date)}` : 'already in the schedule';
    return inPool(r) >= 0 ? 'in the sandbox' : '';
  };
  const show = (r) => { const m = [r.j && esc(r.j), r.pp && `read ${esc(r.pp)}`, r.more && esc(r.more)].filter(Boolean).join(' · '), d = already(r); return `<b>${esc(r.a)}</b> (${esc(r.y)}) ${esc(plain(r.t))}${m || d ? `<small>${m}${m && d ? ' · ' : ''}${d ? `<span class="warnt">${d}</span>` : ''}</small>` : ''}`; };

  function options(q) {
    if (onlyDoi(q)) return [{ kind: 'busy' }];
    const got = readCitation(q), typed = readTyped(q), o = [];
    let hits = q.trim().length > 1 ? searchLinden(q, 5) : [];
    if (!hits.length && typed.t) { const e = matchEntry(typed); hits = e ? [e] : searchLinden(`${typed.a.replace(/ (et al\.|&).*$/, '')} ${plain(typed.t).split(/\s+/).slice(0, 4).join(' ')}`, 3); }
    for (const e of hits) o.push({ kind: 'linden', r: { ...readingOfEntry(e), ...(typed.pp || got?.pp ? { pp: typed.pp || got.pp } : {}) } });
    if (typed.t) o.push({ kind: 'read', r: typed }); else o.push({ kind: 'typed' });
    if (q.trim().length > 5) o.push({ kind: 'online' });
    return o;
  }
  const shut = () => { box = null; paint(); };
  function paint() {
    host.querySelector('.rbox')?.remove();
    host.querySelectorAll('[data-t="reading"][aria-expanded="true"]').forEach((t) => { t.setAttribute('aria-expanded', 'false'); t.removeAttribute('aria-activedescendant'); t.removeAttribute('aria-controls'); });
    const t = box && area(box.p); if (!t) return;
    const el = document.createElement('div'), id = 'rbox' + ++ids; let was = '';
    el.className = 'rbox'; el.id = id; el.setAttribute('role', 'listbox'); el.setAttribute('aria-label', 'Suggestions');
    el.innerHTML = box.busy ? '<div class="gh" role="status">Looking it up…</div>' : box.opts.map((o, k) => {
      const h = HEAD[o.kind] && o.kind !== was ? `<div class="gh" role="presentation">${HEAD[o.kind]}</div>` : ''; was = o.kind;
      return h + (o.kind === 'none' ? `<div class="gh" role="alert">${esc(o.msg)}</div>` : `<div class="op${o.r ? '' : ' alt'}" role="option" id="${id}-${k}" data-act="rpick" data-k="${k}" aria-selected="${k === box.on}">${o.r ? show(o.r) : o.kind === 'typed' ? `Keep as typed: “${esc(box.q)}”` : 'Find it online…'}</div>`);
    }).join('');
    t.parentElement.append(el); t.setAttribute('aria-expanded', 'true'); t.setAttribute('aria-controls', id);
    if (!box.busy) t.setAttribute('aria-activedescendant', `${id}-${box.on}`);
    (box.moved && el.querySelector('[aria-selected="true"]') || el).scrollIntoView({ block: 'nearest' });
  }
  function suggest(p, q) {
    if (!q.trim()) return shut();
    box = { p, q, opts: options(q), on: 0 };
    if (box.opts[0].kind === 'busy') return look(box);
    paint();
  }
  // Online: the DOI, or a search with what was typed. Works Linden has are offered as Linden's.
  async function look(b) {
    b.busy = true; paint();
    try {
      const doi = onlyDoi(b.q) && doiOf(b.q);
      if (doi) { await new Promise((ok) => setTimeout(ok, 400)); if (box !== b) return; }   // (still typing it, perhaps)
      const typed = readTyped(b.q), l = doi ? [await byDoi(doi)] : await findOnline(typed.t ? `${typed.a} ${plain(typed.t)} ${typed.y}` : b.q);
      if (box !== b) return;
      const o = l.map((r) => { const e = matchEntry(r); return { kind: e ? 'linden' : 'net', r: { ...(e ? readingOfEntry(e) : r), ...(typed.pp ? { pp: typed.pp } : {}) } }; });
      b.opts = [...o.filter((y) => y.kind === 'linden'), ...o.filter((y) => y.kind === 'net')]; b.on = 0;
      if (!b.opts.length) { b.opts = [{ kind: 'none', msg: 'Nothing found.' }]; b.on = 1; }
    } catch (e) { if (box !== b) return; b.opts = [{ kind: 'none', msg: e.message }]; b.on = 1; }
    b.opts.push({ kind: 'typed' }); b.busy = false; paint();
  }
  function pick(k) {
    const b = box, o = b?.opts[k]; if (!o || b.busy || o.kind === 'none') return;
    if (o.kind === 'online') { area(b.p).focus(); return void look(b); }
    if (o.kind === 'read' || o.kind === 'typed') { shut(); refresh(area(b.p)); return; }   // (it's that already)
    const old = getAt(x, b.p), r = { ...o.r, rec: !!old.rec }; let toast;
    for (const y of ['note', 'hidden', 'id']) if (old[y]) r[y] = old[y];
    const at = inPool(r); if (at >= 0) { const [y] = s.pool.splice(at, 1); for (const z of ['note', 'id', 'shelf']) if (!r[z] && y[z]) r[z] = y[z]; toast = `${r.a} ${r.y} was in the sandbox: it’s here now.`; }
    if (det === old) det = r;
    setAt(x, b.p, r); box = null;
    onChange({ focus: field(b.p), caret: lineOf(r).length, ...(toast ? { toast, undo: field(b.p) } : {}) });
  }
  // What's beside and under the field, after typing in it (the field itself stays as it is).
  function refresh(t) {
    const row = t?.closest('.erow.rd'), r = row && getAt(x, pathOf(t)); if (!r) return;
    row.querySelector('.rlk').innerHTML = link(r, lineOf(r)); row.querySelector('.rst').innerHTML = status(r);
  }

  return {
    // (after the editor has put the text in as a reading)
    typed(t) { fit(t); suggest(t.dataset.p, t.value); },
    set(t, v) { const old = getAt(x, t.dataset.p) || {}, r = parseReading(v, old); if (det === old) det = r; setAt(x, t.dataset.p, r); },
    detail(t) {
      const k = t.dataset.p.split('.').pop(), p = t.dataset.p.slice(0, -k.length - 1), r = getAt(x, p), v = t.value.trim();
      if (r.a && r.t) delete r.raw;
      r[k] = k === 'y' && /^\d{4}$/.test(v) ? +v : k === 'doi' ? doiOf(v) || v : v; if (!r[k]) delete r[k];
      if (k === 'a') delete r.al;
      if (r.a && r.t) r.y ||= 'n.d.';
      const a = area(p); a.value = lineOf(r); fit(a); refresh(a);
    },
    focusin(t) { if (t.dataset?.t === 'reading' && !lindenCount()) needLinden().then(() => { if (box && !box.busy && document.activeElement === area(box.p)) suggest(box.p, area(box.p).value); }).catch(() => { /* no Linden: references and lookups still work */ }); },
    // (a moment later: the row changing height under the pointer would lose the click that left it)
    focusout(t) { if (t.dataset?.t !== 'reading') return; setTimeout(() => { if (!t.isConnected || document.activeElement === t) return; if (box?.p === t.dataset.p) shut(); refresh(t); }, 200); },
    key(e) {
      const t = e.target; if (t.dataset?.t !== 'reading') {
        if (e.key === 'Escape' && t.dataset?.t === 'rdet') { e.preventDefault(); this.click('rdetdone', t); return true; }
        return false;
      }
      if (!box || e.isComposing) return false;
      if (/^Arrow(Up|Down)$/.test(e.key) && !box.busy) { e.preventDefault(); const n = box.opts.length, d = e.key === 'ArrowDown' ? 1 : -1; do box.on = (box.on + d + n) % n; while (box.opts[box.on].kind === 'none'); box.moved = true; paint(); return true; }
      if (e.key === 'Escape') { e.preventDefault(); shut(); return true; }
      // Enter takes a suggestion; when the text already is the reading, it goes on to the next one.
      if (e.key === 'Enter') { const o = box.opts[box.on]; if (box.busy || o?.r && o.kind !== 'read' || o?.kind === 'online') { e.preventDefault(); pick(box.on); return true; } shut(); }
      return false;
    },
    click(act, b) {
      if (act === 'rpick') { pick(+b.dataset.k); return true; }
      if (!/^r(rec|det|detdone|online)$/.test(act)) return false;
      const p = pathOf(b), r = getAt(x, p);
      if (act === 'rrec') { r.rec = !r.rec; onChange({ focus: `${sel(p)} [data-act="rrec"]` }); }
      if (act === 'rdet') { det = r; onChange({ look: true, focus: `[data-p="${p}.t"]` }); }
      if (act === 'rdetdone') { det = null; onChange({ look: true, focus: `${sel(p)} [data-act="rmore"]` }); }
      if (act === 'ronline') { const t = area(p); t.focus(); box = { p, q: t.value, opts: [], on: 0 }; look(box); }
      return true;
    },
  };
}
