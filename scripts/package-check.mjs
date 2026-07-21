import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const result = spawnSync(
  process.execPath,
  [fileURLToPath(new URL('../node_modules/publint/src/cli.js', import.meta.url))],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      HUSKY: '0',
      npm_config_cache: path.join(tmpdir(), 'fetch-http-client-npm-cache'),
    },
  },
);

process.exitCode = result.status ?? 1;
