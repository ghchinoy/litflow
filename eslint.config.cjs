const gts = require('gts');
const ignores = require('./eslint.ignores.cjs');

const tsPlugin = gts.find((c) => c.plugins && c.plugins['@typescript-eslint'])
  ?.plugins['@typescript-eslint'];

module.exports = [
  {
    ignores: [...ignores, 'vite.config.ts', 'vitest.config.ts'],
  },
  ...gts,
  {
    files: ['**/*.ts', '**/*.tsx'],
    plugins: tsPlugin ? {'@typescript-eslint': tsPlugin} : {},
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-floating-promises': 'off',
      '@typescript-eslint/no-unused-vars': ['warn', {argsIgnorePattern: '^_'}],
      eqeqeq: 'warn',
    },
  },
  {
    files: ['benchmarks/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        fetch: 'readonly',
        setTimeout: 'readonly',
        console: 'readonly',
        document: 'readonly',
        performance: 'readonly',
        getComputedStyle: 'readonly',
      },
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        process: 'readonly',
        console: 'readonly',
      },
    },
  },
];
