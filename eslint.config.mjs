import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
	...nextCoreWebVitals,
	...nextTypescript,
	{
		ignores: [
			'node_modules/**',
			'.next/**',
			'.next-e2e/**',
			'out/**',
			'build/**',
			'next-env.d.ts',
			'playwright-report/**',
			'test-results/**',
			'sgu/**',
			'src/generated/**',
		],
	},
	{
		// Configs do Jest são CommonJS.
		files: ['jest.config.js', 'jest.env.js'],
		rules: { '@typescript-eslint/no-require-imports': 'off' },
	},
];

export default eslintConfig;
