// People and meetings in the "Course and instructor" form: one of each is just its fields; with
// more, each is a line that opens.
//   whoForm(s)                      the form's HTML
//   whoClick(act, b, s, onChange)   its buttons; true when it was one of them
//   openWho(sel)                    opens the line that has the field sel looks for

import { esc } from './model.js?v=2026-12-24.01';
import { field } from './editor.js?v=2026-12-24.01';
import { ROLES, KINDS, SETS, all, keep, filled, roleOf, kindOf } from './people.js?v=2026-12-24.01';

const BLANK = { people: () => ({ name: '', role: 'Teaching assistant', email: '', office: '' }), meets: () => ({ kind: 'Lab', time: '', room: '' }) };
let open = '';   // the line that's open: "people1"
const path = (set, i) => `offering.${i ? `${SETS[set][1]}.${i - 1}` : SETS[set][0]}`;
export function openWho(sel) { const m = /offering\.(instructor|people|meetings|meets)(?:\.(\d+))?\./.exec(sel || ''); if (m) open = (/^(ins|peo)/.test(m[1]) ? 'people' : 'meets') + (m[2] ? +m[2] + 1 : 0); }

const FORM = {
  people: (p, at, solo) => `${field('Name', at + '.name', p.name, { ph: 'Prof. …' })}
    ${solo ? '' : field('Role', at + '.role', roleOf(p), { list: 'roleList' })}
    ${field('Email', at + '.email', p.email, { type: 'email' })}
    ${field('Office and hours', at + '.office', p.office, { wide: solo })}`,
  meets: (m, at, solo) => `${solo ? '' : field('What', at + '.kind', kindOf(m), { list: 'kindList', wide: true })}
    ${field('Day and time', at + '.time', m.time, { ph: 'Wed 11:30-2:30 pm' })}
    ${field('Room', at + '.room', m.room)}`,
};
const LINE = {
  people: (p) => [p.name || 'No name yet', roleOf(p), [p.email, p.office].filter(filled).join(' · ') || 'No email or hours yet'],
  meets: (m) => [kindOf(m), m.room || '', m.time || 'No time yet'],
};
function part(o, set, add) {
  const l = all(o, set), solo = l.length === 1;
  const rows = solo ? `<div class="grid2">${FORM[set](l[0], path(set, 0), true)}</div>` : `<div class="who">${l.map((p, i) => {
    const id = set + i, [a, b, c] = LINE[set](p);
    return open !== id ? `<button type="button" class="wholn" data-act="whoopen" data-w="${id}" aria-expanded="false"><b>${esc(a)}</b><span>${esc(b)}</span><small>${esc(c)}</small></button>`
      : `<div class="whobx" role="group" aria-label="${esc(a)}"><div class="grid2">${FORM[set](p, path(set, i), false)}</div><div class="whoft">${i ? `<button type="button" class="b sm" data-act="whoup" data-w="${id}">Move up</button>` : ''}<button type="button" class="b sm" data-act="whodel" data-w="${id}">Delete</button><span class="sp"></span><button type="button" class="b sm pri" data-act="whodone" data-w="${id}">Done</button></div></div>`;
  }).join('')}</div>`;
  return `${rows}<button type="button" class="lnk whoadd" data-act="whoadd" data-w="${set}">+ ${add}</button>`;
}
export function whoForm(s) {
  const o = s.offering, dl = (id, l) => `<datalist id="${id}">${l.map((t) => `<option value="${t}"></option>`).join('')}</datalist>`;
  return `<h4 class="eh">${o.people?.length ? 'People' : 'Instructor'}</h4>${part(o, 'people', 'Another person')}
  <h4 class="eh">Meetings</h4>${part(o, 'meets', 'Another meeting')}${dl('roleList', ROLES)}${dl('kindList', KINDS)}`;
}
export function whoClick(act, b, s, onChange) {
  if (!/^who/.test(act)) return false;
  const o = s.offering, [, set, n] = /^(people|meets)(\d*)$/.exec(b.dataset.w), l = all(o, set), i = +n;
  const line = (k) => `[data-act="whoopen"][data-w="${set}${k}"]`, first = (k) => `[data-p="${path(set, k)}.${set === 'people' ? 'name' : 'kind'}"]`;
  if (act === 'whoopen') { open = b.dataset.w; onChange({ look: true, focus: first(i) }); }
  else if (act === 'whodone') { open = ''; onChange({ look: true, focus: line(i) }); }
  else if (act === 'whoadd') { l.push(BLANK[set]()); keep(o, set, l); open = set + (l.length - 1); onChange({ focus: first(l.length - 1) }); }
  else if (act === 'whoup') { l.splice(i - 1, 0, ...l.splice(i, 1)); keep(o, set, l); open = set + (i - 1); onChange({ focus: `[data-act="${i > 1 ? 'whoup' : 'whodone'}"][data-w="${set}${i - 1}"]` }); }
  else if (act === 'whodel') {
    const [it] = l.splice(i, 1); keep(o, set, l); open = '';
    onChange({ focus: l.length > 1 ? line(Math.min(i, l.length - 1)) : `[data-p="${path(set, 0)}.${set === 'people' ? 'name' : 'time'}"]`, toast: `${LINE[set](it)[0].replace('No name yet', 'The person')} deleted.`, undo: `[data-act="whoadd"][data-w="${set}"]` });
  } else return false;
  return true;
}
