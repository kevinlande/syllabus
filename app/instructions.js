// Which instructions belong to an assignment in the table: a section of its own, or a heading in one.
//   it.ins   { s: section id, h: heading }   chosen (h: '' for the whole section)
//            null                            none, on purpose
//            undefined                       a guess, from the words of its name
// Headings are matched without what's in brackets, so "(35%)" can change to "(40%)".

import { plain, newId } from './model.js?v=2026-12-23.03';

const bare = (t) => plain(t || '').replace(/\s*\(.*?\)/g, '').trim().toLowerCase();
const words = (t) => [...new Set(bare(t).split(/[^\p{L}]+/u).filter((w) => w.length > 2 && !['and', 'the', 'for', 'per', 'min'].includes(w)).map((w) => w.slice(0, 5)))];
const TERM = /^(fall|winte|sprin|summe)$/;
const has = (l, w) => l.some((v) => v.startsWith(w) || w.startsWith(v));

// Everywhere instructions can be: [{ x: section, i: block number or -1, text, part: "FALL" above it }]
export function placesOf(s) {
  return s.sections.filter((x) => x.kind === 'assignment').flatMap((x) => {
    let part = '';
    return [{ x, i: -1, text: x.title || 'Untitled', part }, ...(x.blocks || []).flatMap((b, i) => { if (b.t === 'h3c') part = b.text; return b.t === 'h3' && plain(b.text).trim() ? [{ x, i, text: b.text, part }] : []; })];
  });
}
export function placeOf(it, places) {
  if (it.ins === null) return null;
  if (it.ins) {
    const mine = places.filter((p) => p.x.id === it.ins.s);
    if (mine.length) return (it.ins.h && (mine.find((p) => p.i >= 0 && p.text === it.ins.h) || mine.find((p) => p.i >= 0 && bare(p.text) === bare(it.ins.h)))) || mine[0];
  }
  const a = words(it.name); let best = null, top = 0;
  for (const p of places) {
    const b = words(p.text), n = a.filter((w) => !TERM.test(w) && has(b, w)).length; if (!n) continue;
    const v = n + (a.some((w) => TERM.test(w) && (b.includes(w) || words(p.part).includes(w))) ? 0.5 : 0) + (p.i >= 0 ? 0.1 : 0);
    if (v > top) { top = v; best = p; }
  }
  return best;
}
export const linkTo = (p) => ({ s: p.x.id, h: p.i < 0 ? '' : p.text });
export const placeName = (p) => (p.i < 0 ? plain(p.text) : `${plain(p.x.title || 'Untitled').replace(/\s*\(.*\)$/, '')} › ${plain(p.text)}`);

// A section for the instructions of an assignment in the table (or of none), after the others.
export function instructionsFor(s, it) {
  const x0 = s.sections.find((q) => q.kind === 'assignments' && q.groups.some((g) => g.items.includes(it)));
  const w = typeof it?.weight === 'number' ? ` (${unitText(x0, it.weight)})` : '', y = { id: newId(s, 'assignment'), kind: 'assignment', title: (plain(it?.name || '').trim() || 'New assignment') + w, hidden: false, blocks: [{ t: 'p', text: '' }] };
  const last = s.sections.map((q) => q.kind).lastIndexOf('assignment'); s.sections.splice(last < 0 ? s.sections.length : last + 1, 0, y);
  if (it) it.ins = { s: y.id, h: '' };
  return y;
}

// ---- weights ------------------------------------------------------------------------------------
const num = (w) => (typeof w === 'number' ? w : 0);
export const round = (n) => Math.round(n * 100) / 100;
export const sumOf = (g) => round(g.items.reduce((a, it) => a + num(it.weight), 0));
// A course counts in percent, or in points (x.unit 'pts'), whose total can be anything. A weight that
// isn't a number isn't in the total: "req", or "+10" for extra credit.
export const inPoints = (x) => x?.unit === 'pts';
const say = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
export const unitText = (x, n) => (inPoints(x) ? `${say(n)} ${n === 1 ? 'pt' : 'pts'}` : `${n}%`);
export const pctOf = (x, n) => { const t = totalOf(x); return t && n ? `${Math.round((n / t) * 1000) / 10}%` : ''; };
// As printed: "20%"; "100 pts", "100 pts (14.3%)"; "+10 pts".
export function weightText(x, v) {
  if (typeof v === 'number') { const p = inPoints(x) && x.showPct && pctOf(x, v); return unitText(x, v) + (p ? ` (${p})` : ''); }
  return inPoints(x) && /^\+\s*\d+(\.\d+)?$/.test(v || '') ? `${v} pts` : v || '';
}
// A group's: what was typed for it; in points, else, the sum of what's in it.
export const groupText = (x, g) => (g.weight !== '' && g.weight != null ? weightText(x, g.weight) : inPoints(x) && sumOf(g) ? weightText(x, sumOf(g)) : '');
const PTS = /^\s*(\d[\d,]*(?:\.\d+)?)\s*(?:pts?\.?|points?|marks?)\s*$/i;
// Weights typed as points in a course counted in percent, and the course counted in points instead.
export const typedPoints = (x) => !inPoints(x) && x.groups.some((g) => [g, ...g.items].some((o) => PTS.test(o.weight)));
export function toPoints(x) { x.unit = 'pts'; for (const g of x.groups) for (const o of [g, ...g.items]) if (typeof o.weight === 'string') o.weight = readWeight(o.weight, true); }
export const totalOf = (x) => round(x.groups.reduce((a, g) => a + (typeof g.weight === 'number' ? g.weight : sumOf(g)), 0));

// Headings of instructions that give another weight than the table: [{ p, from, to, n }].
export function clashes(s, x) {
  const places = placesOf(s), at = new Map(x.groups.flatMap((g) => g.items.map((it) => [it, placeOf(it, places)]))), out = [];
  for (const p of places) {
    const pts = inPoints(x), m = /\((\d+(?:\.\d+)?)\s*%\)/.exec(p.text) || (pts && /\((\d[\d,]*(?:\.\d+)?)\s*(pts?|points?)\)/i.exec(p.text)); if (!m) continue;
    const was = +m[1].replace(/,/g, '');
    let n = 0, any = false;
    for (const g of x.groups) {
      const mine = g.items.filter((it) => { const q = at.get(it); return q && q.x === p.x && (p.i < 0 || q.i === p.i); }); if (!mine.length) continue;
      if (typeof g.weight === 'number') { if (p.i < 0 && mine.length === g.items.length) { n += g.weight; any = true; } else if (sumOf(g)) { n += mine.reduce((a, it) => a + num(it.weight), 0); any = true; } } else if (mine.some((it) => typeof it.weight === 'number')) { any = true; n += mine.reduce((a, it) => a + num(it.weight), 0); }
    }
    n = round(n);
    // (in points, a heading can say either: the points, or what percent they come to)
    const ok = !pts ? n === was : m[2] ? n === was : Math.abs((n / (totalOf(x) || 1)) * 100 - was) < 0.6;
    if (any && !ok) out.push({ p, n, now: unitText(x, n), from: p.text, to: p.text.replace(m[0], `(${unitText(x, n)})`) });
  }
  return out;
}
export function applyClashes(list) { for (const { p, to } of list) if (p.i < 0) p.x.title = to; else p.x.blocks[p.i].text = to; }

// "20", "20%", "req" -> what's kept; in points, "100 pts" and "1,000" too.
export function readWeight(v, pts = false) { const m = /^\s*(\d+(?:\.\d+)?)\s*%?\s*$/.exec(v) || (pts === true && (PTS.exec(v) || /^\s*(\d{1,3}(?:,\d{3})+)\s*$/.exec(v))); return m ? +m[1].replace(/,/g, '') : /^req/i.test(v.trim()) ? 'req' : v.trim(); }
