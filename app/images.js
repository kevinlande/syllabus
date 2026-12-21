// The course's images (docs/tables-figures-plan.md, step 3). A figure block names its image by id
// (figure.js); the image itself is kept once per course, however many offerings, variants and
// snapshots show it. While a course is open its images are here, not in the document, so undo and
// copies of offerings stay small. In a file they're beside the offerings:
//
//   images: { 'i3f9c…': { src: 'data:image/jpeg;base64,…', w: 1600, h: 900 } }
//
// takeImages(doc) moves them here (model.js and course.js, on opening); withImages(doc) is the doc
// with the ones it uses put back (storage.js and the .json downloads).

const REG = new Map();
const OK = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/;

export const imageOf = (id) => REG.get(id) || null;
export const addImage = (id, img) => { REG.set(id, img); return id; };
export function takeImages(doc) {
  for (const [id, m] of Object.entries(doc.images || {})) if (/^i[\w-]+$/.test(id) && OK.test(m?.src || '') && m.w > 0 && m.h > 0) REG.set(id, { src: m.src, w: +m.w, h: +m.h });
  delete doc.images;
  return doc;
}
// The ids of the images a document (or any part of one) uses.
export function imagesIn(x, out = new Set()) {
  if (Array.isArray(x)) for (const y of x) imagesIn(y, out);
  else if (x && typeof x === 'object') { if (x.t === 'fig' && x.img) out.add(x.img); else for (const y of Object.values(x)) imagesIn(y, out); }
  return out;
}
export function withImages(doc) {
  const { images, ...rest } = doc, used = [...imagesIn(rest)].filter((id) => REG.has(id));
  return used.length ? { ...rest, images: Object.fromEntries(used.map((id) => [id, REG.get(id)])) } : rest;
}

// The file's extension and its bytes (for the website, the .zip and Moodle's images).
export const extOf = (src) => ({ png: 'png', jpeg: 'jpg', gif: 'gif', webp: 'webp' }[/^data:image\/(\w+)/.exec(src)?.[1]] || 'png');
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
const dataUrl = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That image couldn’t be read.')); r.readAsDataURL(file); });
