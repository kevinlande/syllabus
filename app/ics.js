// The course's calendar (course.ics, on the website): each class as an event at its time, and each
// assignment's due date as an all-day one, to open in or subscribe to from any calendar app.
//   readTimes('Wed 11:30-2:30 pm') -> { from: [11, 30], to: [14, 30] }, or null when there isn't
//     exactly one time in it (the classes are all-day events then)
//   courseIcs(S, events, tz) -> the file's text; the same syllabus always gives the same text, so
//     the website isn't out of date just because a day has passed

import { plain, parseIso } from './model.js?v=2026-12-23.03';
import { meetsOf } from './people.js?v=2026-12-23.03';

const T = /(\d{1,2})(?:[:.](\d\d))?\s*([ap])?\.?(?:m\b\.?)?\s*(?:-|–|—|\bto\b|\buntil\b)\s*(\d{1,2})(?:[:.](\d\d))?\s*([ap])?\.?(?:m\b)?/gi;
export function readTimes(text) {
  const all = [...String(text || '').matchAll(T)];
  if (all.length !== 1) return null;
  const [, h1, m1, a1, h2, m2, a2] = all[0], n = (h, a) => (a ? (+h % 12) + (/p/i.test(a) ? 12 : 0) : +h);
  if (+h1 > 23 || +h2 > 23 || +(m1 || 0) > 59 || +(m2 || 0) > 59) return null;
  // (with no am or pm: 1 to 7 are afternoon, as classes are)
  let e = a2 ? n(h2, a2) : +h2 >= 1 && +h2 <= 7 && +h1 < 13 ? +h2 + 12 : +h2, s = n(h1, a1);
  if (!a1 && s < 13) {
    if (a2) { const same = n(h1, a2); s = same * 60 + +(m1 || 0) < e * 60 + +(m2 || 0) ? same : n(h1, /p/i.test(a2) ? 'a' : 'p'); }
    else if (s >= 1 && s <= 7) s += 12;
  }
  if (!a2 && e <= s && e < 12) e += 12;
  const from = [s, +(m1 || 0)], to = [e, +(m2 || 0)];
  return s * 60 + from[1] < e * 60 + to[1] ? { from, to } : null;
}
export const sayTimes = (t) => { const f = ([h, m]) => `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'am' : 'pm'}`; return `${f(t.from)} to ${f(t.to)}`; };

// The weekdays named in "Tue & Thu 10-11:15", "MWF 9-10": [2, 4], [1, 3, 5].
const SHORT = { MWF: [1, 3, 5], MW: [1, 3], WF: [3, 5], MF: [1, 5], TTH: [2, 4], TUTH: [2, 4], 'T/TH': [2, 4], TR: [2, 4] };
export function daysIn(text) {
  const t = String(text || ''), l = [...t.matchAll(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/gi)].map((m) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(m[1].toLowerCase()));
  return l.length ? [...new Set(l)] : SHORT[/^\s*([A-Za-z/]+)/.exec(t)?.[1].toUpperCase()] || [];
}
// The meeting a class on this date is: the one on that weekday, or the first (null: none given).
export function meetingOn(S, date) {
  const l = meetsOf(S.offering).filter((m) => !/hours/i.test(m.kind || '')), d = parseIso(date).getDay();
  return (l.length > 1 && l.find((m) => daysIn(m.time).includes(d))) || l[0] || null;
}

// A day and time where the course is, in UTC ("20260914T153000Z").
export function utcOf(date, [h, m], tz) {
  const want = Date.parse(`${date}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
  const there = (t) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date(t)).map((x) => [x.type, +x.value])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  let t = want - (there(want) - want); t = want - (there(t) - t);   // (twice: the day the clocks change)
  return new Date(t).toISOString().replace(/[-:]|\.\d+/g, '');
}
const day = (d) => d.replace(/-/g, '');
const next = (d) => new Date(Date.parse(d + 'T12:00:00Z') + 864e5).toISOString().slice(0, 10);
const txt = (s) => plain(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
// Lines of at most 75 bytes, carried on after a space, and never cut inside a character.
const fold = (l) => { const out = []; let cur = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; } cur += c; n += b; } out.push(cur); return out.join('\r\n '); };

// events: [{ id, date, title, text?, place?, timed? }]
export function courseIcs(S, events, tz) {
  const code = plain(S.course.code || S.course.title || 'Course');
  const slug = (code + '-' + plain(S.offering.term || '')).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
  const stamp = day(/^\d{4}-\d\d-\d\d$/.test(S.dated || '') ? S.dated : '2026-01-01') + 'T000000Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Syllabus//Course calendar//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + txt([code, plain(S.offering.term || '')].filter(Boolean).join(', '))];
  for (const e of events) {
    const t = e.timed && readTimes(meetingOn(S, e.date)?.time);
    L.push('BEGIN:VEVENT', `UID:${e.id}@${slug}.syllabus`, 'DTSTAMP:' + stamp);
    if (t) L.push('DTSTART:' + utcOf(e.date, t.from, tz), 'DTEND:' + utcOf(e.date, t.to, tz));
    else L.push('DTSTART;VALUE=DATE:' + day(e.date), 'DTEND;VALUE=DATE:' + day(next(e.date)), 'TRANSP:TRANSPARENT');
    L.push('SUMMARY:' + txt(e.title));
    if (e.place) L.push('LOCATION:' + txt(e.place));
    if (e.text) L.push('DESCRIPTION:' + txt(e.text));
    L.push('END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}
