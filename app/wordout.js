// The whole syllabus as a Word file (.docx), to edit: real headings, lists, tables and links, in the
// syllabus's own order. It's a plain layout, not a copy of the printed styles; the colour is taken from
// them, and the layout: in two columns (lookOf) the assignments are beside the policies, in columns of
// Word's own, and the schedule and what's after it start new pages; in one, everything's in order.
// What isn't printed (hidden sections and readings, notes) isn't in it.
//   wordFile(S, { now, pictures }) -> Uint8Array     pictures: Map(image id -> { type, bytes }), for
//                                                     what Word can't show as it's kept (WebP)
//   wordPictures(S)                -> that Map (in a browser)
//   wordName(S)                    -> "COGS 4901 Full Year 2026-7 syllabus.docx"

import { peopleOf, meetsOf, roleOf, kindOf, manyWho, teachers } from './people.js?v=2026-12-24.01';
import { totalOf, unitText, inPoints, weightText, groupText } from './instructions.js?v=2026-12-24.01';
import { md, esc, plain, monthDay, fullDate, weekday, readingText, dueLabel, printed, emailsIn } from './model.js?v=2026-12-24.01';
import { colsOf, offCells, numsOf, numText, wordOf, rowDate, kindLabel, cellOf, duesUnder, dueWhen } from './shape.js?v=2026-12-24.01';
import { normTable } from './table.js?v=2026-12-24.01';
import { normFig, numbered, wraps } from './figure.js?v=2026-12-24.01';
import { imageOf, imagesIn, b64Of, bytesOf, extOf } from './images.js?v=2026-12-24.01';
import { fmtOf, labelOf } from './rich.js?v=2026-12-24.01';
import { parseXml } from './docx.js?v=2026-12-24.01';
import { lmsOf } from './university.js?v=2026-12-24.01';
import { lookOf, COLORS } from './styles.js?v=2026-12-24.01';
import { zip } from './zip.js?v=2026-12-24.01';

const EMU = 635; let WIDE = 9648, HALF = 4644, A4 = false;   // the text's width (letter, 0.9 in margins; set by wordFile) in twentieths of a point; and one of those in Word's drawing units
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
const GAP = 360;   // two columns: the space between, and each one's width
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// (Characters XML can't hold would make Word refuse the file.)
const x = (s) => esc(String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, ''));

export const wordName = (S) => `${[S.course.code || S.course.title, S.offering.term].filter(Boolean).join(' ') || 'Course'} syllabus`.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ') + '.docx';

// ---- text -------------------------------------------------------------------------------------
const run = (t, p = {}) => {
  const pr = (p.link ? '<w:rStyle w:val="Hyperlink"/>' : '') + (p.b ? '<w:b/>' : '') + (p.i ? '<w:i/>' : '') + (p.blank ? '<w:highlight w:val="yellow"/>' : '');
  return `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}${String(t).split('\n').map((l) => (l ? `<w:t xml:space="preserve">${x(l)}</w:t>` : '')).join('<w:br/>')}</w:r>`;
};
// Markdown (or mdBlanks' marks) as runs, by way of the same HTML the page is made from.
function runs(doc, text, base = {}) {
  const html = md(String(text ?? '').replace(/\[\[(.+?)\]\]/g, '\u27e6$1\u27e7'));
  const walk = (n, p) => n.kids.map((k) => {
    if (typeof k === 'string') return k.split(/(\u27e6.*?\u27e7)/).map((t) => (!t ? '' : t[0] === '\u27e6' ? run(`[${t.slice(1, -1)}]`, { ...p, blank: true }) : run(t, p))).join('');
    if (k.name === 'b') return walk(k, { ...p, b: true });
    if (k.name === 'i') return walk(k, { ...p, i: !p.i });
    if (k.name === 'a' && /^(https?:|mailto:)/i.test(k.attrs.href || '')) return `<w:hyperlink r:id="${doc.link(k.attrs.href)}">${walk(k, { ...p, link: true })}</w:hyperlink>`;
    return walk(k, p);
  }).join('');
  return walk(parseXml(html), base);
}
const JC = { center: 'center', right: 'right', justify: 'both' };
// o: { style, num: [numId, level], lead (indent), hang, align, keep }
function para(inner, o = {}) {
  const pr = (o.style ? `<w:pStyle w:val="${o.style}"/>` : '') + (o.keep ? '<w:keepNext/>' : '') + (o.page ? '<w:pageBreakBefore/>' : '') + (o.num ? `<w:numPr><w:ilvl w:val="${o.num[1]}"/><w:numId w:val="${o.num[0]}"/></w:numPr>` : '')
    + (o.lead != null ? `<w:ind w:left="${o.lead}"${o.hang ? ` w:hanging="${o.hang}"` : ''}/>` : '') + (JC[o.align] ? `<w:jc w:val="${JC[o.align]}"/>` : '') + (o.sect || '');
  return `<w:p>${pr ? `<w:pPr>${pr}</w:pPr>` : ''}${inner}</w:p>`;
}

// A part of the file with its own columns; its last paragraph holds it (the last part's is the body's own).
const sectPr = (cols, type) => `<w:sectPr><w:footerReference w:type="default" r:id="rId4"/><w:type w:val="${type}"/><w:pgSz ${A4 ? 'w:w="11906" w:h="16838"' : 'w:w="12240" w:h="15840"'}/><w:pgMar w:top="1296" w:right="1296" w:bottom="1152" w:left="1296" w:header="720" w:footer="576" w:gutter="0"/><w:cols${cols > 1 ? ` w:num="${cols}"` : ''} w:space="${cols > 1 ? GAP : 720}"/></w:sectPr>`;
// (The break has a tiny paragraph of its own: in the heading, its rule could be drawn in the first column too.)
const colBreak = () => para('<w:r><w:br w:type="column"/></w:r>', { style: 'TableColumn' });

// ---- tables -----------------------------------------------------------------------------------
// cell: { w, span, merge ('restart'|'continue'), shade, body (paragraphs) }
const cell = (c) => `<w:tc><w:tcPr><w:tcW w:w="${c.w}" w:type="dxa"/>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}${c.merge ? `<w:vMerge${c.merge === 'restart' ? ' w:val="restart"' : ''}/>` : ''}${c.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.shade}"/>` : ''}</w:tcPr>${c.body || para('', { style: 'TableText' })}</w:tc>`;
const row = (cells, { head, split } = {}) => `<w:tr><w:trPr>${split ? '' : '<w:cantSplit/>'}${head ? '<w:tblHeader/>' : ''}</w:trPr>${cells.map(cell).join('')}</w:tr>`;
function table(widths, rows, { style = 'SyllabusTable', head = true, title = '', float = '' } = {}) {
  const sum = widths.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblStyle w:val="${style}"/>${float}<w:tblW w:w="${sum}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblLook w:val="${head ? '0020' : '0000'}" w:firstRow="${head ? 1 : 0}" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/>${title ? `<w:tblCaption w:val="${x(title)}"/>` : ''}</w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows.join('')}</w:tbl>`;
}
const tt = (inner, o = {}) => para(inner, { style: 'TableText', ...o }), th = (t, align) => para(run(t), { style: 'TableHeading', align });

function dataTable(doc, b0, title) {
  const b = normTable(b0), R = b.cells.length, C = b.cells[0].length, w = Math.floor(WIDE / C), widths = Array(C).fill(w);
  const from = b.cells.map((r) => r.map(() => null));   // (which cell covers each place)
  b.cells.forEach((r, i) => r.forEach((c, j) => { if (c) for (let a = 0; a < (c.rs || 1); a++) for (let d = 0; d < (c.cs || 1); d++) from[i + a][j + d] = [i, j]; }));
  const rows = b.cells.map((r, i) => {
    const out = [];
    for (let j = 0; j < C; j++) {
      const [oi, oj] = from[i][j], c = b.cells[oi][oj]; if (oj !== j) continue;   // (the rest of a cell merged across)
      const span = c.cs || 1, text = String(c.text || '').split('\n');
      const body = oi !== i ? '' : text.map((l) => para(runs(doc, l), { style: i < b.head ? 'TableHeading' : 'TableText', align: c.align })).join('');
      out.push({ w: w * span, span, merge: c.rs > 1 ? (oi === i ? 'restart' : 'continue') : '', body });
    }
    return row(out, { head: i < b.head && b.head < R });
  });
  return table(widths, rows, { head: b.head > 0, title });
}

// ---- pictures ----------------------------------------------------------------------------------
const TALL = 8.2 * 914400;
function picture(doc, b, wide = WIDE) {
  const m = imageOf(b.img), rid = m && doc.image(b.img, m);
  if (!rid) return run(b.alt ? `[Missing image: ${b.alt}]` : '[Missing image]', { blank: true });
  let cx = Math.round(wide * EMU * (wide === WIDE ? b.width / 100 : 1)), cy = Math.round((cx * m.h) / m.w);
  if (cy > TALL) { cx = Math.round((cx * TALL) / cy); cy = Math.round(TALL); }
  const n = ++doc.pics, alt = b.deco ? '' : b.alt?.trim() || plain(b.caption || '').trim();
  const deco = b.deco ? '<a:extLst><a:ext uri="{C183D7F6-B498-43B3-948B-1728B52AA6E4}"><adec:decorative xmlns:adec="http://schemas.microsoft.com/office/drawing/2017/decorative" val="1"/></a:ext></a:extLst>' : '';
  const pr = `<wp:docPr id="${n}" name="Picture ${n}"${alt ? ` descr="${x(alt)}"` : ''}>${deco}</wp:docPr><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>`;
  const g = `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
  if (!wraps(b) || wide !== WIDE) return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>${pr}${g}</wp:inline></w:drawing></w:r>`;
  const right = b.wrap === 'wrap-right', gap = 137160;
  return `<w:r><w:drawing><wp:anchor distT="0" distB="${gap / 2}" distL="${right ? gap : 0}" distR="${right ? 0 : gap}" simplePos="0" relativeHeight="${n}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="0"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="margin"><wp:align>${right ? 'right' : 'left'}</wp:align></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>0</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:wrapSquare wrapText="bothSides"/>${pr}${g}</wp:anchor></w:drawing></w:r>`;
}
// A picture with the text beside it: on its own, held by the paragraph after it; with a caption, the
// two in a small floating table, so they stay together.
function figure(doc, b0) {
  const b = normFig(b0), cap = b.caption?.trim();
  if (!wraps(b)) {
    const align = b.wrap;
    doc.add(para(picture(doc, b), { style: 'Picture', align, keep: !!cap }));
    if (cap) doc.add(para(runs(doc, b.caption), { style: 'Caption', align }));
  } else if (!cap) doc.held += picture(doc, b);
  else {
    const right = b.wrap === 'wrap-right', w = Math.round((WIDE * b.width) / 100);
    const float = `<w:tblpPr w:leftFromText="${right ? 216 : 0}" w:rightFromText="${right ? 0 : 216}" w:bottomFromText="80" w:vertAnchor="text" w:horzAnchor="margin" w:tblpXSpec="${b.wrap.slice(5)}" w:tblpY="1"/><w:tblOverlap w:val="never"/>`;
    doc.add(table([w], [row([{ w, body: para(picture(doc, b, w), { style: 'Picture' }) + para(runs(doc, b.caption), { style: 'Caption' }) }])], { style: 'PlainTable', head: false, float }), 'float');
  }
}

// ---- lists --------------------------------------------------------------------------------------
// A list that carries on shares one of Word's lists (so an item added renumbers the rest); one that
// starts again, or is numbered another way, gets its own. A label that isn't a number stays as text.
const NUMFMT = { 1: 'decimal', a: 'lowerLetter', A: 'upperLetter', i: 'lowerRoman' };
const ind = (lv) => ({ left: 400 + lv * 400, hang: 400 });
function listItem(doc, b) {
  const lv = Math.max(0, Math.min(b.level || 0, 3)), label = String(b.label || '').trim(), f = fmtOf(label);
  doc.lists.length = Math.min(doc.lists.length, lv + 1);   // (deeper ones are over)
  if (f && labelOf(f.fmt, f.n) !== label) { const { left, hang } = ind(lv); return para(`${run(label)}<w:r><w:tab/></w:r>${runs(doc, b.text)}`, { style: 'ListParagraph', lead: left, hang, align: b.align }); }
  let l = doc.lists[lv];
  if (!l || l.fmt !== (f?.fmt || '•') || (f && l.n + 1 !== f.n)) l = doc.lists[lv] = { id: doc.list(f?.fmt, f?.n || 1), fmt: f?.fmt || '•', n: 0 };
  l.n = f?.n || 0;
  return para(runs(doc, b.text), { style: 'ListParagraph', num: [l.id, lv], align: b.align });
}
function numberingXml(nums) {
  const level = (fmt, i, start) => {
    const { left, hang } = ind(i), bullet = !fmt;
    return `<w:lvl w:ilvl="${i}"><w:start w:val="${start}"/><w:numFmt w:val="${bullet ? 'bullet' : NUMFMT[/[1aAi]/.exec(fmt)[0]]}"/><w:lvlText w:val="${bullet ? ['•', '–', '▪'][i % 3] : fmt.replace(/[1aAi]/, `%${i + 1}`)}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${left}" w:hanging="${hang}"/></w:pPr></w:lvl>`;
  };
  return `${HEAD}<w:numbering ${NS}>${nums.map((l, k) => `<w:abstractNum w:abstractNumId="${k}"><w:multiLevelType w:val="hybridMultilevel"/>${Array.from({ length: 9 }, (_, i) => level(l.fmt, i, l.start)).join('')}</w:abstractNum>`).join('')}${nums.map((_, k) => `<w:num w:numId="${k + 1}"><w:abstractNumId w:val="${k}"/></w:num>`).join('')}</w:numbering>`;
}

// ---- the sections ---------------------------------------------------------------------------------
const heading = (doc, inner, n, o = {}) => { doc.lists.length = 0; doc.add(para(inner, { style: 'Heading' + n, ...o }), 'head'); };

function header(doc, S) {
  const o = S.offering, c = S.course, ins = o.instructor || {}, m = o.meetings || {};
  doc.add(para(run([c.code, c.title].filter(Boolean).join(' | ') || 'Syllabus'), { style: 'Title' }));
  const sub = [o.term, c.institution].filter(Boolean).join(' · '); if (sub) doc.add(para(run(sub), { style: 'Subtitle' }));
  const link = (u, t) => `<w:hyperlink r:id="${doc.link(u)}">${run(t, { link: true })}</w:hyperlink>`, l = (...p) => p.filter(Boolean).map((t) => tt(t)).join('');
  const site = /^https?:/i.test(o.website || '') ? link(o.website, lmsOf(o.website) ? `${lmsOf(o.website)}: ${c.code}` : o.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) : o.website ? run(o.website) : '';
  if (manyWho(o)) {   // (a table of the people, and one of the meetings: the importer reads both back)
    const mails = (t) => (emailsIn(t).length ? emailsIn(t).map((a) => link('mailto:' + a, a)) : [t && run(t)]);
    const grid = (W, head, rows, title) => { if (rows.length) doc.add(table(W, [row(head.map((t, i) => ({ w: W[i], body: th(t) })), { head: true }), ...rows.map((r) => row(r.map((body, i) => ({ w: W[i], body }))))], { title }), 'table'); };
    grid([3200, 1900, 2300, 2248], ['Name', 'Role', 'Email', 'Office and hours'], peopleOf(o).map((p) => [tt(run(p.name || '')), tt(run(roleOf(p))), l(...mails(p.email)) || tt(''), tt(run(p.office || ''))]), 'People');
    grid([2300, 4300, 3048], ['Meeting', 'Time', 'Room'], meetsOf(o).map((y) => [tt(run(kindOf(y))), tt(run(y.time || '')), tt(run(y.room || ''))]), 'Meetings');
    if (site) doc.add(para(run('Course website: ', { b: true }) + site));
    return;
  }
  const cols = [['Instructor', l(ins.name && run(ins.name), ...(emailsIn(ins.email).length ? emailsIn(ins.email).map((a) => link('mailto:' + a, a)) : [ins.email && run(ins.email)]), ins.office && run(ins.office), ins.phone && run(ins.phone))],
    ['Meetings', l(m.time && run(m.time), m.room && run(m.room))], ['Course website', l(site)]].filter(([, v]) => v);
  if (!cols.length) return;
  const w = Math.floor(WIDE / cols.length);
  doc.add(table(cols.map(() => w), [row(cols.map(([k]) => ({ w, body: th(k) })), { head: false }), row(cols.map(([, body]) => ({ w, body })))], { title: 'Instructor, meetings and course website' }), 'table');
}

function assignments(doc, a, wide = WIDE) {
  if (a.note) doc.add(para(runs(doc, a.note, { i: true }), { keep: true }));
  const W = wide === WIDE ? [WIDE - 4000, 2800, 1200] : [wide - 2400, 1500, 900], rows = [row([{ w: W[0], body: th('Assignment') }, { w: W[1], body: th('Due') }, { w: W[2], body: th(inPoints(a) ? 'Points' : 'Weight', 'right') }], { head: true })];
  for (const g of a.groups) {
    if (g.name) rows.push(row([{ w: W[0] + W[1], span: 2, shade: doc.soft, body: tt(run(g.name, { b: true }), { keep: true }) }, { w: W[2], shade: doc.soft, body: tt(run(groupText(a, g), { b: true }), { align: 'right' }) }]));
    for (const it of g.items) {
      if (!it.name && !it.due && it.weight === '') continue;
      rows.push(row([{ w: W[0], body: tt(runs(doc, it.name + (it.star ? '\\*' : '')), { lead: it.follow ? 480 : it.sub ? 240 : 0 }) }, { w: W[1], body: tt(run(dueLabel(it))) }, { w: W[2], body: tt(run(weightText(a, it.weight)), { align: 'right' }) }]));
    }
  }
  if (inPoints(a) && totalOf(a)) rows.push(row([{ w: W[0], body: tt(run('Total', { b: true })) }, { w: W[1], body: tt('') }, { w: W[2], body: tt(run(unitText(a, totalOf(a)), { b: true }), { align: 'right' }) }]));
  if (rows.length > 1) doc.add(table(W, rows, { title: a.title }), 'table');
}

// A policy: its name in bold, then its text; its bullets as a list.
function policy(doc, p) {
  const lines = String(p.text || '').split('\n'), name = String(p.title || '').replace(/ policy$/i, '');
  let lead = name ? run(name + '. ', { b: true }) : '', buf = [];
  const flush = () => { const t = buf.join('\n').trim(); buf = []; if (t || lead) { doc.add(para(lead + runs(doc, t))); lead = ''; } };
  for (const l of lines) {
    if (/^\s*[-•] /.test(l)) { flush(); doc.add(listItem(doc, { text: l.replace(/^\s*[-•] /, '') })); } else if (!l.trim()) { if (buf.length) flush(); } else buf.push(l);
  }
  flush(); doc.lists.length = 0;
}

function schedule(doc, S, s) {
  // (the columns that hold little have their width; the rest is shared, the topic's part smaller)
  const opt = S.options.schedule, cols = colsOf(S, s), FIX = { num: s.noDates ? 1260 : 720, date: s.wday ? 1700 : 1500, due: 1420 }, n = cols.filter((c) => !FIX[c.id]).length - 1;
  const left = WIDE - cols.reduce((a, c) => a + (FIX[c.id] || 0), 0), top = n ? Math.round(left * (n > 1 ? 0.36 : 0.45)) : left, each = n ? Math.floor((left - top) / n) : 0;
  const W = cols.map((c) => FIX[c.id] || (c.id === 'topic' ? top : each)); W[cols.findIndex((c) => c.id === 'topic')] += left - top - each * n;
  const sum = WIDE, G = 'F2F2F0';
  if (s.lede) doc.add(para(run(s.lede, { i: true }), { keep: true }));
  const rows = [row(cols.map((c, i) => ({ w: W[i], body: th(c.name || wordOf(s)) })), { head: true })];
  const nums = numsOf(S, s), under = duesUnder(S, s);
  s.terms.forEach((term, ti) => {
    if (term.name) rows.push(row([{ w: sum, span: W.length, shade: doc.soft, body: tt(run(term.name, { b: true }), { keep: true }) }]));
    term.weeks.forEach((w, wi) => {
      const due = under[ti][wi].map((d) => tt(runs(doc, d.name.replace(/\s*\(.*\)$/, ''))) + (dueWhen(d) ? tt(run(dueWhen(d), { i: true })) : '')).join('');
      if (w.kind === 'off') {
        let i = 0;
        rows.push(row(offCells(cols).map((c) => {
          const k = c.span || 1, w0 = W.slice(i, i += k).reduce((a, b) => a + b, 0);
          return { w: w0, ...(k > 1 ? { span: k } : {}), shade: G, ...(c.span ? { body: c.topic ? tt(runs(doc, w.topic, { i: true })) : '' } : c.id === 'date' ? { body: tt(run(w.date ? (s.wday ? weekday(w.date) + ' ' : '') + monthDay(w.date) : '')) } : c.id === 'due' ? { body: due } : {}) };
        }))); return;
      }
      const { num, same } = nums[ti][wi], lab = kindLabel(w);
      const topic = (w.kind === 'talk' ? tt(run('Talk: ', { b: true }) + run(`${w.speaker || ''}${w.aff ? ` (${w.aff})` : ''}`)) + (w.talk ? tt(run(w.talk, { i: true })) : '')
        : tt(w.kind === 'prep' ? run(`Preparation for ${w.speaker || ''}`, { b: true }) : lab ? run(lab + (w.topic ? ': ' : ''), { b: true }) + runs(doc, w.topic) : runs(doc, w.topic, { b: true }))) + (w.note ? tt(runs(doc, w.note)) : '');
      const read = (w.readings || []).filter((r) => !r.hidden).map((r) => para((r.rec ? run('Rec. ', { i: true }) : '') + runs(doc, readingText(r, opt.print)), { style: 'Reading' })).join('') || (w.tba ? tt(run('Reading TBA', { i: true })) : '');
      const cell = { num: () => tt(run(same ? '' : numText(s, num))), date: () => tt(w.date ? run(rowDate(s, w)) : run('[date]', { blank: true })), topic: () => topic, reads: () => read, due: () => due };
      rows.push(row(cols.map((c, i) => ({ w: W[i], body: cell[c.id] ? cell[c.id]() : cellOf(w, c.id).split('\n').map((l) => tt(runs(doc, l))).join('') }))));
    });
  });
  doc.add(table(W, rows, { title: s.title }), 'table');
}

function scale(doc, s) {
  if (s.text) doc.add(para(runs(doc, s.text)));
  const r = s.rows || []; if (!r.length) return;
  const W = [2400, 2400, 4848], has = r.some((c) => c[2]);
  const pick = has ? [0, 1, 2] : [0, 1];
  doc.add(table(pick.map((i) => W[i]), [row(pick.map((i) => ({ w: W[i], body: th(['Grade', 'Percent', 'Meaning'][i]) })), { head: true }), ...r.map((c) => row(pick.map((i) => ({ w: W[i], body: tt(run(c[i] ?? '', { b: !i })) }))))], { title: s.title }), 'table');
}

// The long sections' blocks. Their headings go on from the one above, with no level skipped.
const RANK = { h2: 1, h3: 2, h3c: 2, h4: 3 };
function blocks(doc, s, top) {
  const l = numbered(s), ranks = [...new Set(l.filter((b) => RANK[b.t] && plain(b.text).trim()).map((b) => RANK[b.t]))].sort();
  doc.lists.length = 0;
  for (const b of l) {
    if (RANK[b.t]) { if (plain(b.text).trim()) heading(doc, runs(doc, b.text), top + 1 + ranks.indexOf(RANK[b.t]), { align: b.t === 'h3c' ? 'center' : b.align }); }
    else if (b.t === 'li') doc.add(listItem(doc, b));
    else if (b.t === 'table') { if (b.caption?.trim()) doc.add(para(runs(doc, b.caption), { style: 'Caption', keep: true })); doc.add(dataTable(doc, b, plain(b.caption || '')), 'table'); }
    else if (b.t === 'fig') figure(doc, b);
    else if (String(b.text || '').trim()) doc.add(para(runs(doc, b.text), { style: b.t === 'tip' ? 'Tip' : '', align: b.align }));
  }
}

// ---- the file ----------------------------------------------------------------------------------
class Doc {
  constructor(S, pictures) { const { color } = lookOf(S.options); this.c = COLORS[color].c.slice(1).toUpperCase(); this.soft = COLORS[color].soft.slice(1).toUpperCase(); this.pictures = pictures; this.body = []; this.rels = []; this.media = []; this.nums = []; this.lists = []; this.pics = 0; this.held = ''; this.links = new Map(); }
  // A wrapped picture waits for the next paragraph, which holds it.
  add(xml, kind = '') { if (this.held && !kind) { xml = xml.replace(/^<w:p>(<w:pPr>.*?<\/w:pPr>)?/, (m) => m + this.held); this.held = ''; } else if (this.held && kind !== 'head') this.drop(); this.body.push([xml, kind]); }
  drop() { if (this.held) { const h = this.held; this.held = ''; this.body.push([para(h), '']); } }
  rel(type, target, ext) { const id = 'rId' + (this.rels.length + 10); this.rels.push(`<Relationship Id="${id}" Type="${REL}${type}" Target="${x(target)}"${ext ? ' TargetMode="External"' : ''}/>`); return id; }
  link(u) { if (!this.links.has(u)) this.links.set(u, this.rel('hyperlink', u, true)); return this.links.get(u); }
  list(fmt, start) { this.nums.push({ fmt: fmt || '', start }); return this.nums.length; }
  image(id, m) {
    const old = this.media.find((f) => f.id === id); if (old) return old.rid;
    const p = this.pictures?.get(id), ext = p ? p.type : extOf(m.src); if (!/^(png|jpg|gif)$/.test(ext)) return '';
    const name = `image${this.media.length + 1}.${ext}`, rid = this.rel('image', 'media/' + name);
    this.media.push({ id, rid, name, data: p ? p.bytes : bytesOf(b64Of(m.src)) }); return rid;
  }
  // (Word joins two tables that touch, and needs a paragraph at the end.)
  xml() { this.drop(); return this.body.map(([s, k], i) => { const next = this.body[i + 1]?.[1]; return s + (k === 'table' && next !== 'head' || k === 'float' && next && next !== 'head' || k === 'float' && next == null ? para('', { style: 'TableGap' }) : ''); }).join(''); }
}

const pstyle = (id, name, { base = 'Normal', next = '', p = '', r = '', q = true } = {}) => `<w:style w:type="paragraph" w:styleId="${id}"${/^(Table|Reading|Tip|Picture)/.test(id) ? ' w:customStyle="1"' : ''}><w:name w:val="${name}"/><w:basedOn w:val="${base}"/>${next ? `<w:next w:val="${next}"/>` : ''}${q ? '<w:qFormat/>' : ''}${p ? `<w:pPr>${p}</w:pPr>` : ''}${r ? `<w:rPr>${r}</w:rPr>` : ''}</w:style>`;
function stylesXml(c, soft, two) {   // (two columns: smaller and closer, for as much on the first page as there can be)
  const h = (n, before, after, size, extra = '') => pstyle('Heading' + n, 'heading ' + n, { next: 'Normal', p: `<w:keepNext/><w:keepLines/>${extra}<w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${n - 1}"/>`, r: `<w:b/><w:color w:val="${n < 4 ? c : '333333'}"/><w:sz w:val="${size}"/>` });
  const line = (e, sz, col) => `<w:${e} w:val="single" w:sz="${sz}" w:space="0" w:color="${col}"/>`;
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="${two ? 20 : 22}"/><w:szCs w:val="${two ? 20 : 22}"/><w:lang w:val="en-CA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="${two ? 80 : 120}" w:line="${two ? 252 : 264}" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:uiPriority w:val="99"/><w:semiHidden/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="${c}"/><w:u w:val="single"/></w:rPr></w:style>
${pstyle('Title', 'Title', { next: 'Subtitle', p: '<w:keepNext/><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/>', r: `<w:b/><w:color w:val="${c}"/><w:sz w:val="40"/>` })}
${pstyle('Subtitle', 'Subtitle', { next: 'Normal', p: '<w:spacing w:after="160"/>', r: '<w:color w:val="555555"/><w:sz w:val="24"/>' })}
${h(1, two ? 200 : 320, two ? 60 : 100, two ? 25 : 30, `<w:pBdr>${line('bottom', 6, c).replace('w:space="0"', 'w:space="2"')}</w:pBdr>`)}${h(2, 260, 80, 26)}${h(3, 200, 60, 23)}${h(4, 160, 40, 22)}${h(5, 140, 40, 22)}
${pstyle('ListParagraph', 'List Paragraph', { p: `<w:spacing w:after="${two ? 30 : 60}"/>` })}
${pstyle('Caption', 'caption', { p: '<w:spacing w:before="120" w:after="100" w:line="240" w:lineRule="auto"/>', r: '<w:color w:val="444444"/><w:sz w:val="20"/>' })}
${pstyle('Picture', 'Picture', { p: '<w:spacing w:before="80" w:after="80" w:line="240" w:lineRule="auto"/>' })}
${pstyle('Tip', 'Tip', { p: `<w:pBdr>${line('left', 24, c).replace('w:space="0"', 'w:space="8"')}</w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="${soft}"/><w:spacing w:before="100" w:after="140"/><w:ind w:left="200"/>` })}
${pstyle('TableText', 'Table Text', { p: '<w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>', r: `<w:sz w:val="${two ? 19 : 20}"/>` })}
${pstyle('TableHeading', 'Table Heading', { base: 'TableText', p: '<w:keepNext/>', r: `<w:b/><w:color w:val="${c}"/>` })}
${pstyle('Reading', 'Reading', { base: 'TableText', p: '<w:ind w:left="180" w:hanging="180"/>' })}
${pstyle('TableGap', 'Table Gap', { p: '<w:spacing w:after="0" w:line="160" w:lineRule="exact"/>', r: '<w:sz w:val="12"/>', q: false })}
${two ? pstyle('TableColumn', 'Column Break', { p: '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>', r: '<w:sz w:val="2"/>', q: false }) : ''}
${pstyle('Footer', 'footer', { p: `<w:tabs><w:tab w:val="right" w:pos="${WIDE}"/></w:tabs><w:spacing w:after="0" w:line="240" w:lineRule="auto"/>`, r: '<w:color w:val="555555"/><w:sz w:val="17"/>', q: false })}
<w:style w:type="table" w:customStyle="1" w:styleId="SyllabusTable"><w:name w:val="Syllabus Table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>${line('top', 8, c)}${line('bottom', 8, c)}${line('insideH', 4, 'C9C9C5')}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblStylePr w:type="firstRow"><w:tcPr><w:tcBorders>${line('bottom', 8, c)}</w:tcBorders></w:tcPr></w:tblStylePr></w:style>
<w:style w:type="table" w:customStyle="1" w:styleId="PlainTable"><w:name w:val="Picture Table"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;
}
function footerXml(S) {
  const d = S.dated, field = (f) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${f} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const left = `${[S.course.code, S.offering.term].filter(Boolean).join(' · ')}${d ? ` · syllabus of ${fullDate(S.dated)}` : ''} (subject to change)`.trim();
  return `${HEAD}<w:ftr ${NS}>${para(`${run(left)}<w:r><w:tab/></w:r>${field('PAGE')}${run(' of ')}${field('NUMPAGES')}`, { style: 'Footer' })}</w:ftr>`;
}

export function wordFile(S, { now = new Date(), pictures = null } = {}) {
  A4 = S.options.paper === 'a4'; WIDE = A4 ? 9314 : 9648; HALF = (WIDE - GAP) / 2;
  const doc = new Doc(S, pictures), all = printed(S).sections.filter((s) => !s.hidden), two = lookOf(S.options).layout !== 'classic'; let under = false, last = '', end = 'nextPage', page = '';
  // The two columns, as on the page (render.js): what's before the schedule, its assignments left and policies right.
  const at = all.findIndex((s) => s.kind === 'schedule'), front = !two ? [] : at >= 0 ? all.slice(0, at) : all.filter((s) => !['scale', 'details', 'assignment'].includes(s.kind));
  const left = front.filter((s) => s.kind === 'assignments'), right = front.filter((s) => s.kind === 'policies'), pair = left.length && right.length ? [...left, ...right] : [];
  const part = (cols, type) => doc.add(para('', { style: 'TableGap', sect: sectPr(cols, type) }), 'head');
  for (const s of all) {
    if (pair.includes(s)) {
      if (s !== all.find((y) => pair.includes(y))) continue;   // (all of them at the first one's place)
      part(1, 'nextPage');
      for (const y of pair) { if (y === right[0]) doc.add(colBreak(), 'head'); heading(doc, run(y.title || 'Section'), 1); last = y.title; if (y.kind === 'policies') for (const p of y.items) policy(doc, p); else assignments(doc, y, HALF); }
      part(2, 'continuous'); end = 'continuous'; continue;
    }
    // (a new page for the schedule, and for the scale and assignments after it)
    const kind = !two || front.includes(s) ? '' : s.kind === 'schedule' ? 'schedule' : ['scale', 'details', 'assignment'].includes(s.kind) ? 'details' : page; let fresh = !!kind && kind !== page; page = kind || page;
    if (s.kind === 'header') { header(doc, S); continue; }
    if (s.kind === 'assignment') {
      const top = S.options.assignHeading ? 2 : 1;
      if (!under && top === 2 && last !== S.options.assignHeading) { heading(doc, run(S.options.assignHeading), 1, { page: fresh }); fresh = false; }
      under = true; heading(doc, runs(doc, s.title || 'Assignment'), top, { page: fresh }); blocks(doc, s, top); continue;
    }
    heading(doc, run(s.title || 'Section'), 1, { page: fresh }); last = s.title;
    if (s.kind === 'text') for (const p of String(s.text || '').split(/\n\s*\n/)) { if (p.trim()) doc.add(para(runs(doc, p.trim()))); }
    else if (s.kind === 'list') s.items.filter((i) => plain(i).trim()).forEach((text, i) => doc.add(listItem(doc, { text, label: `${i + 1}.` })));
    else if (s.kind === 'policies') for (const p of s.items) policy(doc, p);
    else if (s.kind === 'assignments') assignments(doc, s);
    else if (s.kind === 'schedule') schedule(doc, S, s);
    else if (s.kind === 'scale') scale(doc, s);
    else blocks(doc, s, 1);
  }
  const body = doc.xml(), when = now.toISOString().replace(/\.\d+Z$/, 'Z'), R = 'http://schemas.openxmlformats.org/package/2006/', T = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const name = [S.course.code, S.course.title].filter(Boolean).join(': ') || 'Syllabus';
  return zip([
    { name: '[Content_Types].xml', data: `${HEAD}<Types xmlns="${R}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/><Override PartName="/word/document.xml" ContentType="${T}document.main+xml"/>${['styles', 'numbering', 'settings', 'footer1'].map((p) => `<Override PartName="/word/${p}.xml" ContentType="${T}${p.replace(/\d/, '')}+xml"/>`).join('')}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>` },
    { name: '_rels/.rels', data: `${HEAD}<Relationships xmlns="${R}relationships"><Relationship Id="rId1" Type="${REL}officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="${R}relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>` },
    { name: 'docProps/core.xml', data: `${HEAD}<cp:coreProperties xmlns:cp="${R}metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(name)}</dc:title><dc:creator>${x(teachers(S.offering))}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified></cp:coreProperties>` },
    { name: 'word/document.xml', data: `${HEAD}<w:document ${NS}><w:body>${body}${sectPr(1, end)}</w:body></w:document>` },
    { name: 'word/_rels/document.xml.rels', data: `${HEAD}<Relationships xmlns="${R}relationships">${['styles', 'numbering', 'settings'].map((p, i) => `<Relationship Id="rId${i + 1}" Type="${REL}${p}" Target="${p}.xml"/>`).join('')}<Relationship Id="rId4" Type="${REL}footer" Target="footer1.xml"/>${doc.rels.join('')}</Relationships>` },
    { name: 'word/styles.xml', data: stylesXml(doc.c, doc.soft, two) },
    { name: 'word/numbering.xml', data: numberingXml(doc.nums) },
    { name: 'word/settings.xml', data: `${HEAD}<w:settings ${NS}><w:zoom w:percent="100"/><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>` },
    { name: 'word/footer1.xml', data: footerXml(S) },
    ...doc.media.map((f) => ({ name: 'word/media/' + f.name, data: f.data })),
  ]);
}

// Word can't show WebP: those pictures drawn again as PNG.
export async function wordPictures(S) {
  const out = new Map();
  for (const id of imagesIn(S.sections.filter((s) => !s.hidden))) {
    const m = imageOf(id); if (!m || extOf(m.src) !== 'webp') continue;
    const img = new Image(); img.src = m.src; await img.decode();
    const c = document.createElement('canvas'); c.width = m.w; c.height = m.h; c.getContext('2d').drawImage(img, 0, 0, m.w, m.h);
    out.set(id, { type: 'png', bytes: bytesOf(b64Of(c.toDataURL('image/png'))) });
  }
  return out;
}
