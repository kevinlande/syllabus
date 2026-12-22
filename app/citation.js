// A reading as people type or paste it -> { a, t, y, j, doi, pp } (whatever could be found), or null.
//   a: "Fodor & Pylyshyn", "Nuñez et al."; j: journal, book or publisher; pp: what to read of it.
// readTyped() is what the editor uses: the syllabus's own style first (import.js), then the others.

import { readingOf } from './import.js?v=2026-12-22.06';

const Y = '(?:c\\.\\s*)?(?:\\d{4}[a-z]?(?:/\\d{4})?|forthcoming|forth\\.?|in press|in prep(?:aration|\\.)?|n\\.d\\.?)';
const DOI = /\b10\.\d{4,9}\/[^\s"“”<>]+/i;
export const doiOf = (s) => { const m = DOI.exec(s || ''); if (!m) return ''; let d = m[0].replace(/[.,;:]+$/, ''); if (/\)$/.test(d) && !d.includes('(')) d = d.slice(0, -1); return d; };
export const onlyDoi = (s) => /^\s*(?:(?:https?:\/\/)?[\w.-]*doi[\w.-]*\/|doi:?\s*)?10\.\d{4,9}\/\S+\s*$/i.test(s || '');

const year = (y) => { y = y.trim(); return /^\d{4}$/.test(y) ? +y : /^forth/i.test(y) ? 'forthcoming' : /^in prep/i.test(y) ? 'in prep' : y; };
const short = (l) => (l.length > 2 ? l[0] + ' et al.' : l.join(' & '));
const last = (n) => { const w = n.trim().split(/\s+/); let i = w.length - 1; while (i > 0 && /^(van|von|de|der|den|di|da|del|la|le|ter|ten)$/i.test(w[i - 1])) i--; return w.slice(i).join(' '); };

// "Fodor, J. A., & Pylyshyn, Z. W." · "Block, Ned, and Jerry Fodor" · "Kar & DiCarlo" · "Skinner et al."
export function authorsOf(s) {
  s = s.replace(/\s*\((?:eds?|trans)\.?\)/gi, '').replace(/[,.;:\s]+$/, (m) => (/\.$/.test(m) && /\b(al|\p{Lu})$/u.test(s.slice(0, -m.length)) ? '.' : '')).trim();
  if (/\bet al\.?/i.test(s)) return last(s.replace(/,?\s*et al.*$/i, '').split(',')[0]) + ' et al.';
  const init = [...s.matchAll(/([\p{L}][\p{L}’'‐\- ]*?),\s*((?:\p{Lu}\p{Ll}?\.[\s\-‐]*)+)/gu)].map((m) => m[1].replace(/^(?:and|&)\s+/i, '').trim());
  if (init.length) return short(init);
  const parts = s.split(/\s*(?:,\s*)?(?:&|\band\b)\s*|\s*;\s*/).filter(Boolean);
  const c = parts[0].split(/\s*,\s*/).filter(Boolean);
  if (c.length === 2 && !/\s/.test(c[1].replace(/\s+\p{Lu}\.?$/u, '')) && (parts.length > 1 ? !/\s/.test(c[0]) && /\s/.test(parts[1]) : true)) return short([c[0], ...parts.slice(1).map((p) => (p.includes(',') ? p.split(',')[0].trim() : last(p)))]);   // Last, First
  return short([...c, ...parts.slice(1)].map(last));
}
const venueOf = (s) => {
  s = s.replace(DOI, '').replace(/https?:\S*/g, '').replace(/^[\s,.]*(?:in\s*:?\s+)?/i, '').replace(/\*/g, '').trim();
  if (!s || /^(pp?\.|vol|\d)/i.test(s)) return '';
  if (/^[^.]*:\s*\p{L}/u.test(s) && !/\d/.test(s.split(':')[0])) s = s.replace(/^[^:]*:\s*/, '');   // Cambridge, MA: MIT Press
  const m = /^(.+?)(?:[,.]?\s+(?:vol\.?\s*)?\d|[.;]\s|[.,;\s]*$|,\s*(?:pp?|vol|no)\b)/i.exec(s);
  return (m ? m[1] : s).replace(/[\s,.(]+$/, '');
};
// What follows a title: where it appeared, or (not a place, by the look of it) words to keep.
const SMALL = /^(?:and|of|the|in|for|on|to|a|an|de|la|et|und|der|&)$/i;
function restOf(s) {
  const text = s.replace(DOI, '').replace(/https?:\S*/g, '').replace(/^[\s,.;]+|[\s,;]+$/g, ''); if (!/[\p{L}\d]/u.test(text)) return {};
  const j = venueOf(text), ws = j.split(/\s+/).filter((w) => !SMALL.test(w));
  return j && !/^\(/.test(j) && ws.every((w) => /^[\p{Lu}\d&(]/u.test(w)) ? { j } : { more: text };
}
const titleOf = (s) => s.replace(/^[\s“"*‘]+/, '').replace(/[\s”"*’]+$/, '').replace(/[.,]+$/, '').replace(/[”"*]+$/, '').trim();

export function readCitation(text) {
  let s = String(text || '').replace(/\s+/g, ' ').trim().replace(/^\[(rec|recommended|opt|optional)\.?\]\s*/i, '');
  const doi = doiOf(s); if (onlyDoi(s)) return { doi };
  s = s.replace(/\s*(?:https?:\/\/\S+|doi:\s*\S+)\s*$/i, '');
  let pp = ''; const pm = /[,;.]?\s*[([]?((?:pp?\.|pages?|ch(?:ap(?:ter)?)?s?\.?|§+|sec(?:tion|t)?s?\.?)\s*[\dIVXivx][\d\w\s,–\-&.]*?)[)\]]?\.?$/i.exec(s);
  const whole = s; if (pm) { pp = pm[1].trim(); s = s.slice(0, pm.index); }
  const out = (a, t, y, rest = '') => {
    a = authorsOf(a); t = titleOf(t); if (!a || !t || a.length > 90) return null;
    const r = { a, t, y: year(y), ...restOf(rest) }; if (doi) r.doi = doi;
    if (pp && !(r.j && /\d\s*[(:,]|\bvol/i.test(rest))) r.pp = pp;   // (the pages of the article, not pages to read)
    return r;
  };
  let m;
  // Author (year), “Title”. Venue  ·  Author (year). Title. Venue
  if ((m = new RegExp(`^([^("“]+?),?\\s*\\((${Y})(?:,[^)]*)?\\)\\s*[.,:]?\\s*(\\S.*)$`, 'i').exec(s))) {
    const [, a, y, rest] = m; let q;
    if ((q = /^[“"](.+?)[”"]\s*[.,]?\s*(.*)$/.exec(rest))) return out(a, q[1], y, q[2]);
    if ((q = /^\*(.+?)\*\s*[.,]?\s*(.*)$/.exec(rest))) return out(a, q[1], y, q[2]);
    if ((q = /^(.+?[.?!])\s+(?=[\p{Lu}*])(.*)$/u.exec(rest))) return out(a, /[?!]$/.test(q[1]) ? q[1] : q[1].slice(0, -1), y, q[2]);
    return out(a, rest, y);
  }
  // Author, “Title” (year)  ·  Author. “Title.” Venue 18 (1995)
  if ((m = /^([^“"]+?)[,.]?\s+[“"](.+?)[”"]\s*[.,]?\s*(.*)$/.exec(s))) {
    const yb = new RegExp(`^(.+?)[.,]\\s+(${Y})$`, 'i').exec(m[1].replace(/[.,]$/, ''));   // Author. year. “Title.” Venue
    if (yb) return out(yb[1], m[2], yb[2], m[3]);
    const ys = [...whole.slice(whole.indexOf(m[2]) + m[2].length).matchAll(new RegExp(`(?:^|[\\s(,])(${Y})(?=[\\s).,:]|$)`, 'gi'))];
    if (ys.length) return out(m[1], m[2], ys.at(-1)[1], m[3].replace(new RegExp(`\\(?\\b${ys.at(-1)[1]}\\)?`), '').replace(/^\s*[).,]+/, ''));
    return null;
  }
  // Author. year. Title. Venue
  if ((m = new RegExp(`^(.+?)[.,]\\s+(${Y})[.,]\\s+(.+)$`, 'i').exec(s))) { const q = /^(.+?)([.?!])\s+(?=[\p{Lu}*])(.*)$/u.exec(m[3]); return q ? out(m[1], q[1] + (q[2] === '.' ? '' : q[2]), m[2], q[3]) : out(m[1], m[3], m[2]); }
  // Author, Title (year)
  if ((m = new RegExp(`^(\\p{L}[^,]*(?:,\\s*(?:\\p{Lu}\\.\\s*)+)?),\\s+(.+?)\\s*\\((${Y})\\)\\s*(.*)$`, 'iu').exec(s))) return out(m[1], m[2], m[3], m[4]);
  return null;
}

const PAGES = /^[\s,;.]*[([]?((?:pp?\.|pages?|ch(?:ap(?:ter)?)?s?\.?|§+|sec(?:tion|t)?s?\.?|part|book)\s*[\dIVXivx][\d\w\s,–\-&.]*?)[)\]]?\.?$/i;
// A line in the editor -> a reading { a, t, y, … rec } or, when it can't be told apart, { raw, rec }.
export function readTyped(text) {
  const r = readingOf(text);
  if (!r.a) { const c = readCitation(text); return c?.t ? { ...c, rec: r.rec, raw: r.raw } : r; }
  if (/\p{L},\s*\p{Lu}\p{Ll}?\./u.test(r.a)) r.a = authorsOf(r.a);   // Fodor, J. A., & Pylyshyn, Z. W.
  if (!r.more) return r;
  const doi = doiOf(r.more), p = PAGES.exec(r.more);
  if (doi) r.doi = doi;
  if (p) { r.pp = p[1].trim(); delete r.more; return r; }
  if (doi || /\d\s*[(:,]\s*\d|\bPress\b|^[\s,.]*In\s/.test(r.more)) { const more = r.more; delete r.more; Object.assign(r, restOf(more)); }
  return r;
}
