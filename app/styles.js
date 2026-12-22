// The styles a syllabus can have, printed (styles.css, render.js) and as a website (sitestyles.js,
// site.js), and the colours: two separate choices.
//   S.options.style   a style's id ('' or missing: Standard); S.options.color a colour's id ('' : the style's own)
//   site.style        '' the same as the printed syllabus, or a style's id ('standard' too)
//   site.color        '' the same as the printed syllabus, 'own' the style's own, or a colour's id

// Each colour: on white, its tint; and the same two for a dark website. (All 4.5:1 or better: test/run.mjs.)
export const COLORS = {
  blue: { name: 'Blue', c: '#1a5fa8', soft: '#eaf1f9', dark: '#8dbdf0', darkSoft: '#172637' },
  ochre: { name: 'Ochre', c: '#85621a', soft: '#f6efdd', dark: '#dcb867', darkSoft: '#2e2512' },
  crimson: { name: 'Crimson', c: '#9b2335', soft: '#f9ebec', dark: '#f09aa5', darkSoft: '#36191d' },
  pine: { name: 'Pine', c: '#24614a', soft: '#e8f1ec', dark: '#8fd0b3', darkSoft: '#162a21' },
  plum: { name: 'Plum', c: '#6a3d7c', soft: '#f3ecf6', dark: '#d2a9e2', darkSoft: '#2a1b31' },
  black: { name: 'Black', c: '#1c1c1c', soft: '#f0f0ee', dark: '#e6e4df', darkSoft: '#2a2927' },
};
export const LAYOUTS = [['', 'Two columns'], ['compact', 'Compact'], ['classic', 'Classic, one column']];
// layouts: the ones it can have (the first is its usual one); web: its website's own colour, where that differs.
export const STYLES = [
  { id: 'standard', name: 'Standard', about: 'Garamond, two columns, ruled headings.', color: 'blue', web: 'ochre', layouts: ['', 'compact', 'classic'], fonts: [] },
  { id: 'quarto', name: 'Quarto', about: 'Like a well-made book: one column, italic headings, hardly any colour. Runs longer.', color: 'crimson', layouts: ['classic'], fonts: ['newsreader'] },
  { id: 'timetable', name: 'Timetable', about: 'Strong rules, heavy headings and big dates, so a week is quick to find.', color: 'crimson', layouts: ['', 'compact', 'classic'], fonts: ['archivo'] },
  { id: 'masthead', name: 'Masthead', about: 'A band of colour across the top, a tinted box for the grades, a striped schedule.', color: 'pine', layouts: ['', 'compact', 'classic'], fonts: ['figtree'] },
  { id: 'sidebar', name: 'Sidebar', about: 'Contact, times and grades down a tinted column, the text beside them.', color: 'ochre', layouts: ['', 'compact'], fonts: ['sourcesans', 'newsreader'] },
  { id: 'large', name: 'Large print', about: 'For easy reading: large type made for legibility, one column. Many more pages.', color: 'blue', layouts: ['classic'], fonts: ['atkinson'] },
];
export const styleOf = (id) => STYLES.find((x) => x.id === id) || STYLES[0];

// The printed page's look: its style, colour and layout, each one that exists and goes with the others.
export function lookOf(options = {}) {
  const style = styleOf(options.style), color = COLORS[options.color] ? options.color : style.color;
  const layout = style.layouts.includes(options.layout || '') ? options.layout || '' : style.layouts[0];
  return { style, color, layout };
}
// The website's: its own choices, else the printed page's.
export function siteLook(options = {}, site = {}) {
  const style = styleOf(site.style || options.style), pick = site.color === 'own' ? '' : site.color || options.color;
  return { style, color: COLORS[pick] ? pick : style.web || style.color };
}
