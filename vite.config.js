import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';

// Build the offline inventory from Vite's output, including lazy chunks. Public
// icons and the manifest have stable URLs, so hash their contents too.
export default defineConfig({
  // Browser test profiles contain locked files on Windows.
  server: { watch: { ignored: ['**/.taste-skill/**'] } },
  plugins: [{
    name: 'kito-offline',
    apply: 'build',
    writeBundle({ dir }, bundle) {
      const shell = {};
      const kits = {};
      const icons = readdirSync('public').filter((file) => /^kito-.+\.png$/.test(file));
      const files = [...Object.keys(bundle), 'manifest.webmanifest', ...icons].sort();
      for (const file of files) {
        if (file.endsWith('.map')) continue;
        const data = readFileSync(join(dir, file));
        const integrity = 'sha256-' + createHash('sha256').update(data).digest('base64');
        if (file.endsWith('.glb')) kits['/' + file] = { bytes: data.length, integrity };
        else shell['/' + file] = integrity;
      }
      const version = createHash('sha256').update(JSON.stringify({ shell, kits })).digest('hex').slice(0, 16);
      const worker = readFileSync('src/offline/worker.js', 'utf8');
      writeFileSync(join(dir, 'sw.js'),
        'const { version, shell, kits } = ' + JSON.stringify({ version, shell, kits }) + ';\n' + worker);
    },
  }],
});
