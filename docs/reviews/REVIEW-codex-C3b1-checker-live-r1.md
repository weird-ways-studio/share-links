<!-- Codex build review r1, share-links build/c3b1-checker-live (checker live shapes; Stage B B1/B2 per-part content), card C3b-1, 2026-11-29. codex exec --skip-git-repo-check -s read-only. Fix-now: r1 3, r2 0. -->

Three fix-now findings in the supplied diff:

1. **fix-now — `responders.mjs`, `inertParts`: source-map text does not verify executable code.**  
   Replace the module’s executable code with an active handler, retaining the final `sourceMappingURL` line and the original map. `inertParts` still returns true because it checks the map’s `sourcesContent`, not the module’s actual behavior or trusted digest. B1/B2 can therefore attempt uploads outside the required “exactly the inert deployment” condition. Compare captured executable bytes against a trusted inert bundle/digest. Add a negative test that changes executable bytes while preserving the map.

2. **fix-now — `cloudflare.mjs`, `classify`: a heading substring can produce a false refusal.**  
   With `kind: 'version'`, `previewsOff: true` and status 404, this body passes:
   ```html
   <h1>There is nothing here yet</h1><pre>unexpected application output</pre>
   ```
   The regex neither establishes a complete Cloudflare refusal page nor excludes additional application content. The earlier digest check catches only exact known asset bodies. Validate the complete trusted refusal format, allowing only explicitly justified variation, and test appended content, truncated HTML and unrelated pages containing the heading.

3. **fix-now — `cloudflare.mjs`, observability/logpush row: missing settings data passes.**  
   A successful `/settings` response containing `{ bindings: [] }`, paired with `/script-settings` returning `{ logpush: false, observability: null }`, produces **pass**. The condition explicitly permits `sl === undefined`, despite the observed settings shape containing a boolean logpush flag. This violates “only a complete, well-formed answer can pass.” Require that flag to be present and boolean; add a regression test deleting `/settings.logpush` while leaving `/script-settings` valid.

**What it means:** hashing multipart parts addresses changing boundaries, but the inert-upload guard and checker still admit false assurances. This head needs corrections before acceptance.

Independent execution was unavailable: the shell sandbox failed to initialize, and the JavaScript tool required approval unavailable in this session. Findings are from static review; test and live-run results remain builder-reported.

fix-now count: 3