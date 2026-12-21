// Weeks of a term: what happens in them moves, adds and goes; the dates stay where they are, and a
// "no class" week (reading week, a holiday) stays on its own date while the classes flow around it.
// Every function changes the array in place.

import { iso, parseIso } from './model.js?v=2026-12-21.06';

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

// ---- a term's dates -----------------------------------------------------------------------------
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const dow = (s) => parseIso(s).getDay();
const blank = (w) => !isOff(w) && !w.topic && !w.speaker && !w.talk && !w.note && !w.tba && !(w.readings || []).length;

// What a term's rows say about its dates: { first, days: [1..5], weeks, breaks: [{ name, from, to }] }.
// time: the course's "Wed 11:30-2:30", for a term with no dates yet.
export function termOfRows(weeks, time = '') {
  const cs = weeks.filter((w) => !isOff(w) && w.date), first = cs[0]?.date || '';
  let days = [];
  if (first) {
    days = [dow(first)];
    if (!cs[0].also) for (let k = 1; cs[k] && !cs[k].also && cs[k].date > cs[k - 1].date && gap(first, cs[k].date) < 7; k++) days.push(dow(cs[k].date));
  } else days = DOW.map((d, i) => (new RegExp(`\\b${d}`, 'i').test(time) ? i : 0)).filter(Boolean);
  const breaks = weeks.filter((w) => isOff(w) && w.date).map((w) => (/week|break/i.test(w.topic || '')
    ? { name: w.topic, from: monday(w.date), to: addDays(monday(w.date), 4) } : { name: w.topic || '', from: w.date, to: w.date }));
  return { first, days: [...new Set(days)].sort(), weeks: new Set(cs.flatMap((w) => [w.date, w.also]).filter(Boolean).map(monday)).size || 12, breaks };
}

// The dated rows a term would have: [{ date, off?: name }]. A week with every meeting off isn't
// counted among the weeks; a break is noted once, on the first meeting it takes (or its first day).
export function planTerm({ first, days, weeks, breaks }) {
  if (!first || !days.length || !(weeks > 0)) return [];
  const out = [], bs = breaks.filter((b) => b.from).map((b) => ({ ...b, to: b.to && b.to >= b.from ? b.to : b.from })), noted = new Set();
  const mon = monday(first), ds = [...days].map((d) => (d + 6) % 7).sort((a, b) => a - b);
  for (let k = 0, n = 0; n < Math.min(weeks, 60) && k < 120; k++) {
    let any = false;
    for (const d of ds) {
      const date = addDays(mon, 7 * k + d); if (date < first) continue;
      const b = bs.find((y) => date >= y.from && date <= y.to);
      if (!b) { any = true; out.push({ date }); } else if (!noted.has(b)) { noted.add(b); out.push({ date, off: b.name || 'No class' }); }
    }
    if (any) n++;
  }
  for (const b of bs) if (!noted.has(b)) { let d = b.from; for (let i = 0; i < 7 && addDays(b.from, i) <= b.to; i++) if (days.includes(dow(addDays(b.from, i)))) { d = addDays(b.from, i); break; } out.push({ date: d, off: b.name || 'No class' }); }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

// Give a term those dates. What's in its classes is kept, in order (a row with two dates takes two);
// dates left over get empty rows, and classes left over stay at the end without a date (empty ones
// at the end just go). Returns { added, undated }.
export function applyPlan(weeks, plan) {
  const slots = plan.filter((p) => !p.off).map((p) => p.date), olds = weeks.filter(isOff), cs = weeks.filter((w) => !isOff(w));
  const need = () => cs.reduce((n, w) => n + (w.also ? 2 : 1), 0);
  while (cs.length && need() > slots.length && blank(cs.at(-1))) cs.pop();
  let j = 0, undated = 0;
  for (const w of cs) {
    w.date = slots[j++] || ''; if (!w.date) undated++;
    if (w.also) { const d = w.date && slots[j++]; if (d) w.also = d; else delete w.also; }
  }
  const added = Math.max(0, slots.length - j);
  for (; j < slots.length; j++) cs.push({ date: slots[j], kind: 'class', topic: '', readings: [] });
  const offs = plan.filter((p) => p.off).map((p) => {
    const k = olds.findIndex((w) => (w.topic || 'No class') === p.off), w = k < 0 ? { kind: 'off', topic: p.off } : olds.splice(k, 1)[0];
    w.date = p.date; delete w.also; return w;
  });
  const key = (w) => w.date || '9999';
  weeks.splice(0, weeks.length, ...[...cs, ...offs].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)));
  return { added, undated };
}

// Which row each due date is under: the last dated one on or before it. dues: [{ date, … }] ->
// for each term, for each row, the dues there.
export function dueRows(terms, dues) {
  const out = (terms || []).map((t) => t.weeks.map(() => []));
  for (const d of dues) { const at = dueRow(terms, d.date); if (at) out[at[0]][at[1]].push(d); }
  return out;
}
export function dueRow(terms, date) {
  let at = null, best = '';
  (terms || []).forEach((t, ti) => t.weeks.forEach((w, wi) => { if (w.date && w.date <= date && w.date >= best) { best = w.date; at = [ti, wi]; } }));
  return at;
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
