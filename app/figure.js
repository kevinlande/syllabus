// Figures in the long sections (docs/tables-figures-plan.md): a block kind beside p, li and table.
//
//   { t: 'fig', img: 'i3f9c…',        // the image, kept once per course (images.js)
//     width: 45,                      // % of the text column
//     wrap: 'center' | 'left' | 'right'          on its own line
//         | 'wrap-left' | 'wrap-right',          at that side, the text beside it
//     alt: 'What it shows', deco: true,          // deco: decorative, no description needed
//     caption: 'Figure from Marr' }              // inline Markdown; absent = none, '' = on, empty
//
// figureHtml() writes it for the page, the editor, the HTML file and the website; moodle.js has its
// own (inline styles, no <figure>).

import { md, esc, plain } from './model.js?v=2026-12-23.07';
import { imageOf, refOf, isLost } from './images.js?v=2026-12-23.07';

export const WRAPS = { left: 'Left, on its own line', center: 'Centred, on its own line', right: 'Right, on its own line', 'wrap-left': 'At the left, text beside it', 'wrap-right': 'At the right, text beside it' };
export const wraps = (b) => /^wrap-/.test(b.wrap || '');
export const MINW = 10, WRAPMAX = 70;   // (a wrapped image leaves the text at least 30% of the line)
export const clampW = (w, wrap) => Math.max(MINW, Math.min(/^wrap-/.test(wrap || '') ? WRAPMAX : 100, Math.round(+w) || 50));

export function normFig(b) {
  const wrap = WRAPS[b.wrap] ? b.wrap : 'center', out = { t: 'fig', img: String(b.img || ''), width: clampW(b.width, wrap), wrap };
  if (b.deco) out.deco = true; else if (b.alt?.trim()) out.alt = b.alt.trim();
  if (b.caption != null) out.caption = String(b.caption);
  return out;
}
export const needsAlt = (b) => !b.deco && !b.alt?.trim();
// The description printed with the image: none given, its caption stands in.
export const altOf = (b) => (b.deco ? '' : b.alt?.trim() || plain(b.caption || '').trim() || 'Image');

// A new figure: small images at about their own size, large ones at 60% of the column.
export const newFig = (id) => { const m = imageOf(id); return normFig({ img: id, wrap: 'center', width: m ? Math.min(60, (m.w / 700) * 100) : 60 }); };

// Tall images are held to a height that fits a page, by narrowing them.
export const TALL = 820;
// o.edit: for the editor (its settings on the element, the caption editable); o.src(id): where the
// image is (the website's file), else the image itself.
export function figureHtml(b0, o = {}) {
  const b = normFig(b0), m = imageOf(b.img), src = m && (o.src ? o.src(b.img) : m.src);
  const cap = b.caption?.trim() ? md(b.caption) : '';
  const sz = m || (!isLost(b.img) && refOf(b.img));   // (one still on its way from Drive: its place kept)
  const width = sz ? `min(${b.width}%, ${Math.round((TALL * sz.w) / sz.h)}px)` : b.width + '%';
  const img = m ? `<img src="${esc(src)}" alt="${esc(altOf(b))}" width="${m.w}" height="${m.h}"${o.edit ? ' draggable="false"' : ''}>`
    : sz ? `<span class="nofig wait" role="img" aria-label="${esc(altOf(b))}" style="aspect-ratio: ${sz.w} / ${sz.h}">Getting the image…</span>`
    : `<span class="nofig" role="img" aria-label="Missing image">This image is missing${b.alt ? ': ' + esc(b.alt) : ''}</span>`;
  const data = o.edit ? ` contenteditable="false" tabindex="-1" role="group" aria-label="Figure${b.alt ? ': ' + esc(b.alt) : ''}" data-img="${esc(b.img)}" data-width="${b.width}" data-wrap="${b.wrap}"${b.deco ? ' data-deco="1"' : ''}${b.alt ? ` data-alt="${esc(b.alt)}"` : ''}` : '';
  const capHtml = o.edit ? (b.caption != null ? `<figcaption contenteditable="true" role="textbox" aria-label="Caption">${cap || '<br>'}</figcaption>` : '') : cap ? `<figcaption>${cap}</figcaption>` : '';
  return `<figure class="fg fg-${b.wrap}${o.edit && needsAlt(b) ? ' noalt' : ''}" style="width: ${width}"${data}>${o.edit ? `<span class="fgi">${img}</span>` : img}${capHtml}</figure>`;
}

// With numbering on (x.num), the captions of a section's tables and figures begin "Table 1." and
// "Figure 1.", counted in that section, so "see Table 1" is right on the page, in an assignment's own
// PDF, on the website and in Moodle alike. Those without a caption aren't counted.
export function numbered(x) {
  if (!x.num) return x.blocks || [];
  const n = { table: 0, fig: 0 };
  return (x.blocks || []).map((b) => (n[b.t] == null || b.caption == null ? b : { ...b, caption: `**${b.t === 'fig' ? 'Figure' : 'Table'} ${++n[b.t]}.** ${b.caption}`.trim() }));
}

// As plain text: "[Image: what it shows]" and the caption.
export const figureText = (b) => [b.deco ? '' : `[Image: ${altOf(b)}]`, plain(b.caption || '').trim()].filter(Boolean).join('\n');

// For the HTML file and the website (style.css has the page's and the editor's). On a phone a
// wrapped image goes on a line of its own.
export const FIG_CSS = `
.fg { margin: 14px 0 18px; max-width: 100%; break-inside: avoid; }
.fg img { display: block; width: 100%; height: auto; }
.fg figcaption { font-size: .88em; line-height: 1.4; margin-top: 6px; }
.fg-center { margin-left: auto; margin-right: auto; } .fg-right { margin-left: auto; }
.fg-wrap-left { float: left; margin: 5px 22px 10px 0; } .fg-wrap-right { float: right; margin: 5px 0 10px 22px; }
.tbw, .foot { clear: both; }
@media screen and (max-width: 600px) { .fg-wrap-left, .fg-wrap-right { float: none; width: auto !important; margin: 14px 0 18px; } }
`;
