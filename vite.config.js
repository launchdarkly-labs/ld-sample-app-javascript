import { defineConfig } from 'vite';

// The port the development server listens on.
const PORT = 3000;

export default defineConfig({
    server: {
        port: PORT,
        // Listen on all network interfaces, like the other sample apps.
        host: '0.0.0.0',
        // Stop with an error if the port is busy, instead of using another one.
        strictPort: true,
    },
});
