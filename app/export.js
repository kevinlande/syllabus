// One assignment on its own: a web page (.html, for eClass or a course site) or, through the
// browser's print dialog, a PDF. The course and term above its title, the instructor and date below.

import { peopleOf, teachers } from './people.js?v=2026-12-23.08';
import { md, esc, plain, fullDate } from './model.js?v=2026-12-23.08';
import { tableHtml } from './table.js?v=2026-12-23.08';
import { figureHtml, numbered, FIG_CSS } from './figure.js?v=2026-12-23.08';

export function blocks(x) {
  return numbered(x).map((b) => html(b).replace(/^<(\w+)( class="\w+")?/, (m) => (b.align && b.align !== 'left' && b.t !== 'li' ? `${m} style="text-align: ${b.align}"` : m))
    .replace('<span>', b.t === 'li' && b.align && b.align !== 'left' ? `<span style="text-align: ${b.align}">` : '<span>')).join('\n');
}
function html(b) {
  {
    if (b.t === 'h2') return `<h2>${md(b.text)}</h2>`;
    if (b.t === 'h3c') return `<h3 class="c">${md(b.text)}</h3>`;
    if (b.t === 'h3') return `<h3>${md(b.text)}</h3>`;
    if (b.t === 'h4') return `<h4>${md(b.text)}</h4>`;
    if (b.t === 'li') return `<div class="li" style="--lv:${Math.min(b.level || 0, 3)}"><span class="lab">${b.label ? esc(b.label) : '•'}</span><span>${md(b.text)}</span></div>`;
    if (b.t === 'tip') return `<div class="tip">${md(b.text)}</div>`;
    if (b.t === 'table') return `<div class="tbw">${tableHtml(b, { cls: 'tb' })}</div>`;
    if (b.t === 'fig') return figureHtml(b);
    return b.text?.trim() ? `<p>${md(b.text)}</p>` : '';
  }
}

const CSS = `${FIG_CSS}
  :root { --ac: #85621a; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #fff; color: #222; font: 16px/1.55 "Iowan Old Style", "Source Serif 4", Georgia, serif; }
  main { max-width: 44em; margin: 0 auto; padding: 48px 24px 64px; }
  .course { font: 600 13px/1.4 -apple-system, "Segoe UI", system-ui, sans-serif; color: var(--ac); letter-spacing: .04em; text-transform: uppercase; margin: 0 0 6px; }
  h1 { font-size: 30px; line-height: 1.2; margin: 0 0 22px; padding-bottom: 10px; border-bottom: 2px solid var(--ac); }
  h2 { font-size: 21px; margin: 28px 0 8px; color: var(--ac); }
  h3 { font-size: 18px; margin: 22px 0 6px; }
  h3.c { text-align: center; letter-spacing: .14em; font-size: 14px; text-transform: uppercase; color: var(--ac); }
  h4 { font-size: 15px; margin: 14px 0 4px; font-variant: small-caps; letter-spacing: .03em; }
  p { margin: 0 0 10px; }
  .li { display: flex; gap: 8px; margin: 0 0 6px calc(var(--lv, 0) * 1.6em + .4em); }
  .li .lab { flex: none; min-width: 1.6em; text-align: right; color: #555; }
  .tip { background: #f7f0de; border-left: 4px solid var(--ac); padding: 10px 14px; margin: 12px 0; border-radius: 4px; }
  a { color: var(--ac); }
  .tbw { overflow-x: auto; margin: 10px 0 16px; }
  table.tb { width: 100%; border-collapse: collapse; font-size: 15px; }
  .tb caption { caption-side: top; text-align: left; font-weight: 700; padding: 0 0 6px; }
  .tb th, .tb td { border-bottom: 1px solid #cccccc; padding: 6px 9px; vertical-align: top; text-align: left; }
  .tb thead th { border-bottom: 2px solid var(--ac); }
  .foot { margin-top: 36px; padding-top: 10px; border-top: 1px solid #ddd; font: 13px/1.5 -apple-system, "Segoe UI", system-ui, sans-serif; color: #666; }
  @page { size: letter; margin: 0.75in; }
  @media print { body { font-size: 11.5pt; } main { max-width: none; padding: 0; } h1 { font-size: 20pt; } h2 { font-size: 14pt; break-after: avoid; } h3, h4 { break-after: avoid; } .tip, .li, .tb tr { break-inside: avoid; } .tbw { overflow: visible; } .tb thead { display: table-header-group; } }
`;

// The file's name: "PHIL 1000 – Paper".
export const exportName = (s, x) => [s.course.code || s.course.title, plain(x.title) || 'Assignment'].filter(Boolean).join(' – ').replace(/[\\/:*?"<>|]+/g, '-');

export function assignmentPage(s, x) {
  const ins = s.offering.instructor || {}, d = s.dated;
  const course = [s.course.code, s.course.title, s.offering.term].filter(Boolean).map(esc).join(' · ');
  const P = peopleOf(s.offering), foot = [P.length > 1 ? esc(teachers(s.offering)) : ins.name && esc(ins.name) + (ins.email ? ` (<a href="mailto:${esc(ins.email)}">${esc(ins.email)}</a>)` : ''), d && fullDate(s.dated)].filter(Boolean).join(' · ');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(exportName(s, x))}</title>
<style>${s.options?.paper === 'a4' ? CSS.replace('size: letter', 'size: A4') : CSS}</style>
</head>
<body>
<main>
${course ? `<p class="course">${course}</p>` : ''}
<h1>${md(x.title || 'Assignment')}</h1>
${blocks(x)}
${foot ? `<p class="foot">${foot}</p>` : ''}
</main>
</body>
</html>
`;
}

export function downloadHtml(s, x) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([assignmentPage(s, x)], { type: 'text/html' }));
  a.download = exportName(s, x) + '.html';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Printed from a frame holding just the assignment: "Save as PDF" in the print dialog. (The page's
// title is the suggested file name, so it's the assignment's while the dialog is open.)
export function printPdf(s, x) {
  document.querySelector('#asgPrint')?.remove();
  const f = document.createElement('iframe');
  f.id = 'asgPrint'; f.title = 'The assignment, for printing'; f.setAttribute('aria-hidden', 'true');
  Object.assign(f.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0', visibility: 'hidden' });
  f.srcdoc = assignmentPage(s, x);
  f.onload = async () => {
    await Promise.all([...f.contentDocument.images].map((m) => m.decode().catch(() => { /* prints without it */ })));
    const was = document.title; document.title = exportName(s, x);
    const back = () => { document.title = was; setTimeout(() => f.remove(), 500); };
    f.contentWindow.addEventListener('afterprint', back, { once: true });
    f.contentWindow.focus(); f.contentWindow.print();
    setTimeout(() => { if (document.title !== was) back(); }, 60000);
  };
  document.body.append(f);
}
