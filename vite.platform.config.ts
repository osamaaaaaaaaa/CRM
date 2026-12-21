import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/** Same guard as the tenant build: a bundle without the Supabase settings is a stub, not a build. */
function requireSupabaseEnv(mode: string): Plugin {
  return {
    name: 'rawafed-require-supabase-env',
    apply: 'build',
    buildStart() {
      const runtime = globalThis as { process?: { env?: Record<string, string | undefined> } };
      const env = { ...loadEnv(mode, '.', 'VITE_'), ...(runtime.process?.env ?? {}) };
      const missing = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'].filter(
        (name) => !env[name]
      );
      if (missing.length > 0) {
        this.error(`Build stopped: ${missing.join(' and ')} not set.`);
      }
    },
  };
}

/** The owner console: one entry, its own output directory, no service worker. */
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), requireSupabaseEnv(mode)],
  build: {
    outDir: 'dist-admin',
    emptyOutDir: true,
    rollupOptions: { input: 'platform/index.html' },
  },
}));
