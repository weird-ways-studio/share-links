**All three r2 fix-now findings are resolved in the supplied `42fee43` text.**

Scope: the three fixes and their consequential effects only. No files changed. Independent runtime checks remain blocked by `bwrap: loopback: Failed RTM_NEWADDR: Operation not permitted`; the builder’s reported test was not independently reproduced.

1. **R1 #3 — resolved: Git environment isolation.**  
   Every Git invocation now passes through `g()`, whose `env -i` supplies only the listed variables. Inherited repository selectors, configuration overrides, authentication variables and template settings therefore do not reach Git. System/global configuration is disabled, and initialization explicitly uses the newly created empty template directory. This addresses the original inherited-variable and template defect. [Git environment documentation](https://git-scm.com/docs/git), [template selection](https://git-scm.com/docs/git-init#_template_directory).

2. **R2 authentication regression — resolved.**  
   The environment assignments apply only to the child process launched by `env`; they do not change the shell’s `HOME`, token variables or configuration-directory variables. A1 and A6 consequently retain the same authentication environment. Both comments now correctly identify the two authenticated calls. [GitHub CLI environment documentation](https://cli.github.com/manual/gh_help_environment).

3. **R2 criterion 10 contradiction — resolved.**  
   Criterion 10 explicitly permits GitHub reads of `main`’s current tip in the two required checks, including `git ls-remote refs/heads/main`. That matches the builder-described implementation while preserving the prohibition on unrelated network operations. [Git remote-reference documentation](https://git-scm.com/docs/git-ls-remote).

No new fix-now or later findings caused by these changes. Open fix-now count falls from **3 in r2 to 0 in r3**.

**What it means:** the three defects blocking the setup-procedure review are cleared on inspection. This supports requesting the setup PR merge; it does not establish a deploy PASS, verify the live workflow, or authorize adding the deploy key.

Ready to ask Ben to merge the setup PR: yes  
Open fix-now count: 0