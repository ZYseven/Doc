import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const distMain = path.join(root, 'dist', 'main');
const distPreload = path.join(root, 'dist', 'preload');
fs.mkdirSync(distMain, { recursive: true });
fs.mkdirSync(distPreload, { recursive: true });

// Build main and preload first
console.log('Building main process...');
execSync('node scripts/build-main.mjs', { cwd: root, stdio: 'inherit' });
console.log('Building preload...');
execSync('node scripts/build-preload.mjs', { cwd: root, stdio: 'inherit' });

// Start Vite dev server
const vite = spawn('npx', ['vite', '--host'], {
  cwd: root,
  stdio: 'pipe',
  shell: true,
  env: { ...process.env, FORCE_COLOR: '1' },
});

vite.stdout.on('data', (d) => process.stdout.write(d));
vite.stderr.on('data', (d) => process.stderr.write(d));

// Wait for Vite to be ready, then start Electron
let electronStarted = false;
vite.stdout.on('data', (data) => {
  const text = data.toString();
  if (!electronStarted && text.includes('Local:')) {
    electronStarted = true;
    console.log('Starting Electron...');
    const electron = spawn('npx', ['electron', '.'], {
      cwd: root,
      stdio: 'inherit',
      shell: true,
      env: {
        ...process.env,
        VITE_DEV_SERVER_URL: 'http://localhost:5173',
        NODE_ENV: 'development',
      },
    });

    electron.on('close', () => {
      vite.kill();
      process.exit(0);
    });
  }
});

process.on('SIGINT', () => {
  vite.kill();
  process.exit(0);
});
