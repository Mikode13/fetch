import baseConfig from '@mikode13/code-quality/base';

export default [
	...baseConfig,
	{
		files: ['tests/**/*.ts'],
		rules: {
			'@typescript-eslint/require-await': 'off',
		},
	},
];
