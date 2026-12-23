// A Word file (.docx) -> lines for the syllabus importer (import.js). From Vita's importdocx.js,
// with text boxes: a syllabus keeps its boxed policies and its instructor and meetings boxes in
// them. Lines from a text box carry box: n (one number per box), in the order the boxes are anchored.
//
// A line: { text (Markdown), size (pt), bold (the whole line), caps, center, indent (pt),
//           head (a Word heading level: 1, 2, … or 0; the Title style is 1), cols ([Markdown]
//           when tabs or a table row split it), para (lines broken by ⇧↵ share it), bullet }
// A table's lines carry tb: n, and the first of them tbl: the table itself (table.js), with its merged
// cells; a caption's line, capt. A picture is a line with no text: { pic: { name, type, bytes, width (% of
// the text's), wrap, alt, deco } } (import.js makes it a figure). lines.lost: pictures in tables, left out; lines.a4: on A4 (null: neither that nor letter).
// Footnotes, headers and footers are left out.

import { unzip } from './unzip.js?v=2026-12-23.07';
import { normTable } from './table.js?v=2026-12-23.07';

// ---- a small XML reader: enough for Word's own files ----------------------------------
// -> { name, attrs, kids: [node | string] }
export function parseXml(src) {
  const root = { name: '#root', attrs: {}, kids: [] };
  const stack = [root];
  const re = /<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|([^<]+)/g;
  let m;
  while ((m = re.exec(src))) {
    const top = stack[stack.length - 1];
    if (m[6] != null) { top.kids.push(unent(m[6])); continue; }
    if (m[5] != null) { top.kids.push(m[5]); continue; }
    if (!m[2]) continue;
    if (m[1]) { if (stack.length > 1) stack.pop(); continue; }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = unent(a[2] ?? a[3]);
    const node = { name: m[2], attrs, kids: [] };
    top.kids.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}
const unent = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (all, e) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()]);
const kid = (n, name) => n && n.kids.find((k) => k.name === name);
const kidsOf = (n, name) => (n ? n.kids.filter((k) => k.name === name) : []);
const val = (n, name) => { const k = kid(n, name); return k ? k.attrs['w:val'] ?? '' : undefined; };
const on = (n, name) => { const v = val(n, name); return v !== undefined && v !== '0' && v !== 'false' && v !== 'none'; };

// ---- styles --------------------------------------------------------------------------
function readStyles(xml) {
  const styles = {}, def = { size: 11 };
  if (!xml) return { styles, def };
  const root = parseXml(xml);
  const all = kid(root, 'w:styles');
  const dd = kid(all, 'w:docDefaults');
  const drp = kid(kid(kid(dd, 'w:rPrDefault'), 'w:rPr'), 'w:sz');
  if (drp) def.size = +drp.attrs['w:val'] / 2;
  for (const s of kidsOf(all, 'w:style')) {
    const id = s.attrs['w:styleId'];
    const rPr = kid(s, 'w:rPr'), pPr = kid(s, 'w:pPr');
    const name = (val(s, 'w:name') || id || '').toLowerCase();
    const sz = val(rPr, 'w:sz');
    const lvl = val(pPr, 'w:outlineLvl');
    let head = 0;
    const hm = /^heading\s*(\d)$/.exec(name);
    if (hm) head = +hm[1]; else if (name === 'title') head = 1; else if (lvl != null && +lvl < 9) head = +lvl + 1;
    styles[id] = { type: s.attrs['w:type'], basedOn: val(s, 'w:basedOn'), size: sz ? +sz / 2 : null,
      bold: rPr ? on(rPr, 'w:b') : null, caps: rPr ? on(rPr, 'w:caps') || on(rPr, 'w:smallCaps') : null,
      italic: rPr ? on(rPr, 'w:i') : null, capt: name === 'caption', head, center: val(pPr, 'w:jc') === 'center' };
    if (s.attrs['w:default'] === '1' && s.attrs['w:type'] === 'paragraph' && sz) def.size = +sz / 2;
  }
  // Fill in from basedOn.
  const get = (id, k, seen = 0) => { const s = styles[id]; if (!s || seen > 10) return null; return s[k] ?? (s.basedOn ? get(s.basedOn, k, seen + 1) : null); };
  for (const id in styles) for (const k of ['size', 'bold', 'caps', 'italic']) styles[id][k] = get(id, k);
  return { styles, def };
}

// ---- numbering: numId -> [ {fmt, text} by level ] ---------------------------------------
function readNumbering(xml) {
  const out = {};
  if (!xml) return out;
  const root = kid(parseXml(xml), 'w:numbering'), abs = {};
  for (const a of kidsOf(root, 'w:abstractNum')) {
    abs[a.attrs['w:abstractNumId']] = kidsOf(a, 'w:lvl').map((l) => ({ fmt: val(l, 'w:numFmt') || 'bullet', text: val(l, 'w:lvlText') ?? '' }));
  }
  for (const n of kidsOf(root, 'w:num')) out[n.attrs['w:numId']] = abs[val(n, 'w:abstractNumId')] || [];
  return out;
}

// ---- the document --------------------------------------------------------------------
export async function docxLines(bytes) {
  const files = await unzip(bytes, (n) => /^word\/(document|styles|numbering)\.xml$|^word\/_rels\/document\.xml\.rels$|^word\/media\//.test(n));
  const dec = new TextDecoder();
  const docXml = files['word/document.xml'];
  if (!docXml) throw new Error('not a Word document (no word/document.xml)');
  const { styles, def } = readStyles(files['word/styles.xml'] && dec.decode(files['word/styles.xml']));
  const rels = {};
  if (files['word/_rels/document.xml.rels']) {
    for (const r of kidsOf(kid(parseXml(dec.decode(files['word/_rels/document.xml.rels'])), 'Relationships'), 'Relationship')) rels[r.attrs.Id] = r.attrs.Target;
  }
  const nums = readNumbering(files['word/numbering.xml'] && dec.decode(files['word/numbering.xml']));
  const body = kid(kid(parseXml(dec.decode(docXml)), 'w:document'), 'w:body');
  const lines = []; lines.lost = 0;
  let paraNo = 0, tbNo = 0, quiet = 0;   // (quiet: reading a table's cells a second time)
  // The width of the text, in EMUs (Word's unit for pictures; a twip is 635).
  const sect = (function last(n) { for (const k of [...n.kids].reverse()) if (typeof k !== 'string') { if (k.name === 'w:sectPr') return k; const r = last(k); if (r) return r; } return null; })(body);
  const pg = kid(sect, 'w:pgSz')?.attrs, mar = kid(sect, 'w:pgMar')?.attrs, colsN = +(kid(sect, 'w:cols')?.attrs['w:num'] || 1);
  const textW = (((+pg?.['w:w'] || 12240) - (+mar?.['w:left'] || 1440) - (+mar?.['w:right'] || 1440)) * 635) / Math.max(1, colsN);
  if (+pg?.['w:w'] && +pg['w:h']) { const w = Math.min(pg['w:w'], pg['w:h']); lines.a4 = Math.abs(w - 11906) < 60 ? true : Math.abs(w - 12240) < 60 ? false : null; }
  const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff', emf: 'image/emf', wmf: 'image/wmf' };
  const deep = (n, name) => { for (const k of n.kids) { if (typeof k === 'string') continue; if (k.name === name) return k; const r = deep(k, name); if (r) return r; } return null; };
  function pictures(n, out = []) {
    for (const k of n.kids) {
      if (typeof k === 'string' || k.name === 'mc:Fallback' || k.name === 'w:txbxContent') continue;
      if (k.name === 'w:drawing') {
        const an = kid(k, 'wp:anchor'), box = an || kid(k, 'wp:inline'), blip = box && !deep(box, 'w:txbxContent') && deep(box, 'a:blip'); if (!blip) continue;
        const pr = kid(box, 'wp:docPr')?.attrs || {}, w = (+(kid(box, 'wp:extent')?.attrs.cx) || textW) / textW * 100;
        const beside = an && ['wp:wrapSquare', 'wp:wrapTight', 'wp:wrapThrough'].some((x) => kid(an, x)), ph = an && kid(an, 'wp:positionH'), al = kid(ph, 'wp:align')?.kids.join('').trim(), po = +(kid(ph, 'wp:posOffset')?.kids.join('') || 0);
        const right = al ? /right|outside/.test(al) : po + (w / 200) * textW > textW / 2;
        out.push({ rid: blip.attrs['r:embed'] || blip.attrs['r:link'], width: w, wrap: beside && w <= 70 ? (al === 'center' ? 'center' : right ? 'wrap-right' : 'wrap-left') : an ? (al === 'right' ? 'right' : al === 'left' ? 'left' : 'center') : '', alt: (pr.descr || '').trim(), deco: deep(box, 'adec:decorative')?.attrs.val === '1' });
      } else if (k.name === 'v:imagedata') out.push({ rid: k.attrs['r:id'], width: 0, wrap: '', alt: (k.attrs['o:title'] || '').trim() });
      else { const at = out.length; pictures(k, out); const st = /(?:^|;)\s*width:\s*([\d.]+)(pt|in)/.exec(k.attrs.style || ''); if (st) for (const p of out.slice(at)) if (!p.width) p.width = (+st[1] * (st[2] === 'in' ? 914400 : 12700)) / textW * 100; }
    }
    return out;
  }

  // A paragraph -> lines (one per ⇧↵ break), each split at tabs.
  let boxNo = 0;
  // Text boxes anchored in a paragraph: Word writes each twice (mc:Choice and a VML mc:Fallback); read the first.
  function textBoxes(n, out = []) {
    for (const k of n.kids) {
      if (typeof k === 'string' || k.name === 'mc:Fallback') continue;
      if (k.name === 'w:txbxContent') out.push(k); else textBoxes(k, out);
    }
    return out;
  }
  function paragraph(p, extra = {}) {
    const pics = quiet ? [] : pictures(p);
    for (const tb of textBoxes(p)) { const n = ++boxNo; for (const b of blocks(tb)) b.name === 'w:tbl' ? table(b, { box: n }) : paragraph(b, { box: n }); }
    const pPr = kid(p, 'w:pPr');
    const sid = val(pPr, 'w:pStyle');
    const st = (sid && styles[sid]) || {};
    const pStyleRun = kid(pPr, 'w:rPr');
    const segs = [[]];   // per broken line: [{t, b, i, caps, size, href}]
    const runOf = (r, href) => {
      const rPr = kid(r, 'w:rPr');
      const rs = val(rPr, 'w:rStyle'); const rst = (rs && styles[rs]) || {};
      const f = {
        b: rPr && kid(rPr, 'w:b') ? on(rPr, 'w:b') : !!(rst.bold ?? st.bold),
        i: rPr && kid(rPr, 'w:i') ? on(rPr, 'w:i') : !!(rst.italic ?? st.italic),
        caps: rPr && (kid(rPr, 'w:caps') || kid(rPr, 'w:smallCaps')) ? on(rPr, 'w:caps') || on(rPr, 'w:smallCaps') : !!(rst.caps ?? st.caps),
        size: val(rPr, 'w:sz') ? +val(rPr, 'w:sz') / 2 : rst.size || st.size || def.size,
        href,
      };
      if (rPr && kid(rPr, 'w:vanish')) return;
      for (const k of r.kids) {
        if (typeof k === 'string') continue;
        if (k.name === 'w:t') segs[segs.length - 1].push({ ...f, t: k.kids.join('') });
        else if (k.name === 'w:tab' || k.name === 'w:ptab') segs[segs.length - 1].push({ ...f, t: '\t' });
        else if (k.name === 'w:br' || k.name === 'w:cr') { if (!/^(page|column)$/.test(k.attrs['w:type'] || '')) segs.push([]); }
        else if (k.name === 'w:noBreakHyphen') segs[segs.length - 1].push({ ...f, t: '-' });
        else if (k.name === 'w:sym') segs[segs.length - 1].push({ ...f, t: ' ' });
      }
    };
    const walk = (n, href) => {
      for (const k of n.kids) {
        if (typeof k === 'string') continue;
        if (k.name === 'w:r') runOf(k, href);
        else if (k.name === 'w:hyperlink') walk(k, rels[k.attrs['r:id']] || (k.attrs['w:anchor'] ? null : href));
        else if (['w:smartTag', 'w:ins', 'w:fldSimple', 'w:sdt', 'w:sdtContent', 'w:customXml'].includes(k.name)) walk(k, href);
      }
    };
    walk(p);
    const ind = kid(pPr, 'w:ind');
    const indent = ind ? (+(ind.attrs['w:left'] || ind.attrs['w:start'] || 0) - +(ind.attrs['w:hanging'] || 0)) / 20 : 0;
    const center = (val(pPr, 'w:jc') ?? (st.center ? 'center' : '')) === 'center';
    const numPr = kid(pPr, 'w:numPr'), bullet = !!numPr;
    // A numbered or bulleted paragraph: its list, level and how Word numbers it ("(%1)" in decimal, …).
    let num;
    if (numPr) { const id = val(numPr, 'w:numId'), level = +(val(numPr, 'w:ilvl') || 0), lv = nums[id]?.[level] || {};
      num = { id, level, fmt: lv.fmt || 'bullet', text: lv.text ?? '' }; }
    const para = ++paraNo, jc = val(pPr, 'w:jc') ?? (st.center ? 'center' : '');
    for (const x of pics) {
      if (extra.tb || extra.box) { lines.lost++; continue; }
      const f = String(rels[x.rid] || '').replace(/^\/?(?:word\/)?/, 'word/'), bytes = files[f], type = TYPES[/\.(\w+)$/.exec(f)?.[1]?.toLowerCase()];
      if (!bytes || !type) { lines.lost++; continue; }
      lines.push({ text: '', size: def.size, bold: false, caps: false, center, indent: 0, head: 0, para, bullet: false, pic: { name: f.split('/').pop(), type, bytes, width: Math.round(x.width) || 50, wrap: x.wrap || (jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : 'left'), alt: x.alt, ...(x.deco ? { deco: true } : {}) } });
    }
    for (const seg of segs) {
      const line = toLine(seg, { size: def.size });
      if (!line) continue;
      lines.push({ ...line, center, indent, head: st.head || 0, para, bullet, ...(num ? { num } : {}), ...(st.capt ? { capt: true } : {}), ...extra });
    }
    if (pStyleRun) { /* paragraph mark formatting: ignored */ }
  }

  function table(tbl, extra = {}) {
    const own = !quiet && !extra.tb && !extra.box, g = own ? grid(tbl) : null, tb = g ? ++tbNo : 0, at = lines.length;
    tableLines(tbl, tb ? { ...extra, tb } : extra);
    if (tb && lines[at]) lines[at].tbl = g;
  }
  // The table as a block: merged cells, header rows, each cell's lines. null: one column (a box).
  function grid(tbl) {
    quiet++;
    const text = (tc) => blocks(tc).map((b) => {
      if (b.name === 'w:tbl') return kidsOf(b, 'w:tr').map((tr) => kidsOf(tr, 'w:tc').map((c) => text(c).text).filter(Boolean).join(' · ')).join('\n');
      const at = lines.length; paragraph(b); const got = lines.splice(at).filter((l) => !l.box);
      if (got[0]?.center) mid = true;
      return got.map((l, i) => (l.num && !i ? (l.num.fmt === 'bullet' ? '• ' : '') : '') + (l.bold ? `**${l.text.replace(/\*\*/g, '')}**` : l.text).replace(/\t/g, ' ')).join('\n');
    }).filter(Boolean).reduce((a, x) => ({ text: a.text ? a.text + '\n' + x : x }), { text: '' });
    let mid = false, head = 0; const cells = [], open = {};   // open: column -> the cell a vertical merge is growing
    for (const tr of kidsOf(tbl, 'w:tr').concat(kidsOf(tbl, 'w:sdt').flatMap((x) => kidsOf(kid(x, 'w:sdtContent'), 'w:tr')))) {
      const row = [], trPr = kid(tr, 'w:trPr'); let c = +(val(trPr, 'w:gridBefore') || 0); for (let i = 0; i < c; i++) row[i] = { text: '' };
      for (const tc of kidsOf(tr, 'w:tc')) {
        const pr = kid(tc, 'w:tcPr'), cs = +(val(pr, 'w:gridSpan') || 1), vm = kid(pr, 'w:vMerge');
        if (vm && vm.attrs['w:val'] !== 'restart' && open[c]) { open[c].rs = (open[c].rs || 1) + 1; for (let i = 0; i < cs; i++) row[c + i] = null; c += cs; continue; }
        mid = false; const x = text(tc); if (cs > 1) x.cs = cs; if (mid) x.align = 'center';
        row[c] = x; for (let i = 1; i < cs; i++) row[c + i] = null;
        if (vm) open[c] = x; else delete open[c];
        c += cs;
      }
      if (trPr && on(trPr, 'w:tblHeader') && head === cells.length) head++;
      cells.push(row);
    }
    quiet--;
    if (!cells.length || Math.max(...cells.map((r) => r.length)) < 2 || !cells.some((r) => r.some((x) => x?.text))) return null;
    const bold = (x) => !x?.text || /^\*\*[^*]+\*\*$/.test(x.text.replace(/\*\*\n\*\*/g, ' '));
    if (!head && cells.length > 1 && cells[0].every(bold) && !cells.every((r) => r.every(bold))) head = 1;
    for (const r of cells.slice(0, head)) for (const x of r) if (x) x.text = x.text.replace(/\*\*/g, '');
    return normTable({ t: 'table', head, cells });
  }
  function tableLines(tbl, extra = {}) {
    for (const tr of kidsOf(tbl, 'w:tr')) {
      const cells = kidsOf(tr, 'w:tc');
      const paras = cells.map((tc) => blocks(tc));
      // One paragraph per cell: a row of columns. Otherwise each cell's paragraphs in turn.
      if (paras.every((ps) => ps.length <= 1) && cells.length > 1) {
        const at = lines.length;
        const cols = [];
        let first = null;
        for (const ps of paras) {
          const mark = lines.length;
          if (ps[0]) paragraph(ps[0], extra);
          const got = lines.splice(mark);
          if (!first && got[0]) first = got[0];
          cols.push(got.map((l) => (l.cols || [l.text]).join(' ')).join('\n'));
        }
        if (!first) continue;
        const nonEmpty = cols.filter((c) => c.trim());
        lines.splice(at, 0, { ...first, ...extra, text: nonEmpty.join('\t'), cols: nonEmpty.length > 1 ? nonEmpty : undefined, row: true, lead: { caps: first.caps, bold: first.bold, size: first.size } });
        if (nonEmpty.length <= 1) delete lines[at].cols;
      } else {
        for (const ps of paras) for (const p of ps) p.name === 'w:tbl' ? tableLines(p, extra) : paragraph(p, { ...extra, cell: true });
      }
    }
  }
  const blocks = (n) => n.kids.filter((k) => k.name === 'w:p' || k.name === 'w:tbl' || k.name === 'w:sdt').flatMap((k) => k.name === 'w:sdt' ? blocks(kid(k, 'w:sdtContent') || { kids: [] }) : [k]);

  for (const b of blocks(body)) b.name === 'w:tbl' ? table(b) : paragraph(b);
  return lines;
}

// Runs -> a line: Markdown text, columns at tabs, size, whole-line bold and caps.
function toLine(segs, { size }) {
  const plain = segs.map((s) => s.t).join('');
  if (!plain.trim()) return null;
  const textSegs = segs.filter((s) => s.t.trim() && s.t !== '\t');
  const bold = textSegs.length > 0 && textSegs.every((s) => s.b);
  const caps = textSegs.length > 0 && textSegs.every((s) => s.caps || !/[a-z]/.test(s.t));
  // Size: the size most of the characters have.
  const w = {};
  for (const s of textSegs) w[s.size] = (w[s.size] || 0) + s.t.trim().length;
  const sz = +Object.entries(w).sort((a, b) => b[1] - a[1])[0]?.[0] || size;
  // Markdown, merging neighbouring runs of the same kind; whole-line bold is left to the line.
  let md = '', cur = null;
  const flush = () => {
    if (!cur) return;
    let t = cur.t.replace(/([*\\])/g, '\\$1');
    const lead = /^\s*/.exec(t)[0], trail = /\s*$/.exec(t)[0];
    t = t.trim();
    if (t) {
      if (cur.i) t = '*' + t + '*';
      if (cur.b && !bold) t = '**' + t + '**';
      if (cur.href && /^(https?:|mailto:)/i.test(cur.href)) t = '[' + t + '](' + cur.href.replace(/^mailto:/i, 'mailto:') + ')';
    }
    md += lead + t + trail;
    cur = null;
  };
  for (const s of segs) {
    if (s.t === '\t') { flush(); md += '\t'; continue; }
    if (cur && cur.b === s.b && cur.i === s.i && cur.href === s.href) cur.t += s.t;
    else { flush(); cur = { ...s }; }
  }
  flush();
  md = md.replace(/[  ]+/g, ' ').replace(/ ?\t ?/g, '\t').replace(/\t{2,}/g, '\t').replace(/^\t+|\t+$/g, '').trim();
  if (!md) return null;
  const cols = md.split('\t');
  return { text: md, size: sz, bold, caps: caps && /[A-Za-z]{3}/.test(plain), ...(cols.length > 1 ? { cols } : {}) };
}
