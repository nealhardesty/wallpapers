// What `make lint` checks in every script: syntax, and code that does nothing.
// Style is not its business. Unused arguments are allowed: many functions
// share a signature with their siblings.
import globals from 'globals';

const rules = {
    'no-unused-vars': ['error', { vars: 'local', args: 'none', caughtErrors: 'none' }],
    'no-useless-assignment': 'error',
    'no-unreachable': 'error',
    'no-dupe-keys': 'error',
    'no-dupe-class-members': 'error',
    'no-dupe-args': 'error',
    'no-dupe-else-if': 'error',
    'no-duplicate-case': 'error',
    'no-self-assign': 'error',
};

export default [
    // web/ is classic scripts sharing one global scope, so top-level names are left alone there.
    { files: ['**/*.js'], languageOptions: { sourceType: 'script', globals: globals.browser }, rules },
    { files: ['**/*.mjs'], languageOptions: { sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
      rules: { ...rules, 'no-unused-vars': ['error', { vars: 'all', args: 'none', caughtErrors: 'none' }] } },
];
