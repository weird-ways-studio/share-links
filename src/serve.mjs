// Card C1b: release serving (plan ac2d3da0 v4, 2.3.1-2.3.2; contract in REFINE-C1b.md). Called only for requests
// C1a has authorized. The entry resolves the pointer once and redirects to an immutable versioned path; a versioned
// path serves only files its manifest lists, and only after the bytes' SHA-256 and size match the manifest. That
// check is mandatory: there is no path that serves unchecked bytes (plan 7, "no fallback").
import { sha256Hex } from './token.mjs';

export const VERSION = /^[0-9A-Za-z][0-9A-Za-z._-]{0,39}$/;
const HEX = /^[0-9a-f]{64}$/;
export const INCOMPLETE_TEXT = 'This app is being updated. Please try again in a minute.';
const TYPES = new Map(Object.entries({
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm',
  woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf',
}));
export const contentType = (path) => TYPES.get(/\.([a-z0-9]+)$/.exec(path)?.[1]) ?? 'application/octet-stream';

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNat = (v) => Number.isSafeInteger(v) && v >= 0;
const isVersion = (v) => typeof v === 'string' && VERSION.test(v);
const goodPath = (p) => p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
const plain = (status, body, extra = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...extra } });
export const incomplete = () => plain(503, INCOMPLETE_TEXT, { 'retry-after': '30' });
const notFound = () => plain(404, 'Not found.');
const redirect = (location) => new Response(null, { status: 302, headers: { location } });

function validPointer(p) {
  return isObj(p) && isVersion(p.current) && (p.previous === null || isVersion(p.previous)) && isNat(p.seq);
}
function validManifest(m, version) {
  if (!isObj(m) || m.version !== version || !isNat(m.created) || !isObj(m.files)) return false;
  return Object.entries(m.files).every(([path, f]) =>
    goodPath(path) && isObj(f) && typeof f.sha256 === 'string' && HEX.test(f.sha256) && isNat(f.size));
}

export function createServe({ releases }) {
  async function readJson(key) {
    const t = await releases.get(key);
    if (t == null) return null;
    try { return JSON.parse(t); } catch { return null; }
  }
  const pointer = async (app) => { const p = await readJson(`app/${app}/pointer`); return validPointer(p) ? p : null; };
  const manifest = async (app, v) => { // a read error counts as unreadable, so the entry can still try previous
    try { const m = await readJson(`app/${app}/v/${v}`); return validManifest(m, v) ? m : null; } catch { return null; }
  };

  // One pointer read, then current if its manifest is readable and valid, else previous, else none. The entry and
  // the manifest route (card C6b: the checker's live source of what is served) share this one selection.
  async function select(app) {
    const p = await pointer(app);
    if (!p) return null;
    for (const v of [p.current, p.previous]) {
      const m = v !== null ? await manifest(app, v) : null;
      if (m) return { pointer: p, selected: v, manifest: m };
    }
    return null;
  }
  async function entry(app) {
    const s = await select(app);
    return s ? redirect(`/a/${app}/v/${s.selected}/`) : incomplete();
  }
  async function served(app) { // the pointer and the selected manifest's files: digests a link holder can fetch anyway
    const s = await select(app);
    if (!s) return incomplete();
    const { current, previous, seq } = s.pointer;
    return new Response(JSON.stringify({ pointer: { current, previous, seq }, selected: s.selected, files: s.manifest.files }),
      { status: 200, headers: { 'content-type': 'application/json' } });
  }

  async function file(request, app, v, rawPath) {
    let path;
    try { path = decodeURIComponent(rawPath); } catch { return notFound(); }
    if (path === '' || path.endsWith('/')) path += 'index.html';
    const p = await pointer(app);
    if (!p) return incomplete();
    if (v !== p.current && v !== p.previous) {
      return request.headers.get('sec-fetch-dest') === 'document' ? redirect(`/a/${app}/`) : incomplete();
    }
    const m = await manifest(app, v);
    if (!m) return incomplete();
    const f = Object.hasOwn(m.files, path) ? m.files[path] : null;
    if (!f) return notFound();
    const bytes = await releases.get(`blob/${f.sha256}`, 'arrayBuffer');
    if (!bytes || bytes.byteLength !== f.size || await sha256Hex(bytes) !== f.sha256) return incomplete();
    return new Response(bytes, { status: 200, headers: { 'content-type': contentType(path) } });
  }

  return async function serve(request, { app }) {
    const rest = new URL(request.url).pathname.slice(`/a/${app}/`.length);
    try {
      if (rest === '') return await entry(app);
      if (rest === 'manifest') return await served(app);
      if (rest === 'version') { const p = await pointer(app); return p ? plain(200, p.current) : incomplete(); }
      const m = /^v\/([^/]+)\/(.*)$/.exec(rest);
      return m && VERSION.test(m[1]) ? await file(request, app, m[1], m[2]) : notFound();
    } catch {
      return incomplete(); // a KV error never serves anything
    }
  };
}
