<!-- Codex build review r1 of card C4b (314b39a3), 2026-11-28. Invocation: codex exec --skip-git-repo-check -s read-only -o <out> - < bundle (bundle: git diff build/c4..87306f2 of src, schema, test; src/dash-passkeys.mjs; design v6 from refine/c4 9579840). fix-now: 1 (scope: sheets moved to C4e on the cards); later 1 (algorithms aligned in the next commit). -->

**C4b r1: one fix-now finding. The enrollment commit logic otherwise matches section 3.1.**

1. **Fix-now — the two enrollment sheets are missing from the review bundle.**  
   C4b’s current Brain card (`314b39a3`, v1) explicitly includes “Add your passkey” and “Lost phone” as server-rendered text when pages are not yet built. The supplied diff adds JSON endpoints, with no sheets or evidence of their code → “I saved it” → registration flow, recovery warning, or used-secret deletion reminder. This also makes “builder deviations: none” incomplete.

   **Required:** deliver the two sheets and their route evidence. If their ownership should move to C4e, resolve that scope change explicitly before claiming C4b complete.

2. **Later — registration advertises fewer algorithms than verification accepts.**  
   `registrationChallenge()` offers `[-7, -257]`, while `completeEnrollment()` omits `supportedAlgorithmIDs`. The pinned verifier therefore also accepts EdDSA. WebAuthn requires the returned algorithm to match an offered algorithm. Align the generator and verifier, preferably through shared configuration. This is **later** because the additional accepted algorithm does not establish an authorization bypass or weaker cryptography here. Sources: [pinned verifier](https://raw.githubusercontent.com/MasterKale/SimpleWebAuthn/v14.0.3/packages/server/src/registration/verifyRegistrationResponse.ts), [pinned defaults](https://raw.githubusercontent.com/MasterKale/SimpleWebAuthn/v14.0.3/packages/server/src/registration/generateRegistrationOptions.ts), [WebAuthn registration verification](https://www.w3.org/TR/2026/REC-webauthn-3-20260825/#sctn-registering-a-new-credential).

No additional drift or refinement-gap finding.

The supplied code correctly puts request state, expiry, session, mode and challenge checks in the completion guard. Every subsequent write depends on that handler’s fresh claim. Recovery deletes other credentials, raises the revision and voids unused action challenges atomically; success uses the guard and passkey insert rather than cleanup counts. The fixed user handle is appropriate for this single-owner account, and using the unpredictable request ID as the code does not itself bypass the Cloudflare-secret check.

The surviving mutations have plausible redundant checks: the completion guard repeats session checks; request mode is immutable; server verification still requires UV; and the plain passkey insert either succeeds under the claim or throws, rolling back the batch. Their survival alone is not a security finding.

**Evidence limit:** shell execution failed before commands ran. I inspected the supplied tests but did not independently reproduce 271/271, the scans, mutation results, build or `/verify`. The shown lost-acknowledgement test covers `add`, not `recover`.

**What it means:** the backend looks consistent with the scoped security contract, but C4b’s recorded deliverable is incomplete. This review establishes neither live behavior nor satisfaction of the separate D9 prerequisite.

Does the evidence show C4b’s outcomes are met? **No.**

fix-now count: 1