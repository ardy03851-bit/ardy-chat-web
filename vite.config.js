import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
export default defineConfig({
  base: './',
  plugins: [{
    name: 'version-offline-shell',
    apply: 'build',
    generateBundle(_options, bundle) {
      const source = readFileSync(new URL('./public/sw.js', import.meta.url), 'utf8');
      const fingerprint = createHash('sha256').update(
        Object.keys(bundle).sort().join('|') + source
      ).digest('hex').slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: source.replace('ardy-chat-web-shell-v1.0.0', `ardy-chat-web-shell-${fingerprint}`)
      });
    }
  }],
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  server: { host: '0.0.0.0', port: 3000 }
});
