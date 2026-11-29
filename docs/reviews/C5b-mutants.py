import subprocess
T5='test/dashboard-c5b.test.mjs'; TP='test/dashboard-pages.test.mjs'
muts = [
 ('src/dash-links.mjs', "ON CONFLICT (app) DO UPDATE SET name = excluded.name, state = 'pending', claim = excluded.claim, created_at = excluded.created_at", "ON CONFLICT (app) DO NOTHING", T5),
 ('src/dash-links.mjs', "valid: (f) => APP.test(f.app) && goodLabel(f.name, 40),", "valid: (f) => typeof f.app === 'string',", T5),
 ('src/dash-links.mjs', "WHERE state = 'pending' AND created_at < ${NOW} - ?`).bind(MINT_STALE_MS)", "WHERE state = 'pending' AND created_at < ${NOW} - ? * 100`).bind(MINT_STALE_MS)", T5),
 ('src/dash-links.mjs', "      return { ok: true, confirmed: n?.state === 'applied' };", "      return { ok: true, confirmed: true };", T5),
 ('src/dash-links.mjs', "SELECT app, claim, created_at FROM app_names WHERE state = 'pending'", "SELECT app, claim, created_at FROM app_names WHERE state IN ('pending', 'applied')", T5),
 ('src/dash-links.mjs', "INSERT INTO apps (app) SELECT ? WHERE ${NOW} < ? ON CONFLICT DO NOTHING", "INSERT INTO apps (app) SELECT ? WHERE 1 OR ${NOW} < ? ON CONFLICT DO NOTHING", T5),
 ('src/dash-links.mjs', "if (!(await reg.prepare('SELECT 1 FROM apps WHERE app = ?').bind(a.app).first())) { left++; continue; }", "", T5),
 ('src/dash-client.mjs', "(data.apps || []).some((a) => a.app === f[0]) ?", "(data.apps || []).some((a) => a.app === f[0] && !a.gone) ?", TP),
 ('src/dash-views.mjs', "gone: n.state === 'applied' ? 'missing' : 'not_confirmed'", "gone: 'missing'", T5),
 ('src/dash-views.mjs', "(names.get(a)?.state === 'applied' ? names.get(a).name : null)", "(names.get(a)?.name ?? null)", T5),
 ('src/dash-views.mjs', "...(['pending', 'void'].includes(names.get(a)?.state) ? { note: 'not_confirmed' } : {})", "", T5),
 ('src/dash-client.mjs', "? `Rename ${f[0]} to ${f[1]}` : `Register ${f[0]} as ${f[1]}`", "? `Register ${f[0]} as ${f[1]}` : `Register ${f[0]} as ${f[1]}`", TP),
 ('src/dash-client.mjs', "    return action; // a kind this page does not know: show exactly what is being signed", "    return 'Un-pause every link';", TP),
]
k = 0
for f, a, b, t in muts:
    src = open(f).read(); assert src.count(a) == 1, (f, a)
    open(f, 'w').write(src.replace(a, b))
    try: r = subprocess.run(['node', '--test', t], capture_output=True, text=True, timeout=900); ok = r.returncode != 0
    except Exception: ok = False
    k += ok; print('KILLED' if ok else 'SURVIVED', f, repr(a[:60])); open(f, 'w').write(src)
print(f'{k}/{len(muts)} killed')
