// The whole syllabus for eClass (or another Moodle): its parts, each copied and pasted in on its own,
// what was copied, and what has changed since. The panel is eclasspanel.js.
//
// Kept with the offering, S.offering.eclass = { mode ('pages'|'weeks'|'one'), as ('text'|'code'),
//   copied: { partId: { h (a hash of its HTML), rows (its text, to say what changed), name, set, on (iso) } } }
// Syllabus knows what was copied, not what's in eClass. No browser needed here: tested in test/run.mjs.

import { md, esc, plain, weekday, monthDay, parseIso, iso, readingText, dueLabel, printed, emailsIn, todayIso } from './model.js?v=2026-12-23.04';
import { moodleHtml, inline, TABLE } from './moodle.js?v=2026-12-23.04';
import { colsOf, offCells, numsOf, numText, rowDate, titleOf, cellOf, readsOf, hasCol, duesUnder, dueWhen, wordOf, plural } from './shape.js?v=2026-12-23.04';
import { peopleOf, meetsOf, roleOf, kindOf, manyWho } from './people.js?v=2026-12-23.04';
import { inPoints, weightText, groupText, totalOf, unitText, placesOf, placeOf } from './instructions.js?v=2026-12-23.04';
import { atYork } from './policylib.js?v=2026-12-23.04';
import { lmsOf } from './university.js?v=2026-12-23.04';

// What the course's own site is called: "eClass" at York, or what its address says; else "Moodle".
export const lmsName = (S) => (atYork(S) ? 'eClass' : lmsOf(S.offering.website)) || 'Moodle';
export const isMoodle = (S) => /^(eClass|Moodle)$/.test(lmsName(S));

export function eclassOptions(S) {
  const o = (S.offering.eclass ??= {});
  if (!['pages', 'weeks', 'one'].includes(o.mode)) o.mode = 'pages';
  if (o.as !== 'code') o.as = 'text';
  o.copied ??= {};
  return o;
}

// ---- the parts' HTML ------------------------------------------------------------------------------
const h3 = (t) => `<h3>${inline(t)}</h3>`;
const td = (html, span = 1, css = TABLE.td) => `<td${span > 1 ? ` colspan="${span}"` : ''} style="${css}">${html}</td>`;
const table = (head, rows) => `<table style="${TABLE.table}">${head ? `<thead><tr>${head.map((t) => `<th scope="col" style="${TABLE.th}">${esc(t)}</th>`).join('')}</tr></thead>` : ''}<tbody>${rows.map((r) => `<tr>${r.map((c) => (typeof c === 'string' ? td(c) : td(c.t, c.span, c.css))).join('')}</tr>`).join('')}</tbody></table>`;
const strong = (t) => (t ? `<strong>${t}</strong>` : ''), nb = (t) => esc(t).replace(/([A-Z][a-z]{2}) (\d)/g, '$1&nbsp;$2');
const mails = (t) => emailsIn(t).map((a) => `<a href="mailto:${esc(a)}">${esc(a)}</a>`).join(', ') || esc(t);
const paras = (t) => String(t || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
const TERM = 'text-align: left; vertical-align: top; padding: 14px 9px 6px; border-bottom: 1px solid #85621a; font-weight: bold;';

function details(S) {
  const o = S.offering, P = peopleOf(o), M = meetsOf(o), many = manyWho(o), rows = [];
  for (const p of P) rows.push([strong(esc(roleOf(p))), [esc(p.name), p.email && mails(p.email), esc(p.office)].filter(Boolean).join('<br>')]);
  for (const m of M) rows.push([strong(esc(many || m.kind ? kindOf(m) : 'Meetings')), [m.time, m.room].filter(Boolean).map(esc).join('<br>')]);
  if (o.website && !lmsOf(o.website)) rows.push([strong('Course website'), `<a href="${esc(o.website)}">${esc(o.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`]);
  return rows.length ? table(null, rows) : '';
}
function grades(x) {
  const pts = inPoints(x), tot = totalOf(x), w = (v) => (v === 'req' ? 'Required' : esc(weightText(x, v)));
  const rows = x.groups.flatMap((g) => [...(g.name ? [[{ t: esc(g.name), span: 2, css: TERM }, { t: g.weight === 'req' ? 'Required' : esc(groupText(x, g)), css: TERM }]] : []),
    ...g.items.filter((it) => it.name || it.due || it.weight !== '').map((it) => [`${inline(it.name)}${it.star ? '*' : ''}`, nb(dueLabel(it)), w(it.weight)])]);
  if (pts && tot) rows.push([{ t: strong('Total'), span: 2 }, esc(unitText(x, tot))]);
  return (x.note ? `<p>${inline(x.note)}</p>` : '') + table(['Assignment', 'Due', pts ? 'Points' : 'Weight'], rows);
}
function policy(p) {
  const lead = p.title ? `<strong>${esc(p.title.replace(/ policy$/i, ''))}.</strong> ` : ''; let out = '', ul = '', first = true;
  const flush = () => { if (ul) { out += `<ul>${ul}</ul>`; ul = ''; } };
  for (const l of String(p.text || '').replace(/\[\[(.+?)\]\]/g, '[$1]').split('\n').map((t) => t.trim()).filter(Boolean)) {
    if (l.startsWith('- ')) { if (first && lead) out += `<p>${lead.trim()}</p>`; ul += `<li>${inline(l.slice(2))}</li>`; } else { flush(); out += `<p>${first ? lead : ''}${inline(l)}</p>`; }
    first = false;
  }
  flush(); return out || (lead ? `<p>${lead.trim()}</p>` : '');
}
function scale(S, x) {
  const r = x.rows || [], more = r.some((c) => c[2]), t = S.sections.find((y) => y.kind === 'assignments');
  return (x.text ? `<p>${inline(x.text)}</p>` : '') + (r.length ? table(['Grade', t && inPoints(t) ? 'Range' : 'Percent', ...(more ? ['Meaning'] : [])], r.map((c) => [esc(c[0]), esc(c[1]), ...(more ? [esc(c[2] || '')] : [])])) : '');
}
const lower = (h) => h.replace(/<(\/?)h4/g, '<$1h5').replace(/<(\/?)h3/g, '<$1h4');   // (under a heading of their own)
function sectionHtml(S, x) {
  const body = x.kind === 'text' ? paras(x.text).map((p) => `<p>${inline(p)}</p>`).join('')
    : x.kind === 'list' ? `<ol>${x.items.filter((t) => plain(t).trim()).map((t) => `<li>${inline(t)}</li>`).join('')}</ol>`
    : x.kind === 'assignments' ? grades(x) : x.kind === 'policies' ? x.items.map(policy).join('') : x.kind === 'scale' ? scale(S, x)
    : x.kind === 'schedule' ? schedule(S, x) : x.blocks ? lower(moodleHtml(x)) : '';
  return x.kind === 'header' ? details(S) : body ? h3(x.title || '') + body : '';
}

const readings = (S, x, w) => { const l = readsOf(S, x, w).map((r) => `${r.rec ? '<em>Recommended:</em> ' : ''}${inline(readingText(r, S.options.schedule.print))}`); return l.length ? l : w.tba && hasCol(S, x, 'reads') ? ['<em>Reading to be announced</em>'] : []; };
const due = (d) => `${strong(inline(d.name.replace(/\s*\(.*\)$/, '')))}${dueWhen(d) ? ', ' + nb(dueWhen(d)) : ''}`;
const topic = (w) => (w.kind === 'talk' ? `${strong('Talk:')} ${esc(w.speaker)}${w.aff ? ` (${esc(w.aff)})` : ''}${w.talk ? `<br><em>${esc(w.talk)}</em>` : ''}` : strong(inline(titleOf(w)))) + (w.note ? `<br>${inline(w.note)}` : '');
const own = (w, id) => inline(cellOf(w, id)).replace(/\n/g, '<br>');
const under = (S, x) => (hasCol(S, x, 'due') ? duesUnder(S, x) : x.terms.map((t) => t.weeks.map(() => [])));

function schedule(S, x) {
  const cols = colsOf(S, x), nums = numsOf(S, x), dues = under(S, x), rows = [];
  x.terms.forEach((t, ti) => {
    if (t.name) rows.push([{ t: esc(t.name), span: cols.length, css: TERM }]);
    t.weeks.forEach((w, wi) => {
      const D = dues[ti][wi].map(due).join('<br>'), date = nb(rowDate(x, w));
      if (w.kind === 'off') { rows.push(offCells(cols).map((c) => (c.span ? { t: c.topic ? `<em>${inline(w.topic)}</em>` : '', span: c.span } : c.id === 'date' ? date : c.id === 'due' ? D : ''))); return; }
      const cell = { num: nums[ti][wi].same ? '' : esc(numText(x, nums[ti][wi].num)), date, topic: topic(w), reads: readings(S, x, w).join('<br>'), due: D };
      rows.push(cols.map((c) => cell[c.id] ?? own(w, c.id)));
    });
  });
  return (x.lede ? `<p>${inline(x.lede)}</p>` : '') + table(cols.map((c) => (c.id === 'num' && (x.noDates || c.name === 'Wk') ? wordOf(x) : c.name)), rows);
}

// A part for each week of the course (its meetings together), or for each row without dates.
function weeks(S, x) {
  const nums = numsOf(S, x), dues = under(S, x), out = []; let last = null;
  x.terms.forEach((t, ti) => t.weeks.forEach((w, wi) => {
    let mon = ''; if (w.date) { const d = parseIso(w.date); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); mon = iso(d.getFullYear(), d.getMonth(), d.getDate()); }
    const row = { w, ti, num: nums[ti][wi].num, due: dues[ti][wi] };
    if (mon && last?.mon === mon) last.rows.push(row); else out.push(last = { mon, rows: [row] });
  }));
  const seen = nums.map((l) => new Set(l.map((y) => y.num).filter((y) => y !== ''))), twice = seen.some((a, i) => seen.some((b, j) => j > i && [...a].some((y) => b.has(y))));   // (Week 1 in each term)
  return out.map((g, i) => {
    const on = g.rows.filter((r) => r.w.kind !== 'off'), num = on.find((r) => r.num !== '')?.num ?? '', names = [...new Set((on.length ? on : g.rows).map((r) => plain(titleOf(r.w)).trim()).filter(Boolean))];
    const term = twice && num !== '' ? plain(x.terms[g.rows[0].ti].name || '').trim() : '';
    const name = [num !== '' ? `${term ? term + ', ' : ''}${wordOf(x)} ${num}` : '', names.join(' / ')].filter(Boolean).join(': ') || (g.mon ? monthDay(g.rows[0].w.date) : `${wordOf(x)} ${i + 1}`);
    const many = g.rows.length > 1, D = g.rows.flatMap((r) => r.due);
    const one = ({ w }) => {
      const l = readings(S, x, w), date = w.date ? (x.wday || !w.also ? `${weekday(w.date)} ` : '') + rowDate({ ...x, wday: false }, w) : '', head = many ? `<h4>${[esc(date), inline(titleOf(w))].filter(Boolean).join(': ')}</h4>` : date ? `<p><em>${esc(date)}</em></p>` : '';
      const extra = [w.kind === 'talk' && w.talk ? `<em>${esc(w.talk)}</em>` : '', w.kind === 'talk' ? esc(w.aff) : '', w.note ? inline(w.note) : ''].filter(Boolean).map((t) => `<p>${t}</p>`).join('');
      const mine = colsOf(S, x).filter((c) => !['num', 'date', 'topic', 'reads', 'due'].includes(c.id) && cellOf(w, c.id).trim()).map((c) => (many ? `<p>${strong(esc(c.name) + ':')} ${own(w, c.id)}</p>` : `<h4>${esc(c.name)}</h4><p>${own(w, c.id)}</p>`)).join('');
      return head + extra + (l.length ? `${many ? '' : `<h4>${esc(colsOf(S, x).find((c) => c.id === 'reads').name)}</h4>`}<ul>${l.map((t) => `<li>${t}</li>`).join('')}</ul>` : '') + mine;
    };
    const html = g.rows.map(one).join('') + (D.length ? `<h4>Due</h4><ul>${D.map((d) => `<li>${due(d)}</li>`).join('')}</ul>` : '');
    return { id: `${x.id}:${i}`, week: true, as: 'Section', name, html: html || `<p>${esc(names.join(' / ') || name)}</p>` };
  });
}

// ---- the parts ------------------------------------------------------------------------------------
const bare = (t) => plain(t).replace(/\s*\([^()]*\)\s*$/, '').trim();
// What eClass keeps in an assignment's own settings: "Due Fri Oct 30, 25%".
function settings(S, x, places) {
  const t = S.sections.find((y) => y.kind === 'assignments'), its = (t?.groups || []).flatMap((g) => g.items).filter((it) => it.name && placeOf(it, places)?.x === x);
  const say = (it, n) => [dueLabel(it) && `${n ? 'due' : 'Due'} ${dueLabel(it)}`, it.weight === 'req' ? 'required' : weightText(t, it.weight)].filter(Boolean).join(', ');
  return its.length === 1 ? say(its[0]) : its.map((it) => [plain(it.name), say(it, 1)]).filter((l) => l[1]).map((l) => l.join(', ')).join('; ');
}
export function partsOf(S0, mode = eclassOptions(S0).mode) {
  const S = { ...printed(S0) }; S.sections = S.sections.filter((x) => !x.hidden);
  if (mode === 'one') return [{ id: 'all', as: 'Page', name: 'Syllabus', html: S.sections.map((x) => sectionHtml(S, x)).join('\n') }].filter((p) => p.html.trim());
  const sch = S.sections.filter((x) => x.kind === 'schedule'), asg = S.sections.filter((x) => x.kind === 'assignment'), places = placesOf(S);
  return [{ id: 'front', as: 'Page', name: 'Syllabus', top: true, html: S.sections.filter((x) => !sch.includes(x) && !asg.includes(x)).map((x) => sectionHtml(S, x)).join('\n') },
    ...sch.flatMap((x) => (mode === 'weeks' ? weeks(S, x) : [{ id: x.id, as: 'Page', name: plain(x.title) || 'Schedule', html: schedule(S, x) }])),
    ...asg.map((x) => ({ id: x.id, as: 'Assignment', name: bare(x.title) || 'Assignment', html: moodleHtml(x), set: settings(S, x, places), sec: x.id }))].filter((p) => p.html.trim());
}
export const partWords = (S, mode) => { const x = S.sections.find((y) => y.kind === 'schedule' && !y.hidden), w = x ? wordOf(x) : 'Week'; return mode === 'weeks' ? { w, l: w.toLowerCase(), s: plural(w.toLowerCase()) } : null; };

// ---- what was copied, and what has changed ----------------------------------------------------------
const hash = (s) => { let h = 5381, g = 52711; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h = (h * 33) ^ c; g = (g * 31 + c) | 0; } return (h >>> 0).toString(36) + (g >>> 0).toString(36); };
// (only what the syllabus says goes into it, not how Syllabus styles it: a new version of the app isn't a change)
const KEPT = /(?:text-align: (?:center|right|justify)|float: \w+|width: \d+%)/g;
const imgs = new Map(), short = (src) => { if (src.length < 200) return src; if (!imgs.has(src)) imgs.set(src, hash(src)); return imgs.get(src); };
export const partHash = (html) => hash(html.replace(/ src="([^"]*)"/g, (_, s) => ` src="${short(s)}"`).replace(/ style="([^"]*)"/g, (_, s) => (s.match(KEPT) || []).join(';')));

const text = (h) => h.replace(/<br\b[^>]*>/g, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, '’').replace(/&amp;/g, '&');
const linesIn = (h) => text(h).split('\n').map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
const SEG = /(?=<(?:h[345]|p|li|tr|div|caption)\b)/, CELL = /<(t[dh])\b[^>]*>([\s\S]*?)<\/\1>/g, WHOLE = /^<(strong|em)>(?:(?!<\/?\1>)[\s\S])*<\/\1>/;
// Each segment: { seg, lines: [[text, key, column]] }. key: what a line is about: its row (its topic,
// or its first cell), a policy's name, or the heading it's under.
function segments(html) {
  let head = '', cols = [];
  return html.split(SEG).map((seg) => {
    if (/^<tr/.test(seg)) {
      const C = [...seg.matchAll(CELL)]; if (C[0]?.[1] === 'th' && C.every((c) => c[1] === 'th')) { cols = C.map((c) => text(c[2]).trim()); return { seg, lines: C.flatMap((c, i) => linesIn(c[2]).map((t) => [t, '', i])) }; }
      const k0 = C.find((c) => WHOLE.test(c[2])) || C.find((c) => linesIn(c[2]).length), i0 = C.indexOf(k0), kt = k0 ? linesIn(k0[2])[0] || '' : '', key = /^\d+$/.test(kt) && cols[i0] ? `${cols[i0]} ${kt}` : kt;
      return { seg, lines: C.flatMap((c, i) => linesIn(c[2]).map((t, j) => [t, i === i0 && !j ? '' : key, i])) };
    }
    if (/^<h/.test(seg)) { cols = []; const l = linesIn(seg); head = l[0] || ''; return { seg, lines: l.map((t) => [t, '', '']) }; }
    const m = /^<p\b[^>]*><strong>([^<]{2,60})[.:]<\/strong> /.exec(seg);
    return { seg, lines: linesIn(m ? seg.slice(m[0].length) : seg).map((t) => [t, m ? text(m[1]) : head, '']) };
  });
}
export const rowsIn = (html) => segments(html).flatMap((s) => s.lines);
const id = (l) => l.join('\u0001');
const left = (a, b) => { const n = new Map(); for (const l of b) n.set(id(l), (n.get(id(l)) || 0) + 1); return a.filter((l) => { const k = id(l), c = n.get(k) || 0; if (c) n.set(k, c - 1); return !c; }); };
const one = (l, k) => l.filter((x) => x[1] === k).length === 1;
const alike = (a, b) => { const w = a.split(' '), y = new Set(b.split(' ')); return w.filter((t) => y.has(t)).length / w.length > 0.6; };

// What's different, in words: [{ at, was, now }]; was or now is '' for something new or gone;
// from: it moved here from there.
export function changesIn(was, html) {
  const now = rowsIn(html), gone = left(was, now), come = left(now, was), out = [], take = (i) => come.splice(i, 1)[0];
  const keys = new Set(now.map((l) => l[1])), names = new Set(now.map((l) => l[0])), had = new Set(was.flatMap((l) => [l[0], l[1]]));
  for (const g of gone) {
    const [t, k, c] = g;
    let i = come.findIndex((l) => l[2] === c && l[1] === k && (c !== '' ? k : alike(t, l[0])));
    if (i < 0) i = come.findIndex((l) => l[0] === t && l[1] !== k);
    if (i >= 0 && come[i][0] === t) { const l = take(i); if (keys.has(k) && had.has(l[1]) && c !== '') out.push({ at: t, was: k, now: l[1], from: true }); continue; }   // (else its row was only renamed)
    if (i < 0) i = come.findIndex((l) => l[2] === c && alike(t, l[0]));
    if (i < 0 && c === '' && k && one(gone, k) && one(come, k)) i = come.findIndex((l) => l[1] === k);   // (the only one under its heading)
    if (i < 0 && c !== '' && !k) { const rest = was.filter((l) => l[1] === t).map((l) => l[0]); i = come.findIndex((l) => l[2] === c && !l[1] && now.some((m) => m[1] === l[0] && m[2] !== '' && rest.includes(m[0]))); }   // (a row's name, the rest of it the same)
    if (i >= 0) { const l = take(i); out.push({ at: l[1] || (l[2] !== '' ? '' : k), was: t, now: l[0] }); } else out.push({ at: k && (names.has(k) || keys.has(k)) ? k : '', was: k && !names.has(k) && !keys.has(k) ? `${k}: ${t}` : t, now: '' });
  }
  for (const l of come) out.push({ at: l[1], was: '', now: l[0] });
  return out.filter((x) => x.at || (x.was && x.now) || !out.some((y) => y !== x && (y.at === (x.was || x.now) || y.was.startsWith(x.was + ': ')))).map((x) => (x.was && x.now && !x.from ? { ...x, ...near(x.was, x.now) } : x));
}
// Two long lines: only from just before the first word that differs.
function near(a, b, n = 60) {
  if (Math.max(a.length, b.length) <= n) return {};
  const A = a.split(' '), B = b.split(' '); let i = 0; while (i < A.length && A[i] === B[i]) i++;
  const from = Math.max(0, i - 2), cut = (W) => { let s = from ? '…' : '', j = from; while (j < W.length && s.length + W[j].length < n) s += (j > from ? ' ' : '') + W[j++]; return s + (j < W.length ? '…' : ''); };
  return { was: cut(A), now: cut(B) };
}
// The part's HTML with class="ecnew" on what's new since `was`, for the preview (never copied).
export function markNew(html, was) {
  const n = new Map(); for (const l of was) n.set(id(l), (n.get(id(l)) || 0) + 1);
  const keys = new Set(was.flatMap((l) => [l[0], l[1]])), cells = new Set(was.map((l) => l[0] + '\u0001' + l[2]));   // (a row with a new name: only the name is new)
  const fresh = (l) => { const k = id(l), c = n.get(k) || 0; if (c) n.set(k, c - 1); return !c && (keys.has(l[1]) || !cells.has(l[0] + '\u0001' + l[2])); };
  return segments(html).map(({ seg, lines }) => {
    const hit = lines.filter(fresh); if (!hit.length) return seg;
    if (/^<tr/.test(seg)) { const at = new Set(hit.map((l) => l[2])); let i = -1; return seg.replace(/<t[dh]\b/g, (m) => (at.has(++i) ? m + ' class="ecnew"' : m)); }
    return seg.replace(/^<\w+/, (m) => m + ' class="ecnew"');
  }).join('');
}

// 'new' (never copied) | 'chg' (its text) | 'set' (only its name, or what's set in eClass by hand) | 'ok'
export const stateOf = (o, p) => { const c = o.copied[p.id]; return !c ? 'new' : c.h !== partHash(p.html) ? 'chg' : c.name !== p.name || (c.set || '') !== (p.set || '') ? 'set' : 'ok'; };
export function markCopied(o, p, day = todayIso()) { o.copied[p.id] = { h: partHash(p.html), rows: rowsIn(p.html), name: p.name, ...(p.set ? { set: p.set } : {}), on: day }; }
export function markSet(o, p) { const c = o.copied[p.id]; if (!c) return; c.name = p.name; if (p.set) c.set = p.set; else delete c.set; }
// Copied once, but no longer in the syllabus however it's divided: [{ id, name }]
export function goneParts(S) {
  const o = eclassOptions(S), ids = Object.keys(o.copied); if (!ids.length) return [];
  const here = new Set(['pages', 'weeks', 'one'].flatMap((m) => partsOf(S, m).map((p) => p.id)));
  return ids.filter((k) => !here.has(k)).map((k) => ({ id: k, name: o.copied[k].name }));
}
// Is something that was copied different now?
export function eclassBehind(S) {
  const o = S.offering.eclass; if (!o?.copied || !Object.keys(o.copied).length) return false;
  return partsOf(S).some((p) => ['chg', 'set'].includes(stateOf(o, p))) || goneParts(S).length > 0;
}
