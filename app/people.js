// Who teaches the course and when it meets. The first of each is kept where it always was
// (offering.instructor, offering.meetings); any others follow in offering.people and offering.meets:
//   a person   { name, role ('' : Instructor), email, office }
//   a meeting  { kind ('' : Class), time, room }
//   peopleOf(o), meetsOf(o)    all of them, first one first, without those left blank
// (Their form is in whoform.js.)

export const ROLES = ['Instructor', 'Teaching assistant', 'Lab instructor', 'Course coordinator', 'Librarian'];
export const KINDS = ['Class', 'Lecture', 'Lab', 'Tutorial', 'Seminar', 'Studio', 'Drop-in hours'];
export const SETS = { people: ['instructor', 'people'], meets: ['meetings', 'meets'] };
export const filled = (v) => !!String(v ?? '').trim();

export const all = (o, set) => { const [a, b] = SETS[set]; return [o[a] || {}, ...(o[b] || [])]; };
export const keep = (o, set, l) => { const [a, b] = SETS[set]; o[a] = l[0] || {}; if (l.length > 1) o[b] = l.slice(1); else delete o[b]; };
export const peopleOf = (o) => all(o, 'people').filter((p) => [p.name, p.email, p.office].some(filled));
export const meetsOf = (o) => all(o, 'meets').filter((m) => [m.time, m.room].some(filled));
export const roleOf = (p) => (p.role || '').trim() || 'Instructor';
export const kindOf = (m) => (m.kind || '').trim() || 'Class';
export const manyWho = (o) => peopleOf(o).length > 1 || meetsOf(o).length > 1;
// The names for the foot of a page: those teaching it, not every assistant.
export const teachers = (o) => { const l = peopleOf(o).filter((p) => filled(p.name)), t = l.filter((p) => /instructor|professor|lecturer/i.test(roleOf(p)) && !/lab/i.test(roleOf(p))); return (t.length ? t : l.slice(0, 1)).map((p) => p.name).join(', '); };
