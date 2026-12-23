// Tables in the long sections (docs/tables-figures-plan.md): a block kind beside h2, p, li and tip.
//
//   { t: 'table', head: 1, caption: 'Marking rubric',   // caption: absent = none; '' = on, empty
//     cells: [[{ text: 'Criterion' }, { text: 'Weight', align: 'right' }],
//             [{ text: 'Argument', rs: 2 }, { text: '40%' }],
//             [null, { text: '20%' }]] }                 // null: covered by a merged cell
//
// Cell text is inline Markdown (bold, italic, links), "\n" a line break. A merged cell keeps its
// size on its top-left cell (cs columns, rs rows); the cells it covers are null, so every row has
// the same length and rows and columns can be added and deleted around a merge. head: how many
// rows at the top are header rows.
//
// Everything here works on the data (and is tested in node); rich.js reads tables from the
// editor and calls these, render.js, export.js, moodle.js and site.js write them.

import { md, plain } from './model.js?v=2026-12-23.04';

const cellOf = (text = '') => ({ text });
export const newTable = (rows, cols, head = 1) => ({ t: 'table', head: Math.min(head, rows - 1), cells: Array.from({ length: rows }, () => Array.from({ length: cols }, () => cellOf())) });

// The grid tidied: rows the same length, spans inside the table, every position either a cell
// or covered by exactly one, header rows within range.
export function normTable(b) {
  const rows = (b.cells || []).filter(Array.isArray);
  if (!rows.length) rows.push([cellOf()]);
  const C = Math.max(1, ...rows.map((r) => r.length)), R = rows.length;
  const g = rows.map((r) => Array.from({ length: C }, (_, c) => (r[c] && typeof r[c] === 'object' ? { ...r[c], text: String(r[c].text ?? '') } : r[c] === null ? null : cellOf())));
  const cover = g.map((r) => r.map(() => false));
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const x = g[r][c]; if (!x) continue;
    if (cover[r][c]) { g[r][c] = null; continue; }   // (inside another's merge)
    let cs = Math.max(1, Math.min(+x.cs || 1, C - c)), rs = Math.max(1, Math.min(+x.rs || 1, R - r));
    // (a merge can't reach into one placed before it: it stops short)
    while (cs > 1 && [...Array(rs).keys()].some((i) => cover[r + i][c + cs - 1])) cs--;
    while (rs > 1 && [...Array(cs).keys()].some((j) => cover[r + rs - 1][c + j])) rs--;
    for (let i = 0; i < rs; i++) for (let j = 0; j < cs; j++) if (i || j) { g[r + i][c + j] = null; cover[r + i][c + j] = true; }
    if (cs > 1) x.cs = cs; else delete x.cs;
    if (rs > 1) x.rs = rs; else delete x.rs;
    if (!x.align || x.align === 'left') delete x.align;
  }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (!g[r][c] && !cover[r][c]) g[r][c] = cellOf();
  const out = { t: 'table', head: Math.max(0, Math.min(+b.head || 0, R)), cells: g };
  if (b.caption != null) out.caption = String(b.caption);
  if (b.align && b.align !== 'left') out.align = b.align;
  return out;
}

// For each position, the [row, column] of the cell covering it.
export function owners(cells) {
  const o = cells.map((r) => r.map(() => null));
  cells.forEach((row, r) => row.forEach((x, c) => {
    if (!x) return;
    for (let i = 0; i < (x.rs || 1); i++) for (let j = 0; j < (x.cs || 1); j++) if (o[r + i] && c + j < row.length) o[r + i][c + j] = [r, c];
  }));
  return o;
}

// A rectangle grown to take in the whole of every merged cell it touches.
export function rectOf(b, r0, c0, r1, c1) {
  let a = [Math.min(r0, r1), Math.min(c0, c1), Math.max(r0, r1), Math.max(c0, c1)];
  const o = owners(b.cells);
  for (let changed = true; changed;) {
    changed = false;
    for (let r = a[0]; r <= a[2]; r++) for (let c = a[1]; c <= a[3]; c++) {
      const [orow, ocol] = o[r][c], x = b.cells[orow][ocol];
      const n = [Math.min(a[0], orow), Math.min(a[1], ocol), Math.max(a[2], orow + (x.rs || 1) - 1), Math.max(a[3], ocol + (x.cs || 1) - 1)];
      if (n.some((v, i) => v !== a[i])) { a = n; changed = true; }
    }
  }
  return a;
}

// ---- changes (each returns a new block; the one given is left as it is) ----------------------
const copy = (b) => normTable(JSON.parse(JSON.stringify(b)));

// A row put in at index `at` (0 = the top). One that falls inside a merged cell makes it taller.
export function insertRow(b0, at) {
  const b = copy(b0), C = b.cells[0].length, o = owners(b.cells), row = [];
  for (let c = 0; c < C; c++) {
    const own = at > 0 && at < b.cells.length ? o[at][c] : null;
    if (own && own[0] < at) { const x = b.cells[own[0]][own[1]]; if (own[1] === c) x.rs = (x.rs || 1) + 1; row.push(null); }
    else row.push(cellOf());
  }
  b.cells.splice(at, 0, row);
  if (at < b.head) b.head++;
  return normTable(b);
}
export function insertCol(b0, at) {
  const b = copy(b0), o = owners(b.cells), C = b.cells[0].length;
  b.cells.forEach((row, r) => {
    const own = at > 0 && at < C ? o[r][at] : null;
    if (own && own[1] < at) { const x = b.cells[own[0]][own[1]]; if (own[0] === r) x.cs = (x.cs || 1) + 1; row.splice(at, 0, null); }
    else row.splice(at, 0, cellOf());
  });
  return normTable(b);
}
// Row r taken out. A merged cell starting in it moves down a row, smaller; one passing
// through it gets shorter. (The last row: no change.)
export function deleteRow(b0, r) {
  const b = copy(b0); if (b.cells.length < 2) return b;
  const C = b.cells[0].length, o = owners(b.cells);
  for (let c = 0; c < C; c++) {
    const [orow, ocol] = o[r][c]; if (ocol !== c) continue;
    const x = b.cells[orow][ocol];
    if (orow < r) x.rs = (x.rs || 1) - 1;
    else if ((x.rs || 1) > 1) { b.cells[r + 1][c] = { ...x, rs: x.rs - 1 }; }
  }
  b.cells.splice(r, 1);
  if (r < b.head) b.head--;
  return normTable(b);
}
export function deleteCol(b0, c) {
  const b = copy(b0); if (b.cells[0].length < 2) return b;
  const o = owners(b.cells);
  b.cells.forEach((row, r) => {
    const [orow, ocol] = o[r][c]; if (orow !== r) return;
    const x = b.cells[orow][ocol];
    if (ocol < c) x.cs = (x.cs || 1) - 1;
    else if ((x.cs || 1) > 1) row[c + 1] = { ...x, cs: x.cs - 1 };
  });
  b.cells.forEach((row) => row.splice(c, 1));
  return normTable(b);
}
// The cells in a rectangle made one: its words kept, one line each. -> { b, at: [r, c] }
export function mergeCells(b0, r0, c0, r1, c1) {
  const b = copy(b0), [a, d, e, f] = rectOf(b, r0, c0, r1, c1);
  const texts = [], top = b.cells[a][d];
  for (let r = a; r <= e; r++) for (let c = d; c <= f; c++) { const x = b.cells[r][c]; if (x && x.text.trim()) texts.push(x.text.trim()); if (r !== a || c !== d) b.cells[r][c] = null; }
  b.cells[a][d] = { ...top, text: texts.join('\n'), cs: f - d + 1, rs: e - a + 1 };
  return { b: normTable(b), at: [a, d] };
}
// A merged cell back into single cells (its words stay in the first).
export function splitCell(b0, r, c) {
  const b = copy(b0), [orow, ocol] = owners(b.cells)[r][c], x = b.cells[orow][ocol];
  for (let i = 0; i < (x.rs || 1); i++) for (let j = 0; j < (x.cs || 1); j++) if (i || j) b.cells[orow + i][ocol + j] = cellOf();
  delete x.cs; delete x.rs;
  return normTable(b);
}

// Rows that have to stay together on a page (a merged cell holds its rows): [[from, to], ...].
export function rowGroups(b) {
  const out = []; let from = 0, to = 0;
  b.cells.forEach((row, r) => {
    if (r > to) { out.push([from, to]); from = r; to = r; }
    row.forEach((x) => { if (x && x.rs > 1) to = Math.max(to, r + x.rs - 1); });
  });
  out.push([from, to]);
  return out;
}

// ---- HTML -------------------------------------------------------------------------------------
// o: { edit (the editor: places marked, empty cells holding a <br>), cls (the table's class),
//      inline (Markdown to HTML, md by default), style: { table, caption, th, td } (inline CSS),
//      rows: [from, to] (only these body rows, as a page draws a table across pages) }
const cellText = (s, inline) => String(s || '').split('\n').map((l) => inline(l)).join('<br>');
export function tableHtml(b0, o = {}) {
  const b = normTable(b0), inline = o.inline || md, S = o.style || {};
  const H = b.head, R = b.cells.length;
  const css = (base, x) => { const a = x?.align && x.align !== 'left' ? `text-align: ${x.align};` : ''; const s = [base, a].filter(Boolean).join(' '); return s ? ` style="${s}"` : ''; };
  const cell = (x, r, c, head) => {
    if (!x) return '';
    const tag = head ? 'th' : 'td';
    const span = (x.cs > 1 ? ` colspan="${x.cs}"` : '') + (x.rs > 1 ? ` rowspan="${x.rs}"` : '');
    const scope = head ? ` scope="${x.cs > 1 ? 'colgroup' : 'col'}"` : '';
    const at = o.edit ? ` data-r="${r}" data-c="${c}"` : '';
    const t = cellText(x.text, inline);
    return `<${tag}${scope}${span}${at}${css(head ? S.th : S.td, x)}>${t || (o.edit ? '<br>' : '')}</${tag}>`;
  };
  const rows = (from, to, head) => { let h = ''; for (let r = from; r <= to; r++) h += `<tr>${b.cells[r].map((x, c) => cell(x, r, c, head)).join('')}</tr>`; return h; };
  const [bf, bt] = o.rows || [H, R - 1];
  const cap = b.caption != null && (o.edit || b.caption.trim()) ? `<caption${S.caption ? ` style="${S.caption}"` : ''}>${cellText(b.caption, inline) || (o.edit ? '<br>' : '')}</caption>` : '';
  return `<table${o.cls ? ` class="${o.cls}"` : ''}${S.table ? ` style="${S.table}"` : ''}>${o.noCaption ? '' : cap}${H ? `<thead>${rows(0, H - 1, true)}</thead>` : ''}${bt >= bf ? `<tbody>${rows(bf, bt, false)}</tbody>` : ''}</table>`;
}

// As plain text: a line a row, cells between bars; the caption above.
export function tableText(b0) {
  const b = normTable(b0);
  const lines = b.cells.map((row) => row.filter(Boolean).map((x) => plain(x.text).replace(/\n/g, ' ').trim()).join(' | '));
  return [b.caption?.trim() ? plain(b.caption).trim() : '', ...lines.filter((l) => l.replace(/[|\s]/g, ''))].filter(Boolean).join('\n');
}

// Tab-separated text (as copied from a spreadsheet), as a table; null if it isn't one.
export function tableFromTsv(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').replace(/\n+$/, '').split('\n');
  if (lines.length < 2 || !lines.every((l) => l.includes('\t'))) return null;
  const esc1 = (s) => s.replace(/\\/g, '\\\\').replace(/\*/g, '\\*');
  return normTable({ t: 'table', head: 1, cells: lines.map((l) => l.split('\t').map((s) => cellOf(esc1(s.trim())))) });
}

