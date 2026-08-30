/**
 * Vitest globalSetup for the smoke suite: spawns the real, contract-driven
 * mock server (mock-server/server.ts) on a dedicated port and waits for it
 * to actually accept connections before any smoke test runs, then tears
 * it down afterwards. This is what makes the smoke tests genuine
 * real-HTTP tests against a running server — not mocked fetch calls.
 *
 * Spawns tsx's CLI entry directly with `process.execPath` (no `shell:
 * true` wrapper) specifically so the child is the actual node process
 * running the server, not a shell wrapping it — a shell-wrapped child on
 * Windows survived `child.kill()` in earlier testing here (the shell
 * process died, tsx's node process didn't), leaving an orphaned server
 * bound to the port for the next run.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

export const SMOKE_MOCK_PORT = 4200;

const require = createRequire(import.meta.url);
// tsx's package.json declares "bin": "./dist/cli.mjs" but does not expose
// that path via "exports", so require.resolve('tsx/dist/cli.mjs') fails
// with ERR_PACKAGE_PATH_NOT_EXPORTED (confirmed by actually running it).
// Resolving the package.json (which *is* an exported subpath) and joining
// its declared "bin" path works around that.
const tsxPkgPath = require.resolve('tsx/package.json');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const tsxPkg = require('tsx/package.json') as { bin: string };
const tsxCli = join(dirname(tsxPkgPath), tsxPkg.bin);

function waitForServer(url: string, timeoutMs: number): Promise<void> {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      fetch(url)
        .then(() => resolve())
        .catch(() => {
          if (Date.now() - start > timeoutMs) {
            reject(new Error(`Mock server did not become ready within ${timeoutMs}ms`));
            return;
          }
          setTimeout(tryOnce, 200);
        });
    };
    tryOnce();
  });
}

let child: ChildProcess | undefined;

export default async function globalSetup() {
  child = spawn(process.execPath, [tsxCli, 'mock-server/server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, MOCK_API_PORT: String(SMOKE_MOCK_PORT) },
    stdio: 'pipe',
  });

  child.stdout?.on('data', (d) => process.stdout.write(`[mock-server] ${d}`));
  child.stderr?.on('data', (d) => process.stderr.write(`[mock-server] ${d}`));

  await waitForServer(`http://127.0.0.1:${SMOKE_MOCK_PORT}/api/deals`, 15000);

  return () => {
    if (!child?.pid) return;
    child.kill();
  };
}
