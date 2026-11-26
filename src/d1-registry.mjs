// The registry contract (REFINE-C1a.md, "Registry row contract") over a Cloudflare D1 binding: one query per check,
// by token hash only. Read replication must be OFF for this database (plan 2.2.2); that is configuration (card C2),
// not enforced here, and is proven live in C3b/C7. Returns null when the state row is missing (gate fails closed).
const SQL = `SELECT s.generation, s.closed, s.paused_all, a.app AS app_name, a.paused AS app_paused,
  l.id AS link_id, l.app AS link_app, l.expires_at, l.revoked
FROM state s
LEFT JOIN apps a ON a.app = ?2
LEFT JOIN links l ON l.token_hash = ?1
WHERE s.id = 1`;

export function d1Registry(db) {
  return {
    async read(hash, app) {
      const r = await db.prepare(SQL).bind(hash, app).first();
      if (!r) return null;
      return {
        state: { generation: r.generation, closed: r.closed, paused_all: r.paused_all },
        app: r.app_name == null ? null : { paused: r.app_paused },
        link: r.link_id == null ? null
          : { id: r.link_id, app: r.link_app, expires_at: r.expires_at, revoked: r.revoked },
      };
    },
  };
}
