import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_TARGET = process.env.API_URL ?? 'http://127.0.0.1:8080';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // W developmencie frontend działa na Vite, a API na Spring Boot (domyślnie :8080). Proxy daje jeden origin,
    // więc ciasteczka sesji i CSRF zachowują się tak samo jak w produkcji.
    proxy: { '/api': API_TARGET },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
