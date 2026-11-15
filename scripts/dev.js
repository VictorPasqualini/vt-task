// Runs the API (restarting on change) and Vite side by side, with one Ctrl+C for both.
import { spawn } from 'node:child_process';

const procs = [
  ['api', process.execPath, ['--watch-path=server', '--watch-path=shared', '--disable-warning=ExperimentalWarning', '--env-file-if-exists=.env', 'server/index.js']],
  ['web', process.execPath, ['node_modules/vite/bin/vite.js']],
].map(([name, cmd, args]) => {
  const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const tag = name === 'api' ? '\x1b[36m[api]\x1b[0m ' : '\x1b[35m[web]\x1b[0m ';
  const relay = (out) => (chunk) => out.write(chunk.toString().replace(/^(?=.)/gm, tag));
  child.stdout.on('data', relay(process.stdout));
  child.stderr.on('data', relay(process.stderr));
  child.on('exit', (code) => {
    console.log(`${tag}encerrado (${code})`);
    for (const p of procs) p.kill();
    process.exit(code ?? 0);
  });
  return child;
});

process.on('SIGINT', () => procs.forEach((p) => p.kill()));
