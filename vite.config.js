import { readdirSync } from 'node:fs';
import { defineConfig } from 'vite';

/** Daftar semua aset, supaya aplikasi yang terpasang bisa menyimpannya untuk dimainkan tanpa internet. */
const assetList = {
  name: 'asset-list', apply: 'build',
  generateBundle() {
    const files = readdirSync('public/assets', { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => `${f.parentPath}/${f.name}`.replaceAll('\\', '/').replace(/^.*?public\//, ''));
    this.emitFile({ type: 'asset', fileName: 'assets.json', source: JSON.stringify(files) });
  },
};

// base relatif: hasil build jalan di GitHub Pages (/nama-repo/) maupun Cloudflare Pages (/).
export default defineConfig({
  base: './',
  plugins: [assetList],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 5000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('rapier3d')) return 'rapier';
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
  },
});
