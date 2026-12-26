import { defineConfig } from 'vite';

// People type /admin without the last slash
const slash = { name: 'admin-slash', ...Object.fromEntries(['configureServer', 'configurePreviewServer'].map(k => [k, s => { s.middlewares.use((q, r, next) => { if (/^\/admin(\?|$)/.test(q.url)) { r.writeHead(302, { Location: '/admin/' }); r.end(); } else next(); }); }])) };
// Practice mode answers API calls inside the browser. Used by "npm run demo" only.
const demo = { name: 'practice-mode', transformIndexHtml: { order: 'pre', handler: h => h.replace('<script type="module"', '<script type="module" src="/src/demo.js"></script>\n<script type="module"') } };

export default defineConfig(({ mode }) => ({
  appType: 'mpa',
  plugins: [slash, ...(mode === 'demo' ? [demo] : [])],
  server: { proxy: { '/api': 'http://localhost:8787' } }, // "npm run dev" together with "npx wrangler dev"
  build: { outDir: 'site', rolldownOptions: { input: { site: 'index.html', admin: 'admin/index.html' } } },
}));
