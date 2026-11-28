# C2 build notes

Card C2 (Brain task ed1f8b0e), branch `c2`. Evidence for REFINE-C2.md v1.3 outcomes. All runs 2026-11-26 on the c-box.

## Wrangler flags (Outcome 2, deviation 3) -- VERIFIED against the pinned 4.160.1

`npm ci --ignore-scripts` then `wrangler deploy --help`, both in `sandbox-run` (install with `--net`, help without):

```
      --tag      A tag for this Worker Version  [string]
      --message  A descriptive message for this Worker Version  [string]
      --dry-run  Compile a project and run checks without actually uploading the Worker  [boolean]
```

## Rendered configs pass wrangler's own checks (Outcomes 3, 4)

`wrangler deploy --dry-run --config deploy/out/<w>.json --tag deadbeef --message "commit deadbeef"` in
`sandbox-run` (no network), configs rendered from fake values of the right shapes:

- inert gate and inert dashboard: `Total Upload: 0.49 KiB`, `No bindings found.`
- real gate: `Total Upload: 16.80 KiB`; bindings exactly `env.RELEASES` (KV), `env.REGISTRY` and `env.STATS` (D1),
  `env.REGISTRY_GENERATION` (variable).
- With `WRANGLER_LOG=warn` (set in the deploy step) the binding table is not printed, so the public Actions log does
  not list namespace ids (a dry run printed nothing on success).

## Author rewrite (Outcome 8)

Tags: none. Signatures: 36 of 36 commits `%G? = N` (unsigned). `git filter-branch --env-filter ... --commit-filter
<log old new> -- --branches` rewrote main, c1b and c2 (36 commits). Check over the logged map: for every commit the
tree id, the mapped parents, author and committer dates and the full message are identical; 0 mismatches. Branch
tips: main aacbb3e7ca -> 8c10054724, c1b 2f58951232 -> 75c03e8ba2, c2 531b231962 -> 62df66799d.
`refs/original/*` removed with `git update-ref -d`. `git log --branches --format='%an <%ae> %cn <%ce>' | sort | uniq -c`:
`36 weird-ways <weird.ways@proton.me> weird-ways <weird.ways@proton.me>`.

Old-to-new map (old commit, new commit):

```
a06a7cd3f68ef5bf9a6d55de879c54b8ca117726 cdad63aead870c1e426c30ebe686ea5b1ad6fb5f
71e909098c255762820c18b1cfc5a7b55fa65a0a 4dfc6dcf11d2903852be1475608f8d43bb44d9e5
e9bc11dcba112a16fbc413b539e67703541f17ed 84390a8ae70bdc104417e01594d4968cdaf29a93
4df0797679fe36c6ed9fa83a2b4d377459933ece 130f784dc619aa34c30817b6f34c5e41346e7714
d6b3ba4332dcdb82b652ecab689cae2359d4c809 1b414c46a4e6b678362e4d099081b2bb48217e8e
e22191852325614407d649f86d8d72a1f563d798 2f0cf091c1918c1b6d570af015d4b9289055cd51
037a7a8ad081647ef50646e40784e4dc7d70640b a283a764ec9dc675b2665d60c8eb2f60cf547655
848a344d7146c0e0eeea5e0a84426f0e70de1641 955ed348a261ef6a02eb3ffe3d684ecdd041ddaa
a7c5473e5be7dfafc8374c73f7471a57429b56d0 e007cd065ca0562f3b4eea91d33ffcdf8f80e68f
993217a886022c290cc8d338f32aee4e598ed22f 0d28614aabdce9f38c53b0ab41742d743be4fa61
2703f1b959e665fd4c0a84d2a3fbdbee73f7586b bd7bdd7cbb613fbc04e834febdb69e63ccc99695
e9994953b1bafd555c64eae6b7f2a3bd0d9bab3b b4c42dbba5eaa6f654e64ce9a14708e8537a7ba5
93b0ab12f4e3f13df2ae0e18cde733b61d7e48ef ca3bd95ec0e10ca6efef626b1da5239f03d03a8d
5831d0fd43c15836248b91a970fd5ebe316e964a 37d53a95fad6f7a90d4e3624c3f2ec261b7313f1
4ad92104ed4dcfab7d6b2158b334b192eea087f8 7413ea5fa4a9406cdbdf6dce848ed86665413e5c
a05dba4cf3023297c95322ff237e072c413eb94b 289d4fbda129bb021dddabf6c2d71e9a1f60ea1e
1f7ee80e68a7dbdacd5ab971ceb34c992af133ca c988cfb14f9eff5e0dd9d91d59396c0130684d27
cc89a071d047c7262ec596715aaa5a49d7b326b1 5a66af088e2c1a56d8c612a8eef84efd252f2326
88fa4cca599945243d1f6878047de8a495574613 ef606f16df53d1af33ba2602d474037e0d0b7cb7
da465f160343137fabf7ba37fae6d233da391eff 4adc06b1619cd0ff1168f71575464cc9b73e3631
d16e8d64b9c9baa1b3ecfa5845daace681751d26 c7273dcae1a066977bad2d9c72aa32c88a48db17
4a8f052139d9b3fb930725d4dd63a939707fdf5a 2b485143de81c6f14a759ad7b133c15a59bf0027
2f58951232aeda77657dbad5b72c44704f657b2b 75c03e8ba25e112df15c87aa3686b5fa69f129a8
ab55e2b927b44d2067b21a3fa26d86d5e232a4fb a6bba11f59f4fcb0edb5cc2625b1b555101190cf
85d77a5fa64c84b5e15fbe81ecfe3daca27d3fdb 8dc7ebeb4e467217ac0846169cb79f4d95c04508
aacbb3e7ca672e723920755400cfd5158892eb8f 8c10054724470436eeca016519157e8c09646ff1
703658c433ce0714afd0a3bd662b8aafdcf6b015 acd761830f2df65135c04e86481ff5e7768e8d96
5a2f4a4b0615c493df725b6d1442d2002ef9d147 1e501ea4c6f3d6462909288f7477d18dc7569241
805fbac67058433ce865157ab2135b81dce468d8 d5428cd6ac1f5559b042bb2155971300555c02e1
26e2ea7264dd709a11226d964130fa531578bbd8 8a9072da577b5943d2c180e1efc5104e15c7d64a
63a03fdd921dd36709ebe67753a72cef10878c79 a7a2a0002d9cf4d215d7b2a7da3c602f63a4ec71
ab452df5b1ae393792d27ca993a4509b9fe23480 798482394b0ae5d7b5929b9684fc54915e8e6c70
86b93558dadf438191eb1fd6e52228a965648114 1a65c434ebc2b4e03c810242c078e1079094cb0d
9d9cd46f3ff93086908008d8968b926d17e63a3e 2c2b2a68d107b782555213201074e6107138c807
dc36f104715c041ad2984bf8f0e80e88502b4560 046b66f4105f98447a18a617ed89f8cf4f3e8c16
531b2319623b231f7a532284850b6d59c26589a8 62df66799df47c721d89e9dea58a43b7fdc1be02
```

## History scan and guard (Outcomes 5, 6)

- `node scripts/history-scan.mjs --deny <studio-os branch share-links-deny>/hooks/public-repo-deny/share-links.txt
  refs/heads/main refs/heads/c2` after the rewrite:
  `history scan: refs refs/heads/main refs/heads/c2; 36 commits, 73 trees, 103 blobs; PASS`.
  Before the rewrite the same run failed with 14 findings, all `author/committer is not weird-ways` on C1a's 7 commits.
- `public_repo_guard.py share-links --all` (from that branch): `PASS public repo share-links: none of 17 denied
  identifiers in files or history`.
- Real refusals in a scratch clone: a staged file naming a studio hostname -> guard `FAIL ... denied identifier at
  plant.md:1`, exit 1; the same file committed with the machine's default (personal) identity -> scan `FAIL author ...`,
  `FAIL committer ...`, `FAIL denied identifier #7 at blob ... plant.md:1`, exit 1.
- The deny list and the share-links pre-commit hook are on studio-os branch `share-links-deny` (9e4e74d), not merged:
  the pre-commit guard is not active for this repo until that branch merges and install-hooks sets
  `studio.project=share-links`. Until then the guard and scan are run by hand before every push.

## Tests

`npm test` (full, with the browser fixture) on c2 after the rewrite: 110 tests, 110 pass, 0 fail, 0 skipped.

## Size (updated after build r2)

Code (tests excluded): src/inert.mjs, scripts/render-wrangler.mjs, scripts/history-scan.mjs,
scripts/check-workflow.mjs: 319 lines with comments, 277 without (the exact reviewed workflow `EXPECTED`, ~35 lines
of data, came from build r1 #1). Over the 200-line feature gate and the ~210 estimate: drift (Codex build r1 #8,
r2 #8) for Ben to keep or cut. Justification: each file is one boundary (inert, renderer, scan, workflow check);
nothing else was added.

## Bootstrap provenance (activation barrier, build r1 #5)

- **Bootstrap `main`** = `8c10054724470436eeca016519157e8c09646ff1` ("C2: CODEOWNERS -- benculbert owns every path").
  `git ls-tree -r --name-only main`: C1a/C1b source, schema, tests, docs and `.github/CODEOWNERS` only; **no
  `.github/workflows/`**. `.github/CODEOWNERS` bytes: `* @benculbert\n`. `npm test` on that commit (temporary
  worktree): 62 tests, 62 pass. Its parent is `8dc7ebeb4e467217ac0846169cb79f4d95c04508` (the rewritten fetch-site commit 85d77a5..., map above). This is
  the SHA the published `main` must equal; the independent /verify names it again before the push.
- **C2 head**: the tip of `c2` at the merge ask (named in the merge-ask message; it changes with each review fix).
- **Rewrite preservation check** (run once, output above "0 mismatches"): for each `old new` pair in the map,
  `git log -1 --format='%T%x09%P%x09%at %ct%x09%an <%ae>|%cn <%ce>%x09%B'` of both; tree, mapped parent list, both
  dates and the full message must be equal and the new identity must be `weird-ways <weird.ways@proton.me>` twice;
  then each branch's old tip must map to its new tip.

## Lockfile (Outcome 2)

`package-lock.json` (lockfileVersion 3): 91 packages, every `resolved` on `registry.npmjs.org`, 91 `integrity`
(sha512) entries; `node_modules/wrangler` = 4.160.1 (published 2026-11-11, 15 days before this build). Generated with
`sandbox-run --net -- npm install --package-lock-only --ignore-scripts`; `npm ci --ignore-scripts` from it succeeded
in the sandbox.

## Repo request (Outcome 9) -- for the coordinator to file; nothing filed here

Front-desk card entry (`instruction.repository-owner-default` v7):

```
gh.repo.create {"name": "share-links"}
```

Card text for Ben: "Make the empty private repository weird-ways-studio/share-links -- the studio share-links
service (labelled, expiring friend links to static studio apps). Private until you make it public after the history
scan (your call G1). One Face ID tap."

Repository description (set when it is made, or by Ben in Settings): `Studio share links: labelled, expiring friend
links to static studio apps (gate and dashboard Workers).`

After the card's entry is done, from `/home/ben/studio/share-links` (agents' token via `studio-os/scripts/gh`
credential helper, as for other studio repos):

```
node scripts/history-scan.mjs refs/heads/main refs/heads/c2      # must print PASS (deny list merged or --deny <path>)
python3 ~/studio/studio-os/scripts/public_repo_guard.py share-links --all
git remote add origin https://github.com/weird-ways-studio/share-links.git
git push origin refs/heads/main:refs/heads/main
git push origin refs/heads/c2:refs/heads/c2
```

Never `--all`, `--mirror` or `--tags`. Then confirm on GitHub that `main` is `8c10054724...` and has no workflow.

## Builder /verify (before Codex build r2)

- ✓ `npm test` full: 117 tests, 117 pass (after build r1 fixes).
- ✓ history scan (main + c2, deny list from studio-os branch) PASS; ✓ `public_repo_guard.py share-links --all` PASS.
- ✓ `node --check` on every .mjs; ✓ `install-hooks.sh --check` exit 0; ✓ studio-os `tests/test_public_repo_guard.py`
  8 passed on branch share-links-deny.
- ✗ -> fixed: the repo had no CLAUDE.md / Release Checklist (now added, commit "share-links: CLAUDE.md ...").
- ⚠ `git diff --check`: trailing double spaces only in the verbatim Codex review files (markdown line breaks; kept
  verbatim).
- ⚠ size: 277 code lines (see Size), over the 200-line gate and the ~210 estimate (Codex build r1 #8 drift: Ben decides cut or
  keep; justification: the exact workflow checker came from r1 #9).
- ⚠ `studio-health.py --gate` exit 1 with three MEDIUM findings, none from this work: rules snapshot out of date
  (CLAUDE.md and AGENTS.md copies) and 3 close-recap blocks in 7 days.
- ⚠ no active Sprint Brief (latest is 2026-05-20, not this card); the refined card is the scope contract.
- ⚠ the pre-commit guard for share-links is not active until studio-os branch `share-links-deny` merges.
- Independent /verify (an agent other than the builder) is still owed before the merge ask (playbook.sprint step 4).

## Raw evidence (build r2 #5)

Rewrite preservation check, the exact script (old objects still in the local object store, so it re-runs):

```python
import sys,subprocess
S=sys.argv[1]
mp=dict(l.split() for l in open(f'{S}/map.txt'))
def info(c):
    o=subprocess.check_output(['git','log','-1','--format=%T%x09%P%x09%at %ct%x09%an <%ae>|%cn <%ce>%x09%B',c],text=True)
    t,p,d,ids,msg=o.split('\t',4); return t,p.split(),d,ids,msg
bad=0
for old,new in mp.items():
    to,po,do,io,mo=info(old); tn,pn,dn,i_n,mn=info(new)
    if to!=tn or [mp[x] for x in po]!=pn or do!=dn or mo!=mn: bad+=1; print('MISMATCH',old[:10])
    if i_n!='weird-ways <weird.ways@proton.me>|weird-ways <weird.ways@proton.me>': bad+=1; print('ID',new[:10])
for l in open(f'{S}/old-tips.txt'):
    b,old=l.split(); new=subprocess.check_output(['git','rev-parse',old if False else mp[old]],text=True).strip()
    print(b, old,'->',new)
print('commits',len(mp),'mismatches',bad)
```

Its output, re-run now:

```
main aacbb3e7ca672e723920755400cfd5158892eb8f -> 8c10054724470436eeca016519157e8c09646ff1
c1b 2f58951232aeda77657dbad5b72c44704f657b2b -> 75c03e8ba25e112df15c87aa3686b5fa69f129a8
c2 531b2319623b231f7a532284850b6d59c26589a8 -> 62df66799df47c721d89e9dea58a43b7fdc1be02
commits 36 mismatches 0
```

`git ls-tree main .github/` and `git ls-tree -r --name-only main | grep -c workflows`:

```
100644 blob c356d8f1a37459026bcbf615b11f50f6fc95e482	.github/CODEOWNERS
workflow paths on main: 0
```

Lockfile summary (`grep` over package-lock.json):

```
     91 registry.npmjs.org
integrity entries: 91
    "node_modules/wrangler": {
      "version": "4.160.1",
      "resolved": "https://registry.npmjs.org/wrangler/-/wrangler-4.160.1.tgz",
```

## Second history edit (after build r2)

The narrowed range exemption made the scan refuse an example address Codex wrote in REVIEW-codex-C2-build-r1.md
line 13 (the old exemption had hidden it -- the bug r1 #2 named). `git filter-branch --tree-filter` over `f1beb84..c2`
(this card's own unpushed commits) replaced that one example with `100.<x>.<y>.<z>/32` and a redaction note; `git
diff <old c2> <new c2>` shows only that line. `main` and the first rewrite's map are unaffected. Scan after: PASS.

## Second edit, raw preservation check (build r3)

Old c2 tip `be7bde59d417d4a7076356b3f8ef19a7118fb892`, new `b8a238ffedd60f368da405dbb34014ee43a4c2f0`. For each commit of `f1beb84..tip` in order: parents follow the chain, dates, identities and messages equal; tree difference listed:

```
commits 7 7
ec59549946 -> ec59549946 tree diff: none
c767b97c62 -> c767b97c62 tree diff: none
6ada98b549 -> 6ada98b549 tree diff: none
fa13d4e376 -> fa13d4e376 tree diff: none
3841d60bb4 -> 3841d60bb4 tree diff: none
7cce39e1af -> 61a7c948ce tree diff: ['REVIEW-codex-C2-build-r1.md']
be7bde59d4 -> b8a238ffed tree diff: ['REVIEW-codex-C2-build-r1.md']
mismatches 0
```

`git diff be7bde5 b8a238f` is exactly the one-line redaction in REVIEW-codex-C2-build-r1.md line 13.

## Second edit, raw content diffs (after build r4; unreviewed)

`git diff 7cce39e1af 61a7c948ce`:

```diff
diff --git a/REVIEW-codex-C2-build-r1.md b/REVIEW-codex-C2-build-r1.md
index de9941a..ac1282b 100644
--- a/REVIEW-codex-C2-build-r1.md
+++ b/REVIEW-codex-C2-build-r1.md
@@ -10,7 +10,7 @@ The evidence does **not yet show C2’s full Outcome is met**. The committed wor
    **Reason:** Outcome 2 requires semantic assertions and key allowlists at every level. Enforce the reviewed scripts and permitted step fields/values, with refusal fixtures for these mutations.
 
 2. **Fix-now — CIDR exemption bypasses the tailnet-address rule.**  
-   The negative lookahead `(?!\/)` excludes every address followed by `/`, including a host written as `<the original example address>/32`.
+   The negative lookahead `(?!\/)` excludes every address followed by `/`, including a host written as `100.<x>.<y>.<z>/32` (example address redacted by the builder: the history scan refuses any address in the tailnet range).
 
    **Reason:** Outcome 6 requires detection of addresses in the range. Needing the documented range literal does not justify exempting arbitrary host addresses with CIDR suffixes. Narrow the exception and add a refusal fixture for a host with `/32`.
 
```

`git diff be7bde59d4 b8a238ffed`:

```diff
diff --git a/REVIEW-codex-C2-build-r1.md b/REVIEW-codex-C2-build-r1.md
index de9941a..ac1282b 100644
--- a/REVIEW-codex-C2-build-r1.md
+++ b/REVIEW-codex-C2-build-r1.md
@@ -10,7 +10,7 @@ The evidence does **not yet show C2’s full Outcome is met**. The committed wor
    **Reason:** Outcome 2 requires semantic assertions and key allowlists at every level. Enforce the reviewed scripts and permitted step fields/values, with refusal fixtures for these mutations.
 
 2. **Fix-now — CIDR exemption bypasses the tailnet-address rule.**  
-   The negative lookahead `(?!\/)` excludes every address followed by `/`, including a host written as `<the original example address>/32`.
+   The negative lookahead `(?!\/)` excludes every address followed by `/`, including a host written as `100.<x>.<y>.<z>/32` (example address redacted by the builder: the history scan refuses any address in the tailnet range).
 
    **Reason:** Outcome 6 requires detection of addresses in the range. Needing the documented range literal does not justify exempting arbitrary host addresses with CIDR suffixes. Narrow the exception and add a refusal fixture for a host with `/32`.
 
```

The removed line held the example address in the tailnet range (shown here as `<the original example address>` so this file passes the scan); the added line is the redaction. Nothing else differs.

## Push branch (DESIGN-deploy-boundary.md section 8), rehearsed 2026-11-26

GitHub refuses any pushed commit that touches `.github/workflows/` from the agents' token, and `c2`'s history adds
that file in early commits. The pushed branch is a rewritten copy; `c2` itself is not rewritten. Rehearsed in a
scratch clone of this repo at `c2` @d46369d (nothing pushed):

```
git checkout -b c2-pr c2
FILTER_BRANCH_SQUELCH_WARNING=1 git filter-branch --index-filter \
  'git rm -q --cached --ignore-unmatch -r .github/workflows' -- main..c2-pr
git log --oneline main..c2-pr -- .github/workflows        # must print nothing
git update-ref -d refs/original/refs/heads/c2-pr
node scripts/history-scan.mjs --deny <deny list> refs/heads/main refs/heads/c2-pr
git push origin refs/heads/c2-pr:refs/heads/c2-pr
```

Result: commits touching workflows 0; tip tree identical to `c2`'s; 26 commits before and after; one identity
(`weird-ways <weird.ways@proton.me>`, author and committer); based on `main`; history scan of `main` + `c2-pr`:
`52 commits, 98 trees, 137 blobs; PASS`. Re-run on the final `c2` tip before the real push (the tip will move).
Wrangler dry run of the configs the workflow's step 6 writes (fake ids; `sandbox-run`, no network): both
`Total Upload: 0.49 KiB`, `No bindings found.`

## Expected GitHub commits in the history scan (plan ac2d3da0 v5 2.5.8), 2026-11-27

`scripts/history-scan.mjs` lists a commit as `EXPECTED ... (web edit | web merge)` instead of failing it only when:
exactly one author line whose address is exactly benculbert's no-reply address (id read from `gh api
users/benculbert`); exactly one committer line `GitHub` with GitHub's no-reply address; exactly one signature header,
and it is `gpgsig`; one parent (web edit) or two (web merge); and GitHub's GraphQL API, asked about that exact commit
id with the agents' read access (`gh api graphql`), reports `signature.isValid` and `signature.wasSignedByGitHub`
both `true`. Any error, `null` or non-boolean answer fails closed. Content rules still run on the whole commit; only
those two addresses on those two lines are removed from the text they read.

- Tests: `npm test` 133/133 (was 128; 5 new tests holding the refusal fixtures of 2.5.8).
- Live reader: web-flow merge 01c00e0e2b on studio-os -> `{"isValid":true,"wasSignedByGitHub":true}`; agent commit
  24075f9 on share-links -> `null` (unsigned); unknown id -> `null`.
- Mutations (each safeguard removed in turn, history-scan tests re-run): 12 of 13 killed (isValid, wasSignedByGitHub,
  strict `true`, author check, exact author, committer check, parent count, signature-header count/kind, content
  scan on exempt commits, address removal limited to the two lines, exact commit id, throwing reader). Survivor:
  dropping the `e === BEN_NOREPLY` test in the author-line rewrite -- equivalent, because the shape check already
  requires the line to end in exactly that address, and the greedy match takes the last `<...>`; kept as a second
  guard.
- Residual (for review): the author name on a web commit is whatever benculbert's profile name is (today his
  personal name), and it will be public in `main`'s history; the plan pins only the address.
- Codex r1 (REVIEW-codex-C2-histscan-r1.md): 1 fix-now -- the old code cut the two addresses out of the text before
  every rule, so a deny or secret rule matching inside them could not fire. Fixed: every rule reads the untouched
  commit; only the email rule skips each exact address at its bracketed position on its own line. Regression
  fixtures: deny and secret rules matching inside either address fail; the address repeated in the author name
  fails. Mutants: the r1 code fails the new test; dropping the position test fails it; dropping the value test is
  equivalent (at that position the email match is the address itself). Later #2 answered in the scan's header
  comment ("web edit"/"web merge" name the parent count; GitHub's signature shows GitHub made the commit, not that
  Ben was at a browser). `npm test` 134/134.
- The builder's own scan then caught GitHub's no-reply address written in the scan's header comment (blob of
  319d68e, never pushed); reworded, and the two unpushed commits were re-made as one (r1 reviewed 319d68e; the only
  other difference is that comment line).
- Codex r2 (narrowed, REVIEW-codex-C2-histscan-r2.md): r1 #1 resolved, no new findings, 0 fix-now: "Ready to ask Ben to merge C2 (history-scan part): yes". Rounds: r1 1 fix-now + 1 later, r2 0.
