import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: Object.fromEntries(
      ['/mcp', '/admin', '/api'].map((p) => [p, process.env.RECEIPTS_API ?? 'http://127.0.0.1:3001']),
    ),
  },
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
