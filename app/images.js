// The course's images (docs/tables-figures-plan.md, step 3). A figure block names its image by id
// (figure.js); the image itself is kept once per course, however many offerings, variants and
// snapshots show it. While a course is open its images are here, not in the document, so undo and
// copies of offerings stay small. In a file they're beside the offerings:
//
//   images: { 'i3f9c…': { src: 'data:image/jpeg;base64,…', w: 1600, h: 900 } }
//
// In a course file on Drive or Dropbox the image is a file of its own in the Images folder, and the entry says
// which: { file, w, h, type } (storage.js puts them there and reads them back). Until it's been read,
// or when it can't be, refOf(id) still has the entry, so saving never loses it.
//
// takeImages(doc) moves them here (model.js and course.js, on opening); withImages(doc) is the doc
// with the ones it uses put back (storage.js and the .json downloads).

const REG = new Map(), REFS = new Map(), LOST = new Set();   // (LOST: looked for and not found)
export const setLost = (ids, on = true) => { for (const id of ids) if (on) LOST.add(id); else LOST.delete(id); };
export const isLost = (id) => LOST.has(id) && !REG.has(id);
const OK = /^data:(?:image\/(?:png|jpeg|gif|webp)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/;

export const imageOf = (id) => REG.get(id) || null;
export const refOf = (id) => REFS.get(id) || null;
export const setRef = (id, r) => { REFS.set(id, r); };
// (kept in the other place, Google Drive or Dropbox, whose ids start "id:": to be sent again to this one)
export const homeRef = (id, dropbox) => { const r = refOf(id); if (r && REG.has(id) && r.file.startsWith('id:') !== dropbox) REFS.delete(id); return refOf(id); };
// (what's read from Drive or this browser's cache: only a real image gets in)
export const putImage = (id, m) => { if (OK.test(m?.src || '') && m.w > 0 && m.h > 0) REG.set(id, { src: m.src, w: +m.w, h: +m.h }); return REG.has(id); };
export const addImage = (id, img) => { REG.set(id, img); return id; };
export function takeImages(doc) {
  for (const [id, m] of Object.entries(doc.images || {})) {
    if (!/^i[\w-]+$/.test(id) || !m) continue;
    if (m.src) putImage(id, m);
    else if (/^(id:)?[\w-]+$/.test(m.file || '') && m.w > 0 && m.h > 0) REFS.set(id, { file: m.file, w: +m.w, h: +m.h, type: String(m.type || '') });
  }
  delete doc.images;
  return doc;
}
// The ids of the images a document (or any part of one) uses.
export function imagesIn(x, out = new Set()) {
  if (Array.isArray(x)) for (const y of x) imagesIn(y, out);
  else if (x && typeof x === 'object') { if ((x.t === 'fig' || x.t === 'pdf') && x.img) out.add(x.img); else for (const y of Object.values(x)) imagesIn(y, out); }
  return out;
}
export function withImages(doc) {
  return put(doc, (id) => REG.get(id) || REFS.get(id));
}
// The same for a course file on Drive: the images that are files there, by name.
export const withRefs = (doc) => put(doc, (id) => REFS.get(id) || REG.get(id));
function put(doc, of) {
  const { images, ...rest } = doc, used = [...imagesIn(rest)].filter(of);
  return used.length ? { ...rest, images: Object.fromEntries(used.map((id) => [id, of(id)])) } : rest;
}
// The images a document shows that aren't here yet.
export const missingIn = (doc) => [...imagesIn(doc)].filter((id) => !REG.has(id));
export const b64From = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };

// The file's extension and its bytes (for the website, the .zip and Moodle's images).
export const extOf = (src) => (/^data:application\/pdf/.test(src) ? 'pdf' : { png: 'png', jpeg: 'jpg', gif: 'gif', webp: 'webp' }[/^data:image\/(\w+)/.exec(src)?.[1]] || 'png');   // (the website's PDF is kept with them: { t: 'pdf', img })
export const b64Of = (src) => src.slice(src.indexOf(',') + 1);
export const bytesOf = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
export const sizeOf = (src) => Math.round((b64Of(src).length * 3) / 4);

// ---- a file, made ready ----------------------------------------------------------------------
// At most 1600 px wide, and drawn afresh, which also leaves behind what a phone writes into its
// photos (where and when they were taken): these end up on public websites. A photo is kept as
// JPEG; a drawing or screenshot as PNG, unless it's big and JPEG is much smaller. A GIF is kept as
// it is (it may move) up to 1 MB. -> { id, bytes }
export const MAXW = 1600, MAXH = 2400;
export async function readImage(file) {
  if (file.type && !file.type.startsWith('image/')) throw new Error(`${file.name || 'That'} isn’t an image.`);
  const url = URL.createObjectURL(file);
  try {
    const im = new Image(); im.src = url;
    try { await im.decode(); } catch { throw new Error(`This browser can’t read ${file.name || 'that image'}. Save it as a JPEG or PNG and add that.`); }
    const w0 = im.naturalWidth || 800, h0 = im.naturalHeight || 600;   // (an SVG may give no size)
    let src, w = w0, h = h0;
    if (file.type === 'image/gif' && file.size <= 1e6) src = await dataUrl(file);
    else {
      const fit = Math.min(MAXW / w0, MAXH / h0), k = file.type === 'image/svg+xml' ? Math.min(fit, 3) : Math.min(fit, 1);
      w = Math.max(1, Math.round(w0 * k)); h = Math.max(1, Math.round(h0 * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, h);
      if (file.type === 'image/jpeg') src = c.toDataURL('image/jpeg', 0.85);
      else {
        src = c.toDataURL('image/png');
        if (src.length > 400000) {
          const px = g.getImageData(0, 0, w, h).data; let clear = false;
          for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { clear = true; break; }
          if (!clear) { const j = c.toDataURL('image/jpeg', 0.88); if (j.length < src.length / 2) src = j; }
        }
      }
    }
    if (!OK.test(src)) throw new Error('That image couldn’t be read.');
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(src)));
    const id = 'i' + [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
    addImage(id, { src, w, h });
    return { id, bytes: sizeOf(src) };
  } finally { URL.revokeObjectURL(url); }
}
// The syllabus as a PDF, attached to the website: kept as it is.
export async function readPdf(file) {
  if (file.size > 10e6) throw new Error(`${file.name} is ${(file.size / 1e6).toFixed(0)} MB. The website takes a PDF of up to 10 MB.`);
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder('latin1').decode(bytes.slice(0, 1024)).indexOf('%PDF-') < 0) throw new Error(`${file.name} isn’t a PDF.`);
  const src = await dataUrl(new Blob([bytes], { type: 'application/pdf' })), hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const id = 'ip' + [...hash.slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
  addImage(id, { src, w: 1, h: 1 });
  return { id, bytes: bytes.length };
}
const dataUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That image couldn’t be read.')); r.readAsDataURL(file); });
