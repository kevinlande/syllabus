// Looking a work up online, at Crossref (free, no account): only when a DOI is typed or "Find it
// online" is chosen, and only that DOI or reference is sent.

const API = 'https://api.crossref.org/works';
const text = (s) => String(s || '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();

export function readingOfWork(w) {
  const l = (w.author?.length ? w.author : w.editor || []).map((a) => text(a.family || a.name)).filter(Boolean), t = text(w.title?.[0]);
  const y = (w.issued?.['date-parts'] || w.published?.['date-parts'])?.[0]?.[0];
  const j = text(w['container-title']?.[0] || w.publisher);
  return { a: (l.length > 2 ? l[0] + ' et al.' : l.join(' & ')) || j || 'Anon.', ...(l.length > 1 ? { al: l.slice(0, -1).join(', ') + ' & ' + l.at(-1) } : {}), t, y: y || 'n.d.', ...(j ? { j } : {}), ...(w.DOI ? { doi: w.DOI } : {}) };
}
async function ask(url, none) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.timeout(15000) }); } catch { throw new Error('Couldn’t reach Crossref to look it up. Check the connection.'); }
  if (res.status === 404) throw new Error(none);
  if (!res.ok) throw new Error('Crossref isn’t answering just now.');
  return (await res.json()).message;
}
export const byDoi = async (doi) => readingOfWork(await ask(`${API}/${encodeURIComponent(doi)}`, 'No work found with that DOI.'));
export async function findOnline(q) {
  const m = await ask(`${API}?rows=5&select=DOI,title,author,editor,issued,container-title,publisher&query.bibliographic=${encodeURIComponent(q.slice(0, 400))}`, 'Nothing found.');
  return (m.items || []).filter((w) => w.title?.[0]).map(readingOfWork);
}
