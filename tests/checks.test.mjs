/* eslint-disable security/detect-non-literal-fs-filename -- Paths are controlled temporary test fixtures, never user input. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  mkdirSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

/**
 * @param {string} tool
 * @param {string[]} commandArguments
 * @param {string} [input]
 * @param {string} [cwd]
 */
function run(tool, commandArguments, input = '', cwd = root) {
  const result = spawnSync(
    process.execPath,
    [path.join(root, 'node_modules', tool), ...commandArguments],
    { cwd, input, encoding: 'utf8', timeout: 30000 },
  );
  assert.equal(result.error, undefined);
  assert.equal(typeof result.status, 'number');
  return { status: result.status, output: result.stdout + result.stderr };
}

await test('format checking rejects bad formatting without fixing its input', () => {
  const commandArguments = ['--check', '--stdin-filepath', 'src/index.ts'];
  assert.equal(
    run('prettier/bin/prettier.cjs', commandArguments, 'export const value=1\n')
      .status,
    1,
  );
  assert.equal(
    run(
      'prettier/bin/prettier.cjs',
      commandArguments,
      'export const value = 1;\n',
    ).status,
    0,
  );
});

await test('Markdown checking includes headings and accepts a valid document', () => {
  const bad = run(
    'markdownlint-cli2/markdownlint-cli2-bin.mjs',
    ['-', '--no-globs'],
    '#Title\n',
  );
  assert.equal(bad.status, 1, bad.output);
  assert.match(bad.output, /MD018/);
  const good = run(
    'markdownlint-cli2/markdownlint-cli2-bin.mjs',
    ['-', '--no-globs'],
    '# Title\n\nText.\n',
  );
  assert.equal(good.status, 0, good.output);
});

await test('spelling checks English errors but accepts ordinary Russian prose', () => {
  const commandArguments = [
    'lint',
    '--no-progress',
    '--no-summary',
    'stdin://README.md',
  ];
  const typo = ['m', 'i', 's', 'p', 'e', 'l', 'l', 'e', 'd'].join('');
  const bad = run('cspell/bin.mjs', commandArguments, `This is ${typo}.`);
  assert.equal(bad.status, 1, bad.output);
  assert.match(bad.output, /Unknown word/);
  const good = run(
    'cspell/bin.mjs',
    commandArguments,
    'This is the example. Это простой пример.',
  );
  assert.equal(good.status, 0, good.output);
});

await test('dependency checks catch unused modules, packages and transitive imports', (context) => {
  const directory = mkdtempSync(path.join(tmpdir(), 'codex-peek-tooling-'));
  context.after(() => {
    rmSync(directory, { recursive: true, force: true });
  });
  mkdirSync(path.join(directory, 'src'));
  symlinkSync(
    path.join(root, 'node_modules'),
    path.join(directory, 'node_modules'),
    'dir',
  );
  writeFileSync(
    path.join(directory, 'knip.json'),
    readFileSync(path.join(root, 'knip.json')),
  );
  writeFileSync(
    path.join(directory, 'package.json'),
    JSON.stringify({
      name: 'tooling-probe',
      private: true,
      type: 'module',
      dependencies: { picocolors: '1.1.1' },
    }),
  );
  writeFileSync(
    path.join(directory, 'src/index.ts'),
    'import matcher from "picomatch";\nmatcher("*");\n',
  );
  writeFileSync(
    path.join(directory, 'src/unused.ts'),
    'export const unused = 1;\n',
  );
  const bad = run('knip/bin/knip.js', ['--reporter', 'json'], '', directory);
  assert.equal(bad.status, 1, bad.output);
  assert.match(bad.output, /src\/unused\.ts/);
  assert.match(bad.output, /"dependencies":\[\{"name":"picocolors"/);
  assert.match(bad.output, /"unlisted":\[\{"name":"picomatch"/);
  rmSync(path.join(directory, 'src/unused.ts'));
  writeFileSync(path.join(directory, 'src/index.ts'), 'export {};\n');
  writeFileSync(
    path.join(directory, 'package.json'),
    '{"name":"tooling-probe","private":true,"type":"module"}\n',
  );
  const good = run('knip/bin/knip.js', ['--reporter', 'json'], '', directory);
  assert.equal(good.status, 0, good.output);
});
