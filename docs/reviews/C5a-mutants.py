import subprocess, sys, shutil
muts = [
 ('src/dash-views.mjs', "    if (c.day < from) continue;\n", "", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "c.last_seen <= now + SKEW_MS", "true", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "l.link_id === null ? 'missing' : 'active'", "'active'", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "  } catch { return null; }\n}", "  } catch { return { counts: [], gaps: [] }; }\n}", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "d >= from && d <= to", "d >= from", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "export const CHUNK = 50;", "export const CHUNK = 200;", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "c.day <= utcDay(now + SKEW_MS) && ", "", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "isNat(c.opens) && ", "", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "ids === null ? null : rows", "ids === null ? 0 : rows", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', ".filter((n) => typeof n.app === 'string' && APP.test(n.app) && goodName(n.name))", "", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-client.mjs', "return Object.hasOwn(attrs, k) &&", "return true ||", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-client.mjs', "if (l.state === 'missing') return 'Link missing (restored?)';", "", 'test/dashboard-pages.test.mjs'),
 ('src/dash-client.mjs', "const opened = !s ? 'stats unavailable' : s.opens", "const opened = !s ? 'never opened' : s.opens", 'test/dashboard-pages.test.mjs'),
 ('src/dash-client.mjs', "const now = !s ? `Stats unavailable · ${end}`", "const now = !s ? `Not opened yet · ${end}`", 'test/dashboard-pages.test.mjs'),

 ('src/dash-views.mjs', " AND j.state = 'applied') AS cancel_at", ") AS cancel_at", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "c.day <= utcDay(now + SKEW_MS)", "c.day <= utcDay(now)", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-views.mjs', "  } catch { /* short names */ }", "  } finally { /* short names */ }", 'test/dashboard-c5a.test.mjs'),
 ('src/dash-client.mjs', "    e.append(...kids.filter((k) => k !== null && k !== undefined));",
  "    for (const k of kids) if (typeof k === 'string') e.insertAdjacentHTML('beforeend', k); else if (k) e.append(k);", 'test/dashboard-pages.test.mjs'),
 ('src/dash-client.mjs', "${opened}${prev}`;\n    if (l.state === 'cancelled')", "${opened}`;\n    if (l.state === 'cancelled')", 'test/dashboard-pages.test.mjs'),
]
killed = 0
for f, a, b, t in muts:
    src = open(f).read(); assert src.count(a) == 1, (f, a)
    open(f, 'w').write(src.replace(a, b))
    r = subprocess.run(['node', '--test', t], capture_output=True, text=True, timeout=900)
    ok = r.returncode != 0
    killed += ok
    print('KILLED' if ok else 'SURVIVED', f, repr(a[:60]))
    open(f, 'w').write(src)
print(f'{killed}/{len(muts)} killed')
