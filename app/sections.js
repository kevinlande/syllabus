// The sections in the sidebar: what's under what, and moving them.
// A syllabus keeps its sections in one list, in the order they print. The sidebar shows the
// assignments' instructions under the assignment table, wherever in the list they are.

export const nameOfSection = (x) => (x.kind === 'header' ? 'Course and instructor' : x.title || 'Untitled');

// { asg: the table the instructions are shown under (or none), kids: them, top: every other section }
export function treeOf(s) {
  const asg = s.sections.find((x) => x.kind === 'assignments') || null;
  const kids = asg ? s.sections.filter((x) => x.kind === 'assignment') : [];
  return { asg, kids, top: s.sections.filter((x) => !kids.includes(x)) };
}
const isKid = (s, x) => treeOf(s).kids.includes(x);

// Puts a section before or after another, of the same kind of row. The header stays first.
// Returns whether anything moved.
export function placeSection(s, id, target, after) {
  const A = s.sections, x = A.find((y) => y.id === id), t = A.find((y) => y.id === target);
  if (!x || !t || x === t || x.kind === 'header' || (t.kind === 'header' && !after) || isKid(s, x) !== isKid(s, t)) return false;
  const was = A.map((y) => y.id).join('\n');
  A.splice(A.indexOf(x), 1); A.splice(A.indexOf(t) + (after ? 1 : 0), 0, x);
  return A.map((y) => y.id).join('\n') !== was;
}

// One place up (-1) or down (1) in its part of the sidebar. The last section goes down once more, past
// the instructions, when those print after it: 'end' says so, as the sidebar looks the same.
export function stepSection(s, id, by) {
  const { top, kids } = treeOf(s), x = s.sections.find((y) => y.id === id), row = kids.includes(x) ? kids : top;
  const i = row.indexOf(x), t = row[i + by];
  if (x.kind === 'header') return false;
  if (t) return placeSection(s, id, t.id, by > 0);
  if (by > 0 && row === top && kids.length && s.sections.indexOf(kids.at(-1)) > s.sections.indexOf(x)) { s.sections.splice(s.sections.indexOf(x), 1); s.sections.push(x); return 'end'; }
  return false;
}
export function canStep(s, id, by) { return !!stepSection({ sections: [...s.sections] }, id, by); }

// Where a new section goes: after the one that's open; instructions after the other instructions.
export function addSection(s, x, cur) {
  const A = s.sections, { asg, kids } = treeOf(s);
  let at = A.findIndex((y) => y.id === cur);
  if (x.kind === 'assignment') at = kids.length ? A.indexOf(kids.at(-1)) : A.length - 1;
  else if (kids.includes(A[at])) at = A.indexOf(asg);
  A.splice(at + 1, 0, x);
}
