import assert from 'node:assert/strict';
import { it } from 'node:test';

import { ESLint } from 'eslint';

const eslint = new ESLint();
const code = "export const label = 'ready';\n";
const comments = [
  '// explanation\n',
  '/*\n explanation\n */\n',
  '/**\n * explanation\n */\n',
];

for (const filePath of [
  'src/rpc.ts',
  'scripts/eslint-rules.ts',
  'eslint.config.mjs',
  'scripts/example.js',
  'scripts/example.cjs',
]) {
  const input = filePath.endsWith('.cjs')
    ? "module.exports = 'ready';\n"
    : code;
  for (const comment of comments) {
    await it(`rejects ${comment.trim()} in ${filePath}`, async () => {
      const [result] = await eslint.lintText(comment + input, { filePath });
      assert.ok(result !== undefined);
      assert.ok(
        result.messages.some(
          (message) => message.ruleId === 'no-comments/disallowComments',
        ),
      );
    });
  }

  await it(`accepts comment-free code in ${filePath}`, async () => {
    const [result] = await eslint.lintText(input, { filePath });
    assert.deepEqual(result?.messages, []);
  });
}

for (const comment of comments) {
  await it(`allows ${comment.trim()} in tests`, async () => {
    const [result] = await eslint.lintText(comment + code, {
      filePath: 'tests/module-members.test.mjs',
    });
    assert.deepEqual(result?.messages, []);
  });
}

await it('still lints test code', async () => {
  const [result] = await eslint.lintText('console.log("hello");\n', {
    filePath: 'tests/module-members.test.mjs',
  });
  assert.ok(result !== undefined);
  assert.ok(result.messages.some((message) => message.ruleId === 'no-console'));
});

await it('reports token-separating comments without fixing them', async () => {
  const fixing = new ESLint({ fix: true });
  const [result] = await fixing.lintText(
    'export function seconds(value: number): number {\n  return/* in seconds */value;\n}\n',
    { filePath: 'src/limits.ts' },
  );
  assert.ok(result !== undefined);
  assert.ok(
    result.messages.some(
      (message) => message.ruleId === 'no-comments/disallowComments',
    ),
  );
  assert.equal(result.output, undefined);
});

await it('preserves executable script headers when fixing', async () => {
  const fixing = new ESLint({ fix: true });
  const [result] = await fixing.lintText(
    "#!/usr/bin/env node\nimport process from 'node:process';\n\nprocess.exitCode = 0;\n",
    { filePath: 'eslint.config.mjs' },
  );
  assert.ok(result !== undefined);
  assert.deepEqual(result.messages, []);
  assert.equal(result.output, undefined);
});

for (const comment of [
  '// globally visible limit\n',
  '/* globally visible limit */\n',
  '// eslint configuration explanation\n',
  '/* eslint-disablement explanation */\n',
  '// global limit\n',
  '/* exportedLimit explanation */\n',
  '// exported sharedLimit\n',
]) {
  await it(`rejects directive-like prose: ${comment.trim()}`, async () => {
    const [result] = await eslint.lintText(comment + code, {
      filePath: 'src/rpc.ts',
    });
    assert.ok(result !== undefined);
    assert.ok(
      result.messages.some(
        (message) => message.ruleId === 'no-comments/disallowComments',
      ),
    );
  });
}

await it('allows exported directives used by no-unused-vars in scripts', async () => {
  const scripts = new ESLint({
    overrideConfig: {
      languageOptions: { sourceType: 'script' },
      rules: { 'no-unused-vars': 'error' },
    },
  });
  const [result] = await scripts.lintText(
    '/* exported sharedLimit */\nvar sharedLimit = 100;\n',
    { filePath: 'scripts/example.js' },
  );
  assert.deepEqual(result?.messages, []);

  const [unused] = await scripts.lintText('var sharedLimit = 100;\n', {
    filePath: 'scripts/example.js',
  });
  assert.ok(unused !== undefined);
  assert.ok(
    unused.messages.some((message) => message.ruleId === 'no-unused-vars'),
  );
});

for (const input of [
  '/* global externalLimit: readonly */\n',
  '/* globals externalLimit: readonly */\n',
  '/* eslint "no-console": "error" */\n',
  '// eslint-disable-next-line no-console -- Exercise a supported directive.\nconsole.log("ready");\n',
]) {
  await it(`allows a real directive: ${input.trim()}`, async () => {
    const [result] = await eslint.lintText(input, { filePath: 'src/rpc.ts' });
    assert.ok(result !== undefined);
    assert.equal(
      result.messages.some(
        (message) => message.ruleId === 'no-comments/disallowComments',
      ),
      false,
    );
  });
}
