// The syllabi in Dropbox: the same interface as Drive's (storage.js), over app/dropbox.js.
// In the folder "Syllabi", at the top of the Dropbox: "<code>.syllabus.json", "Policy library.json",
// the images and daily backups in folders of their own, as in Drive, and the readings' PDFs
// (papers.js) in a folder per offering. Dropbox has no hidden marks on files, so a course is known by
// its name's ending, an image by its name (its id), and which PDFs Syllabus put in a readings
// folder is written in .readings-folders.json. A file of the person's own is never written over.
import { todayIso } from './model.js?v=2026-12-23.08';
import { APP_FOLDER, LIBRARY, BACKUPS, KEEP, IMAGES, fileName, nameOf, json, idb } from './storage.js?v=2026-12-23.08';
import { withRefs, imageOf, imagesIn, putImage, refOf, setRef, homeRef, extOf, b64Of, bytesOf, b64From } from './images.js?v=2026-12-23.08';

const HOME = '/' + APP_FOLDER, READINGS = '.readings-folders.json';
const isCourse = (f) => !f.folder && /\.syllabus\.json$/i.test(f.name);
const low = (s) => s.normalize('NFC').toLowerCase();
const linkOf = (path) => 'https://www.dropbox.com/home' + path.split('/').map(encodeURIComponent).join('/');

export function makeDropboxStorage(dbx, memo, cache = idb) {
  let id = null, rev = null, name = '', backedUp = null, tried = null;
  const where = () => 'Dropbox › ' + APP_FOLDER + ' › ' + name;
  const nowOpen = (f) => { id = f.id; rev = f.rev; name = f.name; backedUp = tried = null; memo.set('dbx.fileId', id); };
  const missing = (e) => { if (e.status !== 404) throw e; return null; };
  // Under the first of these names that's free: "X.ext", "X 2.ext"…
  const nth = (file, n) => { const m = /^(.*?)((?:\.syllabus)?\.\w+)$/.exec(file); return n < 2 ? file : `${m[1]} ${n}${m[2]}`; };
  async function free(file, go) { for (let n = 1; ; n++) try { return await go(nth(file, n)); } catch (e) { if (e.status !== 412 || n > 50) throw e; } }

  async function list() {
    return (await dbx.list(HOME)).filter(isCourse).sort((a, b) => (a.when < b.when ? 1 : -1)).map((f) => ({ id: f.id, name: nameOf({ name: f.name.replace(/\.syllabus\.json$/i, '.syllabus.json') }), modified: f.when }));
  }
  async function open(want) {
    want ??= memo.get('dbx.fileId');
    let f = want ? await dbx.meta(want).catch(missing) : null;
    if (!f) { const all = await list(); f = all[0] && await dbx.meta(all[0].id); }
    if (!f) return null;
    const s = JSON.parse(await dbx.text('rev:' + f.rev));   // (exactly the one a save is checked against)
    nowOpen(f);
    return { s, id, where: where() };
  }
  async function create(s) {
    await sendImages(s);
    nowOpen(await free(fileName(s), (n) => dbx.write(HOME + '/' + n, json(s, withRefs), 'add')));
    return { id, where: where() };
  }
  async function sendImages(s) {
    for (const x of imagesIn(s)) {
      const m = imageOf(x); if (!m || homeRef(x, true)) continue;
      const type = /^data:([\w/]+);/.exec(m.src)[1], at = `${HOME}/${IMAGES}/${x}.${extOf(m.src)}`;
      try {
        // (named for its content: one that's there already is the same image)
        const f = await dbx.write(at, bytesOf(b64Of(m.src)), 'add').catch((e) => { if (e.status === 412) return dbx.meta(at); throw e; });
        setRef(x, { file: f.id, w: m.w, h: m.h, type }); cache.put({ [x]: m }).catch(() => {});
      } catch (e) { console.warn('Image kept in the course file for now:', e.message); }
    }
  }
  // -> the ids it couldn't get
  async function loadImages(ids) {
    try { for (const [k, m] of Object.entries(await cache.get(ids))) putImage(k, m); } catch { /* no cache here: from Dropbox */ }
    const todo = ids.filter((x) => !imageOf(x)), lost = [];
    const one = async () => {
      for (let x; (x = todo.pop());) {
        const ref = refOf(x) || {}, get = async (at) => putImage(x, { ...ref, src: `data:${ref.type};base64,${b64From(await dbx.bytes(at))}` });
        try {
          let ok = ref.file?.startsWith('id:') && await get(ref.file).catch(missing);
          if (!ok && ref.type) {   // (deleted and put back, say: a new file of the same name)
            const f = await dbx.meta(`${HOME}/${IMAGES}/${x}.${extOf(`data:${ref.type};`)}`).catch(missing);
            if (f) { ok = await get(f.id); if (ok) setRef(x, { ...ref, file: f.id }); }
          }
          if (ok) cache.put({ [x]: imageOf(x) }).catch(() => {}); else lost.push(x);
        } catch { lost.push(x); }
      }
    };
    await Promise.all([one(), one(), one(), one()]);
    return lost;
  }
  async function backup() {
    const day = todayIso(); if (backedUp === day) return;
    try {
      const dir = `${HOME}/${BACKUPS}`, base = nameOf({ name }), file = `${base} ${day}.json`;
      const have = (await dbx.list(dir)).filter((x) => x.name.startsWith(base) && /^ \d{4}-\d{2}-\d{2}\.json$/.test(x.name.slice(base.length)));
      if (!have.some((x) => x.name === file)) await dbx.copy(id, `${dir}/${file}`);
      for (const x of have.filter((y) => y.name !== file).sort((a, b) => (a.name < b.name ? 1 : -1)).slice(KEEP - 1)) await dbx.del(x.id);
    } catch (e) { console.warn('Backup skipped:', e.message); }
    backedUp = day;
  }
  async function save(s, force) {
    if (!id) return create(s);
    await backup(); await sendImages(s);
    const body = json(s, withRefs);
    try { rev = (await dbx.write(id, body, force ? 'overwrite' : { rev })).rev; }
    catch (e) {
      const now = e.status === 412 || e.status === 404 || e.status === 409 ? await dbx.meta(id).catch(missing) : undefined;
      if (now === undefined || (now && e.status !== 412)) { tried = body; throw e; }
      if (!now) return create(s);   // (deleted in Dropbox meanwhile: a new file)
      const theirs = await dbx.text('rev:' + now.rev);
      // (An earlier save that got there, though its answer didn't: not someone else's change.)
      if (theirs !== body && theirs !== tried) throw Object.assign(new Error(name + ' was changed somewhere else since you opened it.'), { conflict: true, theirs: JSON.parse(theirs) });
      rev = theirs === body ? now.rev : (await dbx.write(id, body, { rev: now.rev })).rev;
    }
    tried = null;
    // The name follows the course ("X 2" where X was taken). Dropbox can't change only capitals.
    const want = fileName(s), stem = nameOf({ name: want }), has = nameOf({ name });
    if (low(has) !== low(stem) && !(low(has).startsWith(low(stem) + ' ') && /^ \d{1,2}$/.test(has.slice(stem.length)))) {
      try { const f = await free(want, (n) => dbx.move(id, HOME + '/' + n)); name = f.name; rev = f.rev; } catch { /* keeps the old name */ }
    }
    return { id, where: where() };
  }
  const trash = async (x) => { await dbx.del(x); if (x === id) id = null; };
  const peek = async (x) => JSON.parse(await dbx.text(x));

  // A small file read, changed and written; another device's change meanwhile is read and kept.
  const readAt = async (path) => { const f = await dbx.meta(path).catch(missing); return { rev: f?.rev, v: f ? JSON.parse(await dbx.text('rev:' + f.rev)) : null }; };
  async function changeAt(path, fn) {
    for (let i = 0; ; i++) {
      const x = await readAt(path), v = fn(x.v);
      try { await dbx.write(path, JSON.stringify(v, null, 1), x.rev ? { rev: x.rev } : 'add'); return v; } catch (e) { if (e.status !== 412 || i >= 4) throw e; }
    }
  }
  const LIB = HOME + '/' + LIBRARY; let busy = Promise.resolve();
  const library = async () => (await readAt(LIB)).v;
  const saveLibrary = (fn) => (busy = busy.catch(() => {}).then(() => changeAt(LIB, fn)));

  // A folder of readings, for papers.js's fillFolder: what Syllabus put there, and the ways to change it.
  async function readingsFolder(of, title) {
    const REC = HOME + '/' + READINGS, was = (await readAt(REC)).v?.[of];
    let f = was ? await dbx.meta(was.folder).catch(missing) : null;
    const ours = f ? { ...was.files } : {};
    const keep = () => changeAt(REC, (v) => ({ ...v, [of]: { folder: f.id, files: ours } }));
    if (!f) { f = await dbx.mkdir(HOME + '/' + title); await keep(); }
    const files = (await dbx.list(f.path)).filter((x) => ours[x.id]).map((x) => ({ id: x.id, name: x.name, src: ours[x.id] }));
    return { id: f.id, link: linkOf(f.path), files,
      add: async (n, bytes, src) => { const x = await free(n, (y) => dbx.write(f.path + '/' + y, bytes, 'add')); ours[x.id] = src; await keep(); },
      rename: (x, n) => free(n, (y) => dbx.move(x, f.path + '/' + y)),
      trash: async (x) => { await dbx.del(x); delete ours[x]; await keep(); } };
  }
  return { kind: 'dropbox', list, open, create, save, trash, peek, library, saveLibrary, loadImages, readingsFolder, get id() { return id; } };
}
