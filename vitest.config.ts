import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const from = (relative: string) => path.resolve(import.meta.dirname, relative);

/** `@/` means the root of whichever project is being tested, as it does in each tsconfig. */
function project(name: string, directory: string, environment: 'jsdom' | 'node', root = 'src') {
  return {
    root: from(directory),
    plugins: [react()],
    resolve: {
      alias: {
        '@/': `${from(path.join(directory, root))}/`,
        '@colosseum/core/': `${from('packages/core/src')}/`,
        '@colosseum/ui/': `${from('packages/ui/src')}/`,
      },
    },
    test: {
      name,
      environment,
      // The hub's own address, so shared cookies and the key vault behave as they do there.
      environmentOptions: { jsdom: { url: 'https://ithrykosyx.com/' } },
      include: [`${root}/**/*.test.{ts,tsx}`],
    },
  };
}

export default defineConfig({
  test: {
    projects: [
      project('core', 'packages/core', 'jsdom'),
      project('ui', 'packages/ui', 'jsdom'),
      project('site', 'apps/site', 'jsdom'),
      {
        ...project('scripts', '.', 'node', '.'),
        test: { name: 'scripts', environment: 'node', include: ['scripts/**/*.test.ts'] },
      },
    ],
    coverage: { include: ['packages/*/src/**', 'apps/*/src/**', 'scripts/**'] },
  },
});
