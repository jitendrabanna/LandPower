import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['dist/**', 'node_modules/**', 'preview/**', 'reference/**', 'verification/i2-08/baseline-dist/**'] },
  js.configs.recommended,
  {
    files: ['verification/b5-*/**/*.mjs', 'verification/uat-latest-release/*.mjs', 'release/**/*.mjs'],
    languageOptions: {
      globals: { process: 'readonly', URL: 'readonly', structuredClone: 'readonly', console: 'readonly', fetch: 'readonly', Buffer: 'readonly' },
    },
  },
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
    },
  },
];
