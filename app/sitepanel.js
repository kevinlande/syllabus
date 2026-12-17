// The Website panel: the website's settings beside a preview of it (site.js), and the site as
// a .zip to upload to any web host. (Publishing to GitHub Pages: stage 2, docs/website-plan.md.)
//
// drawWebsite(host, ctx); ctx = { S, changed, toast, close, lookup, readOnly }

import { esc, plain } from './model.js?v=2026-12-17.01';
import { buildSite, siteOptions, SITE_CSS, SITE_JS, YORK_PROXY } from './site.js?v=2026-12-17.01';
import { zip } from './zip.js?v=2026-12-17.01';

const todayIso = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
let at = 'index.html', device = 'desk', asOf = '';   // (the preview's page, width and date: kept while the panel is redrawn)

const chk = (key, label, on, hint, dis) => `<label class="wchk"><input type="checkbox" data-w="${key}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;

export function drawWebsite(host, ctx) {
  const { S } = ctx, o = siteOptions(S);
  if (!asOf) asOf = firstClassOnOrAfter(S, todayIso()) ? todayIso() : firstClass(S) || todayIso();
  const code = S.course.code || S.course.title || 'Course';
  host.innerHTML = `<div class="wopts">
    <div class="whead"><h2>Website</h2><button type="button" class="b sm" data-wact="close">Back to the syllabus</button></div>
    <p class="wlead">A course website made from this syllabus: a few pages any web host can serve as they are. It changes only when you download it again.</p>
    <div class="wstat">
      <button type="button" class="b pri" data-wact="zip">Download the website (.zip)</button>
      <p class="whint">Unzip it and upload the folder to your web host. Publishing straight to GitHub Pages comes next.</p>
    </div>
    <fieldset class="wgrp"><legend>Pages</legend>
      ${chk('', 'Home', true, 'The next class, the course details and description', true)}
      ${chk('pages.schedule', 'Schedule', o.pages.schedule)}
      ${chk('pages.readings', 'Readings', o.pages.readings, 'Every reading in full, with its links')}
      ${chk('pages.assignments', 'Assignments', o.pages.assignments, 'One page each, the weights and the grading scale')}
      ${chk('pages.policies', 'Policies', o.pages.policies)}
    </fieldset>
    <fieldset class="wgrp"><legend>Home page</legend>
      <label class="wfld">Site title<input data-w="title" value="${esc(o.title)}" placeholder="${esc(S.course.title || code)}"></label>
      <label class="wfld">Announcement <span class="faint">(optional: shown at the top)</span><textarea data-w="note" rows="3" placeholder="For example: Week 4’s readings are now posted.">${esc(o.note)}</textarea></label>
      <label class="wfld wdate">Dated<input type="date" data-w="noteDate" value="${esc(o.noteDate)}"></label>
      ${chk('email', 'Show my email', o.email, 'Written so address-collecting robots can’t read it')}
    </fieldset>
    <fieldset class="wgrp"><legend>Readings</legend>
      ${chk('links.doi', 'Publisher link (DOI)', o.links.doi)}
      ${chk('links.lib', 'Library link', o.links.lib, 'Through the library’s sign-in, for reading off campus')}
      <label class="wfld" ${o.links.lib ? '' : 'hidden'}>Library sign-in address<input data-w="proxy" value="${esc(o.proxy)}" placeholder="${YORK_PROXY}"></label>
      <p class="wnever">Never on the website: hidden sections and readings, your notes on readings, the readings sandbox and other variants. No PDFs are uploaded.</p>
    </fieldset>
    <fieldset class="wgrp"><legend>Search engines</legend>
      ${chk('listed', 'Let search engines list the site', o.listed, 'Off: Google won’t show it, but anyone with its address can open it')}
    </fieldset>
  </div>
  <div class="wpv">
    <div class="wpvbar">
      <span class="faint">Preview</span>
      <div class="seg" role="group" aria-label="Preview width"><button type="button" data-dev="desk" aria-pressed="${device === 'desk'}">Desktop</button><button type="button" data-dev="phone" aria-pressed="${device === 'phone'}">Phone</button></div>
      <span class="sp"></span>
      <label class="faint wasof">As on <input type="date" data-asof value="${asOf}" title="The day the preview shows: the next class and past weeks depend on it"></label>
    </div>
    <div class="wstage"><div class="wbrowser ${device === 'phone' ? 'phone' : ''}">
      <div class="wchrome"><span class="wlights" aria-hidden="true"><i></i><i></i><i></i></span><span class="wurl" id="wUrl"></span></div>
      <iframe id="wFrame" title="Preview of the course website"></iframe>
    </div></div>
  </div>`;

  const frame = host.querySelector('#wFrame');
  let built = null;
  const show = (path, hash) => {
    built = buildSite(S, { lookup: ctx.lookup });
    if (!built.files[path] || !path.endsWith('.html')) path = 'index.html';
    at = path;
    host.querySelector('#wUrl').innerHTML = `<b>${esc(code.toLowerCase().replace(/\s+/g, ''))}</b>/${esc(path === 'index.html' ? '' : path)}`;
    // (the page with its style sheet and script inside it; the script told the preview's date)
    const js = SITE_JS.replace("new URLSearchParams(location.search).get('today')", JSON.stringify(asOf));
    frame.srcdoc = built.files[path]
      .replace(/<link rel="stylesheet" href="[^"]*site\.css">/, () => `<style>${SITE_CSS}</style>`)
      .replace(/<script src="[^"]*site\.js" defer><\/script>/, '')
      .replace('</body>', () => `<script>${js}<\/script></body>`);
    frame.onload = () => {
      const doc = frame.contentDocument; if (!doc) return;
      if (hash) doc.getElementById(hash)?.scrollIntoView();
      doc.addEventListener('click', (e) => {
        const a = e.target.closest('a[href]'); if (!a) return;
        const href = a.getAttribute('href');
        if (/^(https?:|mailto:)/i.test(href)) { e.preventDefault(); window.open(href, '_blank', 'noopener'); return; }
        e.preventDefault();
        const [p, h] = href.split('#');
        if (!p) { doc.getElementById(h)?.scrollIntoView({ behavior: 'smooth' }); return; }
        const base = at.includes('/') ? at.slice(0, at.lastIndexOf('/') + 1) : '';
        const parts = (base + p).split('/'), out = [];
        for (const x of parts) { if (x === '..') out.pop(); else if (x && x !== '.') out.push(x); }
        show(out.join('/') || 'index.html', h);
      });
    };
  };
  show(at);

  let t = null;
  const refresh = () => { clearTimeout(t); t = setTimeout(() => show(at), 250); };
  host.querySelector('.wopts').addEventListener('input', (e) => {
    const el = e.target.closest('[data-w]'); if (!el || !el.dataset.w) return;
    const path = el.dataset.w.split('.'), val = el.type === 'checkbox' ? el.checked : el.value;
    let obj = o; for (const k of path.slice(0, -1)) obj = obj[k];
    obj[path.at(-1)] = val;
    if (el.dataset.w === 'note' && val.trim() && !o.noteDate) { o.noteDate = todayIso(); host.querySelector('[data-w="noteDate"]').value = o.noteDate; }
    if (el.dataset.w === 'links.lib') host.querySelector('[data-w="proxy"]').closest('label').hidden = !val;
    ctx.changed({ soft: true, quiet: true, key: 'site.' + el.dataset.w });
    refresh();
  });
  host.onclick = (e) => {
    const d = e.target.closest('[data-dev]');
    if (d) { device = d.dataset.dev; host.querySelector('.wbrowser').classList.toggle('phone', device === 'phone'); for (const b of host.querySelectorAll('[data-dev]')) b.setAttribute('aria-pressed', String(b === d)); return; }
    const a = e.target.closest('[data-wact]'); if (!a) return;
    if (a.dataset.wact === 'close') ctx.close();
    if (a.dataset.wact === 'zip') { downloadZip(S, ctx); }
  };
  host.querySelector('[data-asof]').addEventListener('change', (e) => { if (e.target.value) { asOf = e.target.value; show(at); } });
}

// The website's files in a folder named for the course and term, zipped.
export function siteFolder(S) {
  const name = [S.course.code, S.offering.term].filter(Boolean).join(' ') || S.course.title || 'course';
  return plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course';
}
function downloadZip(S, ctx) {
  const { files } = buildSite(S, { lookup: ctx.lookup }), folder = siteFolder(S);
  const data = zip(Object.entries(files).map(([name, text]) => ({ name: folder + '/' + name, data: text })));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/zip' }));
  a.download = `${folder} website.zip`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  ctx.toast(`Saved “${folder} website.zip” in your Downloads: ${Object.keys(files).length} files in a folder “${folder}”. Upload that folder to your web host.`, 8000);
}

// The preview's starting date: today in term, else the first class (so it shows something).
const classes = (S) => S.sections.filter((x) => x.kind === 'schedule' && !x.hidden).flatMap((x) => x.terms.flatMap((t) => t.weeks)).filter((w) => w.date && w.kind !== 'off').map((w) => w.date).sort();
const firstClass = (S) => classes(S)[0] || '';
const firstClassOnOrAfter = (S, d) => classes(S).some((c) => c >= d && (Date.parse(c) - Date.parse(d)) / 864e5 <= 10);
