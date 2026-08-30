import baseConfig from '@mikode13/code-quality/base';

export default [
	...baseConfig,
	{
		files: ['tests/**/*.ts'],
		rules: {
			'@typescript-eslint/require-await': 'off',
		},
	},
	{
		files: ['vitest.config.ts'],
		languageOptions: {
			parserOptions: {
				projectService: false,
				project: './tests/tsconfig.json',
			},
		},
	},
];
