import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Dedicated local ports; 5173 remains available for the separate Msol application.
  server: { host: '127.0.0.1', port: 5183, strictPort: true, proxy: { '/api': 'http://127.0.0.1:5283' } },
  preview: { host: '127.0.0.1', port: 4183, strictPort: true },
});
