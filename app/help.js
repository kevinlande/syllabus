// Help: a panel at the right, over the pages, so it can be read while working.

const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const TOPICS = [
  ['Getting started', ['Fill in the sections on the left. The pages on the right are what prints; click anything on them to edit it. Grey text there is only an example.',
    '<b>What’s left</b> lists what’s missing. Click an item to go to it, or × if it’s fine as it is.',
    'Drag a section to move it on the page. Its ⋯ menu also hides, moves and deletes it.',
    'Everything saves by itself. The arrow in the bar, or <kbd>⌘Z</kbd>, takes back a change.']],
  ['The schedule', ['<b>Dates…</b> sets the first class, the days you meet and the breaks, and makes a row for each class.',
    'Click a week to edit it. Moving a week moves what’s in it; the dates stay put.',
    '<b>+ Assignment due</b> puts an assignment under its week.'], 'schedule'],
  ['Readings and Linden', ['Type an author or title to find it in Linden, or paste a reference or a DOI. (Linden needs you signed in.)',
    'Keep possible readings in the <b>readings sandbox</b>, and drag one onto a week when you choose it.',
    'The schedule’s <b>Settings</b> set how readings print.'], 'schedule'],
  ['Assignments', ['The table has the names, due dates and weights. Each assignment can also have <b>instructions</b>, printed after the schedule.',
    'Type a date any way you like: “Oct 9”, “Fri Oct 9 at 5pm”.'], 'assignments'],
  ['Policies', ['The <b>policy library</b> has York’s policies, the ones in your own syllabi, and some to start from. Click + or drag one in.',
    '<b>Save to my policies</b> keeps your wording of one for any syllabus.',
    'Short of room? <b>One line of links</b> covers York’s policies.'], 'policies'],
  ['Sharing it', ['<b>Share</b> has everything: print or PDF, a course website, and an assignment for Moodle (eClass), as a PDF or as a web page.',
    'Notes to yourself, hidden readings and the sandbox are never printed or put on the website.']],
  ['Next year', ['Click the term in the bar, then <b>Start next year’s from this one</b>. The old one stays as it was.',
    '<b>Keep a copy as handed out</b> freezes the syllabus as it is, to look back at.']],
];
const KEYS = [['<kbd>⌘P</kbd>', 'Print'], ['<kbd>⌘Z</kbd>', 'Undo'], ['<kbd>Enter</kbd>', 'Next reading or assignment'], ['<kbd>↑</kbd> <kbd>↓</kbd>', 'Move a section or row, on its handle'], ['<kbd>Esc</kbd>', 'Close the open week, a menu or this help']];
const mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || 'Mac'), keys = (t) => (mac ? t : t.replace(/⌘/g, 'Ctrl-'));

// has(kind): whether the syllabus has such a section; go(kind) opens it; close() closes the panel.
export function drawHelp(host, { has, go, close }) {
  const open = [...host.querySelectorAll('details')].map((d) => d.open);
  host.innerHTML = `<div class="hh"><h2>Help</h2><button class="ic" data-h="x" aria-label="Close help" title="Close">${X}</button></div>
    ${TOPICS.map(([t, l, k], i) => `<details ${open.length ? (open[i] ? 'open' : '') : i ? '' : 'open'}><summary>${t}</summary><ul>${l.map((y) => `<li>${keys(y)}</li>`).join('')}</ul>${k && has(k) ? `<button class="b sm go" data-h="${k}">Go to the ${k}</button>` : ''}</details>`).join('')}
    <details ${open.at(-1) ? 'open' : ''}><summary>Keyboard</summary><dl>${KEYS.map(([k, t]) => `<dt>${keys(k)}</dt><dd>${t}</dd>`).join('')}</dl></details>`;
  host.onclick = (e) => { const b = e.target.closest('[data-h]'); if (!b) return; if (b.dataset.h === 'x') close(); else go(b.dataset.h); };
  host.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
}
