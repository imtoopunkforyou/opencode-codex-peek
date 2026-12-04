# How to contribute

## Steps

- Make sure you have a [GitHub account](https://github.com/signup/free).
- Submit a ticket for your issue, assuming one does not already exist.
- Fork the repository on GitHub.
- Apply the required changes!
- Send a Pull Request to our original repo. Here's the
  [helpful guide](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/proposing-changes-to-your-work-with-pull-requests/creating-a-pull-request)
  on how to do that.

## Making Changes

- Use **Node.js 26.14.0** (see `.node-version`) and **npm 11.21.3**. Install
  dependencies with `npm ci`.
- Follow our coding style. You can run `npm run lint` to check your code.
- To run the tests, type `npm test`. Application code in `src/` must have 100%
  line, branch and function coverage; this is also enforced in CI.
- To run all checks, tests and the production build, type `npm run check`.
- Keep application TypeScript in `src/` and tests in `tests/`. Use ESM with
  `.js` relative import paths and keep direct dependency versions pinned
  exactly.
- Do not add code comments outside `tests/`. ESLint rejects them in `.ts`,
  `.js`, `.mjs` and `.cjs` files, except for ESLint/global/exported directives
  and shebangs.
- Comments in CI workflows are allowed; keep version comments beside actions
  pinned to commit hashes.
- Use `npm run format` or `npm run lint:fix` explicitly to apply fixes, then
  review the changes. Regular checks do not modify files.

To try your local build, run `npm run build`, then replace the npm package entry
in your project's `opencode.json` with the absolute path to this repository:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["/absolute/path/to/opencode-codex-peek"]
}
```
