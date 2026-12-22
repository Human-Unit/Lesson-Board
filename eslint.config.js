import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', '.vercel/**'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs}'],
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { caughtErrors: 'none', argsIgnorePattern: '^_' }]
    }
  },
  {
    files: ['*.mjs', 'api/**/*.js', 'scripts/**/*.mjs', 'server/**/*.{mjs,js}', 'tests/**/*.mjs'],
    languageOptions: { globals: globals.node }
  },
  { files: ['client/**/*.js'], languageOptions: { globals: globals.browser } },
  { files: ['sw.js'], languageOptions: { globals: globals.serviceworker } }
];
