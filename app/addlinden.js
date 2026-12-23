// Add to Linden: a reading Linden doesn't have opens in Linden's own Add form (its "#add=" link),
// filled in from the DOI, or found by title and author; it's saved there, by hand. Syllabus never
// writes to the library. Back here, the library is read again and the reading linked to its entry.
//   addQuery(r), addUrl(r)        what Linden is asked to add
//   canAdd(r)                     Linden's open here, and hasn't got it
//   addToLinden(r)                opens Linden, and remembers to look for it
//   linkAdded(S) -> [r]           the ones that have come, linked

import { plain } from './model.js?v=2026-12-22.10';
import { LINDEN } from './editor.js?v=2026-12-22.10';
import { lindenCount, matchEntry, keysNow, newEntryFor } from './linden.js?v=2026-12-22.10';
import { linkReading } from './readings.js?v=2026-12-22.10';
import { readingsIn } from './refresh.js?v=2026-12-22.10';

const tidy = (s) => plain(s).replace(/\b(title|author)\s*:/gi, '$1').replace(/\s+/g, ' ').trim();
export function addQuery(r) {
  if (r.doi) return r.doi.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').trim();
  const first = tidy(String(r.al || r.a || '').split(/\s*(?:,|&|\bet al\b|\band\b)/)[0]);
  return `title: ${tidy(r.t)}${first && first !== 'Anon.' ? ` author: ${first}` : ''}`;
}
export const addUrl = (r) => LINDEN + '#add=' + encodeURIComponent(addQuery(r));
export const canAdd = (r) => !!lindenCount() && !r.key && !!(r.a && r.t) && !matchEntry(r);

const waiting = new Map();   // which reading -> the library's keys when it was sent
const idOf = (r) => [r.a, r.y, r.t].map((x) => plain(String(x ?? ''))).join('|').toLowerCase();
let opened = () => {};
export const onAddOpened = (f) => { opened = f; };
export const addsWaiting = () => waiting.size;
export function addToLinden(r) {
  waiting.set(idOf(r), waiting.get(idOf(r)) || keysNow());
  window.open(addUrl(r), '_blank', 'noopener');
  opened(r);
}
export function linkAdded(S) {
  const got = [];
  for (const r of readingsIn(S)) {
    const had = waiting.get(idOf(r)); if (!had || r.key) continue;
    const e = matchEntry(r) || newEntryFor(r, had); if (e) { linkReading(r, e); got.push(r); }
  }
  for (const r of got) waiting.delete(idOf(r));
  return got;
}
