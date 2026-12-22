import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'www/**', 'ios/**', 'android/**'] },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser } },
    rules: {
      'no-undef': 'error', // a missing import is a crash on tap: catch it here
      'no-unused-vars': ['warn', { args: 'none' }],
    },
  },
  { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } } },
  { files: ['scripts/**', 'tests/**', 'e2e/**', '**/__tests__/**', 'eslint.config.js'], languageOptions: { globals: { ...globals.node } } },
];
