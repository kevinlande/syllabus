// Linden's library, for picking readings: library.json.gz in My Drive › Linden (or LibLande, for a
// library made before November 2026). Syllabus signs in with Linden's Google client, so the file
// Linden made is one it may read under limited (drive.file) access. In Dropbox, the same folder at
// the top (dropbox.js signs in as Linden there too). Read once a session, and again
// when it has changed; never written.
//   entries: [{ k (cite key), t (type), a: [[last, first]], e (editors), f: { title, year, … } }]

let lib = null, stamp = null, loading = null;

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[{}\\]/g, '');
const doi = (s) => String(s || '').replace(/[{}\\]/g, '').replace(/^\s*(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, '').trim().toLowerCase();
const gunzip = async (buf) => JSON.parse(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text());

function use(data) {
  const entries = data.entries || [];
  const byDoi = new Map(); for (const e of entries) { const d = doi(e.f?.doi); if (d) byDoi.set(d, byDoi.has(d) ? null : e); }   // (null: two have it)
  lib = { entries, byDoi, groups: data.groups || [], byKey: new Map(entries.map((e) => [e.k, e])),
    index: entries.map((e) => ({ e, last: norm((e.a?.[0] || e.e?.[0] || [''])[0]),
      hay: norm([...(e.a || []).map((n) => n.join(' ')), ...(e.e || []).map((n) => n.join(' ')), e.f?.title, e.f?.year, e.f?.journal, e.f?.booktitle, e.k].filter(Boolean).join(' ')) })) };
}

export const lindenCount = () => lib?.entries.length || 0;
// A static group's cite keys, or null if there's no group of that name.
export const groupKeys = (name) => lib?.groups.find((g) => g.name === name)?.keys || null;
export const entryOf = (key) => lib?.byKey.get(key) || null;

// The library, for whoever needs it: main.js says how to open it (signed in, or a test file).
let opener = null;
export const onNeedLinden = (f) => { opener = f; };
export const needLinden = () => (lib ? Promise.resolve() : opener ? opener() : Promise.reject(new Error('No Linden library.')));

// drive: makeDrive(), or dropbox: makeDropbox(); url (tests on this computer): a library.json.gz to read instead.
export function loadLinden({ drive, dropbox, url } = {}) {
  if (loading) return loading;
  loading = (async () => {
    if (url) { use(await gunzip(await (await fetch(url)).arrayBuffer())); return true; }
    let file = null;
    if (dropbox) {
      for (const name of ['Linden', 'LibLande']) { file ||= await dropbox.meta(`/${name}/library.json.gz`).catch((e) => { if (e.status !== 404) throw e; return null; }); }   // keep-name: the folder in Dropbox
      if (!file) throw new Error('No Linden library found in your Dropbox (the Linden folder). Open Linden once, signed in with the same Dropbox account.');
      if (lib && stamp === file.rev) return false;
      use(await gunzip(await dropbox.bytes(file.id))); stamp = file.rev;
      return true;
    }
    for (const name of ['Linden', 'LibLande']) {   // keep-name: the folder in Drive
      const folder = await drive.folder(name, 'root', false);
      if (folder) file = await drive.find('library.json.gz', folder.id);
      if (file) break;
    }
    if (!file) throw new Error('No Linden library found in your Drive (My Drive › Linden). Open Linden once, signed in with the same Google account.');
    if (lib && stamp === file.modifiedTime) return false;
    use(await gunzip(await drive.readBytes(file.id)));
    stamp = file.modifiedTime;
    return true;
  })().finally(() => { loading = null; });
  return loading;
}

// Works matching what was typed: every word somewhere in the authors, title, year, journal or
// key; a first author or year that matches, or a title that starts so, comes first.
export function searchLinden(q, n = 6) {
  if (!lib) return [];
  const words = norm(q).split(/[\s,.;:()“”"']+/).filter((w) => w.length > 1 || /\d/.test(w));
  if (!words.length) return [];
  const hits = [];
  for (const x of lib.index) {
    if (!words.every((w) => x.hay.includes(w))) continue;
    let sc = 0;
    for (const w of words) { if (x.last.startsWith(w)) sc += 4; if (x.e.f?.year === w) sc += 3; if (norm(x.e.f?.title).startsWith(w)) sc += 2; }
    hits.push({ e: x.e, sc });
  }
  return hits.sort((a, b) => b.sc - a.sc || String(b.e.f?.year || '').localeCompare(String(a.e.f?.year || ''))).slice(0, n).map((h) => h.e);
}

// The one Linden entry a typed reading is (the same DOI; or the same first author and year, and the
// title's first words), or null when none or more than one could be.
export function matchEntry(r) {
  if (!lib || !r?.a || !r?.t) return null;
  const d = r.doi && lib.byDoi.get(doi(r.doi)); if (d) return d;
  const found = alike(r).filter((x) => String(x.e.f?.year || '') === String(r.y));
  return found.length === 1 ? found[0].e : null;
}
// One that came since (had: the keys there were then), whatever its year: "forthcoming" may be out.
export const keysNow = () => new Set(lib?.byKey.keys());
export function newEntryFor(r, had) { const l = lib && r.a && r.t ? alike(r).filter((x) => !had.has(x.e.k)) : []; return l.length === 1 ? l[0].e : null; }
function alike(r) {
  const last = norm(r.a.replace(/ (et al\.?|&.*)$/, '').split(/\s+/).pop());
  const words = norm(r.t).split(/[^a-z0-9]+/).filter((w) => w.length > 3).slice(0, 3);
  return lib.index.filter((x) => (x.last === last || x.last.endsWith(' ' + last)) && words.every((w) => norm(x.e.f?.title).includes(w)));
}
