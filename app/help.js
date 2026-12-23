// Help: a panel at the right, over the pages, so it can be read while working.

import { egDates } from './model.js?v=2026-12-23.07';

const X = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const topics = ({ york, linden }) => [
  ['Getting started', ['Fill in the sections on the left. The pages on the right are what prints; click anything on them to edit it. Grey text there is only an example.',
    '<b>What’s left</b> lists what’s missing. Click an item to go to it, or × if it’s fine as it is.',
    'Drag a section to move it on the page. Its ⋯ menu also hides, moves and deletes it.',
    'Everything saves by itself. The arrow in the bar, or <kbd>⌘Z</kbd>, takes back a change.']],
  ['Bringing one in', ['A Word or LaTeX syllabus is split into sections, and a list says what was found. Check it: every syllabus is laid out its own way.',
    'Out of room on page 1? Choose <b>Classic</b> under Layout, above the pages: it runs on from page to page.',
    '<b>Style</b>, above the pages, changes the type and colour. The website follows it, unless you choose another look there.', '<b>Style</b> also has the paper, letter or A4, and dates as “Oct 9” or “9 Oct”.']],
  ['The schedule', ['<b>Dates…</b> sets the first class, the days you meet and the breaks, and makes a row for each class.',
    'Click a week to edit it. Moving a week moves what’s in it; the dates stay put.',
    '<b>+ Assignment due</b> puts an assignment under its week.',
    'An online course by module? <b>Settings</b> turns the dates off, names the rows, and adds, renames or takes out columns.'], 'schedule'],
  [linden ? 'Readings and Linden' : 'Readings', [linden ? 'Type an author or title to find it in Linden, or paste a reference or a DOI. In the readings sandbox, + Add to Linden opens Linden’s Add form for a reading it doesn’t have, Refresh from Linden picks up corrections, Get the PDFs copies the schedule’s PDFs, without your marks, named by week, and Linden group puts the schedule’s readings in a group there.' : 'Type or paste a reference, or a DOI. (Signed in with Google, you can also search a <a href="https://www.kevinlande.com/linden/" target="_blank" rel="noopener">Linden</a> library.)',
    '<b>Import a reading list</b>, in the sandbox, takes a .bib or .ris file from Zotero, Mendeley or EndNote.',
    'Keep possible readings in the <b>readings sandbox</b>, and drag one onto a week when you choose it.',
    'The schedule’s <b>Settings</b> set how readings print.'], 'schedule'],
  ['Assignments', ['The table has the names, due dates and weights. Each assignment can also have <b>instructions</b>, printed after the schedule.',
    egDates('Type a date any way you like: “Oct 9”, “Fri Oct 9 at 5pm”.'), 'Count in percent or in <b>points</b>: the switch is above the table.'], 'assignments'],
  ['Policies', [`The <b>policy library</b> has ${york ? 'York’s policies, ' : 'your university’s policies, once you’ve filled them in, '}the ones in your own syllabi, and some to start from. Click + or drag one in.`,
    '<b>Save to my policies</b> keeps your wording of one for any syllabus.',
    ...(york ? ['York’s wording and links can be changed in the library, if a page has moved.'] : ['Syllabus doesn’t have your university’s policies. For each one, the library helps you find the page and keeps its link and your wording, for all your courses. It reminds you to check them each year.', 'A colleague at the same university can open yours from a file.']),
    ...(york ? ['Short of room? <b>One line of links</b> covers York’s policies.'] : [])], 'policies'],
  ['A course website', ['<b>Website</b>, in the bar, makes one from the syllabus: the schedule, readings, assignments and policies. You see it there first.',
    'Publish it to GitHub Pages, or download it for a web host of your own.',
    'A dot on the button means the syllabus has changed since you published.']],
  ['Moodle', [`<b>Moodle</b>, in the bar, has the syllabus in parts, to copy and paste into your course: a page each, week by week, or all on one page.`,
    'It remembers what you copied. A dot on the button means something has changed since; the panel says what, and marks it.',
    'Due dates and weights are set in the course site itself. The panel reminds you when one changes.']],
  ['Sharing it', [`<b>Share</b> has the rest: print or PDF, a Word document of the whole syllabus, to edit (plainer than the page, in one column or two as you’ve set <b>Layout</b>), and an assignment for Moodle, as a PDF or as a web page.`,
    'Notes to yourself, hidden readings and the sandbox are never printed or put on the website.']],
  ['Next year', ['Click the term in the bar, then <b>Use again for another term</b>, and give the first class. Classes and due dates move with it. The old one stays as it was.',
    '<b>Keep a copy as handed out</b> freezes the syllabus as it is, to look back at.']],
];
// What's new, newest first; a few lines, for someone who used it last month.
const NEWS = ['<b>A4 paper</b>, and dates with the day first (9 Oct): both under Style, above the pages.', '<b>Your university’s policies</b>: fill them in once in the policy library, for every course, and pass them to a colleague.', 'The whole syllabus for <b>Moodle</b>, part by part, and what has changed since you copied it: beside Website.', 'Schedules <b>without dates</b>, by week, module or unit, with <b>columns of your own</b>: under the schedule’s Settings. Labs, discussions and exams are marked.', 'Courses counted in <b>points</b>, and with <b>several people or meetings</b>: under Assignments, and Course and instructor.', '<b>Use a course again</b> in any term, with the right dates: from the term’s menu.', 'The whole syllabus as a <b>Word document</b>, from Share.', 'A <b>Linden group</b> for a course’s readings, from the readings sandbox.', 'Five more styles, printed and on the website, in six colours: <b>Style</b>, above the pages.', '<b>Website</b> has its own button, beside Share.', 'Course websites can have a calendar to subscribe to, the readings as a file for Zotero, free copies and a PDF.',
  'Tables and pictures come in from Word; tables from LaTeX. Captions can be numbered.',
  'Any university: set yours under the course’s name, at the top.', 'Two more layouts: Compact and Classic.', 'Reading lists from Zotero, Mendeley and EndNote.'];
const KEYS = [['<kbd>⌘P</kbd>', 'Print'], ['<kbd>⌘Z</kbd>', 'Undo'], ['<kbd>Enter</kbd>', 'Next reading, class or assignment'], ['<kbd>↑</kbd> <kbd>↓</kbd>', 'Move a section or row, on its handle'], ['<kbd>Esc</kbd>', 'Close the open week, a menu or this help']];
const mac = /Mac|iPhone|iPad/.test(globalThis.navigator?.platform || 'Mac'), keys = (t) => (mac ? t : t.replace(/⌘/g, 'Ctrl-'));

// york: at York; linden: a Linden library can be searched; tour() starts the tour.
// has(kind): whether the syllabus has such a section; go(kind) opens it; close() closes the panel.
export function drawHelp(host, { has, go, close, york, linden, tour }) {
  const TOPICS = topics({ york, linden });
  const open = [...host.querySelectorAll('details')].map((d) => d.open);
  host.innerHTML = `<div class="hh"><h2>Help</h2><button class="ic" data-h="x" aria-label="Close help" title="Close">${X}</button></div>
    ${tour ? '<button class="b sm" data-h="tour">Take a quick tour</button>' : ''}
    ${TOPICS.map(([t, l, k], i) => `<details ${open.length ? (open[i] ? 'open' : '') : i ? '' : 'open'}><summary>${t}</summary><ul>${l.map((y) => `<li>${keys(y)}</li>`).join('')}</ul>${k && has(k) ? `<button class="b sm go" data-h="${k}">Go to the ${k}</button>` : ''}</details>`).join('')}
    <details ${open[TOPICS.length] ? 'open' : ''}><summary>Keyboard</summary><dl>${KEYS.map(([k, t]) => `<dt>${keys(k)}</dt><dd>${t}</dd>`).join('')}</dl></details>
    <details><summary>What’s new</summary><ul>${NEWS.map((t) => `<li>${t}</li>`).join('')}</ul></details>
    <p class="hfoot"><a href="https://github.com/kevinlande/syllabus/issues" target="_blank" rel="noopener">Report a problem or ask for something</a><a href="privacy.html" target="_blank" rel="noopener">Privacy</a><a href="terms.html" target="_blank" rel="noopener">Terms</a></p>`;
  host.onclick = (e) => { const b = e.target.closest('[data-h]'); if (!b) return; if (b.dataset.h === 'x') close(); else if (b.dataset.h === 'tour') { close(); tour(); } else go(b.dataset.h); };
  host.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
}
