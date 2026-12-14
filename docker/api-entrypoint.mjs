import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const apiDirectory = fileURLToPath(new URL('../apps/api/', import.meta.url));
const api = spawn(process.execPath, ['dist/main.js'], {
  cwd: apiDirectory,
  env: process.env,
  stdio: 'inherit',
});

process.on('SIGINT', () => api.kill('SIGINT'));
process.on('SIGTERM', () => api.kill('SIGTERM'));
api.on('error', (error) => {
  console.error('No se pudo iniciar la API:', error.message);
  process.exitCode = 1;
});
api.on('exit', (code) => {
  process.exitCode = code ?? 1;
});
