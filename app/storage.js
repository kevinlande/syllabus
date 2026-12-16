// Where syllabi are kept: one file per course (course.js), its offerings inside. Two backends:
//   list()            -> [{ id, name, modified }]   every course, newest first
//   open(id?)         -> { s, id, where } (s: the file's contents, a course or a stage-2 syllabus)
//   create(s)         -> { id, where }               a new file for this course
//   save(s, force)    -> written; rejects with err.conflict (err.theirs) if changed elsewhere
//   trash(id)
// Drive (signed in, limited access): "<code>.syllabus.json" in a "Syllabi" folder in My Drive,
// marked appProperties syllabus=course (syllabus=file: one offering, from stage 2, renamed and
// marked again when next saved); a daily backup in "Syllabi backups" (30 kept).
// Browser (not signed in): the same in localStorage.

const MARK = { syllabus: 'course' }, FOLDER_MARK = { syllabus: 'folder' }, BACKUP_MARK = { syllabus: 'backup' };
export const APP_FOLDER = 'Syllabi';
const BACKUPS = 'Syllabi backups', KEEP = 30;
const safe = (t) => String(t).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'Syllabus';
export const fileName = (d) => safe(d.course.code || d.course.title || 'Untitled course') + '.syllabus.json';
export const nameOf = (f) => String(f.name || '').replace(/\.syllabus\.json$/, '');
const today = () => new Date().toISOString().slice(0, 10);
const json = (s) => JSON.stringify({ ...s, importNotes: undefined }, null, 1);

export function makeDriveStorage(drive, memo) {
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
    name = fileName(s);
    const r = await drive.create(name, fo.id, json(s), 'application/json', MARK);
    id = r.id; seen = r.modifiedTime; backedUp = null; legacy = false; memo.set('fileId', id);
    return { id, where: where() };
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
    await backup();
    const r = await drive.update(id, json(s), 'application/json');
    seen = r.modifiedTime;
    // The name follows the course and term.
    const want = fileName(s);
    if (want !== name) { try { await drive.rename(id, want); name = want; } catch { /* keeps the old name */ } }
    if (legacy) { try { await drive.mark(id, MARK); legacy = false; } catch { /* next time */ } }
    return { id, where: where() };
  }
  const trash = (x) => drive.trash(x);
  return { kind: 'drive', list, open, create, save, trash, get id() { return id; } };
}

// This browser only: { id: { name, modified, s } } in localStorage.
export function makeLocalStorage(memo) {
  const KEY = 'syllabus.files';
  const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const put = (o) => localStorage.setItem(KEY, JSON.stringify(o));
  let id = null;
  // The single syllabus stage 1 kept becomes the first file.
  const old = localStorage.getItem('syllabus.v1');
  if (old) { const o = all(), s = JSON.parse(old), nid = 'l' + Date.now().toString(36); o[nid] = { name: fileName(s), modified: new Date().toISOString(), s }; put(o); memo.set('localId', nid); localStorage.removeItem('syllabus.v1'); }
  const list = async () => Object.entries(all()).map(([k, v]) => ({ id: k, name: nameOf(v), modified: v.modified })).sort((a, b) => (a.modified < b.modified ? 1 : -1));
  async function open(want) {
    const o = all();
    want ??= memo.get('localId');
    if (!o[want]) want = (await list())[0]?.id;
    if (!want) return null;
    id = want; memo.set('localId', id);
    return { s: o[id].s, id, where: 'this browser' };
  }
  async function create(s) {
    const o = all(); id = 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    o[id] = { name: fileName(s), modified: new Date().toISOString(), s: JSON.parse(json(s)) }; put(o); memo.set('localId', id);
    return { id, where: 'this browser' };
  }
  async function save(s) {
    if (!id) return create(s);
    const o = all(); o[id] = { name: fileName(s), modified: new Date().toISOString(), s: JSON.parse(json(s)) }; put(o);
    return { id, where: 'this browser' };
  }
  async function trash(x) { const o = all(); delete o[x]; put(o); if (x === id) id = null; }
  return { kind: 'local', list, open, create, save, trash, get id() { return id; } };
}
