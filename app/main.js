// Syllabus: sections on the left, the chosen section's form in the middle, the printed pages on
// the right (Edit | Both | Page). One file per course (course.js): its offerings, their variants
// and snapshots. Kept in Google Drive when you're signed in (limited access: only files Syllabus
// made), otherwise in this browser.
// D: the course file; S: the syllabus shown (view(D), or a snapshot, read only).
import { importDocx, YORK_SCALE } from './import.js?v=2026-12-21.05';
import { render } from './render.js?v=2026-12-21.05';
import { normalize, esc, newId, DEFAULT_PRINT } from './model.js?v=2026-12-21.05';
import { revealWeek, openWeek } from './schedule.js?v=2026-12-21.05';
import { drawEditor, sectionCount, popup } from './editor.js?v=2026-12-21.05';
import { importTex } from './importtex.js?v=2026-12-21.05';
import { docFrom, view as viewOf, absorb, offeringOf, variantOf, termOf, addVariant, deleteVariant, ownsSection, makeOwn, makeShared, newOffering, addOffering, sortOfferings, takeSnapshot, checksFor } from './course.js?v=2026-12-21.05';
import { makeAuth, makeDrive, store as memo } from './google.js?v=2026-12-21.05';
import { drawSandbox, sandboxDrops, sandboxCount } from './sandbox.js?v=2026-12-21.05';
import { downloadHtml, printPdf, exportName } from './export.js?v=2026-12-21.05';
import { copyForMoodle, copyMoodleCode, moodleFile, moodleImages, hasImages } from './moodle.js?v=2026-12-21.05';
import { drawWebsite, websiteBehind } from './sitepanel.js?v=2026-12-21.05';
import { loadLinden, onNeedLinden, lindenCount, searchLinden, matchEntry, entryOf } from './linden.js?v=2026-12-21.05';
import { withImages } from './images.js?v=2026-12-21.05';
import { zip } from './zip.js?v=2026-12-21.05';
import { makeDriveStorage, makeLocalStorage, fileName, APP_FOLDER } from './storage.js?v=2026-12-21.05';

const $ = (s) => document.querySelector(s);
const cfg = window.SYLLABUS_CONFIG || {};
let D = null, S = null, snap = null, cur = memo.get('section', 'header'), zoom = memo.get('zoom', 'fit'), view = memo.get('view', 'both');
let box = null, auth = null, drive = null, where = '';

// A message, with buttons for what can be done about it ([{ label, run }]); those stay longer, and
// while the pointer or the keyboard is on them. The next change takes them away (toastDone).
function toast(msg, ms, actions = []) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false; t.classList.toggle('acts', !!actions.length);
  for (const a of actions) { const b = document.createElement('button'); b.className = 'b sm'; b.textContent = a.label; b.onclick = () => { toastDone(); a.run(); }; t.append(b); }
  const wait = ms || (actions.length ? 12000 : 4000);
  const go = () => { clearTimeout(toast.t); toast.t = setTimeout(() => { if (t.matches(':hover, :focus-within')) return go(); t.hidden = true; }, wait); };
  go();
}
function toastDone() { const t = $('#toast'); if (t.classList.contains('acts')) { t.hidden = true; t.classList.remove('acts'); t.textContent = ''; } }

// ---- undo ------------------------------------------------------------------------------------
let past = [], future = [], lastJson = '', lastKey = '', lastAt = 0;
function remember(key) {
  const now = Date.now();
  if (!(key && key === lastKey && now - lastAt < 1500)) { past.push(lastJson); if (past.length > 200) past.shift(); }
  future = []; lastKey = key || ''; lastAt = now; lastJson = JSON.stringify(D);
  $('#undoBtn').disabled = !past.length;
}
function undo(redo) {
  const from = redo ? future : past, to = redo ? past : future;
  if (!from.length) return;
  toastDone();
  to.push(JSON.stringify(D)); D = docFrom(JSON.parse(from.pop())); S = viewOf(D); lastJson = JSON.stringify(D); lastKey = '';
  $('#undoBtn').disabled = !past.length;
  if (!S.sections.some((x) => x.id === cur)) cur = 'header';
  drawAll(); saveSoon();
}
const resetUndo = () => { past = []; future = []; lastJson = JSON.stringify(D); $('#undoBtn').disabled = true; };

// ---- changes ---------------------------------------------------------------------------------
// After every edit: undo, the pages (soon), and saving (a little later).
function changed(o = {}) {
  if (snap) return;
  if (!o.look) toastDone();
  if (o.visit) return visit(o);
  if (o.focus && !o.soft) revealWeek(o.focus, S.sections.find((x) => x.id === cur));
  if (o.toast) toast(o.toast, 0, [...(o.undo ? [{ label: 'Undo', run: () => { if (o.undoTo) { cur = o.undoTo; memo.set('section', cur); } undo(); if (o.undo !== true && !$('#edPane').querySelector(o.undo)) { revealWeek(o.undo, S.sections.find((x) => x.id === cur)); drawEditorPane(); } focusIn(o.undo === true ? null : o.undo); } }] : []), ...(o.actions || [])]);
  if (o.look) { const sc = $('#edPane').scrollTop; drawEditorPane(); $('#edPane').scrollTop = sc; focusIn(o.focus, o.caret); return; }   // (a note opened or closed)
  absorb(D, S);
  if (o.fresh) S = viewOf(D);   // (the doc changed under the view: variants, offerings)
  remember(o.key);
  if (o.removed) cur = 'header';
  if (o.go) { cur = o.go; memo.set('section', cur); visited = o.row || ''; }
  if (!o.soft) { const sc = $('#edPane').scrollTop; drawEditorPane(); $("#edPane").scrollTop = o.go ? 0 : sc; focusIn(o.focus, o.caret); if (o.flash) $('#edPane').querySelector(o.flash)?.classList.add('flash'); }
  if (!o.quiet && !(o.soft && o.key && /\.note$/.test(o.key))) drawSandboxPane();
  if (webOpen && !(o.key && o.key.startsWith('site.'))) drawWebPane();
  webDot();
  sidebar();
  clearTimeout(changed.t); changed.t = setTimeout(drawPages, o.soft ? 350 : 0);
  saveSoon();
}

// From an assignment in the table to its instructions, and back to it: nothing changes.
let visited = '';   // the row it was opened from
function visit({ visit: id, block, from, row }) {
  if (!from) visited = row || '';
  choose(id, () => {
    if (from) { focusIn(visited && $('#edPane').querySelector(visited) ? visited : '[data-act="aset"]'); visited = ''; return; }
    const e = $('#edPane').querySelector(block >= 0 ? `.rte [data-bi="${block}"]` : '.ehead'); if (!e) return;
    if (block >= 0) { e.scrollIntoView({ block: 'center' }); e.classList.add('flash'); setTimeout(() => e.classList.remove('flash'), 1400); }
    $('#edPane').querySelector('[data-act="aback"]')?.focus({ preventScroll: true });
  });
}

function focusIn(sel, caret) {
  if (!sel) return;
  const el = $('#edPane').querySelector(sel);
  const f = el?.matches('button,input,textarea,select,a,.rte,[tabindex]') ? el : el?.querySelector('input,textarea,select');
  if (!f) return;
  f.focus({ preventScroll: true });
  if (caret != null && f.setSelectionRange) try { f.setSelectionRange(caret, caret); } catch { /* not a text field */ }
  const r = f.getBoundingClientRect(), p = $('#edPane').getBoundingClientRect();
  if (r.top < p.top + 40 || r.bottom > p.bottom - 40) f.scrollIntoView({ block: 'center' });
}

// ---- the website panel (in place of the editor and the pages) ---------------------------------
let webOpen = false;
function drawWebPane() {
  const show = !!(S && webOpen);
  document.body.classList.toggle('web', show);
  $('#webPane').hidden = !show;
  $('#webBtn').disabled = !S; $('#webBtn').setAttribute('aria-pressed', String(show));
  if (!show) { $('#webPane').innerHTML = ''; return; }
  drawWebsite($('#webPane'), { S, changed, toast, close: () => setWeb(false), lookup: (k) => entryOf(k), onStatus: webDot });
  // (Linden's library gives the readings their journals and DOIs: loaded once, then drawn again)
  if (!lindenTried && !lindenCount() && lindenCan()) {
    lindenTried = true; lindenLoad().then(() => { if (webOpen) drawWebPane(); }).catch(() => { /* the readings print as typed */ });
  }
}
// The Website button's dot: the published website is behind the syllabus.
function webDot() {
  clearTimeout(webDot.t);
  webDot.t = setTimeout(() => {
    const b = $('#webBtn'), behind = !!(S && !snap && websiteBehind(S, (k) => entryOf(k)));
    b.classList.toggle('dotted', behind);
    b.title = behind ? 'The website has changes not yet published' : 'A course website made from this syllabus';
    b.setAttribute('aria-label', behind ? 'Website (changes not yet published)' : 'Website');
  }, 800);
}
function setWeb(v) { webOpen = v; drawWebPane(); if (!v) { if (drawPages.later) { drawPages.later = false; drawPages(); } else fitZoom(); $('#webBtn').focus(); } }
$('#webBtn').addEventListener('click', () => { if (S) setWeb(!webOpen); });

// ---- the readings sandbox ----------------------------------------------------------------------
let lindenTried = false;
const lindenCan = () => box?.kind === 'drive' || new URLSearchParams(location.search).has('linden');
let lindenAsk = null;   // (asked for by a reading's field: once, and again a minute after it failed)
onNeedLinden(() => { if (!lindenCan()) return Promise.reject(new Error('Not signed in.')); lindenTried = true; return lindenAsk ??= lindenLoad().catch((e) => { setTimeout(() => { lindenAsk = null; }, 60000); throw e; }); });
// Open when asked for; until then, only when there's something in it.
const sbOpen = () => memo.get('sandbox', null) ?? sandboxCount(S) > 0;
const schedOf = () => S?.sections.find((x) => x.id === cur && x.kind === 'schedule') || null;
function lindenLoad() {
  const url = new URLSearchParams(location.search).get('linden');
  if (url && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^\/[\w./-]+$/.test(url)) return loadLinden({ url });
  if (box?.kind !== 'drive') return Promise.reject(new Error('Sign in with Google (top right) to search your Linden library.'));
  return loadLinden({ drive });
}
function drawSandboxPane() {
  const sched = schedOf(), show = !!(S && !snap && sched && sbOpen() && S.pool && view !== 'page');
  document.body.classList.toggle('has-sb', show);
  $('#sbPane').hidden = !show;
  const b = $('#sbBtn'); b.disabled = !S || !!snap; b.setAttribute('aria-pressed', String(!!(sched && sbOpen())));
  b.textContent = 'Readings sandbox' + (sandboxCount(S) ? ` (${sandboxCount(S)})` : '');
  if (!show) return;
  const ctx = { S, sched, changed, toast, close: () => { memo.set('sandbox', false); drawSandboxPane(); },
    linden: { count: lindenCount, search: searchLinden, match: matchEntry, load: lindenLoad } };
  drawSandbox($('#sbPane'), ctx);
  // Linden's library, once, in the background (signed in, or a test library on this computer).
  if (!lindenTried && !lindenCount() && lindenCan()) {
    lindenTried = true; lindenLoad().then(() => { if (!$('#sbPane').hidden) drawSandbox($('#sbPane'), ctx); }).catch(() => { /* offered again in the sandbox */ });
  }
}
$('#sbBtn').addEventListener('click', () => {
  if (!S) return;
  const sched = S.sections.find((x) => x.kind === 'schedule');
  if (!sched) { toast('Add a schedule section first.'); return; }
  if (cur !== sched.id) { memo.set('sandbox', true); choose(sched.id); if (view === 'page') setView('both'); return; }
  memo.set('sandbox', !sbOpen()); drawSandboxPane();
});
sandboxDrops($('#edPane'));

// The editor's width: its right edge dragged (or the handle focused and ← →), kept for next time.
{
  const sp = $('#edSplit'), MIN = 340;
  const max = () => Math.max(MIN, innerWidth - $('.side').offsetWidth - ($('#sbPane').hidden ? 0 : $('#sbPane').offsetWidth) - 320);
  const set = (w, save = true) => {
    if (w == null) { document.body.style.removeProperty('--edw'); if (save) memo.set('edw', null); }
    else { w = Math.round(Math.min(max(), Math.max(MIN, w))); document.body.style.setProperty('--edw', w + 'px'); if (save) memo.set('edw', w); }
    const now = $('#edPane').offsetWidth;
    sp.setAttribute('aria-valuenow', now); sp.setAttribute('aria-valuemin', MIN); sp.setAttribute('aria-valuemax', max()); sp.setAttribute('aria-valuetext', `${now} pixels`);
    clearTimeout(set.t); set.t = setTimeout(fitZoom, 60);
  };
  if (memo.get('edw', null)) set(memo.get('edw'), false);
  sp.addEventListener('pointerdown', (e) => {
    e.preventDefault(); sp.setPointerCapture(e.pointerId); document.body.classList.add('sizing');
    const left = $('#edPane').getBoundingClientRect().left;
    const move = (ev) => set(ev.clientX - left);
    const up = () => { document.body.classList.remove('sizing'); sp.removeEventListener('pointermove', move); sp.removeEventListener('pointerup', up); sp.removeEventListener('pointercancel', up); };
    sp.addEventListener('pointermove', move); sp.addEventListener('pointerup', up); sp.addEventListener('pointercancel', up);
  });
  sp.addEventListener('dblclick', () => set(null));
  sp.addEventListener('keydown', (e) => {
    const w = $('#edPane').offsetWidth, step = e.shiftKey ? 80 : 20;
    if (e.key === 'ArrowLeft') { e.preventDefault(); set(w - step); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); set(w + step); }
    else if (e.key === 'Home') { e.preventDefault(); set(MIN); }
    else if (e.key === 'End') { e.preventDefault(); set(max()); }
    else if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); set(null); }
  });
  addEventListener('resize', () => { if (memo.get('edw', null)) set(memo.get('edw'), false); });
}
// One assignment on its own, as PDF or HTML (the buttons at the top of its form).
$('#edPane').addEventListener('click', (e) => {
  const b = e.target.closest('[data-act="export"]'); if (!b || !S) return;
  const x = S.sections.find((y) => y.id === cur && y.kind === 'assignment'); if (!x) return;
  if (b.dataset.as === 'moodle') return popup(b, [
    { label: 'Copy for Moodle', run: async () => toast(await copyForMoodle(x)
      ? `Copied. In Moodle, click in the editor where it goes (for example, an Assignment’s Description) and paste. The title isn’t included: Moodle shows the activity’s name.`
      : 'Couldn’t copy here. Try Download for Moodle instead.', 9000) },
    ...(hasImages(x) ? [{ label: 'Copy without images, and download them', run: async () => {
      const ok = await copyForMoodle(x, { named: true }), name = exportName(S, x) + ' images';
      saveBlob(new Blob([zip(moodleImages(x).map((f) => ({ ...f, name: name + '/' + f.name })))], { type: 'application/zip' }), name + '.zip');
      toast(ok ? 'Copied, with a marked place for each image, and saved the images in your Downloads. In Moodle, put each one in with the image button.' : 'Saved the images in your Downloads, but couldn’t copy the text here.', 10000);
    } }] : []),
    { label: 'Copy HTML code (for Moodle’s source view)', run: async () => toast(await copyMoodleCode(x)
      ? 'Copied the HTML code. In Moodle’s editor, open the source code view (the <> button, or Tools › Source code), paste, then save.'
      : 'Couldn’t copy here. Try Download for Moodle instead.', 9000) },
    { label: 'Download for Moodle (.html)', run: () => {
      const a = document.createElement('a'), name = exportName(S, x);
      a.href = URL.createObjectURL(new Blob([moodleFile(x, name)], { type: 'text/html' })); a.download = name + ' (Moodle).html';
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      toast('Saved in your Downloads. Open it in a browser and copy, or upload it in Moodle as a File.', 7000);
    } },
  ]);
  if (b.dataset.as === 'html') { downloadHtml(S, x); toast(`Saved “${x.title}” as a web page (.html) in your Downloads.`); }
  else { printPdf(S, x); toast('In the print dialog, choose “Save as PDF”.', 6000); }
});

// ---- saving ----------------------------------------------------------------------------------
let saveT = null, saving = null, dirty = false;
const savedText = (t, cls = '') => { const e = $('#saved'); e.textContent = t; e.className = 'saved ' + cls; };
function saveSoon() { dirty = true; savedText('Edited'); clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); }
async function saveNow(force) {
  if (!D || !box) return;
  if (saving) { await saving; if (!dirty) return; }
  clearTimeout(saveT); dirty = false;
  savedText('Saving…');
  saving = (async () => {
    try { const r = await box.save(D, force); where = r.where; savedText(box.kind === 'drive' ? 'Saved in Drive' : 'Saved in this browser', 'ok'); $('#saved').title = where; }
    catch (e) {
      if (e.conflict) { dirty = true; savedText('Not saved', 'warn'); conflict(e); }
      else { dirty = true; savedText('Not saved', 'warn'); $('#saved').title = e.message; console.error(e); saveT = setTimeout(saveNow, 15000); }
    }
  })();
  await saving; saving = null;
}
window.addEventListener('beforeunload', (e) => { if (dirty) { saveNow(); e.preventDefault(); } });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && dirty) saveNow(); });

function conflict(e) {
  dialog(`<h2 id="dlgH">Changed somewhere else</h2><p>${esc(e.message)} Which copy should Syllabus keep?</p>
    <div class="dlgb"><button class="b" data-x="theirs">Use the copy in Drive</button><button class="b pri" data-x="mine">Keep mine</button></div>`, (x) => {
    if (x === 'mine') saveNow(true);
    if (x === 'theirs') { D = docFrom(e.theirs); S = viewOf(D); snap = null; resetUndo(); dirty = false; drawAll(); saveNow(true); }
  });
}

// ---- a small dialog --------------------------------------------------------------------------
function dialog(html, onPick) {
  const bg = $('#sheet'), d = bg.querySelector('.dlg'), back = document.activeElement;
  d.innerHTML = html; bg.hidden = false;
  (d.querySelector('.pri') || d.querySelector('button'))?.focus();
  const close = (x) => { bg.hidden = true; d.onclick = null; document.removeEventListener('keydown', key, true); back?.focus?.(); onPick?.(x); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
  d.onclick = (e) => { const b = e.target.closest('[data-x]'); if (b) close(b.dataset.x); };
  document.addEventListener('keydown', key, true);
}

// A dialog asking for a name: resolves to the text, or null.
function askName(title, label, value = '', ok = 'OK', note = '') {
  return new Promise((done) => {
    dialog(`<h2 id="dlgH">${esc(title)}</h2>${note ? `<p>${note}</p>` : ''}<label class="fld"><span>${esc(label)}</span><input id="askIn" value="${esc(value)}"></label>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b pri" data-x="ok">${esc(ok)}</button></div>`, (x) => done(x === 'ok' ? askName.v.trim() || null : null));
    const i = $('#askIn'); i.focus(); i.select(); askName.v = i.value;
    i.oninput = () => { askName.v = i.value; };
    i.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#sheet [data-x="ok"]').click(); } };
  });
}

// ---- drawing ---------------------------------------------------------------------------------
function setView(v) {
  if (webOpen) setWeb(false);
  view = v; memo.set('view', v);
  document.body.classList.remove('v-edit', 'v-both', 'v-page'); document.body.classList.add('v-' + v);
  for (const b of document.querySelectorAll('#viewSeg button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  fitZoom();
  if (S) drawSandboxPane();
}
function drawAll() {
  const has = !!S;
  toastDone();
  $('#empty').hidden = has; $('#pagesBox').hidden = !has; $('#ptools').hidden = !has;
  document.body.classList.toggle('none', !has);
  $('#printBtn').disabled = !has;
  crumbs();
  document.title = has ? `${S.course.code || S.course.title || "Untitled"} — Syllabus` : "Syllabus";
  $('#emptyWhere').textContent = box?.kind === 'drive' ? `Kept in your Google Drive, in “${APP_FOLDER}”.` : 'Kept in this browser. Sign in with Google to keep your syllabi in Drive.';
  sidebar(); drawEditorPane(); drawSandboxPane(); drawPages(); drawWebPane(); webDot();
}
function drawEditorPane() {
  if (!S) { $('#edPane').innerHTML = ''; return; }
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  drawEditor($('#edPane'), S, cur, changed, v && {
    name: v.name, owns: ownsSection(D, cur),
    setOwn: (own) => { (own ? makeOwn : makeShared)(D, cur); S = viewOf(D); remember(); drawAll(); saveSoon(); },
  });
}
async function drawPages() {
  if (!S) { $('#pages').innerHTML = ''; return; }
  if (webOpen) { drawPages.later = true; return; }   // (hidden behind the website panel: measured when it closes)
  await document.fonts.ready;
  const top = $('#pagesWrap').scrollTop;
  const r = render(S, $('#pages'));
  fitZoom(); $('#pagesWrap').scrollTop = top;
  markCurrent();
  $('#status').innerHTML = `${r.pages} page${r.pages === 1 ? '' : 's'}.<br>` + (r.over
    ? `<span class="warn">Page 1 runs over by about ${Math.max(1, Math.round(r.over / 15))} line${r.over > 22 ? 's' : ''}.</span> Hide a section or shorten the text.`
    : '<span class="ok">Page 1 fits.</span>');
  crumbs();
}
// The bar: course ▾ › offering ▾ › variant tabs; a snapshot's banner.
function crumbs() {
  const has = !!S;
  $('#crumb').textContent = has ? (D.course.code || D.course.title || 'Untitled course') : 'No syllabus';
  $('#offWrap').hidden = !has;
  if (!has) { $('#varTabs').hidden = true; $('#snapBar').hidden = true; document.body.classList.remove('snapping'); return; }
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  $('#offName').textContent = termOf(off) + (D.offerings.length > 1 ? ` (${D.offerings.indexOf(off) + 1} of ${D.offerings.length})` : '');
  $('#varTabs').hidden = !off.variants.length || !!snap;
  $('#varTabs').innerHTML = off.variants.map((x) => `<button data-v="${esc(x.id)}" aria-pressed="${x === v}" title="Variant ${esc(x.name)}">${esc(x.name)}</button>`).join('') + '<button data-v="+" aria-label="Add a variant" title="Add a variant">+</button>';
  document.body.classList.toggle('snapping', !!snap);
  $('#snapBar').hidden = !snap;
  if (snap) $('#snapBar').innerHTML = `<span><b>Snapshot</b> “${esc(snap.name)}”, ${esc(snap.date)}${snap.variant ? ` (${esc(snap.variant)})` : ''}: as handed out, read only.</span>
    <button class="b sm" data-s="json">Download .json</button><button class="b sm danger" data-s="del">Delete snapshot</button><button class="b sm pri" data-s="back">Back to editing</button>`;
}
// The pages' size: as chosen, or (Fit) as wide as the pane has room for, up to full size.
let scale = 0, printing = false;
function fitZoom() {
  const wrap = $('#pagesWrap'), inner = $('#pages'), b = $('#pagesBox');
  for (const x of document.querySelectorAll('#zoomSeg button')) x.setAttribute('aria-pressed', String(x.dataset.z === String(zoom)));
  if (printing || !wrap.clientWidth || !inner.offsetWidth) return;
  const z = zoom === 'fit' ? Math.max(0.3, Math.min(1, (wrap.clientWidth - 40) / inner.offsetWidth)) : zoom;
  const top = wrap.scrollTop, was = scale; scale = z;
  inner.style.transform = `scale(${z})`;
  b.style.height = inner.offsetHeight * z + 'px'; b.style.width = inner.offsetWidth * z + 'px';
  if (was && was !== z) wrap.scrollTop = top * z / was;   // (the same place on the page)
}
new ResizeObserver(() => fitZoom()).observe($('#pagesWrap'));
const markCurrent = () => document.querySelectorAll('#pages .hot').forEach((e) => e.classList.toggle('cur', e.dataset.sec === cur && view === 'both'));

const EYE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const GRIP = '<svg width="10" height="14" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></g></svg>';
function sidebar() {
  const list = $('#secList');
  $('#addSecBtn').disabled = !S;
  if (!S) { list.innerHTML = '<p class="note">Nothing yet.</p>'; $('#notes').innerHTML = ''; return; }
  list.innerHTML = S.sections.map((x, i) => `<div class="nv ${x.hidden ? 'hid' : ''} ${x.id === cur ? 'on' : ''}" role="listitem" data-sec="${esc(x.id)}" data-i="${i}">
    ${x.kind === 'header' ? '<span class="gsp"></span>' : `<button class="grip" draggable="true" data-sgrip aria-label="Move ${esc(x.title)} (drag, or ↑ ↓)" title="Drag to move (or ↑ ↓)">${GRIP}</button>`}
    <button class="t" data-go="${esc(x.id)}" ${x.id === cur ? 'aria-current="true"' : ''}>${esc(x.kind === 'header' ? 'Course and instructor' : x.title || 'Untitled')}</button>
    <span class="cnt">${sectionCount(x) || ''}</span>
    <button class="eye" data-eye="${esc(x.id)}" aria-pressed="${!x.hidden}" aria-label="${x.hidden ? 'Show' : 'Hide'} ${esc(x.title)} on the page" title="${x.hidden ? 'Show' : 'Hide'} on the page">${x.hidden ? EYE_OFF : EYE}</button></div>`).join('');
  const notes = S.importNotes || [];
  $('#notes').innerHTML = notes.length ? `<div class="lbl">From the import</div><ul class="inotes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
}
function choose(id, then) {
  cur = id; memo.set('section', id);
  sidebar(); drawEditorPane(); drawSandboxPane(); markCurrent();
  $('#edPane').scrollTop = 0;
  then?.();
}

// sidebar: choose, show/hide, drag or ↑/↓ to move
$('#secList').addEventListener('click', (e) => {
  const eye = e.target.closest('[data-eye]');
  if (eye) { const x = S.sections.find((y) => y.id === eye.dataset.eye); x.hidden = !x.hidden; changed({}); return; }
  const go = e.target.closest('[data-go]');
  if (go) {
    choose(go.dataset.go);
    if (view === 'edit') setView('both');
    const el = document.querySelector(`#pages [data-sec="${CSS.escape(go.dataset.go)}"]`);
    if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
});
function moveSection(from, to) {
  if (to < 1 || to >= S.sections.length || from === to) return;   // the header stays first
  S.sections.splice(to, 0, ...S.sections.splice(from, 1)); changed({ soft: true });
  document.querySelector(`#secList [data-i="${to}"] [data-sgrip]`)?.focus();
}
let sdrag = null;
$('#secList').addEventListener('dragstart', (e) => { const g = e.target.closest('[data-sgrip]'); if (!g) return; sdrag = g.closest('.nv'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); try { e.dataTransfer.setDragImage(sdrag, 10, 14); } catch { /* fine */ } sdrag.classList.add('dragging'); });
const sTarget = (e) => { const r = e.target.closest('.nv'); if (!sdrag || !r || r === sdrag) return null; const b = r.getBoundingClientRect(); return { r, after: e.clientY > b.top + b.height / 2 }; };
$('#secList').addEventListener('dragover', (e) => { const t = sTarget(e); document.querySelectorAll('#secList .dropa,#secList .dropb').forEach((x) => x.classList.remove('dropa', 'dropb')); if (!t) return; e.preventDefault(); t.r.classList.add(t.after ? 'dropa' : 'dropb'); });
$('#secList').addEventListener('drop', (e) => { const t = sTarget(e); if (!t) return; e.preventDefault(); const from = +sdrag.dataset.i; let to = +t.r.dataset.i + (t.after ? 1 : 0); if (to > from) to--; moveSection(from, to); });
$('#secList').addEventListener('dragend', () => { sdrag?.classList.remove('dragging'); sdrag = null; document.querySelectorAll('#secList .dropa,#secList .dropb').forEach((x) => x.classList.remove('dropa', 'dropb')); });
$('#secList').addEventListener('keydown', (e) => { const g = e.target.closest('[data-sgrip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); const i = +g.closest('.nv').dataset.i; moveSection(i, i + (e.key === 'ArrowUp' ? -1 : 1)); });

// the page: a click chooses what was clicked (a week, a paragraph) in the editor
$('#pages').addEventListener('click', (e) => {
  const hit = e.target.closest('[data-sec]'); if (!hit || e.target.closest('a')) return;
  const w = e.target.closest('[data-w]'), b = e.target.closest('[data-i]'), a = e.target.closest('[data-a]');
  if (w) openWeek(S.sections.find((x) => x.id === hit.dataset.sec), w.dataset.w);
  choose(hit.dataset.sec, () => {
    if (view === 'page') return;
    let row = null;
    if (w) { const [ti, wi] = w.dataset.w.split('.'); row = $('#edPane').querySelector(`[data-l="terms.${ti}.weeks"][data-i="${wi}"]`); }
    else if (a) { const [g, i] = a.dataset.a.split('.'); row = $('#edPane').querySelector(`[data-l="groups.${g}.items"][data-i="${i}"]`); }
    else if (b && b.dataset.sec === hit.dataset.sec) row = $('#edPane').querySelector(`[data-l="blocks"][data-i="${b.dataset.i}"], .rte [data-bi="${b.dataset.i}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1400);
    if (row.nodeName === 'FIGURE') { row.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (row.closest('.rte')) { const ed = row.closest('.rte'); ed.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(row); r.collapse(true); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    else (row.querySelector('.wf [data-p$=".topic"], .wf [data-p$=".speaker"]') || row.querySelector('textarea,input'))?.focus({ preventScroll: true });
  });
});

// adding a section
const NEW = {
  text: ['Text', () => ({ kind: 'text', title: 'Text', text: '' })],
  list: ['List', () => ({ kind: 'list', title: 'Learning objectives', items: [''] })],
  policies: ['Policies', () => ({ kind: 'policies', title: 'Course policies', items: [{ title: '', text: '' }] })],
  assignments: ['Assignments table', () => ({ kind: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: [] }] })],
  schedule: ['Schedule', () => ({ kind: 'schedule', title: 'Tentative schedule', lede: '', terms: [{ name: 'Fall Term', weeks: [] }] })],
  scale: ['Grading scale', () => ({ kind: 'scale', title: 'Grading scale', text: '', rows: YORK_SCALE.map((r) => [...r]) })],
  assignment: ['Assignment instructions', () => ({ kind: 'assignment', title: 'New assignment', blocks: [{ t: 'p', text: '' }] })],
  details: ['Text with headings', () => ({ kind: 'details', title: 'More information', blocks: [{ t: 'p', text: '' }] })],
};
function menu(btn, m, items, onPick) {
  if (!m.hidden) { m.hidden = true; btn.setAttribute('aria-expanded', 'false'); return; }
  m.innerHTML = items.map((it) => it === '-' ? '<hr>' : it.head ? `<div class="mh">${esc(it.head)}</div>` : `<button role="menuitem" data-k="${esc(it.k)}" ${it.on ? 'aria-checked="true" class="on"' : ''} ${it.danger ? 'class="danger"' : ''}>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('');
  m.hidden = false; btn.setAttribute('aria-expanded', 'true');
  m.querySelector('button')?.focus();
  const close = () => { m.hidden = true; btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); };
  const out = (e) => { if (!m.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(); };
  const key = (e) => {
    if (e.key === 'Escape') { close(); btn.focus(); }
    if (/^Arrow(Up|Down)$/.test(e.key)) { e.preventDefault(); const bs = [...m.querySelectorAll('button')], i = bs.indexOf(document.activeElement); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); }
  };
  document.addEventListener('pointerdown', out, true); document.addEventListener('keydown', key, true);
  m.onclick = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; close(); onPick(b.dataset.k); };
}
$('#addSecBtn').addEventListener('click', () => menu($('#addSecBtn'), $('#addSecMenu'), Object.entries(NEW).map(([k, [label]]) => ({ k, label })), (k) => {
  const x = NEW[k][1](); x.id = newId(S, k); x.hidden = false;
  const at = S.sections.findIndex((y) => y.id === cur);
  S.sections.splice(at + 1, 0, x); cur = x.id; changed({});
}));

// ---- syllabi: open, import, blank, delete ---------------------------------------------------
function blankSyllabus() {
  const y = new Date().getMonth() >= 6 ? new Date().getFullYear() : new Date().getFullYear() - 1;
  return normalize({ v: 1, dated: new Date().toISOString().slice(0, 10), course: { code: '', title: '', institution: 'York University' },
    offering: { term: `Fall ${y}`, startYear: y, fullYear: false, website: '', instructor: { name: '', email: '', office: '' }, meetings: { time: '', room: '' } },
    sections: [{ id: 'header', kind: 'header', title: 'Header' }, { id: 'description', kind: 'text', title: 'Course description', text: '' },
      { id: 'objectives', kind: 'list', title: 'Learning objectives', items: [''] }, NEW.assignments[1](), NEW.policies[1](), NEW.schedule[1](), NEW.scale[1](), { ...NEW.assignment[1](), id: 'a-paper', title: 'Paper' }]
      .map((x) => ({ id: x.id || x.kind, ...x })),
    options: { schedule: { weeks: 'term', print: DEFAULT_PRINT.map((p) => ({ ...p })) } } });
}
const savedOk = () => savedText(box.kind === 'drive' ? 'Saved in Drive' : 'Saved in this browser', 'ok');
// A syllabus just imported or started: a course of its own, or another offering of a course
// already here (same code).
async function adopt(s, msg) {
  if (dirty) await saveNow();
  let files = [];
  try { files = await box.list(); } catch { /* just a new course */ }
  const code = s.course.code || s.course.title, same = code && (files.find((f) => f.name === code) || files.find((f) => f.name.startsWith(code + ' ')));
  let into = null;
  if (same) {
    into = await new Promise((done) => dialog(`<h2 id="dlgH">Another offering of ${esc(code)}?</h2>
      <p>You already have ${esc(code)}. Add “${esc(s.offering.term || 'this syllabus')}” to it as another offering (year or term), or keep it as a course of its own?</p>
      <div class="dlgb"><button class="b" data-x="new">A course of its own</button><button class="b pri" data-x="add">Add to ${esc(code)}</button></div>`, done));
    if (into === null) return;
  }
  snap = null; cur = 'header';
  try {
    if (into === 'add') {
      const r = await box.open(same.id); D = docFrom(r.s);
      addOffering(D, s); sortOfferings(D); S = viewOf(D); resetUndo();
      const r2 = await box.save(D); where = r2.where;
    } else {
      D = docFrom(s); S = viewOf(D); resetUndo();
      const r = await box.create(D); where = r.where;
    }
    savedOk();
  } catch (e) { savedText('Not saved', 'warn'); toast('Couldn’t save it: ' + e.message); }
  drawAll(); if (msg) toast(msg, 6000);
}
async function openFile(file) {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let s;
    if (/\.tex$/i.test(file.name)) s = importTex(new TextDecoder().decode(bytes));
    else if (/\.json$/i.test(file.name) || bytes[0] === 0x7b) {
      const j = JSON.parse(new TextDecoder().decode(bytes));
      s = j.v === 2 ? viewOf(docFrom(j)) : normalize(j);
      if (j.v === 2) { if (dirty) await saveNow(); D = docFrom(j); S = viewOf(D); snap = null; cur = 'header'; resetUndo(); const r = await box.create(D); where = r.where; savedOk(); drawAll(); toast(`Opened ${file.name}: ${D.offerings.length} offering${D.offerings.length === 1 ? '' : 's'}.`); return; }
    } else s = await importDocx(bytes);
    if (!s.course || !s.sections) throw new Error('not a syllabus');
    const weeks = (s.sections.find((x) => x.kind === 'schedule')?.terms || []).reduce((a, t) => a + t.weeks.length, 0);
    await adopt(s, `Imported ${file.name}: ${s.sections.length} sections${weeks ? `, ${weeks} weeks` : ''}.`);
  } catch (err) { console.error(err); toast(`Couldn’t read ${file.name}: ${err.message}`); }
}
async function openId(id) {
  if (dirty) await saveNow();
  let old = false;
  try { const r = await box.open(id); old = r && r.s.v !== 2; D = r ? docFrom(r.s) : null; S = D ? viewOf(D) : null; where = r?.where || ''; }
  catch (e) { toast('Couldn’t open it: ' + e.message); return; }
  snap = null;
  if (old) setTimeout(saveSoon, 0);   // a stage-2 file: saved as a course file (and renamed)
  if (S && !S.sections.some((x) => x.id === cur)) cur = 'header';
  resetUndo(); savedText(S ? (box.kind === 'drive' ? 'In Drive' : 'In this browser') : ''); drawAll();
}
const pick = () => $('#fileIn').click();
$('#emptyImport').addEventListener('click', pick);
$('#emptyBlank').addEventListener('click', () => adopt(blankSyllabus(), 'A blank syllabus: start with the course and instructor.'));
$('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
$('#openBtn').addEventListener('click', async () => {
  const m = $('#openMenu');
  if (!m.hidden) return menu($('#openBtn'), m);
  let files = [];
  try { files = await box.list(); } catch (e) { toast('Couldn’t list your courses: ' + e.message); }
  menu($('#openBtn'), m, [{ head: box.kind === 'drive' ? `Courses in Drive › ${APP_FOLDER}` : 'Courses in this browser' },
    ...files.map((f) => ({ k: 'open:' + f.id, label: f.name, on: f.id === box.id })),
    ...(files.length ? [] : [{ head: 'None yet' }]), '-',
    { k: 'import', label: 'Import a syllabus…', sub: 'Word (.docx), LaTeX (.tex) or .json' }, { k: 'blank', label: 'Blank syllabus' },
    ...(D ? ['-', { k: 'json', label: 'Download the course as .json' }, { k: 'delete', label: 'Delete this course…', danger: true }] : [])],
  async (k) => {
    if (k.startsWith('open:')) openId(k.slice(5));
    if (k === 'import') pick();
    if (k === 'blank') adopt(blankSyllabus(), 'A blank syllabus: start with the course and instructor.');
    if (k === 'json') download(D, fileName(D).replace(/\.syllabus\.json$/, '.json'));
    if (k === 'delete') dialog(`<h2 id="dlgH">Delete ${esc(fileName(D).replace(/\.syllabus\.json$/, ''))}?</h2><p>All ${D.offerings.length} of its offerings, with their variants and snapshots. ${box.kind === 'drive' ? 'It goes to Drive’s trash, where you can still restore it for 30 days.' : 'It’s removed from this browser and can’t be brought back. Download it as .json first to keep a copy.'}</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, async (x) => {
      if (x !== 'yes') return;
      clearTimeout(saveT); dirty = false;
      try { await box.trash(box.id); } catch (e) { toast('Couldn’t delete it: ' + e.message); return; }
      await openId(); toast('Deleted.');
    });
  });
});
function saveBlob(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function download(obj, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(withImages(obj), null, 1)], { type: 'application/json' }));
  a.download = name;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- offerings, variants, snapshots -----------------------------------------------------------
function refresh(o = {}) { S = viewOf(D); if (!S.sections.some((x) => x.id === cur)) cur = 'header'; if (o.undo !== false) remember(); drawAll(); saveSoon(); }
function showChecks(title, items) {
  dialog(`<h2 id="dlgH">${esc(title)}</h2>${items.length ? `<ul class="checks">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p>Nothing to look at: weights add up, every week has a date and no reading is TBA.</p>'}
    <div class="dlgb"><button class="b pri" data-x="ok">OK</button></div>`);
}
$('#offBtn').addEventListener('click', () => {
  const m = $('#offMenu');
  if (!m.hidden) return menu($('#offBtn'), m);
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  menu($('#offBtn'), m, [{ head: 'Offerings' },
    ...D.offerings.map((o) => ({ k: 'off:' + o.id, label: termOf(o), on: o === off && !snap, sub: o.variants.length ? o.variants.map((x) => x.name).join(' · ') : '' })),
    '-', { k: 'next', label: 'New offering from this one…', sub: 'Dates moved a year on' }, { k: 'check', label: 'Check this offering' },
    '-', { head: 'Variants' }, { k: 'addv', label: off.variants.length ? 'Add a variant…' : 'Make variants…', sub: 'Per instructor or section' },
    ...(v ? [{ k: 'renv', label: `Rename ${v.name}…` }, { k: 'delv', label: `Delete ${v.name}…`, danger: true }] : []),
    '-', { head: 'Snapshots (as handed out)' },
    ...off.snapshots.slice().reverse().map((x) => ({ k: 'snap:' + x.id, label: x.name, sub: x.date + (x.variant ? ' · ' + x.variant : ''), on: snap === x })),
    { k: 'snap', label: 'Take a snapshot…' },
    ...(D.offerings.length > 1 ? ['-', { k: 'deloff', label: 'Delete this offering…', danger: true }] : [])],
  async (k) => {
    if (k.startsWith('off:')) { snap = null; D.at = { o: k.slice(4), v: variantOf(offeringOf(D, k.slice(4)), null)?.id || null }; return refresh({ undo: false }); }
    if (k === 'next') {
      snap = null;
      const { off: n, checks } = newOffering(D); refresh();
      showChecks(`New offering: ${termOf(n)}`, checks);
    }
    if (k === 'check') showChecks(`Check ${termOf(off)}${v ? ` (${v.name})` : ''}`, checksFor(S));
    if (k === 'addv') {
      const first = off.variants.length ? null : await askName('Make variants', 'Name of this version', initials(S.offering.instructor?.name) || 'A', 'Next', 'Variants share the syllabus; each can have its own course and instructor details and its own copy of any section. First, name the version you have now.');
      if (!off.variants.length && !first) return;
      const name = await askName('Add a variant', 'Name of the new variant', '', 'Add', 'It starts as a copy of the one you’re on, e.g. another instructor’s section.');
      if (!name) return;
      addVariant(D, name, first); refresh();
      toast(`${name} added. Its course and instructor details are its own; other sections are shared until you make one its own.`, 7000);
    }
    if (k === 'renv') { const name = await askName('Rename variant', 'Name', v.name, 'Rename'); if (name) { v.name = name; refresh(); } }
    if (k === 'delv') dialog(`<h2 id="dlgH">Delete ${esc(v.name)}?</h2><p>Its own details and sections go; shared sections stay with the others.${off.variants.length === 2 ? ' With one variant left, the offering has no variants again.' : ''} ⌘Z brings it back.</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => { if (x === 'yes') { deleteVariant(D, v.id); refresh(); } });
    if (k === 'snap') {
      const name = await askName('Take a snapshot', 'Name', 'Handed out', 'Take snapshot', `A frozen copy of ${esc(termOf(off))}${v ? ` (${esc(v.name)})` : ''} as it is now, to look back at after later changes.`);
      if (name) { takeSnapshot(D, name); remember(); saveSoon(); toast(`Snapshot “${name}” taken.`); }
    }
    if (k.startsWith('snap:')) { snap = off.snapshots.find((x) => x.id === k.slice(5)); S = normalize(JSON.parse(JSON.stringify(snap.s))); drawAll(); }
    if (k === 'deloff') dialog(`<h2 id="dlgH">Delete ${esc(termOf(off))}?</h2><p>This offering, with its variants and snapshots. ⌘Z brings it back.</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => {
      if (x !== 'yes') return;
      D.offerings.splice(D.offerings.indexOf(off), 1); D.at = { o: D.offerings.at(-1).id, v: D.offerings.at(-1).variants[0]?.id || null }; snap = null; refresh();
    });
  });
});
const initials = (n) => String(n || '').replace(/^(prof\.?|dr\.?)\s+/i, '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('');
$('#varTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  if (b.dataset.v === '+') { $('#offBtn').click(); setTimeout(() => $('#offMenu [data-k="addv"]')?.click(), 0); return; }
  D.at.v = b.dataset.v; refresh({ undo: false });
});
$('#snapBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]'); if (!b || !snap) return;
  if (b.dataset.s === 'back') { snap = null; S = viewOf(D); drawAll(); }
  if (b.dataset.s === 'json') download(snap.s, `${D.course.code || 'syllabus'} ${termOf(offeringOf(D))} – ${snap.name}.json`.replace(/[\\/:*?"<>|]/g, '-'));
  if (b.dataset.s === 'del') dialog(`<h2 id="dlgH">Delete the snapshot “${esc(snap.name)}”?</h2><p>⌘Z brings it back.</p><div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => {
    if (x !== 'yes') return;
    const off = offeringOf(D); off.snapshots = off.snapshots.filter((y) => y !== snap); snap = null; refresh();
  });
});

// ---- Google ----------------------------------------------------------------------------------
function needBar(msg) {
  const b = $('#needBar');
  if (!msg) { b.hidden = true; return; }
  b.innerHTML = `${esc(msg)} <button class="b sm">Not now</button>`; b.hidden = false;
  b.querySelector('button').onclick = (e) => { e.stopPropagation(); b.hidden = true; };
}
function acct() {
  const on = box?.kind === 'drive';
  $('#acctBtn').textContent = on ? (auth.email ? auth.email.split('@')[0] : 'Google') : 'Sign in';
  $('#acctBtn').title = on ? `Signed in${auth.email ? ' as ' + auth.email : ''}: syllabi are kept in Drive › ${APP_FOLDER}` : 'Sign in with Google to keep your syllabi in Drive';
}
async function useDrive(first) {
  const local = D && box?.kind === 'local' ? D : null;
  if (dirty) await saveNow();
  box = makeDriveStorage(drive, memo); memo.set('drive', true); acct();
  savedText('Opening…');
  try {
    const files = await box.list();
    if (first && local && !files.some((f) => f.name === fileName(local).replace(/\.syllabus\.json$/, ''))) {
      D = local; S = viewOf(D); snap = null; const r = await box.create(D); where = r.where; resetUndo(); drawAll();
      savedText('Saved in Drive', 'ok'); toast(`Copied ${fileName(D).replace(/\.syllabus\.json$/, '')} to your Drive, in “${APP_FOLDER}”.`, 6000);
      return;
    }
    await openId();
  } catch (e) { savedText('Not opened', 'warn'); toast('Couldn’t reach Drive: ' + e.message, 6000); }
}
$('#acctBtn').addEventListener('click', () => {
  if (box?.kind === 'drive') {
    return menu($('#acctBtn'), $('#openMenu'), [{ head: auth.email || 'Signed in' }, { k: 'out', label: 'Sign out', sub: 'Syllabi stay in Drive' }], async (k) => {
      if (k !== 'out') return;
      if (dirty) await saveNow();
      auth.signOut(); memo.set('drive', null); box = makeLocalStorage(memo); acct(); await openId(); toast('Signed out. Your syllabi are still in Drive.');
    });
  }
  if (!cfg.clientId || !window.google?.accounts) { toast('Google sign-in didn’t load. Are you online?'); return; }
  auth.ask(); auth.getToken().then(() => { needBar(null); useDrive(true); });
});

// ---- the rest of the bar ---------------------------------------------------------------------
$('#viewSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { setView(b.dataset.v); markCurrent(); } });
$('#zoomSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; zoom = b.dataset.z === 'fit' ? 'fit' : +b.dataset.z; memo.set('zoom', zoom); fitZoom(); });
$('#undoBtn').addEventListener('click', () => undo());
$('#printBtn').addEventListener('click', () => window.print());
window.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'p' && S) { e.preventDefault(); window.print(); }
  if (mod && e.key.toLowerCase() === 'z' && S) {
    // In a field, the field's own undo first (Shift-⌘Z: redo); outside one, Syllabus's.
    if (e.target.closest?.('input,textarea') && !e.altKey) return;
    e.preventDefault(); undo(e.shiftKey);
  }
  if (mod && e.key === 's') { e.preventDefault(); saveNow(); }
});
document.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
document.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); document.body.classList.remove('dropping'); openFile(f); });
window.addEventListener('beforeprint', () => { printing = true; $('#pages').style.transform = 'none'; });
window.addEventListener('afterprint', () => { printing = false; fitZoom(); });
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitZoom, 100); });

// ---- start -----------------------------------------------------------------------------------
async function start() {
  const q = new URLSearchParams(location.search);
  if (q.has('fresh')) for (const k of Object.keys(localStorage)) if (k.startsWith('syllabus.')) localStorage.removeItem(k);
  auth = makeAuth({ clientId: cfg.clientId, onNeed: needBar });
  drive = makeDrive(auth);
  setView(view);
  if (memo.get('drive') && !q.has('local')) { box = makeDriveStorage(drive, memo); acct(); savedText('Opening…'); try { await openId(); } catch (e) { toast(e.message); } }
  else { box = makeLocalStorage(memo); acct(); await openId(); }
  // Tests, on this computer only: ?import=<a file on this server> imports it.
  const imp = q.get('import');
  if (imp && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^\/[\w./-]+$/.test(imp)) {
    const b = await (await fetch(imp)).blob(); await openFile(new File([b], imp.split('/').pop()));
  }
}
start();
window.SYLLABUS = { get: () => S, doc: () => D, drawAll, saveNow };   // for the tests
