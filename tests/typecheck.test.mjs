import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, URL } from 'node:url';

import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), (name) =>
  ts.sys.readFile(name),
);
const project = ts.parseJsonConfigFileContent(config.config, ts.sys, root);

/**
 * @param {string} code
 * @param {string} [file]
 */
function diagnostics(code, file = 'src/index.ts') {
  const filename = path.join(root, file);
  const host = ts.createCompilerHost(project.options);
  const original = host.getSourceFile.bind(host);
  host.getSourceFile = (name, version, onError, shouldCreate) =>
    name === filename
      ? ts.createSourceFile(name, code, version, true)
      : original(name, version, onError, shouldCreate);
  return ts.getPreEmitDiagnostics(
    ts.createProgram([filename], { ...project.options, noEmit: true }, host),
  );
}

const cases = [
  {
    name: 'unchecked indexed access',
    bad: 'export const value: string = ["first"][2];',
    good: 'export const value: string = ["first"][2] ?? "fallback";',
    diagnostic: 2322,
  },
  {
    name: 'explicit undefined in optional properties',
    bad: 'export const value: { name?: string } = { name: undefined };',
    good: 'export const value: { name?: string } = {};',
    diagnostic: 2375,
  },
  {
    name: 'implicit any parameters',
    bad: 'export function identity(value) { return value; }',
    good: 'export function identity(value: string): string { return value; }',
    diagnostic: 7006,
  },
  {
    name: 'missing return paths',
    bad: 'export function choose(value: boolean) { if (value) return 1; }',
    good: 'export function choose(value: boolean): number { return value ? 1 : 0; }',
    diagnostic: 7030,
  },
];

for (const sample of cases) {
  await test(`compiler rejects ${sample.name} and accepts the corrected code`, () => {
    const errors = diagnostics(sample.bad);
    assert.ok(
      errors.some((error) => error.code === sample.diagnostic),
      ts.formatDiagnosticsWithColorAndContext(errors, {
        getCurrentDirectory: () => root,
        getCanonicalFileName: (name) => name,
        getNewLine: () => '\n',
      }),
    );
    assert.deepEqual(diagnostics(sample.good), []);
  });
}

await test('the compiler checks test files instead of silently omitting them', () => {
  assert.ok(
    project.fileNames.includes(path.join(root, 'tests/typecheck.test.mjs')),
  );
  const errors = diagnostics(
    '/** @type {number} */ export const value = "wrong";',
    'tests/typecheck.test.mjs',
  );
  assert.ok(errors.some((error) => error.code === 2322));
});

await test('the compiler also checks JavaScript configuration', () => {
  assert.ok(project.fileNames.includes(path.join(root, 'eslint.config.mjs')));
  const errors = diagnostics(
    '/** @type {number} */ export const value = "wrong";',
    'eslint.config.mjs',
  );
  assert.ok(errors.some((error) => error.code === 2322));
});
