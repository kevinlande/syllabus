// The open fonts the styles use (styles.js), in app/fonts/ with their licences (SIL Open Font License 1.1).
// The website of a style carries its own copy (site.js), so nothing is fetched from a font service.

const LATIN = 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD';
const EXT = 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF';
export const FONTS = {
  archivo: { family: 'Archivo', copyright: 'Copyright 2020 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo)', files: [
    { f: 'archivo-ext.woff2', style: 'normal', weight: '400 800', stretch: '75% 125%', ext: true },
    { f: 'archivo-italic-ext.woff2', style: 'italic', weight: '400 800', stretch: '75% 125%', ext: true },
    { f: 'archivo-italic.woff2', style: 'italic', weight: '400 800', stretch: '75% 125%' },
    { f: 'archivo.woff2', style: 'normal', weight: '400 800', stretch: '75% 125%' },
  ] },
  atkinson: { family: 'Atkinson Hyperlegible', copyright: 'Copyright 2020 Braille Institute of America, Inc.', files: [
    { f: 'atkinson-400-ext.woff2', style: 'normal', weight: '400', ext: true },
    { f: 'atkinson-400-italic-ext.woff2', style: 'italic', weight: '400', ext: true },
    { f: 'atkinson-400-italic.woff2', style: 'italic', weight: '400' },
    { f: 'atkinson-400.woff2', style: 'normal', weight: '400' },
    { f: 'atkinson-700-ext.woff2', style: 'normal', weight: '700', ext: true },
    { f: 'atkinson-700-italic-ext.woff2', style: 'italic', weight: '700', ext: true },
    { f: 'atkinson-700-italic.woff2', style: 'italic', weight: '700' },
    { f: 'atkinson-700.woff2', style: 'normal', weight: '700' },
  ] },
  figtree: { family: 'Figtree', copyright: 'Copyright 2022 The Figtree Project Authors (https://github.com/erikdkennedy/figtree)', files: [
    { f: 'figtree-ext.woff2', style: 'normal', weight: '400 800', ext: true },
    { f: 'figtree-italic-ext.woff2', style: 'italic', weight: '400 800', ext: true },
    { f: 'figtree-italic.woff2', style: 'italic', weight: '400 800' },
    { f: 'figtree.woff2', style: 'normal', weight: '400 800' },
  ] },
  newsreader: { family: 'Newsreader', copyright: 'Copyright 2020 The Newsreader Project Authors (http://github.com/productiontype/Newsreader)', files: [
    { f: 'newsreader-ext.woff2', style: 'normal', weight: '400 700', ext: true },
    { f: 'newsreader-italic-ext.woff2', style: 'italic', weight: '400 700', ext: true },
    { f: 'newsreader-italic.woff2', style: 'italic', weight: '400 700' },
    { f: 'newsreader.woff2', style: 'normal', weight: '400 700' },
  ] },
  sourcesans: { family: 'Source Sans 3', copyright: 'Copyright 2010-2020 Adobe (http://www.adobe.com/), with Reserved Font Name \'Source\'. All Rights Reserved. Source is a trademark of Adobe in the United States and/or other countries.', files: [
    { f: 'sourcesans-ext.woff2', style: 'normal', weight: '400 700', ext: true },
    { f: 'sourcesans-italic-ext.woff2', style: 'italic', weight: '400 700', ext: true },
    { f: 'sourcesans-italic.woff2', style: 'italic', weight: '400 700' },
    { f: 'sourcesans.woff2', style: 'normal', weight: '400 700' },
  ] },
};
// The @font-face rules, for files at `base`.
export const faces = (keys, base = 'fonts/') => keys.flatMap((k) => FONTS[k].files.map((x) => `@font-face { font-family: "${FONTS[k].family}"; font-style: ${x.style}; font-weight: ${x.weight};${x.stretch ? ` font-stretch: ${x.stretch};` : ''} font-display: swap; src: url(${base}${x.f}) format("woff2"); unicode-range: ${x.ext ? EXT : LATIN}; }`)).join('\n');
// The files a website needs for them: { 'fonts/x.woff2': { font: 'x.woff2', id } }, read by withFonts.
export const fontFiles = (keys) => Object.fromEntries(keys.flatMap((k) => [...FONTS[k].files.map((x) => x.f), k + '-OFL.txt']).map((f) => ['fonts/' + f, { font: f, id: f }]));

const read = new Map();
const bytes = (f) => { if (!read.has(f)) { const p = fetch(new URL('fonts/' + f, import.meta.url)).then(async (r) => { if (!r.ok) throw new Error('none'); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s); }); read.set(f, p); p.catch(() => read.delete(f)); } return read.get(f); };
// The website's files with its fonts read in, ready to publish or zip.
export async function withFonts(files, get = bytes) {
  const out = { ...files };
  try { await Promise.all(Object.entries(files).filter(([, x]) => x.font).map(async ([p, x]) => { out[p] = { b64: await get(x.font), id: x.id }; })); }
  catch { throw new Error('Couldn’t read the fonts of this style. Check your connection and try again.'); }
  return out;
}

// In the app: the rules are put in the page once, and a style's fonts are loaded before its pages are measured.
let put = false;
export async function loadFonts(keys, text = 'a') {
  if (!put) { put = true; const e = document.createElement('style'); e.textContent = faces(Object.keys(FONTS), new URL('fonts/', import.meta.url).href); document.head.append(e); }
  const chars = [...new Set(text + 'aA1')].join('');
  await Promise.all(keys.flatMap((k) => ['', 'italic '].flatMap((i) => [400, 700].map((w) => document.fonts.load(`${i}${w} 12px "${FONTS[k].family}"`, chars).catch(() => null)))));
}
