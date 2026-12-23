// The Moodle panel: the syllabus's parts to copy, one by one, beside how they'll look (eclass.js).
//
// drawEclass(host, ctx); ctx = { S, toast, close, record(f) (a change that isn't an undo step), ready() (its images
// are here), missing (images still on their way), go(section id) }

import { esc, monthDay, todayIso } from './model.js?v=2026-12-23.05';
import { eclassOptions, partsOf, partWords, stateOf, changesIn, markNew, markCopied, markSet, goneParts, rowsIn, lmsName, isMoodle } from './eclass.js?v=2026-12-23.05';
import { putHtml, putCode } from './moodle.js?v=2026-12-23.05';

let cur = 'front', did = null, mark = true, whose = null;   // (the part shown, and the one just copied: kept while the panel is redrawn)
// Of several due dates and weights, only the ones that changed.
const several = (a, b) => { const x = a.filter((t) => !b.includes(t)), y = b.filter((t) => !a.includes(t)); return `change ${x.length ? `<s>${x.map(esc).join('; ')}</s> to ` : 'it, adding '}<b>${y.map(esc).join('; ') || 'nothing (taken out)'}</b>`; };
const cut = (t, n = 90) => (t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t);
const said = (c) => { const at = c.at ? `<b>${esc(cut(c.at, 50))}</b>: ` : '';
  return c.from ? `${at}moved from ${esc(cut(c.was, 40))} to ${esc(cut(c.now, 40))}` : c.was && c.now ? `${at}<s>${esc(cut(c.was))}</s> <span class="sr">changed to</span><span aria-hidden="true">→</span> ${esc(cut(c.now))}` : c.was ? `${at}taken out, ${esc(cut(c.was))}` : `${at}added, ${esc(cut(c.now))}`; };

export function drawEclass(host, ctx) {
  const { S } = ctx, o = eclassOptions(S), name = lmsName(S), moodle = isMoodle(S);
  if (whose !== S.offering) { whose = S.offering; did = null; }
  const P = partsOf(S), W = partWords(S, o.mode); if (!P.some((p) => p.id === cur)) cur = P[0]?.id;
  const st = new Map(P.map((p) => [p.id, stateOf(o, p)])), gone = goneParts(S), n = (...k) => P.filter((p) => k.includes(st.get(p.id))).length, chg = n('chg', 'set') + gone.length, fresh = n('new');
  const on = (iso) => (iso === todayIso() ? 'today' : monthDay(iso)), word = (partWords(S, 'weeks')?.w) || 'Week';
  const MODES = [['pages', 'A page each', 'Syllabus, schedule, and each assignment in its own activity'], ['weeks', `${word} by ${word.toLowerCase()}`, `Each ${word.toLowerCase()}’s readings and due work in that ${word.toLowerCase()}’s section of the course`], ['one', 'All on one page', 'Everything in a single page: quickest, and long']];
  const into = (p) => (p.as === 'Section' ? `Into that ${W.l}’s section` : `Into ${p.as === 'Page' ? 'a Page' : 'an Assignment'}`);
  const byHand = (p) => { const c = o.copied[p.id], l = []; if (c && c.name !== p.name) l.push(`rename <s>${esc(c.name)}</s> to <b>${esc(p.name)}</b>`); if (c && (c.set || '') !== (p.set || '')) l.push(p.set && c.set && /; /.test(p.set + c.set) ? several(c.set.split('; '), p.set.split('; ')) : p.set ? `change ${c.set ? `<s>${esc(c.set)}</s> to ` : 'it to '}<b>${esc(p.set)}</b>` : `take out <s>${esc(c.set)}</s>`); return l; };
  const how = (p, again) => (!moodle ? [`Open ${again ? 'the' : 'or make the'} ${p.as === 'Assignment' ? 'assignment' : 'page'} for “${esc(p.name)}” in ${name}, and edit it.`, again ? 'Select everything in it, and paste over it.' : 'Paste, and save.']
    : { Page: again ? [`Open the page in ${name} and choose <b>Settings</b>.`, 'In <b>Page content</b>, select everything and paste over it.', 'Save.'] : [`Turn on <b>Edit mode</b>, then add a <b>Page</b>${p.top ? ' at the top of the course' : ''} named “${esc(p.name)}”.`, 'Paste into <b>Page content</b>, and save.'],
      Assignment: again ? [`Open the assignment in ${name} and choose <b>Settings</b>.`, 'In <b>Description</b>, select everything and paste over it.', 'Save.'] : [`Turn on <b>Edit mode</b>, then add an <b>Assignment</b> named “${esc(p.name)}”.`, `Paste into <b>Description</b>${p.set ? `, and set: ${esc(p.set)}` : ''}.`, 'Save.'],
      Section: again ? [`On that ${W?.l}’s ⋮ menu, choose <b>Edit settings</b>.`, 'In the <b>Description</b>, select everything and paste over it, and save.'] : [`On that ${W?.l}’s ⋮ menu, choose <b>Edit settings</b>, and name it “${esc(p.name)}”.`, 'Paste into the <b>Description</b>, and save.'] }[p.as]);
  const row = (p) => {
    const s = st.get(p.id), c = o.copied[p.id], open = p.id === cur, just = did?.id === p.id, ch = open && s === 'chg' ? changesIn(c.rows, p.html) : [], hand = s === 'new' ? [] : byHand(p);
    const line = just ? 'Copied just now' : s === 'chg' ? `Changed since you copied it, ${on(c.on)}` : s === 'set' ? (c.name !== p.name ? 'Same text, but it has a new name' : 'Same text, but its due date or weight changed') : s === 'ok' ? `Copied ${on(c.on)}` : into(p);
    const more = [ch.length ? `<ul>${ch.slice(0, 6).map((x) => `<li>${said(x)}</li>`).join('')}${ch.length > 6 ? `<li>and ${ch.length - 6} more</li>` : ''}</ul>` : s === 'chg' && open ? '<p class="note">Its formatting, a link or a picture is different.</p>' : '',
      just ? `<div class="ecdo"><b>Copied. In ${name}:</b><ol>${[...how(p, did.again), ...(did.hand || [])].map((t) => `<li>${t}</li>`).join('')}</ol>${o.as === 'code' ? '<p>Paste it in the editor’s source code view, <b>&lt;&gt;</b>.</p>' : ''}${/<img/.test(p.html) ? `<p>Pictures not coming through? <b>Share › Copy for ${moodle ? 'Moodle' : name}</b> saves an assignment’s pictures too, to put in one by one.</p>` : ''}<button type="button" class="lnk" data-ec="undo">I didn’t paste it</button></div>` : '',
      !just && hand.length ? `<p class="note">In ${name}, ${hand.join(', and ')}${s === 'set' ? '. Then press Done' : ''}.</p>` : !just && p.set ? `<p class="note">Set in ${name} yourself: ${esc(p.set)}.</p>` : '',
      p.sec ? `<button type="button" class="lnk" data-ec="go" data-id="${esc(p.sec)}">Edit it</button>` : ''].join('');
    return `<li class="ecpt${open ? ' on' : ''}"><button type="button" class="ecnm" data-ec="show" data-id="${esc(p.id)}" aria-pressed="${open}"><b>${esc(p.name)}</b><small class="${s === 'chg' || s === 'set' ? 'warn' : s === 'ok' ? 'ok' : ''}">${line}</small></button>
      ${s === 'set' ? `<button type="button" class="b sm pri" data-ec="set" data-id="${esc(p.id)}" aria-label="Done: ${esc(p.name)}">Done</button>` : `<button type="button" class="b sm${s === 'ok' ? '' : ' pri'}" data-ec="copy" data-id="${esc(p.id)}" aria-label="${s === 'chg' ? 'Copy again' : 'Copy'}: ${esc(p.name)}">${s === 'chg' ? 'Copy again' : 'Copy'}</button>`}
      ${open && more ? `<div class="ecmore">${more}</div>` : ''}</li>`;
  };
  const p = P.find((y) => y.id === cur), marked = p && st.get(cur) === 'chg', body = (y) => (marked && mark && y.id === cur ? markNew(y.html, o.copied[cur].rows) : y.html), course = [S.course.code, S.course.title].filter(Boolean).join(' · ') || 'Your course';
  const seg = (k, t) => `<button type="button" data-ec="as" data-id="${k}" aria-pressed="${o.as === k}">${t}</button>`;
  const keep = [host.querySelector('.wopts')?.scrollTop, host.querySelector('.ecr')?.scrollTop], was = host.contains(document.activeElement) ? document.activeElement.dataset : null, sel = was?.ec && `[data-ec="${was.ec}"]${was.id ? `[data-id="${CSS.escape(was.id)}"]` : ''}`;
  host.innerHTML = `<div class="wopts ecl">
    <div class="whead"><h2>${name}</h2><button type="button" class="b sm" data-ec="close">Back to the syllabus</button></div>
    <p class="wlead">Copy each part and paste it into your course. Syllabus remembers what you copied, and tells you when it has changed since.</p>
    <p class="eclab" id="ecDiv">How it’s divided</p>
    <div class="ecmodes" role="group" aria-labelledby="ecDiv">${MODES.map(([k, t, d]) => `<button type="button" data-ec="mode" data-id="${k}" aria-pressed="${o.mode === k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
    ${P.length ? `<div class="ecsum"><h3>${P.length === 1 ? 'To copy' : `${P.length} parts`}</h3>${chg ? `<span class="warn">${chg} changed</span>` : ''}${fresh ? `<span class="note">${fresh} not copied yet</span>` : ''}${!chg && !fresh ? '<span class="ok">All up to date</span>' : ''}</div>
    <ul class="ecl0">${P.map(row).join('')}</ul>` : '<p class="note">There’s nothing to copy yet: the syllabus is empty.</p>'}
    ${gone.length ? `<div class="ecsum"><h3>No longer in the syllabus</h3></div><p class="note">Taken out or hidden since you copied ${gone.length === 1 ? 'it' : 'them'}. Take ${gone.length === 1 ? 'it' : 'them'} out of ${name} too, then press Done.</p><ul class="ecl0">${gone.map((g) => `<li class="ecpt"><span class="ecnm"><b>${esc(g.name)}</b></span><button type="button" class="b sm" data-ec="forget" data-id="${esc(g.id)}" aria-label="Done: ${esc(g.name)}">Done</button></li>`).join('')}</ul>` : ''}
    <div class="ecas"><span class="note" id="ecAs">Copy as</span><span class="seg" role="group" aria-labelledby="ecAs">${seg('text', 'Formatted text')}${seg('code', 'HTML code')}</span></div>
  </div>
  <div class="ecr" tabindex="0" role="region" aria-label="How it looks in ${name}">${p ? `<div class="ectop"><span>About how it looks in ${name}. ${p.week ? 'The headings are' : 'The title is'} ${name}’s own, so ${p.week ? 'they aren’t' : 'it isn’t'} copied.</span>${marked ? `<label><input type="checkbox" data-ec="mark" ${mark ? 'checked' : ''}> Mark what’s new</label>` : ''}</div>
    <div class="ecpage"><div class="eccr">${esc(course)}${p.week ? '' : ' › ' + esc(p.name)}</div><div class="ecin">${p.week ? P.filter((y) => y.week).map((y) => `<section class="ecs${y.id === cur ? ' cur' : ''}"><h2>${esc(y.name)}</h2><div class="ecb">${body(y)}</div></section>`).join('') : `<h2>${esc(p.name)}</h2><p class="ecby">${p.as}</p><div class="ecb">${body(p)}</div>`}</div></div>` : ''}</div>`;
  if (keep[0]) host.querySelector('.wopts').scrollTop = keep[0]; if (keep[1]) host.querySelector('.ecr').scrollTop = keep[1];
  const focus = (q) => (q && host.querySelector(q) || host.querySelector(`[data-ec="show"][data-id="${CSS.escape(cur || '')}"]`) || host.querySelector('[data-ec="close"]'))?.focus({ preventScroll: true });
  if (was) focus(sel);
  const redraw = () => drawEclass(host, ctx), again = (q) => { redraw(); if (q) focus(q); };
  const reveal = () => { const r = host.querySelector('.ecr'), e = r.querySelector('.ecs.cur') || r.querySelector('.ecnew'); r.scrollTop = e ? r.scrollTop + e.getBoundingClientRect().top - r.getBoundingClientRect().top - 90 : 0; };
  const part = (id) => P.find((y) => y.id === id), at = (id) => `[data-id="${CSS.escape(id)}"]`;
  const DO = {
    close: () => ctx.close(),
    go: (id) => ctx.go(id),
    mode: (id) => { did = null; ctx.record(() => { o.mode = id; }); again(); reveal(); },
    as: (id) => { ctx.record(() => { o.as = id; }); again(); },
    show: (id) => { cur = id; if (did?.id !== id) did = null; again(); reveal(); },
    set: (id) => { cur = id; ctx.record(() => markSet(o, part(id))); again(`[data-ec="copy"]${at(id)}`); ctx.toast('Marked as done.'); },
    forget: (id) => { ctx.record(() => { delete o.copied[id]; }); again(); },
    undo: () => { const d = did; did = null; ctx.record(() => { if (d.was) o.copied[d.id] = d.was; else delete o.copied[d.id]; }); again(`[data-ec="copy"]${at(d.id)}`); },
    async copy(id) {
      if (ctx.missing()) { try { await ctx.ready(); } catch (e) { ctx.toast(e.message, 9000); return; } ctx.toast('The pictures have arrived. Press Copy again.'); redraw(); return; }
      const q = part(id), before = o.copied[id], hand = before ? byHand(q).map((t) => t[0].toUpperCase() + t.slice(1) + '.') : [];
      const ok = await (o.as === 'code' ? putCode(q.html + '\n') : putHtml(q.html, rowsIn(q.html).map((l) => l[0]).join('\n')));
      if (!ok) { ctx.toast('Couldn’t copy here. Try the other choice under “Copy as”, or another browser.', 9000); return; }
      cur = id; did = { id, again: !!before, was: before, hand };
      ctx.record(() => markCopied(o, q));
      if (host.isConnected && !host.hidden && host.querySelector('.ecl')) { again(`[data-ec="copy"]${at(id)}`); if (!before) reveal(); }
      ctx.toast(`Copied “${q.name}”.`);
    },
  };
  host.onclick = (e) => { const b = e.target.closest('button[data-ec]'); if (b) DO[b.dataset.ec](b.dataset.id); else if (e.target.closest('.ecb a')) e.preventDefault(); };
  host.onchange = (e) => { if (e.target.dataset.ec === 'mark') { mark = e.target.checked; again(); } };
}
