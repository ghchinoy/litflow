import {defineConfig} from 'vite';
import {resolve} from 'path';

export default defineConfig({
  optimizeDeps: {
    entries: ['examples/**/*.html'],
  },
  build: {
    lib: {
      entry: {
        litflow: resolve(import.meta.dirname, 'src/index.ts'),
        theme: resolve(import.meta.dirname, 'src/theme.ts'),
        validate: resolve(import.meta.dirname, 'src/validate.ts'),
        'cli/litflow-validate': resolve(
          import.meta.dirname,
          'src/cli/litflow-validate.ts',
        ),
      },
      formats: ['es'],
    },
    rolldownOptions: {
      // Externalize dependencies that should be provided by the consumer
      // or are large enough to be shared.
      external: [
        /^node:/,
        /^lit/,
        /^@lit-labs\/signals/,
        /^@xyflow\/system/,
        /^d3-/,
        /^signal-polyfill/,
        /^signal-utils/,
      ],
      output: {
        banner: (chunk) =>
          chunk.name === 'cli/litflow-validate' ? '#!/usr/bin/env node\n' : '',
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name].[ext]',
      },
    },
    sourcemap: true,
    minify: true,
  },
});
