// The Website panel: the website's settings beside a preview of it (site.js), and the site as
// a .zip to upload to any web host. (Publishing to GitHub Pages: stage 2, docs/website-plan.md.)
//
// drawWebsite(host, ctx); ctx = { S, changed, toast, close, lookup, ready() (its images are here), record(f) (a change that isn't an undo step), onStatus }
// publishNow(S, ctx, token, say) publishes without the panel, for "Update it by itself" (main.js).

import { esc, plain } from './model.js?v=2026-12-24.01';
import { buildSite, siteOptions, defaultFolder, printStamp, SITE_JS } from './site.js?v=2026-12-24.01';
import { readTimes, sayTimes } from './ics.js?v=2026-12-24.01';
import { meetsOf } from './people.js?v=2026-12-24.01';
import { freeCopies } from './lookup.js?v=2026-12-24.01';
import { uniOf } from './university.js?v=2026-12-24.01';
import { zip } from './zip.js?v=2026-12-24.01';
import { STYLES, COLORS, lookOf, siteLook } from './styles.js?v=2026-12-24.01';
import { colorButtons } from './stylepick.js?v=2026-12-24.01';
import { withFonts } from './fonts.js?v=2026-12-24.01';
import { repoOk, siteUrl, siteHash, checkRepo, createRepo, setupPages, publishSite, takeDown } from './github.js?v=2026-12-24.01';
import { store as memo } from './google.js?v=2026-12-24.01';
import { imageOf, bytesOf, readPdf } from './images.js?v=2026-12-24.01';

const todayIso = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
let at = 'index.html', device = 'desk', asOf = '';   // (the preview's page, width and date: kept while the panel is redrawn)
let busy = '', msg = null;   // (publishing: what's going on, and the last word on it: { text, kind: 'ok'|'err', act })
const ghOf = (S) => { const o = siteOptions(S); return { ...o.gh, folder: o.gh.folder || defaultFolder(S) }; };
// Is the published website behind the syllabus? (null: not published to GitHub)
export function websiteBehind(S, lookup) { const o = siteOptions(S); if (!o.gh.published) return null; return siteHash(buildSite(S, { lookup }).files) !== o.gh.published.hash; }
const when = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); };

// The syllabus as a website, on GitHub. say(text): what's going on. -> { same, first }
export async function publishNow(S, ctx, token, say = () => {}) {
  const o = siteOptions(S), gh = ghOf(S);
  if (!repoOk(gh.repo)) throw Object.assign(new Error('Give the repository as owner/name, for example you/teaching.'), { at: '[data-w="gh.repo"]' });
  if (!token) throw Object.assign(new Error('Paste a GitHub token first (see “How to make a token”).'), { at: '#wTok' });
  await ctx.ready?.();
  say('Checking the repository…');
  const r = await checkRepo(token, gh.repo);
  if (!r.exists) { const e = new Error(`There’s no repository ${gh.repo} that this token can see.`); e.act = ['create', `Create ${gh.repo}`]; throw e; }
  if (r.private) throw new Error(`${gh.repo} is private. GitHub Pages serves private repositories only on paid plans: make it public in its Settings on GitHub, or choose another.`);
  if (!r.pages || (gh.domain.trim() && r.pages.cname !== gh.domain.trim())) { say(r.pages ? 'Setting its address…' : 'Turning on GitHub Pages…'); await setupPages(token, gh.repo, r.branch, gh.domain, undefined); }
  say('Publishing…');
  const files = await withFonts(buildSite(S, { lookup: ctx.lookup }).files);
  const res = await publishSite({ token, gh, files, title: [S.course.code, S.offering.term].filter(Boolean).join(' ') || 'Course website' });
  ctx.record(() => { o.gh.published = res.published; });
  return { same: res.same, first: !r.pages };
}
// The readings on the website that a free copy could be looked up for, with their DOIs.
const withDoi = (S, lookup) => S.sections.filter((x) => x.kind === 'schedule' && !x.hidden).flatMap((x) => x.terms.flatMap((t) => t.weeks.flatMap((w) => w.readings || []))).filter((r) => !r.hidden && r.a && r.t)
  .map((r) => ({ r, doi: r.doi || String((r.key && lookup?.(r.key)?.f?.doi) || '').replace(/[{}]/g, '').trim() }));
const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1000)) + ' KB');

const chk = (key, label, on, hint, dis) => `<label class="wchk"><input type="checkbox" data-w="${key}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''}><span>${label}${hint ? `<small>${hint}</small>` : ''}</span></label>`;

export function drawWebsite(host, ctx) {
  const { S } = ctx, o = siteOptions(S);
  if (!asOf) asOf = firstClassOnOrAfter(S, todayIso()) ? todayIso() : firstClass(S) || todayIso();
  const code = S.course.code || S.course.title || 'Course', MT = meetsOf(S.offering).filter((m) => !/hours/i.test(m.kind || '')), times = MT.every((m) => readTimes(m.time)) && readTimes(MT[0]?.time);
  host.innerHTML = `<div class="wopts">
    <div class="whead"><h2>Website</h2><button type="button" class="b sm" data-wact="close">Back to the syllabus</button></div>
    <p class="wlead">A course website made from this syllabus. It changes only when you publish it (or download it) again.</p>
    <div class="wstat" id="wStat"></div>
    <fieldset class="wgrp"><legend>Look</legend>
      <label class="wfld">Style<select data-w="style"><option value="">As printed (${esc(lookOf(S.options).style.name)})</option>${STYLES.map((x) => `<option value="${x.id}" ${o.style === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <div class="clrs" role="group" aria-label="Colour of the website" id="wClr"></div>
      <p class="whint" id="wFonts"></p>
    </fieldset>
    <fieldset class="wgrp"><legend>Where</legend>
      <div class="seg wwhere" role="group" aria-label="Where the website goes"><button type="button" data-where="github" aria-pressed="${o.where === 'github'}">GitHub Pages</button><button type="button" data-where="zip" aria-pressed="${o.where !== 'github'}">Download</button></div>
      <div id="wGh" ${o.where === 'github' ? '' : 'hidden'}>
        <p class="whint">GitHub hosts websites for free. You need an account there, and a repository: a folder it keeps the site in. After the set-up below, one click publishes the site and its changes.</p>
        <label class="wfld">Repository <span class="faint">(owner/name)</span><input data-w="gh.repo" value="${esc(o.gh.repo)}" placeholder="you/teaching" autocomplete="off" spellcheck="false"></label>
        <label class="wfld">Folder<input data-w="gh.folder" value="${esc(o.gh.folder)}" placeholder="${esc(defaultFolder(S))}" autocomplete="off" spellcheck="false"></label>
        ${chk('gh.newest', `Also at <b>${esc(ghOf(S).folder.split('/').slice(0, -1).join('/') || '…')}/</b>`, o.gh.newest, 'Goes to the newest year. Past years stay up at their own folders.')}
        <label class="wfld">Your own address <span class="faint">(optional)</span><input data-w="gh.domain" value="${esc(o.gh.domain)}" placeholder="teaching.example.com" autocomplete="off" spellcheck="false"></label>
        <p class="whint" id="wDns" ${o.gh.domain.trim() ? '' : 'hidden'}>Set up once at your domain’s DNS (where you bought or host the domain):<code class="wdns" id="wDnsRec"></code>GitHub adds HTTPS once the address answers, which can take an hour.</p>
        <label class="wfld">GitHub token<input type="password" id="wTok" value="${esc(memo.get('ghToken', ''))}" placeholder="github_pat_…" autocomplete="off" spellcheck="false"></label>
        <p class="whint">Kept in this browser only: never in the syllabus, with your files or on the website. <button type="button" class="linkish" data-wact="forget" ${memo.get('ghToken', '') ? '' : 'hidden'}>Forget it</button></p>
        <details class="whelp"><summary>How to make a token</summary>
          <ol><li>On GitHub, open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Settings › Developer settings › Fine-grained tokens › Generate new token</a>.</li>
          <li>Name it “Syllabus”. Choose an expiry (a year is fine).</li>
          <li>Repository access: <b>Only select repositories</b>, the repository above. (To let Syllabus create the repository, choose <b>All repositories</b> for now.)</li>
          <li>Permissions › Repository: <b>Contents</b> and <b>Pages</b>: Read and write. To create the repository here, also <b>Administration</b>: Read and write.</li>
          <li>Generate it, copy it, and paste it above.</li></ol></details>
        ${chk('auto', 'Update it by itself', o.auto, 'A minute after you stop editing, while Syllabus is open in this browser. Off: only when you click Publish changes')}
      </div>
    </fieldset>
    <fieldset class="wgrp"><legend>Pages</legend>
      ${chk('', 'Home', true, 'The next class, the course details and description', true)}
      ${chk('pages.schedule', 'Schedule', o.pages.schedule)}
      ${chk('pages.readings', 'Readings', o.pages.readings, 'Every reading in full, with its links')}
      ${chk('pages.assignments', 'Assignments', o.pages.assignments, 'One page each, the weights and the grading scale')}
      ${chk('pages.policies', 'Policies', o.pages.policies)}
      ${chk('pages.calendar', 'Calendar', o.pages.calendar, S.sections.some((x) => x.kind === 'schedule' && !x.hidden && x.noDates) ? 'Only what’s due on a date: the schedule has no dates' : times ? `Classes (${MT.length > 1 ? 'at the times of that day’s meeting' : sayTimes(times)}) and due dates, for students’ own calendars` : 'Due dates and classes, for students’ own calendars. Classes are all-day: no single start and end time was found under Meetings')}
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
      <label class="wfld" ${o.links.lib ? '' : 'hidden'}>Library sign-in address<input data-w="proxy" value="${esc(o.proxy ?? uniOf(S.course.institution)?.proxy ?? '')}" placeholder="https://ezproxy.library.example.edu/login?url="></label>
      ${chk('links.oa', 'Free copy', o.links.oa, 'A legal open copy, where there is one')}
      <div id="wFree"></div>
      ${chk('links.file', 'All the readings as a file', o.links.file, 'For Zotero, Mendeley, EndNote (.ris) and BibTeX (.bib)')}
      <p class="whint">A link of your own to one reading, to your course’s Moodle or Canvas page, or a shared Drive file, for example, goes in its Details in the schedule.</p>
      <p class="wnever">Never on the website: hidden sections and readings, your notes on readings, the readings sandbox and other versions. No PDFs of readings are uploaded.</p>
    </fieldset>
    <fieldset class="wgrp"><legend>The syllabus as a PDF</legend>
      <div id="wPdf"></div><input type="file" id="wPdfIn" accept="application/pdf,.pdf" hidden>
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

  // ---- the status: where it is, and what to do
  const stat = host.querySelector('#wStat');
  const drawStat = () => {
    const gh = ghOf(S), url = siteUrl(gh), pub = gh.published;
    const dns = host.querySelector('#wDnsRec');
    if (dns) { const d = gh.domain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''), owner = (gh.repo.split('/')[0] || 'you').toLowerCase(); dns.textContent = `${d.split('.').length > 2 ? d.split('.')[0] : '@ (or www)'}  CNAME  ${owner}.github.io`; }
    if (o.where !== 'github') {
      stat.innerHTML = `<button type="button" class="b pri" data-wact="zip">Download the website (.zip)</button><p class="whint">Unzip it and upload the folder to any web host, as it is: your university’s web space, for example. Or choose GitHub Pages, below, to publish from here.</p>`;
      return;
    }
    const behind = pub ? websiteBehind(S, ctx.lookup) : null;
    const state = busy ? `<span class="wspin" aria-hidden="true"></span>${esc(busy)}` : !pub ? 'Not published yet' : behind ? 'Live, with changes not yet published' : 'Live and up to date';
    stat.className = 'wstat ' + (busy ? 'busy' : !pub ? '' : behind ? 'stale' : 'live');
    stat.innerHTML = `<div class="wst" role="status"><i aria-hidden="true"></i><span>${state}</span></div>
      <p class="waddr">${pub ? `At <a href="${esc(pub.url || url)}" target="_blank" rel="noopener">${esc((pub.url || url).replace(/^https:\/\//, ''))}</a>${pub.at ? ` · published ${esc(when(pub.at))}` : ''}` : url ? `Will be at <b>${esc(url.replace(/^https:\/\//, ''))}</b>` : 'Give the repository below.'}</p>
      ${msg ? `<p class="wmsg ${msg.kind}" ${msg.kind === 'err' ? 'role="alert"' : ''}>${esc(msg.text)}${msg.act ? ` <button type="button" class="b sm" data-wact="${msg.act[0]}">${esc(msg.act[1])}</button>` : ''}</p>` : ''}
      <div class="wrow">
        <button type="button" class="b pri" data-wact="publish" ${busy ? 'disabled' : ''} ${pub && !behind ? 'disabled title="Nothing to publish: the website is up to date"' : ''}>${pub ? 'Publish changes' : 'Publish'}</button>
        ${pub ? `<a class="b" href="${esc(pub.url || url)}" target="_blank" rel="noopener">Open the site ↗</a>` : ''}
        <button type="button" class="b" data-wact="zip">Download .zip</button>
        ${pub ? `<button type="button" class="b danger" data-wact="down" ${busy ? 'disabled' : ''}>Take down…</button>` : ''}
      </div>`;
  };
  const token = () => (host.querySelector('#wTok')?.value || '').trim();
  const run = async (label, f) => {
    busy = label; msg = null; drawStat();
    try { await f(); } catch (e) { msg = { kind: 'err', text: e.message || String(e), act: e.act }; }
    busy = ''; drawStat(); ctx.onStatus?.();
  };
  const publish = () => run('Publishing…', async () => {
    let r;
    try { r = await publishNow(S, ctx, token(), (t) => { busy = t; drawStat(); }); }
    catch (e) { if (e.at) host.querySelector(e.at)?.focus(); throw e; }
    msg = { kind: 'ok', text: r.same ? 'Nothing had changed on GitHub.' : `Published. GitHub usually has it live within a minute${r.first ? ' (the first time, a few minutes)' : ''}.` };
  });
  const create = () => run('Creating the repository…', async () => {
    const gh = ghOf(S);
    await createRepo(token(), gh.repo);
    await new Promise((r) => setTimeout(r, 1500));
    msg = { kind: 'ok', text: `Created ${gh.repo}.` };
    busy = ''; await publish();
  });
  const down = () => {
    const gh = ghOf(S);
    if (!confirm(`Take the website down? Its ${gh.published.files.length} files are removed from ${gh.repo}/${gh.folder}. Other folders, other years and the rest of the repository stay.`)) return;
    run('Taking it down…', async () => {
      await takeDown({ token: token(), gh });
      ctx.record(() => { o.gh.published = null; o.auto = false; }); const a = host.querySelector('[data-w="auto"]'); if (a) a.checked = false;
      msg = { kind: 'ok', text: 'Taken down. GitHub stops serving it within a minute or two.' };
    });
  };
  drawStat();

  // ---- free copies, and the PDF
  const drawFree = (say = '') => {
    const l = withDoi(S, ctx.lookup), d = l.filter((x) => x.doi), got = d.filter((x) => x.r.oa?.d === x.doi).length;
    host.querySelector('#wFree').innerHTML = !o.links.oa ? '' : `<p class="whint" role="status">${say ? esc(say) : got ? `${got} of ${l.length} readings ha${got === 1 ? 's' : 've'} one.` : d.length ? 'Not looked for yet.' : 'None of the readings has a DOI to look one up by.'}${d.length && d.length < l.length ? ` ${l.length - d.length} ha${l.length - d.length === 1 ? 's' : 've'} no DOI to look up.` : ''}</p>
      ${d.length ? `<button type="button" class="b sm" data-wact="free" title="Looks up only the DOIs, at OpenAlex">Look for free copies</button>` : ''}`;
  };
  const free = async (b) => {
    b.disabled = true; b.textContent = 'Looking…';
    try {
      const l = withDoi(S, ctx.lookup).filter((x) => x.doi), got = await freeCopies(l.map((x) => x.doi)); let n = 0;
      if (!host.contains(b)) return;
      for (const { r, doi } of l) { const u = got.get(doi.toLowerCase()); if (u) { r.oa = { d: doi, u }; n++; } else delete r.oa; }
      ctx.changed({ soft: true, quiet: true, key: 'site.free' }); drawFree(`Found free copies of ${n} of ${l.length}.`); refresh(); drawStat();
    } catch (e) { drawFree(e.message); }
    host.querySelector('[data-wact="free"]')?.focus();
  };
  const drawPdf = (err = '') => {
    const p = o.pdf, old = p && p.of !== printStamp(S);
    host.querySelector('#wPdf').innerHTML = `${p ? `<p class="${old ? 'wmsg err' : 'whint'}"><b>${esc(p.name)}</b>, ${kb(p.bytes)}, added ${esc(when(p.at).replace(/\.$/, ""))}. ${old ? 'The syllabus has changed since: print it to PDF again and replace this one.' : 'On the home page, as syllabus.pdf.'}</p>` : '<p class="whint">Students can download the printed syllabus. Save it with Share › Print or save as PDF, then choose that file here.</p>'}
      ${err ? `<p class="wmsg err" role="alert">${esc(err)}</p>` : ''}<div class="wrow"><button type="button" class="b sm" data-wact="pdf">${p ? 'Replace…' : 'Choose the PDF…'}</button>${p ? '<button type="button" class="b sm" data-wact="nopdf">Remove</button>' : ''}</div>`;
  };
  host.querySelector('#wPdfIn').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const r = await readPdf(f); if (!host.querySelector('#wPdf')) return; o.pdf = { t: 'pdf', img: r.id, name: f.name, bytes: r.bytes, at: new Date().toISOString(), of: printStamp(S) }; ctx.changed({ soft: true, quiet: true, key: 'site.pdf' }); drawPdf(); drawStat(); refresh(); }
    catch (x) { drawPdf(x.message); }
    host.querySelector('[data-wact="pdf"]')?.focus();
  });
  drawFree(); drawPdf();

  // ---- its look
  const drawClr = () => {
    const pc = S.options.color, { style } = siteLook(S.options, o);
    host.querySelector('#wClr').innerHTML = `<span>Colour</span>${colorButtons('wclr', o.color, ['', COLORS[pc] ? `As printed (${COLORS[pc].name})` : 'The style’s own'])}`;
    host.querySelector('#wFonts').textContent = style.fonts.length ? 'The website carries its own fonts, so nothing is fetched from a font service.' : '';
  };
  drawClr();
  host.querySelector('#wClr').addEventListener('click', (e) => {
    const b = e.target.closest('[data-wclr]'); if (!b) return;
    o.color = b.dataset.wclr; ctx.changed({ soft: true, quiet: true, key: 'site.color' }); drawClr(); host.querySelector(`[data-wclr="${o.color}"]`).focus(); refresh(); drawStat();
  });

  const frame = host.querySelector('#wFrame');
  let built = null;
  const show = (path, hash) => {
    built = buildSite(S, { lookup: ctx.lookup });
    if (built.files[path] && !path.endsWith('.html')) {   // (the calendar, the readings, the PDF: downloaded)
      const f = built.files[path], a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([typeof f === 'string' ? f : bytesOf(f.b64)])); a.download = path; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); return;
    }
    if (!built.files[path]) path = 'index.html';
    at = path;
    const base = (o.where === 'github' && siteUrl(ghOf(S))) || code.toLowerCase().replace(/\s+/g, '') + '/';
    host.querySelector('#wUrl').innerHTML = `<b>${esc(base.replace(/^https:\/\//, ''))}</b>${esc(path === 'index.html' ? '' : path)}`;
    // (the page with its style sheet and script inside it; the script told the preview's date)
    const js = SITE_JS.replace("new URLSearchParams(location.search).get('today')", JSON.stringify(asOf));
    frame.srcdoc = built.files[path]
      .replace(/src="[^"]*images\/(i[\w-]+)\.\w+"/g, (a, id) => (imageOf(id) ? `src="${imageOf(id).src}"` : a))
      .replace(/<link rel="stylesheet" href="[^"]*site\.css">/, () => `<style>${built.files['site.css'].replace(/url\(fonts\//g, () => 'url(' + new URL('fonts/', import.meta.url).href)}</style>`)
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
    if (el.dataset.w === 'links.oa') drawFree();
    if (el.dataset.w === 'style') drawClr();
    if (el.dataset.w === 'gh.domain') host.querySelector('#wDns').hidden = !val.trim();
    if (el.dataset.w === 'gh.folder') { const up = host.querySelector('[data-w="gh.newest"]')?.closest('label')?.querySelector('b'); if (up) up.textContent = (ghOf(S).folder.split('/').slice(0, -1).join('/') || '…') + '/'; }
    if (/^gh\./.test(el.dataset.w)) { msg = null; drawStat(); } else { clearTimeout(drawStat.t); drawStat.t = setTimeout(drawStat, 400); }
    refresh();
  });
  host.querySelector('#wTok')?.addEventListener('input', (e) => { const v = e.target.value.trim(); memo.set('ghToken', v || null); host.querySelector('[data-wact="forget"]').hidden = !v; });
  host.onclick = (e) => {
    const d = e.target.closest('[data-dev]');
    if (d) { device = d.dataset.dev; host.querySelector('.wbrowser').classList.toggle('phone', device === 'phone'); for (const b of host.querySelectorAll('[data-dev]')) b.setAttribute('aria-pressed', String(b === d)); return; }
    const a = e.target.closest('[data-wact]'); if (!a) return;
    if (a.dataset.wact === 'close') ctx.close();
    if (a.dataset.wact === 'zip') Promise.resolve(ctx.ready?.()).then(() => downloadZip(S, ctx)).catch((err) => ctx.toast(err.message, 8000));
    if (a.dataset.wact === 'free') free(a);
    if (a.dataset.wact === 'pdf') host.querySelector('#wPdfIn').click();
    if (a.dataset.wact === 'nopdf') { delete o.pdf; ctx.changed({ soft: true, quiet: true, key: 'site.pdf' }); drawPdf(); drawStat(); refresh(); host.querySelector('[data-wact="pdf"]').focus(); }
    if (a.dataset.wact === 'publish') publish();
    if (a.dataset.wact === 'create') create();
    if (a.dataset.wact === 'down') down();
    if (a.dataset.wact === 'forget') { memo.set('ghToken', null); host.querySelector('#wTok').value = ''; a.hidden = true; ctx.toast('Forgot the token in this browser. (It still works on GitHub until you delete it there.)', 6000); }
  };
  host.querySelector('.wwhere').addEventListener('click', (e) => {
    const b = e.target.closest('[data-where]'); if (!b) return;
    o.where = b.dataset.where; ctx.changed({ soft: true, quiet: true, key: 'site.where' });
    for (const x of host.querySelectorAll('[data-where]')) x.setAttribute('aria-pressed', String(x === b));
    host.querySelector('#wGh').hidden = o.where !== 'github'; msg = null; drawStat();
  });
  host.querySelector('[data-asof]').addEventListener('change', (e) => { if (e.target.value) { asOf = e.target.value; show(at); } });
}

// The website's files in a folder named for the course and term, zipped.
export function siteFolder(S) {
  const name = [S.course.code, S.offering.term].filter(Boolean).join(' ') || S.course.title || 'course';
  return plain(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'course';
}
async function downloadZip(S, ctx) {
  const files = await withFonts(buildSite(S, { lookup: ctx.lookup }).files), folder = siteFolder(S);
  const data = zip(Object.entries(files).map(([name, text]) => ({ name: folder + '/' + name, data: typeof text === 'string' ? text : bytesOf(text.b64) })));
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
