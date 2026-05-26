import * as esbuild from 'esbuild';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(__dirname, '../src/preload');
const out = path.resolve(__dirname, '../dist/preload');

await esbuild.build({
  entryPoints: [path.join(src, 'index.ts')],
  bundle: true,
  platform: 'node',
  target: 'node20',
  outfile: path.join(out, 'index.js'),
  external: ['electron'],
  format: 'cjs',
  sourcemap: true,
});

console.log('Preload script built.');
