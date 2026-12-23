// Dropbox sign-in and files, adapted from Vita (vita/app/dropbox.js). Syllabus signs in with Linden's
// Dropbox app (config.js), as it does with Linden's Google client: that app may see the whole
// Dropbox, which is how the Linden library and its PDFs can be read. Syllabus itself writes only in
// the folder "Syllabi" (storage-dropbox.js), and asks for no more than reading and writing files.
// Sign-in is OAuth with PKCE, no secret: it leaves for Dropbox's page and comes back here with a
// code; from then on a refresh token, kept in this browser, renews it with no tap needed.
import { store } from './google.js?v=2026-12-23.08';

export const SAYS_LINDEN_DBX = 'Dropbox will say “Linden”, and ask about all your files: Syllabus shares Linden’s sign-in, to find your Linden library. It changes only its own “Syllabi” folder.';
const SCOPES = 'account_info.read files.metadata.read files.content.read files.content.write';
// Offered? To everyone once dropboxOpen is set (config.js); until then only in a browser that has
// opened Syllabus with ?dropbox, or already keeps its syllabi there.
export function dropboxOffered(config = {}, search = '') {
  if (!config.dropboxKey) return false;
  if (new URLSearchParams(search).has('dropbox')) store.set('dbx.try', true);
  return !!config.dropboxOpen || store.get('dropbox', false) === true || store.get('dbx.try', false) === true;
}

const API = 'https://api.dropboxapi.com/2/', CONTENT = 'https://content.dropboxapi.com/2/';
const TOKEN_URL = 'https://api.dropboxapi.com/oauth2/token';
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------ sign-in */
// onNeed(message | null): a sign-in is needed (say so, and call ask() from a tap), or no longer.
export function makeDropboxAuth({ appKey, onNeed }) {
  const HERE = location.origin + location.pathname.replace(/index\.html$/, '');
  let t = store.get('dbx.token', null), email = store.get('dbx.email', ''), root = store.get('dbx.root', null), waiters = [], renewing = null;
  const keep = (next) => { t = next; store.set('dbx.token', t); };
  const valid = () => !!t && !!t.access && t.expires > Date.now() + 60000;

  async function tokenCall(params) {
    let r;
    try { r = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams({ client_id: appKey, ...params }) }); }
    catch (e) { throw Object.assign(new Error('Dropbox can’t be reached just now.'), { offline: true }); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error('Dropbox didn’t sign you in (' + (j.error_description || j.error || r.status) + ').'), { status: r.status, signedOut: j.error === 'invalid_grant' });
    keep({ access: j.access_token, expires: Date.now() + (+j.expires_in || 14400) * 1000, refresh: j.refresh_token || (t && t.refresh) });
    return t.access;
  }
  function settle() { onNeed(null); const w = waiters; waiters = []; w.forEach((f) => f(t.access)); }
  async function whoAmI() {
    try {
      const r = await fetch(API + 'users/get_current_account', { method: 'POST', headers: { Authorization: 'Bearer ' + t.access, 'Content-Type': 'application/json' }, body: 'null' });
      const j = r.ok ? await r.json() : {};
      if (j.email) { email = j.email; store.set('dbx.email', email); }
      // (A team's shared space, where a Linden library may be: named in each request for it.)
      const i = j.root_info || {}; root = i.root_namespace_id && i.root_namespace_id !== i.home_namespace_id ? i.root_namespace_id : null; store.set('dbx.root', root);
    } catch (e) { /* only to show who's signed in */ }
  }

  // Off to Dropbox's page: in this window, or (aside) in one of its own, so what's open here stays.
  async function ask({ aside = false, another = false } = {}) {
    if (!navigator.onLine) { onNeed('You’re offline. Tap to try again when you’re back online.'); return; }
    const w = aside ? window.open('', '_blank') : null;   // (opened at once: later than the tap, browsers block it)
    if (aside && !w) { onNeed('The Dropbox window didn’t open. Let this site open windows, then tap to try again.'); return; }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(12)));
    store.set('dbx.signin', { verifier, state, aside });
    const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
    const url = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({ client_id: appKey, response_type: 'code', code_challenge: challenge, code_challenge_method: 'S256',
      redirect_uri: HERE, token_access_type: 'offline', scope: SCOPES, state, ...(another ? { force_reauthentication: 'true' } : {}) });
    (w || window).location.href = url;
  }
  // Back from Dropbox's page, its answer in the address (taken out at once).
  // -> null (not a return), or { ok, aside, error }.
  async function comeBack() {
    const q = new URLSearchParams(location.search), was = store.get('dbx.signin', null), code = q.get('code'), err = q.get('error_description') || q.get('error');
    if (!q.get('state') || (!code && !err)) return null;
    history.replaceState(null, '', HERE);
    if (!was || was.state !== q.get('state')) return { ok: false, error: 'Dropbox didn’t finish signing you in.' };
    store.set('dbx.signin', null);
    if (err) return { ok: false, aside: was.aside, error: q.get('error') === 'access_denied' ? 'Dropbox sign-in was closed.' : 'Dropbox didn’t sign you in (' + err + ').' };
    try { await tokenCall({ grant_type: 'authorization_code', code, code_verifier: was.verifier, redirect_uri: HERE }); await whoAmI(); return { ok: true, aside: was.aside }; }
    catch (e) { return { ok: false, aside: was.aside, error: e.message }; }
  }
  // Signed in (or renewed) in another window: used here too.
  window.addEventListener('storage', (e) => {
    if (e.key !== 'syllabus.dbx.token' || !e.newValue) return;
    t = store.get('dbx.token', null); email = store.get('dbx.email', email); root = store.get('dbx.root', null);
    if (valid() && waiters.length) settle();
  });

  async function getToken(fresh) {
    const kept = store.get('dbx.token', null);
    if (kept && (!t || kept.expires > t.expires)) { fresh = fresh && t && kept.access === t.access; t = kept; }
    if (!fresh && valid()) return t.access;
    const signIn = (msg) => new Promise((resolve) => { waiters.push(resolve); onNeed(msg); });
    if (!t || !t.refresh) return signIn('Sign in with Dropbox to open your syllabi');
    if (!renewing) renewing = tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh }).finally(() => { renewing = null; });
    try { return await renewing; }
    catch (e) {
      if (!e.signedOut) throw e;
      keep(null); return signIn('Dropbox has signed Syllabus out. Tap to sign in again.');
    }
  }
  async function signOut() {
    const old = t; keep(null); email = ''; root = null; store.set('dbx.email', null); store.set('dbx.root', null);
    if (old && old.access) try { await fetch(API + 'auth/token/revoke', { method: 'POST', headers: { Authorization: 'Bearer ' + old.access } }); } catch (e) { /* forgotten here anyway */ }
  }
  return { getToken, ask, comeBack, signOut, get email() { return email; }, get root() { return root; }, get signedIn() { return !!t; } };
}

/* -------------------------------------------------------------- files */
// (Dropbox-API-Arg is a header: ASCII only, the rest escaped.)
const headerJson = (v) => JSON.stringify(v).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const fileOf = (m) => ({ id: m.id, name: m.name, path: m.path_display || m.path_lower, rev: m.rev, when: m.server_modified, folder: m['.tag'] === 'folder' });

// whole: with a team's shared space in view too (for Linden's library); else the person's own Dropbox.
// Errors carry .status: 404 not there, 412 changed or in the way; and .summary, Dropbox's word for it.
export function makeDropbox(auth, fetchFn = (...a) => fetch(...a), pause = wait, whole = false) {
  async function call(url, init) {
    let fresh = false;
    for (let tries = 0; ; tries++) {
      const token = await auth.getToken(fresh);
      let r;
      try { r = await fetchFn(url, { ...init, headers: { ...(init.headers || {}), ...(whole && auth.root ? { 'Dropbox-API-Path-Root': JSON.stringify({ '.tag': 'root', root: auth.root }) } : {}), Authorization: 'Bearer ' + token } }); }
      catch (e) { throw Object.assign(new Error('Dropbox can’t be reached just now.'), { offline: true }); }
      if (r.status === 401 && !fresh) { fresh = true; continue; }
      fresh = false;
      if (r.status === 429 && tries < 4) { await pause(Math.min(60, +(r.headers.get('Retry-After') || 0) || 2 ** tries) * 1000); continue; }
      if (r.ok) return r;
      let summary = '';
      try { summary = (await r.json()).error_summary || ''; } catch (e) { /* not JSON */ }
      const e = new Error('Dropbox said ' + r.status + (summary ? ': ' + summary.replace(/[/.]+$/, '') : ''));
      e.summary = summary;
      e.status = r.status !== 409 ? r.status : /not_found/.test(summary) ? 404 : /conflict/.test(summary) ? 412 : 409;
      throw e;
    }
  }
  const rpc = async (ep, arg) => (await call(API + ep, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(arg) })).json();
  const content = (ep, arg, body) => call(CONTENT + ep, { method: 'POST', headers: { 'Dropbox-API-Arg': headerJson(arg), ...(body === undefined ? {} : { 'Content-Type': 'application/octet-stream' }) }, body });

  // What's in a folder ([] if there's no such folder).
  async function list(path) {
    const out = [];
    let j;
    try { j = await rpc('files/list_folder', { path, limit: 2000 }); } catch (e) { if (e.status === 404) return []; throw e; }
    for (;;) {
      out.push(...j.entries.filter((m) => m['.tag'] !== 'deleted').map(fileOf));
      if (!j.has_more) return out;
      j = await rpc('files/list_folder/continue', { cursor: j.cursor });
    }
  }
  const meta = async (at) => fileOf(await rpc('files/get_metadata', { path: at }));
  const bytes = async (at) => new Uint8Array(await (await content('files/download', { path: at })).arrayBuffer());
  const text = async (at) => new TextDecoder().decode(await bytes(at));
  // how: 'add' (refused if something's there), 'overwrite', or { rev } (refused if changed since).
  async function write(at, body, how) {
    const mode = how && how.rev ? { '.tag': 'update', update: how.rev } : how;
    return fileOf(await (await content('files/upload', { path: at, mode, autorename: false, mute: true, strict_conflict: how === 'add' }, new Blob([body]))).json());
  }
  const move = async (from, to) => fileOf((await rpc('files/move_v2', { from_path: from, to_path: to, autorename: false })).metadata);
  const copy = async (from, to) => fileOf((await rpc('files/copy_v2', { from_path: from, to_path: to, autorename: false })).metadata);
  const del = (at) => rpc('files/delete_v2', { path: at });
  const mkdir = async (path) => fileOf({ '.tag': 'folder', ...(await rpc('files/create_folder_v2', { path, autorename: true })).metadata });
  return { list, meta, bytes, text, write, move, copy, del, mkdir };
}
