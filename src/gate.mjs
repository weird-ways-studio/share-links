// Card C1b: the gate's outer request boundary (plan ac2d3da0 v4, 2.3.4). Every response the gate sends -- served
// files, redirects, C1a's refusals, 404, 405, the incomplete page -- leaves through secure(), which sets the full
// header set; release content never chooses a header. Only GET and HEAD; service-worker fetches are refused.
import { createGate } from './gate-auth.mjs';
import { createServe } from './serve.mjs';
import { createCounter } from './stats.mjs';

export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; " +
  "media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'none'; manifest-src 'none'; " +
  "frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; webrtc 'block'";
const DENY = ['accelerometer', 'ambient-light-sensor', 'attribution-reporting', 'bluetooth', 'browsing-topics',
  'camera', 'clipboard-read', 'display-capture', 'geolocation', 'gyroscope', 'hid', 'identity-credentials-get',
  'idle-detection', 'magnetometer', 'microphone', 'midi', 'otp-credentials', 'payment', 'publickey-credentials-create',
  'publickey-credentials-get', 'screen-wake-lock', 'serial', 'usb', 'web-share', 'xr-spatial-tracking'];
export const SECURITY_HEADERS = {
  'content-security-policy': CSP,
  'permissions-policy': ['autoplay=(self)', 'fullscreen=(self)', ...DENY.map((f) => `${f}=()`)].join(', '),
  'cache-control': 'no-store', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff', 'x-dns-prefetch-control': 'off', 'x-frame-options': 'DENY',
  'cross-origin-opener-policy': 'same-origin', 'cross-origin-resource-policy': 'same-origin',
};

function secure(res, head) {
  const h = new Headers(res.headers);
  h.delete('service-worker-allowed');
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) h.set(k, v);
  return new Response(head ? null : res.body, { status: res.status, headers: h });
}
const plain = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

export function createWorker({ registry, releases, stats, generation, openRule, now = () => Date.now() }) {
  const gate = createGate({ registry, generation, now });
  const serve = createServe({ releases });
  const counter = createCounter({ stats, openRule });
  return async function fetch(request, ctx) {
    const t = now(); // arrival time: the UTC day and last seen never depend on how long authorization took
    const later = (p) => { if (p) ctx?.waitUntil?.(p); };
    const { method, headers } = request;
    let res;
    if (method !== 'GET' && method !== 'HEAD') res = plain(405, 'Method not allowed.');
    else if (headers.has('service-worker') || headers.get('sec-fetch-dest') === 'serviceworker') {
      res = plain(403, 'Not allowed.');
    } else {
      res = await gate.handle(request,
        (req, info) => { later(counter.entry(req, info, t)); return serve(req, info); },
        (req, info) => later(counter.link(req, info, t)));
    }
    return secure(res, method === 'HEAD');
  };
}
