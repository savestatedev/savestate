import { spawnSync } from 'node:child_process';

import { expect, it } from 'vitest';

it('reads a hidden snapshot passphrase in native Node ESM without an environment override', () => {
  // A test runner can supply CommonJS globals that the installed CLI lacks.
  const result = spawnSync(process.execPath, [
    '--experimental-strip-types', '--input-type=module', '--eval', `
      import { getPassphrase } from './src/passphrase.ts';
      Object.defineProperty(process.stdin, 'isTTY', { value: true });
      process.exitCode = 1;
      async function checkPrompt() {
        const answer = await getPassphrase();
        if (answer === 'sample input') process.exitCode = 0;
      }
      checkPrompt();
    `,
  ], { env: {}, input: 'sample input\n', encoding: 'utf8', timeout: 5000 });

  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toContain('Enter passphrase');
  expect(result.stderr + result.stdout).not.toContain('sample input');
});
