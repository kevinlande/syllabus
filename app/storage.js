// Where syllabi are kept: one file per course (course.js), its offerings inside. Three backends:
//   list()            -> [{ id, name, modified }]   every course, newest first
//   open(id?)         -> { s, id, where } (s: the file's contents, a course or a stage-2 syllabus)
//   create(s)         -> { id, where }               a new file for this course
//   save(s, force)    -> written; rejects with err.conflict (err.theirs) if changed elsewhere
//   trash(id)
//   peek(id)          -> a course file's contents, without opening it
//   library()         -> your policy library (policylib.js), or null; saveLibrary(fn): fn changes the
//                        latest copy of it, which is then written and returned
// Drive (signed in, limited access): "<code>.syllabus.json" in a "Syllabi" folder in My Drive,
// marked appProperties syllabus=course (syllabus=file: one offering, from stage 2, renamed and
// marked again when next saved); "Policy library.json" beside them (syllabus=library); a daily backup in "Syllabi backups" (30 kept).
// Images: each a file of its own in "Images used by your syllabi", marked syllabus=image and img=<its
// id> (named for its content: images.js), sent once and named in the course file. They're never taken
// away: a kept copy, a backup or another course may still show one. loadImages(ids) reads them back, by
// way of a copy in this browser. One that can't be sent stays in the course file until next time.
// Dropbox: storage-dropbox.js. Browser (not signed in): the same in localStorage.

import { todayIso } from './model.js?v=2026-12-24.01';
import { withImages, withRefs, imageOf, imagesIn, takeImages, putImage, refOf, setRef, homeRef, extOf, b64Of, bytesOf, b64From } from './images.js?v=2026-12-24.01';

const MARK = { syllabus: 'course' }, FOLDER_MARK = { syllabus: 'folder' }, BACKUP_MARK = { syllabus: 'backup' };
export const APP_FOLDER = 'Syllabi';
export const LIBRARY = 'Policy library.json', LIB_MARK = { syllabus: 'library' };
export const BACKUPS = 'Syllabi backups', KEEP = 30;
const safe = (t) => String(t).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'Syllabus';
export const fileName = (d) => safe(d.course.code || d.course.title || 'Untitled course') + '.syllabus.json';
export const nameOf = (f) => String(f.name || '').replace(/\.syllabus\.json$/, '');
const today = () => todayIso();
export const json = (s, put = withImages) => JSON.stringify({ ...put(s), importNotes: undefined }, null, 1);
export const IMAGES = 'Images used by your syllabi';

export function makeDriveStorage(drive, memo, cache = idb) {
  let folder = null, id = null, seen = null, backedUp = null, name = '', legacy = false;
  const ownFolder = async () => folder || (folder = (await drive.findMarked('syllabus', 'folder'))[0] || await drive.folder(APP_FOLDER, 'root', true, FOLDER_MARK));
  const where = () => APP_FOLDER + ' › ' + name;
  async function list() {
    const fs = [...await drive.findMarked('syllabus', 'course'), ...await drive.findMarked('syllabus', 'file')];
    return fs.sort((a, b) => (a.modifiedTime < b.modifiedTime ? 1 : -1)).map((f) => ({ id: f.id, name: nameOf(f), modified: f.modifiedTime }));
  }
  async function open(want) {
    want ??= memo.get('fileId');
    let f = null;
    if (want) try { f = await drive.meta(want); if (f.trashed) f = null; } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
    if (!f) { const all = await list(); f = all[0] && await drive.meta(all[0].id); }
    if (!f) return null;
    id = f.id; seen = f.modifiedTime; name = f.name; backedUp = null; memo.set('fileId', id); legacy = f.appProperties?.syllabus === 'file';
    return { s: JSON.parse(await drive.readText(id)), id, where: where() };
  }
  async function create(s) {
    const fo = await ownFolder();
    name = fileName(s); await sendImages(s);
    const r = await drive.create(name, fo.id, json(s, withRefs), 'application/json', MARK);
    id = r.id; seen = r.modifiedTime; backedUp = null; legacy = false; memo.set('fileId', id);
    return { id, where: where() };
  }
  let picFolder = null;
  async function sendImages(s) {
    for (const x of imagesIn(s)) {
      const m = imageOf(x); if (!m || homeRef(x, false)) continue;
      const type = /^data:([\w/]+);/.exec(m.src)[1];
      try {
        let f = (await drive.findMarked('img', x))[0];
        if (!f) { picFolder ||= await drive.folder(IMAGES, (await ownFolder()).id, true); f = await drive.create(`${x}.${extOf(m.src)}`, picFolder.id, bytesOf(b64Of(m.src)), type, { syllabus: 'image', img: x }); }
        setRef(x, { file: f.id, w: m.w, h: m.h, type }); cache.put({ [x]: m }).catch(() => {});
      } catch (e) { console.warn('Image kept in the course file for now:', e.message); }
    }
  }
  // -> the ids it couldn't get
  async function loadImages(ids) {
    try { for (const [k, m] of Object.entries(await cache.get(ids))) putImage(k, m); } catch { /* no cache here: from Drive */ }
    const todo = ids.filter((x) => !imageOf(x)), lost = [];
    const one = async () => {
      for (let x; (x = todo.pop());) {
        const ref = refOf(x) || {}, get = async (f) => putImage(x, { ...ref, src: `data:${ref.type};base64,${b64From(await drive.readBytes(f))}` });
        try {
          let ok = false; try { ok = ref.file && await get(ref.file); } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; }
          if (!ok && ref.type) { const f = (await drive.findMarked('img', x))[0]; if (f && f.id !== ref.file) { ok = await get(f.id); if (ok) setRef(x, { ...ref, file: f.id }); } }
          if (ok) cache.put({ [x]: imageOf(x) }).catch(() => {}); else lost.push(x);
        } catch { lost.push(x); }
      }
    };
    await Promise.all([one(), one(), one(), one()]);
    return lost;
  }
  async function backup() {
    if (!id || backedUp === today()) return;
    try {
      const bf = await drive.folder(BACKUPS, (await ownFolder()).id, true);
      const base = nameOf({ name }), file = base + ' ' + today() + '.json';
      const have = (await drive.list(bf.id, base + ' ')).filter((x) => /^ \d{4}-\d{2}-\d{2}\.json$/.test(x.name.slice(base.length)));
      if (!have.some((x) => x.name === file)) await drive.copy(id, file, bf.id, BACKUP_MARK);
      for (const x of have.filter((x) => x.name !== file).sort((a, b) => (a.name < b.name ? 1 : -1)).slice(KEEP - 1)) await drive.trash(x.id);
    } catch (e) { console.warn('Backup skipped:', e.message); }
    backedUp = today();
  }
  async function save(s, force) {
    if (!id) return create(s);
    if (!force) {
      const m = await drive.meta(id);
      if (seen && m.modifiedTime !== seen) {
        const e = new Error(name + ' was changed somewhere else since you opened it.');
        e.conflict = true; e.theirs = JSON.parse(await drive.readText(id)); throw e;
      }
    }
    await backup(); await sendImages(s);
    const r = await drive.update(id, json(s, withRefs), 'application/json');
    seen = r.modifiedTime;
    // The name follows the course and term.
    const want = fileName(s);
    if (want !== name) { try { await drive.rename(id, want); name = want; } catch { /* keeps the old name */ } }
    if (legacy) { try { await drive.mark(id, MARK); legacy = false; } catch { /* next time */ } }
    return { id, where: where() };
  }
  const trash = (x) => drive.trash(x);
  const peek = async (x) => JSON.parse(await drive.readText(x));
  // The policy library: read again just before each change, so two devices don't undo each other's.
  let libId = null, libBusy = Promise.resolve();
  async function library() {
    libId = (await drive.findMarked('syllabus', 'library'))[0]?.id || null;
    return libId ? JSON.parse(await drive.readText(libId)) : null;
  }
  function saveLibrary(fn) {
    const go = async () => {
      const l = fn(await library()), body = JSON.stringify(l, null, 1);
      if (libId) await drive.update(libId, body, 'application/json');
      else libId = (await drive.create(LIBRARY, (await ownFolder()).id, body, 'application/json', LIB_MARK)).id;
      return l;
    };
    return (libBusy = libBusy.catch(() => {}).then(go));
  }
  return { kind: 'drive', folder: ownFolder, list, open, create, save, trash, peek, library, saveLibrary, loadImages, get id() { return id; } };
}

// This browser only: { id: { name, modified, s } } in localStorage, and the images, which would
// soon fill it (about 5 MB), in IndexedDB. Where that isn't to be had, the images stay in the file.
export const idb = (() => {
  let db = null;
  const open = () => db || (db = new Promise((ok, no) => {
    const r = indexedDB.open('syllabus', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('images');
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  }));
  const run = async (mode, f) => {
    const t = (await open()).transaction('images', mode), out = f(t.objectStore('images'));
    return new Promise((ok, no) => { t.oncomplete = () => ok(out); t.onerror = t.onabort = () => no(t.error); });
  };
  return {
    put: (m) => run('readwrite', (st) => { for (const [k, v] of Object.entries(m)) st.put(v, k); }),
    get: async (ids) => { const rs = await run('readonly', (st) => ids.map((k) => [k, st.get(k)])); return Object.fromEntries(rs.map(([k, r]) => [k, r.result]).filter((x) => x[1])); },
    keep: async (ids) => { const r = await run('readonly', (st) => st.getAllKeys()), gone = r.result.filter((k) => !ids.has(k)); if (gone.length) await run('readwrite', (st) => gone.forEach((k) => st.delete(k))); },
  };
})();
export function makeLocalStorage(memo, imgs = idb) {
  const KEY = 'syllabus.files';
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const put = (o) => localStorage.setItem(KEY, JSON.stringify(o));
  let id = null;
  // The single syllabus stage 1 kept becomes the first file.
  const old = localStorage.getItem('syllabus.v1');
  if (old) { const o = all(), s = JSON.parse(old), nid = 'l' + Date.now().toString(36); o[nid] = { name: fileName(s), modified: new Date().toISOString(), s }; put(o); memo.set('localId', nid); localStorage.removeItem('syllabus.v1'); }
  const list = async () => Object.entries(all()).map(([k, v]) => ({ id: k, name: nameOf(v), modified: v.modified })).sort((a, b) => (a.modified < b.modified ? 1 : -1));
  // The images first (so a file never names one that isn't kept), then the file, which is written at
  // once when there are no new ones: closing the page can't wait.
  const kept = new Set();
  const bare = (s) => { const { images, ...rest } = JSON.parse(json(s)); return rest; };
  async function write(k, s) {
    const fresh = [...imagesIn(s)].filter((x) => !kept.has(x) && imageOf(x));
    let inFile = false;
    if (fresh.length) try { await imgs.put(Object.fromEntries(fresh.map((x) => [x, imageOf(x)]))); fresh.forEach((x) => kept.add(x)); } catch (e) { console.warn('Images kept in the file:', e); inFile = true; }
    const o = all(); o[k] = { name: fileName(s), modified: new Date().toISOString(), s: inFile ? JSON.parse(json(s)) : bare(s) };
    try { put(o); } catch (e) { throw new Error('This browser’s storage is full. Download the course as .json, or sign in to keep it in your own storage.', { cause: e }); }
  }
  async function open(want) {
    const o = all();
    want ??= memo.get('localId');
    if (!o[want]) want = (await list())[0]?.id;
    if (!want) return null;
    id = want; memo.set('localId', id);
    const s = o[id].s, ids = [...imagesIn(s)].filter((x) => !s.images?.[x]);
    if (ids.length) try { const got = await imgs.get(ids); Object.keys(got).forEach((x) => kept.add(x)); takeImages({ images: got }); } catch (e) { console.warn('Images not read:', e); }
    return { s, id, where: 'this browser' };
  }
  async function create(s) {
    id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    memo.set('localId', id); await write(id, s);
    return { id, where: 'this browser' };
  }
  async function save(s) {
    if (!id) return create(s);
    await write(id, s);
    return { id, where: 'this browser' };
  }
  async function trash(x) {
    const o = all(); delete o[x]; put(o); if (x === id) id = null;
    try { await imgs.keep(imagesIn(o)); kept.clear(); } catch { /* left there: harmless */ }
  }
  const peek = async (x) => all()[x]?.s, LIB = 'syllabus.policyLibrary';   // (not a name main.js keeps a setting under)
  const library = async () => { try { return JSON.parse(localStorage.getItem(LIB)); } catch { return null; } };
  const saveLibrary = async (fn) => { const l = fn(await library()); localStorage.setItem(LIB, JSON.stringify(l)); return l; };
  return { kind: 'local', list, open, create, save, trash, peek, library, saveLibrary, get id() { return id; } };
}
