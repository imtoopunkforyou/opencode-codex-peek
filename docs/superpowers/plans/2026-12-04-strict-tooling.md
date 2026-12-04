# Strict TypeScript Tooling Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task.

**Status:** Implemented. Clean installation and full local acceptance checks
pass.

**Follow-up:** At the user's request, the 25 third-party tooling tests were
removed after initial acceptance. The 9 tests of our local ESLint rule remain.
All static checks and the build remain part of `npm run check`. The completed
tasks below describe the original implementation and its initial verification.

**Goal:** Provide strict, reproducible static checks and GitHub CI comparable to
the user's `price-hunter` project, adapted to TypeScript.

**Architecture:** ESLint owns code-quality checks, TypeScript owns type
checking, Prettier owns formatting, Knip owns project-wide dependency and
dead-code analysis. Dedicated tools check spelling and Markdown. Local commands
and CI use the same checked-in configuration.

**Tech Stack:** Node.js LTS, npm, TypeScript, ESLint flat config,
typescript-eslint, Unicorn, SonarJS, import-x, JSDoc, security, Prettier, Knip,
CSpell and markdownlint-cli2. All tooling is managed through npm.

**Spec:** User request in this conversation and the proposed policy below.
Reference configuration was read from `/Users/imtoopunkforyou/price-hunter`:
`pyproject.toml`, `ruff.toml`, `setup.cfg`, `.pymarkdown`, `Makefile`,
`AGENTS.md`, `.github/workflows/lint.yaml` and `tests.yaml`.

## Research findings

- The reference has seven linters plus mypy, not six. The user explicitly
  excluded flake8-digit-separator and dotenv-linter from this project's scope.
- Ruff selects `ALL`, cyclomatic complexity is limited to 6, line width is 80,
  quotes are single. Existing exceptions are project-specific.
- WPS adds naming, consistency, complexity and design restrictions. Explicit
  overrides include maximum try body 2, module members 20, name length 60.
  WPS214 is ignored, so `max-methods = 20` is not enforced.
- Deptry checks missing, unused, transitive and misplaced dev dependencies;
  current upstream also documents a standard-library dependency check.
- Codespell detects known misspellings rather than all unknown words. CSpell is
  a broader dictionary-based check, not an identical replacement.
- PyMarkdown checks CommonMark/GFM structure. Its MD024 configuration maps to
  markdownlint's `siblings_only: true`.
- Mypy rejects untyped definitions/calls and unsafe Any leakage, and checks
  stale ignores and redundant casts. The reference excludes tests from its mypy
  invocation, while Ruff still checks them.
- Reference CI runs on push to main and non-draft PRs targeting main. It does
  not verify formatting; Ruff has automatic fixes configured. Markdown checking
  explicitly excludes README.
- This project currently has only an empty source module and no tests or CI. Its
  `strict: true` does not enable all optional compiler checks.

## Approaches considered

1. **Only npm tools (recommended):** one runtime and dependency manager; CSpell
   and markdownlint provide native Node/editor integration.
2. **Retain language-independent Python tools:** codespell and PyMarkdown can
   scan TS repositories too, but require another runtime without improving
   coverage for the requested checks.

The user approved option 1. Neither numeric-separator enforcement nor dotenv
linting is required.

## Proposed policy

### Versions and reproducibility

- Use Node 26 LTS for development and CI; select and pin an exact available
  patch in `.node-version` during implementation. Declare the supported major in
  `package.json#engines`; use the same npm version locally and CI.
- Registry research found TypeScript 7.0.2 and typescript-eslint 8.74.0, whose
  declared TS peer range is `>=4.8.4 <6.1.0`. Proposed compatible baseline:
  TypeScript 6.0.3 and typescript-eslint 8.74.0, subject to installation and
  smoke checks.
- Candidate compatible peers: ESLint 10.16.0, Unicorn 80.0.0, SonarJS 4.2.3,
  import-x 4.19.0. Resolve the whole dependency graph normally; never use
  `--force`, `--legacy-peer-deps`, or suppress unsupported TypeScript warnings.
- Pin direct tooling versions exactly and commit `package-lock.json`. Use
  `npm ci` in CI.
- Review preset changes on upgrades: strict-type-checked can change its rules
  outside a major release.

### Type checking

- Root `tsconfig.json`: no emit, include `src/`, `tests/`, tooling scripts and
  JS configuration with `allowJs` and `checkJs`.
- `tsconfig.build.json`: extend root, include only `src/**/*.ts`, set
  `rootDir: src`, `outDir: dist`, `noEmit: false`, `noEmitOnError: true`.
- Keep `NodeNext`, ESM and `verbatimModuleSyntax`.
- Enable `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
  `noImplicitOverride`, `noPropertyAccessFromIndexSignature`,
  `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noUnusedLocals`,
  `noUnusedParameters`, `noUncheckedSideEffectImports`,
  `forceConsistentCasingInFileNames`.
- Set `allowUnreachableCode: false`, `allowUnusedLabels: false`,
  `skipLibCheck: false`. Use explicit Node types and no accidental DOM lib.
- Tests retain strict type checking; contextual callback inference is valid.

### Code quality and design

- Base: `@eslint/js` recommended, typescript-eslint `strictTypeChecked` and
  `stylisticTypeChecked`; typed linting via `projectService: true`.
- Add Unicorn recommended, SonarJS recommended, security recommended, import-x
  recommended/TypeScript and JSDoc TypeScript error presets. Scope
  framework-specific rules to relevant files, not all source files. Disable
  `unicorn/numeric-separators-style`: numeric-separator enforcement is
  explicitly outside the requested scope.
- Finish with `eslint-config-prettier`; no duplicate formatting rules. Do not
  blindly enable ESLint/typescript-eslint `all`: it includes contradictory
  policies, not just stricter versions of one policy.
- Explicitly reject `any`, unsafe assignments/calls/member access/returns,
  non-null assertions, general type assertions (allow `as const`), ignored
  promises, misused promises, unnecessary conditions/casts.
- Strict booleans: do not allow implicit string, number, any or nullable
  truthiness; enable exhaustive switch checking.
- Require declared return types for source functions and typed public
  boundaries. Do not require redundant annotations on inferred locals.
- Ban `@ts-ignore` and `@ts-nocheck`; permit `@ts-expect-error` only with a
  description of at least 10 characters. Compiler rejects unused ones.
- Cyclomatic complexity 6; cognitive complexity 10; nesting depth 3; parameters
  5; statements per function 10; function lines 40; file lines 300, excluding
  blank/comment-only lines.
- Names: camelCase values/functions, PascalCase types/classes, UPPER_CASE
  constants permitted; maximum identifier length 60. Kebab-case filenames.
  External quoted property names are exempt from renaming, not from validation.
- Enforce a maximum try body of 2 direct statements using an AST selector,
  verified against a positive/negative example.
- WPS module-member limit 20: a small local ESLint rule only for this explicitly
  requested reference restriction; count top-level functions, function-valued
  variables and classes, including exported declarations. Do not count
  interfaces/type aliases/imports or methods twice.
- Require useful JSDoc for source declarations through the TS preset, without
  repeating TS type annotations in comments. Tests need no JSDoc.
- Reject eval, debugger, var, loose equality, empty catches and console in
  source. Future intentional CLI output needs a narrow boundary override.
- Warnings fail: `eslint . --max-warnings 0`. Stale disables fail; suppressions
  require a named rule and an explanation.
- Test overrides may relax documentation, magic numbers and function size; they
  must not disable type safety, security or async correctness.

### Limits of equivalence

- This is analogous strictness, not complete rule-for-rule WPS parity: Jones
  scores and Python-specific syntax restrictions are not translated. Document
  those gaps rather than claim SonarJS reproduces all WPS rules.

### Imports and dependencies

- Use import-x with the TS resolver for unresolved imports, duplicates, cycles,
  consistent ordering and no undeclared external dependencies.
- Reject runtime imports from devDependencies in `src/`; allow dev imports in
  tests/config/scripts. Preserve legitimate type-only dev imports.
- Run both normal Knip and `knip --production --strict`. Strict mode implies
  production mode and does not replace normal Knip.
- Configure actual entry points, project files, tooling and tests. Do not mark
  all source files as entries: that hides unused modules.
- Check unused dependencies/files/exports, missing dependencies and transitive
  imports. No blanket `ignoreDependencies`.
- Keep ordinary relative ESM `.js` imports: a Python absolute-import convention
  does not justify a TS alias/build resolver change.

### Formatting and documentation

- Prettier: single quotes, width 80, LF, 2-space indentation. Width is a
  wrapping preference, not a universal hard line-length limit.
- CSpell checks source, tests, config and docs; add Russian dictionary for
  Russian text and a short reviewed project-terms list.
- markdownlint-cli2 checks all Markdown, including README and plan docs: MD024
  siblings only, heading/fence/list/link checks, width 80 with documented
  code-block/table exceptions aligned with Prettier.
- Exclude generated/vendor/cache directories and lock files from text checks,
  not handwritten source/docs.

## Global Constraints

- Implementation was authorized after the npm-only scope clarification.
- Do not modify `price-hunter` or read its secret `.env` contents.
- Retain `src/` and `tests/`; keep test/config output out of `dist/`.
- All regular checks are read-only. Autofix commands are separate.
- No disabled whole directories to make the current empty module pass. If
  Unicorn rejects the placeholder, keep an explained path-specific exception
  only until real source replaces it; do not invent an API.
- No auto-commits, publishing, pushes, coverage thresholds or new app features.
- No claim of zero security bugs: these are static checks, not a security audit.

## Review Focus

- Tests/config silently omitted from typed linting: probe all three scopes.
- Runtime dev/transitive imports hidden by installed packages: negative probes.
- Empty project/test scopes incorrectly reported as checked: explicit status.
- Fixes or broad ignores hiding violations: read-only commands and fixture
  tests.
- A workflow file alone not blocking merges: required GitHub status checks are a
  separate repository setting, not activated by YAML.

## Task 1: Compatible toolchain and compiler checks

**Files:** Modify `package.json`, `package-lock.json`, `tsconfig.json`. Create
`.node-version`, `.npmrc`, `tsconfig.build.json`, `tests/typecheck.test.mjs`.

**Interfaces:** `npm run typecheck` checks all first-party TS and tooling JS;
`npm run build` emits only source code. `npm test` uses Node's built-in test
runner for tooling checks, without an additional test framework.

- [x] Add test cases using isolated compiler programs for indexed access without
      undefined checks, assigning undefined to an optional property, implicit
      any and missing returns. Assert compiler errors and the expected
      diagnostic, not an unrelated parser failure.
- [x] Confirm current settings miss at least the indexed/optional cases.
- [x] Pin/install the compatible toolchain, configure compilers and scripts. Set
      npm `save-exact=true` and `engine-strict=true`.
- [x] Verify each bad case fails and a corrected paired case passes. Include an
      invalid test file and invalid tooling JS file to prove scope.
- [x] Run `npm run typecheck`, `npm run build`; assert no emitted `tests/`,
      config or tooling scripts under `dist/`.

## Task 2: Strict ESLint and explicit WPS restriction

**Files:** Create `eslint.config.mjs`, `scripts/eslint-rules.mjs`; extend
`tests/eslint.test.mjs`, `tests/module-members.test.mjs`, `package.json`,
`package-lock.json`.

**Interfaces:** `npm run lint:code` is read-only with zero warning tolerance;
`lint:fix` is an explicit separate opt-in command.

- [x] Add negative/positive pairs for any, unsafe JSON access, an unhandled
      promise, truthy nullable value, non-null assertion, complexity 7 versus 6,
      try body 3 versus 2, 21 versus 20 module members, missing JSDoc,
      unnamed/stale suppression and a security violation. Assert actual rule
      IDs; corrections remove the targeted violation and a canonical valid
      module passes every source rule.
- [x] Implement the flat config and only the one local rule described above.
      Test exported functions, arrow declarations and classes in its count.
- [x] Inspect resolved ESLint configuration for representative source, test and
      config paths: test overrides must not erase type-aware/security rules.
- [x] Run `npm run lint:code` and the tooling tests; require both green.

## Task 3: Dependencies, formatting, spelling and Markdown

**Files:** Create `knip.json`, `.prettierrc.json`, `.prettierignore`,
`cspell.json`, `.markdownlint-cli2.jsonc`; create `tests/checks.test.mjs`,
`package.json`, `package-lock.json`.

**Interfaces:** Read-only `lint:deps`, `format:check`, `lint:spell`,
`lint:markdown`; explicit `format` writes changes.

- [x] Add isolated probes for an unused declared dependency, a transitive import
      and a source runtime import from devDependencies. Add a harmless unused
      source module to prove entry-point configuration.
- [x] Configure import/Knip checks and ensure every probe fails for the intended
      reason. Existing tooling dependencies must be recognized as used.
- [x] Add probes for incorrectly formatted TS, an English misspelling and
      malformed Markdown. Run real commands; each must fail, corrected versions
      pass. Prove ordinary Russian prose passes without excluding the whole
      document.
- [x] Verify `format:check` and lint commands leave content unchanged. Fix
      existing README/plan formatting, not their ignore coverage.

## Task 4: GitHub CI and local command parity

**Files:** Create `.github/workflows/lint.yaml`, `.github/workflows/tests.yaml`;
extend `package.json`.

**Interfaces:** `npm run lint` runs type, code, format, dependency, spelling and
Markdown checks; `npm run check` adds tests and production build. CI uses these
same constituent commands with clear step names.

- [x] Configure push to main and PRs targeting main, including
      opened/synchronize/reopened/ready_for_review events. Preserve skipping
      draft PR jobs from the reference; document that policy.
- [x] Use `permissions: contents: read`, Ubuntu runner, pinned action SHAs, Node
      from `.node-version`, npm cache keyed by lockfile and `npm ci`. Set
      `persist-credentials: false` for checkout.
- [x] Use no application secrets, privileged PR triggers, `continue-on-error`,
      autofix or silent fallbacks.
- [x] Set job timeouts and concurrency cancellation for superseded runs. Do not
      add path filters that bypass checks on docs or config changes.
- [x] Lint workflow: typecheck, code, format, deps, spell, Markdown. Tests
      workflow: tooling tests and production build. Neither requires the other
      to succeed first, so lint failures do not hide test failures.
- [x] Validate workflow YAML with Prettier and review GitHub-specific settings.
      Exercise negative probes locally and ensure their commands are the ones
      called by CI. Actual GitHub execution is verified after user-authorized
      push.
- [x] Document making both job statuses required in branch protection/rulesets.
      Do not change GitHub settings without separate authorization.

## Task 5: Documentation and acceptance

**Files:** Update `README.md`; add root `AGENTS.md`.

**Interfaces:** One contributor-facing setup/check procedure, identical for
humans and coding agents.

- [x] Document Node/npm setup, every npm command, strictness policy, supported
      exclusions and upgrade procedure.
- [x] Record differences from Python: TS inference, relative imports, WPS gaps
      and stronger test type checking. Record numeric-separator and dotenv
      checks as deliberately excluded by the user.
- [x] Run from a reproducible install: `npm ci`, `npm run check`,
      `git diff --check`. All applicable checks must pass.
- [x] Verify a representative negative probe loses its diagnostic when its rule
      is disabled through an in-memory override; the compiler baseline and
      module-count regression also demonstrated real failing cases.
- [x] Report checked/skipped scopes separately. Do not call config-checking
      tests application coverage; no application behavior exists yet.

## Implementation notes

- Node 26.14.0 and its bundled npm 11.21.3 are pinned. All project tools are npm
  development dependencies; TypeScript 6.0.3 satisfies the parser peers.
- Tests are split into four focused files rather than one tooling test file.
  Compiler probes replace source text in memory instead of writing invalid files
  into the source tree.
- Local checks pass after `npm ci`: 34 tests, strict lint, type checking,
  formatting, both dependency modes, spelling, Markdown and source-only build.
- A content-hash comparison before/after `npm run lint` confirmed that static
  checks do not modify repository files.
- Conventional JSDoc formatting is retained instead of Unicorn's opposing
  asterisk preference. The isolated filesystem test has one explained
  path-validation warning exception; other security checks remain active.
- Review found and fixed a default-exported arrow-function counting gap: its new
  test failed before the selector fix and passes after it.
- Review was performed locally without a separate reviewer agent. GitHub
  execution and required-check settings are not verified or changed.
- The npm-only requirement excludes actionlint. Prettier validates YAML parsing;
  GitHub-specific settings were reviewed, not schema-validated.
- `npm audit` reports four low-severity findings in the Markdown tool's
  development dependency chain, all stemming from
  [the upstream security advisory](https://github.com/advisories/GHSA-238p-pmpm-9mq7).
  No forced downgrade or unverified cross-major override was applied.
  `npm audit --omit=dev` reports zero vulnerabilities.
- Work is on `chore/strict-tooling`; no commits or pushes were created.

## Research sources

Read on 2026-12-04; versions are a research snapshot, not installed proof.

- [Ruff rule selection and fixes](https://docs.astral.sh/ruff/linter/)
- [WPS complexity rules](https://wemake-python-styleguide.readthedocs.io/en/latest/pages/usage/violations/complexity.html)
- [Deptry rules](https://github.com/fpgmaas/deptry/blob/main/docs/rules-violations.md)
- [Codespell behavior](https://github.com/codespell-project/codespell)
- [PyMarkdown concepts](https://pymarkdown.readthedocs.io/en/latest/)
- [Mypy strictness](https://mypy.readthedocs.io/en/stable/existing_code.html)
- [typescript-eslint configs](https://typescript-eslint.io/users/configs/)
- [Typed linting](https://typescript-eslint.io/getting-started/typed-linting/)
- [Supported dependency versions](https://typescript-eslint.io/users/dependency-versions/)
- [Indexed access](https://www.typescriptlang.org/tsconfig/noUncheckedIndexedAccess.html)
- [Optional property precision](https://www.typescriptlang.org/tsconfig/exactOptionalPropertyTypes.html)
- [Unicorn rules](https://github.com/sindresorhus/eslint-plugin-unicorn)
- [Published SonarJS documentation](https://unpkg.com/eslint-plugin-sonarjs@4.2.3/README.md)
- [import-x](https://github.com/un-ts/eslint-plugin-import-x)
- [JSDoc TS presets](https://github.com/gajus/eslint-plugin-jsdoc)
- [Security plugin and false positives](https://github.com/eslint-community/eslint-plugin-security)
- [Prettier integration](https://prettier.io/docs/integrating-with-linters)
- [Knip production/strict semantics](https://knip.dev/features/production-mode)
- [CSpell](https://github.com/streetsidesoftware/cspell)
- [markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2)
- [Node release schedule](https://github.com/nodejs/Release/blob/main/schedule.json)
- [setup-node cache and lock files](https://github.com/actions/setup-node)
- [GitHub workflow syntax](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax)
- Package versions/engines/peers were additionally checked against the npm
  registry.
