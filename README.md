# opencode-codex-peek

Run `/codex-peek` in OpenCode 2.4.4 to check your Codex subscription limits. The
command opens a dialog and works before the first chat message.

## Installation

Requires **OpenCode 2.4.4**. In the project where you use OpenCode, add the npm
package to `plugins` in `opencode.json`, keeping any existing entries:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-codex-peek@0.1.0"]
}
```

One entry loads both the server and terminal UI parts of the plugin. No local
clone or build is needed when using the published package.

## Usage

Run `/codex-peek` in the OpenCode terminal UI to open the limits dialog.

With **Sign in with ChatGPT**, `/codex-peek` shows a link to
[ChatGPT → Usage](https://chatgpt.com/settings/usage). You can keep your current
connection.

If you already use **Codex browser (legacy)** or **Codex device code (legacy)**,
the dialog shows the remaining percentage and local reset time for each window.
This uses the same usage endpoint as the Codex client, which is not a stable
public API.

## Development

Use **Node.js 26.14.0** (see `.node-version`) and its bundled **npm 11.21.3**.
Switch to that version using your Node version manager, then run:

```sh
npm ci
```

```sh
npm run check # Run every check, test and production build
```

To try your local build, replace the npm package entry in your project's
`opencode.json` with the absolute path to this repository:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-codex-peek"]
}
```

## Project structure

```text
src/            TypeScript source code
tests/          Plugin and local ESLint rule tests using Node's test runner
scripts/        The local ESLint module-size rule
dist/           Generated JavaScript (not committed)
```

## Commands

| Command                 | Purpose                                                  |
| ----------------------- | -------------------------------------------------------- |
| `npm run check`         | All checks, tests and build                              |
| `npm run lint`          | All static checks, without modifying files               |
| `npm run typecheck`     | Type checking for source, tests, scripts and JS config   |
| `npm run lint:code`     | ESLint with zero warning tolerance                       |
| `npm run lint:deps`     | Knip in normal and strict production modes               |
| `npm run lint:spell`    | English and Russian spelling                             |
| `npm run lint:markdown` | Markdown structure, including README and docs            |
| `npm run format:check`  | Check formatting without writing changes                 |
| `npm test`              | Test the plugin and the local ESLint module-size rule    |
| `npm run build`         | Compile only `src/` into `dist/`                         |
| `npm run format`        | Explicitly apply formatting                              |
| `npm run lint:fix`      | Explicitly apply available ESLint fixes; review the diff |

All project tools are local npm development dependencies.

## Strictness

- TypeScript checks nullable values, optional property precision, indexed
  access, missing return paths, unused declarations and dependency types.
- Type-aware ESLint rejects `any`, unsafe operations, unchecked assertions,
  ignored promises, implicit truthiness and incomplete switches.
- Source functions need return types and useful JSDoc. Contextual inference is
  allowed; local variables do not need redundant type annotations.
- Complexity is limited to 6, cognitive complexity to 10, nesting to 3,
  parameters to 5, statements to 10, function lines to 40 and file lines to 300.
  Line counts exclude blank and comment-only lines.
- A `try` body may contain at most 2 statements. A module may contain at most 20
  top-level functions/classes, including function-valued variables.
- Import checks reject cycles, unresolved paths and runtime use of development
  dependencies in source code. Keep ordinary ESM `.js` relative imports; no path
  aliases are required.
- Unicorn, SonarJS and security rules complement compiler checks. They do not
  establish that code is free from vulnerabilities.
- Prettier owns formatting: single quotes, 2 spaces, LF and target width 80.
  Markdown allows long code blocks, tables and indivisible links.
- Tests retain type safety, security and async checks, but do not need JSDoc and
  may contain larger functions for fixture tables.
- Disables must name a rule and explain why; unused disables fail. `@ts-ignore`
  and `@ts-nocheck` are forbidden. `@ts-expect-error` needs a description of at
  least 10 characters and must suppress a real error.

Generated files, dependencies and local working artifacts are excluded, not
handwritten source or documentation. TypeScript checks our code against the
OpenCode SDK declarations but skips checking the declarations themselves: the
published SDK declarations require host-only types and have errors under exact
optional type checking.

## CI

GitHub Actions runs static checks and, independently, tests/build on pushes to
`main` and non-draft pull requests targeting `main`. Draft PRs are skipped;
marking one ready for review starts its checks.

CI uses the same Node/npm versions, lock file and commands as local checks.
Actions are pinned to commit hashes and have read-only repository access.
Formatting and lint checks never fix files automatically.

To block merges, configure the repository ruleset or branch protection to
require **Static checks** and **Tests and build**. Workflow YAML alone does not
make checks mandatory.

## Updating tools

Keep direct dependency versions exact and commit `package-lock.json`. Update
TypeScript together with typescript-eslint within its supported peer range.
TypeScript 7 is not yet supported by the selected parser, so this project uses
TypeScript 6.0.3.

Review preset changes on every tooling update, especially `strictTypeChecked`,
and run `npm ci` followed by `npm run check`. Do not use forced installs, legacy
peer resolution or broad rule ignores. Add genuine project terms to
`cspell.json`; do not whitelist spelling mistakes. Update Node/npm pins and CI
action hashes deliberately.
