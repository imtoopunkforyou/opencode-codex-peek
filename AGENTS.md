# Contributor instructions

## Setup

- Read `package.json`, `tsconfig.json` and `eslint.config.mjs`.
- Use Node 26.14.0 and npm 11.21.3, matching `.node-version` and CI.
- Install dependencies with `npm ci`. All tooling comes from npm.
- Do not add Makefile, Python tools, dotenv or numeric-separator checks.

## Code

- Put application TypeScript in `src/` and tests in `tests/`.
- Keep production output in ignored `dist/`; never compile tests into it.
- Use ESM with `.js` relative import paths in TypeScript source.
- Preserve strict type-aware rules. Prefer narrowing `unknown` over `any` or
  assertions, and await promises.
- Add explicit source function return types; use inference for local values and
  contextually typed callbacks.
- Do not add code comments outside `tests/`. ESLint enforces this for TypeScript
  and JavaScript; the plugin permits ESLint/global directives.
- Comments in CI workflows (`.github/workflows/`) are allowed. Keep version
  comments beside actions pinned to commit hashes.
- Fix violations rather than disabling rules. A necessary suppression must name
  its rule and explain why; never add blanket directory exclusions.
- Keep direct dependencies pinned exactly, including tooling.
- Do not invent functions to satisfy linters or describe tooling tests as
  application coverage.

## Verification

- Always run `npm run check` after changes.
- Regular checks must not modify files. Use `npm run format` or
  `npm run lint:fix` explicitly and review their changes.
- Changes to strict rules require a negative example that fails without the rule
  and a corrected example that passes.
- Do not use forced installs or bypass peer dependency checks.
- Do not publish, push, create commits or change GitHub settings unless
  explicitly requested.
