import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Charge aussi les variables sans préfixe VITE_ (ici : seulement pour le proxy).
  const env = loadEnv(mode, process.cwd(), '');
  const proxyTarget = env.VITE_PROXY_TARGET || 'http://localhost:8000';

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      strictPort: true,
      // En local, le navigateur parle à Vite (même origine) : pas de CORS, et les cookies
      // de session et CSRF sont posés sur localhost:5173.
      proxy: {
        '/api': { target: proxyTarget, changeOrigin: true },
      },
    },
  };
});
