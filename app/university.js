// "Your university": what a new syllabus starts with, so nothing assumes York. Asked for on the first
// page, changed under the course's menu, and kept beside your policies (policylib.js: library.uni).
//   { name, scale: [[grade, range, meaning]] | null, proxy }
// A syllabus made before it, or by someone else, keeps what it has.
//   uniOf(name)     the built-in one by that name, or null
//   proxyOf(S)      the library's sign-in address for this syllabus: its own, else its university's
//   lmsOf(address)  the course system an address is on ("eClass", "Canvas", …), or ''

export const YORK_SCALE = [['A+', '90–100', 'Exceptional'], ['A', '80–89', 'Excellent'], ['B+', '75–79', 'Very Good'], ['B', '70–74', 'Good'],
  ['C+', '65–69', 'Competent'], ['C', '60–64', 'Fairly Competent'], ['D+', '55–59', 'Passing'], ['D', '50–54', 'Marginally Passing'],
  ['E', '40–49', 'Marginally Failing'], ['F', '0–39', 'Failing']];
export const SCALES = [
  ['york', 'York University’s', YORK_SCALE],
  ['plusminus', 'A to F, with + and −', [['A', '93–100', ''], ['A−', '90–92', ''], ['B+', '87–89', ''], ['B', '83–86', ''], ['B−', '80–82', ''], ['C+', '77–79', ''], ['C', '73–76', ''], ['C−', '70–72', ''], ['D+', '67–69', ''], ['D', '63–66', ''], ['D−', '60–62', ''], ['F', '0–59', '']]],
  ['letters', 'A to F, by tens', [['A', '90–100', ''], ['B', '80–89', ''], ['C', '70–79', ''], ['D', '60–69', ''], ['F', '0–59', '']]],
];
export const scaleRows = (k) => (SCALES.find((x) => x[0] === k)?.[2] || []).map((r) => [...r]);

// The library sign-in addresses were each checked to answer (2026-12-21); one that isn't here can be typed in.
const P = (h) => `https://${h}/login?url=`;
export const UNIS = [
  ['York University', P('ezproxy.library.yorku.ca'), /(?<!\bnew )\byork\s+univ|\byorku\b/i],
  ['University of Toronto', P('myaccess.library.utoronto.ca'), /univ\w*\.? of toronto|\bu ?of ?t\b/i],
  ['Toronto Metropolitan University', P('ezproxy.lib.torontomu.ca'), /toronto metropolitan|\btmu\b/i],
  ['McMaster University', P('libaccess.lib.mcmaster.ca'), /mcmaster/i],
  ['Queen’s University', P('proxy.queensu.ca'), /^queen.?s univ(?!.*belfast)/i],
  ['Western University', P('proxy1.lib.uwo.ca'), /^western univ|univ\w* of western ontario/i],
  ['University of Waterloo', P('proxy.lib.uwaterloo.ca'), /univ\w* of waterloo/i],
  ['Carleton University', P('proxy.library.carleton.ca'), /carleton univ/i],
  ['McGill University', P('proxy.library.mcgill.ca'), /mcgill/i],
  ['Concordia University', P('lib-ezproxy.concordia.ca'), /^concordia univ/i],
  ['Dalhousie University', P('ezproxy.library.dal.ca'), /dalhousie/i],
  ['University of Alberta', P('login.ezproxy.library.ualberta.ca'), /univ\w* of alberta/i],
  ['University of Calgary', P('ezproxy.lib.ucalgary.ca'), /univ\w* of calgary/i],
  ['Simon Fraser University', P('proxy.lib.sfu.ca'), /simon fraser/i],
].map(([name, proxy, re]) => ({ name, proxy, re, scale: /York/.test(name) ? 'york' : '' }));

export const uniOf = (name) => { const n = String(name || '').trim(); return n ? UNIS.find((u) => u.name.toLowerCase() === n.toLowerCase()) || UNIS.find((u) => u.re.test(n)) || null : null; };
export const proxyOf = (S) => S.offering.site?.proxy ?? uniOf(S.course.institution)?.proxy ?? '';
export const proxyOk = (p) => !p || /^https:\/\/[^\s"<>]+$/i.test(p);

const LMS = [[/\beclass\./i, 'eClass'], [/quercus\./i, 'Quercus'], [/canvas\.|\.instructure\.com/i, 'Canvas'], [/brightspace|\bd2l\.|\/d2l\//i, 'Brightspace'], [/blackboard/i, 'Blackboard'], [/moodle/i, 'Moodle']];
export const lmsOf = (u) => LMS.find(([re]) => re.test(u || ''))?.[1] || '';

// The setting, put right: what's missing comes from the built-in one by its name.
export function fixUni(u) {
  if (!u || typeof u !== 'object' || !String(u.name || '').trim()) return null;
  const known = uniOf(u.name), rows = Array.isArray(u.scale) ? u.scale.filter((r) => Array.isArray(r) && r[0]).map((r) => [0, 1, 2].map((i) => String(r[i] ?? ''))) : null;
  return { name: String(u.name).trim(), scale: rows?.length ? rows : known?.scale ? scaleRows(known.scale) : null, proxy: typeof u.proxy === 'string' && proxyOk(u.proxy) ? u.proxy : known?.proxy || '' };
}
