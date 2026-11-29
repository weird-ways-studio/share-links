#!/usr/bin/env node
// Card C6a: the release publisher's command line (refinement share-links refine/c6, C6-refine-design.md).
// C6a ships only `freeze`: freeze a release from its pushed tag and run the eligibility check; nothing is uploaded.
// Config (outside the repository): $SHARE_PUBLISH_CONFIG or ~/.config/share-links/publisher.json =
//   { "state": "<dir, default ~/.local/state/share-links>", "apps": { "<app>": { "repo": "<path>", "outDir": "<dir>" } } }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freeze, Refused } from './publish/freeze.mjs';

const [cmd, app, version] = process.argv.slice(2);
const cfgPath = process.env.SHARE_PUBLISH_CONFIG || path.join(os.homedir(), '.config/share-links/publisher.json');
try {
  if (cmd !== 'freeze' || !app || !version) throw new Refused('usage: publish.mjs freeze <app> <version>');
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const a = cfg.apps?.[app];
  if (!a) throw new Refused(`no app "${app}" in the publisher config`);
  const r = freeze({ app, version, repo: a.repo, outDir: a.outDir, state: cfg.state || path.join(os.homedir(), '.local/state/share-links') });
  console.log(`FROZEN ${app} ${version}: ${Object.keys(r.files).length} files, commit ${r.commit.slice(0, 12)}, eligible`);
} catch (e) {
  console.error(e instanceof Refused ? `REFUSED: ${e.message}` : `ERROR: ${e.message.split('\n')[0]}`);
  process.exit(e instanceof Refused ? 2 : 1);
}
