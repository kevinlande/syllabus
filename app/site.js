// The course website: the syllabus as a few plain pages that any web host can serve as they are
// (docs/website-plan.md). buildSite(S) -> { files: { path: text }, pages: [{ path, title }] }.
//
//   index.html               the course, the next class (picked in the reader's browser), the text
//   schedule.html            the schedule, a row per meeting (#week-N), past weeks dimmed
//   readings.html            every reading in full with its links, by week or A–Z
//   assignments/index.html   the assignments, their weights and due dates, the grading scale
//   assignments/<id>.html    one page per assignment
//   policies.html            the course's policies
//   site.css, site.js        shared by all; every page works without site.js
//
//   images/<id>.jpg          the figures' images, each { b64 } instead of text
//   course.ics               classes and due dates, for a calendar app (ics.js)
//   readings.ris, .bib       the readings, for Zotero and the like (readingfile.js)
//   fonts/                   the fonts of its style, each { font } until withFonts (fonts.js) reads it
//   syllabus.pdf             the printed syllabus, when one has been attached (o.pdf)
//
// Never on the site: hidden sections, hidden readings, notes on readings, the readings sandbox,
// import notes, other variants (test/run.mjs checks).

import { peopleOf, meetsOf, roleOf, kindOf, teachers } from './people.js?v=2026-12-22.10';
import { totalOf, unitText, inPoints, weightText, groupText } from './instructions.js?v=2026-12-22.10';
import { md, esc, plain, monthDay, weekday, dateLabel, readingText, dueLabel, mdBlanks, emailsIn, printed } from './model.js?v=2026-12-22.10';
import { colsOf, offCells, hasCol, wordOf, numsOf, readsOf, titleOf, kindLabel, cellOf, duesUnder, dueWhen } from './shape.js?v=2026-12-22.10';
import { blocksToHtml } from './rich.js?v=2026-12-22.10';
import { FIG_CSS, numbered } from './figure.js?v=2026-12-22.10';
import { imageOf, extOf, b64Of } from './images.js?v=2026-12-22.10';
import { courseIcs, meetingOn } from './ics.js?v=2026-12-22.10';
import { toRis, toBib } from './readingfile.js?v=2026-12-22.10';
import { proxyOf, lmsOf } from './university.js?v=2026-12-22.10';
import { siteLook, COLORS } from './styles.js?v=2026-12-22.10';
import { SITE_STYLES, SITE_PHONE } from './sitestyles.js?v=2026-12-22.10';
import { FONTS, faces, fontFiles } from './fonts.js?v=2026-12-22.10';

// The website's settings, kept with the offering (S.offering.site), filled in where missing.
export function siteOptions(S) {
  const o = (S.offering.site ??= {});
  o.pages = { schedule: true, readings: true, assignments: true, policies: true, calendar: true, ...(o.pages || {}) };
  o.links = { doi: true, lib: true, oa: true, file: true, ...(o.links || {}) };
  o.title ??= ''; o.note ??= ''; o.noteDate ??= '';
  o.email ??= true; o.listed ??= false; o.auto ??= false;
  o.tz ??= Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Toronto';   // (the calendar's times)
  o.where ??= o.gh?.repo ? 'github' : 'zip'; o.style ??= ''; o.color ??= '';   // (its look: '' the same as the printed syllabus, styles.js)
  o.gh = { repo: '', folder: '', domain: '', newest: true, published: null, ...(o.gh || {}) };
  return o;
}
// The website's folder in the repository unless one is given: cogs4901/2026-27, phil1000/fall-2026.
export function defaultFolder(S) {
  const code = plain(S.course.code || S.course.title || 'course').toLowerCase().replace(/[^a-z0-9]+/g, '') || 'course';
  const off = S.offering, y = +off.startYear;
  const when = y && off.fullYear !== false && /full|year|fw|20\d\d-\d/i.test(off.term || '') ? `${y}-${String((y + 1) % 100).padStart(2, '0')}`
    : plain(off.term || (y ? String(y) : 'site')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const v = plain(off.vname || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');   // (another version of the same term: a folder of its own)
  return code + '/' + (when || 'site') + (v ? '-' + v : '');
}
// What the printed pages depend on, as a short code: whether an attached PDF is older than the syllabus.
export function printStamp(S) {
  const { site, ...offering } = S.offering, s = JSON.stringify([S.course, offering, S.options, S.sections.filter((x) => !x.hidden)], (k, v) => (['key', 'lb', 'oa', 'url', 'id', 'fine', 'from'].includes(k) ? undefined : v));
  let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

const unbrace = (s) => String(s || '').replace(/[{}]/g, '').replace(/\\(?:emph|textit|textbf)\b/g, '').replace(/\\&/g, '&').replace(/\s+/g, ' ').trim();
const assignmentFile = (x) => 'assignments/' + (x.id.replace(/^a-/, '') || 'assignment').replace(/[^a-z0-9-]+/gi, '-') + '.html';
const paras = (t) => String(t || '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);

// The syllabus's meetings, numbered as the printed schedule numbers them, with what's due.
function meetings(S, x) {
  const opt = S.options.schedule, out = [], nums = numsOf(S, x), under = hasCol(S, x, 'due') ? duesUnder(S, x) : x.terms.map((t) => t.weeks.map(() => []));
  x.terms.forEach((term, ti) => {
    term.weeks.forEach((w, wi) => {
      const next = term.weeks[wi + 1]?.date || x.terms[ti + 1]?.weeks[0]?.date || '9999';
      const due = under[ti][wi];
      const readings = readsOf(S, x, w);
      let num = '';
      if (opt.weeks !== 'off') num = nums[ti][wi].num;
      out.push({ term: term.name, ti, w, num, due, readings, next: next === '9999' ? '' : next });
    });
  });
  return out;
}
const topicOf = (w) => (w.kind === 'talk' ? `Talk: ${esc(w.speaker)}${w.aff ? ` (${esc(w.aff)})` : ''}${w.talk ? `, <i>${esc(w.talk)}</i>` : ''}`
  : w.kind === 'prep' ? `Preparation for ${esc(w.speaker)}` : `${kindLabel(w)}${kindLabel(w) && w.topic ? ': ' : ''}${md(w.topic || '')}`);
const dueText = (d) => `${md(d.name.replace(/\s*\(.*\)$/, ''))} ${dueWhen(d) ? `<span class="s-when">${esc(dueWhen(d))}</span>` : ''}`.trim();

// A reading in full: authors (year). Title. Where. And its links.
const web = (u) => (/^https?:\/\/[^\s"<>]+$/i.test(u || '') ? u : '');
function fullRef(r, o, lookup) {
  const own = web(r.url) ? `<a href="${esc(r.url)}">Read</a>` : '';
  if (!r.a || !r.t) return `<span class="s-cite">${md(r.raw || readingText(r))}</span>${own ? `<span class="s-links">${own}</span>` : ''}`;
  const e = r.key && lookup ? lookup(r.key) : null;
  const venue = e ? unbrace(e.f?.journaltitle || e.f?.journal || e.f?.booktitle || e.f?.publisher) : r.j || '';
  const doi = r.doi || (e && unbrace(e.f?.doi)) || '';
  const t = plain(r.t).replace(/[.?!]$/, '');
  const links = own ? [own] : [];
  // (a free copy, if one was found for this DOI: when it's the publisher's own, the link says so)
  const free = o.links.oa && doi && r.oa?.d === doi ? web(r.oa.u) : '', atPub = /^https?:\/\/(dx\.)?doi\.org\//i.test(free);
  if (free && !(atPub && o.links.doi)) links.push(`<a href="${esc(free)}">Free copy</a>`);
  if (doi && o.links.doi) links.push(`<a href="https://doi.org/${esc(doi)}">Publisher${atPub ? ' (free)' : ''}</a>`);
  if (doi && o.links.lib && o.proxy) links.push(`<a href="${esc(o.proxy + encodeURIComponent('https://doi.org/' + doi))}">Library</a>`);
  return `<span class="s-cite">${esc(r.a)} (${esc(r.y)}). ${esc(t)}${/[?!]$/.test(plain(r.t)) ? plain(r.t).slice(-1) : '.'}${venue ? ` <i>${esc(venue)}</i>.` : ''}${r.pp ? ` ${esc(r.pp[0].toUpperCase() + r.pp.slice(1))}.` : ''}${r.more ? ' ' + md(r.more.replace(/^[\s,;:.]+/, '')) : ''}</span>`
    + (r.rec ? ' <span class="s-rec">Recommended</span>' : '') + (links.length ? `<span class="s-links">${links.join('')}</span>` : '');
}

export function buildSite(S, { lookup = null } = {}) {
  const o = { ...siteOptions(S), proxy: proxyOf(S) };
  const shownSecs = printed(S).sections.filter((x) => !x.hidden);
  const sched = shownSecs.find((x) => x.kind === 'schedule');
  const asgs = shownSecs.filter((x) => x.kind === 'assignment');
  const table = shownSecs.find((x) => x.kind === 'assignments');
  const scale = shownSecs.find((x) => x.kind === 'scale');
  const pols = shownSecs.filter((x) => x.kind === 'policies');
  const on = {
    schedule: !!(o.pages.schedule && sched),
    readings: !!(o.pages.readings && sched && sched.terms.some((t) => t.weeks.some((w) => readsOf(S, sched, w).length))),
    assignments: !!(o.pages.assignments && (asgs.length || table || scale)),
    policies: !!(o.pages.policies && pols.length),
  };
  const c = S.course, off = S.offering, ins = off.instructor || {}, m = off.meetings || {};
  const code = c.code || '', title = o.title.trim() || c.title || code || 'Course';
  const updated = S.dated ? `${monthDay(S.dated)}, ${S.dated.slice(0, 4)}` : '';
  const M = sched ? meetings(S, sched) : [], W = esc(wordOf(sched));
  const files = {}, pages = [];
  // The files to download: the calendar, the readings and the PDF.
  const events = [], short = (t) => plain(t || '').replace(/\s*\(.*\)$/, '');
  if (o.pages.calendar) {
    for (const { w, readings } of M) {
      if (!w.date || w.kind === 'off') continue;
      const topic = w.kind === 'talk' ? `Talk: ${w.speaker}${w.talk ? `, ${w.talk}` : ''}` : titleOf(w);
      [w.date, w.also].filter(Boolean).forEach((d) => events.push({ id: 'class-' + d + (events.some((e) => e.id === 'class-' + d) ? '-' + events.length : ''), date: d, timed: true, place: meetingOn(S, d)?.room || '', title: [code || title, plain(topic)].filter(Boolean).join(': '),
        text: [w.note && plain(w.note), ...readings.map((r) => `${r.rec ? 'Recommended: ' : 'Read: '}${plain(readingText(r))}`)].filter(Boolean).join('\n') }));
    }
    for (const it of table?.groups.flatMap((g) => g.items) || []) for (const d of it.dates || []) events.push({ id: `due-${events.length}-${d}`, date: d, title: `${code || title}: ${short(it.name)} due`, text: dueLabel(it) + (typeof it.weight === 'number' ? ` (${unitText(table, it.weight)})` : '') });
    if (events.length) files['course.ics'] = courseIcs(S, events, o.tz);
  }
  const pdf = o.pdf && imageOf(o.pdf.img); if (pdf) files['syllabus.pdf'] = { b64: b64Of(pdf.src), id: o.pdf.img, again: true };
  // (an image's file, named for its content: the same image is one file, and a changed one a new file)
  const imgAt = (root) => (id) => { const m = imageOf(id), p = `images/${id}.${extOf(m.src)}`; files[p] ??= { b64: b64Of(m.src) }; return root + p; };

  // The readings, numbered once (for links from the schedule to the readings page).
  const refs = [], refId = new Map();
  for (const r of M.flatMap((x) => x.readings)) { const k = `${r.a}|${r.t}|${r.y}|${r.raw}`; if (!refId.has(k)) { refId.set(k, 'r' + (refs.length + 1)); refs.push(r); } }
  const idOf = (r) => refId.get(`${r.a}|${r.t}|${r.y}|${r.raw}`);

  if (on.readings && o.links.file) { files['readings.ris'] = toRis(refs, lookup); files['readings.bib'] = toBib(refs, lookup); }
  const calLinks = files['course.ics'] ? '<a href="course.ics" download>Add to your calendar</a><a data-sub href="course.ics" hidden>Subscribe (follows changes)</a>' : '';
  const NAV = [['index.html', 'Home', true], ['schedule.html', 'Schedule', on.schedule], ['readings.html', 'Readings', on.readings], ['assignments/index.html', 'Assignments', on.assignments], ['policies.html', 'Policies', on.policies]];
  const page = (path, name, body, { wide = false } = {}) => {
    const root = path.includes('/') ? '../' : '';
    const here = path.startsWith('assignments/') ? 'assignments/index.html' : path;
    files[path] = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(name === 'Home' ? `${code ? code + ': ' : ''}${title}` : `${name} · ${code || title}`)}</title>
${o.listed ? '' : '<meta name="robots" content="noindex">\n'}<meta name="generator" content="Syllabus">
<link rel="stylesheet" href="${root}site.css">
<script src="${root}site.js" defer></script>
</head>
<body>
<a class="s-skip" href="#main">Skip to the content</a>
<header class="s-head"><div class="s-wrap">
<p class="s-code">${esc([code, c.institution].filter(Boolean).join(' · '))}</p>
<p class="s-title"><a href="${root}index.html">${esc(title)}</a></p>
<p class="s-term">${esc([off.term, ...(meetsOf(off).length > 1 ? [] : [m.time, m.room])].filter(Boolean).join(' · '))}</p>
<nav class="s-nav" aria-label="Course website"><ul>${NAV.filter((n) => n[2]).map(([p, l]) => `<li><a href="${root}${p}"${p === here ? ' aria-current="page"' : ''}>${l}</a></li>`).join('')}</ul></nav>
</div></header>
<main id="main" class="s-body s-wrap${wide ? ' s-wide' : ''}">
${body}
</main>
<footer class="s-foot"><div class="s-wrap">${[esc(teachers(off)), updated && `Updated ${updated}`].filter(Boolean).join(' · ')}</div></footer>
</body>
</html>
`;
    pages.push({ path, title: name });
  };

  // ---- home ----
  const facts = [];
  const mails = (t) => (o.email ? emailsIn(t) : []).map((a) => { const [u, d] = a.split('@'); return `<span class="s-mail" data-u="${esc(u)}" data-d="${esc(d)}">${esc(u)} [at] ${esc(d)}</span>`; }).join(', ');
  const P = peopleOf(off), MT = meetsOf(off);
  if (P.length > 1) for (const p of P) facts.push([esc(roleOf(p)), [esc(p.name), mails(p.email), esc(p.office)].filter(Boolean).join('<br>')]);
  else {
    if (ins.name) facts.push([esc(roleOf(ins)), esc(ins.name)]);
    if (mails(ins.email)) facts.push(['Email', mails(ins.email)]);
    if (ins.office) facts.push(['Office hours', esc(ins.office)]);
  }
  for (const y of MT) facts.push([esc(kindOf(y)), esc([y.time, y.room].filter(Boolean).join(', '))]);
  if (off.website) facts.push(['Course page', `<a href="${esc(off.website)}">${lmsOf(off.website) ? `${esc(code || 'This course')} on ${lmsOf(off.website)}` : esc(off.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a>`]);
  if (files['syllabus.pdf']) facts.push(['Syllabus', '<a href="syllabus.pdf">Printed syllabus (PDF)</a>']);
  if (calLinks) facts.push(['Calendar', `<span class="s-cal">${calLinks}</span>`]);
  const next = M.filter((x) => x.w.date && x.w.kind !== 'off').map((x) => `<article class="s-week" data-date="${x.w.date}" data-until="${x.next}" hidden aria-labelledby="nw-${x.w.date}">
<p class="s-kick"><span class="s-when-now">Next class</span>${x.num !== '' ? ` · ${W} ${x.num}` : ''} · ${weekday(x.w.date)}, ${monthDay(x.w.date)}</p>
<h2 id="nw-${x.w.date}">${topicOf(x.w)}</h2>
${x.readings.length ? `<ul>${x.readings.map((r) => `<li>${fullRef(r, o, lookup)}</li>`).join('')}</ul>` : ''}
${x.due.length ? `<p class="s-due"><b>Due:</b> ${x.due.map(dueText).join('; ')}</p>` : ''}
${on.schedule ? `<p class="s-more"><a href="schedule.html#week-${esc(x.w.date)}">In the schedule</a></p>` : ''}
</article>`).join('\n');
  const homeText = shownSecs.map((x) => {
    if (x.kind === 'text') return `<h2>${esc(x.title)}</h2>${paras(x.text).map((p) => `<p>${md(p)}</p>`).join('')}`;
    if (x.kind === 'list') return `<h2>${esc(x.title)}</h2><ol>${x.items.filter((t) => plain(t).trim()).map((t) => `<li>${md(t)}</li>`).join('')}</ol>`;
    if (x.kind === 'details') return `<h2>${esc(x.title)}</h2>${blocksToHtml(numbered(x), { src: imgAt('') })}`;
    return '';
  }).join('\n');
  page('index.html', 'Home', `${o.note.trim() ? `<div class="s-note" role="note">${o.noteDate ? `<p class="s-kick">${esc(monthDay(o.noteDate))}</p>` : ''}${paras(o.note).map((p) => `<p>${md(p)}</p>`).join('')}</div>` : ''}
<h1 class="s-sr">${esc(title)}</h1>
<div class="s-home">
<div class="s-next">${next}</div>
${facts.length ? `<dl class="s-facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
<div class="s-main">${homeText}</div>
</div>`);

  // ---- schedule ----
  if (on.schedule) {
    const cols = colsOf(S, sched), wk = cols.some((c) => c.id === 'num'), nd = !!sched.noDates, dw = nd ? ' data-w=""' : W === 'Week' ? '' : ` data-w="${W}"`;
    let rows = '', term = null;
    for (const x of M) {
      if (x.term && x.term !== term) { term = x.term; rows += `<tr class="s-term-row"><th colspan="${cols.length}" scope="colgroup">${esc(term)}</th></tr>`; }
      term = x.term;
      const date = x.w.date ? (sched.wday ? weekday(x.w.date) + ' ' : '') + dateLabel(x.w.date, x.w.also) : '';
      if (x.w.kind === 'off') { rows += `<tr class="s-off" data-date="${x.w.date || ''}">${offCells(cols).map((c) => (c.span ? `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}>${c.topic ? esc(x.w.topic) : ''}</td>` : c.id === 'num' ? '<td></td>' : c.id === 'date' ? `<td class="s-date">${date}</td>` : `<td>${x.due.map(dueText).join('<br>')}</td>`)).join('')}</tr>`; continue; }
      const rd = x.readings.map((r) => { const t = on.readings ? md(readingText(r, S.options.schedule.print)).replace(/<\/?a\b[^>]*>/g, '') : md(readingText(r, S.options.schedule.print)); return `<span>${on.readings ? `<a href="readings.html#${idOf(r)}">${t}</a>` : t}${r.rec ? ' <span class="s-rec">Rec.</span>' : ''}</span>`; }).join('') || (x.w.tba ? '<i>Reading to be announced</i>' : '');
      const cell = { num: `<td class="s-num"${dw}>${nd ? `${W} ` : ''}${x.num}</td>`, date: `<td class="s-date">${date}</td>`, topic: `<td class="s-topic">${topicOf(x.w)}${x.w.note ? `<br><span class="s-wnote">${md(x.w.note)}</span>` : ''}</td>`, reads: `<td class="s-rd">${rd}</td>`, due: `<td class="s-due-c">${x.due.map(dueText).join('<br>')}</td>` };
      const mine = (c) => { const t = cellOf(x.w, c.id).trim(); return `<td class="s-own">${t ? `<b class="s-lab">${esc(c.name)}: </b>${md(t).replace(/\n/g, '<br>')}` : ''}</td>`; };
      rows += `<tr id="week-${x.w.date || x.num}" data-date="${x.w.date || ''}" data-until="${x.next}">${cols.map((c) => cell[c.id] ?? mine(c)).join('')}</tr>`;
    }
    page('schedule.html', 'Schedule', `<h1>${esc(sched.title || 'Schedule')}</h1>${sched.lede ? `<p class="s-lede">${esc(sched.lede)}</p>` : ''}${calLinks ? `<p class="s-get">${calLinks}</p>` : ''}
<table class="s-sched"><thead><tr>${cols.map((c) => `<th scope="col">${esc(c.id === 'num' && (nd || c.name === 'Wk') ? wordOf(sched) : c.name)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table>`, { wide: true });
  }

  // ---- readings ----
  if (on.readings) {
    const byWeek = M.filter((x) => x.readings.length).map((x) => `<h2>${x.num !== '' ? `${W} ${x.num} · ` : ''}${x.w.date ? monthDay(x.w.date) + ' · ' : ''}${topicOf(x.w)}</h2>
<ul class="s-refs">${x.readings.map((r) => `<li id="${idOf(r)}">${fullRef(r, o, lookup)}</li>`).join('')}</ul>`).join('\n');
    const az = [...refs].sort((a, b) => plain(a.a || a.raw).localeCompare(plain(b.a || b.raw)) || String(a.y).localeCompare(String(b.y)));
    page('readings.html', 'Readings', `<h1>Readings</h1>
${o.links.file ? '<p class="s-get">For Zotero, Mendeley or EndNote: <a href="readings.ris" download>all the readings (.ris)</a> For BibTeX: <a href="readings.bib" download>.bib</a></p>\n' : ''}<div class="s-order" role="group" aria-label="Order" hidden><button type="button" data-order="week" aria-pressed="true">By ${W.toLowerCase()}</button><button type="button" data-order="az" aria-pressed="false">A–Z</button></div>
<div data-list="week">${byWeek}</div>
<div data-list="az" hidden><ul class="s-refs">${az.map((r) => `<li>${fullRef(r, o, lookup)}</li>`).join('')}</ul></div>`);
  }

  // ---- assignments ----
  if (on.assignments) {
    const w = (v) => (v === 'req' ? 'Required' : esc(weightText(table, v))), pts = inPoints(table), tot = table ? totalOf(table) : 0;
    const due = (it) => esc(dueLabel(it));
    const cards = asgs.map((x) => { const first = x.blocks.find((b) => b.t === 'p' && plain(b.text).trim()); const sum = first ? plain(first.text).replace(/^[^:]{1,40}:\s*/, '') : ''; return `<li><a class="s-card" href="${assignmentFile(x).replace('assignments/', '')}"><b>${md(x.title)}</b>${sum ? `<span>${esc(sum.length > 160 ? sum.slice(0, 157).replace(/\s+\S*$/, '') + '…' : sum)}</span>` : ''}</a></li>`; }).join('');
    const tbl = table ? `<h2>${esc(table.title || 'Assignments and grading')}</h2>${table.note ? `<p>${md(table.note)}</p>` : ''}
<table class="s-tbl"><thead><tr><th scope="col">Assignment</th><th scope="col">Due</th><th scope="col" class="s-r">${pts ? 'Points' : 'Weight'}</th></tr></thead><tbody>${table.groups.map((g) =>
      (g.name ? `<tr class="s-grp"><th scope="rowgroup" colspan="2">${esc(g.name)}</th><td class="s-r">${g.weight === 'req' ? 'Required' : esc(groupText(table, g))}</td></tr>` : '') + g.items.filter((it) => it.name || it.due || it.weight !== '').map((it) => `<tr><td${it.sub || it.follow ? ' class="s-in"' : ''}>${md(it.name)}${it.star ? '*' : ''}</td><td>${due(it)}</td><td class="s-r">${w(it.weight)}</td></tr>`).join('')).join('')}
${tot ? `<tr class="s-tot"><td colspan="2">Total</td><td class="s-r">${unitText(table, tot)}</td></tr>` : ''}</tbody></table>` : '';
    const sc = scale && scale.rows?.length ? `<h2>${esc(scale.title || 'Grading scale')}</h2>${scale.text ? `<p>${md(scale.text)}</p>` : ''}
<table class="s-tbl s-scale"><thead><tr><th scope="col">Grade</th><th scope="col">${table && inPoints(table) ? 'Range' : 'Percent'}</th><th scope="col">Meaning</th></tr></thead><tbody>${scale.rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td><td>${esc(r[2] || '')}</td></tr>`).join('')}</tbody></table>` : '';
    page('assignments/index.html', 'Assignments', `<h1>Assignments</h1>${cards ? `<ul class="s-cards">${cards}</ul>` : ''}${tbl}${sc}`);
    for (const x of asgs) {
      page(assignmentFile(x), plain(x.title), `<p class="s-crumb"><a href="index.html">Assignments</a> › ${md(x.title)}</p>
<h1>${md(x.title)}</h1>
<div class="s-doc">${blocksToHtml(numbered(x), { src: imgAt('../') })}</div>
<p class="s-print" hidden><button type="button" data-print>Print this assignment</button></p>`);
    }
  }

  // ---- policies ----
  if (on.policies) {
    const pol = (t) => { const lines = String(t || '').split('\n').map((l) => l.trim()).filter(Boolean); const items = lines.filter((l) => /^[-•]\s/.test(l)); return items.length === lines.length && items.length > 1 ? `<ul>${items.map((l) => `<li>${mdBlanks(l.replace(/^[-•]\s+/, ''))}</li>`).join('')}</ul>` : paras(t).map((p) => `<p>${mdBlanks(p.replace(/^-\s+/, '').replace(/\n-\s+/g, ' • ').replace(/\n/g, ' '))}</p>`).join(''); };
    page('policies.html', 'Policies', pols.map((x, i) => `${i === 0 ? `<h1>${esc(x.title)}</h1>` : `<h2>${esc(x.title)}</h2>`}${x.items.map((p) => `${p.title ? `<h${i === 0 ? 2 : 3}>${esc(p.title)}</h${i === 0 ? 2 : 3}>` : ''}${pol(p.text)}`).join('')}`).join('\n'));
  }

  const look = siteLook(S.options, o);
  files['site.css'] = siteCss(look); Object.assign(files, fontFiles(look.style.fonts));
  files['site.js'] = SITE_JS;
  return { files, pages };
}

// ---- shared by every page ------------------------------------------------------------------------
// The style sheet for a look: the rules below, the style's own over them (its fonts first), the
// colour, then again what holds for every style on phones and on paper.
export function siteCss({ style, color }) {
  const own = SITE_STYLES[style.id], c = COLORS[color], hue = `:root { --c: ${c.c}; --c-soft: ${c.soft}; }\n@media (prefers-color-scheme: dark) { :root { --c: ${c.dark}; --c-soft: ${c.darkSoft}; } }\n`;
  if (!own) return SITE_CSS + (color === 'ochre' ? '' : hue);   // (Standard is ochre as it stands)
  const by = style.fonts.map((k) => `/* ${FONTS[k].family}: ${FONTS[k].copyright} SIL Open Font License 1.1, in fonts/. */`).join('\n');
  return `${by}\n${faces(style.fonts)}\n${SITE_CSS}${own}\n${hue}${SITE_PHONE}${SITE_CSS.slice(SITE_CSS.lastIndexOf('@media print'))}`;
}
export const SITE_CSS = `/* Made by Syllabus. */
:root { color-scheme: light dark; --c: #85621a; --c-soft: #f6efdd; --ink: #24211b; --mut: #5c564b; --rule: #e2dccf; --bg: #ffffff; --band: #faf8f3;
  --serif: "Source Serif 4", "Iowan Old Style", "Palatino Linotype", Georgia, serif; --ui: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
@media (prefers-color-scheme: dark) { :root { --c: #dcb867; --c-soft: #2e2512; --ink: #ebe6dc; --mut: #b0a99b; --rule: #3a352d; --bg: #171613; --band: #1e1c18; } }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 17px/1.6 var(--serif); }
a { color: var(--c); text-underline-offset: 2px; }
a:hover { text-decoration-thickness: 2px; }
:focus-visible { outline: 3px solid var(--c); outline-offset: 2px; }
[hidden] { display: none !important; }
.s-wrap { max-width: 980px; margin: 0 auto; padding-left: 28px; padding-right: 28px; }
.s-skip { position: absolute; left: -9999px; top: 8px; background: var(--bg); padding: 8px 12px; z-index: 9; }
.s-skip:focus { left: 8px; }
.s-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.s-head { border-bottom: 3px solid var(--c); padding-top: 26px; }
.s-code { font: 600 12.5px/1.2 var(--ui); letter-spacing: .1em; text-transform: uppercase; color: var(--c); margin: 0; }
.s-title { font-size: 31px; line-height: 1.15; font-weight: 700; margin: 6px 0 4px; }
.s-title a { color: inherit; text-decoration: none; }
.s-term { font: 14.5px/1.4 var(--ui); color: var(--mut); margin: 0 0 12px; }
.s-nav ul { list-style: none; display: flex; flex-wrap: wrap; gap: 2px; margin: 0; padding: 0; font: 500 15px var(--ui); }
.s-nav a { display: block; padding: 9px 12px 10px; color: var(--mut); text-decoration: none; border-bottom: 3px solid transparent; margin-bottom: -3px; }
.s-nav a:hover { color: var(--ink); }
.s-nav a[aria-current="page"] { color: var(--ink); border-bottom-color: var(--ink); font-weight: 650; }
.s-body { padding-top: 28px; padding-bottom: 40px; }
.s-body > :not(table):not(.s-home) { max-width: 760px; }
h1 { font-size: 28px; line-height: 1.2; margin: 0 0 14px; }
h2 { font-size: 22px; line-height: 1.25; margin: 30px 0 8px; }
h3 { font-size: 18px; margin: 20px 0 4px; }
h4 { font-size: 16px; margin: 16px 0 2px; font-variant: small-caps; letter-spacing: .03em; }
h3.c { text-align: center; text-transform: uppercase; letter-spacing: .12em; font-size: 15px; color: var(--c); }
p { margin: 0 0 12px; }
.s-kick { font: 600 12.5px/1.3 var(--ui); letter-spacing: .08em; text-transform: uppercase; color: var(--c); margin: 0 0 4px; }
.s-note { background: var(--c-soft); border-left: 4px solid var(--c); border-radius: 4px; padding: 12px 16px 2px; margin: 0 0 24px; }
.s-home { display: grid; grid-template-columns: minmax(0, 1fr) 260px; grid-template-areas: "next facts" "main facts"; column-gap: 40px; align-items: start; }
.s-next { grid-area: next; } .s-facts { grid-area: facts; } .s-main { grid-area: main; }
.s-next:has(.s-week:not([hidden])) { margin-bottom: 26px; }
.s-main > h2:first-child { margin-top: 0; }
.s-week { border: 1px solid var(--rule); border-radius: 10px; padding: 16px 20px 6px; }
.s-week h2 { font-size: 21px; margin: 2px 0 10px; }
.s-week ul { margin: 0 0 10px; padding-left: 1.1em; } .s-week li { margin-bottom: 8px; }
.s-due { font: 15px/1.5 var(--ui); border-top: 1px solid var(--rule); padding-top: 10px; }
.s-more { font: 14px var(--ui); }
.s-facts { margin: 0; font: 15px/1.5 var(--ui); }
.s-facts dt { font-weight: 650; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--mut); margin-top: 14px; }
.s-facts dt:first-child { margin-top: 0; }
.s-facts dd { margin: 2px 0 0; }
.s-lede { color: var(--mut); font: 15px var(--ui); }
table { border-collapse: collapse; width: 100%; }
.s-sched, .s-tbl { font-size: 15.5px; margin: 6px 0 20px; }
.s-sched th, .s-tbl thead th { text-align: left; font: 650 12px var(--ui); letter-spacing: .06em; text-transform: uppercase; color: var(--mut); border-bottom: 2px solid var(--c); padding: 6px 10px; }
.s-sched td, .s-tbl td, .s-tbl tbody th { border-bottom: 1px solid var(--rule); padding: 10px; vertical-align: top; text-align: left; }
.s-sched .s-term-row th { font: 650 13px var(--ui); letter-spacing: .08em; text-transform: uppercase; color: var(--ink); background: var(--band); padding: 14px 10px 8px; border-bottom: 1px solid var(--rule); }
.s-num { font: 650 14px var(--ui); color: var(--c); white-space: nowrap; } .s-lab { display: none; }
.s-date, .s-when { font: 14px var(--ui); color: var(--mut); white-space: nowrap; }
.s-rd span { display: block; } .s-rd > span + span { margin-top: 4px; }
.s-rd a { color: inherit; text-decoration-color: var(--rule); } .s-rd a:hover { color: var(--c); }
.s-wnote { font-size: 14.5px; color: var(--mut); }
.s-off td { color: var(--mut); font-style: italic; }
tr.s-past td { opacity: .6; }
tr.s-now td { background: var(--c-soft); }
tr.s-now .s-num::after { content: " · next"; font-weight: 500; }
${FIG_CSS}
.s-print, .s-main h2 { clear: both; }
.tbw { overflow-x: auto; margin: 8px 0 18px; }
.tb { font-size: 15px; min-width: 100%; }
.tb caption { caption-side: top; text-align: left; font-weight: 650; padding: 0 0 6px; }
.tb th, .tb td { border-bottom: 1px solid var(--rule); padding: 7px 10px; vertical-align: top; text-align: left; }
.tb thead th { font: 650 13.5px var(--ui); border-bottom: 2px solid var(--c); }
.s-due-c { font: 14.5px/1.45 var(--ui); }
.s-rec { font: 650 10.5px/1 var(--ui); letter-spacing: .05em; text-transform: uppercase; color: var(--mut); border: 1px solid var(--rule); border-radius: 4px; padding: 2px 4px; vertical-align: 2px; white-space: nowrap; }
.s-refs { list-style: none; padding: 0; margin: 0 0 8px; }
.s-refs li { padding-left: 1.6em; text-indent: -1.6em; margin: 0 0 14px; }
.s-links { display: block; text-indent: 0; font: 14px var(--ui); margin-top: 3px; }
.s-links a { margin-right: 14px; }
.s-get { font: 14px/1.6 var(--ui); color: var(--mut); } .s-get a { margin-right: 14px; } .s-cal a { display: block; }
.s-order { display: flex; gap: 6px; margin: 0 0 14px; font: 14px var(--ui); }
.s-order button { font: inherit; color: var(--ink); background: var(--bg); border: 1px solid var(--rule); border-radius: 7px; padding: 5px 12px; cursor: pointer; }
.s-order button[aria-pressed="true"] { border-color: var(--c); color: var(--c); font-weight: 650; }
.s-cards { list-style: none; padding: 0; margin: 0 0 24px; display: grid; gap: 10px; }
.s-card { display: block; border: 1px solid var(--rule); border-radius: 10px; padding: 12px 16px; color: var(--ink); text-decoration: none; }
.s-card:hover { border-color: var(--c); }
.s-card b { font-size: 18px; color: var(--c); } .s-card span { display: block; font: 14.5px/1.45 var(--ui); color: var(--mut); margin-top: 3px; }
.s-r { text-align: right !important; white-space: nowrap; }
.s-grp th, .s-grp td { font-weight: 650; background: var(--band); }
.s-in { padding-left: 26px !important; }
.s-tot td { font-weight: 650; border-bottom: 0; }
.s-scale { max-width: 560px; }
.s-crumb { font: 14px var(--ui); margin: 0 0 8px; }
.s-doc blockquote { margin: 12px 0; padding: 10px 14px; background: var(--c-soft); border-left: 4px solid var(--c); border-radius: 4px; }
.s-doc ul, .s-doc ol { margin: 0 0 12px; padding-left: 2.4em; } .s-doc ol { padding-left: 2.8em; }
.s-doc li { margin: 0 0 6px; } .s-doc li > ul, .s-doc li > ol { margin: 6px 0; }
.s-doc ol { list-style: none; counter-reset: n; }
.s-doc ol > li { counter-increment: n; position: relative; }
.s-doc ol > li::before { position: absolute; right: calc(100% + .5em); white-space: nowrap; color: var(--mut); content: counter(n) "."; }
.s-doc ol[data-fmt="(1)"] > li::before { content: "(" counter(n) ")"; }
.s-doc ol[data-fmt="1)"] > li::before { content: counter(n) ")"; }
.s-doc ol[data-fmt="a."] > li::before { content: counter(n, lower-alpha) "."; }
.s-doc ol[data-fmt="(a)"] > li::before { content: "(" counter(n, lower-alpha) ")"; }
.s-doc ol[data-fmt="A."] > li::before { content: counter(n, upper-alpha) "."; }
.s-doc ol[data-fmt="(A)"] > li::before { content: "(" counter(n, upper-alpha) ")"; }
.s-doc ol[data-fmt="i."] > li::before { content: counter(n, lower-roman) "."; }
.s-doc ol[data-fmt="(i)"] > li::before { content: "(" counter(n, lower-roman) ")"; }
.s-print button { font: 14px var(--ui); color: var(--c); background: none; border: 1px solid var(--rule); border-radius: 7px; padding: 6px 12px; cursor: pointer; }
.s-foot { border-top: 1px solid var(--rule); font: 13.5px var(--ui); color: var(--mut); padding: 14px 0 30px; }
@media (max-width: 760px) {
  body { font-size: 16.5px; }
  .s-wrap { padding-left: 18px; padding-right: 18px; }
  .s-body { padding-top: 20px; }
  .s-head { padding-top: 18px; } .s-title { font-size: 24px; }
  .s-nav ul { flex-wrap: nowrap; overflow-x: auto; } .s-nav a { padding: 8px 9px 9px; white-space: nowrap; }
  .s-home { grid-template-columns: 1fr; grid-template-areas: "next" "facts" "main"; }
  .s-facts { margin-bottom: 26px; }
  .s-sched thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .s-sched, .s-sched tbody { display: block; }
  .s-sched tr { display: grid; grid-template-columns: auto 1fr; column-gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--rule); }
  .s-sched td { display: block; border: 0; padding: 1px 0; }
  .s-sched .s-topic, .s-sched .s-rd, .s-sched .s-own, .s-sched .s-due-c, .s-sched .s-off td[colspan] { grid-column: 1 / -1; } .s-lab { display: inline; font-weight: 600; }
  .s-sched .s-due-c:empty, .s-sched .s-rd:empty, .s-sched td:empty { display: none; }
  .s-sched .s-term-row { display: block; padding: 0; } .s-sched .s-term-row th { display: block; }
  tr.s-now { background: var(--c-soft); } tr.s-now td { background: none; }
}
@media print {
  body { font-size: 11pt; background: #fff; color: #000; }
  .s-nav, .s-skip, .s-print, .s-order, .s-get, .s-cal, .s-week { display: none !important; }
  .s-head { border-bottom-width: 2px; padding-top: 0; }
  a { color: inherit; } tr.s-past td { opacity: 1; } tr.s-now td { background: none; }
  .s-sched tr, .tb tr, .s-refs li, blockquote { break-inside: avoid; } h2, h3 { break-after: avoid; }
}
`;

export const SITE_JS = `// Made by Syllabus. The next class, past weeks, the email address, the readings' order, printing.
(function () {
  var p = function (n) { return n < 10 ? '0' + n : '' + n; };
  var d = new Date(), today = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  var q = new URLSearchParams(location.search).get('today'); if (q && /^\\d{4}-\\d\\d-\\d\\d$/.test(q)) today = q;
  var days = function (a, b) { return (Date.parse(b) - Date.parse(a)) / 864e5; };
  // the next class on the home page: the first on or after today, if it's within ten days
  var weeks = document.querySelectorAll('.s-week[data-date]');
  for (var i = 0; i < weeks.length; i++) {
    var w = weeks[i], at = w.getAttribute('data-date');
    if (at >= today) { if (days(today, at) <= 10) { w.hidden = false; if (at === today) w.querySelector('.s-when-now').textContent = 'Today'; } break; }
  }
  // the schedule: past weeks dimmed, the next one marked
  var rows = document.querySelectorAll('.s-sched tr[data-date]'), marked = false;
  for (var j = 0; j < rows.length; j++) {
    var r = rows[j], dt = r.getAttribute('data-date'); if (!dt) continue;
    if (dt < today) r.classList.add('s-past');
    else if (!marked && !r.classList.contains('s-off')) { r.classList.add('s-now'); marked = true; }
  }
  // the email address, put together here so address-collecting robots don't find it
  var m = document.querySelectorAll('.s-mail');
  for (var k = 0; k < m.length; k++) {
    var a = document.createElement('a'), addr = m[k].getAttribute('data-u') + '@' + m[k].getAttribute('data-d');
    a.href = 'mailto:' + addr; a.textContent = addr; m[k].replaceWith(a);
  }
  // the calendar: an address that calendar apps subscribe to, where the page is on a website
  var sub = document.querySelectorAll('[data-sub]');
  if (/^https?:$/.test(location.protocol)) for (var s = 0; s < sub.length; s++) { sub[s].href = sub[s].href.replace(/^https?:/, 'webcal:'); sub[s].hidden = false; }
  // the readings: by week or A–Z
  var o = document.querySelector('.s-order');
  if (o) {
    o.hidden = false;
    o.addEventListener('click', function (e) {
      var b = e.target.closest('[data-order]'); if (!b) return;
      var bs = o.querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].setAttribute('aria-pressed', String(bs[i] === b));
      var ls = document.querySelectorAll('[data-list]'); for (var j = 0; j < ls.length; j++) ls[j].hidden = ls[j].getAttribute('data-list') !== b.getAttribute('data-order');
    });
  }
  var pr = document.querySelector('.s-print');
  if (pr) { pr.hidden = false; pr.querySelector('[data-print]').addEventListener('click', function () { print(); }); }
})();
`;
