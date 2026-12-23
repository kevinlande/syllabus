// Course policies: the form (a line a policy, one open at a time), and the policy library beside it.
// What's in the library, and what a syllabus has of it: policylib.js.
//   policyForm(s, x), wirePolicies(…)    for the editor (editor.js)
//   drawLibrary(host, ctx)               the panel; ctx: { s, x, at (which section, of which syllabus), changed, close, goTo,
//                                        setUni(name), goUni() (to where the syllabus's university is typed), saveFile(name, text) }
//   policyDrops(ed)                      a policy dragged from the library into the form
// env (set by main.js) is what both need from the app: the person's library and how to change it,
// and how much room page 1 has.

import { esc, mdBlanks, todayIso } from './model.js?v=2026-12-23.07';
import { GRIP, MORE, X, field, popup } from './editor.js?v=2026-12-23.07';
import { rid } from './course.js?v=2026-12-23.07';
import { htmlToBlocks } from './rich.js?v=2026-12-23.07';
import { YORK, START, isLine, libOf, yorkOf, offerYork, lineItem, lineText, textOf, itemOf, blanksIn, coveredBy, missingYork, outOfDate, fixLink, asLibrary, sayDate, checkedOn, checkIsOld, yourEntries, isSaved, saveTo, policiesIn, ASK, uniFor, ownFor, isStale, pageOk, cleanPage, setLine, policyFile, readPolicyFile, keepMine, sameUni } from './policylib.js?v=2026-12-23.07';
import { uniOf } from './university.js?v=2026-12-23.07';

// lib: the library, or null until it's read; found: your policies in your syllabi; state: 'loading',
// 'ready' or what went wrong; room: lines left on page 1 (null: not known); save(fn): change the library
// (resolves true when it's kept); from: where a policy saved now comes from.
let env = { lib: null, found: [], state: 'loading', room: null, isOpen: false, open: () => {}, load: () => {}, save: async () => false, from: '' };
export const setPolicyEnv = (o) => { env = { ...env, ...o }; };
let openIt = null;   // the policy that's open in the form
export const openPolicy = (it) => { openIt = it; };

const flat = (t) => String(t || '').replace(/^- /, '').replace(/\n- /g, ' • ').replace(/\n/g, ' ');
const lineCount = (n) => `About ${n} line${n === 1 ? '' : 's'}`;
// About how many lines a policy takes where policies are printed on page 1.
let meas = null;
export function linesOf(title, text) {
  if (!meas) { meas = document.createElement('div'); meas.className = 'sheet fr polmeas'; meas.setAttribute('aria-hidden', 'true'); meas.innerHTML = '<div class="pol"></div>'; document.body.append(meas); }
  meas.style.width = (document.querySelector('#pages .front .grid > .gr')?.offsetWidth || 335) + 'px';
  meas.firstChild.innerHTML = `<p><span class="rh">${esc(title)}.</span> ${mdBlanks(flat(text))}</p>`;
  const p = meas.firstChild.firstChild, h = parseFloat(getComputedStyle(p).lineHeight) || 14.7;
  return Math.max(1, Math.round(p.offsetHeight / h));
}
// York's own wording, about: a line holds some ten words.
const linesFor = (e, title, say, full) => { const t = textOf(e, say, full, env.lib); return full && !t ? Math.round(e.words / 9.5) : linesOf(title, t); };

const link = (e, label = e.own ? 'Open the page' : 'York’s page') => `<a href="${esc(e.url || e.page)}" target="_blank" rel="noopener">${label}</a>`;
// Which kind, and how long: the same in the library and in an open policy (at: which of the two).
function howHTML(e, say, full, at) {
  return `${e.kinds.length > 1 ? `<div class="how"><label>${e.mine ? 'Wording' : 'Say'} <select data-psay="${at}">${e.kinds.map((k) => `<option value="${esc(k.k)}" ${k.k === say ? 'selected' : ''}>${esc(k.label)}</option>`).join('')}</select></label></div>` : ''}
    ${e.url ? `<div class="how"><div class="seg" role="group" aria-label="Which wording">${[['', 'In short'], ['1', 'York’s wording']].map(([v, t]) => `<button type="button" data-act="pfull" data-pfull="${at}" data-v="${v}" aria-pressed="${!!v === !!full}">${t}</button>`).join('')}</div></div>` : ''}`;
}

// ---- the form -----------------------------------------------------------------------------------
export function policyForm(s, x) {
  if (openIt && !x.items.includes(openIt)) openIt = null;
  return `<div class="pl rows">${x.items.map((it, i) => rowHTML(s, x, it, i)).join('')}</div>
    ${x.items.length ? '' : `<p class="note pnone">No policies yet. Add some from the library (${offerYork(s, env.lib) ? 'York’s, ' : 'your university’s, '}your own, or common ones to change), or write one.</p>`}
    <div class="padds"><button class="b sm" data-act="add" data-l="items" data-what="policy">+ Write one</button>${env.isOpen ? '' : '<button class="b sm" data-act="plib">+ From the library</button>'}</div>
    <p class="hint">Click a policy to edit it. Drag to change the order.</p>`;
}
function rowHTML(s, x, it, i) {
  const on = it === openIt, e = libOf(it.lib), old = outOfDate(it), name = it.title || (it.text ? 'Untitled' : 'New policy'), line = isLine(it), n = x.items.length;
  return `<div class="erow pr${on ? ' open' : ''}" data-l="items" data-i="${i}"><div class="prl"><button class="grip" data-grip draggable="true" aria-label="Move ${esc(name)}, ${i + 1} of ${n} (drag, or ↑ ↓)" title="Drag to move (or focus and press ↑ ↓)">${GRIP}</button>
    <button type="button" class="prt" data-act="popen" aria-expanded="${on}"><b>${esc(name)}</b>${on ? '' : `<span>${mdBlanks(flat(it.text)).replace(/<\/?a\b[^>]*>/g, '')}</span>`}</button>
    ${line || e?.url || e?.own ? `<span class="pchip">${(line ? it.ids?.some(yorkOf) : e.url) ? 'York' : 'University'}</span>` : ''}<button type="button" class="ic" data-act="pmore" aria-haspopup="menu" aria-label="More for ${esc(name)}: move, duplicate, delete" title="Move, duplicate, delete">${MORE}</button></div>
    ${old ? `<div class="palert"><p>${old.oldSay}</p><button type="button" class="b sm pri" data-act="pfix">Update the link</button> <button type="button" class="b sm" data-act="puse">Use the library’s version</button> ${link(old)}</div>` : ''}
    ${on ? (line ? lineBody(s, x, it) : bodyHTML(it, i, e)) : ''}</div>`;
}
function lineBody(s, x, it) {
  const york = it.ids.some(yorkOf) || offerYork(s, env.lib), l = [...(york ? YORK : []), ...ownFor(uniFor(s, env.lib))];
  return `<div class="pbody"><p class="note">One line of links to ${york ? 'York’s own' : 'the university’s'} pages, to save room.</p><div class="pticks">${l.map((e) => {
    const c = coveredBy({ ...s, sections: s.sections.map((y) => (y === x ? { ...x, items: x.items.filter((z) => z !== it) } : y)) }, e);
    return `<label><input type="checkbox" data-act="ptick" data-id="${esc(e.id)}" ${it.ids.includes(e.id) ? 'checked' : ''}> <span>${esc(e.t)}${c ? ` <small>${c.it ? `also in “${esc(c.it.title)}”` : 'also elsewhere'}</small>` : ''}</span></label>`;
  }).join('')}</div><div class="pfoot"><button type="button" class="b sm" data-act="pdone">Done</button><span class="note" data-lines>${lineCount(linesOf(it.title, it.text))}</span></div></div>`;
}
function bodyHTML(it, i, e) {
  const york = e?.url ? e : null, own = e?.own ? e : null, mine = !asLibrary(it, env.lib);
  return `<div class="pbody">${field('Title', `items.${i}.title`, it.title, { ph: 'Late work' })}${york ? howHTML(york, it.say || york.kinds[0].k, it.full, 'form') : ''}
    ${field('Text', `items.${i}.text`, it.text, { area: true, rows: 5, wide: true, hint: '**bold**, *italic*, [link text](https://…). A line starting “- ” is a list item.' })}
    <p class="note" data-blanks ${blanksIn(it.text).length ? '' : 'hidden'}><b>[[ ]]</b> marks something to fill in: write over it, brackets and all.</p>
    ${york ? `<p class="note">${mine ? 'Your wording of York’s policy.' : it.full ? 'York’s wording, as you pasted it in.' : 'In short, in Syllabus’s words, with a link to York’s.'} ${link(york)}${mine ? ' <button type="button" class="lnk" data-act="preset">Back to the library’s wording</button>' : ''}</p>` : ''}
    ${own ? `<p class="note">${mine ? 'Not the wording in your library.' : 'As in your library.'} ${link(own)}${mine ? ' <button type="button" class="lnk" data-act="preset">Use the library’s wording</button>' : ''}</p>` : ''}
    <div class="pfoot"><button type="button" class="b sm" data-act="pdone">Done</button><button type="button" class="b sm" data-act="pkeep" ${canKeep(it) ? '' : 'hidden'}>Save to my policies</button><span class="sp"></span><span class="note" data-lines>${lineCount(linesOf(it.title, it.text))}</span></div></div>`;
}
const canKeep = (it) => !!it.text?.trim() && !isLine(it) && env.state === 'ready' && !asLibrary(it, env.lib) && !isSaved(env.lib, it);
async function keep(it) {
  const p = { id: rid('p'), title: it.title, text: it.text, from: env.from }, title = p.title || 'Untitled';
  await env.save((l) => saveTo(l, p), `“${title}” is in your library, for any syllabus. Changes you make here stay here.`);
}
const at = (i, rest = '') => `[data-l="items"][data-i="${i}"]${rest}`;
// After something was put in at a place: its first blank, or its line.
const shown = (it, i) => (blanksIn(it.text).length ? { focus: `[data-p="items.${i}.text"]` } : { focus: at(i, ' .prt') });
export function selectBlank(root = document) {
  const t = root.querySelector('.pr.open textarea'), m = t && /\[\[.+?\]\]/.exec(t.value); if (!m) return;
  t.focus({ preventScroll: true }); t.setSelectionRange(m.index, m.index + m[0].length);
}

// (the editor's own handlers do the rest: typing, dragging, ↑ ↓ on a handle)
export function wirePolicies(host, s, x, onChange, put, gone) {
  const itemAt = (el) => { const r = el.closest('.pr'); return r ? { r, i: +r.dataset.i, it: x.items[+r.dataset.i] } : {}; };
  const close = () => { const i = x.items.indexOf(openIt); openIt = null; onChange({ look: true, focus: at(i, ' .prt') }); };
  const paint = () => {
    const r = host.querySelector('.pr.open'), it = openIt; if (!r || !it) return;
    const n = r.querySelector('[data-lines]'), b = r.querySelector('[data-blanks]'), k = r.querySelector('[data-act="pkeep"]');
    r.querySelector('.prt b').textContent = it.title || 'Untitled';
    if (n) n.textContent = lineCount(linesOf(it.title, it.text));
    if (b) b.hidden = !blanksIn(it.text).length;
    if (k) k.hidden = !canKeep(it);
  };
  const setFull = (it, i, full) => {
    const e = yorkOf(it.lib);
    if (full && !env.lib?.york?.[e.id]) return env.open(e.id, true);   // (to be pasted in, in the library)
    if (full) it.full = true; else delete it.full;
    it.text = textOf(e, it.say, full, env.lib);
    onChange({ focus: at(i, ` [data-act="pfull"][data-v="${full ? 1 : ''}"]`) });
  };
  return {
    input: () => false, paint,
    key(e) { if (e.key === 'Escape' && openIt && e.target.closest('.pr.open')) { e.preventDefault(); close(); return true; } return false; },
    change(el) {
      if (el.dataset.psay !== 'form') return false;
      const { it, i } = itemAt(el); it.say = el.value; delete it.full; it.text = textOf(yorkOf(it.lib), it.say, false, env.lib);
      onChange({ focus: at(i, ' [data-psay]') }); return true;
    },
    click(act, b) {
      if (act === 'plib') { env.open(); return true; }
      if (act === 'add') { const it = { title: '', text: '' }; openIt = it; put('items', x.items.length, 'policy', it, true); return true; }
      const { it, i } = itemAt(b); if (!it) return false;
      if (act === 'popen') { openIt = openIt === it ? null : it; onChange({ look: true, focus: at(i, ' .prt') }); }
      else if (act === 'pdone') close();
      else if (act === 'pfull') setFull(it, i, !!b.dataset.v);
      else if (act === 'preset') { it.text = textOf(libOf(it.lib), it.say, it.full, env.lib); onChange({ focus: `[data-p="items.${i}.text"]`, toast: 'Back to the library’s wording.', undo: at(i, ' .prt') }); }
      else if (act === 'pkeep') keep(it);
      else if (act === 'pfix') { fixLink(it, outOfDate(it)); onChange({ focus: at(i, ' .prt'), toast: 'The link now goes to York’s Academic Conduct Policy. Your words are as they were.', undo: at(i, ' .prt') }); }
      else if (act === 'puse') { const e = outOfDate(it), nw = itemOf(e, '', false, env.lib); x.items.splice(i, 1, nw); openIt = null; onChange({ focus: at(i, ' .prt'), toast: `“${it.title}” replaced by the library’s version.`, undo: at(i, ' .prt') }); }
      else if (act === 'ptick') {
        setLine(it, b.checked ? [...it.ids, b.dataset.id] : it.ids.filter((id) => id !== b.dataset.id)); onChange({ focus: at(i, ` [data-id="${b.dataset.id}"]`) });
      }
      else if (act === 'pmore') {
        const name = it.title || 'Policy', step = (by) => () => { x.items.splice(i + by, 0, ...x.items.splice(i, 1)); onChange({ focus: at(i + by, ' [data-act="pmore"]') }); };
        popup(b, [...(i ? [{ label: 'Move up', run: step(-1) }] : []), ...(i < x.items.length - 1 ? [{ label: 'Move down', run: step(1) }] : []),
          ...(isLine(it) ? [] : [{ label: 'Duplicate', run: () => put('items', i + 1, 'policy', JSON.parse(JSON.stringify(it))) }]),
          ...(canKeep(it) ? [{ label: 'Save to my policies', run: () => { keep(it); b.focus(); } }] : []),
          { label: 'Delete', danger: true, run: () => { x.items.splice(i, 1); if (openIt === it) openIt = null; gone('items', i, `“${name}”`); } }]);
      }
      else return false;
      return true;
    },
  };
}

// ---- the library ----------------------------------------------------------------------------------
let query = '', look = '', pasting = '', mineFirst = false, forX = null, ctx = null, dragId = null;
const pick = new Map();   // the kind and length chosen for an entry: id -> { say, full }
const choice = (e) => { const c = pick.get(e.id) || {}; return { say: e.kinds.some((k) => k.k === c.say) ? c.say : e.kinds[0].k, full: !!c.full }; };
let entries = [];
const entry = (id) => entries.find((e) => e.id === id);
// Filling in: what's typed so far, by entry ('ask:integ', 'ask:new', or the id of one being changed), so
// that a redraw keeps it. taking: a colleague's file being looked at.
const drafts = new Map(), HERE = 'the page’s address'; let editing = '', taking = null, oops = '';
const askOf = (id) => (id.startsWith('ask:') ? ASK.find((a) => 'ask:' + a.id === id) || (id === 'ask:new' ? { id: '', t: '', text: '[[What it says, in short.]] ([Policy]({L}))' } : null) : null);
function draftOf(id) {
  if (drafts.has(id)) return drafts.get(id);
  const a = askOf(id), e = entry(id), d = a ? { t: a.t, url: '', link: HERE, text: a.text.replace('{L}', HERE) } : { t: e.t, url: e.page || e.url, link: e.page || e.url, text: textOf(e, choice(e).say, false, env.lib) };
  drafts.set(id, d); return d;
}
// The page's address goes into the words as it's typed.
function linkIn(d, url) { const u = cleanPage(url); d.url = url; if (pageOk(u) && u !== d.link) { d.text = d.text.split(`](${d.link})`).join(`](${u})`); d.link = u; } }
export function showEntry(id, full) { look = id; query = ''; editing = ''; if (full != null) pick.set(id, { ...pick.get(id), full }); }

export function drawLibrary(host, c) {
  ctx = c; const { s, x } = c, { lib, state } = env, uni = uniFor(s, lib), york = offerYork(s, lib), own = ownFor(uni);
  const mine = yourEntries(lib, env.found), has = (k) => own.some((e) => e.topic === k);
  const start = START.filter((e) => !(york && e.york === false) && !(uni && /^s-(access|integ)$/.test(e.id)) && !(e.york === false && has(e.id.slice(2))));
  entries = [...(york ? YORK : []), ...own, ...mine, ...start];
  if (forX !== c.at) { forX = c.at; drafts.clear(); editing = ''; taking = null; mineFirst = !x.items.some((it) => it.text?.trim()); }
  const q = query.trim().toLowerCase(), hit = (e) => !q || `${e.t} ${e.sub} ${e.kinds.map((k) => `${k.label} ${k.title || ''} ${k.text}`).join(' ')}`.toLowerCase().includes(q);
  const ae = document.activeElement, had = host.contains(ae) ? ae.id || ae.dataset.f : '', caret = ae?.selectionStart, top = host.querySelector('.lb')?.scrollTop || 0;
  const half = host.querySelector('#plPaste')?.value;   // (what's being pasted in)
  const group = (t, note, l, after = '') => (l.length ? `<h3>${t}</h3>${note ? `<p class="note">${note}</p>` : ''}${l.map(entryHTML).join('')}${after}` : '');
  const miss = york ? missingYork(s) : [], n = miss.length;
  const rest = n && !q ? `<div class="prest"><p>${n === 1 ? `<b>${miss[0].t}</b> isn’t mentioned` : `<b>${n} of these aren’t mentioned</b>`}. One line of links covers ${n === 1 ? 'it' : 'them'}, in about ${count(linesOf('York policies', lineText(miss.map((e) => e.id))))}.</p><button type="button" class="b sm pri" data-pa="line" data-f="line">Add one line of links</button></div>` : '';
  const stale = york && checkIsOld(lib) ? `<div class="prest"><p>It’s more than a year since these were checked against York’s pages (${sayDate(checkedOn(lib))}). Open the page of each one you use, and see that it still says this.</p><button type="button" class="b sm" data-pa="checked" data-f="checked">I’ve checked them</button></div>` : '';
  const yours = group('Yours', 'From your own syllabi, and any you save.', mine.filter(hit)) || (q || !york && !mine.length ? '' : `<h3>Yours</h3><p class="note">${state === 'loading' ? 'Looking through your syllabi…' : state === 'ready' ? 'None yet. Policies you write in any syllabus are listed here.' : ''}</p>`);
  const theirs = york ? group('York: for every course', `Advised by Senate or in the LA&amp;PS template. Checked ${sayDate(checkedOn(lib))}.`, YORK.filter((e) => e.every && hit(e)), rest) : '';
  const ready = state === 'ready' || (state === 'loading' && !!lib), todo = york || !uni ? [] : ASK.filter((a) => !has(a.id)), stale1 = own.filter((e) => isStale(e)), rest1 = york ? [] : own.filter((e) => !coveredBy(s, e, x));
  const top0 = q ? '' : uni ? `<div class="ufu"><b>${esc(uni)}</b><button type="button" class="lnk" data-pa="uni" data-f="uni">Change</button></div>` : `<form class="ufs" id="plUniF"><label>Your university<input id="plUni" list="uniList" placeholder="Type its name" autocomplete="off"></label><button class="b sm pri" data-f="unigo">Use it</button></form><p class="note">It’s printed at the top of the syllabus. You fill in its policies once, from its website, and use them in every course.</p>`;
  const filled = !uni || !ready ? '' : `${stale1.length && !q ? `<div class="prest"><p><b>${stale1.length === 1 ? `“${esc(stale1[0].t)}” was` : `${stale1.length} of these were`} last checked over a year ago.</b> Open ${stale1.length === 1 ? 'its page and see that it’s' : 'each page and see that they’re'} still right.</p></div>` : ''}${group(york ? 'Filled in by you' : 'Filled in', '', own.filter(hit))}
    ${rest1.length > 1 && !q ? `<div class="prest"><p>Short of room? One line of links covers the ${rest1.length} you haven’t added.</p><button type="button" class="b sm pri" data-pa="line" data-f="line">Add one line of links</button></div>` : ''}
    ${todo.length && !q ? `<h3>${own.length ? 'Still to fill in' : 'To fill in'}</h3>${own.length ? '' : `<p class="note">Syllabus doesn’t have ${esc(uni)}’s policies. Find each page yourself, and keep its link and what to say about it here. Skip any you don’t need.</p>`}${todo.map((a) => askHTML(a, uni)).join('')}` : ''}
    ${q ? '' : look === 'ask:new' ? askHTML({ id: 'new', t: 'Another policy', sub: 'Any other page of the university’s' }, uni) : '<p class="ufp"><button type="button" class="lnk" data-pa="other" data-f="other">+ Another policy</button></p>'}`;
  const share = !uni || !ready || q || (york && !own.length) ? '' : `<h3>Colleagues</h3>${taking ? takeHTML(uni) : `<p class="note">Give what you’ve filled in to someone else at ${esc(uni)}, or use theirs.</p><div class="ufb"><button type="button" class="b sm" data-pa="give" data-f="give" ${own.length ? '' : 'disabled'}>Save as a file</button><button type="button" class="b sm" data-pa="take" data-f="take">Open a colleague’s file…</button><input type="file" id="plTake" accept=".json,application/json" hidden></div>${oops ? `<p class="note warn" role="alert">${esc(oops)}</p>` : ''}`}`;
  const list = (state === 'ready' || state === 'loading' ? '' : `<p class="note warn" role="status">Your own policies couldn’t be read: ${esc(state)} <button type="button" class="lnk" data-pa="again" data-f="again">Try again</button></p>`)
    + top0 + (q ? '' : stale) + (york ? (mineFirst ? yours + theirs : theirs + yours) + group('York: if it applies', '', YORK.filter((e) => !e.every && hit(e))) + filled : filled + yours) + share + group('Starting points', 'Common ones, to change as you like.', start.filter(hit));
  const room = env.room == null ? '' : env.room > 0 ? `Page 1 has room for about <b>${count(env.room, 'more line')}</b> of policies.` : `<b class="warn">Page 1 is full.</b> Shorten something${york || rest1.length ? ', or use one line of links' : ''}.`;
  host.innerHTML = `<div class="sbh"><div class="sbt"><h2>Policy library</h2><span class="sp"></span><button type="button" class="ic" data-pa="close" data-f="close" title="Close the library" aria-label="Close the policy library">${X}</button></div>
      <div class="find"><input id="plQ" type="search" value="${esc(query)}" placeholder="Find a policy" aria-label="Find a policy" autocomplete="off"></div>${room ? `<p class="proom">${room}</p>` : ''}</div>
    <div class="lb">${entries.some(hit) ? list : '<p class="note pnone">Nothing by that name. Write it in the syllabus, then save it to your policies.</p>'}</div>`;
  host.querySelector('.lb').scrollTop = top;
  if (half) { const p = host.querySelector('#plPaste'); if (p) { p.value = half; host.querySelector('[data-pa="keepyork"]').disabled = false; } }
  if (had) { const f = /^(pl|uf)/.test(had) ? host.querySelector('#' + had) : host.querySelector(`[data-f="${CSS.escape(had)}"]`); f?.focus({ preventScroll: true }); if (caret != null && f?.setSelectionRange) try { f.setSelectionRange(caret, caret); } catch { /* fine */ } }
  wire(host);
}
const count = (n, what = 'line') => `${n} ${what}${n === 1 ? '' : 's'}`;
function entryHTML(e) {
  const { s, x } = ctx, c = choice(e), id = esc(e.id), on = look === e.id, k = e.kinds.find((y) => y.k === c.say), title = k.title || e.t, text = textOf(e, c.say, c.full, env.lib);
  const by = e.url || e.own ? coveredBy(s, e, x) : (() => { const i = x.items.findIndex((it) => it.lib === e.id || e.kinds.some((y) => y.text === it.text)); return i < 0 ? null : { x, i, it: x.items[i] }; })();
  const own = !!by && !!(e.url || e.own) && by.it?.lib !== e.id && !isLine(by.it);   // (in your own words, or elsewhere in the syllabus)
  const say = !by ? '' : isLine(by.it) ? 'Linked' : own ? 'Mentioned' : 'Added', n = on ? linesFor(e, title, c.say, c.full) : 0;
  const paste = on && c.full && (!text || pasting === e.id), edit = on && editing === e.id, old = e.own && isStale(e);
  return `<div class="le${on ? ' open' : ''}" ${text && !paste && !edit ? 'draggable="true"' : ''} data-e="${id}"><div class="leh"><button type="button" class="g" data-pa="look" data-f="look:${id}" aria-expanded="${on}">${esc(e.t)}<small class="${old ? 'warn' : ''}">${esc(e.sub)}${old ? ', over a year ago' : ''}${e.edited ? ' · changed by you' : ''}</small></button>
    ${by ? `<button type="button" class="st" data-pa="to" data-sec="${esc(by.x.id)}" data-to="${by.i ?? ''}" data-f="st:${id}" title="${own ? `Mentioned in “${esc(by.it?.title || by.x.title)}”: go to it` : 'Go to it'}"><span aria-hidden="true">✓</span> ${say}</button>` : `<button type="button" class="plus" data-pa="add" data-f="add:${id}" aria-label="Add ${esc(e.t)}" title="Add it">+</button>`}</div>
    ${edit ? `<div class="led">${formHTML(e.id, uniFor(s, env.lib))}</div>` : on ? `<div class="led">${howHTML(e, c.say, c.full, 'lib')}${paste ? pasteHTML(e, text) : `<div class="pv">${mdBlanks(text).replace(/<a /g, '<a target="_blank" rel="noopener" ')}</div>
      ${e.url ? `<p class="note">${link(e)}${c.full ? ' <button type="button" class="lnk" data-pa="repaste" data-f="repaste">Change the wording</button>' : ` <button type="button" class="lnk" data-pa="edit" data-f="edit">Change the wording or link</button>${e.edited ? ' <button type="button" class="lnk" data-pa="unedit" data-f="unedit">Back to Syllabus’s</button>' : ''}`}</p>` : ''}
      ${e.own ? `<p class="note">${link(e)}</p>${old ? `<div class="prest ufo"><p>Open the page and see that this is still right.</p><div class="ufb"><button type="button" class="b sm pri" data-pa="still" data-f="still">Still right</button><button type="button" class="b sm" data-pa="edit" data-f="edit">Change it</button></div></div>` : ''}` : ''}
      <div class="pfoot"><button type="button" class="b sm${by && !own ? '' : ' pri'}" data-pa="add" data-f="addin:${id}">${!by ? 'Add' : own || isLine(by.it) ? 'Add this too' : 'Add again'}</button>${k.saved ? `<button type="button" class="b sm" data-pa="forget" data-f="forget">Remove from my policies</button>` : ''}${e.own ? `${old ? '' : '<button type="button" class="b sm" data-pa="edit" data-f="edit">Change it</button>'}<button type="button" class="b sm" data-pa="unfill" data-f="unfill">Remove</button>` : ''}<span class="note">${lineCount(n)}${env.room != null && n > env.room && !by ? ': <span class="warn">more than page 1 has room for</span>' : ''}</span></div>`}</div>` : ''}</div>`;
}
// Something to fill in, and the form for it (or for one being changed).
function askHTML(a, uni) {
  const id = 'ask:' + a.id, on = look === id;
  return `<div class="le${on ? ' open' : ''}" data-e="${id}"><div class="leh"><button type="button" class="g" data-pa="look" data-f="look:${id}" aria-expanded="${on}">${a.t}<small>${a.sub}</small></button>${on ? '' : `<button type="button" class="b sm" data-pa="look" data-f="fill:${id}" aria-label="Fill in: ${a.t}">Fill in</button>`}</div>${on ? `<div class="led">${formHTML(id, uni)}</div>` : ''}</div>`;
}
const googleFor = (uni, words) => 'https://www.google.com/search?q=' + encodeURIComponent(`${uni} ${words}`.trim());
function formHTML(id, uni) {
  const d = draftOf(id), a = askOf(id), e = a ? null : entry(id), topic = a || ASK.find((y) => y.id === e.topic), name = id === 'ask:new' || (e?.own && !e.topic), of = e?.url ? 'York University' : uni, step = (n, h) => `<div class="uft"><i aria-hidden="true">${n}</i><div>${h}</div></div>`;
  let n = 0; const words = topic?.find || `${d.t} policy students`;
  return `<div class="uff">${name ? step(++n, `<label>What it’s about<input id="ufT" value="${esc(d.t)}" placeholder="Recording classes" autocomplete="off"></label>`) : ''}
    ${step(++n, `<p>Find ${esc(of)}’s page about it.</p><a class="b sm" id="ufG" href="${esc(googleFor(of, words))}" target="_blank" rel="noopener">Search Google for it <span aria-hidden="true">↗</span><span class="sr">(a new tab)</span></a>`)}
    ${step(++n, `<label>Copy the page’s address and paste it here<input id="ufU" type="url" value="${esc(d.url)}" placeholder="https://" autocomplete="off"></label>`)}
    ${step(++n, `<label>What your syllabus will say. ${a ? 'This is only a starting text: change it to match the page, or paste the university’s own words.' : 'Change it to match the page.'}<textarea id="ufX" rows="5">${esc(d.text)}</textarea></label>`)}
    <p class="note warn" id="ufE" role="alert"></p><div class="pfoot"><button type="button" class="b sm pri" data-pa="fill" data-f="fillin">Keep it</button><button type="button" class="b sm" data-pa="nofill" data-f="nofill">Cancel</button><span class="note">For all your courses</span></div></div>`;
}
function takeHTML(uni) {
  const { rows, uni: of } = taking, sayS = { new: 'New', same: 'The same as yours', differs: 'Different from yours: tick to use theirs instead' }, n = rows.filter((r) => r.on).length;
  return `<div class="uff"><p><b>${esc(taking.name)}</b>: ${count(rows.length, 'polic').replace(/polics$/, 'policies').replace(/polic$/, 'policy')} for ${esc(of)}${!sameUni(of, uni) ? `. <span class="warn">That isn’t ${esc(uni)}: they’ll be listed in courses there.</span>` : ''}</p>
    ${rows.map((r, i) => `<label class="wchk"><input type="checkbox" data-take="${i}" ${r.on ? 'checked' : ''} ${r.state === 'same' ? 'disabled' : ''}><span>${esc(r.p.t)}<small>${sayS[r.state]}. Checked ${sayDate(r.p.at)}</small></span></label>${r.state === 'same' ? '' : `<details class="ufd"><summary>Read it</summary><p>${mdBlanks(r.p.text)}</p><p class="note"><a href="${esc(r.p.url)}" target="_blank" rel="noopener">${esc(r.p.url)}</a></p></details>`}`).join('')}
    <div class="pfoot"><button type="button" class="b sm pri" data-pa="taken" data-f="taken" ${n ? '' : 'disabled'}>Add ${n || ''}</button><button type="button" class="b sm" data-pa="notake" data-f="notake">Cancel</button></div></div>`;
}
function pasteHTML(e, had) {
  return `<div class="ppaste"><p class="note">York’s own wording is about ${e.words} words. Copy what you want of it from ${link(e, 'York’s page')} and paste it here. It’s kept in your library, for every syllabus.</p>
    <textarea id="plPaste" rows="5" aria-label="York’s wording: ${esc(e.t)}" placeholder="Paste it here">${esc(had)}</textarea>
    <div class="pfoot"><button type="button" class="b sm pri" data-pa="keepyork" data-f="keepyork" ${had ? '' : 'disabled'}>Keep it</button>${had ? '<button type="button" class="b sm" data-pa="nopaste" data-f="nopaste">Cancel</button>' : ''}</div></div>`;
}
const redraw = (host, f) => { drawLibrary(host, ctx); if (f) (f[0] === '#' ? host.querySelector(f) : host.querySelector(`[data-f="${CSS.escape(f)}"]`))?.focus({ preventScroll: true }); };

// Into the list, at a place (the end when none is given). An empty first policy is replaced.
export function addEntry(e, to) {
  const { x, changed } = ctx, c = choice(e), it = itemOf(e, c.say, c.full, env.lib);
  if (!it.text) { look = e.id; return false; }
  putIn(x, changed, it, to, `“${it.title}” added.`); return true;
}
function putIn(x, changed, it, to, toast) {
  if (x.items.length === 1 && !x.items[0].title && !x.items[0].text) { x.items.length = 0; to = 0; }
  const i = Math.min(to ?? x.items.length, x.items.length); x.items.splice(i, 0, it);
  openIt = blanksIn(it.text).length ? it : null;
  changed({ ...shown(it, i), flash: at(i), toast, undo: true });
  selectBlank(document.querySelector('#edPane'));
}

function wire(host) {
  host.oninput = (e) => {
    if (e.target.id === 'plQ') { query = e.target.value; look = ''; return drawLibrary(host, ctx); }
    const d = drafts.get(editing || look);
    if (d && e.target.id === 'ufT') { d.t = e.target.value; host.querySelector('#ufG').href = googleFor(uniFor(ctx.s, env.lib), `${d.t} policy students`); }
    if (d && e.target.id === 'ufX') d.text = e.target.value;
    if (d && e.target.id === 'ufU') { linkIn(d, e.target.value); const x = host.querySelector('#ufX'); if (x.value !== d.text) x.value = d.text; host.querySelector('#ufE').textContent = ''; }
    if (e.target.id === 'plPaste') host.querySelector('[data-pa="keepyork"]').disabled = !e.target.value.trim();
  };
  host.onsubmit = (e) => { if (e.target.id !== 'plUniF') return; e.preventDefault(); const i = host.querySelector('#plUni'), n = i.value.trim(); if (!n) return i.focus(); look = ''; ctx.setUni(uniOf(n)?.name || n); (host.querySelector('.le .g') || host.querySelector('#plQ'))?.focus(); };
  host.onchange = async (e) => {
    if (e.target.dataset.take) { taking.rows[+e.target.dataset.take].on = e.target.checked; const i = e.target.dataset.take; redraw(host); host.querySelector(`[data-take="${i}"]`)?.focus(); return; }
    if (e.target.id === 'plTake') {
      const f = e.target.files[0]; if (!f) return; oops = '';
      try { if (f.size > 2e6) throw new Error('That file is too big to be one of these.'); const r = readPolicyFile(await f.text(), env.lib); taking = { ...r, name: f.name, rows: r.rows.map((y) => ({ ...y, on: y.state === 'new' })) }; } catch (err) { oops = err.message; }
      redraw(host, taking ? 'notake' : 'take'); return;
    }
    if (e.target.dataset.psay === 'lib') { pick.set(look, { ...pick.get(look), say: e.target.value, full: false }); redraw(host); host.querySelector('[data-psay]')?.focus(); }
  };
  // What's copied from a web page keeps its links, bold and lists.
  host.onpaste = (e) => {
    if (e.target.id !== 'plPaste' && e.target.id !== 'ufX') return;
    const html = e.clipboardData?.getData('text/html'); if (!html) return;
    const text = pastedText(html); if (!text) return;
    e.preventDefault(); const t = e.target; t.setRangeText(text, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true }));
  };
  host.onkeydown = (e) => { if (e.key === 'Escape') { if (e.target.id === 'plQ' && query) return; e.preventDefault(); e.stopPropagation(); if (look && e.target.closest('.le.open')) { const f = 'look:' + look; look = pasting = ''; redraw(host, f); } else ctx.close(); } };
  host.onclick = async (e) => {
    const f = e.target.closest('[data-pfull]');
    if (f) { pick.set(look, { ...pick.get(look), full: !!f.dataset.v }); pasting = ''; redraw(host); (host.querySelector('#plPaste') || host.querySelector(`[data-pfull][data-v="${f.dataset.v}"]`))?.focus(); return; }
    const b = e.target.closest('[data-pa]'); if (!b) return;
    const a = b.dataset.pa, id = b.closest('.le')?.dataset.e, en = id && entry(id), { s, x, changed } = ctx;
    if (a === 'close') return ctx.close();
    if (a === 'again') { env.load(true); return; }
    if (a === 'look') { look = look === id ? '' : id; pasting = editing = ''; redraw(host, 'look:' + id); if (look && askOf(id)) host.querySelector('.led').scrollIntoView({ block: 'nearest' }); return; }
    if (a === 'uni') return ctx.goUni();
    if (a === 'other') { look = 'ask:new'; editing = ''; return redraw(host, '#ufT'); }
    if (a === 'edit') { editing = id; drafts.delete(id); return redraw(host, '#ufX'); }
    if (a === 'nofill') { drafts.delete(id); const was = editing; editing = ''; if (!was) look = ''; return redraw(host, id === 'ask:new' ? 'other' : 'look:' + id); }
    if (a === 'fill') return fill(host, id, b);
    if (a === 'unedit') { const o = env.lib.over[id]; await env.save((l) => { delete l.over[id]; return l; }, `“${en.t}” is back to Syllabus’s wording and link.`, () => env.save((l) => { l.over[id] = o; return l; })); return redraw(host, 'look:' + id); }
    if (a === 'still') { await env.save((l) => { const p = l.mine.find((y) => y.id === id); if (p) { p.at = todayIso(); delete p.by; } return l; }, 'Noted. You’ll be reminded in a year.'); return redraw(host, 'look:' + id); }
    if (a === 'unfill') {
      const p = env.lib.mine.find((y) => y.id === id); look = '';
      await env.save((l) => { l.mine = l.mine.filter((y) => y.id !== id); return l; }, `“${p.t}” removed from your library. Syllabi that use it keep it.`, () => env.save((l) => keepMine(l, p)));
      return redraw(host, p.topic ? 'look:ask:' + p.topic : 'other');
    }
    if (a === 'give') { const u = uniFor(s, env.lib); return ctx.saveFile(`${u} policies.json`, policyFile(env.lib, u)); }
    if (a === 'take') return host.querySelector('#plTake').click();
    if (a === 'notake') { taking = null; return redraw(host, 'take'); }
    if (a === 'taken') {
      const { rows, uni } = taking, on = rows.filter((r) => r.on); b.disabled = true;
      const ok = await env.save((l) => { for (const r of on) keepMine(l, { ...r.p, id: r.was?.id || rid('u'), uni, by: 'colleague' }); return l; }, `${on.length === 1 ? '1 policy' : on.length + ' policies'} added from your colleague’s file.`);
      if (ok) taking = null; else b.disabled = false;
      return redraw(host, 'take');
    }
    if (a === 'add') { if (!addEntry(en)) redraw(host, '#plPaste'); return; }
    if (a === 'line') {
      const uni = uniFor(s, env.lib), miss = (offerYork(s, env.lib) ? missingYork(s) : ownFor(uni).filter((y) => !coveredBy(s, y, x))).map((y) => y.id), had = x.items.find(isLine);
      if (had) { setLine(had, [...had.ids, ...miss]); const i = x.items.indexOf(had); changed({ focus: at(i, ' .prt'), flash: at(i), toast: 'Added to the line of links.', undo: true }); }
      else putIn(x, changed, lineItem(miss), null, 'One line of links added.');
      return;
    }
    if (a === 'to') return ctx.goTo(b.dataset.sec, b.dataset.to === '' ? null : +b.dataset.to);
    if (a === 'checked') { const d = todayIso(); await env.save((l) => { l.checked = d; return l; }, 'Noted. You’ll be reminded in a year.'); return; }
    if (a === 'repaste') { pasting = id; return redraw(host, '#plPaste'); }
    if (a === 'nopaste') { pasting = ''; host.querySelector('#plPaste').value = ''; return redraw(host, 'look:' + id); }
    if (a === 'keepyork') {
      const text = host.querySelector('#plPaste').value.trim(); b.disabled = true;
      const ok = await env.save((l) => { l.york[id] = text; return l; }, `York’s wording of “${en.t}” is in your library.`);
      if (!ok) { b.disabled = false; return; }
      pasting = ''; const p = host.querySelector('#plPaste'); if (p) p.value = ''; redraw(host, 'addin:' + id); return;
    }
    if (a === 'forget') {
      const sid = en.kinds.find((k) => k.k === choice(en).say).saved, p = env.lib.saved.find((y) => y.id === sid);
      await env.save((l) => { l.saved = l.saved.filter((y) => y.id !== sid); return l; }, `“${p.title}” removed from your policies. Syllabi that use it keep it.`, () => env.save((l) => { if (!l.saved.some((y) => y.id === sid)) l.saved.unshift(p); return l; }));
      redraw(host, 'look:' + id);
    }
  };
  host.ondragstart = (e) => { const l = e.target.closest?.('.le[draggable="true"]'); if (!l || e.target.closest('a')) return; dragId = l.dataset.e; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', ''); l.classList.add('dragging'); };
  host.ondragend = () => { dragId = null; clear(); host.querySelectorAll('.dragging').forEach((l) => l.classList.remove('dragging')); };
}
// Keep what was filled in: a new policy of your university's, or changes to one of those, or to one of York's.
async function fill(host, id, b) {
  const d = drafts.get(id), a = askOf(id), e = a ? null : entry(id), url = cleanPage(d.url), bad = (t, f) => { host.querySelector('#ufE').textContent = t; host.querySelector(f)?.focus(); };
  if (!d.t.trim()) return bad('Say what it’s about first.', '#ufT');
  if (!pageOk(url)) return bad('Paste the page’s address first, starting with https://.', '#ufU');
  if (!d.text.trim()) return bad('Say something about it, in your words or the university’s.', '#ufX');
  const text = d.text.trim().split(`](${HERE})`).join(`](${url})`), used = !a && ctx.x.items.some((it) => it.lib === id); b.disabled = true; let nid = id, ok;
  if (e?.url) {
    const k = choice(e).say, was = env.lib.over[id];
    ok = await env.save((l) => { const o = (l.over[id] ??= { texts: {} }); o.texts ??= {}; o.url = url; o.texts[k] = text; return l; }, `“${e.t}” changed in your library.${used ? ' This syllabus keeps the wording it has.' : ''}`, () => env.save((l) => { if (was) l.over[id] = was; else delete l.over[id]; return l; }));
  } else {
    const p = { id: a ? rid('u') : id, uni: a ? uniFor(ctx.s, env.lib) : e.uni, topic: a ? a.id : e.topic, t: d.t.trim(), url, text, at: todayIso() }; nid = p.id;
    ok = await env.save((l) => keepMine(l, p), `“${p.t}” is in your library, for all your courses.${used ? ' This syllabus keeps the wording it has.' : ''}`);
  }
  if (!ok) { b.disabled = false; return; }
  drafts.delete(id); editing = ''; look = nid; redraw(host, a ? 'addin:' + nid : 'look:' + nid);
  host.querySelector('.le.open')?.scrollIntoView({ block: 'nearest' });
}
function pastedText(html) {
  const d = new DOMParser().parseFromString(html, 'text/html');
  try { return htmlToBlocks(d.body).filter((b) => b.text?.trim()).map((b) => (b.t === 'li' ? '- ' : '') + b.text.replace(/\s*\n\s*/g, ' ').trim()).join('\n'); } catch { return ''; }
}

const clear = () => document.querySelectorAll('#edPane .pl.dropend, #edPane .pr.dropa, #edPane .pr.dropb').forEach((y) => y.classList.remove('dropend', 'dropa', 'dropb'));
export function policyDrops(ed) {
  const spot = (e) => {
    if (!dragId || !ed.querySelector('.pl')) return null;
    const rows = [...ed.querySelectorAll('.pr')], i = rows.findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    return i < 0 ? { to: rows.length, mark: rows.at(-1) || ed.querySelector('.pl'), cls: rows.length ? 'dropa' : 'dropend' } : { to: i, mark: rows[i], cls: 'dropb' };
  };
  ed.addEventListener('dragover', (e) => { const p = spot(e); if (!p) return; clear(); e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; p.mark.classList.add(p.cls); });
  ed.addEventListener('dragleave', (e) => { if (dragId && !ed.contains(e.relatedTarget)) clear(); });
  ed.addEventListener('drop', (e) => { const p = spot(e), en = p && entry(dragId); clear(); if (!en) return; e.preventDefault(); dragId = null; addEntry(en, p.to); });
}
export { policiesIn };
