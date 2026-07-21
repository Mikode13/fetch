import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const repositoryRoot = new URL('../', import.meta.url);
const npmCommand = process.env.npm_command;
const shouldInstallHooks =
  existsSync(new URL('.git', repositoryRoot)) && npmCommand !== 'pack' && npmCommand !== 'publish';

if (shouldInstallHooks) {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL('node_modules/husky/bin.js', repositoryRoot))],
    { stdio: 'inherit' },
  );

  process.exitCode = result.status ?? 1;
}
