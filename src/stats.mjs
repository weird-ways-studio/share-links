// Card C1b: gate-only stats (plan ac2d3da0 v4, section 1 definitions; REFINE-C1b.md item 8). Stored per (link row
// id, UTC day): opens, previews, last seen. Nothing else: no user agent, address, path, query, label or token.
// Counting runs after the response and its failure never changes what the friend gets. `t` is the request's arrival
// time, taken by the outer boundary before authorization (build r1 finding 3).
export const PREVIEW_UA = /facebookexternalhit|Facebot|Twitterbot|WhatsApp|Slackbot|Slack-ImgProxy|TelegramBot|Discordbot/i;
export const utcDay = (t) => new Date(t).toISOString().slice(0, 10);
// A same-origin or same-site request is the release's own and is never a preview, even with a preview-looking
// User-Agent (WebKit lets a page's fetch() set one; build r1 finding 7). Preview fetchers are expected to send no
// fetch metadata or `cross-site`; that is unproven here and is checked with real fetchers at C7/C8.
const isPreview = (req) => PREVIEW_UA.test(req.headers.get('user-agent') || '') &&
  !['same-origin', 'same-site'].includes(req.headers.get('sec-fetch-site'));

// The open rule (REFINE-C1b.md item 8; Ben, item 466b348e, option A, 2026-11-26): the default is 'fetch-site' -- a
// document load of the entry counts only when Sec-Fetch-Site is `none` (typed, bookmarked, home screen) or
// `cross-site` (tapped from a message), so the app navigating itself is never an open. 'plan' (plan section 1's
// literal definition) stays selectable. Any other value counts no opens: a typo never silently changes the rule.
export const DEFAULT_OPEN_RULE = 'fetch-site';
export function isOpen(req, configured) {
  const rule = configured === undefined || configured === null || configured === '' ? DEFAULT_OPEN_RULE : configured;
  if (req.headers.get('sec-fetch-dest') !== 'document' || isPreview(req)) return false;
  if (rule === 'plan') return true;
  if (rule === 'fetch-site') return ['none', 'cross-site'].includes(req.headers.get('sec-fetch-site'));
  return false;
}

export function createCounter({ stats, openRule }) {
  const record = (kind, link, t) => Promise.resolve()
    .then(() => stats.add(link.id, utcDay(t), kind, t))
    .catch(() => stats.gap(utcDay(t)))
    .catch(() => {}); // a lost gap cannot be shown; the dashboard says so (C5)
  return {
    // A link request (?s=) that C1a authorized: counted only as a preview, never as an open.
    link(req, { link }, t) { return isPreview(req) ? record('preview', link, t) : null; },
    // A cookie-authorized request: only the entry /a/<app>/ is ever counted.
    entry(req, { app, link }, t) {
      if (new URL(req.url).pathname !== `/a/${app}/`) return null;
      if (isPreview(req)) return record('preview', link, t);
      return isOpen(req, openRule) ? record('open', link, t) : null;
    },
  };
}

const OPEN_SQL = `INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?1, ?2, 1, 0, ?3)
ON CONFLICT (link_id, day) DO UPDATE SET opens = opens + 1, last_seen = MAX(COALESCE(last_seen, 0), excluded.last_seen)`;
const PREVIEW_SQL = `INSERT INTO counts (link_id, day, opens, previews, last_seen) VALUES (?1, ?2, 0, 1, NULL)
ON CONFLICT (link_id, day) DO UPDATE SET previews = previews + 1`;
const GAP_SQL = 'INSERT INTO gaps (day) VALUES (?1) ON CONFLICT (day) DO NOTHING';

// The stats database over a Cloudflare D1 binding: each count is one atomic upsert.
export function d1Stats(db) {
  return {
    add: (linkId, day, kind, t) => (kind === 'open'
      ? db.prepare(OPEN_SQL).bind(linkId, day, t) : db.prepare(PREVIEW_SQL).bind(linkId, day)).run(),
    gap: (day) => db.prepare(GAP_SQL).bind(day).run(),
  };
}
