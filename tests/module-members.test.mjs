import { describe, it } from 'node:test';

import { RuleTester } from 'eslint';
import { parser } from 'typescript-eslint';

import { maxModuleMembers } from '../scripts/eslint-rules.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
const tester = new RuleTester({
  languageOptions: { parser },
});
const functions = Array.from(
  { length: 20 },
  (_value, index) => `export function member${String(index)}() {}`,
).join('\n');

tester.run('max-module-members', maxModuleMembers, {
  valid: [
    { name: 'allows twenty functions', code: functions },
    {
      name: 'ignores interfaces and type aliases',
      code: `${functions}\nexport interface Shape { size: number; }\nexport type Size = number;`,
    },
    {
      name: 'counts a class only once',
      code: 'export class Collection { first() {} second() {} }',
    },
    {
      name: 'ignores ordinary variables',
      code: `${functions}\nexport const version = 1;`,
    },
  ],
  invalid: [
    {
      name: 'counts default exported arrow functions',
      code: `${functions}\nexport default () => 1;`,
      errors: [{ messageId: 'tooMany' }],
    },
    {
      name: 'counts default exported functions',
      code: `${functions}\nexport default function extra() {}`,
      errors: [{ messageId: 'tooMany' }],
    },
    {
      name: 'counts arrow functions',
      code: `${functions}\nconst extra = () => 1;`,
      errors: [{ messageId: 'tooMany' }],
    },
    {
      name: 'counts function expressions',
      code: `${functions}\nconst extra = function () {};`,
      errors: [{ messageId: 'tooMany' }],
    },
    {
      name: 'counts exported classes',
      code: `${functions}\nexport class Extra {}`,
      errors: [{ messageId: 'tooMany' }],
    },
  ],
});
