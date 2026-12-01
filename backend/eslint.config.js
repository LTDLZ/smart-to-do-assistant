import js from '@eslint/js';

/**
 * Lints the application code (src/) and the API tests (tests/).
 * `database/` and `test-*.cjs` are Elina's CommonJS layer and are left as-is.
 */
export default [
  { ignores: ['node_modules/**', 'database/**', 'test-*.cjs'] },

  js.configs.recommended,

  {
    files: ['src/**/*.js', 'tests/**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: {
        AbortSignal: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        clearTimeout: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
];
