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
]) {
  for (const comment of comments) {
    await it(`rejects ${comment.trim()} in ${filePath}`, async () => {
      const [result] = await eslint.lintText(comment + code, { filePath });
      assert.ok(result !== undefined);
      assert.ok(
        result.messages.some(
          (message) => message.ruleId === 'no-comments/disallowComments',
        ),
      );
    });
  }

  await it(`accepts comment-free code in ${filePath}`, async () => {
    const [result] = await eslint.lintText(code, { filePath });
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
