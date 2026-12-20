import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { serviceWorkerPlugin } from './tools/pwa/sw-plugin.ts';

/**
 * A production build without the Supabase settings does not fail: Vite inlines `undefined`,
 * `lib/supabase.ts` throws the moment it loads, and the bundler drops everything after it as
 * unreachable. The build reports success and emits a 186 kB stub with no app in it, which is
 * exactly how a deploy can blank the site while every check stays green. This makes it stop.
 */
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
        this.error(
          `Build stopped: ${missing.join(' and ')} ${
            missing.length === 1 ? 'is' : 'are'
          } not set. Without them the bundle is a stub with no app in it.`
        );
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), serviceWorkerPlugin(), requireSupabaseEnv(mode)],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
}));
