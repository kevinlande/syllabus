// A Linden group for an offering's readings: "COGS 4901 Full Year 2026-7". Syllabus only opens Linden,
// with a "#group=" link; Linden shows what would change, and it's agreed to there. Syllabus never
// writes to the library.
//   groupName(S, term, version) -> the group's name
//   groupPlan(rows, had) -> { keys, add, extra, no, had }   rows: papers.js's papersIn; had: groupKeys(name)
//   groupUrl(name, keys)
//   groupHtml(name, plan, rows)

import { esc } from './model.js?v=2026-12-23.06';
import { LINDEN } from './editor.js?v=2026-12-23.06';
import { listAdd, some } from './papers.js?v=2026-12-23.06';

export const groupName = (S, term, version) => `${S.course.code || S.course.title || 'Course'} ${term}${version ? ' ' + version : ''}`.replace(/[{}]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
export function groupPlan(rows, had) {
  const keys = [...new Set(rows.filter((x) => x.e).map((x) => x.e.k))], old = new Set(had || []);
  return { keys, had: !!had, add: keys.filter((k) => !old.has(k)), extra: [...old].filter((k) => !keys.includes(k)), no: rows.filter((x) => !x.e) };
}
export const groupUrl = (name, keys) => LINDEN + '#group=' + encodeURIComponent(name) + '&keys=' + encodeURIComponent(keys.join(','));

export function groupHtml(name, { keys, had, add, extra, no }, rows) {
  const n = keys.length, same = had && !add.length && !extra.length;
  const say = !rows.length ? 'The schedule has no readings yet.' : !n ? 'None of the schedule’s readings are in Linden yet.'
    : !had ? `Linden can make a group, <b>${esc(name)}</b>, with the schedule’s ${some(n)}.`
      : same ? `The group <b>${esc(name)}</b> has all of the schedule’s ${some(n)}.`
        : `The group <b>${esc(name)}</b> is in Linden. ${[add.length && `${some(add.length)} to add`, extra.length && `${extra.length} in it that ${extra.length === 1 ? 'isn’t' : 'aren’t'} in the schedule now`].filter(Boolean).join('; ')}.`;
  return `<h2 id="dlgH">A group in Linden</h2><p>${say}</p>
    ${n && !same ? '<p class="hint">Linden shows you the change first. Nothing leaves the group unless you tick it there, and nothing is deleted from your library.</p>' : ''}
    ${no.length ? `<details><summary>${some(no.length)} not found in Linden</summary>${listAdd(no, rows)}</details>` : ''}
    <div class="dlgb"><button class="b" data-x="no">${n ? 'Cancel' : 'Close'}</button>${n ? `<button class="b pri" data-x="ok">${same ? 'Open it in Linden' : had ? 'Update it in Linden' : 'Make it in Linden'}</button>` : ''}</div>`;
}
