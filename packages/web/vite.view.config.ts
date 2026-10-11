import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One build per MCP App view: __VIEW__ is a constant, so the bundler drops the other views' code.
export default defineConfig({
  root: 'src/views',
  plugins: [react(), viteSingleFile()],
  define: { __VIEW__: JSON.stringify(process.env.VIEW) },
  build: { target: 'es2023', rolldownOptions: { input: 'view.html' } },
});
