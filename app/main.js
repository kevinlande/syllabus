// Syllabus: sections on the left, the chosen section's form in the middle, the printed pages on
// the right (Edit | Both | Page). Syllabi are kept in Google Drive when you're signed in (limited
// access: only files Syllabus made), otherwise in this browser.
import { importDocx, YORK_SCALE } from './import.js?v=2026-12-16.01';
import { render } from './render.js?v=2026-12-16.01';
import { normalize, esc, newId, DEFAULT_PRINT } from './model.js?v=2026-12-16.01';
import { drawEditor, sectionCount } from './editor.js?v=2026-12-16.01';
import { makeAuth, makeDrive, store as memo } from './google.js?v=2026-12-16.01';
import { makeDriveStorage, makeLocalStorage, fileName, APP_FOLDER } from './storage.js?v=2026-12-16.01';

const $ = (s) => document.querySelector(s);
const cfg = window.SYLLABUS_CONFIG || {};
let S = null, cur = memo.get('section', 'header'), zoom = memo.get('zoom', 0.8), view = memo.get('view', 'both');
let box = null, auth = null, drive = null, where = '';

function toast(msg, ms = 4000) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms);
}

// ---- undo ------------------------------------------------------------------------------------
let past = [], future = [], lastJson = '', lastKey = '', lastAt = 0;
function remember(key) {
  const now = Date.now();
  if (!(key && key === lastKey && now - lastAt < 1500)) { past.push(lastJson); if (past.length > 200) past.shift(); }
  future = []; lastKey = key || ''; lastAt = now; lastJson = JSON.stringify(S);
  $('#undoBtn').disabled = !past.length;
}
function undo(redo) {
  const from = redo ? future : past, to = redo ? past : future;
  if (!from.length) return;
  to.push(JSON.stringify(S)); S = normalize(JSON.parse(from.pop())); lastJson = JSON.stringify(S); lastKey = '';
  $('#undoBtn').disabled = !past.length;
  if (!S.sections.some((x) => x.id === cur)) cur = 'header';
  drawAll(); saveSoon();
}
const resetUndo = () => { past = []; future = []; lastJson = JSON.stringify(S); $('#undoBtn').disabled = true; };

// ---- changes ---------------------------------------------------------------------------------
// After every edit: undo, the pages (soon), and saving (a little later).
function changed(o = {}) {
  remember(o.key);
  if (o.removed) cur = 'header';
  if (!o.soft) { const sc = $('#edPane').scrollTop; drawEditorPane(); $('#edPane').scrollTop = sc; if (o.focus) { const el = $('#edPane').querySelector(o.focus); (el?.matches('button,input,textarea,select') ? el : el?.querySelector('input,textarea,select'))?.focus(); } }
  sidebar();
  clearTimeout(changed.t); changed.t = setTimeout(drawPages, o.soft ? 350 : 0);
  saveSoon();
}

// ---- saving ----------------------------------------------------------------------------------
let saveT = null, saving = null, dirty = false;
const savedText = (t, cls = '') => { const e = $('#saved'); e.textContent = t; e.className = 'saved ' + cls; };
function saveSoon() { dirty = true; savedText('Edited'); clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); }
async function saveNow(force) {
  if (!S || !box) return;
  if (saving) { await saving; if (!dirty) return; }
  clearTimeout(saveT); dirty = false;
  savedText('Saving…');
  saving = (async () => {
    try { const r = await box.save(S, force); where = r.where; savedText(box.kind === 'drive' ? 'Saved in Drive' : 'Saved in this browser', 'ok'); $('#saved').title = where; }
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
    if (x === 'theirs') { S = normalize(e.theirs); resetUndo(); dirty = false; drawAll(); saveNow(true); }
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

// ---- drawing ---------------------------------------------------------------------------------
function setView(v) {
  view = v; memo.set('view', v);
  document.body.classList.remove('v-edit', 'v-both', 'v-page'); document.body.classList.add('v-' + v);
  for (const b of document.querySelectorAll('#viewSeg button')) b.setAttribute('aria-pressed', String(b.dataset.v === v));
  fitZoom();
}
function drawAll() {
  const has = !!S;
  $('#empty').hidden = has; $('#pagesBox').hidden = !has;
  document.body.classList.toggle('none', !has);
  $('#printBtn').disabled = !has;
  $('#crumb').innerHTML = has ? `<b>${esc(S.course.code || S.course.title || 'Untitled')}</b> <span class="faint">›</span> ${esc(S.offering.term || '')}` : 'No syllabus';
  document.title = has ? `${S.course.code || S.course.title || "Untitled"} — Syllabus` : "Syllabus";
  $('#emptyWhere').textContent = box?.kind === 'drive' ? `Kept in your Google Drive, in “${APP_FOLDER}”.` : 'Kept in this browser. Sign in with Google to keep your syllabi in Drive.';
  sidebar(); drawEditorPane(); drawPages();
}
function drawEditorPane() {
  if (!S) { $('#edPane').innerHTML = ''; return; }
  drawEditor($('#edPane'), S, cur, changed);
}
async function drawPages() {
  if (!S) { $('#pages').innerHTML = ''; return; }
  await document.fonts.ready;
  const top = $('#pagesWrap').scrollTop;
  const r = render(S, $('#pages'));
  fitZoom(); $('#pagesWrap').scrollTop = top;
  markCurrent();
  $('#status').innerHTML = `${r.pages} page${r.pages === 1 ? '' : 's'}.<br>` + (r.over
    ? `<span class="warn">Page 1 runs over by about ${Math.max(1, Math.round(r.over / 15))} line${r.over > 22 ? 's' : ''}.</span> Hide a section or shorten the text.`
    : '<span class="ok">Page 1 fits.</span>');
  $('#crumb').innerHTML = `<b>${esc(S.course.code || S.course.title || 'Untitled')}</b> <span class="faint">›</span> ${esc(S.offering.term || '')}`;
}
function fitZoom() {
  const inner = $('#pages'), b = $('#pagesBox');
  inner.style.transform = `scale(${zoom})`;
  b.style.height = inner.offsetHeight * zoom + 'px'; b.style.width = inner.offsetWidth * zoom + 'px';
  for (const x of document.querySelectorAll('#zoomSeg button')) x.setAttribute('aria-pressed', String(+x.dataset.z === zoom));
}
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
  for (const b of document.querySelectorAll('#weeksSeg button')) b.setAttribute('aria-pressed', String(S.options.schedule.weeks === b.dataset.v));
  const notes = S.importNotes || [];
  $('#notes').innerHTML = notes.length ? `<div class="lbl">From the import</div><ul class="inotes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : '';
}
function choose(id, then) {
  cur = id; memo.set('section', id);
  sidebar(); drawEditorPane(); markCurrent();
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
  const w = e.target.closest('[data-w]'), b = e.target.closest('[data-i]');
  choose(hit.dataset.sec, () => {
    if (view === 'page') return;
    let row = null;
    if (w) { const [ti, wi] = w.dataset.w.split('.'); row = $('#edPane').querySelector(`[data-l="terms.${ti}.weeks"][data-i="${wi}"]`); }
    else if (b && b.dataset.sec === hit.dataset.sec) row = $('#edPane').querySelector(`[data-l="blocks"][data-i="${b.dataset.i}"]`);
    if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1400); row.querySelector('textarea,input')?.focus({ preventScroll: true }); }
  });
});

// adding a section
const NEW = {
  text: ['Text', () => ({ kind: 'text', title: 'Text', text: '' })],
  list: ['List', () => ({ kind: 'list', title: 'Learning objectives', items: [''] })],
  policies: ['Policies', () => ({ kind: 'policies', title: 'Course policies', items: [{ title: '', text: '' }] })],
  assignments: ['Assignments', () => ({ kind: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: [] }] })],
  schedule: ['Schedule', () => ({ kind: 'schedule', title: 'Tentative schedule', lede: '', terms: [{ name: 'Fall Term', weeks: [] }] })],
  scale: ['Grading scale', () => ({ kind: 'scale', title: 'Grading scale', text: '', rows: YORK_SCALE.map((r) => [...r]) })],
  details: ['Assignment details', () => ({ kind: 'details', title: 'Assignment details', blocks: [] })],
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
      { id: 'objectives', kind: 'list', title: 'Learning objectives', items: [''] }, NEW.assignments[1](), NEW.policies[1](), NEW.schedule[1](), NEW.scale[1](), NEW.details[1]()]
      .map((x) => ({ id: x.id || x.kind, ...x })),
    options: { schedule: { weeks: 'term', print: DEFAULT_PRINT.map((p) => ({ ...p })) } } });
}
async function adopt(s, msg) {
  if (dirty) await saveNow();
  S = normalize(s); cur = 'header'; resetUndo();
  try { const r = await box.create(S); where = r.where; savedText(box.kind === 'drive' ? 'Saved in Drive' : 'Saved in this browser', 'ok'); }
  catch (e) { savedText('Not saved', 'warn'); toast('Couldn’t save it: ' + e.message); }
  drawAll(); if (msg) toast(msg);
}
async function openFile(file) {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const s = /\.json$/i.test(file.name) || bytes[0] === 0x7b ? normalize(JSON.parse(new TextDecoder().decode(bytes))) : await importDocx(bytes);
    if (!s.course || !s.sections) throw new Error('not a syllabus');
    const weeks = (s.sections.find((x) => x.kind === 'schedule')?.terms || []).reduce((a, t) => a + t.weeks.length, 0);
    await adopt(s, `Imported ${file.name}: ${s.sections.length} sections${weeks ? `, ${weeks} weeks` : ''}.`);
  } catch (err) { console.error(err); toast(`Couldn’t read ${file.name}: ${err.message}`); }
}
async function openId(id) {
  if (dirty) await saveNow();
  try { const r = await box.open(id); S = r ? normalize(r.s) : null; where = r?.where || ''; }
  catch (e) { toast('Couldn’t open it: ' + e.message); return; }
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
  try { files = await box.list(); } catch (e) { toast('Couldn’t list your syllabi: ' + e.message); }
  menu($('#openBtn'), m, [{ head: box.kind === 'drive' ? `In Drive › ${APP_FOLDER}` : 'In this browser' },
    ...files.map((f) => ({ k: 'open:' + f.id, label: f.name, on: f.id === box.id })),
    ...(files.length ? [] : [{ head: 'None yet' }]), '-',
    { k: 'import', label: 'Import a file…', sub: 'Word (.docx) or .json' }, { k: 'blank', label: 'Blank syllabus' },
    ...(S ? ['-', { k: 'json', label: 'Download as .json' }, { k: 'delete', label: 'Delete this syllabus…', danger: true }] : [])],
  async (k) => {
    if (k.startsWith('open:')) openId(k.slice(5));
    if (k === 'import') pick();
    if (k === 'blank') adopt(blankSyllabus(), 'A blank syllabus: start with the course and instructor.');
    if (k === 'json') download();
    if (k === 'delete') dialog(`<h2 id="dlgH">Delete ${esc(fileName(S).replace(/\.syllabus\.json$/, ''))}?</h2><p>${box.kind === 'drive' ? 'It goes to Drive’s trash, where you can still restore it for 30 days.' : 'It’s removed from this browser and can’t be brought back. Download it as .json first to keep a copy.'}</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, async (x) => {
      if (x !== 'yes') return;
      clearTimeout(saveT); dirty = false;
      try { await box.trash(box.id); } catch (e) { toast('Couldn’t delete it: ' + e.message); return; }
      await openId(); toast('Deleted.');
    });
  });
});
function download() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...S, importNotes: undefined }, null, 1)], { type: 'application/json' }));
  a.download = fileName(S).replace(/\.syllabus\.json$/, '.json');
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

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
  const local = S && box?.kind === 'local' ? S : null;
  if (dirty) await saveNow();
  box = makeDriveStorage(drive, memo); memo.set('drive', true); acct();
  savedText('Opening…');
  try {
    const files = await box.list();
    if (first && local && !files.some((f) => f.name === fileName(local).replace(/\.syllabus\.json$/, ''))) {
      S = normalize(local); const r = await box.create(S); where = r.where; resetUndo(); drawAll();
      savedText('Saved in Drive', 'ok'); toast(`Copied ${fileName(S).replace(/\.syllabus\.json$/, '')} to your Drive, in “${APP_FOLDER}”.`, 6000);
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
$('#zoomSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; zoom = +b.dataset.z; memo.set('zoom', zoom); fitZoom(); });
$('#weeksSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b || !S) return; S.options.schedule.weeks = b.dataset.v; changed({ soft: true }); });
$('#undoBtn').addEventListener('click', () => undo());
$('#printBtn').addEventListener('click', () => window.print());
window.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'p' && S) { e.preventDefault(); window.print(); }
  if (mod && e.key.toLowerCase() === 'z' && S) {
    // In a field, the field's own undo first (Shift-⌘Z: redo); outside one, Syllabus's.
    if (e.target.closest('input,textarea') && !e.altKey) return;
    e.preventDefault(); undo(e.shiftKey);
  }
  if (mod && e.key === 's') { e.preventDefault(); saveNow(); }
});
document.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
document.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); document.body.classList.remove('dropping'); openFile(f); });
window.addEventListener('beforeprint', () => { $('#pages').style.transform = 'none'; });
window.addEventListener('afterprint', fitZoom);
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
window.SYLLABUS = { get: () => S, drawAll, saveNow };   // for the tests
