// The example course, to look around and try things in: made up, except for its readings. Its dates are
// for the fall of the year it's opened in. Two things are left to fill in, so "What's left" has something to show.

import { YORK_SCALE } from './import.js?v=2026-12-21.08';
import { planTerm, applyPlan } from './weeks.js?v=2026-12-21.08';
import { normalize, monthDay } from './model.js?v=2026-12-21.08';

const r = (a, t, y, o = {}) => ({ a, t, y, rec: false, ...o });
const WEEKS = [
  ['What is a mind?', [r('Churchland', 'Matter and Consciousness', 1984, { pp: 'ch. 1' })]],
  ['Minds and bodies', [r('Descartes', 'Meditations on First Philosophy', 1641, { pp: 'II and VI' }), r('Ryle', 'Descartes’ myth', 1949)]],
  ['Could a machine think?', [r('Turing', 'Computing machinery and intelligence', 1950, { j: 'Mind' })]],
  ['The Chinese room', [r('Searle', 'Minds, brains, and programs', 1980, { j: 'Behavioral and Brain Sciences' })]],
  ['What it’s like', [r('Nagel', 'What is it like to be a bat?', 1974, { j: 'The Philosophical Review' })]],
  ['Knowledge and experience', [r('Jackson', 'Epiphenomenal qualia', 1982, { j: 'The Philosophical Quarterly' }), r('Lewis', 'What experience teaches', 1988, { rec: true })]],
  ['Animal minds', [r('Dennett', 'Animal consciousness: What matters and why', 1995, { j: 'Social Research' })]],
  ['The extended mind', [r('Clark & Chalmers', 'The extended mind', 1998, { j: 'Analysis' })]],
  ['Learning machines', []],
  ['', []],
  ['Minds and morals', [r('Singer', 'All animals are equal', 1974)]],
  ['Review', []],
];
const DAY = 86400000, plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * DAY).toISOString().slice(0, 10);

export function exampleSyllabus(year = new Date().getFullYear()) {
  let first = `${year}-09-08`; while (new Date(first + 'T12:00:00Z').getUTCDay() !== 3) first = plus(first, 1);   // (a Wednesday)
  const off = plus(first, 35), weeks = [];
  applyPlan(weeks, planTerm({ first, days: [3], weeks: WEEKS.length, breaks: [{ name: 'Reading week, no class', from: plus(off, -2), to: plus(off, 2) }] }));
  weeks.filter((w) => w.kind !== 'off').forEach((w, i) => { w.topic = WEEKS[i][0]; w.readings = WEEKS[i][1]; });
  weeks.filter((w) => w.kind !== 'off')[8].tba = true;
  const due = (name, week, weight) => { const d = plus(first, week * 7 + 2); return { name, due: monthDay(d), dates: [d], weight, seq: true, star: false, sub: false }; };
  return normalize({ v: 1, dated: new Date().toISOString().slice(0, 10), course: { code: 'PHIL 1234', title: 'Minds and Machines', institution: 'An example' },
    offering: { term: `Fall ${year}`, startYear: year, fullYear: false, website: '', instructor: { name: 'Prof. A. Example', email: 'a.example@example.edu', office: '' }, meetings: { time: 'Wed 11:30-2:30 pm', room: 'Hall 101' } },
    pool: [{ id: 'ex1', ...r('Block', 'Troubles with functionalism', 1978), note: 'Perhaps for the week on machines?' }, { id: 'ex2', ...r('Putnam', 'The nature of mental states', 1967) }],
    options: {},
    sections: [
      { id: 'header', kind: 'header', title: 'Header' },
      { id: 'description', kind: 'text', title: 'Course description', text: 'What is it to have a mind? Could a machine have one, and how would we know? We’ll read classic and recent work on minds, bodies, animals and computers, and practise making and testing arguments about them. No background in philosophy or computing is needed.' },
      { id: 'objectives', kind: 'list', title: 'Learning objectives', items: ['Explain the main views about how minds relate to bodies', 'Set out an argument from a text, and raise an objection to it', 'Write a clear, well-supported philosophy paper'] },
      { id: 'assignments', kind: 'assignments', title: 'Assignments', note: '', groups: [{ name: '', weight: '', items: [{ name: 'Participation', due: 'weekly', dates: [], weight: 15, seq: false, star: false, sub: false }, due('Reading responses', 4, 20), due('Short paper', 7, 25), due('Final paper', 13, 40)] }] },
      { id: 'policies', kind: 'policies', title: 'Course policies', items: [
        { title: 'Late work', text: 'You have five grace days to use across the term, no reasons needed. After that, a paper loses a third of a letter grade a day.' },
        { title: 'Accommodations', text: 'If you need an accommodation, write to me as early as you can. You don’t have to tell me why.' },
        { title: 'Academic integrity', text: 'The work you hand in must be your own. Say where ideas and words come from, including any software that wrote some of them.' }] },
      { id: 'schedule', kind: 'schedule', title: 'Tentative schedule', lede: '', terms: [{ name: '', weeks }] },
      { id: 'scale', kind: 'scale', title: 'Grading scale', text: '', rows: YORK_SCALE.map((x) => [...x]) },
      { id: 'a-short', kind: 'assignment', title: 'Short paper (25%)', blocks: [
        { t: 'p', text: 'Write **1000 words** on one argument from weeks 1 to 6. Set the argument out in your own words, then raise the best objection you can find.' },
        { t: 'h3', text: 'What makes a good one' },
        { t: 'li', label: '', text: 'The argument is stated fairly, premise by premise.' }, { t: 'li', label: '', text: 'The objection is aimed at one premise.' },
        { t: 'table', head: 1, caption: 'How it’s marked', cells: [[{ text: 'Part' }, { text: 'Marks' }], [{ text: 'Setting out the argument' }, { text: '10' }], [{ text: 'The objection' }, { text: '10' }], [{ text: 'Writing' }, { text: '5' }]] }] },
      { id: 'a-final', kind: 'assignment', title: 'Final paper (40%)', blocks: [{ t: 'p', text: 'Write **2000 words** defending an answer to one question from the course. You can build on your short paper.' }] },
    ] });
}
