import js from '@eslint/js';
import eslintComments from '@eslint-community/eslint-plugin-eslint-comments';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { importX } from 'eslint-plugin-import-x';
import { configs as jsdocConfigs } from 'eslint-plugin-jsdoc';
import security from 'eslint-plugin-security';
import { configs as sonarConfigs } from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';
import { configs as tsConfigs } from 'typescript-eslint';

import { maxModuleMembers } from './scripts/eslint-rules.mjs';

export default defineConfig(
  globalIgnores(['dist/**', 'coverage/**', '.superpowers/**']),
  {
    files: ['**/*.{ts,mjs}'],
    extends: [
      js.configs.recommended,
      tsConfigs.strictTypeChecked,
      tsConfigs.stylisticTypeChecked,
      unicorn.configs.recommended,
      sonarConfigs.recommended,
      security.configs.recommended,
      importX.flatConfigs.recommended,
      importX.flatConfigs.typescript,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
      reportUnusedInlineConfigs: 'error',
    },
    plugins: {
      'eslint-comments': eslintComments,
      local: { rules: { 'max-module-members': maxModuleMembers } },
    },
    settings: {
      'import-x/resolver-next': [createTypeScriptImportResolver()],
    },
    rules: {
      '@typescript-eslint/consistent-type-assertions': [
        'error',
        { assertionStyle: 'never' },
      ],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-floating-promises': [
        'error',
        { ignoreVoid: false },
      ],
      '@typescript-eslint/strict-boolean-expressions': [
        'error',
        {
          allowString: false,
          allowNumber: false,
          allowNullableObject: false,
          allowNullableBoolean: false,
          allowNullableString: false,
          allowNullableNumber: false,
          allowAny: false,
        },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/ban-ts-comment': [
        'error',
        {
          'ts-ignore': true,
          'ts-nocheck': true,
          'ts-check': false,
          'ts-expect-error': 'allow-with-description',
          minimumDescriptionLength: 10,
        },
      ],
      'eslint-comments/require-description': 'error',
      'import-x/no-cycle': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/order': [
        'error',
        {
          alphabetize: { order: 'asc', caseInsensitive: true },
          'newlines-between': 'always',
        },
      ],
      complexity: ['error', 6],
      'sonarjs/cognitive-complexity': ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 5],
      'max-statements': ['error', 10],
      'max-lines-per-function': [
        'error',
        { max: 40, skipBlankLines: true, skipComments: true },
      ],
      'max-lines': [
        'error',
        { max: 300, skipBlankLines: true, skipComments: true },
      ],
      'id-length': ['error', { min: 2, max: 60, properties: 'never' }],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TryStatement > BlockStatement.block[body.length > 2]',
          message: 'Keep try bodies to at most 2 statements.',
        },
      ],
      'local/max-module-members': 'error',
      'no-console': 'error',
      'no-eval': 'error',
      'no-var': 'error',
      eqeqeq: ['error', 'always'],
      'no-empty': ['error', { allowEmptyCatch: false }],
      // Numeric separator enforcement was explicitly excluded by the user.
      'unicorn/numeric-separators-style': 'off',
      // Keep conventional JSDoc formatting for TypeScript and editor tooling.
      'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
    },
  },
  {
    files: ['src/**/*.ts'],
    extends: [jsdocConfigs['flat/recommended-typescript-error']],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'error',
      '@typescript-eslint/explicit-module-boundary-types': 'error',
      '@typescript-eslint/no-magic-numbers': [
        'error',
        {
          ignore: [-1, 0, 1],
          ignoreNumericLiteralTypes: true,
          ignoreReadonlyClassProperties: true,
        },
      ],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'default', format: ['camelCase'] },
        { selector: 'variable', format: ['camelCase', 'UPPER_CASE'] },
        { selector: 'typeLike', format: ['PascalCase'] },
        // eslint-disable-next-line unicorn/no-null -- The rule schema requires null for external property names.
        { selector: 'property', modifiers: ['requiresQuotes'], format: null },
      ],
      'import-x/no-extraneous-dependencies': [
        'error',
        { devDependencies: false },
      ],
      'jsdoc/require-description': 'error',
    },
  },
  {
    files: ['tests/**/*.{ts,mjs}'],
    rules: {
      // Test fixtures contain intentionally invalid code and large case tables.
      'max-lines-per-function': 'off',
      'max-statements': 'off',
      'sonarjs/no-duplicate-string': 'off',
    },
  },
  {
    files: ['src/index.ts'],
    rules: {
      // Remove when the scaffold gains its first real implementation.
      'unicorn/no-empty-file': 'off',
    },
  },
  prettier,
);
