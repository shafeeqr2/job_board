import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
	build: {
		outDir: 'dist',
	},
	plugins: [react()],
	server: {
		port: 5174,
		proxy: {
			'/api': 'http://localhost:3001',
		},
	},
});


