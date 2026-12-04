import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ESLint } from 'eslint';

const eslint = new ESLint();

await test('a correctly typed documented module passes every source rule', async () => {
  const [result] = await eslint.lintText(
    '/**\n * Greet the caller.\n * @returns A greeting.\n */\nexport function greet(): string { return "hello"; }\n',
    { filePath: 'src/index.ts' },
  );
  assert.deepEqual(result?.messages, []);
});

const samples = [
  {
    name: 'too many module members',
    rule: 'local/max-module-members',
    bad: Array.from(
      { length: 21 },
      (_value, index) =>
        `export function member${String(index)}(): number { return 1; }`,
    ).join('\n'),
    good: Array.from(
      { length: 20 },
      (_value, index) =>
        `export function member${String(index)}(): number { return 1; }`,
    ).join('\n'),
  },
  {
    name: 'explicit any',
    rule: '@typescript-eslint/no-explicit-any',
    bad: 'export const value: any = 1;',
    good: 'export const value: number = 1;',
  },
  {
    name: 'unsafe JSON access',
    rule: '@typescript-eslint/no-unsafe-member-access',
    bad: 'export const value: unknown = JSON.parse("{}").name;',
    good: 'export const value: unknown = JSON.parse("{}");',
  },
  {
    name: 'unhandled promises',
    rule: '@typescript-eslint/no-floating-promises',
    bad: 'Promise.resolve(1);',
    good: 'await Promise.resolve(1);',
  },
  {
    name: 'nullable truthiness',
    rule: '@typescript-eslint/strict-boolean-expressions',
    bad: 'export function check(value: string | null): boolean { return value ? true : false; }',
    good: 'export function check(value: string | null): boolean { return value !== null; }',
  },
  {
    name: 'non-null assertions',
    rule: '@typescript-eslint/no-non-null-assertion',
    bad: 'export function check(value?: string): string { return value!; }',
    good: 'export function check(value?: string): string { return value ?? ""; }',
  },
  {
    name: 'excessive complexity',
    rule: 'complexity',
    bad: 'export function count(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean, f: boolean): number { return Number(a) + Number(b) + Number(c) + Number(d) + Number(e) + (f ? 1 : 0) + (a ? 1 : 0) + (b ? 1 : 0) + (c ? 1 : 0) + (d ? 1 : 0) + (e ? 1 : 0); }',
    good: 'export function count(a: boolean, b: boolean, c: boolean, d: boolean, e: boolean): number { return (a ? 1 : 0) + (b ? 1 : 0) + (c ? 1 : 0) + (d ? 1 : 0) + (e ? 1 : 0); }',
  },
  {
    name: 'long try bodies',
    rule: 'no-restricted-syntax',
    bad: 'try { first(); second(); third(); } catch (error) { throw new Error("Failed", { cause: error }); }',
    good: 'try { first(); second(); } catch (error) { throw new Error("Failed", { cause: error }); }',
  },
  {
    name: 'undocumented functions',
    rule: 'jsdoc/require-jsdoc',
    bad: 'export function greet(): string { return "hello"; }',
    good: '/** Greet the caller. @returns A greeting. */\nexport function greet(): string { return "hello"; }',
  },
  {
    name: 'dynamic code execution',
    rule: 'no-eval',
    bad: 'eval("1 + 1");',
    good: 'export const value = 1 + 1;',
  },
  {
    name: 'unsafe regular expressions',
    rule: 'security/detect-unsafe-regex',
    bad: 'export const pattern = /(a+)+$/;',
    good: 'export const pattern = /a+$/;',
  },
  {
    name: 'runtime dev dependency imports',
    rule: 'import-x/no-extraneous-dependencies',
    bad: 'import ts from "typescript"; export const version = ts.version;',
    good: 'import path from "node:path"; export const separator = path.sep;',
  },
];

for (const sample of samples) {
  await test(`ESLint rejects ${sample.name} and accepts its correction`, async () => {
    const [bad] = await eslint.lintText(sample.bad, {
      filePath: 'src/index.ts',
    });
    const [good] = await eslint.lintText(sample.good, {
      filePath: 'src/index.ts',
    });
    assert.ok(bad !== undefined);
    assert.ok(good !== undefined);
    assert.ok(
      bad.messages.some((message) => message.ruleId === sample.rule),
      JSON.stringify(bad.messages),
    );
    assert.ok(
      good.messages.every((message) => message.ruleId !== sample.rule),
      JSON.stringify(good.messages),
    );
    assert.equal(bad.fatalErrorCount, 0);
    assert.equal(good.fatalErrorCount, 0);
  });
}

await test('unnamed and unused suppressions are rejected', async () => {
  const [unnamed] = await eslint.lintText(
    '/* eslint-disable */\nexport const value = 1;',
    {
      filePath: 'src/index.ts',
    },
  );
  assert.ok(unnamed !== undefined);
  assert.ok(
    unnamed.messages.some(
      (message) => message.ruleId === 'unicorn/no-abusive-eslint-disable',
    ),
  );
  const [unused] = await eslint.lintText(
    '// eslint-disable-next-line no-eval -- Demonstrate an obsolete exception.\nexport const value = 1;',
    { filePath: 'src/index.ts' },
  );
  assert.ok(unused !== undefined);
  assert.ok(
    unused.messages.some((message) =>
      message.message.includes('Unused eslint-disable'),
    ),
  );
});

await test('type-aware and security rules also run on tests and tooling', async () => {
  for (const filePath of ['tests/eslint.test.mjs', 'eslint.config.mjs']) {
    const [result] = await eslint.lintText(
      'Promise.resolve(1);\nexport const pattern = /(a+)+$/;',
      { filePath },
    );
    assert.ok(result !== undefined);
    assert.equal(result.fatalErrorCount, 0, JSON.stringify(result.messages));
    assert.ok(
      result.messages.some(
        (message) =>
          message.ruleId === '@typescript-eslint/no-floating-promises',
      ),
    );
    assert.ok(
      result.messages.some(
        (message) => message.ruleId === 'security/detect-unsafe-regex',
      ),
    );
  }
});
