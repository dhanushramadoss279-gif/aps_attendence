import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    build: {
      rollupOptions: { output: { manualChunks: { charts: ['recharts'], vendor: ['react', 'react-dom', 'react-router-dom', 'axios', 'dayjs'] } } },
    },
    server: {
      port: 5173,
      // Same-origin /api in development so the HTTP-only cookie just works
      proxy: { '/api': { target: env.VITE_API_PROXY || 'http://localhost:5000', changeOrigin: true } },
    },
  };
});
