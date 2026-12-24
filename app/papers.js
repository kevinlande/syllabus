// The readings' PDFs, gathered from Linden for handing on (to eClass, say): a folder in Drive or Dropbox, or a .zip.
// Always clean copies: Linden saves highlights and notes inside a PDF, and those aren't for students.
// One that can't be cleaned is left out and named. The PDFs in Linden are never changed.
//   papersIn(S, entryOf, match) -> [{ r, e, file, name, why }]   why: '' | 'nolink' | 'nopdf'
//   gather(rows, { drive, say }, each)   drive: anything with readBytes(id)
//     -> { blocked, unclean }
//   fillFolder(rows, { drive, parent, name, id, say }) -> { folder, made, kept, gone, blocked, unclean }

import { esc, plain } from './model.js?v=2026-12-24.01';
import { weekNumbers } from './weeks.js?v=2026-12-24.01';
import { wordOf } from './shape.js?v=2026-12-24.01';

const safe = (s) => plain(s).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
const pad = (n) => String(n).split('–').map((x) => x.padStart(2, '0')).join('–');
const cut = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, ''));

export function papersIn(S, entryOf, match = () => null) {
  const rows = [], by = S.options.schedule?.weeks === 'year' ? 'year' : 'term';
  for (const x of S.sections) {
    if (x.kind !== 'schedule' || x.hidden) continue;
    const word = safe(wordOf(x)), nums = weekNumbers(x.terms, x.noDates ? 'year' : by), named = !x.noDates && by === 'term' && x.terms.length > 1;
    x.terms.forEach((t, ti) => t.weeks.forEach((w, wi) => { for (const r of w.readings || []) {
      if (r.hidden || !(r.t || r.raw)) continue;
      const n = nums[ti][wi].num, e = (r.key && entryOf(r.key)) || match(r), file = (e?.files || []).find((f) => f.id && /\.pdf$/i.test(f.n || f.p || '')) || null;
      const week = `${named ? safe(t.name || 'Term ' + (ti + 1)).replace(/ term$/i, '') + ' ' : ''}${n ? word + ' ' + pad(n) : 'No ' + word.toLowerCase()}`;
      rows.push({ r, e, file, base: `${week} – ${cut(safe(r.a || 'Reading'), 60)} ${safe(r.y ?? '')}`.trim() + (r.rec ? ' (recommended)' : ''), why: !e ? 'nolink' : !file ? 'nopdf' : '' });
    } }));
  }
  // (two by the same author in the same week: told apart by their titles)
  const count = new Map(), used = new Set(); for (const x of rows) count.set(x.base, (count.get(x.base) || 0) + 1);
  for (const x of rows) { const b = count.get(x.base) > 1 ? `${x.base} – ${cut(safe(x.r.t), 50)}` : x.base; let n = b, i = 1; while (used.has(n.toLowerCase())) n = `${b} (${++i})`; used.add(n.toLowerCase()); x.name = n + '.pdf'; }
  return rows;
}

// ---- clean copies (as Linden makes them, bibdesk-web/app/pdflib.js) ------------------------------
const MARKUP = new Set(['Highlight', 'Underline', 'StrikeOut', 'Squiggly', 'Ink', 'Text', 'FreeText', 'Popup', 'Square', 'Circle', 'Line', 'Polygon', 'PolyLine', 'Stamp', 'Caret', 'FileAttachment', 'Sound', 'Redact']);
let lib = null;
export const loadPdfLib = () => (lib ??= new Promise((ok, no) => {
  if (globalThis.PDFLib) return ok(globalThis.PDFLib);
  const s = document.createElement('script'); s.src = new URL('./vendor/pdf-lib.min.js', import.meta.url).href;
  s.onload = () => ok(globalThis.PDFLib); s.onerror = () => { lib = null; no(new Error('A tool for PDFs didn’t load. Are you online?')); };
  document.head.append(s);
}));
export async function cleanPdf(bytes) {
  const { PDFDocument, PDFName, PDFArray, PDFDict, PDFRef } = await loadPdfLib(), N = (s) => PDFName.of(s);
  const doc = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false }), ctx = doc.context, pages = doc.getPages();
  if (!pages.length) throw new Error('No pages.');
  const drop = (x) => { if (x instanceof PDFRef) ctx.delete(x); };
  let removed = 0;
  for (const page of pages) {
    const an = page.node.lookup(N('Annots')); if (!(an instanceof PDFArray)) continue;
    const keep = [];
    for (let i = 0; i < an.size(); i++) {
      const ref = an.get(i), d = an.lookup(i), kind = d instanceof PDFDict ? String(d.lookup(N('Subtype')) || '').slice(1) : '';
      if (!MARKUP.has(kind)) { keep.push(ref); continue; }
      removed++;
      const ap = d.lookup(N('AP')); if (ap instanceof PDFDict) for (const k of ['N', 'R', 'D']) { const v = ap.get(N(k)); if (v instanceof PDFRef) drop(v); else if (v instanceof PDFDict) v.entries().forEach(([, s]) => drop(s)); }
      drop(d.get(N('Popup'))); drop(ref);
    }
    if (keep.length) page.node.set(N('Annots'), ctx.obj(keep)); else page.node.delete(N('Annots'));
  }
  return removed ? doc.save() : bytes;   // (nothing on it: as it was)
}

// Each PDF read, cleaned and handed to each(row, bytes), one at a time (they can be large).
export async function gather(rows, { drive, say = () => {} }, each) {
  const blocked = [], unclean = []; let n = 0;
  for (const x of rows) {
    say(++n, rows.length);
    let raw; try { raw = await drive.readBytes(x.file.id); } catch (e) { if (e.status === 404 || (e.status === 403 && !/rateLimit/i.test(e.message))) { blocked.push(x); continue; } throw e; }
    let b; try { b = await cleanPdf(raw); } catch (e) { if (!globalThis.PDFLib) throw e; unclean.push(x); continue; }
    await each(x, b);
  }
  return { blocked, unclean };
}

// The folder made, or brought up to date: only files Syllabus put there are renamed or put in the trash.
// into: the folder and the ways to change it, Dropbox's (storage-dropbox.js) or Drive's:
async function inDrive({ drive, parent, name, id }) {
  const folder = (await drive.findMarked('readings', id))[0] || await drive.folder(name, parent, true, { syllabus: 'readings', readings: id });
  return { id: folder.id, link: folderLink(folder.id), files: (await drive.list(folder.id)).filter((f) => f.appProperties?.syllabus === 'reading' && f.appProperties.of === id).map((f) => ({ id: f.id, name: f.name, src: f.appProperties.src })),
    add: (n, b, src) => drive.create(n, folder.id, b, 'application/pdf', { syllabus: 'reading', of: id, src }), rename: (x, n) => drive.rename(x, n), trash: (x) => drive.trash(x) };
}
export async function fillFolder(rows, { drive, parent, name, id, into, say }) {
  into ||= await inDrive({ drive, parent, name, id });
  const left = new Set(into.files), todo = [], make = [], renames = [];
  for (const x of rows) { const f = [...left].find((y) => y.src === x.file.id && y.name === x.name); if (f) left.delete(f); else todo.push(x); }
  const kept = rows.length - todo.length;
  for (const x of todo) { const f = [...left].find((y) => y.src === x.file.id); if (f) { left.delete(f); renames.push([f, x.name]); } else make.push(x); }
  // (What's no longer wanted first, and two that swap names by way of a third: Dropbox won't have two of a name.)
  for (const f of left) await into.trash(f.id);
  const taken = new Set(renames.map(([f]) => f.name.toLowerCase()));
  for (const [f, n] of renames) if (n.toLowerCase() !== f.name.toLowerCase() && taken.has(n.toLowerCase())) for (const [g] of renames) if (g.name.toLowerCase() === n.toLowerCase()) { taken.delete(n.toLowerCase()); await into.rename(g.id, `(renaming) ${g.name}`); }
  for (const [f, n] of renames) await into.rename(f.id, n);
  const r = await gather(make, { drive, say }, (x, b) => into.add(x.name, b, x.file.id));
  return { folder: { id: into.id, link: into.link }, kept, made: make.length - r.blocked.length - r.unclean.length, renamed: renames.length, gone: left.size, ...r };
}
export const folderLink = (id) => 'https://drive.google.com/drive/folders/' + encodeURIComponent(id);

// ---- the dialogs --------------------------------------------------------------------------------
const cite = (x) => esc(x.r.a && x.r.t ? `${plain(x.r.a)} (${x.r.y}), ${cut(plain(x.r.t), 60)}` : cut(plain(x.r.raw || x.r.t), 80));
export const listAdd = (l, all) => `<ul class="fnotes">${l.map((x) => `<li>${cite(x)}${x.r.a && x.r.t ? ` <button type="button" class="lnk" data-addl="${all.indexOf(x)}" aria-label="Add ${cite(x)} to Linden">Add to Linden</button>` : ''}</li>`).join('')}</ul>`;
const list = (l) => `<ul class="fnotes">${l.map((x) => `<li>${cite(x)}</li>`).join('')}</ul>`;
export const some = (n) => `${n} reading${n === 1 ? '' : 's'}`;
export function papersHtml(rows, signedIn = true) {
  const ok = rows.filter((x) => !x.why), pdf = rows.filter((x) => x.why === 'nopdf'), no = rows.filter((x) => x.why === 'nolink');
  return `<h2 id="dlgH">The readings’ PDFs</h2><p>${!rows.length ? 'The schedule has no readings yet.' : ok.length ? `Linden has PDFs for ${ok.length} of the schedule’s ${some(rows.length)}. They’re named by week: <b>${esc(ok[0].name)}</b>` : 'Linden has no PDFs for the schedule’s readings.'}</p>
    ${ok.length ? '<p class="hint">These are clean copies, without your highlights and notes. The folder is in your Syllabi folder, and only you can open it. Running this again brings it up to date. Check your library’s copyright rules before giving copies to students.</p>' : ''}
    ${pdf.length ? `<details><summary>${some(pdf.length)} with no PDF in Linden</summary>${list(pdf)}</details>` : ''}
    ${no.length ? `<details><summary>${some(no.length)} not found in Linden</summary>${listAdd(no, rows)}</details>` : ''}
    ${ok.length && !signedIn ? '<p>Sign in (top right) to copy them.</p>' : ''}
    <div class="dlgb"><button class="b" data-x="no">${ok.length && signedIn ? 'Cancel' : 'Close'}</button>${ok.length && signedIn ? '<button class="b" data-x="zip">Download .zip</button><button class="b pri" data-x="folder">Put them in a folder</button>' : ''}</div>`;
}
export function doneHtml({ folder, made = 0, kept = 0, renamed = 0, gone = 0, blocked, unclean }, zipName, place = 'Drive') {
  const pick = blocked.length && place !== 'Dropbox', did = zipName ? (made ? `${made} PDF${made === 1 ? '' : 's'} in “${esc(zipName)}”, in your Downloads.` : 'No PDFs could be copied.') : [`${made} added`, kept && `${kept} already there`, renamed && `${renamed} renamed`, gone && `${gone} no longer in the schedule, moved to ${place === 'Dropbox' ? 'Dropbox’s deleted files' : 'Drive’s trash'}`].filter(Boolean).join(', ') + '.';
  return `<h2 id="dlgH">${blocked.length || unclean.length ? 'Some PDFs are missing' : 'The PDFs are ready'}</h2><p>${did}</p>
    ${blocked.length && place === 'Dropbox' ? `<p>Not found in your Dropbox: ${some(blocked.length)}. Each may have been moved or deleted since Linden last looked:</p>${list(blocked)}<p class="hint">Open Linden, so it finds them again, then try once more.</p>` : blocked.length ? `<p>Google hasn’t given Syllabus access to ${some(blocked.length)}:</p>${list(blocked)}<p class="hint">Choose PDFs… opens Google’s window with just these. Select them all, and Syllabus can copy them.</p>` : ''}
    ${unclean.length ? `<p>Left out, because your marks couldn’t be taken off (password-protected or damaged):</p>${list(unclean)}<p class="hint">Add these by hand, from Linden.</p>` : ''}
    <div class="dlgb"><button class="b ${pick ? '' : folder ? '' : 'pri'}" data-x="no">Close</button>${folder ? `<a class="b ${pick ? '' : 'pri'}" href="${esc(folder.link || folderLink(folder.id))}" target="_blank" rel="noopener">Open the folder</a>` : ''}${pick ? '<button class="b pri" data-x="pick">Choose PDFs…</button>' : ''}</div>`;
}
