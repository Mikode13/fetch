import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const supportedCommands = new Set(['setup', 'doctor']);
const command = process.argv[2];

if (!supportedCommands.has(command)) {
  console.error('Usage: node scripts/run-agent-script.mjs <setup|doctor>');
  process.exit(2);
}

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const isWindows = process.platform === 'win32';
const scriptPath = path.join(
  scriptDirectory,
  `${command}-agents.${isWindows ? 'ps1' : 'sh'}`,
);
const executable = isWindows ? 'powershell.exe' : 'sh';
const args = isWindows
  ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath]
  : [scriptPath];

const result = spawnSync(executable, args, { stdio: 'inherit' });

if (result.error) {
  console.error(`Unable to run ${scriptPath}: ${result.error.message}`);
  process.exit(1);
}

process.exit(result.status ?? 1);
