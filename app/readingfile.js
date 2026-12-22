// Reading lists as files other apps read, both ways:
//   toRis(readings, lookup), toBib(readings, lookup)   for the website: what Zotero, EndNote,
//     Mendeley and BibTeX take (lookup(key): the Linden entry, for full names, volume and pages)
//   readList(text)   a .bib, a .ris, or Zotero's CSL JSON -> readings for the sandbox (null: none of those)
// A reading: { a, al, t, y, j, doi, url, ty ('book' | 'chapter' | 'misc') } (model.js).

import { plain } from './model.js?v=2026-12-21.09';
import { inline } from './importtex.js?v=2026-12-21.09';

const unbrace = (s) => String(s || '').replace(/\\(?:emph|textit|textbf)\b/g, '').replace(/\\([&%$#_])/g, '$1').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim();
// What there is to write of a reading, from its Linden entry where it has one.
function facts(r, lookup) {
  const e = r.key && lookup ? lookup(r.key) : null, f = e?.f || {}, g = (k) => unbrace(f[k]);
  if (!r.a || !r.t) return { type: 'misc', names: [], title: plain(r.raw || r.t || r.a || '').trim(), year: '' };
  const type = e ? { article: 'article', book: 'book', collection: 'book', incollection: 'chapter', inbook: 'chapter', inproceedings: 'paper', phdthesis: 'thesis' }[String(e.t).toLowerCase()] || 'misc'
    : r.ty === 'book' || r.ty === 'chapter' || r.ty === 'misc' ? r.ty : r.j ? 'article' : 'misc';
  const names = e?.a?.length ? e.a.map((n) => n.map(unbrace)) : plain(r.al || r.a).replace(/\s+et al\.?$/i, '').split(/\s*,\s*|\s+&\s+/).filter(Boolean).map((n) => [n]);
  return { type, names, more: !e?.a?.length && !r.al && /et al/i.test(r.a), title: plain(r.t), year: /\d{4}/.exec(String(r.y))?.[0] || plain(String(r.y || '')),
    where: g('journaltitle') || g('journal') || g('booktitle') || (type === 'book' ? '' : r.j ? plain(r.j) : ''), publisher: g('publisher') || (type === 'book' && r.j ? plain(r.j) : ''),
    volume: g('volume'), number: g('number'), pages: g('pages').replace(/\s*[-–—]+\s*/g, '-'), editors: (e?.e || []).map((n) => n.map(unbrace)), doi: r.doi || g('doi'), url: r.url || '', read: r.pp || '' };
}
const RIS = { article: 'JOUR', book: 'BOOK', chapter: 'CHAP', paper: 'CPAPER', thesis: 'THES', misc: 'GEN' };
export function toRis(readings, lookup) {
  return readings.map((r) => {
    const x = facts(r, lookup), l = ['TY  - ' + RIS[x.type]], put = (k, v) => { if (v) l.push(`${k}  - ${String(v).replace(/\s+/g, ' ')}`); };
    x.names.forEach((n) => put('AU', n.filter(Boolean).join(', '))); (x.editors || []).forEach((n) => put('ED', n.filter(Boolean).join(', ')));
    put('TI', x.title); put('PY', x.year); put(x.type === 'article' ? 'JO' : 'T2', x.where); put('PB', x.publisher); put('VL', x.volume); put('IS', x.number);
    const [p, q] = (x.pages || '').split('-'); put('SP', p); put('EP', q); put('DO', x.doi); put('UR', x.url); put('N1', x.read && 'To read: ' + plain(x.read));
    return [...l, 'ER  - '].join('\r\n');
  }).join('\r\n\r\n') + '\r\n';
}
const BIB = { article: 'article', book: 'book', chapter: 'incollection', paper: 'inproceedings', thesis: 'phdthesis', misc: 'misc' };
export function toBib(readings, lookup) {
  const used = new Set(), tex = (s) => String(s).replace(/[\\{}]/g, '').replace(/([&%$#_])/g, '\\$1');
  const ascii = (s) => s.normalize('NFD').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
  return readings.map((r) => {
    const x = facts(r, lookup), word = x.title.split(/\s+/).map(ascii).find((w) => w.length > 3 && !/^(what|with|from|this|that|does)$/.test(w)) || '';
    let key = (ascii(x.names[0]?.[0] || '') || 'reading') + (/\d{4}/.exec(x.year)?.[0] || '') + word, k = key, i = 0; while (used.has(k)) k = key + String.fromCharCode(97 + i++ % 26) + (i > 26 ? i : ''); used.add(k);
    const f = [], put = (n, v, raw) => { if (v) f.push(`  ${n} = {${raw ? String(v).replace(/[{}\s]/g, '') : tex(v)}}`); };
    if (x.names.length) f.push(`  author = {${x.names.map((n) => (n.length > 1 && n[1] ? tex(n[0]) + ', ' + tex(n[1]) : `{${tex(n[0])}}`)).join(' and ')}${x.more ? ' and others' : ''}}`);
    if (x.editors?.length) f.push(`  editor = {${x.editors.map((n) => n.filter(Boolean).map(tex).join(', ')).join(' and ')}}`);
    f.push(`  title = {{${tex(x.title)}}}`); put('year', x.year); put(x.type === 'article' ? 'journal' : 'booktitle', x.type === 'misc' ? '' : x.where); if (x.type === 'misc') put('howpublished', x.where);
    put('publisher', x.publisher); put('volume', x.volume); put('number', x.number); put('pages', (x.pages || '').replace('-', '--')); put('doi', x.doi, true); put('url', x.url, true); put('note', x.read && 'To read: ' + plain(x.read));
    return `@${BIB[x.type]}{${k},\n${f.join(',\n')}\n}`;
  }).join('\n\n') + '\n';
}

// ---- reading them ---------------------------------------------------------------------------
const short = (l) => (l.length > 2 ? l[0] + ' et al.' : l.join(' & '));
function reading({ names = [], title, year, where, doi, url, ty }) {
  const t = String(title || '').replace(/\s+/g, ' ').trim(), l = names.map((n) => String(n || '').trim()).filter(Boolean); if (!t) return null;
  const y = /\d{4}/.exec(String(year || ''))?.[0], d = String(doi || '').replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').trim();
  return { a: short(l) || where || 'Anon.', t, y: y ? +y : String(year || '').trim() || 'n.d.', ...(l.length > 1 ? { al: l.slice(0, -1).join(', ') + ' & ' + l.at(-1) } : {}), ...(where ? { j: where } : {}),
    ...(/^10\.\d{4,9}\/\S+$/.test(d) ? { doi: d } : {}), ...(!d && /^https?:\/\//i.test(url || '') ? { url: String(url).trim() } : {}), ...(ty ? { ty } : {}), rec: false };
}
// The fields of each @entry{key, name = {value} | "value" | word # word, …}, braces counted.
export function parseBib(src) {
  const out = [], strings = {}; let i = 0;
  const ws = () => { while (/\s/.test(src[i] || '')) i++; };
  const value = () => {
    let v = '';
    for (;;) {
      ws();
      if (src[i] === '{') { let d = 0, s = i; for (; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && !--d) break; } v += src.slice(s + 1, i++); }
      else if (src[i] === '"') { let d = 0, s = ++i; for (; i < src.length && (src[i] !== '"' || d); i++) { if (src[i] === '{') d++; else if (src[i] === '}') d--; } v += src.slice(s, i++); }
      else { const m = /^[^\s,#{}"]+/.exec(src.slice(i, i + 200)); if (!m) break; i += m[0].length; v += strings[m[0].toLowerCase()] ?? m[0]; }
      ws(); if (src[i] !== '#') break; i++;
    }
    return v;
  };
  for (;;) {
    i = src.indexOf('@', i); if (i < 0) break;
    const m = /^@([A-Za-z]+)\s*[{(]/.exec(src.slice(i, i + 60)); if (!m) { i++; continue; }
    i += m[0].length; const type = m[1].toLowerCase(); if (type === 'comment' || type === 'preamble') continue;
    let key = ''; if (type !== 'string') { const c = src.slice(i).search(/[,})]/); if (c < 0) break; key = src.slice(i, i + c).trim(); i += c + (src[i + c] === ',' ? 1 : 0); }
    const f = {};
    for (;;) { ws(); if (src[i] === ',') { i++; continue; } const n = /^([\w:.+-]+)\s*=/.exec(src.slice(i, i + 120)); if (!n) break; i += n[0].length; f[n[1].toLowerCase()] = value(); }
    if (type === 'string') Object.assign(strings, f); else out.push({ type, key, f });
  }
  return out;
}
const tex = (s) => inline(String(s || '').replace(/%/g, '\\%').replace(/\\\\%/g, '\\%')).replace(/\s+/g, ' ').trim();
const lastName = (n) => { n = n.trim(); if (/^\{[^{}]*\}$/.test(n)) return tex(n); if (n.includes(',')) return tex(n.split(',')[0]); const w = tex(n).split(' '); let i = w.length - 1; while (i > 0 && /^\p{Ll}/u.test(w[i - 1])) i--; return w.slice(i).join(' '); };
function people(s) { const out = []; let d = 0, cur = ''; for (const w of String(s || '').split(/(\s+)/)) { if (!d && /^and$/i.test(w)) { out.push(cur); cur = ''; continue; } for (const c of w) d += (c === '{') - (c === '}'); cur += w; } out.push(cur); return out.map((x) => x.trim()).filter((x) => x && !/^others$/i.test(x)).map(lastName); }
const fromBib = ({ type, f }) => reading({ names: people(f.author || f.editor), title: tex([f.title, f.subtitle].filter(Boolean).join(': ')), year: f.year || f.date, where: tex(f.journaltitle || f.journal || f.booktitle || f.publisher || f.institution || f.school), doi: String(f.doi || '').replace(/[{}\\]/g, ''), url: String(f.url || '').replace(/[{}\\]/g, ''),
  ty: /^(book|collection|mvbook)$/.test(type) ? 'book' : /^in(collection|book|proceedings)$/.test(type) ? 'chapter' : type === 'article' ? '' : 'misc' });
function parseRis(src) {
  const out = []; let r = null;
  for (const l of src.split(/\r?\n/)) { const m = /^\s*([A-Z][A-Z0-9])\s{1,2}-\s?(.*)$/.exec(l); if (!m) continue; if (m[1] === 'TY') r = { TY: [m[2].trim()] }; else if (r && m[1] === 'ER') { out.push(r); r = null; } else if (r) (r[m[1]] ??= []).push(m[2].trim()); }
  if (r) out.push(r);
  return out.map((x) => { const g = (...ks) => ks.map((k) => x[k]?.[0]).find(Boolean); return reading({ names: (x.AU || x.A1 || x.ED || []).map((n) => n.split(',')[0]), title: g('TI', 'T1', 'CT'), year: g('PY', 'Y1', 'DA'), where: g('JO', 'JF', 'T2', 'BT', 'JA', 'PB'), doi: g('DO'), url: g('UR'), ty: /BOOK|EDBOOK/.test(x.TY[0]) ? 'book' : /CHAP|CPAPER|CONF/.test(x.TY[0]) ? 'chapter' : /JOUR|MGZN/.test(x.TY[0]) ? '' : 'misc' }); });
}
const fromCsl = (x) => reading({ names: (x.author || x.editor || []).map((n) => n.literal || [n['non-dropping-particle'], n.family].filter(Boolean).join(' ')), title: String(x.title || '').replace(/<[^>]+>/g, ''), year: x.issued?.['date-parts']?.[0]?.[0] || x.issued?.literal || x.issued?.raw, where: x['container-title'] || x.publisher, doi: x.DOI, url: x.URL,
  ty: x.type === 'book' ? 'book' : /^(chapter|paper-conference)$/.test(x.type) ? 'chapter' : /^article/.test(x.type || '') ? '' : 'misc' });
export function readList(text) {
  const s = String(text || '').replace(/^\uFEFF/, '').trim(); let l = null;
  if (/^[[{]/.test(s)) { try { const j = JSON.parse(s), a = Array.isArray(j) ? j : j.items; if (Array.isArray(a) && a.some((x) => x && typeof x === 'object' && x.title)) l = a.filter((x) => x && typeof x === 'object').map(fromCsl); } catch { return null; } }
  else if (/^\s*TY\s{1,2}-/m.test(s)) l = parseRis(s);
  else if (/@[A-Za-z]+\s*[{(]/.test(s)) l = parseBib(s).map(fromBib);
  return l && l.filter(Boolean);
}
