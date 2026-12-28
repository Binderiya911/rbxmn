// Builds the Svelte islands in web/ into public/dist/.
//
// The pages stay plain HTML served by Express; each one that wants islands
// links /dist/<page>.css and loads /dist/<page>.js as a module. Those are
// logical names: every built file carries a content hash, and the server swaps
// in the real name from manifest.json (see src/middleware/built-assets.js).
//
// Scripts are emitted as .mjs, and must stay that way. public/ is traced into
// the Vercel function, and Vercel's builder rewrites every ES-module .js file
// it finds there to CommonJS, which a browser cannot run. It skips .mjs.
import { defineConfig } from 'vite';
import { svelte, vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  plugins: [tailwindcss(), svelte({ preprocess: vitePreprocess() })],
  // Served by Express from public/, so built files live under /dist/.
  base: '/dist/',
  publicDir: false,
  build: {
    outDir: here('./public/dist'),
    emptyOutDir: true,
    manifest: 'manifest.json',
    target: 'es2022',
    cssCodeSplit: true,
    rollupOptions: {
      input: { arcade: here('./web/arcade.js'), home: here('./web/home.ts'), site: here('./web/site.ts'), app: here('./web/app.ts') },
      output: {
        entryFileNames: '[name]-[hash].mjs',
        chunkFileNames: 'chunks/[name]-[hash].mjs',
        assetFileNames: (asset) =>
          asset.names?.some((name) => name.endsWith('.css')) ? '[name]-[hash][extname]' : 'assets/[name]-[hash][extname]'
      }
    }
  }
});
