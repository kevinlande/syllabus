// A short look round, one part of the screen at a time. Next and Back, or the arrow keys; Esc ends it.
// Nothing is changed. startTour({ setView }) needs a syllabus open, on a computer.

const STEPS = [
  ['#secList', 'Sections', 'The parts of your syllabus, in the order they print. Click one to edit it; drag it to move it.'],
  ['#edPane', 'The editor', 'The section you chose. Everything saves by itself, and Undo takes back any change.'],
  ['#pagesBox', 'The pages', 'What prints. Click anything here to edit it. Style and Layout, above the pages, change how they look.'],
  ['#left', 'What’s left', 'What’s missing or worth a look. Click an item to go to it.'],
  ['#offBtn', 'Use it again', 'Starts the syllabus for next year, or any other term, from this one, with the dates moved. The old one stays.'],
  ['#webBtn', 'Website', 'Makes a course website from the syllabus. You see it here first; nothing is public until you publish it.'],
  ['#ecBtn', 'eClass or Moodle', 'Copies the syllabus into your course, part by part, and tells you when something you copied has changed.'],
  ['#shareBtn', 'Share', 'Print or save a PDF or a Word document, or one assignment on its own.'],
];
const seen = (e) => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';

export function startTour({ setView }) {
  if (document.querySelector('.tour')) return;
  setView('both');
  const back = document.activeElement, steps = STEPS.filter(([s]) => seen(document.querySelector(s))); if (!steps.length) return;
  const w = document.createElement('div'); w.className = 'tour';
  w.innerHTML = '<div class="tring" aria-hidden="true"></div><div class="tcard" role="dialog" aria-modal="true" aria-labelledby="tourH" aria-describedby="tourP"><p class="tn"></p><h2 id="tourH"></h2><p id="tourP"></p><div class="dlgb"><button type="button" class="lnk" data-t="end">End the tour</button><span class="sp"></span><button type="button" class="b" data-t="back">Back</button><button type="button" class="b pri" data-t="next">Next</button></div></div>';
  document.body.append(w);
  const ring = w.firstChild, card = w.lastChild, q = (s) => card.querySelector(s); let i = 0;
  const place = () => {
    const el = document.querySelector(steps[i][0]); if (!seen(el)) return;
    const r = el.getBoundingClientRect(), t = Math.max(6, r.top - 6), l = Math.max(6, r.left - 6), b = Math.min(innerHeight - 6, r.bottom + 6), g = Math.min(innerWidth - 6, r.right + 6);
    ring.style.cssText = `top:${t}px;left:${l}px;width:${g - l}px;height:${Math.max(20, b - t)}px`;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x = g + 14, y = t; if (x + cw > innerWidth - 8) x = l - cw - 14; if (x < 8) { x = Math.min(innerWidth - cw - 8, Math.max(8, l + 20)); y = b + ch + 14 < innerHeight ? b + 14 : t + 60; }
    card.style.left = x + 'px'; card.style.top = Math.max(8, Math.min(y, innerHeight - ch - 8)) + 'px';
  };
  const show = (n) => { i = n; const [s, h, t] = steps[i]; document.querySelector(s).scrollIntoView({ block: 'nearest' }); q('.tn').textContent = `${i + 1} of ${steps.length}`; q('h2').textContent = h; q('#tourP').textContent = t; q('[data-t="back"]').disabled = !i; q('[data-t="next"]').textContent = i === steps.length - 1 ? 'Done' : 'Next'; place(); q('[data-t="next"]').focus(); };
  const end = () => { w.remove(); removeEventListener('resize', place); document.removeEventListener('keydown', key, true); if (back?.isConnected) back.focus(); };
  const go = (d) => { if (i + d >= steps.length) end(); else if (i + d >= 0) show(i + d); };
  const key = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(e.key === 'ArrowRight' ? 1 : -1); }
    else if (e.key === 'Tab') { const bs = [...card.querySelectorAll('button:not(:disabled)')], k = bs.indexOf(document.activeElement); e.preventDefault(); bs[(k + (e.shiftKey ? -1 : 1) + bs.length) % bs.length].focus(); }
  };
  w.addEventListener('click', (e) => { const t = e.target.closest('[data-t]')?.dataset.t; if (t === 'end') end(); if (t === 'next') go(1); if (t === 'back') go(-1); });
  addEventListener('resize', place); document.addEventListener('keydown', key, true);
  show(0);
}
