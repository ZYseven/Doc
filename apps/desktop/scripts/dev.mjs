import { createServer } from 'vite';
import { spawn, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';
import net from 'node:net';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const distMain = path.join(root, 'dist', 'main');
const distPreload = path.join(root, 'dist', 'preload');
fs.mkdirSync(distMain, { recursive: true });
fs.mkdirSync(distPreload, { recursive: true });

// ── 1. Build main and preload ────────────────────────────────────────

console.log('Building main process...');
execSync('node scripts/build-main.mjs', { cwd: root, stdio: 'inherit' });

console.log('Building preload...');
execSync('node scripts/build-preload.mjs', { cwd: root, stdio: 'inherit' });

// ── 2. Port detection ────────────────────────────────────────────────

function isPortAvailable(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.on('error', () => resolve(false));
    server.listen({ port, host: '127.0.0.1' }, () => {
      server.close(() => resolve(true));
    });
  });
}

async function findAvailablePort(start = 5173, end = 5199) {
  for (let port = start; port <= end; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found in range ${start}–${end}`);
}

// ── 3. Start Vite dev server ─────────────────────────────────────────

async function main() {
  let port;
  try {
    port = await findAvailablePort();
  } catch (e) {
    console.error(`\nCould not find an available port.`);
    console.error(`Please free a port in the range 5173–5199 and try again.\n`);
    process.exit(1);
  }

  const devServerUrl = `http://127.0.0.1:${port}`;
  console.log(`Vite dev server port selected: ${port}`);
  console.log(`Vite dev server URL:    ${devServerUrl}`);
  console.log('');

  // Use Vite Node API so we control the port precisely
  const viteServer = await createServer({
    configFile: path.join(root, 'vite.config.ts'),
    server: {
      host: '127.0.0.1',
      port,
      strictPort: true,
    },
  });

  await viteServer.listen();
  viteServer.printUrls();

  // ── 4. Start Electron ──────────────────────────────────────────

  console.log('');
  console.log('Starting Electron...');

  const electronProcess = spawn('npx', ['electron', '.'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      DOC_VITE_DEV_SERVER_URL: devServerUrl,
      NODE_ENV: 'development',
    },
  });

  // ── 5. Cleanup ─────────────────────────────────────────────────

  let closing = false;

  function cleanup() {
    if (closing) return;
    closing = true;

    try { electronProcess.kill(); } catch {}
    viteServer.close().catch(() => {});
    process.exit(0);
  }

  electronProcess.on('close', cleanup);
  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception:', err);
    cleanup();
  });
}

main().catch((err) => {
  console.error('Failed to start dev server:', err.message);
  process.exit(1);
});
