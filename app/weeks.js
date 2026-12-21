// Weeks of a term: what happens in them moves, adds and goes; the dates stay where they are, and a
// "no class" week (reading week, a holiday) stays on its own date while the classes flow around it.
// Every function changes the array in place.

import { iso, parseIso } from './model.js?v=2026-12-21.02';

const DAY = 86400000;
const isOff = (w) => w.kind === 'off';
const slotOf = (w) => ({ date: w.date || '', also: w.also });
const addDays = (s, n) => { const d = parseIso(s); d.setDate(d.getDate() + n); return iso(d.getFullYear(), d.getMonth(), d.getDate()); };
const gap = (a, b) => Math.round((parseIso(b) - parseIso(a)) / DAY);
const monday = (s) => addDays(s, -((parseIso(s).getDay() + 6) % 7));

// Rows from slots (dates, in order), the pinned rows (index -> week) and the others in order.
function lay(weeks, slots, pins, rest) {
  const q = [...rest];
  const rows = slots.map((sl, i) => {
    const w = pins.get(i) || q.shift(); if (!w) return null;
    w.date = sl.date; if (sl.also) w.also = sl.also; else delete w.also;
    return w;
  }).filter(Boolean);
  weeks.splice(0, weeks.length, ...rows);
}
const pinsOf = (weeks) => new Map(weeks.map((w, i) => [i, w]).filter(([, w]) => isOff(w)));

// Move the row at `from` to `to`. Returns where it is now.
export function moveWeek(weeks, from, to) {
  const w = weeks[from], slots = weeks.map(slotOf), pins = pinsOf(weeks), n = weeks.length;
  if (from === to || !w || to < 0 || to >= n) return from;
  const step = to > from ? 1 : -1;
  while (pins.has(to)) { to += step; if (to < 0 || to >= n) return from; }   // past a week that stays
  const rest = weeks.filter((x) => !isOff(x) && x !== w);
  if (isOff(w)) { pins.delete(from); pins.set(to, w); }
  else {
    let k = 0; for (let i = 0; i < to; i++) if (!pins.has(i)) k++;
    rest.splice(k, 0, w);
  }
  lay(weeks, slots, pins, rest);
  return weeks.indexOf(w);
}

// The date after the last one: a week later, or, where a class meets more than once a week, a week
// after the same meeting of the week before.
export function nextDate(weeks) {
  const ds = weeks.flatMap((w) => [w.date, w.also]).filter(Boolean).sort();
  if (!ds.length) return '';
  const last = ds.at(-1);
  return addDays(ds.find((d) => gap(d, last) < 7), 7);
}

// Put a week in at a row: it takes that row's date, and the classes after it move down a date (the
// last to a new date at the end). Returns { at, shifted }: where it is, and whether others moved.
export function insertWeek(weeks, at, w) {
  delete w.also;
  const slots = [...weeks.map(slotOf), { date: nextDate(weeks) }], pins = pinsOf(weeks);
  const rest = weeks.filter((x) => !isOff(x));
  let k = 0; for (let i = 0; i < at; i++) if (!pins.has(i)) k++;
  if (isOff(w)) { while (pins.has(at)) at++; pins.set(at, w); } else rest.splice(k, 0, w);
  lay(weeks, slots, pins, rest);
  const i = weeks.indexOf(w);
  return { at: i, shifted: weeks.slice(i + 1).some((x) => !isOff(x)) };
}

// After a week was deleted: the classes after it move up a date, so no date is skipped.
// slot: the deleted row's { date, also }, i: where it was.
export function closeGap(weeks, i, slot) {
  const slots = weeks.map(slotOf); slots.splice(i, 0, slot);
  const pins = new Map(weeks.map((w, j) => [j < i ? j : j + 1, w]).filter(([, w]) => isOff(w)));
  lay(weeks, slots, pins, weeks.filter((w) => !isOff(w)));
}

// Date a whole term from its first class: a week apart, or in the first week's pattern where a class
// meets more than once a week. A row with two dates takes two meetings. A "no class" row keeps its
// date, and classes skip it: that day, or its whole calendar week if the class meets once a week or
// the row says it's a week or a break ("Reading week"). Undated ones are left where they are.
export function meetingsAWeek(weeks) {
  const cs = weeks.filter((w) => !isOff(w)), first = cs[0]?.date; if (!first || cs[0].also) return 1;
  let k = 1; while (cs[k]?.date && !cs[k].also && cs[k].date > cs[k - 1].date && gap(first, cs[k].date) < 7) k++;
  return k;
}
export const firstClass = (weeks) => weeks.find((w) => !isOff(w))?.date || '';
export function weekly(t) {
  const cs = t.weeks.filter((w) => !isOff(w)), first = firstClass(t.weeks); if (!first) return;
  const k = meetingsAWeek(t.weeks), offs = cs.slice(0, k).map((w) => gap(first, w.date));
  const days = new Set(), whole = new Set();
  for (const w of t.weeks) if (isOff(w) && w.date) { days.add(w.date); if (k === 1 || /week|break/i.test(w.topic || '')) whole.add(monday(w.date)); }
  let j = 0;
  const next = () => { for (;;) { const d = addDays(first, 7 * Math.floor(j / k) + offs[j % k]); j++; if (j === 1 || !(days.has(d) || whole.has(monday(d)))) return d; } };
  for (const w of cs) { w.date = next(); if (w.also) w.also = next(); }
  // In order of date; an undated row stays after the row it followed.
  let at = ''; const keyed = t.weeks.map((w) => { if (w.date) at = w.date; return [at, w]; });
  keyed.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  t.weeks.splice(0, t.weeks.length, ...keyed.map(([, w]) => w));
}

// Week numbers for the schedule: for each term, for each row { num, same }. Meetings in one calendar
// week (from Monday) share a number, same: true after the first; a row over two weeks is "3–4";
// a "no class" row has none. by: 'term' starts again each term, 'year' runs on.
export function weekNumbers(terms, by = 'term') {
  let n = 0, last = null;
  return (terms || []).map((t) => {
    if (by !== 'year') { n = 0; last = null; }
    return t.weeks.map((w) => {
      if (isOff(w)) return { num: '', same: false };
      const a = w.date ? monday(w.date) : null, same = !!a && a === last;
      if (!same) n++;
      const first = n, b = w.also ? monday(w.also) : a;
      if (w.also && b !== a) n++;
      last = b;
      return { num: first + (n > first ? '–' + n : ''), same };
    });
  });
}
