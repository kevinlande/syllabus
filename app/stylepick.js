// Choosing the style and colour of the printed syllabus: the panel under "Style", above the pages.
// Each style is shown with this syllabus's own first page in it.

import { STYLES, COLORS, lookOf } from './styles.js?v=2026-12-23.07';
import { render } from './render.js?v=2026-12-23.07';
import { loadFonts } from './fonts.js?v=2026-12-23.07';
import { esc } from './model.js?v=2026-12-23.07';

// The colours as round buttons. attr: the data- attribute they carry; own: the first button's words and value.
export const colorButtons = (attr, on, own) => `<button type="button" class="cdot own" data-${attr}="${own[0]}" aria-pressed="${on === own[0]}">${esc(own[1])}</button>`
  + Object.entries(COLORS).map(([k, x]) => `<button type="button" class="cdot" data-${attr}="${k}" aria-pressed="${on === k}" aria-label="${x.name}" title="${x.name}"><i style="background:${x.c}"></i></button>`).join('');

const seg = (k, name, opts, on) => `<div role="group" aria-label="${name}"><span>${name}</span><div class="seg">${opts.map(([v, t]) => `<button type="button" data-pr="${k}" data-v="${v}" aria-pressed="${v === on}">${t}</button>`).join('')}</div></div>`;

let turn = 0;
export function drawStyles(host, { S, changed, setPrint }) {
  const mine = ++turn, o = S.options;
  host.innerHTML = `<div class="sthead"><h2>Style</h2><button type="button" class="ic" data-close aria-label="Close" title="Close">×</button></div>
    <div class="stgrid">${STYLES.map((x) => `<button type="button" class="stcard" data-style="${x.id}" aria-pressed="${lookOf(o).style === x}"><span class="stpage" aria-hidden="true"></span><b>${esc(x.name)}</b><small>${esc(x.about)}</small></button>`).join('')}</div>
    <div class="clrs" role="group" aria-label="Colour"><span>Colour</span>${colorButtons('color', COLORS[o.color] ? o.color : '', ['', 'The style’s own'])}</div>
    <div class="clrs stpd">${seg('paper', 'Paper', [['letter', 'Letter'], ['a4', 'A4']], o.paper === 'a4' ? 'a4' : 'letter')}${seg('dates', 'Dates', [['mdy', 'Oct 9'], ['dmy', '9 Oct']], o.dates === 'dmy' ? 'dmy' : 'mdy')}</div>
    <p class="hint">The course website follows this, unless you choose another look for it under Website.</p>`;
  const paint = () => {
    for (const b of host.querySelectorAll('[data-style]')) {
      b.setAttribute('aria-pressed', String(b.dataset.style === lookOf(o).style.id));
      const p = b.querySelector('.sheet'), c = COLORS[lookOf({ ...o, style: b.dataset.style }).color];
      if (p) { p.classList.add('clrd'); p.style.setProperty('--pc', c.c); p.style.setProperty('--soft', c.soft); }
    }
    for (const b of host.querySelectorAll('[data-color]')) b.setAttribute('aria-pressed', String(b.dataset.color === (COLORS[o.color] ? o.color : '')));
  };
  host.onclick = (e) => {
    const pr = e.target.closest('[data-pr]');
    if (pr) { const { pr: k, v } = pr.dataset, top = host.scrollTop; if (pr.getAttribute('aria-pressed') === 'true') return; setPrint(k, v); host.scrollTop = top; host.querySelector(`[data-pr="${k}"][data-v="${v}"]`)?.focus({ preventScroll: true }); return; }
    const s = e.target.closest('[data-style]'), c = e.target.closest('[data-color]'); if (!s && !c) return;
    if (s) { if (s.dataset.style === 'standard') delete o.style; else o.style = s.dataset.style; }
    if (c) { if (c.dataset.color) o.color = c.dataset.color; else delete o.color; }
    paint(); changed({ soft: true });
  };
  // the first pages, one style at a time
  (async () => {
    const at = S.sections.findIndex((x) => x.kind === 'schedule' && !x.hidden), s = structuredClone(S);
    s.sections = s.sections.filter((x, i) => (at < 0 ? !['assignment', 'details'].includes(x.kind) : i < at));
    for (const x of STYLES) {
      await loadFonts(x.fonts, JSON.stringify(s)); if (mine !== turn || !host.isConnected) return;
      const off = document.createElement('div'); off.className = 'stoff'; document.body.append(off);
      s.options = { ...o, style: x.id }; let p;
      try { render(s, off); p = off.querySelector('.sheet'); } finally { off.remove(); }
      if (!p) continue;
      p.inert = true; p.classList.remove('over');
      for (const e of [p, ...p.querySelectorAll('[data-sec]')]) { e.classList.remove('hot'); delete e.dataset.sec; }
      host.querySelector(`[data-style="${x.id}"] .stpage`).replaceChildren(p); paint();
      await new Promise((r) => setTimeout(r));
    }
  })();
}
