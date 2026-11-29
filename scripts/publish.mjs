#!/usr/bin/env node
// The release publisher's command line (cards C6a and C6; refinement share-links refine/c6, C6-refine-design.md).
//   freeze <app> <version>    freeze from the pushed tag and check eligibility; nothing uploaded (C6a)
//   init <app>                start an empty record for a new app (the stored pointer must be absent) (C6)
//   publish <app> <version>   freeze, then upload and switch the pointer (C6)
//   rollback <app>            point back to the previous release (C6)
//   reconcile <app>           finish or report an interrupted transaction; needs nothing but the app (C6)
// Config (outside the repository, mode 0600): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
//   { "state": "<dir>", "account": "...", "namespace": "...", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
// The release key comes from the caller's environment, SHARE_RELEASE_TOKEN; it is removed from the environment first.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freeze, Refused } from './publish/freeze.mjs';
import { kvApi, lock, redactor } from './publish/kv.mjs';
import { writeLedger } from './publish/ledger.mjs';
import { createWriter } from './publish/writer.mjs';

const token = process.env.SHARE_RELEASE_TOKEN;
delete process.env.SHARE_RELEASE_TOKEN;
const [cmd, app, version] = process.argv.slice(2);
const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
let red = redactor(token);
try {
  if (!['freeze', 'init', 'publish', 'rollback', 'reconcile'].includes(cmd) || !app || (['freeze', 'publish'].includes(cmd) && !version)) {
    throw new Refused('usage: publish.mjs freeze|publish <app> <version> | init|rollback|reconcile <app>');
  }
  if ((fs.statSync(cfgPath).mode & 0o077) !== 0) throw new Refused('the publisher config must be readable by its owner only (0600)');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  red = redactor(token, cfg.account, cfg.namespace);
  const state = cfg.state || path.join(os.homedir(), '.local/state/share-links');
  const a = cfg.apps?.[app];
  if (!a) throw new Refused(`no app "${app}" in the publisher config`);
  const rel = cmd === 'freeze' ? freeze({ app, version, repo: a.repo, outDir: a.outDir, state }) : null;
  if (cmd === 'freeze') {
    console.log(`FROZEN ${app} ${version}: ${Object.keys(rel.files).length} files, commit ${rel.commit.slice(0, 12)}, eligible`);
  } else {
    if (!token || !cfg.account || !cfg.namespace) throw new Refused('the release key, account or namespace is not configured');
    const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms)), now = () => Date.now();
    const lk = (f) => { fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 }); return lock(f, spawn); };
    const w = createWriter({ state, kv: kvApi({ token, account: cfg.account, namespace: cfg.namespace }), reserve: writeLedger({ state, lock: lk, now, sleep }), lock: lk, now, sleep });
    let r = cmd === 'publish' ? await w.reconcile(app) : null; // an interrupted transaction first, before any source is read
    if (!r || r.result === 'completed') {
      r = await (cmd === 'init' ? w.init(app) : cmd === 'reconcile' ? w.reconcile(app)
        : cmd === 'publish' ? w.publish(freeze({ app, version, repo: a.repo, outDir: a.outDir, state })) : w.rollback(app));
    }
    console.log(red(`${r.result.toUpperCase()} ${app}${r.version ? ` ${r.version}` : ''}${r.reason ? `: ${r.reason}` : ''}`));
    process.exit(r.result === 'completed' ? 0 : r.result === 'refused' ? 2 : 3);
  }
} catch (e) {
  console.error(red(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${String(e?.message).split('\n')[0]}`));
  process.exit(e instanceof Refused ? 2 : 1);
}
