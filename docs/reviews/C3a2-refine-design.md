# C3a-2 refinement design, as reviewed (rounds 1-4) plus the builder fix after round 4

## Builder's intended design (for the refinement review; not yet built)

Files: `scripts/check/cloudflare.mjs` (new), `scripts/check/error-words.txt` (new, the reviewed word list),
`scripts/check-share.mjs` (wires the Cloudflare half into the existing report), `test/check-cloudflare.test.mjs` (new),
`docs/GITHUB-SETTINGS.md` ("Each deployment afterwards": Safari note, reject-the-run step for a tool-only merge).

Inputs (all from the caller's environment, read per call, like `GH_TOKEN` today): `CF_DISCOVERY_TOKEN` (the read-only
discovery key), `CF_ACCOUNT_ID`, `GATE_WORKER_NAME`, `DASHBOARD_WORKER_NAME`, `SHARE_PHASE` (`inert` | `live`). The
public code never names where any of them is stored (policy.no-secret-location-disclosure; C3a-1 r1 finding 6). Any
missing input: every Cloudflare row is `not-run`, verdict UNPROVEN (exit 2). Every row in the report passes through the
existing `redact()` (token, 32-hex ids, uuids, `*.workers.dev`, tailnet shapes) plus the discovery key, account id,
Worker names and the account's workers.dev subdomain, applied to the returned text and tested on it.

Discovery (Cloudflare API v4, GET only, FROM MEMORY; endpoints proven live in C3b):
- `GET /accounts/{a}/workers/scripts` -> the script set must be exactly {gate, dashboard}; any other script = fail
  (an unknown Worker is an unknown hostname).
- `GET /accounts/{a}/workers/subdomain` -> the account's workers.dev subdomain (used to build hostnames).
- per script `GET .../scripts/{n}/subdomain` -> `enabled` (production workers.dev) and `previews_enabled`; previews on = fail.
- per script `GET .../scripts/{n}/settings` -> bindings. Expected by phase: inert -> none on either Worker; live -> gate
  exactly {registry: d1, stats: d1, releases: kv_namespace}, dashboard exactly {registry: d1, labels: d1, stats: d1}
  (plan 2.1; adds the dashboard, which the card does not name). Extra, missing or retyped binding = fail.
- per script `GET .../scripts/{n}/versions` (bounded, newest N) -> each version's preview hostname
  (`<first 8 of id>-<script>.<sub>.workers.dev`) becomes a probe target, expected to serve no app bytes.
- `GET /accounts/{a}/workers/domains` -> custom domains; plan 2.8 says the share account has none: any = fail.
- `GET /zones?account.id={a}` -> zones; plan 2.8 says none: any zone = fail (routes live only on zones, so no zones
  means no routes; with a zone present the check fails before routes are needed).
- Answer handling, fixtures first: HTTP 403/401/5xx/thrown fetch = `unreadable`; 200 with `success !== true`, or a
  `result` that is absent, null or not the expected shape (array vs object) = `unreadable`; an empty list where a
  non-empty one is required (scripts) = `fail`; empty lists where empty is the target (domains, zones) = `pass` only when
  the answer is a well-formed `success: true` with an array. Expected scripts, bindings and route kinds come from a
  canonical list in the code, never from the answer (retro L1).

Probes (unauthenticated, no cookie, `redirect: 'manual'`, GET): for every discovered hostname of every route kind
(production workers.dev, each version preview URL) a fixed path set: `/`, `/a/hello/`, `/a/hello/version`,
`/a/hello/v/1/index.html`, `/favicon.ico`. Expected: gate inert -> 404 with body exactly `Not found.\n`; gate live ->
404 `Not found.` or 403 with the gate's fixed refusal text, byte-exact; dashboard (both phases, Access attached before
step 3) -> 302 whose `location` is an `https://<team>.cloudflareaccess.com/cdn-cgi/access/login...` URL (FROM MEMORY,
proven in C3b). A version preview URL with previews off must not answer 200. Anything else (200, a different body, a
redirect elsewhere) = fail; a thrown fetch or 5xx = `unreadable`. Probe count is bounded in code (`MAX_PROBES`, e.g. 40);
a plan that would exceed it is `not-run` with no probes sent (fail closed); a test asserts the bound.

Error-text scan (M10): every probe response body and the gate's own fixed texts are scanned case-insensitively for
the reviewed words in `error-words.txt` (password manager names, vault, keychain, `op://`, recovery code/key,
environment variable, secret store, and similar); a hit = fail naming the word, not the text. No probe body = not-run.

Digest comparison (2.3.5, "code hash, not version id"): a pure function over the publisher's record (`{version,
files: {path: {sha256, size}}}`) and an injected `served(path)` that returns the bytes the gate serves through a canary
(both supplied in C6/C7; the CLI reports `not-run: no publisher record yet`). It requires `/version` to equal the
record's version AND recomputes SHA-256 and size for every listed file (bounded); equal version ids with a different
digest = fail "urgent Ben item: pause the app". Missing or unreadable served bytes = `unreadable`, never pass.

Tunnel-config check: reads `*.yml`/`*.yaml` files (never `*.json`, which hold tunnel credentials) in
`~/.cloudflared/` and `/etc/cloudflared/`, plus any `--tunnel-config` path given; fails if any discovered share hostname
or the account's workers.dev subdomain appears in one; no config file found at all = `not-run` (absent is not success);
an unreadable file = `unreadable`. It needs discovery to have run (no hostnames = `not-run`).

Report: the existing rows plus the Cloudflare rows in one text and exit code; states pass | fail | not-run | unreadable;
any fail -> FAIL exit 1; otherwise any non-pass -> UNPROVEN exit 2; all pass -> PASS exit 0.

Interpretations a reviewer should test:
1. "Digest comparison (code hash, not version id)" read as: compare served file digests with the publisher's record,
   never trusting equal version ids; it is not a comparison of the deployed Worker script's hash.
2. The dashboard binding set and the phase switch are added (the card names only the gate's set; the inert phase has
   no bindings at all, plan 2.9 step 2).
3. Aliases: there is no list call I am sure of; preview aliases are served only with previews enabled (FROM MEMORY), so
   `previews_enabled` must be false and that is the alias control. Stated as a limit for C3b to prove.
4. Probe path `/a/hello/`: the app id is fixed (`hello`, the first app, plan 2.9 step 5); live probes with real asset
   paths of real releases are C7.

## Builder's design v2: changes since round 1 (everything not named here is as in v1)

Acceptance boundary (r1 #9). The card's Outcome 1 sentence "bindings must be exactly registry, stats, releases" is
read with plan 2.1 and 2.9 step 2 as phase-specific, and that reading is written on the card as a build_ field (the
builder may not rewrite the card's Outcome): `SHARE_PHASE=inert` -> both Workers have no bindings (2.9 step 2: "no data
bindings"); `live` -> gate exactly {registry: d1, stats: d1, releases: kv_namespace}; dashboard exactly {registry: d1,
labels: d1, stats: d1} (authority: plan 2.1 diagram, "DASHBOARD Worker ... binds: registry D1 (rw), labels D1 (rw, ...),
stats D1 (read)"; the gate's "no binding to the labels database" is the storage-enforced half of T3). The same settings
answer also carries the Workers' observability and logpush settings; both must be present and off (M10 "observability off
on both Workers"); missing = unreadable. M10 mapping, stated in the report row names: this card checks (a) observability
and logpush off, (b) public error text (probe bodies and the gate's fixed texts) carries no credential-location word.
The label clauses of M10 (no label in gate code, bindings, responses, shared copy) are C1b/C4 fixture tests and are not
claimed here; no row says "M10 passed".

Completeness of lists (r1 #1). Every list call is read page by page (`?page=k&per_page=50`). A list counts as complete
only when every page answered with a well-formed `result_info` (integers `page`, `per_page`, `total_pages`, `total_count`)
and the pages read equal `total_pages`, within `MAX_PAGES` (e.g. 10). A missing or malformed `result_info`, a page that
does not answer, or a total beyond the bound = `unreadable` / `not-run` ("list not complete"), never pass. Versions are no
longer "newest N": every version of each script is listed (same completeness rule) and every version's preview hostname is
probed; if the probe plan then exceeds `MAX_PROBES`, the probe row is `not-run` and nothing is sent. Fixtures: an
unexpected script on page two; a version beyond the first page; missing `result_info`; empty version list.
(If C3b finds an endpoint that genuinely returns no `result_info`, the live answer shape is recorded there and the rule is
changed with that evidence; until then such an answer is unreadable.)

Field validation (r1 #2). Required fields and types per answer, all with `success === true`:
- scripts list: array of objects with string `id`.
- account subdomain: object, `subdomain` a non-empty string of `[a-z0-9-]`.
- script subdomain: object, `enabled` boolean, `previews_enabled` boolean.
- script settings: object, `bindings` array of objects with string `name` and string `type`; `observability` object with
  boolean `enabled`; `logpush` boolean.
- versions list: array of objects with string `id` of at least 8 hex characters.
- custom domains, zones: arrays.
Missing, null or mistyped -> `unreadable`. Each rule has a fixture (`{result: {}}` for script subdomain, null bindings,
`previews_enabled: "false"`, and so on).

Aliases (r1 #3). No alias list is read in this card. The report carries an explicit row "preview aliases: not-run --
no alias list is read; coverage unproven (C3b)". So the Cloudflare half cannot reach PASS until C3b either finds an alias
list call or proves, live, that aliases are unreachable with previews disabled, and changes this row with that evidence.

Probes (r1 #4). Two rows, never merged: "probes, sample paths" (the fixed set, every route kind) and "probes, real asset
paths" (paths taken from a trusted publisher record supplied by the caller; none supplied -> `not-run`, which is the CLI's
state until C6/C7). One exact rule for every hostname of every kind, including version preview URLs: an answer passes
only when it is byte-exact one of the allowed refusals for that Worker and phase (gate inert: 404 `Not found.\n`; gate
live: 404 `Not found.` or 403 with the gate's refusal text; dashboard: 302 to an `https://*.cloudflareaccess.com/
cdn-cgi/access/login` URL, body not inspected beyond being non-app, i.e. status 302 only). Any 2xx that is not an allowed
answer = `fail` (app bytes possible). Any other non-2xx answer, 5xx, or thrown fetch = `unreadable` ("not a recognised
refusal"); C3b records Cloudflare's own answers for disabled hosts and adds them to the canonical allowed list with that
evidence. Status alone never passes.

Digest comparison (r1 #5). The function now takes three inputs: the trusted publisher record (`{version, files}`), the
served manifest (`servedManifest()`), and `served(path)` bytes through a canary. It passes only if (1) the served
`/version` equals the record's version, (2) the served manifest equals the record exactly: same version, the same set of
paths (no added or missing path), same sha256 and size for each, and (3) every listed file's served bytes hash and size
match. An added hostile file with unchanged version and original hashes fails at (2). Any input not supplied or not
readable = `not-run` / `unreadable`. Where the served manifest comes from is open: the discovery key cannot read KV (plan
2.7), so the live source (for example a read-only KV credential, or a gate route) is a C6/C7 decision; the builder reports
it to the coordinator as a call to file for that card. In this card the CLI reports the row `not-run`.

Urgent item (r1 #6). The checker files nothing (no Brain client, no timer in C3a). A failing row that the plan marks
urgent (unknown hostname, app bytes without a link, digest mismatch, extra binding) carries `urgent: true`, and the result
object has `urgent: [<row names>]`; the CLI prints `URGENT: <row names>` and exits 1. Filing the Ben item is the daily
timer's job (W1, card C3b), which must treat a non-zero exit, a crash, or missing output as an item to file. Fixtures
check the urgent list.

Output boundary (r1 #7). Rows are built only from this file's own fixed strings plus counts and the names of the
canonical expected things (binding names, the role words "gate" and "dashboard", route-kind words). They never include a
remote name, hostname, URL, redirect location, response body, exception message, Worker name, version id, or local file
path or content. `redact()` is a second layer only. Tests plant a fake key, account id, Worker names, an unexpected custom
domain that is not `*.workers.dev` (`planted.example.test`), an Access team name in a redirect location, a version id, a
body text, an error thrown with all of them in its message, and a tunnel file containing them; then grep the returned
`text` and `JSON.stringify(rows)` for every planted string.

Tunnel inventory (r1 #8). The inventory is: every systemd unit file in `/etc/systemd/system` and
`~/.config/systemd/user` whose text names `cloudflared`, every config path such a unit names with `--config`, and every
`*.yml`/`*.yaml` in `~/.cloudflared` and `/etc/cloudflared`. A cloudflared unit that names no `--config` adds both
default paths, and at least one must be readable. A unit run with `--token` (remotely managed, no local config) makes
the row `not-run` ("a tunnel is configured remotely; not readable here"). Every inventory file and every unit file's own
text is scanned for each discovered share hostname and the account's workers.dev subdomain. No cloudflared unit found ->
`not-run` (inventory unknown). A named config that cannot be read -> `unreadable`. `*.json` files (tunnel credentials)
are never opened. Fixtures: an active config outside the default directories named by a unit; a planted hostname in it;
a `--token` unit; a missing named config.

## Builder's design v3: changes since round 2 (everything else as in v2)

Pagination consistency (r2 #1). Pages are requested 1, 2, ... in order. Each page must echo the requested `page`, the
requested `per_page`, and the same `total_pages` and `total_count` as page 1; `1 <= page <= total_pages`;
`total_pages === ceil(total_count / per_page)` (and 1 when `total_count` is 0); every page except the last holds exactly
`per_page` rows, the last the remainder; collected rows equal `total_count`; ids are unique across pages. Any breach =
`unreadable` ("list not consistent"). Fixtures: a repeated page (page 2 answers with page 1's rows and `page: 1`), a wrong
page number, contradictory totals between pages, duplicate ids, a short middle page.

Empty versions (r2 #2). A deployed script always has at least one version (FROM MEMORY; C3b proves it live), so an empty
complete version list for a script = `unreadable` ("no version listed for a deployed Worker"), and the discovery row
cannot pass. Fixture asserts the row state is `unreadable` and the verdict UNPROVEN.

Dashboard answers (r2 #4). The dashboard rule is no longer status-only: an answer passes only if it is 302, its
`location` parses as an https URL on a `*.cloudflareaccess.com` host with path starting `/cdn-cgi/access/login`, AND its
body is exactly empty (zero bytes). A 302 with a non-empty body = `unreadable` ("not a recognised refusal"); any 2xx answer from
the dashboard = `fail` + urgent. If C3b records that Cloudflare Access sends a fixed non-empty
body, that exact body is added to the canonical allowed list with that evidence. Mutation fixtures: 302 + valid Access
location + the hostile release's index.html bytes -> not a pass (unreadable, verdict UNPROVEN) -- and 200 with those bytes
-> fail and urgent. (A 302 carrying bytes cannot be shown to be "app bytes served" without a browser following no
redirect, so it is never a pass; it is reported, and C3b decides with evidence whether it is fail.)

Tunnel inventory (r2 #8). The inventory is built from the effective configuration, not from unit directories:
- every running process whose executable basename is `cloudflared` (its full argument vector from `/proc/<pid>/cmdline`);
- every systemd service, system and user scope (`systemctl [--user] list-units --all --type=service` plus
  `list-unit-files --type=service`), read with `systemctl show -p Id,ExecStart,Environment,EnvironmentFiles,FragmentPath,
  DropInPaths` (which reports the merged unit after vendor units and drop-ins); a service is a tunnel launcher when its
  effective ExecStart, Description, fragment text or any drop-in text names `cloudflared`.
Each launcher is resolved by one pure function: executable basename not `cloudflared` (a wrapper script) -> `not-run`
("launcher not resolved"); `--token` argument or a `TUNNEL_TOKEN` / any `TUNNEL_*` environment entry or any
`EnvironmentFiles` -> `not-run` ("configured through a token or environment; not resolved here"); otherwise the config
path is `--config <p>` / `--config=<p>`, or, when absent, both default paths (at least one must be readable). Any
named config not readable -> `unreadable`. No launcher found at all -> `not-run`. The unit and drop-in texts and every
resolved config are scanned for the share hostnames and the account's workers.dev subdomain. `*.json` is never opened.
The collector (systemctl and /proc reads) is a thin CLI wrapper; the parser of `systemctl show` output and the resolver are
pure and tested. Fixtures: a vendor-unit ExecStart overridden by a drop-in to an outside config (the show output carries
the merged ExecStart and both paths), a wrapper ExecStart, a `--token` launcher, an `EnvironmentFiles` launcher, a missing
named config, a running process not under systemd.

## Builder's design v4: changes since round 3 (everything else as in v3)

Pagination wording (r3 #1 clarification). Page sizes: every page before the last holds exactly `per_page` rows; the last
holds `total_count - per_page * (total_pages - 1)`; the empty list is `total_count: 0`, `total_pages: 1`, zero rows (an
answer with `total_pages: 0` and zero rows is also accepted as empty, FROM MEMORY; C3b records which one Cloudflare
sends). Fixtures added: a valid empty list (passes where empty is the target, e.g. zones) and an exact multiple
(`total_count` 100, `per_page` 50, two full pages, no third page requested).

Known app bytes (r3 #3). App bytes are recognised by digest, not by guessing: when the caller supplies the trusted
publisher record (C6/C7), every probe answer's body is hashed (bounded size) and compared with every file digest in the
record. A body equal to a release file is `fail` with `urgent: true` on any host and with any status, including a 302
with a valid Access location and a gate 404/403. Without a record, recognition is limited to the canonical refusals: an
answer that is byte-exact an allowed refusal passes, any 2xx otherwise is `fail` + urgent, and any other non-empty body
is `unreadable` (unclassified). The fixture "302 + valid Access location + the hostile release's index.html bytes" is
run with the hostile release's record supplied and asserts `fail` and `urgent`; the same answer without a record asserts
`unreadable` (UNPROVEN), never pass. The sample-path probe row uses the record when the caller has one; the CLI has none
until C6/C7 (stated in the row detail).

Tunnel execution context (r3 #4). For each running `cloudflared` process the collector also reads, within the
checker's own access: `/proc/<pid>/environ` for the presence of any `TUNNEL_*` key (values never read into the result,
never printed), `/proc/<pid>/cwd` (link target), and the process's real uid from `/proc/<pid>/status`. The resolver then:
- any `TUNNEL_*` key present, or environ unreadable -> `not-run` ("configured through the environment, or environment not
  readable");
- a relative `--config` path is resolved against the process's cwd; cwd unreadable -> `not-run`;
- no `--config`: the default paths are used only when the process's uid is the checker's own (home known) or root
  (`/etc/cloudflared` and `/root/.cloudflared`, read only if readable, else `unreadable`); any other uid -> `not-run`.
For systemd launchers the same rules apply to the merged `Environment`/`EnvironmentFiles` (any `EnvironmentFiles` ->
`not-run`, as in v3) and the merged `WorkingDirectory` (added to the `show` properties) for relative paths, and `User`
(added) for defaults. Managers inspected, stated in the row detail: the system manager and the checker's own user
manager. Any other user with lingering enabled (an entry other than the checker's own in `/var/lib/systemd/linger/`)
makes the row `not-run` ("another user's service manager is not inspected"); running processes under any manager are
covered by the `/proc` scan. Fixtures: a non-systemd process with a `TUNNEL_TOKEN` key in its environ and a readable
unrelated default config (must be not-run, not pass); a relative `--config` under a cwd other than the checker's (resolved
against that cwd; with the cwd unreadable -> not-run); a process owned by another uid with no `--config` (not-run);
another user's linger entry (not-run).

## Builder's design v5: the builder's own fix for r4's open refinement gap (after round 4; no fifth round, the
## four-round limit; fix-now count was 0, so the build review covers this wording)

- `total_pages: 0` is accepted only with `total_count: 0` and zero rows (an explicit exception to the page-range rule);
  fixture added.
- Digest recognition runs before any canonical refusal is accepted (a gate 403/404 whose body is a release file fails);
  fixture added.
- Default config paths are never assumed (r4 #3.1). A launcher whose config is not named by an explicit `--config` (resolved
  against its own cwd when relative) is `not-run` ("config not named"). The c-box's tunnel units name theirs, so this
  costs no coverage today and removes the home-directory question.
- Other users' managers (r4 #3.2): any running user service manager (`systemd --user`) owned by a uid other than the
  checker's, or any other user's linger entry, makes the row `not-run` ("another user's service manager is not
  inspected").
