// Copy for Moodle: an assignment as HTML that Moodle (York's eClass) keeps as it is when pasted
// into a Page, Label, Assignment description or Book chapter.
//
// Moodle's editor and its HTML filter keep plain tags and inline style="…", and drop <style>,
// classes, CSS variables and scripts. So this HTML uses only the tags in MOODLE_TAGS, styles
// each element inline, and leaves colours and fonts to the Moodle theme (light or dark) except
// for the tip box, which sets both its background and its text colour. Moodle uses h2 for
// the page or activity title, so headings start at h3. (The rules are checked in test/run.mjs.)

import { md, esc, plain } from './model.js?v=2026-12-23.07';
import { fmtOf, tidyItems } from './rich.js?v=2026-12-23.07';
import { tableHtml, tableText } from './table.js?v=2026-12-23.07';
import { TALL, numbered, normFig, wraps, altOf, figureText } from './figure.js?v=2026-12-23.07';
import { imageOf, imagesIn, extOf, b64Of, bytesOf } from './images.js?v=2026-12-23.07';

export const MOODLE_TAGS = ['h3', 'h4', 'h5', 'p', 'strong', 'em', 'a', 'ol', 'ul', 'li', 'div', 'span', 'br', 'table', 'caption', 'thead', 'tbody', 'tr', 'th', 'td', 'img'];
// The CSS properties used here, all ones Moodle's filter keeps.
export const MOODLE_CSS = ['text-align', 'list-style-type', 'text-indent', 'padding', 'padding-left', 'margin', 'margin-top', 'margin-bottom',
  'background-color', 'border-left', 'border-radius', 'color', 'text-transform', 'letter-spacing',
  'border-collapse', 'width', 'border-bottom', 'vertical-align', 'font-weight', 'caption-side', 'float', 'clear', 'height', 'max-width', 'font-size'];

// Numbering styles a browser draws itself; the others ("(a)", "1)") are written in as text.
const NATIVE = { '1.': ['1', 'decimal'], 'a.': ['a', 'lower-alpha'], 'A.': ['A', 'upper-alpha'], 'i.': ['i', 'lower-roman'] };
// Tables: rules and padding inline; the header row underlined in the ochre (a rule, never text).
export const TABLE = { table: 'border-collapse: collapse; width: 100%; margin: 12px 0;', caption: 'caption-side: top; text-align: left; font-weight: bold; padding: 0 0 6px;',
  th: 'text-align: left; vertical-align: top; padding: 6px 9px; border-bottom: 2px solid #85621a; font-weight: bold;', td: 'text-align: left; vertical-align: top; padding: 6px 9px; border-bottom: 1px solid #cccccc;' };
const TIP = 'background-color: #f7f0de; color: #222222; border-left: 4px solid #85621a; padding: 10px 14px; margin: 12px 0; border-radius: 4px;';

// md()'s tags as Moodle's own (b → strong, i → em).
export const inline = (s) => md(s || '').replace(/<(\/?)b>/g, '<$1strong>').replace(/<(\/?)i>/g, '<$1em>');
const al = (b, more = '') => { const css = (b.align && b.align !== 'left' ? `text-align: ${b.align}; ` : '') + more; return css ? ` style="${css.trim()}"` : ''; };

// A figure: Moodle's filter may drop <figure>, so a paragraph holding the image, or a floated box
// for one with the text beside it. o.named: a marked place instead of the image, for a Moodle that
// drops pasted images (its file is in the .zip that moodleImages() makes).
function figure(b0, o, k) {
  const b = normFig(b0), m = imageOf(b.img), cap = b.caption?.trim() ? inline(b.caption) : '';
  const pic = !m || o.named ? `<strong>[Image${m ? ' ' + k + ', ' + imageName(b, k, m) : ''}: ${esc(altOf(b) || 'decorative')}]</strong>` : null;
  // (a tall image narrowed, for a Moodle page about 800 px wide: min() might not get through the filter)
  const width = (m ? Math.min(b.width, Math.max(10, Math.round((TALL * m.w) / m.h / 8))) : b.width) + '%';
  const img = (w) => pic || `<img src="${m.src}" alt="${esc(altOf(b))}" style="width: ${w}; max-width: 100%; height: auto;">`;
  if (wraps(b)) {
    const side = b.wrap.slice(5), mg = side === 'left' ? '4px 20px 10px 0' : '4px 0 10px 20px';
    return `<div style="float: ${side}; width: ${width}; margin: ${mg};">${img('100%')}${cap ? `<p style="font-size: 0.88em; margin: 6px 0 0;">${cap}</p>` : ''}</div>`;
  }
  return `<p style="text-align: ${b.wrap}; margin: 14px 0 ${cap ? '4px' : '16px'};">${img(width)}</p>${cap ? `<p style="text-align: ${b.wrap}; font-size: 0.88em; margin: 0 0 16px;">${cap}</p>` : ''}`;
}
const imageName = (b, k, m) => `image-${k}.${extOf(m.src)}`;
export const hasImages = (x) => imagesIn(x.blocks || []).size > 0;
// The section's images as files, numbered in order as the marked places name them.
export const moodleImages = (x) => (x.blocks || []).filter((b) => b.t === 'fig').map((b, i) => ({ b, k: i + 1, m: imageOf(b.img) })).filter((f) => f.m).map(({ b, k, m }) => ({ name: imageName(b, k, m), data: bytesOf(b64Of(m.src)) }));

export function moodleHtml(x, o = {}) {
  const B = tidyItems(numbered(x));
  let out = [], i = 0, nfig = 0, floating = false;   // (floating: an image with text beside it may still be running)
  while (i < B.length) {
    const b = B[i];
    if (b.t === 'li') { const [h, next] = list(B, i, 0); out.push(h); i = next; continue; }
    if (b.t === 'fig') { out.push(figure(b, o, ++nfig)); if (wraps(b)) floating = true; i++; continue; }
    if (b.t === 'table' && floating) { out.push('<br style="clear: both;">'); floating = false; }
    if (b.t === 'table') { out.push(tableHtml(b, { inline, style: TABLE })); i++; continue; }
    const t = inline(b.text);
    if (b.t === 'p' && !plain(b.text).trim()) { i++; continue; }
    out.push(b.t === 'h2' ? `<h3${al(b)}>${t}</h3>`
      : b.t === 'h3' ? `<h4${al(b)}>${t}</h4>`
      : b.t === 'h3c' ? `<h4${al({ align: b.align || 'center' }, 'text-transform: uppercase; letter-spacing: 0.1em;')}>${t}</h4>`
      : b.t === 'h4' ? `<h5${al(b)}>${t}</h5>`
      : b.t === 'tip' ? `<div${al(b, TIP)}>${t}</div>`
      : `<p${al(b)}>${t}</p>`);
    i++;
  }
  if (floating) out.push('<br style="clear: both;">');
  return out.join('\n');
}

// A list from B[i] at `level`, the deeper items inside the item before them (as Moodle's
// editor makes them).
function list(B, i, level) {
  const f = fmtOf(B[i].label), nat = f && NATIVE[f.fmt];
  const tag = f ? 'ol' : 'ul';
  const css = nat ? `list-style-type: ${nat[1]}; text-indent: 0;` : f ? 'list-style-type: none; padding-left: 2.4em; text-indent: 0;' : 'text-indent: 0;';
  let h = `<${tag}${nat ? ` type="${nat[0]}"${f.n > 1 ? ` start="${f.n}"` : ''}` : ''} style="${css}">`;
  let open = false;
  while (i < B.length && B[i].t === 'li') {
    const b = B[i], lv = b.level || 0;
    if (lv < level) break;
    if (lv > level) {
      if (!open) { h += '<li style="list-style-type: none;">'; open = true; }
      const [inner, next] = list(B, i, level + 1); h += inner; i = next; continue;
    }
    const g = fmtOf(b.label);
    if (!!g !== !!f || (f && g.fmt !== f.fmt)) break;   // (another kind of list: a new one)
    if (open) h += '</li>';
    const lab = f && !nat ? `${esc(b.label)}&nbsp; ` : '';
    h += `<li${al(b, f && !nat ? 'text-indent: -1.9em;' : '')}>${lab}${inline(b.text)}`; open = true; i++;
  }
  if (open) h += '</li>';
  return [h + `</${tag}>`, i];
}

// The same as plain text (for places that take no formatting).
export function moodleText(x) {
  return tidyItems(numbered(x)).map((b) => {
    if (b.t === 'table') return '\n' + tableText(b) + '\n';
    if (b.t === 'fig') return '\n' + figureText(b) + '\n';
    const t = plain(b.text).trim();
    if (b.t === 'li') return '    '.repeat(b.level || 0) + (b.label ? b.label + ' ' : '• ') + t;
    if (/^h/.test(b.t)) return '\n' + (b.t === 'h2' ? t.toUpperCase() : t);
    return t;
  }).filter((l, i, a) => l || (i && a[i - 1])).join('\n').trim() + '\n';
}

// On the clipboard as formatted text, with plain text beside it for places that want that.
export async function copyForMoodle(x, o) {
  return putHtml(moodleHtml(x, o), moodleText(x));
}
export async function putHtml(html, text) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })]);
    return true;
  } catch {
    // (Older browsers: copied from a hidden box, which carries the formatting too.)
    const d = document.createElement('div');
    d.contentEditable = 'true'; d.innerHTML = html;
    Object.assign(d.style, { position: 'fixed', left: '-9999px', top: '0', opacity: '0' });
    document.body.append(d);
    const r = document.createRange(); r.selectNodeContents(d);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    const ok = document.execCommand('copy');
    sel.removeAllRanges(); d.remove();
    return ok;
  }
}

// The HTML itself as text, for Moodle's source code view (<> in its editor).
export async function copyMoodleCode(x) {
  return putCode(moodleHtml(x) + '\n');
}
export async function putCode(code) {
  try { await navigator.clipboard.writeText(code); return true; }
  catch {
    const t = document.createElement('textarea'); t.value = code;
    Object.assign(t.style, { position: 'fixed', left: '-9999px', top: '0' });
    document.body.append(t); t.select();
    const ok = document.execCommand('copy'); t.remove(); return ok;
  }
}

// A file holding just that HTML, to upload or to open and copy from.
export function moodleFile(x, name) {
  return `<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<title>${esc(name)}</title>\n</head>\n<body>\n${moodleHtml(x)}\n</body>\n</html>\n`;
}
