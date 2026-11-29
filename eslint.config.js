import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default [
  js.configs.recommended,
  prettier,
  {
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
      'no-console':
        'warn' /* warn not error — console.error is intentional for SW debugging (see README) */,
      eqeqeq: ['error', 'always'],
      curly: ['error', 'all'],
    },
  },
  {
    files: ['scripts/build.js'],
    languageOptions: {
      sourceType: 'module',
      globals: { ...globals.node },
    },
  },
  {
    /* Extension source files are classic scripts (injected via executeScript, not ES modules).
       sourceType: 'script' enables /* exported * / comments so cross-file globals pass. */
    files: ['src/**/*.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        chrome: 'readonly',
        document: 'readonly',
        window: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        Blob: 'readonly',
        URL: 'readonly',
        navigator: 'readonly',
        NodeFilter: 'readonly',
        XMLSerializer: 'readonly',
        Readability: 'readonly',
        TurndownService: 'readonly',
        turndownPluginGfm: 'readonly',
        fetch: 'readonly',
        atob: 'readonly',
        btoa: 'readonly',
        Uint8Array: 'readonly',
        ArrayBuffer: 'readonly',
        FileReader: 'readonly',
        importScripts: 'readonly',
      },
    },
    rules: {
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
    },
  },
  {
    ignores: ['src/lib/*', 'dist/', 'node_modules/'],
  },
];
