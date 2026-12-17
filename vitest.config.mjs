import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		globals: true,
		projects: [
			{
				extends: true,
				test: {
					name: { label: 'unit', color: 'green' },
					include: ['tests/**/*.spec.js']
				}
			}
		]
	}
});
