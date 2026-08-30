# Agent harness setup

The repository stores canonical agent definitions under `.agents/` and exposes
them to Codex and Claude Code through `.codex` and `.claude/agents` discovery
paths.

## Set up a machine

From the repository root, run:

```sh
pnpm run agents:setup
```

The setup command:

1. Installs a missing Codex CLI from OpenAI's official installer.
2. Installs a missing Claude Code CLI from Anthropic's official installer.
3. Creates missing project discovery links without overwriting existing paths.
4. Runs the harness doctor as a post-setup hook.

The installers may open browser-based authentication when `codex` or `claude`
is first launched. Credentials remain local to the machine and must never be
committed to the repository.

## Diagnose without installing

```sh
pnpm run agents:doctor
```

The doctor checks CLI availability, canonical definitions, project discovery,
and prints installation and authentication guidance for anything missing. It
returns a non-zero exit code when a required item is missing, making it suitable
for local bootstrap validation or CI images that are expected to contain both
CLIs.

You can also invoke the platform scripts directly:

```sh
./scripts/setup-agents.sh
./scripts/doctor-agents.sh
```

```powershell
.\scripts\setup-agents.ps1
.\scripts\doctor-agents.ps1
```

The repository's package `postinstall` is intentionally not used. This keeps
developer-tool installation out of normal dependency installation for this HTTP
library and avoids surprising downstream consumers.
