// A rich text editor for the long sections (each assignment, "Text with headings"): headings,
// bold, italic, links, bullet and numbered lists (1. (1) (a) a. (i)), and tips, as in a word
// processor. Borrowed from Linden's notes editor (contenteditable and execCommand, Markdown marks
// typed at the start of a line, Tab to indent a list item).
//
// The section keeps its blocks ([{t, text (Markdown), level, label}], model.js), as the page and
// the exports read them: blocksToHtml() makes the editor's HTML from them, htmlToBlocks() reads
// them back after every change.
//   richEditor(el, x, { onChange, split })   x: the section; split(i): heading i made its own assignment

import { md, esc } from './model.js?v=2026-12-23.03';
import { tableHtml, normTable, newTable, owners, rectOf, insertRow, insertCol, deleteRow, deleteCol, mergeCells, splitCell, tableFromTsv } from './table.js?v=2026-12-23.03';
import { figureHtml, normFig, newFig, clampW, needsAlt, WRAPS, WRAPMAX } from './figure.js?v=2026-12-23.03';
import { imageOf, readImage } from './images.js?v=2026-12-23.03';

// ---- blocks → HTML -------------------------------------------------------------------------
const ROMAN = (n) => [['x', 10], ['ix', 9], ['v', 5], ['iv', 4], ['i', 1]].reduce((s, [r, v]) => { while (n >= v) { s += r; n -= v; } return s; }, '');
const fromRoman = (r) => { let n = 0, i = 0; const v = { i: 1, v: 5, x: 10 }; for (; i < r.length; i++) n += v[r[i]] < (v[r[i + 1]] || 0) ? -v[r[i]] : v[r[i]]; return n; };
// A list label as a numbering style and where it starts: "(3)" → { fmt: '(1)', n: 3 }.
export function fmtOf(label) {
  const l = String(label || '').trim(); let m;
  if (!l || /^[•▪◦·*-]$/.test(l)) return null;
  if ((m = /^\(([ivx]+)\)$/.exec(l))) return { fmt: '(i)', n: fromRoman(m[1]) };
  if ((m = /^(ii+|iv|vi*|ix|x)[.)]$/.exec(l))) return { fmt: 'i.', n: fromRoman(m[1]) };   // ("i." alone: the letter i)
  if ((m = /^\((\d+)\)$/.exec(l))) return { fmt: '(1)', n: +m[1] };
  if ((m = /^(\d+)\.$/.exec(l))) return { fmt: '1.', n: +m[1] };
  if ((m = /^(\d+)\)$/.exec(l))) return { fmt: '1)', n: +m[1] };
  if ((m = /^\(([a-z])\)$/.exec(l))) return { fmt: '(a)', n: m[1].charCodeAt(0) - 96 };
  if ((m = /^([a-z])[.)]$/.exec(l))) return { fmt: 'a.', n: m[1].charCodeAt(0) - 96 };
  if ((m = /^\(([A-Z])\)$/.exec(l))) return { fmt: '(A)', n: m[1].charCodeAt(0) - 64 };
  if ((m = /^([A-Z])\.$/.exec(l))) return { fmt: 'A.', n: m[1].charCodeAt(0) - 64 };
  return { fmt: '1.', n: 1 };
}
export function labelOf(fmt, n) {
  const a = String.fromCharCode(96 + Math.min(n, 26)), A = a.toUpperCase();
  return { '(1)': `(${n})`, '1.': `${n}.`, '1)': `${n})`, '(a)': `(${a})`, 'a.': `${a}.`, '(A)': `(${A})`, 'A.': `${A}.`, '(i)': `(${ROMAN(n)})`, 'i.': `${ROMAN(n)}.` }[fmt] || `${n}.`;
}
export const FORMATS = ['1.', '(1)', '1)', 'a.', '(a)', 'A.', '(A)', 'i.', '(i)'];

// Alignment: a block's align is center, right or justify (flush left: none).
export const ALIGNS = ['left', 'center', 'right', 'justify'];
const st = (b) => (b.align && b.align !== 'left' ? ` style="text-align: ${b.align}"` : '');
function alignOf(n) {
  const a = String(n.style?.textAlign || n.getAttribute?.('align') || '').toLowerCase();
  return a === 'center' || a === 'centre' ? 'center' : a === 'right' || a === 'end' ? 'right' : a === 'justify' ? 'justify' : '';
}
const withAlign = (b, n) => { const a = alignOf(n); if (a) b.align = a; return b; };

// o.edit: for the editor (cells marked with their places, a paragraph after a table or a figure
// to type in). o.src(id): where a figure's image is (figure.js).
export function blocksToHtml(blocks, o = {}) {
  blocks = tidyItems(blocks);
  let out = '', i = 0;
  while (i < blocks.length) {
    const b = blocks[i];
    if (b.t === 'li') { const [h, next] = list(blocks, i, 0); out += h; i = next; continue; }
    if (b.t === 'table') { out += o.edit ? tableHtml(b, { edit: true }) : `<div class="tbw">${tableHtml(b, { cls: 'tb' })}</div>`; if (o.edit && blocks[i + 1]?.t === 'table') out += '<p><br></p>'; i++; continue; }
    if (b.t === 'fig') { out += figureHtml(b, o); i++; continue; }
    const t = md(b.text || '') || '<br>', a = st(b);
    out += b.t === 'h2' ? `<h2${a}>${t}</h2>` : b.t === 'h3' ? `<h3${a}>${t}</h3>` : b.t === 'h3c' ? `<h3 class="c"${a}>${t}</h3>` : b.t === 'h4' ? `<h4${a}>${t}</h4>` : b.t === 'tip' ? `<blockquote${a}>${t}</blockquote>` : `<p${a}>${t}</p>`;
    i++;
  }
  if (o.edit && /^(table|fig)$/.test(blocks.at(-1)?.t)) out += '<p><br></p>';
  return out || '<p><br></p>';
}
// List items as the editor shows them: a level at most one deeper than the item before (an
// import can leave items at level 6 under level 0, which drew empty bullets above them), and
// a label typed at the start of an unlabelled item's text ("(a) All of these…") taken as its label.
export function tidyItems(blocks) {
  let prev = -1, seen = [];   // (seen: this list's items so far, for "(b) comes after (a)")
  return blocks.map((b) => {
    if (b.t !== 'li') { prev = -1; seen = []; return b; }
    const c = { ...b };
    const m = !c.label && /^(\(?(?:\d{1,3}|[a-zA-Z]|[ivxIVX]{1,4})[.)])\s+(?=\S)/.exec(c.text || '');
    if (m && fmtOf(m[1])) { c.label = m[1]; c.text = c.text.slice(m[0].length); }
    const f = fmtOf(c.label), before = f && f.n > 1 && [...seen].reverse().find((o) => o.f?.fmt === f.fmt && o.f.n === f.n - 1);
    c.level = before ? before.level : Math.min(b.level || 0, 3, prev + 1);   // (the next in a numbering: beside the one before)
    seen.push({ f, level: c.level }); prev = c.level;
    return c;
  });
}
// A list at `level` from blocks[i], with any deeper items nested in the item before them.
function list(blocks, i, level) {
  const first = fmtOf(blocks[i].label), tag = first ? 'ol' : 'ul';
  let h = first ? `<ol data-fmt="${first.fmt}"${first.n > 1 ? ` start="${first.n}" style="counter-reset: n ${first.n - 1}"` : ''}>` : '<ul>';
  let open = false;
  while (i < blocks.length && blocks[i].t === 'li') {
    const b = blocks[i], lv = Math.min(b.level || 0, 3);
    if (lv < level) break;
    if (lv > level) {
      if (!open) { h += '<li><br>'; open = true; }
      const [inner, next] = list(blocks, i, level + 1); h += inner; i = next; continue;
    }
    if (!!fmtOf(b.label) !== (tag === 'ol') || (first && fmtOf(b.label)?.fmt !== first.fmt && open)) break;   // a different kind: a new list
    if (open) h += '</li>';
    h += `<li${st(b)}>${md(b.text || '') || '<br>'}`; open = true; i++;
  }
  if (open) h += '</li>';
  return [h + `</${tag}>`, i];
}

// ---- HTML → blocks -------------------------------------------------------------------------
const escMd = (s) => s.replace(/\\/g, '\\\\').replace(/\*/g, '\\*');   // (as md() reads them back)
function inline(n, br = ' ') {
  let s = '';
  for (const c of n.childNodes) {
    if (c.nodeType === 3) { s += escMd(c.data.replace(/ /g, ' ')); continue; }
    if (c.nodeType !== 1 || /^(UL|OL|SCRIPT|STYLE)$/.test(c.nodeName)) continue;
    if (c.nodeName === 'BR') { s += br; continue; }
    const st = c.style || {}, inner = inline(c, br);
    const bold = /^(B|STRONG)$/.test(c.nodeName) || /^(bold|[6-9]00)$/.test(st.fontWeight || '');
    const ital = /^(I|EM)$/.test(c.nodeName) || st.fontStyle === 'italic';
    let t = inner;
    if (c.nodeName === 'A' && c.getAttribute('href') && inner.trim()) t = `[${inner}](${c.getAttribute('href')})`;
    if (ital && t.trim()) t = wrap(t, '*');
    if (bold && t.trim()) t = wrap(t, '**');
    s += t;
  }
  return s;
}
// "**" around the words, the spaces at either end left outside.
const wrap = (t, m) => { const a = /^\s*/.exec(t)[0], z = /\s*$/.exec(t)[0]; return a + m + t.trim() + m + z; };
const tidy = (s) => s.replace(/\s+/g, ' ').replace(/\*\*\*\*/g, '').trim();   // (two bold runs side by side: one)

// A table element (the editor's, or pasted from Word, Google Docs, Moodle or a web page) as a
// block: merged cells from colspan and rowspan, header rows from <thead> or rows all of <th>.
const BLOCKY = /^(P|DIV|H[1-6]|LI|UL|OL|BLOCKQUOTE)$/;
function cellText(n) {
  if (![...n.children].some((c) => BLOCKY.test(c.nodeName))) return inline(n, '\n');
  const parts = []; let run = document.createElement('span');
  const flush = () => { const t = inline(run, '\n'); if (t.trim()) parts.push(t); run = document.createElement('span'); };
  for (const c of [...n.childNodes]) { if (c.nodeType === 1 && BLOCKY.test(c.nodeName)) { flush(); const t = cellText(c); if (t.trim()) parts.push(t); } else run.append(c.cloneNode(true)); }
  flush();
  return parts.join('\n');
}
const tidyCell = (s) => s.replace(/[ \t\r]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{2,}/g, '\n').replace(/\*\*\*\*/g, '').trim();
export function tableFrom(el) {
  const rows = [...el.rows], grid = [], taken = [];
  rows.forEach((tr, r) => {
    grid[r] ??= []; taken[r] ??= [];
    let c = 0;
    for (const td of tr.cells) {
      while (taken[r][c]) c++;
      const cs = Math.max(1, Math.min(+td.getAttribute('colspan') || 1, 50)), rs = Math.max(1, Math.min(+td.getAttribute('rowspan') || 1, rows.length - r));
      const x = { text: tidyCell(cellText(td)) }; const a = alignOf(td); if (a) x.align = a;
      if (cs > 1) x.cs = cs; if (rs > 1) x.rs = rs;
      grid[r][c] = x;
      for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) { (taken[r + i] ??= [])[c + j] = true; if (i || j) (grid[r + i] ??= [])[c + j] = null; }
      c += cs;
    }
  });
  let head = el.tHead ? el.tHead.rows.length : 0;
  if (!head) while (head < Math.min(rows.length - 1, 3) && rows[head].cells.length && [...rows[head].cells].every((c) => c.nodeName === 'TH')) head++;
  const b = { t: 'table', head, cells: grid.map((r) => [...r]) };
  if (el.caption) b.caption = tidyCell(cellText(el.caption));
  return normTable(b);
}

// A figure in the editor (or copied from it) as a block: its settings from the element.
function figFrom(n) {
  const d = n.dataset, b = { img: d.img, width: +d.width, wrap: d.wrap, alt: d.alt || '' };
  if (d.deco) b.deco = true;
  const c = n.querySelector('figcaption'); if (c) b.caption = tidy(cellText(c).replace(/\n/g, ' '));
  return normFig(b);
}

export function htmlToBlocks(root) {
  const out = [];
  const walk = (parent) => {
    let run = [];
    const flush = () => { if (!run.length) return; const d = document.createElement('p'); run.forEach((n) => d.append(n.cloneNode(true))); const t = tidy(inline(d)); if (t) out.push({ t: 'p', text: t }); run = []; };
    for (const n of [...parent.childNodes]) {
      const t = n.nodeName;
      if (n.nodeType === 1 && !/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|TABLE|FIGURE|SECTION|ARTICLE)$/.test(t) && n.querySelector('table,figure,p,div,ul,ol,h1,h2,h3,h4,blockquote')) { flush(); walk(n); continue; }   // (Google Docs wraps all in a <b>)
      if (n.nodeType === 3 || (n.nodeType === 1 && !/^(P|DIV|H[1-6]|UL|OL|BLOCKQUOTE|TABLE|FIGURE|SECTION|ARTICLE)$/.test(t))) { run.push(n); continue; }
      if (n.nodeType !== 1) continue;
      flush();
      if (t === 'TABLE') { if (n.rows.length) out.push(tableFrom(n)); }
      else if (t === 'FIGURE') { if (n.dataset.img) { if (imageOf(n.dataset.img) || root.isConnected) out.push(figFrom(n)); } else walk(n); }
      else if (/^H[1-6]$/.test(t)) { const s = tidy(inline(n)); if (s || n === root.firstElementChild) out.push(withAlign({ t: t === 'H1' || t === 'H2' ? 'h2' : t === 'H3' ? (n.classList.contains('c') ? 'h3c' : 'h3') : 'h4', text: s }, n)); }
      else if (t === 'UL' || t === 'OL') items(n, 0);
      else if (t === 'BLOCKQUOTE') { if (n.querySelector('p,div,ul,ol')) { const from = out.length; walk(n); for (const b of out.slice(from)) if (b.t === 'p') b.t = 'tip'; } else out.push(withAlign({ t: 'tip', text: tidy(inline(n)) }, n)); }
      else if (n.querySelector(':scope > p, :scope > div, :scope > ul, :scope > ol, :scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > blockquote, :scope > table, :scope > figure') || (n.querySelector('table,figure') && !/^(P|H[1-6])$/.test(t))) walk(n);
      else { const s = tidy(inline(n)); if (s) out.push(withAlign({ t: 'p', text: s }, n)); else if (out.length && n.nextSibling) out.push({ t: 'p', text: '' }); }
    }
    flush();
  };
  const items = (lst, level) => {
    const fmt = lst.nodeName === 'OL' ? lst.dataset.fmt || typeFmt(lst) : null;
    let n = lst.nodeName === 'OL' ? +(lst.getAttribute('start') || 1) : 0;
    for (const li of [...lst.children]) {
      if (li.nodeName === 'UL' || li.nodeName === 'OL') { items(li, level + 1); continue; }   // (Chrome's indent: a list in the list)
      if (li.nodeName !== 'LI') continue;
      const s = tidy(inline(li));
      const nested = [...li.children].filter((c) => c.nodeName === 'UL' || c.nodeName === 'OL');
      if (s || !nested.length) { out.push(withAlign({ t: 'li', level: Math.min(level, 3), label: fmt ? labelOf(fmt, n) : '', text: s }, li)); if (fmt) n++; }
      for (const k of nested) items(k, level + 1);
    }
  };
  walk(root);
  while (out.length > 1 && out.at(-1).t === 'p' && !out.at(-1).text) out.pop();
  return out;
}
const typeFmt = (ol) => ({ a: 'a.', A: 'A.', i: 'i.', I: 'i.' }[ol.getAttribute('type')] || '1.');

// The editor's element for block i (in the order htmlToBlocks reads them): marked data-bi.
function mark(root) {
  let i = 0;
  const walk = (p) => { for (const n of p.children) {
    if (n.nodeName === 'FIGURE') { n.dataset.bi = i++; const c = n.querySelector('figcaption'); c?.classList.toggle('ph', !c.textContent.trim()); continue; }
    if (n.nodeName === 'TABLE') { n.dataset.bi = i++; if (n.caption) n.caption.classList.toggle('ph', !n.caption.textContent.trim()); continue; }
    if (/^(P|DIV|H[1-6]|BLOCKQUOTE)$/.test(n.nodeName) && !n.querySelector('p,div,ul,ol,blockquote')) { if (n.textContent.trim() || n.nodeName[0] === 'H') n.dataset.bi = i++; else delete n.dataset.bi; }
    else if (n.nodeName === 'UL' || n.nodeName === 'OL') items(n);
    else walk(n);
  } };
  const items = (l) => { for (const li of l.children) { if (li.nodeName === 'LI') { const own = [...li.childNodes].some((c) => c.nodeType === 3 ? c.data.trim() : !/^(UL|OL)$/.test(c.nodeName) && c.textContent.trim()); const kids = [...li.children].filter((c) => /^(UL|OL)$/.test(c.nodeName)); if (own || !kids.length) li.dataset.bi = i++; for (const k of kids) items(k); } else if (/^(UL|OL)$/.test(li.nodeName)) items(li); } };
  walk(root);
}

// ---- the editor ----------------------------------------------------------------------------
const STYLES = { p: 'Paragraph', h2: 'Heading', h3: 'Subheading', h3c: 'Centred heading', h4: 'Small heading', tip: 'Tip (boxed)' };
const TB = (k, l, title) => `<button type="button" data-tb="${k}" title="${title || l}">${l}</button>`;
const SVG = (d, w = 16) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">${d}</svg>`;
const IC = {
  bold: '<b style="font: 700 15px var(--serif)">B</b>', italic: '<i style="font: italic 600 15px var(--serif)">I</i>',
  link: SVG('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  ul: SVG('<circle cx="5" cy="7" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="17" r="1.2" fill="currentColor"/><path d="M9 7h11M9 12h11M9 17h11"/>'),
  ol: SVG('<path d="M4 5h1.5v4M4 9h3M4 14.5c0-1 2.5-1 2.5 0S4 16.5 4 18h3M10 7h10M10 12h10M10 17h10" stroke-width="1.6"/>'),
  out: SVG('<path d="M20 6H10M20 12h-8M20 18H10M7 9l-3 3 3 3"/>'), in: SVG('<path d="M20 6H10M20 12h-8M20 18H10M4 9l3 3-3 3"/>'),
  left: SVG('<path d="M4 6h16M4 10h10M4 14h16M4 18h10"/>'), center: SVG('<path d="M4 6h16M7 10h10M4 14h16M7 18h10"/>'),
  right: SVG('<path d="M4 6h16M10 10h10M4 14h16M10 18h10"/>'), justify: SVG('<path d="M4 6h16M4 10h16M4 14h16M4 18h16"/>'),
  clear: SVG('<path d="M6 6h12M12 6l-3 13M5 20l14-14" />'),
  image: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><circle cx="9" cy="9.5" r="1.6"/><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4"/>'),
  left_: SVG('<rect x="4" y="5" width="8" height="7" fill="currentColor"/><path d="M4 16h16M4 20h16"/>'), center_: SVG('<rect x="8" y="5" width="8" height="7" fill="currentColor"/><path d="M4 16h16M4 20h16"/>'), right_: SVG('<rect x="12" y="5" width="8" height="7" fill="currentColor"/><path d="M4 16h16M4 20h16"/>'),
  'wrap-left_': SVG('<rect x="4" y="5" width="7" height="8" fill="currentColor"/><path d="M14.5 6H20M14.5 11H20M4 17h16M4 21h11"/>'), 'wrap-right_': SVG('<rect x="13" y="5" width="7" height="8" fill="currentColor"/><path d="M4 6h5.5M4 11h5.5M4 17h16M4 21h11"/>'),
  table: SVG('<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9.5 9.5v10M15 9.5v10"/>', 16),
};
let SEQ = 0;
function exec(cmd, arg) {
  try { document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch { /* older */ }
  return document.execCommand(cmd, false, arg);
}

export function richEditor(wrap, x, { onChange, split, label = 'Text' }) {
  const id = 'rte' + ++SEQ;
  wrap.innerHTML = `<div class="rtbar" role="toolbar" aria-label="Formatting" aria-controls="${id}">
      <select data-rt="style" aria-label="Paragraph style" title="Paragraph style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}<option value="li" hidden>List item</option><option value="table" hidden>Table</option><option value="fig" hidden>Figure</option></select>
      <span class="rtsep"></span>
      <button type="button" data-rt="bold" aria-pressed="false" title="Bold (⌘B)" aria-label="Bold">${IC.bold}</button>
      <button type="button" data-rt="italic" aria-pressed="false" title="Italic (⌘I)" aria-label="Italic">${IC.italic}</button>
      <button type="button" data-rt="link" title="Link (⌘K)" aria-label="Link">${IC.link}</button>
      <span class="rtsep"></span>
      <button type="button" data-rt="ul" aria-pressed="false" title="Bulleted list (type “- ”)" aria-label="Bulleted list">${IC.ul}</button>
      <button type="button" data-rt="ol" aria-pressed="false" title="Numbered list (type “1. ” or “(a) ”)" aria-label="Numbered list">${IC.ol}</button>
      <select data-rt="fmt" aria-label="Numbering" title="Numbering" hidden>${FORMATS.map((f) => `<option value="${f}">${labelOf(f, 1)} ${labelOf(f, 2)}</option>`).join('')}</select>
      <button type="button" data-rt="outdent" title="Less indent (Shift-Tab)" aria-label="Less indent">${IC.out}</button>
      <button type="button" data-rt="indent" title="More indent (Tab)" aria-label="More indent">${IC.in}</button>
      <span class="rtsep"></span>
      <span class="rtgrp" role="group" aria-label="Alignment">${[['left', 'Flush left (⌘⇧L)'], ['center', 'Centred (⌘⇧E)'], ['right', 'Flush right (⌘⇧R)'], ['justify', 'Justified (⌘⇧J)']].map(([a, l]) => `<button type="button" data-rt="al-${a}" aria-pressed="false" title="${l}" aria-label="${l.replace(/ \(.*/, '')}">${IC[a]}</button>`).join('')}</span>
      <span class="rtsep"></span>
      <button type="button" data-rt="table" aria-haspopup="dialog" aria-expanded="false" title="Table" aria-label="Table">${IC.table}</button>
      <button type="button" data-rt="image" title="Image (or drop one in the text, or paste it)" aria-label="Image">${IC.image}</button>
      <button type="button" data-rt="clear" title="Plain text: no bold, italic or link" aria-label="Clear formatting">${IC.clear}</button>
      ${split ? '<button type="button" class="rtsplit" data-rt="split" hidden title="This heading and what’s under it, as an assignment of its own">New assignment from this heading</button>' : ''}
    </div>
    <div class="rtpick" role="dialog" aria-label="Insert a table" hidden>
      <div class="rtgrid" aria-hidden="true">${Array.from({ length: 80 }, (_, i) => `<span data-gr="${Math.floor(i / 8) + 1}" data-gc="${(i % 8) + 1}"></span>`).join('')}</div>
      <p class="rtpsz" aria-hidden="true">3 columns × 4 rows</p>
      <div class="rtpin"><label>Columns <input type="number" min="1" max="12" value="3" data-pk="c"></label><label>Rows <input type="number" min="1" max="60" value="4" data-pk="r"></label><button type="button" class="b sm pri" data-pk="go">Insert</button></div>
    </div>
    <div class="rttbar" role="toolbar" aria-label="Table" hidden>
      <span class="rttl">Insert</span>${TB('row-above', 'Row above')}${TB('row-below', 'Row below', 'Row below (Tab in the last cell adds one too)')}${TB('col-left', 'Column left')}${TB('col-right', 'Column right')}
      <span class="rtsep"></span><span class="rttl">Delete</span>${TB('del-row', 'Row', 'Delete this row')}${TB('del-col', 'Column', 'Delete this column')}${TB('del', 'Table', 'Delete the table')}
      <span class="rtsep"></span>${TB('merge', 'Merge cells', 'Merge the selected cells (drag across them, or Shift-click)')}${TB('split', 'Split cell', 'Split this merged cell')}
      <span class="rtsep"></span><label class="rttl">Header rows <select data-tb="head"><option value="0">None</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
      <button type="button" data-tb="cap" aria-pressed="false" title="A caption above the table">Caption</button>
      <button type="button" data-tb="num" aria-pressed="false" title="Number the captions in this section: Table 1, Figure 1">Number</button>
    </div>
    <div class="rttbar rtfbar" role="toolbar" aria-label="Figure" hidden>
      <span class="rtgrp" role="group" aria-label="Placement">${Object.entries(WRAPS).map(([k, l]) => `<button type="button" data-fb="wrap:${k}" aria-pressed="false" title="${l}" aria-label="${l}">${IC[k + '_']}</button>`).join('')}</span>
      <span class="rtsep"></span><label class="rttl">Width <input type="number" data-fb="width" min="10" max="100" step="5"> %</label>${[25, 33, 50, 75, 100].map((w) => `<button type="button" data-fb="w:${w}" title="${w}% of the text’s width">${w}</button>`).join('')}
      <span class="rtsep"></span><button type="button" data-fb="cap" aria-pressed="false" title="A caption under the image">Caption</button><button type="button" data-fb="num" aria-pressed="false" title="Number the captions in this section: Table 1, Figure 1">Number</button><button type="button" data-fb="up" title="Before the paragraph above" aria-label="Move up">↑</button><button type="button" data-fb="down" title="After the paragraph below" aria-label="Move down">↓</button><button type="button" data-fb="swap">Replace…</button><button type="button" data-fb="del" title="Delete the figure">Delete</button>
      <div class="rtalt"><label>Description <input type="text" data-fb="alt" placeholder="What the image shows, for people who can’t see it"></label><label class="rtdeco"><input type="checkbox" data-fb="deco"> Decorative</label></div>
    </div>
    <input type="file" class="rtfile" accept="image/*" hidden>
    <div class="rte" id="${id}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" spellcheck="true"></div>`;
  const bar = wrap.querySelector('.rtbar'), ed = wrap.querySelector('.rte'), tbar = wrap.querySelector('.rttbar'), pick = wrap.querySelector('.rtpick');
  const fbar = wrap.querySelector('.rtfbar'), fileIn = wrap.querySelector('.rtfile');
  ed.innerHTML = blocksToHtml(x.blocks, { edit: true });
  mark(ed);
  // Captions numbered or not, for the whole section (style.css counts them here; figure.js, elsewhere).
  const showNum = () => { ed.toggleAttribute('data-num', !!x.num); for (const b of wrap.querySelectorAll('[data-tb="num"], [data-fb="num"]')) b.setAttribute('aria-pressed', String(!!x.num)); };
  const flipNum = () => { if (x.num) delete x.num; else x.num = true; showNum(); return !!x.num; };
  showNum();
  // (the table's and the figure's bars stick just under the toolbar, one row or two)
  new ResizeObserver(() => wrap.style.setProperty('--rtb', bar.offsetHeight - 15 + 'px')).observe(bar);

  // ---- reading the editor back
  let t = null;
  // (Typing: one undo step for a run of it; anything else, a step of its own.)
  const read = (step) => { clearTimeout(t); t = null; if (!ed.isConnected) return; x.blocks = htmlToBlocks(ed); mark(ed); onChange(step === true ? { soft: true } : { soft: true, key: 'rich:' + id }); };
  const soon = () => { clearTimeout(t); t = setTimeout(read, 250); };
  ed.addEventListener('input', () => { tidyLists(ed); soon(); state(); });
  ed.addEventListener('blur', () => { if (t) read(); });

  // ---- where the caret is
  const blockAt = () => {
    const s = getSelection(); if (!s.rangeCount || !ed.contains(s.anchorNode)) return null;
    let n = s.anchorNode; if (n.nodeType === 3) n = n.parentNode;
    const b = n.closest?.('td,th,caption,figcaption,li,p,div,h1,h2,h3,h4,h5,h6,blockquote');
    return b && ed.contains(b) && b !== ed ? b : null;
  };
  const kindOf = (b) => !b ? 'p' : b.nodeName === 'FIGCAPTION' ? 'fig' : /^(TD|TH|CAPTION)$/.test(b.nodeName) ? 'table' : b.nodeName === 'LI' ? 'li' : b.closest('blockquote') && ed.contains(b.closest('blockquote')) ? 'tip'
    : b.nodeName === 'H3' ? (b.classList.contains('c') ? 'h3c' : 'h3') : /^H[12]$/.test(b.nodeName) ? 'h2' : /^H[4-6]$/.test(b.nodeName) ? 'h4' : 'p';
  let saved = null;
  const keep = () => { const s = getSelection(); if (s.rangeCount && ed.contains(s.anchorNode)) saved = s.getRangeAt(0).cloneRange(); };
  const back = () => { ed.focus({ preventScroll: true }); if (saved) { const s = getSelection(); s.removeAllRanges(); s.addRange(saved); } };
  function state() {
    const b = blockAt(), inF = b?.nodeName === 'FIGCAPTION';
    if (b) { if (inF) pickFig(b.closest('figure')); else pickFig(null); }
    if (!b && document.activeElement !== ed) return;
    const k = kindOf(b), ol = b?.closest('ol'), inList = b?.nodeName === 'LI';
    const sel = bar.querySelector('[data-rt="style"]'); sel.value = k;
    const q = (c) => { try { return document.queryCommandState(c); } catch { return false; } };
    bar.querySelector('[data-rt="bold"]').setAttribute('aria-pressed', String(q('bold')));
    bar.querySelector('[data-rt="italic"]').setAttribute('aria-pressed', String(q('italic')));
    bar.querySelector('[data-rt="ul"]').setAttribute('aria-pressed', String(inList && !ol));
    bar.querySelector('[data-rt="ol"]').setAttribute('aria-pressed', String(!!(inList && ol)));
    const f = bar.querySelector('[data-rt="fmt"]'); f.hidden = !(inList && ol); if (ol) f.value = ol.dataset.fmt || '1.';
    const sp = bar.querySelector('[data-rt="split"]'); if (sp) sp.hidden = !/^h/.test(k);
    const al = (b && alignOf(b)) || 'left';
    for (const a of ALIGNS) bar.querySelector(`[data-rt="al-${a}"]`).setAttribute('aria-pressed', String(a === al));
    // in a table: no paragraph styles or lists; the table's own bar
    const tEl = b?.closest('table'), inT = !!(tEl && ed.contains(tEl));
    sel.disabled = inT || inF;
    for (const k of ['ul', 'ol', 'indent', 'outdent']) bar.querySelector(`[data-rt="${k}"]`).disabled = inT || inF;
    for (const a of ALIGNS) bar.querySelector(`[data-rt="al-${a}"]`).disabled = inF;
    tbar.hidden = !inT;
    for (const c of ed.querySelectorAll('td.sel, th.sel')) if (!inT || !tEl.contains(c)) c.classList.remove('sel');
    if (!inT) return;
    const tb = tableFrom(tEl), td = cellAt(), rc = selRect(tEl, tb), x = td && tb.cells[+td.dataset.r]?.[+td.dataset.c];
    const many = rc && (rc[0] !== rc[2] || rc[1] !== rc[3]);
    for (const c of tEl.querySelectorAll('td,th')) { const r = +c.dataset.r, k = +c.dataset.c; c.classList.toggle('sel', !!(many && r >= rc[0] && r <= rc[2] && k >= rc[1] && k <= rc[3])); }
    const q2 = (k) => tbar.querySelector(`[data-tb="${k}"]`);
    q2('merge').disabled = !many;
    q2('split').disabled = !(x && (x.cs > 1 || x.rs > 1));
    q2('del-row').disabled = tb.cells.length < 2 || !td;
    q2('del-col').disabled = tb.cells[0].length < 2 || !td;
    for (const k of ['row-above', 'row-below', 'col-left', 'col-right']) q2(k).disabled = !td;
    const hs = q2('head'); hs.value = String(tb.head); for (const o of hs.options) o.disabled = +o.value > tb.cells.length - 1 && +o.value > 0;
    q2('cap').setAttribute('aria-pressed', String(tb.caption != null));
  }
  // ---- tables
  const cellAt = () => { const b = blockAt(); return b && /^(TD|TH)$/.test(b.nodeName) ? b : null; };
  const tableAt = () => { const b = blockAt(), t = b?.closest('table'); return t && ed.contains(t) ? t : null; };
  // The cells the selection covers, as a rectangle [r0, c0, r1, c1] (merged cells taken in whole).
  function selRect(tEl, tb) {
    const s = getSelection(); if (!s.rangeCount) return null;
    const rg = s.getRangeAt(0), cell = (n) => { const e = n?.nodeType === 3 ? n.parentNode : n; const c = e?.closest?.('td,th'); return c && tEl.contains(c) && c.dataset.r != null ? c : null; };
    // (from the cell it starts in to the one it ends in; failing those, every cell it touches)
    const ends = [cell(rg.startContainer), cell(rg.endContainer)].filter(Boolean);
    const ps = (ends.length === 2 ? ends : [...tEl.querySelectorAll('td,th')].filter((c) => rg.intersectsNode(c) && c.dataset.r != null)).map((c) => [+c.dataset.r, +c.dataset.c]);
    if (!ps.length) return null;
    return rectOf(tb, Math.min(...ps.map((p) => p[0])), Math.min(...ps.map((p) => p[1])), Math.max(...ps.map((p) => p[0])), Math.max(...ps.map((p) => p[1])));
  }
  const place = (n, atEnd) => { const r = document.createRange(); r.selectNodeContents(n); r.collapse(!atEnd); const s = getSelection(); s.removeAllRanges(); s.addRange(r); };
  // The cell at r, c (or the merged cell covering it).
  function cellEl(tEl, r, c) {
    const own = owners(tableFrom(tEl).cells)[r]?.[c];
    return own ? tEl.querySelector(`[data-r="${own[0]}"][data-c="${own[1]}"]`) : null;
  }
  // The table drawn again from its data, the caret in cell r, c ('cap': the caption).
  function redraw(tEl, b, at) {
    const h = document.createElement('div'); h.innerHTML = tableHtml(b, { edit: true });
    const nt = h.firstElementChild; tEl.replaceWith(nt);
    if (!nt.nextElementSibling) { const p = document.createElement('p'); p.innerHTML = '<br>'; nt.after(p); }
    ed.focus({ preventScroll: true });
    const target = at === 'cap' ? nt.caption : at ? cellEl(nt, at[0], at[1]) : null;
    if (target) place(target);
    read(true); state();
    return nt;
  }
  function insertTable(rows, cols) {
    back();
    let top = blockAt();
    while (top && top.parentElement !== ed) top = top.parentElement;
    const h = document.createElement('div'); h.innerHTML = tableHtml(newTable(rows, cols, rows > 1 ? 1 : 0), { edit: true });
    const tEl = h.firstElementChild;
    if (top && top.nodeName === 'P' && !top.textContent.trim()) top.replaceWith(tEl); else if (top) top.after(tEl); else ed.append(tEl);
    redraw(tEl, tableFrom(tEl), [0, 0]);
  }
  function tableAct(a) {
    const tEl = tableAt(); if (!tEl) return;
    if (a === 'del') {
      const next = tEl.nextElementSibling || tEl.previousElementSibling;
      tEl.remove(); if (next) place(next, true); read(true); state(); return;
    }
    const b = tableFrom(tEl), td = cellAt();
    if (a === 'num') { if (flipNum() && b.caption == null) { b.caption = ''; redraw(tEl, b, 'cap'); } else read(true); return; }
    if (a === 'cap') { if (b.caption == null) b.caption = ''; else delete b.caption; redraw(tEl, b, b.caption != null ? 'cap' : [0, 0]); return; }
    if (a === 'head') { b.head = +tbar.querySelector('[data-tb="head"]').value; redraw(tEl, b, td ? [+td.dataset.r, +td.dataset.c] : [0, 0]); return; }
    if (!td) return;
    const r = +td.dataset.r, c = +td.dataset.c, x = b.cells[r][c] || {}, rs = x.rs || 1, cs = x.cs || 1;
    let nb = b, at = [r, c];
    if (a === 'row-above') nb = insertRow(b, r);
    else if (a === 'row-below') { nb = insertRow(b, r + rs); at = [r + rs, c]; }
    else if (a === 'col-left') nb = insertCol(b, c);
    else if (a === 'col-right') { nb = insertCol(b, c + cs); at = [r, c + cs]; }
    else if (a === 'del-row') { nb = deleteRow(b, r); at = [Math.min(r, nb.cells.length - 1), c]; }
    else if (a === 'del-col') { nb = deleteCol(b, c); at = [r, Math.min(c, nb.cells[0].length - 1)]; }
    else if (a === 'merge') { const rc = selRect(tEl, b); if (!rc) return; const m = mergeCells(b, ...rc); nb = m.b; at = m.at; }
    else if (a === 'split') nb = splitCell(b, r, c);
    redraw(tEl, nb, at);
  }
  // Tab: the next cell (from the last, a new row); Shift-Tab: the one before.
  function moveCell(back1) {
    const tEl = tableAt(), here = blockAt(); if (!tEl) return;
    const cells = [...tEl.querySelectorAll('td,th')], i = here.nodeName === 'CAPTION' ? -1 : cells.indexOf(here);
    const next = cells[i + (back1 ? -1 : 1)];
    if (next) { place(next, true); state(); return; }
    if (back1) { if (tEl.caption && here.nodeName !== 'CAPTION') place(tEl.caption, true); return; }
    read(); const b = tableFrom(tEl); redraw(tEl, insertRow(b, b.cells.length), [b.cells.length, 0]);
  }
  tbar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  tbar.addEventListener('pointerdown', () => keep(), true);
  tbar.addEventListener('click', (e) => { const b = e.target.closest('button[data-tb]'); if (!b || b.disabled) return; back(); if (t) read(); tableAct(b.dataset.tb); });
  tbar.addEventListener('change', (e) => { if (e.target.dataset.tb === 'head') { back(); if (t) read(); tableAct('head'); } });
  // ---- figures: one is chosen by a click on it (its bar shows, with handles at its corners)
  let fig = null;
  const HANDLES = ['nw', 'ne', 'sw', 'se'];
  function pickFig(f, focus) {
    if (f !== fig) {
      fig?.classList.remove('on'); fig?.querySelectorAll('.fgh').forEach((h) => h.remove());
      fig = f;
      if (f) { f.classList.add('on'); for (const h of HANDLES) { const s = document.createElement('span'); s.className = 'fgh fgh-' + h; s.dataset.h = h; (f.querySelector('.fgi') || f).append(s); } }
    }
    fbar.hidden = !f;
    if (!f) return;
    tbar.hidden = true;
    const b = figFrom(f), q = (k) => fbar.querySelector(`[data-fb="${k}"]`);
    const ss = bar.querySelector('[data-rt="style"]'); ss.value = 'fig'; ss.disabled = true;
    for (const k of ['ul', 'ol', 'indent', 'outdent', ...ALIGNS.map((a) => 'al-' + a)]) bar.querySelector(`[data-rt="${k}"]`).disabled = true;   // (state() turns them back on)
    for (const k of Object.keys(WRAPS)) q('wrap:' + k).setAttribute('aria-pressed', String(k === b.wrap));
    const wi = q('width'); if (document.activeElement !== wi) wi.value = b.width; wi.max = /^wrap-/.test(b.wrap) ? WRAPMAX : 100;
    for (const w of [25, 33, 50, 75, 100]) { q('w:' + w).setAttribute('aria-pressed', String(w === b.width)); q('w:' + w).disabled = w > wi.max; }
    q('cap').setAttribute('aria-pressed', String(b.caption != null));
    const al = q('alt'); if (document.activeElement !== al) al.value = b.alt || ''; al.disabled = !!b.deco; q('deco').checked = !!b.deco;
    q('up').disabled = !f.previousElementSibling; q('down').disabled = !f.nextElementSibling;
    if (focus) { getSelection().removeAllRanges(); f.focus({ preventScroll: true }); }
  }
  // The figure drawn again with some settings changed. (key: typing in the bar, one undo step.)
  function setFig(ch, key) {
    if (!fig) return;
    const h = document.createElement('div'), b = { ...figFrom(fig), ...ch };
    if (ch.caption === null) delete b.caption;
    h.innerHTML = figureHtml(b, { edit: true });
    const nf = h.firstElementChild, had = fig.contains(document.activeElement); fig.replaceWith(nf);
    pickFig(nf, had); read(!key);
    return nf;
  }
  const topOf = (n) => { while (n && n.parentElement !== ed) n = n.parentElement; return n; };
  const newP = () => { const p = document.createElement('p'); p.innerHTML = '<br>'; return p; };
  // Files as figures, one after another: at `at` (a block), or where the caret is. Or in place of one.
  async function addImages(files, { at, swap } = {}) {
    let where1 = at || (swap ? null : fig || topOf(blockAt()) || (saved && topOf(saved.startContainer.nodeType === 3 ? saved.startContainer.parentNode : saved.startContainer)));
    for (const f of files) {
      let r; try { r = await readImage(f); } catch (e) { onChange({ soft: true, quiet: true, toast: e.message, key: 'rich:' + id }); continue; }
      if (!ed.isConnected) return;
      if (swap) { if (swap.isConnected) { pickFig(swap); setFig({ img: r.id }); } return; }
      if (where1 && !ed.contains(where1)) where1 = null;
      const h = document.createElement('div'); h.innerHTML = figureHtml(newFig(r.id), { edit: true });
      const nf = h.firstElementChild;
      if (where1?.nodeName === 'P' && !where1.textContent.trim()) where1.replaceWith(nf); else if (where1) where1.after(nf); else ed.append(nf);
      if (!nf.nextElementSibling) nf.after(newP());
      where1 = nf; pickFig(nf); read(true);
      if (r.bytes > 500000) onChange({ soft: true, quiet: true, key: 'rich:' + id, toast: `That image is ${(r.bytes / 1e6).toFixed(1)} MB even after shrinking. A few this size are fine; many will make the course slow to save.` });
    }
    if (fig && needsAlt(figFrom(fig))) { fig.scrollIntoView({ block: 'nearest' }); fbar.querySelector('[data-fb="alt"]').focus({ preventScroll: true }); }
  }
  function delFig() {
    const f = fig, next = f.nextElementSibling || f.previousElementSibling; pickFig(null); f.remove();
    if (!ed.children.length) ed.append(newP());
    const n = next?.isConnected ? next : ed.firstElementChild;
    if (n.nodeName === 'FIGURE') { pickFig(n, true); read(true); return; }
    ed.focus({ preventScroll: true }); place(n.querySelector('td,th,li') || n); read(true); state();
  }
  // The caret out of a figure, into the block before or after it (a new paragraph if there's none).
  function leaveFig(after, fresh) {
    let n = after ? fig.nextElementSibling : fig.previousElementSibling;
    const f = fig;
    if (!n || fresh) { n = newP(); if (after) f.after(n); else f.before(n); }
    if (n.nodeName === 'FIGURE') { pickFig(n, true); return; }
    pickFig(null); ed.focus({ preventScroll: true }); place(n.querySelector('td,th,li') || n, !after); state();
  }
  fbar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  fbar.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-fb]'); if (!b || b.disabled || !fig) return;
    if (t) read();
    const [a, v] = b.dataset.fb.split(':');
    if (a === 'wrap') setFig({ wrap: v });
    else if (a === 'w') setFig({ width: +v });
    else if (a === 'num') { if (flipNum() && figFrom(fig).caption == null) setFig({ caption: '' }); else read(true); }
    else if (a === 'cap') { const on = figFrom(fig).caption == null, nf = setFig({ caption: on ? '' : null }); if (on) { const c = nf.querySelector('figcaption'); c.focus({ preventScroll: true }); place(c); state(); } }
    else if (a === 'swap') { fileIn.swap = fig; fileIn.multiple = false; fileIn.click(); }
    else if (a === 'del') delFig();
    else { const o = a === 'up' ? fig.previousElementSibling : fig.nextElementSibling; if (!o) return; if (a === 'up') o.before(fig); else { o.after(fig); if (!fig.nextElementSibling) fig.after(newP()); } pickFig(fig); fig.scrollIntoView({ block: 'nearest' }); read(true); }
  });
  fbar.addEventListener('input', (e) => {
    const k = e.target.dataset.fb; if (!fig) return;
    if (k === 'alt') setFig({ alt: e.target.value }, 'alt');
    if (k === 'deco') setFig({ deco: e.target.checked });
    if (k === 'width' && +e.target.value >= +e.target.min) setFig({ width: +e.target.value }, 'width');
  });
  fbar.addEventListener('focusout', (e) => { if (e.target.dataset.fb === 'width' && fig) e.target.value = figFrom(fig).width; });
  fbar.addEventListener('keydown', (e) => { if (e.key === 'Escape' && fig) { e.preventDefault(); pickFig(fig, true); } });
  fileIn.addEventListener('change', () => { const fs = [...fileIn.files], swap = fileIn.swap; fileIn.value = ''; fileIn.swap = null; if (fs.length) addImages(fs, { swap }); });
  // Dragging a corner: the width, in % of the text's.
  ed.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.fgh'); if (!h || !fig) return;
    e.preventDefault(); e.stopPropagation();
    const b = figFrom(fig), cs = getComputedStyle(ed), col = ed.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const x0 = e.clientX, w0 = fig.offsetWidth, sign = /e$/.test(h.dataset.h) ? 1 : -1, by = b.wrap === 'center' ? 2 : 1, f = fig;
    const tip = document.createElement('span'); tip.className = 'fgpc'; f.append(tip);
    let w = b.width, moved = false;
    const move = (ev) => { moved = true; w = clampW(((w0 + (ev.clientX - x0) * sign * by) / col) * 100, b.wrap); f.style.width = w + '%'; tip.textContent = w + '%'; };
    const up = () => { h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); tip.remove(); if (moved && f.isConnected) setFig({ width: w }); };
    try { h.setPointerCapture(e.pointerId); } catch { /* still follows on the handle */ }
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
  });
  ed.addEventListener('click', (e) => {
    const f = e.target.closest('figure'); if (!f || !ed.contains(f) || e.target.closest('figcaption')) return;
    e.preventDefault(); if (t) read(); pickFig(f, true);
    if (e.target === f && needsAlt(figFrom(f))) fbar.querySelector('[data-fb="alt"]').focus({ preventScroll: true });   // (its "needs a description" tag)
  });
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  let dropAt = null;
  const dropMark = (n) => { if (n === dropAt) return; dropAt?.classList.remove('fgdrop'); if (dropAt && !dropAt.className) dropAt.removeAttribute('class'); dropAt = n; n?.classList.add('fgdrop'); };
  ed.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = 'copy'; document.body.classList.remove('dropping'); dropMark([...ed.children].filter((n) => n.getBoundingClientRect().top <= e.clientY).at(-1) || ed.firstElementChild); });
  ed.addEventListener('dragleave', (e) => { if (!ed.contains(e.relatedTarget)) dropMark(null); });
  ed.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    const fs = [...e.dataTransfer.files], at = dropAt; dropMark(null); document.body.classList.remove('dropping');
    if (!fs.length || !fs.every((f) => f.type.startsWith('image/'))) return;   // (a syllabus to open: main.js)
    e.preventDefault(); e.stopPropagation(); if (t) read(); addImages(fs, { at });
  });
  // The size picker: a grid to point at, or the numbers typed.
  const pickBtn = bar.querySelector('[data-rt="table"]');
  const showPick = (on) => {
    pick.hidden = !on; pickBtn.setAttribute('aria-expanded', String(on));
    if (on) { pick.style.left = Math.max(0, pickBtn.offsetLeft - 8) + 'px'; pick.style.top = (bar.offsetTop + bar.offsetHeight + 4) + 'px'; lit(3, 4); pick.querySelector('[data-pk="c"]').focus(); }
  };
  const lit = (r, c) => {
    for (const sp of pick.querySelectorAll('[data-gr]')) sp.classList.toggle('on', +sp.dataset.gr <= r && +sp.dataset.gc <= c);
    pick.querySelector('.rtpsz').textContent = `${c} column${c > 1 ? 's' : ''} × ${r} row${r > 1 ? 's' : ''}`;
  };
  pick.addEventListener('mouseover', (e) => { const sp = e.target.closest('[data-gr]'); if (sp) lit(+sp.dataset.gr, +sp.dataset.gc); });
  pick.addEventListener('mousedown', (e) => { if (e.target.closest('[data-gr]')) e.preventDefault(); });
  pick.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-gr]');
    if (sp) { showPick(false); insertTable(+sp.dataset.gr, +sp.dataset.gc); return; }
    if (e.target.closest('[data-pk="go"]')) { const c = Math.max(1, Math.min(12, +pick.querySelector('[data-pk="c"]').value || 3)), r = Math.max(1, Math.min(60, +pick.querySelector('[data-pk="r"]').value || 4)); showPick(false); insertTable(r, c); }
  });
  pick.addEventListener('input', () => lit(Math.min(10, +pick.querySelector('[data-pk="r"]').value || 1), Math.min(8, +pick.querySelector('[data-pk="c"]').value || 1)));
  pick.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); showPick(false); pickBtn.focus(); }
    if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); pick.querySelector('[data-pk="go"]').click(); }
  });
  const offPick = (e) => { if (!wrap.isConnected) { document.removeEventListener('pointerdown', offPick, true); return; } if (!pick.hidden && !pick.contains(e.target) && !pickBtn.contains(e.target)) showPick(false); };
  document.addEventListener('pointerdown', offPick, true);
  const onSel = () => { if (!ed.isConnected) { document.removeEventListener('selectionchange', onSel); return; } if (ed.contains(getSelection().anchorNode)) { keep(); state(); } };
  document.addEventListener('selectionchange', onSel);

  // ---- the toolbar
  bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });   // (the selection stays)
  bar.addEventListener('pointerdown', () => keep(), true);
  bar.addEventListener('click', (e) => { const b = e.target.closest('button[data-rt]'); if (!b) return; back(); act(b.dataset.rt); });
  bar.addEventListener('change', (e) => {
    const s = e.target.closest('select'); if (!s) return; back();
    if (s.dataset.rt === 'style') setStyle(s.value);
    else { const ol = blockAt()?.closest('ol'); if (ol) { ol.dataset.fmt = s.value; read(true); } }
    ed.focus();
  });
  function act(a) {
    if (a === 'bold' || a === 'italic') exec(a);
    else if (a === 'ul') list('ul');
    else if (a === 'ol') list('ol');
    else if (a === 'indent' || a === 'outdent') { const li = blockAt(); if (li?.nodeName === 'LI') shift(li, a === 'indent'); }
    else if (a === 'link') link();
    else if (a === 'clear') { exec('removeFormat'); exec('unlink'); }
    else if (a.startsWith('al-')) setAlign(a.slice(3));
    else if (a === 'image') { if (t) read(); fileIn.swap = null; fileIn.multiple = true; fileIn.click(); return; }
    else if (a === 'table') { keep(); showPick(pick.hidden); return; }
    else if (a === 'split') { read(); const b = blockAt(); if (b?.dataset.bi != null) split(+b.dataset.bi); return; }
    read(true); state();
  }
  // A list item in a level (into a list in the item above it) or out of one (after the item it
  // was in; at the top, a paragraph). By hand: the browser's own indent leaves lists in lists.
  function shift(li, inward) {
    const s = getSelection(), an = s.anchorNode, ao = s.anchorOffset;
    const lst = li.parentElement;
    if (inward) {
      const prev = li.previousElementSibling; if (prev?.nodeName !== 'LI') return;
      let sub = [...prev.children].find((c) => c.nodeName === lst.nodeName);
      if (!sub) { sub = document.createElement(lst.nodeName.toLowerCase()); prev.append(sub); }
      sub.append(li);
    } else {
      const rest = [];
      for (let n = li.nextElementSibling; n; n = n.nextElementSibling) rest.push(n);
      if (rest.length) { const tail = document.createElement(lst.nodeName.toLowerCase()); if (lst.dataset.fmt) tail.dataset.fmt = lst.dataset.fmt; tail.append(...rest); li.append(tail); }
      const outer = lst.parentElement.closest('li');
      if (outer && ed.contains(outer)) outer.after(li);
      else {   // (top level: a paragraph, the list split around it)
        const p = document.createElement('p');
        for (const c of [...li.childNodes]) if (!/^(UL|OL)$/.test(c.nodeName)) p.append(c);
        if (!p.childNodes.length) p.innerHTML = '<br>';
        const after = document.createElement(lst.nodeName.toLowerCase()); if (lst.dataset.fmt) after.dataset.fmt = lst.dataset.fmt;
        for (const k of [...li.children]) if (/^(UL|OL)$/.test(k.nodeName)) after.append(...k.children);
        li.remove(); lst.after(p); if (after.children.length) p.after(after);
      }
      if (!lst.children.length) lst.remove();
    }
    tidyLists(ed);
    try { if (an && ed.contains(an)) { const r = document.createRange(); r.setStart(an, Math.min(ao, an.nodeType === 3 ? an.length : an.childNodes.length)); r.collapse(true); s.removeAllRanges(); s.addRange(r); } } catch { /* fine */ }
  }
  // The paragraphs, headings and list items the selection touches (or the caret is in), aligned.
  function setAlign(v) {
    const s = getSelection(); if (!s.rangeCount) return;
    const r = s.getRangeAt(0), here = blockAt();
    let bs = r.collapsed ? (here && !/CAPTION$/.test(here.nodeName) ? [here] : []) : [...ed.querySelectorAll('p,h1,h2,h3,h4,h5,h6,blockquote,li,td,th')].filter((b) => r.intersectsNode(b));
    // (A list item holding the items under it: only if the selection is in its own words.)
    bs = bs.filter((b) => !(b.nodeName === 'LI' && bs.some((c) => c !== b && b.contains(c)) && !(b.contains(r.startContainer) && !bs.some((c) => c !== b && b.contains(c) && c.contains(r.startContainer)))));
    for (const b of bs) { b.removeAttribute('align'); b.style.textAlign = v === 'left' ? '' : v; if (!b.getAttribute('style')) b.removeAttribute('style'); }
  }
  function list(kind) {
    const b = blockAt(), inOl = b?.closest('ol'), inUl = b?.closest('ul');
    if (b && /^H/.test(b.nodeName)) exec('formatBlock', '<p>');
    if (b?.closest('blockquote')) { exec('outdent'); exec('formatBlock', '<p>'); }
    exec(kind === 'ol' ? 'insertOrderedList' : 'insertUnorderedList');
    if (kind === 'ol' && !inOl) { const ol = blockAt()?.closest('ol'); if (ol && !ol.dataset.fmt) ol.dataset.fmt = lastFmt; }
    if ((kind === 'ul' && inUl && !inOl) || (kind === 'ol' && inOl)) { /* (pressed again: out of the list) */ }
  }
  function setStyle(k) {
    const b = blockAt();
    if (b?.nodeName === 'LI') exec(b.closest('ol') ? 'insertOrderedList' : 'insertUnorderedList');   // out of the list first
    if (blockAt()?.closest('blockquote') && k !== 'tip') exec('outdent');
    const tag = { p: 'p', h2: 'h2', h3: 'h3', h3c: 'h3', h4: 'h4', tip: 'blockquote' }[k] || 'p';
    if (k === 'tip' && blockAt()?.closest('blockquote')) { /* already */ } else exec('formatBlock', `<${tag}>`);
    const nb = blockAt(); if (nb && /^H3$/.test(nb.nodeName)) nb.classList.toggle('c', k === 'h3c');
    read(true); state();
  }
  function link() {
    const s = getSelection(), a = s.anchorNode?.parentElement?.closest('a');
    const url = prompt(a ? 'Link to (empty: no link):' : 'Link to:', a?.getAttribute('href') || 'https://');
    if (url === null) return;
    back();
    if (!url.trim() || url.trim() === 'https://') { if (a) { const r = document.createRange(); r.selectNodeContents(a); s.removeAllRanges(); s.addRange(r); } exec('unlink'); return; }
    if (s.isCollapsed && !a) { exec('insertHTML', `<a href="${esc(url.trim())}">${esc(url.trim())}</a>`); return; }
    if (a) { a.setAttribute('href', url.trim()); return; }
    exec('createLink', url.trim());
  }

  // ---- keys: bold, italic, link; Tab in a list; Return out of an empty heading or tip
  ed.addEventListener('keydown', (e) => {
    const mod = (e.metaKey || e.ctrlKey) && !e.altKey;
    if (fig && e.target === fig) {   // (a figure chosen: it acts as one thing)
      const k = e.key, step = e.altKey && { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[k];
      if (step) { e.preventDefault(); setFig({ width: figFrom(fig).width + step }); }
      else if (mod && /^z$/i.test(k)) { if (t) read(); }
      else if (e.metaKey || e.ctrlKey || e.altKey) { /* the browser's */ }
      else if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); delFig(); }
      else if (k === 'Enter') { e.preventDefault(); leaveFig(!e.shiftKey, true); }
      else if (k === 'ArrowUp' || k === 'ArrowLeft') { e.preventDefault(); leaveFig(false); }
      else if (k === 'ArrowDown' || k === 'ArrowRight' || k === 'Escape') { e.preventDefault(); leaveFig(true); }
      return;
    }
    if (blockAt()?.nodeName === 'FIGCAPTION') {
      if (e.key === 'Enter') { e.preventDefault(); leaveFig(true); return; }
      if (e.key === 'Escape') { e.preventDefault(); pickFig(fig, true); return; }
      if (mod && e.shiftKey && /^[lerj]$/i.test(e.key)) { e.preventDefault(); return; }
    } else if (!e.shiftKey && !mod && !e.altKey && getSelection().isCollapsed) {
      // At the edge of a paragraph beside a figure: the figure is chosen, not swallowed.
      const prev = /^(Backspace|ArrowLeft)$/.test(e.key), next = /^(Delete|ArrowRight)$/.test(e.key), top = prev || next ? topOf(blockAt()) : null;
      const f = top && (prev ? top.previousElementSibling : top.nextElementSibling);
      if (f?.nodeName === 'FIGURE') {
        const s = getSelection(), rg = document.createRange(); rg.selectNodeContents(top);
        if (prev) rg.setEnd(s.anchorNode, s.anchorOffset); else rg.setStart(s.anchorNode, s.anchorOffset);
        if (!rg.toString().length) { e.preventDefault(); if (/^(Backspace|Delete)$/.test(e.key) && top.nodeName === 'P' && !top.textContent.trim() && top.nextElementSibling) { top.remove(); read(true); } pickFig(f, true); return; }
      }
    }
    if (mod && /^b$/i.test(e.key)) { e.preventDefault(); act('bold'); return; }
    if (mod && /^i$/i.test(e.key)) { e.preventDefault(); act('italic'); return; }
    if (mod && /^k$/i.test(e.key)) { e.preventDefault(); keep(); act('link'); return; }
    if (mod && e.shiftKey && /^[lerj]$/i.test(e.key)) { e.preventDefault(); act('al-' + { l: 'left', e: 'center', r: 'right', j: 'justify' }[e.key.toLowerCase()]); return; }
    if (mod && /^z$/i.test(e.key)) { if (t) read(); return; }   // (Syllabus's undo, for the page as a whole)
    const inCell = cellAt() || (blockAt()?.nodeName === 'CAPTION' ? blockAt() : null);
    if (inCell) {   // (in a table: Tab between cells, Return a line break, the cells' edges held)
      if (e.key === 'Tab' && !mod && !e.altKey) { e.preventDefault(); moveCell(e.shiftKey); return; }
      if (e.key === 'Enter' && !mod) { e.preventDefault(); if (inCell.nodeName === 'CAPTION') { const c = inCell.parentElement.querySelector('td,th'); if (c) place(c); } else exec('insertLineBreak'); return; }
      const sl = getSelection();
      if ((e.key === 'Backspace' || e.key === 'Delete') && !mod && sl.isCollapsed) {
        const rg = document.createRange(); rg.selectNodeContents(inCell);
        if (e.key === 'Backspace') rg.setEnd(sl.anchorNode, sl.anchorOffset); else rg.setStart(sl.anchorNode, sl.anchorOffset);
        if (!rg.toString().length && !rg.cloneContents().querySelector('br')) { e.preventDefault(); return; }
      }
    }
    if (e.key === 'Tab' && !mod && !e.altKey && blockAt()?.nodeName === 'LI') { e.preventDefault(); act(e.shiftKey ? 'outdent' : 'indent'); return; }
    if (e.key === 'Enter' && !e.shiftKey && !mod) {
      const b = blockAt();
      if (b && !b.textContent.trim() && (/^H/.test(b.nodeName) || b.closest('blockquote'))) { e.preventDefault(); setStyle('p'); return; }
      if (b && /^H/.test(b.nodeName)) {   // (after a heading: a paragraph, not another heading)
        const s = getSelection(), r = document.createRange(); r.selectNodeContents(b); r.setStart(s.anchorNode, s.anchorOffset);
        if (!r.toString().length) { e.preventDefault(); const p = document.createElement('p'); p.innerHTML = '<br>'; b.after(p); const nr = document.createRange(); nr.setStart(p, 0); s.removeAllRanges(); s.addRange(nr); read(true); state(); return; }
      }
    }
    if (e.key === 'Escape') ed.blur();
  });
  // A Markdown mark typed at the start of a paragraph, at its space: "# ", "## ", "### ", "- ",
  // "1. ", "(a) ", "> " make it a heading, list or tip. (At the space, as Linden does: changed
  // after, the caret loses its place in some browsers.)
  ed.addEventListener('beforeinput', (e) => {
    if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); if (t) read(); window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', metaKey: true, shiftKey: e.inputType === 'historyRedo' })); return; }
    if (e.inputType !== 'insertText' || e.data !== ' ') return;
    const b = blockAt(); if (!b || !/^(P|DIV)$/.test(b.nodeName) || b.closest('li,blockquote')) return;
    const s = getSelection(), r = document.createRange(); r.selectNodeContents(b); r.setEnd(s.anchorNode, s.anchorOffset);
    const typed = r.toString().replace(/ /g, ' ');
    let k = null, f = null;
    if (/^#{1,3}$/.test(typed)) k = ['h2', 'h3', 'h4'][typed.length - 1];
    else if (/^[-*•]$/.test(typed)) k = 'ul';
    else if (/^>$/.test(typed)) k = 'tip';
    else if (fmtOf(typed) && /^(\(?\w{1,3}[.)])$/.test(typed)) { k = 'ol'; f = fmtOf(typed); }
    if (!k) return;
    e.preventDefault();
    r.deleteContents(); if (!b.textContent) b.innerHTML = '<br>';
    const c = document.createRange(); c.setStart(b, 0); c.collapse(true); s.removeAllRanges(); s.addRange(c);
    if (k === 'ul') exec('insertUnorderedList');
    else if (k === 'ol') { exec('insertOrderedList'); const ol = blockAt()?.closest('ol'); if (ol) { ol.dataset.fmt = f.fmt; lastFmt = f.fmt; if (f.n > 1) { ol.setAttribute('start', f.n); ol.style.counterReset = `n ${f.n - 1}`; } } }
    else setStyle(k);
    read(true); state();
  });
  // Pasted: bold, italic, links, headings and lists kept, other styling dropped.
  ed.addEventListener('paste', (e) => {
    e.preventDefault();
    const html = e.clipboardData.getData('text/html'), text = e.clipboardData.getData('text/plain');
    const pics = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    const d0 = html ? new DOMParser().parseFromString(html, 'text/html') : null;
    // (an image alone; Word sends a picture of its text along with the text: that's not wanted)
    if (pics.length && !text.trim() && !(d0?.body.textContent.trim())) { if (t) read(); addImages(pics); return; }
    const lost = d0 ? [...d0.querySelectorAll('img')].filter((m) => !m.closest('figure[data-img]') && (m.width || 9) > 2).length : 0;
    if (lost) onChange({ soft: true, quiet: true, key: 'rich:' + id, toast: `${lost > 1 ? `The ${lost} images` : 'The image'} in what you pasted didn’t come along. Copy ${lost > 1 ? 'each' : 'it'} on its own and paste, or drop the file in the text.` });
    let blocks;
    if (html) { const d = new DOMParser().parseFromString(html, 'text/html'); blocks = htmlToBlocks(d.body); }
    else if (tableFromTsv(text)) blocks = [tableFromTsv(text)];   // (from a spreadsheet)
    else blocks = text.split(/\r?\n\s*\r?\n|\r?\n(?=\s*(?:[-*•]|\(?\w{1,3}[.)]) )/).map((p) => p.replace(/\s*\r?\n\s*/g, ' ').trim()).filter(Boolean).map((p) => {
      let m; if ((m = /^[-*•]\s+(.*)$/.exec(p))) return { t: 'li', label: '', text: escMd(m[1]) };
      if ((m = /^(\(?\w{1,3}[.)])\s+(.*)$/.exec(p)) && fmtOf(m[1])) return { t: 'li', label: m[1], text: escMd(m[2]) };
      return { t: 'p', text: escMd(p) };
    });
    if (!blocks.length) return;
    if (cellAt() || /CAPTION$/.test(blockAt()?.nodeName || '')) {   // (in a cell: the words, one line each)
      const lines = blocks.filter((b) => b.t !== 'fig').flatMap((b) => b.t === 'table' ? b.cells.map((r) => r.filter(Boolean).map((c) => c.text.replace(/\n/g, ' ')).join(' ')) : (b.text || '').split('\n'));
      exec('insertHTML', lines.filter((l) => l.trim()).map((l) => md(l)).join('<br>')); read(true); return;
    }
    if (blocks.some((b) => b.t === 'table' || b.t === 'fig')) {   // (a table or a figure: after the paragraph the caret's in)
      let top = blockAt(); while (top && top.parentElement !== ed) top = top.parentElement;
      const h = document.createElement('div'); h.innerHTML = blocksToHtml(blocks, { edit: true });
      const els = [...h.children];
      if (top && top.nodeName === 'P' && !top.textContent.trim()) top.replaceWith(...els); else if (top) top.after(...els); else ed.append(...els);
      const last = els.at(-1); if (last?.nodeName === 'FIGURE') { if (!last.nextElementSibling) last.after(newP()); place(last.nextElementSibling); } else if (last) place(last, true);
      tidyLists(ed); read(true); state(); return;
    }
    if (blocks.length === 1 && blocks[0].t === 'p') exec('insertHTML', md(blocks[0].text));
    else exec('insertHTML', blocksToHtml(blocks));
    tidyLists(ed); read(true);
  });
  ed.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (a && (e.metaKey || e.ctrlKey)) { e.preventDefault(); window.open(a.href, '_blank', 'noopener'); } });
  return { el: ed, read };
}
let lastFmt = '1.';

// After the browser's own list commands: a list nested straight in a list moved into the item
// before it (Chrome's indent), so levels read the same everywhere; empty lists gone.
function tidyLists(ed) {
  for (const l of ed.querySelectorAll('ul > ul, ul > ol, ol > ul, ol > ol')) {
    const prev = l.previousElementSibling;
    if (prev?.nodeName === 'LI') prev.append(l);
  }
  for (const l of ed.querySelectorAll('ul:empty, ol:empty')) l.remove();
  // A numbered list in a numbered list, new: the next style down (1. → a. → i.).
  for (const ol of ed.querySelectorAll('ol ol:not([data-fmt])')) {
    const up = ol.parentElement.closest('ol')?.dataset.fmt || '1.';
    ol.dataset.fmt = { '1.': 'a.', '1)': 'a.', '(1)': '(a)', 'a.': 'i.', '(a)': '(i)', 'A.': '1.', '(A)': '(1)', 'i.': 'A.', '(i)': '(A)' }[up] || 'a.';
  }
}

// The editor's element for block i (a click on the page finds it).
export function blockEl(root, i) { return root.querySelector(`.rte [data-bi="${i}"]`); }
