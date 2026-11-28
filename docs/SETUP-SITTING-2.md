# Sitting 2, remaining steps: Visit 3 (Ben's phone sheet)

Card C3a-1 (Brain task 62aaec9f), epic ac2d3da0, plan v5.2 sections 2.5.9, 6.2 and 12. Companion to
`docs/GITHUB-SETTINGS.md` (Visit 3 there is the same three steps; this sheet adds the Cloudflare and 1Password legs,
the order, and what to expect).

## Where you are

The first half of sitting 2 is done (2026-11-28): the Proton mailbox, the Cloudflare account, Zero Trust Free and the
keys. What is left is **Visit 3**: hand GitHub three identifiers and the deploy key, then approve one deployment that
does nothing (an "inert" run: it puts two empty placeholder Workers on Cloudflare, with no data and no pages). It
proves GitHub, the key and Cloudflare are wired together before anything real is deployed. About 10 minutes, all on
the iPhone.

**Do not start until the agent's message says go.** That message carries the passing refusal-proof report (M7 Stage A)
and the independent check of the workflow GitHub stored. Visit 3 stays closed until every Stage A attempt shows the
gate held; an attempt that was "not run" keeps it closed. The message also gives you the two Worker names for step 3
and the commit id for step 6.

Labels: every step is **FROM MEMORY** (none of these screens has been checked on this repository yet), except where
a step says **VERIFIED**. Agents have no route to do any of this: the agents' GitHub token is refused on settings,
and getting a token that could would be a new credential (your call, not a shortcut).

Secrets rule for this whole sheet: the deploy key goes **only into the GitHub field named in step 5**. Never paste it
into the chat or anywhere else. The account id and Worker names are identifiers, not passwords, but keep them out of
the chat too; the repository is public.

## Place 1 -- Cloudflare dashboard (about 2 minutes, Safari)

1. **Copy the account id.** Open `https://dash.cloudflare.com` and stay signed in as the share account
   (you were in the first half). If it asks you to sign in, use the share-account login in vault **Weird Ways --
   Elevated**; the agent's go message names that item's exact title and username (it is not in the credential map
   yet, and the agent adds it after this sitting). If Safari shows a different Cloudflare account, sign out first. On the account's home page tap the three dots next to
   the account name -> **Copy account ID**. Shape: 32 characters, digits and letters a-f. Why: GitHub needs it to
   tell Wrangler (Cloudflare's deploy tool) which account to deploy into. Next: go to GitHub; keep this value on
   the clipboard (the phone holds one value at a time).

## Place 2 -- GitHub in Safari, signed in as benculbert (about 5 minutes)

Your personal GitHub sign-in (not a studio vault item). Repository `weird-ways-studio/share-links`. If a page shows no
**Settings** tab, scroll to the bottom and tap **Desktop version**.

2. **Deploy-key look first (about 1 minute).** Settings -> **Deploy keys**. The list must be **empty** ("There are no
   deploy keys"). Why: a deploy key here would be a second way to write the repository, and the agents' checker
   cannot read this list (GitHub refuses it with 403, so it reports "unreadable", never "empty"). If anything is
   listed, stop and tell the agent; add nothing.
3. **Three variables.** Settings -> Environments -> `share-production` -> **Environment variables** -> **Add
   environment variable**, three times:
   - `CF_ACCOUNT_ID` -- paste the account id from step 1.
   - `GATE_WORKER_NAME` and `DASHBOARD_WORKER_NAME` -- the two names in the agent's message (lowercase letters,
     digits and `-`, starting with a letter, and different from each other).
   Expected: three rows listed under Environment variables. If the run in step 6 stops with "... is not set or
   malformed", one of them has a typo; fix it and re-run.
4. **Go to 1Password** for the key. Return trip: needed because the phone clipboard holds one value, and you copied the
   account id first.

## Place 3 -- 1Password app (about 1 minute)

Open the 1Password app -> vault **Weird Ways -- Elevated** -> item **Cloudflare share - deploy key** (field
`credential`). Tap the `credential` field to copy it. Shape: one line of about 40 letters, digits, `-` and `_`. Do
not reveal it on screen or paste it anywhere but step 5. (The item map `docs/1PASSWORD-ITEMS.md` in studio-os does
not list this item yet; the agent adds it after this sitting. The item needs no username for this step.)

## Place 2 again -- GitHub (about 3 minutes; the one forced return trip, for the clipboard)

5. **The key, last.** Settings -> Environments -> `share-production` -> **Environment secrets** -> **Add environment
   secret** -> name `CLOUDFLARE_API_TOKEN` -> paste -> **Add secret**. Never as a repository secret, never in chat.
   Expected: a secret named `CLOUDFLARE_API_TOKEN` with no value shown. Why last: with the key in place the next step
   can reach Cloudflare, so the variables and the checks come first.
6. **Approve the inert run.** **Actions** -> the `deploy` run for the commit id in the agent's message (it is the
   current tip of `main`) -> if it already finished or stopped, **Re-run all jobs** -> **Review deployments** -> tick
   `share-production` -> **Approve and deploy**. Approve no other run. Expected: green after about a minute.
   Next: tell the agent "done" (no secret in it); it verifies the two placeholder Workers answer inertly and reports.

## If something differs

- **Red run, message "approval gate: ... not benculbert"**: do nothing further; send the line to the agent. The gate
  refuses by design until a workflow change moves its anchor.
- **Red run, "... is not set or malformed"**: a variable from step 3 is wrong or missing.
- **Anything asks for a different login or a new token**: stop; do not create one.
