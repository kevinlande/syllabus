// "Print readings as", in the schedule's Settings: the badges a reading is printed from, in order,
// each in one of its forms, with the text between them. Drag them, or ← → and Delete on one.
//   printForm(s, x)                 the panel's HTML
//   wirePrint(host, s, x, onChange) -> { click, input, key }

import { esc, md, FIELDS, PRINTS, readingText } from './model.js?v=2026-12-22.10';
import { enrich } from './readings.js?v=2026-12-22.10';
import { popup } from './editor.js?v=2026-12-22.10';

const formName = (b) => (FIELDS[b.f].forms.find(([v]) => v === b.v) || FIELDS[b.f].forms[0])[1];
const print = (s) => s.options.schedule.print;
const readingsOf = (x) => x.terms.flatMap((t) => t.weeks.flatMap((w) => w.readings || [])).filter((r) => r.a && r.t && !r.hidden);
const SAMPLE = [{ a: 'Nuñez et al.', al: 'Nuñez, Allen, Gao, Miller Rigoli, Relaford-Doyle & Semenuks', t: 'What happened to cognitive science?', y: 2019, j: 'Nature Human Behaviour', doi: '10.1038/s41562-019-0626-2' }, { a: 'Marr', t: 'Vision', y: 1982, j: 'MIT Press', pp: 'ch. 1' }];

// Two of the course's readings, the ones with the most to show; examples until there are any.
function example(s, x) {
  const l = readingsOf(x), full = (r) => ['j', 'doi', 'al', 'pp'].filter((k) => r[k]).length;
  const best = [...l].sort((a, b) => full(b) - full(a)), two = l.length ? [best[0], best.slice(1).find((r) => r.pp && !best[0].pp) || best[1]].filter(Boolean) : SAMPLE;
  const P = print(s), lacks = P.some((b) => b.f === 'venue') ? l.filter((r) => !r.j).length : 0, nd = P.some((b) => b.f === 'doi') ? l.filter((r) => !r.doi).length : 0;
  const say = [lacks && `${lacks} of ${l.length} have no journal or book yet`, nd && `${nd} of ${l.length} have no DOI yet`].filter(Boolean).join('; ');
  return `${two.map((r) => `<div>${md(readingText(r, P)) || '<span class="note">Nothing: add a badge.</span>'}</div>`).join('')}${say ? `<p class="note">${say}: link them to Linden, or fill them in under a reading’s ⋯ › Details.</p>` : ''}`;
}
export function printForm(s, x) {
  const P = print(s).filter((b) => FIELDS[b.f]), used = new Set(P.map((b) => b.f));
  return `<div class="pa"><div class="pah" id="paH">Print readings as</div>
    <div class="paf" role="group" aria-labelledby="paH">${P.map((b, i) => { const n = FIELDS[b.f].label; return `<span class="tok" draggable="true" data-tok="${i}"><span class="tl" tabindex="0" role="button" data-tl="${i}" aria-label="${n}, ${i + 1} of ${P.length}: left and right arrows move it, Delete removes it">${n}</span>${FIELDS[b.f].forms.length > 1 ? `<button type="button" class="tf" data-act="paform" data-i="${i}" aria-haspopup="menu" aria-label="How ${n} prints: ${esc(formName(b))}">${esc(formName(b))} <span aria-hidden="true">▾</span></button>` : ''}<button type="button" class="tx" data-act="padel" data-i="${i}" aria-label="Don’t print ${n}" title="Take it off">×</button></span>${i < P.length - 1 ? `<input class="tsep" data-sep="${i}" value="${esc(b.after)}" size="${Math.max(1, b.after.length)}" aria-label="Text after ${n}" title="The text between them: click to change it">` : ''}`; }).join('') || '<span class="note">Drag badges here</span>'}</div>
    <div class="pap" role="group" aria-label="Not printed">${Object.entries(FIELDS).filter(([f]) => !used.has(f)).map(([f, y]) => `<button type="button" class="tok pool" draggable="true" data-act="paadd" data-f="${f}" title="Drag it up, or click to add it at the end">+ ${y.label}</button>`).join('') || '<span class="note">Everything is in use.</span>'}</div>
    <div class="note pas">Start from: ${PRINTS.map(([n], i) => `<button type="button" class="lnk" data-act="paset" data-i="${i}">${n}</button>`).join('')}</div>
    <div class="pax">${example(s, x)}</div></div>`;
}

export function wirePrint(host, s, x, onChange) {
  const P = print(s), pa = host.querySelector('.pa');
  // The text between stays in its gap when the badges move; the last has none after it.
  const move = (a, b) => { const t = P.map((y) => y.after), [m] = P.splice(a, 1); P.splice(b, 0, m); P.forEach((y, i) => { y.after = t[i]; }); };
  const tidy = () => P.forEach((y, i) => { if (i === P.length - 1) y.after = ''; else if (!y.after) y.after = ', '; });
  const add = (f, i = P.length) => { P.splice(i, 0, { f, v: FIELDS[f].forms[0][0], after: i < P.length ? ', ' : '' }); tidy(); };
  const drop = (i) => { P.splice(i, 1); tidy(); };
  const badge = (i) => (P.length ? `[data-tl="${Math.max(0, Math.min(i, P.length - 1))}"]` : '[data-act="paadd"]');
  // Drawn at once; then again if Linden had journals or DOIs the readings were missing.
  const done = (focus) => { onChange({ focus }); if (P.some((b) => ['venue', 'doi'].includes(b.f) || b.v === 'all')) enrich(s).then((n) => { if (n) onChange({ soft: true, key: 'enrich' }); if (n) paint(); }).catch(() => { /* no Linden here: printed without */ }); };
  const paint = () => { const e = host.querySelector('.pax'); if (e) e.innerHTML = example(s, x); };

  if (pa) {
    let drag = null;   // { i } a badge that's printed, or { f } one that isn't
    const clear = () => { pa.querySelector('.tcar')?.remove(); pa.querySelector('.pap').classList.remove('over'); };
    const slot = (e) => { const l = [...pa.querySelectorAll('.paf .tok')]; for (let i = 0; i < l.length; i++) { const r = l[i].getBoundingClientRect(); if (e.clientY < r.top || (e.clientY <= r.bottom && e.clientX < r.left + r.width / 2)) return i; } return l.length; };
    const on = (n, f) => pa.addEventListener(n, (e) => { if (n !== 'dragstart' && !drag) return; e.stopPropagation(); f(e); });
    on('dragstart', (e) => { const t = e.target.closest?.('.tok'); if (!t) return; drag = t.dataset.f ? { f: t.dataset.f } : { i: +t.dataset.tok }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); setTimeout(() => t.classList.add('dragging')); });
    on('dragover', (e) => {
      clear(); const f = e.target.closest('.paf');
      if (f) { e.preventDefault(); const l = f.querySelectorAll('.tok'), i = slot(e), c = document.createElement('span'); c.className = 'tcar'; if (l[i]) l[i].before(c); else f.append(c); } else if (e.target.closest('.pap') && drag.i != null) { e.preventDefault(); pa.querySelector('.pap').classList.add('over'); }
    });
    on('dragleave', (e) => { if (!pa.contains(e.relatedTarget)) clear(); });
    on('drop', (e) => {
      const f = e.target.closest('.paf'), i = slot(e), d = drag; clear(); if (!f && !(e.target.closest('.pap') && d.i != null)) return;
      e.preventDefault(); drag = null; let to = i;
      if (!f) { drop(d.i); to = d.i - 1; } else if (d.f) add(d.f, i); else { to = i > d.i ? i - 1 : i; if (to === d.i) return pa.querySelector('.dragging')?.classList.remove('dragging'); move(d.i, to); }
      done(badge(to));
    });
    on('dragend', () => { drag = null; clear(); pa.querySelectorAll('.dragging').forEach((t) => t.classList.remove('dragging')); });
  }
  return {
    paint,
    click(act, b) {
      const i = +b.dataset.i;
      if (act === 'paset') { P.splice(0, P.length, ...PRINTS[i][1].map((y) => ({ ...y }))); done(`[data-act="paset"][data-i="${i}"]`); return true; }
      if (act === 'paadd') { add(b.dataset.f); done(badge(P.length - 1)); return true; }
      if (act === 'padel') { drop(i); done(badge(i - 1)); return true; }
      if (act === 'paform') { popup(b, FIELDS[P[i].f].forms.map(([v, l]) => ({ label: l, on: P[i].v === v, run: () => { P[i].v = v; done(`[data-act="paform"][data-i="${i}"]`); } }))); return true; }
      return false;
    },
    input(el) {
      if (el.dataset.sep == null) return false;
      P[+el.dataset.sep].after = el.value; el.size = Math.max(1, el.value.length); paint(); onChange({ soft: true, key: 'sep:' + el.dataset.sep }); return true;
    },
    key(e) {
      const t = e.target; if (t.dataset?.tl == null) return false; const i = +t.dataset.tl;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const to = i + (e.key === 'ArrowLeft' ? -1 : 1); if (to >= 0 && to < P.length) { move(i, to); done(badge(to)); } return true; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(i); done(badge(i - 1)); return true; }
      return false;
    },
  };
}
