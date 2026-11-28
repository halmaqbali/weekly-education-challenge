import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// GitHub Pages has no SPA fallback, so ship index.html as 404.html too.
// Deep links such as /<repo>/auth/confirm?token_hash=... then load the app.
function githubPagesSpaFallback(): Plugin {
  let outDir = 'dist';
  return {
    name: 'github-pages-spa-fallback',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      copyFileSync(resolve(outDir, 'index.html'), resolve(outDir, '404.html'));
    },
  };
}

// GitHub Pages serves project sites from /<repository>/. The base path is
// read from VITE_BASE_PATH (set automatically in the deploy workflow).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const raw = env.VITE_BASE_PATH || '/';
  const base = raw.endsWith('/') ? raw : `${raw}/`;
  return {
    base,
    plugins: [react(), tailwindcss(), githubPagesSpaFallback()],
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          manualChunks: (id: string) => (id.includes('node_modules/@supabase') ? 'supabase' : undefined),
        },
      },
    },
  };
});
