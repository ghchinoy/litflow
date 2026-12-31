import {defineConfig} from 'vite';
import {resolve} from 'path';

export default defineConfig({
  optimizeDeps: {
    entries: ['examples/**/*.html'],
  },
  build: {
    lib: {
      entry: {
        litflow: resolve(__dirname, 'src/index.ts'),
        theme: resolve(__dirname, 'src/theme.ts'),
        'breadboard/runner': resolve(__dirname, 'src/breadboard/runner.ts'),
        'breadboard/lit-flow-runner': resolve(
          __dirname,
          'src/breadboard/lit-flow-runner.ts',
        ),
      },
      formats: ['es'],
    },
    rollupOptions: {
      // Externalize dependencies that should be provided by the consumer
      // or are large enough to be shared.
      external: [
        /^lit/,
        /^@lit-labs\/signals/,
        /^@xyflow\/system/,
        /^@breadboard-ai\//,
        /^d3-/,
        /^idb/,
        /^littlezipper/,
        /^signal-polyfill/,
        /^signal-utils/,
      ],
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: '[name].[ext]',
      },
    },
    sourcemap: true,
    minify: true,
  },
});
