import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'video/**/*.py', 'docs/**'] },
  js.configs.recommended,
  { files: ['src/**/*.js', '*.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.node } } },
  { files: ['tools/**/*.mjs', 'tests/**/*.js', 'tests/**/*.mjs', 'video/**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node, ...globals.browser } } },
  { rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }], eqeqeq: ['error', 'smart'], 'prefer-const': 'error', 'no-var': 'error' } },
];
