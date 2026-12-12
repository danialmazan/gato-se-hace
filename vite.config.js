import { defineConfig } from 'vite';

export default defineConfig({
  base: '/gato-se-hace/',
  build: { rollupOptions: { input: { es: 'index.html', en: 'en/index.html' } } },
  server: { fs: { strict: true } }
});
