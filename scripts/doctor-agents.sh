#!/bin/sh

set -u

script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
project_root=$(CDPATH= cd -- "$script_dir/.." && pwd)
failures=0
warnings=0

ok() {
  printf '[ok] %s\n' "$1"
}

missing() {
  printf '[missing] %s\n' "$1"
  failures=$((failures + 1))
}

warn() {
  printf '[warning] %s\n' "$1"
  warnings=$((warnings + 1))
}

check_command() {
  command_name=$1
  install_hint=$2

  if command -v "$command_name" >/dev/null 2>&1; then
    command_path=$(command -v "$command_name")
    command_version=$("$command_name" --version 2>/dev/null | sed -n '1p')
    if [ -n "$command_version" ]; then
      ok "$command_name is available at $command_path ($command_version)"
    else
      ok "$command_name is available at $command_path"
    fi
  else
    missing "$command_name is not available in PATH. $install_hint"
  fi
}

check_file() {
  relative_path=$1
  description=$2

  if [ -f "$project_root/$relative_path" ]; then
    ok "$description: $relative_path"
  else
    missing "$description is unavailable at $relative_path"
  fi
}

printf 'Agent harness doctor\n'
printf 'Project: %s\n\n' "$project_root"

check_command \
  codex \
  'Install it from https://developers.openai.com/codex/cli/, then run codex to sign in.'
check_command \
  claude \
  'Install it from https://code.claude.com/docs/en/setup, then run claude to sign in.'

printf '\nHarness files\n'
check_file 'AGENTS.md' 'Shared agent instructions'
check_file '.agents/codex/config.toml' 'Canonical Codex configuration'
check_file '.agents/codex/agents/explorer.toml' 'Codex explorer definition'
check_file '.agents/codex/agents/implementer.toml' 'Codex implementer definition'
check_file '.agents/claude/agents/verifier.md' 'Claude verifier definition'

printf '\nTool discovery\n'
check_file '.codex/config.toml' 'Codex project discovery'
check_file '.claude/agents/verifier.md' 'Claude project discovery'

if [ ! -L "$project_root/.codex" ]; then
  warn '.codex is not a symbolic link. It may still work, but it can drift from .agents/codex.'
fi

if [ ! -L "$project_root/.claude/agents" ]; then
  warn '.claude/agents is not a symbolic link. It may still work, but it can drift from .agents/claude/agents.'
fi

printf '\nAuthentication\n'
if command -v codex >/dev/null 2>&1; then
  printf '[info] Launch codex from this repository and complete sign-in if prompted.\n'
fi
if command -v claude >/dev/null 2>&1; then
  printf '[info] Launch claude from this repository and complete sign-in if prompted.\n'
fi

printf '\nSummary: %s failure(s), %s warning(s).\n' "$failures" "$warnings"

if [ "$failures" -ne 0 ]; then
  exit 1
fi
