import * as esbuild from 'esbuild';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(__dirname, '../src/main');
const out = path.resolve(__dirname, '../dist/main');

await esbuild.build({
  entryPoints: [path.join(src, 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  outfile: path.join(out, 'index.js'),
  external: ['electron', 'better-sqlite3'],
  format: 'cjs',
  sourcemap: true,
});

console.log('Main process built.');
