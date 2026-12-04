# TypeScript Project Initialization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans
> to implement this plan task-by-task.

**Goal:** Initialize a minimal TypeScript project with `src/` and `tests/`.

**Architecture:** Source files live in `src/`, tests in `tests/`, generated
JavaScript in `dist/`. Start with an empty module, not invented application
behavior.

**Tech Stack:** Node.js, npm, TypeScript, ESM.

**Spec:** Conversation: initialize the repository using `src/` and `tests/`.

## Global Constraints

- Preserve the existing README, license, and ignore rules.
- No application logic, runtime dependencies, or automatic commits.
- Enable strict type checking.

## Review Focus

- Generated `dist/` and `node_modules/` must remain ignored.
- Test code must not enter the production build.
- The empty test directory must survive a Git checkout.

### Task 1: Initialize and verify the scaffold

**Files:** Create `package.json`, `package-lock.json`, `tsconfig.json`,
`src/index.ts`, `tests/.gitkeep`; extend `README.md`.

**Interfaces:** `npm run build` produces `dist/index.js`; `npm run typecheck`
checks source types without emitting files.

- [x] Create a private ESM package with build and typecheck scripts; install
      TypeScript as a development dependency.
- [x] Configure strict TypeScript with NodeNext module resolution, `src/` as
      root and `dist/` as output.
- [x] Add an empty source module and a tracked placeholder for future tests.
- [x] Document installation, commands, and directory layout.
- [x] Run `npm run typecheck` and `npm run build`; both must exit successfully.
- [x] Verify generated directories are ignored and review `git diff --check`.
