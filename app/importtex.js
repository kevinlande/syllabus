// A syllabus in LaTeX -> the syllabus model (model.js). Made for Kevin's two LaTeX layouts and
// kept general where it costs little:
//   COGS 4901 2024-5: framed boxes, "\paragraph{Sep 4} topic" weeks with itemized readings,
//     "Talk: Name (Aff)", READING WEEK lines, "Assignment Details" with \section / \subsection;
//   PHIL 6355 W23: "\item[Week 1 (Jan 12)] Topic" weeks, *required readings one per line, a quote
//     block of recommended ones, "Coursework" with \section and run-in \paragraph headings.
// Due-date banners are left out (the page makes them from the assignments).

import { parseDates, normalize, iso, dateOrder, useDates } from './model.js?v=2026-12-23.07';
import { readingOf, YORK_SCALE } from './import.js?v=2026-12-23.07';
import { normTable } from './table.js?v=2026-12-23.07';
import { importAny, eitherWay } from './importany.js?v=2026-12-23.07';

// ---- LaTeX text -> Markdown -------------------------------------------------------------------
const ACC = { "'": '\u0301', '`': '\u0300', '"': '\u0308', '~': '\u0303', '^': '\u0302', '=': '\u0304', '.': '\u0307', u: '\u0306', v: '\u030C', H: '\u030B', c: '\u0327' };
export function stripComments(t) { return t.split('\n').map((l) => l.replace(/(^|[^\\])%.*$/, '$1')).join('\n'); }
// The balanced {…} starting at i (after spaces); returns [content, index after it].
function group(t, i) {
  while (t[i] === ' ' || t[i] === '\n' || t[i] === '\t') i++;
  if (t[i] !== '{') return [null, i];
  let d = 0, j = i;
  for (; j < t.length; j++) { if (t[j] === '\\') { j++; continue; } if (t[j] === '{') d++; else if (t[j] === '}' && --d === 0) break; }
  return [t.slice(i + 1, j), j + 1];
}
// Replace \cmd{…} (balanced) everywhere, inside out.
function cmd(t, name, f, nargs = 1) {
  const re = new RegExp('\\\\' + name + '\\*?(?![A-Za-z])', 'g');
  let out = '', last = 0, m;
  while ((m = re.exec(t))) {
    let i = m.index + m[0].length; const args = [];
    for (let k = 0; k < nargs; k++) { const [a, j] = group(t, i); if (a == null) break; args.push(a); i = j; }
    if (args.length < nargs) continue;
    out += t.slice(last, m.index) + f(...args.map((a) => cmd(a, name, f, nargs))); last = i; re.lastIndex = i;
  }
  return out + t.slice(last);
}
// {\bf x} {\em x} {\sc x} {\color{c} x} … -> x with marks
function declGroups(t) {
  let prev;
  do {
    prev = t;
    t = t.replace(/\{\\(bf|bfseries)\s+((?:[^{}]|\{[^{}]*\})*)\}/g, (m, c, x) => `**${x.trim()}**`)
      .replace(/\{\\(em|it|itshape)\s+((?:[^{}]|\{[^{}]*\})*)\}/g, (m, c, x) => `*${x.trim()}*`)
      .replace(/\{\\(sc|scshape|small|footnotesize|scriptsize|large|Large|LARGE|normalsize|tiny)\s+((?:[^{}]|\{[^{}]*\})*)\}/g, '$2')
      .replace(/\{\\color\{[^}]*\}\s*((?:[^{}]|\{[^{}]*\})*)\}/g, '$1');
  } while (t !== prev);
  return t;
}
export function inline(t) {
  t = stripComments(String(t));
  t = t.replace(/\\raisebox\{[^}]*\}\{\\textcircled\{\\raisebox\{[^}]*\}\s*\{(\d+)\}\}\}/g, '(①$1)');
  t = t.replace(/\\(['`"~^=.])\s*\{?([A-Za-z])\}?/g, (m, a, l) => (l + ACC[a]).normalize('NFC'))
    .replace(/\\([uvHc])(?:\{([A-Za-z])\}|\s+([A-Za-z])(?![A-Za-z]))/g, (m, a, l1, l2) => ((l1 || l2) + ACC[a]).normalize('NFC'));
  t = t.replace(/\\(begin|end)\{[^}]*\}(\[[^\]]*\])?(\{[^}]*\})?/g, ' ');
  t = t.replace(/\\(i|j)\b/g, '$1');
  t = cmd(t, 'href', (u, x) => `[${x}](${u.replace(/\\%/g, '%').replace(/\\#/g, '#')})`, 2);
  t = cmd(t, 'url', (u) => `[${u.replace(/^https?:\/\//, '').replace(/\/$/, '')}](${/^https?:/.test(u) ? u : 'https://' + u})`);
  for (const [c, f] of [['textbf', (x) => `**${x}**`], ['emph', (x) => `*${x}*`], ['textit', (x) => `*${x}*`], ['underline', (x) => x], ['textsc', (x) => x], ['text', (x) => x], ['mbox', (x) => x], ['fbox', (x) => x]]) t = cmd(t, c, f);
  for (const c of ['color', 'vspace', 'hspace', 'includegraphics', 'label']) t = cmd(t, c, () => '');
  t = declGroups(t);
  t = t.replace(/\\(sc|bf|em|it|small|footnotesize|scriptsize|large|Large|LARGE|normalsize|tiny|centering|noindent|hfill|hline|par|newline|newpage|medskip|smallskip|bigskip)\b\s*/g, ' ');
  t = t.replace(/\$\\bullet\$/g, '•').replace(/\$\|\$/g, '|').replace(/\$\\approx\$/g, '≈').replace(/\$-\$/g, '–').replace(/\$\\times\$/g, '×').replace(/\$([^$]*)\$/g, '$1');
  t = t.replace(/``/g, '“').replace(/''/g, '”').replace(/`/g, '‘').replace(/---/g, '—').replace(/--/g, '–');
  t = t.replace(/\\ldots|\\dots/g, '…').replace(/\\\\(\[[^\]]*\])?/g, '\n').replace(/\\[,;: ]/g, ' ').replace(/~/g, ' ');
  t = t.replace(/\\([&%$#_{}])/g, '$1').replace(/\\[A-Za-z]+\*?/g, '').replace(/[{}]/g, '');
  t = t.replace(/\*\*\s*\*\*/g, '').replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').trim();
  t = t.replace(/\(①(\d+)\)/g, '');
  return t;
}
const one = (t) => inline(t).replace(/\n/g, ' ').trim();

// ---- the document, as a list of pieces ----------------------------------------------------------
// { t: 'sec'|'sub'|'par'|'item'|'begin'|'end'|'text'|'blank'|'box', s, opt, env }
function pieces(body) {
  const out = [];
  const re = /\\(section|subsection|subsubsection|paragraph)\*?\s*|\\item\s*(\[[^\]]*(?:\[[^\]]*\][^\]]*)*\])?|\\begin\{(\w+\*?)\}|\\end\{(\w+\*?)\}|\\fbox\s*|\\caption\*?\s*(?:\[[^\]]*\])?(?=\{)|\n\s*\n/g;
  let last = 0, m;
  const text = (s) => { if (s.trim()) out.push({ t: 'text', s }); };
  while ((m = re.exec(body))) {
    text(body.slice(last, m.index));
    let i = m.index + m[0].length;
    if (m[1]) { const [a, j] = group(body, i); out.push({ t: m[1] === 'section' ? 'sec' : m[1] === 'paragraph' ? 'par' : 'sub', s: a ?? '' }); i = j; }
    else if (m[0].startsWith('\\item')) out.push({ t: 'item', opt: m[2] ? m[2].slice(1, -1) : null });
    else if (m[3]) {
      const env = m[3]; let spec = '';
      if (/^(minipage|tabular|tabularx)$/.test(env)) { while (body[i] === '[') i = body.indexOf(']', i) + 1; const [a, j] = group(body, i); i = j; spec = a || ''; if (env === 'tabularx') { const [c, k] = group(body, i); i = k; spec = c || ''; } }
      if (/^(tabular|tabularx)$/.test(env)) { const end = body.indexOf('\\end{' + env + '}', i); out.push({ t: 'table', env, spec, s: body.slice(i, end) }); i = end + ('\\end{' + env + '}').length; }
      else out.push({ t: 'begin', env });
    } else if (m[4]) out.push({ t: 'end', env: m[4] });
    else if (m[0].startsWith('\\caption')) { const [a, j] = group(body, i); out.push({ t: 'caption', s: a ?? '' }); i = j; }
    else if (m[0].startsWith('\\fbox')) { const [a, j] = group(body, i); out.push({ t: 'box', s: a ?? '' }); i = j; }
    else out.push({ t: 'blank' });
    last = i; re.lastIndex = i;
  }
  text(body.slice(last));
  return out;
}
const rows = (s) => stripComments(s).split(/\\\\/).map((r) => r.replace(/\\hline/g, '').trim()).filter(Boolean).map((r) => r.split(/(?<!\\)&/).map((c) => c.trim()));

// A tabular as a table block: \multicolumn and \multirow as merged cells; the rows above the first rule
// under them (or a first row all in bold) as header rows. null when it isn't one (one row or column).
export function tableOf(src, spec = '') {
  const cols = spec.replace(/\\[A-Za-z]+/g, '').replace(/[@!><]\{[^}]*\}/g, '').replace(/\*\{(\d+)\}\{([^}]*)\}/g, (m, n, c) => c.repeat(+n)).replace(/\{[^}]*\}/g, '').replace(/[^lcrpmbXCLRS]/g, '');
  const AL = { c: 'center', C: 'center', r: 'right', R: 'right' }, cells = [], open = []; let head = 0;
  // (rows end at \\, and cells at &, but not inside braces)
  const cut = (t, sep) => { const out = []; let d = 0, cur = ''; for (let i = 0; i < t.length; i++) { if (t[i] === '\\') { if (sep === '\\' && t[i + 1] === '\\' && !d) { out.push(cur); cur = ''; i++; const o = /^\*?\s*\[[^\]]*\]/.exec(t.slice(i + 1)); if (o) i += o[0].length; continue; } cur += t[i] + (t[++i] ?? ''); continue; } if (t[i] === '{') d++; if (t[i] === '}') d--; if (sep === '&' && t[i] === '&' && !d) { out.push(cur); cur = ''; continue; } cur += t[i]; } out.push(cur); return out; };
  for (let r of cut(stripComments(src), '\\')) {
    const rule = /^\s*(?:\\(?:hline|toprule|midrule|bottomrule)(?:\[[^\]]*\])?\s*)+/.exec(r); if (rule && cells.length && !head) head = cells.length;
    r = r.replace(/\\(?:hline|toprule|midrule|bottomrule|addlinespace)\b(?:\[[^\]]*\])?|\\c(?:mid)?(?:line|rule)(?:\([^)]*\))?\{[^}]*\}/g, '').trim(); if (!r) continue;
    const row = []; let c = 0;
    for (let t of cut(r, '&')) {
      const x = { text: '' }; let m;
      if ((m = /^\s*\\multicolumn\s*\{(\d+)\}\s*/.exec(t))) { const [a, j] = group(t, m[0].length), [b] = group(t, j); if (+m[1] > 1) x.cs = +m[1]; const al = AL[(a || '').replace(/[^lcr]/g, '')[0]]; if (al) x.align = al; t = b ?? ''; }
      else if (AL[cols[c]]) x.align = AL[cols[c]];
      if ((m = /^\s*\\multirow\s*(?:\[[^\]]*\])?\s*\{(\d+)\}\s*/.exec(t))) { const [, j] = group(t, m[0].length), [b] = group(t, j); if (+m[1] > 1) x.rs = +m[1]; t = b ?? ''; }
      x.text = inline(t.replace(/\\(?:newline|par)\b/g, '\\\\')).trim();
      const cs = x.cs || 1;
      if (open[c] > 0 && !x.text) { for (let i = 0; i < cs; i++) { row[c + i] = null; open[c + i]--; } c += cs; continue; }
      row[c] = x; for (let i = 0; i < cs; i++) { if (i) row[c + i] = null; open[c + i] = (x.rs || 1) - 1; } c += cs;
    }
    for (; open[c] > 0; c++) { row[c] = null; open[c]--; }
    cells.push(row);
  }
  if (cells.length < 2 || Math.max(...cells.map((r) => r.length)) < 2) return null;
  if (head > 3 || head >= cells.length) head = 0;
  const bold = (r) => r.every((x) => !x?.text || /^\*\*[^*]+\*\*$/.test(x.text)); if (!head && bold(cells[0]) && !cells.every(bold)) head = 1;
  for (const r of cells.slice(0, head)) for (const x of r) if (x) x.text = x.text.replace(/\*\*/g, '');
  return normTable({ t: 'table', head, cells });
}

// ---- the importer -----------------------------------------------------------------------------
export function importTex(src, { today = new Date(), dates = '' } = {}) {
  const found = dateOrder(src), order = found.order || dates; useDates({ options: { dates: order } });
  const s = readTex(src, { today, dates: order }); if (order) s.options.dates = order;
  if (/a4paper/.test(src)) s.options.paper = 'a4'; else if (/letterpaper/.test(src)) s.options.paper = 'letter';
  if (found.unsure) s.importNotes.push(eitherWay(order));
  return s;
}
function readTex(src, { today, dates }) {
  const doc = stripComments(src);
  const body = (/\\begin\{document\}([\s\S]*?)\\end\{document\}/.exec(doc) || [, doc])[1];
  const notes = [];
  const s = { v: 1, dated: iso(today.getFullYear(), today.getMonth(), today.getDate()), course: { code: '', title: '', institution: '' },
    offering: { term: '', startYear: today.getFullYear(), fullYear: true, website: '', instructor: { name: '', email: '', office: '' }, meetings: { time: '', room: '' } },
    sections: [{ id: 'header', kind: 'header', title: 'Header' }] };
  // (laid out some other way: its headings, paragraphs, lists and tables, read as Word's are)
  if (!/Assignments|\\begin\{framed\}/.test(body) || !/\\paragraph\{Course Description|Tentative Schedule|\\begin\{framed\}/.test(body)) { const r = importAny(texLines(doc, body, notes), { today, dates, title: one((cmd(doc, 'title', (x) => `\u0001${x}\u0002`).match(/\u0001([^\u0002]*)\u0002/) || [, ''])[1]) }); r.importNotes = [...notes, ...(r.importNotes || [])]; return r; }
  const add = (x) => { x.id ??= x.kind; let n = 1, id = x.id; while (s.sections.some((y) => y.id === id)) id = x.id + ++n; x.id = id; s.sections.push(x); return x; };

  // Where the parts are.
  const schedAt = body.search(/Tentative Schedule|\\section\*?\{[^}]*Schedule/);
  const detailsAt = (() => { const a = body.search(/\\textbf\{\\LARGE Assignment Details\}|Assignment Details\}/); if (a >= 0) return a; const b = body.search(/\\textbf\{Coursework\}/); return b; })();
  const frontEnd = Math.min(...[schedAt, detailsAt].filter((x) => x >= 0), body.length);
  const front = body.slice(0, frontEnd);

  // ---- header ----
  const big = /\\Large\s*(?:\\color\{[^}]*\})?\s*\\textbf\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(front);
  const title = big ? one(big[1]) : '';
  if (/\|/.test(title)) { const [c, ...r] = title.split(/\s*\|\s*/); s.course.code = c; s.course.title = r.join(' | '); }
  else { s.course.title = title; const c = /\\emph\{\s*([A-Z]{2,5}\s*\d{3,4}[A-Z]?)\s*\}/.exec(front); if (c) s.course.code = c[1]; }
  const tm = /((?:Full Year|Fall|Winter|Summer|Spring)[^\n/|]*?\d{4}(?:\s*--?\s*\d{1,4})?)\s*[/|]\s*([^\n}]*?Universit[yé][^\n}]*)/.exec(front);
  if (tm) {
    s.offering.term = one(tm[1]); s.course.institution = one(tm[2]);
    s.offering.startYear = +/(\d{4})/.exec(tm[1])[1];
    s.offering.fullYear = /full|year|\d{4}\s*-/i.test(tm[1]);
  }
  const web = /\\paragraph\{Website:?\}\s*\\url\{([^}]+)\}/.exec(front); if (web) s.offering.website = web[1];
  // framed boxes on the front page
  const boxes = [...front.matchAll(/\\begin\{framed\}([\s\S]*?)\\end\{framed\}/g)].map((m) => ({ src: m[1], at: m.index }));
  const insBox = boxes.find((b) => /e-?mail/i.test(b.src));
  if (insBox) {
    const n = /\\textbf\{(?:\\large\s*)?((?:[^{}]|\{[^{}]*\})*)\}/.exec(insBox.src);
    const field = (re) => { const m = re.exec(insBox.src); return m ? one(m[1]).replace(/\s*\\?$/, '').trim() : ''; };
    const hrs = field(/office hrs:\}?\s*([^\n\\]*(?:\{[^}]*\})?[^\n\\]*)/i);
    s.offering.instructor = { name: n ? one(n[1]) : '', email: field(/e-?mail:\}?\s*([^\s\\]+)/i), office: [field(/office:\}?\s*([^\n\\]+)/i), hrs && 'office hours ' + hrs.toLowerCase()].filter(Boolean).join('; ') };
  }
  const meet = /Meetings\}\s*([\s\S]*?)(?:\\end\{framed\}|\\end\{center\})/.exec(front);
  if (meet) {
    const t = /time:\s*\}\s*\{?([^}\n]*)\}?/.exec(meet[1]), r = /location:\s*\}\s*\{?([^}\n]*)\}?/.exec(meet[1]);
    s.offering.meetings = t || r ? { time: t ? one(t[1]) : '', room: r ? one(r[1]) : '' } : { time: one(meet[1]), room: '' };
  }

  // ---- description, goals ----
  const para = (name) => { const m = new RegExp('\\\\paragraph\\{' + name + ':?\\}([\\s\\S]*?)(?=\\\\paragraph|\\\\begin\\{(?:center|framed|minipage)\\}|\\\\vspace|\\\\section|$)').exec(front); return m ? m[1] : null; };
  const desc = para('Course Description');
  if (desc != null) add({ kind: 'text', id: 'course-description', title: 'Course Description', text: one(desc) });
  const goals = para('(?:Goals|Learning Objectives|Objectives)');
  if (goals != null) {
    const g = one(goals);
    let items = g.includes('•') ? g.split('•') : g.split(/\(\d\)/);
    const lead = items.length > 1 && !g.trim().startsWith('•') && !/^\(1\)/.test(g.trim()) ? items.shift().trim() : '';
    items = items.map((x) => x.trim()).filter(Boolean);
    add({ kind: 'list', id: 'objectives', title: 'Goals', items: items.length ? items : [g] });
    if (lead) notes.push(`Goals: the lead-in “${lead.slice(0, 60)}” was left out.`);
  }

  // ---- assignments ----
  const at = boxes.find((b) => /\\begin\{tabular\}/.test(b.src) && /Assignments/.test(b.src));
  if (at) {
    const tab = /\\begin\{tabular\}\{[^}]*\}([\s\S]*?)\\end\{tabular\}/.exec(at.src)[1];
    const sec = add({ kind: 'assignments', id: 'assignments', title: 'Assignments', note: '', groups: [] });
    const after = one(at.src.slice(at.src.indexOf('\\end{tabular}') + 13));
    if (after) sec.note = after;
    let g = null, lastIt = null;
    const wt = (c) => { const t = one(c || ''); if (!t) return ''; if (/^req/i.test(t)) return 'req'; const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(t); return m ? +m[1] : t; };
    for (const r of rows(tab)) {
      const raw = r[0] || '';
      if (/Assignments/.test(raw) && /Due|%/.test(r.join(''))) continue;
      const name = one(raw), due = one(r[1] || ''), weight = wt(r[2]);
      if (!name) continue;
      if (/^\s*\{?\\(small\s*)?\\hfill|^\{\\small \\hfill/.test(raw.trim()) || /\\hfill/.test(raw) && !due && weight === '') { if (lastIt) lastIt.name += ' ' + name; continue; }
      const isGroup = /\\sc\b|\\textsc/.test(raw) || (!due && !/^\$|\\raisebox|\\hspace/.test(raw.trim()) && !/^[•–+]/.test(name));
      if (isGroup) { g = { name: name.replace(/^\s*/, ''), weight, items: [] }; sec.groups.push(g); continue; }
      if (!g) { g = { name: '', weight: '', items: [] }; sec.groups.push(g); }
      const seqNo = /\\textcircled/.test(raw);
      const it = { name: name.replace(/^[•–]\s*/, '').replace(/^\+\s*/, '+ '), due, dates: parseDates(due, s.offering.startYear, s.offering.fullYear), weight, seq: seqNo || /paper|research/i.test(g.name), sub: /^\$|\\hspace/.test(raw.trim()) && !seqNo };
      if (/^\+/.test(it.name)) it.follow = true;
      g.items.push(it); lastIt = it;
    }
    // A group with no weight of its own and one weighted top-level item: fine as is.
    if (sec.groups.some((x) => x.items.some((i) => i.seq))) sec.note ||= '';
  }

  // ---- policies: the other framed boxes ----
  const pol = [];
  for (const b of boxes) {
    if (b === insBox || b === at || /time:|\\textbf\{\s*\\large Meetings/.test(b.src) || /\\begin\{tabular\}/.test(b.src)) continue;
    const t = /\\paragraph\{([^}]*)\}/.exec(b.src) || /\\textbf\{\s*((?:[^{}]|\{[^{}]*\})*)\}/.exec(b.src);
    const title = t ? one(t[1]) : '';
    let text = t ? b.src.slice(t.index + t[0].length) : b.src;
    text = inline(text.replace(/\$\\bullet\$/g, '\n- ')).replace(/^\s*\n/, '').trim();
    text = text.replace(/\n(?!- )/g, ' ').replace(/^- /, '- ');
    if (text) pol.push({ title, text });
  }
  // Paragraph policies after the boxes (\paragraph{Class Format} in a box is caught above).
  if (pol.length) add({ kind: 'policies', id: 'policies', title: 'Course policies', items: pol });

  // ---- schedule ----
  if (schedAt >= 0) {
    const src = body.slice(schedAt, detailsAt > schedAt ? detailsAt : body.length);
    const sch = add({ kind: 'schedule', id: 'schedule', title: 'Tentative schedule', lede: '', terms: [] });
    const P = pieces(src.replace(/^[^\n]*\n/, ''));
    let term = null, week = null, inQuote = false, rec = false, depth = 0;
    const T = () => term || (sch.terms.push(term = { name: '', weeks: [] }), term);
    const date = (t) => parseDates(t.replace(/[*_]/g, '').trim().replace(/\./g, '').replace(/\\/g, '').replace(/\s*&\s*/g, ' & ').replace(/\s*(?:--?|–)\s*\d+/, ''), s.offering.startYear, s.offering.fullYear);
    const newWeek = (label, rest) => {
      const d = date(one(label).replace(/^Week \d+\s*\(([^)]*)\)$/i, '$1'));
      const topic = one(rest || '');
      week = { date: d[0] || '', kind: 'class', topic, readings: [] }; if (d[1]) week.also = d[1];
      let m;
      if ((m = /^(Optional )?talk:\s*(.+?)\s*\(([^)]+)\)\s*$/i.exec(topic))) { week.kind = 'talk'; week.speaker = m[2]; week.aff = m[3]; week.topic = ''; if (m[1]) week.note = '(optional)'; }
      else if (/presentations|consultations|individual meetings|workshop/i.test(topic)) week.kind = 'inclass';
      else if (/^TBD$/i.test(topic)) { week.topic = ''; week.tba = true; }
      T().weeks.push(week); rec = false;
    };
    const reading = (t, r) => {
      t = t.trim(); if (!t) return;
      if (/^TBD$|^TBA$/i.test(one(t))) { week.tba = true; return; }
      const star = /^\*/.test(t.trim()); const x = readingOf(one(t.replace(/^\s*\*/, '')));
      week.readings.push({ ...x, rec: r || (week && styleB && !star) });
    };
    let styleB = /\\item\[Week/.test(src);
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.t === 'sub') { const n = one(p.s).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()); sch.terms.push(term = { name: n, weeks: [] }); week = null; continue; }
      if (p.t === 'box') continue;   // a due-date banner
      if (p.t === 'begin') { if (p.env === 'quote') { inQuote = true; } if (p.env === 'framed') { // banner: skip to its end
          let d = 1; while (++i < P.length && d) { if (P[i].t === 'begin' && P[i].env === 'framed') d++; if (P[i].t === 'end' && P[i].env === 'framed') d--; } i--; }
        depth++; continue; }
      if (p.t === 'end') { if (p.env === 'quote') inQuote = false; depth--; continue; }
      if (p.t === 'par') {
        // "\paragraph{Sep 4} topic" — the topic runs to the end of the line
        const next = P[i + 1]?.t === 'text' ? P[i + 1].s : '';
        const nl = next.indexOf('\n'), first = nl >= 0 ? next.slice(0, nl) : next;
        if (P[i + 1]?.t === 'text') P[i + 1] = { t: 'text', s: nl >= 0 ? next.slice(nl) : '' };
        newWeek(p.s, first); continue;
      }
      if (p.t === 'item') {
        if (p.opt != null) {
          const lab = one(p.opt);
          if (/reading week|no class/i.test(lab)) { const d = date(lab.replace(/^.*?:\s*/, '')); T().weeks.push(week = { date: d[0] || '', kind: 'off', topic: 'Reading week, no class' }); continue; }
          const next = P[i + 1]?.t === 'text' ? P[i + 1].s : '';
          const nl = next.indexOf('\n'), first = nl >= 0 ? next.slice(0, nl) : next;
          if (P[i + 1]?.t === 'text') P[i + 1] = { t: 'text', s: nl >= 0 ? next.slice(nl) : '' };
          newWeek(lab, first); continue;
        }
        // an itemized reading (4901): runs to the next piece
        if (!week) continue;
        const next = P[i + 1]?.t === 'text' ? P[++i].s : '';
        const [main, ...recs] = next.split(/\{\\sc recommended:?\}|\\textsc\{recommended:?\}/i);
        reading(main.replace(/\n\s*\n[\s\S]*/, ''), false);
        for (const r of recs) reading(r, true);
        continue;
      }
      if (p.t === 'text') {
        const lines = p.s.split('\n');
        for (const l of lines) {
          const o = one(l); if (!o) continue;
          if (/reading week/i.test(o)) { const d = date(o.split('|')[0]); T().weeks.push(week = { date: d[0] || '', kind: 'off', topic: 'Reading week, no class' }); continue; }
          if (/^\*.*(required|optional|asterisk)/i.test(o) || /readings with an asterisk/i.test(o)) { sch.lede = o.replace(/^\*|\*$/g, ''); continue; }
          if (!week || week.kind === 'off') continue;
          const rr = /\{\\sc recommended:?\}\s*(.*)$|\\textsc\{recommended:?\}\s*(.*)$/i.exec(l);
          if (!styleB && rr) { reading(rr[1] ?? rr[2], true); continue; }
          if (styleB) {
            const r = /^\*?Recommended:?\s*\*?\s*(.*)$/i.exec(o);
            if (r) { rec = true; if (r[1]) reading(l.replace(/^.*?Recommended:?\s*\}?\s*/i, ''), true); continue; }
            reading(l, inQuote || rec);
          }
        }
      }
    }
    for (const t of sch.terms) for (const w of t.weeks) if (w.readings && !w.readings.length) delete w.readings;
  }

  // ---- details ----
  if (detailsAt >= 0) {
    let src = body.slice(detailsAt, schedAt > detailsAt ? schedAt : body.length).replace(/^[^\n]*\n/, '');
    for (const [c, n] of [['newcolumntype', 2], ['newgeometry', 1], ['fontsize', 2], ['pagestyle', 1], ['setcounter', 2], ['vspace', 1]]) src = cmd(src, c, () => '', n);
    src = src.replace(/\\selectfont|\\newpage/g, '');
    const det = add({ kind: 'details', id: 'details', title: /Coursework/.test(body.slice(detailsAt, detailsAt + 40)) ? 'Coursework' : 'Assignment details', blocks: [] });
    const P = pieces(src);
    const lists = [];   // [{ env, n }]
    let box = null, scaleDone = false, lastP = null, flt = null, pics = 0;   // (flt: in a table or figure environment)
    const push = (b) => { if (box) { box.text += (box.text ? '\n' : '') + (b.t === 'li' ? (b.label ? b.label + ' ' : '• ') : '') + b.text; return; } det.blocks.push(b); lastP = b.t === 'p' ? b : null; };
    const label = (env, n, lv) => (env !== 'enumerate' ? '' : lv === 0 ? `(${n})` : lv === 1 ? `(${String.fromCharCode(96 + n)})` : ['i', 'ii', 'iii', 'iv', 'v', 'vi'][n - 1] + '.');
    for (let i = 0; i < P.length; i++) {
      const p = P[i];
      if (p.t === 'sec') { push({ t: 'h2', text: one(p.s).replace(/^\d+\s*/, '') }); continue; }
      if (p.t === 'sub') { push({ t: 'h3', text: one(p.s) }); continue; }
      if (p.t === 'table') {
        const r = rows(p.s).map((x) => x.map(one));
        if (!scaleDone && r[0]?.[0] === 'A+') {
          scaleDone = true;
          const intro = lastP && /grad/i.test(lastP.text) ? (det.blocks.splice(det.blocks.indexOf(lastP), 1), lastP.text) : '';
          const scale = r[0].map((g, k) => [g, r[1]?.[k] || '', r[2]?.[k] || '']);
          add({ kind: 'scale', id: 'scale', title: 'Grading scale', text: intro, rows: scale.length === 10 ? scale : YORK_SCALE.map((x) => [...x]) });
          continue;
        }
        const b = !box && tableOf(p.s, p.spec); if (b) { push(b); if (flt) flt.b = b; continue; }
        push({ t: 'p', text: r[0] && r[1] ? r[0].map((g, k) => `${g} ${r[1][k] || ''}`.trim()).join(' · ') : r.map((x) => x.join(' · ')).join('\n') });
        continue;
      }
      if (p.t === 'begin') {
        if (p.env === 'enumerate' || p.env === 'itemize') lists.push({ env: p.env, n: 0 });
        else if (p.env === 'framed' && !box) box = { t: 'tip', text: '' };
        else if (/^(table|figure)\*?$/.test(p.env)) flt = { env: p.env };
        continue;
      }
      if (p.t === 'end') {
        if (p.env === 'enumerate' || p.env === 'itemize') lists.pop();
        else if (flt && p.env === flt.env) { if (flt.b && flt.cap != null) { flt.b.caption = flt.cap; det.num = true; } else if (flt.cap) push({ t: 'p', text: flt.cap }); flt = null; }
        else if (p.env === 'framed' && box) { const b = box; box = null; b.text = b.text.trim(); if (b.text) push(b); }
        continue;
      }
      if (p.t === 'caption') { if (flt) flt.cap = one(p.s); else push({ t: 'p', text: one(p.s) }); continue; }
      if (p.t === 'text' && /\\includegraphics/.test(p.s)) { p.s = p.s.replace(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g, () => { pics++; return ''; }); if (!p.s.trim()) continue; }
      if (p.t === 'item') {
        const L = lists[lists.length - 1]; if (!L) continue;
        L.n++;
        const next = P[i + 1]?.t === 'text' ? P[++i].s : '';
        const text = inline(next).replace(/\n/g, ' ').trim();
        push({ t: 'li', level: lists.length - 1, label: label(L.env, L.n, lists.length - 1), text });
        continue;
      }
      if (p.t === 'par') {
        const next = P[i + 1]?.t === 'text' ? P[++i].s : '';
        const h = one(p.s).replace(/:$/, ''), text = inline(next).split('\n').filter(Boolean);
        push({ t: 'p', text: `**${h}:** ${text.shift() || ''}`.trim() });
        for (const t of text) push({ t: 'p', text: t });
        continue;
      }
      if (p.t === 'text') {
        if (/^\s*\\(newpage|newgeometry|fontsize|pagestyle|setcounter|newcolumntype|vspace)/.test(p.s) && !one(p.s.replace(/\\(newgeometry|fontsize|pagestyle|setcounter|newcolumntype)\{[^}]*\}(\{[^}]*\})?(\{[^}]*\})?|\\selectfont|\\newpage|\\vspace\{[^}]*\}/g, ''))) continue;
        const t = inline(p.s.replace(/\\(newgeometry|pagestyle|setcounter)\{[^}]*\}(\{[^}]*\})?|\\fontsize\{[^}]*\}\{[^}]*\}|\\newcolumntype\{[^}]*\}\{[^}]*\}|\\selectfont/g, ''));
        const L = lists[lists.length - 1];
        if (L && det.blocks.length && det.blocks.at(-1).t === 'li' && !box) { det.blocks.at(-1).text += ' ' + t.replace(/\n/g, ' '); continue; }
        for (const l of t.split('\n')) if (l.trim()) push({ t: 'p', text: l.trim() });
      }
    }
    if (pics) notes.push(`${pics === 1 ? 'A picture is' : pics + ' pictures are'} in ${pics === 1 ? 'a file' : 'files'} beside the .tex: add ${pics === 1 ? 'it' : 'them'} with the image button.`);
    if (!scaleDone && /standard grading/i.test(src)) notes.push('No grading scale table found.');
  }
  s.importNotes = notes; if (dates) s.options = { ...s.options, dates };
  return normalize(s);
}

// Any other LaTeX as lines like a Word file's (docx.js), for importany.js.
function texLines(doc, body, notes) {
  const out = [], lists = []; let para = 0, tb = 0, env = 0, cap = null, last = null, center = 0;
  const line = (text, o = {}) => { if (text || o.tbl) out.push({ text, size: 11, bold: false, caps: false, center: !!center, indent: 0, head: 0, para: ++para, bullet: false, ...o }); };
  const t = /\\title\s*(?=\{)/.exec(doc); if (t) line(one(group(doc, t.index + t[0].length)[0] || ''), { head: 1, size: 17, bold: true });
  for (const k of ['author', 'date']) { const m = new RegExp('\\\\' + k + '\\s*(?=\\{)').exec(doc), v = m && one(group(doc, m.index + m[0].length)[0] || ''); if (v) line(k === 'author' ? 'Instructor: ' + v : v); }
  let pics = 0; const P = pieces(body.replace(/\\maketitle/g, ''));
  for (let i = 0; i < P.length; i++) {
    const p = P[i];
    if (p.t === 'sec' || p.t === 'sub') line(one(p.s), { head: p.t === 'sec' ? 2 : 3, bold: true, size: p.t === 'sec' ? 14 : 12 });
    else if (p.t === 'par') { const next = P[i + 1]?.t === 'text' ? P[++i].s : '', l = inline(next).split('\n').filter(Boolean); line(`**${one(p.s).replace(/:$/, '')}:** ${l.shift() || ''}`.trim()); l.forEach((x) => line(x)); }
    else if (p.t === 'begin') { if (p.env === 'itemize' || p.env === 'enumerate') lists.push({ id: 'l' + ++env, env: p.env }); if (p.env === 'center') center++; if (/^(table|figure)\*?$/.test(p.env)) { cap = null; last = null; } }
    else if (p.t === 'end') { if (p.env === 'itemize' || p.env === 'enumerate') lists.pop(); if (p.env === 'center') center--; if (/^(table|figure)\*?$/.test(p.env) && cap != null) { if (last) out.splice(out.indexOf(last), 0, { text: 'Table 1: ' + cap, capt: true, size: 11, head: 0, para: ++para }); else line(cap); } }
    else if (p.t === 'caption') cap = one(p.s);
    else if (p.t === 'table') { const b = tableOf(p.s, p.spec); if (b) { line(b.cells.flat().filter(Boolean).map((x) => x.text).join(' '), { tb: ++tb, tbl: b }); last = out.at(-1); } else rows(p.s).forEach((r) => line(r.map(one).filter(Boolean).join(' '))); }
    else if (p.t === 'box') inline(p.s).split('\n').forEach((x) => line(x));
    else if (p.t === 'item') { const L = lists.at(-1); let s = p.opt != null ? `**${one(p.opt)}** ` : ''; while (P[i + 1]?.t === 'text') s += inline(P[++i].s).replace(/\n/g, ' '); const lv = Math.max(0, lists.length - 1); line(s.trim(), { bullet: true, num: { id: L?.id || 'l0', level: lv, fmt: L?.env === 'enumerate' ? ['decimal', 'lowerLetter', 'lowerRoman'][lv] || 'decimal' : 'bullet', text: L?.env === 'enumerate' ? (lv ? '(%1)' : '%1.') : '' } }); }
    else if (p.t === 'text') {
      const src = p.s.replace(/\\includegraphics\s*(?:\[[^\]]*\])?\s*\{[^}]*\}/g, () => { pics++; return ''; });
      const bold = /^\s*(?:\{?\\(?:large|Large|LARGE|huge|Huge|centering)\s*)*(?:\\textbf\{|\{\\bf)/.test(src), size = /\\(?:LARGE|huge|Huge)\b/.test(src) ? 17 : /\\[lL]arge\b/.test(src) ? 14 : 11;
      src.split(/\\\\(?:\[[^\]]*\])?/).forEach((x) => { const v = one(x.replace(/\\(?:huge|Huge)\b/g, '')), all = /^\*\*[^*]+\*\*$/.test(v); line(all ? v.replace(/\*\*/g, '') : v, { bold: all, size: bold || size > 11 ? size : 11 }); });
    }
  }
  if (pics) notes.push(`${pics === 1 ? 'A picture is' : pics + ' pictures are'} in ${pics === 1 ? 'a file' : 'files'} beside the .tex: add ${pics === 1 ? 'it' : 'them'} with the image button.`);
  return out;
}
