// Syllabus: sections on the left, the chosen section's form in the middle, the printed pages on
// the right (Edit | Both | Page). One file per course (course.js): its offerings, their variants
// and snapshots. Kept in Google Drive when you're signed in (limited access: only files Syllabus
// made), otherwise in this browser.
// D: the course file; S: the syllabus shown (view(D), or a snapshot, read only).
import { importDocx } from './import.js?v=2026-12-23.08';
import { render } from './render.js?v=2026-12-23.08';
import { LAYOUTS, lookOf } from './styles.js?v=2026-12-23.08';
import { loadFonts } from './fonts.js?v=2026-12-23.08';
import { drawStyles } from './stylepick.js?v=2026-12-23.08';
import { iso, normalize, esc, plain, newId, monthDay, fullDate, useDates, DEFAULT_PRINT, todayIso, printed } from './model.js?v=2026-12-23.08';
import { revealWeek, openWeek } from './schedule.js?v=2026-12-23.08';
import { drawEditor, sectionCount, popup, MORE } from './editor.js?v=2026-12-23.08';
import { treeOf, nameOfSection, placeSection, stepSection, canStep, addSection } from './sections.js?v=2026-12-23.08';
import { openWho } from './whoform.js?v=2026-12-23.08';
import { whatsLeft, isEmpty, isFine, setFine, withExamples } from './left.js?v=2026-12-23.08';
import { instructionsFor, placesOf, placeOf } from './instructions.js?v=2026-12-23.08';
import { exampleSyllabus } from './example.js?v=2026-12-23.08';
import { drawHelp } from './help.js?v=2026-12-23.08';
import { startTour } from './tour.js?v=2026-12-23.08';
import { uniHtml, wireUni, uniOptions, reviewHtml } from './start.js?v=2026-12-23.08';
import { lmsName, eclassBehind } from './eclass.js?v=2026-12-23.08';
import { drawEclass } from './eclasspanel.js?v=2026-12-23.08';
import { uniOf, fixUni, scaleRows } from './university.js?v=2026-12-23.08';
import { readList } from './readingfile.js?v=2026-12-23.08';
import { importTex } from './importtex.js?v=2026-12-23.08';
import { setDateOrder, docFrom, view as viewOf, absorb, keepPublished, rid, offeringOf, variantOf, termOf, addVariant, deleteVariant, ownsSection, makeOwn, makeShared, newOffering, termsToMove, addOffering, sortOfferings, takeSnapshot, nextTerm } from './course.js?v=2026-12-23.08';
import { makeAuth, makeDrive, SAYS_LINDEN, store as memo } from './google.js?v=2026-12-23.08';
import { drawSandbox, sandboxDrops, sandboxCount } from './sandbox.js?v=2026-12-23.08';
import { drawLibrary, policyDrops, setPolicyEnv, openPolicy, selectBlank, showEntry } from './policies.js?v=2026-12-23.08';
import { fixLib, mergeLib, policiesIn, useLib, uniFor, offerYork } from './policylib.js?v=2026-12-23.08';
import { downloadHtml, printPdf, exportName } from './export.js?v=2026-12-23.08';
import { copyForMoodle, copyMoodleCode, moodleFile, moodleImages, hasImages } from './moodle.js?v=2026-12-23.08';
import { drawWebsite, websiteBehind, publishNow } from './sitepanel.js?v=2026-12-23.08';
import { loadLinden, onNeedLinden, needLinden, lindenCount, searchLinden, matchEntry, entryOf, groupKeys } from './linden.js?v=2026-12-23.08';
import { addToLinden, addsWaiting, linkAdded, onAddOpened } from './addlinden.js?v=2026-12-23.08';
import { changesIn, applyChanges, corrected, stamp, refreshHtml } from './refresh.js?v=2026-12-23.08';
import { papersIn, gather, fillFolder, papersHtml, doneHtml } from './papers.js?v=2026-12-23.08';
import { groupHtml, groupName, groupPlan, groupUrl } from './lindengroup.js?v=2026-12-23.08';
import { withImages, missingIn, setLost } from './images.js?v=2026-12-23.08';
import { zip } from './zip.js?v=2026-12-23.08';
import { wordFile, wordPictures, wordName } from './wordout.js?v=2026-12-23.08';
import { drawPhone, wirePhone, phoneTap, phoneSaved, leavePhone } from './phone.js?v=2026-12-23.08';
import { makeDriveStorage, makeLocalStorage, fileName, APP_FOLDER } from './storage.js?v=2026-12-23.08';
import { makeDropboxAuth, makeDropbox, dropboxOffered, SAYS_LINDEN_DBX } from './dropbox.js?v=2026-12-23.08';
import { makeDropboxStorage } from './storage-dropbox.js?v=2026-12-23.08';

const $ = (s) => document.querySelector(s);
const cfg = window.SYLLABUS_CONFIG || {};
let D = null, S = null, snap = null, cur = memo.get('section', 'header'), zoom = memo.get('zoom', 'fit'), view = memo.get('view', 'both');
let box = null, auth = null, drive = null, where = '';
let dbxAuth = null, dbx = null, dbxAll = null;   // (dbxAll: with a team's shared space too, for the Linden library)
const signedIn = () => !!box && box.kind !== 'local', place = () => (box?.kind === 'dropbox' ? 'Dropbox' : 'Drive');
const whoIs = () => (box?.kind === 'dropbox' ? dbxAuth.email || 'Dropbox' : auth.email || 'Google');
const placesNow = () => (dropboxOffered(cfg) ? 'your Google Drive or Dropbox' : 'your Google Drive');
let welcome = false;   // the first page, over the syllabus that's open ("New syllabus…")
let trial = false;     // the example course: nothing in it is saved unless it's kept
const started = () => !!S && !welcome;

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
  to.push(JSON.stringify(D)); D = keepPublished(D, docFrom(JSON.parse(from.pop()))); S = viewOf(D); lastJson = JSON.stringify(D); lastKey = '';
  $('#undoBtn').disabled = !past.length;
  if (!S.sections.some((x) => x.id === cur)) cur = 'header';
  drawAll(); saveSoon();
}
const resetUndo = () => { past = []; future = []; lastJson = JSON.stringify(D); $('#undoBtn').disabled = true; };

// ---- changes ---------------------------------------------------------------------------------
// After every edit: undo, the pages (soon), and saving (a little later).
function changed(o = {}) {
  if (snap) return;
  useDates(S);
  if (!o.look) toastDone();
  if (o.visit) return visit(o);
  if (o.focus && !o.soft) revealWeek(o.focus, S.sections.find((x) => x.id === cur));
  if (o.toast) toast(o.toast, 0, [...(o.undo ? [{ label: 'Undo', run: () => { if (o.undoTo) { cur = o.undoTo; memo.set('section', cur); } undo(); if (o.undo !== true && !$('#edPane').querySelector(o.undo)) { revealWeek(o.undo, S.sections.find((x) => x.id === cur)); drawEditorPane(); } focusIn(o.undo === true ? null : o.undo); } }] : []), ...(o.actions || [])]);
  if (o.look) { const sc = $('#edPane').scrollTop; drawEditorPane(); $('#edPane').scrollTop = sc; focusIn(o.focus, o.caret); return; }   // (a note opened or closed)
  if (lindenCount()) stamp(S);
  absorb(D, S);
  if (o.fresh) S = viewOf(D);   // (the doc changed under the view: variants, offerings)
  remember(o.key);
  if (o.removed) cur = 'header';
  if (o.go) { cur = o.go; memo.set('section', cur); visited = o.row || ''; }
  if (!o.soft) { const sc = $('#edPane').scrollTop; drawEditorPane(); $("#edPane").scrollTop = o.go ? 0 : sc; focusIn(o.focus, o.caret); if (o.flash) $('#edPane').querySelector(o.flash)?.classList.add('flash'); }
  if (!o.quiet && !(o.soft && o.key && /\.note$/.test(o.key))) drawSandboxPane();
  if (webOpen && !(o.key && o.key.startsWith('site.'))) drawWebPane();
  webDot(); autoSoon();
  sidebar(); phone();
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
  const el = $('#edPane').querySelector(sel) || $('#edPane').querySelector(sel.replaceAll('> [data-grip]', '> .prl > [data-grip]'));   // (a policy's handle is on its line)
  const f = el?.matches('button,input,textarea,select,a,.rte,[tabindex]') ? el : el?.querySelector('input,textarea,select');
  if (!f) return;
  f.focus({ preventScroll: true });
  if (caret != null && f.setSelectionRange) try { f.setSelectionRange(caret, caret); } catch { /* not a text field */ }
  const r = f.getBoundingClientRect(), p = $('#edPane').getBoundingClientRect();
  if (r.top < p.top + 40 || r.bottom > p.bottom - 40) f.scrollIntoView({ block: 'center' });
}

// ---- the website panel (in place of the editor and the pages) ---------------------------------
let webOpen = false;   // or 'web' (the Website panel), or 'ec' (the Moodle one, eclasspanel.js)
function drawWebPane() {
  const show = !!(S && webOpen);
  document.body.classList.toggle('web', show);
  $('#webPane').hidden = !show;
  $('#webBtn').setAttribute('aria-pressed', String(show && webOpen === 'web')); $('#ecBtn').setAttribute('aria-pressed', String(show && webOpen === 'ec')); markView();
  if (!show) { $('#webPane').innerHTML = ''; return; }
  $('#webPane').setAttribute('aria-label', webOpen === 'ec' ? lmsName(S) : 'Website');
  if (webOpen === 'ec') { drawEclass($('#webPane'), ecCtx()); return; }
  drawWebsite($('#webPane'), { ...siteCtx(), close: () => setWeb(false), onStatus: webDot });
  // (Linden's library gives the readings their journals and DOIs: loaded once, then drawn again)
  if (!lindenTried && !lindenCount() && lindenCan()) {
    lindenTried = true; lindenLoad().then(() => { if (webOpen) drawWebPane(); }).catch(() => { /* the readings print as typed */ });
  }
}
// For the Moodle panel. What was copied isn't an undo step, like what was published.
function ecCtx() {
  return { S, toast, close: () => setWeb(false), ready: imagesReady, missing: () => missingIn(S).length > 0,
    go: (id) => { setWeb(false); if (view === 'page') setView('both'); choose(id); },
    record(f) { f(); if (trial) return; lastJson = JSON.stringify(D); dirty = true; saveNow(); webDot(); } };
}
// For building and publishing the site. record(f): a change that isn't an undo step (what's now on the
// web); it may come after the syllabus was edited, or another one of its years opened.
function siteCtx() {
  const s = S, at = { ...D.at };
  return { S, changed, toast, lookup: (k) => entryOf(k),
    async ready() { await imagesReady(); if (keysIn(s) && !lindenCount() && lindenCan()) await needLinden().catch(() => { /* the readings as typed */ }); },
    record(f) {
      f(); const off = D.offerings.find((o) => o.id === at.o), now = off && ((at.v && off.variants.find((v) => v.id === at.v)?.own.$details) || off.s.offering);
      if (now && now !== s.offering) { now.site = { ...(now.site || s.offering.site), auto: s.offering.site.auto, gh: { ...(now.site?.gh || s.offering.site.gh), published: s.offering.site.gh.published } }; }
      lastJson = JSON.stringify(D); dirty = true; saveNow(); webDot();
    } };
}
const keysIn = (s) => s.sections.some((x) => x.kind === 'schedule' && x.terms.some((t) => t.weeks.some((w) => (w.readings || []).some((r) => r.key))));
// "Update it by itself": a minute after the last change, while this window is open. After a failure it
// waits for the next change.
let autoT = null, autoRun = null;
function autoSoon() { clearTimeout(autoT); if (S && !snap && !trial && S.offering.site?.auto && S.offering.site.gh?.published) autoT = setTimeout(autoNow, 60000); }
async function autoNow() {
  const o = S?.offering.site, token = memo.get('ghToken', '');
  if (!o?.auto || !o.gh?.published || !token || snap || trial || autoRun) return;
  if (dirty || saving) return autoSoon();
  const ctx = siteCtx();
  autoRun = (async () => {
    try {
      await ctx.ready(); if (keysIn(S) && lindenCan() && !lindenCount()) return;   // (without Linden the references would lose their details)
      if (!websiteBehind(S, ctx.lookup)) return;
      await publishNow(ctx.S, ctx, token); toast('The course website is up to date.');
      if (webOpen) drawWebPane();
    } catch (e) { toast('The website wasn’t updated: ' + e.message, 12000, [{ label: 'Open Website', run: () => setWeb(true) }]); }
  })();
  await autoRun; autoRun = null;
}
// The Website button's dot: the published website is behind the syllabus.
let webBehind = false;
function webDot() {
  clearTimeout(webDot.t);
  webDot.t = setTimeout(() => {
    // (without Linden's library, or with images still on their way, it would only look behind)
    const part = S && ((keysIn(S) && !lindenCount() && lindenCan()) || missingIn(S).length);
    webBehind = !!(S && !snap && !trial && !part && websiteBehind(S, (k) => entryOf(k)));
    const b = $('#webBtn'), t = webBehind ? 'The website has changes not yet published' : S?.offering.site?.gh?.published && !snap && !trial ? 'The course website' : 'Make a course website from this syllabus';
    b.classList.toggle('dotted', webBehind); b.title = t; b.setAttribute('aria-label', webBehind ? 'Website: changes not yet published' : 'Website');
    const c = $('#ecBtn'), nm = S ? lmsName(S) : 'Moodle', old = !!(S && !snap && !trial && !missingIn(S).length && eclassBehind(S));
    $('#ecName').textContent = nm; c.classList.toggle('dotted', old); c.title = old ? `Something you copied into ${nm} has changed` : `Copy the syllabus into ${nm}, part by part`; c.setAttribute('aria-label', old ? `${nm}: something you copied has changed` : nm);
  }, 800);
}
function setWeb(v) { const inside = $('#webPane').contains(document.activeElement), was = webOpen; webOpen = v === true ? 'web' : v; if (was !== webOpen) $('#webPane').innerHTML = ''; drawWebPane(); if (!v) { fitZoom(); if (inside) $(was === 'ec' ? '#ecBtn' : '#webBtn').focus(); } }
$('#webBtn').addEventListener('click', () => setWeb(webOpen === 'web' ? false : 'web'));
$('#ecBtn').addEventListener('click', () => setWeb(webOpen === 'ec' ? false : 'ec'));

// ---- images kept in Drive ---------------------------------------------------------------------
// Read once a course is open; until then figures keep their place. imagesReady(): all here, or says why not.
let picsWait = null;
function getImages() {
  const ids = D ? missingIn(D) : []; if (!ids.length) { picsWait = null; return; }
  if (!box.loadImages) { setLost(ids); picsWait = null; return; }
  const d = D; setLost(ids, false);
  const p = picsWait = box.loadImages(ids).then((lost) => {
    setLost(lost); if (picsWait === p) picsWait = null; if (D !== d) return;
    if (!snap) S = viewOf(D);
    drawPages(); if (!$('#edPane').contains(document.activeElement)) drawEditorPane(); if (webOpen) drawWebPane(); webDot(); phone();
    if (lost.length) toast(`${lost.length === 1 ? 'An image' : lost.length + ' images'} couldn’t be read from ${place()}.`, 12000, [{ label: 'Try again', run: getImages }]);
  });
}
async function imagesReady() {
  if (picsWait) await picsWait;
  const n = S ? missingIn(S).length : 0; if (n) throw new Error(`${n === 1 ? 'An image in it hasn’t' : n + ' images in it haven’t'} loaded. Reload the page, or replace ${n === 1 ? 'it' : 'them'}.`);
}
// Printing waits for them; with some missing, it says so and prints.
async function saveWord() {
  let less = ''; try { await imagesReady(); } catch (e) { less = ' ' + e.message; }
  try {
    const name = wordName(S), file = wordFile(S, { pictures: await wordPictures(S) });
    saveBlob(new Blob([file], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), name);
    toast(`Saved “${name}” to your downloads. Changes made in Word don’t come back here.${less}`, less ? 12000 : 8000);
  } catch (e) { toast('Couldn’t make the Word document: ' + e.message, 9000); }
}
async function printNow() { if (missingIn(S).length) { try { await imagesReady(); } catch (e) { toast(e.message, 9000); } } window.print(); }

// ---- the readings sandbox ----------------------------------------------------------------------
let lindenTried = false;
let noLinden = false;   // (looked, and there's no Linden library in this Drive or Dropbox)
const lindenCan = () => (signedIn() && !noLinden) || new URLSearchParams(location.search).has('linden');
let lindenAsk = null;   // (asked for by a reading's field: once, and again a minute after it failed)
onNeedLinden(() => { if (!lindenCan()) return Promise.reject(new Error('Not signed in.')); lindenTried = true; return lindenAsk ??= lindenLoad().catch((e) => { setTimeout(() => { lindenAsk = null; }, 60000); throw e; }); });
// Open when asked for; until then, only when there's something in it.
const sbOpen = () => memo.get('sandbox', null) ?? sandboxCount(S) > 0;
const schedOf = () => S?.sections.find((x) => x.id === cur && x.kind === 'schedule') || null;
function lindenLoad() {
  const url = new URLSearchParams(location.search).get('linden');
  if (url && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^\/[\w./-]+$/.test(url)) return loadLinden({ url });
  if (!signedIn()) return Promise.reject(new Error('Sign in (top right) to search your Linden library.'));
  return loadLinden(box.kind === 'dropbox' ? { dropbox: dbxAll } : { drive }).catch((e) => { if (/^No Linden library/.test(e.message)) { noLinden = true; if (!$('#sbPane').hidden) setTimeout(drawSandboxPane, 0); } throw e; });
}
function drawSandboxPane() {
  const sched = schedOf(), show = !!(S && !snap && sched && sbOpen() && S.pool && view !== 'page');
  $('#sbPane').hidden = !show;
  drawLibPane();
  const b = $('[data-act="sandbox"]');
  if (b) { b.setAttribute('aria-pressed', String(!!(sched && sbOpen()))); b.nextElementSibling.textContent = sandboxCount(S) || ''; }
  if (!show) return;
  const ctx = { S, sched, changed, toast, close: () => { memo.set('sandbox', false); drawSandboxPane(); },
    importList: importReadings, linden: { on: lindenCan(), count: lindenCount, search: searchLinden, match: matchEntry, load: lindenLoad, corrected: () => corrected(S), refresh: refreshLinden, papers: getPapers, group: lindenGroup } };
  drawSandbox($('#sbPane'), ctx);
  // Linden's library, once, in the background (signed in, or a test library on this computer).
  if (!lindenTried && !lindenCount() && lindenCan()) {
    lindenTried = true; lindenLoad().then(() => { if (!$('#sbPane').hidden) drawSandbox($('#sbPane'), ctx); }).catch(() => { /* offered again in the sandbox */ });
  }
}
// A .bib, .ris or CSL JSON file into the sandbox, on a shelf of its own; what's already here is left out.
async function importReadings(file) {
  if (!started() || snap) { toast('Open a syllabus first, then add the reading list to its sandbox.', 6000); return; }
  const bytes = new Uint8Array(await file.arrayBuffer()); let text = new TextDecoder().decode(bytes); if (text.includes('\uFFFD')) text = new TextDecoder('windows-1252').decode(bytes);
  const l = readList(text);
  if (!l?.length) { toast(`No readings found in ${file.name}. It takes a .bib or .ris file, or Zotero’s CSL JSON.`, 9000); return; }
  const key = (r) => plain(`${r.a} ${r.y} ${r.t}`).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), have = new Set(), sched = S.sections.find((x) => x.kind === 'schedule');
  const all = [...S.pool, ...S.sections.filter((x) => x.kind === 'schedule').flatMap((x) => x.terms.flatMap((t) => t.weeks.flatMap((w) => w.readings || [])))];
  for (const r of all) { have.add(key(r)); if (r.doi) have.add(r.doi.toLowerCase()); }
  const add = l.filter((r) => { const k = key(r), d = r.doi?.toLowerCase(); if (have.has(k) || (d && have.has(d))) return false; have.add(k); if (d) have.add(d); return true; }), n = l.length - add.length;
  const shelf = file.name.replace(/\.\w+$/, '');
  S.pool.unshift(...add.map((r) => ({ ...r, id: rid('r'), shelf })));
  memo.set('sandbox', true); if (webOpen) setWeb(false);
  if (sched && cur !== sched.id) { cur = sched.id; memo.set('section', cur); } if (view === 'page') setView('both');
  const same = n ? ` ${n} ${n === 1 ? 'was' : 'were'} already here.` : '';
  if (add.length) changed({ toast: `${add.length} reading${add.length === 1 ? '' : 's'} added to the sandbox.${same}`, undo: true }); else { drawAll(); toast(`Nothing new.${same}`); }
}
// What's been corrected in Linden, to choose from; nothing changes until it's chosen.
async function refreshLinden() {
  toast('Checking Linden…', 60000);
  try { await lindenLoad(); } catch (e) { toast(e.message, 9000); return; }
  $('#toast').hidden = true; linkCame();
  const s = S, c = changesIn(S); let take = [];
  dialog(refreshHtml(c), (x) => {
    if (x !== 'ok' || S !== s || snap) return;
    const n = applyChanges(S, c, take); changed({ toast: n ? `${n} reading${n === 1 ? '' : 's'} updated from Linden.` : 'Nothing changed.', undo: n > 0 });
  }, (x, d) => { take = [...d.querySelectorAll('[data-rf]:checked')].map((i) => c.rows[+i.dataset.rf]); return true; });
}
// Sent to Linden's Add form: when this window is come back to, Linden is read again, a few times
// over two minutes (Linden takes a moment to save), and what's come is linked.
let addRound = 0;
onAddOpened((r) => { addRound++; toast(`Opened in Linden: save ${plain(r.a)} there, then come back. It’s linked here once Linden has saved it.`, 12000); });
async function lookForAdded() {
  if (document.visibilityState !== 'visible' || !addsWaiting() || !S || snap || trial || !lindenCan()) return;
  const mine = ++addRound;
  for (const s of [1, 15, 30, 40, 40]) {
    await new Promise((ok) => setTimeout(ok, s * 1000));
    if (mine !== addRound || document.visibilityState !== 'visible' || !addsWaiting() || !S || snap) return;
    try { await lindenLoad(); } catch { return; }
    if (mine !== addRound || !S || snap) return;
    linkCame();
  }
}
function linkCame() {
  const got = linkAdded(S), n = got.length; if (!n) return;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) || document.activeElement?.isContentEditable;
  changed({ soft: typing, toast: n === 1 ? `${plain(got[0].a)} is in Linden now, and linked.` : `${n} readings are in Linden now, and linked.` });
}
document.addEventListener('visibilitychange', lookForAdded); window.addEventListener('focus', lookForAdded);
// The schedule's PDFs, into a folder in Drive or Dropbox, or a .zip (papers.js). Files Google hasn't let Syllabus
// at are chosen in Google's window, and it carries on from there.
let papersBusy = false;
async function getPapers() {
  if (papersBusy) { toast('Still copying PDFs.'); return; }
  toast('Checking Linden…', 60000);
  try { await lindenLoad(); } catch (e) { toast(e.message, 9000); return; }
  $('#toast').hidden = true;
  const rows = papersIn(S, entryOf, matchEntry), ok = rows.filter((x) => !x.why), at = [D.at.o, D.at.v].filter(Boolean).join('/'), off = offeringOf(D), v = variantOf(off, D.at.v);
  const name = `${S.course.code || 'Course'} ${termOf(off)}${v?.name ? ' ' + v.name : ''} readings`.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' '), to = box, at3 = place(), from = to.kind === 'dropbox' ? { readBytes: dbxAll.bytes } : drive;
  const run = async (how) => {
    papersBusy = true;
    const say = (i, n) => toast(`Copying PDF ${i} of ${n}…`, 120000);
    let r, z = '';
    try {
      if (how === 'folder') { say(1, ok.length); r = await fillFolder(ok, { drive: from, name, id: at, say, ...(to.readingsFolder ? { into: await to.readingsFolder(at, name) } : { parent: (await to.folder()).id }) }); }
      else {
        const files = []; r = await gather(ok, { drive: from, say }, (x, b) => { files.push({ name: `${name}/${x.name}`, data: b }); });
        r.made = files.length; z = name + '.zip'; if (files.length) saveBlob(new Blob([zip(files)], { type: 'application/zip' }), z);
      }
    } catch (e) { console.error(e); toast(`The PDFs weren’t all copied. ${e.message}`, 12000); return; } finally { papersBusy = false; }
    $('#toast').hidden = true;
    dialog(doneHtml(r, z, at3), async (x) => {
      if (x !== 'pick') return;
      try {
        const ids = await drive.pick({ ids: [...new Set(r.blocked.map((y) => y.file.id))].slice(0, 50), title: 'Select all of these, so Syllabus can copy them' });
        if (!ids?.length) return;
        toast('Waiting for Google…', 60000);
        await Promise.all(ids.map((id) => drive.settle(id).catch(() => null)));
      } catch (e) { toast(e.message, 9000); return; }
      run(how);
    });
  };
  dialog(papersHtml(rows, signedIn()), (x) => { if (x === 'folder' || x === 'zip') run(x); });
  for (const b of document.querySelectorAll('#sheet [data-addl]')) b.addEventListener('click', () => { addToLinden(rows[+b.dataset.addl].r); b.textContent = 'Opened in Linden'; });
}
// The schedule's readings as a group in Linden, which is opened to make it or bring it up to date.
async function lindenGroup() {
  toast('Checking Linden…', 60000);
  try { await lindenLoad(); } catch (e) { toast(e.message, 9000); return; }
  $('#toast').hidden = true;
  const rows = papersIn(S, entryOf, matchEntry), off = offeringOf(D), name = groupName(S, termOf(off), variantOf(off, D.at.v)?.name), plan = groupPlan(rows, groupKeys(name));
  dialog(groupHtml(name, plan, rows), (x) => { if (x === 'ok') { window.open(groupUrl(name, plan.keys), '_blank', 'noopener'); } });
  for (const b of document.querySelectorAll('#sheet [data-addl]')) b.addEventListener('click', () => { addToLinden(rows[+b.dataset.addl].r); b.textContent = 'Opened in Linden'; });
}
function toggleSandbox() {
  const sched = S.sections.find((x) => x.kind === 'schedule');
  if (webOpen) setWeb(false);
  if (cur !== sched.id) { memo.set('sandbox', true); choose(sched.id); if (view === 'page') setView('both'); return; }
  memo.set('sandbox', !sbOpen()); drawSandboxPane();
}
sandboxDrops($('#edPane'));

// ---- the policy library (policies.js) ------------------------------------------------------------
// Yours is read once, when a policies section is first opened; so are your other courses, for the
// policies in them (the newest ones; again only when they've changed).
let lib = null, libState = '', libBox = null, others = [], room = null;
const looked = new Map();   // course file id -> { modified, d }
const polOf = () => S?.sections.find((x) => x.id === cur && x.kind === 'policies') || null;
// Open when asked for; until then, only while there are no policies yet.
const libOpen = () => { const x = polOf(); return !!x && (memo.get('libOpen', null) ?? isEmpty(x)); };
async function readLib(again) {
  const b = box; if (!b || (libBox === b && !again)) return;
  libBox = b; libState = 'loading'; lib = again ? lib : null; useLib(lib); others = again ? others : [];
  try {
    const l = fixLib(await b.library()); if (box !== b) return; lib = l; useLib(lib);
    drawLibPane(); drawLeft();
    const files = (await b.list()).filter((f) => f.id !== b.id).slice(0, 15);
    const got = await Promise.all(files.map(async (f) => {
      const had = looked.get(f.id); if (had?.modified === f.modified) return had.d;
      try { const d = await b.peek(f.id); const slim = { v: d.v, course: d.course, offerings: d.offerings, offering: d.offering, sections: d.sections }; looked.set(f.id, { modified: f.modified, d: slim }); return slim; } catch { return null; }   // (that one is left out)
    }));
    if (box !== b) return; others = got.filter(Boolean); libState = 'ready';
  } catch (e) { if (box !== b) return; libState = lib ? 'ready' : e.message; }
  drawLibPane(); if (polOf() && !$('#edPane').contains(document.activeElement)) drawEditorPane();
}
async function saveLib(fn, msg, back) {
  try { lib = fixLib(await box.saveLibrary((l) => fn(fixLib(l)))); toast(msg || 'Put back.', 0, back ? [{ label: 'Undo', run: back }] : []); }
  catch (e) { toast('Couldn’t save your policy library: ' + e.message, 8000); return false; }
  useLib(lib); drawEditorPane(); drawLibPane(); drawLeft(); return true;
}
const libShown = () => !!(polOf() && !snap && libOpen() && view !== 'page');
function policyEnv() {
  useLib(lib);
  setPolicyEnv({ lib, state: libState, room, isOpen: libShown(), load: readLib, save: saveLib, found: [...(trial ? [] : policiesIn(D, lib)), ...others.flatMap((d) => policiesIn(d, lib))],
    from: `${S?.course.code || S?.course.title || 'Untitled'}, ${(S?.offering.term || '').replace(/^Full Year /i, '')}`.replace(/, $/, ''),
    open: (id, full) => { if (id) { showEntry(id, full); if (libOpen()) { drawLibPane(); return lookAt(`[data-f="look:${id}"]`, '#plPaste'); } } toggleLib(id); } });
}
function drawLibPane() {
  const x = polOf(), show = libShown(), h = $('#libPane'), was = !h.hidden;
  if (x && !snap) readLib();
  policyEnv();
  h.hidden = !show;
  document.body.classList.toggle('has-lib', show); document.body.classList.toggle('has-sb', show || !$('#sbPane').hidden);
  for (const b of document.querySelectorAll('[data-act="plib"]')) if (b.closest('.ehead, .side')) b.setAttribute('aria-pressed', String(show));
  if (show) drawLibrary(h, { s: S, x, at: `${box?.id} ${D.at.o} ${x.id}`, changed, close: () => toggleLib(),
    goUni: () => goTo({ sec: 'header', sel: '[data-p="course.institution"]' }), saveFile: (name, text) => { saveBlob(new Blob([text], { type: 'application/json' }), name); toast(`Saved “${name}” in your Downloads. Your colleague opens it in their policy library.`, 8000); },
    setUni: async (name) => { S.course.institution = name; changed({ undo: true, toast: `The syllabus is now for ${name}.` }); if (!trial && !lib?.uni) await saveUni({ name }); },
    goTo: (sec, i) => goTo({ sec, ...(i == null ? {} : { pol: i, sel: `[data-l="items"][data-i="${i}"] .prt` }) }) });
  else if (was) h.innerHTML = '';
}
function lookAt(row, focus) { const h = $('#libPane'); h.querySelector(row)?.scrollIntoView({ block: 'center' }); h.querySelector(focus)?.focus({ preventScroll: true }); }
function toggleLib(id) {
  const x = polOf() || S.sections.find((y) => y.kind === 'policies'), on = !polOf() || view === 'page' || !libOpen();
  if (webOpen) setWeb(false);
  memo.set('libOpen', on); if (view === 'page') setView('both');
  if (cur !== x.id) choose(x.id); else { drawEditorPane(); drawLibPane(); sidebar(); }
  drawPages();
  if (id) lookAt(`[data-f="look:${id}"]`, '#plPaste'); else if (on) $('#plQ')?.focus(); else $('#edPane .ehead [data-act="plib"]')?.focus();
}
policyDrops($('#edPane'));

// The editor's width: its right edge dragged (or the handle focused and ← →), kept for next time.
{
  const sp = $('#edSplit'), MIN = 340;
  const max = () => Math.max(MIN, innerWidth - $('.side').offsetWidth - ($('#sbPane').hidden ? 0 : $('#sbPane').offsetWidth) - ($('#libPane').hidden ? 0 : $('#libPane').offsetWidth) - 320);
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
// ---- sharing -----------------------------------------------------------------------------------
// One assignment on its own.
const AS = [
  ['moodle', 'Copy for Moodle', 'To paste into an activity’s description'],
  ['code', 'Copy the HTML code', 'For Moodle’s source view'],
  ['bare', 'Copy without the images, and download them', 'To put in Moodle one by one'],
  ['file', 'Moodle file (.html)', 'To upload as a File'],
  ['pdf', 'PDF', 'By way of the print window'],
  ['html', 'Web page (.html)', 'For any other course site'],
];
async function shareAssignment(x, as) {
  try { await imagesReady(); } catch (e) { toast(e.message, 9000); return; }
  if (as === 'moodle') toast(await copyForMoodle(x)
    ? 'Copied. In Moodle, click in the editor where it goes (for example, an Assignment’s Description) and paste. The title isn’t included: Moodle shows the activity’s name.'
    : 'Couldn’t copy here. Try the Moodle file instead.', 9000);
  if (as === 'code') toast(await copyMoodleCode(x)
    ? 'Copied the HTML code. In Moodle’s editor, open the source code view (the <> button, or Tools › Source code), paste, then save.'
    : 'Couldn’t copy here. Try the Moodle file instead.', 9000);
  if (as === 'bare') {
    const ok = await copyForMoodle(x, { named: true }), name = exportName(S, x) + ' images';
    saveBlob(new Blob([zip(moodleImages(x).map((f) => ({ ...f, name: name + '/' + f.name })))], { type: 'application/zip' }), name + '.zip');
    toast(ok ? 'Copied, with a marked place for each image, and saved the images in your Downloads. In Moodle, put each one in with the image button.' : 'Saved the images in your Downloads, but couldn’t copy the text here.', 10000);
  }
  if (as === 'file') {
    const name = exportName(S, x);
    saveBlob(new Blob([moodleFile(x, name)], { type: 'text/html' }), name + ' (Moodle).html');
    toast('Saved in your Downloads. Open it in a browser and copy, or upload it in Moodle as a File.', 7000);
  }
  if (as === 'html') { downloadHtml(S, x); toast(`Saved “${x.title}” as a web page (.html) in your Downloads.`); }
  if (as === 'pdf') { printPdf(S, x); toast('In the print dialog, choose “Save as PDF”.', 6000); }
}
function askAssignment(as, id = cur) {
  const l = S.sections.filter((x) => x.kind === 'assignment');
  if (!l.length) { toast('No assignment has instructions yet. Add some with “+ Instructions”, under the assignment table.'); return; }
  const on = l.find((x) => x.id === id) || l[0], ways = AS.filter(([k]) => k !== 'bare' || l.some(hasImages));
  dialog(`<h2 id="dlgH">Share an assignment</h2>
    <label class="fld"><span>Assignment</span><select id="shWhich">${l.map((x) => `<option value="${esc(x.id)}" ${x === on ? 'selected' : ''}>${esc(plain(x.title) || 'Untitled')}</option>`).join('')}</select></label>
    <fieldset class="ways1"><legend>As</legend>${ways.map(([k, t, sub]) => `<label class="wchk"><input type="radio" name="shAs" value="${k}" ${k === as ? 'checked' : ''}><span>${t}<small>${sub}</small></span></label>`).join('')}</fieldset>
    <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b pri" data-x="yes">Share</button></div>`, (r) => {
    if (r === 'yes') shareAssignment(l.find((x) => x.id === $('#shWhich').value), $('#sheet [name="shAs"]:checked').value);
  });
}
$('#shareBtn').addEventListener('click', () => {
  const LMS = lmsName(S);
  const n = snap ? 0 : listed().filter((y) => !y.ask).length;
  menu($('#shareBtn'), $('#shareMenu'), [...(n ? [{ k: 'left', label: `${n} thing${n === 1 ? '' : 's'} left to fill in`, sub: 'Show them' }, '-'] : []),
    { head: 'The whole syllabus' }, { k: 'print', label: 'Print or save as PDF', sub: /Mac/.test(navigator.platform) ? '⌘P' : 'Ctrl-P' }, { k: 'word', label: 'Word document (.docx)', sub: lookOf(S.options).layout === 'classic' ? 'One column, to edit' : 'Two columns, to edit' },
    ...(snap ? [] : [{ k: 'ec', label: `Copy into ${LMS}…`, sub: 'Part by part' }]), '-', { head: 'One assignment' }, { k: 'as:moodle', label: 'Copy for Moodle…' }, { k: 'as:pdf', label: 'PDF…' }, { k: 'as:html', label: 'Web page (.html)…' },
    ...(snap ? [] : ['-', { k: 'json', label: 'Download the course file', sub: 'Every year of it, to back up or give a colleague' }])],
  (k) => {
    if (k === 'left') { leftOpen = true; memo.set('leftOpen', true); drawLeft(); ($('#left [data-left]') || $('#left button')).focus(); }
    if (k === 'print') printNow();
    if (k === 'word') saveWord();
    if (k === 'ec') setWeb('ec');
    if (k.startsWith('as:')) askAssignment(k.slice(3));
    if (k === 'json') imagesReady().catch((e) => toast(e.message + ' The file has the rest.', 9000)).then(() => download(D, fileName(D).replace(/\.syllabus\.json$/, '.json')));
  });
});

// ---- saving ----------------------------------------------------------------------------------
let saveT = null, saving = null, dirty = false;
const savedText = (t, cls = '') => { const e = $('#saved'); e.textContent = t; e.className = 'saved ' + cls; phoneSaved(); };
function saveSoon() { if (trial) return; dirty = true; savedText('Edited'); clearTimeout(saveT); saveT = setTimeout(saveNow, 1200); }
async function saveNow(force) {
  if (!D || !box || trial) return;
  if (saving) { await saving; if (!dirty) return; }
  clearTimeout(saveT); dirty = false;
  savedText('Saving…');
  saving = (async () => {
    try { const r = await box.save(D, force); where = r.where; savedText(signedIn() ? `Saved in ${place()}` : 'Saved in this browser', 'ok'); $('#saved').title = where; }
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
    <div class="dlgb"><button class="b" data-x="theirs">Use the copy in ${place()}</button><button class="b pri" data-x="mine">Keep mine</button></div>`, (x) => {
    if (x === 'mine') saveNow(true);
    if (x === 'theirs') { D = docFrom(e.theirs); S = viewOf(D); snap = null; resetUndo(); dirty = false; drawAll(); getImages(); saveNow(true); }
  });
}

// ---- a small dialog --------------------------------------------------------------------------
// ok(x, d): whether it may close with x.
function dialog(html, onPick, ok) {
  const bg = $('#sheet'), d = bg.querySelector('.dlg'), back = document.activeElement;
  d.innerHTML = html; bg.hidden = false;
  (d.querySelector('.pri') || d.querySelector('button'))?.focus();
  const close = (x) => { bg.hidden = true; d.onclick = null; document.removeEventListener('keydown', key, true); back?.focus?.(); onPick?.(x); };
  const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(null); } };
  d.onclick = (e) => { const b = e.target.closest('[data-x]'); if (b && (!ok || ok(b.dataset.x, d))) close(b.dataset.x); };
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

// Using a course again: the term, and when its classes are. -> { term, terms } or null.
function askTerm(off) {
  const was = termOf(off), last = offeringOf(D).s; let list = [], got = null; const mine = new Map();   // mine: first classes given here
  const MEET = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [0, 'Sun']], dayOf = (d) => new Date(d + 'T12:00:00').getDay();
  return new Promise((done) => {
    dialog(`<h2 id="dlgH">Use again for another term</h2><p>A copy of ${esc(was)}, with its classes and due dates moved. ${esc(was)} stays as it is.</p>
      <label class="fld"><span>Term</span><input id="utTerm" value="${esc(nextTerm(was))}" autocomplete="off"></label><div id="utTerms"></div>
      <p id="utSum" class="hint" role="status"></p><p class="dlgerr" role="alert" hidden></p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b pri" data-x="ok">Start it</button></div>`, (x) => done(x === 'ok' ? got : null), (x, d) => {
      if (x !== 'ok') return true;
      const term = d.querySelector('#utTerm').value.trim(), gap = list.find((t) => !t.first || !t.days.length), err = d.querySelector('.dlgerr');
      const say = !term ? ['Give the term a name, such as Fall 2027.', '#utTerm'] : gap ? [gap.first ? 'Choose the days it meets.' : 'Give the date of the first class. A guess is fine: you can change it later under Dates…', `[data-ut="${gap.i}"]`] : null;
      if (say) { err.textContent = say[0]; err.hidden = false; d.querySelector(say[1]).focus(); return false; }
      got = { term, terms: list.length ? list.map(({ i, first, days }) => ({ i, first, days })) : null }; return true;
    });
    const d = $('#sheet .dlg'), q = (s) => d.querySelector(s), n = q('#utTerm');
    const sum = () => {
      q('.dlgerr').hidden = true; if (!list.length || list.some((t) => !t.first || !t.days.length)) { q('#utSum').textContent = list.length && !list.some((t) => t.first) ? 'Another time of year: give its first class, and the rest follows.' : ''; return; }
      const c = JSON.parse(JSON.stringify({ ...D, offerings: [{ ...off, snapshots: [] }] })); c.at = { o: off.id, v: null }; newOffering(c, n.value.trim() || was, list);
      const s = c.offerings.at(-1).s, ds = s.sections.filter((x) => x.kind === 'schedule').flatMap((x) => x.terms.flatMap((t) => t.weeks)).filter((w) => w.kind !== 'off').flatMap((w) => [w.date, w.also]).filter(Boolean).sort();
      q('#utSum').textContent = `${ds.length} classes, ${fullDate(ds[0])} to ${fullDate(ds.at(-1))}. ${s.options.newTerm ? `The breaks of ${was} are left out: add this term’s afterwards, under Dates… in the schedule.` : 'Breaks move too: check them against this year’s calendar.'}`;
    };
    const draw = () => {
      list = termsToMove(last, n.value.trim()).map((t) => ({ ...t, first: mine.has(t.i) ? mine.get(t.i).first : t.guess, days: mine.get(t.i)?.days || t.days }));
      q('#utTerms').innerHTML = list.map((t) => `<div class="utt" role="group" aria-label="${esc(t.name || 'Classes')}">${list.length > 1 ? `<div class="wlab">${esc(t.name || `Term ${t.i + 1}`)}</div>` : ''}<div class="wsg"><label class="fld"><span>First class</span><input type="date" data-ut="${t.i}" value="${esc(t.first)}"></label>
        <div class="fld"><span>Meets on</span><div class="dys" role="group" aria-label="Meets on">${MEET.filter(([k]) => (k % 6 ? true : t.days.includes(k))).map(([k, l]) => `<button type="button" data-ud="${t.i}.${k}" aria-pressed="${t.days.includes(k)}">${l}</button>`).join('')}</div></div></div></div>`).join('');
      sum();
    };
    const own = (i) => { const t = list.find((y) => y.i === i); if (!mine.has(i)) mine.set(i, { first: t.first, days: [...t.days] }); return mine.get(i); };
    n.focus(); n.select(); draw();
    d.oninput = (e) => {
      if (e.target === n) return draw();
      const i = e.target.dataset.ut; if (i == null) return; const m = own(+i), t = list.find((y) => y.i === +i); m.first = t.first = e.target.value;
      if (m.first && m.days.length === 1) { m.days = t.days = [dayOf(m.first)]; const g = e.target.closest('.utt').querySelector('.dys'); if (m.days[0] % 6 === 0) { draw(); q(`[data-ut="${i}"]`).focus(); } else for (const b of g.children) b.setAttribute('aria-pressed', String(+b.dataset.ud.split('.')[1] === m.days[0])); }
      sum();
    };
    d.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('input') && !$('#sheet').hidden) { e.preventDefault(); q('[data-x="ok"]')?.click(); } };
    d.querySelector('#utTerms').onclick = (e) => { const b = e.target.closest('[data-ud]'); if (!b) return; const [i, k] = b.dataset.ud.split('.').map(Number), m = own(i), t = list.find((y) => y.i === i); m.days = t.days = m.days.includes(k) ? m.days.filter((y) => y !== k) : [...m.days, k]; b.setAttribute('aria-pressed', String(m.days.includes(k))); sum(); };
  }).finally(() => { const d = $('#sheet .dlg'); d.oninput = d.onkeydown = null; });
}

// ---- drawing ---------------------------------------------------------------------------------
function setView(v) {
  if (webOpen) setWeb(false);
  view = v; memo.set('view', v);
  document.body.classList.remove('v-edit', 'v-both', 'v-page'); document.body.classList.add('v-' + v);
  markView(); fitZoom();
  if (S) drawSandboxPane();
}
// (with the Website panel open, none of the views is showing)
function markView() { for (const b of document.querySelectorAll('#viewSeg button')) b.setAttribute('aria-pressed', String(b.dataset.v === view && !(S && webOpen))); }
function drawAll() {
  const has = started();
  toastDone();
  $('#empty').hidden = has; $('#pagesBox').hidden = !has; $('#ptools').hidden = !has;
  document.body.classList.toggle('none', !has);
  $('#shareBtn').disabled = !has; $('#webBtn').disabled = $('#ecBtn').disabled = !has || !!snap;
  if (!has) drawWelcome();
  crumbs();
  document.title = has ? `${S.course.code || S.course.title || 'Untitled'} — Syllabus` : 'Syllabus';
  sidebar(); drawEditorPane(); drawSandboxPane(); drawPages(); drawWebPane(); webDot(); help(); phone();
}
// ---- on a phone (phone.js) -------------------------------------------------------------------
const small = window.matchMedia('(max-width: 640px), (max-height: 480px) and (pointer: coarse)');
function phone() {
  if (!small.matches || !box) return;
  drawPhone({
    S, D, changed, toast, undo, canUndo: !snap && past.length > 0, listed, readOnly: !!snap, welcome, at: S ? `${trial ? 'example' : box.id} ${D.at.o} ${D.at.v || ''} ${snap?.id || ''}` : '',
    account: signedIn() ? whoIs() : '', place: box.kind === 'dropbox' ? 'Dropbox' : 'Google Drive', places: placesNow(), says: dropboxOffered(cfg) ? '' : SAYS_LINDEN, site: S?.offering.site?.gh?.published?.url || '', behind: webBehind,
    fine: (id) => { const y = whatsLeft(S, over, lib).find((z) => z.id === id); if (y) { setFine(S, y, true); changed({ soft: true, toast: 'Not listed any more.', undo: true }); } },
    print: printNow, word: saveWord, shareOne: () => askAssignment('moodle'), start: openWelcome, acct: account,
    async courses() {
      let files = []; try { files = await box.list(); } catch (e) { toast('Couldn’t list your courses: ' + e.message); }
      const off = offeringOf(D), to = (o, v) => () => { snap = null; D.at = { o, v }; refresh({ undo: false }); };
      return { files: files.map((f) => ({ k: 'open:' + f.id, label: f.name, sub: when(f.modified), on: f.id === box.id && !trial, run: () => { if (f.id !== box.id || trial) openId(f.id); } })),
        offerings: D.offerings.length > 1 || snap ? D.offerings.map((o) => ({ k: 'off:' + o.id, label: termOf(o), on: o === off && !snap, run: to(o.id, variantOf(o, null)?.id || null) })) : [],
        versions: off.variants.map((v) => ({ k: 'var:' + v.id, label: v.name, on: v.id === D.at.v && !snap, run: to(off.id, v.id) })) };
    },
  });
}
function phoneOr() {
  document.body.classList.toggle('phone', small.matches);
  if (small.matches) { if (webOpen) setWeb(false); if (helpOpen) { helpOpen = false; help(); } phone(); } else leavePhone();
  fitZoom();
}
wirePhone(); small.addEventListener('change', () => { phoneOr(); if (!small.matches && S) drawAll(); });
function drawEditorPane() {
  if (!S) { $('#edPane').innerHTML = ''; return; }
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  if (polOf()) policyEnv();
  drawEditor($('#edPane'), S, cur, changed, v && {
    name: v.name, owns: ownsSection(D, cur),
    setOwn: (own) => { (own ? makeOwn : makeShared)(D, cur); S = viewOf(D); remember(); drawAll(); saveSoon(); },
  });
}
// The paper it prints on.
function setPaper(p) { const e = $('#paperCss') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'paperCss' })), t = `@page { size: ${p === 'a4' ? 'A4' : 'letter'}; margin: 0; }`; if (e.textContent !== t) e.textContent = t; }
async function drawPages() {
  if (!S) { $('#pages').innerHTML = ''; return; }
  await loadFonts(lookOf(S.options).style.fonts, JSON.stringify([S.course, S.offering, S.sections]));   // (measured in the style's own type)
  await document.fonts.ready;
  if (!S) return;
  useDates(S); setPaper(S.options.paper);
  const top = $('#pagesWrap').scrollTop, was = over;
  drawLook();
  const r = render(printed(S), $('#pages')); room = roomLeft();
  const ex = drawPages.ex = snap ? null : withExamples(S);   // (measured without the examples)
  if (ex) { render(printed(ex.s), $('#pages')); markExamples(ex); }
  over = r.over ? Math.max(1, Math.round(r.over / 15)) : 0;
  fitZoom(); $('#pagesWrap').scrollTop = top;
  markCurrent();
  $('#status').innerHTML = `${r.pages} page${r.pages === 1 ? '' : 's'}${lookOf(S.options).layout === 'classic' ? '' : over ? ` · <span class="warn">page 1 runs over by about ${over} line${over === 1 ? '' : 's'}</span>` : ' · page 1 fits'}${ex ? ' · grey text is an example, not printed' : ''}`;
  crumbs(); drawLeft(); if (!$('#libPane').hidden) drawLibPane();
  if (small.matches && was !== over) phone();   // (What’s left says when page 1 runs over)
}
// What's scrolled to stops below the bar above the pages.
new ResizeObserver(([e]) => { $('#pagesWrap').style.scrollPaddingTop = `${Math.ceil(e.target.offsetHeight) + 10}px`; }).observe($('#ptools'));
// Style and Layout, above the pages. (A style that has only one layout has no Layout menu.)
function drawLook() {
  const { style, layout } = lookOf(S.options), sel = $('#layoutSel');
  $('#styleName').textContent = style.name; $('#styleBtn').disabled = !!snap;
  sel.innerHTML = LAYOUTS.filter(([k]) => style.layouts.includes(k)).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');
  sel.value = layout; sel.disabled = !!snap; sel.closest('label').hidden = style.layouts.length < 2;
}
let over = 0;   // about how many lines page 1 runs over
// About how many more lines of policies page 1 has room for; null when they aren't on it (or it isn't shown).
function roomLeft() {
  const p = $('#pages .front .pol'), b = p?.closest('.sbody'); if (!b?.offsetWidth) return null;
  const r = b.getBoundingClientRect(), z = r.width / b.offsetWidth || 1;
  return Math.max(0, Math.floor((r.bottom - p.getBoundingClientRect().bottom) / z / 14.7));
}
function markExamples({ secs, head }) {
  const els = [...secs.flatMap((id) => [...document.querySelectorAll(`#pages [data-sec="${CSS.escape(id)}"]`)]),
    ...head.map((k) => $('#pages .sheet').querySelector(k === 'title' ? '.top h1' : k === 'ins' ? '.strip:not(.who1) > div:nth-child(1), .strip .pp' : '.strip:not(.who1) > div:nth-child(2), .strip .mm'))];
  for (const e of els) if (e) { e.classList.add('eg'); e.title = 'An example, not printed. Click to write yours.'; }
}
// The bar: course ▾ › offering ▾ › variant tabs; a snapshot's banner.
function crumbs() {
  const has = started();
  $('#crumb').textContent = has ? (D.course.code || D.course.title || 'Untitled course') : 'Courses';
  $('#offWrap').hidden = !has;
  if (!has) { $('#varTabs').hidden = true; $('#snapBar').hidden = true; document.body.classList.remove('snapping'); return; }
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  $('#offName').textContent = termOf(off) + (D.offerings.length > 1 ? ` (${D.offerings.indexOf(off) + 1} of ${D.offerings.length})` : '');
  $('#varTabs').hidden = !off.variants.length || !!snap;
  $('#varTabs').innerHTML = off.variants.map((x) => `<button data-v="${esc(x.id)}" aria-pressed="${x === v}" title="Version ${esc(x.name)}">${esc(x.name)}</button>`).join('') + '<button data-v="+" aria-label="Add a version" title="Add a version">+</button>';
  document.body.classList.toggle('snapping', !!snap);
  $('#snapBar').hidden = !snap && !trial;
  if (trial) $('#snapBar').innerHTML = '<span><b>An example</b>, to look around and try things in. Nothing here is saved.</span><button class="b sm" data-s="keep">Keep a copy</button><button class="b sm pri" data-s="leave">Close the example</button>';
  if (snap) $('#snapBar').innerHTML = `<span><b>${esc(snap.name)}</b>, ${esc(snap.date)}${snap.variant ? ` (${esc(snap.variant)})` : ''}: a copy as handed out, read only.</span>
    <button class="b sm" data-s="json">Download .json</button><button class="b sm danger" data-s="del">Delete this copy</button><button class="b sm pri" data-s="back">Back to editing</button>`;
}
// The pages' size: as chosen, or (Fit) as wide as the pane has room for, up to full size.
let scale = 0, printing = false;
function fitZoom() {
  const wrap = $('#pagesWrap'), inner = $('#pages'), b = $('#pagesBox');
  for (const x of document.querySelectorAll('#zoomSeg button')) x.setAttribute('aria-pressed', String(x.dataset.z === String(zoom)));
  if (printing || !wrap.clientWidth || !inner.offsetWidth) return;
  const z = zoom === 'fit' ? Math.max(0.3, Math.min(1, (wrap.clientWidth - (small.matches ? 16 : 40)) / inner.offsetWidth)) : zoom;
  const top = wrap.scrollTop, was = scale; scale = z;
  inner.style.transform = `scale(${z})`;
  b.style.height = inner.offsetHeight * z + 'px'; b.style.width = inner.offsetWidth * z + 'px';
  if (was && was !== z) wrap.scrollTop = top * z / was;   // (the same place on the page)
}
new ResizeObserver(() => fitZoom()).observe($('#pagesWrap'));
// The section being edited has one bar in the margin, beside all of it on a page (or in a column).
function markCurrent() {
  document.querySelectorAll('#pages .curbar').forEach((e) => e.remove());
  const spans = new Map();
  for (const e of document.querySelectorAll('#pages .hot')) {
    const on = e.dataset.sec === cur && view === 'both'; e.classList.toggle('cur', on);
    if (!on || !e.offsetHeight) continue;
    const s = spans.get(e.parentElement) || { first: e }; s.last = e; spans.set(e.parentElement, s);
  }
  for (const [box, { first, last }] of spans) {
    const sheet = box.closest('.sheet'), p = sheet.getBoundingClientRect(), z = p.width / sheet.offsetWidth || 1, top = first.getBoundingClientRect().top, b = document.createElement('div');
    b.className = 'curbar'; b.setAttribute('aria-hidden', 'true');
    b.style.cssText = `left:${(box.getBoundingClientRect().left - p.left) / z - 8}px;top:${(top - p.top) / z}px;height:${(last.getBoundingClientRect().bottom - top) / z}px`;
    sheet.append(b);
  }
}

const EYE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
const GRIP = '<svg width="10" height="14" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></g></svg>';
const CHEV = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const CROSS = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
let kidsOpen = memo.get('kidsOpen', true);   // the instructions, under the assignment table
// The sidebar is drawn again after every change: what has the keyboard keeps it (data-f names it).
const sideFocus = (f) => { const e = f && $(`.side [data-f="${CSS.escape(f)}"]`); e?.focus({ preventScroll: true }); return !!e; };
const keepFocus = (draw) => { const a = document.activeElement, f = a?.closest?.('.side') && a.dataset.f; draw(); if (f) sideFocus(f); };
function sidebar() {
  if (!S) { $('#secList').innerHTML = ''; $('#left').innerHTML = ''; return; }
  const { asg, kids, top } = treeOf(S), sched = S.sections.find((x) => x.kind === 'schedule'), polx = S.sections.find((x) => x.id === cur && x.kind === 'policies') || S.sections.find((x) => x.kind === 'policies');
  const row = (x, group) => {
    const kid = group === kids, id = esc(x.id), name = plain(nameOfSection(x)), n = sectionCount(x), i = group.indexOf(x);
    return `<div class="nv${kid ? ' kid' : ''}${x.hidden ? ' hid' : ''}${x.id === cur ? ' on' : ''}${x === asg && kids.length ? ' par' : ''}" role="listitem" data-sec="${id}" ${kid ? `data-under="${esc(asg.id)}"` : ''} ${x.kind === 'header' || snap ? '' : 'draggable="true"'}>
    ${x.kind === 'header' ? '<span class="gsp"></span>' : `<button class="grip" draggable="true" data-sgrip data-f="grip:${id}" aria-label="Move ${esc(name)}, ${i + 1} of ${group.length} (drag, or ↑ ↓)" title="Drag to move (or ↑ ↓)">${GRIP}</button>`}
    <button class="t" data-go="${id}" data-f="go:${id}" title="${esc(name)}" ${x.id === cur ? 'aria-current="true"' : ''}>${esc(kid ? name.replace(/\s*\(\d+(\.\d+)?%\)$/, '') : name)}</button>
    <span class="cnt">${x.kind === 'details' || !n || isEmpty(x) ? '' : n}</span>
    <span class="nva">${x.kind === 'header' ? '' : `<button class="ic" data-smore="${id}" data-f="more:${id}" aria-haspopup="menu" aria-label="More for ${esc(name)}: move, delete" title="Move, delete">${MORE}</button>`}<button class="ic eye" data-eye="${id}" data-f="eye:${id}" aria-label="${x.hidden ? 'Show' : 'Hide'} ${esc(name)} on the page" title="${x.hidden ? 'Show' : 'Hide'} on the page">${x.hidden ? EYE_OFF : EYE}</button></span>
    ${x === asg && kids.length ? `<button class="tw" data-act="kids" data-f="kids" aria-expanded="${kidsOpen}" aria-label="Instructions for each assignment" title="${kidsOpen ? 'Fold' : 'Show'} the instructions">${CHEV}</button>` : ''}</div>`;
  };
  const under = (x, label, rows) => `<div role="listitem"><div role="list" aria-label="${label}">${rows}</div></div>`;
  keepFocus(() => {
    $('#secList').innerHTML = top.map((x) => row(x, top)
      + (x === asg && (kidsOpen || !kids.length) && (kids.length || !snap) ? under(x, 'Instructions for each assignment', kids.map((y) => row(y, kids)).join('') + (snap ? '' : `<div class="nv kid" role="listitem" data-under="${esc(x.id)}"><button class="t plus" data-act="newins" data-f="newins" aria-haspopup="menu" title="A section with the full text of an assignment">+ Instructions</button></div>`)) : '')
      + (x === sched && !snap ? under(x, 'For the schedule', `<div class="nv kid" role="listitem" data-under="${esc(x.id)}"><button class="t" data-act="sandbox" data-f="sandbox" aria-pressed="${!!(schedOf() && sbOpen())}" title="Possible readings, to drag onto weeks">Readings sandbox</button><span class="cnt">${sandboxCount(S) || ''}</span></div>${lindenCan() ? `<div class="nv kid" role="listitem" data-under="${esc(x.id)}"><button class="t" data-act="papers" data-f="papers" aria-haspopup="dialog" title="From Linden, named by week, in a Drive folder or a .zip">Readings’ PDFs</button></div>` : ''}`) : '')
      + (x === polx && !snap ? under(x, 'For the policies', `<div class="nv kid" role="listitem" data-under="${esc(x.id)}"><button class="t" data-act="plib" data-f="plib" aria-pressed="${libOpen()}" title="Your university’s policies and your own, to add to this syllabus">Policy library</button></div>`) : '')).join('');
  });
  drawLeft();
}

// What's left (left.js): under the sections.
let leftOpen = memo.get('leftOpen', true), fineOpen = false;
const listed = () => whatsLeft(S, over, lib).filter((y) => !isFine(S, y));
function drawLeft() {
  if (!S || snap) { $('#left').innerHTML = ''; return; }
  const all = whatsLeft(S, over, lib), now = all.filter((y) => !isFine(S, y)), fine = all.filter((y) => isFine(S, y)), ask = now.filter((y) => y.ask);
  const item = (y, back) => { const id = esc(y.id), text = `${esc(y.what)}${y.sub ? `<small>${esc(y.sub)}</small>` : ''}`; return `<li>${y.go ? `<button class="g" data-left="${id}" data-f="left:${id}">${text}</button>` : `<span class="g">${text}</span>`}<button class="ic" data-${back ? 'unfine' : 'fine'}="${id}" data-f="fine:${id}" title="${back ? 'List it again' : 'That’s fine: don’t list it'}" aria-label="${back ? 'List again' : 'That’s fine, don’t list'}: ${esc(y.what)}">${back ? '↺' : CROSS}</button></li>`; };
  keepFocus(() => {
    $('#left').innerHTML = `<button class="wlh" data-act="left" data-f="left" aria-expanded="${leftOpen}">What’s left <span class="n${now.length ? '' : ' ok'}">${now.length || '✓'}</span></button>${!leftOpen ? '' : `<ul>${now.filter((y) => !y.ask).map((y) => item(y)).join('')}</ul>
      ${ask.length ? `<div class="wlg">Worth a look</div><ul>${ask.map((y) => item(y)).join('')}</ul>` : ''}${now.length ? '' : '<p class="note">Nothing: it’s ready to share.</p>'}
      ${fine.length ? `<button class="lnk" data-act="fine" data-f="fine" aria-expanded="${fineOpen}">${fine.length} marked fine</button>${fineOpen ? `<ul>${fine.map((y) => item(y, true)).join('')}</ul>` : ''}` : ''}`}`;
  });
}
$('#left').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset, all = whatsLeft(S, over, lib);
  if (d.act === 'left') { leftOpen = !leftOpen; memo.set('leftOpen', leftOpen); return drawLeft(); }
  if (d.act === 'fine') { fineOpen = !fineOpen; return drawLeft(); }
  if (d.left) return goTo(all.find((y) => y.id === d.left)?.go);
  const id = d.fine || d.unfine, y = all.find((z) => z.id === id); if (!y) return;
  const bs = [...$('#left').querySelectorAll('ul button.ic')], next = bs[bs.indexOf(b) + 1] || bs[bs.indexOf(b) - 1];
  setFine(S, y, !!d.fine); changed({ soft: true });
  sideFocus(next?.dataset.f) || sideFocus('fine') || sideFocus('left');
});
// To where something is missing: its section, its week, its field.
const visible = (q) => [...$('#edPane').querySelectorAll(q)].find((e) => e.offsetParent !== null);
function goTo(go) {
  if (!go) return;
  if (webOpen) setWeb(false);
  if (go.page) { if (view === 'edit') setView('both'); $('#pagesWrap').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  if (view === 'page') setView('both');
  const x = S.sections.find((y) => y.id === go.sec); if (!x) return;
  if (go.week) openWeek(x, go.week);
  if (x.kind === 'header') openWho(go.sel);
  if (go.pol != null) openPolicy(x.items[go.pol]);
  if (go.lib) { memo.set('libOpen', true); showEntry(go.lib.startsWith('look:') ? go.lib.slice(5) : ''); }
  choose(x.id, () => {
    const [ti, wi] = (go.week || '').split('.'), row = go.week && `[data-l="terms.${ti}.weeks"][data-i="${wi}"]`;
    let e;
    if (go.lib) return lookAt(`[data-f="${go.lib}"]`, `[data-f="${go.lib}"]`);
    if (row) { const w = x.terms[ti].weeks[wi]; e = !w.date && !x.noDates ? visible(`${row} [data-p$=".date"]`) : !(w.topic || w.speaker || w.talk) ? visible(`${row} .wf [data-p$=".topic"], ${row} .wf [data-p$=".speaker"]`) : visible(`${row} [data-act="add"][data-what="reading"]`); e ||= visible(row); }
    else e = (go.sel && visible(go.sel)) || visible('[data-s="first"]') || visible('.ef [data-act="add"]') || visible('.ef input, .ef button');
    if (!e) return;
    e.scrollIntoView({ block: 'center' });
    const lit = e.closest('.erow, .fld') || e; lit.classList.add('flash'); setTimeout(() => lit.classList.remove('flash'), 1400);
    if (e.nodeName === 'FIGURE') e.dispatchEvent(new MouseEvent('click', { bubbles: true })); else e.focus({ preventScroll: true });
    if (go.blank) selectBlank($('#edPane'));
  });
}
function choose(id, then) {
  cur = id; if (!kidsOpen && treeOf(S).kids.some((x) => x.id === id)) kidsOpen = true; memo.set('section', id);
  sidebar(); drawEditorPane(); drawSandboxPane(); markCurrent();
  $('#edPane').scrollTop = 0;
  then?.();
}

// sidebar: choose, show/hide, and move or delete: by dragging a row, ↑ ↓ on its handle, or its ⋯ menu
$('#secList').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.eye) return hideSection(d.eye);
  if (d.smore) return sectionMenu(b, d.smore, () => sideFocus('more:' + d.smore));
  if (d.act === 'kids') { kidsOpen = !kidsOpen; memo.set('kidsOpen', kidsOpen); return sidebar(); }
  if (d.act === 'sandbox') return toggleSandbox();
  if (d.act === 'papers') return getPapers();
  if (d.act === 'plib') return toggleLib();
  if (d.act === 'newins') return newInstructions(b);
  if (d.go) {
    if (webOpen) setWeb(false);
    choose(d.go);
    document.querySelector(`#pages [data-sec="${CSS.escape(d.go)}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    sideFocus('go:' + d.go);
  }
});
const quoted = (x) => `“${plain(nameOfSection(x))}”`;
function hideSection(id, focus) { const x = S.sections.find((y) => y.id === id); x.hidden = !x.hidden; changed({ focus }); }
function movedSection(r) { if (r) changed({ soft: true, ...(r === 'end' ? { toast: 'It now prints after the assignments’ instructions.', undo: true } : {}) }); }
function deleteSection(id) {
  const x = S.sections.find((y) => y.id === id), { kids, top } = treeOf(S), row = kids.includes(x) ? kids : top, i = row.indexOf(x), next = row[i + 1] || row[i - 1] || top[0];
  const v = variantOf(offeringOf(D), D.at.v);
  S.sections.splice(S.sections.indexOf(x), 1);
  changed({ removed: id === cur, toast: `${quoted(x)} deleted${v ? ' from every version' : ''}.`, undo: true, undoTo: id === cur ? id : null });
  sideFocus('go:' + next.id);
}
function sectionMenu(btn, id, back) {
  const x = S.sections.find((y) => y.id === id), move = (by) => () => { movedSection(stepSection(S, id, by)); back(); };
  popup(btn, [{ label: x.hidden ? 'Show on the page' : 'Hide on the page', run: () => { hideSection(id); back(); } },
    ...(canStep(S, id, -1) ? [{ label: 'Move up', run: move(-1) }] : []), ...(canStep(S, id, 1) ? [{ label: 'Move down', run: move(1) }] : []),
    ...(x.kind === 'assignment' ? [{ label: 'Share this assignment…', run: () => askAssignment('moodle', id) }] : []),
    { label: 'Delete section', danger: true, run: () => deleteSection(id) }]);
}
$('#edPane').addEventListener('click', (e) => { const b = e.target.closest('[data-act="secmore"]'); if (b) sectionMenu(b, cur, () => $('#edPane [data-act="secmore"]')?.focus()); });
// Instructions for an assignment in the table that has none, or for something else.
function newInstructions(btn) {
  const { asg } = treeOf(S), places = placesOf(S), none = asg.groups.flatMap((g) => g.items).filter((it) => it.name?.trim() && it.ins !== null && !placeOf(it, places));
  const make = (it) => { const was = cur, y = instructionsFor(S, it); kidsOpen = true; changed({ go: y.id, focus: it ? '.rte' : '[data-p="__title"]', toast: `${quoted(y)} added. It prints after the table and the schedule.`, undo: true, undoTo: was }); };
  if (!none.length) return make(null);
  popup(btn, [{ head: 'Instructions for' }, ...none.map((it) => ({ label: plain(it.name), run: () => make(it) })), { label: 'Something else…', run: () => make(null) }]);
}
let sdrag = null;   // the id of the section being dragged
const undrop = () => document.querySelectorAll('#secList .dropa, #secList .dropb').forEach((x) => x.classList.remove('dropa', 'dropb'));
$('#secList').addEventListener('dragstart', (e) => {
  const r = e.target.closest('.nv[draggable="true"]'); if (!r) return;
  sdrag = r.dataset.sec; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '');
  try { e.dataTransfer.setDragImage(r, 10, 14); } catch { /* fine */ }
  r.classList.add('dragging');
});
// Where it would go: { id, after, el } (el: the row that shows the line). Instructions stay among instructions.
function sTarget(e) {
  const r = e.target.closest('.nv'); if (!sdrag || !r) return null;
  const { kids } = treeOf(S), kid = kids.some((x) => x.id === sdrag), b = r.getBoundingClientRect(), under = r.dataset.under;
  let id = r.dataset.sec, after = e.clientY > b.top + b.height / 2, el = r;
  if (kid) { if (under !== treeOf(S).asg.id) return null; if (!id) { id = kids.at(-1).id; after = true; el = $(`#secList [data-sec="${CSS.escape(id)}"]`); } }
  else {
    if (under) { id = under; after = true; }
    if (S.sections[0].id === id) after = true;   // (the header stays first)
    if (after) el = [...document.querySelectorAll(`#secList [data-under="${CSS.escape(id)}"]`)].at(-1) || $(`#secList [data-sec="${CSS.escape(id)}"]`);
  }
  return id === sdrag ? null : { id, after, el };
}
$('#secList').addEventListener('dragover', (e) => { const t = sTarget(e); undrop(); if (!t) return; e.preventDefault(); t.el.classList.add(t.after ? 'dropa' : 'dropb'); });
$('#secList').addEventListener('dragleave', (e) => { if (!$('#secList').contains(e.relatedTarget)) undrop(); });
$('#secList').addEventListener('drop', (e) => { const t = sTarget(e), id = sdrag; undrop(); if (!t) return; e.preventDefault(); sdrag = null; movedSection(placeSection(S, id, t.id, t.after)); });
$('#secList').addEventListener('dragend', () => { sdrag = null; undrop(); document.querySelectorAll('#secList .dragging').forEach((x) => x.classList.remove('dragging')); });
$('#secList').addEventListener('keydown', (e) => { const g = e.target.closest('[data-sgrip]'); if (!g || !/^Arrow(Up|Down)$/.test(e.key)) return; e.preventDefault(); movedSection(stepSection(S, g.closest('.nv').dataset.sec, e.key === 'ArrowUp' ? -1 : 1)); });

// the page: a click chooses what was clicked (a week, a paragraph) in the editor
$('#pages').addEventListener('click', (e) => {
  const hit = e.target.closest('[data-sec]'); if (!hit || e.target.closest('a')) return;
  if (small.matches) return phoneTap(e.target, hit.dataset.sec);
  if (e.target.closest('.eg')) return goTo({ sec: hit.dataset.sec, sel: hit.dataset.sec !== 'header' ? (S.sections.find((x) => x.id === hit.dataset.sec)?.kind === 'schedule' ? '' : '.ef input, .ef textarea, .rte') : `[data-p="${e.target.closest('h1') ? 'course.code' : e.target.closest('.strip:not(.who1) > :first-child, .strip .pp') ? 'offering.instructor.name' : 'offering.meetings.time'}"]` });
  const w = e.target.closest('[data-w]'), b = e.target.closest('[data-i]'), a = e.target.closest('[data-a]'), q = e.target.closest('[data-q]');
  if (q) openPolicy(S.sections.find((x) => x.id === hit.dataset.sec)?.items?.[q.dataset.q]);
  if (w) openWeek(S.sections.find((x) => x.id === hit.dataset.sec), w.dataset.w);
  choose(hit.dataset.sec, () => {
    if (view === 'page') return;
    let row = null;
    if (w) { const [ti, wi] = w.dataset.w.split('.'); row = $('#edPane').querySelector(`[data-l="terms.${ti}.weeks"][data-i="${wi}"]`); }
    else if (a) { const [g, i] = a.dataset.a.split('.'); row = $('#edPane').querySelector(`[data-l="groups.${g}.items"][data-i="${i}"]`); }
    else if (q) row = $('#edPane').querySelector(`.pr[data-i="${q.dataset.q}"]`);
    else if (b && b.dataset.sec === hit.dataset.sec) row = $('#edPane').querySelector(`[data-l="blocks"][data-i="${b.dataset.i}"], .rte [data-bi="${b.dataset.i}"]`);
    if (!row) return;
    row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1400);
    if (row.nodeName === 'FIGURE') { row.dispatchEvent(new MouseEvent('click', { bubbles: true })); return; }
    if (row.closest('.rte')) { const ed = row.closest('.rte'); ed.focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(row); r.collapse(true); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    else (row.querySelector('.wf [data-p$=".topic"], .wf [data-p$=".speaker"]') || row.querySelector('textarea,input'))?.focus({ preventScroll: true });
  });
});

// adding a section
const scaleFor = (name) => { const k = uniOf(name), mine = lib?.uni; return (mine?.scale && (!name || mine.name === name) ? mine.scale : k?.scale ? scaleRows(k.scale) : []).map((r) => [...r]); };
const NEW = {
  text: ['Text', 'A heading and a paragraph', () => ({ kind: 'text', title: 'Text', text: '' })],
  list: ['List', 'Such as learning objectives', () => ({ kind: 'list', title: 'Learning objectives', items: [''] })],
  policies: ['Policies', 'Each with a title', () => ({ kind: 'policies', title: 'Course policies', items: [] })],
  assignments: ['Assignment table', 'Names, due dates and weights', () => ({ kind: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: [] }] })],
  schedule: ['Schedule', 'Weeks, topics and readings', () => ({ kind: 'schedule', title: 'Tentative schedule', lede: '', terms: [{ name: 'Fall Term', weeks: [] }] })],
  scale: ['Grading scale', 'Your university’s, or a common one to change', () => ({ kind: 'scale', title: 'Grading scale', text: '', rows: scaleFor(S?.course.institution) })],
  assignment: ['Assignment instructions', 'The full text of one assignment', () => ({ kind: 'assignment', title: 'New assignment', blocks: [{ t: 'p', text: '' }] })],
  details: ['Text with headings', 'Longer, with lists, tables and images', () => ({ kind: 'details', title: 'More information', blocks: [{ t: 'p', text: '' }] })],
};
function menu(btn, m, items, onPick) {
  if (!m.hidden) { m.hidden = true; btn.setAttribute('aria-expanded', 'false'); return; }
  m.innerHTML = items.map((it) => it === '-' ? '<hr>' : it.head ? `<div class="mh">${esc(it.head)}</div>` : `<button role="menuitem" data-k="${esc(it.k)}" ${it.on ? 'aria-checked="true" class="on"' : ''} ${it.danger ? 'class="danger"' : ''}>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</button>`).join('');
  m.hidden = false; btn.setAttribute('aria-expanded', 'true');
  // (all of it on the screen: shorter, or above its button when there's more room there)
  m.style.maxHeight = m.style.top = m.style.bottom = ''; const mr = m.getBoundingClientRect(), br = btn.getBoundingClientRect(), under = innerHeight - mr.top - 8;
  if (mr.bottom > innerHeight - 8) { if (br.top - 12 > under) { m.style.top = 'auto'; m.style.bottom = 'calc(100% + 4px)'; m.style.maxHeight = `${br.top - 12}px`; } else m.style.maxHeight = `${under}px`; }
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
$('#addSecBtn').addEventListener('click', () => menu($('#addSecBtn'), $('#addSecMenu'), Object.entries(NEW).map(([k, [label, sub]]) => ({ k, label, sub })), (k) => {
  const x = NEW[k][2](); x.id = newId(S, k); x.hidden = false;
  addSection(S, x, cur); cur = x.id; memo.set('section', cur); if (k === 'assignment') kidsOpen = true;
  changed({}); (visible('[data-p="__title"]') || visible('.ef [data-act="add"], .ef input'))?.focus();
}));

// ---- syllabi: open, import, blank, delete ---------------------------------------------------
const THIS_TERM = () => { const d = new Date(), m = d.getMonth(), y = d.getFullYear(); return m > 9 ? `Winter ${y + 1}` : m < 2 ? `Winter ${y}` : `Fall ${y}`; };
function blankSyllabus({ code = '', title = '', term = THIS_TERM(), uni = '' } = {}) {
  const y = +(/\d{4}/.exec(term)?.[0] || new Date().getFullYear()), fullYear = /full|year|\d{4}\s*-\s*\d/i.test(term), season = /winter|spring|summer|fall/i.exec(term)?.[0];
  const names = fullYear ? ['Fall Term', 'Winter Term'] : [season ? `${season[0].toUpperCase()}${season.slice(1).toLowerCase()} Term` : ''];
  return normalize({ v: 1, dated: todayIso(), course: { code, title, institution: uni },
    offering: { term, startYear: y, fullYear, website: '', instructor: { name: '', email: '', office: '' }, meetings: { time: '', room: '' }, ...uniSite(uni) },
    sections: [{ id: 'header', kind: 'header', title: 'Header' }, { id: 'description', kind: 'text', title: 'Course description', text: '' },
      { id: 'objectives', kind: 'list', title: 'Learning objectives', items: [''] }, NEW.assignments[2](), NEW.policies[2](), { ...NEW.schedule[2](), terms: names.map((name) => ({ name, weeks: [] })) }, { ...NEW.scale[2](), rows: scaleFor(uni) }]
      .map((x) => ({ id: x.id || x.kind, ...x })),
    options: { schedule: { weeks: 'term', print: DEFAULT_PRINT.map((p) => ({ ...p })) } } });
}
// (a library address of your own, for the course's website)
const uniSite = (name) => (lib?.uni?.proxy && lib.uni.name === name && lib.uni.proxy !== uniOf(name)?.proxy ? { site: { proxy: lib.uni.proxy } } : {});
// Your university: the setting, else the one in the newest course (and none on a first visit).
async function myUni() {
  try { lib = fixLib(await box.library()); } catch { /* without it */ }
  if (lib) lib.uni = fixUni(lib.uni) || undefined;
  if (lib?.uni) return lib.uni.name;
  try { const f = (await box.list())[0]; return f ? (await box.peek(f.id)).course?.institution || '' : ''; } catch { return ''; }
}
async function saveUni(uni) {
  try { lib = fixLib(await box.saveLibrary((l) => Object.assign(fixLib(l), { uni: fixUni(uni) }))); return true; } catch (e) { toast('Couldn’t save your university: ' + e.message, 8000); return false; }
}
async function askUni() {
  await myUni(); const mine = S?.sections.find((x) => x.kind === 'scale')?.rows, had = lib?.uni || (S?.course.institution && !trial ? fixUni({ name: S.course.institution }) : null);
  let read = null;
  dialog(uniHtml(had, mine), async (x) => { if (x === 'ok' && await saveUni(read().uni)) { toast('Saved. New syllabi start with it.'); if (!started()) drawWelcome(); } }, (x, d) => {
    if (x !== 'ok') return true; const r = read(); if (r.uni) return true;
    const e = d.querySelector('.dlgerr'); e.textContent = r.say; e.hidden = false; r.at.focus(); return false;
  });
  read = wireUni($('#sheet .dlg'), had, mine);
}
const savedOk = () => savedText(signedIn() ? `Saved in ${place()}` : 'Saved in this browser', 'ok');
// A syllabus just imported or started: a course of its own, or another offering of a course
// already here (same code).
async function adopt(s, msg) {
  clearTimeout(autoT); if (autoRun) await autoRun;
  if (dirty) await saveNow();
  let files = [];
  try { files = await box.list(); } catch { /* just a new course */ }
  const code = s.course.code || s.course.title, same = code && (files.find((f) => f.name === code) || files.find((f) => f.name.startsWith(code + ' ')));
  let into = null;
  if (same) {
    into = await new Promise((done) => dialog(`<h2 id="dlgH">Another offering of ${esc(code)}?</h2>
      <p>You already have ${esc(code)}. Add “${esc(s.offering.term || 'this syllabus')}” to it as another offering (year or term), or keep it as a course of its own?</p>
      <div class="dlgb"><button class="b" data-x="new">A course of its own</button><button class="b pri" data-x="add">Add to ${esc(code)}</button></div>`, done));
    if (into === null) { useDates(S); return; }
  }
  snap = null; cur = 'header'; welcome = trial = false;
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
  return true;
}
async function openFile(file) {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    let s, kept = false;   // (kept: a file of Syllabus's own, with nothing to review)
    if (/\.(bib|ris)$/i.test(file.name)) return importReadings(file);
    if (/\.tex$/i.test(file.name)) s = withUsual(importTex(new TextDecoder().decode(bytes), { dates: usual('dates') }));
    else if (/\.json$/i.test(file.name) || bytes[0] === 0x7b) {
      const j = JSON.parse(new TextDecoder().decode(bytes)); kept = true;
      if (Array.isArray(j) || (Array.isArray(j.items) && !j.sections)) return importReadings(file);
      s = j.v === 2 ? viewOf(docFrom(j)) : normalize(j);
      if (j.v === 2) { if (dirty) await saveNow(); D = docFrom(j); S = viewOf(D); snap = null; cur = 'header'; welcome = trial = false; resetUndo(); const r = await box.create(D); where = r.where; savedOk(); drawAll(); toast(`Opened ${file.name}: ${D.offerings.length} offering${D.offerings.length === 1 ? '' : 's'}.`); return; }
    } else s = withUsual(await importDocx(bytes, { dates: usual('dates') }));
    if (!s.course || !s.sections) throw new Error('not a syllabus');
    if (!s.course.institution) s.course.institution = await myUni(); else if (!lib) await myUni();
    const site = uniSite(s.course.institution).site; if (site && !kept) s.offering.site ??= site;
    if (!await adopt(s, kept ? `Opened ${file.name}.` : '') || kept) return;
    dialog(reviewHtml(S, file.name), (x) => { if (x?.startsWith('go:')) { const id = x.slice(3); if (S.sections.some((y) => y.id === id)) { if (!small.matches) choose(id); } } });
  } catch (err) { console.error(err); toast(`Couldn’t read ${file.name}: ${err.message}`); }
}
async function openId(id) {
  clearTimeout(autoT); if (autoRun) await autoRun;   // (what it published is kept in the file that's open)
  if (dirty) await saveNow();
  let old = false;
  try { const r = await box.open(id); old = r && r.s.v !== 2; D = r ? docFrom(r.s) : null; S = D ? viewOf(D) : null; where = r?.where || ''; }
  catch (e) { toast('Couldn’t open it: ' + e.message); return; }
  snap = null; welcome = trial = false;
  if (old) setTimeout(saveSoon, 0);   // a stage-2 file: saved as a course file (and renamed)
  if (S && !S.sections.some((x) => x.id === cur)) cur = 'header';
  resetUndo(); savedText(S ? (signedIn() ? `In ${place()}` : 'In this browser') : ''); drawAll(); getImages();
}
const pick = () => $('#fileIn').click();
// ---- the first page: no syllabus yet, or "New syllabus…" ---------------------------------------
const when = (t) => { const d = new Date(t), day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(new Date()) - day(d)) / 86400000); return Number.isNaN(n) ? '' : n < 1 ? 'Edited today' : n < 2 ? 'Edited yesterday' : `Edited ${(d.getFullYear() === new Date().getFullYear() ? monthDay : fullDate)(iso(d.getFullYear(), d.getMonth(), d.getDate()))}`; };
async function drawWelcome() {
  const back = S && welcome;
  $('#empty').innerHTML = `${back ? `<button class="lnk back" data-w1="back">← Back to ${esc(S.course.code || S.course.title || 'your syllabus')}</button>` : ''}<h1 tabindex="-1">Start a syllabus</h1>
    <p class="lead">Write it once: Syllabus lays out the pages, keeps the dates straight, and makes the PDF, the course website and next year’s version.</p>
    <div class="ways"><section class="way"><h2>Bring in one you have</h2><p>It’s split into sections you can edit. The original isn’t changed.</p><div class="dz"><button class="b pri" data-w1="import">Choose a file…</button><span class="note">or drop it here: Word (.docx), LaTeX (.tex) or a Syllabus file</span></div></section>
    <form class="way" id="newForm"><h2>Start a new one</h2><p>Leave out what you don’t know yet.</p><div class="g2"><label class="fld"><span>Course code</span><input id="nwCode" placeholder="PHIL 1000" autocomplete="off"></label><label class="fld"><span>Title</span><input id="nwTitle" placeholder="Introduction to Philosophy" autocomplete="off"></label></div><div class="g2"><label class="fld"><span>Term</span><input id="nwTerm" value="${esc(THIS_TERM())}" autocomplete="off"></label><label class="fld"><span>University</span><input id="nwUni" list="uniList" autocomplete="off"></label></div><button class="b pri">Start</button></form></div>
    <h2 class="oh">Or open</h2><div class="yours"><button data-w1="example"><b>An example</b><span>A made-up course, to look around and try things in</span></button></div>
    <p class="note where">${signedIn() ? `Kept in your ${place() === 'Drive' ? 'Google Drive' : 'Dropbox'}, in “${APP_FOLDER}”.` : dropboxOffered(cfg) ? 'Kept in this browser. <button class="lnk" data-w1="signin">Sign in</button> to keep your syllabi in your Google Drive or Dropbox, on any computer.' : 'Kept in this browser. <button class="lnk" data-w1="signin">Sign in with Google</button> to keep your syllabi in your Drive, on any computer. ' + SAYS_LINDEN} <a href="privacy.html" target="_blank" rel="noopener">Privacy</a> · <a href="terms.html" target="_blank" rel="noopener">Terms</a></p>`;
  myUni().then((n) => { const i = $('#nwUni'); if (i && !i.value && n && !/^an example$/i.test(n)) i.value = n; });
  let files = []; try { files = await box.list(); } catch { /* the bar says what's wrong */ }
  if (started() || $('#empty [data-w1^="open:"]')) return;
  $('#empty .yours')?.insertAdjacentHTML('afterbegin', files.map((f) => `<button data-w1="open:${esc(f.id)}"><b>${esc(f.name)}</b><span class="r">${esc(when(f.modified))}</span></button>`).join(''));
}
$('#empty').addEventListener('click', (e) => {
  const k = e.target.closest('[data-w1]')?.dataset.w1; if (!k) return;
  if (k === 'back') return leaveWelcome();
  if (k === 'import') pick();
  if (k === 'example') openExample();
  if (k === 'signin') $('#acctBtn').click();
  if (k.startsWith('open:')) openId(k.slice(5));
});
$('#empty').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = (id) => $(id).value.trim(), f = { code: v('#nwCode'), title: v('#nwTitle'), term: v('#nwTerm') || undefined, uni: uniOf(v('#nwUni'))?.name || v('#nwUni') };
  if (f.uni && !lib?.uni) await saveUni({ name: f.uni });
  if (await adopt(withUsual(blankSyllabus(f)))) $(`#edPane [data-p="${!f.code ? 'course.code' : !f.title ? 'course.title' : 'offering.instructor.name'}"]`)?.focus();
});
function leaveWelcome() { welcome = false; drawAll(); $(small.matches ? '#phTop button' : '#openBtn').focus(); }
async function openWelcome() { if (webOpen) setWeb(false); welcome = true; drawAll(); $('#pagesWrap').scrollTop = 0; $('#empty h1').focus(); }
async function openExample() {
  if (dirty) await saveNow();
  D = docFrom(exampleSyllabus()); D.pool = exampleSyllabus().pool; const o = D.offerings[0].s.options; o.paper = usual('paper'); setDateOrder(D, usual('dates')); S = viewOf(D); snap = null; cur = 'header'; welcome = false; trial = true;
  resetUndo(); savedText(''); drawAll();
  if (!memo.get('toured') && !small.matches) { memo.set('toured', true); toast('New here? The tour takes a minute.', 15000, [{ label: 'Take the tour', run: () => startTour({ setView }) }]); }
}
$('#fileIn').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) openFile(f); });
$('#openBtn').addEventListener('click', async () => {
  const m = $('#openMenu');
  if (!m.hidden) return menu($('#openBtn'), m);
  let files = [];
  try { files = await box.list(); } catch (e) { toast('Couldn’t list your courses: ' + e.message); }
  menu($('#openBtn'), m, [{ head: signedIn() ? `Courses in ${place()} › ${APP_FOLDER}` : 'Courses in this browser' },
    ...files.map((f) => ({ k: 'open:' + f.id, label: f.name, on: f.id === box.id && !!S && !trial })),
    ...(files.length ? [] : [{ head: 'None yet' }]), '-',
    { k: 'new', label: 'New syllabus…', sub: 'Import one, or start from blank' }, { k: 'uni', label: 'Your university…', sub: lib?.uni?.name || 'Its grading scale and library, for new syllabi' },
    ...(D && !trial && !welcome ? ['-', { k: 'delete', label: 'Delete this course…', danger: true }] : [])],
  async (k) => {
    if (k.startsWith('open:')) openId(k.slice(5));
    if (k === 'new') openWelcome();
    if (k === 'uni') askUni();
    if (k === 'delete') dialog(`<h2 id="dlgH">Delete ${esc(fileName(D).replace(/\.syllabus\.json$/, ''))}?</h2><p>All ${D.offerings.length} of its offerings, with their versions and kept copies. ${box.kind === 'dropbox' ? 'It goes to Dropbox’s deleted files, where you can still restore it for 30 days.' : box.kind === 'drive' ? 'It goes to Drive’s trash, where you can still restore it for 30 days.' : 'It’s removed from this browser and can’t be brought back. To keep a copy, download the course file first (Share).'}</p>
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
$('#offBtn').addEventListener('click', () => {
  const m = $('#offMenu');
  if (!m.hidden) return menu($('#offBtn'), m);
  const off = offeringOf(D), v = variantOf(off, D.at.v);
  menu($('#offBtn'), m, [{ k: 'next', label: 'Use again for another term…', sub: 'A copy, with its dates moved to next year or any term' }, '-', { head: 'This course' },
    ...D.offerings.map((o) => ({ k: 'off:' + o.id, label: termOf(o), on: o === off && !snap, sub: o.variants.length ? o.variants.map((x) => x.name).join(' · ') : '' })),
    ...(off.snapshots.length ? ['-', { head: 'As handed out' }, ...off.snapshots.slice().reverse().map((x) => ({ k: 'snap:' + x.id, label: x.name, sub: x.date + (x.variant ? ' · ' + x.variant : ''), on: snap === x }))] : []),
    '-', { k: 'snap', label: 'Keep a copy as handed out…', sub: 'Frozen, to look back at after later changes' },
    ...(v ? ['-', { head: 'Versions of this syllabus' }, { k: 'addv', label: 'Add a version…', sub: 'For another instructor or section' }, { k: 'renv', label: `Rename ${v.name}…` }, { k: 'delv', label: `Delete ${v.name}…`, danger: true }]
      : [{ k: 'addv', label: 'More than one instructor or section…', sub: 'Versions that share most of the syllabus' }]),
    ...(D.offerings.length > 1 ? ['-', { k: 'deloff', label: `Delete ${termOf(off)}…`, danger: true }] : [])],
  async (k) => {
    if (k.startsWith('off:')) { snap = null; D.at = { o: k.slice(4), v: variantOf(offeringOf(D, k.slice(4)), null)?.id || null }; return refresh({ undo: false }); }
    if (k === 'next') {
      const got = await askTerm(off); if (!got) return; const { term } = got;
      snap = null; newOffering(D, term, got.terms); leftOpen = true; memo.set('leftOpen', true); refresh();
      toast(`${term} started. “What’s left”, under the sections, lists what to change.`, 8000);
    }
    if (k === 'addv') {
      const first = off.variants.length ? null : await askName('More than one version', 'Name of this version', initials(S.offering.instructor?.name) || 'A', 'Next', 'For a course with several instructors or sections. Versions share the syllabus; each can have its own course and instructor details, and its own copy of any section. First, name the one you have now.');
      if (!off.variants.length && !first) return;
      const name = await askName('Add a version', 'Name of the new version', '', 'Add', 'It starts as a copy of the one you’re on, e.g. another instructor’s section.');
      if (!name) return;
      addVariant(D, name, first); refresh();
      toast(`${name} added. Its course and instructor details are its own; other sections are shared until you make one its own.`, 7000);
    }
    if (k === 'renv') { const name = await askName('Rename version', 'Name', v.name, 'Rename'); if (name) { v.name = name; refresh(); } }
    if (k === 'delv') dialog(`<h2 id="dlgH">Delete ${esc(v.name)}?</h2><p>Its own details and sections go; shared sections stay with the others.${off.variants.length === 2 ? ' With one left, there are no versions to choose from any more.' : ''} ⌘Z brings it back.</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => { if (x === 'yes') { deleteVariant(D, v.id); refresh(); } });
    if (k === 'snap') {
      const name = await askName('Keep a copy as handed out', 'Name', 'Handed out', 'Keep it', `A frozen copy of ${esc(termOf(off))}${v ? ` (${esc(v.name)})` : ''} as it is now, to look back at after later changes.`);
      if (name) { takeSnapshot(D, name); remember(); saveSoon(); toast(`“${name}” kept. It’s in the term’s menu.`); }
    }
    if (k.startsWith('snap:')) { snap = off.snapshots.find((x) => x.id === k.slice(5)); S = normalize(JSON.parse(JSON.stringify(snap.s))); drawAll(); }
    if (k === 'deloff') dialog(`<h2 id="dlgH">Delete ${esc(termOf(off))}?</h2><p>With its versions and kept copies. ⌘Z brings it back.</p>
      <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => {
      if (x !== 'yes') return;
      D.offerings.splice(D.offerings.indexOf(off), 1); D.at = { o: D.offerings.at(-1).id, v: D.offerings.at(-1).variants[0]?.id || null }; snap = null; refresh();
    });
  });
});
const initials = (n) => String(n || '').split(/[,;&(]|\band\b/)[0].trim().replace(/^(prof\.?|dr\.?)\s+/i, '').split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join('');
$('#varTabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-v]'); if (!b) return;
  if (b.dataset.v === '+') { $('#offBtn').click(); setTimeout(() => $('#offMenu [data-k="addv"]')?.click(), 0); return; }
  D.at.v = b.dataset.v; refresh({ undo: false });
});
$('#snapBar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-s]'); if (!b) return;
  if (b.dataset.s === 'leave') { openId(); return; }
  if (b.dataset.s === 'keep') { trial = false; box.create(D).then((r) => { where = r.where; savedOk(); drawAll(); toast('Kept, as a course of your own.'); }).catch((err) => { trial = true; toast('Couldn’t save it: ' + err.message); }); return; }
  if (!snap) return;
  if (b.dataset.s === 'back') { snap = null; S = viewOf(D); drawAll(); }
  if (b.dataset.s === 'json') download(snap.s, `${D.course.code || 'syllabus'} ${termOf(offeringOf(D))} – ${snap.name}.json`.replace(/[\\/:*?"<>|]/g, '-'));
  if (b.dataset.s === 'del') dialog(`<h2 id="dlgH">Delete the copy “${esc(snap.name)}”?</h2><p>⌘Z brings it back.</p><div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b danger" data-x="yes">Delete</button></div>`, (x) => {
    if (x !== 'yes') return;
    const off = offeringOf(D); off.snapshots = off.snapshots.filter((y) => y !== snap); snap = null; refresh();
  });
});

// ---- signing in: Google Drive or Dropbox --------------------------------------------------------
function needBar(msg, tap) {
  const b = $('#needBar'); b.onclick = null;
  if (!msg) { b.hidden = true; return; }
  b.innerHTML = `${esc(msg)} ${tap ? '<button class="b sm pri" data-go>Sign in</button> ' : ''}<button class="b sm" data-not>Not now</button>`; b.hidden = false;
  b.querySelector('[data-not]').onclick = (e) => { e.stopPropagation(); b.hidden = true; };
  if (tap) b.querySelector('[data-go]').onclick = tap;
}
// (Dropbox's page, in a window of its own, so what's open here stays.)
const needDropbox = (msg) => needBar(msg, () => dbxAuth.ask({ aside: true }));
function acct() {
  const on = signedIn(), who = on && whoIs();
  $('#acctBtn').textContent = on ? who.split('@')[0] : 'Sign in';
  $('#acctBtn').title = on ? `Signed in${who.includes('@') ? ' as ' + who : ''}: syllabi are kept in ${place()} › ${APP_FOLDER}` : dropboxOffered(cfg) ? 'Sign in to keep your syllabi in Google Drive or Dropbox' : 'Sign in with Google to keep your syllabi in Drive. ' + SAYS_LINDEN;
}
const makeBox = (kind) => (kind === 'dropbox' ? makeDropboxStorage(dbx, memo) : makeDriveStorage(drive, memo));
async function useCloud(kind, first) {
  const local = D && !trial && box?.kind === 'local' ? D : null;
  if (dirty) await saveNow();
  const had = box?.kind === 'local' ? fixLib(await box.library()) : null;   // (the policy library goes along)
  box = makeBox(kind); memo.set('drive', kind === 'drive' || null); memo.set('dropbox', kind === 'dropbox' || null); acct();
  noLinden = lindenTried = false; lindenAsk = null;
  if (first && (had?.saved.length || had?.mine.length || Object.keys({ ...had?.york, ...had?.over }).length)) box.saveLibrary((l) => mergeLib(fixLib(l), had)).then(() => readLib(true), (e) => console.warn('Policy library not copied:', e.message));
  savedText('Opening…');
  try {
    const files = await box.list();
    if (first && local && !files.some((f) => f.name === fileName(local).replace(/\.syllabus\.json$/, ''))) {
      D = local; S = viewOf(D); snap = null; const r = await box.create(D); where = r.where; resetUndo(); drawAll();
      savedText(`Saved in ${place()}`, 'ok'); toast(`Copied ${fileName(D).replace(/\.syllabus\.json$/, '')} to your ${place()}, in “${APP_FOLDER}”.`, 6000);
      return;
    }
    await openId();
  } catch (e) { savedText('Not opened', 'warn'); toast(`Couldn’t reach ${place()}: ${e.message}`, 6000); }
}
async function signOut() {
  if (dirty) await saveNow();
  const was = place(); (box.kind === 'dropbox' ? dbxAuth : auth).signOut(); memo.set('drive', null); memo.set('dropbox', null);
  noLinden = lindenTried = false; lindenAsk = null;
  box = makeLocalStorage(memo); acct(); await openId(); toast(`Signed out. Your syllabi are still in ${was}.`);
}
$('#acctBtn').addEventListener('click', () => {
  if (signedIn() && !small.matches) return menu($('#acctBtn'), $('#openMenu'), [{ head: whoIs().includes('@') ? whoIs() : 'Signed in' }, { k: 'out', label: 'Sign out', sub: `Syllabi stay in ${place()}` }], (k) => { if (k === 'out') signOut(); });
  account();
});
function withGoogle() {
  if (!cfg.clientId || !window.google?.accounts) { toast('Google sign-in didn’t load. Are you online?'); return; }
  auth.ask(); auth.getToken().then(() => { needBar(null); useCloud('drive', true); });
}
function account() {
  if (signedIn()) return signOut();
  if (!dropboxOffered(cfg)) return withGoogle();
  dialog(`<h2 id="dlgH">Where should your syllabi be kept?</h2><p>In your own storage, in a folder called “${APP_FOLDER}”. If you use Linden, choose the one your Linden library is in.</p>
    <div class="places"><button class="b" data-x="google"><b>Google Drive</b><span>${SAYS_LINDEN}</span></button><button class="b" data-x="dropbox"><b>Dropbox</b><span>${SAYS_LINDEN_DBX}</span></button></div>
    <div class="dlgb"><button class="b" data-x="no">Cancel</button></div>`, async (x) => {
    if (x === 'google') withGoogle();
    if (x === 'dropbox') { if (dirty) await saveNow(); if (dirty) { toast('Your last change isn’t saved yet. Try again in a moment.'); return; } dbxAuth.ask(); }
  });
}

// ---- the rest of the bar ---------------------------------------------------------------------
$('#viewSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { setView(b.dataset.v); markCurrent(); } });
$('#zoomSeg').addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; zoom = b.dataset.z === 'fit' ? 'fit' : +b.dataset.z; memo.set('zoom', zoom); fitZoom(); });
$('#undoBtn').addEventListener('click', () => undo());
$('#uniList').innerHTML = uniOptions();
$('#layoutSel').addEventListener('change', (e) => { if (snap) return; if (e.target.value) S.options.layout = e.target.value; else delete S.options.layout; changed({ soft: true }); });
// Paper, and which way round dates are: this syllabus's, and what the next new course starts with.
function setPrint(k, v) {
  if (k === 'paper') S.options.paper = v; else { absorb(D, S); setDateOrder(D, v); S = viewOf(D); }
  memo.set(k, v);
  if (k === 'paper') changed({ soft: true }); else { remember(); drawAll(); saveSoon(); }
  if (!$('#stylePop').hidden) drawStyles($('#stylePop'), { S, changed, setPrint });
}
// A first guess for a new course, by where the browser is: letter and "Oct 9" in the Americas, else A4 and "9 Oct".
const awayFrom = () => { try { return !/^(America|US|Canada|Etc)\/|^Pacific\/Honolulu$|^(UTC|GMT)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'); } catch { return false; } };
const usual = (k) => memo.get(k, null) || (k === 'paper' ? (awayFrom() ? 'a4' : 'letter') : awayFrom() ? 'dmy' : 'mdy');
const withUsual = (s) => { for (const k of ['paper', 'dates']) s.options[k] ??= usual(k); return s; };
// The Style panel: open until closed, a click elsewhere, or Escape.
function setStyles(v, focus) {
  const p = $('#stylePop'); if (v && (!S || snap)) return;
  p.hidden = !v; $('#styleBtn').setAttribute('aria-expanded', String(v));
  if (v) { drawStyles(p, { S, changed, setPrint }); p.querySelector('[data-style][aria-pressed="true"]')?.focus({ preventScroll: true }); } else { p.innerHTML = ''; if (focus) $('#styleBtn').focus(); }
}
$('#styleBtn').addEventListener('click', () => setStyles($('#stylePop').hidden, true));
$('#stylePop').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) setStyles(false, true); });
$('#stylePop').addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); setStyles(false, true); } });
document.addEventListener('pointerdown', (e) => { if (!$('#stylePop').hidden && !e.target.closest('#stylePop, #styleBtn')) setStyles(false); });
// ---- help ------------------------------------------------------------------------------------
let helpOpen = false;
function help() {
  $('#help').hidden = !helpOpen; $('#helpBtn').setAttribute('aria-expanded', String(helpOpen));
  if (helpOpen) drawHelp($('#help'), { york: !!S && offerYork(S, lib), linden: lindenCan(), tour: started() && !small.matches ? () => { if (webOpen) setWeb(false); helpOpen = false; help(); startTour({ setView }); } : null, has: (k) => started() && !snap && S.sections.some((x) => x.kind === k), close: () => setHelp(false),
    go: (k) => { if (webOpen) setWeb(false); if (view === 'page') setView('both'); choose(S.sections.find((x) => x.kind === k).id); } });
}
function setHelp(v) { helpOpen = v; help(); (v ? $('#help [data-h="x"]') : $('#helpBtn')).focus(); }
$('#helpBtn').addEventListener('click', () => setHelp(!helpOpen));
window.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key === 'p') { e.preventDefault(); if (started()) printNow(); }
  if (e.key === 'Escape' && welcome && S && !helpOpen && $('#sheet').hidden && !document.querySelector('.menu:not([hidden])')) { leaveWelcome(); return; }
  if (mod && e.key.toLowerCase() === 'z' && started()) {
    // In a field, the field's own undo first (Shift-⌘Z: redo); outside one, Syllabus's.
    if (e.target.closest?.('input,textarea') && !e.altKey) return;
    e.preventDefault(); undo(e.shiftKey);
  }
  if (mod && e.key === 's') { e.preventDefault(); saveNow(); }
});
document.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('dropping'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
document.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (!f) return; e.preventDefault(); document.body.classList.remove('dropping'); openFile(f); });
// (the grey examples aren't printed)
window.addEventListener('beforeprint', () => { if (drawPages.ex && started()) render(printed(S), $('#pages')); printing = true; $('#pages').style.transform = 'none'; });
window.addEventListener('afterprint', () => { printing = false; if (drawPages.ex) drawPages(); else fitZoom(); });
let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(fitZoom, 100); });

// ---- start -----------------------------------------------------------------------------------
async function start() {
  const q = new URLSearchParams(location.search);
  if (q.has('fresh')) for (const k of Object.keys(localStorage)) if (k.startsWith('syllabus.')) localStorage.removeItem(k);
  auth = makeAuth({ clientId: cfg.clientId, onNeed: (m) => needBar(m) });
  drive = makeDrive(auth);
  dropboxOffered(cfg, location.search);   // (?dropbox: remembered in this browser)
  dbxAuth = makeDropboxAuth({ appKey: cfg.dropboxKey, onNeed: needDropbox });
  dbx = makeDropbox(dbxAuth); dbxAll = makeDropbox(dbxAuth, undefined, undefined, true);
  const back = await dbxAuth.comeBack();   // from Dropbox's page
  // (a window opened only to sign in again: the first one has it now)
  if (back?.aside) { document.body.innerHTML = `<main class="aside"><h1>${back.ok ? 'Signed in' : 'Not signed in'}</h1><p>${back.ok ? 'You can close this window and go back to Syllabus.' : esc(back.error) + ' Close this window and try again.'}</p></main>`; if (back.ok) window.close(); return; }
  setView(view); phoneOr();
  const kind = memo.get('dropbox') ? 'dropbox' : memo.get('drive') ? 'drive' : '';
  if (kind && !q.has('local') && !back?.ok) { box = makeBox(kind); acct(); savedText('Opening…'); try { await openId(); } catch (e) { toast(e.message); } }
  else { box = makeLocalStorage(memo); acct(); await openId(); }
  if (back?.ok) await useCloud('dropbox', true); else if (back) toast(back.error, 9000);
  // Tests, on this computer only: ?import=<a file on this server> imports it.
  const imp = q.get('import');
  if (imp && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /^\/[\w./-]+$/.test(imp)) {
    const b = await (await fetch(imp)).blob(); await openFile(new File([b], imp.split('/').pop()));
  }
}
start();
window.SYLLABUS = { get: () => S, doc: () => D, drawAll, saveNow };   // for the tests
