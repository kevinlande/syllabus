// Refresh from Linden: what a linked reading says, beside what Linden says now. Nothing changes until
// it's chosen in the dialog (main.js). A reading remembers what Linden said when they last agreed
// (r.lb, short hashes), so a correction made in Linden can be told from wording changed here.
//   changesIn(S) -> { rows: [{ r, e, k, from, to, kind }], gone: [r], moved: [[r, e]] }
//     kind: 'fill' (blank here), 'linden' (corrected in Linden), 'own' (worded differently here)

import { esc, plain, readingOfEntry } from './model.js?v=2026-12-23.07';
import { entryOf, matchEntry } from './linden.js?v=2026-12-23.07';

export const FIELDS = [['t', 'Title'], ['a', 'Author'], ['al', 'All authors'], ['y', 'Year'], ['j', 'Journal or book'], ['doi', 'DOI']];
const same = (v) => plain(String(v ?? '')).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[‐-―]/g, '-').replace(/\s+/g, ' ').trim();
const hash = (v) => { const s = same(v); if (!s) return ''; let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36); };
export const baseOf = (e) => { const f = readingOfEntry(e); return FIELDS.map(([k]) => hash(f[k])).join('.'); };
export const readingsIn = (S) => [...(S.pool || []), ...S.sections.filter((x) => x.kind === 'schedule').flatMap((x) => x.terms.flatMap((t) => t.weeks.flatMap((w) => w.readings || [])))];

export function changesIn(S) {
  const out = { rows: [], gone: [], moved: [] };
  for (const r of readingsIn(S)) {
    if (!r.key) continue;
    let e = entryOf(r.key);
    if (!e) { e = matchEntry(r); if (!e) { out.gone.push(r); continue; } out.moved.push([r, e]); }
    const f = readingOfEntry(e), was = r.lb?.split('.');
    FIELDS.forEach(([k], i) => {
      const to = same(f[k]), from = same(r[k]); if (!to || to === from || to === 'n.d.' || (k === 'a' && f.a === 'Anon.')) return;
      out.rows.push({ r, e, k, from: String(r[k] ?? ''), to: f[k], kind: !from ? 'fill' : was && hash(from) === was[i] ? 'linden' : 'own' });
    });
  }
  return out;
}
// A linked reading that remembers nothing yet: what Linden says now.
export function stamp(S) { for (const r of readingsIn(S)) { if (!r.key || r.lb) continue; const e = entryOf(r.key); if (e) r.lb = baseOf(e); } }
export const corrected = (S) => changesIn(S).rows.filter((x) => x.kind === 'linden').length;

// chosen: the rows to take. Every linked reading then remembers what Linden says now. -> how many changed
export function applyChanges(S, { rows, moved }, chosen) {
  for (const [r, e] of moved) r.key = e.k;
  for (const x of rows) if (chosen.includes(x)) x.r[x.k] = x.to;
  for (const r of readingsIn(S)) { const e = r.key && entryOf(r.key); if (e) r.lb = baseOf(e); }
  return new Set(chosen.map((x) => x.r)).size;
}

const LABEL = Object.fromEntries(FIELDS);
export function refreshHtml({ rows, gone }) {
  const own = rows.filter((x) => x.kind === 'own').length;
  const group = (own) => { const by = new Map(); rows.forEach((x, i) => { if ((x.kind === 'own') !== own) return; if (!by.has(x.r)) by.set(x.r, []); by.get(x.r).push([x, i]); }); return [...by]; };
  const say = { fill: 'Blank here', linden: 'Corrected in Linden', own: 'Linden has this' };
  const draw = (l) => l.map(([r, l]) => `<fieldset><legend>${esc(plain(r.a))} (${esc(r.y)})</legend>${l.map(([x, i]) => `<label class="chk"><input type="checkbox" data-rf="${i}" ${x.kind === 'own' ? '' : 'checked'}><span><b>${LABEL[x.k]}</b> <small>${say[x.kind]}</small><br>${x.from ? `<s>${esc(plain(x.from))}</s> → ` : ''}${esc(plain(x.to))}</span></label>`).join('')}</fieldset>`).join('');
  return `<h2 id="dlgH">Refresh from Linden</h2><p>${rows.length > own ? 'Choose what to take from Linden.' : own ? 'Nothing new in Linden.' : 'Everything matches Linden.'}${rows.length ? ' Your notes and pages to read stay as they are.' : ''}</p>
    ${rows.length ? `<div class="rfl">${draw(group(false))}${own ? `<details><summary>${own} worded differently here</summary>${draw(group(true))}</details>` : ''}</div>` : ''}
    ${gone.length ? `<p class="hint">No longer in your Linden library: ${gone.map((r) => esc(`${plain(r.a)} (${r.y})`)).join(', ')}. They stay in the syllabus.</p>` : ''}
    <div class="dlgb">${rows.length ? '<button class="b" data-x="no">Cancel</button><button class="b pri" data-x="ok">Update the readings</button>' : '<button class="b pri" data-x="no">Done</button>'}</div>`;
}
