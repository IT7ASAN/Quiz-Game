import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
    plugins: [react()],
    // GitHub Pages project site → relative asset paths
    base: './',
    define: {
        __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
    },
});
