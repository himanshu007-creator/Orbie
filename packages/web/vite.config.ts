import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/mcp': 'http://127.0.0.1:3001', '/admin': 'http://127.0.0.1:3001' } },
  build: {
    target: 'es2023',
    cssCodeSplit: true,
    rolldownOptions: {
      output: {
        codeSplitting: { groups: [{ name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ }] },
      },
    },
  },
});
