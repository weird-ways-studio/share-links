// Card C6a: the app eligibility check (plan v5 2.10; refinement share-links refine/c6, C6-refine-design.md item 2).
// A usefulness check and a tripwire, NOT a security control: lexical scanning cannot know what arbitrary JavaScript
// does (computed URLs are not seen). The gate's CSP and headers are the containment (plan 2.3.4).
import { contentType } from '../../src/serve.mjs';

export const SIZE_CAP = 1024 * 1024; // placeholder until C3b-2 measures digest CPU on Workers Free (pending)
export const MAX_FILES = 500;
const TEXT = /\.(html|js|mjs|css|json|svg|txt)$/;
const NAMESPACES = ['http://www.w3.org/2000/svg', 'http://www.w3.org/1999/xlink', 'http://www.w3.org/1999/xhtml',
  'http://www.w3.org/XML/1998/namespace'];
const URL_RE = /\b(?:https?|wss?):\/\/[^\s"'`<>()\\]*/gi;
const PROTO_REL = /["'`(=]\s*(\/\/[^\s"'`)/\\]+)/g; // a quoted, url()'d or assigned //<any host> anywhere in a text file
const REFUSED = [['service worker', /navigator\s*\.\s*serviceWorker/], ['importScripts', /\bimportScripts\b/],
  ['new Worker', /\bnew\s+(?:Shared)?Worker\b/], ['SharedWorker', /\bSharedWorker\b/], ['WebSocket', /\bWebSocket\b/],
  ['EventSource', /\bEventSource\b/], ['RTCPeerConnection', /\bRTCPeerConnection\b/], ['sendBeacon', /\bsendBeacon\b/],
  ['<form', /<form\b/i], ['<base', /<base\b/i], ['manifest link', /<link\b[^>]*\brel\s*=\s*["']?manifest/i],
  ['<meta http-equiv', /<meta\b[^>]*\bhttp-equiv/i]];
const REFS = [ // [kind, regex, group holding the reference]
  ['html attribute', /\s(?:src|href|srcset|poster|data|action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>"']+))/gi],
  ['css url()', /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s'"]*))\s*\)/gi],
  ['css @import', /@import\s+(?:"([^"]*)"|'([^']*)')/gi],
  ['js import', /(?<![.\w$])(?:import|export)\b[^'"`;]*?\bfrom\s*(?:"([^"]*)"|'([^']*)')/g],
  ['js import', /(?<![.\w$])import\s*(?:\(\s*)?(?:"([^"]*)"|'([^']*)')/g],
];

export function badPath(p) {
  if (Buffer.byteLength(p) > 200) return 'path longer than 200 bytes';
  if (/[\\%?#\u0000-\u001f\u007f]/.test(p)) return 'path has a backslash, control, %, ? or # character';
  if (p.startsWith('/') || p.split('/').some((s) => s === '' || s === '.' || s === '..')) return 'path segment empty, . or ..';
  if (contentType(p) === 'application/octet-stream') return 'extension the gate cannot serve';
  return null;
}

// Resolves a relative reference from the file `from` inside the bundle; null when it leaves the bundle root.
function resolve(from, ref) {
  const parts = from.split('/').slice(0, -1);
  for (const s of ref.split('/')) {
    if (s === '..') { if (!parts.length) return null; parts.pop(); } else if (s !== '.' && s !== '') parts.push(s);
  }
  return parts.join('/');
}

function checkRef(path, ref, files, reasons, kind) {
  const r = ref.trim();
  if (r === '' || r.startsWith('#') || /^data:/i.test(r)) return;
  const where = `${path}: ${kind} "${r.slice(0, 80)}"`;
  if (r.startsWith('//')) return void reasons.push(`${where} is protocol-relative (outside the app)`);
  if (r.startsWith('/')) return void reasons.push(`${where} is root-relative (escapes /a/<app>/v/<version>/)`);
  if (/^[a-z][a-z0-9+.-]*:/i.test(r)) return void reasons.push(`${where} has a scheme (outside the app)`);
  const target = resolve(path, r.split(/[?#]/)[0]);
  if (target === null) return void reasons.push(`${where} resolves above the bundle root`);
  if (target !== '' && !files.has(target) && !files.has(`${target}/index.html`)) reasons.push(`${where} names a file not in the bundle`);
}

// files: Map<path, Buffer>. Returns { ok, reasons } naming every reason found.
export function eligibility(files, { sizeCap = SIZE_CAP } = {}) {
  const reasons = [];
  if (!files.has('index.html')) reasons.push('no index.html');
  if (files.size > MAX_FILES) reasons.push(`${files.size} files, at most ${MAX_FILES}`);
  for (const [path, bytes] of files) {
    const bad = badPath(path);
    if (bad) reasons.push(`${path}: ${bad}`);
    if (bytes.length > sizeCap) reasons.push(`${path}: ${bytes.length} bytes, over the ${sizeCap}-byte cap`);
    if (!TEXT.test(path)) continue;
    const text = bytes.toString('utf8');
    for (const u of text.match(URL_RE) || []) {
      if (!NAMESPACES.includes(u)) reasons.push(`${path}: outside URL "${u.slice(0, 80)}"`);
    }
    for (const m of text.matchAll(PROTO_REL)) reasons.push(`${path}: protocol-relative reference "${m[1].slice(0, 80)}" (outside the app)`);
    for (const [name, re] of REFUSED) if (re.test(text)) reasons.push(`${path}: uses ${name}`);
    for (const [kind, re] of REFS) {
      for (const m of text.matchAll(re)) {
        const v = m[1] ?? m[2] ?? m[3] ?? '';
        const list = kind === 'html attribute' && /^\s*srcset/i.test(m[0]) ? v.split(',').map((c) => c.trim().split(/\s+/)[0]) : [v];
        for (const ref of list) checkRef(path, ref, files, reasons, kind);
      }
    }
  }
  return { ok: reasons.length === 0, reasons };
}
