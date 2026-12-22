// Publishing the course website to GitHub Pages, from the browser, with a token kept only in this
// browser (docs/website-plan.md, stage 2). Every publish is ONE commit, made with GitHub's Git Data
// API (a tree on top of the branch's, a commit, the branch moved to it), so the site is never
// half updated, and a publish that changes nothing makes no commit.
//
// gh (kept with the offering, S.offering.site.gh) = { repo: 'owner/name', folder: 'cogs4901/2026-27',
//   domain: 'teaching.example.com' | '', newest: true (also at the course's folder, cogs4901/),
//   published: { at, hash, files: [paths written last time], url } | null }
// All calls take fetchFn, so the tests can stand in for GitHub.

const API = 'https://api.github.com';
export const repoOk = (r) => /^[\w.-]+\/[\w.-]+$/.test(String(r || '').trim());
export const cleanFolder = (f) => String(f || '').trim().replace(/\\/g, '/').split('/').map((p) => p.trim().replace(/[^\w.-]+/g, '-')).filter((p) => p && p !== '.' && p !== '..').join('/');

// A file is text, or an image: { b64 }, its name made from its content (site.js).
// A short hash of the site's files (to tell when the website is behind the syllabus).
export function siteHash(files) {
  let h = 0x811c9dc5;
  for (const k of Object.keys(files).sort()) { const s = k + '\0' + (typeof files[k] === 'string' ? files[k] : files[k].id || '') + '\0'; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } }
  return h.toString(36);
}

// Where the site will be: its own address if it has one, else GitHub's.
export function siteUrl(gh) {
  const f = cleanFolder(gh.folder), [o, r] = String(gh.repo || '').trim().split('/');
  if (!o || !r) return '';
  const dom = String(gh.domain || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  const root = dom ? `https://${dom}/` : `https://${o.toLowerCase()}.github.io/${r.toLowerCase() === o.toLowerCase() + '.github.io' ? '' : r + '/'}`;
  return root + (f ? f + '/' : '');
}

class GhError extends Error { constructor(msg, status) { super(msg); this.status = status; } }
function why(status, what) {
  if (status === 401) return 'GitHub didn’t accept the token. It may have expired: make a new one.';
  if (status === 403) return `GitHub said the token can’t ${what}. Check the token’s permissions (Contents and Pages: read and write).`;
  if (status === 404) return 'GitHub couldn’t find the repository. Check its name, and that the token can see it.';
  if (status === 409) return 'The repository is empty.';
  if (status === 422) return `GitHub couldn’t ${what} (it answered 422).`;
  return `GitHub answered ${status} when asked to ${what}.`;
}
function client(token, fetchFn = fetch) {
  const head = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
  const call = async (method, path, body, what) => {
    const r = await fetchFn(API + path, { method, headers: body ? { ...head, 'Content-Type': 'application/json' } : head, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    if (!r.ok) throw new GhError(why(r.status, what), r.status);
    return r.status === 204 ? null : r.json();
  };
  return { get: (p, w) => call('GET', p, null, w), post: (p, b, w) => call('POST', p, b, w), put: (p, b, w) => call('PUT', p, b, w), patch: (p, b, w) => call('PATCH', p, b, w) };
}

// The repository and its Pages, as they are. -> { exists, branch, pages: { url, cname } | null, owner }
export async function checkRepo(token, repo, fetchFn) {
  const gh = client(token, fetchFn);
  let info;
  try { info = await gh.get(`/repos/${repo}`, 'read the repository'); }
  catch (e) { if (e.status === 404) return { exists: false }; throw e; }
  let pages = null;
  try { const p = await gh.get(`/repos/${repo}/pages`, 'read its Pages settings'); pages = { url: p.html_url, cname: p.cname || '' }; }
  catch (e) { if (e.status !== 404) throw e; }
  return { exists: true, branch: info.default_branch || 'main', pages, private: !!info.private };
}

// A new public repository of the token's owner, with a first commit (so there's a branch).
export async function createRepo(token, repo, fetchFn) {
  const gh = client(token, fetchFn), name = repo.split('/')[1];
  await gh.post('/user/repos', { name, description: 'Course websites, made with Syllabus', has_issues: false, has_wiki: false, auto_init: true }, 'create the repository');
}

// GitHub Pages on, serving the branch's root; and its own address, if it has one.
export async function setupPages(token, repo, branch, domain, fetchFn) {
  const gh = client(token, fetchFn);
  let pages = null;
  try { pages = await gh.get(`/repos/${repo}/pages`, 'read its Pages settings'); }
  catch (e) { if (e.status !== 404) throw e; }
  if (!pages) pages = await gh.post(`/repos/${repo}/pages`, { build_type: 'legacy', source: { branch, path: '/' } }, 'turn on GitHub Pages');
  const want = String(domain || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  if (want && (pages.cname || '') !== want) await gh.put(`/repos/${repo}/pages`, { cname: want, source: { branch, path: '/' } }, 'set its own address');
}

// Write files (path -> text, inside the folder) and remove `gone` (paths in the folder), in one
// commit. -> { commit: sha | null (nothing changed), written: [full paths] }
export async function commitFiles(token, repo, folder, files, gone, message, fetchFn) {
  const gh = client(token, fetchFn), f = cleanFolder(folder), at = (p) => (f ? f + '/' : '') + p;
  const info = await gh.get(`/repos/${repo}`, 'read the repository');
  const branch = info.default_branch || 'main';
  const ref = await gh.get(`/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}`, 'read the branch');
  const parent = await gh.get(`/repos/${repo}/git/commits/${ref.object.sha}`, 'read the last commit');
  // (only remove what's there: GitHub refuses to remove a path that isn't)
  const have = new Set();
  const pics = Object.keys(files).filter((p) => typeof files[p] !== 'string');
  if (gone.length || pics.length) {
    const t = await gh.get(`/repos/${repo}/git/trees/${parent.tree.sha}?recursive=1`, 'list its files');
    for (const x of t.tree) if (x.type === 'blob') have.add(x.path);
  }
  // (an image already there is the same image, by its name: not sent again. The PDF keeps one name, so it is.)
  const sent = [];
  for (const p of pics) if (files[p].again || !have.has(at(p))) sent.push({ path: at(p), mode: '100644', type: 'blob', sha: (await gh.post(`/repos/${repo}/git/blobs`, { content: files[p].b64, encoding: 'base64' }, 'write an image')).sha });
  const tree = [
    ...Object.entries(files).filter(([, c]) => typeof c === 'string').map(([p, content]) => ({ path: at(p), mode: '100644', type: 'blob', content })),
    ...sent,
    ...gone.map(at).filter((p) => have.has(p) && !(p.slice(f ? f.length + 1 : 0) in files)).map((path) => ({ path, mode: '100644', type: 'blob', sha: null })),
  ];
  const nt = await gh.post(`/repos/${repo}/git/trees`, { base_tree: parent.tree.sha, tree }, 'write the files');
  if (nt.sha === parent.tree.sha) return { commit: null, written: [] };
  const c = await gh.post(`/repos/${repo}/git/commits`, { message, tree: nt.sha, parents: [ref.object.sha] }, 'make the commit');
  await gh.patch(`/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: c.sha }, 'move the branch');
  return { commit: c.sha, written: Object.keys(files).map(at) };
}

// A page at the course's folder that goes to the newest year: cogs4901/index.html -> 2026-27/.
export function redirectPage(target, title) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=${esc(target)}">
<link rel="canonical" href="${esc(target)}">
<title>${esc(title)}</title>
</head>
<body>
<p><a href="${esc(target)}">${esc(title)}</a></p>
</body>
</html>
`;
}

// Publish the site: the folder's files in one commit, the newest-year page beside it if wanted,
// and pages the last publish wrote that are gone now removed.
// -> { url, published: { at, hash, files, url }, same: bool }
export async function publishSite({ token, gh, files, title, fetchFn = fetch, now = new Date() }) {
  if (!repoOk(gh.repo)) throw new Error('Give the repository as owner/name, for example you/teaching.');
  const folder = cleanFolder(gh.folder);
  if (!folder) throw new Error('Give the website a folder, for example cogs4901/2026-27.');
  const out = { ...files };
  const parts = folder.split('/');
  let up = null;
  if (gh.newest && parts.length > 1) up = { path: parts.slice(0, -1).join('/') + '/index.html', text: redirectPage(parts.at(-1) + '/', title) };
  const before = gh.published?.files || [];
  const gone = before.filter((p) => !(p in out));
  // (the newest-year page sits outside the folder: written with the root as its folder)
  const r = await commitFiles(token, gh.repo, '', { ...Object.fromEntries(Object.entries(out).map(([p, t]) => [folder + '/' + p, t])), ...(up ? { [up.path]: up.text } : {}) },
    gone.map((p) => folder + '/' + p), `Syllabus: ${title}`, fetchFn);
  const url = siteUrl(gh);
  return { same: !r.commit, url, published: { at: now.toISOString(), hash: siteHash(files), files: Object.keys(files), url } };
}

// Take the site down: its files removed (the rest of the repository left alone), in one commit.
export async function takeDown({ token, gh, fetchFn = fetch }) {
  const folder = cleanFolder(gh.folder), files = gh.published?.files || [];
  if (!files.length) return;
  // (and the course folder's page that goes to it, if it does)
  const parts = folder.split('/'), up = gh.newest && parts.length > 1 ? parts.slice(0, -1).join('/') + '/index.html' : null;
  await commitFiles(token, gh.repo, '', {}, [...files.map((p) => folder + '/' + p), ...(up ? [up] : [])], 'Syllabus: take the website down', fetchFn);
}
