// Two dialogs around starting a syllabus: "Your university", and the review after an import.
// (Both are drawn by main.js's dialog().)

import { esc } from './model.js?v=2026-12-23.03';
import { UNIS, SCALES, uniOf, scaleRows, proxyOk } from './university.js?v=2026-12-23.03';
import { foundIn } from './importany.js?v=2026-12-23.03';

export const uniOptions = () => UNIS.map((u) => `<option value="${esc(u.name)}"></option>`).join('');
const sameScale = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// uni: the setting (university.js) or null; mine: the open syllabus's grading scale, if it has one.
export function uniHtml(uni, mine) {
  const known = SCALES.find(([, , r]) => sameScale(r, uni?.scale))?.[0], own = uni?.scale && !known;
  return `<h2 id="dlgH">Your university</h2><p>What a new syllabus starts with. Syllabi you already have stay as they are.</p>
    <label class="fld"><span>Name</span><input id="unName" list="uniList" value="${esc(uni?.name || '')}" autocomplete="off"></label>
    <label class="fld"><span>Library sign-in address</span><input id="unProxy" type="url" value="${esc(uni?.proxy || '')}" placeholder="https://ezproxy.library.example.edu/login?url=" autocomplete="off"><small>For reading off campus, on course websites. Your library’s page about off-campus access has it. Fine to leave empty.</small></label>
    <label class="fld"><span>Grading scale</span><select id="unScale"><option value="">None yet</option>${SCALES.map(([k, t]) => `<option value="${k}" ${known === k ? 'selected' : ''}>${esc(t)}</option>`).join('')}${own ? '<option value="own" selected>As it is now</option>' : ''}${mine?.length && !SCALES.some(([, , r]) => sameScale(r, mine)) && !sameScale(mine, uni?.scale) ? '<option value="mine">The one in this syllabus</option>' : ''}</select></label>
    <p class="dlgerr" role="alert" hidden></p>
    <div class="dlgb"><button class="b" data-x="no">Cancel</button><button class="b pri" data-x="ok">Save</button></div>`;
}
// Choosing a university Syllabus knows fills in the rest.
export function wireUni(d, uni, mine) {
  const q = (s) => d.querySelector(s), n = q('#unName'); n.focus(); n.select();
  n.addEventListener('change', () => { const k = uniOf(n.value); if (!k) return; q('#unProxy').value = k.proxy; if (k.scale) q('#unScale').value = k.scale; });
  return () => {   // -> the setting, or a message to show
    const name = n.value.trim(), proxy = q('#unProxy').value.trim(), k = q('#unScale').value;
    if (!name) return { say: 'Give the name of your university.', at: n };
    if (!proxyOk(proxy)) return { say: 'The library address should start with https://', at: q('#unProxy') };
    return { uni: { name, proxy, scale: !k ? null : k === 'own' ? uni.scale : k === 'mine' ? mine.map((r) => [...r]) : scaleRows(k) } };
  };
}

const list = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' or ' + l.at(-1));
export function reviewHtml(s, file) {
  const { found, missing } = foundIn(s), notes = s.importNotes || [];
  return `<h2 id="dlgH">Imported. Check what was found.</h2><p>${esc(file)} isn’t changed. Click a part to go to it.</p>
    <ul class="found">${found.map((f) => `<li><button class="lnk" data-x="go:${esc(f.at)}">${esc(f.n)}</button></li>`).join('')}</ul>
    ${missing.length ? `<p>Not found: ${esc(list(missing))}. You can add ${missing.length > 1 ? 'them' : 'it'} with + Section.</p>` : ''}
    ${notes.length ? `<h3>Worth a look</h3><ul class="fnotes">${notes.map((t) => `<li>${esc(t)}</li>`).join('')}</ul><p class="hint">These stay under What’s left until you’ve dealt with them.</p>` : ''}
    <div class="dlgb"><button class="b pri" data-x="ok">Done</button></div>`;
}
