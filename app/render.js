// The syllabus as printed pages, in the revised two-column format:
//   page 1: title and term, a ruled strip (instructor, meetings, website), the text sections,
//           then the assignments beside the course policies;
//   then:   the schedule as a table (Wk | Date | Topic | Readings | Due), its heading row repeated
//           on each page it runs onto;
// options.style and options.color (styles.js): how it all looks. options.layout: that ('' : two columns), 'compact' (the same, smaller), or 'classic' (one column, each
// section under its own heading, running on from page to page: nothing has to fit on page 1).
//   then:   the grading scale and the assignment details, flowing from page to page.
// Pages are filled here, in the browser, by measuring: what's on screen is what prints.
// Returns { pages, over } (over: px page 1 runs past its bottom, else 0).

import { md, esc, plain, monthDay, fullDate, useDates, weekday, readingText, section, dueLabel, mdBlanks, emailsIn } from './model.js?v=2026-12-23.07';
import { colsOf, offCells, numsOf, numText, rowDate, kindLabel, cellOf, duesUnder, dueWhen } from './shape.js?v=2026-12-23.07';
import { tableHtml, normTable, rowGroups } from './table.js?v=2026-12-23.07';
import { figureHtml, numbered } from './figure.js?v=2026-12-23.07';
import { lmsOf } from './university.js?v=2026-12-23.07';
import { lookOf, COLORS } from './styles.js?v=2026-12-23.07';
import { peopleOf, meetsOf, roleOf, kindOf, manyWho } from './people.js?v=2026-12-23.07';
import { totalOf, unitText, inPoints, weightText, groupText } from './instructions.js?v=2026-12-23.07';

const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };

export function render(s, host) {
  host.innerHTML = ''; useDates(s);
  const pages = [], { style, color, layout } = lookOf(s.options), plainLook = style.id === 'standard';
  let cur = null;
  const newPage = () => {
    const sheet = h('section', 'sheet fr' + (layout ? ' ' + layout : '')), body = h('div', 'sbody'), foot = h('footer', 'sfoot');
    if (!plainLook) sheet.classList.add('st-' + style.id);
    if (!plainLook || color !== style.color) { sheet.classList.add('clrd'); sheet.style.setProperty('--pc', COLORS[color].c); sheet.style.setProperty('--soft', COLORS[color].soft); }
    if (s.options.paper === 'a4') sheet.classList.add('a4');
    sheet.append(body, foot); host.append(sheet);
    cur = { sheet, body }; pages.push(cur);
    return cur;
  };
  const fits = () => cur.body.scrollHeight <= cur.body.clientHeight + 1;
  // Put el on the page; when it doesn't fit, a new page (taking along headings it must stay with).
  const place = (el) => {
    cur.body.append(el);
    if (fits() || cur.body.children.length === 1) return el;
    const keep = [];
    for (let k = el.previousElementSibling; k && k.dataset.keep && keep.length < cur.body.children.length - 2; k = k.previousElementSibling) keep.unshift(k);
    el.remove(); for (const k of keep) k.remove();
    newPage();
    for (const k of keep) cur.body.append(k);
    cur.body.append(el);
    return el;
  };
  const sid = (x) => x.id;
  // A table: whole if it fits; if not, broken between rows (rows a merged cell joins stay
  // together), its header rows again at the top of each page, and its caption marked (continued).
  const placeTable = (b0, x, i) => {
    const b = normTable(b0);
    const part = (from, to, more) => {
      const e = h('div', 'tblw hot', tableHtml(more && b.caption?.trim() ? { ...b, caption: b.caption + ' *(continued)*' } : b, { cls: 'dt', rows: [from, to] }));
      e.dataset.sec = x.id; e.dataset.i = i; return e;
    };
    const body = rowGroups(b).filter((g) => g[0] >= b.head);
    if (!body.length) { place(part(b.head, b.cells.length - 1)); return; }
    let start = 0, n = 0;
    while (start < body.length) {
      let best = -1;
      for (let k = start; k < body.length; k++) {
        const e = part(body[start][0], body[k][1], n > 0); cur.body.append(e);
        const ok = fits(); e.remove();
        if (!ok) break; best = k;
      }
      if (best < 0) {
        if (cur.body.children.length) {   // (not a row fits here: a new page, with the headings it must stay with)
          const keep = []; for (let k = cur.body.lastElementChild; k && k.dataset.keep && keep.length < cur.body.children.length - 1; k = k.previousElementSibling) keep.unshift(k);
          for (const k of keep) k.remove(); newPage(); for (const k of keep) cur.body.append(k);
          continue;
        }
        best = start;   // (taller than a page: as it is)
      }
      cur.body.append(part(body[start][0], body[best][1], n > 0)); n++;
      start = best + 1;
      if (start < body.length) newPage();
    }
  };

  // The assignments table in one column: broken between rows when it would leave much of a page empty.
  const placeRows = (el) => {
    cur.body.append(el); if (fits()) return;
    const rows = [...el.querySelectorAll('table.at tr')], take = [];
    while (rows.length && !fits()) { const r = rows.pop(); r.remove(); take.unshift(r); }
    while (rows.length && rows.at(-1).classList.contains('g')) { const r = rows.pop(); r.remove(); take.unshift(r); }   // (a group's name stays with its rows)
    while (take.length < 3 && rows.length > 6) { const r = rows.pop(); r.remove(); take.unshift(r); }   // (nor one or two rows alone on the next page)
    if (rows.length < 4 && cur.body.children.length > 1) { el.remove(); const t = el.querySelector('table.at'); t.append(...rows, ...take); newPage(); placeRows(el); return; }
    if (!rows.length) { el.querySelector('table.at').append(...take); return; }   // (a row taller than a page: as it is)
    const more = h('div', 'hot', '<table class="at"></table>'); more.dataset.sec = el.dataset.sec; more.firstChild.append(...take);
    newPage(); placeRows(more);
  };

  // The classic layout: every section in order, whatever fits.
  if (layout === 'classic') {
    newPage(); const vis = s.sections.filter((x) => !x.hidden); let headed = false;
    const heading = (x, small = '') => { const e = h('h2', 'hot', esc(x.title) + small); e.dataset.sec = x.id; e.dataset.keep = '1'; place(e); };
    for (const x of vis) {
      if (x.kind === 'header') place(hot(x, header(s)));
      else if (x.kind === 'text') { heading(x); for (const t of String(x.text || '').split(/\n\s*\n/)) if (t.trim()) place(hot(x, `<p>${md(t)}</p>`)); }
      else if (x.kind === 'list') { heading(x); x.items.forEach((t, i) => { if (t) place(block({ t: 'li', label: `${i + 1}.`, text: t }, x)); }); }
      else if (x.kind === 'policies') { heading(x); x.items.forEach((p, i) => { if (p.title || p.text) place(hot(x, `<div class="pol">${policy(p, i)}</div>`)); }); }
      else if (x.kind === 'assignments') { const e = hot(x, assignments(s, x)); if (plainLook) place(e); else placeRows(e); }
      else if (x.kind === 'scale') place(hot(x, scale(x)));
      else if (x.kind === 'schedule') {
        const last = cur.body.lastElementChild, left = cur.body.clientHeight - (last ? last.offsetTop + last.offsetHeight - cur.body.offsetTop : 0); if (left < 260) newPage();
        schedule(s, x, { place, newPage: () => newPage(), get cur() { return cur; } });
      } else {
        if (x.kind === 'assignment') { if (!headed && s.options.assignHeading) { const e = h('h2', 'hot', esc(s.options.assignHeading)); e.dataset.sec = x.id; e.dataset.keep = '1'; place(e); } headed = true; const e = h('h3', 'dh2 clr hot', md(x.title)); e.dataset.sec = x.id; e.dataset.keep = '1'; place(e); }
        else heading(x);
        numbered(x).forEach((b, i) => { if (b.t === 'table') { placeTable(b, x, i); return; } const e = block(b, x); e.dataset.i = i; place(e); });
      }
    }
    return done(0);
  }

  // ---- page 1 ---------------------------------------------------------------------------
  newPage();
  const front = h('div', 'front');
  const order = s.sections.filter((x) => !x.hidden);
  const schedAt = order.findIndex((x) => x.kind === 'schedule');
  const before = schedAt >= 0 ? order.slice(0, schedAt) : order.filter((x) => !['scale', 'details', 'assignment'].includes(x.kind));
  const after = order.filter((x) => !before.includes(x));
  const cols = { assignments: null, policies: null };
  // (Sidebar: the title, contact and assignments down the side, everything else beside them)
  const side = style.id === 'sidebar' && before.some((x) => x.kind === 'header' || x.kind === 'assignments') ? h('aside') : null, main = side ? h('div') : front;
  if (side) { front.classList.add('two'); front.append(side, main); cur.sheet.classList.add('sd'); }
  for (const x of before) {
    if (side && (x.kind === 'assignments' || x.kind === 'policies')) (x.kind === 'policies' ? main : side).append(hot(x, x.kind === 'policies' ? policies(x) : assignments(s, x)));
    else if (x.kind === 'header') (side || front).append(hot(x, header(s)));
    else if (x.kind === 'text') main.append(hot(x, `<p><span class="rh">${esc(x.title)}.</span> ${md(x.text)}</p>`));
    else if (x.kind === 'list') main.append(hot(x, `<p><span class="rh">${esc(x.title)}.</span> ${x.items.map((t, i) => `(${i + 1}) ${md(t)}`).join(' ')}</p>`));
    else if (x.kind === 'assignments' || x.kind === 'policies') {
      if (!cols.assignments && !cols.policies) { const g = h('div', 'grid'); g.append(h('div', 'gl'), h('div', 'gr')); front.append(g); cols.grid = g; }
      const side = x.kind === 'assignments' ? cols.grid.firstChild : cols.grid.lastChild;
      side.append(hot(x, x.kind === 'assignments' ? assignments(s, x) : policies(x)));
      cols[x.kind] = x;
    }
  }
  if (cols.grid && (!cols.assignments || !cols.policies)) cols.grid.classList.add('one');
  cur.body.append(front);
  const over = Math.max(0, cur.body.scrollHeight - cur.body.clientHeight);
  if (over) cur.sheet.classList.add('over');

  // ---- the rest --------------------------------------------------------------------------
  let headed = false;   // (the heading above the assignments, once)
  for (const x of after) {
    if (x.kind === 'schedule') { newPage(); schedule(s, x, { place, newPage: () => newPage(), get cur() { return cur; } }); }
    else if (x.kind === 'scale') { if (!pages.at(-1).sheet.classList.contains('det')) { newPage(); cur.sheet.classList.add('det'); } place(hot(x, scale(x))); }
    else if (x.kind === 'details') {
      if (!cur.sheet.classList.contains('det')) { newPage(); cur.sheet.classList.add('det'); }
      const head = h('h2', 'hot', `${esc(x.title)}`); head.dataset.sec = sid(x); head.dataset.keep = '1'; place(head);
      numbered(x).forEach((b, i) => { if (b.t === 'table') { placeTable(b, x, i); return; } const e = block(b, x); e.dataset.i = i; place(e); });
    } else if (x.kind === 'assignment') {
      if (!cur.sheet.classList.contains('det')) { newPage(); cur.sheet.classList.add('det'); }
      if (!headed && s.options.assignHeading) { const hh = h('h2', 'hot', esc(s.options.assignHeading)); hh.dataset.sec = x.id; hh.dataset.keep = '1'; place(hh); }
      headed = true;
      const head = h('h3', 'dh2 clr hot', md(x.title)); head.dataset.sec = x.id; head.dataset.keep = '1'; place(head);
      numbered(x).forEach((b, i) => { if (b.t === 'table') { placeTable(b, x, i); return; } const e = block(b, x); e.dataset.i = i; place(e); });
    } else if (x.kind === 'text' || x.kind === 'list' || x.kind === 'policies' || x.kind === 'assignments') {
      const e = x.kind === 'text' ? hot(x, `<p><span class="rh">${esc(x.title)}.</span> ${md(x.text)}</p>`) : x.kind === 'list' ? hot(x, `<p><span class="rh">${esc(x.title)}.</span> ${x.items.map((t, i) => `(${i + 1}) ${md(t)}`).join(' ')}</p>`) : hot(x, x.kind === 'policies' ? policies(x) : assignments(s, x));
      place(e);
    }
  }

  return done(over);

  // footers
  function done(over) {
  const n = pages.length, d = s.dated;
  pages.forEach((p, i) => {
    p.sheet.querySelector('.sfoot').innerHTML = `<span>${esc([s.course.code, s.offering.term].filter(Boolean).join(' · '))}${d ? ` · syllabus of ${fullDate(s.dated)}` : ''} (subject to change)</span><span>${i + 1} of ${n}</span>`;
  });
  return { pages: n, over };
  }
}

// A section's part of the page, marked so a click can find the section.
function hot(x, html) { const e = h('div', 'hot', html); e.dataset.sec = x.id; return e; }

function header(s) {
  const o = s.offering, c = s.course, ins = o.instructor || {}, m = o.meetings || {};
  const site = o.website ? (lmsOf(o.website) ? `${lmsOf(o.website)}: ${esc(c.code)}` : esc(o.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))) : '';
  return `<div class="top"><h1>${esc(c.code)}${c.code ? ' | ' : ''}${esc(c.title)}</h1><span class="term">${esc([o.term, c.institution].filter(Boolean).join(' · '))}</span></div>
    ${manyWho(o) ? whoTable(o, site) : `<div class="strip">
      <div><span class="k">Instructor</span>${esc(ins.name)}${ins.email ? ` · ${mails(ins.email)}` : ''}${ins.office ? `<br>${esc(ins.office)}` : ''}</div>
      <div><span class="k">Meetings</span>${esc(m.time)}${m.room ? `<br>${esc(m.room)}` : ''}</div>
      ${site ? `<div><span class="k">Course website</span><a href="${esc(o.website)}">${site}</a></div>` : ''}
    </div>`}`;
}
const mails = (t) => emailsIn(t).map((a) => `<a href="mailto:${esc(a)}">${esc(a)}</a>`).join(', ') || esc(t);
// Several people or meetings: a line each, with what they share lined up.
function whoTable(o, site) {
  const M = meetsOf(o), P = peopleOf(o);
  return `<div class="strip who1"><table class="ppl">${P.map((p) => `<tr class="pp"><td><b>${esc(p.name)}</b>${p.name ? ', ' : ''}<i>${esc(p.name ? roleOf(p).toLowerCase() : roleOf(p))}</i></td><td>${mails(p.email || '')}</td><td>${esc(p.office)}</td></tr>`).join('')}${M.map((m, i) => `<tr class="mm${i || !P.length ? '' : ' gap'}"><td><b>${esc(M.length > 1 || m.kind ? kindOf(m) : 'Meetings')}</b></td><td>${esc(m.time)}</td><td>${esc(m.room)}</td></tr>`).join('')}${site ? `<tr class="gap"><td><b>Course website</b></td><td colspan="2"><a href="${esc(o.website)}">${site}</a></td></tr>` : ''}</table></div>`;
}

const dueCell = (it) => esc(dueLabel(it));
function assignments(s, x) {
  const w = (v) => esc(weightText(x, v)), pts = inPoints(x), tot = totalOf(x);
  return `<h2>${esc(x.title)}${x.note ? ` <small>${md(x.note)}</small>` : ''}</h2><table class="at${pts ? ' pts' : ''}">${x.groups.map((g, gi) =>
    (g.name ? `<tr class="g"><td colspan="2">${esc(g.name)}</td><td class="w">${esc(groupText(x, g))}</td></tr>` : '') +
    g.items.map((it, ii) => (!it.name && !it.due && it.weight === '' ? '' : `<tr data-a="${gi}.${ii}"><td class="${it.follow ? 'in2' : it.sub ? 'in' : ''}">${md(it.name)}${it.star ? '*' : ''}</td><td class="d">${dueCell(it)}</td><td class="w">${w(it.weight)}</td></tr>`)).join('')).join('')}
    ${pts ? (tot ? `<tr class="tt"><td colspan="2">Total</td><td class="w">${esc(unitText(x, tot))}</td></tr>` : '') : tot && tot !== 100 ? `<tr class="warn"><td colspan="3">Weights add up to ${tot}%</td></tr>` : ''}</table>`;
}

function policies(x) {
  return `<h2>${esc(x.title)}</h2><div class="pol">${x.items.map((p, i) => policy(p, i)).join('')}</div>`;
}
const policy = (p, i) => (!p.title && !p.text ? '' : `<p data-q="${i}">${p.title ? `<span class="rh">${esc(p.title.replace(/ policy$/i, ''))}.</span> ` : ''}${mdBlanks(p.text.replace(/^- /, '').replace(/\n- /g, ' • ').replace(/\n/g, ' '))}</p>`);

function scale(x) {
  const r = x.rows || [];
  return `<h2>${esc(x.title)}</h2>${x.text ? `<p class="c">${md(x.text)}</p>` : ''}<table class="scale"><tr>${r.map((c) => `<td><b>${esc(c[0])}</b></td>`).join('')}</tr><tr>${r.map((c) => `<td>${esc(c[1])}</td>`).join('')}</tr><tr>${r.map((c) => `<td><small>${esc(c[2])}</small></td>`).join('')}</tr></table>`;
}

function block(b, x) {
  let e;
  if (b.t === 'h2') e = h('h3', 'dh2', md(b.text));
  else if (b.t === 'h3c') e = h('div', 'dh3c', md(b.text));
  else if (b.t === 'h3') e = h('h4', 'dh3', md(b.text));
  else if (b.t === 'h4') e = h('div', 'dh4', md(b.text));
  else if (b.t === 'li') { e = h('div', 'li', `<span class="lab">${b.label ? esc(b.label) : '▪'}</span><span>${md(b.text)}</span>`); e.style.setProperty('--lv', Math.min(b.level || 0, 3)); }
  else if (b.t === 'tip') e = h('div', 'tip', md(b.text));
  else if (b.t === 'table') e = h('div', 'tblw', tableHtml(b, { cls: 'dt' }));
  else if (b.t === 'fig') e = h('div', '', figureHtml(b)).firstElementChild;
  else e = h('p', '', md(b.text));
  if (b.align && b.align !== 'left') (b.t === 'li' ? e.lastChild : e).style.textAlign = b.align;
  if (/^h/.test(b.t)) e.dataset.keep = '1';
  e.dataset.sec = x.id; e.classList.add('hot');
  return e;
}

// ---- the schedule table ----------------------------------------------------------------------
function schedule(s, x, flow) {
  const opt = s.options.schedule, cols = colsOf(s, x), ncol = cols.length, CLS = { num: 'wn', date: 'dt', topic: 'tp', due: 'dc' };
  const head = h('h2', 'hot', `${esc(x.title)}${x.lede ? ` <small>${esc(x.lede)}</small>` : ''}`);
  head.dataset.sec = x.id; head.dataset.keep = '1';
  flow.place(head);
  let tbody = null;
  const table = () => {
    const t = h('table', `sch hot${x.noDates ? ' nd' : ''}${x.wday ? ' wkday' : ''}`, `<thead><tr>${cols.map((c) => `<th${CLS[c.id] ? ` class="${CLS[c.id]}"` : ''}>${esc(c.name)}</th>`).join('')}</tr></thead>`);
    t.dataset.sec = x.id; tbody = h('tbody'); t.append(tbody); flow.cur.body.append(t); return t;
  };
  table();
  let termName = '';
  const row = (tr, isHead) => {
    tbody.append(tr);
    if (flow.cur.body.scrollHeight <= flow.cur.body.clientHeight + 1) return;
    // onto a new page, with the table's heading, the term carried over, and a term row that would be left alone
    const lone = tbody.lastElementChild.previousElementSibling;
    const carry = !isHead && lone?.classList.contains('tmr') ? lone : null;
    tr.remove(); if (carry) carry.remove();
    if (!tbody.children.length) tbody.parentElement.remove();
    flow.newPage(); table();
    if (carry) tbody.append(carry);
    else if (!isHead && termName) tbody.append(h('tr', 'tmr', `<td colspan="${ncol}">${esc(termName)} <span>(continued)</span></td>`));
    tbody.append(tr);
  };
  const nums = numsOf(s, x), under = duesUnder(s, x);
  x.terms.forEach((term, ti) => {
    termName = term.name;
    if (term.name) row(h('tr', 'tmr', `<td colspan="${ncol}">${esc(term.name)}</td>`), true);
    term.weeks.forEach((w, wi) => {
      // due dates from the assignments: under the last meeting on or before them
      const mine = under[ti][wi];
      const due = mine.map((d) => `${md(d.name.replace(/\s*\(.*\)$/, ''))}${dueWhen(d) ? `<br><span>${esc(dueWhen(d))}</span>` : ''}`).join('<br>');
      const tag = (tr) => { tr.dataset.w = ti + '.' + wi; return tr; };
      const DUE = `<td class="dc">${due}</td>`;
      if (w.kind === 'off') {
        const cell = { num: '<td></td>', date: `<td class="dt">${w.date ? (x.wday ? weekday(w.date) + ' ' : '') + monthDay(w.date) : ''}</td>`, due: DUE };
        row(tag(h('tr', 'offr', offCells(cols).map((c) => (c.span ? `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}>${c.topic ? esc(w.topic) : ''}</td>` : cell[c.id])).join('')))); return;
      }
      const { num: wn, same } = nums[ti][wi], lab = kindLabel(w);
      const topic = w.kind === 'talk' ? `<b>Talk:</b> ${esc(w.speaker)}${w.aff ? ` (${esc(w.aff)})` : ''}${w.talk ? `<br><i>${esc(w.talk)}</i>` : ''}`
        : w.kind === 'prep' ? `<b>Preparation for ${esc(w.speaker)}</b>` : lab ? `<b>${lab}${w.topic ? ':' : ''}</b> ${md(w.topic)}` : `<b>${md(w.topic)}</b>`;
      const rd = (w.readings || []).filter((r) => !r.hidden).map((r) => `<div class="r">${r.rec ? '<i>Rec.</i> ' : ''}${md(readingText(r, opt.print))}</div>`).join('') || (w.tba ? '<i>Reading TBA</i>' : '');
      const cell = {
        num: `<td class="wn">${same ? '' : esc(numText(x, wn))}</td>`,   // (once for the meetings of one week)
        date: `<td class="dt">${rowDate(x, w) || '<i>date?</i>'}</td>`, topic: `<td class="tp">${topic}${w.note ? `<br>${md(w.note)}` : ''}</td>`, reads: `<td>${rd}</td>`, due: DUE };
      row(tag(h('tr', w.kind === 'exam' ? 'exam' : '', cols.map((c) => cell[c.id] ?? `<td>${md(cellOf(w, c.id)).replace(/\n/g, '<br>')}</td>`).join(''))));
    });
  });
}
