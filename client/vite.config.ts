import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * GitHub Pages has no SPA rewrite. Emit a 404.html that returns visitors to
 * the app entry using the configured base path (project Pages or custom
 * domain). HashRouter then handles the client-side route.
 */
function githubPages404(): Plugin {
  let base = '/';
  return {
    name: 'github-pages-404',
    apply: 'build',
    configResolved(config) {
      base = config.base || '/';
    },
    generateBundle() {
      const target = JSON.stringify(base);
      this.emitFile({
        type: 'asset',
        fileName: '404.html',
        source: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>TRON Rescue Engine</title>
    <script>
      window.location.replace(${target} + '#/');
    </script>
  </head>
  <body></body>
</html>
`,
      });
    },
  };
}

export default defineConfig({
  // GitHub Pages serves project sites from /<repository>/. The workflow sets
  // VITE_BASE_PATH to '/<repo>/'. Local development keeps '/'.
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), githubPages404()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY ?? 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
});
