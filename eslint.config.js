import baseConfig from '@mikode13/code-quality/base';

export default [
  ...baseConfig,
  {
    ignores: ['vitest.config.ts'],
  },
  {
    files: ['tests/**/*.ts'],
    rules: {
      '@typescript-eslint/require-await': 'off',
    },
  },
];
